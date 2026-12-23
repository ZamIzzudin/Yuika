// @yuika/core, project files ( v0): tree + baca file untuk tab File.
// Guard: path HARUS resolve di dalam dir project (anti path-traversal);
// skip .git/node_modules; file > 256 KB tak dibaca (tampil di UI sebagai terlalu besar).
import fs from "node:fs";
import path from "node:path";

export interface FileNode {
  name: string;
  relPath: string;
  dir: boolean;
  size: number;
  /** D230: mtime epoch ms — re-write path sama terdeteksi (live reload). */
  mtime?: number;
  children?: FileNode[];
  /** D126: children direktori ini TIDAK lengkap (cap per-dir atau global).
   *  UI menampilkan indikator "first N" di bawah barisnya. */
  truncated?: boolean;
}

const SKIP_DIRS = new Set([".git", "node_modules", ".next", "__pycache__", "_probes"]);
// D125 (fix "tree terpotong"): pemotongan lama (600 entri, senyap) dinaikkan
// + status truncation diekspos ke UI (buildFileTreeEx).
// D126 (fix starvation pohon): walker lama DEPTH-FIRST dengan budget global
// → satu subtree raksasa (mis. repo upload di code/) menghabiskan seluruh
// budget SEBELUM sibling root (design/, docs/, reports/) tersentuh → mereka
// tidak pernah tampil. Kini walker BFS (level demi level) + cap PER-DIREKTORI:
// - level atas SELALU lengkap (semua folder root/awal tampak & accessible)
// - folder raksasa dipotong max 500 anak (dirs dulu, AZ) + flag truncated
// - global 5000 entri hanya safety: bila kena, potongan jatuh di level
//   terdalam, bukan menyembunyikan folder.
const MAX_CHILDREN = 500; // anak per direktori
const MAX_ENTRIES = 5000; // safety global (BFS → level atas tetap utuh)
const MAX_DEPTH = 12;
export const MAX_READ_BYTES = 256 * 1024;

/** Hasil tree + status pemotongan (batas entri) utk UI. */
export interface FileTreeResult {
  tree: FileNode[];
  /** true bila ada folder yang terpotong (per-dir atau global). */
  truncated: boolean;
  /** jumlah entri yang ikut dimuat (debug/notice). */
  entries: number;
}

export function safeProjectPath(root: string, rel: string): string {
  const abs = path.resolve(root, rel);
  const normRoot = path.resolve(root);
  if (abs !== normRoot && !abs.startsWith(normRoot + path.sep)) throw new Error("path di luar project (ditolak)");
  return abs;
}

interface TreeCounter {
  n: number;
  truncated: boolean;
}

/** Satu level direktori: filter skip-list + dotfile, urut dirs-dulu lalu AZ. */
function readDirEntries(dir: string): fs.Dirent[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((e) => (e.name.startsWith(".") && e.name !== ".well-known") === false)
    .filter((e) => !(e.isDirectory() && SKIP_DIRS.has(e.name)))
    .sort((a, b) =>
      a.isDirectory() === b.isDirectory()
        ? a.name.localeCompare(b.name)
        : a.isDirectory()
          ? -1
          : 1,
    );
}

/** Walk BFS: antrian {abs, depth, node} diproses level demi level; hasil
 *  children masuk langsung ke node.parent → urutan array tetap urutan walk
 *  (dirs-dulu AZ), dan cap per-direktori memotong file terakhir (bukan folder). */
function walkBfs(root: string, counter: TreeCounter): FileNode[] {
  const tree: FileNode[] = [];
  const queue: Array<{ abs: string; depth: number; into: FileNode[]; node: FileNode }> = [
    { abs: root, depth: 0, into: tree, node: { name: "", relPath: "", dir: true, size: 0, children: tree } },
  ];
  while (queue.length > 0) {
    const { abs, depth, into, node } = queue.shift()!;
    // global cap kena → folder ini tidak di-walk; tandai tidak lengkap.
    if (counter.n >= MAX_ENTRIES) {
      counter.truncated = true;
      if (node.dir) node.truncated = true;
      continue;
    }
    const entries = readDirEntries(abs);
    const capped = entries.slice(0, MAX_CHILDREN);
    if (capped.length < entries.length) {
      counter.truncated = true;
      node.truncated = true; // folder ini punya > 500 anak
    }
    for (const e of capped) {
      if (counter.n >= MAX_ENTRIES) {
        counter.truncated = true;
        node.truncated = true;
        break;
      }
      const absChild = path.join(abs, e.name);
      const relPath = path.relative(root, absChild).split(path.sep).join("/");
      if (e.isDirectory()) {
        const child: FileNode = { name: e.name, relPath, dir: true, size: 0, children: [] };
        into.push(child);
        counter.n++;
        if (depth + 1 < MAX_DEPTH) {
          queue.push({ abs: absChild, depth: depth + 1, into: child.children!, node: child });
        } else {
          child.truncated = true; // kedalaman maksimum → isi tidak dimuat
        }
      } else {
        let size = 0;
        // D230: mtime (epoch ms) ikut node — re-write path sama dengan
        // ukuran identik tetap terdeteksi (live reload progressive).
        let mtime: number | undefined;
        try {
          const st = fs.statSync(absChild);
          size = st.size;
          mtime = Math.round(st.mtimeMs);
        } catch {
          /* file hilang di tengah scan → 0 */
        }
        into.push({ name: e.name, relPath, dir: false, size, mtime });
        counter.n++;
      }
    }
  }
  return tree;
}

export function buildFileTreeEx(root: string): FileTreeResult {
  const counter: TreeCounter = { n: 0, truncated: false };
  const tree = walkBfs(root, counter);
  return { tree, truncated: counter.truncated, entries: counter.n };
}

/** Kompatibilitas lama: tree saja (portal/remote + tests). */
export function buildFileTree(root: string): FileNode[] {
  return buildFileTreeEx(root).tree;
}

export function readProjectFile(root: string, rel: string): { content: string; size: number; truncated: boolean } {
  const abs = safeProjectPath(root, rel);
  const st = fs.statSync(abs); // throw natural bila hilang (route → 404)
  if (st.isDirectory()) throw new Error("path adalah direktori");
  if (st.size > MAX_READ_BYTES) return { content: "", size: st.size, truncated: true };
  return { content: fs.readFileSync(abs, "utf-8"), size: st.size, truncated: false };
}

/** Revisi store minimal (struktural): runtime menyuntikkan FileRevisionStore
 *  asli; test pakai fake. Dipakai deleteProjectFile (D199). */
export interface RevisionSink {
  saveRevision(absPath: string, oldContent: string): unknown;
}

/** D199: hapus file project dari UI tab Files. Semantik IDENTIK tool
 *  delete_file (D198): isi lama file TEKS di-snapshot ke revisi dulu
 *  (restore lewat panel Revisions), biner (NUL di 8KB pertama) tanpa
 *  snapshot — restored:false, jujur. Direktori kosong pasca-hapus ikut
 *  dibuang (best-effort, senyap). Throw bila file hilang (ENOENT →
 *  route 404) atau path traversal (safeProjectPath). */
export function deleteProjectFile(
  root: string,
  rel: string,
  revisions?: RevisionSink,
): { path: string; deleted: true; bytes: number; restored: boolean } {
  const abs = safeProjectPath(root, rel);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    throw new Error(`file not found: ${rel}`);
  }
  let bytes = 0;
  let restored = false;
  try {
    const buf = fs.readFileSync(abs);
    bytes = buf.byteLength;
    // Snapshot hanya file teks — snapshot utf-8 untuk biner (glb/png) lossy
    // dan menjanjikan restore yang tidak bisa dipenuhi.
    if (revisions && bytes > 0 && !buf.subarray(0, 8192).includes(0)) {
      revisions.saveRevision(abs, buf.toString("utf-8"));
      restored = true;
    }
  } catch {
    /* tak terbaca — tetap hapus, tanpa snapshot */
  }
  fs.unlinkSync(abs);
  try {
    fs.rmdirSync(path.dirname(abs)); // best-effort: buang dir kosong
  } catch {
    /* belum kosong / root — biarkan */
  }
  return { path: rel.replace(/\\/g, "/"), deleted: true, bytes, restored };
}

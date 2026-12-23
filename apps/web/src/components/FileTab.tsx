"use client";
import { apiUrl, authFetch } from "@/lib/api";
import { uploadFile } from "@/lib/upload";
// Tab File ( v0 → merge Docs , 2026-11-08): SATU konsep
// "artefak project", tree file kiri (+ seksi Run reports di atasnya) dan
// viewer kanan. File .md default ter-render (toggle Rendered/Source),
// revisi & diff tetap utk file asli; run report workflow disintesis
// markdown lokal. Semua request memakai authFetch (FIX bug user:
// "authentication required" saat buka file, fetch polos tanpa token).
// Minimal, professional tree (indent guides + per-type file icons);
// code preview = CodeBlock/Shiki (highlight, line numbers, copy), markdown
// = the "doc" variant (document headings, fenced code highlighted too).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FileNode } from "@yuika/contracts";
import type { Icon } from "@phosphor-icons/react";
import {
  ArrowsClockwise,
  ArrowSquareOut,
  BracketsCurly,
  CaretDown,
  CaretRight,
  DownloadSimple,
  File,
  FileCss,
  FileDoc,
  FileHtml,
  FileImage,
  FileJs,
  FileMd,
  FilePy,
  FileSql,
  FileTs,
  FolderOpen,
  FolderSimple,
  Trash,
  UploadSimple,
} from "@phosphor-icons/react";
import { SkeletonRows } from "./Skeleton";
import { Button, ConfirmDialog, Select } from "./ui";
import { toastErr, toastOk } from "./ui/toast";
import { diffLines, diffStat } from "@yuika/core/project/diff";
import { Markdown } from "./Markdown";
import { CodeBlock, langOf } from "./CodeBlock";

interface Content {
  content: string;
  size: number;
  truncated: boolean;
}
interface Revision {
  rev: number;
  bytes: number;
  createdAt: number;
}
interface StepState {
  id: string;
  personaId: string;
  ok: boolean | null;
  summary: string;
}
interface PhaseState {
  phaseId: string;
  status: "pending" | "running" | "done";
  steps: StepState[];
  gatePassed?: boolean;
}
interface RunRow {
  id: string;
  status: string;
  workflow: {
    name?: string;
    phases?: Array<{ id: string; label?: string; gate?: boolean }>;
  };
  phaseStates: PhaseState[];
  createdAt: number;
  updatedAt: number;
}
type Sel = { kind: "file"; path: string } | { kind: "run"; id: string } | null;

const TEXT_EXT = new Set([
  "md",
  "txt",
  "json",
  "yaml",
  "yml",
  "html",
  "css",
  "js",
  "jsx",
  "ts",
  "tsx",
  "py",
  "sh",
  "csv",
  "xml",
  "toml",
  "ini",
  "env",
  "log",
  "svg",
  "sql",
]);

// D162: preview binary inline — gambar, SVG, HTML, PDF. Byte mentah diambil
// dari endpoint artifact (?path=…, octet-stream) lalu dibungkus blob dengan
// MIME asli (iframe PDF TIDAK render dari octet-stream; <img> iya tapi
// konsisten saja). HTML dirender di iframe sandbox allow-scripts (skrip
// prototype hidup, origin null → tidak bisa sentuh app kita).
const BIN_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  avif: "image/avif",
  ico: "image/x-icon",
  svg: "image/svg+xml",
  html: "text/html",
  htm: "text/html",
  pdf: "application/pdf",
};

function binPreviewOf(relPath: string): { ext: string; mime: string } | null {
  const ext = relPath.toLowerCase().split(".").pop() ?? "";
  const mime = BIN_MIME[ext];
  return mime ? { ext, mime } : null;
}

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const DirIcon: Icon = FolderSimple;
const DirOpenIcon: Icon = FolderOpen;

/** Ikon + warna muted per tipe file, identitas visual tanpa ramai. */
function fileIconOf(name: string): { Icon: Icon; cls: string } {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "ts" || ext === "tsx" || ext === "mts" || ext === "cts")
    return { Icon: FileTs, cls: "text-[#3178c6]" };
  if (ext === "js" || ext === "jsx" || ext === "mjs" || ext === "cjs")
    return { Icon: FileJs, cls: "text-[#b08300]" };
  if (ext === "json" || ext === "jsonc")
    return { Icon: BracketsCurly, cls: "text-[#8a6d1a]" };
  if (ext === "md" || ext === "markdown" || ext === "mdx")
    return { Icon: FileMd, cls: "text-[#7c5cff]" };
  if (ext === "py" || ext === "pyi")
    return { Icon: FilePy, cls: "text-[#3f7ba6]" };
  if (ext === "css" || ext === "scss" || ext === "less")
    return { Icon: FileCss, cls: "text-[#6f42c1]" };
  if (ext === "html" || ext === "htm" || ext === "vue" || ext === "svelte")
    return { Icon: FileHtml, cls: "text-[#c2542f]" };
  if (ext === "sql") return { Icon: FileSql, cls: "text-[#a87100]" };
  if (
    ext === "svg" ||
    ext === "png" ||
    ext === "jpg" ||
    ext === "jpeg" ||
    ext === "gif" ||
    ext === "webp"
  )
    return { Icon: FileImage, cls: "text-[#0f8a8a]" };
  return { Icon: FileDoc, cls: "text-dim" };
}

/** Urutkan stabil: folder dulu, lalu file, alfabetis case-insensitive. */
function sortNodes(nodes: FileNode[]): FileNode[] {
  return [...nodes].sort((a, b) => {
    if (a.dir !== b.dir) return a.dir ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

/** Total file (rekursif), badge jumlah di header Files. */
function countFiles(nodes: FileNode[]): number {
  let n = 0;
  for (const x of nodes) {
    if (x.dir) n += countFiles(x.children ?? []);
    else n++;
  }
  return n;
}

/** Run → laporan markdown (ringkasan fase + step + gate), dari DocsTab lama. */
function runToMarkdown(run: RunRow): string {
  const label = (pid: string) =>
    run.workflow.phases?.find((p) => p.id === pid)?.label ?? pid;
  const lines: string[] = [];
  lines.push(`# Run report, ${run.workflow.name ?? "workflow"}`, "");
  lines.push(
    `**Run** \`${run.id}\` · **Status** ${run.status} · ${new Date(run.createdAt).toLocaleString()} – ${new Date(run.updatedAt).toLocaleString()}`,
    "",
  );
  for (const ph of run.phaseStates) {
    const gate =
      ph.gatePassed === undefined
        ? ""
        : ph.gatePassed
          ? " · gate approved"
          : "";
    lines.push(`## ${label(ph.phaseId)}, ${ph.status}${gate}`, "");
    if (!ph.steps.length) {
      lines.push("_No steps recorded._", "");
      continue;
    }
    for (const st of ph.steps) {
      const mark = st.ok === true ? "x" : st.ok === false ? " " : "·";
      const summary = st.summary ? `, ${st.summary.replace(/\n+/g, " ")}` : "";
      lines.push(`- [${mark}] **${st.id}** (${st.personaId})${summary}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

const STATUS_DOT: Record<string, string> = {
  done: "bg-emerald-500",
  running: "bg-accent animate-pulse",
  awaiting_gate: "bg-amber-500",
  paused: "bg-amber-500",
  failed: "bg-rose-500",
  stopped: "bg-rose-500",
  queued: "bg-dim",
};

function TreeRow({
  node,
  depth,
  selPath,
  onPick,
  onDownload,
  onDelete,
}: {
  node: FileNode;
  depth: number;
  selPath: string | null;
  onPick: (n: FileNode) => void;
  // D199: aksi per-file di tree: download (endpoint artifact) + delete
  // (ConfirmDialog + DELETE /files). Muncul saat hover; aria-label exact
  // (e2e): "Download <name>" / "Delete <name>".
  onDownload?: (n: FileNode) => void;
  onDelete?: (n: FileNode) => void;
}) {
  const [open, setOpen] = useState(depth < 2);
  const isDir = node.dir;
  const selected = selPath === node.relPath;
  const kids = isDir ? sortNodes(node.children ?? []) : [];
  const hasActions = !isDir && (onDownload !== undefined || onDelete !== undefined);
  return (
    <>
      <div className="group relative flex w-full items-center">
      <button
        aria-selected={selected ? true : undefined}
        className={`flex w-full cursor-pointer items-center gap-1.5 rounded-md2 py-[3px] pr-1.5 text-left text-[13px] leading-5 transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] ${
          selected
            ? "bg-accent-soft font-medium text-primary"
            : "text-secondary hover:bg-hover hover:text-primary"
        } ${hasActions ? "pr-12" : ""}`}
        style={{ paddingLeft: 4 + depth * 14 }}
        onClick={() => (isDir ? setOpen(!open) : onPick(node))}
      >
        <span className="flex w-3.5 shrink-0 justify-center self-center">
          {isDir &&
            (open ? (
              <CaretDown
                size={11}
                aria-hidden
                className="text-dim transition-colors group-hover:text-secondary"
              />
            ) : (
              <CaretRight
                size={11}
                aria-hidden
                className="text-dim transition-colors group-hover:text-secondary"
              />
            ))}
        </span>
        {isDir ? (
          open ? (
            <DirOpenIcon
              size={14}
              aria-hidden
              className="shrink-0 self-center text-accent/80"
            />
          ) : (
            <DirIcon
              size={14}
              aria-hidden
              className="shrink-0 self-center text-accent/80"
            />
          )
        ) : (
          (() => {
            const { Icon: FIcon, cls } = fileIconOf(node.name);
            return (
              <FIcon
                size={14}
                aria-hidden
                className={`shrink-0 self-center ${cls}`}
              />
            );
          })()
        )}
        <span className="truncate">{node.name}</span>
        {!isDir && (
          <small className="ml-auto shrink-0 font-mono text-[10.5px] text-dim opacity-0 transition-opacity group-hover:opacity-100">
            {fmtSize(node.size)}
          </small>
        )}
      </button>
        {/* D199: aksi cepat per-file — muncul saat hover baris. */}
        {hasActions && (
          <span className="absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 group-hover:flex">
            {onDownload && (
              <button
                aria-label={`Download ${node.name}`}
                title="Download"
                className="cursor-pointer rounded-md2 p-1 text-dim transition-colors hover:bg-hover hover:text-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  onDownload(node);
                }}
              >
                <DownloadSimple size={13} aria-hidden />
              </button>
            )}
            {onDelete && (
              <button
                aria-label={`Delete ${node.name}`}
                title="Delete"
                className="cursor-pointer rounded-md2 p-1 text-dim transition-colors hover:bg-hover hover:text-danger"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(node);
                }}
              >
                <Trash size={13} aria-hidden />
              </button>
            )}
          </span>
        )}
      </div>
      {/* indent guide, garis vertikal tipis menandai kedalaman (editor-like) */}
      {isDir && open && (
        <div
          className="ml-[11px] border-l border-line/60 pl-0.5"
          role="group"
          aria-label={`${node.name} contents`}
        >
          {kids.map((c) => (
            <TreeRow
              key={c.relPath}
              node={c}
              depth={depth + 1}
              selPath={selPath}
              onPick={onPick}
              onDownload={onDownload}
              onDelete={onDelete}
            />
          ))}
          {/* D126: folder ini dipotong cap per-direktori -> baris indikator
              eksplisit (bukan senyap); set lengkap via Download. */}
          {node.truncated && (
            <p
              className="py-[3px] pr-1.5 text-[11.5px] leading-4 text-dim"
              style={{ paddingLeft: 6 + depth * 14 }}
              role="note"
            >
              Showing the first {kids.length} entries. Use Download for the
              complete archive.
            </p>
          )}
        </div>
      )}
    </>
  );
}

export function FileTab({
  projectId,
  onOpenDiagram,
  onOpenSculpt,
  onOpenVideo,
}: {
  projectId: string;
  /** D172: file .diagram.json dibuka di tab Diagram (viewer visual), bukan viewer teks. */
  onOpenDiagram?: (path: string) => void;
  /** D174: file .sculpt/.glb dibuka di tab Sculpt (viewer 3D), bukan viewer teks. */
  onOpenSculpt?: (path: string) => void;  /** D233: file .video.json dibuka di tab Video (preview player), bukan viewer teks. */
  onOpenVideo?: (path: string) => void;
}) {
  const [tree, setTree] = useState<FileNode[] | null>(null);
  // D125: tree terpotong di batas 2000 entri (buildFileTreeEx) → notice di UI,
  // tidak lagi senyap (akar bug "list terpotong, file tak terlihat semua").
  const [treeTruncated, setTreeTruncated] = useState(false);
  const [runs, setRuns] = useState<RunRow[] | null>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [content, setContent] = useState<Content | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [diffRev, setDiffRev] = useState<string>("");
  const [diff, setDiff] = useState<{
    ops: { t: string; line: string }[];
    added: number;
    removed: number;
  } | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);
  // D162: preview binary (gambar/SVG/HTML/PDF) — object URL blob mentah.
  const [bin, setBin] = useState<{ url: string; size: number; ext: string } | null>(null);
  // mode tampilan .md / run report: rendered (default, pengalaman baca) vs source
  const [view, setView] = useState<"rendered" | "source">("rendered");

  /** D122: download artefact - file terpilih mentah, atau seluruh project .zip. */
  const [downloading, setDownloading] = useState(false);
  async function downloadArtifact(path?: string) {
    if (downloading) return;
    setDownloading(true);
    try {
      const r = await authFetch(
        apiUrl(`/api/projects/${projectId}/artifact${path ? `?path=${encodeURIComponent(path)}` : ""}`),
      );
      if (!r.ok) {
        toastErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "download failed");
        return;
      }
      const blob = await r.blob();
      const name = path
        ? path.split("/").pop() ?? "artifact"
        : `${projectId}-artifacts.zip`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      toastOk(path ? `${name} downloaded` : "Artifacts archive downloaded");
    } catch (e) {
      toastErr(e instanceof Error ? e.message : String(e));
    } finally {
      setDownloading(false);
    }
  }

  // D199: delete per-file dari tree (ConfirmDialog + DELETE /files).
  const [delTarget, setDelTarget] = useState<FileNode | null>(null);
  const [deleting, setDeleting] = useState(false);
  async function deleteFile(n: FileNode) {
    if (deleting) return;
    setDeleting(true);
    try {
      const r = await authFetch(apiUrl(`/api/projects/${projectId}/files`), {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: n.relPath }),
      });
      if (!r.ok) {
        toastErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "delete failed");
        return;
      }
      const res = (await r.json().catch(() => ({}))) as { restored?: boolean };
      // Teks di-snapshot ke revisi (bisa di-restore); biner hilang permanen.
      toastOk(
        res.restored
          ? `${n.name} deleted (previous version kept in revisions)`
          : `${n.name} deleted`,
      );
      setDelTarget(null);
      // file yang sedang dibuka terhapus → tutup viewer.
      if (sel?.kind === "file" && sel.path === n.relPath) {
        setSel(null);
        setContent(null);
        setBin(null);
        setRevisions([]);
        setDiff(null);
      }
      void loadTree();
    } catch (e) {
      toastErr(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleting(false);
    }
  }

  const loadTree = useCallback(async () => {
    try {
      const [t, rs] = await Promise.all([
        authFetch(apiUrl(`/api/projects/${projectId}/files`)),
        authFetch(apiUrl(`/api/projects/${projectId}/workflows/runs`)),
      ]);
      if (t.ok) {
        const td = (await t.json()) as { tree: FileNode[]; truncated?: boolean };
        setTree(td.tree);
        setTreeTruncated(td.truncated === true);
      } else
        toastErr(
          (((await t.json()) as { error?: string }).error ??
            "failed to load files") + "",
        );
      if (rs.ok) setRuns(((await rs.json()) as { runs?: RunRow[] }).runs ?? []);
    } catch {
      toastErr("could not reach the server");
    }
    // sinkronkan file yang sedang dibuka bila ditimpa agent di background
    // (FIX: authFetch, dulu fetch polos → 401 "authentication required")
    // D162: binary preview tidak di-refresh di poll (blob besar, tidak
    // berubah tiap 5 dtk; user bisa klik ulang file untuk memuat versi baru).
    if (sel?.kind === "file" && !binPreviewOf(sel.path)) {
      try {
        const [c, rv] = await Promise.all([
          authFetch(
            apiUrl(
              `/api/projects/${projectId}/files?path=${encodeURIComponent(sel.path)}`,
            ),
          ),
          authFetch(
            apiUrl(
              `/api/projects/${projectId}/files?path=${encodeURIComponent(sel.path)}&revisions=1`,
            ),
          ),
        ]);
        if (c.ok) setContent((await c.json()) as Content);
        if (rv.ok)
          setRevisions(
            ((await rv.json()) as { revisions: Revision[] }).revisions,
          );
      } catch {
        /* biarkan state lama */
      }
    }
  }, [projectId, sel]);

  // latest-ref: effect reset (dep projectId) selalu memanggil loadTree terbaru
  const loadTreeRef = useRef(loadTree);
  loadTreeRef.current = loadTree;

  // Reset hanya saat GANTI PROJECT, jangan ikut identitas loadTree (dep `sel`):
  // FIX test user #2: klik file → sel berubah → loadTree baru → effect lama
  // me-reset sel ke null → pane kanan tak pernah menampilkan isi file.
  useEffect(() => {
    setTree(null);
    setTreeTruncated(false);
    setRuns(null);
    setSel(null);
    setContent(null);
    setBin(null);
    setRevisions([]);
    setDiff(null);
    setView("rendered");
    void loadTreeRef.current();
  }, [projectId]);

  // D162: object URL binary preview — revoke saat file diganti / unmount.
  useEffect(() => {
    return () => {
      if (bin) URL.revokeObjectURL(bin.url);
    };
  }, [bin]);

  // FIX test user: file baru hasil agent tidak muncul, refresh berkala saat tab
  // terbuka + saat jendela kembali fokus (write_file bisa terjadi di background).
  useEffect(() => {
    const poll = setInterval(() => void loadTree(), 5_000);
    const onFocus = () => void loadTree();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(poll);
      window.removeEventListener("focus", onFocus);
    };
  }, [loadTree]);

  async function pick(n: FileNode) {
    // D172: diagram visual → tab Diagram (read-only viewer + export PNG),
    // bukan viewer teks JSON.
    if (n.relPath.toLowerCase().endsWith(".diagram.json")) {
      onOpenDiagram?.(n.relPath);
      return;
    }
    // D233: dokumen video → tab Video (preview player code-to-video).
    if (n.relPath.toLowerCase().endsWith(".video.json")) {
      onOpenVideo?.(n.relPath);
      return;
    }
    // D174: aset sculpt → tab Sculpt (viewer 3D kernel browser). File .glb
    // hasil asset3d_eval dibuka sebagai sibling .sculpt (sumber kebenaran);
    // kalau .sculpt tidak ada, tetap buka tab (empty state menjelaskan).
    const low = n.relPath.toLowerCase();
    if (low.endsWith(".sculpt")) {
      onOpenSculpt?.(n.relPath);
      return;
    }
    if (low.endsWith(".glb")) {
      onOpenSculpt?.(`${n.relPath.slice(0, -4)}.sculpt`);
      return;
    }
    setSel({ kind: "file", path: n.relPath });
    setContent(null);
    setRevisions([]);
    setDiff(null);
    setDiffRev("");
    setLoadingContent(true);
    // D162: file binary preview → blob mentah dari endpoint artifact.
    const bp = binPreviewOf(n.relPath);
    if (bp) {
      setBin(null);
      setView("rendered");
      try {
        const r = await authFetch(
          apiUrl(`/api/projects/${projectId}/artifact?path=${encodeURIComponent(n.relPath)}`),
        );
        if (!r.ok) {
          toastErr(
            ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "failed to read file",
          );
          return;
        }
        const buf = await r.arrayBuffer();
        const blob = new Blob([buf], { type: bp.mime });
        setBin({ url: URL.createObjectURL(blob), size: blob.size, ext: bp.ext });
      } catch {
        toastErr("could not reach the server");
      } finally {
        setLoadingContent(false);
      }
      return;
    }
    setBin(null);
    try {
      // FIX: authFetch (bug user "authentication required" saat buka file)
      const [c, r] = await Promise.all([
        authFetch(
          apiUrl(
            `/api/projects/${projectId}/files?path=${encodeURIComponent(n.relPath)}`,
          ),
        ),
        authFetch(
          apiUrl(
            `/api/projects/${projectId}/files?path=${encodeURIComponent(n.relPath)}&revisions=1`,
          ),
        ),
      ]);
      const cd = (await c.json()) as Content & { error?: string };
      if (!c.ok) {
        toastErr(cd.error ?? "failed to read file");
        return;
      }
      setContent(cd);
      if (r.ok)
        setRevisions(((await r.json()) as { revisions: Revision[] }).revisions);
    } finally {
      setLoadingContent(false);
    }
  }

  /** Buka run report workflow (detail run → sintesis markdown lokal). */
  async function pickRun(id: string) {
    setSel({ kind: "run", id });
    setContent(null);
    setRevisions([]);
    setDiff(null);
    setDiffRev("");
    setView("rendered");
    setLoadingContent(true);
    try {
      const r = await authFetch(apiUrl(`/api/workflows/runs/${id}`));
      const body = (await r.json()) as { run?: RunRow };
      if (!r.ok || !body.run) {
        toastErr("failed to load run report");
        return;
      }
      setContent({
        content: runToMarkdown(body.run),
        size: 0,
        truncated: false,
      });
    } finally {
      setLoadingContent(false);
    }
  }

  /** D162: sumber teks HTML — lazy, hanya saat user pilih mode "source". */
  async function loadSource() {
    if (!selPath || content) return;
    setLoadingContent(true);
    try {
      const c = await authFetch(
        apiUrl(`/api/projects/${projectId}/files?path=${encodeURIComponent(selPath)}`),
      );
      if (c.ok) setContent((await c.json()) as Content);
      else toastErr("failed to read file source");
    } catch {
      toastErr("could not reach the server");
    } finally {
      setLoadingContent(false);
    }
  }

  /** Diff isi sekarang vs satu revisi lama (server kirim konten revisi; diff lokal). */
  async function showDiff(rev: string) {
    setDiffRev(rev);
    setDiff(null);
    if (sel?.kind !== "file" || !rev || !content) return;
    const r = await authFetch(
      apiUrl(
        `/api/projects/${projectId}/files?path=${encodeURIComponent(sel.path)}&rev=${rev}`,
      ),
    );
    if (!r.ok) return;
    const old = ((await r.json()) as { content: string | null }).content ?? "";
    const ops = diffLines(old, content.content);
    setDiff({ ops, ...diffStat(ops) });
  }

  const selPath = sel?.kind === "file" ? sel.path : null;
  const selLabel =
    sel?.kind === "file"
      ? sel.path
      : sel?.kind === "run"
        ? `Run report, ${runs?.find((x) => x.id === sel.id)?.workflow.name ?? sel.id.slice(0, 8)}`
        : null;
  const isMd =
    (selPath?.toLowerCase().endsWith(".md") ?? false) || sel?.kind === "run";
  const isText = selPath
    ? TEXT_EXT.has(selPath.split(".").pop()!.toLowerCase())
    : false;

  /** Upload dokumen user → uploads/ (lalu minta scribe membacanya via doc_read).
   *  D183: XHR + progress — file besar (mis. .glb 31 MB) menampilkan bar
   *  persen; error dipetakan ke pesan English singkat. */
  const [up, setUp] = useState<{ name: string; pct: number } | null>(null);
  async function upload(f: File) {
    setUp({ name: f.name, pct: 0 });
    try {
      await uploadFile({
        name: f.name,
        data: await f.arrayBuffer(),
        scope: { project: projectId },
        onProgress: (loaded, total) => {
          const pct = total > 0 ? Math.floor((loaded / total) * 100) : 0;
          setUp({ name: f.name, pct });
        },
      });
      toastOk(`${f.name} uploaded, ask Poe Yui to read it via doc_read.`);
      await loadTree();
    } catch (err) {
      toastErr(err instanceof Error ? err.message : "upload failed");
    } finally {
      setUp(null);
    }
  }

  const pane =
    "overflow-y-auto rounded-lg2 border border-line bg-inset p-5 h-full";

  const fileCount = useMemo(() => (tree ? countFiles(tree) : 0), [tree]);

  return (
    // D125: pane mengisi drawer PERSIS (flex-1 + min-h-0) menggantikan
    // h-[85dvh] fixed - kini tree & viewer scroll SENDIRI di masing-masing
    // pane (satu scrollbar bersih, tidak nested drawer-scroll).
    <section aria-label="Project files" className="flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="flex items-center justify-end gap-2">
        <div className="flex gap-2">
          <label title="Upload files (pdf/xlsx/csv/md/glb/gltf/sculpt) → uploads/ folder, read by the agent via doc_read">
            <span className="inline-flex cursor-pointer items-center gap-1.5 rounded-md2 border border-line-strong px-3 py-1.5 text-[13px] font-medium text-secondary transition-colors hover:bg-hover hover:text-primary">
              <UploadSimple size={13} aria-hidden /> Upload
            </span>
            <input
              type="file"
              hidden
              accept=".pdf,.xlsx,.xls,.csv,.md,.txt,.json,.html,.htm,.xml,.yaml,.yml,.glb,.gltf,.sculpt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
          </label>
          <Button
            size="md"
            onClick={() => void downloadArtifact()}
            disabled={downloading || fileCount === 0}
            title="Download all project files as .zip"
          >
            <DownloadSimple size={12} aria-hidden /> Download
          </Button>
          <Button
            size="md"
            onClick={() => void loadTree()}
            title="Reload file list"
          >
            <ArrowsClockwise size={12} aria-hidden />
          </Button>
        </div>
      </div>
      {/* D183: baris progres upload (file besar: .glb dsb) — persen + bar.
          Muncul hanya saat upload berjalan, tidak menggeser layout tree. */}
      {up && (
        <div
          aria-label="Upload progress"
          className="flex items-center gap-2.5 rounded-md2 border border-line bg-inset px-3 py-2 text-caption"
        >
          <span className="size-3 shrink-0 animate-spin rounded-full border border-line-strong border-t-transparent" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-primary">
            Uploading {up.name} <span className="text-dim">{up.pct}%</span>
          </span>
          <div className="h-1 w-28 shrink-0 overflow-hidden rounded-full bg-line" aria-hidden>
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-150"
              style={{ width: `${up.pct}%` }}
            />
          </div>
        </div>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(210px,290px)_minmax(0,1fr)] gap-3">
        <div className={pane} role="tree">
          {/* Run reports, diserap dari tab Docs ( merge, 2026-11-08) */}
          <h3 className="flex items-center gap-1.5 px-1.5 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-dim">
            Run reports
            {runs !== null && runs.length > 0 && (
              <span
                className="rounded-pill bg-hover px-1.5 text-[10px] font-medium text-muted"
                aria-hidden
              >
                {runs.length}
              </span>
            )}
          </h3>
          {runs === null ? null : runs.length === 0 ? (
            <p className="px-1.5 pb-5 pt-3 text-caption text-muted">
              No workflow runs yet.
            </p>
          ) : (
            runs.map((r) => (
              <button
                key={r.id}
                aria-selected={
                  sel?.kind === "run" && sel.id === r.id ? true : undefined
                }
                className={`flex w-full cursor-pointer items-center gap-2 rounded-md2 px-1.5 py-1 text-left text-[13px] leading-5 transition-colors ${
                  sel?.kind === "run" && sel.id === r.id
                    ? "bg-hover font-semibold text-primary"
                    : "text-secondary hover:bg-hover hover:text-primary"
                }`}
                onClick={() => void pickRun(r.id)}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[r.status] ?? "bg-dim"}`}
                  aria-label={r.status}
                />
                <span className="min-w-0 flex-1 truncate">
                  {r.workflow.name ?? "workflow"} ·{" "}
                  {new Date(r.createdAt).toLocaleDateString()}
                </span>
              </button>
            ))
          )}
          <div className="my-1.5 border-t border-line pt-5" aria-hidden />
          {tree === null ? (
            <SkeletonRows rows={5} />
          ) : tree.length === 0 ? (
            <p className="px-1.5 text-caption text-dim">
              No files yet, the team writes artefacts here.
            </p>
          ) : (
            <>
              <h3 className="mt-0.5 mb-1 flex items-center gap-1.5 px-1.5 text-[11px] font-semibold uppercase tracking-wide text-dim">
                Files
                <span
                  className="rounded-pill bg-hover px-1.5 text-[10px] font-medium text-muted"
                  aria-hidden
                >
                  {fileCount}
                </span>
              </h3>
              {/* D125/D126: notice truncation DI ATAS daftar (terlihat tanpa
                  scroll). Cap kini per-folder (500 anak) + walker BFS → level
                  atas selalu lengkap; potongan ditandai juga per-folder. */}
              {treeTruncated && (
                <p
                  className="mx-1.5 mb-2 rounded-md2 border border-dashed border-line-strong px-2 py-1.5 text-[11.5px] leading-4 text-dim"
                  role="note"
                >
                  Some large folders are capped in this view. Use Download for
                  the complete archive.
                </p>
              )}
              {sortNodes(tree).map((n) => (
                <TreeRow
                  key={n.relPath}
                  node={n}
                  depth={0}
                  selPath={selPath}
                  onPick={pick}
                  onDownload={(fn) => void downloadArtifact(fn.relPath)}
                  onDelete={setDelTarget}
                />
              ))}
            </>
          )}
        </div>
        <div className={pane}>
          {loadingContent && <SkeletonRows rows={4} />}
          {!loadingContent && sel?.kind === "file" && content?.truncated && (
            <p className="text-caption text-dim">
              File too large to preview ({fmtSize(content.size)} &gt; 256 KB),
              open it in the file explorer.
            </p>
          )}
          {!loadingContent &&
            sel?.kind === "file" &&
            content &&
            !content.truncated &&
            !isText && (
              <p className="text-caption text-dim">
                Binary file ({fmtSize(content.size)}), text preview is not
                available.
              </p>
            )}
          {/* D162: preview binary inline — gambar/SVG/HTML/PDF. */}
          {!loadingContent && sel?.kind === "file" && bin && (
            <>
              <header className="mb-4 flex items-center gap-2 border-b border-line pb-3">
                <b className="min-w-0 flex-1 truncate font-mono text-caption font-semibold text-primary">
                  {selLabel}
                </b>
                <button
                  type="button"
                  onClick={() => window.open(bin.url, "_blank", "noopener")}
                  title="Open raw in a new tab"
                  aria-label={`Open ${sel.path} in a new tab`}
                  className="shrink-0 cursor-pointer rounded-md2 border border-line px-2 py-0.5 text-[11px] font-medium text-dim transition-colors hover:bg-hover hover:text-primary"
                >
                  <ArrowSquareOut size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => void downloadArtifact(sel.path)}
                  disabled={downloading}
                  title="Download this file"
                  aria-label={`Download ${sel.path}`}
                  className="shrink-0 cursor-pointer rounded-md2 border border-line px-2 py-0.5 text-[11px] font-medium text-dim transition-colors hover:bg-hover hover:text-primary disabled:pointer-events-none disabled:opacity-40"
                >
                  <DownloadSimple size={12} aria-hidden />
                </button>
                {(bin.ext === "html" || bin.ext === "htm") && (
                  <span
                    className="flex shrink-0 overflow-hidden rounded-md2 border border-line"
                    role="group"
                    aria-label="View mode"
                  >
                    {(["rendered", "source"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={view === m}
                        className={`cursor-pointer px-2 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                          view === m
                            ? "bg-hover text-primary"
                            : "text-dim hover:bg-hover hover:text-secondary"
                        }`
                        }
                        onClick={() => {
                          setView(m);
                          if (m === "source" && !content) void loadSource();
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </span>
                )}
                <small className="shrink-0 text-caption text-dim">
                  {fmtSize(bin.size)}
                </small>
              </header>
              {bin.ext === "html" || bin.ext === "htm" ? (
                view === "rendered" ? (
                  <iframe
                    src={bin.url}
                    sandbox="allow-scripts"
                    referrerPolicy="no-referrer"
                    title={`${sel.path} preview`}
                    className="h-[70vh] w-full rounded-md2 border border-line bg-white"
                  />
                ) : content ? (
                  <CodeBlock
                    code={content.content}
                    lang="html"
                    filename={sel.path}
                    lineNumbers
                    className="mx-1"
                  />
                ) : (
                  <SkeletonRows rows={6} />
                )
              ) : bin.ext === "pdf" ? (
                <iframe
                  src={bin.url}
                  title={`${sel.path} preview`}
                  className="h-[70vh] w-full rounded-md2 border border-line bg-white"
                />
              ) : (
                <div className="flex h-[70vh] items-center justify-center overflow-auto">
                  <img
                    src={bin.url}
                    alt={sel.path}
                    onClick={() => window.open(bin.url, "_blank", "noopener")}
                    className="max-h-full max-w-full cursor-zoom-in object-contain"
                  />
                </div>
              )}
            </>
          )}
          {!loadingContent &&
            sel &&
            content &&
            !content.truncated &&
            (isText || isMd) && (
              <>
                <header className="flex items-center gap-2 border-b border-line pb-3 mb-5">
                  <b className="min-w-0 flex-1 truncate font-mono text-caption font-semibold text-primary">
                    {selLabel}
                  </b>
                  {sel.kind === "file" && (
                    <button
                      type="button"
                      onClick={() => void downloadArtifact(sel.path)}
                      disabled={downloading}
                      title="Download this file"
                      aria-label={`Download ${sel.path}`}
                      className="shrink-0 cursor-pointer rounded-md2 border border-line px-2 py-0.5 text-[11px] font-medium text-dim transition-colors hover:bg-hover hover:text-primary disabled:pointer-events-none disabled:opacity-40"
                    >
                      <DownloadSimple size={12} aria-hidden />
                    </button>
                  )}
                  {isMd && (
                    <span
                      className="flex shrink-0 overflow-hidden rounded-md2 border border-line"
                      role="group"
                      aria-label="View mode"
                    >
                      {(["rendered", "source"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={view === m}
                          className={`cursor-pointer px-2 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                            view === m
                              ? "bg-hover text-primary"
                              : "text-dim hover:bg-hover hover:text-secondary"
                          }`}
                          onClick={() => setView(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </span>
                  )}
                  {sel.kind === "file" && revisions.length > 0 && (
                    <Select
                      value={diffRev}
                      onChange={(e) => void showDiff(e.target.value)}
                      aria-label="Bandingkan dengan revisi"
                      className="h-7"
                    >
                      <option value="">revisi…</option>
                      {revisions.map((r) => (
                        <option key={r.rev} value={r.rev}>
                          r{r.rev} ·{" "}
                          {new Date(r.createdAt).toLocaleTimeString()}
                        </option>
                      ))}
                    </Select>
                  )}
                  {sel.kind === "file" && (
                    <small className="shrink-0 text-caption text-dim">
                      {fmtSize(content.size)}
                    </small>
                  )}
                </header>
                {diff ? (
                  <div aria-label="Diff vs revision">
                    <p className="mb-1.5 text-caption text-secondary">
                      vs r{diffRev}:{" "}
                      <b className="text-success">+{diff.added}</b>{" "}
                      <b className="text-danger">−{diff.removed}</b> lines
                    </p>
                    <pre className="overflow-x-auto font-mono text-[12.5px] leading-5">
                      {diff.ops.map((o, i) => (
                        <span
                          key={i}
                          className={`block ${
                            o.t === "+"
                              ? "bg-success/10 text-success"
                              : o.t === "-"
                                ? "bg-danger/10 text-danger"
                                : "text-muted"
                          }`}
                        >
                          {o.t === "+" ? "+" : o.t === "-" ? "−" : " "} {o.line}
                        </span>
                      ))}
                    </pre>
                  </div>
                ) : isMd && view === "rendered" ? (
                  <div className="mx-auto max-w-[760px] px-3 py-1">
                    <Markdown
                      text={content.content}
                      variant="doc"
                      renderCode={(code, lang) => (
                        <CodeBlock
                          code={code}
                          lang={langOf(lang) ?? "markdown"}
                        />
                      )}
                    />
                  </div>
                ) : (
                  <CodeBlock
                    code={content.content}
                    lang={langOf(selPath)}
                    filename={selPath ?? undefined}
                    lineNumbers
                    className="mx-1"
                  />
                )}
              </>
            )}
          {!sel && (
            <div className="flex h-full flex-col items-center justify-center gap-3">
              <File size={40} aria-hidden className="text-line-strong" />
              <p className="text-body text-dim">
                Select a file to preview it here.
              </p>
              <p className="max-w-[300px] text-center text-caption text-dim/70">
                Markdown renders rich; code gets syntax highlighting; images,
                SVG, HTML and PDF preview inline.
              </p>
            </div>
          )}
        </div>
      </div>
      {/* D199: konfirmasi delete file (pola ConfirmDialog seragam). */}
      <ConfirmDialog
        open={delTarget !== null}
        title="Delete file"
        message={
          <>
            Delete <b className="font-mono">{delTarget?.relPath}</b>?
            {delTarget && !binPreviewOf(delTarget.relPath) && (
              <span className="block pt-1">
                The previous text content is snapshotted to revisions and
                stays recoverable here.
              </span>
            )}
            {delTarget && binPreviewOf(delTarget.relPath) && (
              <span className="block pt-1">
                Binary files cannot be restored from revisions. Download
                first if you still need it.
              </span>
            )}
          </>
        }
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={() => {
          if (delTarget) void deleteFile(delTarget);
        }}
        onClose={() => {
          if (!deleting) setDelTarget(null);
        }}
      />
    </section>
  );
}

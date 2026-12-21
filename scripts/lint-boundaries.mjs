// Boundary checker (P0-QUA-3): aturan arsitektur yang tidak bisa dijamin
// Biome karena project-specific — dijalankan sebagai gerbang `lint`.
//   1. apps/web HANYA boleh import subpath @yuika/core/*, bukan root
//      (root menarik node:fs lewat src/index.ts — runtime server).
//   2. Export core yang TIDAK node-bound (dipakai web) harus bebas import
//      node:* di seluruh graf relatifnya; yang node-bound wajib ada di
//      daftar eksplisit di bawah + dilarang di-import web.
//   3. Ukuran file > 800 baris hanya untuk file di daftar pengecualian
//      (daftar ini HARUS menyusut — P2-QUA-1 memecah file-file itu).
// Exit code != 0 = pelanggaran (CI merah).
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const fail = (msg) => {
  console.error(`[boundary] ${msg}`);
  process.exitCode = 1;
};

// ── Rule 1: web tidak boleh import root @yuika/core ────────────────────────
const webDir = path.join(ROOT, "apps/web/src");
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}
const webFiles = walk(webDir);
const ROOT_IMPORT = /from\s+["']@yuika\/core["']/;
for (const f of webFiles) {
  const src = fs.readFileSync(f, "utf8");
  if (ROOT_IMPORT.test(src)) {
    fail(`apps/web tidak boleh import root "@yuika/core" (node:fs ikut terbawa ke bundel browser): ${path.relative(ROOT, f)} — pakai subpath exports (@yuika/core/project/diff, /design, /diagram, ...)`);
  }
}

// ── Rule 2: export core isomorphic harus bebas node:* ──────────────────────
// Export yang MEMANG node-bound (server-only). Web boleh pakai `import type`
// (dihapus saat kompilasi — tak pernah masuk bundel browser), TIDAK boleh
// import VALUE (runtime) darinya:
//   "."              root barrel (src/index.ts menarik runtime server penuh)
//   "./project/files" operasi filesystem (readdir/write)
//   "./design"       barrel design menyertakan store.ts (node:fs) — value
//                    import client WAJIB lewat "./design/client" (node-free)
//   "./env-file"     .env read/write + persist file Settings (fs+path);
//                    dipakai apps/api env-boot — server-only (D198)
const NODE_BOUND_EXPORTS = new Set([".", "./project/files", "./design", "./env-file"]);
const corePkg = JSON.parse(fs.readFileSync(path.join(ROOT, "packages/core/package.json"), "utf8"));
const exportsMap = corePkg.exports ?? {};
const rel = (p) => path.join(ROOT, "packages/core", p);
/** Sumber TS di-import pakai ekstensi .js (ESM); resolusi coba varian. */
function resolveImport(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const variants = [base];
  const ext = path.extname(spec);
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
    variants.push(base.slice(0, -ext.length) + ".ts", base.slice(0, -ext.length) + ".tsx");
  } else {
    variants.push(base + ".ts", base + ".tsx");
  }
  for (const v of variants) if (fs.existsSync(v) && fs.statSync(v).isFile()) return v;
  const asDir = fs.existsSync(base) && fs.statSync(base).isDirectory() ? base : null;
  if (asDir) {
    for (const idx of ["index.ts", "index.tsx"]) {
      const p2 = path.join(asDir, idx);
      if (fs.existsSync(p2)) return p2;
    }
  }
  return null;
}
function importGraph(entry) {
  const seen = new Set();
  const stack = [entry];
  const nodeImports = [];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const abs = resolveImport(file, m[1]);
      if (abs) stack.push(abs);
    }
    for (const m of src.matchAll(/(?:import|from)\s+["'](node:[^"']+)["']/g)) {
      nodeImports.push(`${path.relative(ROOT, file).split(path.sep).join("/")} → ${m[1]}`);
    }
  }
  return { files: seen, nodeImports };
}
for (const [subpath, target] of Object.entries(exportsMap)) {
  const entry = rel(target);
  if (!fs.existsSync(entry)) {
    fail(`export ${subpath} menunjuk file yang tidak ada: ${target}`);
    continue;
  }
  const { files, nodeImports } = importGraph(entry);
  if (NODE_BOUND_EXPORTS.has(subpath)) {
    if (nodeImports.length === 0) {
      console.warn(`[boundary] catatan: export "${subpath}" ada di daftar node-bound tapi grafnya bersih — pertimbangkan keluarkan dari daftar (file: ${files.size}).`);
    }
    continue; // node-bound diizinkan punya node:*, tapi web dilarang (Rule 2b)
  }
  if (nodeImports.length) {
    fail(`export "@yuika/core${subpath.slice(1)}" isomorphic (dipakai web) tapi grafnya menarik node:*: ${nodeImports.slice(0, 5).join("; ")}`);
  }
}

// Rule 2b: web tidak boleh import VALUE dari export node-bound (import type OK:
// dihapus saat kompilasi, tak pernah masuk bundel browser).
for (const f of webFiles) {
  const src = fs.readFileSync(f, "utf8");
  for (const m of src.matchAll(/import\s+(type\s+)?[\w$\s{},*]*?from\s+["']@yuika\/core([^"']*)["']/g)) {
    const isTypeOnly = !!m[1];
    const sub = m[2] ? `.${m[2]}` : ".";
    if (!isTypeOnly && NODE_BOUND_EXPORTS.has(sub)) {
      fail(`apps/web import VALUE dari export node-bound "@yuika/core${m[2]}" (pindah ke subpath node-free, mis. /design/client, atau jadikan import type): ${path.relative(ROOT, f).split(path.sep).join("/")}`);
    }
  }
}

// ── Rule 3: ukuran file > 800 baris = daftar pengecualian yang menyusut ────
const SIZE_EXCEPTIONS = new Set([
  "apps/web/src/components/DesignCanvas.tsx", // P2-QUA-1 urutan #1
  "apps/web/src/app/page.tsx",
  "packages/core/src/runtime.ts",
  "apps/web/src/components/CharacterStage.tsx",
  "apps/web/src/components/SettingsModal.tsx",
  "apps/web/src/components/McpPanel.tsx",
  "apps/web/src/components/FileTab.tsx",
  "apps/web/src/components/TaskDrawer.tsx",
  "packages/core/src/screen/manager.ts",
]);
const codeDirs = [
  path.join(ROOT, "packages/core/src"),
  path.join(ROOT, "packages/contracts/src"),
  path.join(ROOT, "packages/crypto/src"),
  path.join(ROOT, "packages/relay-client/src"),
  path.join(ROOT, "apps/web/src"),
  path.join(ROOT, "apps/api/src"),
];
const bigFiles = [];
for (const d of codeDirs) {
  for (const f of walk(d)) {
    if (f.includes("__tests__") || f.includes(".test.")) continue;
    const lines = fs.readFileSync(f, "utf8").split("\n").length;
    if (lines > 800) bigFiles.push([path.relative(ROOT, f).split(path.sep).join("/"), lines]);
  }
}
for (const [f] of bigFiles) {
  if (!SIZE_EXCEPTIONS.has(f)) {
    fail(`file > 800 baris di luar daftar pengecualian: ${f} — pecah modul atau tambahkan ke daftar dengan alasan (daftar harus menyusut, P2-QUA-1)`);
  }
}
for (const ex of SIZE_EXCEPTIONS) {
  if (!bigFiles.some(([f]) => f === ex)) {
    console.warn(`[boundary] pengecualian usang (file sudah <= 800 baris atau hilang) — hapus dari SIZE_EXCEPTIONS: ${ex}`);
  }
}
console.log(`[boundary] cek selesai: ${bigFiles.length} file besar (semua di daftar pengecualian), web=${webFiles.length} file, export core=${Object.keys(exportsMap).length}.`);

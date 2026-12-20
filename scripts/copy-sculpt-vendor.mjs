// D174: salin manifold-3d (manifold.js + manifold.wasm, Apache-2.0) ke
// apps/web/public/vendor/manifold — dimuat viewer web sebagai native ESM
// (bukan dibundel webpack: emscripten mengandung dynamic import
// "node:module" untuk cabang Node yang webpack tolak di bundle client).
// Dijalankan predev/prebuild (npm pre-hook) — sumber = node_modules,
// sehingga versi selalu sinkron dengan package.json @yuika/sculpt.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "node_modules", "manifold-3d");
const dst = path.join(root, "apps", "web", "public", "vendor", "manifold");

for (const f of ["manifold.js", "manifold.wasm"]) {
  const from = path.join(src, f);
  if (!fs.existsSync(from)) {
    console.error(`[copy-sculpt-vendor] missing ${from} — run npm install first`);
    process.exit(1);
  }
  fs.mkdirSync(dst, { recursive: true });
  fs.copyFileSync(from, path.join(dst, f));
  const kb = Math.round(fs.statSync(from).size / 1024);
  console.log(`[copy-sculpt-vendor] ${f} (${kb} KB) -> apps/web/public/vendor/manifold/`);
}

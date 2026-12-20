// D174: shim manifold-3d untuk bundle CLIENT web — kernel @yuika/sculpt
// meng-import manifold-3d secara statis (untuk Node), tapi file emscripten
// ESM memuat dynamic import "node:module" di cabang Node yang webpack
// tolak di bundle browser. Alias webpack (next.config.mjs) mengarahkan
// "manifold-3d" ke file ini; di runtime kita memuat manifold.js asli dari
// /vendor/manifold (native ESM, di-copy scripts/copy-sculpt-vendor.mjs)
// dengan webpackIgnore → wasm dimuat via import.meta.url relatif.
// Shape sama dengan manifold-3d: default export = factory() → Promise<module>.
type RawModule = Record<string, unknown>;

let modP: Promise<{ default: () => Promise<RawModule> }> | null = null;

export default function manifoldBrowserFactory(): Promise<RawModule> {
  const url = "/vendor/manifold/manifold.js";
  modP ??= (import(/* webpackIgnore: true */ url) as unknown) as Promise<{
    default: () => Promise<RawModule>;
  }>;
  return modP.then((m) => m.default());
}

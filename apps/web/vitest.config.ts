// vitest web: alias `@` → src (pola paths tsconfig) supaya unit test boleh
// menarik modul yang mengimpor via alias (mis. designAssets → @/lib/api).
// Environment node (default): fungsi DOM hanya dipakai runtime browser,
// unit test menyentuh bagian murni.
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});

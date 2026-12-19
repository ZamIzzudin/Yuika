// P1-QUA-3: dua lane test core.
// - vitest.config.ts (INI): unit — semua test KECUALI yang bergantung
//   dependency eksternal (docker: workshop/terminal; browser asli:
//   screen/qa). Cepat, tanpa Docker Desktop, tanpa Chrome/Edge.
// - vitest.integration.config.ts: lane terpisah, `npm run test:integration`.
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // P1-QUA-3: spawn proses fixture (fake adb/gh) di mesin terbebani bisa
    // melewati default 5 dtk — 20 dtk hanya batas atas, run sehat tetap cepat.
    testTimeout: 20_000,
    exclude: [
      ...configDefaults.exclude,
      "src/__tests__/workshop.test.ts",
      "src/__tests__/terminal.test.ts",
      "src/__tests__/screen.test.ts",
      "src/__tests__/qa.test.ts",
    ],
  },
});

// P1-QUA-3: lane integration — test yang butuh dependency eksternal:
// docker (workshop, terminal) dan browser asli via CDP (screen, qa;
// skipIf otomatis bila tak ada executable). Jalankan eksplisit:
// `npm run test:integration` (tidak ikut `npm test`/turbo test —
// Docker Desktop / browser tidak boleh jadi prasyarat suite unit).
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // P1-QUA-3: docker + browser asli — spawn/kontainer lambat saat terbebani.
    testTimeout: 45_000,
    include: [
      "src/__tests__/workshop.test.ts",
      "src/__tests__/terminal.test.ts",
      "src/__tests__/screen.test.ts",
      "src/__tests__/qa.test.ts",
    ],
  },
});

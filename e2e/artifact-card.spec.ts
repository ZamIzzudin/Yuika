// E2E D125: kartu artefak dok/report di chat (ala ChatGPT/Claude) + download
// file spesifik dari kartu.
// D127: kartu PERSIST - reload browser → buka ulang sesi → kartu tetap ada
// (dibangun ulang dari tool rows messages table, bukan event ekor saja).
import { expect, test } from "@playwright/test";

const MOCK = "http://127.0.0.1:3299";
const API = "http://127.0.0.1:3291";

test("D125: write_file reports/*.md → kartu artefak di chat + download", async ({ page, request }) => {
  test.setTimeout(120_000);

  // Script provider: turn 1 → write_file reports/summary.md; turn 2 (setelah
  // tool result) → teks final.
  await request.post(`${MOCK}/__script`, {
    data: [
      {
        toolCalls: [
          {
            id: "call_w1",
            name: "write_file",
            args: { path: "reports/summary.md", content: "# Summary\n\nLaporan uji kartu artefak.\n" },
          },
        ],
      },
      { text: "Laporan selesai, tersimpan di reports/summary.md." },
    ],
  });

  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`ArtifactCard ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Maestro Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  await page.getByPlaceholder(/Describe a task/).fill("Tulis ringkasan ke reports/summary.md");
  await page.keyboard.press("Enter");

  // Kartu artefak muncul (judul + nama file + path) setelah write_file tereksekusi.
  // Path muncul di kartu DAN di teks final → pakai .first() (strict mode).
  await expect(page.getByText("Maestro Yui created an artifact")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("reports/summary.md").first()).toBeVisible();
  await expect(page.getByText("Laporan selesai, tersimpan di reports/summary.md.")).toBeVisible({ timeout: 60_000 });

  // Download dari kartu: event download dengan nama file yang benar.
  const dlPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).first().click();
  const dl = await dlPromise;
  expect(dl.suggestedFilename()).toBe("summary.md");

  // Data layer: events sesi memuat tool.call/tool.result write_file (replay
  // hydration kartu berasal dari window event ekor ini).
  const list = (await (await request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const proj = list.projects.find((p) => p.name.startsWith("ArtifactCard"));
  expect(proj).toBeTruthy();

  // ---- D127: persistence. Reload browser (state hilang) → buka project →
  // sesi terbaru dibuka ulang → kartu artefak HARUS tetap ada (hydration dari
  // tool rows messages table), tombol download masih berfungsi.
  await page.reload();
  await expect(page.getByRole("button", { name: proj!.name, exact: false }).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: proj!.name, exact: false }).first().click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Maestro Yui created an artifact")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("reports/summary.md").first()).toBeVisible();
  await expect(page.getByText("Laporan selesai, tersimpan di reports/summary.md.")).toBeVisible({ timeout: 30_000 });
  const dl2 = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).first().click();
  const d2 = await dl2;
  expect(d2.suggestedFilename()).toBe("summary.md");
});

test("D145: attach_artifact hasil build (APK) → kartu artefak + download", async ({ page, request }) => {
  test.setTimeout(120_000);

  // Simulasi loop build: turn 1 → terminal/build menulis APK (via write_file
  // ke reports/, bebas approval), turn 2 → persona attach_artifact menandai
  // file build sebagai artefak, turn 3 → teks final.
  await request.post(`${MOCK}/__script`, {
    data: [
      {
        toolCalls: [
          {
            id: "call_b1",
            name: "write_file",
            args: { path: "reports/app-debug.apk", content: "PK-fake-android-binary-0123456789" },
          },
        ],
      },
      {
        toolCalls: [
          {
            id: "call_b2",
            name: "attach_artifact",
            args: { path: "reports/app-debug.apk", note: "debug build" },
          },
        ],
      },
      { text: "Build selesai. APK tersedia sebagai artefak." },
    ],
  });

  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`ArtBuild ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Maestro Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  await page.getByPlaceholder(/Describe a task/).fill("Build APK dan lampirkan artefaknya");
  await page.keyboard.press("Enter");

  // Kartu artefak APK (dedupe path sama dari write_file + attach) + download.
  await expect(page.getByText("Maestro Yui created an artifact")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("app-debug.apk").first()).toBeVisible();
  await expect(page.getByText("Build selesai. APK tersedia sebagai artefak.")).toBeVisible({ timeout: 60_000 });
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).first().click();
  expect((await dl).suggestedFilename()).toBe("app-debug.apk");
});

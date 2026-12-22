// E2E D203: thinking = indikator + modal saja. Accordion reasoning di area
// pesan dan pill biru dekat composer DIHAPUS total; indikator avatar + tiga
// titik hijau kini <button> (klik/Enter/Space buka modal); modal menampilkan
// teks live + timer + riwayat waktu per iterasi (historical timing); Escape
// menutup dan fokus kembali ke indikator; modal tidak terbuka otomatis.
import { expect, test } from "@playwright/test";

const MOCK = "http://127.0.0.1:3299";

test("D203: indikator thinking + modal (tanpa accordion/pill) + riwayat waktu", async ({
  page,
  request,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  // Turn 1 (cepat, dengan reasoning) — selesai → entri riwayat pertama.
  // Turn 2 (delay 8s) — jendela busy utk interaksi indikator/modal.
  await request.post(`${MOCK}/__script`, {
    data: [
      { reasoning: "merenung seribu hal", text: "Jawaban pertama siap." },
      { delayMs: 8000, reasoning: "menimbang pilihan kedua", text: "Jawaban kedua siap." },
    ],
  });

  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`ThinkLive ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  const ta = page.getByPlaceholder(/Describe a task/);
  await expect(ta).toBeVisible({ timeout: 30_000 });

  // ---- Turn 1: selesai; tidak ada accordion thinking di percakapan ----
  await ta.click();
  await ta.type("pertanyaan pertama");
  await ta.press("Enter");
  await expect(page.getByText("Jawaban pertama siap.")).toBeVisible({ timeout: 30_000 });
  await expect(ta).toBeEnabled({ timeout: 15_000 });
  // accordion lama (details "Thinking… (N chars)") TIDAK ada lagi di
  // area percakapan (details lain di luar chat tidak relevan)
  await expect(page.getByTestId("chat-scroll").locator("details")).toHaveCount(0);
  // indikator TIDAK tampil saat idle (tidak ada ruang kosong)
  await expect(page.getByRole("button", { name: "Show thinking progress" })).toBeHidden();

  // ---- Turn 2: indikator muncul selama agent bekerja ----
  await ta.click();
  await ta.type("pertanyaan kedua");
  await ta.press("Enter");
  const indicator = page.getByRole("button", { name: "Show thinking progress" });
  await expect(indicator).toBeVisible({ timeout: 10_000 });

  // indikator = tombol kecil (bukan bar lebar pill lama): lebar < 300px,
  // tinggi >= 44px (area klik minimal), tanpa teks "Thinking"
  const ib = await indicator.boundingBox();
  expect(ib).toBeTruthy();
  expect(ib!.width).toBeLessThan(300);
  expect(ib!.height).toBeGreaterThanOrEqual(44);
  await expect(indicator).not.toContainText("Thinking");

  // modal TIDAK terbuka otomatis
  await expect(page.getByRole("dialog", { name: /thinking/ })).toBeHidden();

  // ---- klik indikator → modal terbuka, teks live + timer + riwayat ----
  await indicator.click();
  const modal = page.getByRole("dialog", { name: /thinking/ });
  await expect(modal).toBeVisible();
  // teks reasoning yang diterima SEBELUM modal dibuka tetap tampil
  await expect(modal.getByText("merenung seribu hal", { exact: false })).toBeVisible();
  // DEBUG
  await page.waitForTimeout(500);
  // riwayat waktu iterasi turn 1: baris durasi + jam + ekor prompt
  await expect(modal.getByText("Iteration timing (latest first)")).toBeVisible();
  await expect(modal.getByText("pertanyaan pertama")).toBeVisible();

  // ---- Escape menutup modal; fokus kembali ke indikator ----
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  const focused = await page.evaluate(
    () => document.activeElement?.getAttribute("aria-label") ?? "",
  );
  expect(focused).toBe("Show thinking progress");

  // ---- Enter (indikator fokus) membuka kembali modal ----
  await page.keyboard.press("Enter");
  await expect(modal).toBeVisible();

  // agent selesai saat modal terbuka → modal TETAP terbuka
  await expect(page.getByText("Jawaban kedua siap.")).toBeVisible({ timeout: 30_000 });
  await expect(modal).toBeVisible();
  // footer riwayat kini memuat 2 iterasi (turn 2 sudah tercatat)
  await expect(modal.locator("li")).toHaveCount(2, { timeout: 10_000 });

  // ---- tombol X menutup ----
  await modal.getByRole("button", { name: "Close thinking" }).click();
  await expect(modal).toBeHidden();

  // indikator hilang setelah agent selesai
  await expect(indicator).toBeHidden({ timeout: 10_000 });

  const bad = errors.filter(
    (e) => !/favicon|net::ERR|Failed to load resource.*(png|woff|ico)/i.test(e),
  );
  expect(bad).toEqual([]);
});

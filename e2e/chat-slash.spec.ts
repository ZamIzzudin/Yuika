// E2E D130: suggestion skill "/<slug>" di composer chat. Ketik "/" → popup
// skill persona (slug + nama + deskripsi); Enter/Tab/klik memilih → token
// jadi "/<slug> "; pesan berawalan "/<slug>" dikirim apa adanya (runtime
// core mem-parse & meng-inject body SKILL.md utk turn itu, diuji unit di
// core/__tests__/loop.test.ts). "/" tak dikenal = karakter biasa.
import { expect, test } from "@playwright/test";

const MOCK = "http://127.0.0.1:3299";

test("D130: slash suggestion skill + pemanggilan via /slug", async ({ page, request }) => {
  test.setTimeout(120_000);
  const r = await request.post(`${MOCK}/__script`, { data: [{ text: "Skill siap dipakai." }] });
  expect(r.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`SlashSkill ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  const ta = page.getByPlaceholder(/Describe a task/);

  // 1. ketik "/" → popup suggestion skill persona (slug + nama + deskripsi)
  await ta.click();
  await ta.type("/");
  const box = page.getByRole("listbox", { name: "Skill suggestions" });
  await expect(box).toBeVisible();
  await expect(box.getByRole("option").first()).toBeVisible();
  expect(await box.getByRole("option").count()).toBeGreaterThanOrEqual(5); // Picasso: 14 skill bundled
  // baris memuat slug mono + judul manusiawi + deskripsi singkat
  // (D172: diagram-maker kini skill bundled pertama semua persona)
  const row = box.getByRole("option").first();
  await expect(row).toContainText("/diagram-maker");
  await expect(row).toContainText("Diagram Maker");

  // 2. filter "/design-canvas" → tinggal design-canvas-basics
  await ta.type("design-canvas");
  await expect(box.getByRole("option")).toHaveCount(1);
  await expect(box.getByRole("option").first()).toContainText("design-canvas-basics");

  // 3. Enter memilih → token lengkap + spasi, popup tertutup
  await ta.press("Enter");
  await expect(box).toBeHidden();
  await expect(ta).toHaveValue("/design-canvas-basics ");

  // 4. task + kirim → bubble user memuat pemanggilan skill, turn selesai
  await ta.type("buat tombol primary");
  await ta.press("Enter");
  await expect(page.getByText("buat tombol primary")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Skill siap dipakai.")).toBeVisible({ timeout: 30_000 });

  // 5. "/" tak dikenal → tanpa popup (karakter biasa, diteruskan literal)
  await ta.type("/zzz-tidak-ada ");
  await expect(page.getByRole("listbox", { name: "Skill suggestions" })).toBeHidden();
});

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

// E2E D178: multi-skill per prompt + scroll chat. (1) Popup suggestion
// skill muncul untuk token "/…" di mana pun (bukan hanya awal prompt) —
// bisa menumpuk dua skill dalam satu prompt; (2) buka tab Chat → auto di
// chat terbaru (bawah); (3) scroll ke atas → tombol chevron "Scroll to
// bottom" muncul → klik → kembali ke bawah; (4) pindah tab Files lalu
// balik Chat → tetap di bawah.
test("D178: multi-skill + scroll-to-bottom", async ({ page, request }) => {
  test.setTimeout(120_000);
  const replies = ["1", "2", "3", "4", "5", "6"].map((t) => ({ text: `reply ${t}` }));
  const r = await request.post(`${MOCK}/__script`, { data: replies });
  expect(r.ok()).toBeTruthy();

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`D178 ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  const ta = page.getByPlaceholder(/Describe a task/);
  await expect(ta).toBeVisible({ timeout: 30_000 });

  // 1. token pertama di awal prompt
  await ta.click();
  await ta.type("/design-canvas-basics ");
  // 2. token KEDUA di tengah teks: teks task dulu, lalu "/" → popup muncul
  await ta.type("ringkas lalu ");
  await ta.type("/");
  const box = page.getByRole("listbox", { name: "Skill suggestions" });
  await expect(box).toBeVisible();
  await ta.type("typ");
  await expect(box.getByRole("option")).toHaveCount(1);
  await expect(box.getByRole("option").first()).toContainText("typography-basics");
  await ta.press("Enter");
  // teks task & token pertama tetap utuh; token kedua nempel di belakangnya
  await expect(ta).toHaveValue("/design-canvas-basics ringkas lalu /typography-basics ");

  // 3. kirim → bubble user berisi DUA pemanggilan skill (injeksi body
  //    dijamin unit core; e2e fokus UX composer).
  await ta.press("Enter");
  await expect(page.getByText("/design-canvas-basics ringkas lalu /typography-basics")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("reply 1")).toBeVisible({ timeout: 30_000 });

  // isi chat sampai bisa discroll (viewport pendek + beberapa turn).
  await page.setViewportSize({ width: 1600, height: 560 });
  for (let i = 2; i <= 6; i++) {
    await ta.fill(`pesan ${i}`);
    await ta.press("Enter");
    await expect(page.getByText(`reply ${i}`)).toBeVisible({ timeout: 30_000 });
  }
  const scroller = page.getByTestId("chat-scroll");
  const nearBottom = () =>
    scroller.evaluate((e) => e.scrollHeight - (e as HTMLElement).scrollTop - (e as HTMLElement).clientHeight < 160);
  await expect.poll(nearBottom, { timeout: 5000 }).toBe(true);

  // 4. scroll ke atas → tombol chevron muncul (aria-label a11y).
  await scroller.evaluate((e) => {
    (e as HTMLElement).scrollTop = 0;
  });
  const fab = page.getByRole("button", { name: "Scroll to bottom" });
  await expect(fab).toBeVisible({ timeout: 5000 });
  await fab.click();
  await expect.poll(nearBottom, { timeout: 5000 }).toBe(true);
  await expect(fab).toBeHidden();

  // 5. scroll ke atas lagi → pindah tab Files → balik Chat → otomatis
  //    nempel bawah (posisi scroll lama dibuang).
  await scroller.evaluate((e) => {
    (e as HTMLElement).scrollTop = 0;
  });
  await expect(fab).toBeVisible({ timeout: 5000 });
  await page.getByRole("tab", { name: "Files" }).click();
  await page.getByRole("tab", { name: /Chat/ }).click();
  await expect.poll(nearBottom, { timeout: 5000 }).toBe(true);
  await expect(fab).toBeHidden();
});

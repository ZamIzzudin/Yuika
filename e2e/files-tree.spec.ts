// E2E D125/D126: tab Files dengan file BANYAK.
// - Pane tree scroll internal (bukan nested double-scroll) → baris terakhir
//   bisa discroll sampai terlihat.
// - Walker BFS + cap PER-DIREKTORI: folder raksasa dipotong 500 anak dengan
//   indikator eksplisit per-folder + notice global (bukan senyap).
// File dibuat langsung via fs ke workspace e2e (cepat, tanpa 2000 HTTP POST).
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const API = "http://127.0.0.1:3291";
const WS = "e2e/.tmp/ws";

test("D126: folder 2100 file → cap 500 per-direktori + indikator + scroll penuh", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`TreeCut ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const list = (await (await request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const proj = list.projects.find((p) => p.name.startsWith("TreeCut"));
  const pid = proj!.id;

  // 2100 file dalam satu folder → melewati cap per-direktori (500).
  const bulk = path.join(WS, "projects", pid, "bulk");
  fs.mkdirSync(bulk, { recursive: true });
  for (let i = 0; i < 2100; i++) fs.writeFileSync(path.join(bulk, `f${i}.md`), `# f${i}\n`);

  await page.getByRole("button", { name: "Maestro Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  await page.getByRole("tab", { name: "Files" }).click();
  const tree = page.getByRole("tree");
  await expect(tree).toBeVisible();

  // Baris pertama muncul (fetch tree selesai) + folder bulk auto-open.
  await expect(page.getByRole("button", { name: "f0.md" })).toBeVisible({ timeout: 20_000 });

  // Notice global (di atas daftar) + indikator per-folder (di dalam bulk).
  const note = tree.getByRole("note").first();
  await expect(note).toBeVisible();
  await expect(tree.getByRole("note").filter({ hasText: "Showing the first" })).toBeVisible();

  // Geometry: pane tree scroll internal, bukan overflow di parent drawer.
  // D199: hitung HANYA baris utama — tombol aksi per-file (aria-label) ikut
  // querySelectorAll('button') jika tanpa filter.
  const geo = await tree.evaluate((el) => {
    const rows = el.querySelectorAll('button:not([aria-label])');
    return {
      rowCount: rows.length,
      scrollH: el.scrollHeight,
      clientH: el.clientHeight,
      internalScroll: el.scrollHeight > el.clientHeight,
      bottomBelowViewport: el.getBoundingClientRect().bottom > window.innerHeight,
    };
  });
  expect(geo.rowCount).toBeGreaterThanOrEqual(400); // cap 500 anak bulk tampil
  expect(geo.rowCount).toBeLessThan(600); // terpotong, bukan semua 2100
  expect(geo.internalScroll).toBe(true);
  expect(geo.bottomBelowViewport).toBe(false); // pane TIDAK meluber melewati viewport

  // Scroll ke dasar → baris terakhir terlihat penuh (komplain user: list
  // "terpotong" tak bisa discroll penuh).
  await tree.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const lastVisible = await tree.evaluate((el) => {
    const rows = el.querySelectorAll('button:not([aria-label])');
    const last = rows[rows.length - 1] as HTMLElement;
    const box = last.getBoundingClientRect();
    const pane = el.getBoundingClientRect();
    return { name: last.textContent, visible: box.top >= pane.top && box.bottom <= pane.bottom };
  });
  expect(lastVisible.visible).toBe(true);
  // Baris terakhir = project.yaml (file root, sort dirs-dulu) atau file bulk;
  // yang penting TERAKHIR di pane terlihat penuh setelah scroll.
  expect(String(lastVisible.name)).toMatch(/f\d+\.md|project\.yaml/);
});

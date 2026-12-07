// E2E D125: tab Files dengan file BANYAK.
// - Pane tree scroll internal (bukan nested double-scroll) → baris terakhir
//   bisa discroll sampai terlihat.
// - Tree > 2000 entri → notice truncation EKSPLISIT di ATAS daftar (dulu
//   pemotongan terjadi senyap mid-list).
// File dibuat langsung via fs ke workspace e2e (cepat, tanpa 2000 HTTP POST).
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const API = "http://127.0.0.1:3291";
const WS = "e2e/.tmp/ws";

test("D125: tree 2100 file → scroll internal penuh + notice truncated", async ({ page, request }) => {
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

  // 2100 file dalam satu folder → melewati batas 2000 entri tree.
  const bulk = path.join(WS, "projects", pid, "bulk");
  fs.mkdirSync(bulk, { recursive: true });
  for (let i = 0; i < 2100; i++) fs.writeFileSync(path.join(bulk, `f${i}.md`), `# f${i}\n`);

  await page.getByRole("button", { name: "Maestro Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  await page.getByRole("tab", { name: "Files" }).click();
  const tree = page.getByRole("tree");
  await expect(tree).toBeVisible();

  // Baris pertama + folder bulk muncul (fetch tree selesai).
  await expect(page.getByRole("button", { name: "f0.md" })).toBeVisible({ timeout: 20_000 });

  // Notice truncation terlihat TANPA scroll (dipindah ke atas daftar).
  const note = tree.getByRole("note");
  await expect(note).toBeVisible();
  await expect(note).toContainText("2000 entries");

  // Geometry: pane tree scroll internal, bukan overflow di parent drawer.
  const geo = await tree.evaluate((el) => {
    const rows = el.querySelectorAll("button");
    return {
      rowCount: rows.length,
      scrollH: el.scrollHeight,
      clientH: el.clientHeight,
      internalScroll: el.scrollHeight > el.clientHeight,
      bottomBelowViewport: el.getBoundingClientRect().bottom > window.innerHeight,
    };
  });
  expect(geo.rowCount).toBeGreaterThanOrEqual(1900); // ~2000 entri termuat
  expect(geo.rowCount).toBeLessThan(2100); // tapi terpotong (bukan semua)
  expect(geo.internalScroll).toBe(true);
  expect(geo.bottomBelowViewport).toBe(false); // pane TIDAK lubrit melewati viewport

  // Scroll ke dasar → baris terakhir terlihat penuh (komplain user: list
  // "terpotong" tak bisa discroll penuh).
  await tree.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const lastVisible = await tree.evaluate((el) => {
    const rows = el.querySelectorAll("button");
    const last = rows[rows.length - 1] as HTMLElement;
    const box = last.getBoundingClientRect();
    const pane = el.getBoundingClientRect();
    return { name: last.textContent, visible: box.top >= pane.top && box.bottom <= pane.bottom };
  });
  expect(lastVisible.visible).toBe(true);
  // Nama baris terakhir: file bulk apa pun (urutan tampil = sort ulang dari
  // walk readdir; yang penting baris TERAKHIR di pane terlihat penuh + total
  // baris < 2100 karena truncation).
  expect(String(lastVisible.name)).toMatch(/f\d+\.md/);
});

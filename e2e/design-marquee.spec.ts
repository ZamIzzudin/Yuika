// D139: interaksi kanvas ala Figma — marquee multi-select (drag di area
// kosong) + pan via Space (atau middle-click). Verifikasi perilaku:
// - drag kosong di dalam layar = marquee → komponen (frame) terpilih
//   sebagai UNIT (rows layers bg-accent/25), bukan anak terdalam.
// - drag setelah marquee menggerakkan SEMUA terpilih (posisi via API file).
// - Space ditahan + drag = pan (bbox warna di layar bergeser); drag kosong
//   TANPA space tidak lagi mem-pan (bbox tetap).
// - klik objek yang sudah terpilih tidak me-reset seleksi (paritas Figma).
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";
const FILE_ID = "marquee1";

function buildFile(): object {
  const card = (id: string, name: string, x: number, fill: string): unknown => ({
    id,
    name,
    type: "frame",
    x,
    y: 100,
    width: 100,
    height: 120,
    fills: [{ color: fill, opacity: 1 }],
    parentId: "scr",
    children: [`${id}bg`, `${id}tx`],
  });
  return {
    id: FILE_ID,
    name: "MarqueeDemo",
    projectId: null,
    revn: 1,
    updatedAt: Date.now(),
    pages: [
      {
        id: "p1",
        name: "Page 1",
        background: "#0a0a0e",
        roots: ["scr"],
        shapes: {
          scr: {
            id: "scr",
            name: "Screen",
            type: "frame",
            x: 0,
            y: 0,
            width: 390,
            height: 844,
            fills: [{ color: "#16161c", opacity: 1 }],
            parentId: null,
            children: ["card1", "card2", "card3"],
            isScreen: true,
          },
          card1: card("card1", "Card 1", 20, "#2dd4bf"),
          card2: card("card2", "Card 2", 145, "#a78bfa"),
          card3: card("card3", "Card 3", 270, "#f59e0b"),
          card1bg: { id: "card1bg", name: "bg", type: "rect", x: 0, y: 0, width: 100, height: 120, fills: [{ color: "#2dd4bf", opacity: 1 }], parentId: "card1" },
          card1tx: { id: "card1tx", name: "title", type: "text", x: 8, y: 8, width: 80, height: 20, text: "One", fontSize: 14, color: "#101014", fills: [], parentId: "card1" },
          card2bg: { id: "card2bg", name: "bg", type: "rect", x: 0, y: 0, width: 100, height: 120, fills: [{ color: "#a78bfa", opacity: 1 }], parentId: "card2" },
          card2tx: { id: "card2tx", name: "title", type: "text", x: 8, y: 8, width: 80, height: 20, text: "Two", fontSize: 14, color: "#101014", fills: [], parentId: "card2" },
          card3bg: { id: "card3bg", name: "bg", type: "rect", x: 0, y: 0, width: 100, height: 120, fills: [{ color: "#f59e0b", opacity: 1 }], parentId: "card3" },
          card3tx: { id: "card3tx", name: "title", type: "text", x: 8, y: 8, width: 80, height: 20, text: "Three", fontSize: 14, color: "#101014", fills: [], parentId: "card3" },
        },
      },
    ],
  };
}

/** Posisi layar (canvas-local) bbox warna target. */
async function bboxOf(page: import("@playwright/test").Page, rgb: [number, number, number]): Promise<{ x0: number; x1: number; y0: number; y1: number }> {
  return page.evaluate((c) => {
    const cv = Array.from(document.querySelectorAll("canvas")).pop() as HTMLCanvasElement;
    const g = cv.getContext("2d")!;
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    const isC = (i: number) =>
      Math.abs(d[i]! - c[0]) < 30 && Math.abs(d[i + 1]! - c[1]) < 30 && Math.abs(d[i + 2]! - c[2]) < 30;
    let x0 = 1e9,
      x1 = -1e9,
      y0 = 1e9,
      y1 = 0;
    for (let y = 0; y < cv.height; y++)
      for (let x = 0; x < cv.width; x++)
        if (isC((y * cv.width + x) * 4)) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    return { x0, x1, y0, y1 };
  }, rgb);
}

async function openDesign(page: import("@playwright/test").Page): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`Marquee ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  fs.mkdirSync(path.join(WS, "design"), { recursive: true });
  fs.writeFileSync(path.join(WS, "design", `${FILE_ID}.json`), JSON.stringify(buildFile()));
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Design" }).click();
  await expect(page.locator("canvas").last()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2000); // font async + fitView
}

/** Drag mouse (screen coords, canvas-relative → absolute). */
async function dragCanvas(page: import("@playwright/test").Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const bb = await page.locator("canvas").last().boundingBox();
  if (!bb) throw new Error("canvas not found");
  await page.mouse.move(bb.x + from.x, bb.y + from.y);
  await page.mouse.down();
  await page.mouse.move(bb.x + to.x, bb.y + to.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(600);
}

test("D139: marquee multi-select memilih komponen sebagai unit + drag menggerakkan semua terpilih", async ({ page }) => {
  test.setTimeout(120_000);
  await openDesign(page);
  const shapesFile = path.join(WS, "design", "marquee1.json");

  const teal = await bboxOf(page, [45, 212, 191]);
  const purple = await bboxOf(page, [167, 139, 250]);
  expect(teal.x0).toBeGreaterThan(0);
  // marquee: mulai 5px kiri-atas kartu teal (area kosong DI DALAM layar:
  // layar mulai 20*zoom px lebih kiri; klik background layar + drag =
  // marquee ala Figma, klik singkat = pilih layar) supaya konteks = layar,
  // sapu sampai tepi kanan kartu ungu; eksposur oranye dihindari.
  const mx0 = teal.x0 - 5;
  const my0 = teal.y0 - 5;
  const mx1 = purple.x1 - 3;
  const my1 = teal.y1 + 5;
  await dragCanvas(page, { x: mx0, y: my0 }, { x: mx1, y: my1 });

  // dua komponen terpilih (rows layers bg-accent/25) — kartu 3 tidak.
  await expect(page.locator('[class*="bg-accent/25"]')).toHaveCount(2);
  await page.waitForTimeout(2500); // tunggu autosave flush
  const mid = JSON.parse(fs.readFileSync(shapesFile, "utf8")) as { pages: Array<{ shapes: Record<string, { x: number }> }> };
  console.log("shapes after marquee:", JSON.stringify({ c1: mid.pages[0]!.shapes.card1!.x, c2: mid.pages[0]!.shapes.card2!.x, c3: mid.pages[0]!.shapes.card3!.x }));

  // klik-drag kartu ungu (bagian dari seleksi) → semua terpilih ikut.
  // Klik TIDAK me-reset seleksi (paritas Figma) meski kena child shape.
  // Drag pendek (+40 screen px): pusat kartu ungu tetap di luar bounds
  // kartu oranye supaya auto-parent D92 tidak menest kartu (fokus test:
  // multi-move, bukan reparenting).
  await dragCanvas(page, { x: (purple.x0 + purple.x1) / 2, y: (purple.y0 + purple.y1) / 2 }, { x: (purple.x0 + purple.x1) / 2 + 40, y: (purple.y0 + purple.y1) / 2 });

  // Verifikasi via state file (autosave PUT): delta kartu teal & ungu sama,
  // oranye tak tersentuh. Lebih deterministik daripada piksel (bbox warna
  // bisa terdistorsi overlap z-order kartu).
  let moved = false;
  for (let i = 0; i < 20 && !moved; i++) {
    await page.waitForTimeout(500);
    const j = JSON.parse(fs.readFileSync(shapesFile, "utf8")) as { pages: Array<{ shapes: Record<string, { x: number }> }> };
    const sh = j.pages[0]!.shapes;
    moved = (sh.card1!.x !== 20 && sh.card2!.x !== 145) || sh.card3!.x !== 270;
  }
  expect(moved).toBe(true);
  const j = JSON.parse(fs.readFileSync(shapesFile, "utf8")) as { pages: Array<{ shapes: Record<string, { x: number }> }> };
  const sh = j.pages[0]!.shapes;
  const d1 = sh.card1!.x - 20;
  const d2 = sh.card2!.x - 145;
  console.log("final deltas:", JSON.stringify({ d1, d2, c3: sh.card3!.x, c1x: sh.card1!.x, c2x: sh.card2!.x }));
  expect(d1).toBeGreaterThan(20); // benar-benar bergeser
  expect(Math.abs(d1 - d2)).toBeLessThanOrEqual(2); // bergeser BERSAMA
  expect(sh.card3!.x).toBe(270); // di luar seleksi: tak tersentuh

  // klik kartu ungu SEKALI lagi (sudah dalam seleksi): seleksi tetap 2
  const purple2 = await bboxOf(page, [167, 139, 250]);
  const px = (purple2.x0 + purple2.x1) / 2;
  const py = (purple2.y0 + purple2.y1) / 2;
  const bb = await page.locator("canvas").last().boundingBox();
  await page.mouse.click(bb!.x + px, bb!.y + py);
  await page.waitForTimeout(300);
  await expect(page.locator('[class*="bg-accent/25"]')).toHaveCount(2);
});

test("D139: Space ditahan + drag = pan; drag kosong tanpa space tidak mem-pan", async ({ page }) => {
  test.setTimeout(120_000);
  await openDesign(page);
  const before = await bboxOf(page, [45, 212, 191]);
  expect(before.x0).toBeGreaterThan(0);

  // drag di area kosong (dalam layar) TANPA space → marquee, bukan pan:
  // bbox warna tidak bergeser.
  await dragCanvas(page, { x: 30, y: Math.max(6, before.y0 - 60) }, { x: 200, y: before.y0 - 20 });
  const afterMarquee = await bboxOf(page, [45, 212, 191]);
  expect(Math.abs(afterMarquee.x0 - before.x0)).toBeLessThan(4);

  // Space + drag dari pusat kanvas → pan: bbox bergeser signifikan
  // (arah ikut drag; besaran = delta screen px).
  const bb = await page.locator("canvas").last().boundingBox();
  await page.keyboard.down("Space");
  await page.mouse.move(bb!.x + bb!.width / 2, bb!.y + bb!.height / 2);
  await page.mouse.down();
  await page.mouse.move(bb!.x + bb!.width / 2 + 220, bb!.y + bb!.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  await page.waitForTimeout(400);
  const afterPan = await bboxOf(page, [45, 212, 191]);
  expect(Math.abs(afterPan.x0 - before.x0)).toBeGreaterThan(100);
  // kursor grab saat space ditahan (cursor-grab pada canvas).
  await page.keyboard.down("Space");
  await page.waitForTimeout(200);
  const cls = await page.locator("canvas").last().getAttribute("class");
  await page.keyboard.up("Space");
  expect(cls).toContain("cursor-grab");
});

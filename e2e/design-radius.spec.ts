// D137: radius harus terlihat di canvas di ZOOM APAPUN — paritas "Try it".
// Bug user: border radius terlihat kotak saat canvas zoom-out jauh, normal
// saat zoom-in; prototype (Try it) selalu benar. Akar: DesignCanvas memakai
// `Math.min(shape.radius, w/2, h/2) * zoom` dengan w/h yang SUDAH ×zoom —
// clamp campur unit, lalu dikali zoom LAGI → radius menyusut ~zoom² →
// subpixel → kotak. Fix: clamp di unit world (shape.*) baru ×zoom sekali.
// Bonus D137: children frame di-clip ke bentuk rounded (paritas prototype
// overflow:hidden + borderRadius) — ubah radius frame dengan child
// full-bleed kini terlihat di canvas.
// Metode: seed file, set Radius via props panel, sampling piksel canvas:
// cek 4 sudut bbox warna shape — rounded → sudut bukan warna shape.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

function buildFile(id: string): object {
  return {
    id,
    name: "RadiusDemo",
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
            height: 660,
            fills: [{ color: "#16161c", opacity: 1 }],
            parentId: null,
            children: ["myrect", "tile", "card"],
            isScreen: true,
          },
          myrect: {
            id: "myrect",
            name: "myrect",
            type: "rect",
            x: 40,
            y: 60,
            width: 300,
            height: 160,
            fills: [{ color: "#2dd4bf", opacity: 1 }],
            parentId: "scr",
          },
          tile: {
            id: "tile",
            name: "tile",
            type: "rect",
            x: 40,
            y: 260,
            width: 340,
            height: 340,
            fills: [{ color: "#a78bfa", opacity: 1 }],
            parentId: "scr",
          },
          card: {
            id: "card",
            name: "card",
            type: "frame",
            x: 40,
            y: 560,
            width: 358,
            height: 96,
            fills: [{ color: "#f59e0b", opacity: 1 }],
            parentId: "scr",
            children: ["bg"],
          },
          bg: {
            id: "bg",
            name: "bg",
            type: "rect",
            x: 0,
            y: 0,
            width: 358,
            height: 96,
            fills: [{ color: "#f59e0b", opacity: 1 }],
            parentId: "card",
          },
        },
      },
    ],
  };
}

/**
 * Cek 4 sudut bbox warna target (kotak 5×5 tiap sudut): shape rounded
 * → sudut di luar busur → mayoritas piksel bukan warna target (gelap /
 * handle / AA). Shape kotak → sudut penuh warna target. Robust di zoom
 * apapun karena relatif terhadap bbox sendiri, bukan koordinat absolut.
 * Return "cut=N/4" (N = jumlah sudut terpotong).
 */
function cornerCut(args: { rgb: [number, number, number] }): string {
  const { rgb } = args;
  const cvs = document.querySelectorAll("canvas");
  const cv = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
  if (!cv) return "cut=0/4 no-canvas";
  const g = cv.getContext("2d")!;
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const isC = (i: number) =>
    Math.abs(d[i]! - rgb[0]) < 30 && Math.abs(d[i + 1]! - rgb[1]) < 30 && Math.abs(d[i + 2]! - rgb[2]) < 30;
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
  if (x0 === 1e9) return "cut=0/4 not-found";
  const corners: Array<[number, number]> = [
    [x0, y0],
    [x1 - 2, y0],
    [x0, y1 - 2],
    [x1 - 2, y1 - 2],
  ];
  let cut = 0;
  for (const [cx, cy] of corners) {
    let hit = 0;
    for (let y = cy; y < cy + 3; y++)
      for (let x = cx; x < cx + 3; x++) if (isC((y * cv.width + x) * 4)) hit++;
    if (hit < 5) cut++;
  }
  return `cut=${cut}/4`;
}

const cutCount = (s: string): number => {
  const m = /cut=(\d)/.exec(s);
  return m ? Number(m[1]) : 0;
};
const assertRounded = (s: string): void => {
  expect(cutCount(s)).toBeGreaterThanOrEqual(3);
};
const assertSquare = (s: string): void => {
  expect(cutCount(s)).toBeLessThanOrEqual(1);
};

async function openDesign(page: import("@playwright/test").Page): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`Radius ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  fs.mkdirSync(path.join(WS, "design"), { recursive: true });
  fs.writeFileSync(path.join(WS, "design", "radiusdemo1.json"), JSON.stringify(buildFile("radiusdemo1")));
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Design" }).click();
  await expect(page.locator("canvas").last()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2000); // font async
}

async function setRadius(page: import("@playwright/test").Page, layerTitle: string, value: string): Promise<void> {
  await page.locator(`div[title^="${layerTitle} ("]`).click();
  const input = page.locator("label", { hasText: "Radius" }).locator("input");
  await expect(input).toBeVisible({ timeout: 5000 });
  await input.fill(value);
  await expect(input).toHaveValue(value);
  await page.waitForTimeout(600);
}

/** Pusat bbox warna target (canvas-local px) utk anchor zoom. */
async function centerOfColor(
  page: import("@playwright/test").Page,
  rgb: [number, number, number],
): Promise<{ x: number; y: number }> {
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
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  }, rgb);
}

/** Ctrl+wheel zoom-out (deltaY positif = f=exp(-dy*0.0016) < 1).
 * Anchor default pusat kanvas; anchor di tengah shape supaya shape tetap
 * on-canvas selama zoom-out (kalau anchor pusat kanvas, shape bisa
 * tergeser keluar kanvas dan sudutnya tak terukur). */
async function zoomOut(
  page: import("@playwright/test").Page,
  times: number,
  anchor?: { x: number; y: number },
): Promise<void> {
  const cv = page.locator("canvas").last();
  const bb = await cv.boundingBox();
  if (!bb) throw new Error("canvas not found");
  const ax = anchor?.x ?? bb.width / 2;
  const ay = anchor?.y ?? bb.height / 2;
  await page.mouse.move(bb.x + ax, bb.y + ay);
  await page.keyboard.down("Control");
  for (let i = 0; i < times; i++) {
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(350);
  }
  await page.keyboard.up("Control");
  await page.waitForTimeout(900);
}

test("D137: radius rect terlihat di canvas", async ({ page }) => {
  test.setTimeout(120_000);
  await openDesign(page);
  const before = await page.evaluate(cornerCut, { rgb: [45, 212, 191] });
  await setRadius(page, "myrect", "40");
  const after = await page.evaluate(cornerCut, { rgb: [45, 212, 191] });
  console.log(`teal corners: before [${before}] after [${after}]`);
  assertSquare(before);
  assertRounded(after);
});

test("D137: radius bertahan saat canvas di-zoom-out (bug user: kotak saat zoom jauh)", async ({ page }) => {
  test.setTimeout(120_000);
  await openDesign(page);
  await setRadius(page, "tile", "100");
  const fit = await page.evaluate(cornerCut, { rgb: [167, 139, 250] });
  const anchor = await centerOfColor(page, [167, 139, 250]);
  await zoomOut(page, 3, anchor);
  const out = await page.evaluate(cornerCut, { rgb: [167, 139, 250] });
  console.log(`tile corners: fit [${fit}] zoom-out [${out}]`);
  assertRounded(fit);
  // Bug lama: clamp campur unit → r ~ zoom² → subpixel saat zoom-out → kotak.
  // Fix: clamp world + ×zoom sekali → r proporsional zoom, sudut tetap terpotong.
  assertRounded(out);
});

test("D137: radius frame dengan child full-bleed terlihat di canvas (paritas Try it)", async ({ page }) => {
  test.setTimeout(120_000);
  await openDesign(page);
  const before = await page.evaluate(cornerCut, { rgb: [245, 158, 11] });
  await setRadius(page, "card", "40");
  const after = await page.evaluate(cornerCut, { rgb: [245, 158, 11] });
  console.log(`card corners: before [${before}] after [${after}]`);
  assertSquare(before);
  assertRounded(after);
});

// D140: export ZIP terstruktur — full canvas per halaman + per screen (root)
// + per komponen (frame non-root). Verifikasi via file hasil download:
// - nama entry sesuai struktur folder (01-<page>/full.png, screens/, components/)
// - magic PNG + dimensi IHDR (world box × 2)
// - tombol PNG halaman tunggal (D109) tetap benar (nama + dimensi).
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";
const FILE_ID = "export1";

function buildFile(): object {
  const card = (id: string, name: string, x: number, fill: string): unknown => ({
    id,
    name,
    type: "frame",
    x,
    y: 100,
    width: 100,
    height: 120,
    radius: 12,
    fills: [{ color: fill, opacity: 1 }],
    parentId: "scr",
    children: [`${id}bg`, `${id}tx`],
  });
  return {
    id: FILE_ID,
    name: "ExportDemo",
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

async function openDesign(page: import("@playwright/test").Page): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`Export ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  fs.mkdirSync(path.join(WS, "design"), { recursive: true });
  const f = path.join(WS, "design", `${FILE_ID}.json`);
  fs.rmSync(f, { force: true });
  fs.writeFileSync(f, JSON.stringify(buildFile()));
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Design" }).click();
  await expect(page.locator("canvas").last()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2000); // font async + fitView
}

/** Parse ZIP store (tanpa kompresi) — cukup untuk file buatan zipStore. */
function parseZip(buf: Buffer): Array<{ name: string; data: Buffer }> {
  const eocd = buf.length - 22;
  expect(buf.readUInt32LE(eocd)).toBe(0x06054b50);
  const count = buf.readUInt16LE(eocd + 10);
  const cdOff = buf.readUInt32LE(eocd + 16);
  const out: Array<{ name: string; data: Buffer }> = [];
  let p = cdOff;
  for (let i = 0; i < count; i++) {
    expect(buf.readUInt32LE(p)).toBe(0x02014b50);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commLen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const csize = buf.readUInt32LE(lho + 18);
    const lnameLen = buf.readUInt16LE(lho + 26);
    const lextraLen = buf.readUInt16LE(lho + 28);
    const start = lho + 30 + lnameLen + lextraLen;
    out.push({ name, data: buf.subarray(start, start + csize) });
    p += 46 + nameLen + extraLen + commLen;
  }
  return out;
}

/** Dimensi PNG dari header IHDR (magic + w/h). */
function pngDims(data: Buffer): { w: number; h: number } {
  expect(data.readUInt32BE(0)).toBe(0x89504e47); // magic PNG
  expect(data.toString("ascii", 12, 16)).toBe("IHDR");
  return { w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
}

test("D140: ZIP export berisi full canvas + per screen + per komponen (2x)", async ({ page }) => {
  test.setTimeout(90_000);
  await openDesign(page);

  // D109: tombol PNG halaman tunggal tetap benar.
  const dlPng = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export this page as PNG" }).click(),
  ]).then(([d]) => d);
  expect(dlPng.suggestedFilename()).toBe("exportdemo-page-1.png");
  const pngPath = path.join(WS, "export-page.png");
  await dlPng.saveAs(pngPath);
  expect(pngDims(fs.readFileSync(pngPath))).toEqual({ w: 780, h: 1688 }); // 390x844 ×2

  // D140: ZIP terstruktur.
  const dlZip = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export all pages as ZIP" }).click(),
  ]).then(([d]) => d);
  expect(dlZip.suggestedFilename()).toBe("exportdemo.zip");
  const zipPath = path.join(WS, "export.zip");
  await dlZip.saveAs(zipPath);
  const entries = parseZip(fs.readFileSync(zipPath));

  const names = entries.map((e) => e.name);
  expect(names).toEqual([
    "01-page-1/full.png",
    "01-page-1/screens/01-screen.png",
    "01-page-1/components/01-screen--card-1.png",
    "01-page-1/components/02-screen--card-2.png",
    "01-page-1/components/03-screen--card-3.png",
  ]);

  // Dimensi: full canvas & screen = bbox layar ×2; komponen = 100x120 ×2.
  const dims = entries.map((e) => pngDims(e.data));
  expect(dims[0]).toEqual({ w: 780, h: 1688 }); // full canvas
  expect(dims[1]).toEqual({ w: 780, h: 1688 }); // screen
  expect(dims[2]).toEqual({ w: 200, h: 240 }); // card 1
  expect(dims[3]).toEqual({ w: 200, h: 240 }); // card 2
  expect(dims[4]).toEqual({ w: 200, h: 240 }); // card 3
});

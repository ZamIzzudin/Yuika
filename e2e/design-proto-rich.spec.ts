// D141: prototype player Figma-like — scroll container, open overlay
// (sheet dengan backdrop close), toggle visibility (dropdown), hover
// trigger, transisi navigasi (slide-left). Interaksi via DOM prototype
// ("Try it"), assertion via data-proto-* + state scroll/visibilitas.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";
const FILE_ID = "protorich1";

function buildFile(): object {
  const tx = (id: string, text: string, y: number, color = "#c7c7d1"): unknown => ({
    id,
    name: text,
    type: "text",
    x: 16,
    y,
    width: 300,
    height: 24,
    text,
    fontSize: 15,
    color,
    fills: [],
    parentId: "scr",
  });
  return {
    id: FILE_ID,
    name: "ProtoRich",
    projectId: null,
    revn: 1,
    updatedAt: Date.now(),
    pages: [
      {
        id: "p1",
        name: "Page 1",
        background: "#0a0a0e",
        roots: ["scr", "det"],
        shapes: {
          scr: {
            id: "scr",
            name: "Home",
            type: "frame",
            x: 0,
            y: 0,
            width: 390,
            height: 844,
            fills: [{ color: "#16161c", opacity: 1 }],
            parentId: null,
            children: ["feed", "btnSheet", "btnMenu", "menu", "btnDetail", "hoverZone"],
            isScreen: true,
          },
          det: {
            id: "det",
            name: "Detail",
            type: "frame",
            x: 500,
            y: 0,
            width: 390,
            height: 844,
            fills: [{ color: "#101016", opacity: 1 }],
            parentId: null,
            children: ["detTitle"],
            isScreen: true,
          },
          detTitle: {
            id: "detTitle",
            name: "Detail",
            type: "text",
            x: 16,
            y: 40,
            width: 300,
            height: 32,
            text: "Detail screen",
            fontSize: 20,
            color: "#f4f4f6",
            fills: [],
            parentId: "det",
          },
          // scroll container: frame 390x500, konten 1200px tinggi
          feed: {
            id: "feed",
            name: "Feed",
            type: "frame",
            x: 0,
            y: 60,
            width: 390,
            height: 500,
            scroll: "vertical",
            fills: [{ color: "#1a1a22", opacity: 1 }],
            parentId: "scr",
            children: ["f0", "f1", "f2", "f3", "f4", "f5", "f6"],
          },
          ...Object.fromEntries(
            [0, 1, 2, 3, 4, 5, 6].map((i) => [
              `f${i}`,
              {
                id: `f${i}`,
                name: `Item ${i}`,
                type: "rect",
                x: 12,
                y: i * 170 + 12,
                width: 366,
                height: 150,
                radius: 12,
                fills: [{ color: "#23232d", opacity: 1 }],
                parentId: "feed",
              },
            ]),
          ),
          btnSheet: {
            id: "btnSheet",
            name: "Open Sheet",
            type: "text",
            x: 16,
            y: 8,
            width: 180,
            height: 40,
            text: "Open Sheet",
            fontSize: 15,
            color: "#2dd4bf",
            fills: [],
            parentId: "scr",
            interaction: { event: "click", action: "open", target: "sheet", style: "sheet" },
          },
          btnMenu: {
            id: "btnMenu",
            name: "Menu",
            type: "text",
            x: 210,
            y: 8,
            width: 80,
            height: 40,
            text: "Menu",
            fontSize: 15,
            color: "#a78bfa",
            fills: [],
            parentId: "scr",
            interaction: { event: "click", action: "toggle", target: "menu" },
          },
          menu: {
            id: "menu",
            name: "Dropdown",
            type: "frame",
            x: 210,
            y: 48,
            width: 160,
            height: 120,
            radius: 10,
            fills: [{ color: "#2a2a36", opacity: 1 }],
            parentId: "scr",
            children: ["menuLabel"],
            hidden: true,
          },
          menuLabel: {
            id: "menuLabel",
            name: "label",
            type: "text",
            x: 12,
            y: 12,
            width: 130,
            height: 20,
            text: "Dropdown menu",
            fontSize: 13,
            color: "#e8e8f0",
            fills: [],
            parentId: "menu",
          },
          // sheet overlay: frame 390x300 menempel bawah layar, HIDDEN
          sheet: {
            id: "sheet",
            name: "Action Sheet",
            type: "frame",
            x: 0,
            y: 544,
            width: 390,
            height: 300,
            radius: 16,
            fills: [{ color: "#22222c", opacity: 1 }],
            parentId: "scr",
            children: ["sheetTitle", "sheetCancel"],
            hidden: true,
          },
          sheetTitle: {
            id: "sheetTitle",
            name: "title",
            type: "text",
            x: 16,
            y: 24,
            width: 300,
            height: 28,
            text: "Sheet title",
            fontSize: 18,
            color: "#f4f4f6",
            fills: [],
            parentId: "sheet",
          },
          sheetCancel: {
            id: "sheetCancel",
            name: "Cancel",
            type: "text",
            x: 16,
            y: 240,
            width: 300,
            height: 40,
            text: "Cancel",
            fontSize: 15,
            color: "#f87171",
            fills: [],
            parentId: "sheet",
            interaction: { event: "click", action: "back" },
          },
          btnDetail: {
            id: "btnDetail",
            name: "Detail",
            type: "text",
            x: 300,
            y: 8,
            width: 80,
            height: 40,
            text: "Detail",
            fontSize: 15,
            color: "#f59e0b",
            fills: [],
            parentId: "scr",
            interaction: { event: "click", action: "navigate", target: "det", transition: "slide-left" },
          },
          hoverZone: {
            id: "hoverZone",
            name: "Hover me",
            type: "text",
            x: 16,
            y: 580,
            width: 160,
            height: 40,
            text: "Hover me",
            fontSize: 15,
            color: "#38bdf8",
            fills: [],
            parentId: "scr",
            interaction: { event: "hover", action: "open", target: "tip", style: "popover" },
          },
          tip: {
            id: "tip",
            name: "Tooltip",
            type: "frame",
            x: 16,
            y: 630,
            width: 200,
            height: 48,
            radius: 8,
            fills: [{ color: "#38bdf8", opacity: 1 }],
            parentId: "scr",
            children: ["tipLabel"],
            hidden: true,
          },
          tipLabel: {
            id: "tipLabel",
            name: "label",
            type: "text",
            x: 12,
            y: 14,
            width: 170,
            height: 20,
            text: "Tooltip content",
            fontSize: 13,
            color: "#0a0a0e",
            fills: [],
            parentId: "tip",
          },
        },
      },
    ],
  };
}

async function openPrototype(page: import("@playwright/test").Page): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`ProtoRich ${Date.now()}`);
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
  await page.waitForTimeout(1500); // file list load
  await page.getByRole("button", { name: /Try it/ }).click();
  await expect(page.locator('[data-proto-screen="1"]')).toBeVisible({ timeout: 15_000 });
}

test("D141: prototype rich — scroll container, sheet overlay, toggle, hover, transisi", async ({ page }) => {
  test.setTimeout(120_000);
  await openPrototype(page);

  // 1. scroll container: wheel di dalam feed → scrollTop naik.
  const feed = page.locator('[data-proto="scroll"]');
  await expect(feed).toBeVisible();
  const scrollEl = await feed.evaluate((el: HTMLElement) => el);
  void scrollEl;
  const bb = await feed.boundingBox();
  expect(bb).toBeTruthy();
  await page.mouse.move(bb!.x + bb!.width / 2, bb!.y + 120);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  const top = await feed.evaluate((el) => el.scrollTop);
  expect(top).toBeGreaterThan(300);

  // 2. open sheet: klik "Open Sheet" → overlay + backdrop; klik backdrop tutup.
  // (Scope ke layar prototype — nama shape juga muncul di layers panel DOM.)
  const pt = page.locator('[data-proto-screen="1"]');
  await expect(page.locator('[data-proto-overlay]')).toHaveCount(0);
  await pt.getByText("Open Sheet").click();
  const overlay = page.locator('[data-proto-overlay="open"]');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator(".proto-sheet-in")).toHaveCount(1); // animasi slide-up
  await expect(overlay.getByText("Sheet title")).toBeVisible();
  // klik backdrop (pojok kiri atas overlay area, di luar sheet)
  await overlay.click({ position: { x: 10, y: 10 } });
  await expect(page.locator('[data-proto-overlay]')).toHaveCount(0);

  // 3. toggle dropdown: Menu → muncul; Menu lagi → hilang.
  const menuLabel = pt.getByText("Dropdown menu");
  await expect(menuLabel).toHaveCount(0); // hidden design-time
  await pt.getByText("Menu", { exact: true }).click();
  await expect(menuLabel).toBeVisible();
  await pt.getByText("Menu", { exact: true }).click();
  await expect(menuLabel).toHaveCount(0);

  // 4. hover popover: mouse ke "Hover me" → tooltip; keluar stage → tutup.
  await pt.getByText("Hover me").hover();
  await expect(pt.getByText("Tooltip content")).toBeVisible();
  await page.mouse.move(30, 30); // keluar stage (viewport pinggir)
  await expect(page.locator('[data-proto-overlay]')).toHaveCount(0);

  // 5. navigate dengan transisi slide-left → layar Detail + kelas animasi.
  await pt.getByText("Detail", { exact: true }).click();
  await expect(page.locator('[data-proto-screen="1"]').getByText("Detail screen")).toBeVisible();
  await expect(page.locator(".proto-slide-left-in")).toHaveCount(1);
});

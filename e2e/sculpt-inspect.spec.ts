// E2E D201: inspect modes (Rig ghost + helper joint; UV chart TEXCOORD_0),
// Export PNG dari angle kamera user, Attach view ke chat (upload PNG →
// chip composer → path ditanam ke pesan), dan bubble text +2px.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

const POSEBOT = `# yui-sculpt v1 — e2e inspect (D201)
scene "Posebot"

part base = box(0.8, 1, 0.8)
  mat color=#cfd4da metal=0.2 rough=0.4

part head = box(0.5, 0.5, 0.5).move(0.15, 1.02, 0.15)
  mat color=#e8b04b rough=0.5

joint neck parent=base child=head axis=y min=-90 max=90 x=0.4 y=1 z=0.4
pose neck=45
`;

test("D201: Rig/UV view, Export PNG (user angle), Attach view to chat, bubble 15px", async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Inspect ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const proj = list.projects.find((p) => p.name === nm);
  expect(proj).toBeTruthy();
  const pid = proj!.id;

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  const dir = path.join(WS, "projects", pid, "assets");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "posebot.sculpt"), POSEBOT);

  await expect(page.getByRole("tab", { name: "Sculpt" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Sculpt" }).click();
  await expect(page.getByLabel("Sculpt asset")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel("Sculpt facts").getByText("Posebot", { exact: true })).toBeVisible({
    timeout: 30_000,
  });

  // ---- RIG view: ghost + helper joint (marker pivot accent terlihat). ----
  await page.getByRole("button", { name: "Rig view" }).click();
  await page.waitForTimeout(1200);
  const rigProbe = await page.evaluate(() => {
    const cv = document.querySelector('canvas[aria-label="Sculpt 3D preview"]') as HTMLCanvasElement | null;
    if (!cv) return { accent: -1 };
    const gl = (cv.getContext("webgl2") || cv.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { accent: -1 };
    const px = new Uint8Array(4);
    let accent = 0;
    for (let y = 4; y < cv.height; y += 6) {
      for (let x = 4; x < cv.width; x += 6) {
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        // marker/axis helper warna terang (pivot #e8b04b, ring, tripod).
        if (px[0]! > 170 && px[1]! > 120 && px[2]! < 160) accent++;
      }
    }
    return { accent };
  });
  expect(rigProbe.accent).toBeGreaterThan(0);

  // ---- UV view: chart 2D tergambar (strokes/labels berwarna). ----
  await page.getByRole("button", { name: "UV view" }).click();
  await expect(page.getByLabel("Sculpt UV map")).toBeVisible();
  const uvProbe = await page.evaluate(() => {
    const cv = document.querySelector('canvas[aria-label="Sculpt UV map"]') as HTMLCanvasElement | null;
    if (!cv) return { colored: -1 };
    const g = cv.getContext("2d");
    if (!g) return { colored: -1 };
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let colored = 0;
    for (let i = 0; i < d.length; i += 16) {
      const r = d[i]!;
      const gg = d[i + 1]!;
      const b = d[i + 2]!;
      // bg gelap ~#16-#1f; strokes/labels palet lebih terang/saturasi.
      if (r > 60 && Math.abs(r - gg) + Math.abs(gg - b) > 40) colored++;
    }
    return { colored };
  });
  expect(uvProbe.colored).toBeGreaterThan(10);

  // ---- Export PNG: download event dengan nama view-uv. ----
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export view to PNG" }).click();
  const download = await dl;
  expect(download.suggestedFilename()).toBe("posebot-view-uv.png");

  // ---- Attach view: upload → chip di composer (tab Chat). ----
  await page.getByRole("button", { name: "Attach view to chat" }).click();
  await expect(page.getByText("Attached posebot-view-uv.png to the chat composer")).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("tab", { name: "Chat" }).click();
  const chip = page.getByText("UV chart posebot-view-uv.png");
  await expect(chip).toBeVisible({ timeout: 10_000 });

  // kirim pesan → path view ditanam ke bubble user (persist jujur).
  await page.getByPlaceholder(/Describe a task|working…/).fill("check this view");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("[sculpt views attached]").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/uploads\/posebot-view-uv\.png/).first()).toBeVisible();

  // ---- Bubble text +2px: 13px → 15px (user & agent). ----
  const userFont = await page.evaluate(() => {
    const bubbles = document.querySelectorAll(".msg-in");
    const last = bubbles[bubbles.length - 1];
    // div teks utama = class memuat 15px (bukan chip caption 12px).
    const el = last?.querySelector('div[class*="15px"]') ?? last?.querySelector("div");
    return el ? getComputedStyle(el).fontSize : "";
  });
  expect(userFont).toBe("15px");

  const bad = errors.filter((e) => !/favicon|net::ERR|Failed to load resource.*(png|woff|ico)/i.test(e));
  expect(bad).toEqual([]);
});

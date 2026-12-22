// E2E D202: kamera drone free-fly di Sculpt tab — toggle, gerak WASD,
// drag look, export PNG dari angle drone, Esc kembali ke orbit.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

const POSEBOT = `# yui-sculpt v1 — e2e drone camera (D202)
scene "Posebot"

part base = box(0.8, 1, 0.8)
  mat color=#cfd4da metal=0.2 rough=0.4

part head = box(0.5, 0.5, 0.5).move(0.15, 1.02, 0.15)
  mat color=#e8b04b rough=0.5

joint neck parent=base child=head axis=y min=-90 max=90 x=0.4 y=1 z=0.4
pose neck=45
`;

/** Signature piksel canvas GL (luminance grid) untuk deteksi perubahan. */
async function viewSignature(page: import("@playwright/test").Page): Promise<string> {
  return page.evaluate(() => {
    const cv = document.querySelector('canvas[aria-label="Sculpt 3D preview"]') as HTMLCanvasElement | null;
    if (!cv) return "no-canvas";
    const gl = (cv.getContext("webgl2") || cv.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return "no-gl";
    const w = cv.width;
    const h = cv.height;
    const px = new Uint8Array(4);
    let sum = 0;
    let bright = 0;
    for (let y = 6; y < h; y += 10) {
      for (let x = 6; x < w; x += 10) {
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        sum += px[0]! + px[1]! + px[2]!;
        if (px[0]! + px[1]! + px[2]! > 150) bright++;
      }
    }
    return `s${sum}-b${bright}`;
  });
}

test("D202: drone camera — fly, look, export PNG, Esc back to orbit", async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Drone ${Date.now()}`;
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
  await page.waitForTimeout(1500);

  const cv = page.getByLabel("Sculpt 3D preview");
  const base = await viewSignature(page);
  expect(base).not.toBe("no-canvas");

  // ---- aktifkan drone: tombol toggle + hint kontrol muncul ----
  await page.getByRole("button", { name: "Drone camera" }).click();
  await expect(page.getByRole("button", { name: "Orbit camera" })).toBeVisible();
  await expect(page.getByText(/Drone camera: W A S D move/)).toBeVisible();

  // ---- terbang maju (W) — hover dulu supaya keyboard aktif ----
  const box = await cv.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(800);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(300);
  const afterFly = await viewSignature(page);
  expect(afterFly, "kamera drone bergerak (view berubah)").not.toBe(base);

  // ---- drag = look (yaw/pitch) ----
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 180, box!.y + box!.height / 2 - 60, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const afterLook = await viewSignature(page);
  expect(afterLook, "drag memutar pandangan drone").not.toBe(afterFly);

  // ---- export PNG dari angle drone — kini RENDER BENERAN (rasterizer
  //      kernel, bukan screenshot WebGL): cek magic PNG + byte cukup
  //      besar (subjek ter-raster, bukan kanvas kosong) ----
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export view to PNG" }).click();
  const download = await dl;
  expect(download.suggestedFilename()).toBe("posebot-view-model.png");
  const dpath = await download.path();
  const png = dpath ? fs.readFileSync(dpath) : null;
  expect(png).toBeTruthy();
  expect(png![0]).toBe(0x89);
  expect(png![1]).toBe(0x50);
  expect(png![2]).toBe(0x4e);
  expect(png![3]).toBe(0x47);
  expect(png!.length).toBeGreaterThan(4000);

  // ---- Esc: kembali ke orbit, hint hilang, tombol kembali "Drone camera" ----
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Drone camera" })).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText(/Drone camera: W A S D move/)).toBeHidden();

  const bad = errors.filter((e) => !/favicon|net::ERR|Failed to load resource.*(png|woff|ico)/i.test(e));
  expect(bad).toEqual([]);
});

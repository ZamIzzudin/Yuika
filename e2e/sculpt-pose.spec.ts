// E2E D200: pose statis (variant hemat-space) di tab Sculpt.
// - .sculpt dengan joint + pose → viewer menampilkan pose awal (GLB node
//   matrix dari kernel) + slider per joint (limits; [0,0] = bebas).
// - Menggeser slider → readback piksel WebGL BERUBAH (pose live; mesh
//   buffer tidak disentuh — hanya node matrix).
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

const POSEBOT = `# yui-sculpt v1 — e2e pose variant (D200)
scene "Posebot"

part base = box(0.8, 1, 0.8)
  mat color=#cfd4da metal=0.2 rough=0.4

part head = box(0.5, 0.5, 0.5).move(0.15, 1.02, 0.15)
  mat color=#e8b04b rough=0.5

joint neck parent=base child=head axis=y min=-90 max=90 x=0.4 y=1 z=0.4
pose neck=45
`;

test("D200: slider pose per joint di tab Sculpt — live render berubah", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Pose ${Date.now()}`;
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

  // panel pose muncul (facts.joints) + nilai awal dari source (pose neck=45).
  await expect(page.getByLabel("Sculpt facts").getByText("Pose (live preview)")).toBeVisible({
    timeout: 30_000,
  });
  const slider = page.getByRole("slider", { name: "Pose neck", exact: true });
  await expect(slider).toBeVisible();
  await expect(page.getByLabel("Sculpt facts").getByText("45° y")).toBeVisible();

  // readback WebGL sebelum/sesudah slider digeser → distribusi piksel
  // berubah (pose hanya node matrix; buffer mesh sama).
  const sample = () =>
    page.evaluate(() => {
      const cv = document.querySelector('canvas[aria-label="Sculpt 3D preview"]') as HTMLCanvasElement | null;
      if (!cv) return "";
      const gl = (cv.getContext("webgl2") || cv.getContext("webgl")) as WebGLRenderingContext | null;
      if (!gl) return "";
      const px = new Uint8Array(4);
      const sig: number[] = [];
      for (let y = 4; y < cv.height; y += 10) {
        for (let x = 4; x < cv.width; x += 10) {
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          sig.push((px[0]! > 40 ? 1 : 0) + (px[1]! > 40 ? 2 : 0) + (px[2]! > 40 ? 4 : 0));
        }
      }
      return sig.join(",");
    });

  await page.waitForTimeout(2500);
  const before = await sample();

  await slider.fill("-45");
  await expect(page.getByLabel("Sculpt facts").getByText("-45° y")).toBeVisible();
  await page.waitForTimeout(1200);
  const after = await sample();

  expect(after).not.toEqual("");
  expect(after).not.toEqual(before);

  // tidak ada error page/console selama pose live (kecuali noise jaringan).
  const bad = errors.filter((e) => !/favicon|net::ERR|Failed to load resource.*(png|woff|ico)/i.test(e));
  expect(bad).toEqual([]);
});

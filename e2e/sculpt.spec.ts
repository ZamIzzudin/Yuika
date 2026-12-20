// E2E D174: Sculpt tab — file .sculpt yang ditulis persona (asset3d_eval)
// memunculkan tab Sculpt; tab membuka viewer three.js (WebGL headless =
// swiftshader) yang mengevaluasi kernel di BROWSER (manifold WASM via
// @yuika/sculpt/web) dan menampilkan facts. Klik file .sculpt di tab Files
// membuka tab Sculpt (bukan viewer teks). Kernel = sama dengan tools
// server → invariant "preview = export".
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

const BOT = `# yui-sculpt v1 — e2e seed asset
scene "E2E Bot"

part base = box(0.8, 0.4, 0.8)
  mat color=#cfd4da metal=0.2 rough=0.4

part column = cyl(r=0.2, h=1.0, seg=32).on(base, top, gap=0.02)
  mat color=#8e959f metal=0.8 rough=0.3

part knob = sphere(r=0.25, seg=24).on(column, top)
  mat color=#e8b04b rough=0.5
  parent column
`;

test("D174: tab Sculpt - tab muncul dari file, viewer WebGL render, facts kernel, Files klik buka tab", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Sculpt ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  // pid via API (pola diagram.spec).
  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const proj = list.projects.find((p) => p.name === nm);
  expect(proj).toBeTruthy();
  const pid = proj!.id;

  // aktifkan persona (baris tab workspace hanya muncul saat persona aktif);
  // pastikan tab Sculpt belum ada.
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("tab", { name: "Files" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("tab", { name: "Sculpt" })).toHaveCount(0);

  // seed .sculpt (hasil asset3d_eval persona disimulasikan: source + glb +
  // png + facts JSON sibling).
  const dir = path.join(WS, "projects", pid, "assets");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "bot.sculpt"), BOT);

  // poll page 4s → tab muncul (maks ~10s).
  await expect(page.getByRole("tab", { name: "Sculpt" })).toBeVisible({ timeout: 12_000 });

  // buka tab → viewer mengevaluasi kernel browser (WASM load + eval) →
  // canvas WebGL ada + facts tampil.
  await page.getByRole("tab", { name: "Sculpt" }).click();
  await expect(page.getByLabel("Sculpt asset")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel("Sculpt 3D preview")).toBeVisible({ timeout: 10_000 });

  // facts dari kernel browser: nama scene + part + angka deterministik.
  await expect(page.getByText("E2E Bot")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel("Sculpt facts").getByText("base", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Sculpt facts").getByText("column", { exact: true })).toBeVisible();
  await expect(page.getByText(/Triangles/)).toBeVisible();

  // WebGL context hidup (swiftshader headless) + tidak ada error kernel.
  const webgl = await page.evaluate(() => {
    const cv = document.querySelector("canvas");
    if (!cv) return false;
    return Boolean(cv.getContext("webgl2") || cv.getContext("webgl"));
  });
  expect(webgl).toBe(true);

  // viewer menempatkan scene (bukan kanvas kosong): tunggu evaluasi +
  // beberapa frame render, lalu readback (preserveDrawingBuffer aktif) →
  // hitung piksel yang jauh dari warna background #f4f6f8 (grid/aset).
  await page.waitForTimeout(2500);
  const nonbg = await page.evaluate(() => {
    const cv = document.querySelector("canvas") as HTMLCanvasElement | null;
    if (!cv) return -1;
    const t = document.createElement("canvas");
    t.width = cv.width;
    t.height = cv.height;
    const ctx = t.getContext("2d");
    if (!ctx) return -1;
    ctx.drawImage(cv, 0, 0);
    const d = ctx.getImageData(0, 0, t.width, t.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      // bg #f4f6f8 = (244, 246, 248); grid + material aset jauh lebih gelap.
      if (Math.abs(d[i]! - 244) > 24 || Math.abs(d[i + 1]! - 246) > 24 || Math.abs(d[i + 2]! - 248) > 24) n++;
    }
    return n;
  });
  expect(nonbg).toBeGreaterThan(400);

  // Recenter bekerja (tombol enabled setelah facts).
  await page.getByRole("button", { name: "Recenter view" }).click();

  // Source panel read-only.
  await page.getByRole("button", { name: "Source" }).click();
  await expect(page.getByText(/bot\.sculpt \(read-only/)).toBeVisible();
  await expect(page.locator("pre")).toContainText("part base = box(0.8, 0.4, 0.8)");

  // Files klik .sculpt → buka tab Sculpt (bukan viewer teks).
  await page.getByRole("tab", { name: "Files" }).click();
  await page.getByText("bot.sculpt").first().dblclick();
  await expect(page.getByLabel("Sculpt 3D preview")).toBeVisible({ timeout: 15_000 });

  // error page (wasm gagal load, three error) → fail dengan detail.
  const fatal = errors.filter(
    (e) => !/favicon|net::ERR|Failed to load resource.*(png|woff|ico)/i.test(e),
  );
  expect(fatal, fatal.join("\n")).toEqual([]);
});

// E2E D175: Angelo Yui — persona 3D ke-10. Picker memuatnya; Start Session
// dengan Angelo aktif; composer "/" popup menunjukkan sculpt-studio (dan
// diagram-maker tetap baris PERTAMA — konvensi D172, trap av).
test("D175: persona Angelo - picker 10 persona, session aktif, skill sculpt-studio bundled", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Sculpt Persona ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  // Angelo muncul di picker (persona ke-10, dari loader manifest).
  const personaButtons = page.getByRole("button", { name: / Yui$/ });
  expect(await personaButtons.count()).toBeGreaterThanOrEqual(10); // 10 persona bawaan
  await page.getByRole("button", { name: "Angelo Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  // popup skill: diagram-maker PERTAMA (konvensi D172 semua persona) +
  // sculpt-studio termuat (bundled Angelo).
  const ta = page.getByPlaceholder(/Describe a task/);
  await ta.click();
  await ta.type("/");
  const box = page.getByRole("listbox", { name: "Skill suggestions" });
  await expect(box).toBeVisible();
  const row = box.getByRole("option").first();
  await expect(row).toContainText("/diagram-maker");
  await ta.type("sculpt");
  await expect(box.getByRole("option")).toHaveCount(1);
  await expect(box.getByRole("option").first()).toContainText("sculpt-studio");
  await expect(box.getByRole("option").first()).toContainText("Sculpt Studio");
  await page.keyboard.press("Escape");

  // console/pageerror fatal → fail.
  const fatal = errors.filter(
    (e) => !/favicon|net::ERR|Failed to load resource.*(png|woff|ico)/i.test(e),
  );
  expect(fatal, fatal.join("\n")).toEqual([]);
});

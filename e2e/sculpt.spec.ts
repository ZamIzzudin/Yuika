// E2E D174: Sculpt tab — file .sculpt yang ditulis persona (asset3d_eval)
// memunculkan tab Sculpt; tab membuka viewer three.js (WebGL headless =
// swiftshader) yang mengevaluasi kernel di BROWSER (manifold WASM via
// @yuika/sculpt/web) dan menampilkan facts. Klik file .sculpt di tab Files
// membuka tab Sculpt (bukan viewer teks). Kernel = sama dengan tools
// server → invariant "preview = export".
//
// D177: probe piksel WAJIB memilih canvas[aria-label="Sculpt 3D preview"]
// — querySelector("canvas") lama menotret canvas PERTAMA di DOM (bukan
// canvas Sculpt) sehingga viewer yang tak pernah render pun lolos (bug
// mount D177 tersembunyi sejak D174). Threshold bg = token gelap
// --color-canvas #1a1a1a (26,26,26) + asersi model terlihat (cluster
// piksel terang di kotak tengah), bukan sekadar grid.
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

  // WebGL context hidup (swiftshader headless) — DI CANVAS YANG BENAR
  // (D177: probe lama querySelector("canvas") menotret canvas lain).
  const webgl = await page.evaluate(() => {
    const cv = document.querySelector('canvas[aria-label="Sculpt 3D preview"]');
    if (!cv) return false;
    return Boolean(cv.getContext("webgl2") || cv.getContext("webgl"));
  });
  expect(webgl).toBe(true);

  // viewer menempatkan scene (bukan kanvas kosong): tunggu evaluasi +
  // beberapa frame render, lalu readback buffer WebGL (preserveDrawingBuffer)
  // → D177: canvas Sculpt + bg gelap #1a1a1a; model = piksel terang.
  await page.waitForTimeout(2500);
  const probe = await page.evaluate(() => {
    const cv = document.querySelector('canvas[aria-label="Sculpt 3D preview"]') as HTMLCanvasElement | null;
    if (!cv) return { total: -1, center: -1 };
    const gl = (cv.getContext("webgl2") || cv.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { total: -1, center: -1 };
    const px = new Uint8Array(4);
    let total = 0;
    const w = cv.width;
    const h = cv.height;
    for (let y = 4; y < h; y += 8) {
      for (let x = 4; x < w; x += 8) {
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (px[0]! - 26 > 14 || px[1]! - 26 > 14 || px[2]! - 26 > 14) total++;
      }
    }
    // cluster model: kotak tengah 30% (model auto-frame selalu di tengah;
    // grid 1px jarang lewat sampel 8px langkah).
    let center = 0;
    const x0 = Math.floor(w * 0.35);
    const x1 = Math.floor(w * 0.65);
    const y0 = Math.floor(h * 0.35);
    const y1 = Math.floor(h * 0.65);
    for (let y = y0; y < y1; y += 4) {
      for (let x = x0; x < x1; x += 4) {
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (px[0]! - 26 > 14 || px[1]! - 26 > 14 || px[2]! - 26 > 14) center++;
      }
    }
    return { total, center };
  });
  expect(probe.total, "grid/model harus terlihat di buffer").toBeGreaterThan(100);
  expect(probe.center, "model harus terlihat di tengah kanvas").toBeGreaterThan(150);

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

// E2E D177: regresi scene nyata user "Courier Bot" — bug D177: viewer
// tidak pernah dibuat (efek mount batal permanen karena canvas belum ada
// saat render pertama) → kanvas polos padahal facts terisi. Scene ini
// memakai fitur nyata persona: part-ref mirror, boolean inline,
// mat name=, parent/pivot, render directive. Viewer harus MENGGAMBAR
// (model terlihat di tengah), bukan sekadar kernel jalan.
const COURIER = `scene "Courier Bot"
part foot_l = box(0.16, 0.10, 0.26).move(x=-0.10, z=-0.03)
  mat color=#f6ad55 metal=0.1 rough=0.45 name="boot"
  parent none

part foot_r = foot_l.mirror(x=1)
  mat color=#f6ad55 metal=0.1 rough=0.45 name="boot"

part body = sphere(r=0.20, seg=48).on(foot_l, top, gap=0.02, dx=0.10, dz=0.03) + cyl(r=0.20, h=0.46, seg=48).move(y=0.32) + sphere(r=0.20, seg=48).move(y=0.58)
  mat color=#2b6cb0 metal=0.3 rough=0.5 name="shell"
  pivot 0 0.55 0

part dome = sphere(r=0.13, seg=48).on(body, top, gap=-0.04)
  mat color=#2b6cb0 metal=0.3 rough=0.5
  parent body

part arm_l = sphere(r=0.06, seg=24).on(body, left, gap=-0.06) + cyl(r=0.06, h=0.16, seg=24).move(x=-0.20, y=0.55) + sphere(r=0.06, seg=24).move(x=-0.20, y=0.65)
  mat color=#2b6cb0 metal=0.3 rough=0.5
  parent body

part arm_r = arm_l.mirror(x=1)
  mat color=#2b6cb0 metal=0.3 rough=0.5
  parent body

part hand_l = sphere(r=0.075, seg=24).on(arm_l, bottom, gap=-0.03)
  mat color=#f6ad55 metal=0.1 rough=0.45
  parent arm_l

part hand_r = hand_l.mirror(x=1)
  mat color=#f6ad55 metal=0.1 rough=0.45
  parent arm_r

part eye_l = sphere(r=0.04, seg=24).on(dome, front, gap=-0.065, dx=-0.075)
  mat color=#141a24 metal=0.2 rough=0.25
  parent dome

part eye_r = eye_l.mirror(x=1)
  mat color=#141a24 metal=0.2 rough=0.25
  parent dome

part badge = box(0.10, 0.10, 0.04).on(body, front, gap=-0.03).move(y=-0.06)
  mat color=#f6ad55 metal=0.1 rough=0.45
  parent body

render w=1024 h=768 bg=#eef1f5 az=32 el=16
`;

test("D177: scene nyata user - viewer MENGGAMBAR model (regresi kanvas polos)", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Courier D177 ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const pid = (list.projects.find((p) => p.name === nm) ?? {}).id ?? "";
  const dir = path.join(WS, "projects", pid, "assets");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "courier-bot.sculpt"), COURIER);

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByRole("tab", { name: "Sculpt" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Sculpt" }).click();
  await expect(page.getByLabel("Sculpt 3D preview")).toBeVisible({ timeout: 15_000 });

  // facts = kernel browser jalan (11 part, tinggi 1.20 m — angka user).
  await expect(page.getByText("Courier Bot")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel("Sculpt facts")).toContainText("foot_l");
  await expect(page.getByLabel("Sculpt facts")).toContainText("badge");

  // INTI regresi: model benar-benar tergambar (bukan kanvas polos).
  await page.waitForTimeout(2500);
  const probe = await page.evaluate(() => {
    const cv = document.querySelector('canvas[aria-label="Sculpt 3D preview"]') as HTMLCanvasElement | null;
    if (!cv) return { center: -1, blue: 0, w: 0 };
    const gl = (cv.getContext("webgl2") || cv.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { center: -1, blue: 0, w: 0 };
    const px = new Uint8Array(4);
    let center = 0;
    let blue = 0;
    const w = cv.width;
    const h = cv.height;
    const x0 = Math.floor(w * 0.35);
    const x1 = Math.floor(w * 0.65);
    const y0 = Math.floor(h * 0.3);
    const y1 = Math.floor(h * 0.7);
    for (let y = y0; y < y1; y += 4) {
      for (let x = x0; x < x1; x += 4) {
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const bright = px[0]! - 26 > 14 || px[1]! - 26 > 14 || px[2]! - 26 > 14;
        if (bright) center++;
        // shell biru #2b6cb0 → B > R+40 dan B > 90 (pencahayaan studio).
        if (px[2]! > 90 && px[2]! - px[0]! > 40) blue++;
      }
    }
    return { center, blue, w };
  });
  expect(probe.w, "buffer kanvas ter-resize").toBeGreaterThan(300);
  expect(probe.center, "model terlihat di tengah").toBeGreaterThan(150);
  expect(probe.blue, "body biru shell terlihat").toBeGreaterThan(40);

  const fatal = errors.filter(
    (e) => !/favicon|net::ERR|Failed to load resource.*(png|woff|ico)/i.test(e),
  );
  expect(fatal, fatal.join("\n")).toEqual([]);
});

test("D180: multi-select part (click / Shift+drag marquee) + Attach to chat", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  const r = await request.post("http://127.0.0.1:3299/__script", {
    data: [{ text: "Parts updated." }],
  });
  expect(r.ok()).toBeTruthy();

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Attach D180 ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const pid = (list.projects.find((p) => p.name === nm) ?? {}).id ?? "";
  const dir = path.join(WS, "projects", pid, "assets");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "courier-bot.sculpt"), COURIER);

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByRole("tab", { name: "Sculpt" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Sculpt" }).click();
  await expect(page.getByText("Courier Bot")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1200);

  // 1) click tengah kanvas = pilih satu part (raycast; model auto-frame
  //    di tengah → shell biru body).
  const cv = page.getByLabel("Sculpt 3D preview");
  const box = (await cv.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45);
  const chip1 = page.getByLabel("Selected parts");
  await expect(chip1).toBeVisible({ timeout: 5_000 });
  await expect(chip1).toContainText("1 part:");

  // 2) Shift+drag marquee meliputi model → multi-select (≥ 2 part).
  //    Trap: mouse.down({modifiers:["Shift"]}) TIDAK menghasilkan shiftKey
  //    pada pointerdown (Chromium/Playwright) — tekan Shift via keyboard.
  await page.keyboard.down("Shift");
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.85, {
    steps: 10,
  });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  const chipTxt = await chip1.textContent();
  const nSel = Number(/^(\d+) part/.exec(chipTxt ?? "")?.[1] ?? "0");
  expect(nSel, `marquee memilih ≥2 part (got: ${chipTxt})`).toBeGreaterThanOrEqual(2);

  // 3) Attach to chat → pindah tab chat + chip composer (paritas D93).
  await page.getByRole("button", { name: "Attach to chat" }).click();
  await expect(page.getByLabel(/Remove sculpt parts courier-bot/)).toBeVisible({
    timeout: 5_000,
  });

  // 4) kirim pesan → blok [sculpt parts attached] ter-persist di riwayat;
  //    bubble user merender chip (label) + source collapsed (bukan polos).
  const ta = page.getByPlaceholder(/Describe a task|Reply to/);
  await ta.fill("make the attached parts thicker");
  await ta.press("Enter");
  await expect(page.getByText("make the attached parts thicker")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("Parts updated.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/assets\/courier-bot\.sculpt.*parts/).first()).toBeVisible();
  await expect(page.getByText("Part source")).toBeVisible();

  const fatal = errors.filter(
    (e) => !/favicon|net::ERR|Failed to load resource.*(png|woff|ico)/i.test(e),
  );
  expect(fatal, fatal.join("\n")).toEqual([]);
});

// E2E D182: direktif light — scene dengan baris `light` (key hangat kuat
// dari samping + ambient biru gelap) harus: (1) parse bersih di kernel
// browser, (2) facts panel menampilkan slot yang dioverride (bukan
// "studio default"), (3) viewer tetap menggambar model dengan light
// ter-resolusi diterapkan (approx three.js), tanpa error console.
const LIT = `scene "Light Lab"

light key az=70 el=35 int=2.5 color=#ffd9a0
light ambient color=#1a1f2e int=1

part body = box(0.6, 0.9, 0.6)
  mat color=#cfd4da metal=0.1 rough=0.4

part dome = sphere(r=0.35, seg=32).on(body, top, gap=0.02)
  mat color=#e8b04b metal=0.3 rough=0.35

part foot = box(0.5, 0.25, 0.5)
  mat color=#8e959f metal=0.5 rough=0.3

render w=960 h=720 bg=#eef1f5 az=35 el=18
`;

test("D182: direktif light — facts slot override + viewer tetap render", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Lampu D182 ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const pid = (list.projects.find((p) => p.name === nm) ?? {}).id ?? "";
  const dir = path.join(WS, "projects", pid, "assets");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "light-lab.sculpt"), LIT);

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByRole("tab", { name: "Sculpt" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Sculpt" }).click();
  await expect(page.getByLabel("Sculpt 3D preview")).toBeVisible({ timeout: 15_000 });

  // facts: kernel browser parse light tanpa issue; slot tampil.
  // (D190: di-scope ke panel facts — substring bebas bisa nabrak nama project
  // lama di sidebar yang termuat async setelah session; race strict-mode.)
  const facts = page.getByLabel("Sculpt facts");
  await expect(facts.getByText("Light Lab", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(facts).toContainText("dome");
  await expect(facts).toContainText("Lights");
  await expect(facts).toContainText("key, ambient");

  // viewer menggambar model dengan light diterapkan (probe cluster).
  await page.waitForTimeout(2500);
  const probe = await page.evaluate(() => {
    const cv = document.querySelector('canvas[aria-label="Sculpt 3D preview"]') as HTMLCanvasElement | null;
    if (!cv) return { center: -1, w: 0 };
    const gl = (cv.getContext("webgl2") || cv.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { center: -1, w: 0 };
    const px = new Uint8Array(4);
    let center = 0;
    const w = cv.width;
    const h = cv.height;
    const x0 = Math.floor(w * 0.3);
    const x1 = Math.floor(w * 0.7);
    const y0 = Math.floor(h * 0.25);
    const y1 = Math.floor(h * 0.75);
    for (let y = y0; y < y1; y += 4) {
      for (let x = x0; x < x1; x += 4) {
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const bright = px[0]! - 26 > 14 || px[1]! - 26 > 14 || px[2]! - 26 > 14;
        if (bright) center++;
      }
    }
    return { center, w };
  });
  expect(probe.w, "buffer kanvas ter-resize").toBeGreaterThan(300);
  expect(probe.center, "model terlihat dengan light aktif").toBeGreaterThan(150);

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

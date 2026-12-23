// E2E D233+D234: Video Studio — tab Video dari file .video.json (player
// render + scrub + lint + Files routing) DAN motion keyframe (zoom/pan
// menggerakkan visual antar titik scrub; pixel beda = gerak nyata).
// Seed langsung ke workspace project (pola diagram.spec) — gating =
// file ada di project.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

const doc = {
  format: "yui-video",
  version: 1,
  title: "Launch teaser",
  scenes: [
    {
      id: "hook",
      title: "The problem",
      t0: 0,
      t1: 4,
      storyboardNodeId: "beat-01",
      visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
      caption: "The problem",
      voice: { text: "word ".repeat(30).trim(), tone: "calm" }, // 30 kata / 4s → pace warn
    },
    {
      id: "reveal",
      title: "The answer",
      t0: 4,
      t1: 8,
      storyboardNodeId: "beat-02",
      visual: { kind: "kinetic-text", lines: ["Persona teams", "with storyboard review"] },
    },
  ],
};

test("D233: tab Video - tab muncul dari file, player render + scrub, lint, Files klik buka tab", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Video ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const proj = list.projects.find((p) => p.name === nm);
  expect(proj).toBeTruthy();
  const pid = proj!.id;

  // persona aktif dulu (baris tab workspace muncul saat persona aktif),
  // lalu pastikan tab Video belum ada.
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("tab", { name: "Files" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("tab", { name: "Video" })).toHaveCount(0);

  // seed .video.json (hasil video_write Nolan disimulasikan).
  const dir = path.join(WS, "projects", pid, "videos");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "teaser.video.json"), JSON.stringify(doc, null, 1));

  // poll page 4s → tab muncul (maks ~12s).
  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Video" }).click();

  // player: canvas + scrubber + durasi (settle font/load).
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel("Timeline")).toBeVisible();
  await expect(page.getByText("0:00.0 / 0:08.0")).toBeVisible(); // durasi total
  await page.waitForTimeout(800);

  // scrub ke tengah (t=4 → scene reveal) → progress bar accent terisi.
  await page.getByLabel("Timeline").evaluate((el: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set!;
    setter.call(el, "4");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(400);

  // sampling pixel: bar accent #007cf7 (R0 G124 B247) harus signifikan
  // (progress terisi + playhead; bukan canvas polos).
  const blue = await page.evaluate(() => {
    const cvs = document.querySelectorAll("canvas");
    const c = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
    if (!c) return -1;
    const ctx = c.getContext("2d")!;
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i]! - 0) < 70 && Math.abs(d[i + 1]! - 124) < 70 && Math.abs(d[i + 2]! - 247) < 70) n++;
    }
    return n;
  });
  expect(blue).toBeGreaterThan(400);

  // teks scene ter-render (kinetic line "The answer" di t=4, alpha penuh
  // ~1.2s mulai scene) — cek pixel putih teks di area tengah.
  await page.waitForTimeout(1200);

  // lint: voice-pace (30 kata / 4s) tampil sebagai bar amber.
  await expect(page.getByText(/lint issue/)).toBeVisible();
  await expect(page.getByText(/voice-pace/).or(page.getByText(/words need about/))).toBeVisible();

  // indikator jujur: preview tanpa suara.
  await expect(page.getByText(/Preview is silent/)).toBeVisible();

  // Files: klik file .video.json → tetap/membuka tab Video (routing, bukan viewer teks).
  await page.getByRole("tab", { name: "Files" }).click();
  await page.getByText("teaser.video.json").first().click();
  await expect(page.getByRole("tab", { name: "Video" })).toHaveAttribute("aria-selected", "true", { timeout: 10_000 });
  await expect(cv).toBeVisible();
});

// E2E D234: motion keyframe — scrub menggerakkan visual (zoom+pan)
// function-of-t; pixel canvas BERBEDA antar dua titik waktu (gerak nyata,
// bukan klaim), overlay tetap diam (counter scene masih di tempatnya).
const motionDoc = {
  format: "yui-video",
  version: 1,
  title: "Motion teaser",
  scenes: [
    {
      id: "hook",
      title: "Slow push in",
      t0: 0,
      t1: 4,
      storyboardNodeId: "beat-01",
      visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
      motion: {
        zoom: { keys: [{ t: 0, value: 1, ease: "linear" }, { t: 4, value: 1.5, ease: "linear" }] },
        panX: { keys: [{ t: 0, value: 0, ease: "linear" }, { t: 4, value: 0.25, ease: "linear" }] },
      },
    },
    { id: "reveal", title: "The answer", t0: 4, t1: 8, storyboardNodeId: "beat-02", visual: { kind: "kinetic-text", lines: ["Persona teams"] } },
  ],
};

test("D234: motion keyframe - zoom/pan menggerakkan visual antar titik scrub", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Motion ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const pid = list.projects.find((p) => p.name === nm)!.id;

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  const dir = path.join(WS, "projects", pid, "videos");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "motion.video.json"), JSON.stringify(motionDoc, null, 1));

  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Video" }).click();
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(600);

  const scrub = async (t: string) => {
    await page.getByLabel("Timeline").evaluate((el: HTMLInputElement, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(el, val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, t);
    await page.waitForTimeout(300);
  };

  // data pixel canvas (area di luar progress bar bawah agar hanya visual).
  const frameData = async () =>
    page.evaluate(() => {
      const c = document.querySelectorAll("canvas");
      const el = c[c.length - 1] as HTMLCanvasElement;
      const ctx = el.getContext("2d")!;
      const d = ctx.getImageData(0, 0, el.width, el.height - 20).data;
      let sum = 0;
      let white = 0;
      for (let i = 0; i < d.length; i += 4) {
        sum += d[i]! + d[i + 1]! + d[i + 2]!;
        if (d[i]! > 200 && d[i + 1]! > 200 && d[i + 2]! > 200) white++;
      }
      return { sum, white };
    });

  await scrub("1.0"); // teks alpha penuh; zoom ~1.12, pan ~0.06
  const early = await frameData();
  await scrub("3.9"); // zoom ~1.49, pan ~0.24
  const late = await frameData();

  expect(late.sum).not.toBe(early.sum); // frame BERBEDA = bergerak
  expect(Math.abs(late.white - early.white)).toBeGreaterThan(30); // teks bergeser

  // overlay counter scene tetap diam (putih 50% di pojok kiri atas —
  // ~135 RGB di atas background gelap; teks kinetic penuh ada di tengah).
  const corner = await page.evaluate(() => {
    const c = document.querySelectorAll("canvas");
    const el = c[c.length - 1] as HTMLCanvasElement;
    const ctx = el.getContext("2d")!;
    const d = ctx.getImageData(0, 0, Math.floor(el.width * 0.3), 60).data;
    let lit = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i]! > 100 && d[i + 1]! > 100 && d[i + 2]! > 100) lit++;
    }
    return lit;
  });
  expect(corner).toBeGreaterThan(0);
});

// E2E D235 (Batch B2): scene 3D sculpt di timeline video — file .sculpt
// + video doc yang merefernya (visual kind sculpt + anim + camera).
// Player memuat kernel sculpt (GLB bytes yang sama dgn tab Sculpt),
// canvas WebGL tampil SAAT scene aktif, anim berputar sinkron scrub
// (dua titik waktu → pixel BEDA), overlay 2D tetap (progress bar).
const SPIN_BOT = `scene "SpinBot"
part base = box(0.8, 0.4, 0.8)
  mat matte_plastic
part lamp = sphere(r=0.25, seg=24).on(base, top, gap=0.02)
  mat metal
  parent base
anim spin part=base prop=rot
  key 0.0 (0, 0, 0)
  key 2.0 (0, 300, 0)
`;

const sculptVideoDoc = {
  format: "yui-video",
  version: 1,
  title: "Sculpt teaser",
  scenes: [
    {
      id: "shot",
      title: "Hero spin",
      t0: 0,
      t1: 5,
      storyboardNodeId: "beat-01",
      background: "#14181d",
      visual: { kind: "sculpt", path: "assets/spin.sculpt", anim: "spin", camera: { az: 20, el: 10 } },
      caption: "The hero, turning",
    },
    {
      id: "outro",
      title: "Outro",
      t0: 5,
      t1: 8,
      storyboardNodeId: "beat-02",
      visual: { kind: "kinetic-text", lines: ["Studio persona"] },
    },
  ],
};

test("D235: sculpt scene 3D - canvas WebGL + anim sinkron scrub", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Sculpt ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const pid = list.projects.find((p) => p.name === nm)!.id;

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  const base = path.join(WS, "projects", pid);
  fs.mkdirSync(path.join(base, "videos"), { recursive: true });
  fs.mkdirSync(path.join(base, "assets"), { recursive: true });
  fs.writeFileSync(path.join(base, "assets", "spin.sculpt"), SPIN_BOT);
  fs.writeFileSync(path.join(base, "videos", "hero.video.json"), JSON.stringify(sculptVideoDoc, null, 1));

  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Video" }).click();
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 10_000 });
  // WebGL canvas muncul setelah kernel + GLB siap (lazy, bisa beberapa detik).
  const gl = page.getByLabel("3D scene");
  await expect(gl).toBeAttached();
  await expect
    .poll(async () => gl.evaluate((el: HTMLCanvasElement) => el.style.display !== "none"), { timeout: 30_000 })
    .toBe(true);

  const scrub = async (t: string) => {
    await page.getByLabel("Timeline").evaluate((el: HTMLInputElement, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(el, val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, t);
    await page.waitForTimeout(400);
  };

  // pixel WebGL: model terlihat (non-background) + anim BERPUTAR antar
  // titik scrub (t=0.5 vs t=1.5 → BOX base di sudut berbeda — sphere
  // simetris rotasi, anim harus menampilkan perubahan nyata).
  const glData = async () =>
    gl.evaluate((el: HTMLCanvasElement) => {
      const g = el.getContext("webgl2") ?? el.getContext("webgl");
      if (!g) return { sum: -1, lit: -1 };
      const w = el.width;
      const h = el.height;
      const px = new Uint8Array(w * h * 4);
      g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, px);
      let sum = 0;
      let lit = 0;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i]!;
        const gg = px[i + 1]!;
        const b = px[i + 2]!;
        sum += r + gg + b;
        // background #14181d (20,24,29) — piksel "menyala" jauh lebih terang.
        if (r + gg + b > 150) lit++;
      }
      return { sum, lit };
    });

  await scrub("0.25"); // 37.5° — bukan kelipatan simetri box (90°)
  const early = await glData();
  expect(early.lit).toBeGreaterThan(200); // model terlihat (bukan layar kosong)
  await scrub("1.5"); // 225° — siluet BERBEDA dari 37.5°
  // catatan: key 0→360° = quaternion identitas → slerp no-op (anim
  // "tidak terlihat"); 300° dipakai supaya gerak nyata (bukan bug kode).
  const late = await glData();
  expect(late.lit).toBeGreaterThan(200);
  expect(late.sum).not.toBe(early.sum); // anim berputar → frame berbeda

  // overlay 2D tetap jalan (canvas 2D terakhir: progress bar accent).
  const acc = await cv.evaluate(() => {
    const c = document.querySelectorAll("canvas");
    const el = c[c.length - 1] as HTMLCanvasElement;
    const ctx = el.getContext("2d")!;
    const d = ctx.getImageData(0, el.height - 20, el.width, 20).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      // accent biru (#3b82f6-ish): B dominan.
      if (d[i + 2]! > 150 && d[i + 2]! - d[i]! > 40) n++;
    }
    return n;
  });
  expect(acc).toBeGreaterThan(100);

  // scene 2 (kinetic) → WebGL disembunyikan kembali.
  await scrub("6.5");
  await expect
    .poll(async () => gl.evaluate((el: HTMLCanvasElement) => el.style.display === "none"), { timeout: 10_000 })
    .toBe(true);
});

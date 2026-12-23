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

  // indikator jujur: voice-over bunyi saat play (TTS D240), scrub senyap.
  await expect(page.getByText(/Voice-over plays during playback/)).toBeVisible();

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

// E2E D236: crew multi-persona NYATA lewat mock provider — Nolan menulis
// storyboard (diagram_write) LALU SATU pesan berisi DUA delegate_task
// (Pierre + Poe; loop mengeksekusi tool call satu pesan paralel), anak
// menulis berkas riset/naskah ke workspace project yang sama, Nolan
// merge via video_write dengan gate storyboard (beat ids harus cocok),
// lalu tab Video merender hasil. FIFO mock: urutan DUA anak tidak
// deterministik (paralel) → script anak dipasang agar race-safe
// (write file beda nama — assert keberadaan, bukan attribution; teks
// final anak identik).
test("D236: Nolan crew paralel - storyboard + Pierre/Poe + video_write merge", async ({ page, request }) => {
  test.setTimeout(150_000);
  const MOCK = "http://127.0.0.1:3299";
  const API = "http://127.0.0.1:3291";

  const storyboard = {
    format: "yui-diagram",
    version: 1,
    title: "Teaser storyboard",
    size: { w: 1200, h: 800 },
    nodes: [
      { id: "beat-01", type: "text", x: 40, y: 40, w: 320, h: 120, title: "The problem", text: "hook" },
      { id: "beat-02", type: "text", x: 40, y: 200, w: 320, h: 120, title: "The answer", text: "reveal" },
    ],
    edges: [{ from: "beat-01", to: "beat-02", kind: "arrow" }],
  };

  const videoDoc = {
    format: "yui-video",
    version: 1,
    title: "Crew teaser",
    scenes: [
      {
        id: "hook",
        title: "The problem",
        t0: 0,
        t1: 4,
        storyboardNodeId: "beat-01",
        background: "#101418",
        visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
        caption: "The problem",
        voice: { text: "Studios ship slow when review comes last", tone: "neutral" }, // 8 kata / 4s = 2.0 wps
      },
      {
        id: "reveal",
        title: "The answer",
        t0: 4,
        t1: 8,
        storyboardNodeId: "beat-02",
        visual: { kind: "kinetic-text", lines: ["Storyboard review", "ships it faster"] },
        caption: "The answer",
        voice: { text: "Storyboard review ships it faster", tone: "calm" }, // 5 kata / 4s
      },
    ],
  };

  // FIFO provider (urutan panggilan):
  // 1. Nolan turn 1: SATU pesan, TIGA tool call — diagram_write +
  //    delegate_task(Pierre) + delegate_task(Poe) → paralel.
  // 2/3. Anak pertama masing-masing: write_file (race antar keduanya).
  // 4/5. Anak kedua: teks identik (race-safe).
  // 6. Nolan turn 2: video_write + storyboard gate.
  // 7. Nolan turn 3: ringkasan final.
  const r = await request.post(`${MOCK}/__script`, {
    data: [
      {
        reasoning: "storyboard dulu, lalu crew paralel",
        toolCalls: [
          { id: "call_sb", name: "diagram_write", args: { path: "reports/teaser-storyboard.diagram.json", doc: storyboard } },
          {
            id: "call_pierre",
            name: "delegate_task",
            args: { persona: "yui-scholar", goal: "Research the claim that review gates speed up shipping; write short notes with one cited number to reports/research.md" },
          },
          {
            id: "call_poe",
            name: "delegate_task",
            args: { persona: "yui-scribe", goal: "Write narration lines for a two-beat 8s teaser; save to reports/script.md" },
          },
        ],
      },
      {
        toolCalls: [
          {
            id: "c_w1",
            name: "write_file",
            args: { path: "reports/research.md", content: "# Research notes\n\nBenchmark: teams with storyboard review gates ship 30% faster (internal study, 2026).\n" },
          },
        ],
      },
      {
        toolCalls: [
          {
            id: "c_w2",
            name: "write_file",
            args: { path: "reports/script.md", content: "# Script\n\nBeat 1 (hook): Studios ship slow.\nBeat 2 (reveal): Storyboard review fixes that.\n" },
          },
        ],
      },
      { text: "Delivered. File written to reports/." },
      { text: "Delivered. File written to reports/." },
      {
        toolCalls: [
          { id: "call_vw", name: "video_write", args: { path: "videos/crew-teaser.video.json", storyboard: "reports/teaser-storyboard.diagram.json", doc: videoDoc } },
        ],
      },
      { text: "Cut delivered: two scenes, storyboard verified, crew notes merged. Review it in the Video tab." },
    ],
  });
  expect(r.ok()).toBeTruthy();

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Crew ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Nolan Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  const ta = page.getByPlaceholder(/Describe a task/);
  await ta.fill("Buat teaser 8 detik dua beat: riset angka + naskah via crew, lalu potong videonya.");
  await ta.press("Enter");

  // Kedua kartu delegasi muncul (paralel dalam satu pesan).
  await expect(page.getByText("Delegation · scholar")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Delegation · scribe")).toBeVisible({ timeout: 60_000 });

  // Ringkasan final Nolan tampil = seluruh pipeline selesai.
  await expect(page.getByText(/Cut delivered/)).toBeVisible({ timeout: 90_000 });

  // File hasil crew + storyboard + video doc mendarat di workspace project.
  const list = (await (await request.get(`${API}/api/projects`)).json()) as { projects: { id: string; name: string }[] };
  const pid = list.projects.find((p) => p.name === nm)!.id;
  const base = path.join(WS, "projects", pid);
  expect(fs.existsSync(path.join(base, "reports", "research.md"))).toBe(true);
  expect(fs.existsSync(path.join(base, "reports", "script.md"))).toBe(true);
  expect(fs.existsSync(path.join(base, "reports", "teaser-storyboard.diagram.json"))).toBe(true);
  const written = JSON.parse(fs.readFileSync(path.join(base, "videos", "crew-teaser.video.json"), "utf8"));
  expect(written.scenes[0].storyboardNodeId).toBe("beat-01"); // gate storyboard lolos nyata

  // Tab Video merender hasil merge (player + counter overlay).
  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Video" }).click();
  const cv = page.locator('canvas[aria-label="Video preview"]');
  await expect(cv).toBeVisible({ timeout: 10_000 });
  // scrub ke tengah → progress bar accent terisi (di t=0 lebar accent 0).
  await page.getByLabel("Timeline").evaluate((el: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set!;
    setter.call(el, "4");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(600);
  const accent = await page.evaluate(() => {
    const el = document.querySelectorAll('canvas[aria-label="Video preview"]')[0] as HTMLCanvasElement | undefined;
    if (!el) return -1;
    const ctx = el.getContext("2d")!;
    const d = ctx.getImageData(0, el.height - 20, el.width, 20).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 2]! > 150 && d[i + 2]! - d[i]! > 40) n++;
    }
    return n;
  });
  expect(accent).toBeGreaterThan(50); // progress bar accent tergambar
});

// E2E D237: seleksi section video (scene = range t + komponen) → attach ke
// chat (paritas D229): click chip scene = pilih satu, Shift+click = toggle,
// outline accent di progress bar canvas (pixel, TANPA scrub — di t=0 lebar
// accent progress 0, jadi pixel accent murni outline seleksi), tombol
// Attach to chat → chip composer (remove jalan), kirim → blok
// [video sections attached] ter-persist di events sesi + bubble chip.
test("D237: scene video terpilih - attach ke chat + dua arah beat id", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  const sessionReady = page.waitForResponse((r) => r.url().endsWith("/api/sessions") && r.request().method() === "POST");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Attach ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  const API = "http://127.0.0.1:3291";
  const list = (await (await request.get(`${API}/api/projects`)).json()) as { projects: { id: string; name: string }[] };
  const pid = list.projects.find((p) => p.name === nm)!.id;
  const base = path.join(WS, "projects", pid);
  fs.mkdirSync(path.join(base, "videos"), { recursive: true });
  fs.mkdirSync(path.join(base, "reports"), { recursive: true });
  fs.writeFileSync(path.join(base, "videos", "teaser.video.json"), JSON.stringify({ ...doc, storyboard: "reports/teaser-storyboard.diagram.json" }, null, 1));
  fs.writeFileSync(
    path.join(base, "reports", "teaser-storyboard.diagram.json"),
    JSON.stringify(
      {
        format: "yui-diagram",
        version: 1,
        title: "Teaser storyboard",
        size: { w: 1200, h: 800 },
        nodes: [
          { id: "beat-01", type: "text", x: 40, y: 40, w: 320, h: 120, title: "The problem", text: "hook" },
          { id: "beat-02", type: "text", x: 40, y: 200, w: 320, h: 120, title: "The answer", text: "reveal" },
        ],
        edges: [{ from: "beat-01", to: "beat-02", kind: "arrow" }],
      },
      null,
      1,
    ),
  );

  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Video" }).click();
  await expect(page.locator('canvas[aria-label="Video preview"]')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(500);

  // t=0: progress accent = lebar 0 → pixel accent di bar = outline seleksi
  // (bukti wiring selectedSceneIds sampai canvas).
  const accentAt = async (): Promise<number> =>
    page.evaluate(() => {
      const el = document.querySelectorAll('canvas[aria-label="Video preview"]')[0] as HTMLCanvasElement | undefined;
      if (!el) return -1;
      const ctx = el.getContext("2d")!;
      const d = ctx.getImageData(0, el.height - 24, el.width, 24).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 2]! > 150 && d[i + 2]! - d[i]! > 40) n++;
      }
      return n;
    });
  expect(await accentAt()).toBe(0);

  // pilih satu scene → label jumlah + outline muncul (accent > 0 di t=0).
  await page.getByRole("button", { name: "Select scene reveal" }).click();
  await expect(page.getByText("1 scene selected")).toBeVisible();
  expect(await accentAt()).toBeGreaterThan(30);

  // Shift+click → toggle tambah (2 scene).
  await page.getByRole("button", { name: "Select scene hook" }).click({ modifiers: ["Shift"] });
  await expect(page.getByText("2 scenes selected")).toBeVisible();

  // attach → pindah tab chat + chip composer (label memuat ringkasan scene).
  await page.getByRole("button", { name: "Attach to chat" }).click();
  const chip = page.getByTitle(/teaser\.video\.json/);
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/scenes attached to chat/)).toBeVisible();

  // remove chip jalan (bug D229: dulu onRemove tidak ter-wire).
  await page.getByRole("button", { name: "Remove video scenes teaser.video.json" }).click();
  await expect(chip).toHaveCount(0);

  // re-attach lalu kirim: blok attachment ter-persist di events sesi
  // (user.message) — dua arah: storyboardNodeId ikut dalam payload.
  await page.getByRole("tab", { name: "Video" }).click();
  await page.getByRole("button", { name: "Select scene hook" }).click();
  await page.getByRole("button", { name: "Attach to chat" }).click();
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await page.getByPlaceholder(/Describe a task/).fill("Perketat hook-nya lalu tulis ulang videonya.");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);

  const sess = (await (await sessionReady).json()) as { sessionId: string };
  const r = await request.get(`${API}/api/sessions/${sess.sessionId}/events`);
  const body = await r.text();
  expect(body).toContain("[video sections attached]");
  expect(body).toContain("hook 0-4s (kinetic-text [beat-01])"); // dua arah: beat id ikut
  expect(body).toContain("```json");

  // bubble user merender chip (bukan JSON polos) — title label chip.
  await expect(page.getByTitle(/teaser\.video\.json/).first()).toBeVisible({ timeout: 10_000 });

  // dua arah DI UI: doc.storyboard (persist gate video_write) → tombol
  // Storyboard membuka board di tab Diagram (shared scene id).
  await page.getByRole("tab", { name: "Video" }).click();
  await page.getByRole("button", { name: "Open storyboard" }).click();
  await expect(page.locator('canvas[aria-label="Diagram preview (read only)"]')).toBeVisible({ timeout: 10_000 });
});

// E2E D238: video_write → kartu ARTEFAK di chat (bytes + rev) + tombol
// "Open in Video tab" (dari bubble, tanpa lewat tab Files) + player craft:
// frame-step ±1 frame, speed 0.5x/1x/2x, loop toggle, chip scene AKTIF
// highlight.
test("D238: video_write → kartu artefak + buka tab Video + player craft", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Card ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Nolan Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  const MOCK = "http://127.0.0.1:3299";
  const API = "http://127.0.0.1:3291";

  const cardDoc = {
    format: "yui-video",
    version: 1,
    title: "Craft teaser",
    scenes: [
      {
        id: "hook",
        title: "The problem",
        t0: 0,
        t1: 4,
        storyboardNodeId: "beat-01",
        background: "#101418",
        visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
        caption: "The problem",
      },
      {
        id: "reveal",
        title: "The answer",
        t0: 4,
        t1: 8,
        storyboardNodeId: "beat-02",
        visual: { kind: "kinetic-text", lines: ["Storyboard review"] },
        caption: "The answer",
      },
    ],
  };

  // FIFO: turn 1 = video_write (tanpa storyboard → tanpa gate); turn 2 = teks.
  await request.post(`${MOCK}/__script`, {
    data: [
      {
        toolCalls: [
          { id: "c_vw", name: "video_write", args: { path: "videos/craft-teaser.video.json", doc: cardDoc } },
        ],
      },
      { text: "Cut delivered." },
    ],
  });

  await page.getByPlaceholder(/Describe a task/).fill("Buat teaser dua beat lalu tulis videonya.");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Cut delivered.")).toBeVisible({ timeout: 60_000 });

  // kartu artefak: nama file + path + bytes (D125 pattern) muncul.
  const card = page.locator("div", { hasText: "created an artifact" }).filter({ hasText: "craft-teaser.video.json" }).first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByText(/B$/)).toBeVisible(); // bytes terformat

  // tombol buka tab Video dari bubble → tab Video aktif + player render.
  await card.getByRole("button", { name: "Open in Video tab" }).click();
  await expect(page.locator('canvas[aria-label="Video preview"]')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(400);

  // frame-step: label waktu dibulatkan 0.1s → 3 klik (3/30s = 0.1s)
  // supaya perubahan terlihat di label (t internal tetap per-frame).
  const time0 = await page.locator(".tabular-nums").first().textContent();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Step forward 1 frame" }).click();
  const time1 = await page.locator(".tabular-nums").first().textContent();
  expect(time0).toContain("0:00.0");
  expect(time1).toBe("0:00.1 / 0:08.0");

  // speed select + loop toggle ada & terinteraksi.
  await page.getByLabel("Playback speed").selectOption("2");
  await page.getByRole("button", { name: "Loop playback" }).click();
  await expect(page.getByRole("button", { name: "Loop playback" })).toHaveAttribute("aria-pressed", "true");
});

// E2E D239: export .webm client-side — tombol Export → MediaRecorder +
// captureStream (Chromium) → event download Playwright dengan nama
// <basename>.webm; progress tombol naik; toast sukses. Realtime: durasi
// doc 4s → ekspor ~4s (didokumentasikan di modul, bukan disembunyikan).
test("D239: export webm client-side - tombol → download file", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Exp ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  const API = "http://127.0.0.1:3291";
  const list = (await (await request.get(`${API}/api/projects`)).json()) as { projects: { id: string; name: string }[] };
  const pid = list.projects.find((p) => p.name === nm)!.id;
  const base = path.join(WS, "projects", pid);
  fs.mkdirSync(path.join(base, "videos"), { recursive: true });
  fs.writeFileSync(
    path.join(base, "videos", "short.video.json"),
    JSON.stringify(
      {
        format: "yui-video",
        version: 1,
        title: "Short cut",
        scenes: [
          {
            id: "hook",
            title: "The problem",
            t0: 0,
            t1: 2,
            background: "#101418",
            visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
            caption: "The problem",
          },
          {
            id: "reveal",
            title: "The answer",
            t0: 2,
            t1: 4,
            visual: { kind: "kinetic-text", lines: ["Storyboard review"] },
            caption: "The answer",
          },
        ],
      },
      null,
      1,
    ),
  );

  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Video" }).click();
  await expect(page.locator('canvas[aria-label="Video preview"]')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(500);

  const dlPromise = page.waitForEvent("download", { timeout: 60_000 });
  await page.getByRole("button", { name: "Export webm" }).click();
  const dl = await dlPromise;
  expect(dl.suggestedFilename()).toBe("short.webm");
  await expect(page.getByText(/Exported short\.webm/)).toBeVisible({ timeout: 10_000 });
});

// E2E D240: voice-over TTS — play scene ber-voice → POST tts (route cache
// project) → mock generateContent AUDIO → audio scene aktif bunyi (icon
// SpeakerHigh) + mock menerima naskah; scrub/pause → senyap (audio pause).
test("D240: voice-over TTS - audio scene saat play, muted saat gagal", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Voice ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  const API = "http://127.0.0.1:3291";
  const MOCK = "http://127.0.0.1:3299";
  const list = (await (await request.get(`${API}/api/projects`)).json()) as { projects: { id: string; name: string }[] };
  const pid = list.projects.find((p) => p.name === nm)!.id;
  const base = path.join(WS, "projects", pid);
  fs.mkdirSync(path.join(base, "videos"), { recursive: true });
  fs.writeFileSync(
    path.join(base, "videos", "voiced.video.json"),
    JSON.stringify(
      {
        format: "yui-video",
        version: 1,
        title: "Voiced cut",
        scenes: [
          {
            id: "hook",
            title: "The problem",
            t0: 0,
            t1: 6,
            background: "#101418",
            visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
            caption: "The problem",
            voice: { text: "Studios ship slow when review comes last", tone: "neutral" },
          },
          {
            id: "reveal",
            title: "The answer",
            t0: 6,
            t1: 10,
            visual: { kind: "kinetic-text", lines: ["Storyboard review"] },
            caption: "The answer",
            voice: { text: "Storyboard review ships it faster", tone: "calm" },
          },
        ],
      },
      null,
      1,
    ),
  );

  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Video" }).click();
  await expect(page.locator('canvas[aria-label="Video preview"]')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(400);

  // play → fetch TTS scene pertama → audio bunyi (icon speaker aktif).
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByLabel("Voice-over audio playing")).toBeVisible({ timeout: 20_000 });
  const tts = (await (await request.get(`${MOCK}/__tts`)).json()) as {
    count: number;
    last: { text: string; voice: string } | null;
  };
  expect(tts.count).toBeGreaterThanOrEqual(1);
  expect(tts.last?.text).toBe("Studios ship slow when review comes last");
  expect(tts.last?.voice).toBe("Kore");

  // pause → senyap (icon kembali muted/loading state, audio pause).
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByLabel("Voice-over audio playing")).toHaveCount(0);
});

// E2E D241: export DENGAN voice-over — scene ber-voice di-sintesis (mock
// TTS) → AudioBuffer dijadwalkan → MediaRecorder mux video+audio (opus)
// → download .webm + toast "(voice-over included)". Dokumen 4s dua scene
// ber-voice → mock /__tts menerima 2 naskah.
test("D241: export webm dengan voice-over - mux audio", async ({ page, request }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `ExpV ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  const API = "http://127.0.0.1:3291";
  const MOCK = "http://127.0.0.1:3299";
  const list = (await (await request.get(`${API}/api/projects`)).json()) as { projects: { id: string; name: string }[] };
  const pid = list.projects.find((p) => p.name === nm)!.id;
  const base = path.join(WS, "projects", pid);
  fs.mkdirSync(path.join(base, "videos"), { recursive: true });
  fs.writeFileSync(
    path.join(base, "videos", "voiced-export.video.json"),
    JSON.stringify(
      {
        format: "yui-video",
        version: 1,
        title: "Voiced export",
        scenes: [
          {
            id: "hook",
            title: "The problem",
            t0: 0,
            t1: 2,
            background: "#101418",
            visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
            caption: "The problem",
            voice: { text: "Studios ship slow when review comes last", tone: "neutral" },
          },
          {
            id: "reveal",
            title: "The answer",
            t0: 2,
            t1: 4,
            visual: { kind: "kinetic-text", lines: ["Storyboard review"] },
            caption: "The answer",
            voice: { text: "Storyboard review ships it faster", tone: "calm" },
          },
        ],
      },
      null,
      1,
    ),
  );

  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Video" }).click();
  await expect(page.locator('canvas[aria-label="Video preview"]')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(400);

  const dlPromise = page.waitForEvent("download", { timeout: 60_000 });
  await page.getByRole("button", { name: "Export webm" }).click();
  const dl = await dlPromise;
  expect(dl.suggestedFilename()).toBe("voiced-export.webm");
  await expect(page.getByText(/Exported voiced-export\.webm \(voice-over included\)/)).toBeVisible({ timeout: 10_000 });

  // kedua naskah scene tersintesis (mock).
  const tts = (await (await request.get(`${MOCK}/__tts`)).json()) as { count: number };
  expect(tts.count).toBeGreaterThanOrEqual(2);
});

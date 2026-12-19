// E2E D127: renderer canvas tab Design menampilkan SEMUA label/varian text
// (bug user: "banyak konten khususnya label tidak tampil di tab Design, tapi
// lengkap di Try it"). Dua akar masalah yang diuji:
//  1. auto-fit saat file/halaman dimuat (dulu view statis zoom 0.5 → layar
//     lebar terpotong off-canvas; Try it selalu fit → terlihat lengkap);
//  2. alpha text tidak mengalikan fills[0].opacity (persona mengirim
//     fillOpacity 0 utk teks → label alpha-0 di canvas, normal di prototype).
// Metode: seed design JSON langsung ke workspace; sampling pixel canvas:
//  - frame bbox = RUN pixel exact #16161c >= 40 (dot grid antialiasing
//    1px tidak lolos filter run),
//  - label = kluster pixel terang per-x (gap 24px), tiap kluster >= 40 px.
// Skala: layar 1200px → fit zoom ~0.59 → teks 28px ≈ 16.5px di canvas.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";
const COLW = 150;
const SCREEN_W = COLW * 8;
const TEXT_W = 100;

function textShape(id: string, label: string, x: number, y: number, extra: Record<string, unknown> = {}, parentId: string, height = 40): object {
  return {
    id,
    name: id,
    type: "text",
    x,
    y,
    width: TEXT_W,
    height,
    fills: [{ color: "#2c2c34", opacity: 1 }],
    parentId,
    text: label,
    fontSize: 28,
    color: "#f4f4f5",
    ...extra,
  };
}

function buildFile(id: string): object {
  const shapes: Record<string, object> = {};
  const roots: string[] = [];
  shapes.scr1 = {
    id: "scr1",
    name: "Screen",
    type: "frame",
    x: 0,
    y: 0,
    width: SCREEN_W,
    height: 600,
    fills: [{ color: "#16161c", opacity: 1 }],
    children: [],
    isScreen: true,
    parentId: null,
  };
  roots.push("scr1");
  const kid = (s: object) => {
    shapes[s.id as string] = s;
  };
  const attach = (frameId: string, s: object) => {
    kid(s);
    (shapes[frameId] as { children: string[] }).children.push(s.id as string);
  };
  // kolom 0-4 + 7: teks langsung anak layar (varian di extra).
  attach("scr1", textShape("t0", "AAA", 0 * COLW + 10, 100));
  attach("scr1", textShape("t1", "BBB", 1 * COLW + 10, 100, { fills: [{ color: "#2c2c34", opacity: 0 }] }));
  attach("scr1", textShape("t2", "CCC", 2 * COLW + 10, 100, { fontFamily: "Inter", fontWeight: 600 }));
  attach("scr1", textShape("t3", "DDD", 3 * COLW + 10, 100, { align: "center" }));
  attach("scr1", textShape("t4", "EEE", 4 * COLW + 10, 100, { rotation: 30 }));
  attach("scr1", textShape("t7", "HHH", 7 * COLW + 10, 100, { opacity: 0.6 }));
  // D129: verifikasi center vertikal — kotak JAUH lebih tinggi dari teks
  // (label button: h80 vs teks 1 baris) → teks harus di tengah, bukan atas.
  attach("scr1", textShape("t8", "VVV", 10, 300, {}, "scr1", 80));
  // kolom 5: teks dalam GROUP (group fill transparan by design).
  kid({
    id: "g5",
    name: "grp",
    type: "group",
    x: 5 * COLW,
    y: 80,
    width: 140,
    height: 200,
    fills: [{ color: "#000000", opacity: 0 }],
    parentId: "scr1",
    children: [],
  });
  (shapes.scr1 as { children: string[] }).children.push("g5");
  attach("g5", textShape("t5", "FFF", 0, 20, {}, "g5"));
  // kolom 6: teks dalam FRAME bersarang (fill beda utk visual beda).
  kid({
    id: "f6",
    name: "inner",
    type: "frame",
    x: 6 * COLW,
    y: 80,
    width: 140,
    height: 200,
    fills: [{ color: "#20202a", opacity: 1 }],
    parentId: "scr1",
    children: [],
    isScreen: false,
  });
  (shapes.scr1 as { children: string[] }).children.push("f6");
  attach("f6", textShape("t6", "GGG", 10, 20, {}, "f6"));
  return {
    id,
    name: "CanvasLabels",
    projectId: null,
    revn: 1,
    updatedAt: Date.now(),
    pages: [{ id: "p1", name: "Page 1", background: "#0a0a0e", roots, shapes }],
  };
}

test("D127: semua label text tampak di canvas Design (auto-fit + alpha), paritas Try it", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `CanvasLabels ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  // seed design JSON langsung ke workspace (fast, tanpa REST PUT).
  fs.mkdirSync(path.join(WS, "design"), { recursive: true });
  fs.writeFileSync(path.join(WS, "design", "canvaslabels1.json"), JSON.stringify(buildFile("canvaslabels1")));

  // tab Design hanya muncul saat persona aktif = designer (Picasso).
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Design" }).click();
  await expect(page.locator("canvas").last()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500); // font async

  // sampling canvas utama (elemen canvas TERAKHIR; dua sebelumnya = ruler).
  const stats = await page.evaluate(() => {
    const cvs = document.querySelectorAll("canvas");
    const cv = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
    if (!cv) return { error: "no canvas" };
    const ctx = cv.getContext("2d")!;
    const W = cv.width;
    const H = cv.height;
    const img = ctx.getImageData(0, 0, W, H).data;
    // frame bbox: hanya RUN pixel exact #16161c >= 40 berurutan (fill solid);
    // dot grid 1px + blend antialiasing tidak pernah membentuk run panjang.
    let fx0 = W,
      fy0 = H,
      fx1 = 0,
      fy1 = 0;
    for (let y = 0; y < H; y++) {
      let run = 0;
      for (let x = 0; x <= W; x++) {
        const i = (y * W + x) * 4;
        const is = x < W && img[i] === 22 && img[i + 1] === 22 && img[i + 2] === 28;
        if (is) {
          run++;
        } else {
          if (run >= 40) {
            if (x - run < fx0) fx0 = x - run;
            if (x > fx1) fx1 = x;
            if (y < fy0) fy0 = y;
            if (y > fy1) fy1 = y;
          }
          run = 0;
        }
      }
    }
    // kluster pixel teks terang (>110; teks penuh 244, opacity 0.6 ~137):
    // kelompokkan per x, gap 24px = kluster baru.
    const xs: number[] = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (img[i]! > 110 && img[i + 1]! > 110 && img[i + 2]! > 110) xs.push(x);
      }
    }
    xs.sort((a, b) => a - b);
    const clusters: Array<{ x0: number; x1: number; n: number }> = [];
    for (const x of xs) {
      const last = clusters[clusters.length - 1];
      if (last && x - last.x1 <= 24) {
        last.x1 = x;
        last.n++;
      } else {
        clusters.push({ x0: x, x1: x, n: 1 });
      }
    }
    const labels = clusters.filter((c) => c.n >= 30);
    // D128: label nama frame (dulu abu #71717a utk SEMUA frame) harus hilang
    // dari render default - count pixel exact abu = 0.
    let gray = 0;
    for (let i = 0; i < img.length; i += 4) {
      if (img[i] === 113 && img[i + 1] === 113 && img[i + 2] === 122) gray++;
    }
    // D129: teks VVV (kotak world y300-380, h80 vs teks 1 baris) → pixel
    // terang hanya di band TENGAH vertikal, band ATAS kosong (dulu menempel
    // atas). Canvas x: kolom 0 = 40..100; y: (300+oy)*z .. (380+oy)*z.
    let vTop = 0;
    let vMid = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 40; x <= 100; x++) {
        const i = (y * W + x) * 4;
        const bright = img[i]! > 110 && img[i + 1]! > 110 && img[i + 2]! > 110;
        if (!bright) continue;
        // t0 "AAA" world y100-140 → canvas ~186-210; band VVV: 300-347.
        if (y >= 300 && y < 347) {
          if (y < 312) vTop++;
          if (y >= 312 && y <= 335) vMid++;
        }
      }
    }
    return { W, H, frame: { fx0, fy0, fx1, fy1 }, labels, gray, vTop, vMid };
  });
  expect(stats.error).toBeUndefined();
  const s = stats as {
    W: number;
    H: number;
    frame: { fx0: number; fy0: number; fx1: number; fy1: number };
    labels: Array<{ x0: number; x1: number; n: number }>;
    gray: number;
    vTop: number;
    vMid: number;
  };
  console.log("FRAME:", JSON.stringify(s.frame), "LABELS:", JSON.stringify(s.labels));
  // fit: layar 1200 world termuat penuh (run bbox >= 80% lebar canvas).
  expect(s.frame.fx1 - s.frame.fx0).toBeGreaterThanOrEqual(s.W * 0.8);
  expect(s.frame.fy1 - s.frame.fy0).toBeGreaterThanOrEqual(200);
  // SEMUA 8 label tergambar: control, fillOpacity 0, Inter, align center,
  // rotation, group, nested frame, opacity 0.6.
  expect(s.labels.length, JSON.stringify(s.labels)).toBe(8);
  // D128: tanpa seleksi, TIDAK ada pixel label nama frame abu-abu.
  expect(s.gray).toBe(0);
  // D129: VVV center vertikal — band atas kotak (y<312) kosong, band tengah
  // (312-335) berisi teks. Kode lama (menempel atas) menggambar di y 300-317
  // → vTop > 0 dan gagal di sini.
  expect(s.vTop).toBe(0);
  expect(s.vMid).toBeGreaterThan(30);

  // D128: klik area kosong frame bersarang (f6) → frame terpilih → nama
  // frame muncul di ATAS border (band y150-172) dengan warna aksen seleksi
  // #38bdf8 (outline + handle juga biru, tapi band atas hanya label).
  const pt = await page.evaluate(() => {
    const all = document.querySelectorAll("canvas");
    const cv = all[all.length - 1] as HTMLCanvasElement;
    const r = cv.getBoundingClientRect();
    return {
      x: r.left + 620 * (r.width / cv.width),
      y: r.top + 250 * (r.height / cv.height),
    };
  });
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(400);
  const post = await page.evaluate(() => {
    const all = document.querySelectorAll("canvas");
    const cv = all[all.length - 1] as HTMLCanvasElement;
    const ctx = cv.getContext("2d")!;
    const W = cv.width;
    const img = ctx.getImageData(0, 0, W, cv.height).data;
    let blue = 0;
    let labelBand = 0;
    for (let y = 0; y < cv.height; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const b = img[i] === 56 && img[i + 1] === 189 && img[i + 2] === 248;
        if (b) blue++;
        // label 11*zoom px ter-antialias: deteksi "kebiruan" di band di atas
        // border f6 (y150-172, x550-660) - bg band gelap polos, satu-satunya
        // biru di situ = label nama frame terpilih.
        if (
          y >= 150 &&
          y <= 172 &&
          x >= 550 &&
          x <= 660 &&
          img[i]! < 160 &&
          img[i + 1]! > 100 &&
          img[i + 2]! > 160
        )
          labelBand++;
      }
    }
    return { blue, labelBand };
  });
  expect(post.blue).toBeGreaterThan(40);
  expect(post.labelBand).toBeGreaterThan(8);

  // paritas prototype: "Try it" menampilkan semua 8 label di DOM.
  await page.getByRole("button", { name: "Try it" }).click();
  await expect(page.getByText("revn").first()).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1200);
  for (const t of ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG", "HHH"]) {
    await expect(page.getByText(t).first()).toBeVisible();
  }
});

// D131: reproduksi laporan user — label text dengan kotak disamakan PENUH
// dengan button (x0 y0 w294 h48, sejajar button) harus center vertikal,
// paritas canvas vs "Try it". (D129 fix t8; kasus ini tombol+label nyata.)
function vcBuild(id: string): object {
  const shapes: Record<string, object> = {};
  shapes.scr1 = {
    id: "scr1",
    name: "Screen",
    type: "frame",
    x: 0,
    y: 0,
    width: 375,
    height: 812,
    fills: [{ color: "#16161c", opacity: 1 }],
    children: [],
    isScreen: true,
    parentId: null,
  };
  shapes.btn1 = {
    id: "btn1",
    name: "Button Sign in",
    type: "frame",
    isScreen: false,
    x: 40,
    y: 100,
    width: 294,
    height: 48,
    fills: [{ color: "#2c2c34", opacity: 1 }],
    parentId: "scr1",
    children: ["lbl1"],
  };
  shapes.lbl1 = {
    id: "lbl1",
    name: "Label",
    type: "text",
    x: 0,
    y: 0,
    width: 294,
    height: 48,
    fills: [{ color: "#2c2c34", opacity: 1 }],
    parentId: "btn1",
    text: "Sign in",
    fontSize: 16,
    fontWeight: 500,
    color: "#f4f4f5",
    align: "center",
  };
  (shapes.scr1 as { children: string[] }).children = ["btn1"];
  return {
    id,
    name: "VCLabel",
    projectId: null,
    revn: 1,
    updatedAt: Date.now(),
    pages: [{ id: "p1", name: "Page 1", background: "#0a0a0e", roots: ["scr1"], shapes }],
  };
}

test("D131: label button full-height center (canvas + Try it paritas)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `VCLabel ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  fs.mkdirSync(path.join(WS, "design"), { recursive: true });
  fs.writeFileSync(path.join(WS, "design", "vclabel1.json"), JSON.stringify(vcBuild("vclabel1")));

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Design" }).click();
  await expect(page.locator("canvas").last()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500);

  // CANVAS: bbox button (run exact #2c2c34) + pita teks (pixel terang).
  const cv = await page.evaluate(() => {
    const cvs = document.querySelectorAll("canvas");
    const el = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
    if (!el) return { error: "no canvas" };
    const ctx = el.getContext("2d")!;
    const W = el.width;
    const H = el.height;
    const img = ctx.getImageData(0, 0, W, H).data;
    let bx0 = W,
      by0 = H,
      bx1 = 0,
      by1 = 0;
    for (let y = 0; y < H; y++) {
      let run = 0;
      for (let x = 0; x <= W; x++) {
        const i = (y * W + x) * 4;
        const is = x < W && img[i] === 44 && img[i + 1]! === 44 && img[i + 2]! === 52;
        if (is) run++;
        else {
          if (run >= 40) {
            if (x - run < bx0) bx0 = x - run;
            if (x > bx1) bx1 = x;
            if (y < by0) by0 = y;
            if (y > by1) by1 = y;
          }
          run = 0;
        }
      }
    }
    let ty0 = H,
      ty1 = 0;
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const i = (y * W + x) * 4;
        if (img[i]! > 180 && img[i + 1]! > 180 && img[i + 2]! > 180) {
          if (y < ty0) ty0 = y;
          if (y > ty1) ty1 = y;
          break;
        }
      }
    }
    return { by0, by1, ty0, ty1 };
  });
  expect(cv.ty1, "canvas: label ketemu").toBeGreaterThan(0);
  const cvDelta = Math.abs((cv.ty0 + cv.ty1) / 2 - (cv.by0 + cv.by1) / 2);
  expect(cvDelta, "canvas: label center di button").toBeLessThan(4);

  // PROTOTYPE "Try it": posisi visual teks via Range vs rect button.
  await page.getByRole("button", { name: "Try it" }).click();
  await page.waitForTimeout(1200);
  const proto = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("div")].find(
      (d) => d.style.backgroundColor === "rgb(44, 44, 52)",
    );
    if (!btn) return { error: "button div tidak ketemu" };
    const br = btn.getBoundingClientRect();
    const lbl = [...btn.children].find((c) => (c.textContent ?? "").includes("Sign in"));
    if (!lbl) return { error: "label div tidak ketemu" };
    const rng = document.createRange();
    rng.selectNodeContents(lbl);
    const tr = rng.getBoundingClientRect();
    return { btnCenter: br.y + br.height / 2, txtCenter: tr.y + tr.height / 2 };
  });
  expect(proto.txtCenter, "proto: label ketemu").toBeDefined();
  expect(Math.abs(proto.txtCenter - proto.btnCenter), "proto: label center di button").toBeLessThan(4);
});

const VC_VARS = [
  { key: "wm16", text: "lumina", fs: 16, fw: 500, w: 140, h: 28, x: 40, y: 40 },
  { key: "wm14", text: "lumina", fs: 14, fw: 500, w: 140, h: 28, x: 40, y: 110 },
  { key: "wm10", text: "lumina", fs: 10, fw: 500, w: 140, h: 28, x: 40, y: 180 },
  { key: "wm16h60", text: "lumina", fs: 16, fw: 500, w: 140, h: 60, x: 40, y: 250 },
  { key: "para", text: "Save your work and sync across all devices", fs: 14, fw: 400, w: 240, h: 60, x: 40, y: 330 },
  { key: "over", text: "lumina", fs: 40, fw: 500, w: 140, h: 28, x: 40, y: 410 },
];

function vcTextBuild(id: string): object {
  const shapes: Record<string, object> = {};
  const kids: string[] = [];
  shapes.vcref = {
    id: "vcref",
    name: "Ref",
    type: "rect",
    x: 300,
    y: 860,
    width: 50,
    height: 30,
    fills: [{ color: "#26262e", opacity: 1 }],
    parentId: "scr",
  };
  kids.push("vcref");
  for (const v of VC_VARS) {
    const rid = `r_${v.key}`;
    shapes[rid] = {
      id: rid,
      name: "Backing",
      type: "rect",
      x: v.x,
      y: v.y,
      width: v.w,
      height: v.h,
      fills: [{ color: "#26262e", opacity: 1 }],
      parentId: "scr",
    };
    const tid = `t_${v.key}`;
    shapes[tid] = {
      id: tid,
      name: v.key === "wm16" ? "Wordmark" : "Text",
      type: "text",
      x: v.x,
      y: v.y,
      width: v.w,
      height: v.h,
      fills: [{ color: "#26262e", opacity: 1 }],
      parentId: "scr",
      text: v.text,
      fontSize: v.fs,
      fontWeight: v.fw,
      color: "#f4f4f5",
      align: "left",
    };
    kids.push(rid, tid);
  }
  shapes.scr = {
    id: "scr",
    name: "Screen",
    type: "frame",
    x: 0,
    y: 0,
    width: 375,
    height: 940,
    fills: [{ color: "#16161c", opacity: 1 }],
    children: kids,
    isScreen: true,
    parentId: null,
  };
  return {
    id,
    name: "VCText",
    projectId: null,
    revn: 1,
    updatedAt: Date.now(),
    pages: [{ id: "p1", name: "Page 1", background: "#0a0a0e", roots: ["scr"], shapes }],
  };
}

test("D132: teks standalone center vertikal (Wordmark, variasi fs/H, overflow ter-clip)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `VCText ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  fs.mkdirSync(path.join(WS, "design"), { recursive: true });
  fs.writeFileSync(path.join(WS, "design", "vctext1.json"), JSON.stringify(vcTextBuild("vctext1")));

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Design" }).click();
  await expect(page.locator("canvas").last()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500);

  // CANVAS: rect referensi #26262e (300,860,50,30 — tanpa teks) untuk solve
  // zoom/offset; box tiap varian dihitung dari geometri seed, band ink =
  // pixel terang dalam box (±6px). Run-based per varian tidak bisa dipakai
  // karena ink fs40 memotong run fill rect menjadi dua.
  const boxes = await page.evaluate((variants) => {
    const cvs = document.querySelectorAll("canvas");
    const el = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
    if (!el) return { error: "no canvas" };
    const ctx = el.getContext("2d")!;
    const W = el.width;
    const H = el.height;
    const img = ctx.getImageData(0, 0, W, H).data;
    const rows: Array<{ y: number; x0: number; x1: number }> = [];
    for (let y = 0; y < H; y++) {
      let run = 0;
      let runStart = 0;
      let bestX0 = -1;
      let bestX1 = -1;
      for (let x = 0; x <= W; x++) {
        const i = (y * W + x) * 4;
        const is = x < W && img[i] === 38 && img[i + 1]! === 38 && img[i + 2]! === 46;
        if (is) {
          if (run === 0) runStart = x;
          run++;
        } else {
          if (run >= 20) {
            bestX0 = runStart;
            bestX1 = x - 1;
          }
          run = 0;
        }
      }
      if (bestX0 >= 0) rows.push({ y, x0: bestX0, x1: bestX1 });
    }
    const clusters: Array<{ y0: number; y1: number; x0: number; x1: number }> = [];
    let cur: { y0: number; y1: number; x0: number; x1: number } | null = null;
    for (const r of rows) {
      if (cur && r.y - cur.y1 <= 2) {
        cur.y1 = r.y;
        cur.x0 = Math.min(cur.x0, r.x0);
        cur.x1 = Math.max(cur.x1, r.x1);
      } else {
        if (cur) clusters.push(cur);
        cur = { y0: r.y, y1: r.y, x0: r.x0, x1: r.x1 };
      }
    }
    if (cur) clusters.push(cur);
    // referensi = cluster paling bawah (rect 300,860,50,30)
    const ref = clusters
      .filter((c) => Math.abs((c.y1 - c.y0 + 1) / 30 - (c.x1 - c.x0 + 1) / 50) < 0.3)
      .sort((a, b) => b.y1 - a.y1)[0];
    if (!ref) return { error: "ref rect tidak ketemu", n: clusters.length };
    const zoom = (ref.y1 - ref.y0 + 1) / 30;
    const ox = ref.x0 / zoom - 300;
    const oy = ref.y0 / zoom - 860;
    const out: Array<{ key: string; by0: number; by1: number; ty0: number; ty1: number }> = [];
    for (const v of variants) {
      const bx0 = Math.round((v.x + ox) * zoom);
      const bx1 = Math.round((v.x + v.w + ox) * zoom);
      const by0 = Math.round((v.y + oy) * zoom);
      const by1 = Math.round((v.y + v.h + oy) * zoom);
      let ty0 = -1;
      let ty1 = -1;
      for (let y = Math.max(0, by0 - 6); y <= Math.min(H - 1, by1 + 6); y++) {
        for (let x = Math.max(0, bx0); x <= Math.min(W - 1, bx1); x++) {
          const i = (y * W + x) * 4;
          if (img[i]! > 180 && img[i + 1]! > 180 && img[i + 2]! > 180) {
            if (ty0 < 0) ty0 = y;
            ty1 = y;
            break;
          }
        }
      }
      out.push({ key: v.key, by0, by1, ty0, ty1 });
    }
    return { zoom: +zoom.toFixed(3), out };
  }, VC_VARS);

  const KEYS = ["wm16", "wm14", "wm10", "wm16h60", "para", "over"];
  const TOL = [2.5, 2.5, 3, 2.5, 4, 3];
  expect(boxes.error, "canvas terbaca").toBeFalsy();
  expect((boxes.out ?? []).length, "jumlah varian terukur").toBe(6);
  console.log("D132 zoom:", boxes.zoom);
  (boxes.out ?? []).forEach((b, i) => {
    const key = KEYS[i]!;
    expect(b.ty1, `${key}: ink teks ketemu`).toBeGreaterThan(0);
    const boxC = (b.by0 + b.by1) / 2;
    const inkC = (b.ty0 + b.ty1) / 2;
    console.log(`D132 ${key}: box ${b.by0}-${b.by1} ink ${b.ty0}-${b.ty1} delta ${(inkC - boxC).toFixed(1)}`);
    expect(Math.abs(inkC - boxC), `${key}: ink center di box`).toBeLessThan(TOL[i]!);
    if (key === "over") {
      expect(b.ty0, "over: ink ter-clip atas (paritas overflow hidden)").toBeGreaterThanOrEqual(b.by0 - 1);
      expect(b.ty1, "over: ink ter-clip bawah (paritas overflow hidden)").toBeLessThanOrEqual(b.by1 + 1);
    }
  });
});

// D171: menu klik kanan kini punya "Export to PNG" — shape target
// (subtree komponen/group/frame/screen) dirender 2x + crop bbox lalu
// diunduh sebagai PNG alpha tunggal. Menu juga terbuka tanpa handler
// attach (host DesignTab selalu menyediakannya di sesi aktif).
test("D171: klik kanan shape → Export to PNG (menu + unduhan + toast)", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `CtxExport ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  // WS bersifat lintas-test/run: file test lain (canvaslabels, dll)
  // menumpuk dan Design tab auto-open file pertama → pastikan satu-satunya
  // file design adalah milik test ini.
  fs.rmSync(path.join(WS, "design"), { recursive: true, force: true });
  fs.mkdirSync(path.join(WS, "design"), { recursive: true });
  fs.writeFileSync(path.join(WS, "design", "ctxexport1.json"), JSON.stringify(buildFile("ctxexport1")));

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: "Design" }).click();
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1500); // auto-fit + font async

  // klik kanan di tengah area frame (halaman 1200x600 fit → tengah canvas
  // selalu di dalam frame).
  const box = await cv.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "right" });
  const exportBtn = page.getByRole("button", { name: "Export to PNG" });
  await expect(exportBtn).toBeVisible({ timeout: 5_000 });
  // attach tetap ada di sesi aktif (host menyediakan handler)
  await expect(page.getByRole("button", { name: /Attach component to chat/ })).toBeVisible();

  const dlPromise = page.waitForEvent("download", { timeout: 20_000 });
  await exportBtn.click();
  const dl = await dlPromise;
  // buildFile() hardcode file name "CanvasLabels" (id ≠ name) → slug
  // "canvaslabels"; shape root bernama "Screen".
  expect(dl.suggestedFilename()).toBe("canvaslabels-screen.png");
  await expect(page.getByText("Exported canvaslabels-screen.png")).toBeVisible({ timeout: 10_000 });
});

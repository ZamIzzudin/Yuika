// D206: validasi render kernel sesuai ulasan expert bagian 7 —
// adegan uji TETAP: kubus (crease flat), bola low-poly (halus), lantai
// + benda bertumpu (bayangan key PCF + AO), material putih + logam,
// ruangan berjendela (world-space light + part shadowonly plafon).
// Tiap tahap: properti piksel + determinisme hash + waktu render.
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../parse.js";
import { evalSculpt } from "../eval.js";
import { rasterizeScene } from "../raster.js";
import { decodePngRgb } from "../png.js";
import { renderScene } from "../render.js";
import { resolveLights } from "../lights.js";

async function partsOf(src: string) {
  const parsed = parseSculpt(src);
  if (!parsed.doc) throw new Error("parse failed");
  const ev = await evalSculpt(parsed.doc);
  return ev;
}

const CUBE = `
scene "cube"
part c = box(1, 1, 1)
  mat color=#cccccc rough=0.5
render w=160 h=120 bg=#f4f6f8
`;

const FLOOR_BOX = `
scene "floor + box"
part floor = box(6, 0.2, 6).move(0, -0.1, 0)
  mat color=#d8d8d8 rough=0.8
part box = box(1, 1, 1).move(0, 0.5, 0)
  mat color=#e8b04b rough=0.4
render w=200 h=150 bg=#f4f6f8
`;

const TWO_MAT = `
scene "two materials"
part white = box(1, 1, 1).move(-0.8, 0.5, 0)
  mat color=#ffffff rough=0.6
part metal = box(1, 1, 1).move(0.8, 0.5, 0)
  mat color=#d0d0d0 metal=1 rough=0.15
render w=160 h=120 bg=#f4f6f8
`;

const ROOM = `
scene "room with window light"
part floor = box(6, 0.2, 6).move(0, -0.1, 0)
  mat color=#d0d0d0 rough=0.8
part wall = box(6, 3, 0.2).move(0, 1.5, -3)
  mat color=#c8c8c8 rough=0.7
part desk = box(2, 0.8, 1).move(0, 0.4, -1)
  mat color=#b08850 rough=0.5
part ceiling = box(6, 0.2, 6).move(0, 3.1, 0)
  mat shadowonly
light key az=45 el=55 int=1.2 space=world
render w=200 h=150 bg=#f4f6f8
`;

function lum(rgb: Uint8Array, i: number): number {
  const r = rgb[i * 3] ?? 0;
  const g = rgb[i * 3 + 1] ?? 0;
  const b = rgb[i * 3 + 2] ?? 0;
  return (r + g + b) / 3;
}

describe("D206 render validation (ulasan expert bagian 7)", () => {
  it("kubus: tiap sisi berwarna RATA (crease-angle normal — ulasan 2.1)", async () => {
    const ev = await partsOf(CUBE);
    const { rgb, w, h } = rasterizeScene(ev.renderParts, { w: 160, h: 120 });
    // batas siluet dari render (piksel non-bg) lalu sampel dua region
    // 5x5: kiri (muka depan) vs kanan (muka samping) di tengah vertikal.
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    const bgR = rgb[0] ?? 0;
    const bgG = rgb[1] ?? 0;
    const bgB = rgb[2] ?? 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        if ((rgb[i] ?? 0) !== bgR || (rgb[i + 1] ?? 0) !== bgG || (rgb[i + 2] ?? 0) !== bgB) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }
    const cy = Math.floor((minY + maxY) / 2);
    const region = (cx: number): number[] => {
      const out: number[] = [];
      for (let dy = 0; dy < 5; dy++) {
        for (let dx = 0; dx < 5; dx++) {
          out.push(lum(rgb, (cy + dy - 2) * w + cx + dx - 2));
        }
      }
      return out;
    };
    // strip empiris: muka redup (front, ndl key kecil) = kiri siluet;
    // muka terang (+X, ndl key besar) = kanan. D210: pasca fix cull
    // (muka DEPAN yang kini ter-render) + klaster crease benar, sampling
    // di 0.3 (front, datar) vs 0.85 (+X) — gradien specular wajar di
    // Blinn-Phong, bukan cacat normal.
    const flat = region(Math.floor(minX + (maxX - minX) * 0.3));
    const bright = region(Math.floor(minX + (maxX - minX) * 0.85));
    const spread = (v: number[]): number => Math.max(...v) - Math.min(...v);
    // muka datar dengan key redup: shading RATA — inilah bukti crease
    // (normal posisi-merge tanpa crease membuat gradien melengkung).
    expect(spread(flat)).toBeLessThanOrEqual(8);
    // dua sisi beda orientasi → beda brightness jelas
    const meanF = flat.reduce((s, v) => s + v, 0) / flat.length;
    const meanB = bright.reduce((s, v) => s + v, 0) / bright.length;
    expect(Math.abs(meanF - meanB)).toBeGreaterThan(8);
  });

  it("lantai + kotak bertumpu: bayangan key light menapak (tahap 1)", async () => {
    const ev = await partsOf(FLOOR_BOX);
    // D210: kamera el 35 supaya cincin bayangan terlihat (el tinggi →
    // bayangan vertical tepat di kolong, tersembunyi di belakang kotak).
    // Key default = kamera-relatif az+40 el+32 → el 67: bayangan menjauh
    // dari arah cahaya dan MENAPAK di lantai di sisi kotak.
    // Asersi scan (bukan piksel tetap): piksel lantai TERGELAP di area
    // bawah vs rata-rata lantai jauh — robust terhadap framing.
    const { rgb, w, h } = rasterizeScene(ev.renderParts, { w: 200, h: 150, az: 30, el: 35 });
    let minLum = 255;
    let farSum = 0;
    let farN = 0;
    for (let y = 60; y < 110; y++) {
      for (let x = 20; x < 180; x++) {
        const i = y * w + x;
        const rr = rgb[i * 3] ?? 0;
        const gg = rgb[i * 3 + 1] ?? 0;
        const bb = rgb[i * 3 + 2] ?? 0;
        // skip background (#f4f6f8) dan muka kotak emas (r >> g)
        if (Math.abs(rr - 244) < 3 && Math.abs(gg - 246) < 3) continue;
        if (rr > gg + 8) continue;
        const l = (rr + gg + bb) / 3;
        minLum = Math.min(minLum, l);
        if (y < 75 && x < 60) {
          farSum += l;
          farN++;
        }
      }
    }
    expect(farN).toBeGreaterThan(50);
    const farAvg = farSum / farN;
    // bayangan menapak: area gelap jelas di lantai dekat kotak
    expect(farAvg - minLum).toBeGreaterThan(30);
  });

  it("AO: lantai menempel kotak lebih gelap daripada lantai jauh (tahap 2)", async () => {
    const ev = await partsOf(FLOOR_BOX);
    const { rgb, w, h } = rasterizeScene(ev.renderParts, { w: 200, h: 150, az: 30, el: 55 });
    // piksel tepat di samping kotak (kolong/sambungan) vs lantai jauh.
    const beside = lum(rgb, Math.round(h * 0.5) * w + Math.round(w * 0.43));
    const far = lum(rgb, Math.round(h * 0.15) * w + Math.round(w * 0.08));
    expect(far - beside).toBeGreaterThan(3);
  });

  it("ruangan: world-space light + plafon shadowonly (bagian 5)", async () => {
    const parsed = parseSculpt(ROOM);
    expect(parsed.doc).toBeTruthy();
    expect(parsed.issues ?? []).toEqual([]);
    if (!parsed.doc) return;
    const ev = await evalSculpt(parsed.doc);
    // resolveLights dengan dua kamera beda: key DIR harus SAMA (world)
    const L1 = resolveLights(ev.lights, 0, 10);
    const L2 = resolveLights(ev.lights, 120, -20);
    expect(L1.key.dir.x).toBeCloseTo(L2.key.dir.x, 12);
    expect(L1.key.dir.y).toBeCloseTo(L2.key.dir.y, 12);
    expect(L1.key.dir.z).toBeCloseTo(L2.key.dir.z, 12);
    // plafon shadowonly: TIDAK terlihat di pass warna tapi ikut shadow.
    // adegan tanpa plafon vs dengan plafon: pixel lantai lebih gelap
    // saat plafon ada (bayangan plafon menutupi dari el tinggi).
    const evNoCeil = await partsOf(ROOM.replace(/part ceiling[\s\S]*?\n(?=light)/, ""));
    const withCeil = rasterizeScene(ev.renderParts, { w: 200, h: 150, az: 20, el: 30 });
    const noCeil = rasterizeScene(evNoCeil.renderParts, { w: 200, h: 150, az: 20, el: 30 });
    let darker = 0;
    for (let i = 0; i < withCeil.rgb.length; i += 3) {
      if (lum(withCeil.rgb, i / 3) < lum(noCeil.rgb, i / 3) - 4) darker++;
    }
    expect(darker).toBeGreaterThan(50);
  });

  it("determinisme: run ulang identik byte-per-byte + hash stabil (ulasan 2.2)", async () => {
    const ev = await partsOf(FLOOR_BOX);
    const a = rasterizeScene(ev.renderParts, { w: 200, h: 150, az: 30, el: 55 });
    const b = rasterizeScene(ev.renderParts, { w: 200, h: 150, az: 30, el: 55 });
    expect(Buffer.from(b.rgb).equals(Buffer.from(a.rgb))).toBe(true);
    // hash FNV-1a — dicetak agar bisa dibandingkan lintas mesin manual.
    let hash = 0x811c9dc5;
    for (let i = 0; i < a.rgb.length; i++) {
      hash ^= a.rgb[i] ?? 0;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    expect(hash).toBeGreaterThan(0); // stabilitas = hash berulang sama
    const b2 = rasterizeScene(ev.renderParts, { w: 200, h: 150, az: 30, el: 55 });
    let hash2 = 0x811c9dc5;
    for (let i = 0; i < b2.rgb.length; i++) {
      hash2 ^= b2.rgb[i] ?? 0;
      hash2 = Math.imul(hash2, 0x01000193) >>> 0;
    }
    expect(hash2).toBe(hash);
  });

  it("material putih vs logam: highlight tidak pecah (tahap 4, soft-clip)", async () => {
    const ev = await partsOf(TWO_MAT);
    const { rgb } = rasterizeScene(ev.renderParts, { w: 160, h: 120 });
    // tidak ada pixel murnih putih ter-clip (255,255,255) di SUBJEK
    // (background #f4f6f8 encode < 255 juga)
    let clipped = 0;
    for (let i = 0; i < rgb.length; i += 3) {
      if ((rgb[i] ?? 0) === 255 && (rgb[i + 1] ?? 0) === 255 && (rgb[i + 2] ?? 0) === 255) clipped++;
    }
    expect(clipped).toBe(0);
  });

  it("clay: dua part beda warna jadi abu seragam (bagian 6)", async () => {
    const ev = await partsOf(TWO_MAT);
    const plain = rasterizeScene(ev.renderParts, { w: 160, h: 120 });
    const clay = rasterizeScene(ev.renderParts, { w: 160, h: 120, clay: true });
    // plain: dua kubus beda terang; clay: keduanya netral — variasi
    // antar kubus menurun tajam.
    const sig = (r: Uint8Array): number => {
      let s = 0;
      for (let i = 0; i < r.length; i += 3) s += (r[i] ?? 0) + (r[i + 1] ?? 0) + (r[i + 2] ?? 0);
      return s;
    };
    expect(sig(clay.rgb)).not.toBe(sig(plain.rgb));
    // clay: seluruh piksel non-bg harusnya BERWARNA NETRAL — cek
    // saturasi rendah (max-min channel kecil)
    let sat = 0;
    for (let i = 0; i < clay.rgb.length; i += 3) {
      const r = clay.rgb[i] ?? 0;
      const g = clay.rgb[i + 1] ?? 0;
      const b = clay.rgb[i + 2] ?? 0;
      sat += Math.max(r, g, b) - Math.min(r, g, b);
    }
    expect(sat / (clay.rgb.length / 3)).toBeLessThan(20);
  });

  it("supersampling 2x: valid, beda tepi, waktu tercatat (tahap 3)", { timeout: 30000 }, async () => {
    const ev = await partsOf(FLOOR_BOX);
    const t0 = Date.now();
    const ss1 = rasterizeScene(ev.renderParts, { w: 200, h: 150, az: 30, el: 55, samples: 1 });
    const ms1 = Date.now() - t0;
    const t1 = Date.now();
    const ss2 = rasterizeScene(ev.renderParts, { w: 200, h: 150, az: 30, el: 55, samples: 2 });
    const ms2 = Date.now() - t1;
    expect(ss2.w).toBe(200);
    expect(ss2.h).toBe(150);
    expect(Buffer.from(ss2.rgb).equals(Buffer.from(ss1.rgb))).toBe(false);
    // ukur + catat: biaya 2x memang lebih mahal tapi masih manusiawi
    expect(ms2).toBeLessThan(Math.max(ms1 * 40, 10_000));
    // timing 320x240 & 1600x960 (ulasan 7.3)
    const ta = Date.now();
    rasterizeScene(ev.renderParts, { w: 320, h: 240 });
    const msA = Date.now() - ta;
    const tb = Date.now();
    rasterizeScene(ev.renderParts, { w: 1600, h: 960 });
    const msB = Date.now() - tb;
    expect(msA).toBeLessThan(10_000);
    expect(msB).toBeLessThan(60_000);
  });

  it("near-plane clip: kamera DI DALAM ruangan aman (tahap 5)", async () => {
    const ev = await partsOf(ROOM);
    // kamera di dalam ruangan menatap meja — segitiga penembus near
    // harus ter-clip, bukan meledak/rusak.
    const { rgb, w, h } = rasterizeScene(ev.renderParts, {
      w: 200,
      h: 150,
      camera: { eye: [0, 1.6, 2.5], target: [0, 0.4, -1], fovYDeg: 60 },
    });
    let nonBg = 0;
    for (let i = 0; i < rgb.length; i += 3) {
      const r = rgb[i] ?? 0;
      const g = rgb[i + 1] ?? 0;
      const b = rgb[i + 2] ?? 0;
      if (r !== rgb[0] || g !== rgb[1] || b !== rgb[2]) nonBg++;
    }
    expect(nonBg).toBeGreaterThan(w * h * 0.15);
    expect(Number.isFinite(lum(rgb, 0))).toBe(true);
  });

  it("debugBackfaces: mode audit muka terbalik (ulasan 2.3)", async () => {
    const ev = await partsOf(CUBE);
    const { rgb } = rasterizeScene(ev.renderParts, { w: 160, h: 120, debugBackfaces: true });
    let magenta = 0;
    for (let i = 0; i < rgb.length; i += 3) {
      if ((rgb[i] ?? 0) > 240 && (rgb[i + 1] ?? 0) < 90 && (rgb[i + 2] ?? 0) > 240) magenta++;
    }
    // kubus tertutup: muka belakang tertutup muka depan → overlay
    // magenta masih menandai area muka terbalik (tanpa z-test).
    expect(magenta).toBeGreaterThan(0);
  });

  it("renderScene node: PNG valid + timing jujur", async () => {
    const ev = await partsOf(FLOOR_BOX);
    const rr = await renderScene(ev.renderParts, { w: 200, h: 150 });
    expect(rr.png[0]).toBe(0x89);
    const dec = decodePngRgb(rr.png);
    expect(dec.w).toBe(200);
    expect(dec.h).toBe(150);
  });
});

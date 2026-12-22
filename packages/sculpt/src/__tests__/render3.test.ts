// D210: validasi render kernel v3 sesuai spec enhancement (fase 1-4):
//   * ground truth perspektif (spec 5.1): quad miring, z per-baris
//     dibanding analitik ray-intersect-plane (decode sRGB debug output)
//   * fill convention top-left (spec 5.2): dua diagonal quad byte-identik
//     (tepi bersama tergambar tepat sekali; interpolasi perspektif-koreksi
//     memberi posisi sama untuk triangulasi mana pun) + tanpa crack
//   * diagnostik (spec 13): tiap mode valid + deterministik + nilai kunci
//   * GGX (spec 8.3): highlight mengecil saat roughness naik; tint metal
//   * kualitas: shadowRes 512 (PCF 5x5), AO 12/16 sampel (spec 6.5/7.3)
//   * report render terstruktur (spec 16.2) + RENDER_VERSION 3 (D210); D212 = bias slope + refAt AO + alpha skip + 512 default
// Konstanta piksel dibekukan dari pengukuran (lihat TASKS D210).
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../parse.js";
import { evalSculpt, type PartResult } from "../eval.js";
import { rasterizeScene } from "../raster.js";
import { renderScene } from "../render.js";
import { decodePngRgb } from "../png.js";
import { RENDER_VERSION, srgbToLinear } from "../model.js";

async function partsOf(src: string) {
  const parsed = parseSculpt(src);
  if (!parsed.doc) throw new Error("parse failed");
  return evalSculpt(parsed.doc);
}

// ---- quad manual: bidang z = 2 + y (miring terhadap kamera) ----
// A(-1,-1,1) B(1,-1,1) C(1,1,3) D(-1,1,3); winding renderable
// (muka depan, pasca fix cull D210): diagonal AC = [0,2,3, 0,1,2],
// diagonal BD = [3,1,2, 1,3,0].
const XTILT = [-1, -1, 1, 1, -1, 1, 1, 1, 3, -1, 1, 3];
const quad = (idx: number[]): PartResult => ({
  name: "q",
  line: 1,
  positions: new Float32Array(XTILT),
  indices: new Uint32Array(idx),
  mat: { color: [0.8, 0.5, 0.3], metal: 0, rough: 0.5, emissive: [0, 0, 0], alpha: 1 },
  tris: 2,
  verts: 4,
  volume: 0,
  area: 0,
  bboxMin: [-1, -1, 1],
  bboxMax: [1, 1, 3],
  status: "NoError",
  components: 1,
  genus: 0,
  uvs: new Float32Array(8),
  uvMode: "planar",
});
const CAM = {
  eye: [0, 0, 6] as [number, number, number],
  target: [0, 0, 2] as [number, number, number],
  fovYDeg: 30,
};
const W = 160;
const H = 120;

describe("D210 ground truth perspektif (spec 5.1)", () => {
  it("depth mode: z per-baris cocok analitik ray∩plane (tol 0.05)", () => {
    const r = rasterizeScene([quad([0, 2, 3, 0, 1, 2])], {
      w: W,
      h: H,
      bg: "#000000",
      camera: CAM,
      debug: "depth",
    });
    const f = 1 / Math.tan((CAM.fovYDeg / 2) * (Math.PI / 180));
    // near 1.5, far 6.5 (dist 4, radius 1) — debug depth: t = 1-(z-near)/(far-near)
    const near = 1.5;
    const far = 6.5;
    for (const row of [5, 25, 60, 95]) {
      // NDC baris (pusat piksel, py membalik y): syndc = 1 - 2(row+0.5)/(H-1)
      const syndc = 1 - (2 * (row + 0.5)) / (H - 1);
      const dy = syndc / f;
      // ray p = (s*dx, s*dy, 6-s); plane z = 2 + y: 6-s = 2 + s*dy
      const zAn = 4 / (1 + dy);
      const byte = r.rgb[(row * W + 80) * 3] ?? 0;
      expect(byte).toBeGreaterThan(0); // tercover (bukan bg)
      const t = srgbToLinear(byte / 255);
      const zRec = far - t * (far - near);
      expect(Math.abs(zRec - zAn)).toBeLessThan(0.05);
    }
  });

  it("tanpa crack: baris tengah kontinu (tidak ada piksel bg di antara tepi)", () => {
    const r = rasterizeScene([quad([0, 2, 3, 0, 1, 2])], { w: W, h: H, bg: "#000000", camera: CAM });
    const row = 60;
    let first = -1;
    let last = -1;
    for (let x = 0; x < W; x++) {
      const i = (row * W + x) * 3;
      if (r.rgb[i] || r.rgb[i + 1] || r.rgb[i + 2]) {
        if (first < 0) first = x;
        last = x;
      }
    }
    expect(first).toBeGreaterThan(0);
    expect(last).toBeGreaterThan(first + 50);
    for (let x = first; x <= last; x++) {
      const i = (row * W + x) * 3;
      expect(r.rgb[i] || r.rgb[i + 1] || r.rgb[i + 2]).toBeTruthy();
    }
  });
});

describe("D210 fill convention top-left (spec 5.2)", () => {
  it("invarians triangulasi: dua diagonal quad byte-identik", () => {
    const a = rasterizeScene([quad([0, 2, 3, 0, 1, 2])], { w: W, h: H, bg: "#000000", camera: CAM });
    const b = rasterizeScene([quad([3, 1, 2, 1, 3, 0])], { w: W, h: H, bg: "#000000", camera: CAM });
    let covA = 0;
    let covB = 0;
    for (let i = 0; i < a.rgb.length; i += 3) {
      if (a.rgb[i] || a.rgb[i + 1] || a.rgb[i + 2]) covA++;
      if (b.rgb[i] || b.rgb[i + 1] || b.rgb[i + 2]) covB++;
    }
    // cakupan sama penuh + set piksel identik (tepi luar sama arah)
    expect(covA).toBeGreaterThan(10000);
    expect(covA).toBe(covB);
    expect(Array.from(a.rgb)).toEqual(Array.from(b.rgb));
  });
});

const CUBE = `
scene "cube"
part c = box(1, 1, 1)
  mat color=#cc8844 rough=0.5
render w=96 h=72 bg=#f4f6f8
`;

describe("D210 diagnostik (spec 13)", () => {
  it("tiap mode: valid + deterministik (render ulang byte-identik)", async () => {
    const ev = await partsOf(CUBE);
    for (const m of [
      "normal",
      "depth",
      "shadow",
      "ao",
      "albedo",
      "direct",
      "ambient",
      "wireframe",
    ] as const) {
      const a = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: m });
      const b = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: m });
      expect(Array.from(a.rgb)).toEqual(Array.from(b.rgb));
      expect(a.report.quality.debug).toBe(m);
    }
  });

  it("albedo: warna murni (center = hex material, tanpa lighting)", async () => {
    const ev = await partsOf(CUBE);
    const r = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: "albedo" });
    const i = (36 * 96 + 48) * 3;
    expect(Math.abs((r.rgb[i] ?? 0) - 0xcc)).toBeLessThanOrEqual(2);
    expect(Math.abs((r.rgb[i + 1] ?? 0) - 0x88)).toBeLessThanOrEqual(2);
    expect(Math.abs((r.rgb[i + 2] ?? 0) - 0x44)).toBeLessThanOrEqual(2);
  });

  it("normal: muka +Z kubus = (188,188,255)-ish (n*0.5+0.5)", async () => {
    const ev = await partsOf(CUBE);
    const r = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: "normal" });
    const i = (36 * 96 + 48) * 3;
    expect(Math.abs((r.rgb[i] ?? 0) - 188)).toBeLessThanOrEqual(3);
    expect(Math.abs((r.rgb[i + 1] ?? 0) - 188)).toBeLessThanOrEqual(3);
    expect(Math.abs((r.rgb[i + 2] ?? 0) - 255)).toBeLessThanOrEqual(3);
  });

  it("depth: grayscale; pusat lebih dekat (terang) daripada tepi", async () => {
    const ev = await partsOf(CUBE);
    const r = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: "depth" });
    const c = (36 * 96 + 48) * 3;
    const u = (12 * 96 + 12) * 3;
    expect(r.rgb[c]).toBe(r.rgb[c + 1]);
    expect(r.rgb[c + 1]).toBe(r.rgb[c + 2]);
    expect(r.rgb[c] ?? 0).toBeGreaterThan(r.rgb[u] ?? 0);
  });

  // D212 (expert §B): wajah datar TIDAK lagi gelap palsu — pusat muka
  // dan pojok atas keduanya AO penuh (dulu pojok "teroklusi" oleh
  // kedalaman pusatnya sendiri). Oklusi NYATA tetap ada di tepi siluet
  // (muka samping cube lebih dekat kamera) → min < 252.
  it("ao (D212): wajah datar penuh, oklusi nyata hanya di tepi", async () => {
    const ev = await partsOf(CUBE);
    const r = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: "ao" });
    const c = (36 * 96 + 48) * 3;
    const u = (12 * 96 + 12) * 3;
    expect(r.rgb[c] ?? 0).toBe(255);
    expect(r.rgb[u] ?? 0).toBe(255);
    let min = 255;
    for (let i = 0; i < r.rgb.length; i += 3) min = Math.min(min, r.rgb[i] ?? 255);
    expect(min).toBeLessThan(252);
    expect(min).toBeGreaterThanOrEqual(230);
  });

  it("wireframe: ada garis terang dan interior gelap", async () => {
    const ev = await partsOf(CUBE);
    const r = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: "wireframe" });
    let bright = 0;
    let dark = 0;
    for (let i = 0; i < r.rgb.length; i += 3) {
      if ((r.rgb[i] ?? 0) > 200) bright++;
      if (Math.abs((r.rgb[i] ?? 0) - 111) <= 6) dark++;
    }
    expect(bright).toBeGreaterThan(20);
    expect(dark).toBeGreaterThan(100);
  });

  it("direct != ambient (dua subsystem berbeda)", async () => {
    const ev = await partsOf(CUBE);
    const a = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: "direct" });
    const b = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, debug: "ambient" });
    let diff = 0;
    for (let i = 0; i < a.rgb.length; i++) diff += Math.abs((a.rgb[i] ?? 0) - (b.rgb[i] ?? 0));
    expect(diff).toBeGreaterThan(1000);
  });
});

const SPHERE = (rough: number, metal: number, color: string) => `
scene "s"
part s = sphere(r=0.8, seg=64)
  mat color=${color} metal=${metal} rough=${rough}
render w=160 h=120 bg=#000000
`;

describe("D210 GGX (spec 8.3)", () => {
  it("highlight mengecil saat roughness naik (0.15 -> 0.9)", async () => {
    const sharp = await partsOf(SPHERE(0.15, 1, "#ffffff"));
    const rough = await partsOf(SPHERE(0.9, 1, "#ffffff"));
    const a = rasterizeScene(sharp.renderParts, { ...sharp.render, lights: sharp.lights, shading: "ggx" });
    const b = rasterizeScene(rough.renderParts, { ...rough.render, lights: rough.lights, shading: "ggx" });
    const count = (rgb: Uint8Array, thr: number) => {
      let n = 0;
      for (let i = 0; i < rgb.length; i += 3) if ((rgb[i] ?? 0) >= thr) n++;
      return n;
    };
    expect(count(a.rgb, 240)).toBeGreaterThan(50);
    expect(count(b.rgb, 240)).toBe(0);
  });

  it("metal: highlight di-tint albedo (emas: r >> b di mid-tone)", async () => {
    const gold = await partsOf(SPHERE(0.25, 1, "#ffd24a"));
    const r = rasterizeScene(gold.renderParts, { ...gold.render, lights: gold.lights, shading: "ggx" });
    let sr = 0;
    let sb = 0;
    let n = 0;
    for (let i = 0; i < r.rgb.length; i += 3) {
      const v = r.rgb[i] ?? 0;
      if (v > 100 && v < 220) {
        sr += v;
        sb += r.rgb[i + 2] ?? 0;
        n++;
      }
    }
    expect(n).toBeGreaterThan(500);
    expect(sr / n - sb / n).toBeGreaterThan(30);
  });

  it("deterministik: render ulang byte-identik", async () => {
    const ev = await partsOf(SPHERE(0.2, 0.6, "#88aaff"));
    const a = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, shading: "ggx" });
    const b = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, shading: "ggx" });
    expect(Array.from(a.rgb)).toEqual(Array.from(b.rgb));
  });
});

const FLOOR_BOX = `
scene "fb"
part floor = box(6, 0.2, 6).move(0, -0.1, 0)
  mat color=#d8d8d8 rough=0.8
part box = box(1, 1, 1).move(0, 0.5, 0)
  mat color=#e8b04b rough=0.4
render w=200 h=150 bg=#f4f6f8
`;

describe("D210 kualitas render (spec 6.5/7.3)", () => {
  // D212: default 512 — uji beda via eksplisit 256 vs 512.
  it("shadowRes 512 (PCF 5x5): valid, beda dari 256, deterministik", async () => {
    const ev = await partsOf(FLOOR_BOX);
    const base = { ...ev.render, lights: ev.lights };
    const a = rasterizeScene(ev.renderParts, { ...base, shadowRes: 256 });
    const b = rasterizeScene(ev.renderParts, { ...base, shadowRes: 512 });
    const b2 = rasterizeScene(ev.renderParts, { ...base, shadowRes: 512 });
    expect(Array.from(b.rgb)).toEqual(Array.from(b2.rgb));
    expect(Array.from(a.rgb)).not.toEqual(Array.from(b.rgb));
    expect(a.report.quality.shadowRes).toBe(256);
    expect(b.report.quality.shadowRes).toBe(512);
  });

  it("aoSamples 16: valid, beda dari 8, deterministik", async () => {
    const ev = await partsOf(FLOOR_BOX);
    const base = { ...ev.render, lights: ev.lights };
    const a = rasterizeScene(ev.renderParts, base);
    const b = rasterizeScene(ev.renderParts, { ...base, ao: { samples: 16 } });
    const b2 = rasterizeScene(ev.renderParts, { ...base, ao: { samples: 16 } });
    expect(Array.from(b.rgb)).toEqual(Array.from(b2.rgb));
    expect(Array.from(a.rgb)).not.toEqual(Array.from(b.rgb));
    expect(b.report.quality.aoSamples).toBe(16);
  });

  it("ao intensity 0: AO mati (valid + deterministik)", async () => {
    const ev = await partsOf(FLOOR_BOX);
    const base = { ...ev.render, lights: ev.lights };
    const b = rasterizeScene(ev.renderParts, { ...base, ao: { intensity: 0 } });
    const b2 = rasterizeScene(ev.renderParts, { ...base, ao: { intensity: 0 } });
    expect(Array.from(b.rgb)).toEqual(Array.from(b2.rgb));
    expect(b.report.quality.aoIntensity).toBe(0);
  });
});

describe("D210 report render (spec 16.2)", () => {
  it("kamera auto default + quality default", async () => {
    const ev = await partsOf(CUBE);
    const r = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights });
    expect(r.report.camera.mode).toBe("auto");
    expect(r.report.camera.az).toBeCloseTo(35, 1);
    expect(r.report.camera.el).toBeCloseTo(18, 1);
    expect(r.report.camera.fovYDeg).toBeCloseTo(32, 1);
    expect(r.report.camera.dist).toBeGreaterThan(0);
    expect(r.report.camera.near).toBeGreaterThan(0);
    expect(r.report.quality.ssaa).toBe(1);
    expect(r.report.quality.shading).toBe("blinn-phong");
    expect(r.report.quality.shadowRes).toBe(512);
    expect(r.report.quality.transparentSkipped).toBe(0);
    expect(r.report.quality.aoSamples).toBe(8);
    expect(r.report.quality.aoIntensity).toBeCloseTo(0.85, 5);
    expect(r.report.quality.debug).toBeNull();
    expect(r.report.lights).toEqual([]);
  });

  it("kamera eksplisit: mode + az/el dari geometri", () => {
    const r = rasterizeScene([quad([0, 2, 3, 0, 1, 2])], { w: W, h: H, bg: "#000000", camera: CAM });
    expect(r.report.camera.mode).toBe("explicit");
    expect(r.report.camera.az).toBeCloseTo(180, 1);
    expect(r.report.camera.el).toBeCloseTo(0, 1);
    expect(r.report.camera.fovYDeg).toBeCloseTo(30, 1);
  });

  it("light world: slot/space/dir/intensity tercatat", async () => {
    const src = [
      'scene "room"',
      "part floor = box(6, 0.2, 6).move(0, -0.1, 0)",
      "  mat color=#d0d0d0 rough=0.8",
      "light key az=45 el=55 int=1.2 space=world",
      "render w=200 h=150 bg=#f4f6f8",
    ].join("\n");
    const ev = await partsOf(src);
    const r = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights });
    expect(r.report.lights).toHaveLength(1);
    const l = r.report.lights[0]!;
    expect(l.slot).toBe("key");
    expect(l.space).toBe("world");
    expect(l.intensity).toBeCloseTo(1.2, 5);
    const az = (45 * Math.PI) / 180;
    const el = (55 * Math.PI) / 180;
    expect(l.dir[0]).toBeCloseTo(Math.cos(el) * Math.sin(az), 3);
    expect(l.dir[1]).toBeCloseTo(Math.sin(el), 3);
    expect(l.dir[2]).toBeCloseTo(Math.cos(el) * Math.cos(az), 3);
  });

  it("renderScene (node): PNG valid + report ikut dikembalikan", async () => {
    const ev = await partsOf(CUBE);
    const rr = await renderScene(ev.renderParts, { ...ev.render, lights: ev.lights, w: 96, h: 72 });
    const { rgb, w, h } = decodePngRgb(rr.png);
    expect(w).toBe(96);
    expect(h).toBe(72);
    expect(rgb.length).toBe(96 * 72 * 3);
    expect(rr.report.quality.ssaa).toBe(1);
    expect(rr.report.camera.mode).toBe("auto");
  });
});

describe("D210 versi kernel", () => {
  it("RENDER_VERSION = 4 (D212: slope bias, AO acuan bidang, alpha skip, 512)", () => {
    expect(RENDER_VERSION).toBe(4);
  });
});

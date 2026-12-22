// D212 (konsultasi expert, "Perbaikan Render PNG 3D Studio") — validasi
// kernel v3.1 pada kode asli (uji pada kode asli, checklist dokumen):
//   * SSAO acuan bidang (refAt): lantai datar + kamera miring = AO 1.0
//     (dulu 0.68 → lantai menggelap 32% tanpa penghalang).
//   * Shadow acne: bias slope-scaled — bidang polos tanpa penghalang
//     100% terang s.d. sudut normal-cahaya 70 derajat (dokumen:
//     simulasi 100% s.d. 60 derajat, 97.1% di 70 derajat).
//   * Bayangan kontak tetap ada: box menyentuh lantai → area gelap
//     penuh di pangkal (efek samping bias baru tidak memutus kontak).
//   * Part alpha < 1 dilewati (kaca): albedo identik dengan scene tanpa
//     part itu + report.quality.transparentSkipped.
// Semua render kecil (<= 200x150) — deterministik lintas mesin.
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../parse.js";
import { evalSculpt, type PartResult } from "../eval.js";
import { rasterizeScene } from "../raster.js";

const partsOf = async (src: string) => {
  const parsed = parseSculpt(src);
  if (!parsed.doc) throw new Error("parse failed");
  return evalSculpt(parsed.doc);
};

// quad manual: lantai XZ (y=0) 8x8 — A(-4,0,-4) B(4,0,-4) C(4,0,4)
// D(-4,0,4); winding muka depan (dilihat dari atas, fix cull D210):
// [D,C,A],[C,B,A].
const FLOOR_POS = [-4, 0, -4, 4, 0, -4, 4, 0, 4, -4, 0, 4];
const FLOOR_IDX = [3, 2, 0, 2, 1, 0];
const floorPart = (): PartResult => ({
  name: "floor",
  line: 1,
  positions: new Float32Array(FLOOR_POS),
  indices: new Uint32Array(FLOOR_IDX),
  mat: { color: [0.8, 0.8, 0.8], metal: 0, rough: 0.5, emissive: [0, 0, 0], alpha: 1 },
  tris: 2,
  verts: 4,
  volume: 0,
  area: 0,
  bboxMin: [-4, 0, -4],
  bboxMax: [4, 0, 4],
  status: "NoError",
  components: 1,
  genus: 0,
  uvs: new Float32Array(8),
  uvMode: "planar",
});

// kamera elevasi ~33 derajat (skenario expert: lantai kosong, el 33)
const CAM33 = {
  eye: [0, 3.9, 6] as [number, number, number],
  target: [0, 0, 0] as [number, number, number],
  fovYDeg: 30,
};
const keyWorld = (el: number) => [{ slot: "key" as const, line: 1, az: 0, el, int: 1, space: "world" as const }];

describe("D212 SSAO acuan bidang (expert §B)", () => {
  it("lantai datar + kamera miring: AO penuh (1.0) di seluruh piksel lantai", () => {
    const r = rasterizeScene([floorPart()], {
      w: 160,
      h: 120,
      bg: "#000000",
      camera: CAM33,
      debug: "ao",
      ao: { samples: 8 },
    });
    let cov = 0;
    let mn = 255;
    let sum = 0;
    for (let i = 0; i < r.rgb.length; i += 3) {
      const v = r.rgb[i] ?? 0;
      if (v > 0) {
        cov++;
        sum += v;
        if (v < mn) mn = v;
      }
    }
    expect(cov).toBeGreaterThan(15000); // lantai tercover sebagian besar frame
    expect(mn).toBe(255); // dulu: ~173 (AO 0.68) — penggelapan palsu
    expect(sum / cov).toBeCloseTo(255, 1);
  });

  it("AO deterministik (render ulang byte-identik)", () => {
    const base = { w: 160, h: 120, bg: "#000000", camera: CAM33, debug: "ao" as const };
    const a = rasterizeScene([floorPart()], base);
    const b = rasterizeScene([floorPart()], base);
    expect(Array.from(a.rgb)).toEqual(Array.from(b.rgb));
  });
});

describe("D212 shadow acne bias slope-scaled (expert §A)", () => {
  // sudut normal-cahaya = 90 - el (lantai datar, key world):
  // el 45 → 45 derajat; el 30 → 60; el 20 → 70; el 15 → 75.
  for (const el of [45, 30, 20]) {
    for (const res of [512, 256] as const) {
      it(`lantai polos el=${el} res=${res}: 100% terang tanpa acne`, () => {
        const r = rasterizeScene([floorPart()], {
          w: 160,
          h: 120,
          bg: "#000000",
          camera: CAM33,
          debug: "shadow",
          shadowRes: res,
          lights: keyWorld(el),
        });
        let cov = 0;
        let mn = 255;
        for (let i = 0; i < r.rgb.length; i += 3) {
          const v = r.rgb[i] ?? 0;
          if (v > 0) {
            cov++;
            if (v < mn) mn = v;
          }
        }
        expect(cov).toBeGreaterThan(15000);
        expect(mn).toBe(255);
      });
    }
  }

  it("residual 75 derajat (el 15): tetap terang penuh (sisa PCF ringan)", () => {
    const r = rasterizeScene([floorPart()], {
      w: 160,
      h: 120,
      bg: "#000000",
      camera: CAM33,
      debug: "shadow",
      shadowRes: 256,
      lights: keyWorld(15),
    });
    let cov = 0;
    let lit = 0;
    let mn = 255;
    for (let i = 0; i < r.rgb.length; i += 3) {
      const v = r.rgb[i] ?? 0;
      if (v > 0) {
        cov++;
        if (v >= 128) lit++;
        if (v < mn) mn = v;
      }
    }
    expect(lit / cov).toBeCloseTo(1, 2);
    expect(mn).toBeGreaterThanOrEqual(200);
  });
});

const CONTACT = `
scene "contact"
part floor = box(6, 0.2, 6).move(0, -0.1, 0)
  mat color=#d8d8d8 rough=0.8
part box = box(1, 0.8, 1).move(0, 0.4, 0)
  mat color=#e8b04b rough=0.4
render w=200 h=150 bg=#f4f6f8
`;

describe("D212 bayangan kontak (efek samping bias baru)", () => {
  for (const res of [512, 256] as const) {
    it(`box menyentuh lantai res=${res}: bayangan pangkal tetap gelap penuh`, async () => {
      const ev = await partsOf(CONTACT);
      const r = rasterizeScene(ev.renderParts, {
        ...ev.render,
        lights: ev.lights,
        debug: "shadow",
        shadowRes: res,
      });
      let mn = 255;
      let dark = 0;
      for (let i = 0; i < r.rgb.length; i += 3) {
        const v = r.rgb[i] ?? 255;
        if (v < mn) mn = v;
        if (v < 100) dark++;
      }
      expect(mn).toBe(0); // inti bayangan penuh (0 = shadow total)
      expect(dark).toBeGreaterThan(80); // area kontak terlihat
    });
  }
});

const GLASS = `
scene "glass"
part solid = box(0.8, 0.8, 0.8).move(-0.6, 0.4, 0)
  mat color=#e8b04b rough=0.4
part glass = box(0.8, 0.8, 0.8).move(0.6, 0.4, 0)
  mat color=#aaccee rough=0.1 alpha=0.3
render w=200 h=150 bg=#f4f6f8
`;
const SOLID = `
scene "solid"
part solid = box(0.8, 0.8, 0.8).move(-0.6, 0.4, 0)
  mat color=#e8b04b rough=0.4
render w=200 h=150 bg=#f4f6f8
`;
// kamera eksplisit supaya framing identik (bbox kaca tidak menggeser
// kamera auto) — perbandingan piksel adil.
const CAM2 = {
  eye: [0, 1.6, 3.4] as [number, number, number],
  target: [0, 0.4, 0] as [number, number, number],
  fovYDeg: 30,
};

describe("D212 part alpha < 1 dilewati (expert §C)", () => {
  it("albedo scene kaca == scene tanpa kaca (kamera eksplisit)", async () => {
    const g = await partsOf(GLASS);
    const s = await partsOf(SOLID);
    const rg = rasterizeScene(g.renderParts, { ...g.render, lights: g.lights, camera: CAM2, debug: "albedo" });
    const rs = rasterizeScene(s.renderParts, { ...s.render, lights: s.lights, camera: CAM2, debug: "albedo" });
    expect(rg.report.quality.transparentSkipped).toBe(1);
    expect(rs.report.quality.transparentSkipped).toBe(0);
    expect(Array.from(rg.rgb)).toEqual(Array.from(rs.rgb));
  });

  it("kaca tidak menggelapkan scene (tidak ikut shadow pass)", async () => {
    // scene khusus: lantai + box di posisi kaca. alpha=1 → box terlihat
    // + memproyeksikan bayangan (ribuan piksel gelap); alpha=0.3 → box
    // dilewati (bukan caster) → lantai sepenuhnya terang.
    const mk = (alpha: number) => `
scene "glass${alpha}"
part floor = box(6, 0.2, 6).move(0, -0.1, 0)
  mat color=#d8d8d8 rough=0.8
part glass = box(0.8, 0.8, 0.8).move(0.6, 0.4, 0)
  mat color=#aaccee rough=0.1 alpha=${alpha}
render w=200 h=150 bg=#f4f6f8
`;
    const dark = async (alpha: number) => {
      const ev = await partsOf(mk(alpha));
      const r = rasterizeScene(ev.renderParts, { ...ev.render, lights: ev.lights, camera: CAM2, debug: "shadow" });
      let n = 0;
      for (let i = 0; i < r.rgb.length; i += 3) if ((r.rgb[i] ?? 255) < 128) n++;
      return n;
    };
    expect(await dark(1)).toBeGreaterThan(3000); // opaque: badan + bayangan
    expect(await dark(0.3)).toBe(0); // transparan: bukan caster
  });

  it("beauty: kaca tidak muncul (area kaca = background) + deterministik", async () => {
    const g = await partsOf(GLASS);
    const a = rasterizeScene(g.renderParts, { ...g.render, lights: g.lights, camera: CAM2 });
    const b = rasterizeScene(g.renderParts, { ...g.render, lights: g.lights, camera: CAM2 });
    expect(Array.from(a.rgb)).toEqual(Array.from(b.rgb));
    // sampel piksel area kaca (kanan): harus tepat warna bg #f4f6f8
    // (kaca dilewati; kamera eksplisit menempatkan kaca ~kanan-tengah).
    const i = (75 * 200 + 140) * 3;
    expect(a.rgb[i]).toBe(244);
    expect(a.rgb[i + 1]).toBe(246);
    expect(a.rgb[i + 2]).toBe(248);
  });
});

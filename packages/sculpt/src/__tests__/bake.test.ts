// D214 (RENDER-KERNEL fase 6 / spec P2): uji bake stylized deterministik.
//   * Determinisme byte: atlas + hash invalidation identik antar run.
//   * Kontribusi jujur (spec 12.1): spekular false, pose rest, bake1.
//   * Kontak: lantai di bawah kubus menggelap (shadow + AO raycast).
//   * Silang formula: texel lantai terang jauh dari okluser = formula
//     kernel (resolveLights + buildShadowMap + shadowFactor + ambient
//     hemi) — jalur raster bake harus cocok dengan jalur langsung.
//   * Unwrap: UV selalu [0,1]; mesh halus (bola) menduplikasi vertex
//     antar plane (bukti seam-unwrap bekerja).
//   * Invalidation (spec 12.3): hash berubah hanya pada input relevan.
//   * Alpha < 1 dilewati (konsisten dengan PNG render D212).
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../parse.js";
import { evalSculpt, type PartResult } from "../eval.js";
import { bakeScene, type BakeResult } from "../bake.js";
import { resolveLights } from "../lights.js";
import { buildShadowMap, shadowFactor, softClip, toByte } from "../raster.js";

const CONTACT_SRC = `
part floor = box(6, 0.2, 6).move(0, -0.1, 0)
  mat color=#c9c4ba rough=0.9
part cube = box(0.6, 0.6, 0.6).move(0, 0.1, 0)
  mat color=#e05545 rough=0.6
`;

const GLASS_SRC = `
part floor = box(6, 0.2, 6).move(0, -0.1, 0)
  mat color=#c9c4ba rough=0.9
part solid = box(0.8, 0.8, 0.8).move(-0.9, 0.1, 0)
  mat color=#e8b04b rough=0.4
part glass = box(0.8, 0.8, 0.8).move(0.9, 0.1, 0)
  mat color=#aaccee rough=0.1 alpha=0.3
`;

const bakeOf = async (src: string, opts?: Parameters<typeof bakeScene>[1]): Promise<BakeResult> => {
  const parsed = parseSculpt(src);
  if (!parsed.doc) throw new Error(`parse failed: ${parsed.issues.map((x) => x.message).join("; ")}`);
  const ev = await evalSculpt(parsed.doc);
  return bakeScene(ev.parts, opts);
};

const srgbToLin = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

describe("D214 bake determinisme dan kontrak", () => {
  it("atlas byte-identik antar dua bake", { timeout: 30000 }, async () => {
    const a = await bakeOf(CONTACT_SRC, { resolution: 256, aoRays: 16 });
    const b = await bakeOf(CONTACT_SRC, { resolution: 256, aoRays: 16 });
    expect(a.atlas.w).toBe(b.atlas.w);
    expect(a.atlas.rgb.length).toBe(b.atlas.rgb.length);
    for (let i = 0; i < a.atlas.rgb.length; i++) {
      if (a.atlas.rgb[i] !== b.atlas.rgb[i]) {
        expect.fail(`atlas byte beda di offset ${i}: ${a.atlas.rgb[i]} vs ${b.atlas.rgb[i]}`);
      }
    }
    expect(a.report.invalidation).toEqual(b.report.invalidation);
    expect(a.parts.length).toBe(2);
  });

  it("kontribusi tercatat jujur (spec 12.1): stylized tanpa spekular", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC, { resolution: 128, aoRays: 8 });
    expect(b.report.mode).toBe("stylized");
    expect(b.report.contributions.specular).toBe(false);
    expect(b.report.contributions.directDiffuse).toBe(true);
    expect(b.report.contributions.ao).toBe(true);
    expect(b.report.invalidation.pose).toBe("rest");
    expect(b.report.invalidation.algo).toBe("bake1");
    expect(b.report.atlas.parts).toBe(2);
    expect(b.report.atlas.coverageRatio).toBeGreaterThan(0);
  });

  it("UV bake selalu dalam [0,1] dan cakupan atlas terisi", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC, { resolution: 256, aoRays: 8 });
    for (const p of b.parts) {
      for (const u of p.uvs) {
        if (u < 0 || u > 1) expect.fail(`uv ${u} di luar [0,1] pada part ${p.name}`);
      }
      // mesh bake: jumlah indeks = jumlah segitiga sumber × 3
      expect(p.indices.length % 3).toBe(0);
      expect(p.indices.length / 3).toBeGreaterThan(0);
    }
    expect(b.report.atlas.coveredTexels).toBeGreaterThan(1000);
  });

  it("mesh halus menduplikasi vertex antar plane (seam unwrap)", { timeout: 30000 }, async () => {
    const src = `
part ball = sphere(0.5).move(0, 0.5, 0)
  mat color=#e05545 rough=0.5
`;
    const b = await bakeOf(src, { resolution: 256, aoRays: 8 });
    const ball = b.parts[0]!;
    // bola seg 48: mesh shading ~98 verts klaster halus, tapi segitiga
    // tersebar ke >1 plane → duplikasi harus menambah vertex output.
    expect(ball.positions.length / 3).toBeGreaterThan(50);
    // semua triangle tetap punya 3 vertex valid
    const nv = ball.positions.length / 3;
    for (const ix of ball.indices) {
      if (ix >= nv) expect.fail(`indeks ${ix} >= jumlah vertex ${nv}`);
    }
  });

  it("invalidation: hash berubah hanya pada input relevan (spec 12.3)", { timeout: 60000 }, async () => {
    const base = await bakeOf(CONTACT_SRC, { resolution: 128, aoRays: 8 });
    const recolor = await bakeOf(
      CONTACT_SRC.replace("#e05545", "#55a0e0"),
      { resolution: 128, aoRays: 8 },
    );
    const resize = await bakeOf(
      CONTACT_SRC.replace("box(0.6, 0.6, 0.6)", "box(0.8, 0.6, 0.6)"),
      { resolution: 128, aoRays: 8 },
    );
    const relight = await bakeOf(CONTACT_SRC, { resolution: 128, aoRays: 8, camAz: 80 });
    const i0 = base.report.invalidation;
    expect(recolor.report.invalidation.materials).not.toBe(i0.materials);
    expect(recolor.report.invalidation.geometry).toBe(i0.geometry);
    expect(resize.report.invalidation.geometry).not.toBe(i0.geometry);
    expect(resize.report.invalidation.materials).toBe(i0.materials);
    expect(relight.report.invalidation.lights).not.toBe(i0.lights);
    expect(relight.report.invalidation.geometry).toBe(i0.geometry);
  });
});

describe("D214 bake kualitas cahaya", () => {
  it("kontak: lantai bawah kubus lebih gelap dari area jauh", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC, { resolution: 256, aoRays: 16 });
    const lum = (x: number, y: number) => {
      const i = (y * b.atlas.w + x) * 3;
      return 0.2126 * b.atlas.rgb[i]! + 0.7152 * b.atlas.rgb[i + 1]! + 0.0722 * b.atlas.rgb[i + 2]!;
    };
    // region muka atas lantai (cell 0, plane +y): x 84..125, y 0..63;
    // pusat kubus = u,v 0.5 → (105, 32); pojok jauh = (90, 55).
    const near = lum(105, 32);
    const far = lum(90, 55);
    expect(near).toBeLessThan(far - 40);
  });

  it("AO vertex kubus: muka bawah lebih teroklusi dari muka atas", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC, { resolution: 128, aoRays: 16 });
    const cube = b.parts.find((p) => p.name === "cube")!;
    let aoBottom = 2;
    let aoTop = -1;
    for (let i = 0; i < cube.positions.length / 3; i++) {
      const y = cube.positions[i * 3 + 1]!;
      if (Math.abs(y - 0.1) < 0.02) aoBottom = Math.min(aoBottom, cube.ao[i]!);
      if (Math.abs(y - 0.7) < 0.02) aoTop = Math.max(aoTop, cube.ao[i]!);
    }
    expect(aoBottom).toBeLessThan(aoTop);
    expect(aoTop).toBeGreaterThanOrEqual(0.9);
  });

  it("silang formula kernel: texel lantai terang = jalur langsung (shadow 1, AO 1)", { timeout: 30000 }, async () => {
    const parsed = parseSculpt(CONTACT_SRC);
    if (!parsed.doc) throw new Error("parse failed");
    const ev = await evalSculpt(parsed.doc);
    const parts: PartResult[] = ev.parts;
    const b = bakeScene(parts, { resolution: 256, aoRays: 16, padding: 0 });
    // titik jauh dari kubus & bayangan: pojok (2.5, 0.1, 2.5), normal +y.
    const L = resolveLights([], 35, 18);
    const mn = [Infinity, Infinity, Infinity];
    const mx = [-Infinity, -Infinity, -Infinity];
    for (const p of parts) {
      for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k] ?? 0, p.bboxMin[k] ?? 0);
        mx[k] = Math.max(mx[k] ?? 0, p.bboxMax[k] ?? 0);
      }
    }
    const center = { x: (mn[0]! + mx[0]!) / 2, y: (mn[1]! + mx[1]!) / 2, z: (mn[2]! + mx[2]!) / 2 };
    let radius = 0.001;
    for (const p of parts) {
      for (let a = 0; a < 8; a++) {
        const x = a & 1 ? p.bboxMax[0] : p.bboxMin[0];
        const y = a & 2 ? p.bboxMax[1] : p.bboxMin[1];
        const z = a & 4 ? p.bboxMax[2] : p.bboxMin[2];
        radius = Math.max(radius, Math.hypot(x - center.x, y - center.y, z - center.z));
      }
    }
    const castParts = parts.filter((p) => p.mat.alpha >= 1);
    const sm = buildShadowMap(castParts, L, center, radius, 512);
    const pos = { x: 2.5, y: 0.1, z: 2.5 };
    const n = { x: 0, y: 1, z: 0 };
    const shadow = shadowFactor(sm, pos, n, center, radius);
    expect(shadow).toBe(1); // pra-syarat: titik ini memang tak terbayangi
    const alb = [srgbToLin(0xc9), srgbToLin(0xc4), srgbToLin(0xba)];
    const emis = [0, 0, 0];
    const metal = 0;
    const ndl = (d: { x: number; y: number; z: number }) => Math.max(0, d.y);
    const expected = [0, 1, 2].map((c) => {
      let v = emis[c]!;
      for (const dl of [L.key, L.fill, L.rim]) {
        v += ndl(dl.dir) * dl.i * alb[c]! * (1 - metal) * (c === 0 ? dl.col.r : c === 1 ? dl.col.g : dl.col.b);
      }
      const hemi = 1; // normal +y
      const top = c === 0 ? L.ambient.top.r : c === 1 ? L.ambient.top.g : L.ambient.top.b;
      v += top * alb[c]!; // AO = 1 (jauh dari okluser)
      return toByte(softClip(v));
    });
    // texel atlas titik tsb: region +y lantai (x0=84, y0=0, rw=42, rh=64);
    // u=z → (2.5+3)/6; v=x → (2.5+3)/6; inset half-texel.
    const px = Math.round(84 + 0.9167 * (42 - 1) + 0.5);
    const py = Math.round(0 + (1 - 0.9167) * (64 - 1) + 0.5);
    const i = (py * b.atlas.w + px) * 3;
    const got = [b.atlas.rgb[i]!, b.atlas.rgb[i + 1]!, b.atlas.rgb[i + 2]!];
    for (let c = 0; c < 3; c++) {
      expect(Math.abs(got[c]! - expected[c]!)).toBeLessThanOrEqual(2);
    }
  });

  it("part alpha < 1 tidak dibake (kaca) — konsisten render D212", { timeout: 30000 }, async () => {
    const b = await bakeOf(GLASS_SRC, { resolution: 256, aoRays: 8 });
    const names = b.parts.map((p) => p.name);
    expect(names).toContain("floor");
    expect(names).toContain("solid");
    expect(names).not.toContain("glass");
    expect(b.report.atlas.parts).toBe(2);
  });

  it("tanpa part opaque: hasil bake kosong tanpa error", { timeout: 30000 }, async () => {
    const b = await bakeOf(
      `
part ghost = box(1, 1, 1).move(0, 0.5, 0)
  mat color=#aaccee rough=0.1 alpha=0.3
`,
      { resolution: 128, aoRays: 8 },
    );
    expect(b.parts).toEqual([]);
    expect(b.atlas.w).toBe(0);
    expect(b.report.atlas.parts).toBe(0);
    expect(b.report.invalidation.geometry).toBe("empty");
  });
});

describe("D214 bake performa", () => {
  it("mascot kecil (bola + silinder + torus) < 30 detik", { timeout: 30000 }, async () => {
    const src = `
part floor = box(4, 0.2, 4).move(0, -0.1, 0)
  mat color=#c9c4ba rough=0.9
part body = sphere(0.5).move(0, 0.6, 0)
  mat color=#e05545 rough=0.5
part head = sphere(0.3).move(0, 1.3, 0)
  mat color=#f0d0b0 rough=0.5
part collar = torus(0.28, 0.06).move(0, 0.98, 0)
  mat color=#55a0e0 rough=0.4
`;
    const b = await bakeOf(src, { resolution: 512, aoRays: 16 });
    expect(b.parts.length).toBe(4);
    expect(b.report.atlas.coveredTexels).toBeGreaterThan(10000);
  });
});

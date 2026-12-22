// D222 (RENDER-KERNEL fase 7): uji slot tekstur prosedural.
//   * Parse: pattern/scale/color2 + default + validasi (pattern, range
//     scale, duplikat, orphan statement, color2 non-string).
//   * Eval: resolveTex — color2 default = base*0.72 linear; eksplisit
//     hex → linear; error hex jujur (prefix line dari catch part).
//   * Pattern math: nilai eksak checker/stripes/dots/grid/weave;
//     P(u+1,v)=P(u,v)=P(u,v+1) SEMUA pattern (kontrak repeat tile);
//     pattern halus C0 seamless di seam (lattice wrap); pattern keras
//     checker berlanjut alternate di seam (bukan identik).
//   * sampleTexAlbedo: lerp eksak base→color2.
//   * Kernel: render debug=albedo mengandung KEDUA warna (pattern nyata
//     di jalur raster, UV barycentric per-corner D221+D222).
//   * GLB: embed tile (images/textures/samplers REPEAT, factor putih +
//     baseColorTexture, PNG magic di BIN, tile 128 dua warna), UV
//     aksesor * scale (dibaca float32 dari BIN); tanpa tex → json TANPA
//     field images/textures/samplers (regresi shape; byte-identik no-tex
//     diverifikasi silang dua tree git worktree).
//   * Bake: atlas mengandung dua warna albedo (texel sampling via
//     srcUvs kanonik) + determinisme byte antar dua bake.
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../parse.js";
import { evalSculpt } from "../eval.js";
import { writeGlb } from "../glb.js";
import { bakeScene } from "../bake.js";
import { rasterizeScene } from "../raster.js";
import { decodePngRgb } from "../png.js";
import {
  type TexSlot,
  resolveTex,
  sampleTexAlbedo,
  texPatternValue,
  texTileRgb,
} from "../textures.js";
import { TEX_PATTERNS, srgbToLinear, type TexPattern } from "../model.js";

const SRC = (texLine: string) => `part a = box(1, 1, 1)
  mat color=#ffffff
  ${texLine}
`;

const run = async (src: string) => {
  const p = parseSculpt(src);
  if (!p.doc) throw new Error(p.issues[0]?.message ?? "parse failed");
  return evalSculpt(p.doc);
};

describe("D222 parse: statement tex", () => {
  it("default: pattern wajib, scale default 4, color2 opsional", () => {
    const p = parseSculpt(SRC("tex checker"));
    expect(p.issues).toEqual([]);
    const d = p.doc?.parts[0]?.tex;
    expect(d?.pattern).toBe("checker");
    expect(d?.scale).toBe(4);
    expect(d?.color2).toBeUndefined();
  });

  it("eksplisit: scale + color2 hex", () => {
    const p = parseSculpt(SRC("tex stripes scale=8 color2=#204080"));
    expect(p.issues).toEqual([]);
    const d = p.doc?.parts[0]?.tex;
    expect(d?.pattern).toBe("stripes");
    expect(d?.scale).toBe(8);
    expect(d?.color2).toBe("#204080");
  });

  it("validasi: pattern tak dikenal, scale di luar 0.25..64, duplikat, orphan", () => {
    const bad = parseSculpt(SRC("tex tartan"));
    expect(bad.issues[0]?.message).toContain('unknown tex pattern "tartan"');
    expect(bad.issues[0]?.message).toContain("checker");

    const lo = parseSculpt(SRC("tex noise scale=0.1"));
    expect(lo.issues[0]?.message).toContain("tex scale must be 0.25..64");
    const hi = parseSculpt(SRC("tex noise scale=100"));
    expect(hi.issues[0]?.message).toContain("tex scale must be 0.25..64");

    const dup = parseSculpt(SRC("tex checker\ntex dots"));
    expect(dup.issues[0]?.message).toContain("already has a tex");

    const orphan = parseSculpt("tex checker\npart a = box(1,1,1)\n");
    expect(orphan.issues[0]?.message).toContain('"tex" appears before any "part" statement');
  });

  it("skala fraksional valid (non-integer)", () => {
    const p = parseSculpt(SRC("tex grid scale=2.5"));
    expect(p.issues).toEqual([]);
    expect(p.doc?.parts[0]?.tex?.scale).toBe(2.5);
  });
});

describe("D222 resolveTex (eval)", () => {
  it("tanpa def → undefined; color2 default = base*0.72 linear", () => {
    expect(resolveTex(undefined, [1, 0.5, 0])).toBeUndefined();
    const base: [number, number, number] = [1, 0.5, 0];
    const r = resolveTex({ pattern: "checker", scale: 4, line: 2 }, base);
    expect(r).not.toHaveProperty("error");
    const t = r as TexSlot;
    expect(t.pattern).toBe("checker");
    expect(t.scale).toBe(4);
    expect(t.color2[0]).toBeCloseTo(0.72, 12);
    expect(t.color2[1]).toBeCloseTo(0.36, 12);
    expect(t.color2[2]).toBe(0);
  });

  it("color2 hex → linear (decode standar kernel, dmath)", () => {
    const r = resolveTex({ pattern: "dots", scale: 2, color2: "#404040", line: 2 }, [0, 0, 0]);
    const t = r as TexSlot;
    // kontrak: decoder SAMA dengan warna mat (srgbToLinear dmath approx)
    expect(t.color2[0]).toBeCloseTo(srgbToLinear(0x40 / 255), 12);
    expect(t.color2[1]).toBeCloseTo(srgbToLinear(0x40 / 255), 12);
  });

  it("color2 invalid: number ditolak parser; string buruk ditolak eval (English)", async () => {
    const r = resolveTex({ pattern: "noise", scale: 4, color2: "badhex", line: 2 }, [0, 0, 0]);
    expect((r as { error: string }).error).toContain('color "badhex" must start with "#"');
    const ev = run(SRC('tex noise color2="badhex"'));
    await expect(ev).rejects.toThrow('line 1 (part "a"): tex color2: color "badhex" must start with');
    // number (bukan string) ditolak DI PARSER — message berbeda
    const p = parseSculpt(SRC("tex noise color2=204080"));
    expect(p.issues[0]?.message).toContain("tex color2 must be a #rrggbb color");
  });

  it("eval: PartResult.tex terisi (linear) — dan facts ringkas", async () => {
    const ev = await run(SRC("tex weave color2=#112233"));
    const t = ev.parts[0]?.tex;
    expect(t?.pattern).toBe("weave");
    expect(t?.scale).toBe(4);
    expect(t?.color2[2]).toBeGreaterThan(0);
    expect(ev.parts[0]?.uvMode).toBe("planar");
  });
});

describe("D222 pattern math (periodik [0,1), nilai eksak)", () => {
  it("checker: m eksak kuadran 2x2", () => {
    expect(texPatternValue("checker", 0.25, 0.25)).toBe(0);
    expect(texPatternValue("checker", 0.75, 0.25)).toBe(1);
    expect(texPatternValue("checker", 0.25, 0.75)).toBe(1);
    expect(texPatternValue("checker", 0.75, 0.75)).toBe(0);
  });

  it("stripes: pita vertikal per setengah tile", () => {
    expect(texPatternValue("stripes", 0.25, 0.3)).toBe(0);
    expect(texPatternValue("stripes", 0.75, 0.3)).toBe(1);
  });

  it("dots: satu titik radius 0.3 di pusat", () => {
    expect(texPatternValue("dots", 0.5, 0.5)).toBe(1);
    expect(texPatternValue("dots", 0.5, 0.5 + 0.31)).toBe(0);
    expect(texPatternValue("dots", 0.1, 0.1)).toBe(0);
  });

  it("grid: garis di tepi tile (seamless karena frac)", () => {
    expect(texPatternValue("grid", 0.03, 0.5)).toBe(1);
    expect(texPatternValue("grid", 0.5, 0.03)).toBe(1);
    expect(texPatternValue("grid", 0.5, 0.5)).toBe(0);
    // 0.97 → 1-0.97 = 0.03 < 0.07 (tepi kanan = tepi kiri tile berikut)
    expect(texPatternValue("grid", 0.97, 0.5)).toBe(1);
  });

  it("weave: sel 2x2 berselang arah benang (sub-band 2 per sel)", () => {
    // sel (0,0) — parity genap → sub-band sepanjang v (inv):
    expect(texPatternValue("weave", 0.25, 0.125)).toBe(0);
    expect(texPatternValue("weave", 0.25, 0.375)).toBe(1);
    // sel (1,0) — parity ganjil → sub-band sepanjang u (inu):
    expect(texPatternValue("weave", 0.625, 0.125)).toBe(0);
    expect(texPatternValue("weave", 0.875, 0.125)).toBe(1);
  });

  it("SEMUA pattern: m ∈ [0,1] + P(u+1,v) = P(u,v) = P(u,v+1) (kontrak repeat tile)", () => {
    for (const p of TEX_PATTERNS) {
      for (let i = 0; i < 40; i++) {
        const u = (i + 0.37) / 40;
        const v = (i + 0.61) / 40;
        const m = texPatternValue(p, u, v);
        expect(m).toBeGreaterThanOrEqual(0);
        expect(m).toBeLessThanOrEqual(1);
        expect(texPatternValue(p, u + 1, v)).toBeCloseTo(m, 12);
        expect(texPatternValue(p, u, v + 1)).toBeCloseTo(m, 12);
      }
    }
  });

  it("pattern HALUS (grain/noise): C0 seamless — tepi 0+eps = 1-eps (lattice wrap)", () => {
    const eps = 1e-6;
    for (const p of ["grain", "noise"] as TexPattern[]) {
      expect(texPatternValue(p, 1 - eps, 0.42)).toBeCloseTo(texPatternValue(p, eps, 0.42), 5);
      expect(texPatternValue(p, 0.42, 1 - eps)).toBeCloseTo(texPatternValue(p, 0.42, eps), 5);
    }
  });

  it("pattern KERAS: checker berlanjut alternate di seam (sel berikut beda)", () => {
    // cell terakhir tile (parity ganjil) → cell pertama tile berikutnya
    // (parity genap) — sel ALTERNATE; kalau identik, checker rusak
    // (berubah jadi stripes lebar 2).
    const eps = 1e-9;
    const last = texPatternValue("checker", 1 - eps, 0.3);
    const first = texPatternValue("checker", eps, 0.3);
    expect(last).not.toBe(first);
    // dua cell pertama tile juga alternate (kontrak checker internal):
    expect(texPatternValue("checker", 0.25, 0.3)).not.toBe(texPatternValue("checker", 0.75, 0.3));
  });

  it("sampleTexAlbedo: lerp eksak base→color2 pada m 0/1", () => {
    const tex: TexSlot = { pattern: "checker", scale: 2, color2: [0.1, 0.2, 0.3] };
    // u=0.1,v=0.1 → pattern coords (0.2,0.2) → m=0 → base
    const a = sampleTexAlbedo(tex, [0.8, 0.8, 0.8], 0.1, 0.1);
    expect(a[0]).toBe(0.8);
    expect(a[1]).toBe(0.8);
    // u=0.3,v=0.1 → (0.6,0.2) → m=1 → color2
    const b = sampleTexAlbedo(tex, [0.8, 0.8, 0.8], 0.3, 0.1);
    expect(b[0]).toBeCloseTo(0.1, 12);
    expect(b[1]).toBeCloseTo(0.2, 12);
    expect(b[2]).toBeCloseTo(0.3, 12);
  });

  it("texTileRgb: 128x128, checker memuat dua warna sRGB eksak", () => {
    const rgb = texTileRgb("checker", [0.8, 0.8, 0.8], [0.1, 0.1, 0.1], 128);
    expect(rgb.length).toBe(128 * 128 * 3);
    const iA = 32 * 128 * 3 + 32 * 3; // kuadran m=0
    const iB = 96 * 128 * 3 + 32 * 3; // kuadran m=1
    expect(rgb[iA]).toBe(231); // 0.8 linear → sRGB 0.9071 → byte 231
    expect(rgb[iB]).toBe(89); // 0.1 linear → sRGB 0.3492 → byte 89
  });
});

describe("D222 kernel raster: debug albedo bertexture", () => {
  it("render albedo mengandung dua warna checker (UV barycentric nyata)", async () => {
    const ev = await run(
      `part a = box(1, 1, 1)
  mat color=#ffffff
  tex checker scale=4 color2=#101010
`,
    );
    const { rgb } = rasterizeScene(ev.renderParts, { w: 96, h: 96, debug: "albedo" });
    let bright = 0;
    let dark = 0;
    for (let i = 0; i < rgb.length; i += 3) {
      const v = rgb[i] ?? 0;
      if (v > 200) bright++;
      if (v < 80) dark++;
    }
    expect(bright).toBeGreaterThan(200);
    expect(dark).toBeGreaterThan(200);
  });

  it("tanpa tex: render albedo polos (satu warna saja)", async () => {
    const ev = await run(
      `part a = box(1, 1, 1)
  mat color=#ffffff
`,
    );
    const { rgb } = rasterizeScene(ev.renderParts, { w: 96, h: 96, debug: "albedo" });
    let dark = 0;
    for (let i = 0; i < rgb.length; i += 3) {
      if ((rgb[i] ?? 0) < 80) dark++;
    }
    expect(dark).toBe(0);
  });
});

describe("D222 GLB: tile embed + sampler REPEAT + UV*scale", () => {
  const glbJson = (bytes: Uint8Array) => {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const jsonLen = dv.getUint32(12, true);
    const s = new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen));
    return JSON.parse(s) as Record<string, unknown>;
  };

  it("struktur glTF: images/textures/samplers REPEAT, factor putih + texture", async () => {
    const ev = await run(
      `part a = box(1, 1, 1)
  mat color=#ff0000
  tex checker scale=4 color2=#0000ff
`,
    );
    const glb = writeGlb(ev.parts, "tex-scene");
    const j = glbJson(glb);
    const images = j.images as { mimeType: string; bufferView: number }[];
    const textures = j.textures as { sampler: number; source: number }[];
    const samplers = j.samplers as { wrapS: number; wrapT: number }[];
    expect(images.length).toBe(1);
    expect(images[0]?.mimeType).toBe("image/png");
    expect(textures.length).toBe(1);
    expect(samplers).toEqual([{ wrapS: 10497, wrapT: 10497 }]);
    const materials = j.materials as {
      pbrMetallicRoughness: { baseColorFactor: number[]; baseColorTexture?: { index: number } };
    }[];
    expect(materials[0]?.pbrMetallicRoughness.baseColorFactor).toEqual([1, 1, 1, 1]);
    expect(materials[0]?.pbrMetallicRoughness.baseColorTexture?.index).toBe(0);
    // BIN berisi PNG magic di offset bufferView image
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    const jsonLen = dv.getUint32(12, true);
    const binOff = 12 + 8 + jsonLen + 8;
    const views = j.bufferViews as { byteOffset: number; byteLength: number }[];
    const v = views[images[0]?.bufferView ?? 0];
    const o = binOff + (v?.byteOffset ?? 0);
    expect(Array.from(glb.subarray(o, o + 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    // tile PNG decodable → dua warna checker
    const pngBytes = glb.subarray(o, o + (v?.byteLength ?? 0));
    const dec = decodePngRgb(new Uint8Array(pngBytes));
    expect(dec.w).toBe(128);
    const a = dec.rgb[32 * 128 * 3 + 32 * 3] ?? 0;
    const b = dec.rgb[96 * 128 * 3 + 32 * 3] ?? 0;
    expect(Math.abs(a - b)).toBeGreaterThan(60);
  });

  it("UV aksesor ditulis * scale (pembacaan nilai float32 dari BIN)", async () => {
    const ev = await run(
      `part a = box(1, 1, 1)
  mat color=#ffffff
  tex noise scale=3
`,
    );
    const glb = writeGlb(ev.parts);
    const j = glbJson(glb);
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    const jsonLen = dv.getUint32(12, true);
    const binOff = 12 + 8 + jsonLen + 8;
    const mesh = (j.meshes as { primitives: { attributes: Record<string, number> }[] }[])[0];
    const uvAcc = mesh?.primitives[0]?.attributes.TEXCOORD_0 ?? 0;
    const accessor = (j.accessors as { bufferView: number; count: number }[])[uvAcc];
    const view = (j.bufferViews as { byteOffset: number; byteLength: number }[])[accessor?.bufferView ?? 0];
    const o = binOff + (view?.byteOffset ?? 0);
    const count = accessor?.count ?? 0;
    // bandingkan dengan part.uvs (kanonik) * scale — semua float sama
    const p = ev.parts[0]!;
    expect(count).toBe(p.uvs.length / 2);
    for (let i = 0; i < count; i++) {
      const u = dv.getFloat32(o + i * 8, true);
      const v = dv.getFloat32(o + i * 8 + 4, true);
      expect(u).toBeCloseTo((p.uvs[i * 2] ?? 0) * 3, 5);
      expect(v).toBeCloseTo((p.uvs[i * 2 + 1] ?? 0) * 3, 5);
    }
  });

  it("tanpa tex: json TIDAK punya images/textures/samplers (regresi shape)", async () => {
    const ev = await run(
      `part a = box(1, 1, 1)
  mat color=#ffffff
`,
    );
    const j = glbJson(writeGlb(ev.parts));
    expect(j.images).toBeUndefined();
    expect(j.textures).toBeUndefined();
    expect(j.samplers).toBeUndefined();
    const materials = j.materials as { pbrMetallicRoughness: { baseColorTexture?: unknown } }[];
    expect(materials[0]?.pbrMetallicRoughness.baseColorTexture).toBeUndefined();
  });
});

describe("D222 bake: texel sampling via UV kanonik", () => {
  it("atlas bertexture: dua albedo (checker) + determinisme byte", { timeout: 30000 }, async () => {
    const ev = await run(
      `part a = box(1, 1, 1)
  mat color=#ffffff
  tex checker scale=4 color2=#202020
`,
    );
    const b1 = await bakeScene(ev.parts, { resolution: 128 });
    const b2 = await bakeScene(ev.parts, { resolution: 128 });
    expect(Buffer.from(b1.atlas.rgb).equals(Buffer.from(b2.atlas.rgb))).toBe(true);
    // dua level albedo nyata di dalam region part
    let bright = 0;
    let dark = 0;
    for (let i = 0; i < b1.atlas.rgb.length; i += 3) {
      const v = b1.atlas.rgb[i] ?? 0;
      if (v > 160) bright++;
      if (v > 0 && v < 90) dark++;
    }
    expect(bright).toBeGreaterThan(100);
    expect(dark).toBeGreaterThan(100);
  });
});

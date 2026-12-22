// D215 (RENDER-KERNEL fase 6): uji penulis GLB baked variant — struktur
// glTF valid + determinisme byte + kontrak unlit (KHR_materials_unlit,
// satu tekstur atlas, sampler CLAMP_TO_EDGE) + konten atlas benar
// (decode PNG dari BIN chunk dan cek warna kontak).
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../parse.js";
import { evalSculpt } from "../eval.js";
import { bakeScene, type BakeResult } from "../bake.js";
import { writeBakedGlb } from "../bake-glb.js";
import { decodePngRgb } from "../png.js";

const CONTACT_SRC = `
part floor = box(6, 0.2, 6).move(0, -0.1, 0)
  mat color=#c9c4ba rough=0.9
part cube = box(0.6, 0.6, 0.6).move(0, 0.1, 0)
  mat color=#e05545 rough=0.6
`;

const bakeOf = async (src: string): Promise<BakeResult> => {
  const parsed = parseSculpt(src);
  if (!parsed.doc) throw new Error(`parse failed: ${parsed.issues.map((x) => x.message).join("; ")}`);
  const ev = await evalSculpt(parsed.doc);
  return bakeScene(ev.parts, { resolution: 256, aoRays: 16 });
};

interface GlbParsed {
  json: Record<string, unknown>;
  bin: Uint8Array;
}

const parseGlb = (bytes: Uint8Array): GlbParsed => {
  expect(bytes.length).toBeGreaterThan(12);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  expect(dv.getUint32(0, true)).toBe(0x46546c67); // "glTF"
  expect(dv.getUint32(4, true)).toBe(2);
  expect(dv.getUint32(8, true)).toBe(bytes.length);
  const jsonLen = dv.getUint32(12, true);
  expect(dv.getUint32(16, true)).toBe(0x4e4f534a); // "JSON"
  const jsonStr = new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen));
  const binOffset = 20 + jsonLen;
  const binLen = dv.getUint32(binOffset, true);
  expect(dv.getUint32(binOffset + 4, true)).toBe(0x004e4942); // "BIN\0"
  return {
    json: JSON.parse(jsonStr) as Record<string, unknown>,
    bin: bytes.subarray(binOffset + 8, binOffset + 8 + binLen),
  };
};

describe("D215 writeBakedGlb struktur", () => {
  it("header glTF 2.0 + chunk JSON/BIN valid", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC);
    const glb = writeBakedGlb(b, "contact");
    const { json, bin } = parseGlb(glb);
    expect((json.asset as { version: string }).version).toBe("2.0");
    expect((json.buffers as { byteLength: number }[])[0]!.byteLength).toBeLessThanOrEqual(bin.length);
    expect((json.meshes as unknown[]).length).toBe(2);
    expect((json.nodes as unknown[]).length).toBe(2);
  });

  it("material unlit tunggal + tekstur atlas + sampler CLAMP", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC);
    const { json } = parseGlb(writeBakedGlb(b));
    expect(json.extensionsUsed).toEqual(["KHR_materials_unlit"]);
    const materials = json.materials as {
      name: string;
      extensions?: Record<string, unknown>;
      pbrMetallicRoughness?: { baseColorTexture?: { index: number } };
    }[];
    expect(materials.length).toBe(1);
    expect(materials[0]!.extensions).toHaveProperty("KHR_materials_unlit");
    expect(materials[0]!.pbrMetallicRoughness?.baseColorTexture?.index).toBe(0);
    const textures = json.textures as { sampler: number; source: number }[];
    expect(textures.length).toBe(1);
    expect(textures[0]!.source).toBe(0);
    const samplers = json.samplers as { wrapS: number; wrapT: number }[];
    expect(samplers[0]!.wrapS).toBe(33071);
    expect(samplers[0]!.wrapT).toBe(33071);
    const images = json.images as { mimeType: string; bufferView: number }[];
    expect(images.length).toBe(1);
    expect(images[0]!.mimeType).toBe("image/png");
  });

  it("atlas ter-embed sebagai PNG yang bisa di-decode (warna kontak utuh)", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC);
    const { json, bin } = parseGlb(writeBakedGlb(b));
    const images = json.images as { bufferView: number }[];
    const views = json.bufferViews as { byteOffset: number; byteLength: number }[];
    const v = views[images[0]!.bufferView]!;
    const png = bin.subarray(v.byteOffset, v.byteOffset + v.byteLength);
    const dec = decodePngRgb(png);
    expect(dec.w).toBe(256);
    expect(dec.h).toBe(256);
    // cek kontak: region muka atas lantai x 84..125 y 0..63; bawah kubus
    // (u,v 0.5 → texel 105,32) lebih gelap dari pojok jauh (90,55).
    const lum = (x: number, y: number) => {
      const i = (y * dec.w + x) * 3;
      return 0.2126 * dec.rgb[i]! + 0.7152 * dec.rgb[i + 1]! + 0.0722 * dec.rgb[i + 2]!;
    };
    expect(lum(105, 32)).toBeLessThan(lum(90, 55) - 40);
  });

  it("accessor POSITION min/max konsisten mesh", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC);
    const { json } = parseGlb(writeBakedGlb(b));
    const meshes = json.meshes as {
      name: string;
      primitives: { attributes: { POSITION: number; TEXCOORD_0: number }; indices: number }[];
    }[];
    const accessors = json.accessors as {
      bufferView: number;
      componentType: number;
      count: number;
      type: string;
      min?: number[];
      max?: number[];
    }[];
    for (const m of meshes) {
      const prim = m.primitives[0]!;
      const pos = accessors[prim.attributes.POSITION]!;
      expect(pos.type).toBe("VEC3");
      expect(pos.componentType).toBe(5126);
      expect(pos.min!.length).toBe(3);
      const uv = accessors[prim.attributes.TEXCOORD_0]!;
      expect(uv.type).toBe("VEC2");
      const idx = accessors[prim.indices]!;
      expect(idx.componentType).toBe(5125);
      expect(idx.count % 3).toBe(0);
    }
  });

  it("byte deterministik antar dua tulis", { timeout: 30000 }, async () => {
    const b = await bakeOf(CONTACT_SRC);
    const g1 = writeBakedGlb(b, "det");
    const g2 = writeBakedGlb(b, "det");
    expect(g1.length).toBe(g2.length);
    for (let i = 0; i < g1.length; i++) {
      if (g1[i] !== g2[i]) expect.fail(`glb byte beda di offset ${i}`);
    }
  });

  it("bake kosong → GLB valid scene kosong", { timeout: 30000 }, async () => {
    const parsed = parseSculpt(`
part ghost = box(1, 1, 1).move(0, 0.5, 0)
  mat color=#aaccee rough=0.1 alpha=0.3
`);
    if (!parsed.doc) throw new Error("parse failed");
    const ev = await evalSculpt(parsed.doc);
    const b = bakeScene(ev.parts, { resolution: 128, aoRays: 8 });
    const { json } = parseGlb(writeBakedGlb(b, "empty"));
    expect((json.meshes as unknown[]).length).toBe(0);
    expect((json.materials as unknown[]).length).toBe(0);
    expect((json.images as unknown[]).length).toBe(0);
  });

  it("hierarki parent ter-resolve ke children", { timeout: 30000 }, async () => {
    const src = `
part base = box(1, 0.3, 1).move(0, 0, 0)
  mat color=#e05545 rough=0.5
part top = box(0.6, 0.5, 0.6).move(0.2, 0.3, 0)
  mat color=#55a0e0 rough=0.5
  parent base
`;
    const b = await bakeOf(src);
    const { json } = parseGlb(writeBakedGlb(b));
    const nodes = json.nodes as { name: string; children?: number[] }[];
    const base = nodes.find((n) => n.name === "base")!;
    const top = nodes.find((n) => n.name === "top")!;
    expect(base.children).toContain(nodes.indexOf(top));
    expect((json.scenes as { nodes: number[] }[])[0]!.nodes).toEqual([nodes.indexOf(base)]);
  });
});

// @yuika/sculpt, D215 (RENDER-KERNEL fase 6): penulis GLB baked variant —
// hasil bakeScene sebagai glTF 2.0 dengan KHR_materials_unlit + satu
// tekstur atlas (PNG deterministik dari png.ts). Tujuan (konsultasi
// expert fase 6): aset siap unlit — mobile AR / engine tanpa pipeline
// cahaya; light (direct + shadow + ambient + AO + emissive) sudah
// tersimpan di texel. BERBEDA dari GLB kanonik (writeGlb): material
// PBR factors + UV planar — tetap sumber yang bisa diedit; GLB baked
// adalah ARTEFAK derivatif (spec 12.4: beda tegas editable source vs
// baked texture; keduanya file terpisah: <name>.glb vs <name>-baked.glb).
// Bayangan-only mesh, helper render, joint/rig/pose TIDAK diekspor di
// baked variant (aset statis rest-pose). Mesh = hasil unwrap bake
// (vertex duplikasi per plane), TEXCOORD_0 = UV atlas. Sampler
// CLAMP_TO_EDGE (33071) — anti-bleed antar region atlas. Byte output
// deterministik: urutan fix, tanpa timestamp.
import { type BakeResult } from "./bake.js";
import { writePng } from "./png.js";

function pad4(n: number): number {
  return (n + 3) & ~3;
}

/** Tulis GLB baked (unlit). Deterministik: input sama → byte sama.
 *  Bake kosong (tanpa part opaque) menghasilkan GLB valid ber-scene
 *  kosong (nodes []). */
export function writeBakedGlb(bake: BakeResult, title?: string): Uint8Array {
  const json: Record<string, unknown> = {
    asset: { version: "2.0", generator: "yuika-sculpt 1.0" },
    scene: 0,
    scenes: [{ name: title ?? "baked", nodes: [] as number[] }],
    nodes: [] as unknown[],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [],
    images: [],
    textures: [],
    samplers: [{ wrapS: 33071, wrapT: 33071 }],
    extensionsUsed: ["KHR_materials_unlit"],
  };
  const bin: number[] = [];

  const addBufferView = (byteLength: number, target?: number): number => {
    // align 4 (semua segmen di sini float32/uint32/PNG-4aligned)
    while (bin.length % 4 !== 0) bin.push(0);
    const byteOffset = bin.length;
    for (let i = 0; i < byteLength; i++) bin.push(0);
    const idx = (json.bufferViews as unknown[]).length;
    (json.bufferViews as unknown[]).push({ buffer: 0, byteOffset, byteLength, ...(target ? { target } : {}) });
    return idx;
  };

  const rootIndices: number[] = [];
  const nodeIndexByName = new Map<string, number>();
  const pendingParents: { node: number; parentName: string }[] = [];

  for (const bp of bake.parts) {
    const meshIndex = (json.meshes as unknown[]).length;
    // accessor POSITION (min/max wajib)
    const posView = addBufferView(bp.positions.length * 4, 34962);
    const min = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const max = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (let i = 0; i + 2 < bp.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = bp.positions[i + k] ?? 0;
        if (v < (min[k] ?? 0)) min[k] = v;
        if (v > (max[k] ?? 0)) max[k] = v;
      }
    }
    const posAccessor = (json.accessors as unknown[]).length;
    (json.accessors as unknown[]).push({
      bufferView: posView,
      componentType: 5126,
      count: bp.positions.length / 3,
      type: "VEC3",
      min,
      max,
    });
    // accessor TEXCOORD_0 (UV atlas bake)
    const uvView = addBufferView(bp.uvs.length * 4, 34962);
    const uvAccessor = (json.accessors as unknown[]).length;
    (json.accessors as unknown[]).push({
      bufferView: uvView,
      componentType: 5126,
      count: bp.uvs.length / 2,
      type: "VEC2",
    });
    // accessor indices (uint32)
    const idxView = addBufferView(bp.indices.length * 4, 34963);
    const idxAccessor = (json.accessors as unknown[]).length;
    (json.accessors as unknown[]).push({
      bufferView: idxView,
      componentType: 5125,
      count: bp.indices.length,
      type: "SCALAR",
    });
    (json.meshes as unknown[]).push({
      name: bp.name,
      primitives: [
        {
          attributes: { POSITION: posAccessor, TEXCOORD_0: uvAccessor },
          indices: idxAccessor,
          material: 0,
        },
      ],
    });
    // node per part; parent di-resolve ke children[] setelah semua index ada
    const nodeIndex = (json.nodes as unknown[]).length;
    (json.nodes as { name: string; mesh?: number; children?: number[] }[]).push({
      name: bp.name,
      mesh: meshIndex,
    });
    nodeIndexByName.set(bp.name, nodeIndex);
    if (bp.parent) pendingParents.push({ node: nodeIndex, parentName: bp.parent });
    else rootIndices.push(nodeIndex);
  }

  // relink parent → children (flat, tanpa joint — baked = rest statis)
  const nodes = json.nodes as { name: string; mesh?: number; children?: number[] }[];
  for (const p of pendingParents) {
    const parentIdx = nodeIndexByName.get(p.parentName);
    const parentNode = parentIdx !== undefined ? nodes[parentIdx] : undefined;
    if (parentNode) {
      parentNode.children ??= [];
      parentNode.children?.push(p.node);
    } else {
      rootIndices.push(p.node); // parent tak tercatat (tak seharusnya) → root
    }
  }
  rootIndices.sort((a, b) => a - b);
  (json.scenes as { nodes: number[] }[])[0]!.nodes = rootIndices;

  // material unlit tunggal + tekstur atlas (hanya bila ada part)
  if (bake.parts.length > 0) {
    (json.materials as unknown[]).push({
      name: "stylized-bake",
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: 0, texCoord: 0 },
      },
      extensions: { KHR_materials_unlit: {} },
    });
    const png = writePng(bake.atlas.w, bake.atlas.h, bake.atlas.rgb);
    const imgView = addBufferView(png.length);
    (json.images as unknown[]).push({ mimeType: "image/png", bufferView: imgView });
    (json.textures as unknown[]).push({ sampler: 0, source: 0 });
    // tulis bytes PNG ke slot yang sudah dialokasikan
    for (let i = 0; i < png.length; i++) {
      bin[(json.bufferViews as { byteOffset: number }[])[imgView]!.byteOffset + i] = png[i] ?? 0;
    }
  }

  (json.buffers as unknown[]).push({ byteLength: bin.length });

  const jsonStr = JSON.stringify(json);
  const jsonBytes = new TextEncoder().encode(jsonStr);
  const jsonPaddedLen = pad4(jsonBytes.length);
  const binPaddedLen = pad4(bin.length);
  const total = 12 + 8 + jsonPaddedLen + 8 + binPaddedLen;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);

  dv.setUint32(0, 0x46546c67, true); // "glTF"
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonPaddedLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // "JSON"
  out.set(jsonBytes, 20);
  for (let i = jsonBytes.length; i < jsonPaddedLen; i++) out[20 + i] = 0x20;
  const binOffset = 12 + 8 + jsonPaddedLen;
  dv.setUint32(binOffset, binPaddedLen, true);
  dv.setUint32(binOffset + 4, 0x004e4942, true); // "BIN\0"
  for (let i = 0; i < bin.length; i++) out[binOffset + 8 + i] = bin[i] ?? 0;
  for (let i = bin.length; i < binPaddedLen; i++) out[binOffset + 8 + i] = 0;
  return out;
}

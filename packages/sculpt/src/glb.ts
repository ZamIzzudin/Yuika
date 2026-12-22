// @yuika/sculpt, D173: penulis GLB (glTF 2.0 binary) minimal & deterministik.
// Satu node per part (hierarki parent), satu mesh+material per part,
// POSITION float32 + indeks uint32. D195 (TIER 2 fase 1): tiap mesh
// juga membawa TEXCOORD_0 = UV planar deterministik per part (proyeksi
// sumbu dominan; lihat uv.ts). PBR factors (baseColor/metallic/
// roughness/emissive), tanpa tekstur bitmap. Y-UP meter native glTF —
// koordinat evaluator dipakai apa adanya. Byte output stabil: urutan
// field fix, tanpa timestamp.
import { type PartResult } from "./eval.js";
import { type JointDef } from "./model.js";
// D200: pose statis — node matrix T(P)·R·T(-P) per joint di-pose.
import { poseNodeMatrix, type ResolvedPose } from "./pose.js";
import { type AnimDef, type KeyDef, type Vec3 } from "./model.js";
import { dcos, dsin } from "./dmath.js";
// D225: tile PNG via pnglite (browser-safe, tanpa node:zlib) — png.js
// kontraknya Node-only, sedangkan writeGlb ikut client bundle web.
import { writePngLite } from "./pnglite.js";
import { texTileRgb } from "./textures.js";

interface GlbNode {
  name: string;
  mesh?: number;
  children?: number[];
  /** D196: metadata joint (pivot/axis/limits) — data graph rig,
   *  dibaca konsumen engine; node tetap identitas (baked). */
  extras?: Record<string, unknown>;
  /** transient: nama parent, di-resolve ke children[] lalu dihapus. */
  parent?: string;
  /** D200: node matrix (column-major 16) — joint di-pose; tanpa pose
   *  field ini tidak ditulis (node identitas). */
  matrix?: number[];
}

function vec3minmax(positions: Float32Array): { min: number[]; max: number[] } {
  const min = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const max = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i + k] ?? 0;
      if (v < (min[k] ?? 0)) min[k] = v;
      if (v > (max[k] ?? 0)) max[k] = v;
    }
  }
  return { min, max };
}

function pad4(n: number): number {
  return (n + 3) & ~3;
}

/** Tulis GLB dari hasil eval. Deterministik: input sama → byte sama.
 *  D196: joints opsional (metadata rig) diekspor sebagai node kosong
 *  BERNAMA + extras yuikaJoint (pivot/axis/limits); node part anak
 *  digantung di bawah node joint. Semua transform node = identitas
 *  (posisi sudah baked di vertex) — joint TIDAK menggeser geometri. */
/** D219: Euler XYZ derajat → quaternion glTF [x, y, z, w] (rumus
 *  three.js setFromEuler 'XYZ'; trig deterministik dmath). */
function eulerDegToQuat(e: Vec3): [number, number, number, number] {
  const hx = (e[0] * Math.PI) / 360;
  const hy = (e[1] * Math.PI) / 360;
  const hz = (e[2] * Math.PI) / 360;
  const sx = dsin(hx);
  const cx = dcos(hx);
  const sy = dsin(hy);
  const cy = dcos(hy);
  const sz = dsin(hz);
  const cz = dcos(hz);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}


/** D223: kurva ease di progress segmen t ∈ [0,1] — in = kuadratik
 *  (awal lambat), out = kebalikannya, inout = smoothstep kubik.
 *  Diekspor untuk test formula (unit) — nilai eksak deterministik. */
export function easeFactor(mode: "in" | "out" | "inout", t: number): number {
  if (mode === "in") return t * t;
  if (mode === "out") return 1 - (1 - t) * (1 - t);
  return t * t * (3 - 2 * t);
}

/** D223: jumlah subkey per segmen untuk densify-LINEAR (8 = cukup
 *  mulus untuk kurva kuadratik/smoothstep pada playback three.js). */
const EASE_SUBKEYS = 8;

/** D223: densify keys eased → subkey LINEAR. Satu key pertama utuh,
 *  lalu 8 subkey per segmen (waktu & nilai eased; k=8 = key akhir
 *  eksak). Waktu strictly increasing; rot didensifikasi di ruang
 *  euler SEBELUM konversi quaternion (pemanggil). */
function densifyEase(keys: KeyDef[], mode: "in" | "out" | "inout"): KeyDef[] {
  const out: KeyDef[] = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]!;
    if (i === 0) {
      out.push({ ...k, ease: "linear" });
      continue;
    }
    const p = keys[i - 1]!;
    for (let s = 1; s <= EASE_SUBKEYS; s++) {
      const u = s / EASE_SUBKEYS;
      const f = easeFactor(mode, u);
      out.push({
        t: p.t + (k.t - p.t) * u,
        value: [
          p.value[0] + (k.value[0] - p.value[0]) * f,
          p.value[1] + (k.value[1] - p.value[1]) * f,
          p.value[2] + (k.value[2] - p.value[2]) * f,
        ],
        ease: "linear",
        line: k.line,
      });
    }
  }
  return out;
}
export function writeGlb(
  parts: PartResult[],
  title?: string,
  joints: JointDef[] = [],
  poses: ResolvedPose[] = [],
  anims: AnimDef[] = [],
): Uint8Array {
  const json: Record<string, unknown> = {
    asset: { version: "2.0", generator: "yuika-sculpt 1.0" },
    scene: 0,
    scenes: [{ name: title ?? "scene", nodes: [] as number[] }],
    nodes: [] as GlbNode[],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [],
    animations: [],
  };
  // D219: field animations di-DELETE bila kosong (file lama byte-identik).
  if (anims.length === 0) delete json.animations;
  const bin: number[] = [];

  const addBufferView = (byteLength: number, target?: number): number => {
    // D222: align offset 4 — segmen PNG (image) tidak 4-aligned;
    // accessor float32 berikutnya butuh offset 4-aligned. No-op untuk
    // file tanpa tex (semua segmen lama sudah 4-aligned → byte-identik).
    while (bin.length % 4 !== 0) bin.push(0);
    const byteOffset = bin.length;
    for (let i = 0; i < byteLength; i++) bin.push(0);
    const idx = (json.bufferViews as unknown[]).length;
    (json.bufferViews as unknown[]).push({
      buffer: 0,
      byteOffset,
      byteLength,
      ...(target !== undefined ? { target } : {}),
    });
    return idx;
  };

  const rootIndices: number[] = [];
  const nodeIndexByName = new Map<string, number>();
  /** D195: UV per part, ditulis ke BIN sesuai urutan bufferView. */
  const partUvBytes: Float32Array[] = [];
  // D222: tile PNG per part bertex — urutan alokasi = urutan tulis BIN
  // (setelah uv, sebelum segmen anim). json.images/textures/samplers
  // HANYA ditulis bila ada part bertex (file lama byte-identik).
  const partTexBytes: Uint8Array[] = [];
  const texImages: Record<string, unknown>[] = [];
  const texTextures: Record<string, unknown>[] = [];

  // node per part; parent → children di-resolve setelah semua index ada.
  const pendingChildren: { parent: number; child: number }[] = [];
  for (const part of parts) {
    const meshIndex = (json.meshes as unknown[]).length;
    // accessor POSITION
    const posView = addBufferView(part.positions.length * 4, 34962);
    const { min, max } = vec3minmax(part.positions);
    const posAccessor = (json.accessors as unknown[]).length;
    (json.accessors as unknown[]).push({
      bufferView: posView,
      componentType: 5126,
      count: part.positions.length / 3,
      type: "VEC3",
      min,
      max,
    });
    // accessor indices
    const idxView = addBufferView(part.indices.length * 4, 34963);
    const idxAccessor = (json.accessors as unknown[]).length;
    (json.accessors as unknown[]).push({
      bufferView: idxView,
      componentType: 5125,
      count: part.indices.length,
      type: "SCALAR",
    });
    // D195/D221: accessor TEXCOORD_0 — UV dihitung di eval (planar
    // default, box/triplanar bila `uv box`); byte planar identik.
    const uvs = part.uvs;
    const uvView = addBufferView(uvs.length * 4, 34962);
    const uvAccessor = (json.accessors as unknown[]).length;
    (json.accessors as unknown[]).push({
      bufferView: uvView,
      componentType: 5126,
      count: uvs.length / 2,
      type: "VEC2",
    });
    // D222: part bertex — UV ditulis * scale (sampler REPEAT) dan tile
    // PNG 128x128 (satu period pattern, seamless) dialokasikan di BIN.
    let texIndex: number | undefined;
    if (part.tex) {
      const scale = part.tex.scale;
      const scaled = new Float32Array(uvs.length);
      for (let i = 0; i < uvs.length; i += 2) {
        scaled[i] = (uvs[i] ?? 0) * scale;
        scaled[i + 1] = (uvs[i + 1] ?? 0) * scale;
      }
      partUvBytes.push(scaled);
      const tile = texTileRgb(part.tex.pattern, part.mat.color, part.tex.color2, 128);
      const png = writePngLite(128, 128, tile);
      const imgView = addBufferView(png.length);
      texImages.push({ mimeType: "image/png", bufferView: imgView });
      texTextures.push({ sampler: 0, source: texImages.length - 1 });
      texIndex = texTextures.length - 1;
      partTexBytes.push(png);
    } else {
      partUvBytes.push(uvs);
    }
    (json.meshes as unknown[]).push({
      name: part.name,
      primitives: [
        {
          attributes: { POSITION: posAccessor, TEXCOORD_0: uvAccessor },
          indices: idxAccessor,
          material: (json.materials as unknown[]).length,
        },
      ],
    });
    // material (PBR factors)
    const mat = part.mat;
    // D206: part shadowonly → GLB alpha 0 (transparan total di viewer,
    // tapi mesh tetap ada sebagai data penentu bayangan kernel).
    const outAlpha = mat.shadowOnly ? 0 : mat.alpha;
    const material: Record<string, unknown> = {
      name: mat.name ?? mat.preset ?? part.name,
      pbrMetallicRoughness: {
        // D222: part bertex → factor putih + baseColorTexture (tile
        // memuat warna absolut lerp(base, color2, m); konsisten kernel).
        ...(texIndex !== undefined
          ? {
              baseColorFactor: [1, 1, 1, outAlpha],
              baseColorTexture: { index: texIndex, texCoord: 0 },
            }
          : { baseColorFactor: [mat.color[0], mat.color[1], mat.color[2], outAlpha] }),
        metallicFactor: mat.metal,
        roughnessFactor: mat.rough,
      },
      emissiveFactor: [mat.emissive[0], mat.emissive[1], mat.emissive[2]],
    };
    if (outAlpha < 1) material.alphaMode = "BLEND";
    (json.materials as unknown[]).push(material);
    // node
    const nodeIndex = (json.nodes as unknown[]).length;
    (json.nodes as GlbNode[]).push({ name: part.name, mesh: meshIndex });
    nodeIndexByName.set(part.name, nodeIndex);
    if (part.parent) {
      pendingChildren.push({ parent: nodeIndex, child: -1 }); // child diisi belakangan (lihat bawah)
      // placeholder: tandai untuk resolusi — kita simpel: simpan parent name
      (json.nodes as GlbNode[])[nodeIndex]!.parent = part.parent;
    } else {
      rootIndices.push(nodeIndex);
    }
  }

  // resolve hierarki: glTF node pakai children[] di parent; kita punya nama.
  // Pendekatan sederhana & valid: node anak diberi matrix identitas + parent
  // dipromosikan children. (Transformasi semua sudah baked di vertex.)
  // D196: node joint disisipkan di antara parent part dan child part:
  //   parentPartNode.children += jointNode; jointNode.children = [childPartNode]
  // Node joint TIDAK membawa translation/rotation (identitas murni);
  // data pivot/axis/limits ada di extras supaya konsumen membangun rig
  // sendiri di engine mereka. Part child joint tidak pernah punya parent
  // statement sendiri (ditolak parser). D200: joint yang di-pose membawa
  // node matrix T(P)·R·T(-P) (rotasi di sekitar pivot) — geometri buffer
  // TETAP unposed sehingga mesh data identik antar variant pose (hemat
  // space); extras yuikaJoint menambah poseDeg.
  const nodes = json.nodes as GlbNode[];
  const byName = new Map<string, number>();
  nodes.forEach((n, i) => {
    byName.set(n.name, i);
  });
  // (a) node joint dulu — index-nya harus ada sebelum relink child.
  const jointNodeIdx = new Map<string, number>();
  const jointParentWanted = new Map<string, number>(); // jointId -> partNode parent
  const poseByJoint = new Map(poses.map((p) => [p.joint, p] as const));
  for (const j of joints) {
    const idx = nodes.length;
    const ps = poseByJoint.get(j.id);
    const node: GlbNode = {
      name: j.id,
      extras: {
        yuikaJoint: {
          parent: j.parent,
          child: j.child,
          axis: j.axis,
          limitsDeg: j.limitsDeg,
          pivot: [j.pivot[0], j.pivot[1], j.pivot[2]],
          ...(ps ? { poseDeg: ps.deg } : {}),
        },
      },
    };
    // D200: joint di-pose → node matrix T(P)·R·T(-P); rotasi hanya di
    // node, mesh buffer tetap unposed (variant hemat-space).
    if (ps) node.matrix = poseNodeMatrix(j, ps.deg);
    nodes.push(node);
    jointNodeIdx.set(j.id, idx);
    const pIdx = byName.get(j.parent);
    if (pIdx !== undefined) jointParentWanted.set(j.id, pIdx);
  }
  // (b) relink part child joint ke node joint + hapus transient parent;
  // part lain mengikuti parent statement biasa.
  const childOfJoint = new Map<string, number>(); // partName -> jointNodeIdx
  for (const j of joints) {
    const jn = jointNodeIdx.get(j.id);
    if (jn === undefined) continue;
    childOfJoint.set(j.child, jn);
  }
  for (const n of nodes) {
    if (n.mesh === undefined) continue; // node joint: tanpa mesh
    const jn = childOfJoint.get(n.name);
    if (jn !== undefined) {
      const jnNode = nodes[jn];
      if (jnNode) {
        jnNode.children ??= [];
        jnNode.children?.push(byName.get(n.name) as number);
      }
      delete (n as GlbNode & { parent?: string }).parent;
      continue;
    }
    const parentName = (n as GlbNode & { parent?: string }).parent;
    if (parentName === undefined) continue;
    const parentIdx = byName.get(parentName);
    if (parentIdx === undefined) continue; // parser sudah menolak parent tak dikenal
    const parent = nodes[parentIdx];
    if (!parent) continue;
    parent.children ??= [];
    parent.children?.push(byName.get(n.name) as number);
    delete (n as GlbNode & { parent?: string }).parent;
  }
  // (c) joint node digantung ke node parent part-nya (atau root bila
  // parent tak tercatat — tak seharusnya terjadi; parser memvalidasi).
  const sceneRoots: number[] = [];
  for (const i of rootIndices) {
    const name = nodes[i]?.name ?? "";
    if (!childOfJoint.has(name)) sceneRoots.push(i);
  }
  for (const j of joints) {
    const jn = jointNodeIdx.get(j.id);
    const pn = jointParentWanted.get(j.id);
    if (jn === undefined) continue;
    const pnNode = pn !== undefined ? nodes[pn] : undefined;
    if (pnNode) {
      pnNode.children ??= [];
      pnNode.children?.push(jn);
    } else {
      sceneRoots.push(jn);
    }
  }
  sceneRoots.sort((a, b) => a - b);
  (json.scenes as { nodes: number[] }[])[0]!.nodes = sceneRoots;

  // D219: keyframe tracks → glTF animations (D223: ease in/out/inout
  // didensifikasi ke subkey LINEAR — 8/segmen, kurva kuadratik/smoothstep).
  // Field `animations` HANYA
  // ditulis bila ada track (file tanpa anim tetap byte-identik dengan
  // format lama). Interpolasi per-track dari ease key (parser menolak
  // campuran). rot → quaternion VEC4 (euler XYZ derajat); pos/scale
  // absolut VEC3 meter. Target node = node part (joint node bisa juga
  // ditarget bila track dibuat untuk nama joint — byName memuat keduanya).
  const animBinSegments: Float32Array[] = [];
  for (const a of anims) {
    const nodeIdx = byName.get(a.part);
    if (nodeIdx === undefined) continue; // parser sudah memvalidasi
    // D223: ease in/out/inout → densify 8 subkey/segmen (semua
    // LINEAR); linear/step tetap apa adanya (file lama byte-identik).
    const rawEase = a.keys[0]?.ease ?? "linear";
    const keys =
      rawEase === "in" || rawEase === "out" || rawEase === "inout"
        ? densifyEase(a.keys, rawEase)
        : a.keys;
    const times = new Float32Array(keys.map((k) => k.t));
    const inView = addBufferView(times.length * 4, 34962);
    const inAcc = (json.accessors as unknown[]).length;
    (json.accessors as unknown[]).push({
      bufferView: inView,
      componentType: 5126,
      count: times.length,
      type: "SCALAR",
      min: [times[0] ?? 0],
      max: [times[times.length - 1] ?? 0],
    });
    animBinSegments.push(times);
    const isQuat = a.prop === "rot";
    const comps = isQuat ? 4 : 3;
    const values = new Float32Array(keys.length * comps);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i] as KeyDef;
      if (isQuat) {
        const q = eulerDegToQuat(k.value);
        values[i * 4] = q[0];
        values[i * 4 + 1] = q[1];
        values[i * 4 + 2] = q[2];
        values[i * 4 + 3] = q[3];
      } else {
        values[i * 3] = k.value[0];
        values[i * 3 + 1] = k.value[1];
        values[i * 3 + 2] = k.value[2];
      }
    }
    const outView = addBufferView(values.length * 4, 34962);
    const outAcc = (json.accessors as unknown[]).length;
    (json.accessors as unknown[]).push({
      bufferView: outView,
      componentType: 5126,
      count: keys.length,
      type: isQuat ? "VEC4" : "VEC3",
    });
    animBinSegments.push(values);
    const path = a.prop === "rot" ? "rotation" : a.prop === "pos" ? "translation" : "scale";
    (json.animations as unknown[]).push({
      name: a.name,
      channels: [{ sampler: 0, target: { node: nodeIdx, path } }],
      samplers: [{
        input: inAcc,
        output: outAcc,
        // D223: eased track sudah densified → LINEAR; step tetap STEP.
        interpolation: rawEase === "step" ? "STEP" : "LINEAR",
      }],
    });
  }

  // binary: float32 positions + uint32 indices per part (addBufferView sudah
  // mengalokasikan byte persis; keduanya selalu 4-byte aligned sehingga
  // segmen berurutan tanpa padding antar-segmen). D195: urutan segmen per
  // part = positions, indices, uvs — WAJIB identik dengan urutan alokasi
  // bufferView di atas (trap dt: urutan tulis yang berbeda membuat UV
  // tertulis di region indeks, nilai float sampah tanpa error).
  let binCursor = 0;
  for (const part of parts) {
    const f = new Float32Array(part.positions.length);
    f.set(part.positions);
    const bytes = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
    for (let i = 0; i < bytes.length; i++) bin[binCursor + i] = bytes[i] ?? 0;
    binCursor += bytes.length;
    const idxBytes = new Uint8Array(
      part.indices.buffer,
      part.indices.byteOffset,
      part.indices.byteLength,
    );
    for (let i = 0; i < idxBytes.length; i++) bin[binCursor + i] = idxBytes[i] ?? 0;
    binCursor += idxBytes.length;
    const uv = partUvBytes.shift();
    if (uv !== undefined) {
      const uvBytes = new Uint8Array(uv.buffer, uv.byteOffset, uv.byteLength);
      for (let i = 0; i < uvBytes.length; i++) bin[binCursor + i] = uvBytes[i] ?? 0;
      binCursor += uvBytes.length;
    }
    const png = partTexBytes.shift();
    if (png !== undefined) {
      // D222: tile PNG — panjang bebas; padding antar-segmen sudah
      // ditangani addBufferView (offset align 4 saat alokasi berikut).
      for (let i = 0; i < png.length; i++) bin[binCursor + i] = png[i] ?? 0;
      binCursor += png.length;
    }
  }
  // D219: segmen binary anim (urutan alokasi = urutan tulis, seperti part).
  for (const seg of animBinSegments) {
    const segBytes = new Uint8Array(seg.buffer, seg.byteOffset, seg.byteLength);
    for (let i = 0; i < segBytes.length; i++) bin[binCursor + i] = segBytes[i] ?? 0;
    binCursor += segBytes.length;
  }
  // D222: field images/textures/samplers hanya bila ada part bertex.
  // Sampler REPEAT (10497) — UV > 1 wajar (scale); tile periodik.
  if (texImages.length > 0) {
    json.images = texImages;
    json.textures = texTextures;
    json.samplers = [{ wrapS: 10497, wrapT: 10497 }];
  }
  const binPadded = bin.length;
  (json.buffers as unknown[]).push({ byteLength: binPadded });

  const jsonStr = JSON.stringify(json);
  const jsonBytes = new TextEncoder().encode(jsonStr);
  const jsonPaddedLen = pad4(jsonBytes.length);
  const binPaddedLen = pad4(binPadded);
  const total = 12 + 8 + jsonPaddedLen + 8 + binPaddedLen;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);

  // header
  dv.setUint32(0, 0x46546c67, true); // "glTF"
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  // JSON chunk
  dv.setUint32(12, jsonPaddedLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // "JSON"
  out.set(jsonBytes, 20);
  for (let i = jsonBytes.length; i < jsonPaddedLen; i++) out[20 + i] = 0x20; // spasi padding
  // BIN chunk
  const binOffset = 12 + 8 + jsonPaddedLen;
  dv.setUint32(binOffset, binPaddedLen, true);
  dv.setUint32(binOffset + 4, 0x004e4942, true); // "BIN\0"
  for (let i = 0; i < binPadded; i++) out[binOffset + 8 + i] = bin[i] ?? 0;
  return out;
}

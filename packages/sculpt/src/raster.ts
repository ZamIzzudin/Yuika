// @yuika/sculpt, D210: rasterizer software MURNI — multi-pass sesuai
// spesifikasi enhancement (D:\download\...enhancement-spec.md):
//   pass 0  shadow map ortho dari key light (256 default / 512 "high",
//            PCF 3x3 / 5x5, normal-offset + bias saat sampling)
//   pass 1  G-buffer: eyeZ + triRef (part/tri/bary) per piksel,
//            near-plane clip Sutherland-Hodgman, backface cull
//   pass 2  shading per piksel: Blinn-Phong (default) ATAU GGX
//            (opt-in, spec 8.3), key light x shadow, ambient x SSAO,
//            soft-clip > 0.8 LINIER, supersampling opsional (rata-rata
//            linier sebelum gamma), sRGB encode deterministik (dmath).
//
// D210 (fase 1 — correctness, spec P0):
//   * interpolasi PERSPECTIVE-CORRECT: 1/z affine di layar → z = 1/Σλi·izi;
//     barycentric asli (utk rekonstruksi pos/normal di pass 2) di-
//     perspektif-koreksi dengan bobot λi·izi (spec 5.1 — kode lama
//     menginterpolasi affinely di ruang layar: salah utk segitiga yang
//     membentang kedalaman, mis. lantai).
//   * sampel di PUSAT piksel/sub-piksel (x+0.5, y+0.5), bukan sudut.
//   * FILL CONVENTION top-left (spec 5.2): tepi bersama dua segitiga
//     tergambar TEPAT SEKALI (tanpa crack, tanpa double-shade).
//     Aturan: boundary diterima iff dy<0 || (dy==0 && dx>0) pada tepi
//     terarah (interior di sisi w>=0) — diverifikasi diagonal quad.
//   * segitiga degenerate (area<=0) di-skip; klaster crease tidak
//     tercemar (rep cluster hanya muka valid).
//   * matematika deterministik (dmath) + sqrt IEEE — Math.sin/pow/hypot
//     dilarang (implementation-approximated, lintas mesin beda).
//
// D210 (fase 2 — diagnostik + kualitas, spec 6.5/7.3/13):
//   * debug modes: normal/depth/shadow/ao/albedo/direct/ambient/wireframe
//     (beauty & clay & debugBackfaces tetap). Diagnostik menjawab
//     "subsystem mana yang menyebabkan artefak ini?".
//   * shadowRes 256|512 (PCF 3x3|5x5), AO samples 8|12|16 + intensity.
//
// D210 (fase 3 — material, spec 8.3):
//   * shading "ggx" opt-in (D_GGX + Smith height-correlated + Schlick,
//     roughness floor 0.05, diffuse turun saat metal naik); Blinn-Phong
//     tetap default & kompatibel (byte lama berubah karena koreksi
//     perspektif + pusat piksel — RENDER_VERSION 3).
//
// D210 (fase 4 — color, spec 9): sRGB piecewise (0.0031308/12.92/
// 1.055·x^(1/2.4)-0.055), soft-clip C1-kontinu monoton (0.8..1),
// supersampling rata-rata LINIER sebelum gamma; background tanpa
// soft-clip. Report render terstruktur (spec 16.2) dikembalikan.
//
// D212 (konsultasi expert, "Perbaikan Render PNG 3D Studio"):
//   * shadow bias slope-scaled dari ukuran texel (mengganti konstanta
//     0.0022): shadow acne di permukaan miring hilang s.d. 60°;
//     sisa hanya di 70°+. Efek samping: celah minimum bayangan kontak
//     melebar di slope tinggi → default shadowRes kini 512 (256 opt-in).
//   * SSAO acuan bidang (refAt): sampel dibandingkan terhadap kedalaman
//     tangent-plane piksel, bukan kedalaman pusat piksel — lantai datar
//     dengan kamera miring tidak lagi menggelap (dulu AO 0.68 tanpa
//     penghalang; kini 1.0).
//   * part alpha < 1 (kaca dsb.) dilewati seluruhnya (pass warna +
//     shadow) — CPU kernel belum mendukung transparansi; viewer GLB
//     tetap menampilkan BLEND. Dihitung di report.quality.
//     RENDER_VERSION 4 (byte PNG berubah).
//
// Part shadowOnly: dilewati pass warna, ikut pass shadow. Aman di-bundle
// browser (tanpa node:zlib — PNG di-encode render.ts).
import { type PartResult } from "./eval.js";
import { resolveLights, type ResolvedLights } from "./lights.js";
import { parseHexColor, type DebugRenderMode, type RenderOpts } from "./model.js";
import { sampleTexAlbedo } from "./textures.js";
import { dasin, datan2, dcos, dPowInt, dPowInv2_4, dsin, dtan } from "./dmath.js";

export interface RasterReport {
  camera: {
    mode: "auto" | "explicit";
    az: number;
    el: number;
    dist: number;
    fovYDeg: number;
    near: number;
  };
  lights: { slot: string; space: "camera" | "world"; dir: [number, number, number]; intensity: number }[];
  quality: {
    ssaa: 1 | 2;
    shading: "blinn-phong" | "ggx";
    shadowRes: number;
    aoSamples: number;
    aoIntensity: number;
    debug: DebugRenderMode | null;
    /** D212: jumlah part alpha < 1 yang dilewati raster (transparansi
     * belum didukung CPU kernel; viewer GLB tetap menampilkan). */
    transparentSkipped: number;
  };
}

export interface RasterResult {
  rgb: Uint8Array;
  w: number;
  h: number;
  report: RasterReport;
}

interface V3 {
  x: number;
  y: number;
  z: number;
}

const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: V3, b: V3): V3 => { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; };
const mul = (a: V3, s: number): V3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
// sqrt = correctly-rounded IEEE754 (Math.hypot TIDAK dijamin lintas mesin).
const len = (a: V3): number => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

const DEG = Math.PI / 180;
function dirFromAzEl(azDeg: number, elDeg: number): V3 {
  const az = azDeg * DEG;
  const el = elDeg * DEG;
  return { x: dcos(el) * dsin(az), y: dsin(el), z: dcos(el) * dcos(az) };
}

function azElFromDir(d: V3): { az: number; el: number } {
  const n = norm(d);
  const el = dasin(Math.max(-1, Math.min(1, n.y))) / DEG;
  const az = datan2(n.x, n.z) / DEG;
  return { az, el };
}

/** Soft-clip highlight linier (spec 9.3): C1-kontinu di 0.8, monoton,
 *  saturasi halus menuju 1.0 (murni putih tetap terbedakan dari
 *  hampir-putih). Ekspor untuk test properti (D210). */
export function softClip(x: number): number {
  if (x <= 0.8) return x;
  const t = (x - 0.8) / 0.2;
  return 0.8 + (0.2 * t) / (1 + t);
}

export function toByte(x: number): number {
  const v = Math.min(1, Math.max(0, x));
  const enc = v <= 0.0031308 ? v * 12.92 : 1.055 * dPowInv2_4(v) - 0.055;
  return Math.round(Math.min(1, Math.max(0, enc)) * 255);
}

// ---- mesh shading: crease-angle vertex normals (baseline D206) ----

/** Mesh hasil weld posisi + split klaster arah muka: muka yang
 *  normalnya berbeda > creaseDeg TIDAK berbagi vertex — kubus flat
 *  per sisi, bola tetap halus. Urutan iterasi tetap = deterministik.
 *  D210 (spec 5.4): weld POSISI dan smoothing NORMAL adalah keputusan
 *  terpisah (klaster = smoothing group); normal tersimpan per corner
 *  klaster, bukan direkonstruksi dari posisi gabungan. Segitiga
 *  degenerate tidak mencemar klaster (rep hanya muka valid). */
export interface ShadingMesh {
  pos: Float32Array;
  nrm: Float32Array;
  idx: Uint32Array;
  /** D222: UV kanonik per CORNER output (2 float, sejajar idx) —
   *  dipakai sampling tex prosedural di pass 2. Optional: caller
   *  tanpa uvs (bake) mendapat mesh tanpa uv. */
  uv?: Float32Array;
}

export function buildShadingMesh(
  positions: Float32Array,
  indices: Uint32Array,
  creaseDeg: number,
  uvs?: Float32Array,
): ShadingMesh {
  const creaseCos = dcos(creaseDeg * DEG);
  const triN: V3[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const ia = indices[t] ?? 0;
    const ib = indices[t + 1] ?? 0;
    const ic = indices[t + 2] ?? 0;
    const va: V3 = { x: positions[ia * 3] ?? 0, y: positions[ia * 3 + 1] ?? 0, z: positions[ia * 3 + 2] ?? 0 };
    const vb: V3 = { x: positions[ib * 3] ?? 0, y: positions[ib * 3 + 1] ?? 0, z: positions[ib * 3 + 2] ?? 0 };
    const vc: V3 = { x: positions[ic * 3] ?? 0, y: positions[ic * 3 + 1] ?? 0, z: positions[ic * 3 + 2] ?? 0 };
    const cr = cross(sub(vb, va), sub(vc, va));
    // D210: muka degenerate (luas ~0) → normal (0,0,0), TIDAK ikut
    // klaster (dot=0 < creaseCos → klaster sendiri; segitiga ini juga
    // tidak pernah ter-raster karena area layar <= 0).
    triN.push(norm(cr));
  }
  const groups = new Map<string, { rep: V3 }[][]>();
  const vertKey = (vi: number): string =>
    `${(positions[vi * 3] ?? 0).toFixed(5)},${(positions[vi * 3 + 1] ?? 0).toFixed(5)},${(positions[vi * 3 + 2] ?? 0).toFixed(5)}`;
  const cornerCluster: number[][] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const row: number[] = [];
    for (let c = 0; c < 3; c++) {
      const vi = indices[t + c] ?? 0;
      const key = vertKey(vi);
      let posClusters = groups.get(key);
      if (!posClusters) {
        posClusters = [];
        groups.set(key, posClusters);
      }
      // D210 fix: triN/cornerCluster diindeks ORDINAL segitiga (t/3),
      // bukan basis loop t (0,3,6...) — bug warisan D206 membuat segitiga
      // ke-2+ selalu memakai fallback fn=(0,1,0) → cluster crease bogus.
      const fn = triN[t / 3] ?? { x: 0, y: 1, z: 0 };
      let found = -1;
      for (let ci = 0; ci < posClusters.length; ci++) {
        const rep = norm(posClusters[ci]![posClusters[ci]!.length - 1]!.rep);
        if (dot(rep, fn) >= creaseCos) {
          found = ci;
          break;
        }
      }
      if (found < 0) {
        posClusters.push([{ rep: { x: fn.x, y: fn.y, z: fn.z } }]);
        found = posClusters.length - 1;
      } else {
        const cl = posClusters[found]!;
        const last = cl[cl.length - 1]!;
        last.rep = add(last.rep, fn);
      }
      row.push(found);
    }
    cornerCluster.push(row);
  }
  const vertMap = new Map<string, number>();
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] | null = uvs ? [] : null;
  const idx: number[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const vi = indices[t + c] ?? 0;
      const key = vertKey(vi);
      // D210 fix: idem — baris cornerCluster diindeks t/3.
      const cl = cornerCluster[t / 3]?.[c] ?? 0;
      const mapKey = `${key}#${cl}`;
      let nv = vertMap.get(mapKey);
      if (nv === undefined) {
        nv = pos.length / 3;
        vertMap.set(mapKey, nv);
        pos.push(positions[vi * 3] ?? 0, positions[vi * 3 + 1] ?? 0, positions[vi * 3 + 2] ?? 0);
        const rep = groups.get(key)?.[cl]?.[0]?.rep ?? { x: 0, y: 1, z: 0 };
        const n = norm(rep);
        nrm.push(n.x, n.y, n.z);
        // D222: UV corner — vertex weld menggabungkan source vertex
        // dengan posisi sama; UV pertama yang menang (planar UV = fungsi
        // posisi murni, jadi identik; box UV bisa beda axis di zona 45°
        // — soft triplanar, bukan seam; deterministik urutan iterasi).
        if (uv && uvs) uv.push(uvs[vi * 2] ?? 0, uvs[vi * 2 + 1] ?? 0);
      }
      idx.push(nv);
    }
  }
  return {
    pos: new Float32Array(pos),
    nrm: new Float32Array(nrm),
    idx: new Uint32Array(idx),
    ...(uv ? { uv: new Float32Array(uv) } : {}),
  };
}

// ---- kamera ----

interface Camera {
  eye: V3;
  forward: V3;
  right: V3;
  up: V3;
  f: number;
  near: number;
  far: number;
  camAz: number;
  camEl: number;
  camDist: number;
  explicit: boolean;
  fovYDeg: number;
}

function buildCamera(opts: RenderOpts, center: V3, radius: number): Camera {
  let eye: V3;
  let fovY: number;
  let camAz: number;
  let camEl: number;
  let explicit = false;
  if (opts.camera) {
    explicit = true;
    eye = { x: opts.camera.eye[0], y: opts.camera.eye[1], z: opts.camera.eye[2] };
    const ae = azElFromDir(
      sub(
        { x: opts.camera.target[0], y: opts.camera.target[1], z: opts.camera.target[2] },
        eye,
      ),
    );
    camAz = ae.az;
    camEl = ae.el;
    fovY = (opts.camera.fovYDeg ?? 32) * DEG;
  } else {
    const az = opts.az ?? 35;
    const el = opts.el ?? 18;
    const gap = opts.gap ?? 0.1;
    camAz = az;
    camEl = el;
    const eyeDir = dirFromAzEl(az, el);
    const dist = (radius * (1 + gap * 2 + 0.05)) / dsin((16 * Math.PI) / 180);
    eye = add(center, mul(eyeDir, dist));
    // D210: fovY dapat diatur strategi (interior 55, closeup 35).
    fovY = (opts.fovYDeg ?? 32) * DEG;
  }
  const dist = len(sub(eye, center));
  const forward: V3 = opts.camera
    ? norm(
        sub(
          { x: opts.camera.target[0], y: opts.camera.target[1], z: opts.camera.target[2] },
          eye,
        ),
      )
    : norm(sub(center, eye));
  const worldUp: V3 = { x: 0, y: 1, z: 0 };
  const right = norm(cross(forward, Math.abs(forward.y) > 0.98 ? { x: 1, y: 0, z: 0 } : worldUp));
  const up = cross(right, forward);
  return {
    eye,
    forward,
    right,
    up,
    f: 1 / dtan(fovY / 2),
    near: Math.max(0.01, dist - radius * 2.5),
    far: dist + radius * 2.5,
    camAz,
    camEl,
    camDist: dist,
    explicit,
    fovYDeg: fovY / DEG,
  };
}

// ---- pass 0: shadow map ortho dari key light ----

export interface ShadowMap {
  depth: Float32Array;
  res: number;
  right: V3;
  up: V3;
  ldir: V3;
  extent: number;
  depthR: number;
  pcf: number; // 1 → 3x3, 2 → 5x5
}

export function buildShadowMap(parts: PartResult[], L: ResolvedLights, center: V3, radius: number, res: number): ShadowMap {
  const ldir = L.key.dir;
  const worldUp: V3 = { x: 0, y: 1, z: 0 };
  const right = norm(cross(mul(ldir, -1), Math.abs(ldir.y) > 0.98 ? { x: 1, y: 0, z: 0 } : worldUp));
  const up = cross(right, ldir);
  const extent = radius * 1.6;
  const depthR = radius * 1.2;
  // D210: depth di-parameterisasi TUMBUH menuju cahaya (d = (rel·ldir +
  // depthR)/(2·depthR), ldir menunjuk KE cahaya) → occluder sejati = d
  // TERBESAR (permukaan terdekat ke cahaya). MAX + tanpa facing-cull
  // (caster edge-on tetap menulis; luka cull D206: lubang bayangan
  // bergantung triangulasi). Texel kosong = 0 (tak ada yang lebih dekat).
  const depth = new Float32Array(res * res);
  const W = res;
  for (const part of parts) {
    const positions = part.positions;
    const indices = part.indices;
    for (let t = 0; t + 2 < indices.length; t += 3) {
      const exy: V3[] = [];
      for (let c = 0; c < 3; c++) {
        const vi = indices[t + c] ?? 0;
        const p: V3 = { x: positions[vi * 3] ?? 0, y: positions[vi * 3 + 1] ?? 0, z: positions[vi * 3 + 2] ?? 0 };
        const rel = sub(p, center);
        exy.push({ x: dot(rel, right), y: dot(rel, up), z: dot(rel, ldir) });
      }
      // D210: sampel pusat texel (x+0.5) — konsisten dengan pass 1.
      const x0 = ((exy[0]!.x / extent + 1) / 2) * (W - 1);
      const y0 = ((1 - exy[0]!.y / extent) / 2) * (W - 1);
      const x1 = ((exy[1]!.x / extent + 1) / 2) * (W - 1);
      const y1 = ((1 - exy[1]!.y / extent) / 2) * (W - 1);
      const x2 = ((exy[2]!.x / extent + 1) / 2) * (W - 1);
      const y2 = ((1 - exy[2]!.y / extent) / 2) * (W - 1);
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      // D210 (spec 6.1): shadow map TANPA backface cull (caster edge-on
      // tetap menulis depth) + MIN-depth: simpan permukaan TERDEKAT ke
      // cahaya. Aturan klasik: piksel ter-occlude iff ada permukaan lebih
      // dekat ke cahaya darinya (banding-bias). MAX salah untuk no-cull
      // (objek akan "menutupi" dirinya sendiri dari sisi jauh).
      // Hanya segitiga degenerate (area 0) yang di-skip; w = edge/area
      // positif-di-dalam utk kedua winding (numerator & denominator
      // sama-sama negatif utk back-facing).
      if (area === 0) continue;
      const minXt = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
      const maxXt = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minYt = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
      const maxYt = Math.min(W - 1, Math.ceil(Math.max(y0, y1, y2)));
      if (maxXt < minXt || maxYt < minYt) continue;
      const d0 = (exy[0]!.z + depthR) / (2 * depthR);
      const d1 = (exy[1]!.z + depthR) / (2 * depthR);
      const d2 = (exy[2]!.z + depthR) / (2 * depthR);
      for (let y = minYt; y <= maxYt; y++) {
        for (let x = minXt; x <= maxXt; x++) {
          // proyeksi ORTHO: interpolasi layar-affine = eksak (spec 5.1
          // hanya menuntut koreksi perspektif untuk proyeksi perspektif).
          const w0 = ((x1 - (x + 0.5)) * (y2 - (y + 0.5)) - (x2 - (x + 0.5)) * (y1 - (y + 0.5))) / area;
          const w1 = ((x2 - (x + 0.5)) * (y0 - (y + 0.5)) - (x0 - (x + 0.5)) * (y2 - (y + 0.5))) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const d = w0 * d0 + w1 * d1 + w2 * d2;
          const i = y * W + x;
          if (d > (depth[i] ?? 0)) depth[i] = d;
        }
      }
    }
  }
  return { depth, res, right, up, ldir, extent, depthR, pcf: res >= 512 ? 2 : 1 };
}

/** PCF 3x3 (256) / 5x5 (512) + normal-offset + bias — 1 = terang,
 *  0 = shadow penuh. D210: texel penampung = floor(u), tap tetangga. */
export function shadowFactor(sm: ShadowMap, pos: V3, n: V3, center: V3, radius: number): number {
  const p = add(pos, mul(n, radius * 0.004));
  const rel = sub(p, center);
  const u = ((dot(rel, sm.right) / sm.extent + 1) / 2) * (sm.res - 1);
  const v = ((1 - dot(rel, sm.up) / sm.extent) / 2) * (sm.res - 1);
  const d = (dot(rel, sm.ldir) + sm.depthR) / (2 * sm.depthR);
  // D212 (expert §A): bias slope-scaled — bias konstan 0.0022 memicu
  // shadow acne pada permukaan miring (grazing light). texel = ukuran
  // dunia satu texel shadow map; slope = tan(acos(ndl)); lebar tap PCF
  // ikut diperhitungkan. Ter-normalisasi ke satuan depth [-R, R] → [0, 1]
  // (d dibandingkan dalam satuan itu).
  const texel = (2 * sm.extent) / (sm.res - 1);
  const ndlB = Math.max(0.05, Math.min(1, dot(n, sm.ldir)));
  const slope = Math.min(2, Math.sqrt(1 - ndlB * ndlB) / ndlB);
  const bias = (texel * (0.5 + (sm.pcf + 0.5) * slope)) / (2 * sm.depthR);
  let lit = 0;
  const cx = Math.floor(u);
  const cy = Math.floor(v);
  const taps = sm.pcf * 2 + 1;
  for (let dy = -sm.pcf; dy <= sm.pcf; dy++) {
    for (let dx = -sm.pcf; dx <= sm.pcf; dx++) {
      const sx = Math.min(sm.res - 1, Math.max(0, cx + dx));
      const sy = Math.min(sm.res - 1, Math.max(0, cy + dy));
      // D210: MAX-depth (permukaan terdekat ke cahaya — d tumbuh ke arah
      // cahaya). Piksel ter-occlude iff ada permukaan dengan d LEBIH BESAR
      // (lebih dekat ke cahaya) darinya dengan toleransi bias (anti-acne
      // + normal-offset). Texel kosong = 0 → d + bias >= 0 → terang.
      const stored = sm.depth[sy * sm.res + sx] ?? 0;
      if (d + bias >= stored) lit++;
    }
  }
  return lit / (taps * taps);
}

// ---- SSAO: depth-difference, sampel tetap (8/12/16, D210 spec 7.3) ----

const INV_SQRT2 = Math.SQRT2 / 2; // 0.7071067811865476 — eksak via konstanta std
/** Pola tetap deterministik (tanpa rotasi acak). 12/16 = ring 8 +
 *  offset 22.5 deg (kosinus disimpan sebagai literal eksak, bukan
 *  Math.cos runtime). */
const AO_SAMPLES: [number, number][][] = [
  [
    [1, 0], [INV_SQRT2, INV_SQRT2], [0, 1], [-INV_SQRT2, INV_SQRT2],
    [-1, 0], [-INV_SQRT2, -INV_SQRT2], [0, -1], [INV_SQRT2, -INV_SQRT2],
  ],
  [
    [1, 0], [INV_SQRT2, INV_SQRT2], [0, 1], [-INV_SQRT2, INV_SQRT2],
    [-1, 0], [-INV_SQRT2, -INV_SQRT2], [0, -1], [INV_SQRT2, -INV_SQRT2],
    [0.9238795325112867, 0.3826834323650898], [0.3826834323650898, 0.9238795325112867],
    [-0.3826834323650898, 0.9238795325112867], [-0.9238795325112867, 0.3826834323650898],
  ],
  [
    [1, 0], [0.9238795325112867, 0.3826834323650898], [INV_SQRT2, INV_SQRT2],
    [0.3826834323650898, 0.9238795325112867], [0, 1], [-0.3826834323650898, 0.9238795325112867],
    [-INV_SQRT2, INV_SQRT2], [-0.9238795325112867, 0.3826834323650898], [-1, 0],
    [-0.9238795325112867, -0.3826834323650898], [-INV_SQRT2, -INV_SQRT2],
    [-0.3826834323650898, -0.9238795325112867], [0, -1], [0.3826834323650898, -0.9238795325112867],
    [INV_SQRT2, -INV_SQRT2], [0.9238795325112867, -0.3826834323650898],
  ],
];

function aoFactor(
  eyeZ: Float32Array,
  w: number,
  h: number,
  x: number,
  y: number,
  refZ: number,
  radiusPx: number,
  radiusEye: number,
  sampleCount: number,
  intensity: number,
  cam: Camera,
  pos: V3,
  n: V3,
  aspect: number,
): number {
  const z0 = eyeZ[y * w + x] ?? Number.POSITIVE_INFINITY;
  if (!Number.isFinite(z0)) return 1;
  // D212 (expert §B): koefisien acuan bidang per piksel (semua dot/
  // aritmetika dasar — deterministik; 1 div per sampel).
  const planeD = dot(sub(pos, cam.eye), n);
  const fn = dot(cam.forward, n);
  const rn = dot(cam.right, n);
  const un = dot(cam.up, n);
  // invers pemetaan layar pass 1: X = (2(sx+0.5)/(w-1) - 1)·(aspect/f),
  // Y = (1 - 2(sy+0.5)/(h-1))/f (ray = forward + right·X + up·Y).
  const kx = (2 / (w - 1)) * (aspect / cam.f);
  const ax = -aspect / cam.f;
  const ky = -2 / ((h - 1) * cam.f);
  const ay = 1 / cam.f;
  const pattern = AO_SAMPLES[sampleCount === 16 ? 2 : sampleCount === 12 ? 1 : 0]!;
  let occ = 0;
  for (let s = 0; s < pattern.length; s++) {
    const [dx, dy] = pattern[s]!;
    const r = (radiusPx * ((s % 4) + 1)) / 4;
    const sx = Math.min(w - 1, Math.max(0, Math.round(x + dx * r)));
    const sy = Math.min(h - 1, Math.max(0, Math.round(y + dy * r)));
    const zs = eyeZ[sy * w + sx] ?? Number.POSITIVE_INFINITY;
    if (!Number.isFinite(zs)) continue;
    // D212 (expert §B): acuan bidang — bandingkan sampel terhadap
    // kedalaman TANGENT PLANE piksel (ray piksel-sampel diiris bidang
    // ber-normal n melalui pos), bukan kedalaman pusat. Lantai datar
    // + kamera miring: sampel jatuh DI bidang → diff ~ 0 (dulu z0 yang
    // dijadikan acuan → tampak "lebih dekat kamera" → AO 0.68 tanpa
    // penghalang). refAt = parameter t ray (satuan view-z, konsisten
    // dengan eyeZ): den = dot(ray, n), t = dot(pos-eye, n)/den.
    const Xs = kx * (sx + 0.5) + ax;
    const Ys = ky * (sy + 0.5) + ay;
    const denS = fn + Xs * rn + Ys * un;
    const ref = Math.abs(denS) < 1e-4 ? refZ : planeD / denS;
    const diff = zs - ref; // negatif = sampel lebih dekat kamera dari bidang
    // penghalang: cukup lebih dekat (bukan noise permukaan sendiri)
    // dan dalam radius penghalang scene-relative.
    if (diff < -0.001 * refZ && -diff < radiusEye * 0.35) occ++;
  }
  return 1 - Math.min(1, (occ / pattern.length) * intensity);
}

// ---- GGX (D210 fase 3, spec 8.3) — semua dmath/sqrt, tanpa Math.* approx ----

const PI = Math.PI;

/** D_GGX: a2 / (pi (NoH^2 (a2-1) + 1)^2). */
function ggxD(noH: number, a2: number): number {
  const d = noH * noH * (a2 - 1) + 1;
  return a2 / (PI * d * d);
}

/** Smith height-correlated: G = 1 / (1 + LambdaV + LambdaL),
 *  Lambda(No) = (sqrt(1 + a2 (1-No^2)/No^2) - 1) / 2. */
function ggxG(noV: number, noL: number, a2: number): number {
  const nv = Math.max(noV, 1e-4);
  const nl = Math.max(noL, 1e-4);
  const lv = (Math.sqrt(1 + (a2 * (1 - nv * nv)) / (nv * nv)) - 1) / 2;
  const ll = (Math.sqrt(1 + (a2 * (1 - nl * nl)) / (nl * nl)) - 1) / 2;
  return 1 / (1 + lv + ll);
}

/** Schlick: F0 + (1 - F0) (1 - VoH)^5. */
function schlick(f0: number, voH: number): number {
  return f0 + (1 - f0) * dPowInt(1 - Math.min(1, Math.max(0, voH)), 5);
}

// ---- rasterizer utama ----

/** Rasterisasi seluruh scene → RGB 8-bit (w*h*3, baris atas dulu) +
 *  report terstruktur (spec 16.2). Deterministik lintas mesin JS. */
export function rasterizeScene(parts: PartResult[], opts: RenderOpts): RasterResult {
  const samples = opts.samples === 2 ? 2 : 1;
  const w = Math.round(opts.w ?? 960);
  const h = Math.round(opts.h ?? 720);
  const SW = w * samples;
  const SH = h * samples;
  const bg = parseHexColor(opts.bg ?? "#f4f6f8");
  const bgc = "error" in bg ? { r: 0.957, g: 0.965, b: 0.973 } : bg;
  const debug = opts.debug ?? null;
  const shading: "blinn-phong" | "ggx" = opts.shading === "ggx" ? "ggx" : "blinn-phong";
  // D212 (expert): default 512 — bias slope-scaled melebarkan celah
  // bayangan kontak di slope tinggi saat res kecil (256@70° = 0.084
  // unit); 256 tetap opt-in.
  const shadowRes = opts.shadowRes === 256 ? 256 : 512;
  const aoSamples = opts.ao?.samples === 16 ? 16 : opts.ao?.samples === 12 ? 12 : 8;
  const aoIntensity = Math.min(1, Math.max(0, opts.ao?.intensity ?? 0.85));

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const p of parts) {
    minX = Math.min(minX, p.bboxMin[0]);
    minY = Math.min(minY, p.bboxMin[1]);
    minZ = Math.min(minZ, p.bboxMin[2]);
    maxX = Math.max(maxX, p.bboxMax[0]);
    maxY = Math.max(maxY, p.bboxMax[1]);
    maxZ = Math.max(maxZ, p.bboxMax[2]);
  }
  const rgb = new Uint8Array(w * h * 3);
  const report: RasterReport = {
    camera: { mode: "auto", az: 0, el: 0, dist: 0, fovYDeg: 32, near: 0.01 },
    lights: [],
    quality: { ssaa: samples, shading, shadowRes, aoSamples, aoIntensity, debug, transparentSkipped: 0 },
  };
  if (!Number.isFinite(minX)) {
    for (let i = 0; i < w * h; i++) {
      rgb[i * 3] = toByte(bgc.r);
      rgb[i * 3 + 1] = toByte(bgc.g);
      rgb[i * 3 + 2] = toByte(bgc.b);
    }
    return { rgb, w, h, report };
  }
  const center: V3 = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
  const radius = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2 || 1;

  // D212 (expert §C): partisi part — alpha < 1 (kaca dsb.) belum
  // didukung CPU kernel → dilewati SELURUHNYA (pass warna + shadow;
  // kaca tidak menggelapkan scene). Viewer GLB tetap menampilkan BLEND.
  const visParts: number[] = [];
  const castParts: PartResult[] = [];
  let transparentSkipped = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!;
    if ((p.mat.alpha ?? 1) < 1) {
      transparentSkipped++;
      continue;
    }
    castParts.push(p);
    if (p.mat.shadowOnly !== true) visParts.push(i);
  }
  report.quality.transparentSkipped = transparentSkipped;

  const cam = buildCamera(opts, center, radius);
  const L = resolveLights(opts.lights ?? [], cam.camAz, cam.camEl);
  const sm = buildShadowMap(castParts, L, center, radius, shadowRes);
  report.camera = {
    mode: cam.explicit ? "explicit" : "auto",
    az: cam.camAz,
    el: cam.camEl,
    dist: cam.camDist,
    fovYDeg: cam.fovYDeg,
    near: cam.near,
  };
  report.lights = (opts.lights ?? []).map((ld) => {
    const resolved =
      ld.slot === "key" ? L.key : ld.slot === "fill" ? L.fill : ld.slot === "rim" ? L.rim : null;
    const dir = resolved ? resolved.dir : L.key.dir;
    return {
      slot: ld.slot,
      space: ld.space === "world" ? "world" : "camera",
      dir: [dir.x, dir.y, dir.z],
      intensity: resolved ? resolved.i : 1,
    };
  });

  // mesh shading per part (cache — dipakai pass 1, debug, pass 2).
  // D222: uvs kanonik part dibawa per corner — sampling tex di pass 2
  // memakai barycentric perspektif-koreksi yang sama dengan pos/nrm.
  const meshes: (ShadingMesh | undefined)[] = parts.map(
    (p) => buildShadingMesh(p.positions, p.indices, 40, p.uvs),
  );

  // pass 1: G-buffer — eyeZ + triRef (part/tri/bary asli).
  // D210: PERSPECTIVE-CORRECT — per vertex clip disimpan iz = 1/ez;
  // 1/z affine di ruang layar → z piksel = 1 / Σ(λi·izi) (eksak);
  // barycentric asli diperspektif-koreksi: W = Σ(λi·wi·izi) / Σ(λi·izi).
  const eyeZ = new Float32Array(SW * SH).fill(Number.POSITIVE_INFINITY);
  const gPart = new Int32Array(SW * SH).fill(-1);
  const gTri = new Int32Array(SW * SH).fill(-1);
  const gW0 = new Float32Array(SW * SH);
  const gW1 = new Float32Array(SW * SH);
  const aspect = SW / SH;
  const px = (v: number) => ((v + 1) / 2) * (SW - 1);
  const py = (v: number) => ((1 - v) / 2) * (SH - 1);

  for (const pi of visParts) {
    const part = parts[pi]!;
    const mesh = meshes[pi]!;
    const nVerts = mesh.pos.length / 3;
    const ex = new Float32Array(nVerts);
    const ey = new Float32Array(nVerts);
    const ez = new Float32Array(nVerts);
    const sx = new Float32Array(nVerts);
    const sy = new Float32Array(nVerts);
    for (let i = 0; i < nVerts; i++) {
      const p: V3 = { x: mesh.pos[i * 3] ?? 0, y: mesh.pos[i * 3 + 1] ?? 0, z: mesh.pos[i * 3 + 2] ?? 0 };
      const rel = sub(p, cam.eye);
      ex[i] = dot(rel, cam.right);
      ey[i] = dot(rel, cam.up);
      ez[i] = dot(rel, cam.forward);
      const ezi = ez[i] ?? 0;
      sx[i] = (cam.f / aspect) * ((ex[i] ?? 0) / Math.max(ezi, 1e-9));
      sy[i] = cam.f * ((ey[i] ?? 0) / Math.max(ezi, 1e-9));
    }
    for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
      const ia = mesh.idx[t] ?? 0;
      const ib = mesh.idx[t + 1] ?? 0;
      const ic = mesh.idx[t + 2] ?? 0;
      // near-plane clip (Sutherland-Hodgman, bidang ez >= near) —
      // bary asli diinterpolasi affine di eye space (eksak).
      type Vt = { sx: number; sy: number; ez: number; iz: number; w0: number; w1: number };
      const mk = (i: number, w0: number, w1: number): Vt => ({
        sx: px(sx[i] ?? 0),
        sy: py(sy[i] ?? 0),
        ez: ez[i] ?? 0,
        iz: 1 / Math.max(ez[i] ?? 1e-9, 1e-9),
        w0,
        w1,
      });
      const raw: Vt[] = [mk(ia, 1, 0), mk(ib, 0, 1), mk(ic, 0, 0)];
      const out: Vt[] = [];
      for (let e = 0; e < 3; e++) {
        const a = raw[e]!;
        const b = raw[(e + 1) % 3]!;
        const aIn = a.ez >= cam.near;
        const bIn = b.ez >= cam.near;
        if (aIn) out.push(a);
        if (aIn !== bIn) {
          const tt = (cam.near - a.ez) / (b.ez - a.ez);
          const exI = (ex[ia] ?? 0) * (1 - tt) + tt * (ex[ib] ?? 0);
          const eyI = (ey[ia] ?? 0) * (1 - tt) + tt * (ey[ib] ?? 0);
          out.push({
            sx: px((cam.f / aspect) * (exI / cam.near)),
            sy: py(cam.f * (eyI / cam.near)),
            ez: cam.near,
            iz: 1 / cam.near,
            w0: a.w0 + tt * (b.w0 - a.w0),
            w1: a.w1 + tt * (b.w1 - a.w1),
          });
        }
      }
      if (out.length < 3) continue;
      // fan triangulasi polygon clip
      for (let f = 1; f + 1 < out.length; f++) {
        const v0 = out[0]!;
        const v1 = out[f]!;
        const v2 = out[f + 1]!;
        const area = (v1.sx - v0.sx) * (v2.sy - v0.sy) - (v2.sx - v0.sx) * (v1.sy - v0.sy);
        // D210 fix (audit spec 5.2): tanda area layar y-down TERBALIK dari
        // konvensi world y-up — area > 0 = CW-y-up = muka BELAKANG utk
        // winding manifold (outward). Cull lama (D173) mempertahankan muka
        // belakang: renderer merender geometri terbalik sejak awal (tampak
        // benar karena bug klaster crease kebetulan memilih normal depan).
        // Kini: pertahankan muka depan (area < 0); area == 0 = degenerate.
        if (area >= 0) continue;
        const minXt = Math.max(0, Math.floor(Math.min(v0.sx, v1.sx, v2.sx)));
        const maxXt = Math.min(SW - 1, Math.ceil(Math.max(v0.sx, v1.sx, v2.sx)));
        const minYt = Math.max(0, Math.floor(Math.min(v0.sy, v1.sy, v2.sy)));
        const maxYt = Math.min(SH - 1, Math.ceil(Math.max(v0.sy, v1.sy, v2.sy)));
        if (maxXt < minXt || maxYt < minYt) continue;
        // D210 top-left fill (spec 5.2): tepi bersama tergambar tepat
        // sekali. Tepi terarah (interior sisi w>=0): w_k == 0 ↔ tepi
        // (k+1 → k+2). Boundary diterima iff dy < 0 || (dy==0 && dx>0).
        const e01x = v1.sx - v0.sx;
        const e01y = v1.sy - v0.sy; // tepi v0→v1 (w2 == 0)
        const e12x = v2.sx - v1.sx;
        const e12y = v2.sy - v1.sy; // tepi v1→v2 (w0 == 0)
        const e20x = v0.sx - v2.sx;
        const e20y = v0.sy - v2.sy; // tepi v2→v0 (w1 == 0)
        const acc02 = e01y < 0 || (e01y === 0 && e01x > 0);
        const acc00 = e12y < 0 || (e12y === 0 && e12x > 0);
        const acc01 = e20y < 0 || (e20y === 0 && e20x > 0);
        for (let y = minYt; y <= maxYt; y++) {
          for (let x = minXt; x <= maxXt; x++) {
            // sampel di PUSAT piksel (D210)
            const fx = x + 0.5;
            const fy = y + 0.5;
            const w0 = ((v1.sx - fx) * (v2.sy - fy) - (v2.sx - fx) * (v1.sy - fy)) / area;
            const w1 = ((v2.sx - fx) * (v0.sy - fy) - (v0.sx - fx) * (v2.sy - fy)) / area;
            const w2 = 1 - w0 - w1;
            if (w0 < 0 || w1 < 0 || w2 < 0) continue;
            // boundary (w==0 tepat): top-left convention
            if (w0 === 0 && !acc00) continue;
            if (w1 === 0 && !acc01) continue;
            if (w2 === 0 && !acc02) continue;
            // perspective-correct (spec 5.1): 1/z affine di layar
            const den = w0 * v0.iz + w1 * v1.iz + w2 * v2.iz;
            if (den <= 0) continue;
            const z = 1 / den;
            const i = y * SW + x;
            if (z >= (eyeZ[i] ?? Number.POSITIVE_INFINITY)) continue;
            eyeZ[i] = z;
            gPart[i] = pi;
            gTri[i] = t;
            // bary asli diperspektif-koreksi (atribut affine di eye space)
            gW0[i] = (w0 * v0.w0 * v0.iz + w1 * v1.w0 * v1.iz + w2 * v2.w0 * v2.iz) / den;
            gW1[i] = (w0 * v0.w1 * v0.iz + w1 * v1.w1 * v1.iz + w2 * v2.w1 * v2.iz) / den;
          }
        }
      }
    }
  }

  // debug backfaces: tandai muka terbalik (partIdx -2 → magenta flat)
  if (opts.debugBackfaces) {
    for (const pi of visParts) {
      const mesh = meshes[pi]!;
      for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
        const vts: V3[] = [];
        for (let c = 0; c < 3; c++) {
          const i = mesh.idx[t + c] ?? 0;
          const p: V3 = { x: mesh.pos[i * 3] ?? 0, y: mesh.pos[i * 3 + 1] ?? 0, z: mesh.pos[i * 3 + 2] ?? 0 };
          const rel = sub(p, cam.eye);
          vts.push({ x: dot(rel, cam.right), y: dot(rel, cam.up), z: dot(rel, cam.forward) });
        }
        const x0 = px((cam.f / aspect) * (vts[0]!.x / Math.max(vts[0]!.z, 1e-9)));
        const y0 = py(cam.f * (vts[0]!.y / Math.max(vts[0]!.z, 1e-9)));
        const x1 = px((cam.f / aspect) * (vts[1]!.x / Math.max(vts[1]!.z, 1e-9)));
        const y1 = py(cam.f * (vts[1]!.y / Math.max(vts[1]!.z, 1e-9)));
        const x2 = px((cam.f / aspect) * (vts[2]!.x / Math.max(vts[2]!.z, 1e-9)));
        const y2 = py(cam.f * (vts[2]!.y / Math.max(vts[2]!.z, 1e-9)));
        const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        // D210: ter-cull kini = area >= 0 (lihat cull pass 1) — muka
        // terbalik (mis. hasil mirror) ditandai magenta.
        if (area < 0) continue;
        const minXt = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
        const maxXt = Math.min(SW - 1, Math.ceil(Math.max(x0, x1, x2)));
        const minYt = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
        const maxYt = Math.min(SH - 1, Math.ceil(Math.max(y0, y1, y2)));
        for (let y = minYt; y <= maxYt; y++) {
          for (let x = minXt; x <= maxXt; x++) {
            gPart[y * SW + x] = -2;
          }
        }
      }
    }
  }

  // pass 2: shading → linier Float32 (SS res)
  const lin = new Float32Array(SW * SH * 3);
  // D210 perf: konstanta per-frame di-hoist KELUAR loop piksel —
  // alokasi per-piksel (lights/f0/spec) membuat test manifold+render
  // borderline 5s di CI runner lambat.
  const isClay = opts.clay === true;
  const CLAY_ALB: [number, number, number] = [0.5, 0.5, 0.5];
  const LIGHTS: [V3, { r: number; g: number; b: number }, number, boolean][] = [
    [L.key.dir, L.key.col, L.key.i, true],
    [L.fill.dir, L.fill.col, L.fill.i, false],
    [L.rim.dir, L.rim.col, L.rim.i, false],
  ];
  for (let y = 0; y < SH; y++) {
    for (let x = 0; x < SW; x++) {
      const i = y * SW + x;
      const pi = gPart[i] ?? -1;
      if (pi === -2) {
        lin[i * 3] = 1;
        lin[i * 3 + 1] = 0.05;
        lin[i * 3 + 2] = 1;
        continue;
      }
      if (pi < 0) continue;
      const part = parts[pi]!;
      const mesh = meshes[pi]!;
      const t = gTri[i] ?? 0;
      // D210 fix: gTri menyimpan indeks DASAR loop (step 3), bukan nomor
      // segitiga — sudut ada di mesh.idx[t..t+2]. Bug warisan D206:
      // t*3 membuat segitiga ke-2+ tiap mesh merekonstruksi pos dari
      // vertex 0 (garbage) → lookup shadow (dan GGX view-dependent)
      // salah sejak D206.
      const ia = mesh.idx[t] ?? 0;
      const ib = mesh.idx[t + 1] ?? 0;
      const ic = mesh.idx[t + 2] ?? 0;
      const w0 = gW0[i] ?? 0;
      const w1 = gW1[i] ?? 0;
      const w2 = 1 - w0 - w1;
      const pos: V3 = {
        x: w0 * (mesh.pos[ia * 3] ?? 0) + w1 * (mesh.pos[ib * 3] ?? 0) + w2 * (mesh.pos[ic * 3] ?? 0),
        y: w0 * (mesh.pos[ia * 3 + 1] ?? 0) + w1 * (mesh.pos[ib * 3 + 1] ?? 0) + w2 * (mesh.pos[ic * 3 + 1] ?? 0),
        z: w0 * (mesh.pos[ia * 3 + 2] ?? 0) + w1 * (mesh.pos[ib * 3 + 2] ?? 0) + w2 * (mesh.pos[ic * 3 + 2] ?? 0),
      };
      // normal diinterpolasi (perspective-correct bary) lalu DINORMALISASI
      // sebelum lighting (spec 5.1/5.4).
      const n = norm({
        x: w0 * (mesh.nrm[ia * 3] ?? 0) + w1 * (mesh.nrm[ib * 3] ?? 0) + w2 * (mesh.nrm[ic * 3] ?? 0),
        y: w0 * (mesh.nrm[ia * 3 + 1] ?? 0) + w1 * (mesh.nrm[ib * 3 + 1] ?? 0) + w2 * (mesh.nrm[ic * 3 + 1] ?? 0),
        z: w0 * (mesh.nrm[ia * 3 + 2] ?? 0) + w1 * (mesh.nrm[ib * 3 + 2] ?? 0) + w2 * (mesh.nrm[ic * 3 + 2] ?? 0),
      });
      const viewDir = norm(sub(cam.eye, pos));
      const mat = part.mat;
      // D222: albedo ter-texture — pattern dievaluasi di titik UV
      // interpolasi barycentric (PERSPEKTIF-KOREKSI, sama dengan pos).
      // Clay mengabaikan tex (albedo netral), debug albedo ikut tex.
      const albBase: readonly [number, number, number] = isClay ? CLAY_ALB : mat.color;
      let alb: readonly [number, number, number] = albBase;
      if (part.tex && mesh.uv && !isClay) {
        const tu =
          w0 * (mesh.uv[ia * 2] ?? 0) + w1 * (mesh.uv[ib * 2] ?? 0) + w2 * (mesh.uv[ic * 2] ?? 0);
        const tv =
          w0 * (mesh.uv[ia * 2 + 1] ?? 0) +
          w1 * (mesh.uv[ib * 2 + 1] ?? 0) +
          w2 * (mesh.uv[ic * 2 + 1] ?? 0);
        alb = sampleTexAlbedo(part.tex, albBase, tu, tv);
      }
      const metal = isClay ? 0 : mat.metal;
      const rough = isClay ? 0.6 : Math.max(0.05, mat.rough);
      let r = isClay ? 0 : mat.emissive[0];
      let g = isClay ? 0 : mat.emissive[1];
      let b = isClay ? 0 : mat.emissive[2];

      // --- diagnostik murni (spec 13): tanpa lighting ---
      if (debug === "albedo") {
        lin[i * 3] = alb[0];
        lin[i * 3 + 1] = alb[1];
        lin[i * 3 + 2] = alb[2];
        continue;
      }
      if (debug === "normal") {
        lin[i * 3] = n.x * 0.5 + 0.5;
        lin[i * 3 + 1] = n.y * 0.5 + 0.5;
        lin[i * 3 + 2] = n.z * 0.5 + 0.5;
        continue;
      }
      if (debug === "depth") {
        const tt = Math.min(1, Math.max(0, 1 - ((eyeZ[i] ?? 1) - cam.near) / Math.max(1e-9, cam.far - cam.near)));
        lin[i * 3] = tt;
        lin[i * 3 + 1] = tt;
        lin[i * 3 + 2] = tt;
        continue;
      }
      if (debug === "wireframe") {
        // topologi: piksel edge = gTri beda tetangga (siluet ikut)
        const cur = gTri[i] ?? -1;
        const isEdge =
          (x > 0 && (gTri[i - 1] ?? -1) !== cur) ||
          (x < SW - 1 && (gTri[i + 1] ?? -1) !== cur) ||
          (y > 0 && (gTri[i - SW] ?? -1) !== cur) ||
          (y < SH - 1 && (gTri[i + SW] ?? -1) !== cur);
        const v = isEdge ? 0.92 : 0.16;
        lin[i * 3] = v;
        lin[i * 3 + 1] = v;
        lin[i * 3 + 2] = v;
        continue;
      }

      const refZ = eyeZ[i] ?? 1;
      const radiusPx = Math.min(64, Math.max(4, (radius * cam.f * (SH - 1)) / (2 * refZ)));
      const ao = aoFactor(eyeZ, SW, SH, x, y, refZ, radiusPx, radius, aoSamples, aoIntensity, cam, pos, n, aspect);
      const sh = shadowFactor(sm, pos, n, center, radius);
      if (debug === "ao") {
        lin[i * 3] = ao;
        lin[i * 3 + 1] = ao;
        lin[i * 3 + 2] = ao;
        continue;
      }
      if (debug === "shadow") {
        lin[i * 3] = sh;
        lin[i * 3 + 1] = sh;
        lin[i * 3 + 2] = sh;
        continue;
      }

      const noV = Math.max(1e-4, dot(n, viewDir));
      const rough2 = rough * rough;
      const a2 = rough2 * rough2;
      const f0r = 0.04 + (alb[0] - 0.04) * metal;
      const f0g = 0.04 + (alb[1] - 0.04) * metal;
      const f0b = 0.04 + (alb[2] - 0.04) * metal;
      for (const [ld, lc, li, isKey] of LIGHTS) {
        const ndl = Math.max(0, dot(n, ld));
        const shadowMul = isKey ? sh : 1;
        let dr = 0;
        let dg = 0;
        let db = 0;
        if (shading === "ggx") {
          if (ndl > 0) {
            const hvec = norm(add(ld, viewDir));
            const noH = Math.max(0, dot(n, hvec));
            const voH = Math.max(0, dot(viewDir, hvec));
            const D = ggxD(noH, a2);
            const G = ggxG(noV, ndl, a2);
            const denom = 4 * noV * Math.max(ndl, 1e-4);
            // spec: F = F0 + (1-F0)(1-VoH)^5 per kanal (skalar, tanpa alloc)
            const fs = dPowInt(1 - voH, 5);
            const dgx = (D * G) / denom;
            const kr = (f0r + (1 - f0r) * fs) * dgx;
            const kg = (f0g + (1 - f0g) * fs) * dgx;
            const kb = (f0b + (1 - f0b) * fs) * dgx;
            // diffuse turun saat metal naik (kd = 1-metal)
            dr = ndl * li * shadowMul * (alb[0] * (1 - metal) * lc.r + kr * lc.r);
            dg = ndl * li * shadowMul * (alb[1] * (1 - metal) * lc.g + kg * lc.g);
            db = ndl * li * shadowMul * (alb[2] * (1 - metal) * lc.b + kb * lc.b);
          }
        } else {
          const hvec = norm(add(ld, viewDir));
          const shininess = Math.max(4, Math.round(2 / (rough * rough + 1e-4) - 2));
          const specPow = dPowInt(Math.max(0, dot(n, hvec)), shininess);
          const ks = 0.06 + metal * 0.7;
          // spec metal = albedo, dielektrik = putih (skalar, tanpa alloc)
          const isMetal = metal > 0.5;
          dr = ndl * li * shadowMul * (alb[0] * (1 - metal) * lc.r + specPow * ks * (isMetal ? alb[0] : 1));
          dg = ndl * li * shadowMul * (alb[1] * (1 - metal) * lc.g + specPow * ks * (isMetal ? alb[1] : 1));
          db = ndl * li * shadowMul * (alb[2] * (1 - metal) * lc.b + specPow * ks * (isMetal ? alb[2] : 1));
        }
        if (debug === "direct") {
          r += dr;
          g += dg;
          b += db;
        } else {
          r += dr;
          g += dg;
          b += db;
        }
      }
      const hemi = (n.y + 1) / 2;
      const ar = (L.ambient.top.r * hemi + L.ambient.bottom.r * (1 - hemi)) * alb[0] * ao;
      const ag = (L.ambient.top.g * hemi + L.ambient.bottom.g * (1 - hemi)) * alb[1] * ao;
      const ab = (L.ambient.top.b * hemi + L.ambient.bottom.b * (1 - hemi)) * alb[2] * ao;
      if (debug === "ambient") {
        lin[i * 3] = ar;
        lin[i * 3 + 1] = ag;
        lin[i * 3 + 2] = ab;
        continue;
      }
      r += ar;
      g += ag;
      b += ab;
      lin[i * 3] = r;
      lin[i * 3 + 1] = g;
      lin[i * 3 + 2] = b;
    }
  }

  // downsample (rata-rata LINIER sebelum gamma) + soft-clip + encode;
  // background TANPA soft-clip (warna yang di-author, bukan highlight).
  // Diagnostik murni (albedo/normal/depth/shadow/ao/wireframe) TANPA
  // soft-clip (nilai data, bukan cahaya — spec 13).
  const noSoftClip = debug !== null && debug !== "direct" && debug !== "ambient";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let bf = 0;
      for (let dy = 0; dy < samples; dy++) {
        for (let dx = 0; dx < samples; dx++) {
          const si = (y * samples + dy) * SW + x * samples + dx;
          const pi = gPart[si] ?? -1;
          if (pi >= 0 || pi === -2) {
            r += lin[si * 3] ?? 0;
            g += lin[si * 3 + 1] ?? 0;
            b += lin[si * 3 + 2] ?? 0;
            bf++;
          }
        }
      }
      const o = (y * w + x) * 3;
      if (bf === 0) {
        rgb[o] = toByte(bgc.r);
        rgb[o + 1] = toByte(bgc.g);
        rgb[o + 2] = toByte(bgc.b);
        continue;
      }
      const inv = 1 / bf;
      const fr = noSoftClip ? r * inv : softClip(r * inv);
      const fg = noSoftClip ? g * inv : softClip(g * inv);
      const fb = noSoftClip ? b * inv : softClip(b * inv);
      rgb[o] = toByte(fr);
      rgb[o + 1] = toByte(fg);
      rgb[o + 2] = toByte(fb);
    }
  }

  return { rgb, w, h, report };
}

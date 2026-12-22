// @yuika/sculpt, D214 (RENDER-KERNEL fase 6 / spec P2): bake stylized
// deterministic — menyimpan cahaya kernel (diffuse + shadow key +
// ambient hemi x AO raycast + emissive) ke dalam atlas tekstur per
// part. Spec 12.1: kontribusi TIDAK ambigu — lihat BakeReport.
// contributions. Spec 12.2: mode "stylized" (siap dikonsumsi unlit).
// Spec 12.3: invalidation hash (geometry/materials/lights/pose/
// algo/resolution/padding/aoRays). Deterministik: urutan iterasi fix,
// pola ray AO fix, raster texel pakai konvensi kernel (w >= 0 dua
// winding, sample center), soft-clip + encode sRGB = raster.ts.
//
// AO = raycast CPU per TITIK SAMPEL (geometris, view-independent):
// tiap vertex + sampel interior segitiga proporsional luas (spacing
// s = diag bbox part / 32, cap 256/tri) — oklusi kontak pada part
// datar bertesselasi jarang (lantai besar 12 tris) TERTANGKAP,
// tidak hanya pada vertex. Nilai sampel masuk grid UV per region
// plane (32x32 bucket, rata-rata); texel membaca rata-rata bucket
// 3x3 (fallback 5x5 bila kosong) — BERBEDA dari SSAO kernel
// (screen-space, view-dependent) sesuai rekomendasi konsultasi
// fase 6: bake harus bebas kamera. AO blockiness ~ region/32
// dihaluskan bilinear sampling engine (AO frekuensi rendah).
// Spekular TIDAK dibake (view-dependent, spec 12.1); metal tanpa
// spekular tampak gelap-matte (limitasi jujur, tercatat di skill).
// Parameterisasi: box-unwrap 3x2 region per part (normal muka
// dominan; vertex diduplikasi per plane) di-pak ke grid atlas GxG —
// tanpa overlap antar region plane, seam pada 45 derajat dibolehkan
// (stylized). Modul murni Node (tanpa DOM), dipakai tool bake.
import { type PartResult } from "./eval.js";
import { type LightDef } from "./model.js";
import { resolveLights } from "./lights.js";
import { sampleTexAlbedo } from "./textures.js";
import {
  buildShadingMesh,
  buildShadowMap,
  shadowFactor,
  softClip,
  toByte,
  type ShadowMap,
} from "./raster.js";

export interface BakeOpts {
  /** Direktif light (slot key/fill/rim/ambient); default studio D173. */
  lights?: LightDef[];
  /** Azimuth kamera kanonik untuk light space="camera" (default 35,
   *  sudut view PNG kanonik — light kamera terkunci di view itu). */
  camAz?: number;
  /** Elevasi kamera kanonik (default 18). */
  camEl?: number;
  /** Sisi atlas (default 512; harus >= 64 dan <= 4096). */
  resolution?: number;
  /** Iterasi dilasi texel di luar pulau (default 2, maks 8). */
  padding?: number;
  /** Jumlah ray AO per sampel: 8/16/24/32 (default 24; pola tetap,
   *  nilai lain dibulatkan ke atas ke tabel). */
  aoRays?: number;
  /** Intensitas AO 0..1 (default 1 = oklusi geometris penuh). */
  aoIntensity?: number;
}

export interface BakedPart {
  name: string;
  parent?: string;
  /** Posisi vertex hasil duplikasi per plane (Y-UP, meter). */
  positions: Float32Array;
  /** Normal vertex per corner (dari shading mesh kernel, D206). */
  normals: Float32Array;
  /** UV atlas 0..1 (2 float/vertex, half-texel inset per region). */
  uvs: Float32Array;
  /** D222: UV kanonik part (planar/box) per vertex unwrap — sumber
   *  sampling tex prosedural per texel (bukan UV atlas). */
  srcUvs: Float32Array;
  /** Indeks segitiga hasil rebuild (urutan sama dengan source). */
  indices: Uint32Array;
  /** AO per vertex hasil raycast (0..1) — inspeksi/debug. */
  ao: Float32Array;
}

export interface BakeReport {
  mode: "stylized";
  contributions: {
    albedo: true;
    directDiffuse: true;
    specular: false;
    ambient: true;
    ao: true;
    shadow: true;
    emissive: true;
    indirect: "hemisphere-approx";
  };
  invalidation: {
    geometry: string;
    materials: string;
    lights: string;
    pose: "rest";
    algo: "bake1";
    resolution: number;
    padding: number;
    aoRays: number;
    camAz: number;
    camEl: number;
  };
  atlas: {
    size: number;
    cells: number;
    cellSize: number;
    parts: number;
    coveredTexels: number;
    coverageRatio: number;
  };
  timing: { aoMs: number; unwrapMs: number; rasterMs: number; dilateMs: number; totalMs: number };
}

export interface BakeResult {
  parts: BakedPart[];
  /** Atlas RGB (sRGB-encoded, 3 byte/texel, baris atas dulu). */
  atlas: { rgb: Uint8Array; w: number; h: number };
  report: BakeReport;
}

// ---- util V3 lokal ----

interface V3 {
  x: number;
  y: number;
  z: number;
}

function dot(a: V3, b: V3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: V3, b: V3): V3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

function norm3(a: V3): V3 {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}

// ---- hash deterministik FNV-1a (spec 12.3 invalidation) ----

function fnv1a(bytes: Iterable<number>): string {
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function bytesOf(f: Float32Array | Uint32Array): number[] {
  return Array.from(new Uint8Array(f.buffer, f.byteOffset, f.byteLength));
}

function charBytes(s: string): number[] {
  return Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);
}

// ---- pola ray AO deterministik (tabel tetap, tanpa RNG) ----

/** Arah ray AO di frame tangent normal n. K ring elevasi merata
 *  (el_k = 90*(2k+1)/(2K)), 8 azimuth per ring, offset ring ganjil
 *  π/8 — coverage hemisphere deterministik tanpa random. */
function aoRayDirs(n: V3, rays: number): V3[] {
  const K = Math.max(1, Math.round(rays / 8));
  const ref: V3 = Math.abs(n.y) > 0.98 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  const t1 = norm3(cross(n, ref));
  const t2 = cross(n, t1);
  const out: V3[] = [];
  for (let k = 0; k < K; k++) {
    const el = ((90 * (2 * k + 1)) / (2 * K) * Math.PI) / 180;
    const azOff = k % 2 === 1 ? Math.PI / 8 : 0;
    for (let j = 0; j < 8; j++) {
      const az = (j * 2 * Math.PI) / 8 + azOff;
      out.push({
        x: Math.cos(el) * (t1.x * Math.cos(az) + t2.x * Math.sin(az)) + Math.sin(el) * n.x,
        y: Math.cos(el) * (t1.y * Math.cos(az) + t2.y * Math.sin(az)) + Math.sin(el) * n.y,
        z: Math.cos(el) * (t1.z * Math.cos(az) + t2.z * Math.sin(az)) + Math.sin(el) * n.z,
      });
    }
  }
  return out;
}

/** Triangles part utk raycast: flat array + bbox utk culling. */
interface CastMesh {
  positions: Float32Array;
  indices: Uint32Array;
  min: [number, number, number];
  max: [number, number, number];
}

function castMeshOf(part: PartResult): CastMesh {
  return {
    positions: part.positions,
    indices: part.indices,
    min: [part.bboxMin[0], part.bboxMin[1], part.bboxMin[2]],
    max: [part.bboxMax[0], part.bboxMax[1], part.bboxMax[2]],
  };
}

/** Ray-AABB slab test: apakah ray origin->dir (max t = maxT)
 *  menyentuh kotak. Origin di dalam kotak = true. */
function rayHitsBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  box: CastMesh,
  maxT: number,
): boolean {
  let tmin = 0;
  let tmax = maxT;
  for (let k = 0; k < 3; k++) {
    const o = k === 0 ? ox : k === 1 ? oy : oz;
    const d = k === 0 ? dx : k === 1 ? dy : dz;
    const lo = box.min[k] ?? 0;
    const hi = box.max[k] ?? 0;
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return false;
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return true;
}

/** Moller-Trumbore dua sisi: return t hit atau -1. */
function rayTriT(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  p: Float32Array,
  i0: number,
  i1: number,
  i2: number,
  maxT: number,
): number {
  const ax = p[i0 * 3] ?? 0;
  const ay = p[i0 * 3 + 1] ?? 0;
  const az = p[i0 * 3 + 2] ?? 0;
  const e1x = (p[i1 * 3] ?? 0) - ax;
  const e1y = (p[i1 * 3 + 1] ?? 0) - ay;
  const e1z = (p[i1 * 3 + 2] ?? 0) - az;
  const e2x = (p[i2 * 3] ?? 0) - ax;
  const e2y = (p[i2 * 3 + 1] ?? 0) - ay;
  const e2z = (p[i2 * 3 + 2] ?? 0) - az;
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-11) return -1;
  const inv = 1 / det;
  const tx = ox - ax;
  const ty = oy - ay;
  const tz = oz - az;
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  if (t <= 1e-4 || t > maxT) return -1;
  return t;
}

/** Occlusion raycast satu titik: berapa fraction ray terblokir. */
function occlusionAt(
  p: V3,
  n: V3,
  castMeshes: CastMesh[],
  aoDist: number,
  rays: V3[],
  intensity: number,
): number {
  const ox = p.x + n.x * 0.002;
  const oy = p.y + n.y * 0.002;
  const oz = p.z + n.z * 0.002;
  let hits = 0;
  for (const d of rays) {
    let blocked = false;
    for (const cm of castMeshes) {
      if (!rayHitsBox(ox, oy, oz, d.x, d.y, d.z, cm, aoDist)) continue;
      const idx = cm.indices;
      for (let t = 0; t + 2 < idx.length && !blocked; t += 3) {
        if (
          rayTriT(
            ox,
            oy,
            oz,
            d.x,
            d.y,
            d.z,
            cm.positions,
            idx[t] ?? 0,
            idx[t + 1] ?? 0,
            idx[t + 2] ?? 0,
            aoDist,
          ) > 0
        ) {
          blocked = true;
        }
      }
      if (blocked) break;
    }
    if (blocked) hits++;
  }
  return Math.max(0, 1 - (intensity * hits) / rays.length);
}

// ---- unwrap: plane + proyeksi UV per segitiga (dipakai 2 fase) ----

/** Plane 0..5 dari normal muka segitiga (axis dominan, tie = indeks
 *  rendah; plane = axis*2 + (positif ? 0 : 1)). Posisi flat array
 *  3 float/vertex — dipakai mesh shading maupun mesh bake. */
function planeOfTri(pos: Float32Array, i0: number, i1: number, i2: number): number {
  const ax = pos[i0 * 3] ?? 0;
  const ay = pos[i0 * 3 + 1] ?? 0;
  const az = pos[i0 * 3 + 2] ?? 0;
  const e1x = (pos[i1 * 3] ?? 0) - ax;
  const e1y = (pos[i1 * 3 + 1] ?? 0) - ay;
  const e1z = (pos[i1 * 3 + 2] ?? 0) - az;
  const e2x = (pos[i2 * 3] ?? 0) - ax;
  const e2y = (pos[i2 * 3 + 1] ?? 0) - ay;
  const e2z = (pos[i2 * 3 + 2] ?? 0) - az;
  const fn = [
    e1y * e2z - e1z * e2y,
    e1z * e2x - e1x * e2z,
    e1x * e2y - e1y * e2x,
  ];
  let axis = 0;
  if (Math.abs(fn[1]!) > Math.abs(fn[axis]!)) axis = 1;
  if (Math.abs(fn[2]!) > Math.abs(fn[axis]!)) axis = 2;
  return axis * 2 + (fn[axis]! >= 0 ? 0 : 1);
}

/** UV 0..1 titik pada plane (uAxis/vAxis relatif axis plane),
 *  dinormalisasi bbox part (degenerate sumbu = 0.5). */
function projectUv(
  p: V3,
  plane: number,
  bboxMin: [number, number, number],
  ext: [number, number, number],
): { u: number; v: number } {
  const axis = plane >> 1;
  const uAxis = (axis + 1) % 3;
  const vAxis = (axis + 2) % 3;
  const uv = (val: number, min: number, e: number): number =>
    e > 1e-9 ? Math.max(0, Math.min(1, (val - min) / e)) : 0.5;
  const c: [number, number, number] = [p.x, p.y, p.z];
  return {
    u: uv(c[uAxis] ?? 0, bboxMin[uAxis] ?? 0, ext[uAxis] ?? 1),
    v: uv(c[vAxis] ?? 0, bboxMin[vAxis] ?? 0, ext[vAxis] ?? 1),
  };
}

// ---- grid AO per region plane (bucket 32x32 rata-rata) ----

const AO_GRID = 32;

/** Grid AO per part: plane -> sum/count per bucket region-UV. */
interface AoGrid {
  sums: Float64Array[];
  counts: Float32Array[];
}

function newAoGrid(): AoGrid {
  return { sums: [], counts: [] };
}

function gridAdd(grid: AoGrid, plane: number, u: number, v: number, ao: number): void {
  if (grid.sums[plane] === undefined) {
    grid.sums[plane] = new Float64Array(AO_GRID * AO_GRID);
    grid.counts[plane] = new Float32Array(AO_GRID * AO_GRID);
  }
  const bx = Math.min(AO_GRID - 1, Math.max(0, Math.floor(u * AO_GRID)));
  const by = Math.min(AO_GRID - 1, Math.max(0, Math.floor(v * AO_GRID)));
  const i = by * AO_GRID + bx;
  grid.sums[plane]![i]! += ao;
  grid.counts[plane]![i]! += 1;
}

/** Rata-rata AO bucket 3x3 di sekitar UV (fallback radius 5). */
function gridSample(grid: AoGrid, plane: number, u: number, v: number): number {
  const sums = grid.sums[plane];
  const counts = grid.counts[plane];
  if (!sums || !counts) return 1;
  const bx = Math.min(AO_GRID - 1, Math.max(0, Math.floor(u * AO_GRID)));
  const by = Math.min(AO_GRID - 1, Math.max(0, Math.floor(v * AO_GRID)));
  for (const r of [1, 2]) {
    let sum = 0;
    let n = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const gx = bx + dx;
        const gy = by + dy;
        if (gx < 0 || gy < 0 || gx >= AO_GRID || gy >= AO_GRID) continue;
        const c = counts[gy * AO_GRID + gx] ?? 0;
        if (c > 0) {
          sum += sums[gy * AO_GRID + gx]!;
          n += c;
        }
      }
    }
    if (n > 0) return sum / n;
  }
  return 1;
}

// ---- bake utama ----

/** Bake stylized deterministik. Tidak mengubah part input (mesh sumber
 *  tetap kanonik — spec 12.1: bake TERPISAH dari material sumber). */
export function bakeScene(parts: PartResult[], opts: BakeOpts = {}): BakeResult {
  const t0 = performance.now();
  const camAz = opts.camAz ?? 35;
  const camEl = opts.camEl ?? 18;
  const res = Math.max(64, Math.min(4096, opts.resolution ?? 512));
  const padding = Math.max(0, Math.min(8, opts.padding ?? 2));
  const aoRays = [8, 16, 24, 32].find((r) => r >= (opts.aoRays ?? 24)) ?? 32;
  const aoIntensity = Math.max(0, Math.min(1, opts.aoIntensity ?? 1));

  // part yang DIBAKE: opaque saja (alpha < 1 dilewati — sama dengan
  // PNG D212; catat di skill). shadowOnly tak terlihat → dilewati.
  const bakedParts = parts.filter((p) => p.mat.alpha >= 1 && !p.mat.shadowOnly);
  // caster: alpha >= 1 (shadowOnly tetap caster, sama dgn kernel).
  const castParts = parts.filter((p) => p.mat.alpha >= 1);

  const emptyReport = (): BakeReport => ({
    mode: "stylized",
    contributions: {
      albedo: true,
      directDiffuse: true,
      specular: false,
      ambient: true,
      ao: true,
      shadow: true,
      emissive: true,
      indirect: "hemisphere-approx",
    },
    invalidation: {
      geometry: "empty",
      materials: "empty",
      lights: "empty",
      pose: "rest",
      algo: "bake1",
      resolution: res,
      padding,
      aoRays,
      camAz,
      camEl,
    },
    atlas: { size: 0, cells: 0, cellSize: 0, parts: 0, coveredTexels: 0, coverageRatio: 0 },
    timing: { aoMs: 0, unwrapMs: 0, rasterMs: 0, dilateMs: 0, totalMs: performance.now() - t0 },
  });

  if (bakedParts.length === 0) {
    return { parts: [], atlas: { rgb: new Uint8Array(0), w: 0, h: 0 }, report: emptyReport() };
  }

  // scene bounds (mirror konvensi kernel: bbox global + radius)
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    for (let k = 0; k < 3; k++) {
      mn[k] = Math.min(mn[k] ?? 0, p.bboxMin[k] ?? 0);
      mx[k] = Math.max(mx[k] ?? 0, p.bboxMax[k] ?? 0);
    }
  }
  const center: V3 = { x: (mn[0]! + mx[0]!) / 2, y: (mn[1]! + mx[1]!) / 2, z: (mn[2]! + mx[2]!) / 2 };
  let radius = 0.001;
  for (const p of parts) {
    for (let a = 0; a < 8; a++) {
      const x = a & 1 ? p.bboxMax[0] : p.bboxMin[0];
      const y = a & 2 ? p.bboxMax[1] : p.bboxMin[1];
      const z = a & 4 ? p.bboxMax[2] : p.bboxMin[2];
      radius = Math.max(radius, Math.hypot(x - center.x, y - center.y, z - center.z));
    }
  }

  const L = resolveLights(opts.lights ?? [], camAz, camEl);
  const sm: ShadowMap = buildShadowMap(castParts, L, center, radius, 512);

  // ---- AO: raycast di titik sampel (vertex + interior proporsional) ----
  const tAo = performance.now();
  const castMeshes = castParts.map(castMeshOf);
  const aoDist = radius * 0.35; // oklusi lokal (skala kernel SSAO)
  const grids: AoGrid[] = [];
  const vertexAo: Float32Array[] = [];
  for (const part of bakedParts) {
    const mesh = buildShadingMesh(part.positions, part.indices, 40);
    const ext: [number, number, number] = [
      part.bboxMax[0] - part.bboxMin[0],
      part.bboxMax[1] - part.bboxMin[1],
      part.bboxMax[2] - part.bboxMin[2],
    ];
    const diag = Math.hypot(ext[0] ?? 1, ext[1] ?? 1, ext[2] ?? 1);
    const spacing = Math.max(1e-4, diag / AO_GRID); // 1 sampel per spacing^2
    const grid = newAoGrid();
    const vAo = new Float32Array(mesh.pos.length / 3);
    // vertex: pos + normal + plane dari segitiga pertama vertex itu
    // (plane di grid = proyeksi resmi unwrap tiap segitiga; vertex
    // bisa masuk beberapa plane — duplikasi grid tidak masalah,
    // gridSample per plane tetap konsisten).
    for (let i = 0; i < mesh.pos.length / 3; i++) {
      const p: V3 = { x: mesh.pos[i * 3] ?? 0, y: mesh.pos[i * 3 + 1] ?? 0, z: mesh.pos[i * 3 + 2] ?? 0 };
      const n: V3 = { x: mesh.nrm[i * 3] ?? 0, y: mesh.nrm[i * 3 + 1] ?? 0, z: mesh.nrm[i * 3 + 2] ?? 0 };
      const rays = aoRayDirs(n, aoRays);
      const ao = occlusionAt(p, n, castMeshes, aoDist, rays, aoIntensity);
      vAo[i] = ao;
    }
    // interior tiap segitiga: count = ceil(area / spacing^2), cap 256;
    // lattice barycentric deterministik (k = ceil(sqrt(count))).
    for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
      const i0 = mesh.idx[t] ?? 0;
      const i1 = mesh.idx[t + 1] ?? 0;
      const i2 = mesh.idx[t + 2] ?? 0;
      const p0: V3 = { x: mesh.pos[i0 * 3] ?? 0, y: mesh.pos[i0 * 3 + 1] ?? 0, z: mesh.pos[i0 * 3 + 2] ?? 0 };
      const p1: V3 = { x: mesh.pos[i1 * 3] ?? 0, y: mesh.pos[i1 * 3 + 1] ?? 0, z: mesh.pos[i1 * 3 + 2] ?? 0 };
      const p2: V3 = { x: mesh.pos[i2 * 3] ?? 0, y: mesh.pos[i2 * 3 + 1] ?? 0, z: mesh.pos[i2 * 3 + 2] ?? 0 };
      const e1: V3 = { x: p1.x - p0.x, y: p1.y - p0.y, z: p1.z - p0.z };
      const e2: V3 = { x: p2.x - p0.x, y: p2.y - p0.y, z: p2.z - p0.z };
      const cr = cross(e1, e2);
      const area = Math.hypot(cr.x, cr.y, cr.z) / 2;
      const plane = planeOfTri(mesh.pos, i0, i1, i2);
      // tambahkan corner vertex (AO sudah dihitung) ke grid plane segitiga
      for (const vi of [i0, i1, i2]) {
        const pv: V3 = { x: mesh.pos[vi * 3] ?? 0, y: mesh.pos[vi * 3 + 1] ?? 0, z: mesh.pos[vi * 3 + 2] ?? 0 };
        const { u, v } = projectUv(pv, plane, part.bboxMin, ext);
        gridAdd(grid, plane, u, v, vAo[vi] ?? 1);
      }
      const count = Math.min(256, Math.ceil(area / (spacing * spacing)));
      if (count <= 0) continue;
      const k = Math.ceil(Math.sqrt(count));
      const nrmV: V3 = norm3(cr); // flat utk sampel interior
      const rays = aoRayDirs(nrmV, aoRays);
      for (let a = 0; a <= k; a++) {
        for (let b = 0; b <= k - a; b++) {
          if (a === 0 && b === 0) continue; // = vertex p0
          if (a + b === k) continue; // tepi = vertex p1/p2
          const w0 = a / k;
          const w1 = b / k;
          const w2 = 1 - w0 - w1;
          const p: V3 = {
            x: p0.x * w0 + p1.x * w1 + p2.x * w2,
            y: p0.y * w0 + p1.y * w1 + p2.y * w2,
            z: p0.z * w0 + p1.z * w1 + p2.z * w2,
          };
          const ao = occlusionAt(p, nrmV, castMeshes, aoDist, rays, aoIntensity);
          const { u, v } = projectUv(p, plane, part.bboxMin, ext);
          gridAdd(grid, plane, u, v, ao);
        }
      }
    }
    grids.push(grid);
    vertexAo.push(vAo);
  }
  const aoMs = performance.now() - tAo;

  // ---- unwrap: grid atlas GxG cell; tiap cell 3x2 region plane ----
  const tUnwrap = performance.now();
  const G = Math.ceil(Math.sqrt(bakedParts.length));
  const cell = Math.floor(res / G);
  const rw = Math.floor(cell / 3);
  const rh = Math.floor(cell / 2);
  const outParts: BakedPart[] = bakedParts.map((part, pi) => {
    const mesh = buildShadingMesh(part.positions, part.indices, 40, part.uvs);
    const vAo = vertexAo[pi]!;
    const cx = (pi % G) * cell;
    const cy = Math.floor(pi / G) * cell;
    const ext: [number, number, number] = [
      part.bboxMax[0] - part.bboxMin[0],
      part.bboxMax[1] - part.bboxMin[1],
      part.bboxMax[2] - part.bboxMin[2],
    ];
    const posArr: number[] = [];
    const nrmArr: number[] = [];
    const uvArr: number[] = [];
    const srcUvArr: number[] = [];
    const aoArr: number[] = [];
    const idxArr: number[] = [];
    const vertMap = new Map<number, number>();
    for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
      const i0 = mesh.idx[t] ?? 0;
      const i1 = mesh.idx[t + 1] ?? 0;
      const i2 = mesh.idx[t + 2] ?? 0;
      const plane = planeOfTri(mesh.pos, i0, i1, i2);
      const rx = plane % 3;
      const ry = Math.floor(plane / 3);
      const x0 = cx + rx * rw;
      const y0 = cy + ry * rh;
      const newIdx: number[] = [];
      for (const vi of [i0, i1, i2]) {
        const key = vi * 6 + plane;
        let oi = vertMap.get(key);
        if (oi === undefined) {
          oi = posArr.length / 3;
          vertMap.set(key, oi);
          posArr.push(mesh.pos[vi * 3] ?? 0, mesh.pos[vi * 3 + 1] ?? 0, mesh.pos[vi * 3 + 2] ?? 0);
          nrmArr.push(mesh.nrm[vi * 3] ?? 0, mesh.nrm[vi * 3 + 1] ?? 0, mesh.nrm[vi * 3 + 2] ?? 0);
          aoArr.push(vAo[vi] ?? 1);
          const pv: V3 = { x: mesh.pos[vi * 3] ?? 0, y: mesh.pos[vi * 3 + 1] ?? 0, z: mesh.pos[vi * 3 + 2] ?? 0 };
          const { u, v } = projectUv(pv, plane, part.bboxMin, ext);
          // D222: UV kanonik part (mesh.uv sejajar vertex shading mesh).
          srcUvArr.push(mesh.uv?.[vi * 2] ?? 0, mesh.uv?.[vi * 2 + 1] ?? 0);
          // half-texel inset: vertex tepi bbox tidak menempel batas
          // region (anti-bleed antar region meski sampler REPEAT).
          const px = x0 + u * (rw - 1) + 0.5;
          const py = y0 + (1 - v) * (rh - 1) + 0.5;
          uvArr.push(px / res, py / res);
        }
        newIdx.push(oi);
      }
      idxArr.push(newIdx[0]!, newIdx[1]!, newIdx[2]!);
    }
    return {
      name: part.name,
      parent: part.parent,
      positions: new Float32Array(posArr),
      normals: new Float32Array(nrmArr),
      uvs: new Float32Array(uvArr),
      srcUvs: new Float32Array(srcUvArr),
      indices: new Uint32Array(idxArr),
      ao: new Float32Array(aoArr),
    };
  });
  const unwrapMs = performance.now() - tUnwrap;

  // ---- raster texel: lighting kernel (diffuse + ambient x AO) ----
  const tRaster = performance.now();
  const w = res;
  const h = res;
  const rgb = new Uint8Array(w * h * 3);
  const covered = new Uint8Array(w * h);
  bakedParts.forEach((part, pi) => {
    const bp = outParts[pi]!;
    const grid = grids[pi]!;
    const alb = part.mat.color;
    const metal = part.mat.metal;
    const emis = part.mat.emissive;
    for (let t = 0; t + 2 < bp.indices.length; t += 3) {
      const a = bp.indices[t] ?? 0;
      const b = bp.indices[t + 1] ?? 0;
      const c = bp.indices[t + 2] ?? 0;
      const u0 = bp.uvs[a * 2]! * w;
      const v0 = bp.uvs[a * 2 + 1]! * h;
      const u1 = bp.uvs[b * 2]! * w;
      const v1 = bp.uvs[b * 2 + 1]! * h;
      const u2 = bp.uvs[c * 2]! * w;
      const v2 = bp.uvs[c * 2 + 1]! * h;
      const xMin = Math.max(0, Math.floor(Math.min(u0, u1, u2)));
      const xMax = Math.min(w - 1, Math.ceil(Math.max(u0, u1, u2)));
      const yMin = Math.max(0, Math.floor(Math.min(v0, v1, v2)));
      const yMax = Math.min(h - 1, Math.ceil(Math.max(v0, v1, v2)));
      const area = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
      if (Math.abs(area) < 1e-9) continue;
      const inv = 1 / area;
      // plane triangle utk lookup AO grid (region UV 0..1).
      const plane = planeOfTri(bp.positions, a, b, c);
      for (let y = yMin; y <= yMax; y++) {
        for (let x = xMin; x <= xMax; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          // barycentric benar: wa = bobot vertex a (P0), wb = b, wc = c
          // (orientasi area dibagi inv — valid dua winding).
          const wa = ((u2 - u1) * (py - v1) - (v2 - v1) * (px - u1)) * inv;
          const wb = ((u0 - u2) * (py - v2) - (v0 - v2) * (px - u2)) * inv;
          const wc = ((u1 - u0) * (py - v0) - (v1 - v0) * (px - u0)) * inv;
          // w>=0 dua winding (mirror shadow-map): edge bersama boleh
          // tertulis dua kali (nilai sama); gap tepat dicegah dilasi.
          if (wa < 0 || wb < 0 || wc < 0) continue;
          const px3 = bp.positions[a * 3]! * wa + bp.positions[b * 3]! * wb + bp.positions[c * 3]! * wc;
          const py3 =
            bp.positions[a * 3 + 1]! * wa + bp.positions[b * 3 + 1]! * wb + bp.positions[c * 3 + 1]! * wc;
          const pz3 =
            bp.positions[a * 3 + 2]! * wa + bp.positions[b * 3 + 2]! * wb + bp.positions[c * 3 + 2]! * wc;
          let nx = bp.normals[a * 3]! * wa + bp.normals[b * 3]! * wb + bp.normals[c * 3]! * wc;
          let ny =
            bp.normals[a * 3 + 1]! * wa + bp.normals[b * 3 + 1]! * wb + bp.normals[c * 3 + 1]! * wc;
          let nz =
            bp.normals[a * 3 + 2]! * wa + bp.normals[b * 3 + 2]! * wb + bp.normals[c * 3 + 2]! * wc;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl;
          ny /= nl;
          nz /= nl;
          // AO: region UV dari texel (dari posisi world + plane).
          const uvT = projectUv({ x: px3, y: py3, z: pz3 }, plane, part.bboxMin, [
            part.bboxMax[0] - part.bboxMin[0],
            part.bboxMax[1] - part.bboxMin[1],
            part.bboxMax[2] - part.bboxMin[2],
          ]);
          const aoI = gridSample(grid, plane, uvT.u, uvT.v);
          // D222: albedo ter-texture — pattern dievaluasi di UV kanonik
          // texel (barycentric atas srcUvs = UV asli part, bukan atlas).
          let al0 = alb[0];
          let al1 = alb[1];
          let al2 = alb[2];
          if (part.tex) {
            const su =
              bp.srcUvs[a * 2]! * wa + bp.srcUvs[b * 2]! * wb + bp.srcUvs[c * 2]! * wc;
            const sv =
              bp.srcUvs[a * 2 + 1]! * wa +
              bp.srcUvs[b * 2 + 1]! * wb +
              bp.srcUvs[c * 2 + 1]! * wc;
            const ta = sampleTexAlbedo(part.tex, alb, su, sv);
            al0 = ta[0];
            al1 = ta[1];
            al2 = ta[2];
          }
          // ---- formula kernel (raster.ts pass 2), tanpa spekular ----
          let r = emis[0];
          let g = emis[1];
          let b2 = emis[2];
          const pos: V3 = { x: px3, y: py3, z: pz3 };
          const nrm: V3 = { x: nx, y: ny, z: nz };
          for (const dl of [L.key, L.fill, L.rim]) {
            const ndl = Math.max(0, dot(nrm, dl.dir));
            if (ndl <= 0) continue;
            const shadowMul = dl === L.key ? shadowFactor(sm, pos, nrm, center, radius) : 1;
            r += ndl * dl.i * shadowMul * al0 * (1 - metal) * dl.col.r;
            g += ndl * dl.i * shadowMul * al1 * (1 - metal) * dl.col.g;
            b2 += ndl * dl.i * shadowMul * al2 * (1 - metal) * dl.col.b;
          }
          const hemi = (ny + 1) / 2;
          r += (L.ambient.top.r * hemi + L.ambient.bottom.r * (1 - hemi)) * al0 * aoI;
          g += (L.ambient.top.g * hemi + L.ambient.bottom.g * (1 - hemi)) * al1 * aoI;
          b2 += (L.ambient.top.b * hemi + L.ambient.bottom.b * (1 - hemi)) * al2 * aoI;
          const i = y * w + x;
          rgb[i * 3] = toByte(softClip(r));
          rgb[i * 3 + 1] = toByte(softClip(g));
          rgb[i * 3 + 2] = toByte(softClip(b2));
          covered[i] = 1;
        }
      }
    }
  });
  const rasterMs = performance.now() - tRaster;

  // ---- dilasi padding (anti seam saat bilinear sampling) ----
  const tDil = performance.now();
  for (let it = 0; it < padding; it++) {
    const grow: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (covered[i]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        if (x > 0 && covered[i - 1]) {
          r += rgb[(i - 1) * 3]!;
          g += rgb[(i - 1) * 3 + 1]!;
          b += rgb[(i - 1) * 3 + 2]!;
          n++;
        }
        if (x < w - 1 && covered[i + 1]) {
          r += rgb[(i + 1) * 3]!;
          g += rgb[(i + 1) * 3 + 1]!;
          b += rgb[(i + 1) * 3 + 2]!;
          n++;
        }
        if (y > 0 && covered[i - w]) {
          r += rgb[(i - w) * 3]!;
          g += rgb[(i - w) * 3 + 1]!;
          b += rgb[(i - w) * 3 + 2]!;
          n++;
        }
        if (y < h - 1 && covered[i + w]) {
          r += rgb[(i + w) * 3]!;
          g += rgb[(i + w) * 3 + 1]!;
          b += rgb[(i + w) * 3 + 2]!;
          n++;
        }
        if (n > 0) grow.push(i, Math.round(r / n), Math.round(g / n), Math.round(b / n));
      }
    }
    for (let k = 0; k + 3 < grow.length; k += 4) {
      const i = grow[k]!;
      rgb[i * 3] = grow[k + 1]!;
      rgb[i * 3 + 1] = grow[k + 2]!;
      rgb[i * 3 + 2] = grow[k + 3]!;
      covered[i] = 1;
    }
  }
  const dilateMs = performance.now() - tDil;

  // ---- report + invalidation (spec 12.3) ----
  let coveredTexels = 0;
  for (let i = 0; i < covered.length; i++) coveredTexels += covered[i] ?? 0;
  const geoBytes: number[] = [];
  for (const p of bakedParts) {
    geoBytes.push(...bytesOf(p.positions));
    geoBytes.push(...bytesOf(p.indices));
  }
  const geo = fnv1a(geoBytes);
  const matBytes: number[] = [];
  for (const p of bakedParts) {
    matBytes.push(
      ...charBytes(
        `${p.name}|${p.mat.color}|${p.mat.metal}|${p.mat.rough}|${p.mat.emissive}|${p.mat.alpha}|${p.mat.shadowOnly}`,
      ),
    );
  }
  const mats = fnv1a(matBytes);
  const lts = fnv1a(charBytes(JSON.stringify(opts.lights ?? []) + `|${camAz}|${camEl}`));

  return {
    parts: outParts,
    atlas: { rgb, w, h },
    report: {
      mode: "stylized",
      contributions: {
        albedo: true,
        directDiffuse: true,
        specular: false,
        ambient: true,
        ao: true,
        shadow: true,
        emissive: true,
        indirect: "hemisphere-approx",
      },
      invalidation: {
        geometry: geo,
        materials: mats,
        lights: lts,
        pose: "rest",
        algo: "bake1",
        resolution: res,
        padding,
        aoRays,
        camAz,
        camEl,
      },
      atlas: {
        size: res,
        cells: G,
        cellSize: cell,
        parts: bakedParts.length,
        coveredTexels,
        coverageRatio: coveredTexels / (w * h),
      },
      timing: {
        aoMs,
        unwrapMs,
        rasterMs,
        dilateMs,
        totalMs: performance.now() - t0,
      },
    },
  };
}

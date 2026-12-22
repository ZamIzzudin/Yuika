// @yuika/sculpt, D206: rasterizer software MURNI — arsitektur
// multi-pass hasil konsultasi expert (docs/RENDER-KERNEL.md + ulasan):
//   pass 0  shadow map ortho dari key light (256x256, depth = MAX,
//            PCF 3x3 + normal-offset + bias saat sampling)
//   pass 1  G-buffer: eyeZ + triRef (part/tri/bary) per piksel,
//            near-plane clip Sutherland-Hodgman, backface cull
//   pass 2  shading per piksel: Blinn-Phong, key light dikalikan
//            faktor shadow, ambient dikalikan SSAO (8 sampel tetap),
//            soft-clip > 0.8 LINIER, supersampling opsional (rata-rata
//            linier sebelum gamma), sRGB encode deterministik (dmath).
// Normal: crease-angle 40 deg (muka beda arah > 40 deg TIDAK digabung —
// kubus flat per sisi; bola tetap halus) + weld posisi 5 desimal.
// Determinisme lintas mesin: hanya operasi dasar + sqrt + dmath
// (Math.sin/pow/hypot "implementation-approximated" dilarang di sini).
// Mode: clay (netral abu), debugBackfaces (magenta), samples 1|2.
// Part shadowOnly: dilewati pass warna, ikut pass shadow (plafon
// ruangan tak terlihat tapi meneduhi — ulasan expert bagian 5).
// Aman di-bundle browser (tanpa node:zlib — PNG di-encode render.ts).
import { type PartResult } from "./eval.js";
import { resolveLights, type ResolvedLights } from "./lights.js";
import { parseHexColor, type RenderOpts } from "./model.js";
import { dasin, datan2, dcos, dPowInt, dPowInv2_4, dsin, dtan } from "./dmath.js";

export interface RasterResult {
  rgb: Uint8Array;
  w: number;
  h: number;
}

interface V3 {
  x: number;
  y: number;
  z: number;
}

const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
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

// ---- mesh shading: crease-angle vertex normals (ulasan 2.1) ----

/** Mesh hasil weld posisi + split klaster arah muka: muka yang
 *  normalnya berbeda > creaseDeg TIDAK berbagi vertex — kubus flat
 *  per sisi, bola tetap halus. Urutan iterasi tetap = deterministik. */
interface ShadingMesh {
  pos: Float32Array;
  nrm: Float32Array;
  idx: Uint32Array;
}

function buildShadingMesh(positions: Float32Array, indices: Uint32Array, creaseDeg: number): ShadingMesh {
  const creaseCos = dcos(creaseDeg * DEG);
  const triN: V3[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const ia = indices[t] ?? 0;
    const ib = indices[t + 1] ?? 0;
    const ic = indices[t + 2] ?? 0;
    const va: V3 = { x: positions[ia * 3] ?? 0, y: positions[ia * 3 + 1] ?? 0, z: positions[ia * 3 + 2] ?? 0 };
    const vb: V3 = { x: positions[ib * 3] ?? 0, y: positions[ib * 3 + 1] ?? 0, z: positions[ib * 3 + 2] ?? 0 };
    const vc: V3 = { x: positions[ic * 3] ?? 0, y: positions[ic * 3 + 1] ?? 0, z: positions[ic * 3 + 2] ?? 0 };
    triN.push(norm(cross(sub(vb, va), sub(vc, va))));
  }
  // klaster per posisi (key 5 desimal): representative = akumulasi
  // normal muka (area-weighted via cross tak dinormalisasi? di sini
  // unit — cukup: klaster dipisah sudut, bobot pakai frekuensi).
  const groups = new Map<string, { rep: V3 }[][]>();
  const vertKey = (vi: number): string =>
    `${(positions[vi * 3] ?? 0).toFixed(5)},${(positions[vi * 3 + 1] ?? 0).toFixed(5)},${(positions[vi * 3 + 2] ?? 0).toFixed(5)}`;
  // cornerCluster[t][c] = klaster id di posisi corner itu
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
      const fn = triN[t] ?? { x: 0, y: 1, z: 0 };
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
  // vertex baru per (posisi, klaster)
  const vertMap = new Map<string, number>();
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const vi = indices[t + c] ?? 0;
      const key = vertKey(vi);
      const cl = cornerCluster[t]?.[c] ?? 0;
      const mapKey = `${key}#${cl}`;
      let nv = vertMap.get(mapKey);
      if (nv === undefined) {
        nv = pos.length / 3;
        vertMap.set(mapKey, nv);
        pos.push(positions[vi * 3] ?? 0, positions[vi * 3 + 1] ?? 0, positions[vi * 3 + 2] ?? 0);
        const rep = groups.get(key)?.[cl]?.[0]?.rep ?? { x: 0, y: 1, z: 0 };
        const n = norm(rep);
        nrm.push(n.x, n.y, n.z);
      }
      idx.push(nv);
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint32Array(idx) };
}

// ---- kamera ----

interface Camera {
  eye: V3;
  forward: V3;
  right: V3;
  up: V3;
  f: number;
  near: number;
  camAz: number;
  camEl: number;
}

function buildCamera(opts: RenderOpts, center: V3, radius: number): Camera {
  let eye: V3;
  let fovY: number;
  let camAz: number;
  let camEl: number;
  if (opts.camera) {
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
    fovY = 32 * DEG;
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
    camAz,
    camEl,
  };
}

// ---- pass 0: shadow map ortho dari key light ----

const SHADOW_RES = 256;

interface ShadowMap {
  depth: Float32Array;
  right: V3;
  up: V3;
  ldir: V3;
  extent: number;
  depthR: number;
}

function buildShadowMap(parts: PartResult[], L: ResolvedLights, center: V3, radius: number): ShadowMap {
  const ldir = L.key.dir;
  const worldUp: V3 = { x: 0, y: 1, z: 0 };
  const right = norm(cross(mul(ldir, -1), Math.abs(ldir.y) > 0.98 ? { x: 1, y: 0, z: 0 } : worldUp));
  const up = cross(right, ldir);
  const extent = radius * 1.6;
  const depthR = radius * 1.2;
  const depth = new Float32Array(SHADOW_RES * SHADOW_RES);
  const W = SHADOW_RES;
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
      const x0 = ((exy[0]!.x / extent + 1) / 2) * (W - 1);
      const y0 = ((1 - exy[0]!.y / extent) / 2) * (W - 1);
      const x1 = ((exy[1]!.x / extent + 1) / 2) * (W - 1);
      const y1 = ((1 - exy[1]!.y / extent) / 2) * (W - 1);
      const x2 = ((exy[2]!.x / extent + 1) / 2) * (W - 1);
      const y2 = ((1 - exy[2]!.y / extent) / 2) * (W - 1);
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (area <= 0) continue;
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
          const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area;
          const w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const d = w0 * d0 + w1 * d1 + w2 * d2;
          const i = y * W + x;
          if (d > (depth[i] ?? 0)) depth[i] = d;
        }
      }
    }
  }
  return { depth, right, up, ldir, extent, depthR };
}

/** PCF 3x3 + normal-offset + bias — 1 = terang, 0 = shadow penuh. */
function shadowFactor(sm: ShadowMap, pos: V3, n: V3, center: V3, radius: number): number {
  const p = add(pos, mul(n, radius * 0.004));
  const rel = sub(p, center);
  const u = ((dot(rel, sm.right) / sm.extent + 1) / 2) * (SHADOW_RES - 1);
  const v = ((1 - dot(rel, sm.up) / sm.extent) / 2) * (SHADOW_RES - 1);
  const d = (dot(rel, sm.ldir) + sm.depthR) / (2 * sm.depthR);
  const bias = 0.0022;
  let lit = 0;
  const cx = Math.round(u);
  const cy = Math.round(v);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const sx = Math.min(SHADOW_RES - 1, Math.max(0, cx + dx));
      const sy = Math.min(SHADOW_RES - 1, Math.max(0, cy + dy));
      const stored = sm.depth[sy * SHADOW_RES + sx] ?? 0;
      if (d + bias >= stored) lit++;
    }
  }
  return lit / 9;
}

// ---- SSAO: depth-difference, 8 sampel tetap (ulasan 3.2) ----

const INV_SQRT2 = Math.SQRT2 / 2; // 0.7071067811865476 — eksak via konstanta std
const AO_SAMPLES: [number, number][] = [
  [1, 0], [INV_SQRT2, INV_SQRT2], [0, 1], [-INV_SQRT2, INV_SQRT2],
  [-1, 0], [-INV_SQRT2, -INV_SQRT2], [0, -1], [INV_SQRT2, -INV_SQRT2],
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
): number {
  const z0 = eyeZ[y * w + x] ?? Number.POSITIVE_INFINITY;
  if (!Number.isFinite(z0)) return 1;
  let occ = 0;
  for (let s = 0; s < 8; s++) {
    const [dx, dy] = AO_SAMPLES[s]!;
    const r = (radiusPx * ((s % 4) + 1)) / 4;
    const sx = Math.min(w - 1, Math.max(0, Math.round(x + dx * r)));
    const sy = Math.min(h - 1, Math.max(0, Math.round(y + dy * r)));
    const zs = eyeZ[sy * w + sx] ?? Number.POSITIVE_INFINITY;
    if (!Number.isFinite(zs)) continue;
    const diff = zs - z0; // negatif = sampel lebih dekat kamera
    // penghalang: cukup lebih dekat (bukan noise permukaan sendiri)
    // dan dalam radius penghalang scene-relative.
    if (diff < -0.001 * refZ && -diff < radiusEye * 0.35) occ++;
  }
  return 1 - Math.min(1, (occ / 8) * 0.85);
}

// ---- soft-clip highlight (linier) + sRGB encode deterministik ----

function softClip(x: number): number {
  if (x <= 0.8) return x;
  const t = (x - 0.8) / 0.2;
  return 0.8 + (0.2 * t) / (1 + t);
}

function toByte(x: number): number {
  const v = Math.min(1, Math.max(0, x));
  const enc = v <= 0.0031308 ? v * 12.92 : 1.055 * dPowInv2_4(v) - 0.055;
  return Math.round(Math.min(1, Math.max(0, enc)) * 255);
}

// ---- rasterizer utama ----

/** Rasterisasi seluruh scene → RGB 8-bit (w*h*3, baris atas dulu).
 *  Deterministik lintas mesin JS; sinkron murni. */
export function rasterizeScene(parts: PartResult[], opts: RenderOpts): RasterResult {
  const samples = opts.samples === 2 ? 2 : 1;
  const w = Math.round(opts.w ?? 960);
  const h = Math.round(opts.h ?? 720);
  const SW = w * samples;
  const SH = h * samples;
  const bg = parseHexColor(opts.bg ?? "#f4f6f8");
  const bgc = "error" in bg ? { r: 0.957, g: 0.965, b: 0.973 } : bg;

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
  if (!Number.isFinite(minX)) {
    for (let i = 0; i < w * h; i++) {
      rgb[i * 3] = toByte(bgc.r);
      rgb[i * 3 + 1] = toByte(bgc.g);
      rgb[i * 3 + 2] = toByte(bgc.b);
    }
    return { rgb, w, h };
  }
  const center: V3 = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
  const radius = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2 || 1;

  const cam = buildCamera(opts, center, radius);
  const L = resolveLights(opts.lights ?? [], cam.camAz, cam.camEl);
  const sm = buildShadowMap(parts, L, center, radius);

  // mesh shading per part (cache — dipakai pass 1, debug, pass 2)
  const meshes: (ShadingMesh | undefined)[] = parts.map(
    (p) => buildShadingMesh(p.positions, p.indices, 40),
  );
  const visParts: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i]?.mat.shadowOnly !== true) visParts.push(i);
  }

  // pass 1: G-buffer — eyeZ + triRef (part/tri/bary asli)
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
      type Vt = { sx: number; sy: number; ez: number; w0: number; w1: number };
      const mk = (i: number, w0: number, w1: number): Vt => ({
        sx: px(sx[i] ?? 0),
        sy: py(sy[i] ?? 0),
        ez: ez[i] ?? 0,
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
            w0: a.w0 + tt * (b.w0 - a.w0),
            w1: a.w1 + tt * (b.w1 - a.w1),
          });
        }
      }
      if (out.length < 3) continue;
      for (let f = 1; f + 1 < out.length; f++) {
        const v0 = out[0]!;
        const v1 = out[f]!;
        const v2 = out[f + 1]!;
        const area = (v1.sx - v0.sx) * (v2.sy - v0.sy) - (v2.sx - v0.sx) * (v1.sy - v0.sy);
        if (area <= 0) continue;
        const minXt = Math.max(0, Math.floor(Math.min(v0.sx, v1.sx, v2.sx)));
        const maxXt = Math.min(SW - 1, Math.ceil(Math.max(v0.sx, v1.sx, v2.sx)));
        const minYt = Math.max(0, Math.floor(Math.min(v0.sy, v1.sy, v2.sy)));
        const maxYt = Math.min(SH - 1, Math.ceil(Math.max(v0.sy, v1.sy, v2.sy)));
        if (maxXt < minXt || maxYt < minYt) continue;
        for (let y = minYt; y <= maxYt; y++) {
          for (let x = minXt; x <= maxXt; x++) {
            const w0 = ((v1.sx - x) * (v2.sy - y) - (v2.sx - x) * (v1.sy - y)) / area;
            const w1 = ((v2.sx - x) * (v0.sy - y) - (v0.sx - x) * (v2.sy - y)) / area;
            const w2 = 1 - w0 - w1;
            if (w0 < 0 || w1 < 0 || w2 < 0) continue;
            const z = w0 * v0.ez + w1 * v1.ez + w2 * v2.ez;
            const i = y * SW + x;
            if (z >= (eyeZ[i] ?? Number.POSITIVE_INFINITY)) continue;
            eyeZ[i] = z;
            gPart[i] = pi;
            gTri[i] = t;
            gW0[i] = w0 * v0.w0 + w1 * v1.w0 + w2 * v2.w0;
            gW1[i] = w0 * v0.w1 + w1 * v1.w1 + w2 * v2.w1;
          }
        }
      }
    }
  }

  // debug backfaces: tandai muka terbalik (partIdx -2 → magenta flat)
  if (opts.debugBackfaces) {
    for (const pi of visParts) {
      const mesh = meshes[pi]!;
      const nVerts = mesh.pos.length / 3;
      for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
        const vts: V3[] = [];
        let front = false;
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
        if (area >= 0) {
          front = true;
        }
        if (front) continue;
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
  const clayAlb = 0.5;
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
      const ia = mesh.idx[t * 3] ?? 0;
      const ib = mesh.idx[t * 3 + 1] ?? 0;
      const ic = mesh.idx[t * 3 + 2] ?? 0;
      const w0 = gW0[i] ?? 0;
      const w1 = gW1[i] ?? 0;
      const w2 = 1 - w0 - w1;
      const pos: V3 = {
        x: w0 * (mesh.pos[ia * 3] ?? 0) + w1 * (mesh.pos[ib * 3] ?? 0) + w2 * (mesh.pos[ic * 3] ?? 0),
        y: w0 * (mesh.pos[ia * 3 + 1] ?? 0) + w1 * (mesh.pos[ib * 3 + 1] ?? 0) + w2 * (mesh.pos[ic * 3 + 1] ?? 0),
        z: w0 * (mesh.pos[ia * 3 + 2] ?? 0) + w1 * (mesh.pos[ib * 3 + 2] ?? 0) + w2 * (mesh.pos[ic * 3 + 2] ?? 0),
      };
      const n = norm({
        x: w0 * (mesh.nrm[ia * 3] ?? 0) + w1 * (mesh.nrm[ib * 3] ?? 0) + w2 * (mesh.nrm[ic * 3] ?? 0),
        y: w0 * (mesh.nrm[ia * 3 + 1] ?? 0) + w1 * (mesh.nrm[ib * 3 + 1] ?? 0) + w2 * (mesh.nrm[ic * 3 + 1] ?? 0),
        z: w0 * (mesh.nrm[ia * 3 + 2] ?? 0) + w1 * (mesh.nrm[ib * 3 + 2] ?? 0) + w2 * (mesh.nrm[ic * 3 + 2] ?? 0),
      });
      const viewDir = norm(sub(cam.eye, pos));
      const mat = part.mat;
      const alb: [number, number, number] = opts.clay
        ? [clayAlb, clayAlb, clayAlb]
        : [mat.color[0], mat.color[1], mat.color[2]];
      const metal = opts.clay ? 0 : mat.metal;
      const rough = opts.clay ? 0.6 : mat.rough;
      let r = opts.clay ? 0 : mat.emissive[0];
      let g = opts.clay ? 0 : mat.emissive[1];
      let b = opts.clay ? 0 : mat.emissive[2];
      const refZ = eyeZ[i] ?? 1;
      const radiusPx = Math.min(64, Math.max(4, (radius * cam.f * (SH - 1)) / (2 * refZ)));
      const ao = aoFactor(eyeZ, SW, SH, x, y, refZ, radiusPx, radius);
      const sh = shadowFactor(sm, pos, n, center, radius);
      const lights: [V3, { r: number; g: number; b: number }, number, boolean][] = [
        [L.key.dir, L.key.col, L.key.i, true],
        [L.fill.dir, L.fill.col, L.fill.i, false],
        [L.rim.dir, L.rim.col, L.rim.i, false],
      ];
      for (const [ld, lc, li, isKey] of lights) {
        const ndl = Math.max(0, dot(n, ld));
        const hvec = norm(add(ld, viewDir));
        const shininess = Math.max(4, Math.round(2 / (rough * rough + 1e-4) - 2));
        const specPow = dPowInt(Math.max(0, dot(n, hvec)), shininess);
        const spec: [number, number, number] = metal > 0.5 ? [alb[0], alb[1], alb[2]] : [1, 1, 1];
        const ks = 0.06 + metal * 0.7;
        const shadowMul = isKey ? sh : 1;
        r += ndl * li * shadowMul * (alb[0] * (1 - metal) * lc.r + specPow * ks * spec[0]);
        g += ndl * li * shadowMul * (alb[1] * (1 - metal) * lc.g + specPow * ks * spec[1]);
        b += ndl * li * shadowMul * (alb[2] * (1 - metal) * lc.b + specPow * ks * spec[2]);
      }
      const hemi = (n.y + 1) / 2;
      r += (L.ambient.top.r * hemi + L.ambient.bottom.r * (1 - hemi)) * alb[0] * ao;
      g += (L.ambient.top.g * hemi + L.ambient.bottom.g * (1 - hemi)) * alb[1] * ao;
      b += (L.ambient.top.b * hemi + L.ambient.bottom.b * (1 - hemi)) * alb[2] * ao;
      lin[i * 3] = r;
      lin[i * 3 + 1] = g;
      lin[i * 3 + 2] = b;
    }
  }

  // downsample (rata-rata LINIER sebelum gamma) + soft-clip + encode;
  // background TANPA soft-clip (warna yang di-author, bukan highlight).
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
      rgb[o] = toByte(softClip(r * inv));
      rgb[o + 1] = toByte(softClip(g * inv));
      rgb[o + 2] = toByte(softClip(b * inv));
    }
  }

  return { rgb, w, h };
}

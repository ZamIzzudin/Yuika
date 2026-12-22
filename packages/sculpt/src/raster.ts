// @yuika/sculpt, D204: rasterizer software MURNI (tanpa encode PNG —
// modul ini aman di-bundle browser; writePng/node:zlib hidup di
// render.ts). Dikeluarkan dari render.ts supaya jalur web D174 bisa
// memakai raster yang SAMA dengan render node: "export view = render
// beneran" — cahaya/bayangan dihitung ulang rasterizer dari geometri +
// material GLB, bukan screenshot kanvas WebGL.
// Kamera: default az/el + auto-framing (D173); D204 menambah opts.camera
// { eye, target, fovYDeg } — sudut pandang user (orbit maupun drone) di-
// teruskan verbatim, framing ikut viewport, lighting tetap dire-resolve
// relatif kamera (D182).
import { type PartResult } from "./eval.js";
import { resolveLights } from "./lights.js";
import { parseHexColor, type RenderOpts } from "./model.js";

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
const norm = (a: V3): V3 => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

function dirFromAzEl(azDeg: number, elDeg: number): V3 {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  return { x: Math.cos(el) * Math.sin(az), y: Math.sin(el), z: Math.cos(el) * Math.cos(az) };
}

/** az/el (derajat) dari arah pandang — untuk resolveLights relatif kamera. */
function azElFromDir(d: V3): { az: number; el: number } {
  const n = norm(d);
  const el = (Math.asin(Math.max(-1, Math.min(1, n.y))) * 180) / Math.PI;
  const az = (Math.atan2(n.x, n.z) * 180) / Math.PI;
  return { az, el };
}

/** Smooth vertex normals: akumulasi area-weighted, merge vertex by posisi. */
function vertexNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  const mergeMap = new Map<string, number[]>();
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const key = `${(positions[i] ?? 0).toFixed(5)},${(positions[i + 1] ?? 0).toFixed(5)},${(positions[i + 2] ?? 0).toFixed(5)}`;
    const list = mergeMap.get(key);
    if (list) list.push(i / 3);
    else mergeMap.set(key, [i / 3]);
  }
  const acc = new Float32Array((positions.length / 3) * 3);
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const ia = indices[t] ?? 0;
    const ib = indices[t + 1] ?? 0;
    const ic = indices[t + 2] ?? 0;
    const va: V3 = { x: positions[ia * 3] ?? 0, y: positions[ia * 3 + 1] ?? 0, z: positions[ia * 3 + 2] ?? 0 };
    const vb: V3 = { x: positions[ib * 3] ?? 0, y: positions[ib * 3 + 1] ?? 0, z: positions[ib * 3 + 2] ?? 0 };
    const vc: V3 = { x: positions[ic * 3] ?? 0, y: positions[ic * 3 + 1] ?? 0, z: positions[ic * 3 + 2] ?? 0 };
    const n = cross(sub(vb, va), sub(vc, va));
    for (const vi of [ia, ib, ic]) {
      acc[vi * 3] = (acc[vi * 3] ?? 0) + n.x;
      acc[vi * 3 + 1] = (acc[vi * 3 + 1] ?? 0) + n.y;
      acc[vi * 3 + 2] = (acc[vi * 3 + 2] ?? 0) + n.z;
    }
  }
  // rata antar vertex yang merge
  const averaged = new Float32Array((positions.length / 3) * 3);
  for (const list of mergeMap.values()) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const vi of list) {
      sx += acc[vi * 3] ?? 0;
      sy += acc[vi * 3 + 1] ?? 0;
      sz += acc[vi * 3 + 2] ?? 0;
    }
    const n = norm({ x: sx, y: sy, z: sz });
    for (const vi of list) {
      averaged[vi * 3] = n.x;
      averaged[vi * 3 + 1] = n.y;
      averaged[vi * 3 + 2] = n.z;
    }
  }
  normals.set(averaged);
  return normals;
}

/** Rasterisasi seluruh scene → RGB 8-bit (w*h*3, baris atas dulu).
 *  Deterministik; sinkron murni. */
export function rasterizeScene(parts: PartResult[], opts: RenderOpts): RasterResult {
  const w = Math.round(opts.w ?? 960);
  const h = Math.round(opts.h ?? 720);
  const bg = parseHexColor(opts.bg ?? "#f4f6f8");
  const bgc = "error" in bg ? { r: 0.957, g: 0.965, b: 0.973 } : bg;
  const rgb = new Uint8Array(w * h * 3);
  const toByte = (c: number): number => {
    const v = Math.min(1, Math.max(0, c));
    return Math.round(v ** (1 / 2.2) * 255);
  };
  for (let i = 0; i < w * h; i++) {
    rgb[i * 3] = toByte(bgc.r);
    rgb[i * 3 + 1] = toByte(bgc.g);
    rgb[i * 3 + 2] = toByte(bgc.b);
  }

  // scene bounds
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
  if (!Number.isFinite(minX)) return { rgb, w, h };
  const center: V3 = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
  const radius = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2 || 1;

  // Kamera: D204 — camera eksplisit (eye/target/fovY) menang atas
  // az/el auto-framing; near/far tetap dari bbox supaya clipping aman.
  let eye: V3;
  let fovY: number;
  let camAz: number;
  let camEl: number;
  if (opts.camera) {
    eye = { x: opts.camera.eye[0], y: opts.camera.eye[1], z: opts.camera.eye[2] };
    const target: V3 = {
      x: opts.camera.target[0],
      y: opts.camera.target[1],
      z: opts.camera.target[2],
    };
    // arah pandang = eye → target (panjang vektor tak berarti — basis
    // kamera dinormalisasi; bila user menatap menjauhi scene, scene
    // keluar frame = pilihan user).
    const fwd = norm(sub(target, eye));
    const ae = azElFromDir(fwd);
    camAz = ae.az;
    camEl = ae.el;
    fovY = ((opts.camera.fovYDeg ?? 32) * Math.PI) / 180;
  } else {
    const az = opts.az ?? 35;
    const el = opts.el ?? 18;
    const gap = opts.gap ?? 0.1;
    camAz = az;
    camEl = el;
    const eyeDir = dirFromAzEl(az, el);
    const dist = (radius * (1 + gap * 2 + 0.05)) / Math.sin((16 * Math.PI) / 180);
    eye = add(center, mul(eyeDir, dist));
    fovY = (32 * Math.PI) / 180;
  }
  const dist = Math.hypot(eye.x - center.x, eye.y - center.y, eye.z - center.z);

  // basis kamera (lookAt -forward; right-handed ala glTF) — arah
  // pandang: camera eksplisit = eye → target; az/el default = eye → center.
  const fwdDir: V3 =
    opts.camera && opts.camera.target
      ? norm(
          sub(
            { x: opts.camera.target[0], y: opts.camera.target[1], z: opts.camera.target[2] },
            eye,
          ),
        )
      : norm(sub(center, eye));
  const forward = fwdDir;
  const worldUp: V3 = { x: 0, y: 1, z: 0 };
  const right = norm(cross(forward, Math.abs(forward.y) > 0.98 ? { x: 1, y: 0, z: 0 } : worldUp));
  const up = cross(right, forward);

  const near = Math.max(0.01, dist - radius * 2.5);
  const far = dist + radius * 2.5;
  const f = 1 / Math.tan(fovY / 2);
  const aspect = w / h;

  // lighting (D182: default studio 3-point + hemisphere ambient, bisa
  // di-override per-slot dari source `light`; az/el default kamera-relatif
  // — dengan camera eksplisit pun tetap relatif arah pandang)
  const L = resolveLights(opts.lights ?? [], camAz, camEl);
  const keyDir = L.key.dir;
  const fillDir = L.fill.dir;
  const rimDir = L.rim.dir;
  const keyCol = L.key.col;
  const fillCol = L.fill.col;
  const rimCol = L.rim.col;
  const keyI = L.key.i;
  const fillI = L.fill.i;
  const rimI = L.rim.i;
  const ambTop = L.ambient.top;
  const ambBot = L.ambient.bottom;

  const zbuf = new Float32Array(w * h).fill(Number.POSITIVE_INFINITY);

  for (const part of parts) {
    const positions = part.positions;
    const indices = part.indices;
    const normals = vertexNormals(positions, indices);
    const mat = part.mat;

    // transform ke clip space per vertex
    const nVerts = positions.length / 3;
    const sx = new Float32Array(nVerts);
    const sy = new Float32Array(nVerts);
    const sz = new Float32Array(nVerts);
    const wx = new Float32Array(nVerts);
    const wy = new Float32Array(nVerts);
    const wz = new Float32Array(nVerts);
    for (let i = 0; i < nVerts; i++) {
      const p: V3 = { x: positions[i * 3] ?? 0, y: positions[i * 3 + 1] ?? 0, z: positions[i * 3 + 2] ?? 0 };
      const rel = sub(p, eye);
      const ex = dot(rel, right);
      const ey = dot(rel, up);
      const ez = dot(rel, forward);
      const zClip = (ez - (near + far) / 2) * (-2 / (far - near)); // clip z
      const wClip = ez;
      sx[i] = (f / aspect) * (ex / Math.max(wClip, 1e-9));
      sy[i] = f * (ey / Math.max(wClip, 1e-9));
      sz[i] = zClip / Math.max(wClip, 1e-9);
      wx[i] = p.x;
      wy[i] = p.y;
      wz[i] = p.z;
    }

    for (let t = 0; t + 2 < indices.length; t += 3) {
      const ia = indices[t] ?? 0;
      const ib = indices[t + 1] ?? 0;
      const ic = indices[t + 2] ?? 0;
      // NDC → screen (y flip)
      const px = (v: number) => ((v + 1) / 2) * (w - 1);
      const py = (v: number) => ((1 - v) / 2) * (h - 1);
      const x0 = px(sx[ia] ?? 0);
      const y0 = py(sy[ia] ?? 0);
      const x1 = px(sx[ib] ?? 0);
      const y1 = py(sy[ib] ?? 0);
      const x2 = px(sx[ic] ?? 0);
      const y2 = py(sy[ic] ?? 0);
      // backface cull (CCW = front)
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (area <= 0) continue;
      const minXt = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
      const maxXt = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minYt = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
      const maxYt = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
      if (maxXt < minXt || maxYt < minYt) continue;
      const z0 = sz[ia] ?? 0;
      const z1 = sz[ib] ?? 0;
      const z2 = sz[ic] ?? 0;
      for (let y = minYt; y <= maxYt; y++) {
        for (let x = minXt; x <= maxXt; x++) {
          const denom = area;
          const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / denom;
          const w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / denom;
          const w2 = ((x0 - x) * (y1 - y) - (x1 - x) * (y0 - y)) / denom;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * z0 + w1 * z1 + w2 * z2;
          const idx = y * w + x;
          const zPrev = zbuf[idx] ?? Number.POSITIVE_INFINITY;
          if (z >= zPrev) continue;
          zbuf[idx] = z;
          // world pos + normal interpolasi
          const pos: V3 = {
            x: w0 * (wx[ia] ?? 0) + w1 * (wx[ib] ?? 0) + w2 * (wx[ic] ?? 0),
            y: w0 * (wy[ia] ?? 0) + w1 * (wy[ib] ?? 0) + w2 * (wy[ic] ?? 0),
            z: w0 * (wz[ia] ?? 0) + w1 * (wz[ib] ?? 0) + w2 * (wz[ic] ?? 0),
          };
          let n: V3 = {
            x: w0 * (normals[ia * 3] ?? 0) + w1 * (normals[ib * 3] ?? 0) + w2 * (normals[ic * 3] ?? 0),
            y: w0 * (normals[ia * 3 + 1] ?? 0) + w1 * (normals[ib * 3 + 1] ?? 0) + w2 * (normals[ic * 3 + 1] ?? 0),
            z: w0 * (normals[ia * 3 + 2] ?? 0) + w1 * (normals[ib * 3 + 2] ?? 0) + w2 * (normals[ic * 3 + 2] ?? 0),
          };
          n = norm(n);
          if (dot(n, sub(eye, pos)) < 0) n = mul(n, -1); // dua sisi: selalu hadap kamera
          const viewDir = norm(sub(eye, pos));
          // shading
          let r = mat.emissive[0];
          let g = mat.emissive[1];
          let b = mat.emissive[2];
          const lights: [V3, { r: number; g: number; b: number }, number][] = [
            [keyDir, keyCol, keyI],
            [fillDir, fillCol, fillI],
            [rimDir, rimCol, rimI],
          ];
          for (const [ld, lc, li] of lights) {
            const ndl = Math.max(0, dot(n, ld));
            // Blinn-Phong specular
            const hvec = norm(add(ld, viewDir));
            const shininess = Math.max(4, 2 / (mat.rough * mat.rough + 1e-4) - 2);
            const specPow = Math.max(0, dot(n, hvec)) ** shininess;
            const spec: { r: number; g: number; b: number } =
              mat.metal > 0.5
                ? { r: mat.color[0] ?? 0, g: mat.color[1] ?? 0, b: mat.color[2] ?? 0 }
                : { r: 1, g: 1, b: 1 };
            const ks = 0.06 + mat.metal * 0.7;
            r += ndl * li * (mat.color[0] * (1 - mat.metal) * lc.r + specPow * ks * spec.r);
            g += ndl * li * (mat.color[1] * (1 - mat.metal) * lc.g + specPow * ks * spec.g);
            b += ndl * li * (mat.color[2] * (1 - mat.metal) * lc.b + specPow * ks * spec.b);
          }
          // hemisphere ambient
          const hemi = (n.y + 1) / 2;
          r += (ambTop.r * hemi + ambBot.r * (1 - hemi)) * mat.color[0];
          g += (ambTop.g * hemi + ambBot.g * (1 - hemi)) * mat.color[1];
          b += (ambTop.b * hemi + ambBot.b * (1 - hemi)) * mat.color[2];
          rgb[idx * 3] = toByte(r);
          rgb[idx * 3 + 1] = toByte(g);
          rgb[idx * 3 + 2] = toByte(b);
        }
      }
    }
  }

  return { rgb, w, h };
}

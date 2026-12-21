// @yuika/core, D191: kalibrasi kamera + placement permukaan (upgrade
// v1.2 section 5.1 Stage E + Batch 2 + section 7.2 "important geometric
// rule"). Kontrak kalibrasi kernel (Y-UP, bottom anchor):
//   - kamera az=0 el=0 melihat dari +Z (az = rotasi sekitar Y, CCW
//     dilihat dari atas; el = rotasi sekitar sumbu horizontal kamera).
//   - sphere(r) kernel bottom-anchored: pusat di (x, y+r, z) bila
//     di-move(y); jadi dari bounds relatif: R = max(w,h,d)/2 dan
//     pusat = (cx, min.y + R, cz). Ini KONTRAK planner<->builder.
// Aturan inti: fitur pada gambar depan TIDAK otomatis tinggi di
// world-Y; posisinya dihitung dari arah kamera + permukaan sphere,
// bukan dari koordinat vertikal gambar mentah.

import type { ImageRegion, ReferenceViewType } from "./types.js";

export interface CameraPreset {
  az: number;
  el: number;
  basis: string;
}

/** Preset kamera per viewType (upgrade v1.2 section 8: render pertama
 *  MENCOCOKKAN view referensi; front-facing icon jangan dirender hero
 *  three-quarter). detail/unknown = default hero. */
export function viewTypeCamera(viewType: ReferenceViewType | undefined): CameraPreset {
  switch (viewType) {
    case "front":
      return { az: 0, el: 10, basis: "front view preset (reference-matched)" };
    case "front_three_quarter":
      return { az: 35, el: 18, basis: "front three-quarter preset (reference-matched)" };
    case "side":
      return { az: 90, el: 10, basis: "side view preset (reference-matched)" };
    case "rear":
      return { az: 180, el: 10, basis: "rear view preset (reference-matched)" };
    case "top":
      return { az: 35, el: 80, basis: "top view preset (reference-matched)" };
    case "bottom":
      return { az: 35, el: -30, basis: "bottom view preset (reference-matched)" };
    default:
      return { az: 35, el: 18, basis: "default hero preset (view type unknown or detail)" };
  }
}

/** Arah pandang kamera (dari objek ke kamera) di ruang objek. */
export function cameraDirection(azDeg: number, elDeg: number): [number, number, number] {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  const cosEl = Math.cos(el);
  return [Math.sin(az) * cosEl, Math.sin(el), Math.cos(az) * cosEl];
}

export interface SphereBody {
  /** Pusat sphere EMITTED (kontrak bottom-anchor: min.y + R). */
  center: [number, number, number];
  radius: number;
}

export interface SurfacePlacement {
  /** Posisi pusat fitur (di permukaan dikurangi embed). */
  position: [number, number, number];
  /** Arah dari pusat body ke fitur (normal permukaan, unit). */
  direction: [number, number, number];
}

/**
 * Hitung posisi fitur di permukaan sphere menghadap kamera dari
 * region gambar (u,v object-relative, v BAWAH->ATAS).
 * u=0.5,v=0.5 = tepat arah kamera; u<0.5 geser kiri; v>0.5 geser
 * atas (dibatasi supaya fitur tetap di hemisphere kamera: tidak
 * pernah melesat ke puncak world-Y hanya karena tinggi di gambar).
 */
export function placeOnSphere(
  body: SphereBody,
  region: ImageRegion,
  camera: { az: number; el: number },
): SurfacePlacement {
  const cam = cameraDirection(camera.az, camera.el);
  // basis kamera: forward = cam; right = forward x UP (normalisasi);
  // up = right x forward.
  const fwd = cam;
  const rightRaw: [number, number, number] = [fwd[2]!, 0, -fwd[0]!];
  const rl = Math.hypot(rightRaw[0]!, rightRaw[1]!, rightRaw[2]!) || 1;
  const right: [number, number, number] = [rightRaw[0]! / rl, 0, rightRaw[2]! / rl];
  // up = fwd x right (bukan right x fwd: hasilnya terbalik ke bawah).
  const up: [number, number, number] = [
    fwd[1]! * right[2]! - fwd[2]! * right[1]!,
    fwd[2]! * right[0]! - fwd[0]! * right[2]!,
    fwd[0]! * right[1]! - fwd[1]! * right[0]!,
  ];

  // offset dalam bidang kamera: (u-0.5) kanan, (v-0.5) atas.
  const du = region.u - 0.5;
  const dv = region.v - 0.5;
  // faktor proyeksi ~0.9: fitur pinggir tetap dekat hemisphere kamera.
  const k = 0.9;
  let dir: [number, number, number] = [
    fwd[0]! + right[0]! * du * k + up[0]! * dv * k,
    fwd[1]! + right[1]! * du * k + up[1]! * dv * k,
    fwd[2]! + right[2]! * du * k + up[2]! * dv * k,
  ];
  const n = Math.hypot(dir[0]!, dir[1]!, dir[2]!) || 1;
  dir = [dir[0]! / n, dir[1]! / n, dir[2]! / n];

  const embed = Math.min(body.radius * 0.18, 0.03 + body.radius * 0.06);
  const r = Math.max(body.radius - embed, body.radius * 0.5);
  return {
    position: [
      body.center[0]! + dir[0]! * r,
      body.center[1]! + dir[1]! * r,
      body.center[2]! + dir[2]! * r,
    ],
    direction: dir,
  };
}

/** Sphere EMITTED dari bounds relatif 0..1 (kontrak bottom-anchor
 *  builder: R = max(w,h,d)/2, pusat y = min.y + R). */
export function sphereFromBodyBounds(
  bounds: { min: [number, number, number]; max: [number, number, number] },
): SphereBody {
  const w = bounds.max[0]! - bounds.min[0]!;
  const h = bounds.max[1]! - bounds.min[1]!;
  const d = bounds.max[2]! - bounds.min[2]!;
  const radius = Math.max(w, h, d) / 2;
  return {
    center: [
      (bounds.min[0]! + bounds.max[0]!) / 2,
      bounds.min[1]! + radius,
      (bounds.min[2]! + bounds.max[2]!) / 2,
    ],
    radius,
  };
}

/**
 * Geometri fitur permukaan (ruang relatif 0..1) dari hasil placement:
 * ellipsoid pipih sepanjang sumbu dunia dengan |komponen arah| terbesar
 * (mata: tipis ke arah kamera supaya terbaca marking, bukan tonjolan).
 * bounds + flattenScale KONSISTEN: scale_i = boundsSize_i / maxBoundsSize
 * (sphere isotropik radius maxBoundsSize/2 memenuhi bounds pas).
 */
export function surfaceFeatureGeom(
  placement: SurfacePlacement,
  size: { w: number; h: number; d: number },
  flatten = 0.45,
): {
  bounds: { min: [number, number, number]; max: [number, number, number] };
  flattenScale: { x: number; y: number; z: number };
} {
  const p = placement.position;
  const a = [...placement.direction];
  const idx = a.reduce((best, v, i) => (Math.abs(v) > Math.abs(a[best]!) ? i : best), 0);
  const sizeArr = [size.w, size.h, size.d];
  sizeArr[idx] = sizeArr[idx]! * flatten;
  const half = sizeArr.map((s) => s / 2) as [number, number, number];
  const max = Math.max(...sizeArr) || 1;
  return {
    bounds: {
      min: [p[0]! - half[0]!, p[1]! - half[1]!, p[2]! - half[2]!],
      max: [p[0]! + half[0]!, p[1]! + half[1]!, p[2]! + half[2]!],
    },
    flattenScale: { x: sizeArr[0]! / max, y: sizeArr[1]! / max, z: sizeArr[2]! / max },
  };
}

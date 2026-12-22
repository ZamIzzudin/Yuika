// @yuika/sculpt, D210 (spec fase 5/11): strategy layer kamera — profil
// sudut pandang deterministik dari FAKTA ADEGAN (bukan tebakan model):
//   iso      : framing studio standar (default, look v2/v3)
//   interior : eye-level + fov lebar — ruangan/interior agar dinding dan
//              lantai masuk frame tanpa distorsi ekstrem
//   closeup  : framing ketat (gap negatif) — detail part fokus
//   auto     : heuristik bentuk (pipih vs menjulang) memilih el
// Kernel tetap menerima kamera EKSPLISIT (az/el/gap/fovYDeg) — strategy
// hanya MEMPRODUKSI parameter itu (boundary spec: keputusan di luar
// kernel, determinisme di dalam). Tie-break part fokus = nama (stabil).
import type { PartResult } from "./eval.js";
import type { RenderProfile } from "./model.js";

export interface PlannedCamera {
  az: number;
  el: number;
  gap: number;
  fovYDeg: number;
  /** part fokus (closeup) — null bila tak relevan. */
  focus: string | null;
  /** alasan singkat (English) untuk audit agent. */
  reason: string;
}

const bboxSize = (p: PartResult): [number, number, number] => [
  (p.bboxMax[0] ?? 0) - (p.bboxMin[0] ?? 0),
  (p.bboxMax[1] ?? 0) - (p.bboxMin[1] ?? 0),
  (p.bboxMax[2] ?? 0) - (p.bboxMin[2] ?? 0),
];

/** Part fokus = volume bbox terbesar; tie-break nama (deterministik). */
function focalPart(parts: PartResult[]): PartResult | null {
  let best: PartResult | null = null;
  let bestV = -1;
  for (const p of parts) {
    const [sx, sy, sz] = bboxSize(p);
    const v = sx * sy * sz;
    if (v > bestV || (v === bestV && best !== null && p.name < best.name)) {
      best = p;
      bestV = v;
    }
  }
  return best;
}

/** Profil kamera dari fakta adegan. Deterministik murni. */
export function planCameraProfile(parts: PartResult[], profile: RenderProfile): PlannedCamera {
  if (profile === "iso") {
    return { az: 35, el: 18, gap: 0.1, fovYDeg: 32, focus: null, reason: "iso: standard studio framing" };
  }
  if (profile === "interior") {
    return { az: 35, el: 8, gap: 0.05, fovYDeg: 55, focus: null, reason: "interior: eye-level wide fov so walls and floor stay in frame" };
  }
  if (profile === "closeup") {
    const f = focalPart(parts);
    return {
      az: 35,
      el: 15,
      gap: -0.25,
      fovYDeg: 35,
      focus: f ? f.name : null,
      reason: f
        ? `closeup: tight framing on "${f.name}" (largest bbox volume)`
        : "closeup: tight framing",
    };
  }
  // auto: heuristik bentuk dari bbox seluruh adegan
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const p of parts) {
    minX = Math.min(minX, p.bboxMin[0] ?? 0);
    minY = Math.min(minY, p.bboxMin[1] ?? 0);
    minZ = Math.min(minZ, p.bboxMin[2] ?? 0);
    maxX = Math.max(maxX, p.bboxMax[0] ?? 0);
    maxY = Math.max(maxY, p.bboxMax[1] ?? 0);
    maxZ = Math.max(maxZ, p.bboxMax[2] ?? 0);
  }
  if (!Number.isFinite(minX)) {
    return { az: 35, el: 18, gap: 0.1, fovYDeg: 32, focus: null, reason: "auto: empty scene, default iso" };
  }
  const footprint = Math.max(maxX - minX, maxZ - minZ);
  const height = maxY - minY;
  if (footprint > height * 2.2) {
    return { az: 35, el: 30, gap: 0.1, fovYDeg: 32, focus: null, reason: "auto: wide flat scene, higher elevation" };
  }
  if (height > footprint * 2.2) {
    return { az: 35, el: 22, gap: 0.1, fovYDeg: 32, focus: null, reason: "auto: tall scene, lower elevation to keep the silhouette readable" };
  }
  return { az: 35, el: 18, gap: 0.1, fovYDeg: 32, focus: null, reason: "auto: balanced proportions, default iso" };
}

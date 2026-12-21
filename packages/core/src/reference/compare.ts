// @yuika/core, D187: perbandingan minimal (plan v1.1 section 4.4 lite,
// sprint section 20). Yang dibandingkan HANYA yang benar-benar
// dihitung: proporsi (bbox scene) dan penempatan komponen (pusat bbox
// per part vs bounds terencana). Metrik lain DITANDAI unavailable,
// tidak difabrikasi jadi nol. Skala 0..100, deterministic.
// D192 (upgrade v1.2 Batch 7, keputusan segmentasi): + cek siluet
// PIXEL pada render (camera-matched). Analisis piksel dilakukan pada
// RENDER MODEL (background dikendalikan pemanggil - render validasi
// wajib pakai warna background kontras); pembanding sisi referensi
// tetap level fitur ter-annotasi manifest. Foto nyata punya
// lighting/proyeksi/antialiasing beda (spec 10.1 melarang pura-pura
// pixel-perfect) - jadi TIDAK ada dependensi segmentasi foto.
// Ekspektasi siluet = proyeksi vertex mesh yang dievaluasi dengan
// matematika kamera IDENTIK renderer (eye/framing/fov/basis) - ini
// regression net rantai visual (kanvas polos D177, framing salah,
// kamera tak cocok) sekaligus validasi simetri visual untuk pasangan
// mirror. Bukan klaim kemiripan foto referensi.
import type { ModelingPlan, PlannedPart } from "./types.js";
import type { PartResult } from "@yuika/sculpt";
import { decodePngRgb } from "@yuika/sculpt";

export interface ViewComparisonLite {
  metric: "proportions" | "componentPlacement" | "silhouette" | "symmetry";
  /** 0..100 (100 = cocok sempurna terhadap rencana). */
  score: number;
  detail: string;
}

export interface ComparisonLite {
  referenceId: string;
  compared: ViewComparisonLite[];
  /** Metrik yang tidak dihitung pada iterasi ini (dinyatakan jujur). */
  unavailable: string[];
  issues: string[];
  recommendation: "pass" | "refine" | "manual_review";
}

/** Render validasi untuk cek siluet (background HARUS kontras). */
export interface SilhouetteRender {
  png: Uint8Array;
  /** Hex warna background yang dipakai saat merender (mis. "#ff00ff"). */
  backgroundColor: string;
  /** Kamera render aktual; default = plan.primaryCamera. */
  camera?: { az: number; el: number };
}

export interface SilhouetteMetrics {
  coverage: number;
  aspect: number;
  center: { cx: number; cy: number };
  bbox: { x0: number; y0: number; x1: number; y1: number };
  mirrorSymmetry: number;
  pixels: number;
}

/** Toleransi jumlah selisih kanal (0..765) agar piksel dianggap objek. */
const SILHOUETTE_CHANNEL_TOLERANCE_SUM = 60;

function sceneBbox(parts: PartResult[]): { min: [number, number, number]; max: [number, number, number] } | undefined {
  if (parts.length === 0) return undefined;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bboxMin[i]!);
      max[i] = Math.max(max[i]!, p.bboxMax[i]!);
    }
  }
  return { min, max };
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function parseHexColor(hex: string): { r: number; g: number; b: number } | undefined {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (m === null) return undefined;
  const n = Number.parseInt(m[1]!, 16);
  return { r: ((n >> 16) & 0xff) / 255, g: ((n >> 8) & 0xff) / 255, b: (n & 0xff) / 255 };
}

/**
 * Ekstraksi metrik siluet dari PNG render (RGB filter-0 ala renderer
 * kernel). Mask = piksel yang jauh dari warna background. Pulang
 * undefined bila TIDAK ada piksel objek (kanvas polos / background
 * menyerupai objek) - pemanggil menilainya sebagai failure jujur.
 */
export function analyzeSilhouette(png: Uint8Array, backgroundColor: string): SilhouetteMetrics | undefined {
  const bg = parseHexColor(backgroundColor);
  if (bg === undefined) return undefined;
  const bgR = bg.r * 255;
  const bgG = bg.g * 255;
  const bgB = bg.b * 255;
  const img = decodePngRgb(png);
  if (img.w === 0 || img.h === 0) return undefined;
  const { w, h, rgb } = img;
  let pixels = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const d =
        Math.abs((rgb[i * 3] ?? 0) - bgR) + Math.abs((rgb[i * 3 + 1] ?? 0) - bgG) + Math.abs((rgb[i * 3 + 2] ?? 0) - bgB);
      if (d > SILHOUETTE_CHANNEL_TOLERANCE_SUM) {
        mask[i] = 1;
        pixels++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (pixels === 0) return undefined;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  // simetri mirror terhadap sumbu vertikal tengah bbox siluet.
  const cx = (x0 + x1) / 2;
  let inter = 0;
  let union = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const mx = Math.round(2 * cx - x);
      const a = mask[y * w + x] === 1;
      const b = mx >= x0 && mx <= x1 && mask[y * w + mx] === 1;
      if (a || b) union++;
      if (a && b) inter++;
    }
  }
  return {
    coverage: pixels / (w * h),
    aspect: bw / bh,
    center: { cx: (x0 + x1) / 2 / (w - 1), cy: (y0 + y1) / 2 / (h - 1) },
    bbox: { x0, y0, x1, y1 },
    mirrorSymmetry: union > 0 ? inter / union : 0,
    pixels,
  };
}

/**
 * Bbox 2D ekspektasi: proyeksi PERSPEKTIF seluruh vertex mesh dengan
 * matematika kamera IDENTIK renderScene (auto-framing dari bbox scene,
 * fovY 32 deg, gap 0.1) - sehingga siluet hasil render sehat HARUS
 * cocok bbox ini (toleransi sampling raster beberapa piksel). Ini
 * batas ATAS (vertex ter-occlude pun dihitung) - cukup untuk cek
 * aspek + kanvas polos, bukan klaim piksel-perfect.
 */
export function projectedSilhouetteBBox(
  parts: PartResult[],
  azDeg: number,
  elDeg: number,
  w: number,
  h: number,
): { x0: number; y0: number; x1: number; y1: number } | undefined {
  const box = sceneBbox(parts);
  if (box === undefined) return undefined;
  const center: [number, number, number] = [
    (box.min[0]! + box.max[0]!) / 2,
    (box.min[1]! + box.max[1]!) / 2,
    (box.min[2]! + box.max[2]!) / 2,
  ];
  const radius =
    Math.max(box.max[0]! - box.min[0]!, box.max[1]! - box.min[1]!, box.max[2]! - box.min[2]!) / 2 || 1;
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  const eyeDir: [number, number, number] = [
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    Math.cos(el) * Math.cos(az),
  ];
  const dist = (radius * 1.25) / Math.sin((16 * Math.PI) / 180);
  const eye: [number, number, number] = [center[0]! + eyeDir[0]! * dist, center[1]! + eyeDir[1]! * dist, center[2]! + eyeDir[2]! * dist];
  const sub = (a: number[], b: number[]): number[] => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
  const cross = (a: number[], b: number[]): number[] => [
    a[1]! * b[2]! - a[2]! * b[1]!,
    a[2]! * b[0]! - a[0]! * b[2]!,
    a[0]! * b[1]! - a[1]! * b[0]!,
  ];
  const norm = (a: number[]): number[] => {
    const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1;
    return [a[0]! / l, a[1]! / l, a[2]! / l];
  };
  const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const forward = norm(sub(center, eye));
  const worldUp = [0, 1, 0];
  let right = Math.abs(forward[1]!) > 0.98 ? [1, 0, 0] : cross(forward, worldUp);
  right = norm(right);
  const up = cross(right, forward);
  const near = Math.max(0.01, dist - radius * 2.5);
  const f = 1 / Math.tan((32 * Math.PI) / 180 / 2);
  const aspect = w / h;
  let px0 = Infinity;
  let py0 = Infinity;
  let px1 = -Infinity;
  let py1 = -Infinity;
  let any = false;
  for (const part of parts) {
    const positions = part.positions;
    for (let i = 0; i + 2 < positions.length; i += 3) {
      const p = [positions[i] ?? 0, positions[i + 1] ?? 0, positions[i + 2] ?? 0];
      const rel = sub(p, eye);
      const ez = dot(rel, forward);
      if (ez <= near) continue;
      const ndcX = (f / aspect) * (dot(rel, right) / ez);
      const ndcY = f * (dot(rel, up) / ez);
      const sx = ((ndcX + 1) / 2) * (w - 1);
      const sy = ((1 - ndcY) / 2) * (h - 1);
      any = true;
      if (sx < px0) px0 = sx;
      if (sx > px1) px1 = sx;
      if (sy < py0) py0 = sy;
      if (sy > py1) py1 = sy;
    }
  }
  if (!any) return undefined;
  // Clamp ke frame: rasterizer memotong segitiga di tepi kanvas (auto-
  // framing menjamin bbox-sphere, sudut kubus bisa menonjol keluar fov) -
  // siluet hasil render terpotong di tepi, ekspektasi harus sama.
  return {
    x0: Math.max(0, px0),
    y0: Math.max(0, py0),
    x1: Math.min(w - 1, px1),
    y1: Math.min(h - 1, py1),
  };
}

/**
 * Bandingkan hasil evaluasi mesh terhadap ModelingPlan (bounds
 * relative 0..1 ruang rencana -> meter via dimensi scene aktual).
 * Skor proporsi membandingkan rasio aspek; skor penempatan membandingkan
 * posisi relatif pusat tiap part terhadap rencana. Bila render validasi
 * (background kontras) disertakan: + skor siluet (aspek render vs
 * proyeksi kamera yang sama) + skor simetri mirror bila ada pasangan
 * mirror direncanakan.
 */
export function compareAgainstPlan(
  plan: ModelingPlan,
  evalParts: PartResult[],
  partNames: Record<string, string>,
  render?: SilhouetteRender,
): ComparisonLite {
  const issues: string[] = [];
  const unavailable: string[] = ["majorGeometry", "details", "colorAndMaterial (render comparison not implemented in this iteration)"];
  const compared: ViewComparisonLite[] = [];

  const box = sceneBbox(evalParts);
  if (box === undefined) {
    unavailable.unshift("proportions (no evaluated parts)", "componentPlacement (no evaluated parts)");
    return { referenceId: plan.referenceId, compared, unavailable, issues: ["evaluation produced no parts"], recommendation: "manual_review" };
  }

  const size: [number, number, number] = [
    Math.max(box.max[0]! - box.min[0]!, 1e-6),
    Math.max(box.max[1]! - box.min[1]!, 1e-6),
    Math.max(box.max[2]! - box.min[2]!, 1e-6),
  ];

  // proporsi: bandingkan extents scene dengan bounds rencana gabungan.
  const planned = plannedSceneBounds(plan);
  let proportions = 1;
  if (planned !== undefined) {
    const pw = planned.max[0]! - planned.min[0]!;
    const ph = planned.max[1]! - planned.min[1]!;
    const pd = planned.max[2]! - planned.min[2]!;
    const ratioPlan = [pw / ph, pd / ph];
    const ratioActual = [size[0]! / size[1]!, size[2]! / size[1]!];
    proportions = clamp01(1 - (Math.abs(ratioActual[0]! - ratioPlan[0]!) + Math.abs(ratioActual[1]! - ratioPlan[1]!)) / 2);
  } else {
    unavailable.push("proportions (plan carries no relative bounds; only height was checked)");
    proportions = clamp01(1 - Math.abs(size[1]! - 1) / 2);
  }
  compared.push({
    metric: "proportions",
    score: Math.round(proportions * 100),
    detail: `scene extents ${size.map((x) => x.toFixed(3)).join(" x ")} m vs planned ratios${planned !== undefined ? "" : " (height only)"}`,
  });

  // penempatan komponen: pusat relatif tiap part vs rencana.
  let sum = 0;
  let count = 0;
  for (const part of plan.parts) {
    const emitted = partNames[part.id];
    if (emitted === undefined) continue;
    const result = evalParts.find((x) => x.name === emitted);
    if (result === undefined) continue;
    const bounds = part.primitivePlan[0]?.estimatedBounds;
    if (bounds === undefined) {
      issues.push(`part ${part.id}: no planned bounds; placement not scored`);
      continue;
    }
    const cx = (result.bboxMin[0]! + result.bboxMax[0]!) / 2;
    const cy = (result.bboxMin[1]! + result.bboxMax[1]!) / 2;
    const cz = (result.bboxMin[2]! + result.bboxMax[2]!) / 2;
    const rel: [number, number, number] = [
      (cx - box.min[0]!) / size[0]!,
      (cy - box.min[1]!) / size[1]!,
      (cz - box.min[2]!) / size[2]!,
    ];
    const planCenter: [number, number, number] = [
      (bounds.min[0]! + bounds.max[0]!) / 2,
      (bounds.min[1]! + bounds.max[1]!) / 2,
      (bounds.min[2]! + bounds.max[2]!) / 2,
    ];
    const err = (Math.abs(rel[0]! - planCenter[0]!) + Math.abs(rel[1]! - planCenter[1]!) + Math.abs(rel[2]! - planCenter[2]!)) / 3;
    sum += clamp01(1 - err * 2);
    count++;
  }
  if (count === 0) {
    unavailable.push("componentPlacement (no part carried planned bounds)");
  } else {
    compared.push({
      metric: "componentPlacement",
      score: Math.round((sum / count) * 100),
      detail: `${count} part(s) with planned bounds scored by relative center distance`,
    });
  }

  // D192: siluet (camera-matched pixel check pada render).
  const mirroredPairs = plan.parts.filter((p) => p.geometryStrategy === "mirrored_pair");
  if (render === undefined) {
    unavailable.push("silhouette (no validation render was supplied; camera-matched pixel check skipped)");
  } else {
    const cam = render.camera ?? plan.primaryCamera;
    const metrics = analyzeSilhouette(render.png, render.backgroundColor);
    if (metrics === undefined) {
      compared.push({
        metric: "silhouette",
        score: 0,
        detail: "no object pixels found in the validation render (blank canvas, or the validation background is too close to the object color)",
      });
      issues.push("silhouette: validation render produced no object pixels; re-render with a contrast background before trusting geometry scores");
    } else {
      const img = decodePngRgb(render.png);
      const expected = projectedSilhouetteBBox(evalParts, cam.az, cam.el, img.w, img.h);
      let score = 100;
      let detail = `render ${img.w}x${img.h}: coverage ${(metrics.coverage * 100).toFixed(1)}%, ${metrics.pixels} object pixels`;
      if (expected === undefined) {
        unavailable.push("silhouette aspect (no vertex projects in front of the camera)");
      } else {
        const expectedAspect = (expected.x1 - expected.x0) / Math.max(1, expected.y1 - expected.y0);
        const err = Math.abs(Math.log(metrics.aspect / Math.max(expectedAspect, 1e-9)));
        score = clamp01(1 - err / Math.log(1.6)) * 100;
        detail = `render ${img.w}x${img.h}: coverage ${(metrics.coverage * 100).toFixed(1)}%, aspect ${metrics.aspect.toFixed(3)} vs expected ${expectedAspect.toFixed(3)} from camera az ${cam.az} el ${cam.el}`;
      }
      if (metrics.coverage < 0.01) {
        score = 0;
        issues.push("silhouette: object covers less than 1% of the render; the render is effectively blank");
      }
      compared.push({ metric: "silhouette", score: Math.round(score), detail });
      if (mirroredPairs.length > 0) {
        compared.push({
          metric: "symmetry",
          score: Math.round(metrics.mirrorSymmetry * 100),
          detail: `mirror symmetry ${(metrics.mirrorSymmetry * 100).toFixed(1)}% across the silhouette axis; ${mirroredPairs.length} mirrored part pair member(s) planned`,
        });
        if (metrics.mirrorSymmetry < 0.9) {
          issues.push("silhouette is not mirror-symmetric although mirrored pairs were planned; verify the mirror axis and offsets");
        }
      }
    }
  }

  const scores = compared.map((c) => c.score);
  const worst = scores.length > 0 ? Math.min(...scores) : 0;
  const recommendation: ComparisonLite["recommendation"] =
    worst >= 80 && issues.length === 0 ? "pass" : worst >= 50 ? "refine" : "manual_review";

  return { referenceId: plan.referenceId, compared, unavailable, issues, recommendation };
}

function plannedSceneBounds(plan: ModelingPlan): { min: [number, number, number]; max: [number, number, number] } | undefined {
  let any = false;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const part of plan.parts) {
    for (const prim of part.primitivePlan) {
      if (prim.estimatedBounds === undefined) continue;
      any = true;
      const b = prim.estimatedBounds;
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i]!, b.min[i]!);
        max[i] = Math.max(max[i]!, b.max[i]!);
      }
    }
  }
  return any ? { min, max } : undefined;
}

/** Part plan ber-dimensi meter (bounds * skala) - dipakai report. */
export function plannedPartSize(part: PlannedPart): { w: number; h: number; d: number } | undefined {
  const b = part.primitivePlan[0]?.estimatedBounds;
  if (b === undefined) return undefined;
  return {
    w: (b.max[0]! - b.min[0]!),
    h: (b.max[1]! - b.min[1]!),
    d: (b.max[2]! - b.min[2]!),
  };
}

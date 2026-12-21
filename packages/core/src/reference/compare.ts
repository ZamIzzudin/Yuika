// @yuika/core, D187: perbandingan minimal (plan v1.1 section 4.4 lite,
// sprint section 20). Yang dibandingkan HANYA yang benar-benar
// dihitung: proporsi (bbox scene) dan penempatan komponen (pusat bbox
// per part vs bounds terencana). Metrik lain DITANDAI unavailable,
// tidak difabrikasi jadi nol. Skala 0..100, deterministic.

import type { ModelingPlan, PlannedPart } from "./types.js";
import type { PartResult } from "@yuika/sculpt";

export interface ViewComparisonLite {
  metric: "proportions" | "componentPlacement";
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

/**
 * Bandingkan hasil evaluasi mesh terhadap ModelingPlan (bounds
 * relative 0..1 ruang rencana -> meter via dimensi scene aktual).
 * Skor proporsi membandingkan rasio aspek; skor penempatan membandingkan
 * posisi relatif pusat tiap part terhadap rencana.
 */
export function compareAgainstPlan(plan: ModelingPlan, evalParts: PartResult[], partNames: Record<string, string>): ComparisonLite {
  const issues: string[] = [];
  const unavailable: string[] = ["silhouette (pixel comparison not implemented in this iteration)", "majorGeometry", "details", "colorAndMaterial (render comparison not implemented in this iteration)"];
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

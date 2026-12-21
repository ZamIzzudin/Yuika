// @yuika/core, D187: laporan rekonstruksi ber-uncertainty (plan v1.1
// section 19 lite + sprint "uncertainty-aware report"). English, jujur:
// apa yang terbangun, apa asumsi, apa gap, apa skor NYATA, apa yang
// tidak dihitung. Baris deterministik (tanpa timestamp).
// D191 (upgrade v1.2): + kelas kompleksitas + rute + budget iterasi +
// temuan peran warna + saran reparasi TERARAH (section 9.3) + timings
// per-stage opsional (section 8.1; non-deterministik, hanya tool).

import type { ModelingPlan } from "./types.js";
import type { BuildSculptResult } from "./builder.js";
import type { ComparisonLite } from "./compare.js";
import type { EvalResult } from "@yuika/sculpt";
import { qualityReport } from "@yuika/sculpt";

export interface ReconstructionReport {
  lines: string[];
  recommendation: ComparisonLite["recommendation"];
  /** D190 (Batch 4): gate kernel terakhir yang dipakai (null = tak dievaluasi). */
  kernelGate: "pass" | "review" | "fail" | null;
}

/** Durasi per stage (ms) dari tool (upgrade v1.2 section 8.1). */
export interface StageTimings {
  validateMs?: number;
  planMs?: number;
  buildMs?: number;
  writeMs?: number;
  /** D194: durasi loop reparasi terarah (ms; non-deterministik, tool only). */
  refineMs?: number;
  modelLatencyMs?: number;
}

/** Saran reparasi TERARAH (section 9.3): ubah HANYA properti yang
 *  salah; jangan regenerasi aset utk satu material/transform. */
function repairSuggestions(
  plan: ModelingPlan,
  comparison: ComparisonLite | undefined,
  kernelGate: "pass" | "review" | "fail" | null,
): string[] {
  const out: string[] = [];
  const placement = comparison?.compared.find((c) => c.metric === "componentPlacement");
  if (placement !== undefined && placement.score < 50) {
    out.push("componentPlacement is low: recompute the offending part positions from their image regions with the surface-placement rule (image-space height is never world-space height); do not regenerate the whole asset");
  }
  const proportions = comparison?.compared.find((c) => c.metric === "proportions");
  if (proportions !== undefined && proportions.score < 50) {
    out.push("proportions are low: verify the body scale and lateral ratios against the reference before adding any geometry detail");
  }
  const silhouette = comparison?.compared.find((c) => c.metric === "silhouette");
  if (silhouette !== undefined && silhouette.score < 50) {
    out.push(
      "silhouette check failed: re-render once from the reference camera with a contrast background and compare against the projected mesh bounds before touching geometry (a blank or mis-framed render is a camera/renderer problem, not a geometry problem)",
    );
  }
  const symmetry = comparison?.compared.find((c) => c.metric === "symmetry");
  if (symmetry !== undefined && symmetry.score < 90) {
    out.push(
      "mirror symmetry is low: fix the mirrored pair offsets/axis only (the counterpart must stay a mirror, not a re-planned part)",
    );
  }
  if (kernelGate === "fail") {
    out.push("kernel gate failed: fix the critical geometry issues (empty or disconnected parts, kernel errors) before any visual refinement");
  } else if (kernelGate === "review") {
    out.push("kernel gate returned review: check the quality warnings (degenerate triangles, extreme span, overlaps without a parent link) before delivery");
  }
  for (const f of plan.findings) {
    if (f.startsWith("color roles")) {
      out.push("color roles: fix the material assignment only (the dominant color must own the largest region); a material swap does not require regenerating geometry");
      break;
    }
  }
  return out;
}

/** Susun laporan rekonstruksi dari plan + build + eval + comparison. */
export function buildReport(
  plan: ModelingPlan,
  build: BuildSculptResult,
  evaluation: EvalResult | undefined,
  comparison: ComparisonLite | undefined,
  timings: StageTimings = {},
): ReconstructionReport {
  const lines: string[] = [];
  let rec: ComparisonLite["recommendation"] = comparison?.recommendation ?? "manual_review";
  let kernelGate: "pass" | "review" | "fail" | null = null;

  lines.push(`RECONSTRUCTION REPORT - ${plan.referenceId}`);
  lines.push(`profile: ${plan.profile}; units: ${plan.modelingUnits} (Y-up, bottom anchor); complexity: ${plan.estimatedComplexity}`);
  lines.push(
    `route: ${plan.route} (class ${plan.complexityClass}, max ${plan.maxRefinements} refinement iterations); ${plan.routeReason}`,
  );
  lines.push(
    `primary camera: az ${plan.primaryCamera.az} el ${plan.primaryCamera.el} (${plan.primaryCamera.basis}); ${plan.renderViews.length} planned render view(s)`,
  );
  lines.push(`parts planned: ${plan.parts.length}; parts emitted: ${Object.keys(build.partNames).length}; primitives: ${plan.parts.reduce((s, p) => s + p.primitivePlan.length, 0)}`);

  if (evaluation !== undefined) {
    const tris = evaluation.parts.reduce((s, p) => s + p.tris, 0);
    const volume = evaluation.parts.reduce((s, p) => s + p.volume, 0);
    lines.push(`evaluation: ${evaluation.parts.length} mesh part(s), ${tris} triangles, volume ${volume.toFixed(4)} m3, ${evaluation.warnings.length} kernel warning(s)`);
    // D190 (Batch 4): gate kernel — critical BLOKIR PASS (plan section 11):
    // part kosong/status error/terputus/skala ekstrem dihitung di qualityReport.
    const q = qualityReport(evaluation);
    kernelGate = q.gate;
    lines.push(`kernel quality: ${q.gate} (${q.critical} critical, ${q.warnings} warning)`);
    for (const i of q.issues.filter((x) => x.severity === "critical")) {
      lines.push(`kernel critical: ${i.part}: ${i.message}`);
    }
    if (q.gate === "fail" && rec === "pass") rec = "manual_review";
    if (q.gate === "review" && rec === "pass") rec = "refine";
  } else {
    lines.push("evaluation: NOT PERFORMED (evaluation results were not supplied)");
  }

  if (comparison !== undefined) {
    for (const c of comparison.compared) lines.push(`comparison ${c.metric}: ${c.score}/100 - ${c.detail}`);
    for (const u of comparison.unavailable) lines.push(`comparison unavailable: ${u}`);
    for (const i of comparison.issues) lines.push(`comparison issue: ${i}`);
  } else {
    lines.push("comparison: NOT PERFORMED (no comparison was supplied)");
  }

  const timingParts: string[] = [];
  if (timings.validateMs !== undefined) timingParts.push(`validate ${timings.validateMs.toFixed(1)} ms`);
  if (timings.planMs !== undefined) timingParts.push(`plan ${timings.planMs.toFixed(1)} ms`);
  if (timings.buildMs !== undefined) timingParts.push(`build ${timings.buildMs.toFixed(1)} ms`);
  if (timings.writeMs !== undefined) timingParts.push(`write ${timings.writeMs.toFixed(1)} ms`);
  if (timings.modelLatencyMs !== undefined) {
    timingParts.push(`remote model ${timings.modelLatencyMs.toFixed(0)} ms (reported separately from kernel timing)`);
  }
  if (timingParts.length > 0) lines.push(`stage timings: ${timingParts.join(", ")}`);

  if (plan.findings.length > 0) {
    lines.push("findings:");
    for (const f of plan.findings) lines.push(`- ${f}`);
  }
  if (plan.assumptions.length > 0) {
    lines.push("assumptions:");
    for (const a of plan.assumptions) lines.push(`- ${a}`);
  }
  if (build.warnings.length > 0) {
    lines.push("builder warnings:");
    for (const w of build.warnings) lines.push(`- ${w}`);
  }
  if (plan.unsupportedRequirements.length > 0) {
    lines.push("unsupported requirements:");
    for (const u of plan.unsupportedRequirements) lines.push(`- ${u}`);
  }

  lines.push(`recommendation: ${rec}`);
  if (rec !== "pass") {
    const repairs = repairSuggestions(plan, comparison, kernelGate);
    if (repairs.length > 0) {
      lines.push("targeted repairs (change only what is wrong; never regenerate the whole asset for one material or transform):");
      for (const r of repairs) lines.push(`- ${r}`);
    }
    lines.push(
      `refinement budget: at most ${plan.maxRefinements} iterations for class ${plan.complexityClass}; a failed critical check must NOT be ignored when the budget is exhausted - report it instead`,
    );
  }
  if (rec === "refine") lines.push("next: apply the targeted repairs, then re-evaluate and re-compare");
  if (rec === "manual_review") lines.push("next: review the plan and reference manually before spending refinement budget");
  if (rec === "pass") lines.push("next: deliver source, GLB, and renders; keep the report alongside the asset");
  if (kernelGate === "fail" && comparison?.recommendation === "pass") {
    lines.push("note: comparison suggested pass, but kernel quality gate FAILED - critical geometry issues block delivery");
  }

  return { lines, recommendation: rec, kernelGate };
}

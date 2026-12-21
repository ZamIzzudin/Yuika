// @yuika/core, D187: laporan rekonstruksi ber-uncertainty (plan v1.1
// section 19 lite + sprint "uncertainty-aware report"). English, jujur:
// apa yang terbangun, apa asumsi, apa gap, apa skor NYATA, apa yang
// tidak dihitung. Baris deterministik (tanpa timestamp).

import type { ModelingPlan } from "./types.js";
import type { BuildSculptResult } from "./builder.js";
import type { ComparisonLite } from "./compare.js";
import type { EvalResult } from "@yuika/sculpt";

export interface ReconstructionReport {
  lines: string[];
  recommendation: ComparisonLite["recommendation"];
}

/** Susun laporan rekonstruksi dari plan + build + eval + comparison. */
export function buildReport(
  plan: ModelingPlan,
  build: BuildSculptResult,
  evaluation: EvalResult | undefined,
  comparison: ComparisonLite | undefined,
): ReconstructionReport {
  const lines: string[] = [];
  const rec: ComparisonLite["recommendation"] = comparison?.recommendation ?? "manual_review";

  lines.push(`RECONSTRUCTION REPORT - ${plan.referenceId}`);
  lines.push(`profile: ${plan.profile}; units: ${plan.modelingUnits} (Y-up, bottom anchor); complexity: ${plan.estimatedComplexity}`);
  lines.push(`parts planned: ${plan.parts.length}; parts emitted: ${Object.keys(build.partNames).length}; primitives: ${plan.parts.reduce((s, p) => s + p.primitivePlan.length, 0)}`);

  if (evaluation !== undefined) {
    const tris = evaluation.parts.reduce((s, p) => s + p.tris, 0);
    const volume = evaluation.parts.reduce((s, p) => s + p.volume, 0);
    lines.push(`evaluation: ${evaluation.parts.length} mesh part(s), ${tris} triangles, volume ${volume.toFixed(4)} m3, ${evaluation.warnings.length} kernel warning(s)`);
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
  if (rec === "refine") lines.push("next: refine low-scoring parts in Sculpt Studio, then re-evaluate and re-compare");
  if (rec === "manual_review") lines.push("next: review the plan and reference manually before spending refinement budget");
  if (rec === "pass") lines.push("next: deliver source, GLB, and renders; keep the report alongside the asset");

  return { lines, recommendation: rec };
}

// @yuika/core, D194 (upgrade v1.2 section 9 + Batch 7 sisa): loop
// reparasi TERARAH deterministik. Satu iterasi mengubah HANYA properti
// yang salah (section 9.3: material, offset mirror, atau snap kontak) -
// TIDAK PERNAH regenerasi aset utuh. Bukti tiap iterasi diperoleh
// in-process: parse -> eval -> render background kontras -> compare
// (D192) sehingga tiap reparasi terukur ulang sebelum diterima.
//
// Early stopping (section 9.2): berhenti saat semua cek critical lolos
// dan perbaikan tambahan tak lagi berarti; budget iterasi per kelas
// kompleksitas (plan.maxRefinements). Kegagalan critical TIDAK ditelan
// saat budget habis - dilaporkan di remainingIssues (section 9.2).
//
// Best-known-good checkpoint (Batch 7): hasil akhir = iterasi dengan
// ranking TERBAIK (gate > skor terburuk > peran warna > gap sambungan),
// bukan iterasi terakhir; reparasi yang memburukkan hasil DITOLAK dan
// state dikembalikan ke checkpoint terbaik.
//
// Deterministik: tanpa timestamp, tanpa RNG; render validasi memakai
// background kontras tetap (kontrak skill #ff00ff).

import type { ModelingPlan, PlannedPart, ReferenceManifest } from "./types.js";
import type { ScalePolicyResult } from "./planner.js";
import type { BuildSculptResult } from "./builder.js";
import type { ComparisonLite } from "./compare.js";
import { compareAgainstPlan } from "./compare.js";
import { buildSculptSource } from "./builder.js";
import { colorDistance, COLOR_ROLE_THRESHOLD } from "./classify.js";
import type { EvalResult } from "@yuika/sculpt";
import { evalSculpt, parseSculpt, renderScene, qualityReport } from "@yuika/sculpt";

/** Background render validasi loop (kontrak skill: kontras penuh). */
const VALIDATION_BG = "#ff00ff";

/** Ambang gap sambungan (m) yang layak di-snap (bbox-level, bukan
 *  jarak permukaan eksak). */
const SNAP_MIN_GAP_M = 0.0005;

/** Epsilon perubahan bounds relatif agar reparasi dianggap berubah. */
const BOUNDS_EPS = 1e-4;

export type RefineGate = "pass" | "review" | "fail";

export interface RefineIteration {
  repair: "assign-dominant-color" | "align-mirrored-pair" | "snap-to-contact";
  target: string;
  detail: string;
  gateBefore: RefineGate;
  gateAfter: RefineGate;
  minScoreBefore: number;
  minScoreAfter: number;
  accepted: boolean;
  /** D201: durasi iterasi ini (ms, wall-clock) — jujur di-report. */
  durationMs: number;
}

export interface RefineSummary {
  iterations: RefineIteration[];
  /** D201: durasi total loop reparasi (ms). */
  totalMs: number;
  stoppedReason: "gate-pass" | "budget-exhausted" | "no-actionable-repair" | "no-improvement";
  repairsApplied: number;
  /** Iterasi best-known-good (0 = kondisi awal, N = setelah iterasi N). */
  bestIteration: number;
  bestMinScore: number;
  bestGate: RefineGate;
  /** Kegagalan yang masih terbuka saat loop berhenti (section 9.2). */
  remainingIssues: string[];
}

export interface RefineInput {
  manifest: ReferenceManifest;
  plan: ModelingPlan;
  scale: ScalePolicyResult;
  build: BuildSculptResult;
}

export interface RefineOutput {
  summary: RefineSummary;
  /** Plan TERBAIK (bukan terakhir bila ada iterasi ditolak). */
  plan: ModelingPlan;
  build: BuildSculptResult;
  evaluation?: EvalResult;
  comparison?: ComparisonLite;
}

/** Elemen bukti satu kondisi (hasil assess). */
interface Assessment {
  gate: RefineGate;
  minScore: number;
  colorOk: boolean;
  openGaps: { parts: [string, string]; gapM: number }[];
  recommendation: ComparisonLite["recommendation"];
  evaluation: EvalResult | undefined;
  comparison: ComparisonLite | undefined;
  parseError: string | undefined;
}

interface Snapshot {
  assessment: Assessment;
  plan: ModelingPlan;
  build: BuildSculptResult;
}

// ---- ranking + penerimaan reparasi ----

const GATE_RANK: Record<RefineGate, number> = { fail: 0, review: 1, pass: 2 };
const REC_RANK: Record<ComparisonLite["recommendation"], number> = { manual_review: 0, refine: 1, pass: 2 };

function symmetryScore(a: Assessment): number {
  return a.comparison?.compared.find((c) => c.metric === "symmetry")?.score ?? -1;
}

/** Guard non-regresi: gate, rekomendasi, peran warna, dan jumlah gap
 *  sambungan TIDAK BOLEH memburuk. Skor metrik comparison TIDAK
 *  dipakai sebagai guard: metrik itu self-referential (rencana vs
 *  emisi dari rencana yang sama) - normalisasi relatif scene bisa
 *  turun naik tanpa regresi nyata; sinyal nyata = target reparasi. */
function guardsWorse(after: Assessment, before: Assessment): boolean {
  return (
    GATE_RANK[after.gate] < GATE_RANK[before.gate] ||
    REC_RANK[after.recommendation] < REC_RANK[before.recommendation] ||
    (after.colorOk ? 0 : 1) > (before.colorOk ? 0 : 1) ||
    after.openGaps.length > before.openGaps.length
  );
}

/** Sinyal TARGET reparasi harus membaik (bukan sekadar tidak memburuk):
 *  tiap reparasi tahu properti apa yang dia perbaiki (section 9.3). */
function targetImproved(metric: RepairTarget, after: Assessment, before: Assessment): boolean {
  switch (metric) {
    case "colorRole":
      return after.colorOk && !before.colorOk;
    case "symmetry":
      return symmetryScore(after) > symmetryScore(before);
    case "contact":
      return after.openGaps.length < before.openGaps.length;
  }
}

function allGood(a: Assessment): boolean {
  return a.gate === "pass" && a.recommendation === "pass" && a.colorOk && a.openGaps.length === 0;
}

// ---- assess: parse -> eval -> render kontras -> compare + gate ----

async function assess(manifest: ReferenceManifest, plan: ModelingPlan, build: BuildSculptResult): Promise<Assessment> {
  const parsed = parseSculpt(build.source);
  if (parsed.issues.length > 0 || parsed.doc === undefined) {
    return {
      gate: "fail",
      minScore: 0,
      colorOk: false,
      openGaps: [],
      recommendation: "manual_review",
      evaluation: undefined,
      comparison: undefined,
      parseError: parsed.issues[0]?.message ?? "source did not parse",
    };
  }
  const evaluation = await evalSculpt(parsed.doc);
  const camera = {
    az: evaluation.render.az ?? plan.primaryCamera.az,
    el: evaluation.render.el ?? plan.primaryCamera.el,
  };
  // D200: pose statis → render validasi memakai renderParts (posed);
  // perbandingan GEOMETRI tetap memakai parts (unposed).
  const render = await renderScene(evaluation.renderParts, { ...evaluation.render, bg: VALIDATION_BG });
  const comparison = compareAgainstPlan(plan, evaluation.parts, build.partNames, {
    png: render.png,
    backgroundColor: VALIDATION_BG,
    camera,
  });
  const q = qualityReport(evaluation);
  const scores = comparison.compared.map((c) => c.score);
  const minScore = scores.length > 0 ? Math.min(...scores) : 0;
  const openGaps: { parts: [string, string]; gapM: number }[] = [];
  for (const j of q.junctions) {
    if (j.gapM !== null && j.gapM > SNAP_MIN_GAP_M) {
      const a = evaluation.parts.find((p) => p.name === j.parts[0]);
      const b = evaluation.parts.find((p) => p.name === j.parts[1]);
      // Snap HANYA pasangan ber-parent-link: sambungan yang dimaksud
      // desain, bukan dua part berdekatan secara kebetulan.
      if (a?.parent === j.parts[1] || b?.parent === j.parts[0]) {
        openGaps.push({ parts: [j.parts[0]!, j.parts[1]!], gapM: j.gapM });
      }
    }
  }
  return {
    gate: q.gate,
    minScore,
    colorOk: colorRoleOk(plan, manifest),
    openGaps,
    recommendation: comparison.recommendation,
    evaluation,
    comparison,
    parseError: undefined,
  };
}

/** Peran warna pada KONDISI PLAN (manifest imutable): material milik
 *  part terbesar harus membawa warna dominan yang dideklarasikan. */
function colorRoleOk(plan: ModelingPlan, manifest: ReferenceManifest): boolean {
  const dominant = manifest.object.dominantColorHex;
  if (dominant === undefined) return true; // tak ada klaim dominan = tak bisa salah
  const body = largestPlannedPart(plan);
  if (body === undefined) return true;
  const mat = plan.materials.find((m) => m.id === body.materialId);
  if (mat?.color === undefined) return false;
  return colorDistance(mat.color, dominant) <= COLOR_ROLE_THRESHOLD;
}

function plannedVolume(p: PlannedPart): number {
  const b = p.primitivePlan[0]?.estimatedBounds;
  if (b === undefined) return 0;
  return (b.max[0]! - b.min[0]!) * (b.max[1]! - b.min[1]!) * (b.max[2]! - b.min[2]!);
}

function largestPlannedPart(plan: ModelingPlan): PlannedPart | undefined {
  let best: PlannedPart | undefined;
  let bestVol = 0;
  for (const p of plan.parts) {
    const v = plannedVolume(p);
    if (v > bestVol || (v === bestVol && v > 0 && best !== undefined && p.id < best.id)) {
      best = p;
      bestVol = v;
    }
  }
  return best;
}

// ---- reparasi terarah (section 9.3: satu properti per iterasi) ----

type RepairTarget = "colorRole" | "symmetry" | "contact";

interface RepairPlan {
  repair: RefineIteration["repair"];
  /** Sinyal yang HARUS membaik agar reparasi diterima. */
  target: string;
  targetMetric: RepairTarget;
  detail: string;
  /** Terapkan ke salinan plan (MUTASI; pemanggil sudah clone). */
  apply: (plan: ModelingPlan) => void;
}

function repairDominantColor(manifest: ReferenceManifest, plan: ModelingPlan): RepairPlan | undefined {
  const dominant = manifest.object.dominantColorHex;
  if (dominant === undefined) return undefined;
  const body = largestPlannedPart(plan);
  if (body === undefined) return undefined;
  const mat = plan.materials.find((m) => m.id === body.materialId);
  if (mat === undefined) return undefined;
  if (mat.color !== undefined && colorDistance(mat.color, dominant) <= COLOR_ROLE_THRESHOLD) return undefined;
  return {
    repair: "assign-dominant-color",
    target: mat.id,
    targetMetric: "colorRole",
    detail: `material ${mat.id} (owner of the largest part ${body.id}) color ${mat.color ?? "unset"} set to the declared dominant color ${dominant}; only the color property changed`,
    apply: (p) => {
      const m = p.materials.find((x) => x.id === mat.id);
      if (m) m.color = dominant;
    },
  };
}

/** Nama pasangan mirror (konvensi _l/_left vs _r/_right). */
function mirrorStem(p: PlannedPart): { stem: string; master: boolean } | undefined {
  const n = p.name.toLowerCase();
  if (n.endsWith("_l") || n.endsWith("_left")) {
    return { stem: n.endsWith("_l") ? n.slice(0, -2) : n.slice(0, -5), master: true };
  }
  if (n.endsWith("_r") || n.endsWith("_right")) {
    return { stem: n.endsWith("_r") ? n.slice(0, -2) : n.slice(0, -6), master: false };
  }
  return undefined;
}

function sceneAxisX(plan: ModelingPlan): number | undefined {
  let min = Infinity;
  let max = -Infinity;
  let any = false;
  for (const part of plan.parts) {
    for (const prim of part.primitivePlan) {
      if (prim.estimatedBounds === undefined) continue;
      any = true;
      min = Math.min(min, prim.estimatedBounds.min[0]!);
      max = Math.max(max, prim.estimatedBounds.max[0]!);
    }
  }
  return any ? (min + max) / 2 : undefined;
}

function repairMirrorPairs(plan: ModelingPlan, comparison: ComparisonLite | undefined): RepairPlan | undefined {
  const sym = comparison?.compared.find((c) => c.metric === "symmetry");
  if (sym === undefined || sym.score >= 90) return undefined;
  const axis = sceneAxisX(plan);
  if (axis === undefined) return undefined;
  const targets: { counterpart: PlannedPart; master: PlannedPart }[] = [];
  for (const p of plan.parts) {
    if (p.geometryStrategy !== "mirrored_pair") continue;
    const info = mirrorStem(p);
    if (info === undefined || info.master) continue;
    const master = plan.parts.find(
      (x) => x.geometryStrategy === "mirrored_pair" && x.id !== p.id && mirrorStem(x)?.stem === info.stem && mirrorStem(x)?.master === true,
    );
    if (master === undefined) continue;
    const mb = master.primitivePlan[0]?.estimatedBounds;
    const cb = p.primitivePlan[0]?.estimatedBounds;
    if (mb === undefined || cb === undefined) continue;
    const expectedX: [number, number] = [2 * axis - mb.max[0]!, 2 * axis - mb.min[0]!];
    const offX = Math.abs(cb.min[0]! - expectedX[0]) + Math.abs(cb.max[0]! - expectedX[1]);
    const offYZ =
      Math.abs(cb.min[1]! - mb.min[1]!) + Math.abs(cb.max[1]! - mb.max[1]!) +
      Math.abs(cb.min[2]! - mb.min[2]!) + Math.abs(cb.max[2]! - mb.max[2]!);
    if (offX + offYZ > BOUNDS_EPS) targets.push({ counterpart: p, master });
  }
  if (targets.length === 0) return undefined;
  const ids = targets.map((t) => t.counterpart.id).sort();
  return {
    repair: "align-mirrored-pair",
    target: ids.join(", "),
    targetMetric: "symmetry",
    detail: `counterpart bounds re-mirrored from their masters about the scene x axis (${axis.toFixed(3)}): ${ids.join(", ")}; the counterpart stays a mirror, never a re-planned part`,
    apply: (p) => {
      for (const t of targets) {
        const cp = p.parts.find((x) => x.id === t.counterpart.id);
        const mp = p.parts.find((x) => x.id === t.master.id);
        const mb = mp?.primitivePlan[0]?.estimatedBounds;
        const cb = cp?.primitivePlan[0]?.estimatedBounds;
        if (cp === undefined || mb === undefined || cb === undefined) continue;
        cb.min[0] = 2 * axis - mb.max[0]!;
        cb.max[0] = 2 * axis - mb.min[0]!;
        cb.min[1] = mb.min[1]!;
        cb.max[1] = mb.max[1]!;
        cb.min[2] = mb.min[2]!;
        cb.max[2] = mb.max[2]!;
      }
    },
  };
}

function repairSnapToContact(
  plan: ModelingPlan,
  build: BuildSculptResult,
  evaluation: EvalResult | undefined,
  assessment: Assessment,
  scale: ScalePolicyResult,
): RepairPlan | undefined {
  if (evaluation === undefined || assessment.openGaps.length === 0) return undefined;
  const gap = assessment.openGaps[0]!;
  // part bergerak = volume planned terkecil dari pasangan (child).
  const idOf = (name: string): string | undefined =>
    Object.entries(build.partNames).find(([, n]) => n === name)?.[0];
  const aId = idOf(gap.parts[0]);
  const bId = idOf(gap.parts[1]);
  const aPart = plan.parts.find((p) => p.id === aId);
  const bPart = plan.parts.find((p) => p.id === bId);
  if (aPart === undefined || bPart === undefined) return undefined;
  const mover = plannedVolume(aPart) <= plannedVolume(bPart) ? aPart : bPart;
  const other = mover === aPart ? bPart : aPart;
  const mRes = evaluation.parts.find((p) => p.name === build.partNames[mover.id]);
  const oRes = evaluation.parts.find((p) => p.name === build.partNames[other.id]);
  if (mRes === undefined || oRes === undefined) return undefined;
  // sumbu pemisah = axis dengan gap bbox positif terbesar.
  const gaps: [number, number, number] = [
    Math.max(mRes.bboxMin[0] - oRes.bboxMax[0], oRes.bboxMin[0] - mRes.bboxMax[0]),
    Math.max(mRes.bboxMin[1] - oRes.bboxMax[1], oRes.bboxMin[1] - mRes.bboxMax[1]),
    Math.max(mRes.bboxMin[2] - oRes.bboxMax[2], oRes.bboxMin[2] - mRes.bboxMax[2]),
  ];
  let k = 0;
  for (let i = 1; i < 3; i++) if (gaps[i]! > gaps[k]!) k = i;
  const worldGap = gaps[k]!;
  if (worldGap <= SNAP_MIN_GAP_M) return undefined;
  // arah menuju part lain; konversi world -> relatif per axis.
  const f: [number, number, number] = [scale.widthM ?? scale.heightM, scale.heightM, scale.depthM ?? scale.heightM];
  const step = worldGap / Math.max(f[k]!, 1e-6);
  const dir = mRes.bboxMax[k]! <= oRes.bboxMin[k]! ? 1 : mRes.bboxMin[k]! >= oRes.bboxMax[k]! ? -1 : 0;
  if (dir === 0) return undefined;
  return {
    repair: "snap-to-contact",
    target: mover.id,
    targetMetric: "contact",
    detail: `part ${mover.id} moved ${["x", "y", "z"][k]} by ${(worldGap * 1000).toFixed(1)} mm to contact ${other.id} (bbox-level; parent-linked junction)`,
    apply: (p) => {
      const mp = p.parts.find((x) => x.id === mover.id);
      const b = mp?.primitivePlan[0]?.estimatedBounds;
      if (b === undefined) return;
      const s = dir * step;
      b.min[k] = b.min[k]! + s;
      b.max[k] = b.max[k]! + s;
    },
  };
}

function nextRepair(
  manifest: ReferenceManifest,
  plan: ModelingPlan,
  build: BuildSculptResult,
  assessment: Assessment,
  scale: ScalePolicyResult,
): RepairPlan | undefined {
  // Prioritas deterministik: material (tanpa risiko geometri) ->
  // mirror (transform) -> snap kontak (transform).
  return (
    repairDominantColor(manifest, plan) ??
    repairMirrorPairs(plan, assessment.comparison) ??
    repairSnapToContact(plan, build, assessment.evaluation, assessment, scale)
  );
}

// ---- loop utama ----

/** Jalankan loop reparasi terarah. Input plan/build = kondisi AWAL
 *  (tidak dimutasi; loop bekerja pada salinan). Output = kondisi
 *  TERBAIK + ringkasan iterasi. Tiap reparasi diterima HANYA bila
 *  sinyal targetnya membaik dan tidak ada guard yang memburuk
 *  (checkpoint best-known-good); reparasi yang ditolak mengembalikan
 *  state ke checkpoint. */
export async function refineReconstruction(input: RefineInput): Promise<RefineOutput> {
  const rt0 = Date.now();
  const { manifest, scale } = input;
  let plan: ModelingPlan = structuredClone(input.plan);
  let build: BuildSculptResult = input.build;
  const first = await assess(manifest, plan, build);
  let best: Snapshot = { assessment: first, plan: structuredClone(plan), build };
  const iterations: RefineIteration[] = [];
  let stoppedReason: RefineSummary["stoppedReason"] = "no-actionable-repair";
  let budget = Math.max(0, Math.min(input.plan.maxRefinements, 12));

  if (allGood(first)) {
    stoppedReason = "gate-pass";
    budget = 0;
  }

  let pending: RepairPlan | undefined = undefined;
  while (budget > 0) {
    const repair = pending ?? nextRepair(manifest, plan, build, best.assessment, scale);
    pending = undefined;
    if (repair === undefined) break;
    const it0 = Date.now();
    const candidate: ModelingPlan = structuredClone(plan);
    repair.apply(candidate);
    const candidateBuild = buildSculptSource(candidate, { scale });
    const after = await assess(manifest, candidate, candidateBuild);
    const accepted = !guardsWorse(after, best.assessment) && targetImproved(repair.targetMetric, after, best.assessment);
    iterations.push({
      repair: repair.repair,
      target: repair.target,
      detail: repair.detail,
      gateBefore: best.assessment.gate,
      gateAfter: after.gate,
      minScoreBefore: best.assessment.minScore,
      minScoreAfter: after.minScore,
      accepted,
      durationMs: Date.now() - it0,
    });
    if (!accepted) {
      // Reparasi tidak membaikkan sinyal targetnya (atau guard
      // memburuk) -> TOLAK, kembali ke checkpoint best-known-good.
      stoppedReason = "no-improvement";
      break;
    }
    plan = candidate;
    build = candidateBuild;
    best = { assessment: after, plan: structuredClone(plan), build };
    if (allGood(after)) {
      stoppedReason = "gate-pass";
      break;
    }
    budget--;
    // Budget habis: cek apakah masih ada reparasi yang bisa diterapkan
    // (section 9.2 - kegagalan yang tersisa WAJIB dilaporkan, bukan
    // ditelan; bedakan "budget habis" dari "tak ada yang bisa diperbaiki").
    if (budget === 0) {
      pending = nextRepair(manifest, plan, build, best.assessment, scale);
      if (pending !== undefined) stoppedReason = "budget-exhausted";
    }
  }

  const remainingIssues: string[] = [];
  const a = best.assessment;
  if (a.parseError !== undefined) remainingIssues.push(`source failed to parse: ${a.parseError}`);
  if (a.evaluation !== undefined) {
    const q = qualityReport(a.evaluation);
    for (const i of q.issues.filter((x) => x.severity === "critical")) remainingIssues.push(`kernel critical: ${i.part}: ${i.message}`);
    if (q.gate !== "pass") {
      remainingIssues.push(`kernel quality gate is ${q.gate} (${q.warnings} warning(s)); see asset3d_eval for the full list`);
    }
  }
  for (const i of a.comparison?.issues ?? []) remainingIssues.push(`comparison: ${i}`);
  if (!a.colorOk) {
    remainingIssues.push("color roles: the largest part's material still does not carry the declared dominant color");
  }
  for (const g of a.openGaps) {
    remainingIssues.push(`junction gap remains between ${g.parts[0]} and ${g.parts[1]} (${(g.gapM * 1000).toFixed(1)} mm, bbox-level)`);
  }
  // Catch-all jujur (section 9.2): kondisi akhir yang belum pass tetap
  // dilaporkan eksplisit walau tak ada "issue" spesifik.
  if (a.comparison !== undefined && a.recommendation !== "pass" && a.comparison.compared.length > 0) {
    const worst = a.comparison.compared.reduce((w, c) => (c.score < w.score ? c : w));
    remainingIssues.push(`recommendation is ${a.recommendation}: worst metric ${worst.metric} = ${worst.score}/100`);
  }

  const repairsApplied = iterations.filter((i) => i.accepted).length;
  const bestIteration = repairsApplied;
  return {
    summary: {
      iterations,
      totalMs: Date.now() - rt0,
      stoppedReason,
      repairsApplied,
      bestIteration,
      bestMinScore: a.minScore,
      bestGate: a.gate,
      remainingIssues,
    },
    plan: best.plan,
    build: best.build,
    evaluation: a.evaluation,
    comparison: a.comparison,
  };
}

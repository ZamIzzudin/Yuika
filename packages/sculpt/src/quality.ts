// @yuika/sculpt, D190 (Batch 4A + 4 dari plan v1.1): quality gate kernel.
// Severity model + diagnostik junction bbox-level + gate pass/review/fail.
// Disiplin kejujuran plan section 11/Batch 4A: metrik yang tidak dihitung
// dilaporkan eksplisit (NOT_AVAILABLE), TIDAK ADA yang difabrikasi.
import type { EvalResult, PartResult } from "./eval.js";
import { countDegenerateTris } from "./facts.js";

export type QualityGate = "pass" | "review" | "fail";
export type Severity = "critical" | "warning";

export interface QualityIssue {
  severity: Severity;
  part: string;
  message: string;
}

/** Junction antar part: ukuran dari AABB (approx level bbox, diungkap
 * jujur — bukan jarak permukaan eksak). gapM = null bila overlap. */
export interface JunctionInfo {
  parts: [string, string];
  bboxOverlap: boolean;
  gapM: number | null;
}

export interface QualityReport {
  gate: QualityGate;
  critical: number;
  warnings: number;
  issues: QualityIssue[];
  junctions: JunctionInfo[];
  notes: string[];
}

/**
 * Severity model (didokumentasikan, Batch 4):
 * - CRITICAL (memblokir gate PASS): part kosong, status kernel error,
 *   part terputus (components > 1), scene tanpa part.
 * - WARNING (menaikkan gate ke REVIEW): skala tak masuk akal, segitiga
 *   degenerate, junction bbox-overlap antar part terpisah (kemungkinan
 *   interaksi tak disengaja), metrik topologi tak tersedia.
 */
export function qualityReport(res: EvalResult): QualityReport {
  const issues: QualityIssue[] = [];
  const junctions: JunctionInfo[] = [];

  if (res.parts.length === 0) {
    issues.push({ severity: "critical", part: "scene", message: "no parts evaluated" });
  }

  for (const p of res.parts as PartResult[]) {
    if (p.tris === 0 || p.volume <= 0) {
      issues.push({ severity: "critical", part: p.name, message: "empty solid (no triangles or non-positive volume)" });
      continue;
    }
    if (p.status !== "NoError") {
      issues.push({ severity: "critical", part: p.name, message: `kernel status "${p.status}" - geometry may not be watertight` });
    }
    if (p.components !== null && p.components > 1) {
      issues.push({
        severity: "critical",
        part: p.name,
        message: `disconnected solid: ${p.components} components in one part - fuse them (boolean union) or split into separate parts`,
      });
    }
    if (p.components === null && p.status === "NoError") {
      issues.push({ severity: "warning", part: p.name, message: "topology diagnostics unavailable (components/genus not computed)" });
    }
    const sizeMax = Math.max(
      p.bboxMax[0] - p.bboxMin[0],
      p.bboxMax[1] - p.bboxMin[1],
      p.bboxMax[2] - p.bboxMin[2],
    );
    if (sizeMax > 100) {
      issues.push({ severity: "warning", part: p.name, message: `spans ${sizeMax.toFixed(1)} m - sculpt units are meters, check your scale` });
    }
    if (countDegenerateTris(p.positions, p.indices) > 0) {
      issues.push({ severity: "warning", part: p.name, message: `${countDegenerateTris(p.positions, p.indices)} degenerate triangle(s) (zero area)` });
    }
  }

  // Junction diagnostics: pairwise AABB — hanya yang overlap atau berjarak
  // <= NEAR_GAP (kandidat sambungan). Deterministik (urut nama).
  const NEAR_GAP = 0.25;
  const named = [...res.parts].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i]!;
      const b = named[j]!;
      const dx = Math.max(a.bboxMin[0] - b.bboxMax[0], b.bboxMin[0] - a.bboxMax[0]);
      const dy = Math.max(a.bboxMin[1] - b.bboxMax[1], b.bboxMin[1] - a.bboxMax[1]);
      const dz = Math.max(a.bboxMin[2] - b.bboxMax[2], b.bboxMin[2] - a.bboxMax[2]);
      const gap = Math.max(dx, dy, dz);
      const overlap = dx < 0 && dy < 0 && dz < 0;
      if (overlap) {
        junctions.push({ parts: [a.name, b.name], bboxOverlap: true, gapM: null });
        const linked = a.parent === b.name || b.parent === a.name;
        if (!linked) {
          issues.push({
            severity: "warning",
            part: `${a.name} + ${b.name}`,
            message: "bboxes overlap without a parent link — intended (overlap by design) or unintended intersection? (bbox-level check only)",
          });
        }
      } else if (gap <= NEAR_GAP) {
        junctions.push({ parts: [a.name, b.name], bboxOverlap: false, gapM: Math.round(gap * 1e4) / 1e4 });
      }
    }
  }

  const critical = issues.filter((i) => i.severity === "critical").length;
  const warnings = issues.filter((i) => i.severity === "warning").length;
  const gate: QualityGate = critical > 0 ? "fail" : warnings > 0 ? "review" : "pass";
  return {
    gate,
    critical,
    warnings,
    issues,
    junctions,
    notes: [
      "self-intersection scan: NOT_AVAILABLE (kernel guarantees closed 2-manifold by construction when status is NoError; no explicit scan is run)",
      "seam diagnostics: NOT_AVAILABLE (boolean unions produce unified meshes; internal seams are not measured)",
      "junction distances are bbox-level approximations, not exact surface distances",
    ],
  };
}

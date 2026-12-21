// @yuika/core, D185: classifier relasi batas geometri (plan v1.1 §25.4).
// Deterministik: sinyal bukti 0..1 + hint part -> SATU relasi + alternatif.
// Aturan dievaluasi berurutan; kandidat yang kalah tetap tercatat sebagai
// alternatif supaya keputusan ambigu DITAMPILKAN, bu disembunyikan.

import type { GeometryBoundaryEvidence, GeometryRelationship, GeometryRole } from "./types.js";

/** Ambang baca bukti (dapat ditala per kategori di masa depan). */
export const CLASSIFY_THRESHOLDS = {
  high: 0.7,
  medium: 0.45,
  low: 0.3,
  /** Di bawah ini bukti dianggap kurang -> UNCERTAIN. */
  confidence: 0.35,
} as const;

export interface JunctionHints {
  role?: GeometryRole;
  /** Lembaran tipis (selaput sayap, daun telinga) -> FLEXIBLE_SURFACE. */
  thinSheet?: boolean;
  /** Sengaja tidak solid tertutup (kain, shell terbuka). */
  intentionallyOpen?: boolean;
  /** Objek independen tanpa sambungan fisik (aksesori lepas, efek). */
  detached?: boolean;
  /** Tumpang-tindih oleh desain (armor berlapis, rakitan mesin). */
  overlapByDesign?: boolean;
}

export interface JunctionDecision {
  relationship: GeometryRelationship;
  /** Kandidat lain yang kalah tipis; WAJIB dilaporkan, bukan dibuang. */
  alternatives: GeometryRelationship[];
  reason: string;
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

export function normalizeEvidence(e: GeometryBoundaryEvidence): GeometryBoundaryEvidence {
  return {
    anatomicalContinuity: clamp01(e.anatomicalContinuity),
    surfaceContinuity: clamp01(e.surfaceContinuity),
    materialContinuity: clamp01(e.materialContinuity),
    mechanicalSeamEvidence: clamp01(e.mechanicalSeamEvidence),
    independentFunction: clamp01(e.independentFunction),
    silhouetteSensitivity: clamp01(e.silhouetteSensitivity),
    confidence: clamp01(e.confidence),
    notes: e.notes ?? [],
  };
}

/**
 * Klasifikasi satu junction. Urutan aturan (plan §25.4):
 * 1. hint struktural eksplisit (lembar/selaput/terbuka/lepas).
 * 2. keyakinan bukti rendah -> UNCERTAIN + alternatif.
 * 3. kontinuitas anatomis + permukaan tinggi -> UNIFIED_CONTINUOUS.
 * 4. massa blockout terpisah utk satu jaringan -> UNIFIED_REMESH_CANDIDATE.
 * 5. sambungan mekanis nyata -> ATTACHED / INTERSECTING_SEPARATE.
 * 6. tonjolan keras dari badan lunak -> EMBEDDED.
 * 7. tidak cukup sinyal apa pun -> UNCERTAIN.
 */
export function classifyJunction(
  rawEvidence: GeometryBoundaryEvidence,
  hints: JunctionHints = {},
): JunctionDecision {
  const e = normalizeEvidence(rawEvidence);
  const t = CLASSIFY_THRESHOLDS;
  const alt: GeometryRelationship[] = [];

  // 1) sifat struktural eksplisit menang atas pembacaan bukti.
  if (hints.intentionallyOpen) {
    return { relationship: "OPEN_OR_SHELL", alternatives: ["FLEXIBLE_SURFACE"], reason: "part is intentionally an open surface or shell" };
  }
  if (hints.thinSheet || hints.role === "MEMBRANE") {
    return { relationship: "FLEXIBLE_SURFACE", alternatives: ["OPEN_OR_SHELL"], reason: "thin sheet-like region (membrane) needs a dedicated surface strategy" };
  }
  if (hints.detached) {
    return { relationship: "INDEPENDENT", alternatives: ["ATTACHED_SEPARATE"], reason: "no physical attachment to the subject body" };
  }

  // kandidat dari bukti (utk alternatif UNCERTAIN & fallback).
  const unified = e.anatomicalContinuity >= t.high && e.surfaceContinuity >= t.high;
  const remesh =
    e.anatomicalContinuity >= t.medium &&
    e.surfaceContinuity < t.medium &&
    e.mechanicalSeamEvidence < t.medium;
  const seam = e.mechanicalSeamEvidence >= t.high;
  const protrusion =
    e.anatomicalContinuity < t.medium &&
    e.surfaceContinuity < t.medium &&
    e.mechanicalSeamEvidence < t.medium &&
    e.silhouetteSensitivity >= t.medium;

  // 2) bukti kurang -> UNCERTAIN, alternatif tetap tercatat.
  if (e.confidence < t.confidence) {
    if (unified) alt.push("UNIFIED_CONTINUOUS");
    if (remesh) alt.push("UNIFIED_REMESH_CANDIDATE");
    if (seam) alt.push("ATTACHED_SEPARATE");
    if (protrusion) alt.push("EMBEDDED");
    return {
      relationship: "UNCERTAIN",
      alternatives: alt.length > 0 ? alt : ["ATTACHED_SEPARATE", "EMBEDDED"],
      reason: `evidence confidence ${e.confidence.toFixed(2)} below ${t.confidence}; junction is ambiguous`,
    };
  }

  // 3) jaringan/massa kontinu.
  if (unified) {
    return {
      relationship: "UNIFIED_CONTINUOUS",
      alternatives: e.mechanicalSeamEvidence >= t.medium ? ["ATTACHED_SEPARATE"] : [],
      reason: "anatomical and surface continuity are both high; build as one continuous mass",
    };
  }

  // 4) blockout terpisah milik satu massa organik.
  if (remesh) {
    return {
      relationship: "UNIFIED_REMESH_CANDIDATE",
      alternatives: ["UNIFIED_CONTINUOUS"],
      reason: "separate blockout volumes represent one continuous tissue mass; fuse before final surface",
    };
  }

  // 5) batas konstruksi nyata (sendi/sem/engsel).
  if (seam) {
    if (hints.overlapByDesign || e.independentFunction >= t.high) {
      return {
        relationship: "INTERSECTING_SEPARATE",
        alternatives: ["ATTACHED_SEPARATE"],
        reason: "real construction boundary with deliberate overlap between independent objects",
      };
    }
    return {
      relationship: "ATTACHED_SEPARATE",
      alternatives: ["INTERSECTING_SEPARATE", "EMBEDDED"],
      reason: "visible joint, seam, or material boundary; keep as separate attached geometry",
    };
  }

  // 6) tonjolan keras keluar dari badan lunak (gigi, tanduk).
  if (protrusion || (hints.role === "PROTRUSION" && e.surfaceContinuity < t.high)) {
    return {
      relationship: "EMBEDDED",
      alternatives: ["ATTACHED_SEPARATE"],
      reason: "hard protrusion emerging from a softer body; separate object with embedded or fused base",
    };
  }

  // 7) tidak ada sinyal menonjol.
  if (unified) alt.push("UNIFIED_CONTINUOUS");
  if (remesh) alt.push("UNIFIED_REMESH_CANDIDATE");
  if (e.independentFunction >= t.high && e.anatomicalContinuity < t.low) {
    return {
      relationship: "INDEPENDENT",
      alternatives: ["ATTACHED_SEPARATE"],
      reason: "high independent function with no anatomical continuity",
    };
  }
  return {
    relationship: "UNCERTAIN",
    alternatives: alt.length > 0 ? alt : ["ATTACHED_SEPARATE", "UNIFIED_CONTINUOUS"],
    reason: "no evidence signal reached a decision threshold",
  };
}

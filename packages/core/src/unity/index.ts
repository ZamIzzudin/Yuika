// @yuika/core, D185: Geometry Unity Intelligence (GUIT) - barrel internal.
// Belum diekspor via package exports (dipakai core + test; jalur publik
// menyusul saat tool Angelo membutuhkannya, supaya bundel web tak berubah).
export * from "./types.js";
export { classifyJunction, normalizeEvidence, CLASSIFY_THRESHOLDS, type JunctionDecision, type JunctionHints } from "./classify.js";
export { planGeometryUnity, KERNEL_MERGE_CAPABILITIES } from "./planner.js";

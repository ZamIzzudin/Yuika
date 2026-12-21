// @yuika/core, D186: reference reconstruction - barrel internal
// (Batch 2 plan v1.1 section 14). Belum masuk package exports; jalur
// publik menyusul saat tool Angelo membutuhkannya (boundary stabil).
export * from "./types.js";
export { validateManifest } from "./validate.js";
export { planModeling, selectProfile, resolveScalePolicy, NORMALIZED_MODEL_HEIGHT_M } from "./planner.js";
export { classifyComplexity, colorRoleFindings, colorDistance, COLOR_ROLE_THRESHOLD, type ComplexityResult } from "./classify.js";
export {
  viewTypeCamera,
  cameraDirection,
  placeOnSphere,
  sphereFromBodyBounds,
  surfaceFeatureGeom,
  type CameraPreset,
  type SphereBody,
  type SurfacePlacement,
} from "./placement.js";
export { buildSculptSource, type BuildSculptResult, type BuildOptions } from "./builder.js";
export { GEOMETRY_PATTERNS, stackPattern, radialRepeatPattern, linearRepeatPattern, mirroredPairPattern, booleanFusePattern, revolveProfilePattern, extrudePattern, layeredApproxPattern, mascotPattern, simplePropPattern, type PatternInfo } from "./patterns.js";
export { compareAgainstPlan, plannedPartSize, type ComparisonLite, type ViewComparisonLite } from "./compare.js";
export { buildReport, type ReconstructionReport, type StageTimings } from "./report.js";

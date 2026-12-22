// @yuika/core, D186: reference reconstruction - barrel internal
// (Batch 2 plan v1.1 section 14). Belum masuk package exports; jalur
// publik menyusul saat tool Angelo membutuhkannya (boundary stabil).
export * from "./types.js";
export { validateManifest } from "./validate.js";
export { planModeling, selectProfile, resolveScalePolicy, NORMALIZED_MODEL_HEIGHT_M, type ScalePolicyResult } from "./planner.js";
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
export { GEOMETRY_PATTERNS, RECIPES, stackPattern, radialRepeatPattern, linearRepeatPattern, mirroredPairPattern, booleanFusePattern, revolveProfilePattern, extrudePattern, layeredApproxPattern, mascotPattern, simplePropPattern, sphereWithMouthPattern, sphereWithFacePattern, cubeWithButtonsPattern, stylizedHeadPattern, lowPolyTreePattern, tablePattern, chairPattern, bottlePattern, containerPattern, type PatternInfo, type RecipeSpec } from "./patterns.js";
export { compareAgainstPlan, analyzeSilhouette, projectedSilhouetteBBox, plannedPartSize, type ComparisonLite, type ViewComparisonLite, type SilhouetteMetrics, type SilhouetteRender } from "./compare.js";
export {
  PHOTO_METRICS,
  PHOTO_JUDGE_SYSTEM,
  buildPhotoComparisonPrompt,
  parsePhotoComparison,
  photoRecommendation,
  runPhotoComparison,
  type PhotoMetric,
  type PhotoComparisonReport,
} from "./photo-compare.js";
export { ReferenceCache, sharedReferenceCache, resetSharedReferenceCache, manifestCacheKey, canonicalJson, type CachedReconstruction, type CacheStats } from "./cache.js";
export { buildReport, type ReconstructionReport, type StageTimings } from "./report.js";
export { refineReconstruction, type RefineInput, type RefineOutput, type RefineIteration, type RefineSummary, type RefineGate } from "./refine.js";

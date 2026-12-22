// @yuika/sculpt, D174: subpath browser-safe "./web" — permukaan API untuk
// viewer web (SculptTab). Hanya modul murni + manifold-3d (WASM jalan di
// browser via ESM import). TIDAK mengekspor renderScene/buildSculpt:
// render PNG memakai node:zlib (path Node core). Invariant tetap sama:
// viewer web mengevaluasi source dengan kernel YANG SAMA dengan tools
// asset3d_* server → "preview = export".
export { SculptError, evalSculpt, type EvalResult, type PartResult, type ResolvedMat } from "./eval.js";
export { parseSculpt } from "./parse.js";
export { writeGlb } from "./glb.js";
export { applyPose, poseNodeMatrix, resolvePoses, type ResolvedPose } from "./pose.js";
export { sceneFacts, type SceneFacts } from "./facts.js";
export { resolveLights, STUDIO_DEFAULTS, type AmbientLight, type Dir3, type DirLight, type ResolvedLights } from "./lights.js";
// D204: rasterizer murni untuk browser — "export view = render beneran"
// (tanpa writePng/node:zlib; PNG di-encode browser via canvas).
export { rasterizeScene, type RasterResult } from "./raster.js";
// D210: strategy layer kamera (murni, browser-safe — dipakai viewer web
// untuk preset sudut pandang yang sama dengan tools server).
export { planCameraProfile, type PlannedCamera } from "./strategy.js";
export {
  type ArgValue,
  LIGHT_SLOTS,
  type LightDef,
  type LightSlot,
  type MatAttr,
  type ParseIssue,
  type ParseResult,
  type Pt2,
  type RenderOpts,
  type RenderProfile,
  RESERVED_KEYWORDS,
  type SculptDoc,
  type Vec3,
} from "./model.js";

// @yuika/sculpt, D174: subpath browser-safe "./web" — permukaan API untuk
// viewer web (SculptTab). Hanya modul murni + manifold-3d (WASM jalan di
// browser via ESM import). TIDAK mengekspor renderScene/buildSculpt:
// render PNG memakai node:zlib (path Node core). Invariant tetap sama:
// viewer web mengevaluasi source dengan kernel YANG SAMA dengan tools
// asset3d_* server → "preview = export".
export { SculptError, evalSculpt, type EvalResult, type PartResult, type ResolvedMat } from "./eval.js";
export { parseSculpt } from "./parse.js";
export { writeGlb } from "./glb.js";
export { sceneFacts, type SceneFacts } from "./facts.js";
export {
  type ArgValue,
  type MatAttr,
  type ParseIssue,
  type ParseResult,
  type Pt2,
  type RenderOpts,
  RESERVED_KEYWORDS,
  type SculptDoc,
  type Vec3,
} from "./model.js";

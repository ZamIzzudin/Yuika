// @yuika/sculpt, D173: Sculpt Studio kernel — in-process, zero-GPU,
// deterministik. DSL `.sculpt` → GLB + PNG studio render + facts.
// Lisensi bersih: satu-satunya dep geometri = manifold-3d (Apache-2.0).
// Public API dipakai @yuika/core (tools asset3d_*) — D174 web viewer akan
// memakai subpath node-free.
import { type EvalResult, evalSculpt, SculptError } from "./eval.js";
import { sceneFacts, type SceneFacts } from "./facts.js";
import { writeGlb } from "./glb.js";
import { type Vec3 } from "./model.js";
import { parseSculpt } from "./parse.js";
import { renderScene } from "./render.js";

export {
  SculptError,
  evalSculpt,
  getRawModule,
  type EvalResult,
  type PartResult,
  type ResolvedMat,
} from "./eval.js";
export { parseSculpt } from "./parse.js";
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
export { writeGlb } from "./glb.js";
// D200: pose statis (variant) — murni, dipakai eval/glb/web.
export { applyPose, poseNodeMatrix, resolvePoses, type ResolvedPose } from "./pose.js";
export { renderScene, type RenderResult } from "./render.js";
// D192: decode PNG (RGB filter-0) dipakai validasi siluet referensi
// (camera-matched check di @yuika/core). Jalur "./web" tetap bebas zlib.
export { decodePngRgb } from "./png.js";
// D174: facts dipindah ke modul murni (facts.ts) supaya subpath "./web"
// (browser-safe) bisa mengekspornya tanpa menarik render/png (node:zlib).
export { sceneFacts, countDegenerateTris, type SceneFacts } from "./facts.js";
// D190 (Batch 4A + 4): quality gate — severity + junction bbox + pass/review/fail.
export { qualityReport, type JunctionInfo, type QualityGate, type QualityIssue, type QualityReport, type Severity } from "./quality.js";

/** Pipeline lengkap: source → parse → eval → GLB + PNG + facts. */
export async function buildSculpt(
  source: string,
): Promise<
  | {
      ok: true;
      eval: EvalResult;
      glb: Uint8Array;
      png: Uint8Array;
      facts: SceneFacts;
    }
  | { ok: false; issues: { line: number; message: string }[] }
> {
  const parsed = parseSculpt(source);
  if (!parsed.doc) return { ok: false, issues: parsed.issues };
  try {
    const ev = await evalSculpt(parsed.doc);
    // D200: GLB = vertex unposed + node matrix pose; PNG = renderParts
    // (pose diterapkan ke salinan). Invariant variant hemat-space.
    const glb = writeGlb(ev.parts, ev.title, ev.joints, ev.poses);
    const rr = await renderScene(ev.renderParts, { ...ev.render, lights: ev.lights });
    return { ok: true, eval: ev, glb, png: rr.png, facts: sceneFacts(ev) };
  } catch (err) {
    if (err instanceof SculptError) {
      return { ok: false, issues: [{ line: 0, message: err.message }] };
    }
    throw err;
  }
}

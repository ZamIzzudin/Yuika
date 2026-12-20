// @yuika/sculpt, D173: Sculpt Studio kernel — in-process, zero-GPU,
// deterministik. DSL `.sculpt` → GLB + PNG studio render + facts.
// Lisensi bersih: satu-satunya dep geometri = manifold-3d (Apache-2.0).
// Public API dipakai @yuika/core (tools asset3d_*) — D174 web viewer akan
// memakai subpath node-free.
import { type EvalResult, evalSculpt, SculptError } from "./eval.js";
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
export { renderScene, type RenderResult } from "./render.js";

export interface SceneFacts {
  title?: string;
  parts: {
    name: string;
    parent?: string;
    tris: number;
    verts: number;
    volumeM3: number;
    areaM2: number;
    bboxMin: Vec3;
    bboxMax: Vec3;
    status: string;
  }[];
  totalTris: number;
  boundsMin: Vec3 | null;
  boundsMax: Vec3 | null;
  heightM: number | null;
  footprintM: number | null;
}

export function sceneFacts(res: EvalResult): SceneFacts {
  const boundsMin: Vec3 | null = res.parts.length
    ? [
        Math.min(...res.parts.map((p) => p.bboxMin[0])),
        Math.min(...res.parts.map((p) => p.bboxMin[1])),
        Math.min(...res.parts.map((p) => p.bboxMin[2])),
      ]
    : null;
  const boundsMax: Vec3 | null = res.parts.length
    ? [
        Math.max(...res.parts.map((p) => p.bboxMax[0])),
        Math.max(...res.parts.map((p) => p.bboxMax[1])),
        Math.max(...res.parts.map((p) => p.bboxMax[2])),
      ]
    : null;
  return {
    title: res.title,
    parts: res.parts.map((p) => ({
      name: p.name,
      parent: p.parent,
      tris: p.tris,
      verts: p.verts,
      volumeM3: Math.round(p.volume * 1e6) / 1e6,
      areaM2: Math.round(p.area * 1e4) / 1e4,
      bboxMin: p.bboxMin.map((v: number) => Math.round(v * 1e4) / 1e4) as Vec3,
      bboxMax: p.bboxMax.map((v: number) => Math.round(v * 1e4) / 1e4) as Vec3,
      status: p.status,
    })),
    totalTris: res.parts.reduce((a, p) => a + p.tris, 0),
    boundsMin: boundsMin?.map((v: number) => Math.round(v * 1e4) / 1e4) as Vec3,
    boundsMax: boundsMax?.map((v: number) => Math.round(v * 1e4) / 1e4) as Vec3,
    heightM: boundsMin && boundsMax ? Math.round((boundsMax[1] - boundsMin[1]) * 1e4) / 1e4 : null,
    footprintM:
      boundsMin && boundsMax
        ? Math.round((boundsMax[0] - boundsMin[0]) * (boundsMax[2] - boundsMin[2]) * 1e4) / 1e4
        : null,
  };
}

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
    const glb = writeGlb(ev.parts, ev.title);
    const rr = await renderScene(ev.parts, ev.render);
    return { ok: true, eval: ev, glb, png: rr.png, facts: sceneFacts(ev) };
  } catch (err) {
    if (err instanceof SculptError) {
      return { ok: false, issues: [{ line: 0, message: err.message }] };
    }
    throw err;
  }
}

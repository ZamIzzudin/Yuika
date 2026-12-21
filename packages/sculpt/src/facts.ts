// @yuika/sculpt, D174: facts scene — modul murni (tanpa dep render/png)
// supaya bisa dipakai dari subpath browser-safe "./web" (viewer web).
import { type EvalResult, type PartResult } from "./eval.js";
import { type Vec3 } from "./model.js";
import { LIGHT_SLOTS, type LightDef } from "./model.js";

export interface SceneFacts {
  title?: string;
  /** D182: slot light yang dioverride dari source (kosong = default studio). */
  lights: string[];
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

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;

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
    lights: LIGHT_SLOTS.filter((s) => (res.lights ?? []).some((l: LightDef) => l.slot === s)),
    parts: res.parts.map((p: PartResult) => ({
      name: p.name,
      parent: p.parent,
      tris: p.tris,
      verts: p.verts,
      volumeM3: Math.round(p.volume * 1e6) / 1e6,
      areaM2: Math.round(p.area * 1e4) / 1e4,
      bboxMin: p.bboxMin.map(r4) as Vec3,
      bboxMax: p.bboxMax.map(r4) as Vec3,
      status: p.status,
    })),
    totalTris: res.parts.reduce((a, p) => a + p.tris, 0),
    boundsMin: boundsMin?.map(r4) as Vec3 | null,
    boundsMax: boundsMax?.map(r4) as Vec3 | null,
    heightM: boundsMin && boundsMax ? r4(boundsMax[1] - boundsMin[1]) : null,
    footprintM:
      boundsMin && boundsMax ? r4((boundsMax[0] - boundsMin[0]) * (boundsMax[2] - boundsMin[2])) : null,
  };
}

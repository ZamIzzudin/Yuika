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
    /** D190 (Batch 4A): diagnostik topologi per part — jujur: metrik yang
     * tidak dihitung bernilai null / "NOT_AVAILABLE", TIDAK difabrikasi. */
    topology: {
      components: number | null;
      /** true = closed 2-manifold (dijamin kernel by construction saat status
       * NoError, BUKAN hasil scan eksplisit); null = part kosong/error. */
      watertight: boolean | null;
      genus: number | null;
      degenerateTris: number | null;
      selfIntersections: "NOT_AVAILABLE";
      seams: "NOT_AVAILABLE";
    };
  }[];
  totalTris: number;
  boundsMin: Vec3 | null;
  boundsMax: Vec3 | null;
  heightM: number | null;
  footprintM: number | null;
  /** D195 (TIER 2 fase 1): mode UV pada export GLB — "planar" (per
   *  part, proyeksi sumbu dominan; tanpa tekstur bitmap). Kontrak
   *  eksplisit: viewer tahu cara membaca TEXCOORD_0 dari file ini. */
  uv: "planar";
  /** D196 (TIER 2): joint graph metadata — STRUKTUR saja (pivot,
   *  axis, limits); kernel TIDAK mendeforasi mesh. Kosong = aset
   *  statis tanpa claim rig. */
  joints: {
    id: string;
    parent: string;
    child: string;
    axis: "x" | "y" | "z";
    limitsDeg: [number, number];
    pivot: Vec3;
  }[];
  /** D200: pose statis ter-resolusi (optional — kosong/tak ada di
   *  scene tanpa pose; viewer pakai ini untuk initial value slider). */
  pose?: {
    joint: string;
    deg: number;
    clamped: boolean;
  }[];
}

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;

/** D190 (Batch 4A): hitung segitiga degenerate (area nol / NaN) dari mesh
 * mentah. Murni dan deterministik — dipakai facts + diuji langsung. */
export function countDegenerateTris(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
): number {
  let n = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t]! * 3;
    const b = indices[t + 1]! * 3;
    const c = indices[t + 2]! * 3;
    const ux = positions[b]! - positions[a]!;
    const uy = positions[b + 1]! - positions[a + 1]!;
    const uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!;
    const vy = positions[c + 1]! - positions[a + 1]!;
    const vz = positions[c + 2]! - positions[a + 2]!;
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const area2 = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (!Number.isFinite(area2) || area2 === 0) n += 1;
  }
  return n;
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
      topology: {
        components: p.components,
        watertight:
          p.status === "NoError" && p.tris > 0 && p.volume > 0 ? true : p.tris > 0 ? false : null,
        genus: p.genus,
        degenerateTris: countDegenerateTris(p.positions, p.indices),
        selfIntersections: "NOT_AVAILABLE",
        seams: "NOT_AVAILABLE",
      },
    })),
    totalTris: res.parts.reduce((a, p) => a + p.tris, 0),
    boundsMin: boundsMin?.map(r4) as Vec3 | null,
    boundsMax: boundsMax?.map(r4) as Vec3 | null,
    heightM: boundsMin && boundsMax ? r4(boundsMax[1] - boundsMin[1]) : null,
    footprintM:
      boundsMin && boundsMax ? r4((boundsMax[0] - boundsMin[0]) * (boundsMax[2] - boundsMin[2])) : null,
    uv: "planar",
    joints: (res.joints ?? []).map((j) => ({
      id: j.id,
      parent: j.parent,
      child: j.child,
      axis: j.axis,
      limitsDeg: j.limitsDeg,
      pivot: j.pivot.map(r4) as Vec3,
    })),
    // D200: pose ter-resolusi (facts kernel; deterministik).
    pose: (res.poses ?? []).map((p) => ({
      joint: p.joint,
      deg: r4(p.deg),
      clamped: p.clamped,
    })),
  };
}

// @yuika/sculpt, D174: facts scene — modul murni (tanpa dep render/png)
// supaya bisa dipakai dari subpath browser-safe "./web" (viewer web).
import { type EvalResult, type PartResult } from "./eval.js";
import { type Vec3 } from "./model.js";
import { LIGHT_SLOTS, RENDER_VERSION, type LightDef } from "./model.js";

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
  uv: "planar" | "box";
  /** D222: ringkasan tex per part (name=pattern@scale, koma); null = tanpa tex. */
  tex: string | null;
  /** D206: versi pipeline render kernel (naik saat gambar acuan
   *  berubah — perbandingan eval lintas versi harus sadar ini). */
  renderVersion: number;
  /** D206: laporan penempatan HEURISTIK dari bbox (panduan agent:
   *  "ada yang melayang, menembus, atau mencuat?") — pendekatan
   *  approx, bukan analisis geometri eksak. */
  placement: {
    note: string;
    floating: string[];
    intersecting: string[];
    outsideParent: string[];
  };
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
  /** D219: ringkasan track anim (tanpa key — hanya struktur). */
  anims?: {
    name: string;
    part: string;
    prop: "rot" | "pos" | "scale";
    keys: number;
    duration: number;
    ease: "linear" | "step" | "in" | "out" | "inout";
  }[];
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

/** D206: heuristik penempatan bbox — jujur approx (bukan analisis
 *  eksak): floating = bbox part di atas tanpa penopang bbox lain
 *  di bawahnya; intersecting = tumpang tindih VOLUME bbox dua part
 *  (bukan sekadar bersentuhan); outsideParent = bbox child tidak
 *  termuat bbox parent. Review cepat agent, bukan ground truth. */
function placementHeuristics(res: EvalResult): SceneFacts["placement"] {
  const parts = res.parts;
  const floating: string[] = [];
  const intersecting: string[] = [];
  const outsideParent: string[] = [];
  const eps = 0.01;
  const overlapXY = (a: PartResult, b: PartResult): number =>
    Math.max(0, Math.min(a.bboxMax[0], b.bboxMax[0]) - Math.max(a.bboxMin[0], b.bboxMin[0])) *
    Math.max(0, Math.min(a.bboxMax[2], b.bboxMax[2]) - Math.max(a.bboxMin[2], b.bboxMin[2]));
  for (const p of parts) {
    const groundY = Math.min(...parts.map((q) => q.bboxMin[1]));
    if (p.bboxMin[1] > groundY + eps) {
      const supported = parts.some(
        (q) => q !== p && overlapXY(p, q) > 1e-6 && q.bboxMax[1] >= p.bboxMin[1] - eps,
      );
      if (!supported) floating.push(p.name);
    }
  }
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]!;
      const b = parts[j]!;
      const vx = Math.min(a.bboxMax[0], b.bboxMax[0]) - Math.max(a.bboxMin[0], b.bboxMin[0]);
      const vy = Math.min(a.bboxMax[1], b.bboxMax[1]) - Math.max(a.bboxMin[1], b.bboxMin[1]);
      const vz = Math.min(a.bboxMax[2], b.bboxMax[2]) - Math.max(a.bboxMin[2], b.bboxMin[2]);
      if (vx > eps && vy > eps && vz > eps) intersecting.push(`${a.name}+${b.name}`);
    }
  }
  for (const p of parts) {
    if (!p.parent) continue;
    const q = parts.find((x) => x.name === p.parent);
    if (!q) continue;
    const inside =
      p.bboxMin[0] >= q.bboxMin[0] - eps &&
      p.bboxMin[1] >= q.bboxMin[1] - eps &&
      p.bboxMin[2] >= q.bboxMin[2] - eps &&
      p.bboxMax[0] <= q.bboxMax[0] + eps &&
      p.bboxMax[1] <= q.bboxMax[1] + eps &&
      p.bboxMax[2] <= q.bboxMax[2] + eps;
    if (!inside) outsideParent.push(p.name);
  }
  return {
    note: "approximate bbox heuristics (not exact geometry analysis)",
    floating,
    intersecting,
    outsideParent,
  };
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
    uv: res.parts.some((p: PartResult) => p.uvMode === "box") ? "box" : "planar",
    // D222: ringkasan tex per part (name=pattern@scale); null = tanpa tex.
    tex: res.parts.some((p: PartResult) => p.tex)
      ? res.parts
          .filter((p: PartResult) => p.tex)
          .map((p: PartResult) => `${p.name}=${p.tex?.pattern}@${p.tex?.scale}`)
          .join(", ")
      : null,
    renderVersion: RENDER_VERSION,
    placement: placementHeuristics(res),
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
    // D219: track anim (ringkas; keys = jumlah, duration = t key terakhir).
    anims: (res.anims ?? []).map((a) => ({
      name: a.name,
      part: a.part,
      prop: a.prop,
      keys: a.keys.length,
      duration: r4(a.keys[a.keys.length - 1]?.t ?? 0),
      ease: a.keys[0]?.ease ?? "linear",
    })),
  };
}

// @yuika/core, D187: reference-to-source builder (plan v1.1 Batch 3,
// section 6 + sprint section 20). ModelingPlan -> source `.sculpt`
// DETERMINISTIK: plan + versi builder sama -> source identik (test
// mengunci). Hanya direktif kernel yang didukung; kebutuhan yang tak
// bisa dipenuhi DILAPORKAN (warnings), tidak dihilangkan diam-diam.
// Semua angka diformat stabil (fixed 4 desimal, tanpa eksponen).
// Konvensi bounds relative (0..1 ruang gambar): x kiri->kanan,
// y BAWAH->ATAS, z depan->belakang.

import type { ModelingPlan, PlannedPart, PlannedPrimitive } from "./types.js";
import type { ScalePolicyResult } from "./planner.js";

/** Nama part yang dilarang: keyword grammar + primitif + reserved. */
const FORBIDDEN_NAMES = new Set([
  "scene", "render", "light", "part", "mat", "pivot", "parent", "none", "true", "false",
  "box", "cyl", "sphere", "torus", "revolve", "extrude",
  "move", "rot", "scale", "mirror", "on", "repeat",
  "anim", "tex", "uv", "bone", "skin",
]);

export interface BuildSculptResult {
  /** Source `.sculpt` lengkap (header komentar + scene + parts). */
  source: string;
  /** Peringatan English: kebutuhan plan yang tidak bisa dipenuhi builder. */
  warnings: string[];
  /** Peta partId -> nama part yang di-emisi (sanitasi nama deterministik). */
  partNames: Record<string, string>;
}

export interface BuildOptions {
  /** Kebijakan skala (default: resolveScalePolicy tidak tersedia di sini;
   *  pemanggil core test/tool memakai hasil resolveScalePolicy). */
  scale?: ScalePolicyResult;
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 10000) / 10000;
  if (Object.is(r, -0)) return "0";
  const s = r.toFixed(4);
  return s.replace(/\.?0+$/, "") || "0";
}

function sanitizeName(id: string, taken: Set<string>): string {
  let base = id.replace(/[^A-Za-z0-9_]/g, "_");
  if (base.length === 0 || /^[0-9]/.test(base)) base = `p_${base}`;
  if (FORBIDDEN_NAMES.has(base)) base = `${base}_2`;
  let candidate = base;
  let i = 2;
  while (taken.has(candidate)) {
    candidate = `${base}_${i}`;
    i++;
  }
  taken.add(candidate);
  return candidate;
}

interface Placement {
  w: number;
  h: number;
  d: number;
  cx: number;
  y0: number;
  cz: number;
}

function placementFor(bounds: PlannedPrimitive["estimatedBounds"], f: { w: number; h: number; d: number }): Placement | undefined {
  if (!bounds) return undefined;
  const { min, max } = bounds;
  const ok = [0, 1, 2].every((i) => Number.isFinite(min[i]) && Number.isFinite(max[i]) && min[i]! <= max[i]!);
  if (!ok) return undefined;
  const w = (max[0]! - min[0]!) * f.w;
  const h = (max[1]! - min[1]!) * f.h;
  const d = (max[2]! - min[2]!) * f.d;
  return {
    w: Math.max(w, 0.01),
    h: Math.max(h, 0.01),
    d: Math.max(d, 0.01),
    cx: ((min[0]! + max[0]!) / 2) * f.w,
    y0: min[1]! * f.h,
    cz: ((min[2]! + max[2]!) / 2) * f.d,
  };
}

function termForPrimitive(
  prim: PlannedPrimitive,
  placement: Placement | undefined,
  fallback: { w: number; h: number; d: number; y: number; prev?: string },
  partId: string,
  warnings: string[],
): string {
  if (placement === undefined) {
    // fallback stack: box sederhana di atas part sebelumnya.
    const w = fallback.w;
    const h = fallback.h;
    const d = fallback.d;
    const box = `box(${fmt(w)}, ${fmt(h)}, ${fmt(d)})`;
    warnings.push(
      `part ${partId}: primitive "${prim.type}" has no relative bounds in the plan; emitted a conservative blockout box stacked on the previous part`,
    );
    return fallback.prev ? `${box}.on(${fallback.prev}, top)` : `${box}.move(0, ${fmt(fallback.y)}, 0)`;
  }
  const { w, h, d, cx, y0, cz } = placement;
  const at = (y: number): string => `.move(${fmt(cx)}, ${fmt(y)}, ${fmt(cz)})`;
  switch (prim.type) {
    case "box":
      return `box(${fmt(w)}, ${fmt(h)}, ${fmt(d)})${at(y0)}`;
    case "cyl":
      return `cyl(${fmt(Math.max(w, d) / 2)}, ${fmt(h)})${at(y0)}`;
    case "sphere": {
      const r = Math.max(w, h, d) / 2;
      // D191: fitur permukaan = ellipsoid via .scale (bounds konsisten:
      // scale_i = boundsSize_i / maxBoundsSize -> sphere isotropik radius
      // max/2 mengisi bounds tepat). y-scale = 1 menjaga anchoring bottom.
      const sc = prim.flattenScale;
      if (
        sc !== undefined &&
        (Math.abs(sc.x - 1) > 1e-4 || Math.abs(sc.y - 1) > 1e-4 || Math.abs(sc.z - 1) > 1e-4)
      ) {
        return `sphere(${fmt(r)}).scale(x=${fmt(sc.x)}, y=${fmt(sc.y)}, z=${fmt(sc.z)})${at(y0)}`;
      }
      return `sphere(${fmt(r)})${at(y0)}`;
    }
    case "torus": {
      const R = Math.max(w, d) / 2;
      const r = R * 0.3;
      if (r >= R) return `cyl(${fmt(R)}, ${fmt(h)})${at(y0)}`;
      return `torus(${fmt(R)}, ${fmt(r)})${at(y0 + r)}`;
    }
    case "revolve":
      warnings.push(
        `part ${partId}: revolve profile points are not encoded in the modeling plan; emitted a conservative cylinder instead (refine the profile in Sculpt Studio)`,
      );
      return `cyl(${fmt(Math.max(w, d) / 2)}, ${fmt(h)})${at(y0)}`;
    case "extrude":
      warnings.push(
        `part ${partId}: extrude profile points are not encoded in the modeling plan; emitted a conservative box instead (refine the profile in Sculpt Studio)`,
      );
      return `box(${fmt(w)}, ${fmt(h)}, ${fmt(d)})${at(y0)}`;
    default:
      warnings.push(`part ${partId}: unknown primitive "${String(prim.type)}"; emitted a conservative box`);
      return `box(${fmt(w)}, ${fmt(h)}, ${fmt(d)})${at(y0)}`;
  }
}

function isMasterMirror(p: PlannedPart): boolean {
  if (p.geometryStrategy !== "mirrored_pair") return false;
  const n = p.name.toLowerCase();
  return n.endsWith("_l") || n.endsWith("_left");
}

function isCounterpartMirror(p: PlannedPart): boolean {
  if (p.geometryStrategy !== "mirrored_pair") return false;
  const n = p.name.toLowerCase();
  return n.endsWith("_r") || n.endsWith("_right");
}

/** Pasangan mirror dari counterpart: nama master (_l/_left). */
function masterNameOf(p: PlannedPart, all: PlannedPart[]): string | undefined {
  const n = p.name.toLowerCase();
  const stem = n.endsWith("_r") ? n.slice(0, -2) : n.endsWith("_right") ? n.slice(0, -6) : undefined;
  if (stem === undefined) return undefined;
  for (const suffix of ["_l", "_left"]) {
    const master = all.find((x) => x.name.toLowerCase() === `${stem}${suffix}`);
    if (master) return master.id;
  }
  return undefined;
}

/** Urutan emisi: parent dulu (topologis), lalu order plan; counterpart
 *  mirror SELALU setelah master. Deterministik. */
function emissionOrder(parts: PlannedPart[]): PlannedPart[] {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const out: PlannedPart[] = [];
  const emitted = new Set<string>();
  const emit = (p: PlannedPart): void => {
    if (emitted.has(p.id)) return;
    if (p.parentId !== undefined) {
      const parent = byId.get(p.parentId);
      if (parent && !emitted.has(p.parentId)) emit(parent);
    }
    if (isCounterpartMirror(p)) {
      const masterId = masterNameOf(p, parts);
      const master = masterId !== undefined ? byId.get(masterId) : undefined;
      if (master && !emitted.has(master.id)) emit(master);
    }
    emitted.add(p.id);
    out.push(p);
  };
  for (const p of parts) emit(p);
  return out;
}

/**
 * Bangun source `.sculpt` dari ModelingPlan. Faktor skala:
 * fx = width/height, fz = depth/height (dari kebijakan skala);
 * bounds relative (0..1) dikalikan faktor lalu ditempatkan absolut.
 */
export function buildSculptSource(plan: ModelingPlan, opts: BuildOptions = {}): BuildSculptResult {
  if (plan.parts.length === 0) throw new Error("modeling plan has no parts; nothing to build");
  const warnings: string[] = [...plan.unsupportedRequirements];
  const scale: ScalePolicyResult = opts.scale ?? {
    heightM: 1,
    widthM: undefined,
    depthM: undefined,
    normalized: true,
    assumption: "scale policy not supplied; normalized 1 m height assumed (NOT measured)",
  };
  const fx = scale.widthM !== undefined && scale.heightM > 0 ? scale.widthM / scale.heightM : 1;
  const fz = scale.depthM !== undefined && scale.heightM > 0 ? scale.depthM / scale.heightM : 1;
  if (scale.widthM === undefined || scale.depthM === undefined) {
    warnings.push("width or depth ratio is unknown in the scale policy; lateral proportions use the height scale (verify against the reference)");
  }

  const f = { w: fx * scale.heightM, h: scale.heightM, d: fz * scale.heightM };
  const taken = new Set<string>();
  const partNames: Record<string, string> = {};
  for (const p of plan.parts) partNames[p.id] = sanitizeName(p.id, taken);

  const ordered = emissionOrder(plan.parts);
  const lines: string[] = [];

  lines.push(`# Generated by Yuika reference-to-source builder (deterministic)`);
  lines.push(`# Reference: ${plan.referenceId} | profile: ${plan.profile} | units: meters (Y-up, bottom anchor)`);
  lines.push(`# ${scale.assumption}`);
  lines.push("");
  lines.push(`scene "${plan.referenceId}"`);
  // D191: render pertama MENCOCOKKAN view referensi (plan.primaryCamera),
  // bukan default hero - aset front-facing dirender front (upgrade v1.2
  // section 8). Rute fast: render presentation tidak ditambah planner.
  lines.push(`render w=960 h=720 az=${fmt(plan.primaryCamera.az)} el=${fmt(plan.primaryCamera.el)}`);
  lines.push("");

  let prevEmitted: string | undefined;
  const fallbackCount = plan.parts.length;
  for (const p of ordered) {
    const name = partNames[p.id]!;
    const isCounterpart = isCounterpartMirror(p);
    const masterId = isCounterpart ? masterNameOf(p, plan.parts) : undefined;
    lines.push(`# part ${p.id} (${p.importance}, strategy ${p.geometryStrategy})`);

    if (isCounterpart && masterId !== undefined) {
      const master = partNames[masterId]!;
      const own = p.primitivePlan[0]?.estimatedBounds;
      if (own !== undefined && p.primitivePlan[0] !== undefined) {
        const placement = placementFor(own, f);
        const masterPlacement = placementFor(plan.parts.find((x) => x.id === masterId)?.primitivePlan[0]?.estimatedBounds, f);
        if (placement && masterPlacement) {
          // mirror(x) membalik sekitar x=0; koreksi ke pusat bounds sendiri.
          const dx = placement.cx + masterPlacement.cx;
          lines.push(`part ${name} = ${master}.mirror(x=1).move(${fmt(dx)}, 0, 0)`);
        } else {
          lines.push(`part ${name} = ${master}.mirror(x=1)`);
        }
      } else {
        lines.push(`part ${name} = ${master}.mirror(x=1)`);
        warnings.push(`part ${p.id}: mirrored counterpart has no bounds; emitted a pure mirror of its master (verify position)`);
      }
      if (p.materialId !== undefined) lines.push(matLine(p, plan, warnings));
      if (p.parentId !== undefined) lines.push(`parent ${partNames[p.parentId] ?? "none"}`);
      lines.push("");
      prevEmitted = name;
      continue;
    }

    const fallbackH = scale.heightM / Math.max(fallbackCount, 1);
    const fallbackW = f.w * 0.5;
    const fallbackD = f.d * 0.5;
    const first = p.primitivePlan[0];
    const placement = first !== undefined ? placementFor(first.estimatedBounds, f) : undefined;
    const fallbackY = placement?.y0 ?? scale.heightM * 0.1;
    const term = first !== undefined
      ? termForPrimitive(first, placement, { w: fallbackW, h: fallbackH, d: fallbackD, y: fallbackY, prev: prevEmitted }, p.id, warnings)
      : `box(${fmt(fallbackW)}, ${fmt(fallbackH)}, ${fmt(fallbackD)}).move(0, ${fmt(fallbackY)}, 0)`;
    if (first === undefined) {
      warnings.push(`part ${p.id}: no primitive plan; emitted a conservative blockout box`);
    }

    // primitif tambahan = boolean union berurutan.
    const extra = p.primitivePlan.slice(1);
    lines.push(`part ${name} = ${term}`);
    for (const prim of extra) {
      const pl = placementFor(prim.estimatedBounds, f);
      const t = termForPrimitive(prim, pl, { w: fallbackW, h: fallbackH, d: fallbackD, y: fallbackY, prev: prevEmitted }, p.id, warnings);
      lines.push(`  + ${t}`);
    }
    if (p.geometryStrategy === "repeated_detail") {
      warnings.push(`part ${p.id}: repeated_detail strategy is not encoded with a repetition count in the plan; a single instance was emitted (add .repeat in Sculpt Studio)`);
    }
    if (p.materialId !== undefined) lines.push(matLine(p, plan, warnings));
    // D196: part yang jadi CHILD joint tidak memancarkan parent
    // statement (hierarki export menggantungnya di bawah node joint;
    // parser menolak kombinasi keduanya).
    const jointChildIds = new Set((plan.joints ?? []).map((j) => j.child));
    if (p.parentId !== undefined && !jointChildIds.has(p.id)) {
      lines.push(`parent ${partNames[p.parentId] ?? "none"}`);
    }
    for (const note of p.notes) {
      if (note.includes("inferred")) lines.push(`# ${note}`);
    }
    lines.push("");
    prevEmitted = name;
  }

  // D196: joint graph metadata — pivot relatif 0..1 dikonversi ke
  // meter pakai faktor skala yang sama dengan bounds part (f).
  if ((plan.joints ?? []).length > 0) {
    lines.push(`# Joints (rig metadata; structure only - the kernel does not deform meshes)`);
    for (const j of plan.joints ?? []) {
      const pv = j.pivot ?? [0.5, 0.5, 0.5];
      const px = pv[0] !== undefined ? pv[0] * f.w : 0;
      const py = pv[1] !== undefined ? pv[1] * f.h : 0;
      const pz = pv[2] !== undefined ? pv[2] * f.d : 0;
      const parentName = partNames[j.parent];
      const childName = partNames[j.child];
      if (parentName === undefined || childName === undefined) {
        warnings.push(`joint ${j.id}: parent/child part is missing from the plan; joint skipped`);
        continue;
      }
      lines.push(
        `joint ${sanitizeName(j.id, taken)} parent=${parentName} child=${childName} axis=${j.axis ?? "y"} min=${fmt(j.limitsDeg?.[0] ?? 0)} max=${fmt(j.limitsDeg?.[1] ?? 0)} x=${fmt(px)} y=${fmt(py)} z=${fmt(pz)}`,
      );
    }
    lines.push("");
  }

  if (plan.assumptions.length > 0) {
    lines.push("# Assumptions:");
    for (const a of plan.assumptions) lines.push(`# - ${a}`);
  }
  if (plan.unsupportedRequirements.length > 0) {
    lines.push("# Unsupported requirements (recorded, not silently omitted):");
    for (const u of plan.unsupportedRequirements) lines.push(`# - ${u}`);
  }
  lines.push("");

  return { source: lines.join("\n"), warnings, partNames };
}

function matLine(p: PlannedPart, plan: ModelingPlan, warnings: string[]): string {
  const mat = plan.materials.find((x) => x.id === p.materialId);
  if (!mat) return "";
  const parts: string[] = [];
  if (mat.color !== undefined) {
    parts.push(`color=${mat.color}`);
  } else {
    warnings.push(`material ${mat.id}: no base color estimate available; part ${p.id} uses the default material color`);
  }
  if (mat.metal !== undefined) parts.push(`metal=${fmt(mat.metal)}`);
  if (mat.rough !== undefined) parts.push(`rough=${fmt(mat.rough)}`);
  if (mat.alpha !== undefined) parts.push(`alpha=${fmt(mat.alpha)}`);
  parts.push(`name="${mat.id}"`);
  return `mat ${parts.join(" ")}`;
}

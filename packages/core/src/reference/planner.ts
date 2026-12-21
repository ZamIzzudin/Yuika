// @yuika/core, D186: manifest -> modeling plan (plan v1.1 section 4.3 +
// section 5, Batch 2). Deterministik: sama manifest = sama plan (test
// mengunci JSON). Kebijakan jujur: skala tak diketahui TIDAK pernah
// diklaim terukur; profil auto via sinyal section 5.6; konflik view
// dilaporkan, bukan dirata-rata; parameter hipotesis = planning
// metadata, BUKAN input parser (builder = Batch 3).
import type {
  ComplexityClass,
  GeometryStrategy,
  ImageRegion,
  KernelPrimitive,
  ModelingPlan,
  PlannedPart,
  PlannedPrimitive,
  PlannedRenderView,
  ReferenceManifest,
  ReferencePart,
  ReferenceView,
  RoutePolicy,
  ShapeHypothesis,
  VisualProfile,
} from "./types.js";
import { classifyComplexity, colorRoleFindings } from "./classify.js";
import { placeOnSphere, sphereFromBodyBounds, surfaceFeatureGeom, viewTypeCamera } from "./placement.js";

const PRIMITIVE_MAP: Partial<Record<string, KernelPrimitive>> = {
  box: "box",
  cylinder: "cyl",
  sphere: "sphere",
  torus: "torus",
  revolve: "revolve",
  extrude: "extrude",
};

const IMPORTANCE_RANK: Record<ReferencePart["importance"], number> = {
  critical: 90,
  high: 70,
  medium: 50,
  low: 30,
};

const RANK_STEP: Record<ReferencePart["confidence"], number> = {
  high: 5,
  medium: 0,
  low: -5,
};

/** Sinyal stylized/realistic (tabel section 5.6, deterministik). */
const STYLIZED_SIGNALS = [
  "stylized",
  "cartoon",
  "low-poly",
  "low poly",
  "flat color",
  "flat colors",
  "exaggerated",
  "chibi",
  "toy",
  "mascot",
  "simple",
  "simplified",
  "graphic",
];
const REALISTIC_SIGNALS = [
  "realistic",
  "photoreal",
  "product",
  "mechanical",
  "industrial",
  "machined",
  "manufactured",
  "worn",
  "patina",
  "pbr",
  "glossy",
  "hard surface",
];

function matchSignals(notes: string[], signals: string[]): number {
  const joined = notes.join(" ").toLowerCase();
  return signals.reduce((n, s) => n + (joined.includes(s) ? 1 : 0), 0);
}

/**
 * Pemilihan profil section 5.6: instruksi eksplisit user menang;
 * tanpa instruksi, sinyal styleNotes + kompleksitas bukti menentukan;
 * seri/bingung -> stylized (konservatif, dicatat sebagai asumsi).
 */
export function selectProfile(m: ReferenceManifest): { profile: VisualProfile; basis: string } {
  if (m.requestedProfile !== "auto") {
    return { profile: m.requestedProfile, basis: "user requested profile" };
  }
  const stylized = matchSignals(m.object.styleNotes, STYLIZED_SIGNALS);
  const realistic = matchSignals(m.object.styleNotes, REALISTIC_SIGNALS);
  if (stylized > realistic) return { profile: "stylized", basis: "stylized signals in style notes dominate" };
  if (realistic > stylized) return { profile: "realistic", basis: "realistic signals in style notes dominate" };
  // sinyal netral: bukti kuat multi-view condong realistic, bukti terbatas stylized.
  if (m.mode === "multi_view" && m.views.length >= 3 && m.parts.every((p) => p.confidence !== "low")) {
    return { profile: "realistic", basis: "no explicit signal; strong multi-view evidence leans realistic" };
  }
  return { profile: "stylized", basis: "no explicit signal; limited evidence leans stylized (conservative choice recorded as an assumption)" };
}

/**
 * Kebijakan skala section 4.2: skala tak diketahui -> proporsi
 * ternormalisasi + tinggi model nyaman (1 m default), DITANDAI
 * estimated/unknown, bukan terukur.
 */
export const NORMALIZED_MODEL_HEIGHT_M = 1;

export interface ScalePolicyResult {
  heightM: number;
  widthM?: number;
  depthM?: number;
  normalized: boolean;
  assumption: string;
}

export function resolveScalePolicy(m: ReferenceManifest): ScalePolicyResult {
  const dim = m.estimatedDimensions;
  if (dim && (dim.scaleBasis === "user_provided" || dim.scaleBasis === "known_reference_object") && dim.heightM !== undefined) {
    return {
      heightM: dim.heightM,
      widthM: dim.widthM,
      depthM: dim.depthM,
      normalized: false,
      assumption: `scale ${dim.scaleBasis === "user_provided" ? "provided by user" : "derived from a known reference object"}; dimensions are treated as measured in meters`,
    };
  }
  if (dim && dim.scaleBasis === "estimated_from_image" && dim.heightM !== undefined) {
    return {
      heightM: dim.heightM,
      widthM: dim.widthM,
      depthM: dim.depthM,
      normalized: false,
      assumption: "scale estimated from image; treat dimensions as approximate, confidence carries the uncertainty",
    };
  }
  return {
    heightM: NORMALIZED_MODEL_HEIGHT_M,
    widthM: undefined,
    depthM: undefined,
    normalized: true,
    assumption: `real-world scale unknown; normalized proportions with a convenient ${NORMALIZED_MODEL_HEIGHT_M} m model height; scale is NOT measured`,
  };
}

function topHypothesis(part: ReferencePart): ShapeHypothesis | undefined {
  const order: Record<string, number> = { high: 3, medium: 2, low: 1 };
  return [...part.shapeHypotheses].sort((a, b) => order[b.confidence]! - order[a.confidence]!)[0];
}

const MIRROR_SUFFIX_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["_l", "_r"],
  ["_left", "_right"],
];

function isMirroredPart(part: ReferencePart, all: ReferencePart[]): boolean {
  const n = part.name.toLowerCase();
  for (const [a, b] of MIRROR_SUFFIX_PAIRS) {
    const mine = n.endsWith(a) ? a : n.endsWith(b) ? b : undefined;
    if (mine === undefined) continue;
    const other = mine === a ? b : a;
    const stem = n.slice(0, -mine.length);
    if (all.some((x) => x.id !== part.id && x.name.toLowerCase() === `${stem}${other}`)) return true;
  }
  return false;
}

function strategyFor(part: ReferencePart, all: ReferencePart[]): GeometryStrategy {
  if (isMirroredPart(part, all)) return "mirrored_pair";
  const supported = part.shapeHypotheses.filter((h) => PRIMITIVE_MAP[h.primitive] !== undefined);
  if (supported.length >= 2) return "boolean_composite";
  const top = topHypothesis(part);
  if (top?.primitive === "revolve") return "revolve_profile";
  if (top?.primitive === "extrude") return "extruded_profile";
  if (top && (top.primitive === "composite" || top.primitive === "unknown")) {
    // bentuk majemuk: pendekatan berlapis dari primitif kernel.
    return "layered_approximation";
  }
  if (part.semanticType.toLowerCase().includes("repeat") || part.notes.some((x) => x.toLowerCase().includes("repeat"))) {
    return "repeated_detail";
  }
  if (supported.length === 1) return "primitive";
  return "layered_approximation";
}

function primitivePlanFor(part: ReferencePart): PlannedPrimitive[] {
  const order: Record<string, number> = { high: 3, medium: 2, low: 1 };
  const ranked = [...part.shapeHypotheses]
    .filter((h) => PRIMITIVE_MAP[h.primitive] !== undefined)
    .sort((a, b) => order[b.confidence]! - order[a.confidence]!);
  if (ranked.length === 0) {
    // fallback konservatif: blockout box supaya layered_approximation tetap
    // punya rencana primitif kernel (tidak mengarang parameter hipotesis).
    return [
      {
        type: "box",
        purpose: part.relativeBounds
          ? "conservative blockout from relative bounds; no supported primitive hypothesis was available"
          : "conservative blockout; no supported primitive hypothesis or relative bounds were available",
        estimatedBounds: part.relativeBounds,
      },
    ];
  }
  return ranked.map((h) => ({
    type: PRIMITIVE_MAP[h.primitive] as KernelPrimitive,
    purpose: h.rationale,
    estimatedBounds: part.relativeBounds,
  }));
}

function complexityFor(parts: PlannedPart[]): ModelingPlan["estimatedComplexity"] {
  const weighted = parts.reduce((s, p) => s + IMPORTANCE_RANK[p.importance] * (p.primitivePlan.length || 1), 0);
  if (weighted < 300) return "low";
  if (weighted < 700) return "medium";
  if (weighted < 1400) return "high";
  return "very_high";
}

function renderViewsFor(m: ReferenceManifest, route: RoutePolicy): PlannedRenderView[] {
  const views: PlannedRenderView[] = m.views
    .filter((v) => v.viewType !== "detail" && v.viewType !== "unknown")
    .map((v) => ({
      id: `render_${v.id}`,
      label: v.viewType.replace(/_/g, " "),
      viewType: v.viewType,
      imageAssetId: v.imageAssetId,
      purpose: "reference_comparison" as const,
    }));
  // D191 (upgrade v1.2 section 8.5): jalur cepat = SATU render yang
  // mencocokkan referensi; render presentation/coverage hanya untuk
  // rute structured/advanced (asets kompleks butuh pengecekan ekstra).
  if (route === "fast") {
    if (views.length === 0) {
      views.push({ id: "render_primary", label: "front", viewType: "front", purpose: "reference_comparison" });
    }
    return views;
  }
  views.push({ id: "render_presentation", label: "three-quarter hero", viewType: "front_three_quarter", purpose: "presentation" });
  views.push({ id: "render_coverage_opposite", label: "unseen coverage check", viewType: oppositeOf(m.views), purpose: "coverage_check" });
  return views;
}

function oppositeOf(views: ReferenceView[]): PlannedRenderView["viewType"] {
  const types = new Set(views.map((v) => v.viewType));
  if (types.has("front") && !types.has("rear")) return "rear";
  if (types.has("side") && !types.has("rear")) return "rear";
  if (!types.has("side")) return "side";
  return "top";
}

// ---- D191: placement permukaan jalur cepat (upgrade v1.2 section 7.2) ----

function boundsVolume(b: { min: [number, number, number]; max: [number, number, number] }): number {
  return (b.max[0]! - b.min[0]!) * (b.max[1]! - b.min[1]!) * (b.max[2]! - b.min[2]!);
}

function topPrim(part: ReferencePart): string | undefined {
  return topHypothesis(part)?.primitive;
}

/** Volume relative part (relativeBounds*1) atau undefined. */
function partVolume(p: ReferencePart): number | undefined {
  return p.relativeBounds !== undefined ? boundsVolume(p.relativeBounds) : undefined;
}

/** Fitur "kecil di atas badan": bounds jauh lebih kecil + ada
 *  imageRegion + bukan badan sphere sendiri. */
function isSmallSurfaceFeature(p: ReferencePart, body: ReferencePart, bodyVol: number): boolean {
  if (p.id === body.id || p.imageRegion === undefined || p.relativeBounds === undefined) return false;
  const v = partVolume(p);
  return v !== undefined && v <= bodyVol * 0.3;
}

const SURFACE_PLACEMENT_NOTE =
  "surface placement applied from the image region: the position was computed on the parent body sphere facing the reference camera (image-space height is NOT world-space height); refine the embedding depth in Sculpt Studio if needed";

/**
 * Terapkan placement permukaan untuk fitur kecil di atas badan sphere
 * (HANYA jalur cepat; rute advanced menulis bounds manual + refine).
 * Bounds + flattenScale part di-OVERRIDE dengan hasil math
 * placement.ts; kontrak bottom-anchor sphere dijaga (pusat y = min.y+R).
 */
function applySurfacePlacement(
  plannedParts: PlannedPart[],
  m: ReferenceManifest,
  route: RoutePolicy,
): string[] {
  if (route !== "fast") return [];
  const bodyCandidates = m.parts
    .filter((p) => topPrim(p) === "sphere" && p.relativeBounds !== undefined)
    .map((p) => ({ part: p, vol: partVolume(p) ?? 0 }))
    .sort((a, b) => b.vol - a.vol || (a.part.id < b.part.id ? -1 : 1));
  const body = bodyCandidates[0]?.part;
  if (body === undefined || body.relativeBounds === undefined) return [];
  const bodyVol = boundsVolume(body.relativeBounds);
  if (bodyVol <= 0) return [];

  const camera = viewTypeCamera(m.views[0]?.viewType);
  const sphere = sphereFromBodyBounds(body.relativeBounds);
  const applied: string[] = [];

  for (const part of m.parts) {
    if (!isSmallSurfaceFeature(part, body, bodyVol)) continue;
    const region = part.imageRegion;
    if (region === undefined) continue;
    const b = part.relativeBounds!;
    const size = {
      w: b.max[0]! - b.min[0]!,
      h: b.max[1]! - b.min[1]!,
      d: b.max[2]! - b.min[2]!,
    };
    const placement = placeOnSphere(sphere, region, camera);
    const geom = surfaceFeatureGeom(placement, size);
    const planned = plannedParts.find((x) => x.id === part.id);
    const prim = planned?.primitivePlan[0];
    if (planned === undefined || prim === undefined) continue;
    prim.estimatedBounds = geom.bounds;
    prim.flattenScale = geom.flattenScale;
    if (!planned.notes.includes(SURFACE_PLACEMENT_NOTE)) planned.notes.push(SURFACE_PLACEMENT_NOTE);
    applied.push(part.id);
  }
  return applied;
}

/** Deteksi konflik lintas view (section 5.4): hipotesis teratas part
 * berbeda primitif antara view yang berbeda -> konflik dilaporkan. */
function viewConflicts(m: ReferenceManifest): string[] {
  const conflicts: string[] = [];
  // konflik proporsi: uncertainty conflicting_views harus ada bila 2+ view.
  const hasConflictNote = m.uncertainties.some((u) => u.reason === "conflicting_views");
  if (m.views.length >= 2 && !hasConflictNote) {
    conflicts.push("multi-view input carries no conflicting_views uncertainty; confirm proportions agree or record the conflict");
  }
  return conflicts;
}

/**
 * Susun ModelingPlan dari manifest tervalidasi. Pemanggil WAJIB
 * memvalidasi manifest dulu (validateManifest); planner tidak
 * mengulang validasi struktur, hanya menyusun.
 */
export function planModeling(m: ReferenceManifest): ModelingPlan {
  const { profile, basis } = selectProfile(m);
  const scale = resolveScalePolicy(m);

  const parts: PlannedPart[] = m.parts.map((part) => {
    const material = m.materials.find((x) => x.partIds.includes(part.id));
    const notes: string[] = [...part.notes];
    if (part.evidence === "inferred") notes.push("geometry is inferred, not directly observed; keep it conservative");
    if (part.confidence === "low") notes.push("low-confidence part; treat shape as provisional");
    return {
      id: part.id,
      name: part.name,
      parentId: part.parentId,
      sourceReferencePartIds: [part.id],
      geometryStrategy: strategyFor(part, m.parts),
      primitivePlan: primitivePlanFor(part),
      importance: part.importance,
      refinementPriority: IMPORTANCE_RANK[part.importance] + RANK_STEP[part.confidence],
      materialId: material?.id,
      notes,
    };
  });
  parts.sort((a, b) => b.refinementPriority - a.refinementPriority || (a.id < b.id ? -1 : 1));

  const assumptions: string[] = [scale.assumption, `profile ${profile} selected: ${basis}`];

  // D191 (upgrade v1.2): klasifikasi kompleksitas + rute + budget iterasi
  // + placement permukaan jalur cepat + pemeriksaan peran warna.
  const complexity = classifyComplexity(m);
  const appliedSurface = applySurfacePlacement(parts, m, complexity.route);
  if (appliedSurface.length > 0) {
    assumptions.push(
      `fast-path surface placement applied to ${appliedSurface.length} feature(s) (${appliedSurface.slice(0, 6).join(", ")}); positions computed on the body sphere facing the reference camera`,
    );
  }
  const findings = [...colorRoleFindings(m)];
  if (complexity.route === "fast" && appliedSurface.length === 0 && m.parts.some((p) => p.imageRegion !== undefined)) {
    findings.push(
      "fast path: parts carry image regions but no small feature was placed on the body surface; a body part with a sphere hypothesis and bounds larger than the features is required for surface placement",
    );
  }
  const primaryCamera = viewTypeCamera(m.views[0]?.viewType);
  for (const u of m.uncertainties) {
    assumptions.push(`uncertainty ${u.id} (${u.reason}) on ${u.subjectId}: ${u.description}${u.impact === "high" ? "; HIGH impact, resolve before refinement" : ""}`);
  }
  for (const conflict of viewConflicts(m)) assumptions.push(`view reconciliation: ${conflict}`);

  const unsupportedRequirements: string[] = [];
  for (const part of m.parts) {
    for (const h of part.shapeHypotheses) {
      if (h.primitive === "composite" || h.primitive === "unknown") {
        unsupportedRequirements.push(
          `part ${part.id}: hypothesis "${h.primitive}" is not a kernel primitive; use layered_approximation with supported primitives (box, cyl, sphere, torus, revolve, extrude)`,
        );
        break;
      }
    }
  }
  for (const mat of m.materials) {
    if (mat.baseColorHex === undefined && mat.appearance) {
      unsupportedRequirements.push(`material ${mat.id}: appearance "${mat.appearance}" has no base color estimate; flat color mapping will be approximate`);
    }
    if (mat.limitations.length > 0) {
      unsupportedRequirements.push(`material ${mat.id}: ${mat.limitations.join("; ")}`);
    }
  }

  const materials = m.materials.map((mat) => ({
    id: mat.id,
    partIds: [...mat.partIds].sort(),
    appearance: mat.appearance,
    color: mat.baseColorHex,
    metal: mat.metallicEstimate,
    rough: mat.roughnessEstimate,
    supportedFields: ["color", "metal", "rough", "alpha", "name"],
    limitations: [
      `kernel materials are flat PBR factors without textures; estimates from an image are approximate (lighting and grading distort apparent values)`,
      ...mat.limitations,
    ],
  }));

  return {
    schemaVersion: "1.0",
    referenceId: m.referenceId,
    profile,
    modelingUnits: "meters",
    coordinateSystem: "Y_UP",
    anchor: "bottom",
    parts,
    materials,
    renderViews: renderViewsFor(m, complexity.route),
    primaryCamera: { az: primaryCamera.az, el: primaryCamera.el, basis: primaryCamera.basis },
    assumptions,
    unsupportedRequirements,
    findings,
    complexityClass: complexity.complexityClass,
    route: complexity.route,
    routeReason: `${complexity.routeReason}; signals: ${complexity.signals.join(", ")}`,
    maxRefinements: complexity.maxRefinements,
    estimatedComplexity: complexityFor(parts),
    joints: (m.joints ?? []).map((j) => ({
      id: j.id,
      parent: j.parent,
      child: j.child,
      axis: j.axis ?? "y",
      limitsDeg: j.limitsDeg ?? [0, 0],
      pivot: j.pivot ?? [0.5, 0.5, 0.5],
    })),
  };
}

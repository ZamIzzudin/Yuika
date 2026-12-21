// @yuika/core, D186: manifest validator (plan v1.1 Batch 2) - "Invalid
// manifests fail validation with actionable errors". Semua error
// ber-path + bahasa English; ambigu/ilegal DITOLAK, bukan dibisukan.
import {
  REFERENCE_VIEW_TYPES,
  SCALE_BASIS,
  SHAPE_PRIMITIVES,
  UNCERTAINTY_REASONS,
} from "./types.js";
import type {
  ConfidenceLevel,
  EvidenceKind,
  Importance,
  ManifestValidationResult,
  ReferenceManifest,
  ValidationError,
} from "./types.js";

const CONFIDENCE: ReadonlySet<string> = new Set(["high", "medium", "low"]);
const EVIDENCE: ReadonlySet<string> = new Set(["observed", "inferred", "user_specified"]);
const IMPORTANCE: ReadonlySet<string> = new Set(["critical", "high", "medium", "low"]);
const HEX = /^#[0-9a-fA-F]{6}$/;

const err = (errors: ValidationError[], path: string, message: string): void => {
  errors.push({ path, message });
};

function isFiniteNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

function checkBounds(errors: ValidationError[], path: string, b: { min: [number, number, number]; max: [number, number, number] }): void {
  for (let i = 0; i < 3; i++) {
    const lo = b.min[i] as number | undefined;
    const hi = b.max[i] as number | undefined;
    if (lo === undefined || hi === undefined || !isFiniteNumber(lo) || !isFiniteNumber(hi)) {
      err(errors, `${path}.min[${i}]`, "bounds must be finite numbers");
    } else if (lo > hi) {
      err(errors, `${path}.min[${i}]`, `min ${lo} is greater than max ${hi}; bounds are inverted`);
    }
  }
}

/** Validasi struktur manifest penuh; deterministik, tanpa throw. */
export function validateManifest(m: ReferenceManifest): ManifestValidationResult {
  const errors: ValidationError[] = [];

  if (m.schemaVersion !== "1.0") err(errors, "schemaVersion", `expected "1.0", got ${JSON.stringify(m.schemaVersion)}`);
  if (!m.referenceId) err(errors, "referenceId", "referenceId must be a non-empty string");
  if (m.mode !== "single_image" && m.mode !== "multi_view") err(errors, "mode", "mode must be single_image or multi_view");
  if (m.requestedProfile !== "auto" && m.requestedProfile !== "stylized" && m.requestedProfile !== "realistic") {
    err(errors, "requestedProfile", "requestedProfile must be stylized, realistic, or auto");
  }
  if (m.selectedProfile !== "stylized" && m.selectedProfile !== "realistic") {
    err(errors, "selectedProfile", "selectedProfile must be stylized or realistic");
  }

  // object block
  if (!m.object?.label) err(errors, "object.label", "object label must be a non-empty string");
  if (!Array.isArray(m.object?.styleNotes)) err(errors, "object.styleNotes", "styleNotes must be an array");
  if (typeof m.object?.category !== "string" || !m.object.category) err(errors, "object.category", "object category must be a non-empty string");

  // views
  const viewIds = new Set<string>();
  if (!Array.isArray(m.views) || m.views.length === 0) {
    err(errors, "views", "manifest requires at least one reference view");
  } else {
    if (m.mode === "single_image" && m.views.length > 1) {
      err(errors, "views", `mode is single_image but ${m.views.length} views are present; use multi_view or merge views`);
    }
    if (m.mode === "multi_view" && m.views.length < 2) {
      err(errors, "views", "mode is multi_view but fewer than 2 views are present; use single_image");
    }
  }
  for (const [i, v] of (m.views ?? []).entries()) {
    const p = `views[${i}]`;
    if (!v.id) err(errors, `${p}.id`, "view id must be a non-empty string");
    else if (viewIds.has(v.id)) err(errors, `${p}.id`, `duplicate view id "${v.id}"`);
    else viewIds.add(v.id);
    if (!v.imageAssetId) err(errors, `${p}.imageAssetId`, "imageAssetId must be a non-empty string");
    if (!REFERENCE_VIEW_TYPES.includes(v.viewType)) err(errors, `${p}.viewType`, `unknown viewType "${v.viewType}"; expected one of ${REFERENCE_VIEW_TYPES.join(", ")}`);
    if (!CONFIDENCE.has(v.confidence)) err(errors, `${p}.confidence`, "confidence must be high, medium, or low");
    if (new Set(v.visiblePartIds).size !== v.visiblePartIds.length) err(errors, `${p}.visiblePartIds`, "visiblePartIds contains duplicates");
    if (new Set(v.occludedPartIds).size !== v.occludedPartIds.length) err(errors, `${p}.occludedPartIds`, "occludedPartIds contains duplicates");
    const overlap = v.visiblePartIds.filter((x) => v.occludedPartIds.includes(x));
    if (overlap.length > 0) err(errors, `${p}.visiblePartIds`, `part(s) ${overlap.join(", ")} are both visible and occluded in view "${v.id}"; a part cannot be both in one view`);
  }


  // parts
  const partIds = new Set<string>();
  if (!Array.isArray(m.parts) || m.parts.length === 0) {
    err(errors, "parts", "manifest requires at least one reference part");
  }
  for (const [i, part] of (m.parts ?? []).entries()) {
    const p = `parts[${i}]`;
    if (!part.id) err(errors, `${p}.id`, "part id must be a non-empty string");
    else if (partIds.has(part.id)) err(errors, `${p}.id`, `duplicate part id "${part.id}"`);
    else partIds.add(part.id);
    if (!part.name) err(errors, `${p}.name`, `part "${part.id}" must have a non-empty name`);
    if (!part.semanticType) err(errors, `${p}.semanticType`, `part "${part.id}" must have a semanticType`);
    if (!IMPORTANCE.has(part.importance)) err(errors, `${p}.importance`, `part "${part.id}" importance must be critical, high, medium, or low`);
    if (!EVIDENCE.has(part.evidence)) err(errors, `${p}.evidence`, `part "${part.id}" evidence must be observed, inferred, or user_specified`);
    if (!CONFIDENCE.has(part.confidence)) err(errors, `${p}.confidence`, `part "${part.id}" confidence must be high, medium, or low`);
    if (part.parentId === part.id) err(errors, `${p}.parentId`, `part "${part.id}" cannot be its own parent`);
    if (!Array.isArray(part.shapeHypotheses) || part.shapeHypotheses.length === 0) {
      err(errors, `${p}.shapeHypotheses`, `part "${part.id}" requires at least one shape hypothesis`);
    }
    for (const [j, h] of (part.shapeHypotheses ?? []).entries()) {
      if (!SHAPE_PRIMITIVES.includes(h.primitive)) err(errors, `${p}.shapeHypotheses[${j}].primitive`, `unknown primitive "${h.primitive}"`);
      if (!CONFIDENCE.has(h.confidence)) err(errors, `${p}.shapeHypotheses[${j}].confidence`, "confidence must be high, medium, or low");
      if (!h.rationale) err(errors, `${p}.shapeHypotheses[${j}].rationale`, "each hypothesis needs a rationale string");
    }
    if (part.relativeBounds) checkBounds(errors, `${p}.relativeBounds`, part.relativeBounds);
    // D191 (upgrade v1.2 section 5.1 Stage D): region gambar opsional per
    // part. u,v,w,h 0..1; angleDeg finite. Konvensi v BAWAH->ATAS.
    if (part.imageRegion !== undefined) {
      const r = part.imageRegion;
      const rp = `${p}.imageRegion`;
      for (const k of ["u", "v", "w", "h"] as const) {
        const v = r[k];
        if (!isFiniteNumber(v) || v < 0 || v > 1) {
          err(errors, `${rp}.${k}`, `${k} must be a number within 0..1 (region is object-relative; v is bottom-up)`);
        }
      }
      if (r.w === 0 || r.h === 0) err(errors, `${rp}`, "region w and h must be positive");
      if (r.angleDeg !== undefined && !isFiniteNumber(r.angleDeg)) {
        err(errors, `${rp}.angleDeg`, "angleDeg must be a finite number when present");
      }
    }
  }
  for (const [i, part] of (m.parts ?? []).entries()) {
    if (part.parentId !== undefined && !partIds.has(part.parentId)) {
      err(errors, `parts[${i}].parentId`, `part "${part.id}" references unknown parent "${part.parentId}"`);
    }
  }
  // cycle detection (parent chain)
  for (const part of m.parts ?? []) {
    const seen = new Set<string>([part.id]);
    let cur: string | undefined = part.parentId;
    while (cur !== undefined) {
      if (seen.has(cur)) {
        err(errors, "parts.parentId", `parent chain of part "${part.id}" contains a cycle`);
        break;
      }
      seen.add(cur);
      const next = m.parts.find((x) => x.id === cur);
      cur = next?.parentId;
    }
  }

  // dimensions
  const dim = m.estimatedDimensions;
  if (dim !== undefined) {
    if (!SCALE_BASIS.includes(dim.scaleBasis)) err(errors, "estimatedDimensions.scaleBasis", `unknown scaleBasis "${dim.scaleBasis}"`);
    if (!CONFIDENCE.has(dim.confidence)) err(errors, "estimatedDimensions.confidence", "confidence must be high, medium, or low");
    for (const k of ["widthM", "heightM", "depthM"] as const) {
      const v = dim[k];
      if (v !== undefined && (!isFiniteNumber(v) || v <= 0)) err(errors, `estimatedDimensions.${k}`, `${k} must be a positive finite number when present`);
    }
    if (dim.scaleBasis === "unknown" && dim.widthM !== undefined && dim.heightM !== undefined) {
      err(errors, "estimatedDimensions.scaleBasis", "scaleBasis is unknown but concrete dimensions are claimed; unknown scale must never be presented as measured");
    }
  }

  // D196: joints (opsional) — validasi struktur rig metadata.
  if (m.joints !== undefined) {
    if (!Array.isArray(m.joints)) {
      err(errors, "joints", "joints must be an array when present");
    } else {
      const jointIds = new Set<string>();
      const childSeen = new Map<string, string>();
      for (const [i, j] of m.joints.entries()) {
        const p = `joints[${i}]`;
        if (!j.id) err(errors, `${p}.id`, "joint id must be a non-empty string");
        else if (jointIds.has(j.id)) err(errors, `${p}.id`, `duplicate joint id "${j.id}"`);
        else jointIds.add(j.id);
        if (!partIds.has(j.parent)) {
          err(errors, `${p}.parent`, `joint "${j.id}" parent "${j.parent}" is not a declared part id`);
        }
        if (!partIds.has(j.child)) {
          err(errors, `${p}.child`, `joint "${j.id}" child "${j.child}" is not a declared part id`);
        }
        if (j.parent === j.child) {
          err(errors, `${p}`, `joint "${j.id}" cannot connect a part to itself`);
        }
        if (j.axis !== undefined && j.axis !== "x" && j.axis !== "y" && j.axis !== "z") {
          err(errors, `${p}.axis`, `joint "${j.id}" axis must be x, y, or z`);
        }
        if (j.limitsDeg !== undefined) {
          const [lo, hi] = j.limitsDeg;
          if (!isFiniteNumber(lo) || !isFiniteNumber(hi) || lo > hi) {
            err(errors, `${p}.limitsDeg`, `joint "${j.id}" limitsDeg must be [min, max] with min <= max`);
          } else if (Math.abs(lo) > 360 || Math.abs(hi) > 360) {
            err(errors, `${p}.limitsDeg`, `joint "${j.id}" limitsDeg must stay within -360..360 degrees`);
          }
        }
        if (j.pivot !== undefined) {
          for (const k of [0, 1, 2] as const) {
            const v = j.pivot[k];
            if (!isFiniteNumber(v) || v < 0 || v > 1) {
              err(errors, `${p}.pivot`, `joint "${j.id}" pivot must be relative object coordinates within 0..1 per axis`);
              break;
            }
          }
        }
        if (childSeen.has(j.child)) {
          err(errors, `${p}`, `part "${j.child}" is the child of more than one joint ("${childSeen.get(j.child)}" and "${j.id}")`);
        }
        childSeen.set(j.child, j.id);
      }
    }
  }
  // materials
  // D191 (section 5.1 Stage C): warna dominan opsional di object.
  if (m.object.dominantColorHex !== undefined && !HEX.test(m.object.dominantColorHex)) {
    err(errors, "object.dominantColorHex", `dominantColorHex "${m.object.dominantColorHex}" is not a #rrggbb hex value`);
  }
  const materialIds = new Set<string>();
  for (const [i, mat] of (m.materials ?? []).entries()) {
    const p = `materials[${i}]`;
    if (!mat.id) err(errors, `${p}.id`, "material id must be a non-empty string");
    else if (materialIds.has(mat.id)) err(errors, `${p}.id`, `duplicate material id "${mat.id}"`);
    else materialIds.add(mat.id);
    if (!Array.isArray(mat.partIds) || mat.partIds.length === 0) err(errors, `${p}.partIds`, `material "${mat.id}" must list at least one part`);
    for (const pid of mat.partIds ?? []) {
      if (!partIds.has(pid)) err(errors, `${p}.partIds`, `material "${mat.id}" references unknown part "${pid}"`);
    }
    if (!mat.appearance) err(errors, `${p}.appearance`, `material "${mat.id}" must describe its appearance`);
    if (mat.baseColorHex !== undefined && !HEX.test(mat.baseColorHex)) {
      err(errors, `${p}.baseColorHex`, `material "${mat.id}" baseColorHex "${mat.baseColorHex}" is not a #rrggbb hex value`);
    }
    for (const k of ["metallicEstimate", "roughnessEstimate"] as const) {
      const v = mat[k];
      if (v !== undefined && (!isFiniteNumber(v) || v < 0 || v > 1)) err(errors, `${p}.${k}`, `${k} must be within 0..1`);
    }
    if (!EVIDENCE.has(mat.evidence)) err(errors, `${p}.evidence`, `material "${mat.id}" evidence must be observed, inferred, or user_specified`);
    if (!CONFIDENCE.has(mat.confidence)) err(errors, `${p}.confidence`, `material "${mat.id}" confidence must be high, medium, or low`);
  }

  // view<->part references konsisten dua arah
  for (const [i, v] of (m.views ?? []).entries()) {
    for (const pid of v.visiblePartIds) {
      if (!partIds.has(pid)) err(errors, `views[${i}].visiblePartIds`, `view "${v.id}" references unknown part "${pid}"`);
    }
    for (const pid of v.occludedPartIds) {
      if (!partIds.has(pid)) err(errors, `views[${i}].occludedPartIds`, `view "${v.id}" references unknown part "${pid}"`);
    }
  }
  for (const [i, part] of (m.parts ?? []).entries()) {
    for (const vid of part.visibleInViews) {
      if (!viewIds.has(vid)) err(errors, `parts[${i}].visibleInViews`, `part "${part.id}" references unknown view "${vid}"`);
    }
    // konsistensi: part yang dinyatakan visible di view v harus juga di daftar v.
    for (const vid of part.visibleInViews) {
      const v = (m.views ?? []).find((x) => x.id === vid);
      if (v && !v.visiblePartIds.includes(part.id)) {
        err(errors, `parts[${i}].visibleInViews`, `part "${part.id}" claims visibility in view "${vid}" but that view does not list it; fix the view's visiblePartIds`);
      }
    }
  }
  for (const [i, v] of (m.views ?? []).entries()) {
    for (const pid of v.visiblePartIds) {
      const part = (m.parts ?? []).find((x) => x.id === pid);
      if (part && !part.visibleInViews.includes(v.id)) {
        err(errors, `views[${i}].visiblePartIds`, `view "${v.id}" lists part "${pid}" as visible but the part does not list view "${v.id}" in visibleInViews`);
      }
    }
  }

  // uncertainties + constraints
  const subjects = new Set<string>([...partIds, ...viewIds, ...materialIds, m.referenceId]);
  const uncIds = new Set<string>();
  for (const [i, u] of (m.uncertainties ?? []).entries()) {
    const p = `uncertainties[${i}]`;
    if (!u.id) err(errors, `${p}.id`, "uncertainty id must be a non-empty string");
    else if (uncIds.has(u.id)) err(errors, `${p}.id`, `duplicate uncertainty id "${u.id}"`);
    else uncIds.add(u.id);
    if (!subjects.has(u.subjectId)) err(errors, `${p}.subjectId`, `uncertainty "${u.id}" references unknown subject "${u.subjectId}"`);
    if (!UNCERTAINTY_REASONS.includes(u.reason)) err(errors, `${p}.reason`, `unknown reason "${u.reason}"`);
    if (!u.description) err(errors, `${p}.description`, "uncertainty must describe what is unknown");
  }
  const conIds = new Set<string>();
  for (const [i, c] of (m.constraints ?? []).entries()) {
    const p = `constraints[${i}]`;
    if (!c.id) err(errors, `${p}.id`, "constraint id must be a non-empty string");
    else if (conIds.has(c.id)) err(errors, `${p}.id`, `duplicate constraint id "${c.id}"`);
    else conIds.add(c.id);
    if (!c.description) err(errors, `${p}.description`, "constraint must describe the requirement");
    for (const pid of c.appliesToPartIds ?? []) {
      if (!partIds.has(pid)) err(errors, `${p}.appliesToPartIds`, `constraint "${c.id}" references unknown part "${pid}"`);
    }
    if (!EVIDENCE.has(c.source)) err(errors, `${p}.source`, "constraint source must be observed, inferred, or user_specified");
  }

  return { valid: errors.length === 0, errors };
}

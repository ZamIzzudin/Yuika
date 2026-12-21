// D186/D187: fixture manifest referensi bersama (lamp single-image +
// robot multi-view) - dipakai test planner/builder/compare/e2e-lite.
// D191: + mascot fast-path (upgrade v1.2 section 10.2 Benchmark A:
// sphere putih + dua mata gelap; peran warna benar, imageRegion
// terisi, mata di muka depan ATAS-BAWAH tengah, TIDAK di puncak).
import type { ReferenceManifest } from "../../reference/types.js";

export function lampManifest(): ReferenceManifest {
  return {
    schemaVersion: "1.0",
    referenceId: "ref_lamp",
    mode: "single_image",
    requestedProfile: "auto",
    selectedProfile: "stylized",
    object: { label: "desk lamp", category: "lighting", description: "minimal mushroom desk lamp", styleNotes: ["stylized", "flat colors"] },
    views: [
      { id: "v_front", imageAssetId: "a1.png", viewType: "front", visiblePartIds: ["base", "stem", "shade"], occludedPartIds: [], confidence: "high" },
    ],
    estimatedDimensions: { heightM: 0.35, widthM: 0.22, depthM: 0.22, scaleBasis: "user_provided", confidence: "high", notes: ["user said 35 cm tall"] },
    parts: [
      {
        id: "base", name: "base", semanticType: "foot", visibleInViews: ["v_front"],
        shapeHypotheses: [{ primitive: "cylinder", confidence: "high", rationale: "round flat foot" }],
        relativeBounds: { min: [0.3, 0, 0.3], max: [0.7, 0.08, 0.7] },
        importance: "high", evidence: "observed", confidence: "high", notes: [],
      },
      {
        id: "stem", name: "stem", semanticType: "support", parentId: "base", visibleInViews: ["v_front"],
        shapeHypotheses: [{ primitive: "cylinder", confidence: "high", rationale: "thin cylinder" }],
        relativeBounds: { min: [0.46, 0.08, 0.46], max: [0.54, 0.55, 0.54] },
        importance: "critical", evidence: "observed", confidence: "high", notes: [],
      },
      {
        id: "shade", name: "shade", semanticType: "emitter", parentId: "stem", visibleInViews: ["v_front"],
        shapeHypotheses: [{ primitive: "sphere", confidence: "medium", rationale: "dome shade" }, { primitive: "revolve", confidence: "medium", rationale: "revolve dome" }],
        relativeBounds: { min: [0.25, 0.55, 0.25], max: [0.75, 1, 0.75] },
        importance: "critical", evidence: "observed", confidence: "high", notes: [],
      },
    ],
    materials: [
      { id: "mat_body", partIds: ["base", "stem"], appearance: "matte painted metal", baseColorHex: "#9aa3ad", metallicEstimate: 0.1, roughnessEstimate: 0.8, confidence: "high", evidence: "observed", limitations: ["flat color estimate"] },
      { id: "mat_shade", partIds: ["shade"], appearance: "glowing white", baseColorHex: "#f2ede4", confidence: "medium", evidence: "observed", limitations: ["emission not directly observable in a photo"] },
    ],
    constraints: [{ id: "c_height", description: "lamp must be 35 cm tall", appliesToPartIds: ["stem"], source: "user_specified" }],
    uncertainties: [{ id: "u_rear", subjectId: "shade", description: "rear of the shade is not visible", reason: "not_visible", impact: "low", suggestedResolution: "mirror the visible profile" }],
    sourceNotes: ["one front photo supplied"],
  };
}

/** D191 (Benchmark A): maskot depan - badan sphere PUTIH dominan,
 *  dua mata gelap kecil di permukaan depan; dominantColorHex
 *  konsisten dengan material badan. */
export function mascotManifest(): ReferenceManifest {
  return {
    schemaVersion: "1.0",
    referenceId: "ref_mascot",
    mode: "single_image",
    requestedProfile: "auto",
    selectedProfile: "stylized",
    object: {
      label: "mascot",
      category: "character",
      description: "round white mascot with two dark eyes",
      styleNotes: ["flat colors", "front-facing icon"],
      dominantColorHex: "#f5f5f0",
    },
    views: [
      { id: "v_front", imageAssetId: "m1.png", viewType: "front", visiblePartIds: ["body", "eye_l", "eye_r"], occludedPartIds: [], confidence: "high" },
    ],
    estimatedDimensions: { heightM: 1, widthM: 1, depthM: 1, scaleBasis: "user_provided", confidence: "medium", notes: ["icon-style mascot, one meter normalized"] },
    parts: [
      {
        id: "body", name: "body", semanticType: "primary_mass", visibleInViews: ["v_front"],
        shapeHypotheses: [{ primitive: "sphere", confidence: "high", rationale: "round white head-body" }],
        relativeBounds: { min: [0.15, 0.1, 0.15], max: [0.85, 1, 0.85] },
        importance: "critical", evidence: "observed", confidence: "high", notes: [],
      },
      {
        id: "eye_l", name: "eye_l", semanticType: "feature", parentId: "body", visibleInViews: ["v_front"],
        shapeHypotheses: [{ primitive: "sphere", confidence: "high", rationale: "dark round eye, flattened onto the face" }],
        imageRegion: { u: 0.4, v: 0.55, w: 0.14, h: 0.14 },
        relativeBounds: { min: [0.33, 0.48, 0.62], max: [0.47, 0.62, 0.7] },
        importance: "medium", evidence: "observed", confidence: "high", notes: [],
      },
      {
        id: "eye_r", name: "eye_r", semanticType: "feature", parentId: "body", visibleInViews: ["v_front"],
        shapeHypotheses: [{ primitive: "sphere", confidence: "high", rationale: "dark round eye, flattened onto the face" }],
        imageRegion: { u: 0.6, v: 0.55, w: 0.14, h: 0.14 },
        relativeBounds: { min: [0.53, 0.48, 0.62], max: [0.67, 0.62, 0.7] },
        importance: "medium", evidence: "observed", confidence: "high", notes: [],
      },
    ],
    materials: [
      { id: "mat_body", partIds: ["body"], appearance: "matte white", baseColorHex: "#f5f5f0", roughnessEstimate: 0.85, confidence: "high", evidence: "observed", limitations: ["flat color estimate"] },
      { id: "mat_eyes", partIds: ["eye_l", "eye_r"], appearance: "glossy black", baseColorHex: "#1a1a1a", roughnessEstimate: 0.25, confidence: "high", evidence: "observed", limitations: [] },
    ],
    constraints: [],
    uncertainties: [{ id: "u_back", subjectId: "ref_mascot", description: "back of the mascot is not visible", reason: "not_visible", impact: "low", suggestedResolution: "keep the sphere body plain" }],
    sourceNotes: ["single front-facing icon"],
  };
}

export function robotManifest(): ReferenceManifest {
  return {
    schemaVersion: "1.0",
    referenceId: "ref_robot",
    mode: "multi_view",
    requestedProfile: "realistic",
    selectedProfile: "realistic",
    object: { label: "inspection robot", category: "hard-surface", description: "four-wheeled inspection robot with sensor head", styleNotes: ["mechanical", "industrial"] },
    views: [
      { id: "v_front", imageAssetId: "b1.png", viewType: "front", visiblePartIds: ["chassis", "wheel_l", "wheel_r", "head"], occludedPartIds: ["battery"], confidence: "high" },
      { id: "v_side", imageAssetId: "b2.png", viewType: "side", visiblePartIds: ["chassis", "wheel_l", "battery"], occludedPartIds: [], confidence: "medium" },
      { id: "v_detail", imageAssetId: "b3.png", viewType: "detail", visiblePartIds: ["head"], occludedPartIds: [], confidence: "medium" },
    ],
    parts: [
      {
        id: "chassis", name: "chassis", semanticType: "primary_mass", visibleInViews: ["v_front", "v_side"],
        shapeHypotheses: [{ primitive: "box", confidence: "high", rationale: "flat rectangular body" }],
        relativeBounds: { min: [0.15, 0.1, 0.3], max: [0.85, 0.5, 0.7] },
        importance: "critical", evidence: "observed", confidence: "high", notes: [],
      },
      {
        id: "wheel_l", name: "wheel_l", semanticType: "mobility", parentId: "chassis", visibleInViews: ["v_front", "v_side"],
        shapeHypotheses: [{ primitive: "cylinder", confidence: "high", rationale: "cylinder wheel rotated 90 deg" }],
        relativeBounds: { min: [0, 0, 0.1], max: [0.2, 0.45, 0.9] },
        importance: "critical", evidence: "observed", confidence: "high", notes: [],
      },
      {
        id: "wheel_r", name: "wheel_r", semanticType: "mobility", parentId: "chassis", visibleInViews: ["v_front"],
        shapeHypotheses: [{ primitive: "cylinder", confidence: "high", rationale: "cylinder wheel rotated 90 deg" }],
        relativeBounds: { min: [0.8, 0, 0.1], max: [1, 0.45, 0.9] },
        importance: "critical", evidence: "observed", confidence: "high", notes: [],
      },
      {
        id: "head", name: "sensor_head", semanticType: "sensor", parentId: "chassis", visibleInViews: ["v_front", "v_detail"],
        shapeHypotheses: [{ primitive: "box", confidence: "medium", rationale: "boxed sensor cluster" }, { primitive: "sphere", confidence: "medium", rationale: "domed lens cluster" }],
        relativeBounds: { min: [0.35, 0.5, 0.4], max: [0.65, 0.85, 0.6] },
        importance: "high", evidence: "observed", confidence: "medium", notes: [],
      },
      {
        id: "battery", name: "battery_pack", semanticType: "power", parentId: "chassis", visibleInViews: ["v_side"],
        shapeHypotheses: [{ primitive: "box", confidence: "low", rationale: "probably a box pack" }],
        relativeBounds: { min: [0.3, 0.45, 0.35], max: [0.7, 0.55, 0.65] },
        importance: "medium", evidence: "inferred", confidence: "low", notes: ["only seen once, partially"],
      },
    ],
    estimatedDimensions: { heightM: 0.4, widthM: 0.6, depthM: 0.8, scaleBasis: "estimated_from_image", confidence: "low", notes: ["scale from floor tiles"] },
    materials: [
      { id: "mat_shell", partIds: ["chassis", "head"], appearance: "brushed aluminum", baseColorHex: "#c8ccd0", metallicEstimate: 0.9, roughnessEstimate: 0.35, confidence: "high", evidence: "observed", limitations: [] },
      { id: "mat_tire", partIds: ["wheel_l", "wheel_r"], appearance: "matte black rubber", baseColorHex: "#1c1e22", roughnessEstimate: 0.95, confidence: "medium", evidence: "observed", limitations: ["tread pattern not resolvable"] },
    ],
    constraints: [],
    uncertainties: [
      { id: "u_rear", subjectId: "ref_robot", description: "rear geometry never shown", reason: "not_visible", impact: "medium" },
      { id: "u_scale", subjectId: "ref_robot", description: "scale estimated from floor tiles", reason: "unknown_scale", impact: "medium" },
    ],
    sourceNotes: ["three photos: front, side, sensor detail"],
  };
}

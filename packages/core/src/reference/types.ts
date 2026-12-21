// @yuika/core, D186: Reference Reconstruction contracts (plan v1.1
// section 4, Batch 2). Manifest = deskripsi ternormalisasi input gambar
// + objek teramati; ModelingPlan = rencana part-based hasil planner.
// Semua dimensi meter, Y-up, anchor bottom (section 21).
// Kontrak ini planning metadata: parameters TIDAK langsung dipakai
// parser Sculpt sampai diterjemahkan builder tervalidasi (Batch 3).

// ---- section 4.1 identifiers + enums ----
export type ReferenceId = string;
export type ViewId = string;
export type PartId = string;
export type MaterialId = string;
export type IssueId = string;

export type VisualProfile = "stylized" | "realistic";
export type ReconstructionMode = "single_image" | "multi_view";
export type ConfidenceLevel = "high" | "medium" | "low";
export type EvidenceKind = "observed" | "inferred" | "user_specified";
export type Importance = "critical" | "high" | "medium" | "low";

export const REFERENCE_VIEW_TYPES = [
  "front",
  "front_three_quarter",
  "side",
  "rear",
  "top",
  "bottom",
  "detail",
  "unknown",
] as const;
export type ReferenceViewType = (typeof REFERENCE_VIEW_TYPES)[number];

export const SHAPE_PRIMITIVES = ["box", "cylinder", "sphere", "torus", "revolve", "extrude", "composite", "unknown"] as const;
export type ShapePrimitive = (typeof SHAPE_PRIMITIVES)[number];

export const KERNEL_PRIMITIVES = ["box", "cyl", "sphere", "torus", "revolve", "extrude"] as const;
export type KernelPrimitive = (typeof KERNEL_PRIMITIVES)[number];

export const SCALE_BASIS = ["user_provided", "known_reference_object", "estimated_from_image", "unknown"] as const;
export type ScaleBasis = (typeof SCALE_BASIS)[number];

export const UNCERTAINTY_REASONS = [
  "not_visible",
  "occluded",
  "perspective_ambiguity",
  "insufficient_resolution",
  "unknown_scale",
  "conflicting_views",
  "material_ambiguity",
] as const;
export type UncertaintyReason = (typeof UNCERTAINTY_REASONS)[number];

// ---- section 4.2 reference manifest ----
export interface ReferenceView {
  id: ViewId;
  imageAssetId: string;
  viewType: ReferenceViewType;
  cameraNotes?: string;
  visiblePartIds: PartId[];
  occludedPartIds: PartId[];
  confidence: ConfidenceLevel;
}

export interface DimensionEstimate {
  widthM?: number;
  heightM?: number;
  depthM?: number;
  scaleBasis: ScaleBasis;
  confidence: ConfidenceLevel;
  notes: string[];
}

export interface ShapeHypothesis {
  primitive: ShapePrimitive;
  confidence: ConfidenceLevel;
  parameters?: Record<string, number | string | boolean>;
  rationale: string;
}

export interface ReferencePart {
  id: PartId;
  name: string;
  parentId?: PartId;
  semanticType: string;
  visibleInViews: ViewId[];
  shapeHypotheses: ShapeHypothesis[];
  relativeBounds?: {
    min: [number, number, number];
    max: [number, number, number];
  };
  importance: Importance;
  evidence: EvidenceKind;
  confidence: ConfidenceLevel;
  notes: string[];
}

export interface ReferenceMaterial {
  id: MaterialId;
  partIds: PartId[];
  appearance: string;
  baseColorHex?: string;
  metallicEstimate?: number;
  roughnessEstimate?: number;
  confidence: ConfidenceLevel;
  evidence: EvidenceKind;
  limitations: string[];
}

export interface ReconstructionUncertainty {
  id: string;
  subjectId: string;
  description: string;
  reason: UncertaintyReason;
  impact: "high" | "medium" | "low";
  suggestedResolution?: string;
}

/** Adapted: constraint rekonstruksi yang wajib dipatuhi planner. */
export interface ReconstructionConstraint {
  id: string;
  description: string;
  appliesToPartIds: PartId[];
  source: EvidenceKind;
}

export interface ReferenceManifest {
  schemaVersion: "1.0";
  referenceId: ReferenceId;
  mode: ReconstructionMode;
  requestedProfile: VisualProfile | "auto";
  selectedProfile: VisualProfile;
  object: {
    label: string;
    category: string;
    description: string;
    styleNotes: string[];
  };
  views: ReferenceView[];
  estimatedDimensions?: DimensionEstimate;
  parts: ReferencePart[];
  materials: ReferenceMaterial[];
  constraints: ReconstructionConstraint[];
  uncertainties: ReconstructionUncertainty[];
  sourceNotes: string[];
}

// ---- section 4.3 modeling plan ----
export const GEOMETRY_STRATEGIES = [
  "primitive",
  "boolean_composite",
  "revolve_profile",
  "extruded_profile",
  "repeated_detail",
  "mirrored_pair",
  "layered_approximation",
] as const;
export type GeometryStrategy = (typeof GEOMETRY_STRATEGIES)[number];

export interface PlannedPrimitive {
  type: KernelPrimitive;
  purpose: string;
  estimatedBounds?: {
    min: [number, number, number];
    max: [number, number, number];
  };
}

export interface PlannedPart {
  id: PartId;
  name: string;
  parentId?: PartId;
  sourceReferencePartIds: PartId[];
  geometryStrategy: GeometryStrategy;
  primitivePlan: PlannedPrimitive[];
  importance: Importance;
  refinementPriority: number;
  materialId?: MaterialId;
  notes: string[];
}

/** Adapted: view render yang direncanakan untuk validasi siluet. */
export interface PlannedRenderView {
  id: string;
  label: string;
  viewType: ReferenceViewType;
  imageAssetId?: string;
  purpose: "reference_comparison" | "coverage_check" | "presentation";
}

export interface PlannedMaterial {
  id: MaterialId;
  partIds: PartId[];
  appearance: string;
  /** Estimasi flat-PBR dari manifest (opsional; image-derived = approximate). */
  color?: string;
  metal?: number;
  rough?: number;
  alpha?: number;
  supportedFields: string[];
  limitations: string[];
}

export interface ModelingPlan {
  schemaVersion: "1.0";
  referenceId: ReferenceId;
  profile: VisualProfile;
  modelingUnits: "meters";
  coordinateSystem: "Y_UP";
  anchor: "bottom";
  parts: PlannedPart[];
  materials: PlannedMaterial[];
  renderViews: PlannedRenderView[];
  assumptions: string[];
  unsupportedRequirements: string[];
  estimatedComplexity: "low" | "medium" | "high" | "very_high";
}

// ---- hasil validator/planner (repo convention) ----
export interface ValidationError {
  path: string;
  message: string;
}

export interface ManifestValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

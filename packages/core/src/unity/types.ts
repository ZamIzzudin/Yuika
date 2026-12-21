// @yuika/core, D185: Geometry Unity Intelligence (GUIT) types.
// Kontrak data selaras plan v1.1 §25.5 (ANGELO-3D-ENHANCEMENT-PLAN):
// Angelo tidak boleh memperlakukan setiap bagian semantik sebagai objek
// geometri terpisah. Planner memutuskan wilayah mana yang satu permukaan
// kontinu, mana yang mesh terpisah, mana yang hanya terpisah secara
// logis sambil berbagi permukaan akhir yang sama.
// Murni TypeScript tanpa dependensi node:* supaya aman dipakai lintas
// runtime (kernel sculpt dan agent loop sama-sama bisa mengimpor).

/** Relasi primer tiap part terhadap part tetangga/parent (plan §25.3). */
export type GeometryRelationship =
  | "UNIFIED_CONTINUOUS"
  | "UNIFIED_REMESH_CANDIDATE"
  | "ATTACHED_SEPARATE"
  | "INTERSECTING_SEPARATE"
  | "EMBEDDED"
  | "FLEXIBLE_SURFACE"
  | "OPEN_OR_SHELL"
  | "INDEPENDENT"
  | "UNCERTAIN";

/** Peran geometris part dalam keseluruhan subjek (plan §25.5). */
export type GeometryRole =
  | "PRIMARY_MASS"
  | "SECONDARY_MASS"
  | "PROTRUSION"
  | "PLATE"
  | "MEMBRANE"
  | "JOINT"
  | "DETAIL"
  | "DECORATION";

export type RefinementPriority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

/**
 * Bukti batas antar dua wilayah, 0..1 per sinyal (plan §25.4).
 * Semua sinyal dinormalisasi oleh classifier; nilai di luar [0,1]
 * di-clamp agar keputusan tetap deterministik.
 */
export interface GeometryBoundaryEvidence {
  anatomicalContinuity: number;
  surfaceContinuity: number;
  materialContinuity: number;
  mechanicalSeamEvidence: number;
  independentFunction: number;
  silhouetteSensitivity: number;
  /** Keyakinan atas bukti itu sendiri (bukan skor kemiripan). */
  confidence: number;
  notes: string[];
}

/** Node part semantik (Layer A plan §25.6); belum tentu = satu mesh. */
export interface GeometryNode {
  id: string;
  semanticName: string;
  role: GeometryRole;
  parentId?: string;
  /** Relasi ke parent/tetangga utama (hasil classifier atau eksplisit). */
  relationship: GeometryRelationship;
  /** Part lain yang bersentuhan langsung (junction nyata). */
  connectedTo: string[];
  materialRegionId?: string;
  evidence: GeometryBoundaryEvidence;
  constructionOrder: number;
  refinementPriority: RefinementPriority;
  /** Kapabilitas kernel yang part ini butuhkan (mis. "boolean_union"). */
  requiredCapabilities: string[];
  /** Kebutuhan yang kernel belum dukung (mis. "voxel_remesh"). */
  unsupportedRequirements: string[];
}

export type MergeStrategy =
  | "DIRECT_CONSTRUCTION"
  | "BOOLEAN_UNION"
  | "VOXEL_REMESH"
  | "SURFACE_BRIDGE"
  | "KEEP_SEPARATE"
  | "UNRESOLVED";

export type CapabilityStatus = "SUPPORTED" | "PARTIAL" | "UNSUPPORTED";

export type IntendedConnectivity =
  | "ONE_CONNECTED_SURFACE"
  | "MULTIPLE_CONNECTED_COMPONENTS"
  | "OPEN_SURFACE_ALLOWED"
  | "NOT_APPLICABLE";

/** Layer C (plan §25.6): kelompok node yang diekspor jadi satu kesatuan. */
export interface MeshGroup {
  id: string;
  nodeIds: string[];
  intendedConnectivity: IntendedConnectivity;
  mergeStrategy: MergeStrategy;
  reason: string;
  capabilityStatus: CapabilityStatus;
}

export interface UnresolvedJunction {
  nodeA: string;
  nodeB: string;
  reason: string;
  alternatives: string[];
}

/** Metrik rencana (plan §25.11); validasi topologi = Batch 4A, bukan ini. */
export interface UnityPlanMetrics {
  relationshipCoverage: number;
  intendedComponentCount: number;
  uncertainNodeCount: number;
  unsupportedGroupCount: number;
  topologyValidationStatus: "NOT_AVAILABLE";
  unityConfidence: number;
}

export interface GeometryUnityPlan {
  subjectId: string;
  nodes: GeometryNode[];
  intendedMeshGroups: MeshGroup[];
  unresolvedJunctions: UnresolvedJunction[];
  metrics: UnityPlanMetrics;
  /** Baris laporan English (honest reporting, plan §25.10 U6). */
  report: string[];
}

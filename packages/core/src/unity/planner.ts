// @yuika/core, D185: Geometry Unity Planner (plan v1.1 §25.6 + Batch 1B).
// Input: node semantik ber-relasi; output: kelompok mesh final (Layer C),
// junction tak terpecahkan, metrik, dan laporan English yang jujur
// membedakan kesinambungan VISUAL vs konektivitas TOPOLOGIS.
// Deterministik: urutan node stabil (constructionOrder, lalu id) dan
// hasil sama persis untuk input sama (test regression mengunci ini).

import type {
  GeometryNode,
  GeometryRelationship,
  GeometryUnityPlan,
  MeshGroup,
  UnresolvedJunction,
} from "./types.js";

/**
 * Kapabilitas merge kernel sculpt SAAT INI. Satu-satunya operasi
 * penggabungan yang didukung: Boolean union (dan penyusunan berjenjang
 * parent/pivot yang menyambung secara visual, bukan topologis).
 * Voxel remesh / surface bridge = Batch 6E, belum ada di kernel.
 */
export const KERNEL_MERGE_CAPABILITIES: Record<MeshGroup["mergeStrategy"], MeshGroup["capabilityStatus"]> = {
  DIRECT_CONSTRUCTION: "SUPPORTED",
  BOOLEAN_UNION: "SUPPORTED",
  KEEP_SEPARATE: "SUPPORTED",
  VOXEL_REMESH: "UNSUPPORTED",
  SURFACE_BRIDGE: "UNSUPPORTED",
  UNRESOLVED: "UNSUPPORTED",
};

/** Relasi yang TIDAK menyatu dengan tetangganya (satu node = satu grup). */
const SEPARATE_RELATIONSHIPS: ReadonlySet<GeometryRelationship> = new Set([
  "ATTACHED_SEPARATE",
  "INTERSECTING_SEPARATE",
  "EMBEDDED",
  "FLEXIBLE_SURFACE",
  "OPEN_OR_SHELL",
  "INDEPENDENT",
  "UNCERTAIN",
]);

const SEPARATE_CONNECTIVITY: Partial<Record<GeometryRelationship, MeshGroup["intendedConnectivity"]>> = {
  FLEXIBLE_SURFACE: "OPEN_SURFACE_ALLOWED",
  OPEN_OR_SHELL: "OPEN_SURFACE_ALLOWED",
};

function nodeSort(a: GeometryNode, b: GeometryNode): number {
  if (a.constructionOrder !== b.constructionOrder) return a.constructionOrder - b.constructionOrder;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function groupKey(node: GeometryNode): string {
  return `group_${node.id}`;
}

/**
 * Rencanakan kesatuan geometri. Node UNIFIED_* yang saling terhubung
 * (parentId/connectedTo) membentuk satu grup permukaan; sisanya jadi
 * grup sendiri. Grup VOXEL_REMESH/SURFACE_BRIDGE ditandai UNSUPPORTED
 * dengan alternatif boolean union - tidak pernah diklaim mendukung.
 */
export function planGeometryUnity(subjectId: string, nodes: GeometryNode[]): GeometryUnityPlan {
  const sorted = [...nodes].sort(nodeSort);
  const ids = new Set(sorted.map((n) => n.id));
  if (ids.size !== sorted.length) throw new Error("duplicate node id in geometry unity input");

  // validasi referensi; referensi tak dikenal -> junction tak terpecahkan.
  const unresolved: UnresolvedJunction[] = [];
  const knownConnected = new Map<string, Set<string>>();
  for (const n of sorted) {
    const links = new Set<string>();
    if (n.parentId !== undefined) {
      if (!ids.has(n.parentId)) unresolved.push({ nodeA: n.id, nodeB: n.parentId, reason: "unknown parent reference", alternatives: ["fix source id"] });
      else links.add(n.parentId);
    }
    for (const c of n.connectedTo) {
      if (!ids.has(c)) unresolved.push({ nodeA: n.id, nodeB: c, reason: "unknown connectedTo reference", alternatives: ["fix source id"] });
      else links.add(c);
    }
    knownConnected.set(n.id, links);
  }

  // union-find atas node UNIFIED_*.
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = parent.get(x) ?? x;
    while (r !== (parent.get(r) ?? r)) r = parent.get(r) ?? r;
    parent.set(x, r);
    return r;
  };
  const union = (a: string, b: string): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (const n of sorted) {
    if (n.relationship !== "UNIFIED_CONTINUOUS" && n.relationship !== "UNIFIED_REMESH_CANDIDATE") continue;
    for (const c of knownConnected.get(n.id) ?? []) {
      const other = sorted.find((x) => x.id === c);
      if (other && other.relationship === n.relationship) union(n.id, c);
    }
  }

  // bangun grup.
  const groups: MeshGroup[] = [];
  const assigned = new Set<string>();
  for (const n of sorted) {
    if (assigned.has(n.id)) continue;
    if (SEPARATE_RELATIONSHIPS.has(n.relationship)) {
      const cap = separateCapability(n, unresolved);
      groups.push({
        id: groupKey(n),
        nodeIds: [n.id],
        intendedConnectivity: SEPARATE_CONNECTIVITY[n.relationship] ?? "MULTIPLE_CONNECTED_COMPONENTS",
        mergeStrategy: n.relationship === "UNCERTAIN" ? "UNRESOLVED" : "KEEP_SEPARATE",
        reason: separateReason(n),
        capabilityStatus: cap,
      });
      assigned.add(n.id);
      continue;
    }
    // grup unified: kumpulkan komponen terhubung dengan relasi sama.
    const rel = n.relationship;
    const members = sorted.filter((x) => x.relationship === rel && find(x.id) === find(n.id));
    for (const m of members) assigned.add(m.id);
    if (members.length === 1) {
      groups.push({
        id: groupKey(n),
        nodeIds: [n.id],
        intendedConnectivity: rel === "UNIFIED_CONTINUOUS" ? "ONE_CONNECTED_SURFACE" : "ONE_CONNECTED_SURFACE",
        mergeStrategy: "DIRECT_CONSTRUCTION",
        reason: "single continuous mass; construct directly as one coherent volume",
        capabilityStatus: "SUPPORTED",
      });
      continue;
    }
    const strategy = rel === "UNIFIED_REMESH_CANDIDATE" ? "VOXEL_REMESH" : "BOOLEAN_UNION";
    const status = KERNEL_MERGE_CAPABILITIES[strategy];
    groups.push({
      id: `group_${members.map((m) => m.id).sort().join("_")}`,
      nodeIds: members.map((m) => m.id).sort(),
      intendedConnectivity: "ONE_CONNECTED_SURFACE",
      mergeStrategy: strategy,
      reason:
        rel === "UNIFIED_REMESH_CANDIDATE"
          ? "blockout volumes must fuse into one organic surface; voxel remesh is a capability gap, boolean union is the supported approximation"
          : "continuous body mass; fuse overlapping volumes with boolean union, or place them in one hierarchy for visual continuity only",
      capabilityStatus: status,
    });
  }
  groups.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  // metrik.
  const uncertain = sorted.filter((n) => n.relationship === "UNCERTAIN").length;
  const unsupported = groups.filter((g) => g.capabilityStatus !== "SUPPORTED").length;
  const confidenceMean =
    sorted.length === 0
      ? 0
      : sorted.reduce((s, n) => s + n.evidence.confidence, 0) / sorted.length;
  const metrics = {
    relationshipCoverage: sorted.length === 0 ? 1 : (sorted.length - uncertain) / sorted.length,
    intendedComponentCount: groups.length,
    uncertainNodeCount: uncertain,
    unsupportedGroupCount: unsupported,
    topologyValidationStatus: "NOT_AVAILABLE" as const,
    unityConfidence: Math.round(confidenceMean * 100) / 100,
  };

  const report = buildReport(subjectId, groups, unresolved, metrics, sorted);
  return { subjectId, nodes: sorted, intendedMeshGroups: groups, unresolvedJunctions: unresolved, metrics, report };
}

function separateCapability(n: GeometryNode, unresolved: UnresolvedJunction[]): MeshGroup["capabilityStatus"] {
  if (n.relationship === "UNCERTAIN") {
    unresolved.push({
      nodeA: n.id,
      nodeB: n.parentId ?? "(context)",
      reason: "junction evidence is insufficient; relationship is UNCERTAIN",
      alternatives: n.unsupportedRequirements.length > 0 ? n.unsupportedRequirements : ["ATTACHED_SEPARATE", "EMBEDDED", "UNIFIED_CONTINUOUS"],
    });
    return "UNSUPPORTED";
  }
  if (n.relationship === "FLEXIBLE_SURFACE" || n.relationship === "OPEN_OR_SHELL") {
    return "PARTIAL";
  }
  return "SUPPORTED";
}

function separateReason(n: GeometryNode): string {
  switch (n.relationship) {
    case "ATTACHED_SEPARATE":
      return "distinct object attached to another; intentional contact at a real construction boundary";
    case "INTERSECTING_SEPARATE":
      return "independent objects overlap by design; keep separate with a defined overlap policy";
    case "EMBEDDED":
      return "embedded element with controlled intersection or fused base";
    case "FLEXIBLE_SURFACE":
      return "thin sheet-like geometry; kernel can only approximate with thin solids, not a true open surface";
    case "OPEN_OR_SHELL":
      return "intentionally open shell; kernel solids are an approximation";
    case "INDEPENDENT":
      return "no physical attachment; separate object";
    default:
      return "relationship unresolved; record alternatives and do not guess";
  }
}

function buildReport(
  subjectId: string,
  groups: MeshGroup[],
  unresolved: UnresolvedJunction[],
  metrics: GeometryUnityPlan["metrics"],
  nodes: GeometryNode[],
): string[] {
  const lines: string[] = [];
  lines.push(`GEOMETRY UNITY PLAN - ${subjectId}`);
  lines.push(`semantic parts: ${nodes.length}; intended mesh groups: ${metrics.intendedComponentCount}`);
  lines.push(`relationship coverage: ${(metrics.relationshipCoverage * 100).toFixed(0)}%; unity confidence: ${metrics.unityConfidence.toFixed(2)}`);
  for (const g of groups) {
    lines.push(`- ${g.id} [${g.mergeStrategy}/${g.capabilityStatus}]: ${g.nodeIds.join(", ")}`);
    lines.push(`  ${g.reason}`);
  }
  for (const u of unresolved) {
    lines.push(`! unresolved ${u.nodeA} x ${u.nodeB}: ${u.reason} (alternatives: ${u.alternatives.join(", ")})`);
  }
  if (metrics.unsupportedGroupCount > 0) {
    lines.push(`CAPABILITY GAPS: ${metrics.unsupportedGroupCount} group(s) need operations the kernel does not support yet; do not emit them as DSL`);
  }
  lines.push("topology validation: NOT_AVAILABLE (connected-component and manifold checks land in kernel diagnostics, not in this planner)");
  lines.push("visual continuity in a render is NOT proof of topological connectivity; report them separately");
  return lines;
}

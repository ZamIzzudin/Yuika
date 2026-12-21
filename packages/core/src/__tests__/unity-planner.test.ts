// D185: GUIT planner (plan v1.1 §25.6/§25.12 Batch 1B) + fixture
// perencanaan Rathalos (§25.7). Menegaskan: bagian organik menyatu,
// elemen berbatas nyata tetap terpisah, kapabilitas kernel jujur
// (voxel remesh = UNSUPPORTED), determinisme terkunci.
import { describe, expect, it } from "vitest";
import { planGeometryUnity, KERNEL_MERGE_CAPABILITIES } from "../unity/planner.js";
import type { GeometryNode, GeometryRelationship, GeometryRole, RefinementPriority } from "../unity/types.js";

interface NodeSpec {
  id: string;
  role: GeometryRole;
  rel: GeometryRelationship;
  parent?: string;
  links?: string[];
  order: number;
  prio?: RefinementPriority;
}

const node = (s: NodeSpec): GeometryNode => ({
  id: s.id,
  semanticName: s.id,
  role: s.role,
  parentId: s.parent,
  relationship: s.rel,
  connectedTo: s.links ?? (s.parent ? [s.parent] : []),
  evidence: {
    anatomicalContinuity: s.rel.startsWith("UNIFIED") ? 0.9 : 0.1,
    surfaceContinuity: s.rel.startsWith("UNIFIED") ? 0.85 : 0.1,
    materialContinuity: 0.5,
    mechanicalSeamEvidence: s.rel.endsWith("SEPARATE") ? 0.9 : 0.1,
    independentFunction: s.rel === "INDEPENDENT" ? 0.9 : 0.2,
    silhouetteSensitivity: s.rel === "EMBEDDED" ? 0.8 : 0.5,
    confidence: 0.8,
    notes: [],
  },
  constructionOrder: s.order,
  refinementPriority: s.prio ?? "HIGH",
  requiredCapabilities: [],
  unsupportedRequirements: [],
});

/** Fixture §25.7: pohon bagian Rathalos (planning fixture, bukan aset). */
const rathalosSpec: NodeSpec[] = [
  { id: "torso", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", order: 1, prio: "CRITICAL" },
  { id: "chest", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["torso"], order: 2 },
  { id: "abdomen", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["torso"], order: 3 },
  { id: "pelvis", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["abdomen"], order: 4 },
  { id: "neck", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["chest"], order: 5, prio: "CRITICAL" },
  { id: "skull", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["neck"], order: 6, prio: "CRITICAL" },
  { id: "jaw_upper", role: "SECONDARY_MASS", rel: "ATTACHED_SEPARATE", parent: "skull", order: 7 },
  { id: "jaw_lower", role: "SECONDARY_MASS", rel: "ATTACHED_SEPARATE", parent: "skull", order: 8 },
  { id: "tooth_row", role: "PROTRUSION", rel: "EMBEDDED", parent: "jaw_upper", order: 9, prio: "MEDIUM" },
  { id: "eye_left", role: "DETAIL", rel: "EMBEDDED", parent: "skull", order: 10, prio: "MEDIUM" },
  { id: "crest", role: "PROTRUSION", rel: "ATTACHED_SEPARATE", parent: "skull", order: 11 },
  { id: "arm_limb", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["torso"], order: 12, prio: "CRITICAL" },
  { id: "forelimb", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["arm_limb"], order: 13 },
  { id: "claw_front", role: "PROTRUSION", rel: "ATTACHED_SEPARATE", parent: "forelimb", order: 14 },
  { id: "tail_base", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["pelvis"], order: 15, prio: "CRITICAL" },
  { id: "tail_tip", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["tail_base"], order: 16 },
  { id: "dorsal_spikes", role: "PROTRUSION", rel: "ATTACHED_SEPARATE", parent: "torso", order: 17, prio: "MEDIUM" },
  { id: "wing_skeleton", role: "SECONDARY_MASS", rel: "ATTACHED_SEPARATE", parent: "torso", order: 18, prio: "CRITICAL" },
  { id: "wing_membrane", role: "MEMBRANE", rel: "FLEXIBLE_SURFACE", parent: "wing_skeleton", order: 19, prio: "CRITICAL" },
];

describe("planGeometryUnity (D185 Batch 1B)", () => {
  it("Rathalos: tubuh-kepala satu grup kontinu, bukan primitif per bagian", () => {
    const plan = planGeometryUnity("rathalos", rathalosSpec.map(node));
    const body = plan.intendedMeshGroups.find((g) => g.nodeIds.includes("torso"));
    expect(body).toBeDefined();
    // rantai organik torso-chest-abdomen-pelvis-neck-skull-lengan-ekor menyatu.
    for (const id of ["torso", "chest", "abdomen", "pelvis", "neck", "skull", "arm_limb", "tail_base"]) {
      expect(body!.nodeIds).toContain(id);
    }
    expect(body!.mergeStrategy).toBe("BOOLEAN_UNION");
    expect(body!.capabilityStatus).toBe("SUPPORTED");
    expect(body!.intendedConnectivity).toBe("ONE_CONNECTED_SURFACE");
  });

  it("Rathalos: elemen berbatas nyata tetap grup sendiri (jaw/teeth/eye/crest/claw/spike/wing)", () => {
    const plan = planGeometryUnity("rathalos", rathalosSpec.map(node));
    const separate = ["jaw_upper", "jaw_lower", "tooth_row", "eye_left", "crest", "claw_front", "dorsal_spikes", "wing_skeleton"];
    for (const id of separate) {
      const g = plan.intendedMeshGroups.find((x) => x.nodeIds.includes(id));
      expect(g, id).toBeDefined();
      expect(g!.nodeIds).toEqual([id]);
      expect(g!.mergeStrategy).toBe("KEEP_SEPARATE");
    }
  });

  it("Rathalos: selaput sayap PARTIAL dengan alasan lembaran tipis", () => {
    const plan = planGeometryUnity("rathalos", rathalosSpec.map(node));
    const membrane = plan.intendedMeshGroups.find((g) => g.nodeIds.includes("wing_membrane"));
    expect(membrane).toBeDefined();
    expect(membrane!.capabilityStatus).toBe("PARTIAL");
    expect(membrane!.intendedConnectivity).toBe("OPEN_SURFACE_ALLOWED");
    expect(membrane!.reason).toContain("thin");
  });

  it("Rathalos: laporan jujur - visual != topologis, gap kapabilitas, NOT_AVAILABLE", () => {
    const plan = planGeometryUnity("rathalos", rathalosSpec.map(node));
    const text = plan.report.join("\n");
    expect(text).toContain("GEOMETRY UNITY PLAN - rathalos");
    expect(text).toContain("visual continuity in a render is NOT proof of topological connectivity");
    expect(text).toContain("NOT_AVAILABLE");
    expect(plan.metrics.relationshipCoverage).toBe(1);
    expect(plan.metrics.intendedComponentCount).toBe(plan.intendedMeshGroups.length);
    expect(plan.metrics.uncertainNodeCount).toBe(0);
  });

  it("UNIFIED_REMESH_CANDIDATE -> VOXEL_REMESH ditandai UNSUPPORTED (kernel belum punya)", () => {
    const spec: NodeSpec[] = [
      { id: "shoulder_mass", role: "PRIMARY_MASS", rel: "UNIFIED_REMESH_CANDIDATE", order: 1 },
      { id: "upper_arm_mass", role: "PRIMARY_MASS", rel: "UNIFIED_REMESH_CANDIDATE", links: ["shoulder_mass"], order: 2 },
    ];
    const plan = planGeometryUnity("organic_arm", spec.map(node));
    const g = plan.intendedMeshGroups[0]!;
    expect(g.mergeStrategy).toBe("VOXEL_REMESH");
    expect(g.capabilityStatus).toBe("UNSUPPORTED");
    expect(g.reason).toContain("capability gap");
    expect(KERNEL_MERGE_CAPABILITIES.VOXEL_REMESH).toBe("UNSUPPORTED");
    expect(KERNEL_MERGE_CAPABILITIES.SURFACE_BRIDGE).toBe("UNSUPPORTED");
    expect(KERNEL_MERGE_CAPABILITIES.BOOLEAN_UNION).toBe("SUPPORTED");
  });

  it("UNCERTAIN -> UNRESOLVED + junction tak terpecahkan dilaporkan", () => {
    const spec: NodeSpec[] = [
      { id: "mystery_joint", role: "JOINT", rel: "UNCERTAIN", order: 1 },
      { id: "body", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", order: 2 },
    ];
    const plan = planGeometryUnity("ambig", spec.map(node));
    const g = plan.intendedMeshGroups.find((x) => x.nodeIds.includes("mystery_joint"));
    expect(g!.mergeStrategy).toBe("UNRESOLVED");
    expect(g!.capabilityStatus).toBe("UNSUPPORTED");
    expect(plan.unresolvedJunctions.some((u) => u.nodeA === "mystery_joint")).toBe(true);
    expect(plan.metrics.uncertainNodeCount).toBe(1);
    expect(plan.metrics.relationshipCoverage).toBe(0.5);
  });

  it("referensi tak dikenal -> junction tak terpecahkan, bukan crash", () => {
    const spec: NodeSpec[] = [
      { id: "part_a", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", links: ["ghost"], order: 1 },
    ];
    const plan = planGeometryUnity("broken", spec.map(node));
    expect(plan.unresolvedJunctions.some((u) => u.nodeB === "ghost")).toBe(true);
  });

  it("id duplikat -> error eksplisit", () => {
    const spec: NodeSpec[] = [
      { id: "dup", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", order: 1 },
      { id: "dup", role: "PRIMARY_MASS", rel: "UNIFIED_CONTINUOUS", order: 2 },
    ];
    expect(() => planGeometryUnity("dup", spec.map(node))).toThrow(/duplicate node id/i);
  });

  it("deterministik: urutan input acak -> plan identik (JSON sama)", () => {
    const a = planGeometryUnity("rathalos", rathalosSpec.map(node));
    const shuffled = [...rathalosSpec].reverse().map(node);
    const b = planGeometryUnity("rathalos", shuffled);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    const again = planGeometryUnity("rathalos", rathalosSpec.map(node));
    expect(JSON.stringify(again)).toBe(JSON.stringify(a));
  });
});

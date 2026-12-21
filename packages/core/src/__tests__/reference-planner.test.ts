// D186: manifest -> modeling plan (Batch 2) - profil, kebijakan skala,
// strategi geometri deterministik, konflik view dilaporkan, material
// flat-PBR jujur, render views terencana. Determinisme dikunci.
import { describe, expect, it } from "vitest";
import { planModeling, selectProfile, resolveScalePolicy, NORMALIZED_MODEL_HEIGHT_M } from "../reference/planner.js";
import type { ReferenceManifest } from "../reference/types.js";

const lamp = (): ReferenceManifest => ({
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
    { id: "base", name: "base", semanticType: "foot", visibleInViews: ["v_front"], shapeHypotheses: [{ primitive: "cylinder", confidence: "high", rationale: "round flat foot" }], importance: "high", evidence: "observed", confidence: "high", notes: [] },
    { id: "stem", name: "stem", semanticType: "support", parentId: "base", visibleInViews: ["v_front"], shapeHypotheses: [{ primitive: "cylinder", confidence: "high", rationale: "thin cylinder" }], importance: "critical", evidence: "observed", confidence: "high", notes: [] },
    { id: "shade", name: "shade", semanticType: "emitter", parentId: "stem", visibleInViews: ["v_front"], shapeHypotheses: [{ primitive: "sphere", confidence: "medium", rationale: "dome shade" }, { primitive: "revolve", confidence: "medium", rationale: "revolve dome" }], importance: "critical", evidence: "observed", confidence: "high", notes: [] },
  ],
  materials: [
    { id: "mat_body", partIds: ["base", "stem"], appearance: "matte painted metal", baseColorHex: "#9aa3ad", metallicEstimate: 0.1, roughnessEstimate: 0.8, confidence: "high", evidence: "observed", limitations: ["flat color estimate"] },
    { id: "mat_shade", partIds: ["shade"], appearance: "glowing white", confidence: "medium", evidence: "observed", limitations: ["emission not directly observable in a photo"] },
  ],
  constraints: [{ id: "c_height", description: "lamp must be 35 cm tall", appliesToPartIds: ["stem"], source: "user_specified" }],
  uncertainties: [{ id: "u_rear", subjectId: "shade", description: "rear of the shade is not visible", reason: "not_visible", impact: "low", suggestedResolution: "mirror the visible profile" }],
  sourceNotes: ["one front photo"],
});

const robot = (): ReferenceManifest => ({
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
    { id: "chassis", name: "chassis", semanticType: "primary_mass", visibleInViews: ["v_front", "v_side"], shapeHypotheses: [{ primitive: "box", confidence: "high", rationale: "flat rectangular body" }], importance: "critical", evidence: "observed", confidence: "high", notes: [] },
    { id: "wheel_l", name: "wheel_l", semanticType: "mobility", parentId: "chassis", visibleInViews: ["v_front", "v_side"], shapeHypotheses: [{ primitive: "cylinder", confidence: "high", rationale: "cylinder wheel rotated 90 deg" }], importance: "critical", evidence: "observed", confidence: "high", notes: [] },
    { id: "wheel_r", name: "wheel_r", semanticType: "mobility", parentId: "chassis", visibleInViews: ["v_front"], shapeHypotheses: [{ primitive: "cylinder", confidence: "high", rationale: "cylinder wheel rotated 90 deg" }], importance: "critical", evidence: "observed", confidence: "high", notes: [] },
    { id: "head", name: "sensor_head", semanticType: "sensor", parentId: "chassis", visibleInViews: ["v_front", "v_detail"], shapeHypotheses: [{ primitive: "box", confidence: "medium", rationale: "boxed sensor cluster" }, { primitive: "sphere", confidence: "medium", rationale: "domed lens cluster" }], importance: "high", evidence: "observed", confidence: "medium", notes: [] },
    { id: "battery", name: "battery_pack", semanticType: "power", parentId: "chassis", visibleInViews: ["v_side"], shapeHypotheses: [{ primitive: "box", confidence: "low", rationale: "probably a box pack" }], importance: "medium", evidence: "inferred", confidence: "low", notes: ["only seen once, partially"] },
  ],
  estimatedDimensions: { heightM: 0.4, widthM: 0.6, depthM: 0.8, scaleBasis: "estimated_from_image", confidence: "low", notes: ["scale from floor tiles"] },
  materials: [
    { id: "mat_shell", partIds: ["chassis", "head"], appearance: "brushed aluminum", baseColorHex: "#c8ccd0", metallicEstimate: 0.9, roughnessEstimate: 0.35, confidence: "high", evidence: "observed", limitations: [] },
  ],
  constraints: [],
  uncertainties: [
    { id: "u_rear", subjectId: "ref_robot", description: "rear geometry never shown", reason: "not_visible", impact: "medium" },
    { id: "u_scale", subjectId: "ref_robot", description: "scale estimated from floor tiles", reason: "unknown_scale", impact: "medium" },
  ],
  sourceNotes: ["three photos: front, side, sensor detail"],
});

describe("selectProfile + resolveScalePolicy (D186)", () => {
  it("instruksi user menang; auto: sinyal stylized/realistic; netral -> heuristik bukti", () => {
    expect(selectProfile({ ...lamp(), requestedProfile: "realistic" }).profile).toBe("realistic");
    expect(selectProfile(lamp()).profile).toBe("stylized");
    expect(selectProfile(robot()).profile).toBe("realistic");
    const neutral = { ...lamp(), object: { ...lamp().object, styleNotes: [] } };
    const r = selectProfile(neutral);
    expect(r.profile).toBe("stylized");
    expect(r.basis).toContain("conservative");
  });

  it("skala unknown -> ternormalisasi 1 m + assumption BUKAN terukur", () => {
    const m = lamp();
    m.estimatedDimensions = undefined;
    const s = resolveScalePolicy(m);
    expect(s.normalized).toBe(true);
    expect(s.heightM).toBe(NORMALIZED_MODEL_HEIGHT_M);
    expect(s.assumption).toContain("NOT measured");
  });

  it("user_provided terukur; estimated_from_image approximate", () => {
    expect(resolveScalePolicy(lamp()).normalized).toBe(false);
    const s = resolveScalePolicy(robot());
    expect(s.normalized).toBe(false);
    expect(s.assumption).toContain("approximate");
  });
});

describe("planModeling (D186 Batch 2)", () => {
  it("single-image: plan valid - strategy, prioritas, render views, asumsi skala", () => {
    const plan = planModeling(lamp());
    expect(plan.schemaVersion).toBe("1.0");
    expect(plan.profile).toBe("stylized");
    expect(plan.modelingUnits).toBe("meters");
    expect(plan.coordinateSystem).toBe("Y_UP");
    expect(plan.anchor).toBe("bottom");
    const shade = plan.parts.find((p) => p.id === "shade")!;
    expect(shade.geometryStrategy).toBe("boolean_composite");
    expect(shade.primitivePlan.length).toBe(2);
    expect(shade.materialId).toBe("mat_shade");
    const stem = plan.parts.find((p) => p.id === "stem")!;
    expect(stem.geometryStrategy).toBe("primitive");
    expect(stem.refinementPriority).toBeGreaterThan(plan.parts.find((p) => p.id === "base")!.refinementPriority);
    // prioritas: critical dulu, lalu high.
    expect(plan.parts.map((p) => p.importance)).toEqual(["critical", "critical", "high"]);
    expect(plan.renderViews.some((v) => v.purpose === "reference_comparison" && v.viewType === "front")).toBe(true);
    // D191 (upgrade v1.2 section 8.5): lamp = C1 fast path -> SATU render
    // yang mencocokkan referensi; presentation/coverage tidak ditambah.
    expect(plan.renderViews.some((v) => v.purpose === "presentation")).toBe(false);
    expect(plan.complexityClass).toBe("C1");
    expect(plan.route).toBe("fast");
    expect(plan.maxRefinements).toBe(2);
    expect(plan.primaryCamera).toEqual({ az: 0, el: 10, basis: "front view preset (reference-matched)" });
    expect(plan.assumptions.some((x) => x.includes("provided by user"))).toBe(true);
    expect(plan.assumptions.some((x) => x.includes("uncertainty u_rear"))).toBe(true);
  });

  it("multi-view: mirrored pair + battery inferred low-confidence + konflik dilaporkan", () => {
    const plan = planModeling(robot());
    expect(plan.parts.find((p) => p.id === "wheel_l")!.geometryStrategy).toBe("mirrored_pair");
    expect(plan.parts.find((p) => p.id === "wheel_r")!.geometryStrategy).toBe("mirrored_pair");
    const battery = plan.parts.find((p) => p.id === "battery")!;
    expect(battery.notes.some((x) => x.includes("inferred, not directly observed"))).toBe(true);
    expect(battery.notes.some((x) => x.includes("low-confidence"))).toBe(true);
    // multi-view tanpa uncertainty conflicting_views -> laporan rekonsiliasi.
    expect(plan.assumptions.some((x) => x.includes("view reconciliation"))).toBe(true);
    expect(plan.estimatedComplexity).toBe("medium");
    expect(plan.renderViews.some((v) => v.viewType === "rear" && v.purpose === "coverage_check")).toBe(true);
  });

  it("material flat-PBR jujur + limitation masuk unsupportedRequirements", () => {
    const plan = planModeling(lamp());
    const mat = plan.materials.find((x) => x.id === "mat_shade")!;
    expect(mat.supportedFields).toEqual(["color", "metal", "rough", "alpha", "name"]);
    expect(mat.limitations.some((x) => x.includes("without textures"))).toBe(true);
    expect(plan.unsupportedRequirements.some((x) => x.includes("mat_shade") && x.includes("no base color estimate"))).toBe(true);
  });

  it("part tanpa hipotesis kernel -> layered_approximation/box blockout + unsupported tercatat", () => {
    const m = robot();
    const head = m.parts.find((p) => p.id === "head")!;
    head.shapeHypotheses = [{ primitive: "composite", confidence: "high", rationale: "complex cluster" }];
    const plan = planModeling(m);
    const planned = plan.parts.find((p) => p.id === "head")!;
    expect(planned.geometryStrategy).toBe("layered_approximation");
    expect(plan.unsupportedRequirements.some((x) => x.includes("not a kernel primitive"))).toBe(true);
    // tanpa relativeBounds pun harus ada primitivePlan blockout.
    expect(planned.primitivePlan.length).toBeGreaterThan(0);
  });

  it("parameter hipotesis TIDAK diteruskan ke parser (planning metadata only)", () => {
    const m = lamp();
    m.parts[0]!.shapeHypotheses[0]!.parameters = { radius: 0.11 };
    const plan = planModeling(m);
    expect(JSON.stringify(plan)).not.toContain('"radius"');
  });

  it("deterministik: plan identik untuk manifest sama & urutan part acak", () => {
    const a = planModeling(robot());
    const b = planModeling(robot());
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    const shuffled = { ...robot(), parts: [...robot().parts].reverse() };
    const c = planModeling(shuffled);
    // hasil akhir di-sort deterministik.
    expect(c.parts.map((p) => p.id)).toEqual(a.parts.map((p) => p.id));
  });
});

// D186: manifest validator (Batch 2) - error actionable ber-path;
// skala tak diketahui TIDAK boleh diklaim terukur; konsistensi
// dua arah view<->part; cycle parent ditolak.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../reference/validate.js";
import type { ReferenceManifest } from "../reference/types.js";

const validSingle = (): ReferenceManifest => ({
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
    { id: "shade", name: "shade", semanticType: "emitter", parentId: "stem", visibleInViews: ["v_front"], shapeHypotheses: [{ primitive: "sphere", confidence: "medium", rationale: "dome shade" }, { primitive: "revolve", confidence: "medium", rationale: "could be a revolve dome" }], importance: "critical", evidence: "observed", confidence: "high", notes: [] },
  ],
  materials: [
    { id: "mat_body", partIds: ["base", "stem"], appearance: "matte painted metal", baseColorHex: "#9aa3ad", metallicEstimate: 0.1, roughnessEstimate: 0.8, confidence: "high", evidence: "observed", limitations: ["flat color estimate"] },
  ],
  constraints: [{ id: "c_height", description: "lamp must be 35 cm tall", appliesToPartIds: ["stem"], source: "user_specified" }],
  uncertainties: [{ id: "u_rear", subjectId: "shade", description: "rear of the shade is not visible", reason: "not_visible", impact: "low", suggestedResolution: "mirror the visible profile" }],
  sourceNotes: ["one front photo supplied"],
});

const messages = (r: ReturnType<typeof validateManifest>) => r.errors.map((e) => `${e.path}: ${e.message}`);

describe("validateManifest (D186 Batch 2)", () => {
  it("fixture single-image valid", () => {
    const r = validateManifest(validSingle());
    expect(messages(r)).toEqual([]);
    expect(r.valid).toBe(true);
  });

  it("mode tidak cocok jumlah view (single >1, multi <2) - error actionable", () => {
    const a = validSingle();
    a.views.push({ ...a.views[0]!, id: "v_side", viewType: "side", visiblePartIds: ["base"], occludedPartIds: [] , confidence: "high", imageAssetId: "a2.png" });
    const ra = validateManifest(a);
    expect(ra.valid).toBe(false);
    expect(messages(ra).some((x) => x.startsWith("views:"))).toBe(true);

    const b = validSingle();
    const rb = validateManifest(b);
    expect(rb.valid).toBe(true);

    const c: ReferenceManifest = { ...validSingle(), mode: "multi_view" };
    const rc = validateManifest(c);
    expect(messages(rc).some((x) => x.includes("multi_view but fewer than 2"))).toBe(true);
  });

  it("skala unknown + dimensi konkret DITOLAK (never presented as measured)", () => {
    const m = validSingle();
    m.estimatedDimensions = { heightM: 0.3, widthM: 0.2, scaleBasis: "unknown", confidence: "high", notes: [] };
    const r = validateManifest(m);
    expect(messages(r).some((x) => x.includes("never be presented as measured"))).toBe(true);
  });

  it("view<->part dua arah harus konsisten", () => {
    const m = validSingle();
    m.views[0]!.visiblePartIds = ["base", "stem"];
    const r = validateManifest(m);
    expect(messages(r).some((x) => x.includes("but that view does not list it"))).toBe(true);
  });

  it("part visible sekaligus occluded di satu view ditolak", () => {
    const m = validSingle();
    m.views[0]!.occludedPartIds = ["shade"];
    const r = validateManifest(m);
    expect(messages(r).some((x) => x.includes("both visible and occluded"))).toBe(true);
  });

  it("cycle parent chain ditolak", () => {
    const m = validSingle();
    const base = m.parts.find((p) => p.id === "base")!;
    base.parentId = "shade";
    const r = validateManifest(m);
    expect(messages(r).some((x) => x.includes("cycle"))).toBe(true);
  });

  it("referensi tak dikenal (parent, material->part, uncertainty subject) - path jelas", () => {
    const m = validSingle();
    m.parts[1]!.parentId = "ghost";
    m.materials[0]!.partIds = ["base", "ghost"];
    m.uncertainties[0]!.subjectId = "ghost";
    const r = validateManifest(m);
    const msgs = messages(r);
    expect(msgs.some((x) => x.startsWith("parts[1].parentId:") && x.includes("ghost"))).toBe(true);
    expect(msgs.some((x) => x.startsWith("materials[0].partIds:") && x.includes("ghost"))).toBe(true);
    expect(msgs.some((x) => x.startsWith("uncertainties[0].subjectId:") && x.includes("ghost"))).toBe(true);
  });

  it("enum, hex, range material, dimensi negatif - semua ditolak", () => {
    const m = validSingle();
    m.views[0]!.viewType = "diagonal" as never;
    m.parts[0]!.importance = "ultra" as never;
    m.materials[0]!.baseColorHex = "9aa3ad";
    m.materials[0]!.roughnessEstimate = 1.5;
    m.estimatedDimensions!.heightM = -2;
    const r = validateManifest(m);
    const msgs = messages(r);
    expect(msgs.some((x) => x.startsWith("views[0].viewType:"))).toBe(true);
    expect(msgs.some((x) => x.startsWith("parts[0].importance:"))).toBe(true);
    expect(msgs.some((x) => x.includes("#rrggbb"))).toBe(true);
    expect(msgs.some((x) => x.includes("within 0..1"))).toBe(true);
    expect(msgs.some((x) => x.startsWith("estimatedDimensions.heightM:") && x.includes("positive"))).toBe(true);
  });

  it("bounds terbalik + id duplikat ditolak", () => {
    const m = validSingle();
    m.parts[0]!.relativeBounds = { min: [1, 0, 0], max: [0, 1, 1] };
    m.parts[1]!.id = "base";
    const r = validateManifest(m);
    const msgs = messages(r);
    expect(msgs.some((x) => x.includes("inverted"))).toBe(true);
    expect(msgs.some((x) => x.startsWith("parts[1].id:") && x.includes("duplicate"))).toBe(true);
  });
});

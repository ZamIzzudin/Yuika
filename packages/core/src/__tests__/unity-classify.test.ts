// D185: GUIT classifier (plan v1.1 §25.4, Batch 1A) - deterministik,
// ambiguitas DITAMPILKAN (alternatif tercatat), bukan disembunyikan.
import { describe, expect, it } from "vitest";
import { classifyJunction, normalizeEvidence, CLASSIFY_THRESHOLDS } from "../unity/classify.js";
import type { GeometryBoundaryEvidence } from "../unity/types.js";

const ev = (o: Partial<GeometryBoundaryEvidence>): GeometryBoundaryEvidence => ({
  anatomicalContinuity: 0,
  surfaceContinuity: 0,
  materialContinuity: 0,
  mechanicalSeamEvidence: 0,
  independentFunction: 0,
  silhouetteSensitivity: 0,
  confidence: 0.8,
  notes: [],
  ...o,
});

describe("classifyJunction (D185 Batch 1A)", () => {
  it("organik kontinu: anatomis+permukaan tinggi -> UNIFIED_CONTINUOUS", () => {
    const d = classifyJunction(ev({ anatomicalContinuity: 0.9, surfaceContinuity: 0.85, materialContinuity: 0.9 }));
    expect(d.relationship).toBe("UNIFIED_CONTINUOUS");
  });

  it("blockout terpisah satu massa: anatomis sedang, permukaan rendah, tanpa seam -> UNIFIED_REMESH_CANDIDATE", () => {
    const d = classifyJunction(ev({ anatomicalContinuity: 0.6, surfaceContinuity: 0.2 }));
    expect(d.relationship).toBe("UNIFIED_REMESH_CANDIDATE");
    expect(d.alternatives).toContain("UNIFIED_CONTINUOUS");
  });

  it("sendi mekanis nyata: seam tinggi -> ATTACHED_SEPARATE; overlap desain -> INTERSECTING_SEPARATE", () => {
    const seam = ev({ anatomicalContinuity: 0.1, surfaceContinuity: 0.1, mechanicalSeamEvidence: 0.9 });
    expect(classifyJunction(seam).relationship).toBe("ATTACHED_SEPARATE");
    expect(classifyJunction(seam, { overlapByDesign: true }).relationship).toBe("INTERSECTING_SEPARATE");
    expect(classifyJunction({ ...seam, independentFunction: 0.9 }).relationship).toBe("INTERSECTING_SEPARATE");
  });

  it("tonjolan keras dari badan lunak -> EMBEDDED", () => {
    const d = classifyJunction(
      ev({ anatomicalContinuity: 0.1, surfaceContinuity: 0.1, mechanicalSeamEvidence: 0.1, silhouetteSensitivity: 0.8 }),
    );
    expect(d.relationship).toBe("EMBEDDED");
  });

  it("hint struktural menang: lembar tipis/selaput, shell terbuka, objek lepas", () => {
    expect(classifyJunction(ev({}), { thinSheet: true }).relationship).toBe("FLEXIBLE_SURFACE");
    expect(classifyJunction(ev({}), { role: "MEMBRANE" }).relationship).toBe("FLEXIBLE_SURFACE");
    expect(classifyJunction(ev({}), { intentionallyOpen: true }).relationship).toBe("OPEN_OR_SHELL");
    expect(classifyJunction(ev({}), { detached: true }).relationship).toBe("INDEPENDENT");
  });

  it("bukti kurang yakin -> UNCERTAIN dengan alternatif tercatat (tidak disembunyikan)", () => {
    const d = classifyJunction(
      ev({ anatomicalContinuity: 0.9, surfaceContinuity: 0.9, confidence: 0.2 }),
    );
    expect(d.relationship).toBe("UNCERTAIN");
    expect(d.alternatives).toContain("UNIFIED_CONTINUOUS");
    expect(d.reason).toContain("confidence");
  });

  it("tanpa sinyal menonjol -> UNCERTAIN fallback, alternatif tersedia", () => {
    const d = classifyJunction(ev({}));
    expect(d.relationship).toBe("UNCERTAIN");
    expect(d.alternatives.length).toBeGreaterThan(0);
  });

  it("independentFunction tinggi + anatomis rendah -> INDEPENDENT", () => {
    const d = classifyJunction(ev({ independentFunction: 0.9, anatomicalContinuity: 0.1 }));
    expect(d.relationship).toBe("INDEPENDENT");
  });

  it("normalizeEvidence clamp 0..1 + NaN -> 0 (deterministik)", () => {
    const n = normalizeEvidence(ev({ anatomicalContinuity: 5, surfaceContinuity: -3, confidence: Number.NaN }));
    expect(n.anatomicalContinuity).toBe(1);
    expect(n.surfaceContinuity).toBe(0);
    expect(n.confidence).toBe(0);
    expect(CLASSIFY_THRESHOLDS.confidence).toBeGreaterThan(0);
  });
});

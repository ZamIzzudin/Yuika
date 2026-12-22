// D194 (upgrade v1.2 section 9 + Batch 7 sisa): unit test loop reparasi
// TERARAH - early stopping, checkpoint best-known-good, targeted repair
// selection (13.1), dan kejujuran remainingIssues (section 9.2: budget
// habis TIDAK menelan kegagalan critical).
import { describe, expect, it } from "vitest";
import { planModeling, resolveScalePolicy, buildSculptSource, refineReconstruction, validateManifest } from "../reference/index.js";
import { mascotManifest, robotManifest, kettleManifest } from "./fixtures/reference.js";
import type { ReferenceManifest } from "../reference/index.js";

async function setup(m: ReferenceManifest) {
  const validation = validateManifest(m);
  expect(validation.valid, JSON.stringify(validation.errors)).toBe(true);
  const plan = planModeling(m);
  const scale = resolveScalePolicy(m);
  const build = buildSculptSource(plan, { scale });
  return { manifest: m, plan, scale, build };
}

describe("refineReconstruction (D194, section 9 + Batch 7)", () => {
  it("kondisi awal bersih: early stop, 0 iterasi, sinyal gate-pass", async () => {
    // manifest minimal satu box: tanpa pasangan mirror, tanpa gap,
    // material cocok dominant, gate pass - loop tidak boleh bekerja.
    const m: ReferenceManifest = {
      schemaVersion: "1.0",
      referenceId: "ref_cube",
      mode: "single_image",
      requestedProfile: "auto",
      selectedProfile: "stylized",
      object: {
        label: "crate",
        category: "prop",
        description: "single box crate",
        styleNotes: ["flat color"],
        dominantColorHex: "#a0522d",
      },
      views: [{ id: "v_front", imageAssetId: "c1.png", viewType: "front", visiblePartIds: ["box"], occludedPartIds: [], confidence: "high" }],
      parts: [
        {
          id: "box", name: "box", semanticType: "primary_mass", visibleInViews: ["v_front"],
          shapeHypotheses: [{ primitive: "box", confidence: "high", rationale: "crate body" }],
          relativeBounds: { min: [0.25, 0, 0.25], max: [0.75, 1, 0.75] },
          importance: "critical", evidence: "observed", confidence: "high", notes: [],
        },
      ],
      materials: [
        { id: "mat_wood", partIds: ["box"], appearance: "painted wood", baseColorHex: "#a0522d", roughnessEstimate: 0.7, confidence: "high", evidence: "observed", limitations: [] },
      ],
      constraints: [],
      uncertainties: [],
      sourceNotes: ["one front photo"],
    };
    const input = await setup(m);
    const out = await refineReconstruction(input);
    expect(out.summary.stoppedReason).toBe("gate-pass");
    expect(out.summary.iterations).toEqual([]);
    expect(out.summary.repairsApplied).toBe(0);
    expect(out.summary.remainingIssues).toEqual([]);
    // early stop: source final = source awal (tidak dibangun ulang).
    expect(out.build.source).toBe(input.build.source);
  });

  it("targeted repair assign-dominant-color: satu properti saja yang berubah", async () => {
    // spec 9.3 baris 1: "wrong body color -> fix body material
    // assignment" (failure mode asli: peran warna terbalik karena
    // urutan sumber). Manifest tetap imutable; PLAN yang diperbaiki.
    const m = mascotManifest();
    m.materials[0]!.baseColorHex = "#1a1a1a"; // badan terbalik = warna mata
    const input = await setup(m);
    expect(input.build.source).toContain('mat color=#1a1a1a rough=0.85 name="mat_body"');
    const out = await refineReconstruction(input);
    const it0 = out.summary.iterations[0]!;
    expect(it0.repair).toBe("assign-dominant-color");
    expect(it0.target).toBe("mat_body");
    expect(it0.accepted).toBe(true);
    expect(out.summary.repairsApplied).toBe(1);
    // hanya warna material body yang berubah; geometry tidak tersentuh.
    expect(out.build.source).toContain('mat color=#f5f5f0 rough=0.85 name="mat_body"');
    expect(out.summary.remainingIssues.some((x) => x.includes("color roles"))).toBe(false);
    // manifest input TIDAK dimutasi.
    expect(m.materials[0]!.baseColorHex).toBe("#1a1a1a");
  });

  it("targeted repair align-mirrored-pair: counterpart = mirror master, simetri naik", async () => {
    // robot: wheel_r digeser masuk (pasangan asimetris) -> siluet tak
    // simetris -> bounds counterpart re-mirrored dari master.
    const m = robotManifest();
    m.parts.find((p) => p.id === "wheel_r")!.relativeBounds = { min: [0.55, 0, 0.1], max: [0.75, 0.45, 0.9] };
    const input = await setup(m);
    const before = input.plan.parts.find((p) => p.id === "wheel_r")!.primitivePlan[0]!.estimatedBounds!;
    expect(before.min[0]).toBeCloseTo(0.55, 5);
    const out = await refineReconstruction(input);
    const it0 = out.summary.iterations[0]!;
    expect(it0.repair).toBe("align-mirrored-pair");
    expect(it0.target).toBe("wheel_r");
    expect(it0.accepted).toBe(true);
    // counterpart kini mirror persis master tentang sumbu x scene
    // (axis = pusat bbox seluruh part di plan final).
    let smin = Infinity;
    let smax = -Infinity;
    for (const p of out.plan.parts) {
      const b = p.primitivePlan[0]?.estimatedBounds;
      if (b === undefined) continue;
      smin = Math.min(smin, b.min[0]!);
      smax = Math.max(smax, b.max[0]!);
    }
    const axis = (smin + smax) / 2;
    const master = out.plan.parts.find((p) => p.id === "wheel_l")!.primitivePlan[0]!.estimatedBounds!;
    const counterpart = out.plan.parts.find((p) => p.id === "wheel_r")!.primitivePlan[0]!.estimatedBounds!;
    expect(counterpart.min[0]).toBeCloseTo(2 * axis - master.max[0]!, 5);
    expect(counterpart.max[0]).toBeCloseTo(2 * axis - master.min[0]!, 5);
    expect(counterpart.min[1]).toBeCloseTo(master.min[1]!, 5);
    // simetri siluet pulih >= 90.
    const sym = out.comparison?.compared.find((c) => c.metric === "symmetry");
    expect(sym?.score ?? 0).toBeGreaterThanOrEqual(90);
  });

  it("targeted repair snap-to-contact: gap sambungan parent-linked ditutup", async () => {
    // kettle: tutup melayang di atas badan -> snap turun ke kontak.
    const m = kettleManifest();
    m.parts.find((p) => p.id === "lid")!.relativeBounds = { min: [0.32, 0.62, 0.32], max: [0.68, 0.75, 0.68] };
    const input = await setup(m);
    const out = await refineReconstruction(input);
    expect(out.summary.iterations.length).toBeGreaterThanOrEqual(1);
    const lidSnap = out.summary.iterations.find((i) => i.target === "lid")!;
    expect(lidSnap.repair).toBe("snap-to-contact");
    expect(lidSnap.accepted).toBe(true);
    // tutup kembali menyentuh badan (bbox-level).
    const lid = out.plan.parts.find((p) => p.id === "lid")!.primitivePlan[0]!.estimatedBounds!;
    const body = out.plan.parts.find((p) => p.id === "body")!.primitivePlan[0]!.estimatedBounds!;
    expect(lid.min[1]).toBeCloseTo(body.max[1]!, 4);
    // tidak ada gap parent-linked yang tersisa.
    expect(out.summary.remainingIssues.some((x) => x.startsWith("junction gap remains"))).toBe(false);
  });

  it("budget habis: kegagalan TERSISA dilaporkan (tidak ditelan), section 9.2", async () => {
    // dua reparasi actionable (warna + mirror) tapi budget dipatok 1:
    // iterasi pertama = material (prioritas), lalu berhenti karena
    // budget; sisa kegagalan WAJIB eksplisit di remainingIssues.
    const m = robotManifest();
    m.object.dominantColorHex = "#1c1e22"; // klaim dominan = hitam ban
    m.parts.find((p) => p.id === "wheel_r")!.relativeBounds = { min: [0.55, 0, 0.1], max: [0.75, 0.45, 0.9] };
    const input = await setup(m);
    input.plan.maxRefinements = 1;
    const out = await refineReconstruction(input);
    expect(out.summary.iterations.length).toBe(1);
    expect(out.summary.iterations[0]!.repair).toBe("assign-dominant-color");
    expect(out.summary.stoppedReason).toBe("budget-exhausted");
    expect(out.summary.remainingIssues.some((x) => x.includes("mirror-symmetric"))).toBe(true);
  });

  it("checkpoint best-known-good: input plan/build tidak dimutasi; hasil = kondisi diterima", async () => {
    const m = kettleManifest();
    m.parts.find((p) => p.id === "lid")!.relativeBounds = { min: [0.32, 0.62, 0.32], max: [0.68, 0.75, 0.68] };
    const input = await setup(m);
    const sourceBefore = input.build.source;
    await refineReconstruction(input);
    // input tidak pernah dimutasi (loop bekerja pada salinan).
    expect(input.build.source).toBe(sourceBefore);
    expect(input.plan.parts.find((p) => p.id === "lid")!.primitivePlan[0]!.estimatedBounds!.min[1]).toBeCloseTo(0.62, 5);
  });

  it("determinisme: manifest sama = summary identik (2x run)", async () => {
    const m = robotManifest();
    m.parts.find((p) => p.id === "wheel_r")!.relativeBounds = { min: [0.55, 0, 0.1], max: [0.75, 0.45, 0.9] };
    const a = await refineReconstruction(await setup(m));
    const b = await refineReconstruction(await setup(m));
    // D201: durationMs/totalMs = wall-clock (bukan keputusan) — strip
    // sebelum membandingkan; determinisme = keputusan reparasi identik.
    const strip = (s: typeof a.summary): typeof a.summary =>
      ({
        ...s,
        totalMs: 0,
        iterations: s.iterations.map((i) => ({ ...i, durationMs: 0 })),
      }) as typeof a.summary;
    expect(JSON.stringify(strip(b.summary))).toBe(JSON.stringify(strip(a.summary)));
    expect(b.build.source).toBe(a.build.source);
    expect(JSON.stringify(b.plan)).toBe(JSON.stringify(a.plan));
  });
});

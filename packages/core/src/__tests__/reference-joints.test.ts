// D196 (TIER 2 Opsi A): joint graph metadata end-to-end manifest ->
// validasi -> plan -> builder (emisi statement joint, konversi pivot
// relatif ke meter) -> roundtrip parse/eval (kernel sculpt).
import { describe, expect, it } from "vitest";
import { validateManifest, planModeling, buildSculptSource } from "../reference/index.js";
import { parseSculpt, evalSculpt, sceneFacts } from "@yuika/sculpt";
import { lampManifest } from "./fixtures/reference.js";
import type { ReferenceManifest, ReferenceJoint } from "../reference/index.js";

const lampWith = (joints: ReferenceJoint[]): ReferenceManifest => {
  const m = lampManifest();
  m.joints = joints;
  return m;
};

describe("manifest joints validation (D196)", () => {
  it("joint valid: lolos validasi (lamp: shade ber-engsel ke stem)", () => {
    const m = lampWith([
      { id: "shade_hinge", parent: "stem", child: "shade", axis: "y", limitsDeg: [-15, 15], pivot: [0.5, 0.9, 0.5] },
    ]);
    const v = validateManifest(m);
    expect(v.valid, JSON.stringify(v.errors)).toBe(true);
  });

  it("error actionable per pelanggaran (English)", () => {
    const bad: { j: ReferenceJoint; want: string }[] = [
      { j: { id: "j1", parent: "ghost", child: "shade" }, want: 'parent "ghost" is not a declared part id' },
      { j: { id: "j1", parent: "stem", child: "ghost" }, want: 'child "ghost" is not a declared part id' },
      { j: { id: "j1", parent: "stem", child: "stem" }, want: "cannot connect a part to itself" },
      { j: { id: "j1", parent: "stem", child: "shade", axis: "q" as "x" }, want: "axis must be x, y, or z" },
      { j: { id: "j1", parent: "stem", child: "shade", limitsDeg: [30, -10] }, want: "min <= max" },
      { j: { id: "j1", parent: "stem", child: "shade", limitsDeg: [-400, 0] }, want: "within -360..360 degrees" },
      { j: { id: "j1", parent: "stem", child: "shade", pivot: [0.5, 1.4, 0.5] }, want: "pivot must be relative object coordinates within 0..1" },
    ];
    for (const c of bad) {
      const v = validateManifest(lampWith([c.j]));
      expect(v.valid, `${JSON.stringify(c.j)} -> ${c.want}`).toBe(false);
      expect(v.errors.some((e) => e.message.includes(c.want)), JSON.stringify(v.errors)).toBe(true);
    }
  });

  it("duplikat id joint dan satu part jadi child dua joint ditolak", () => {
    const dup = validateManifest(
      lampWith([
        { id: "h", parent: "stem", child: "shade" },
        { id: "h", parent: "base", child: "stem" },
      ]),
    );
    expect(dup.errors.some((e) => e.message.includes('duplicate joint id "h"'))).toBe(true);
    const twoChild = validateManifest(
      lampWith([
        { id: "h1", parent: "stem", child: "shade" },
        { id: "h2", parent: "base", child: "shade" },
      ]),
    );
    expect(twoChild.errors.some((e) => e.message.includes('part "shade" is the child of more than one joint'))).toBe(true);
  });
});

describe("plan + builder joints (D196)", () => {
  it("planner: joints dipetakan dengan default (axis y, limits 0, pivot pusat)", () => {
    const m = lampWith([{ id: "h", parent: "stem", child: "shade" }]);
    const plan = planModeling(m);
    expect(plan.joints).toHaveLength(1);
    expect(plan.joints[0]).toMatchObject({ id: "h", parent: "stem", child: "shade", axis: "y" });
    expect(plan.joints[0]!.limitsDeg).toEqual([0, 0]);
    expect(plan.joints[0]!.pivot).toEqual([0.5, 0.5, 0.5]);
    // tanpa joints di manifest: plan.joints kosong (aset statis).
    expect(planModeling(lampManifest()).joints).toEqual([]);
  });

  it("builder: statement joint dipancarkan; child joint TANPA parent line; pivot relatif -> meter", async () => {
    const m = lampWith([
      { id: "shade_hinge", parent: "stem", child: "shade", axis: "y", limitsDeg: [-15, 15], pivot: [0.5, 0.9, 0.5] },
    ]);
    const plan = planModeling(m);
    // lamp fixture: scale normalized 1 m (heightM dari policy default).
    const built = buildSculptSource(plan, {});
    expect(built.source).toContain("joint shade_hinge parent=stem child=shade axis=y min=-15 max=15");
    // shade adalah child joint: parent stem TIDAK dipancarkan untuk shade.
    const shadeBlock = built.source.split("part shade")[1] ?? "";
    expect(shadeBlock).not.toMatch(/^parent stem/);
    // roundtrip: source diparse kernel -> eval -> facts.joints.
    const parsed = parseSculpt(built.source);
    expect(parsed.issues, JSON.stringify(parsed.issues)).toEqual([]);
    const ev = await evalSculpt(parsed.doc!);
    const f = sceneFacts(ev);
    expect(f.joints).toHaveLength(1);
    expect(f.joints[0]).toMatchObject({ id: "shade_hinge", parent: "stem", child: "shade", axis: "y" });
    // pivot meter = relatif * dimensi ter-skala (f: 1 m tinggi default).
    expect(f.joints[0]!.pivot[1]).toBeGreaterThan(0.5);
    // metadata TIDAK mengubah geometri: volume shade tetap sama tanpa joint.
    const evNoJ = await evalSculpt(parseSculpt(built.source.replace(/joint .*\n/g, "")).doc!);
    expect(ev.parts.find((p) => p.name === "shade")?.volume).toBeCloseTo(
      evNoJ.parts.find((p) => p.name === "shade")?.volume ?? -1,
      9,
    );
  });
});

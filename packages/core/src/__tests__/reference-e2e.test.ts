// D187: end-to-end fixture rekonstruksi (sprint plan v1.1 section 20):
// manifest -> validasi -> plan -> source -> parse -> eval -> GLB + PNG
// -> comparison -> report. Dua fixture: stylized (lamp) + realistic
// mechanical (robot). Exit criteria sprint dilock di sini.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../reference/validate.js";
import { planModeling, resolveScalePolicy } from "../reference/planner.js";
import { buildSculptSource } from "../reference/builder.js";
import { compareAgainstPlan } from "../reference/compare.js";
import { buildReport } from "../reference/report.js";
import { parseSculpt, evalSculpt, writeGlb, renderScene } from "@yuika/sculpt";
import { lampManifest, robotManifest } from "./fixtures/reference.js";
import type { ReferenceManifest } from "../reference/types.js";

async function runPipeline(manifest: ReferenceManifest) {
  const validation = validateManifest(manifest);
  expect(validation.valid, JSON.stringify(validation.errors)).toBe(true);
  const plan = planModeling(manifest);
  const build = buildSculptSource(plan, { scale: resolveScalePolicy(manifest) });
  const parsed = parseSculpt(build.source);
  expect(parsed.issues, JSON.stringify(parsed.issues)).toEqual([]);
  const evaluation = await evalSculpt(parsed.doc!);
  const glb = writeGlb(evaluation.parts, plan.referenceId);
  const render = await renderScene(evaluation.parts, evaluation.render);
  const comparison = compareAgainstPlan(plan, evaluation.parts, build.partNames);
  const report = buildReport(plan, build, evaluation, comparison);
  return { plan, build, evaluation, glb, render, comparison, report };
}

describe("reference reconstruction end-to-end (D187, sprint exit)", () => {
  it("stylized fixture (desk lamp): source valid, eval, GLB + PNG, report jujur", async () => {
    const out = await runPipeline(lampManifest());
    expect(out.evaluation.parts.length).toBe(3);
    expect(out.evaluation.parts.every((p) => p.tris > 0)).toBe(true);
    // GLB: header magic "glTF" + ukuran masuk akal.
    expect(out.glb.length).toBeGreaterThan(500);
    expect(String.fromCharCode(...out.glb.slice(0, 4))).toBe("glTF");
    // PNG: signature + dimensi render default (w=960).
    expect(out.render.png.length).toBeGreaterThan(1000);
    expect(out.render.png[0]).toBe(0x89);
    expect(out.render.w).toBe(960);
    // report merekam uncertainty + skala jujur.
    const text = out.report.lines.join("\n");
    expect(text).toContain("RECONSTRUCTION REPORT - ref_lamp");
    expect(text).toContain("uncertainty u_rear");
    expect(["pass", "refine", "manual_review"]).toContain(out.report.recommendation);
  });

  it("realistic mechanical fixture (inspection robot): mirror + material metal", async () => {
    const out = await runPipeline(robotManifest());
    expect(out.evaluation.parts.length).toBe(5);
    const shell = out.evaluation.parts.find((p) => p.name === "chassis")!;
    expect(shell.mat.metal).toBeCloseTo(0.9, 5);
    expect(shell.mat.name).toBe("mat_shell");
    expect(out.glb.length).toBeGreaterThan(500);
    expect(out.render.png[0]).toBe(0x89);
    // skala estimated_from_image -> assumption approximate tercatat.
    const text = out.report.lines.join("\n");
    expect(text).toContain("scale estimated from image");
    expect(text).toContain("comparison unavailable:");
  });

  it("D190 (Batch 4): kernel quality gate blokir PASS: report turun ke manual_review", async () => {
    // fixture dirusak: dua part terputus (union jauh) → gate FAIL.
    const badManifest = lampManifest();
    const broken = "scene \"q\"\npart body = box(1, 1, 1) + box(1, 1, 1).move(5, 0, 0)\n";
    const plan = planModeling(badManifest);
    const build = { source: broken, warnings: [], partNames: { body: "body" } } as never;
    const parsed = parseSculpt(broken);
    expect(parsed.issues).toEqual([]);
    const evaluation = await evalSculpt(parsed.doc!);
    const comparison: import("../reference/compare.js").ComparisonLite = {
      referenceId: "ref_lamp",
      recommendation: "pass",
      compared: [],
      unavailable: [],
      issues: [],
    };
    const report = buildReport(plan, build, evaluation, comparison);
    expect(report.kernelGate).toBe("fail");
    expect(report.recommendation).toBe("manual_review");
    const text = report.lines.join("\n");
    expect(text).toContain("kernel quality: fail");
    expect(text).toContain("disconnected solid");
    expect(text).toContain("comparison suggested pass, but kernel quality gate FAILED");
  });

  it("D190 (Batch 4): gate review (warning) menurunkan pass ke refine", async () => {
    const cleanManifest = lampManifest();
    const plan = planModeling(cleanManifest);
    const build = buildSculptSource(plan, { scale: resolveScalePolicy(cleanManifest) });
    const parsed = parseSculpt(build.source);
    const evaluation = await evalSculpt(parsed.doc!);
    const comparison: import("../reference/compare.js").ComparisonLite = {
      referenceId: "ref_lamp",
      recommendation: "pass",
      compared: [],
      unavailable: [],
      issues: [],
    };
    const report = buildReport(plan, build, evaluation, comparison);
    // fixture sehat → gate pass → pass tetap pass
    if (report.kernelGate === "pass") {
      expect(report.recommendation).toBe("pass");
      expect(report.lines.join("\n")).toContain("kernel quality: pass");
    } else {
      // gate review (mis. junction bbox) → pass turun ke refine, TIDAK pernah lebih tinggi
      expect(report.recommendation).not.toBe("pass");
    }
  });

  it("pipeline deterministik end-to-end (source + PNG byte-identical)", async () => {
    const a = await runPipeline(lampManifest());
    const b = await runPipeline(lampManifest());
    expect(b.build.source).toBe(a.build.source);
    expect(Array.from(b.render.png)).toEqual(Array.from(a.render.png));
    expect(Array.from(b.glb)).toEqual(Array.from(a.glb));
  });
});

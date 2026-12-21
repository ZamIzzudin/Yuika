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
import { lampManifest, robotManifest, mascotManifest, kettleManifest } from "./fixtures/reference.js";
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

/** D192: render validasi background kontras + comparison siluet. */
async function compareWithSilhouette(manifest: ReferenceManifest, bg: string) {
  const plan = planModeling(manifest);
  const build = buildSculptSource(plan, { scale: resolveScalePolicy(manifest) });
  const parsed = parseSculpt(build.source);
  expect(parsed.issues, JSON.stringify(parsed.issues)).toEqual([]);
  const evaluation = await evalSculpt(parsed.doc!);
  const camera = { az: evaluation.render.az ?? plan.primaryCamera.az, el: evaluation.render.el ?? plan.primaryCamera.el };
  const render = await renderScene(evaluation.parts, { ...evaluation.render, bg });
  const comparison = compareAgainstPlan(plan, evaluation.parts, build.partNames, {
    png: render.png,
    backgroundColor: bg,
    camera,
  });
  return { plan, build, evaluation, render, comparison };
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

  it("D191 (upgrade v1.2 Benchmark A): mascot fast path - mata di muka depan, kamera front, budget 2", async () => {
    const out = await runPipeline(mascotManifest());
    // kelas + rute + kamera: front icon dirender front, bukan hero.
    expect(out.plan.complexityClass).toBe("C1");
    expect(out.plan.route).toBe("fast");
    expect(out.plan.maxRefinements).toBe(2);
    expect(out.plan.primaryCamera.az).toBe(0);
    expect(out.evaluation.render.az).toBe(0);
    expect(out.plan.renderViews.length).toBe(1);
    // 3 part: body + dua mata, semua mesh valid.
    expect(out.evaluation.parts.length).toBe(3);
    expect(out.evaluation.parts.every((p) => p.tris > 0 && p.volume > 0)).toBe(true);
    // MATA DI MUKA DEPAN (failure mode asli): pusat mata z > pusat body z;
    // puncak mata <= puncak body (bukan tonjolan di atas kepala).
    const body = out.evaluation.parts.find((p) => p.name === "body")!;
    const eyeL = out.evaluation.parts.find((p) => p.name === "eye_l")!;
    const eyeR = out.evaluation.parts.find((p) => p.name === "eye_r")!;
    const bodyCenterZ = (body.bboxMin[2] + body.bboxMax[2]) / 2;
    const bodyTop = body.bboxMax[1];
    for (const eye of [eyeL, eyeR]) {
      const eyeCenterZ = (eye.bboxMin[2] + eye.bboxMax[2]) / 2;
      expect(eyeCenterZ, eye.name).toBeGreaterThan(bodyCenterZ + (body.bboxMax[2] - body.bboxMin[2]) * 0.2);
      expect(eye.bboxMax[1], eye.name).toBeLessThanOrEqual(bodyTop + 1e-6);
    }
    // simetris kiri/kanan (mirror).
    const lCx = (eyeL.bboxMin[0] + eyeL.bboxMax[0]) / 2;
    const rCx = (eyeR.bboxMin[0] + eyeR.bboxMax[0]) / 2;
    const bodyCx = (body.bboxMin[0] + body.bboxMax[0]) / 2;
    expect(rCx - bodyCx).toBeCloseTo(bodyCx - lCx, 4);
    // mata PIPIH: kedalaman (z) jauh lebih kecil dari lebar (x).
    const eyeDepth = eyeL.bboxMax[2] - eyeL.bboxMin[2];
    const eyeWidth = eyeL.bboxMax[0] - eyeL.bboxMin[0];
    expect(eyeDepth).toBeLessThan(eyeWidth * 0.75);
    // badan putih dominan + mata gelap: peran warna benar di source
    // (ResolvedMat.color = LINEAR RGB, sRGB^2.2; #f5f5f0 -> 0.913).
    expect(body.mat.color[0]).toBeCloseTo(0.913, 2);
    expect(body.mat.color[1]).toBeCloseTo(0.913, 2);
    expect(body.mat.color[2]).toBeCloseTo(0.871, 2);
    expect(eyeL.mat.color[0]).toBeLessThan(0.05);
    expect(eyeL.mat.color[1]).toBeLessThan(0.05);
    // kontras peran warna nyata (mata jauh lebih gelap dari badan).
    expect(eyeL.mat.color[0]).toBeLessThan(body.mat.color[0] - 0.5);
    // single genus solid body (sphere genus 0) + gate kernel lulus minimal review.
    expect(body.genus).toBe(0);
    expect(["pass", "review"]).toContain(out.report.kernelGate);
    // report membawa route + budget + tidak ada finding peran warna.
    const text = out.report.lines.join("\n");
    expect(text).toContain("route: fast (class C1");
    expect(text).toContain("refinement budget: at most 2 iterations");
    expect(text).not.toContain("largest part \"body\"");
    // deterministik di dalam batch D191 juga (sumber identik).
    const again = await runPipeline(mascotManifest());
    expect(again.build.source).toBe(out.build.source);
  });

  it("D192 (Benchmark A + Batch 7): siluet camera-matched - render cocok proyeksi mesh, simetri mirror", async () => {
    const out = await compareWithSilhouette(mascotManifest(), "#ff00ff");
    // siluet hadir + skor sehat (bukan kanvas polos - regresi D177).
    const silhouette = out.comparison.compared.find((c) => c.metric === "silhouette");
    expect(silhouette).toBeDefined();
    expect(silhouette!.score).toBeGreaterThanOrEqual(80);
    // pasangan mirror direncanakan -> metrik simetri hadir dan tinggi.
    const symmetry = out.comparison.compared.find((c) => c.metric === "symmetry");
    expect(symmetry).toBeDefined();
    expect(symmetry!.score).toBeGreaterThanOrEqual(90);
    // kamera yang dipakai = kamera referensi (front), bukan hero default.
    expect(out.evaluation.render.az).toBe(0);
    // unavailable tidak lagi menyembunyikan siluet.
    expect(out.comparison.unavailable.some((u) => u.startsWith("silhouette"))).toBe(false);
    // render validasi background kontras tetap deterministik byte-per-byte.
    const again = await compareWithSilhouette(mascotManifest(), "#ff00ff");
    expect(Array.from(again.render.png)).toEqual(Array.from(out.render.png));
  });

  it("D192 (Benchmark C, spec 11.3): benda mekanis - batas sah TETAP TERPISAH, tanpa fuse", async () => {
    const out = await runPipeline(kettleManifest());
    // routing: 5 part / 4 material / tanpa organic -> C2 structured.
    expect(out.plan.complexityClass).toBe("C2");
    expect(out.plan.route).toBe("structured");
    expect(out.plan.maxRefinements).toBe(3);
    expect(out.plan.renderViews.length).toBeGreaterThanOrEqual(3);
    expect(out.plan.renderViews.some((v) => v.purpose === "presentation")).toBe(true);
    // 5 part terpisah di mesh: TIDAK ada fuse menjadi satu solid.
    expect(out.evaluation.parts.length).toBe(5);
    expect(out.evaluation.parts.every((p) => p.tris > 0 && p.volume > 0)).toBe(true);
    for (const name of ["body", "lid", "hinge", "handle", "spout"]) {
      expect(out.evaluation.parts.some((p) => p.name === name), name).toBe(true);
    }
    // masing-masing part = statement terpisah di source (bukan boolean union lintas part).
    const source = out.build.source;
    for (const name of ["body", "lid", "hinge", "handle", "spout"]) {
      expect(source).toContain(`part ${name} =`);
    }
    // region material benar per part (mapping id -> mat).
    const body = out.evaluation.parts.find((p) => p.name === "body")!;
    const lid = out.evaluation.parts.find((p) => p.name === "lid")!;
    const hinge = out.evaluation.parts.find((p) => p.name === "hinge")!;
    const handle = out.evaluation.parts.find((p) => p.name === "handle")!;
    expect(body.mat.name).toBe("mat_body");
    expect(body.mat.metal).toBeCloseTo(0.8, 5);
    expect(lid.mat.name).toBe("mat_lid");
    expect(hinge.mat.name).toBe("mat_hinge");
    expect(handle.mat.name).toBe("mat_handle");
    // peran warna: badan (part terbesar) = warna dominan -> tanpa finding.
    expect(out.plan.findings.some((f) => f.startsWith("color roles"))).toBe(false);
    // report membawa route structured.
    const text = out.report.lines.join("\n");
    expect(text).toContain("route: structured (class C2");
    // siluet camera-matched sehat untuk aset mekanis juga.
    const sil = await compareWithSilhouette(kettleManifest(), "#ff00ff");
    const silhouette = sil.comparison.compared.find((c) => c.metric === "silhouette");
    expect(silhouette).toBeDefined();
    expect(silhouette!.score).toBeGreaterThanOrEqual(60);
    // deterministik.
    const again = await runPipeline(kettleManifest());
    expect(again.build.source).toBe(out.build.source);
    expect(Array.from(again.render.png)).toEqual(Array.from(out.render.png));
  });

  it("pipeline deterministik end-to-end (source + PNG byte-identical)", async () => {
    const a = await runPipeline(lampManifest());
    const b = await runPipeline(lampManifest());
    expect(b.build.source).toBe(a.build.source);
    expect(Array.from(b.render.png)).toEqual(Array.from(a.render.png));
    expect(Array.from(b.glb)).toEqual(Array.from(a.glb));
  });
});

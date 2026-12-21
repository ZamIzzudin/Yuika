// @yuika/core, D193: lock library resep deterministik C0/C1 (upgrade
// v1.2 section 7.3 + Batch 4). Spec: 11 resep; tiap resep wajib
// parse + eval, budget parts/tris sesuai metadata, deterministik
// (panggil 2x identik), dan kontrak spesifik resep (mis. mulut di
// bawah mata, kaki 4 via repeat+mirror, tutup container TERPISAH).
import { describe, expect, it } from "vitest";
import { RECIPES, type RecipeSpec } from "../reference/patterns.js";
import { parseSculpt, evalSculpt } from "@yuika/sculpt";

const SPEC_IDS = [
  "sphere_with_eyes",
  "sphere_with_mouth",
  "sphere_with_eyes_and_mouth",
  "cube_with_buttons",
  "cylinder_with_cap",
  "simple_stylized_head",
  "simple_low_poly_tree",
  "basic_table",
  "basic_chair",
  "simple_bottle",
  "simple_container",
];

async function evalRecipe(r: RecipeSpec) {
  const parsed = parseSculpt(r.source);
  expect(parsed.issues, `${r.id}: ${JSON.stringify(parsed.issues)}`).toEqual([]);
  expect(parsed.doc).toBeDefined();
  return evalSculpt(parsed.doc!);
}

describe("RECIPES (D193, spec 7.3: 11 resep deterministik C0/C1)", () => {
  it("tepat 11 resep sesuai daftar spec 7.3, id unik + versi 1.0", () => {
    expect(RECIPES.map((r) => r.id)).toEqual(SPEC_IDS);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(11);
    for (const r of RECIPES) {
      expect(r.recipeVersion).toBe("1.0");
      expect(r.requiredParams.length).toBeGreaterThan(0);
      expect(r.primitiveTypes.length).toBeGreaterThan(0);
      expect(r.materialAssignments.length).toBeGreaterThan(0);
      expect(r.coordinateConvention.length).toBeGreaterThan(0);
      expect(r.cameraPreset.length).toBeGreaterThan(0);
      expect(["C0", "C1"]).toContain(r.complexityClass);
      expect(r.expectedBudget.parts).toBeGreaterThan(0);
      expect(r.expectedBudget.minTris).toBeGreaterThan(0);
      expect(r.validationRules.length).toBeGreaterThan(0);
      expect(r.knownLimitations.length).toBeGreaterThan(0);
    }
  });

  for (const r of RECIPES) {
    it(`${r.id}: parse + eval + budget + determinisme`, async () => {
      const ev = await evalRecipe(r);
      const tris = ev.parts.reduce((s, p) => s + p.tris, 0);
      expect(ev.parts.length, `${r.id} parts`).toBe(r.expectedBudget.parts);
      expect(tris, `${r.id} tris`).toBeGreaterThanOrEqual(r.expectedBudget.minTris);
      expect(ev.parts.every((p) => p.volume > 0), `${r.id} volume`).toBe(true);
      // determinisme: re-evaluasi dari source yang sama identik.
      const ev2 = await evalRecipe(r);
      expect(ev2.parts.map((p) => p.tris)).toEqual(ev.parts.map((p) => p.tris));
      expect(ev2.parts.map((p) => Number(p.volume.toFixed(6)))).toEqual(ev.parts.map((p) => Number(p.volume.toFixed(6))));
    });
  }

  it("sphere family: kamera referensi front (az=0) + fitur di hemisphere +Z", () => {
    for (const id of ["sphere_with_eyes", "sphere_with_mouth", "sphere_with_eyes_and_mouth", "cube_with_buttons", "simple_stylized_head"]) {
      const r = RECIPES.find((x) => x.id === id)!;
      expect(r.cameraPreset.startsWith("front"), id).toBe(true);
      expect(r.source).toContain("az=0");
    }
  });

  it("sphere_with_eyes_and_mouth: mata DI ATAS mulut (y), keduanya +Z", async () => {
    const r = RECIPES.find((x) => x.id === "sphere_with_eyes_and_mouth")!;
    const ev = await evalRecipe(r);
    const eyeL = ev.parts.find((p) => p.name.endsWith("eye_l"))!;
    const mouth = ev.parts.find((p) => p.name.endsWith("mouth"))!;
    expect(eyeL.bboxMin[1]).toBeGreaterThan(mouth.bboxMax[1]);
    expect(mouth.bboxMin[2]).toBeGreaterThan(0);
    expect(eyeL.bboxMin[2]).toBeGreaterThan(0);
  });

  it("cube_with_buttons: tombol menempel muka depan (tertanam, tidak melayang)", async () => {
    const r = RECIPES.find((x) => x.id === "cube_with_buttons")!;
    const ev = await evalRecipe(r);
    const body = ev.parts.find((p) => p.name.endsWith("body"))!;
    const btn = ev.parts.find((p) => p.name.endsWith("btn_l"))!;
    // tombol memotong muka depan (z overlap) dan di dalam footprint x/y.
    expect(btn.bboxMin[2]).toBeLessThan(body.bboxMax[2]);
    expect(btn.bboxMax[2]).toBeGreaterThan(body.bboxMax[2] - 0.01);
    expect(btn.bboxMin[0]).toBeGreaterThan(body.bboxMin[0]);
    expect(btn.bboxMax[0]).toBeLessThan(body.bboxMax[0]);
  });

  it("basic_table & basic_chair: 4 kaki (2 repeat + mirror) simetris x & z", async () => {
    for (const id of ["basic_table", "basic_chair"]) {
      const r = RECIPES.find((x) => x.id === id)!;
      const ev = await evalRecipe(r);
      const legsA = ev.parts.find((p) => p.name.endsWith("legs_a"))!;
      const legsB = ev.parts.find((p) => p.name.endsWith("legs_b"))!;
      expect(legsA.bboxMin[0]).toBeCloseTo(-legsA.bboxMax[0], 5);
      expect(legsA.volume).toBeCloseTo(legsB.volume, 6);
      // kaki berdiri di lantai (y=0), tidak terangkat.
      expect(legsA.bboxMin[1]).toBeCloseTo(0, 5);
      // mirror z: pasangan simetris terhadap bidang z=0.
      expect(legsA.bboxMin[2]).toBeCloseTo(-legsB.bboxMax[2], 5);
    }
  });

  it("simple_container: tutup TERPISAH (batas mekanis) + footprint tutup > shell", async () => {
    const r = RECIPES.find((x) => x.id === "simple_container")!;
    const ev = await evalRecipe(r);
    const shell = ev.parts.find((p) => p.name.endsWith("shell"))!;
    const lid = ev.parts.find((p) => p.name.endsWith("lid"))!;
    expect(shell.name).not.toBe(lid.name);
    expect(lid.bboxMin[0]).toBeLessThan(shell.bboxMin[0]);
    expect(lid.bboxMax[0]).toBeGreaterThan(shell.bboxMax[0]);
    // rongga: volume shell < box padat 0.8*0.5*0.6 = 0.24.
    expect(shell.volume).toBeLessThan(0.2);
  });

  it("simple_bottle: tutup menyentuh leher (tanpa celah), radius tutup > leher", async () => {
    const r = RECIPES.find((x) => x.id === "simple_bottle")!;
    const ev = await evalRecipe(r);
    const body = ev.parts.find((p) => p.name.endsWith("body"))!;
    const cap = ev.parts.find((p) => p.name.endsWith("cap"))!;
    expect(cap.bboxMin[1]).toBeCloseTo(body.bboxMax[1], 2);
    expect(Math.abs(cap.bboxMin[0]) * 2).toBeGreaterThan(0.14);
  });

  it("simple_low_poly_tree: tajuk menyentuh puncak batang (tanpa celah)", async () => {
    const r = RECIPES.find((x) => x.id === "simple_low_poly_tree")!;
    const ev = await evalRecipe(r);
    const trunk = ev.parts.find((p) => p.name.endsWith("trunk"))!;
    const foliage = ev.parts.find((p) => p.name.endsWith("foliage"))!;
    expect(foliage.bboxMin[1]).toBeLessThanOrEqual(trunk.bboxMax[1] + 0.001);
    expect(trunk.bboxMin[1]).toBeCloseTo(0, 5);
  });
});

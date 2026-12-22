// D210 (spec fase 5/11): strategy layer kamera — profil deterministik
// dari fakta adegan; kernel tetap menerima parameter eksplisit.
import { describe, expect, it } from "vitest";
import { planCameraProfile } from "../strategy.js";
import { parseSculpt } from "../parse.js";
import { evalSculpt } from "../eval.js";
import { rasterizeScene } from "../raster.js";

async function partsOf(src: string) {
  const p = parseSculpt(src);
  if (!p.doc) throw new Error("parse failed");
  return evalSculpt(p.doc);
}

const CUBE = 'scene "c"\npart body = box(1, 1, 1)\n  mat color=#cccccc rough=0.5\nrender w=160 h=120 bg=#f4f6f8';
const FLAT = 'scene "f"\npart floor = box(4, 0.5, 4)\n  mat color=#d0d0d0 rough=0.8\nrender w=160 h=120 bg=#f4f6f8';
const TALL = 'scene "t"\npart tower = box(0.5, 3, 0.5)\n  mat color=#d0d0d0 rough=0.8\nrender w=160 h=120 bg=#f4f6f8';
const TWO = 'scene "two"\npart small = box(0.3, 0.3, 0.3).move(-0.8, 0.15, 0)\n  mat color=#cccccc rough=0.5\npart big = box(1.2, 1.2, 1.2).move(0.8, 0.6, 0)\n  mat color=#e8b04b rough=0.4\nrender w=160 h=120 bg=#f4f6f8';

describe("D210 strategy: planCameraProfile (spec 11)", () => {
  it("iso: framing studio standar", async () => {
    const ev = await partsOf(CUBE);
    const p = planCameraProfile(ev.renderParts, "iso");
    expect(p.az).toBe(35);
    expect(p.el).toBe(18);
    expect(p.gap).toBe(0.1);
    expect(p.fovYDeg).toBe(32);
    expect(p.focus).toBeNull();
  });

  it("interior: eye-level + fov lebar", async () => {
    const ev = await partsOf(CUBE);
    const p = planCameraProfile(ev.renderParts, "interior");
    expect(p.el).toBe(8);
    expect(p.fovYDeg).toBe(55);
  });

  it("closeup: framing ketat + part fokus deterministik", async () => {
    const ev = await partsOf(TWO);
    const p = planCameraProfile(ev.renderParts, "closeup");
    expect(p.gap).toBeLessThan(0); // dist lebih dekat
    expect(p.focus).toBe("big"); // volume bbox terbesar
    // deterministik: panggil ulang identik
    const q = planCameraProfile(ev.renderParts, "closeup");
    expect(q).toEqual(p);
  });

  it("auto: heuristik bentuk (pipih -> el tinggi; menjulang -> el turun)", async () => {
    const flat = await partsOf(FLAT);
    const tall = await partsOf(TALL);
    const cube = await partsOf(CUBE);
    expect(planCameraProfile(flat.renderParts, "auto").el).toBe(30);
    expect(planCameraProfile(tall.renderParts, "auto").el).toBe(22);
    expect(planCameraProfile(cube.renderParts, "auto").el).toBe(18);
  });

  it("auto: adegan kosong → default iso", () => {
    const p = planCameraProfile([], "auto");
    expect(p.az).toBe(35);
    expect(p.el).toBe(18);
  });

  it("terhubung ke kernel: fovYDeg strategi terlihat di report", async () => {
    const ev = await partsOf(CUBE);
    const plan = planCameraProfile(ev.renderParts, "interior");
    const r = rasterizeScene(ev.renderParts, {
      ...ev.render,
      lights: ev.lights,
      el: plan.el,
      gap: plan.gap,
      fovYDeg: plan.fovYDeg,
    });
    expect(r.report.camera.el).toBeCloseTo(8, 1);
    expect(r.report.camera.fovYDeg).toBeCloseTo(55, 1);
  });

  it("parse: render profile=closeup tersimpan di doc (error utk nilai asing)", async () => {
    const ok = parseSculpt('scene "x"\npart a = box(1, 1, 1)\nrender profile=closeup');
    expect(ok.doc?.render.profile).toBe("closeup");
    const bad = parseSculpt('scene "x"\npart a = box(1, 1, 1)\nrender profile=orbit');
    expect(bad.issues?.[0]?.message).toContain("auto, iso, closeup, interior");
    // eval default: profile "auto"
    const ev = await evalSculpt(ok.doc!);
    expect(ev.render.profile).toBe("closeup");
  });
});

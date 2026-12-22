// D210 (spec fase 4, 5.6): error-bound dmath vs referensi Math.* —
// TEST boleh memakai Math (referensi); KERNEL tidak. Batas = hasil
// pengukuran empiris (margin ~2x) — memastikan deterministik tidak
// berubah jadi tidak-akurat. Ditambah properti warna: soft-clip
// (C1-kontinu, monoton, saturasi) + sRGB piecewise.
import { describe, expect, it } from "vitest";
import {
  dasin,
  datan,
  datan2,
  dcos,
  dcbrt,
  dpow5inv,
  dPowInt,
  dPowInv2_4,
  dPow2_4,
  dsin,
  dtan,
} from "../dmath.js";
import { softClip } from "../raster.js";
import { srgbToLinear } from "../model.js";

const PI = Math.PI;

describe("D210 dmath error bounds (spec 5.6)", () => {
  it("dsin/dcos: |err| < 1e-8 pada -2pi..2pi", () => {
    let e = 0;
    for (let d = -720; d <= 720; d += 0.25) {
      const x = (d * PI) / 180;
      e = Math.max(e, Math.abs(dsin(x) - Math.sin(x)), Math.abs(dcos(x) - Math.cos(x)));
    }
    expect(e).toBeLessThan(1e-8);
  });

  it("dtan: |err| < 1e-6 menjauhi kutub", () => {
    let e = 0;
    for (let d = -720; d <= 720; d += 0.25) {
      const x = (d * PI) / 180;
      const nearPole = Math.abs(((d % 180) + 180) % 180 - 90) < 1;
      if (nearPole) continue;
      e = Math.max(e, Math.abs(dtan(x) - Math.tan(x)));
    }
    expect(e).toBeLessThan(1e-6);
  });

  it("dasin/datan/datan2: |err| < 1e-6", () => {
    let e = 0;
    for (let i = -899; i <= 899; i += 5) {
      const x = (i / 10) * (PI / 180);
      e = Math.max(e, Math.abs(dasin(Math.max(-1, Math.min(1, x))) - Math.asin(Math.max(-1, Math.min(1, x)))));
      e = Math.max(e, Math.abs(datan(x) - Math.atan(x)));
    }
    for (let y = -2; y <= 2; y += 0.125) {
      for (let x = -2; x <= 2; x += 0.125) {
        e = Math.max(e, Math.abs(datan2(y, x) - Math.atan2(y, x)));
      }
    }
    expect(e).toBeLessThan(1e-6);
  });

  it("dcbrt & dpow5inv (akar pangkat 3/5): |err| < 1e-12", () => {
    let e = 0;
    for (let i = -100; i <= 100; i++) {
      const x = i / 10;
      if (x !== 0) e = Math.max(e, Math.abs(dcbrt(x) - Math.cbrt(x)));
    }
    for (let i = 1; i <= 200; i++) {
      const x = i / 20;
      e = Math.max(e, Math.abs(dpow5inv(x) - Math.pow(x, 0.2)));
    }
    expect(e).toBeLessThan(1e-12);
  });

  it("dPow2_4 / dPowInv2_4 (sRGB gamma): |err| < 1e-12 + roundtrip", () => {
    let e = 0;
    let r = 0;
    for (let i = 0; i <= 500; i++) {
      const x = i / 500;
      e = Math.max(e, Math.abs(dPow2_4(x) - Math.pow(x, 2.4)), Math.abs(dPowInv2_4(x) - Math.pow(x, 1 / 2.4)));
      r = Math.max(r, Math.abs(dPowInv2_4(dPow2_4(x)) - x));
    }
    expect(e).toBeLessThan(1e-12);
    expect(r).toBeLessThan(1e-12);
  });

  it("dPowInt vs Math.pow: |err| < 1e-12 (n 0..40)", () => {
    let e = 0;
    for (let n = 0; n <= 40; n++) {
      for (let i = 0; i <= 100; i++) {
        const b = i / 100;
        e = Math.max(e, Math.abs(dPowInt(b, n) - Math.pow(b, n)));
      }
    }
    expect(e).toBeLessThan(1e-12);
  });

  it("edge: 0, 1, -1, dan clamp domain", () => {
    expect(dsin(0)).toBe(0);
    expect(dcos(0)).toBe(1);
    expect(dtan(0)).toBe(0);
    expect(dasin(1)).toBeCloseTo(PI / 2, 6);
    expect(dasin(-1)).toBeCloseTo(-PI / 2, 6);
    expect(datan(0)).toBe(0);
    expect(datan2(1, 0)).toBeCloseTo(PI / 2, 6);
    expect(datan2(-1, 0)).toBeCloseTo(-PI / 2, 6);
    expect(datan2(0, 1)).toBe(0);
    expect(datan2(0, -1)).toBeCloseTo(PI, 6);
    expect(dcbrt(0)).toBe(0);
    expect(dPow2_4(0)).toBe(0);
    expect(dPowInv2_4(0)).toBe(0);
    expect(dPowInt(0.5, 0)).toBe(1);
  });
});

describe("D210 color pipeline (spec 9)", () => {
  it("softClip: identitas di bawah 0.8, C1 di 0.8, monoton, saturasi < 1", () => {
    expect(softClip(0.5)).toBe(0.5);
    expect(softClip(0.8)).toBe(0.8);
    // kontinuitas nilai + kemiringan (slope kanan di 0.8 = 1/(1+t)^2 = 1)
    const h = 0.002;
    const slope = (softClip(0.8 + h) - softClip(0.8 - h)) / (2 * h);
    expect(Math.abs(slope - 1)).toBeLessThan(0.02);
    // monoton pada 0..6
    for (let x = 0; x < 6; x += 0.01) {
      expect(softClip(x + 0.01)).toBeGreaterThanOrEqual(softClip(x));
    }
    // saturasi halus: tidak pernah melewati 1, tapi mendekati
    for (let x = 0; x < 50; x += 0.5) expect(softClip(x)).toBeLessThanOrEqual(1);
    expect(softClip(100)).toBeGreaterThan(0.99);
    expect(softClip(100)).toBeLessThan(1);
  });

  it("srgbToLinear: piecewise (threshold 0.04045, 12.92, 2.4)", () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 12);
    // cabang linear: c/12.92
    expect(srgbToLinear(0.02)).toBeCloseTo(0.02 / 12.92, 12);
    // kontinuitas di threshold (0.04045/12.92 vs ((0.04045+0.055)/1.055)^2.4)
    const linearBranch = 0.04045 / 12.92;
    expect(Math.abs(srgbToLinear(0.04045 + 1e-9) - linearBranch)).toBeLessThan(1e-6);
    // nilai acuan: 0.5 sRGB = 0.2140 linear
    expect(srgbToLinear(0.5)).toBeCloseTo(0.21404114, 6);
  });
});

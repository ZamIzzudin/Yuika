// D191: test placement (upgrade v1.2 Batch 2 kalibrasi + section 7.2
// aturan permukaan) - kamera front melihat +Z; fitur gambar atas
// TIDAK otomatis di puncak world-Y; mata pipih; bounds konsisten
// dengan flattenScale; deterministik.
import { describe, expect, it } from "vitest";
import {
  cameraDirection,
  placeOnSphere,
  sphereFromBodyBounds,
  surfaceFeatureGeom,
  viewTypeCamera,
} from "../reference/placement.js";

describe("viewTypeCamera (D191 section 8)", () => {
  it("preset front = az 0 el 10 (mencocokkan view referensi)", () => {
    const c = viewTypeCamera("front");
    expect(c.az).toBe(0);
    expect(c.basis).toContain("reference-matched");
  });
  it("side az 90; rear az 180; top el 80; default hero 35/18", () => {
    expect(viewTypeCamera("side").az).toBe(90);
    expect(viewTypeCamera("rear").az).toBe(180);
    expect(viewTypeCamera("top").el).toBe(80);
    expect(viewTypeCamera(undefined).az).toBe(35);
    expect(viewTypeCamera("detail").el).toBe(18);
  });
});

describe("cameraDirection + placeOnSphere (kalibrasi Batch 2)", () => {
  it("az=0 el=0 -> arah +Z (kamera depan)", () => {
    const d = cameraDirection(0, 0);
    expect(d[0]).toBeCloseTo(0, 5);
    expect(d[1]).toBeCloseTo(0, 5);
    expect(d[2]).toBeCloseTo(1, 5);
  });

  const body = { center: [0.5, 0.525, 0.5] as [number, number, number], radius: 0.35 };

  it("mata tengah (u=v=0.5) kamera depan: tepat arah kamera (+Z), bukan puncak", () => {
    const p = placeOnSphere(body, { u: 0.5, v: 0.5, w: 0.14, h: 0.14 }, { az: 0, el: 10 });
    // di permukaan depan (dikurangi embed kecil): z jauh di atas pusat,
    // y mendekati pusat (BUKAN top sphere).
    expect(p.position[2]).toBeGreaterThan(body.center[2]! + body.radius * 0.8);
    expect(p.position[1]).toBeLessThan(body.center[1]! + body.radius * 0.35);
    expect(p.direction[2]).toBeGreaterThan(0.9);
    // jarak dari pusat ~ radius - embed (fitur tertanam, bukan melayang).
    const dist = Math.hypot(p.position[0]! - 0.5, p.position[1]! - 0.525, p.position[2]! - 0.5);
    expect(dist).toBeGreaterThan(body.radius * 0.8);
    expect(dist).toBeLessThanOrEqual(body.radius);
  });

  it("image-space v tinggi (mata atas) TIDAK = puncak world-Y; offset terbatas", () => {
    const low = placeOnSphere(body, { u: 0.5, v: 0.3, w: 0.1, h: 0.1 }, { az: 0, el: 10 });
    const high = placeOnSphere(body, { u: 0.5, v: 0.8, w: 0.1, h: 0.1 }, { az: 0, el: 10 });
    expect(high.position[1]).toBeGreaterThan(low.position[1]);
    // fitur tetap di hemisphere kamera (arah z tetap dominan).
    expect(high.direction[2]).toBeGreaterThan(0.5);
    expect(high.position[1]).toBeLessThan(body.center[1]! + body.radius * 0.9);
  });

  it("u kiri/kanan: geser X, mirror simetris terhadap pusat", () => {
    const left = placeOnSphere(body, { u: 0.4, v: 0.55, w: 0.14, h: 0.14 }, { az: 0, el: 10 });
    const right = placeOnSphere(body, { u: 0.6, v: 0.55, w: 0.14, h: 0.14 }, { az: 0, el: 10 });
    expect(left.position[0]).toBeLessThan(0.5);
    expect(right.position[0]).toBeGreaterThan(0.5);
    expect(right.position[0]! - 0.5).toBeCloseTo(0.5 - left.position[0]!, 6);
    expect(right.position[1]).toBeCloseTo(left.position[1]!, 6);
  });

  it("kamera side (az 90): fitur tengah pindah ke +X (permukaan samping)", () => {
    const p = placeOnSphere(body, { u: 0.5, v: 0.5, w: 0.1, h: 0.1 }, { az: 90, el: 10 });
    expect(p.direction[0]).toBeGreaterThan(0.9);
    expect(p.direction[2]).toBeCloseTo(0, 5);
  });

  it("embed menjaga fitur menempel (jarak <= radius, >= 50% radius)", () => {
    for (const [u, v] of [[0.2, 0.2], [0.5, 0.5], [0.8, 0.9]] as const) {
      const p = placeOnSphere(body, { u, v, w: 0.1, h: 0.1 }, { az: 0, el: 10 });
      const dist = Math.hypot(p.position[0]! - 0.5, p.position[1]! - 0.525, p.position[2]! - 0.5);
      expect(dist).toBeLessThanOrEqual(body.radius + 1e-9);
      expect(dist).toBeGreaterThanOrEqual(body.radius * 0.5);
    }
  });

  it("deterministik", () => {
    const a = placeOnSphere(body, { u: 0.42, v: 0.61, w: 0.14, h: 0.2 }, { az: 0, el: 10 });
    const b = placeOnSphere(body, { u: 0.42, v: 0.61, w: 0.14, h: 0.2 }, { az: 0, el: 10 });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
});

describe("sphereFromBodyBounds + surfaceFeatureGeom (kontrak builder)", () => {
  it("sphere bottom-anchored: pusat y = min.y + R", () => {
    const s = sphereFromBodyBounds({ min: [0.15, 0.1, 0.15], max: [0.85, 1, 0.85] });
    expect(s.radius).toBeCloseTo(0.45, 6);
    expect(s.center[0]).toBeCloseTo(0.5, 6);
    expect(s.center[1]).toBeCloseTo(0.1 + 0.45, 6);
  });

  it("bounds + flattenScale konsisten: sphere max/2 * scale mengisi bounds", () => {
    const placement = placeOnSphere({ center: [0.5, 0.55, 0.5], radius: 0.35 }, { u: 0.5, v: 0.6, w: 0.14, h: 0.2 }, { az: 0, el: 10 });
    const { bounds, flattenScale } = surfaceFeatureGeom(placement, { w: 0.14, h: 0.2, d: 0.14 });
    const w = bounds.max[0]! - bounds.min[0]!;
    const h = bounds.max[1]! - bounds.min[1]!;
    const d = bounds.max[2]! - bounds.min[2]!;
    const maxDim = Math.max(w, h, d);
    const r = maxDim / 2;
    // sphere(r).scale(x,y,z) menghasilkan extent 2r*scale per sumbu.
    expect(2 * r * flattenScale.x).toBeCloseTo(w, 6);
    expect(2 * r * flattenScale.y).toBeCloseTo(h, 6);
    expect(2 * r * flattenScale.z).toBeCloseTo(d, 6);
    // sumbu arah kamera (z, front) ter-flatten.
    expect(flattenScale.z).toBeLessThan(flattenScale.y);
    expect(flattenScale.y).toBeCloseTo(1, 6);
  });

  it("kamera side: sumbu pipih ikut pindah ke X (bukan selalu z)", () => {
    const placement = placeOnSphere({ center: [0.5, 0.55, 0.5], radius: 0.35 }, { u: 0.5, v: 0.5, w: 0.14, h: 0.14 }, { az: 90, el: 10 });
    const { flattenScale } = surfaceFeatureGeom(placement, { w: 0.14, h: 0.14, d: 0.14 });
    expect(flattenScale.x).toBeLessThan(1);
    expect(flattenScale.z).toBeCloseTo(1, 6);
  });
});

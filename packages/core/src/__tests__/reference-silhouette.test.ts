// D192: unit test analisis siluet (upgrade v1.2 Batch 7, keputusan
// segmentasi: piksel pada RENDER model + ekspektasi proyeksi vertex
// dengan matematika kamera identik renderer). PNG sintetis dibangun
// manual (RGB filter-0 + node:zlib) - decoder kernel membaca format
// yang sama dengan output renderScene.
import { describe, expect, it } from "vitest";
import { deflateSync } from "node:zlib";
import { analyzeSilhouette, projectedSilhouetteBBox } from "../reference/compare.js";
import type { PartResult } from "@yuika/sculpt";

function makePng(w: number, h: number, rgb: Uint8Array): Uint8Array {
  const stride = w * 3;
  const raw = new Uint8Array((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 6 });
  const out: number[] = [];
  for (const b of [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) out.push(b);
  const chunk = (type: string, data: Uint8Array): void => {
    out.push((data.length >>> 24) & 0xff, (data.length >>> 16) & 0xff, (data.length >>> 8) & 0xff, data.length & 0xff);
    for (const ch of type) out.push(ch.charCodeAt(0));
    for (const b of data) out.push(b);
    out.push(0, 0, 0, 0); // CRC dilewati decoder kita; tetap valid secara struktur
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w, false);
  dv.setUint32(4, h, false);
  ihdr[8] = 8;
  ihdr[9] = 2;
  chunk("IHDR", ihdr);
  chunk("IDAT", idat);
  chunk("IEND", new Uint8Array(0));
  return new Uint8Array(out);
}

/** kanvas bg magenta + kotak objek (x0..x1, y0..y1, ink) sebagai RGB. */
function canvas(w: number, h: number, box: { x0: number; y0: number; x1: number; y1: number }, ink: [number, number, number]): Uint8Array {
  const rgb = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    rgb[i * 3] = 255;
    rgb[i * 3 + 1] = 0;
    rgb[i * 3 + 2] = 255;
  }
  for (let y = box.y0; y <= box.y1; y++) {
    for (let x = box.x0; x <= box.x1; x++) {
      const i = (y * w + x) * 3;
      rgb[i] = ink[0];
      rgb[i + 1] = ink[1];
      rgb[i + 2] = ink[2];
    }
  }
  return makePng(w, h, rgb);
}

const MAGENTA = "#ff00ff";

describe("analyzeSilhouette (D192)", () => {
  it("kotak simetris: coverage/aspect/symmetry tepat", () => {
    // 8x6, kotak 4x4 di tengah: x 2..5, y 1..4.
    const png = canvas(8, 6, { x0: 2, y0: 1, x1: 5, y1: 4 }, [240, 240, 240]);
    const m = analyzeSilhouette(png, MAGENTA);
    expect(m).toBeDefined();
    expect(m!.pixels).toBe(16);
    expect(m!.coverage).toBeCloseTo(16 / 48, 5);
    expect(m!.aspect).toBeCloseTo(1, 5);
    expect(m!.bbox).toEqual({ x0: 2, y0: 1, x1: 5, y1: 4 });
    expect(m!.mirrorSymmetry).toBeCloseTo(1, 5);
    expect(m!.center.cx).toBeCloseTo(0.5, 2);
  });

  it("mask asimetris: mirrorSymmetry turun", () => {
    // kotak simetris 4x4 + tonjolan 2 piksel di satu sisi.
    const w = 8;
    const h = 6;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      rgb[i * 3] = 255;
      rgb[i * 3 + 1] = 0;
      rgb[i * 3 + 2] = 255;
    }
    const paint = (x: number, y: number): void => {
      const i = (y * w + x) * 3;
      rgb[i] = 30;
      rgb[i + 1] = 30;
      rgb[i + 2] = 30;
    };
    for (let y = 1; y <= 4; y++) {
      for (let x = 2; x <= 5; x++) paint(x, y);
    }
    paint(6, 2);
    paint(6, 3);
    const m = analyzeSilhouette(makePng(w, h, rgb), MAGENTA);
    expect(m).toBeDefined();
    expect(m!.mirrorSymmetry).toBeLessThan(0.9);
    expect(m!.pixels).toBe(16 + 2);
  });

  it("kanvas polos (semua background) -> undefined", () => {
    const png = canvas(6, 4, { x0: 0, y0: 0, x1: -1, y1: -1 }, [255, 0, 255]);
    expect(analyzeSilhouette(png, MAGENTA)).toBeUndefined();
  });

  it("objek menyerupai background -> undefined (toleransi kanal)", () => {
    // bg #f4f6f8 vs objek #f5f5f0: selisih total < toleransi 60.
    const w = 4;
    const h = 4;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      rgb[i * 3] = 244;
      rgb[i * 3 + 1] = 246;
      rgb[i * 3 + 2] = 248;
    }
    rgb[0] = 245;
    rgb[1] = 245;
    rgb[2] = 240;
    expect(analyzeSilhouette(makePng(w, h, rgb), "#f4f6f8")).toBeUndefined();
  });

  it("background hex invalid -> undefined", () => {
    const png = canvas(4, 4, { x0: 1, y0: 1, x1: 2, y1: 2 }, [0, 0, 0]);
    expect(analyzeSilhouette(png, "nothex")).toBeUndefined();
  });
});

describe("projectedSilhouetteBBox (D192)", () => {
  const fakePart = (positions: Float32Array, bboxMin: [number, number, number], bboxMax: [number, number, number]) =>
    ({ positions, bboxMin, bboxMax }) as unknown as PartResult;

  it("kubus di depan kamera: bbox masuk frame, rasio ~1", () => {
    // kubus 1x1x1 (8 vertex) di origin.
    const verts: number[] = [];
    for (const x of [-0.5, 0.5]) for (const y of [0, 1]) for (const z of [-0.5, 0.5]) verts.push(x, y, z);
    const part = fakePart(new Float32Array(verts), [-0.5, 0, -0.5], [0.5, 1, 0.5]);
    const bbox = projectedSilhouetteBBox([part], 0, 10, 960, 720);
    expect(bbox).toBeDefined();
    expect(bbox!.x0).toBeGreaterThanOrEqual(0);
    expect(bbox!.x1).toBeLessThanOrEqual(959);
    expect(bbox!.y0).toBeGreaterThanOrEqual(0);
    expect(bbox!.y1).toBeLessThanOrEqual(719);
    const w = bbox!.x1 - bbox!.x0;
    const hh = bbox!.y1 - bbox!.y0;
    // kubus dengan el=10: tinggi proyeksi sedikit > lebar (tilt), rasio 0.8..1.2.
    expect(w / hh).toBeGreaterThan(0.8);
    expect(w / hh).toBeLessThan(1.2);
  });

  it("tanpa part -> undefined (jalur defensif)", () => {
    expect(projectedSilhouetteBBox([], 0, 10, 100, 100)).toBeUndefined();
  });
});

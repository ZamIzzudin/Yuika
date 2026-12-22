// D225: pnglite — PNG encoder browser-safe (fixed-Huffman DEFLATE).
// Validasi silang: output di-decode pakai decodePngRgb (node:zlib) —
// kalau stream DEFLATE salah, inflate melempar.
import { describe, expect, it } from "vitest";
import { writePngLite } from "../pnglite.js";
import { decodePngRgb } from "../png.js";

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return s >>> 0;
  };
}

describe("D225 pnglite (browser-safe PNG)", () => {
  it("roundtrip checker 128x128 via node inflate", () => {
    const w = 128;
    const h = 128;
    const tile = new Uint8Array(w * h * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = (x < 64 ? 1 : 0) ^ (y < 64 ? 1 : 0) ? 231 : 89;
        const o = (y * w + x) * 3;
        tile[o] = c;
        tile[o + 1] = c;
        tile[o + 2] = c;
      }
    }
    const png = writePngLite(w, h, tile);
    expect([...png.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.length).toBeLessThan(5000);
    const dec = decodePngRgb(png);
    expect(dec.w).toBe(w);
    expect(dec.h).toBe(h);
    expect(dec.rgb).toEqual(tile);
  });

  it("roundtrip data pseudo-acak (worst case kompresi)", () => {
    const rnd = lcg(7);
    const w = 32;
    const h = 16;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0; i < rgb.length; i++) rgb[i] = rnd() & 0xff;
    const dec = decodePngRgb(writePngLite(w, h, rgb));
    expect(dec.rgb).toEqual(rgb);
  });

  it("roundtrip data berulang panjang (LZ77 lintas scanline)", () => {
    const w = 40;
    const h = 20;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0; i < rgb.length; i++) rgb[i] = [10, 200, 30][i % 3]!;
    const dec = decodePngRgb(writePngLite(w, h, rgb));
    expect(dec.rgb).toEqual(rgb);
  });

  it("determinisme byte (input sama = output sama)", () => {
    const rnd = lcg(99);
    const w = 24;
    const h = 24;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0; i < rgb.length; i++) rgb[i] = rnd() & 0xff;
    const a = writePngLite(w, h, rgb);
    const b = writePngLite(w, h, rgb);
    expect([...a]).toEqual([...b]);
  });

  it("encoder kecil: input 1x1 dan 2x1", () => {
    expect(decodePngRgb(writePngLite(1, 1, new Uint8Array([1, 2, 3]))).rgb).toEqual(new Uint8Array([1, 2, 3]));
    expect(decodePngRgb(writePngLite(2, 1, new Uint8Array([9, 8, 7, 6, 5, 4]))).rgb).toEqual(new Uint8Array([9, 8, 7, 6, 5, 4]));
  });
});

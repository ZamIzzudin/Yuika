// D195 (TIER 2 fase 1): UV planar per part - proyeksi sumbu dominan,
// normalisasi bbox part, degenerate extent -> 0.5, deterministik.
import { describe, expect, it } from "vitest";
import { evalSculpt, parseSculpt } from "../index.js";
import { planarUvs } from "../uv.js";

const run = async (src: string) => {
  const p = parseSculpt(src);
  if (!p.doc) throw new Error(p.issues[0]?.message ?? "parse failed");
  return evalSculpt(p.doc);
};

describe("planarUvs (D195)", () => {
  it("box kubus: sumbu dominan tie-break deterministik, u/v dari dua sumbu sisa", async () => {
    // box(1,1,1) di origin: ketiga extent 1 -> axis = 0 (tie-break
    // indeks terkecil); u = y, v = z; sudut (0,0,0) -> (0,0).
    const ev = await run("part a = box(1, 1, 1)\n");
    const p = ev.parts[0]!;
    const { uvs, axis } = planarUvs(p.positions, p.bboxMin, p.bboxMax);
    expect(axis).toBe(0);
    expect(uvs.length).toBe(p.positions.length / 3 * 2);
    // cari vertex sudut: box(1,1,1) terpusat x/z [−0.5,0.5], y [0,1]
    // (bottom-anchored) — sudut (−0.5,0,−0.5) → uv (0,0); (0.5,1,0.5) → (1,1).
    let uv000: [number, number] | undefined;
    let uv111: [number, number] | undefined;
    for (let i = 0; i < p.positions.length / 3; i++) {
      const x = p.positions[i * 3]!;
      const y = p.positions[i * 3 + 1]!;
      const z = p.positions[i * 3 + 2]!;
      if (x === -0.5 && y === 0 && z === -0.5) uv000 = [uvs[i * 2]!, uvs[i * 2 + 1]!];
      if (x === 0.5 && y === 1 && z === 0.5) uv111 = [uvs[i * 2]!, uvs[i * 2 + 1]!];
    }
    expect(uv000).toBeDefined();
    expect(uv000).toEqual([0, 0]);
    expect(uv111).toEqual([1, 1]);
  });

  it("box lonjong: sumbu terpanjang jadi normal; u/v = dua sumbu terpendek", async () => {
    // extent x = 2 dominan -> axis = 0, u = y, v = z.
    // extent x = 2 dominan -> axis = 0, u = y, v = z. Corner y max =
    // 1.5 (move y 0.5), z max = 0.5.
    const ev = await run("part a = box(2, 1, 0.5).move(1, 0.5, 0.25)\n");
    const p = ev.parts[0]!;
    const { uvs, axis } = planarUvs(p.positions, p.bboxMin, p.bboxMax);
    expect(axis).toBe(0);
    let uvMax: [number, number] | undefined;
    for (let i = 0; i < p.positions.length / 3; i++) {
      if (p.positions[i * 3 + 1]! === 1.5 && p.positions[i * 3 + 2]! === 0.5) {
        uvMax = [uvs[i * 2]!, uvs[i * 2 + 1]!];
      }
    }
    expect(uvMax).toEqual([1, 1]);
  });

  it("silinder tegak: axis = y, u/v = (x, z); semua nilai di [0,1]", async () => {
    const ev = await run("part a = cyl(r=0.5, h=2, seg=12)\n");
    const p = ev.parts[0]!;
    const { uvs, axis } = planarUvs(p.positions, p.bboxMin, p.bboxMax);
    expect(axis).toBe(1);
    for (let i = 0; i < uvs.length; i++) {
      expect(uvs[i]!).toBeGreaterThanOrEqual(0);
      expect(uvs[i]!).toBeLessThanOrEqual(1);
    }
  });

  it("extent degenerate (sheet): koordinat sumbu itu 0.5, bukan NaN", () => {
    // bbox z = 0 (sheet datar): axis = 0 atau 1, sumbu z -> 0.5.
    const uvs = planarUvs(
      new Float32Array([0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0]),
      [0, 0, 0],
      [1, 1, 0],
    );
    expect(uvs.axis).toBe(0);
    for (let i = 0; i < 4; i++) {
      expect(uvs.uvs[i * 2 + 1]!).toBe(0.5);
    }
    expect(Number.isFinite(uvs.uvs[0]!)).toBe(true);
  });

  it("deterministik: evaluasi 2x -> UV identik byte-per-byte", async () => {
    const a = await run("part a = sphere(r=1, seg=16)\n");
    const b = await run("part a = sphere(r=1, seg=16)\n");
    const ua = planarUvs(a.parts[0]!.positions, a.parts[0]!.bboxMin, a.parts[0]!.bboxMax);
    const ub = planarUvs(b.parts[0]!.positions, b.parts[0]!.bboxMin, b.parts[0]!.bboxMax);
    expect([...ub.uvs]).toEqual([...ua.uvs]);
    expect(ub.axis).toBe(ua.axis);
  });
});

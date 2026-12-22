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

describe("uv box / triplanar (D221)", () => {
  it("`uv box` parse ke PartDef.uvMode; default part = planar", async () => {
    const p = parseSculpt("part a = box(1, 1, 1)\n  uv box\n");
    expect(p.issues).toEqual([]);
    expect(p.doc!.parts[0]!.uvMode).toBe("box");
    const q = parseSculpt("part a = box(1, 1, 1)\n");
    expect(q.doc!.parts[0]!.uvMode).toBeUndefined();
  });

  it("`uv planar` eksplisit = byte identik dengan default", async () => {
    const a = await run("part a = box(1, 1, 1)\n");
    const b = await run("part a = box(1, 1, 1)\n  uv planar\n");
    const { writeGlb } = await import("../glb.js");
    expect([...writeGlb(a.parts, a.title)]).toEqual([...writeGlb(b.parts, b.title)]);
  });

  it("sisi kubus mendapat u/v non-degenerate (anti-melar)", async () => {
    // D195 planar: semua sisi vertikal berbagi proyeksi (x,z) → v konstan
    // di muka depan/belakang. D221 box: muka ±Y memakai (x,z), muka ±X
    // memakai (z,y), muka ±Z memakai (x,y) — SEMUA muka punya rentang
    // dua sumbu penuh.
    const ev = await run("part a = box(2, 1, 1)\n  uv box\n");
    const p = ev.parts[0]!;
    expect(p.uvMode).toBe("box");
    expect(p.uvs.length).toBe((p.positions.length / 3) * 2);
    // semua nilai di [0, 1]
    for (const v of p.uvs) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    // muka +X (x ≈ 1): u dari z, v dari y — rentang keduanya penuh.
    const us: number[] = [];
    const vs: number[] = [];
    for (let i = 0; i < p.positions.length / 3; i++) {
      if (Math.abs(p.positions[i * 3]! - 1) < 1e-6) {
        us.push(p.uvs[i * 2]!);
        vs.push(p.uvs[i * 2 + 1]!);
      }
    }
    expect(us.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...us) - Math.min(...us)).toBeGreaterThan(0.3);
    expect(Math.max(...vs) - Math.min(...vs)).toBeGreaterThan(0.3);
    // muka +Y (atas, y ≈ 1): u dari x, v dari z.
    const us2: number[] = [];
    const vs2: number[] = [];
    for (let i = 0; i < p.positions.length / 3; i++) {
      if (Math.abs(p.positions[i * 3 + 1]! - 1) < 1e-6) {
        us2.push(p.uvs[i * 2]!);
        vs2.push(p.uvs[i * 2 + 1]!);
      }
    }
    expect(Math.max(...us2) - Math.min(...us2)).toBeGreaterThan(0.9);
  });

  it("deterministik: box UV 2x evaluasi identik; facts uv = box", async () => {
    const ev1 = await run("part a = sphere(r=0.5, seg=24)\n  uv box\n");
    const ev2 = await run("part a = sphere(r=0.5, seg=24)\n  uv box\n");
    expect([...ev1.parts[0]!.uvs]).toEqual([...ev2.parts[0]!.uvs]);
    const { sceneFacts } = await import("../facts.js");
    expect(sceneFacts(ev1).uv).toBe("box");
    expect(sceneFacts(await run("part a = sphere(r=0.5, seg=24)\n")).uv).toBe("planar");
  });

  it("validasi: mode tidak valid / sebelum part / setelah blend tetap satu per part", () => {
    const bad1 = parseSculpt("part a = box(1, 1, 1)\n  uv sphere\n");
    expect(bad1.issues[0]!.message).toContain('uv mode must be "planar" or "box"');
    const bad2 = parseSculpt("uv box\n");
    expect(bad2.issues[0]!.message).toContain('"uv" appears before any "part" statement');
  });
});

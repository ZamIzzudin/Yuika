// D197 (TIER 2 item 3): chamfer terbatas - statement blok part
// `bevel w` SETELAH boolean; box = 12 wedge subtract, cyl = 2 cincin
// revolve; warning jujur saat tak eligibel; deterministik penuh.
import { describe, expect, it } from "vitest";
import { buildSculpt, evalSculpt, parseSculpt, sceneFacts, writeGlb } from "../index.js";

const run = async (src: string) => {
  const p = parseSculpt(src);
  if (!p.doc) throw new Error(p.issues[0]?.message ?? "parse failed");
  return evalSculpt(p.doc);
};

describe("bevel statement (D197)", () => {
  it("box: 12 tepi terchamfer 45 derajat, volume/tris/bbox/genus konsisten", async () => {
    const plain = await run("part a = box(1, 1, 1)\n");
    const bev = await run("part a = box(1, 1, 1)\n  bevel 0.1\n");
    const pa = plain.parts[0]!;
    const pb = bev.parts[0]!;
    // volume: 1 - (12 tepi x (w^2/2 x (1-2w)) + 8 sudut) = 0.946 terukur.
    expect(pb.volume).toBeCloseTo(0.946, 5);
    expect(pb.volume).toBeLessThan(pa.volume);
    expect(pb.tris).toBe(60);
    // face interior tetap utuh: bbox TIDAK berubah (hanya tepi/sudut dipotong).
    expect(pb.bboxMin).toEqual(pa.bboxMin);
    expect(pb.bboxMax).toEqual(pa.bboxMax);
    expect(pb.genus).toBe(0);
    expect(pb.components).toBe(1);
    expect(pb.status).toBe("NoError");
    expect(bev.warnings).toEqual([]);
  });

  it("cyl: kedua rim terchamfer ( atas DAN bawah - trap winding CCW)", async () => {
    const plain = await run("part a = cyl(r=0.5, h=1, seg=32)\n");
    const bev = await run("part a = cyl(r=0.5, h=1, seg=32)\n  bevel 0.05\n");
    const cb = bev.parts[0]!;
    // removed ~ 2 x pi(R-w/3)w^2 ~ 0.0073 (silinder poligon: ~98% teori).
    expect(cb.volume).toBeLessThan(plain.parts[0]!.volume);
    expect(plain.parts[0]!.volume - cb.volume).toBeGreaterThan(0.006);
    expect(cb.genus).toBe(0);
    expect(cb.status).toBe("NoError");
    expect(bev.warnings).toEqual([]);
    // kedua rim terpotong: ada vertex terchamfer dekat y=0 DAN y=1.
    let topCut = 0;
    let bottomCut = 0;
    for (let i = 0; i < cb.verts; i++) {
      const x = cb.positions[i * 3]!;
      const y = cb.positions[i * 3 + 1]!;
      const z = cb.positions[i * 3 + 2]!;
      const r = Math.sqrt(x * x + z * z);
      if (y > 0.9 && r > 0.44 && r < 0.499) topCut++;
      if (y < 0.1 && r > 0.44 && r < 0.499) bottomCut++;
    }
    expect(topCut).toBeGreaterThan(0);
    expect(bottomCut).toBeGreaterThan(0);
  });

  it("box dengan move/scale (axis-aligned tetap): bevel tetap eksak", async () => {
    const plain = await run("part a = box(2, 0.4, 1).move(1, 0.2, 0.5)\n");
    const bev = await run("part a = box(2, 0.4, 1).move(1, 0.2, 0.5)\n  bevel 0.05\n");
    expect(bev.parts[0]!.volume).toBeLessThan(plain.parts[0]!.volume);
    expect(bev.parts[0]!.genus).toBe(0);
    expect(bev.parts[0]!.status).toBe("NoError");
    expect(bev.warnings).toEqual([]);
  });

  it("tidak eligibel: warning jujur English, solid TIDAK berubah", async () => {
    const cases: { src: string; want: string }[] = [
      {
        src: "part a = box(1, 1, 1) + cyl(r=0.3, h=0.5).move(0.5, 0.5, 0.5)\n  bevel 0.05\n",
        want: "not boolean composites",
      },
      {
        src: "part a = cyl(r=0.5, h=1, seg=32).scale(x=2)\n  bevel 0.05\n",
        want: "cross-section is not circular",
      },
      {
        src: "part a = box(1, 1, 1).rot(y=30)\n  bevel 0.05\n",
        want: "breaks axis alignment",
      },
      {
        src: "part a = box(1, 1, 1)\n  bevel 0.6\n",
        want: "too large",
      },
      {
        src: "part a = sphere(r=0.5)\n  bevel 0.05\n",
        want: "box and cylinder primitives only",
      },
    ];
    for (const c of cases) {
      const ev = await run(c.src);
      expect(ev.warnings.some((x) => x.includes(c.want)), `${c.src} -> ${c.want}`).toBe(true);
    }
    // solid tetap utuh (bevel skipped tidak merusak apa pun).
    const ev = await run("part a = sphere(r=0.5)\n  bevel 0.05\n");
    expect(ev.parts[0]!.volume).toBeCloseTo((4 / 3) * Math.PI * 0.5 ** 3 * 0.99, 1);
  });

  it("parse error actionable: sebelum part, duplikat, width non-positif", () => {
    const bad: { src: string; want: string }[] = [
      { src: "bevel 0.05\n", want: '"bevel" appears before any "part" statement' },
      { src: "part a = box(1, 1, 1)\n  bevel 0.05\n  bevel 0.04\n", want: "only one bevel per part" },
      { src: "part a = box(1, 1, 1)\n  bevel 0\n", want: "positive width" },
      { src: "part a = box(1, 1, 1)\n  bevel -0.1\n", want: "positive width" },
    ];
    for (const c of bad) {
      const r = parseSculpt(c.src);
      expect(r.issues.some((i) => i.message.includes(c.want)), `${c.src} -> ${c.want}`).toBe(true);
    }
  });

  it("deterministik: 2x run -> positions/indices identik; GLB byte-identik", async () => {
    const src = "part a = box(1, 1, 1)\n  bevel 0.1\n";
    const a = await run(src);
    const b = await run(src);
    expect([...b.parts[0]!.positions]).toEqual([...a.parts[0]!.positions]);
    expect([...b.parts[0]!.indices]).toEqual([...a.parts[0]!.indices]);
    expect(Buffer.compare(Buffer.from(writeGlb(a.parts, "t")), Buffer.from(writeGlb(b.parts, "t")))).toBe(0);
  });

  it("buildSculpt penuh: bevel + mat + render + facts jalan (gate tetap dinilai)", { timeout: 30000 }, async () => {
    const r = await buildSculpt("scene \"B\"\npart a = box(1, 1, 1)\n  mat color=\"#c8ccd0\" rough=0.4\n  bevel 0.08\n");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.facts.parts[0]!.tris).toBe(60);
    expect(r.facts.parts[0]!.topology.genus).toBe(0);
    expect(r.glb.length).toBeGreaterThan(100);
  });
});

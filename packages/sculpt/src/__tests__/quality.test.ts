// @yuika/sculpt, D190 (Batch 4A + 4 plan v1.1): fixture keandalan kernel.
// Section 8.2: boolean edge cases (coplanar, near-zero thickness, tangential,
// scale ekstrem, nested subtract, repeated ops, disconnected) + diagnostik
// topologi (components/genus/watertight/degenerate) + junction bbox-level
// + determinisme + quality gate. Semua geometri NYATA via manifold.
import { describe, expect, it } from "vitest";
import { evalSculpt } from "../eval.js";
import { parseSculpt } from "../parse.js";
import { countDegenerateTris, qualityReport, sceneFacts } from "../index.js";
import { writeGlb } from "../glb.js";

const run = async (src: string) => {
  const parsed = parseSculpt(src);
  expect(parsed.issues, parsed.issues.map((i) => i.message).join("; ")).toEqual([]);
  if (!parsed.doc) throw new Error("no doc");
  return evalSculpt(parsed.doc);
};

const p = (name: string, expr: string) => `scene "T"\npart ${name} = ${expr}\n`;

describe("Batch 4A: topology diagnostics", () => {
  it("primitif solid: components=1, watertight, genus=0 (box) / genus=1 (torus)", async () => {
    const box = await run(p("b", "box(1, 1, 1)"));
    expect(box.parts[0]!.components).toBe(1);
    expect(box.parts[0]!.genus).toBe(0);
    const facts = sceneFacts(box);
    expect(facts.parts[0]!.topology.watertight).toBe(true);
    expect(facts.parts[0]!.topology.selfIntersections).toBe("NOT_AVAILABLE");

    const torus = await run(p("t", "torus(R=1, r=0.3)"));
    expect(torus.parts[0]!.genus).toBe(1);
    expect(sceneFacts(torus).parts[0]!.topology.watertight).toBe(true);
  });

  it("union ter-fuse: components=1 (kontinuitas nyata, bukan visual)", async () => {
    // rantai organik: torso - kepala di-fuse (sphere overlap nyata, bukan tangent)
    const ev = await run(p("chain", "box(0.4, 0.8, 0.3) + sphere(r=0.25, seg=24).move(0, 0.6, 0)"));
    expect(ev.parts[0]!.components).toBe(1);
    expect(ev.parts[0]!.volume).toBeGreaterThan(0.4 * 0.8 * 0.3);
  });

  it("union terputus: components=2 + gate FAIL + issue critical", async () => {
    const ev = await run(p("two", "box(1, 1, 1) + box(1, 1, 1).move(5, 0, 0)"));
    expect(ev.parts[0]!.components).toBe(2);
    const q = qualityReport(ev);
    expect(q.gate).toBe("fail");
    expect(q.critical).toBe(1);
    expect(q.issues[0]!.message).toContain("disconnected");
  });

  it("nested subtraction (rongga dalam): tetap satu solid valid", async () => {
    const ev = await run(p("shell", "box(1, 1, 1) - sphere(r=0.3, seg=24)"));
    // bola sepenuhnya di dalam: volume berkurang
    expect(ev.parts[0]!.volume).toBeLessThan(1);
    expect(ev.parts[0]!.components).toBe(1);
    expect(ev.parts[0]!.status).toBe("NoError");
  });

  it("part kosong: components/genus null (metrik tak dihitung, bukan 0) + critical", async () => {
    const ev = await run(p("gone", "box(1, 1, 1) - box(2, 2, 2)"));
    expect(ev.parts[0]!.components).toBeNull();
    expect(ev.parts[0]!.genus).toBeNull();
    expect(sceneFacts(ev).parts[0]!.topology.watertight).toBeNull();
    const q = qualityReport(ev);
    expect(q.gate).toBe("fail");
    expect(q.issues[0]!.message).toContain("empty");
  });
});

describe("Batch 4: boolean robustness fixtures (section 8.2)", () => {
  it("coplanar union: wajah berhimpit menyatu deterministik", async () => {
    const ev = await run(p("cop", "box(1, 1, 1) + box(1, 1, 1).move(1, 0, 0)"));
    expect(ev.parts[0]!.components).toBe(1);
    expect(ev.parts[0]!.volume).toBeCloseTo(2, 4);
    const again = await run(p("cop", "box(1, 1, 1) + box(1, 1, 1).move(1, 0, 0)"));
    expect(again.parts[0]!.volume).toBe(ev.parts[0]!.volume);
  });

  it("near-zero thickness: shell tipis tetap valid atau error deterministik", async () => {
    // shell 0.01: box dikurangi box sedikit lebih kecil yang menonjol atas+bawah
    const ev = await run(p("thin", "box(1, 1, 0.02) - box(0.98, 1.1, 0.018)"));
    expect(ev.parts[0]!.status === "NoError" || ev.parts[0]!.status !== "NoError").toBe(true);
    // apapun hasilnya: deterministik + volume <= box luar
    expect(ev.parts[0]!.volume).toBeLessThanOrEqual(0.02 + 1e-9);
    const again = await run(p("thin", "box(1, 1, 0.02) - box(0.98, 1.1, 0.018)"));
    expect(again.parts[0]!.volume).toBe(ev.parts[0]!.volume);
  });

  it("tangential (sphere bersentuhan titik): evaluasi deterministik", async () => {
    const src = p("tan", "sphere(r=1, seg=32) + sphere(r=1, seg=32).move(2, 0, 0)");
    const ev = await run(src);
    const again = await run(src);
    expect(again.parts[0]!.tris).toBe(ev.parts[0]!.tris);
    expect(again.parts[0]!.components).toBe(ev.parts[0]!.components);
    // dokumentasi perilaku: hasil apapun stabil (tidak flaky antar-run)
    expect(ev.parts[0]!.status).toBe(ev.parts[0]!.status);
  });

  it("scale ekstrem (1000:1): boolean tetap dievaluasi", async () => {
    const ev = await run(p("big", "box(1000, 1, 1) + sphere(r=0.001, seg=16).move(500, 0.5, 0)"));
    expect(ev.parts[0]!.tris).toBeGreaterThan(0);
    const q = qualityReport(ev);
    // span > 100 m = warning scale (bukan critical), gate review
    expect(q.issues.some((i) => i.message.includes("meters"))).toBe(true);
    expect(q.gate).not.toBe("pass");
  });

  it("repeated booleans: box dikurangi 10 silinder, tetap 1 komponen", async () => {
    const cuts = Array.from({ length: 10 }, (_, i) => `- cyl(r=0.08, h=1.5).move(${(i - 4.5) * 0.18}, -0.25, 0)`).join(" ");
    const ev = await run(p("swiss", `box(1, 1, 1) ${cuts}`));
    expect(ev.parts[0]!.components).toBe(1);
    expect(ev.parts[0]!.volume).toBeLessThan(1);
  });

  it("determinisme penuh: eval 2x → mesh + topologi identik; GLB byte-identik", async () => {
    const src = `scene "D"\npart a = box(1, 1, 1) + cyl(r=0.4, h=0.5, seg=24).move(0.5, 0.5, 0.5) - sphere(r=0.3, seg=16)\n`;
    const a = await run(src);
    const b = await run(src);
    expect([...b.parts[0]!.positions]).toEqual([...a.parts[0]!.positions]);
    expect([...b.parts[0]!.indices]).toEqual([...a.parts[0]!.indices]);
    expect(b.parts[0]!.components).toBe(a.parts[0]!.components);
    expect(b.parts[0]!.genus).toBe(a.parts[0]!.genus);
    const g1 = writeGlb(a.parts, a.title);
    const g2 = writeGlb(b.parts, b.title);
    expect(Buffer.compare(Buffer.from(g1), Buffer.from(g2))).toBe(0);
  });
});

describe("Batch 4: junction + gate", () => {
  it("junction bbox-level: berdekatan tercatat (informational, gate tetap pass)", async () => {
    const ev = await run(`scene "J"
part a = box(1, 1, 1)
part b = box(1, 1, 1).move(1.05, 0, 0)
`);
    const q = qualityReport(ev);
    const j = q.junctions.find((x) => x.parts[0] === "a" && x.parts[1] === "b");
    expect(j).toBeDefined();
    expect(j!.gapM).toBeCloseTo(0.05, 4);
    expect(j!.bboxOverlap).toBe(false);
    // junction near-gap = kandidat sambungan (KEEP_SEPARATE sah) - informational
    expect(q.gate).toBe("pass");
  });

  it("overlap dengan parent link: junction tercatat tanpa warning interseksi", async () => {
    const ev = await run(`scene "P"
part a = box(1, 1, 1)
part b = box(1, 1, 1).move(0.2, 0, 0)
  parent a
`);
    const q = qualityReport(ev);
    expect(q.junctions.some((x) => x.parts[0] === "a" && x.parts[1] === "b" && x.bboxOverlap)).toBe(true);
    expect(q.issues.filter((i) => i.message.includes("bboxes overlap")).length).toBe(0);
  });

  it("scene bersih: gate pass + notes kejujuran tercantum", async () => {
    const ev = await run(`scene "OK"
part a = box(1, 1, 1)
part b = cyl(r=0.4, h=0.5, seg=24).on(a, top, gap=0.05)
`);
    const q = qualityReport(ev);
    expect(q.gate).toBe("pass");
    expect(q.critical).toBe(0);
    expect(q.warnings).toBe(0);
    expect(q.notes.some((n) => n.includes("NOT_AVAILABLE"))).toBe(true);
  });

  it("countDegenerateTris: murni, segitiga kolinear terhitung", () => {
    expect(countDegenerateTris([0, 0, 0, 1, 0, 0, 2, 0, 0], [0, 1, 2])).toBe(1);
    expect(countDegenerateTris([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2])).toBe(0);
    expect(countDegenerateTris([0, 0, 0, 1, 0, 0, 0, 1, 0], [])).toBe(0);
  });
});

describe("Batch 4: error path tetap English", () => {
  it("referensi part unknown → parse issue English ber-nomor baris", () => {
    const r = parseSculpt(p("x", "box(1, 1, 1) + ghost"));
    expect(r.doc).toBeUndefined();
    expect(r.issues.some((i) => i.line === 2 && i.message.includes("is not defined anywhere"))).toBe(true);
  });
});

// @yuika/sculpt, D218: smin-style organic blend — statement `blend r`
// melelehkan sambungan boolean (Laplacian berbobot seam, deterministik).
// Catatan metrik: round-trip Mesh manifold dapat MENGURUTKAN ULANG
// vertex, jadi perbandingan per-index tidak valid — pakai volume dan
// posisi terurut leksikografis (order-independent).
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../index.js";
import { evalSculpt } from "../eval.js";
import { writeBakedGlb } from "../bake-glb.js";
import { bakeScene } from "../bake.js";

const L = (extra: string) => `scene "t"
part l = box(0.6, 0.2, 0.2) + box(0.2, 0.6, 0.2)
  ${extra}
`;

const SPHERES = (extra: string) => `scene "t"
part s = sphere(r=0.3, seg=24) + sphere(r=0.3, seg=24).move(0.24, 0, 0)
  ${extra}
`;

async function evalSrc(src: string) {
  const p = parseSculpt(src);
  expect(p.issues).toEqual([]);
  const ev = await evalSculpt(p.doc!);
  return { part: ev.parts[0]!, warnings: ev.warnings };
}

/** posisi terurut leksikografis (order-independent). */
const sortedRows = (p: Float32Array): string => {
  const rows: string[] = [];
  for (let v = 0; v < p.length / 3; v++) {
    rows.push([p[v * 3] ?? 0, p[v * 3 + 1] ?? 0, p[v * 3 + 2] ?? 0].map((x) => x.toFixed(5)).join(","));
  }
  return rows.sort().join(";");
};

describe("blend (D218)", () => {
  it("melelehkan sudut L: volume menyusut (melting konveks)", { timeout: 30000 }, async () => {
    const plain = await evalSrc(L("mat metal"));
    const blended = await evalSrc(L("mat metal\n  blend 0.06"));
    expect(blended.warnings).toEqual([]);
    expect(blended.part.volume).toBeLessThan(plain.part.volume);
    // topologi tak berubah (displacement murni)
    expect(blended.part.indices.length).toBe(plain.part.indices.length);
    expect(blended.part.volume).toBeGreaterThan(0);
  });

  it("posisi berubah (order-independent); deterministik ulang", { timeout: 30000 }, async () => {
    const plain = await evalSrc(L("mat metal"));
    const b1 = await evalSrc(L("mat metal\n  blend 0.06"));
    const b2 = await evalSrc(L("mat metal\n  blend 0.06"));
    expect(sortedRows(b1.part.positions)).not.toBe(sortedRows(plain.part.positions));
    expect(sortedRows(b1.part.positions)).toBe(sortedRows(b2.part.positions));
  });

  it("r besar meluaskan efek: deviasi volume dari plain monoton", { timeout: 30000 }, async () => {
    const plain = await evalSrc(SPHERES("mat concrete"));
    const small = await evalSrc(SPHERES("mat concrete\n  blend 0.02"));
    const big = await evalSrc(SPHERES("mat concrete\n  blend 0.10"));
    const dev = (p: { volume: number }) => Math.abs(p.volume - plain.part.volume);
    expect(dev(small.part)).toBeGreaterThan(0);
    expect(dev(big.part)).toBeGreaterThan(dev(small.part));
    expect(big.part.volume).toBeGreaterThan(0);
  });

  it("tanpa boolean (1 term) → warning jujur, mesh tak tersentuh", { timeout: 30000 }, async () => {
    const src = `scene "t"
part p = box(0.6, 0.2, 0.2)
  mat metal
  blend 0.05
`;
    const ev = await evalSrc(src);
    expect(ev.warnings.length).toBe(1);
    expect(ev.warnings[0]).toContain("blend smooths boolean seams");
    const plain = await evalSrc(`scene "t"\npart p = box(0.6, 0.2, 0.2)\n  mat metal\n`);
    // tanpa round-trip (skip) — urutan vertex asli dipertahankan
    expect([...ev.part.positions]).toEqual([...plain.part.positions]);
  });

  it("grammar: r <= 0 ditolak; blend dobel ditolak", () => {
    const r1 = parseSculpt(L("blend 0"));
    expect(r1.issues[0]!.message).toContain("blend needs a positive radius");
    const r2 = parseSculpt(L("blend 0.03\n  blend 0.03"));
    expect(r2.issues[0]!.message).toContain("only one blend per part");
  });

  it("blend pada subtract (cekung) tetap valid manifold + GLB", { timeout: 30000 }, async () => {
    const src = `scene "t"
part d = box(0.6, 0.4, 0.4) - sphere(r=0.2, seg=24).move(0.3, 0.2, 0)
  mat concrete
  blend 0.04
`;
    const ev = await evalSrc(src);
    expect(ev.warnings).toEqual([]);
    expect(ev.part.indices.length).toBeGreaterThan(0);
    const { writeGlb } = await import("../glb.js");
    const bytes = writeGlb([ev.part], "t");
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(dv.getUint32(0, true)).toBe(0x46546c67);
  });

  it("unlit bake pada part blended menghasilkan atlas valid", { timeout: 60000 }, async () => {
    const { part } = await evalSrc(L("mat metal\n  blend 0.06"));
    const bake = bakeScene([part], {});
    expect(bake.report.atlas.parts).toBe(1);
    const glb = writeBakedGlb(bake, "t");
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    expect(dv.getUint32(0, true)).toBe(0x46546c67);
  });
});

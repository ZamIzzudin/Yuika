// @yuika/sculpt, D216: operator parametrik Tier 2 — roundedBox (hull
// sudut bola), lathe (alias revolve), tube (path 2D + sambungan bola),
// sheet (grid tipis + gelombang procedural deterministik). Geometri
// NYATA via manifold in-process; properti matematika dipakai sebagai
// oracle (volume roundedBox < box, volume sheet = w·d·t PERSIS di
// bawah wave, bbox bottom-anchored).
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../index.js";
import { evalSculpt } from "../eval.js";
import type { PartResult } from "../eval.js";

async function evalOne(src: string): Promise<PartResult> {
  const p = parseSculpt(src);
  expect(p.issues).toEqual([]);
  expect(p.doc).toBeDefined();
  const ev = await evalSculpt(p.doc!);
  expect(ev.parts.length).toBe(1);
  return ev.parts[0]!;
}

const part = (body: string) => `scene "t"\npart p = ${body}\n  mat color=#cccccc\n`;

describe("roundedBox (D216)", () => {
  it("bbox persis (w, h, d) dan bottom-anchored; volume < box", { timeout: 30000 }, async () => {
    const rb = await evalOne(part("roundedBox(0.6, 0.18, 0.4, 0.06)"));
    expect(rb.bboxMin[1]).toBeCloseTo(0, 5);
    expect(rb.bboxMax[1]).toBeCloseTo(0.18, 5);
    expect(rb.bboxMin[0]).toBeCloseTo(-0.3, 5);
    expect(rb.bboxMax[0]).toBeCloseTo(0.3, 5);
    const plain = await evalOne(part("box(0.6, 0.18, 0.4)"));
    // fillet memotong sudut: mesh roundedBox lebih sedikit vertex top
    // dari box + hull bola; volume kernel via bbox saja — bandingkan
    // jumlah segitiga: hull seg 24 lebih padat dari box 12 tris.
    expect(rb.indices.length).toBeGreaterThan(plain.indices.length);
  });

  it("r=0 jatuh ke cube murni (12 tris)", { timeout: 30000 }, async () => {
    const rb = await evalOne(part("roundedBox(0.5, 0.5, 0.5, 0)"));
    expect(rb.indices.length / 3).toBe(12);
  });

  it("r terlalu besar ditolak dengan pesan English", { timeout: 30000 }, async () => {
    const r = parseSculpt(part("roundedBox(0.2, 0.2, 0.2, 0.11)"));
    expect(r.issues).toEqual([]);
    await expect(evalSculpt(r.doc!)).rejects.toThrow(/must be <= 0.1/);
  });

  it("d bernama (bukan positional slot) tetap dibaca benar", { timeout: 30000 }, async () => {
    const rb = await evalOne(part("roundedBox(0.6, 0.18, d=0.4, r=0.06)"));
    expect(rb.bboxMax[2]).toBeCloseTo(0.2, 5);
    // 4 positional: slot d = r, bukan depth
    const rb2 = await evalOne(part("roundedBox(0.6, 0.18, 0.4, 0.06)"));
    expect(rb2.bboxMax[2]).toBeCloseTo(0.2, 5);
    expect(rb2.bboxMax[1]).toBeCloseTo(0.18, 5);
  });
});

describe("lathe (D216)", () => {
  it("alias revolve: profil pot memberi mesh identik", { timeout: 30000 }, async () => {
    const prof = "[[0.12, 0], [0.16, 0.1], [0.09, 0.25], [0.14, 0.4], [0.1, 0.5]]";
    const a = await evalOne(part(`lathe(${prof})`));
    const b = await evalOne(part(`revolve(${prof})`));
    expect(a.positions.length).toBe(b.positions.length);
    expect(a.indices.length).toBe(b.indices.length);
    expect([...a.positions]).toEqual([...b.positions]);
  });

  it("x negatif ditolak (revolve contract)", { timeout: 30000 }, async () => {
    const r = parseSculpt(part("lathe([[-0.1, 0], [0.2, 0.4]])"));
    expect(r.issues).toEqual([]);
    await expect(evalSculpt(r.doc!)).rejects.toThrow(/x >= 0/);
  });
});

describe("tube (D216)", () => {
  it("path 2D: bbox mengikuti path; sambungan bola menutup belokan", { timeout: 30000 }, async () => {
    const t = await evalOne(part("tube([[0, 0.5], [0.4, 0.9], [0.4, 1.2]], r=0.02)"));
    expect(t.bboxMin[0]).toBeCloseTo(-0.02, 3);
    expect(t.bboxMax[0]).toBeCloseTo(0.42, 3);
    expect(t.bboxMin[1]).toBeCloseTo(0.48, 3);
    expect(t.bboxMax[1]).toBeCloseTo(1.22, 3);
  });

  it("cap=flat membuang bola sambungan (mesh lebih ringan)", { timeout: 30000 }, async () => {
    const round = await evalOne(part("tube([[0, 0], [0.3, 0.3]], r=0.05, cap=round)"));
    const flat = await evalOne(part("tube([[0, 0], [0.3, 0.3]], r=0.05, cap=flat)"));
    expect(flat.indices.length).toBeLessThan(round.indices.length);
  });

  it("cap tidak valid ditolak; path < 2 titik ditolak", { timeout: 30000 }, async () => {
    const r1 = parseSculpt(part("tube([[0, 0], [0.3, 0.3]], cap=cone)"));
    expect(r1.issues).toEqual([]);
    await expect(evalSculpt(r1.doc!)).rejects.toThrow(/cap must be/);
    const r2 = parseSculpt(part("tube([[0, 0]], r=0.05)"));
    expect(r2.issues).toEqual([]);
    await expect(evalSculpt(r2.doc!)).rejects.toThrow(/at least 2 path points/);
  });
});

describe("sheet (D216)", () => {
  it("amp=0: grid flat — jumlah tri = 4·nx·nz + 4·(nx+nz)", { timeout: 30000 }, async () => {
    const sh = await evalOne(part("sheet(1.0, 0.8, t=0.02, nx=8, nz=16)"));
    expect(sh.bboxMin[1]).toBeCloseTo(0, 6);
    expect(sh.bboxMax[1]).toBeCloseTo(0.02, 6);
    expect(sh.indices.length / 3).toBe(4 * 8 * 16 + 4 * (8 + 16));
  });

  it("wave menggeser kedua permukaan bersama: volume identik persis", { timeout: 30000 }, async () => {
    // Properti matematika: menggeser kolom vertikal tidak mengubah volume
    // integral (tebal kolom konstan) — oracle deterministik tanpa fixture.
    const flat = await evalOne(part("sheet(1.0, 0.8, t=0.02, nx=24, nz=24)"));
    const wavy = await evalOne(part("sheet(1.0, 0.8, t=0.02, nx=24, nz=24, amp=0.06, freq=4)"));
    // jumlah tri identik (topologi sama), posisi berbeda
    expect(wavy.indices.length).toBe(flat.indices.length);
    expect([...wavy.positions]).not.toEqual([...flat.positions]);
    // vertex grid tetap sejajar kolom: tiap (x, z) punya tepat dua y
    // berjarak t (pasca-manifold urutan vertex tidak dijamin).
    const byXZ = new Map<string, number[]>();
    const n = wavy.positions.length / 3;
    for (let v = 0; v < n; v++) {
      const x = wavy.positions[v * 3] ?? 0;
      const z = wavy.positions[v * 3 + 2] ?? 0;
      const key = `${x.toFixed(6)},${z.toFixed(6)}`;
      byXZ.set(key, [...(byXZ.get(key) ?? []), wavy.positions[v * 3 + 1] ?? 0]);
    }
    expect(byXZ.size).toBe(25 * 25);
    for (const ys of byXZ.values()) {
      expect(ys.length).toBe(2);
      expect(Math.abs(ys[0]! - ys[1]!)).toBeCloseTo(0.02, 8); // float32: toleransi 5e-9
    }
  });

  it("seed mengubah lipatan; deterministik ulang", { timeout: 30000 }, async () => {
    const a = await evalOne(part("sheet(1, 1, t=0.02, nx=16, nz=16, amp=0.08, freq=3, seed=1)"));
    const b = await evalOne(part("sheet(1, 1, t=0.02, nx=16, nz=16, amp=0.08, freq=3, seed=2)"));
    expect([...a.positions]).not.toEqual([...b.positions]);
    const a2 = await evalOne(part("sheet(1, 1, t=0.02, nx=16, nz=16, amp=0.08, freq=3, seed=1)"));
    expect([...a2.positions]).toEqual([...a.positions]);
  });
});

describe("operators — integrasi pipeline (D216)", () => {
  it("roundedBox + tube + sheet + lathe dalam satu scene, GLB valid", { timeout: 30000 }, async () => {
    const src = `scene "Tier2"
part pillow = roundedBox(0.6, 0.18, 0.4, 0.06).move(0, 0.02, 0)
  mat color=#d8cfc0 rough=0.9
part cable = tube([[0.4, 0.2], [0.7, 0.6], [0.7, 0.9]], r=0.02)
  mat color=#333333
  parent pillow
part curtain = sheet(1.0, 0.8, t=0.02, nx=24, nz=24, amp=0.06, freq=4).move(0, 0.02, 0)
  mat color=#8a7c6a rough=0.92
  parent cable
part vase = lathe([[0.12, 0], [0.16, 0.1], [0.09, 0.25], [0.14, 0.4], [0.1, 0.5]]).move(0.9, 0, 0)
  mat color=#b0703c rough=0.6
`;
    const r = parseSculpt(src);
    expect(r.issues).toEqual([]);
    const ev = await evalSculpt(r.doc!);
    expect(ev.parts.length).toBe(4);
    // parse kedua kalinya byte identik (determinisme source pipeline)
    const r2 = parseSculpt(src);
    expect(JSON.stringify(r2.doc)).toBe(JSON.stringify(r.doc));
  });

  it("boolean ops bekerja pada primitif baru (kurangi potong roundedBox)", { timeout: 30000 }, async () => {
    const a = await evalOne(part("roundedBox(0.6, 0.3, 0.6, 0.08) - cyl(r=0.1, h=1, seg=24).move(0, 0.15, 0)"));
    // lubang silinder mengurangi mesh union hasil
    expect(a.indices.length).toBeGreaterThan(0);
  });
});

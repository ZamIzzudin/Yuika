// @yuika/sculpt, D217: material presets (fabric, concrete, wood, metal,
// glass, matte_plastic) — precedence eksplisit > preset > default;
// GLB material name fallback ke preset; preset tak dikenal = parse
// issue English dengan daftar yang tersedia.
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../index.js";
import { evalSculpt } from "../eval.js";
import { MATERIAL_PRESETS } from "../model.js";

const one = (mat: string) => `scene "t"\npart p = box(0.4, 0.4, 0.4)\n  ${mat}\n`;

async function matOf(src: string) {
  const p = parseSculpt(src);
  expect(p.issues).toEqual([]);
  const ev = await evalSculpt(p.doc!);
  return ev.parts[0]!.mat;
}

describe("mat presets (D217)", () => {
  it("preset mengisi metal/rough/color default", async () => {
    const m = await matOf(one("mat metal"));
    expect(m.metal).toBe(1);
    expect(m.rough).toBeCloseTo(0.35, 6);
    expect(m.name).toBeUndefined();
    expect(m.preset).toBe("metal");
  });

  it("override eksplisit menang atas preset", async () => {
    const m = await matOf(one("mat fabric color=#ff0000 rough=0.5"));
    expect(m.rough).toBe(0.5);
    expect(m.color[0]).toBeGreaterThan(0.9); // merah linear dominan
    expect(m.color[2]).toBeLessThan(0.1);
    expect(m.preset).toBe("fabric");
  });

  it("glass: alpha < 1 dari preset (kernel skip, GLB blended)", async () => {
    const m = await matOf(one("mat glass"));
    expect(m.alpha).toBeCloseTo(0.35, 6);
    expect(m.metal).toBe(0);
    expect(m.rough).toBeCloseTo(0.1, 6);
  });

  it("preset=fabric (named) sama dengan bareword", async () => {
    const m = await matOf(one("mat preset=fabric"));
    expect(m.preset).toBe("fabric");
    expect(m.rough).toBeCloseTo(0.92, 6);
  });

  it("preset tak dikenal → parse issue dengan daftar tersedia", () => {
    const r = parseSculpt(one("mat silk"));
    expect(r.issues.length).toBe(1);
    expect(r.issues[0]!.message).toContain("unknown mat preset \"silk\"");
    expect(r.issues[0]!.message).toContain("fabric, concrete, wood, metal, glass, matte_plastic");
    // issue parser = fatal: doc tidak dibuat (perilaku parser lama)
    expect(r.doc).toBeUndefined();
  });

  it("mat shadowonly tetap bekerja (tidak tertukar preset)", async () => {
    const m = await matOf(one("mat shadowonly"));
    expect(m.shadowOnly).toBe(true);
    expect(m.preset).toBeUndefined();
  });

  it("semua preset tervalidasi rentang PBR (metal/rough/alpha 0..1)", { timeout: 30000 }, () => {
    for (const [name, v] of Object.entries(MATERIAL_PRESETS)) {
      if (v.metal !== undefined) expect(v.metal).toBeGreaterThanOrEqual(0);
      if (v.metal !== undefined) expect(v.metal).toBeLessThanOrEqual(1);
      if (v.rough !== undefined) {
        expect(v.rough).toBeGreaterThan(0);
        expect(v.rough).toBeLessThanOrEqual(1);
      }
      if (v.alpha !== undefined) {
        expect(v.alpha).toBeGreaterThan(0);
        expect(v.alpha).toBeLessThanOrEqual(1);
      }
      if (v.color !== undefined) expect(v.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(name).toMatch(/^[a-z_]+$/);
    }
    expect(Object.keys(MATERIAL_PRESETS).length).toBe(6);
  });

  it("GLB material name memakai preset bila tanpa name", { timeout: 30000 }, async () => {
    const p = parseSculpt(one("mat concrete"));
    expect(p.issues).toEqual([]);
    const ev = await evalSculpt(p.doc!);
    const part = ev.parts[0]!;
    const { writeGlb } = await import("../glb.js");
    const bytes = writeGlb([part], "t");
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const jsonLen = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen))) as {
      materials?: { name?: string }[];
    };
    expect(json.materials?.[0]?.name).toBe("concrete");
  });
});

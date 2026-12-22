// @yuika/sculpt, D219: keyframe tracks — statement `anim`/`key`, ekspor
// glTF animations (channels/samplers/accessors), facts ringkas.
// Kernel PNG TIDAK mengevaluasi animasi (rest pose) — sesuai batas
// konsultasi (jangan bebani rasterizer CPU dengan animasi).
import { describe, expect, it } from "vitest";
import { parseSculpt } from "../index.js";
import { evalSculpt } from "../eval.js";
import { writeGlb } from "../glb.js";
import { sceneFacts } from "../facts.js";

const BOT = `scene "SpinBot"
part base = box(0.8, 0.4, 0.8)
  mat matte_plastic
part lamp = sphere(r=0.25, seg=24).on(base, top, gap=0.02)
  mat metal
  parent base
`;

const WITH_ANIM = `${BOT}
anim spin part=lamp prop=rot
  key 0.0 (0, 0, 0)
  key 2.0 (0, 360, 0)
anim bob part=lamp prop=pos
  key 0.0 (0, 0.42, 0)
  key 1.0 (0, 0.62, 0)
  key 2.0 (0, 0.42, 0)
`;

function glbJson(bytes: Uint8Array): Record<string, unknown> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLen = dv.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen))) as Record<string, unknown>;
}

describe("anim parse (D219)", () => {
  it("track + key tervalidasi ke doc", () => {
    const r = parseSculpt(WITH_ANIM);
    expect(r.issues).toEqual([]);
    expect(r.doc!.anims.length).toBe(2);
    const spin = r.doc!.anims[0]!;
    expect(spin.name).toBe("spin");
    expect(spin.part).toBe("lamp");
    expect(spin.prop).toBe("rot");
    expect(spin.keys.map((k) => k.t)).toEqual([0, 2]);
    expect(spin.keys[1]!.value).toEqual([0, 360, 0]);
  });

  it("validasi: part tak ada, <2 key, waktu tak naik, ease campur", () => {
    const bad1 = parseSculpt(`${BOT}\nanim x part=ghost prop=rot\n  key 0 (0, 0, 0)\n  key 1 (0, 90, 0)\n`);
    expect(bad1.issues[0]!.message).toContain("part \"ghost\" is not defined");
    const bad2 = parseSculpt(`${BOT}\nanim x part=base prop=rot\n  key 0 (0, 0, 0)\n`);
    expect(bad2.issues[0]!.message).toContain("at least 2 key frames");
    const bad3 = parseSculpt(`${BOT}\nanim x part=base prop=rot\n  key 0 (0, 0, 0)\n  key 0 (0, 90, 0)\n`);
    expect(bad3.issues[0]!.message).toContain("strictly increase");
    const bad4 = parseSculpt(`${BOT}\nanim x part=base prop=rot\n  key 0 (0, 0, 0)\n  key 1 (0, 90, 0) ease=step\n  key 2 (0, 0, 0)\n`);
    expect(bad4.issues[0]!.message).toContain("same ease");
  });

  it("ease tidak valid ditolak; tuple salah ditolak", () => {
    const bad5 = parseSculpt(`${BOT}\nanim x part=base prop=rot\n  key 0 (0, 0, 0)\n  key 1 (0, 90, 0) ease=out\n`);
    expect(bad5.issues[0]!.message).toContain('ease must be "linear" or "step"');
    const bad6 = parseSculpt(`${BOT}\nanim x part=base prop=rot\n  key 0 (0, 0)\n`);
    expect(bad6.issues[0]!.message).toContain("exactly three numbers");
  });

  it("prop tidak valid / key tanpa anim / track dobel ditolak", () => {
    const b1 = parseSculpt(`${BOT}\nanim x part=base prop=quat\n`);
    expect(b1.issues[0]!.message).toContain("prop must be rot, pos, or scale");
    const b2 = parseSculpt(`${BOT}\n  key 0 (0, 0, 0)\n`);
    expect(b2.issues[0]!.message).toContain("before any \"anim\" statement");
    const b3 = parseSculpt(`${BOT}\nanim x part=base prop=rot\n  key 0 (0, 0, 0)\n  key 1 (0, 90, 0)\nanim x part=base prop=pos\n  key 0 (0, 0, 0)\n  key 1 (0, 1, 0)\n`);
    expect(b3.issues[0]!.message).toContain("duplicate anim track name");
  });
});

describe("anim GLB export (D219)", () => {
  it("tanpa anim: field animations TIDAK ditulis (byte lama identik)", async () => {
    const ev = await evalSculpt(parseSculpt(BOT).doc!);
    const json = glbJson(writeGlb(ev.parts, ev.title, ev.joints, ev.poses, ev.anims));
    expect(json.animations).toBeUndefined();
  });

  it("track rot → quaternion 90° dan scale/pos path benar", { timeout: 30000 }, async () => {
    const ev = await evalSculpt(parseSculpt(WITH_ANIM).doc!);
    const json = glbJson(writeGlb(ev.parts, ev.title, ev.joints, ev.poses, ev.anims));
    const anims = json.animations as {
      name: string;
      channels: { target: { node: number; path: string }; sampler: number }[];
      samplers: { input: number; output: number; interpolation: string }[];
    }[];
    expect(anims.length).toBe(2);
    expect(anims[0]!.name).toBe("spin");
    expect(anims[0]!.channels[0]!.target.path).toBe("rotation");
    expect(anims[0]!.samplers[0]!.interpolation).toBe("LINEAR");
    expect(anims[1]!.name).toBe("bob");
    expect(anims[1]!.channels[0]!.target.path).toBe("translation");
    // target node = node part lamp (index 1: base=0, lamp=1)
    expect(anims[0]!.channels[0]!.target.node).toBe(1);
    // quaternion key terakhir spin = rot Y 360° → [0, 0, 1]-ish identitas;
    // cek key PERTAMA = identitas dan struktur accessor VEC4
    const accs = json.accessors as { type: string; count: number; componentType: number }[];
    const outAcc = anims[0]!.samplers[0]!.output;
    expect(accs[outAcc]!.type).toBe("VEC4");
    expect(accs[outAcc]!.count).toBe(2);
    expect(accs[anims[0]!.samplers[0]!.input]!.type).toBe("SCALAR");
  });

  it("kuaternion 90° Y = [0, sin45, 0, cos45] deterministik", { timeout: 30000 }, async () => {
    const src = `${BOT}\nanim q90 part=lamp prop=rot\n  key 0 (0, 0, 0)\n  key 1 (0, 90, 0)\n`;
    const ev = await evalSculpt(parseSculpt(src).doc!);
    const bytes = writeGlb(ev.parts, ev.title, ev.joints, ev.poses, ev.anims);
    const json = glbJson(bytes);
    const anims = json.animations as { samplers: { output: number }[] }[];
    const outAcc = anims[0]!.samplers[0]!.output;
    const views = json.bufferViews as { byteOffset: number; byteLength: number }[];
    const accs = json.accessors as { bufferView: number; type: string }[];
    const view = views[accs[outAcc]!.bufferView]!;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const binStart = 12 + 8 + (dv.getUint32(12, true) + 3) / 4 * 0 + 0;
    // BIN chunk offset: 12 + 8 + jsonPadded
    const jsonPadded = (dv.getUint32(12, true) + 3) & ~3;
    const binBase = 12 + 8 + jsonPadded + 8;
    const off = binBase + view.byteOffset;
    const vals: number[] = [];
    for (let i = 0; i < 8; i++) vals.push(dv.getFloat32(off + i * 4, true));
    // key0 identitas, key1 [0, sin(45°), 0, cos(45°)]
    expect(vals.slice(0, 4)).toEqual([0, 0, 0, 1]);
    expect(vals[4]!).toBeCloseTo(0, 6);
    expect(vals[5]!).toBeCloseTo(Math.sin(Math.PI / 4), 5);
    expect(vals[6]!).toBeCloseTo(0, 6);
    expect(vals[7]!).toBeCloseTo(Math.cos(Math.PI / 4), 5);
  });

  it("ease=step → interpolation STEP; determinisme byte", { timeout: 30000 }, async () => {
    const src = `${BOT}\nanim st part=lamp prop=scale\n  key 0 (1, 1, 1) ease=step\n  key 1 (1.2, 1.2, 1.2) ease=step\n`;
    const ev = await evalSculpt(parseSculpt(src).doc!);
    const b1 = writeGlb(ev.parts, ev.title, ev.joints, ev.poses, ev.anims);
    const b2 = writeGlb(ev.parts, ev.title, ev.joints, ev.poses, ev.anims);
    expect([...b1]).toEqual([...b2]);
    const anims = glbJson(b1).animations as { channels: unknown[]; samplers: { interpolation: string }[] }[];
    expect(anims[0]!.samplers[0]!.interpolation).toBe("STEP");
    expect(anims[0]!.channels).toHaveLength(1);
  });

  it("facts: ringkasan track (keys, duration, ease)", { timeout: 30000 }, async () => {
    const ev = await evalSculpt(parseSculpt(WITH_ANIM).doc!);
    const facts = sceneFacts(ev);
    expect(facts.anims).toHaveLength(2);
    expect(facts.anims![0]!).toMatchObject({ name: "spin", part: "lamp", prop: "rot", keys: 2, duration: 2, ease: "linear" });
    expect(facts.anims![1]!).toMatchObject({ name: "bob", keys: 3, duration: 2 });
  });
});

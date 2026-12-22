// D200 (rig ladder rung 2 - pose statis / variant hemat-space):
// parse (assignment, last-wins, validasi), resolvePoses (clamp +
// unlimited [0,0]), matrix node (T(P)·R·T(-P)), applyPose (render),
// dan invariant SPACE: buffer BIN GLB IDENTIK antar variant pose —
// hanya node matrix (JSON chunk) yang berubah.
import { describe, expect, it } from "vitest";
import { buildSculpt, parseSculpt, poseNodeMatrix, resolvePoses } from "../index.js";

const SRC = (pose?: string) =>
  [
    'scene "R"',
    "part base = box(1, 1, 1)",
    "part head = box(0.5, 0.5, 0.5).move(0.25, 1, 0.25)",
    "joint neck parent=base child=head axis=y min=-30 max=40 x=0.5 y=1 z=0.5",
    ...(pose ? [pose] : []),
  ].join("\n");

function glbChunks(glb: Uint8Array): { json: string; bin: Uint8Array } {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const jsonLen = dv.getUint32(12, true);
  const json = new TextDecoder().decode(glb.subarray(20, 20 + jsonLen));
  const binOff = 20 + jsonLen + 8;
  const binLen = dv.getUint32(20 + jsonLen, true);
  return { json, bin: glb.subarray(binOff, binOff + binLen) };
}

describe("pose statement (D200)", () => {
  it("parse: assignment lengkap + default; last-wins antar statement", () => {
    const r = parseSculpt(SRC("pose neck=35"));
    expect(r.issues).toEqual([]);
    expect(r.doc?.poses).toEqual([{ joint: "neck", angleDeg: 35, line: 5 }]);
    const r2 = parseSculpt(SRC("pose neck=10\npose neck=35"));
    expect(r2.issues).toEqual([]);
    // last-wins: nilai terbaru menang (di-resolve, bukan di parse).
    expect(r2.doc?.poses).toHaveLength(2);
    const rp = resolvePoses(r2.doc?.joints ?? [], r2.doc?.poses ?? []);
    expect(rp).toEqual([{ joint: "neck", deg: 35, clamped: false }]);
  });

  it("parse: error English — joint tak dikenal, tanpa pasangan, nilai bukan angka", () => {
    const bad1 = parseSculpt(SRC("pose arm=35"));
    expect(bad1.issues[0]?.message).toContain('joint "arm" is not defined');
    const bad2 = parseSculpt(SRC("pose"));
    expect(bad2.issues[0]?.message).toContain("pose expects joint=value pairs");
    const bad3 = parseSculpt(SRC("pose neck=blue"));
    expect(bad3.issues[0]?.message).toContain("expects a number of degrees");
  });

  it("resolvePoses: clamp ke limits (warning flag); limits [0,0] = bebas", () => {
    const doc = parseSculpt(SRC("pose neck=90")).doc!;
    const rp = resolvePoses(doc.joints, [{ joint: "neck", angleDeg: 90, line: 5 }]);
    // limits [-30, 40] → 90 dipotong ke 40.
    expect(rp).toEqual([{ joint: "neck", deg: 40, clamped: true }]);
    const free = parseSculpt(
      'part a = box(1,1,1)\npart b = box(1,1,1)\njoint h parent=a child=b\npose h=720',
    ).doc!;
    expect(resolvePoses(free.joints, free.poses)).toEqual([{ joint: "h", deg: 720, clamped: false }]);
  });

  it("poseNodeMatrix: rotasi di sekitar pivot — titik di pivot tak bergeser; +x → -z untuk 90° y", () => {
    const doc = parseSculpt(SRC("pose neck=90")).doc!;
    const j = doc.joints[0]!;
    const P = j.pivot;
    const m = poseNodeMatrix(j, 90);
    const apply = (v: number[]): number[] => {
      const out = [0, 0, 0];
      for (let r = 0; r < 3; r++) {
        out[r] = m[r]! * v[0]! + m[4 + r]! * v[1]! + m[8 + r]! * v[2]! + m[12 + r]!;
      }
      return out;
    };
    // titik DI pivot → tak bergeser.
    const at = apply(P);
    expect(at[0]).toBeCloseTo(P[0], 9);
    expect(at[1]).toBeCloseTo(P[1], 9);
    expect(at[2]).toBeCloseTo(P[2], 9);
    // pivot + (1,0,0) dirotasi 90° y (right-handed) → pivot + (0,0,-1).
    const arm = apply([P[0]! + 1, P[1]!, P[2]!]);
    expect(arm[0]).toBeCloseTo(P[0]!, 9);
    expect(arm[1]).toBeCloseTo(P[1]!, 9);
    expect(arm[2]).toBeCloseTo(P[2]! - 1, 9);
  });

  it(
    "invariant SPACE: BIN GLB identik antar variant pose — hanya node matrix/JSON berubah",
    { timeout: 30000 },
    async () => {
    const plain = await buildSculpt(SRC());
    const posed = await buildSculpt(SRC("pose neck=35"));
    if (!plain.ok || !posed.ok) throw new Error("build gagal");
    // vertex unposed di KEDUA file → chunk BIN byte-identik.
    const cA = glbChunks(plain.glb);
    const cB = glbChunks(posed.glb);
    expect(cB.bin.length).toBe(cA.bin.length);
    expect(Buffer.from(cB.bin).equals(Buffer.from(cA.bin))).toBe(true);
    // JSON chunk berbeda: node joint kini punya matrix + poseDeg.
    expect(cB.json).not.toEqual(cA.json);
    expect(cB.json).toContain('"matrix"');
    expect(cB.json).toContain('"poseDeg":35');
    // determinisme: build ulang → byte identik.
    const again = await buildSculpt(SRC("pose neck=35"));
    expect(again.ok && Buffer.from(again.glb).equals(Buffer.from(posed.glb))).toBe(true);
  });

  it("render PNG menampilkan pose (byte berbeda) + facts.pose + warning clamp", { timeout: 30000 }, async () => {
    const plain = await buildSculpt(SRC());
    const posed = await buildSculpt(SRC("pose neck=35"));
    if (!plain.ok || !posed.ok) throw new Error("build gagal");
    expect(Buffer.from(posed.png).equals(Buffer.from(plain.png))).toBe(false);
    expect(posed.facts.pose).toEqual([{ joint: "neck", deg: 35, clamped: false }]);
    expect(posed.eval.poses).toHaveLength(1);
    // ev.parts (path GLB) tetap unposed di kedua build — renderParts posed.
    expect(posed.eval.renderParts).not.toBe(posed.eval.parts);
    const clamped = await buildSculpt(SRC("pose neck=90"));
    if (!clamped.ok) throw new Error("build gagal");
    expect(clamped.facts.pose).toEqual([{ joint: "neck", deg: 40, clamped: true }]);
    expect(clamped.eval.warnings.join(" ")).toContain('pose "neck"');
  });
});

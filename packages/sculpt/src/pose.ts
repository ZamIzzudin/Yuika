// D200 (rig ladder rung 2 - pose statis): variant hemat-space.
// Konsep: geometri TIDAK diduplikasi/diubah — pose hanya rotasi node
// joint di sekitar pivot. GLB variant memakai mesh buffer yang SAMA
// (vertex unposed); pose hidup di node matrix (T(P)·R·T(-P)) sehingga
// file variant .sculpt = teks kecil (salinan + baris pose), bukan
// geometri baru. PNG render mengaplikasikan pose ke salinan vertex
// (viewer three.js memakai matrix node — sama-sama tanpa menyentuh
// buffer). Semua fungsi MURNI dan deterministik (double math).
import type { JointDef, PoseDef, Vec3 } from "./model.js";
import type { PartResult } from "./eval.js";

/** Pose ter-resolusi: satu entri per joint yang di-pose. `clamped`
 *  = nilai asli di luar limits (dipotong, warning jujur). Konvensi
 *  limits [0,0] = penulis TIDAK mendeklarasikan limit → bebas. */
export interface ResolvedPose {
  joint: string;
  deg: number;
  clamped: boolean;
}

/** last-wins per joint (statement pose boleh muncul berkali;
 *  nilai terbaru menang — workflow variant: salin file, edit baris). */
export function resolvePoses(joints: readonly JointDef[], poses: readonly PoseDef[]): ResolvedPose[] {
  const wanted = new Map<string, number>();
  for (const p of poses) wanted.set(p.joint, p.angleDeg);
  const out: ResolvedPose[] = [];
  for (const j of joints) {
    if (!wanted.has(j.id)) continue;
    const w = wanted.get(j.id) as number;
    const [lo, hi] = j.limitsDeg;
    const unlimited = lo === 0 && hi === 0;
    const deg = unlimited ? w : Math.min(hi, Math.max(lo, w));
    out.push({ joint: j.id, deg, clamped: !unlimited && deg !== w });
  }
  return out;
}

/** Rotasi 3x3 (row-major matematika; axis unit) — dipakai matrix GLB
 *  dan transform render supaya keduanya IDENTIK numerik. */
function rot3(axis: "x" | "y" | "z", deg: number): [number, number, number][] {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  // rotasi tangan-kanan Y-up (glTF): x→z→-x, konsisten three.js.
  if (axis === "x") return [[1, 0, 0], [0, c, -s], [0, s, c]];
  if (axis === "y") return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}

function mul3(m: [number, number, number][], v: Vec3): Vec3 {
  return [
    m[0]![0]! * v[0] + m[0]![1]! * v[1] + m[0]![2]! * v[2],
    m[1]![0]! * v[0] + m[1]![1]! * v[1] + m[1]![2]! * v[2],
    m[2]![0]! * v[0] + m[2]![1]! * v[1] + m[2]![2]! * v[2],
  ];
}

/** Node matrix glTF (COLUMN-MAJOR 16 float) untuk joint di-pose:
 *  M = T(P) · R(axis,deg) · T(-P) — rotasi di sekitar pivot, bukan
 *  origin dunia. glTF consumers (three.js/Blender/Unity) menerapkan
 *  matrix node persis seperti ini; extras tetap membawa limits/axis
 *  supaya engine bisa meng-override (meng-unpose / re-pose). */
export function poseNodeMatrix(j: JointDef, deg: number): number[] {
  const R = rot3(j.axis, deg);
  // affine: v' = R·v + (P - R·P)
  const P = j.pivot;
  const RP = mul3(R, P);
  const t: Vec3 = [P[0] - RP[0], P[1] - RP[1], P[2] - RP[2]];
  // column-major: col0 = [R00,R10,R20,0] dst, col3 = translation.
  return [
    R[0]![0]!, R[1]![0]!, R[2]![0]!, 0,
    R[0]![1]!, R[1]![1]!, R[2]![1]!, 0,
    R[0]![2]!, R[1]![2]!, R[2]![2]!, 0,
    t[0], t[1], t[2], 1,
  ];
}

/** Part yang terkena pose joint = child part + SEMUA keturunannya
 *  (parent chain melewati child) — rig semantics: rotasi parent
 *  membawa seluruh subtree. PartResult membawa `parent`/`name`. */
export function poseAffectedParts(parts: readonly PartResult[], joint: JointDef): Set<string> {
  const childrenOf = new Map<string, string[]>();
  for (const p of parts) {
    if (p.parent === undefined) continue;
    const arr = childrenOf.get(p.parent) ?? [];
    arr.push(p.name);
    childrenOf.set(p.parent, arr);
  }
  const out = new Set<string>([joint.child]);
  const q = [joint.child];
  for (;;) {
    const cur = q.shift();
    if (cur === undefined) break;
    for (const c of childrenOf.get(cur) ?? []) {
      if (!out.has(c)) {
        out.add(c);
        q.push(c);
      }
    }
  }
  return out;
}

/** Terapkan seluruh pose ke SALINAN part (render PNG path):
 *  positions di-rotasi di sekitar pivot per joint (v' = R·v + t);
 *  bbox dihitung ulang; buffer asli (ev.parts) TIDAK berubah —
 *  GLB tetap menulis vertex unposed + node matrix. Part yang tak
 *  terkena pose apa pun dikembalikan by-reference (hemat copy). */
export function applyPose(
  parts: readonly PartResult[],
  joints: readonly JointDef[],
  poses: readonly ResolvedPose[],
): PartResult[] {
  if (poses.length === 0) return parts as PartResult[];
  const byJoint = new Map(joints.map((j) => [j.id, j] as const));
  // transform per part: gabungan (pose di node ancestor berbeda
  // di-compose urut deklarasi — deterministik).
  const perPart = new Map<string, { R: [number, number, number][]; t: Vec3 }[]>();
  for (const ps of poses) {
    const j = byJoint.get(ps.joint);
    if (!j) continue;
    const R = rot3(j.axis, ps.deg);
    const RP = mul3(R, j.pivot);
    const t: Vec3 = [j.pivot[0] - RP[0], j.pivot[1] - RP[1], j.pivot[2] - RP[2]];
    for (const name of poseAffectedParts(parts, j)) {
      const arr = perPart.get(name) ?? [];
      arr.push({ R, t });
      perPart.set(name, arr);
    }
  }
  return parts.map((p) => {
    const ts = perPart.get(p.name);
    if (!ts || ts.length === 0) return p;
    const positions = new Float32Array(p.positions.length);
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;
    for (let i = 0; i * 3 < p.positions.length; i++) {
      let v: Vec3 = [p.positions[i * 3] ?? 0, p.positions[i * 3 + 1] ?? 0, p.positions[i * 3 + 2] ?? 0];
      for (const tr of ts) v = mul3(tr.R, [v[0] + tr.t[0], v[1] + tr.t[1], v[2] + tr.t[2]]);
      positions[i * 3] = v[0];
      positions[i * 3 + 1] = v[1];
      positions[i * 3 + 2] = v[2];
      minX = Math.min(minX, v[0]);
      minY = Math.min(minY, v[1]);
      minZ = Math.min(minZ, v[2]);
      maxX = Math.max(maxX, v[0]);
      maxY = Math.max(maxY, v[1]);
      maxZ = Math.max(maxZ, v[2]);
    }
    return { ...p, positions, bboxMin: [minX, minY, minZ], bboxMax: [maxX, maxY, maxZ] };
  });
}

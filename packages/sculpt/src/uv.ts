// @yuika/sculpt, D195 (TIER 2 fase 1, Opsi A design review): UV planar
// deterministik per part. Proyeksi satu bidang sejajar sumbu: sumbu
// dominan (extent bbox terbesar) jadi normal bidang; dua sumbu sisanya
// dipetakan ke (u, v) 0..1 ter-normalisasi bbox part. Tanpa tekstur
// bitmap (material tetap faktor PBR flat); nilai = kontrak
// "texture-ready": viewer eksternal bisa menempel tekstur tanpa unwrap.
// Modul murni, browser-safe (dipakai subpath ./web bila perlu).
import { type Vec3 } from "./model.js";

/** Sumbu normal bidang proyeksi (0 = x, 1 = y, 2 = z). */
export type PlanarAxis = 0 | 1 | 2;

export interface PlanarUv {
  /** UV planar, 2 float per vertex (urutan vertex = positions). */
  uvs: Float32Array;
  /** Sumbu dominan yang dijadikan normal bidang proyeksi. */
  axis: PlanarAxis;
}

/** Ambang extent di bawah ini dianggap degenerate (sheet datar):
 *  koordinat pada sumbu itu dipetakan ke 0.5 (pusat tekstur), bukan
 *  NaN. Deterministik: konstanta murni. */
const DEGENERATE_EXTENT = 1e-9;

/** UV planar box-projection per part. Konvensi:
 *  - axis = sumbu extent bbox terbesar (tie-break: sumbu terkecil
 *    indeksnya, deterministik).
 *  - (a, b) = dua sumbu selain axis, urutan naik; u dari a, v dari b.
 *  - v bottom-up sepanjang sumbu b (viewer glTF membalik saat sampling
 *    tekstur; tanpa tekstur, konvensi ini hanya perlu konsisten).
 *  - Semua nilai di [0, 1]; extent 0 (sheet) → 0.5 pada sumbu itu.
 */
export function planarUvs(positions: Float32Array, bboxMin: Vec3, bboxMax: Vec3): PlanarUv {
  const ext = [
    bboxMax[0] - bboxMin[0],
    bboxMax[1] - bboxMin[1],
    bboxMax[2] - bboxMin[2],
  ];
  let axis: PlanarAxis = 0;
  for (let k = 1 as const; k < 3; k++) {
    if (ext[k]! > ext[axis]!) axis = k as PlanarAxis;
  }
  const a = (axis === 0 ? 1 : 0) as 0 | 1 | 2;
  const b = (axis === 2 ? 1 : 2) as 0 | 1 | 2;

  const norm = (v: number, min: number, e: number): number => {
    if (!(e > DEGENERATE_EXTENT)) return 0.5;
    const t = (v - min) / e;
    // defensif: posisi di luar bbox (tak seharusnya terjadi) tetap
    // di-clamp supaya UV selalu valid untuk sampler.
    if (t < 0) return 0;
    if (t > 1) return 1;
    return t;
  };

  const n = positions.length / 3;
  const uvs = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const pa = positions[i * 3 + a] ?? 0;
    const pb = positions[i * 3 + b] ?? 0;
    uvs[i * 2] = norm(pa, bboxMin[a], ext[a]!);
    uvs[i * 2 + 1] = norm(pb, bboxMin[b], ext[b]!);
  }
  return { uvs, axis };
}

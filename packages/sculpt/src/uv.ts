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


/** D221: UV box/triplanar LEMBUT per part (tanpa pemisahan vertex).
 *  Setiap vertex memilih bidang proyeksi dari axis dominan normal
 *  rata-rata face yang menempel padanya (akumulasi berbobot luas);
 *  dua axis sisanya dipetakan ke (u, v) 0..1 ter-normalisasi bbox.
 *  Keuntungan: mesh kanonik tidak dipecah (TEXCOORD_0 tetap satu
 *  baris per vertex). Trade-off jujur: vertex di zona transisi 45
 *  derajat berinterpolasi — tepi bidang sedikit melengkung, TIDAK
 *  seam keras (hard seam hanya di unwrap atlas bake, D214).
 *  Deterministik: urutan iterasi face tetap, tie-break axis naik. */
export function boxUvs(positions: Float32Array, indices: Uint32Array, bboxMin: Vec3, bboxMax: Vec3): Float32Array {
  const ext = [
    bboxMax[0] - bboxMin[0],
    bboxMax[1] - bboxMin[1],
    bboxMax[2] - bboxMin[2],
  ];
  const n = positions.length / 3;
  // akumulasi normal berbobot luas per vertex (cross product = 2x area).
  const nx = new Float64Array(n);
  const ny = new Float64Array(n);
  const nz = new Float64Array(n);
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const ia = indices[t] ?? 0;
    const ib = indices[t + 1] ?? 0;
    const ic = indices[t + 2] ?? 0;
    const ax = positions[ia * 3] ?? 0;
    const ay = positions[ia * 3 + 1] ?? 0;
    const az = positions[ia * 3 + 2] ?? 0;
    const e1x = (positions[ib * 3] ?? 0) - ax;
    const e1y = (positions[ib * 3 + 1] ?? 0) - ay;
    const e1z = (positions[ib * 3 + 2] ?? 0) - az;
    const e2x = (positions[ic * 3] ?? 0) - ax;
    const e2y = (positions[ic * 3 + 1] ?? 0) - ay;
    const e2z = (positions[ic * 3 + 2] ?? 0) - az;
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    nx[ia]! += cx; ny[ia]! += cy; nz[ia]! += cz;
    nx[ib]! += cx; ny[ib]! += cy; nz[ib]! += cz;
    nx[ic]! += cx; ny[ic]! += cy; nz[ic]! += cz;
  }
  const uvs = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const ax = Math.abs(nx[i] ?? 0);
    const ay = Math.abs(ny[i] ?? 0);
    const az = Math.abs(nz[i] ?? 0);
    // axis dominan (tie-break: indeks naik — deterministik).
    let axis: 0 | 1 | 2 = 0;
    if (ay > ax) axis = 1;
    if (az > (axis === 0 ? ax : ay)) axis = 2;
    const a = (axis === 0 ? 1 : 0) as 0 | 1 | 2;
    const b = (axis === 2 ? 1 : 2) as 0 | 1 | 2;
    const ea = ext[a] ?? 0;
    const eb = ext[b] ?? 0;
    const ta = ea > 1e-9 ? ((positions[i * 3 + a] ?? 0) - (bboxMin[a] ?? 0)) / ea : 0.5;
    const tb = eb > 1e-9 ? ((positions[i * 3 + b] ?? 0) - (bboxMin[b] ?? 0)) / eb : 0.5;
    uvs[i * 2] = Math.min(1, Math.max(0, ta));
    uvs[i * 2 + 1] = Math.min(1, Math.max(0, tb));
  }
  return uvs;
}

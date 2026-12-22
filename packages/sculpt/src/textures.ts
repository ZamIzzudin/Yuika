// @yuika/sculpt, D222: procedural texture slots — fungsi murni deterministik.
// Pattern dievaluasi di ruang UV kanonik part (D195/D221): sampleTexAlbedo
// dipakai kernel raster (per pixel, barycentric) dan bake (per texel);
// texTileRgb membangun tile PNG periodik untuk embed GLB (writeGlb).
// KONSISTENSI TIGA JALUR (kernel / bake / GLB) adalah kontrak utama:
//   - kernel: albedo = lerp(base, color2, m(frac(u*scale), frac(v*scale)))
//   - bake  : idem, di titik texel (UV kanonik via barycentric)
//   - GLB   : UV ditulis * scale + sampler REPEAT; tile = satu period
//     pattern m(u,v) di [0,1)^2 (pixel center) — viewer sampling
//     frac(uv*scale) pada tile memberi nilai yang SAMA dengan kernel.
// Semua pattern PERIODIK pada [0,1) (tile seamless, tidak ada seam di
// batas repeat). Noise: value-noise lattice dengan wrap (periodik) +
// hash integer deterministik — bukan Math.random.
// Tanpa statement `tex`: jalur ini tidak pernah dipanggil — output GLB/
// PNG byte-identik dengan pipeline lama (kontrak regresi, D221 verifikasi
// silang dua tree: byte-identik TRUE).
import { parseHexColor, type TexDef, type TexPattern } from "./model.js";
import { dPowInv2_4 } from "./dmath.js";

/** Tex ter-resolusi (linear): hasil resolveTex di eval. */
export interface TexSlot {
  pattern: TexPattern;
  /** tile repeats per UV span 0..1 (dari TexDef.scale, default 4). */
  scale: number;
  /** warna kedua (m=1), LINEAR; default = base * 0.72 (evaluated). */
  color2: [number, number, number];
}

/** Hash integer deterministik → [0,1). Math.imul + xorshift (bukan
 *  random): input sama → output sama lintas engine. */
function hash2(ix: number, iy: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smoothstep kubik (C1) untuk interpolasi value-noise. */
function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Value-noise periodik: lattice nx × ny dengan WRAP indeks (mod) —
 *  seamless pada [0,1). Bilinear + smoothstep. */
function vnoise(u: number, v: number, nx: number, ny: number): number {
  const x = u * nx;
  const y = v * ny;
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const x0 = ((fx % nx) + nx) % nx;
  const y0 = ((fy % ny) + ny) % ny;
  const x1 = (x0 + 1) % nx;
  const y1 = (y0 + 1) % ny;
  const tx = smooth(x - fx);
  const ty = smooth(y - fy);
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

/** Nilai pattern m(u,v) ∈ [0,1] — PERIODIK pada [0,1) di kedua axis
 *  (kontrak tile repeat: P(u+1,v)=P(u,v) eksak). m=0 → base color,
 *  m=1 → color2. Pola keras (checker/stripes/dots/grid/weave):
 *  m ∈ {0,1}; grain/noise: m halus [0,1] (C0 di seam, lattice wrap). */
export function texPatternValue(pattern: TexPattern, u: number, v: number): number {
  const fu = u - Math.floor(u);
  const fv = v - Math.floor(v);
  switch (pattern) {
    case "checker":
      return (Math.floor(fu * 2) + Math.floor(fv * 2)) & 1;
    case "stripes":
      return Math.floor(fu * 2) & 1;
    case "dots": {
      // satu titik per tile (radius 0.3) — tidak menyinggung batas.
      const dx = fu - 0.5;
      const dy = fv - 0.5;
      return dx * dx + dy * dy < 0.09 ? 1 : 0;
    }
    case "grid": {
      // garis di tepi tile (kiri/kanan tile bertemu = garis sama —
      // lebar konsisten karena SEMUA garis ada di batas period).
      const e = Math.min(fu, fv, 1 - fu, 1 - fv);
      return e < 0.07 ? 1 : 0;
    }
    case "grain":
      // serat anisotropik (kayu): lattice renggang di u, rapat di v.
      return vnoise(fu, fv, 2, 8);
    case "noise":
      return vnoise(fu, fv, 8, 8);
    case "weave": {
      // anyaman 2x2 sel; sel berselang arah benang (2 sub-strip per sel).
      const cx = Math.floor(fu * 2);
      const cy = Math.floor(fv * 2);
      const inu = fu * 2 - cx;
      const inv = fv * 2 - cy;
      return (cx + cy) & 1 ? Math.floor(inu * 2) & 1 : Math.floor(inv * 2) & 1;
    }
  }
}

/** Albedo ter-pattern di titik UV kanonik (kernel raster + bake).
 *  base = warna material LINEAR part. */
export function sampleTexAlbedo(
  tex: TexSlot,
  base: readonly number[] | [number, number, number],
  u: number,
  v: number,
): [number, number, number] {
  const m = texPatternValue(tex.pattern, u * tex.scale, v * tex.scale);
  const c2 = tex.color2;
  const b0 = base[0] ?? 0;
  const b1 = base[1] ?? 0;
  const b2 = base[2] ?? 0;
  return [b0 + (c2[0] - b0) * m, b1 + (c2[1] - b1) * m, b2 + (c2[2] - b2) * m];
}

/** linear → sRGB byte — rumus SAMA dengan toByte raster.ts (D210);
 *  salinan lokal menghindari import cycle raster ⇄ textures. */
function linToByte(x: number): number {
  const v = Math.min(1, Math.max(0, x));
  const enc = v <= 0.0031308 ? v * 12.92 : 1.055 * dPowInv2_4(v) - 0.055;
  return Math.round(Math.min(1, Math.max(0, enc)) * 255);
}

/** Tile RGB (sRGB, 3 byte/pixel) satu period pattern — untuk PNG GLB.
 *  Pixel center (x+0.5)/size supaya nilai tepat periodik (bukan tepi).
 *  Ukuran default 128: pattern stylized 2-8 sel/tile tidak butuh lebih. */
export function texTileRgb(
  pattern: TexPattern,
  base: readonly number[] | [number, number, number],
  color2: readonly number[] | [number, number, number],
  size = 128,
): Uint8Array {
  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const m = texPatternValue(pattern, u, v);
      const i = (y * size + x) * 3;
      for (let k = 0; k < 3; k++) {
        const b = base[k] ?? 0;
        const c = color2[k] ?? 0;
        rgb[i + k] = linToByte(b + (c - b) * m);
      }
    }
  }
  return rgb;
}

/** Resolve TexDef → TexSlot (warna LINEAR). color2 default = base*0.72
 *  (variasi otomatis tanpa penulisan hex). Error English (dilempar
 *  caller sebagai SculptError — konvensi resolveMat: pesan mentah,
 *  catch part menambah prefix line). */
export function resolveTex(
  def: TexDef | undefined,
  base: [number, number, number],
): TexSlot | { error: string } | undefined {
  if (!def) return undefined;
  let c2: [number, number, number];
  if (def.color2) {
    const p = parseHexColor(def.color2);
    if ("error" in p) return { error: `tex color2: ${p.error}` };
    c2 = [p.r, p.g, p.b];
  } else {
    c2 = [base[0] * 0.72, base[1] * 0.72, base[2] * 0.72];
  }
  return { pattern: def.pattern, scale: def.scale, color2: c2 };
}

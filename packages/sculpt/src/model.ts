// @yuika/sculpt, D173: model IR internal Sculpt Studio.
// DSL `.sculpt` (teks, agent-first) → IR di bawah → evaluator (manifold-3d)
// → GLB + PNG + facts. Semua koordinat IR: Y-UP, satuan METER (konvensi
// glTF), primitif bottom-anchored (bbox min y = 0) supaya penempatan/
// stacking ala "benda berdiri di lantai" alami bagi persona.
// Growth slots (didesain sejak v1, diisi fase berikutnya): part pivot/
// parent (fondasi rig ladder), material slots, lights, animations —
// lihat docs/PLAN-DIAGRAM-3D.md Bagian 2.
// D206: matematika render deterministik (dmath) dipakai konversi warna.
import { dPow2_4 } from "./dmath.js";

export type Vec3 = [number, number, number];
export type Pt2 = [number, number];

/** Nilai argumen DSL: number | color hex | string | bool | none | daftar titik 2D. */
export type ArgValue = number | string | boolean | null | Pt2[];

export interface PrimNode {
  kind: "prim";
  prim: string;
  args: Record<string, ArgValue>;
  line: number;
}

export interface RefNode {
  kind: "ref";
  name: string;
  line: number;
}

/** Postfix op pada satu term, mis. `.move(0, 0.5, 0)`. */
export interface OpNode {
  op: string;
  args: Record<string, ArgValue>;
  line: number;
}

export type TermNode = { head: PrimNode | RefNode; ops: OpNode[] };

export type BoolOp = "+" | "-" | "*";

export interface ExprNode {
  first: TermNode;
  /** Boolean berurutan kiri-ke-kanan: a + b - c = (a+b)-c. */
  rest: { op: BoolOp; term: TermNode }[];
}

export interface MatAttr {
  color?: string;
  metal?: number;
  rough?: number;
  emissive?: string;
  alpha?: number;
  name?: string;
  /** D206: part hanya MENGHASILKAN BAYANGAN (mis. plafon tak
   *  terlihat utk cahaya jendela): dilewati di pass warna, ikut
   *  pass shadow map; GLB menulis alpha=0. */
  shadowOnly?: boolean;
  /** D217: nama preset bahan (lihat MATERIAL_PRESETS) — nilai
   *  eksplisit di mat menang atas preset. */
  preset?: string;
}

/** D217: preset bahan PBR konsultasi expert doc-1 — titik awal
 *  material yang terbaca benar di kernel dan viewer, tanpa menulis
 *  angka metal/rough manual. Override eksplisit tetap menang. */
export const MATERIAL_PRESETS: Record<
  string,
  { color?: string; metal?: number; rough?: number; alpha?: number }
> = {
  fabric: { color: "#8a7c6a", rough: 0.92 },
  concrete: { color: "#9b9b94", rough: 0.85 },
  wood: { color: "#8a6a45", rough: 0.7 },
  metal: { color: "#c8c8cc", metal: 1, rough: 0.35 },
  glass: { color: "#cfe6ea", rough: 0.1, alpha: 0.35 },
  matte_plastic: { color: "#dedede", rough: 0.8 },
};

export interface PartDef {
  name: string;
  expr: ExprNode;
  mat?: MatAttr;
  pivot?: Vec3;
  parent?: string;
  /** D197 (TIER 2 item 3): chamfer 45 derajat terbatas pada part yang
   *  hasil akhirnya box/cyl axis-aligned (statement blok part,
   *  SETELAH boolean selesai - wedges subtract deterministik). */
  bevel?: { w: number; line: number };
  /** D218: smin-style organic melt — Laplacian berbobot falloff pada
   *  vertex dekat bidang sambungan boolean (clay). */
  blend?: { r: number; line: number };
  /** D221: mode UV TEXCOORD_0 part ("box" = triplanar lembut). */
  uvMode?: UvMode;
  /** D222: slot tekstur prosedural (statement `tex` di blok part). */
  tex?: TexDef;
  line: number;
}

/** D196 (TIER 2, Opsi A rig ladder): joint = DATA graph, bukan
 *  deformasi. Menyatakan struktur rig (pivot, axis, limits) sebagai
 *  metadata; kernel TIDAK mengevaluasi/mendefoirmasikan mesh —
 *  tanggung jawab runtime host (export GLB: node bernama + extras). */
export interface JointDef {
  id: string;
  /** part induk (anchor hierarki). */
  parent: string;
  /** part anak (digantung di bawah node joint saat export). */
  child: string;
  axis: "x" | "y" | "z";
  limitsDeg: [number, number];
  pivot: Vec3;
  line: number;
}

/** D200 (rig ladder rung 2): pose statis — assignment sudut derajat ke
 *  joint. Geometri TIDAK berubah (buffer vertex unposed); pose hidup di
 *  node matrix GLB + salinan render. Statement boleh muncul berkali;
 *  assignment terakhir menang (workflow variant: salin file, edit baris). */
export interface PoseDef {
  joint: string;
  angleDeg: number;
  line: number;
}

/** D219 (expert doc: keyframe tracks sebagai DATA, terpisah dari
 *  primitif statis; ekspor glTF animations): satu track = nama + part
 *  target + properti + daftar key ABSOLUT (bukan delta). Kernel render
 *  PNG TIDAK mengevaluasi animasi (rest pose) — konsultasi: jangan
 *  bebani rasterizer CPU dengan animasi. */
export type AnimProp = "rot" | "pos" | "scale";

export interface KeyDef {
  /** detik, > 0, strictly increasing per track. */
  t: number;
  /** rot: derajat Euler XYZ; pos/scale: meter/factor absolut. */
  value: Vec3;
  /** Interpolasi per-track: linear (default), step, atau kurva eased
   *  (D223: in/out/inout — densify 8 subkey LINEAR saat ekspor GLB). */
  ease: "linear" | "step" | "in" | "out" | "inout";

  line: number;
}

/** D223: nilai ease yang valid (parser + facts share). */
export const KEY_EASE_MODES: readonly KeyDef["ease"][] = [
  "linear",
  "step",
  "in",
  "out",
  "inout",
];

export interface AnimDef {
  name: string;
  part: string;
  prop: AnimProp;
  keys: KeyDef[];
  line: number;
}

export type LightSlot = "key" | "fill" | "rim" | "ambient";

export const LIGHT_SLOTS: readonly LightSlot[] = ["key", "fill", "rim", "ambient"];

/** Definisi mentah dari baris `light <slot> ...` (nilai opsional per field). */
export interface LightDef {
  slot: LightSlot;
  line: number;
  az?: number;
  el?: number;
  int?: number;
  color?: string;
  /** D206: ruang arah — "camera" (default, az/el offset dari arah
   *  pandang kamera, D182) atau "world" (az/el DIKUNCI di world space
   *  untuk cahaya jendela/matahari yang tidak ikut kamera; wajib az+el
   *  eksplisit). */
  space?: "camera" | "world";
}

/** D206: versi pipeline render kernel (dokumen RENDER-KERNEL.md):
 *  1 = D173-D205 (Blinn-Phong, tanpa bayangan, gamma 2.2 pow);
 *  2 = D206 (crease normals, bayangan key PCF, AO screen-space,
 *  supersampling opsional, soft-clip linear, sRGB encode deterministik,
 *  near-plane clip, clay, world-space light, part shadowonly);
 *  4 = D212 (bias shadow slope-scaled, SSAO acuan bidang, part alpha
 *  < 1 dilewati, default shadowRes 512 — konsultasi expert).
 *  Naik saat gambar acuan berubah supaya perbandingan eval tetap adil. */
export const RENDER_VERSION = 4;

/** D210: profil strategi kamera (spec 11/16.2) — dihitung dari fakta
 *  adegan oleh strategy.ts; kernel tetap menerima az/el/gap/fovYDeg
 *  eksplisit. */
export type RenderProfile = "auto" | "iso" | "closeup" | "interior";

/** D210: mode diagnostik raster (opsi render.debug, spec 13). */
export type DebugRenderMode =
  | "normal"
  | "depth"
  | "shadow"
  | "ao"
  | "albedo"
  | "direct"
  | "ambient"
  | "wireframe";

export interface RenderOpts {
  w?: number;
  h?: number;
  bg?: string;
  /** azimuth kamera (derajat, sekitar sumbu Y, 0 = dari +Z). */
  az?: number;
  /** elevasi kamera (derajat, 0 = sejajar horizon, positif dari atas). */
  el?: number;
  /** margin framing (fraksi radius scene, default 0.10). */
  gap?: number;
  /** D182: baris `light` dari source (diresolusi renderer terhadap kamera). */
  lights?: LightDef[];
  /** D204: kamera eksplisit (sudut pandang user dari viewer web — orbit
   *  maupun drone). Menang atas az/el + auto-framing: eye/target = posisi
   *  kamera + titik pandang; fovYDeg mengikuti kamera viewer. Lighting
   *  tetap di-resolve relatif arah pandang (D182). */
  camera?: {
    eye: [number, number, number];
    target: [number, number, number];
    fovYDeg?: number;
  };
  /** D206: supersampling (1 = normal, 2 = render 2x lalu rata-rata
   *  LINIER sebelum gamma — biaya ~4x piksel). Default 1. */
  samples?: 1 | 2;
  /** D206: mode clay — semua part dinetralkan (abu 0.5 linear, metal 0,
   *  rough 0.6) untuk menilai BENTUK tanpa warna (panduan agent: "tanpa
   *  warna, apakah bahannya masih terbaca?"). */
  clay?: boolean;
  /** D206: debug — muka terbalik (culled backface) digambar magenta flat
   *  alih-alih dibuang (audit orientasi mesh). */
  debugBackfaces?: boolean;
  /** D210: mode diagnostik render (spec 13) — visualisasi satu
   *  subsystem: normal/depth/shadow/ao/albedo/direct/ambient/wireframe.
   *  Menjawab "bagian mana yang bikin artefak ini?" tanpa menebak.
   *  Diagnostik murni TANPA soft-clip (nilai data). */
  debug?: DebugRenderMode;
  /** D210: model shading mikro-permukaan (spec 8.3) — "blinn-phong"
   *  (default, look studio lama) atau "ggx" (D_GGX + Smith
   *  height-correlated + Schlick; roughness floor 0.05; diffuse turun
   *  saat metal naik). Keduanya memakai intensitas cahaya yang sama. */
  shading?: "blinn-phong" | "ggx";
  /** D210: resolusi shadow map (spec 6.5). D212 (expert): 512 default
   *  (PCF 5x5 — bias slope-scaled butuh res tinggi agar celah kontak
   *  bayangan tidak melebar); 256 opt-in (PCF 3x3). */
  shadowRes?: 256 | 512;
  /** D210: pengaturan SSAO (spec 7.3) — samples 8 (default) | 12 | 16
   *  (pola tetap deterministik), intensity 0..1 (default 0.85). */
  ao?: { samples?: 8 | 12 | 16; intensity?: number };
  /** D210: profil kamera (strategy.ts) — az/el eksplisit menang.
 *  Default "auto". */
  profile?: RenderProfile;
  /** D210: fovY kamera auto (derajat, default 32) — dipakai strategi
   *  interior (55) / closeup (35). */
  fovYDeg?: number;
}

export interface SculptDoc {
  format: "yui-sculpt";
  version: 1;
  title?: string;
  render: RenderOpts;
  lights: LightDef[];
  parts: PartDef[];
  /** D196: joint graph (metadata rig; tanpa efek geometri). */
  joints: JointDef[];
  /** D200: pose statis (variant) — lihat PoseDef. */
  poses: PoseDef[];
  /** D219: keyframe tracks (lihat AnimDef). */
  anims: AnimDef[];
}

/** Keyword grammar yang DIRENCANAKAN fase berikutnya (informative error).
 *  D182: `light` sudah hidup (slot key/fill/rim/ambient). */
export const RESERVED_KEYWORDS = ["bone", "skin"] as const;

/** D221: mode UV per part - "planar" (default, D195) atau
 *  "box" (triplanar-style box unwrap lembut; kunci dominan per vertex
 *  dari normal face terakumulasi). "uv" keluar dari reserved words. */
export type UvMode = "planar" | "box";

/** D222: pattern tekstur prosedural — semua PERIODIK pada [0,1)
 *  (tile seamless; lihat textures.ts untuk definisi nilai m). */
export type TexPattern =
  | "checker"
  | "stripes"
  | "dots"
  | "grid"
  | "grain"
  | "noise"
  | "weave";

export const TEX_PATTERNS: readonly TexPattern[] = [
  "checker",
  "stripes",
  "dots",
  "grid",
  "grain",
  "noise",
  "weave",
];

/** D222: slot tekstur per part — albedo = lerp(base, color2,
 *  m(u*scale, v*scale)); tanpa color2 → base*0.72 (eval). */
export interface TexDef {
  pattern: TexPattern;
  /** tile repeats per UV span 0..1 (0.25..64, default 4). */
  scale: number;
  /** warna kedua "#rgb|#rrggbb" (m=1); resolve linear di eval. */
  color2?: string;
  line: number;
}

/** D219: `anim` sudah hidup (keyframe tracks) — dilepas dari reserved. */

export const PRIMITIVES = [
  "box",
  "cyl",
  "sphere",
  "torus",
  "revolve",
  "extrude",
  "roundedBox",
  "lathe",
  "tube",
  "sheet",
] as const;

export const TERM_OPS = [
  "move",
  "rot",
  "scale",
  "mirror",
  "on",
  "repeat",
] as const;

export interface ParseIssue {
  line: number;
  message: string;
}

export interface ParseResult {
  doc?: SculptDoc;
  issues: ParseIssue[];
}

/** sRGB 0..1 → linear (approx standar glTF). */
export function srgbToLinear(c: number): number {
  // D206: pangkat 2.4 via operasi dasar (dPow2_4) — Math.pow hanya
  // "implementation-approximated" lintas engine JS.
  return c <= 0.04045 ? c / 12.92 : dPow2_4((c + 0.055) / 1.055);
}

export interface RgbLinear {
  r: number;
  g: number;
  b: number;
}

/** Parse "#rgb" | "#rrggbb" → linear RGB. English error text. */
export function parseHexColor(hex: string): RgbLinear | { error: string } {
  let h = hex.trim();
  if (!h.startsWith("#")) return { error: `color "${hex}" must start with "#"` };
  h = h.slice(1);
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (h.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(h)) {
    return { error: `color "${hex}" must be #rgb or #rrggbb` };
  }
  const srgb = [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255);
  return { r: srgbToLinear(srgb[0] ?? 0), g: srgbToLinear(srgb[1] ?? 0), b: srgbToLinear(srgb[2] ?? 0) };
}

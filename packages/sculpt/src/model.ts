// @yuika/sculpt, D173: model IR internal Sculpt Studio.
// DSL `.sculpt` (teks, agent-first) → IR di bawah → evaluator (manifold-3d)
// → GLB + PNG + facts. Semua koordinat IR: Y-UP, satuan METER (konvensi
// glTF), primitif bottom-anchored (bbox min y = 0) supaya penempatan/
// stacking ala "benda berdiri di lantai" alami bagi persona.
// Growth slots (didesain sejak v1, diisi fase berikutnya): part pivot/
// parent (fondasi rig ladder), material slots, lights, animations —
// lihat docs/PLAN-DIAGRAM-3D.md Bagian 2.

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
}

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
}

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
}

/** Keyword grammar yang DIRENCANAKAN fase berikutnya (informative error).
 *  D182: `light` sudah hidup (slot key/fill/rim/ambient). */
export const RESERVED_KEYWORDS = ["anim", "tex", "uv", "bone", "skin"] as const;

export const PRIMITIVES = [
  "box",
  "cyl",
  "sphere",
  "torus",
  "revolve",
  "extrude",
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
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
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

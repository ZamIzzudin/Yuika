// @yuika/sculpt, D173: evaluator IR → solid manifold (via manifold-3d,
// Apache-2.0) → mesh Y-UP siap GLB + facts deterministik.
// Konvensi internal: SEMUA koordinat sudah Y-UP (glTF), meter. manifold
// bekerja Z-UP → tiap primitif di-rotate sekali ([-90,0,0]: z→y) lalu
// bottom-anchor; setelah itu seluruh op berjalan di ruang Y-UP murni.
// Deterministik: input sama → byte GLB/PNG sama (manifold punya output
// deterministik; kita tidak memakai random/Date/Map-order).
import type { CrossSection as Cross, Manifold as Solid } from "manifold-3d";
// D200: pose statis (variant) — resolve/clamp + salinan render.
import { applyPose, resolvePoses } from "./pose.js";
import { dcos, datan2, dsin } from "./dmath.js";
import { boxUvs, planarUvs } from "./uv.js";
import { resolveTex, type TexSlot } from "./textures.js";
import * as manifold3dPkg from "manifold-3d";
import {
  type ArgValue,
  type ExprNode,
  type MatAttr,
  type OpNode,
  parseHexColor,
  type Pt2,
  type LightDef,
  type RenderOpts,
  type SculptDoc,
  type TermNode,
  type Vec3,
  MATERIAL_PRESETS,
} from "./model.js";

interface ManifoldCtor {
  cube(size: readonly [number, number, number] | number, center?: boolean): Solid;
  cylinder(h: number, rLow: number, rHigh?: number, quality?: number): Solid;
  sphere(r: number, quality?: number): Solid;
  extrude(cs: Cross, h: number, nDivisions?: number, twistDegrees?: number): Solid;
  revolve(cs: Cross, revolveDegrees?: number, quality?: number): Solid;
  union(manifolds: readonly Solid[]): Solid;
  hull(points: readonly Solid[]): Solid;
  new (mesh: unknown): Solid;
}

interface CrossSectionCtor {
  new (contours: number[][][]): Cross;
  circle(r: number, quality?: number): Cross;
}

interface RawModule {
  Manifold: ManifoldCtor;
  CrossSection: CrossSectionCtor;
  Mesh: {
    new (options: {
      numProp: number;
      vertProperties: Float32Array;
      triVerts: Uint32Array;
      mergeFromVert?: Uint32Array;
      mergeToVert?: Uint32Array;
      runIndex?: Uint32Array;
      runOriginalID?: Uint32Array;
      runTransform?: Float32Array;
      runFlags?: Uint8Array;
    }): unknown;
  };
  setup: () => void;
}

let rawPromise: Promise<RawModule> | null = null;

/** WASM module tunggal per proses (in-process kernel; tanpa spawn). */
export function getRawModule(): Promise<RawModule> {
  rawPromise ??= (manifold3dPkg as unknown as { default: () => Promise<RawModule> })
    .default()
    .then((m) => {
      // statics (cube, cylinder, ...) baru lengkap setelah setup() —
      // perilaku teramati di manifold-3d 4.0.0.
      (m as unknown as RawModule).setup();
      return m as unknown as RawModule;
    });
  return rawPromise;
}

export interface ResolvedMat {
  color: [number, number, number];
  metal: number;
  rough: number;
  emissive: [number, number, number];
  alpha: number;
  name?: string;
  /** D217: preset asal (facts/GLB material name fallback). */
  preset?: string;
  /** D206: hanya menghasilkan bayangan (pass warna dilewati). */
  shadowOnly?: boolean;
}

export interface PartResult {
  name: string;
  line: number;
  parent?: string;
  pivot?: Vec3;
  /** posisi vertex Y-UP (float32, meter). */
  positions: Float32Array;
  /** indeks segitiga. */
  indices: Uint32Array;
  mat: ResolvedMat;
  tris: number;
  verts: number;
  volume: number;
  area: number;
  bboxMin: Vec3;
  bboxMax: Vec3;
  status: string;
  /** D190 (Batch 4A): jumlah solid terpisah dalam part ini (decompose);
   * null bila part kosong/error (metrik tidak tersedia). */
  components: number | null;
  /** D190 (Batch 4A): genus total (manifold, hanya bermakna bila watertight);
   * null bila part kosong/error. */
  genus: number | null;
  /** D221: UV TEXCOORD_0 per vertex (2 float) — planar (default)
   *  atau box/triplanar lembut per def.uvMode. Dihitung sekali di
   *  eval supaya GLB, kernel raster, dan bake sepakat sumber data. */
  uvs: Float32Array;
  /** D221: mode UV yang dipakai (dari def.uvMode, default "planar"). */
  uvMode: "planar" | "box";
  /** D222: slot tex ter-resolusi (color2 linear); undefined = tanpa tex. */
  tex?: TexSlot;
}

export interface EvalResult {
  title?: string;
  render: Required<Omit<RenderOpts, "bg" | "lights" | "camera" | "samples" | "clay" | "debugBackfaces" | "debug" | "shading" | "shadowRes" | "ao" | "fovYDeg">> & { bg: string; profile: import("./model.js").RenderProfile };
  /** D182: baris light dari source (belum diresolusi — butuh az/el kamera). */
  lights: LightDef[];
  parts: PartResult[];
  /** D196: joint graph metadata (TANPA efek geometri — rig data only). */
  joints: import("./model.js").JointDef[];
  /** D200: pose ter-resolusi (clamped ke limits; kosong = tanpa pose). */
  poses: import("./pose.js").ResolvedPose[];
  /** D219: keyframe tracks pass-through (tanpa efek geometri). */
  anims: import("./model.js").AnimDef[];
  /** D200: part dengan pose DITERAPKAN (salinan; untuk renderScene/PNG).
   *  `parts` tetap unposed — writeGlb menulis vertex unposed + node
   *  matrix pose, sehingga buffer mesh identik antar variant. Tanpa
   *  pose: renderParts === parts (referensi sama). */
  renderParts: PartResult[];
  warnings: string[];
}

export class SculptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SculptError";
  }
}

// ── arg helpers (positional slot = a, b, c, ...) ────────────────────────────
const POS_KEYS = ["a", "b", "c", "d", "e", "f"] as const;

function numArg(
  args: Record<string, ArgValue>,
  name: string,
  pos: number,
  def: number,
  opts?: { min?: number; exclusiveMin?: number; max?: number },
): number {
  const raw = args[name] ?? args[POS_KEYS[pos] ?? "z"];
  if (raw === undefined || raw === null) return def;
  if (typeof raw !== "number") throw new SculptError(`argument "${name}" must be a number`);
  if (opts?.min !== undefined && raw < opts.min) {
    throw new SculptError(`argument "${name}" must be >= ${opts.min} (got ${raw})`);
  }
  if (opts?.exclusiveMin !== undefined && raw <= opts.exclusiveMin) {
    throw new SculptError(`argument "${name}" must be > ${opts.exclusiveMin} (got ${raw})`);
  }
  if (opts?.max !== undefined && raw > opts.max) {
    throw new SculptError(`argument "${name}" must be <= ${opts.max} (got ${raw})`);
  }
  return raw;
}

function strArg(args: Record<string, ArgValue>, name: string, pos: number): string | undefined {
  const raw = args[name] ?? args[POS_KEYS[pos] ?? "z"];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") throw new SculptError(`argument "${name}" must be a name (bare word)`);
  return raw;
}

function ptsArg(args: Record<string, ArgValue>, name: string, pos: number): Pt2[] {
  const raw = args[name] ?? args[POS_KEYS[pos] ?? "z"];
  if (raw === undefined) throw new SculptError(`argument "${name}" is required (list of [x, y] points)`);
  if (!Array.isArray(raw) || raw.length === 0 || !raw.every((p) => Array.isArray(p) && p.length === 2)) {
    throw new SculptError(`argument "${name}" must be a list of [x, y] points`);
  }
  return raw as Pt2[];
}

function unknownArgs(where: string, args: Record<string, ArgValue>, allowed: string[]): void {
  for (const key of Object.keys(args)) {
    if (POS_KEYS.includes(key as (typeof POS_KEYS)[number])) continue;
    if (!allowed.includes(key)) {
      throw new SculptError(`${where}: unknown argument "${key}" (available: ${allowed.join(", ")})`);
    }
  }
}

// ── signature table (validasi nama arg → error English utk self-correct) ────
const PRIM_SIGS: Record<string, { names: string[]; posMax: number; where: string }> = {
  box: { names: ["w", "h", "d"], posMax: 3, where: "box(w, h, d)" },
  cyl: { names: ["r", "h", "r2", "seg"], posMax: 4, where: "cyl(r, h, r2, seg)" },
  sphere: { names: ["r", "seg"], posMax: 2, where: "sphere(r, seg)" },
  torus: { names: ["R", "r", "seg", "tseg"], posMax: 4, where: "torus(R, r, seg, tseg)" },
  revolve: { names: ["pts", "deg", "seg"], posMax: 3, where: "revolve(pts, deg, seg)" },
  extrude: { names: ["pts", "h", "twist"], posMax: 3, where: "extrude(pts, h, twist)" },
  roundedBox: { names: ["w", "h", "d", "r", "seg"], posMax: 5, where: "roundedBox(w, h, d, r, seg)" },
  lathe: { names: ["pts", "deg", "seg"], posMax: 3, where: "lathe(pts, deg, seg)" },
  tube: { names: ["pts", "r", "seg", "cap"], posMax: 4, where: "tube(pts, r, seg, cap)" },
  sheet: { names: ["w", "d", "t", "nx", "nz", "amp", "freq", "seed"], posMax: 3, where: "sheet(w, d, t, nx=, nz=, amp=, freq=, seed=)" },
};

const OP_SIGS: Record<string, { names: string[]; posMax: number; where: string }> = {
  move: { names: ["x", "y", "z"], posMax: 3, where: ".move(x, y, z)" },
  rot: { names: ["x", "y", "z"], posMax: 3, where: ".rot(x, y, z) degrees" },
  scale: { names: ["s", "x", "y", "z"], posMax: 4, where: ".scale(s) or .scale(x, y, z)" },
  mirror: { names: ["x", "y", "z"], posMax: 3, where: ".mirror(x=1 | y=1 | z=1)" },
  on: { names: ["ref", "face", "gap", "dx", "dz"], posMax: 2, where: ".on(part, face, gap, dx, dz)" },
  repeat: { names: ["n", "r", "a0", "dx", "dy", "dz"], posMax: 6, where: ".repeat(n, r, a0) radial / .repeat(n, dx, dy, dz) linear" },
};

function checkPositional(where: string, args: Record<string, ArgValue>, posMax: number): void {
  let count = 0;
  for (const k of POS_KEYS) if (args[k] !== undefined) count++;
  if (count > posMax) throw new SculptError(`${where}: too many positional arguments (max ${posMax})`);
}

// ── primitif (Y-UP, bottom-anchored) ───────────────────────────────────────
function buildPrim(raw: RawModule, term: Extract<TermNode["head"], { kind: "prim" }>): Solid {
  const { Manifold, CrossSection } = raw;
  const args = term.args;
  const sig = PRIM_SIGS[term.prim];
  if (!sig) throw new SculptError(`unknown primitive "${term.prim}"`);
  unknownArgs(sig.where, args, sig.names);
  checkPositional(sig.where, args, sig.posMax);
  const toYUp = (m: Solid): Solid => m.rotate([-90, 0, 0]);
  switch (term.prim) {
    case "box": {
      const w = numArg(args, "w", 0, 1, { exclusiveMin: 0 });
      const h = numArg(args, "h", 1, 1, { exclusiveMin: 0 });
      const d = numArg(args, "d", 2, 1, { exclusiveMin: 0 });
      // manifold Z-UP: [w, d(→z kita), h(→y kita)] centered → y 0..h.
      return toYUp(Manifold.cube([w, d, h], true).translate([0, 0, h / 2]));
    }
    case "cyl": {
      const r = numArg(args, "r", 0, 0.5, { exclusiveMin: 0 });
      const h = numArg(args, "h", 1, 1, { exclusiveMin: 0 });
      const r2 = numArg(args, "r2", 2, r, { exclusiveMin: 0 });
      const seg = numArg(args, "seg", 3, 32, { min: 3, max: 256 });
      return toYUp(Manifold.cylinder(h, r, r2, seg));
    }
    case "sphere": {
      const r = numArg(args, "r", 0, 0.5, { exclusiveMin: 0 });
      const seg = numArg(args, "seg", 1, 32, { min: 4, max: 256 });
      return Manifold.sphere(r, seg).translate([0, r, 0]);
    }
    case "torus": {
      const R = numArg(args, "R", 0, 0.5, { exclusiveMin: 0 });
      const r = numArg(args, "r", 1, 0.1, { exclusiveMin: 0 });
      if (r >= R) throw new SculptError(`torus: tube radius r=${r} must be smaller than ring radius R=${R}`);
      const seg = numArg(args, "seg", 2, 48, { min: 3, max: 256 });
      const tseg = numArg(args, "tseg", 3, 16, { min: 3, max: 128 });
      const prof = CrossSection.circle(r, tseg).translate([R, r]);
      // D190 (Batch 4): manifold-4 revolve(polygons, quality, revolveDegrees)
      // — quality (arg 2) = jumlah segmen; derajat menyapu = arg 3. Panggilan
      // lama (prof, 360, seg) menukar dua argumen → torus tersapu `seg`
      // derajat saja (bukan 360). Fix: quality=seg, sweep=360 (torus penuh,
      // genus 1).
      return toYUp(Manifold.revolve(prof, seg, 360));
    }
    case "lathe": // D216: alias revolve — pot/kap lampu (nama familiar panduan skill)
    case "revolve": {
      const pts = ptsArg(args, "pts", 0);
      const deg = numArg(args, "deg", 1, 360, { exclusiveMin: 0, max: 360 });
      const seg = numArg(args, "seg", 2, 48, { min: 3, max: 256 });
      for (const [x] of pts) {
        if (x < 0) throw new SculptError("revolve: profile points must have x >= 0 (profile revolves around the y axis)");
      }
      const cs = new CrossSection([pts.map((p) => [p[0], p[1]])]);
      // D190 (Batch 4): idem torus — arg 2 = quality (segmen), arg 3 = derajat
      // sweep; panggilan lama (cs, deg, seg) menukar → revolve pts deg=48
      // tersapu hanya `seg` derajat. Fix: quality=seg, sweep=deg sesuai kontrak DSL.
      return toYUp(Manifold.revolve(cs, seg, deg));
    }
    case "extrude": {
      const pts = ptsArg(args, "pts", 0);
      const h = numArg(args, "h", 1, 0.5, { exclusiveMin: 0 });
      const twist = numArg(args, "twist", 2, 0);
      // footprint (x, z) kita → CrossSection (x, -z) manifold; jaga winding
      // CCW deterministik agar hasil tidak bergantung urutan input.
      let mapped: Pt2[] = pts.map((p) => [p[0], -p[1]]);
      let area = 0;
      for (let i = 0; i < mapped.length; i++) {
        const a = mapped[i] as Pt2;
        const b = mapped[(i + 1) % mapped.length] as Pt2;
        area += a[0] * b[1] - b[0] * a[1];
      }
      if (area < 0) mapped = mapped.slice().reverse();
      const cs = new CrossSection([mapped.map((p) => [p[0], p[1]])]);
      return toYUp(Manifold.extrude(cs, h, 0, twist));
    }
    case "roundedBox": {
      // D216: hull dari 8 bola sudut (radius r, inset r) — kotak dengan
      // tepi silindris + sudut bola, "roundedBox" klasik: bantal, kasur,
      // badan furnitur (panduan Tier 2, anti tumpukan box+box).
      // "d" (depth) berbagi huruf dengan slot positional ke-4 (r):
      // jika depth datang dari positional (key c terisi), key d berarti
      // r positional — pindahkan agar numArg tidak salah baca.
      const aa = { ...args };
      if (aa.c !== undefined && aa.d !== undefined) {
        if (aa.r === undefined) aa.r = aa.d;
        delete aa.d;
      }
      const w = numArg(aa, "w", 0, 1, { exclusiveMin: 0 });
      const h = numArg(aa, "h", 1, 1, { exclusiveMin: 0 });
      const d = numArg(aa, "d", 2, 1, { exclusiveMin: 0 });
      const minDim = Math.min(w, h, d);
      const r = numArg(aa, "r", 3, Math.min(0.05, minDim / 4), { min: 0, max: minDim / 2 });
      const seg = numArg(aa, "seg", 4, 24, { min: 4, max: 128 });
      if (r <= 1e-9) {
        return toYUp(Manifold.cube([w, d, h], true).translate([0, 0, h / 2]));
      }
      const sph = Manifold.sphere(r, seg);
      const corners: Solid[] = [];
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          for (const sz of [-1, 1]) {
            corners.push(
              sph.translate([
                (sx * (w - 2 * r)) / 2,
                (sy * (d - 2 * r)) / 2,
                (sz * (h - 2 * r)) / 2,
              ]),
            );
          }
        }
      }
      return toYUp(Manifold.hull(corners).translate([0, 0, h / 2]));
    }
    case "tube": {
      // D216: tabung di sepanjang path 2D pada bidang XY (x horizontal,
      // y tinggi; z = 0) — gorden, kabel, lipatan. Sambungan bola menutup
      // sudut belok (cap=round default; flat tanpa bola). Orientasi
      // lanjutan via .rot()/.move().
      const pts = ptsArg(args, "pts", 0);
      const r = numArg(args, "r", 1, 0.05, { exclusiveMin: 0 });
      const seg = numArg(args, "seg", 2, 12, { min: 3, max: 128 });
      const cap = strArg(args, "cap", 3);
      if (cap !== undefined && cap !== "round" && cap !== "flat") {
        throw new SculptError(`tube: cap must be "round" or "flat" (got "${cap}")`);
      }
      if (pts.length < 2) {
        throw new SculptError("tube: needs at least 2 path points, e.g. tube([[0, 0], [0.5, 1]], r=0.05)");
      }
      const parts: Solid[] = [];
      for (let i = 0; i + 1 < pts.length; i++) {
        const p1 = pts[i] as Pt2;
        const p2 = pts[i + 1] as Pt2;
        const dx = p2[0] - p1[0];
        const dz = p2[1] - p1[1];
        const len = Math.sqrt(dx * dx + dz * dz);
        if (len < 1e-9) continue;
        const yaw = (datan2(dx, dz) * 180) / Math.PI;
        parts.push(Manifold.cylinder(len, r, r, seg).rotate([0, yaw, 0]).translate([p1[0], 0, p1[1]]));
      }
      if (cap !== "flat") {
        for (const p of pts) parts.push(Manifold.sphere(r, seg).translate([p[0], 0, p[1]]));
      }
      if (parts.length === 0) {
        throw new SculptError("tube: path points are duplicated (zero-length segments)");
      }
      return toYUp(Manifold.union(parts));
    }
    case "sheet": {
      // D216: kain/lipatan procedural ("procedural vertex wave", panduan
      // Tier 2/3 default — bukan solver fisika): grid tipis nx x nz
      // dengan medan gelombang deterministik (dsin/dcos dmath). Kedua
      // permukaan tergeser bersama → tebal kolom konstan: volume tetap
      // w·d·t PERSIS (properti diuji). Amp > 0 → min-y bisa < 0: letakkan
      // dengan .move() (tidak bottom-anchored).
      const w = numArg(args, "w", 0, 1, { exclusiveMin: 0 });
      const d = numArg(args, "d", 1, 1, { exclusiveMin: 0 });
      const t = numArg(args, "t", 2, 0.02, { exclusiveMin: 0 });
      const nx = Math.round(numArg(args, "nx", 3, 16, { min: 1, max: 128 }));
      const nz = Math.round(numArg(args, "nz", 4, 16, { min: 1, max: 128 }));
      const amp = numArg(args, "amp", 5, 0, { min: 0, max: 0.5 * Math.min(w, d) });
      const freq = numArg(args, "freq", 6, 3, { min: 0.1, max: 24 });
      const seed = numArg(args, "seed", 7, 0);
      const wave = (x: number, z: number): number => {
        const u = x / w;
        const v = z / d;
        return (
          amp *
          dsin(u * freq * 2 * Math.PI + seed) *
          dcos(v * freq * 0.63 * 2 * Math.PI + seed * 0.7)
        );
      };
      const pos: number[] = [];
      const tri: number[] = [];
      const cols = nx + 1;
      const rows = nz + 1;
      const topIdx = (i: number, j: number): number => i * cols + j;
      const botIdx = (i: number, j: number): number => cols * rows + i * cols + j;
      for (let i = 0; i < rows; i++) {
        const z = -d / 2 + (i / nz) * d;
        for (let j = 0; j < cols; j++) {
          const x = -w / 2 + (j / nx) * w;
          pos.push(x, wave(x, z) + t, z);
        }
      }
      for (let i = 0; i < rows; i++) {
        const z = -d / 2 + (i / nz) * d;
        for (let j = 0; j < cols; j++) {
          const x = -w / 2 + (j / nx) * w;
          pos.push(x, wave(x, z), z);
        }
      }
      for (let i = 0; i < nz; i++) {
        for (let j = 0; j < nx; j++) {
          const a = topIdx(i, j);
          const b = topIdx(i, j + 1);
          const c = topIdx(i + 1, j + 1);
          const e = topIdx(i + 1, j);
          tri.push(a, c, b, a, e, c);
          const a2 = botIdx(i, j);
          const b2 = botIdx(i, j + 1);
          const c2 = botIdx(i + 1, j + 1);
          const e2 = botIdx(i + 1, j);
          tri.push(a2, b2, c2, a2, c2, e2);
        }
      }
      for (let i = 0; i < nz; i++) {
        tri.push(topIdx(i, nx), botIdx(i + 1, nx), botIdx(i, nx));
        tri.push(topIdx(i, nx), topIdx(i + 1, nx), botIdx(i + 1, nx));
      }
      for (let i = 0; i < nz; i++) {
        tri.push(topIdx(i, 0), botIdx(i, 0), botIdx(i + 1, 0));
        tri.push(topIdx(i, 0), botIdx(i + 1, 0), topIdx(i + 1, 0));
      }
      for (let j = 0; j < nx; j++) {
        tri.push(topIdx(nz, j), botIdx(nz, j), botIdx(nz, j + 1));
        tri.push(topIdx(nz, j), botIdx(nz, j + 1), topIdx(nz, j + 1));
      }
      for (let j = 0; j < nx; j++) {
        tri.push(topIdx(0, j), botIdx(0, j + 1), botIdx(0, j));
        tri.push(topIdx(0, j), topIdx(0, j + 1), botIdx(0, j + 1));
      }
      const mesh = new raw.Mesh({
        numProp: 3,
        vertProperties: new Float32Array(pos),
        triVerts: new Uint32Array(tri),
      });
      return new Manifold(mesh);
    }
    default:
      throw new SculptError(`unknown primitive "${term.prim}"`);
  }
}

interface Box3 {
  min: Vec3;
  max: Vec3;
}

function bboxOf(s: Solid): Box3 {
  const b = s.boundingBox();
  const min = b.min as [number, number, number];
  const max = b.max as [number, number, number];
  return { min, max };
}

const FACES = ["top", "bottom", "left", "right", "front", "back"] as const;
type Face = (typeof FACES)[number];

function center(a: number, b: number): number {
  return (a + b) / 2;
}

// ── term evaluation ────────────────────────────────────────────────────────
function evalTerm(
  raw: RawModule,
  term: TermNode,
  built: Map<string, Solid>,
  partLine: number,
): Solid {
  let solid: Solid;
  if (term.head.kind === "prim") {
    solid = buildPrim(raw, term.head);
  } else {
    const ref = built.get(term.head.name);
    if (!ref) {
      throw new SculptError(`line ${term.head.line}: part "${term.head.name}" is not evaluated yet (parts run top to bottom)`);
    }
    solid = ref;
  }
  for (const op of term.ops) {
    solid = applyOp(raw, solid, op, built, partLine);
  }
  return solid;
}

function applyOp(raw: RawModule, solid: Solid, op: OpNode, built: Map<string, Solid>, partLine: number): Solid {
  const sig = OP_SIGS[op.op];
  if (!sig) throw new SculptError(`line ${op.line}: unknown operation ".${op.op}"`);
  unknownArgs(sig.where, op.args, sig.names);
  checkPositional(sig.where, op.args, sig.posMax);
  const args = op.args;
  switch (op.op) {
    case "move": {
      const x = numArg(args, "x", 0, 0);
      const y = numArg(args, "y", 1, 0);
      const z = numArg(args, "z", 2, 0);
      return solid.translate([x, y, z]);
    }
    case "rot": {
      const x = numArg(args, "x", 0, 0);
      const y = numArg(args, "y", 1, 0);
      const z = numArg(args, "z", 2, 0);
      return solid.rotate([x, y, z]);
    }
    case "scale": {
      const u = numArg(args, "s", 0, 1, { exclusiveMin: 0 });
      const x = numArg(args, "x", 1, u, { exclusiveMin: 0 });
      const y = numArg(args, "y", 2, u, { exclusiveMin: 0 });
      const z = numArg(args, "z", 3, u, { exclusiveMin: 0 });
      return solid.scale([x, y, z]);
    }
    case "mirror": {
      const x = numArg(args, "x", 0, 0);
      const y = numArg(args, "y", 1, 0);
      const z = numArg(args, "z", 2, 0);
      if (x + y + z === 0) throw new SculptError(`line ${op.line}: mirror needs exactly one axis, e.g. .mirror(x=1)`);
      const nx = x !== 0 ? Math.sign(x) : 0;
      const ny = y !== 0 ? Math.sign(y) : 0;
      const nz = z !== 0 ? Math.sign(z) : 0;
      return solid.mirror([nx, ny, nz]);
    }
    case "on": {
      const refName = strArg(args, "ref", 0);
      const faceStr = strArg(args, "face", 1) ?? "top";
      if (!refName) throw new SculptError(`line ${op.line}: on() needs a part reference, e.g. .on(body, top)`);
      const ref = built.get(refName);
      if (!ref) throw new SculptError(`line ${op.line}: part "${refName}" is not evaluated yet (parts run top to bottom)`);
      if (!(FACES as readonly string[]).includes(faceStr)) {
        throw new SculptError(`line ${op.line}: on() face must be one of ${FACES.join(", ")} (got "${faceStr}")`);
      }
      const face = faceStr as Face;
      const gap = numArg(args, "gap", 2, 0);
      const dx = numArg(args, "dx", 3, 0);
      const dz = numArg(args, "dz", 4, 0);
      const t = bboxOf(solid);
      const R = bboxOf(ref);
      let mv: Vec3 = [0, 0, 0];
      switch (face) {
        case "top":
          mv = [center(R.min[0], R.max[0]) - center(t.min[0], t.max[0]) + dx, R.max[1] - t.min[1] + gap, center(R.min[2], R.max[2]) - center(t.min[2], t.max[2]) + dz];
          break;
        case "bottom":
          mv = [center(R.min[0], R.max[0]) - center(t.min[0], t.max[0]) + dx, R.min[1] - t.max[1] - gap, center(R.min[2], R.max[2]) - center(t.min[2], t.max[2]) + dz];
          break;
        case "left":
          mv = [R.min[0] - t.max[0] - gap, center(R.min[1], R.max[1]) - center(t.min[1], t.max[1]), center(R.min[2], R.max[2]) - center(t.min[2], t.max[2]) + dz];
          break;
        case "right":
          mv = [R.max[0] - t.min[0] + gap, center(R.min[1], R.max[1]) - center(t.min[1], t.max[1]), center(R.min[2], R.max[2]) - center(t.min[2], t.max[2]) + dz];
          break;
        case "front":
          mv = [center(R.min[0], R.max[0]) - center(t.min[0], t.max[0]) + dx, center(R.min[1], R.max[1]) - center(t.min[1], t.max[1]), R.min[2] - t.max[2] - gap];
          break;
        case "back":
          mv = [center(R.min[0], R.max[0]) - center(t.min[0], t.max[0]) + dx, center(R.min[1], R.max[1]) - center(t.min[1], t.max[1]), R.max[2] - t.min[2] + gap];
          break;
      }
      return solid.translate(mv);
    }
    case "repeat": {
      const n = numArg(args, "n", 0, 2, { min: 1, max: 256 });
      const r = numArg(args, "r", 1, 0, { min: 0 });
      const a0 = numArg(args, "a0", 2, 0);
      const dx = numArg(args, "dx", 3, 0);
      const dy = numArg(args, "dy", 4, 0);
      const dz = numArg(args, "dz", 5, 0);
      if (r > 0) {
        if (n < 2) throw new SculptError(`line ${op.line}: radial repeat needs n >= 2`);
        const copies: Solid[] = [];
        for (let i = 0; i < n; i++) {
          const a = ((a0 + (i * 360) / n) * Math.PI) / 180;
          copies.push(solid.translate([r * Math.cos(a), 0, r * Math.sin(a)]));
        }
        return raw.Manifold.union(copies);
      }
      if (dx === 0 && dy === 0 && dz === 0) {
        throw new SculptError(`line ${op.line}: linear repeat needs a step (dx, dy, or dz) or a radius r`);
      }
      if (n < 2) throw new SculptError(`line ${op.line}: repeat needs n >= 2`);
      const copies: Solid[] = [];
      for (let i = 0; i < n; i++) {
        copies.push(solid.translate([dx * i, dy * i, dz * i]));
      }
      return raw.Manifold.union(copies);
    }
    default:
      throw new SculptError(`line ${op.line}: unknown operation ".${op.op}"`);
  }
}

function evalExpr(raw: RawModule, expr: ExprNode, built: Map<string, Solid>, partLine: number): Solid {
  let acc = evalTerm(raw, expr.first, built, partLine);
  for (const { op, term } of expr.rest) {
    const rhs = evalTerm(raw, term, built, partLine);
    acc = op === "+" ? acc.add(rhs) : op === "-" ? acc.subtract(rhs) : acc.intersect(rhs);
  }
  return acc;
}

// ---- D197 (TIER 2 item 3): chamfer terbatas via wedge boolean ----

/** Op yang menjaga box/cyl tetap axis-aligned (rot/repeat = tidak). */
const BEVEL_SAFE_OPS = new Set(["move", "scale", "mirror", "on"]);

/** Bangun wedge prisma berpenampang wajik (square diputar 45°) di pusat
 *  `center`, panjang sepanjang `axis`. Semua transform deterministik. */
function wedgeSolid(raw: RawModule, axis: "x" | "y" | "z", cross: number, len: number, center: Vec3): Solid {
  // cube manifold [x, z(our), y(our)] centered (pemetaan sama dengan case "box").
  const dims: [number, number, number] =
    axis === "x" ? [len, cross, cross] : axis === "y" ? [cross, len, cross] : [cross, cross, len];
  const m = raw.Manifold.cube([dims[0], dims[2], dims[1]], true).rotate([-90, 0, 0]);
  const rot: Vec3 = axis === "x" ? [45, 0, 0] : axis === "y" ? [0, 45, 0] : [0, 0, 45];
  return m.rotate(rot).translate(center);
}

/** Chamfer 45° SEMUA 12 tepi box axis-aligned: subtract 12 wedge prisma.
 *  Wedge per tepi: penampang wajik sisi 2*sqrt(2)*w dipusatkan di
 *  (corner + w/2 ke arah eksterior); face wajik yang menghadap solid
 *  jatuh TEPAT di bidang chamfer 45° (offset w dari tepi). */
function bevelBox(raw: RawModule, solid: Solid, w: number): Solid {
  const box = bboxOf(solid);
  const W = box.max[0] - box.min[0];
  const H = box.max[1] - box.min[1];
  const D = box.max[2] - box.min[2];
  const cx = (box.min[0] + box.max[0]) / 2;
  const cy = (box.min[1] + box.max[1]) / 2;
  const cz = (box.min[2] + box.max[2]) / 2;
  const s = 2 * Math.SQRT2 * w;
  const sg = (edge: number, mid: number): number => (edge > mid ? 1 : -1);
  let out = solid;
  // 4 tepi vertikal (sepanjang y): wedge rot-Y.
  for (const X0 of [box.min[0], box.max[0]]) {
    for (const Z0 of [box.min[2], box.max[2]]) {
      out = out.subtract(
        wedgeSolid(raw, "y", s, H + 2 * w, [X0 + sg(X0, cx) * (w / 2), cy, Z0 + sg(Z0, cz) * (w / 2)]),
      );
    }
  }
  // 8 tepi horizontal: 4 sepanjang x (rot-X), 4 sepanjang z (rot-Z).
  for (const Y0 of [box.min[1], box.max[1]]) {
    for (const Z0 of [box.min[2], box.max[2]]) {
      out = out.subtract(
        wedgeSolid(raw, "x", s, W + 2 * w, [cx, Y0 + sg(Y0, cy) * (w / 2), Z0 + sg(Z0, cz) * (w / 2)]),
      );
    }
    for (const X0 of [box.min[0], box.max[0]]) {
      out = out.subtract(
        wedgeSolid(raw, "z", s, D + 2 * w, [X0 + sg(X0, cx) * (w / 2), Y0 + sg(Y0, cy) * (w / 2), cz]),
      );
    }
  }
  return out;
}

/** Chamfer 45° kedua rim silinder (atas & bawah): subtract 2 cincin
 *  revolve segitiga (kaki w di rim). Tepi sisi silinder (garis
 *  vertikal pada poligon) TIDAK diberi chamfer (honest limitation). */
function bevelCyl(raw: RawModule, solid: Solid, w: number): Solid {
  const box = bboxOf(solid);
  const R = (box.max[0] - box.min[0]) / 2;
  const cx = (box.min[0] + box.max[0]) / 2;
  const cz = (box.min[2] + box.max[2]) / 2;
  const yMin = box.min[1];
  const yMax = box.max[1];
  const ring = (tri: number[][]): Solid =>
    raw.Manifold.revolve(new raw.CrossSection([tri]), 48, 360).rotate([-90, 0, 0]).translate([cx, 0, cz]);
  // Trap ea: winding segitiga WAJIB CCW - urutan CW membuat CrossSection
  // kosong/terbalik dan subtract menjadi NO-OP SENYAP (probe: rim atas
  // tak terpotong, volume hanya turun separuh teori, tanpa error).
  const top = ring([
    [R - w, yMax],
    [R, yMax - w],
    [R, yMax],
  ]);
  const bottom = ring([
    [R - w, yMin],
    [R, yMin],
    [R, yMin + w],
  ]);
  return solid.subtract(top).subtract(bottom);
}

/** Terapkan bevel part (jika dideklarasikan). Return solid (mungkin
 *  berubah) + warning jujur bila TIDAK diterapkan (eligibilitas:
 *  box/cyl axis-aligned hasil term tunggal tanpa rot/repeat). */
function applyBevel(
  raw: RawModule,
  solid: Solid,
  expr: ExprNode,
  bevel: { w: number; line: number },
  partName: string,
): { solid: Solid; warning?: string } {
  const where = `part "${partName}" bevel (line ${bevel.line})`;
  if (expr.rest.length > 0) {
    return { solid, warning: `${where}: skipped - bevel supports a single box or cylinder term, not boolean composites` };
  }
  const term = expr.first;
  if (term.head.kind !== "prim" || (term.head.prim !== "box" && term.head.prim !== "cyl")) {
    return { solid, warning: `${where}: skipped - bevel supports box and cylinder primitives only (got ${term.head.kind === "prim" ? term.head.prim : "a part reference"})` };
  }
  for (const op of term.ops) {
    if (!BEVEL_SAFE_OPS.has(op.op)) {
      return { solid, warning: `${where}: skipped - the term uses .${op.op}(), which breaks axis alignment; only move, scale, mirror, and on keep a bevelable shape` };
  }
  }
  const box = bboxOf(solid);
  const W = box.max[0] - box.min[0];
  const H = box.max[1] - box.min[1];
  const D = box.max[2] - box.min[2];
  const w = bevel.w;
  if (term.head.prim === "cyl") {
    const circular = Math.abs(W - D) <= 0.02 * Math.max(W, D);
    if (!circular) {
      return { solid, warning: `${where}: skipped - the cylinder cross-section is not circular (W=${W.toFixed(3)} vs D=${D.toFixed(3)}, anisotropic scale?); bevel needs an axis-aligned round cylinder` };
    }
    const R = W / 2;
    if (w >= Math.min(R, H / 2)) {
      return { solid, warning: `${where}: skipped - width ${w} is too large for radius ${R.toFixed(3)} and height ${H.toFixed(3)}; keep it under half the smallest dimension` };
    }
    return { solid: bevelCyl(raw, solid, w) };
  }
  if (w >= Math.min(W, H, D) / 2) {
    return { solid, warning: `${where}: skipped - width ${w} is too large for a ${W.toFixed(3)}x${H.toFixed(3)}x${D.toFixed(3)} box; keep it under half the smallest dimension` };
  }
  return { solid: bevelBox(raw, solid, w) };
}

// ---- D218: smin-style organic blend (seam-weighted Laplacian) ----

/** Jarak terdekat kuadrat titik-segitiga (Ericson, Real-Time Collision
 *  Detection — closest point on triangle; deterministik, tanpa sqrt). */
function pointTriDist2(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = px - bx;
  const bpy = py - by;
  const bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const t = d1 / (d1 - d3);
    const qx = ax + t * abx - px;
    const qy = ay + t * aby - py;
    const qz = az + t * abz - pz;
    return qx * qx + qy * qy + qz * qz;
  }
  const cpx = px - cx;
  const cpy = py - cy;
  const cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const t = d2 / (d2 - d6);
    const qx = ax + t * acx - px;
    const qy = ay + t * acy - py;
    const qz = az + t * acz - pz;
    return qx * qx + qy * qy + qz * qz;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const t = (d4 - d3) / (d4 - d3 + (d5 - d6));
    const qx = bx + (cx - bx) * t - px;
    const qy = by + (cy - by) * t - py;
    const qz = bz + (cz - bz) * t - pz;
    return qx * qx + qy * qy + qz * qz;
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const wv = vc * denom;
  const qx = ax + abx * v + acx * wv - px;
  const qy = ay + aby * v + acy * wv - py;
  const qz = az + abz * v + acz * wv - pz;
  return qx * qx + qy * qy + qz * qz;
}

/** Semua term ekspresi sebagai solid terpisah (operand seam). */
function exprOperands(
  raw: RawModule,
  expr: ExprNode,
  built: Map<string, Solid>,
  partLine: number,
): Solid[] {
  const out: Solid[] = [evalTerm(raw, expr.first, built, partLine)];
  for (const { term } of expr.rest) out.push(evalTerm(raw, term, built, partLine));
  return out;
}

/** Terapkan blend: bobot seam dari jarak dua-terkecil ke permukaan
 *  operand (vertex sambungan ≈ 0 ke dua-duanya), lalu 2 pass Jacobi
 *  Laplacian simultan (deterministik). Round-trip Mesh manifold. */
function applyBlend(
  raw: RawModule,
  solid: Solid,
  operands: Solid[],
  blend: { r: number; line: number },
  partName: string,
): { solid: Solid; warning?: string } {
  const where = `part "${partName}" blend (line ${blend.line})`;
  if (operands.length < 2) {
    return {
      solid,
      warning: `${where}: skipped - blend smooths boolean seams and needs an expression with 2+ terms`,
    };
  }
  const r = blend.r;
  try {
    const mesh = solid.getMesh();
    const numProp = mesh.numProp ?? 3;
    const verts = new Float32Array(mesh.vertProperties);
    const n = Math.floor(verts.length / numProp);
    if (n === 0) return { solid };
    const ops = operands.map((o) => {
      const om = o.getMesh();
      const np = om.numProp ?? 3;
      const tri = om.triVerts as Uint32Array;
      const pos = om.vertProperties as Float32Array;
      const boxes = new Float32Array((tri.length / 3) * 6);
      for (let t = 0; t + 2 < tri.length; t += 3) {
        const ia = tri[t]! * np;
        const ib = tri[t + 1]! * np;
        const ic = tri[t + 2]! * np;
        const b = (t / 3) * 6;
        boxes[b] = Math.min(pos[ia]!, pos[ib]!, pos[ic]!);
        boxes[b + 1] = Math.min(pos[ia + 1]!, pos[ib + 1]!, pos[ic + 1]!);
        boxes[b + 2] = Math.min(pos[ia + 2]!, pos[ib + 2]!, pos[ic + 2]!);
        boxes[b + 3] = Math.max(pos[ia]!, pos[ib]!, pos[ic]!);
        boxes[b + 4] = Math.max(pos[ia + 1]!, pos[ib + 1]!, pos[ic + 1]!);
        boxes[b + 5] = Math.max(pos[ia + 2]!, pos[ib + 2]!, pos[ic + 2]!);
      }
      return { pos, np, tri, boxes, bbox: bboxOf(o) };
    });
    const r2 = r * r;
    const w = new Float32Array(n);
    for (let v = 0; v < n; v++) {
      const px = verts[v * numProp] ?? 0;
      const py = verts[v * numProp + 1] ?? 0;
      const pz = verts[v * numProp + 2] ?? 0;
      let d1 = Infinity;
      let d2 = Infinity;
      for (const op of ops) {
        const b = op.bbox;
        const dx = Math.max(b.min[0] - px, 0, px - b.max[0]);
        const dy = Math.max(b.min[1] - py, 0, py - b.max[1]);
        const dz = Math.max(b.min[2] - pz, 0, pz - b.max[2]);
        if (dx * dx + dy * dy + dz * dz > d2) continue;
        let best2 = Infinity;
        let thr = Math.sqrt(d2);
        const { pos, np, tri, boxes } = op;
        for (let t = 0, tb = 0; t + 2 < tri.length; t += 3, tb += 6) {
          if (
            px < boxes[tb]! - thr ||
            px > boxes[tb + 3]! + thr ||
            py < boxes[tb + 1]! - thr ||
            py > boxes[tb + 4]! + thr ||
            pz < boxes[tb + 2]! - thr ||
            pz > boxes[tb + 5]! + thr
          ) {
            continue;
          }
          const ia = tri[t]! * np;
          const ib = tri[t + 1]! * np;
          const ic = tri[t + 2]! * np;
          const d = pointTriDist2(
            px, py, pz,
            pos[ia]!, pos[ia + 1]!, pos[ia + 2]!,
            pos[ib]!, pos[ib + 1]!, pos[ib + 2]!,
            pos[ic]!, pos[ic + 1]!, pos[ic + 2]!,
          );
          if (d < best2) {
            best2 = d;
            thr = Math.sqrt(Math.min(best2, d2));
          }
          if (best2 <= 0) break;
        }
        if (best2 < d1) {
          d2 = d1;
          d1 = best2;
        } else if (best2 < d2) {
          d2 = best2;
        }
      }
      if (d2 <= r2) {
        let t = 1 - Math.sqrt(d2) / r;
        t = t * t * (3 - 2 * t); // smoothstep falloff
        w[v] = t;
      }
    }
    // adjacency tetangga (urutan tri = deterministik)
    const tri = mesh.triVerts as Uint32Array;
    const adj: number[][] = Array.from({ length: n }, () => []);
    for (let t = 0; t + 2 < tri.length; t += 3) {
      const a = tri[t]!;
      const b = tri[t + 1]!;
      const c = tri[t + 2]!;
      adj[a]!.push(b, c);
      adj[b]!.push(a, c);
      adj[c]!.push(a, b);
    }
    // 2 pass Jacobi simultan
    for (let iter = 0; iter < 2; iter++) {
      const delta = new Float32Array(n * 3);
      for (let v = 0; v < n; v++) {
        if ((w[v] ?? 0) <= 0) continue;
        const nb = adj[v]!;
        if (nb.length === 0) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        for (const u of nb) {
          sx += verts[u * numProp] ?? 0;
          sy += verts[u * numProp + 1] ?? 0;
          sz += verts[u * numProp + 2] ?? 0;
        }
        delta[v * 3] = sx / nb.length - (verts[v * numProp] ?? 0);
        delta[v * 3 + 1] = sy / nb.length - (verts[v * numProp + 1] ?? 0);
        delta[v * 3 + 2] = sz / nb.length - (verts[v * numProp + 2] ?? 0);
      }
      for (let v = 0; v < n; v++) {
        if ((w[v] ?? 0) <= 0) continue;
        const bx = verts[v * numProp] ?? 0;
        const by = verts[v * numProp + 1] ?? 0;
        const bz = verts[v * numProp + 2] ?? 0;
        verts[v * numProp] = bx + w[v]! * (delta[v * 3] ?? 0);
        verts[v * numProp + 1] = by + w[v]! * (delta[v * 3 + 1] ?? 0);
        verts[v * numProp + 2] = bz + w[v]! * (delta[v * 3 + 2] ?? 0);
      }
    }
    const outMesh = new raw.Mesh({
      numProp,
      vertProperties: verts,
      triVerts: tri,
      mergeFromVert: mesh.mergeFromVert,
      mergeToVert: mesh.mergeToVert,
      runIndex: mesh.runIndex,
      runOriginalID: mesh.runOriginalID,
      runTransform: mesh.runTransform,
      runFlags: mesh.runFlags,
    });
    return { solid: new raw.Manifold(outMesh) };
  } catch (err) {
    return {
      solid,
      warning: `${where}: skipped - blending produced an invalid mesh (${err instanceof Error ? err.message : String(err)})`,
    };
  }
}

function resolveMat(mat: MatAttr | undefined, partName: string): ResolvedMat {
  // D217: preset bahan — nilai eksplisit menang atas preset.
  const preset = mat?.preset ? MATERIAL_PRESETS[mat.preset] : undefined;
  const base = parseHexColor(mat?.color ?? preset?.color ?? "#cccccc");
  if ("error" in base) throw new SculptError(`part "${partName}": ${base.error}`);
  const emis = parseHexColor(mat?.emissive ?? "#000000");
  if ("error" in emis) throw new SculptError(`part "${partName}": ${emis.error}`);
  const metal = mat?.metal ?? preset?.metal ?? 0;
  const rough = mat?.rough ?? preset?.rough ?? 0.5;
  const alpha = mat?.alpha ?? preset?.alpha ?? 1;
  if (metal < 0 || metal > 1) throw new SculptError(`part "${partName}": metal must be 0..1`);
  if (rough <= 0 || rough > 1) throw new SculptError(`part "${partName}": rough must be 0..1 (got ${rough})`);
  if (alpha <= 0 || alpha > 1) throw new SculptError(`part "${partName}": alpha must be 0..1`);
  return {
    color: [base.r, base.g, base.b],
    metal,
    rough,
    emissive: [emis.r, emis.g, emis.b],
    alpha,
    name: mat?.name,
    preset: mat?.preset,
    shadowOnly: mat?.shadowOnly === true,
  };
}

function meshOf(solid: Solid): { positions: Float32Array; indices: Uint32Array } {
  const mesh = solid.getMesh();
  const numProp = mesh.numProp ?? 3;
  const src = mesh.vertProperties;
  const nVerts = Math.floor(src.length / numProp);
  const positions = new Float32Array(nVerts * 3);
  for (let i = 0; i < nVerts; i++) {
    positions[i * 3] = src[i * numProp] ?? 0;
    positions[i * 3 + 1] = src[i * numProp + 1] ?? 0;
    positions[i * 3 + 2] = src[i * numProp + 2] ?? 0;
  }
  return { positions, indices: new Uint32Array(mesh.triVerts) };
}

/** Evaluasi dokumen (deterministik). Semua error English. */
export async function evalSculpt(doc: SculptDoc): Promise<EvalResult> {
  const raw = await getRawModule();
  const warnings: string[] = [];
  const built = new Map<string, Solid>();
  const parts: PartResult[] = [];
  for (const def of doc.parts) {
    try {
      let solid = evalExpr(raw, def.expr, built, def.line);
      // D197: bevel SETELAH boolean part selesai (statement blok part).
      if (def.bevel !== undefined) {
        const r = applyBevel(raw, solid, def.expr, def.bevel, def.name);
        solid = r.solid;
        if (r.warning !== undefined) warnings.push(r.warning);
      }
      // D218: blend (smin-style) SETELAH bevel — melt sambungan organik.
      if (def.blend !== undefined) {
        const operands = exprOperands(raw, def.expr, built, def.line);
        const rb = applyBlend(raw, solid, operands, def.blend, def.name);
        solid = rb.solid;
        if (rb.warning !== undefined) warnings.push(rb.warning);
      }
      built.set(def.name, solid);
      const mesh = meshOf(solid);
      const box = bboxOf(solid);
      const volume = solid.volume();
      const status = String(solid.status());
      // D190 (Batch 4A): diagnostik topologi dari manifold — hanya untuk part
      // valid non-kosong; selain itu null (metrik tidak dihitung, BUKAN 0).
      const usable = status === "NoError" && volume > 0 && mesh.indices.length > 0;
      let components: number | null = null;
      let genus: number | null = null;
      if (usable) {
        try {
          components = solid.decompose().length;
          genus = solid.genus();
        } catch {
          components = null;
          genus = null;
        }
      }
      if (status !== "NoError") {
        warnings.push(`part "${def.name}": geometry status "${status}" - the result may not be watertight`);
      }
      if (volume <= 0 || mesh.indices.length === 0) {
        warnings.push(`part "${def.name}" evaluates to an empty solid - check your boolean cuts`);
      }
      const sizeMax = Math.max(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]);
      if (sizeMax > 100) {
        warnings.push(`part "${def.name}" spans ${sizeMax.toFixed(1)} m - sculpt units are meters, check your scale`);
      }
      // D222: mat + tex di-resolve sekali (tex color2 butuh warna base).
      const partMat = resolveMat(def.mat, def.name);
      const partTexR = resolveTex(def.tex, partMat.color);
      if (partTexR && "error" in partTexR) {
        // konvensi resolveMat: pesan mentah — catch part menambah prefix line.
        throw new SculptError(partTexR.error);
      }
      parts.push({
        name: def.name,
        line: def.line,
        parent: def.parent,
        pivot: def.pivot,
        positions: mesh.positions,
        indices: mesh.indices,
        mat: partMat,
        tex: partTexR,
        tris: mesh.indices.length / 3,
        verts: mesh.positions.length / 3,
        volume,
        area: solid.surfaceArea(),
        bboxMin: box.min,
        bboxMax: box.max,
        uvs:
          def.uvMode === "box"
            ? boxUvs(mesh.positions, mesh.indices, box.min, box.max)
            : planarUvs(mesh.positions, box.min, box.max).uvs,
        uvMode: def.uvMode === "box" ? "box" : "planar",
        status,
        components,
        genus,
      });
    } catch (err) {
      if (err instanceof SculptError) throw new SculptError(`line ${def.line} (part "${def.name}"): ${err.message}`);
      if (err instanceof Error && "code" in err) {
        throw new SculptError(`line ${def.line} (part "${def.name}"): manifold error ${(err as { code?: string }).code ?? err.message}`);
      }
      throw err;
    }
  }
  const render = {
    w: doc.render.w ?? 960,
    h: doc.render.h ?? 720,
    bg: doc.render.bg ?? "#f4f6f8",
    az: doc.render.az ?? 35,
    el: doc.render.el ?? 18,
    gap: doc.render.gap ?? 0.1,
    profile: doc.render.profile ?? "auto",
  };
  if (render.w < 64 || render.w > 4096 || render.h < 64 || render.h > 4096) {
    throw new SculptError("render: w and h must be 64..4096");
  }
  // D182: light defs mentah — resolusi ke arah/warna/int terjadi di
  // render time (az/el default kamera-relatif, kamera bisa di-override
  // per panggilan asset3d_render).
  // D200: pose statis (variant) — resolve (clamp limits + warning jujur),
  // lalu siapkan salinan posed untuk path render PNG. `parts` (GLB path)
  // TIDAK diubah: buffer mesh tetap identik antar variant — hemat space.
  const poses = resolvePoses(doc.joints ?? [], doc.poses ?? []);
  const anims = doc.anims ?? []; // D219: pass-through (tanpa efek geometri)
  for (const ps of poses) {
    if (ps.clamped) {
      const j = (doc.joints ?? []).find((x) => x.id === ps.joint);
      warnings.push(
        "pose \"" + ps.joint + "\": value clamped to joint limits [" +
          (j ? j.limitsDeg.join(", ") : "0, 0") +
          "] deg — the GLB node uses " + ps.deg + " deg"
      );
    }
  }
  const renderParts = applyPose(parts, doc.joints ?? [], poses);
  return { title: doc.title, render, lights: doc.lights ?? [], parts, joints: doc.joints ?? [], poses, anims, renderParts, warnings };
}

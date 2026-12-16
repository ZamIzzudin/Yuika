// P4 (D135): analisis read-only file desain untuk persona — adaptasi
// analyze Lakar (MIT; lihat THIRD-PARTY-NOTICES.md): frekuensi warna,
// gaya teks (grup + off-scale), struktur berulang sebagai kandidat
// komponen. Tanpa IO, tanpa mutasi. Yuika tidak punya sistem token
// desain, jadi sisi bound/candidate token Lakar tidak diadopsi; sebagai
// gantinya: kandidat warna aksen (saturation) + inventaris layar.
// Dipakai tool design_analyze — "baca dulu sebelum menulis".
import type { DesignFile, DesignPage, DesignShape, DesignTextShape } from "./model.js";
import { TYPE_SCALE_SIZES } from "./tokens.js";

export interface ColorUse {
  shapeId: string;
  shapeName: string;
  prop: "fill" | "stroke" | "text";
}

export interface ColorStat {
  value: string; // "#RRGGBB" uppercase
  count: number;
  uses: ColorUse[];
  truncated?: boolean;
}

export interface StyleStat {
  family: string;
  size: number;
  weight: number;
  lineHeight: number;
  count: number;
  shapeIds: string[];
  truncated?: boolean;
  offScale?: boolean;
  suggestedSize?: number;
}

export interface ClusterStat {
  shape: string; // signature terpotong 200 char
  count: number;
  example: { shapeId: string; name: string };
  shapeIds: string[];
  truncated?: boolean;
}

export interface RadiusStat {
  value: number;
  count: number;
}

export interface ScreenStat {
  shapeId: string;
  name: string;
  width: number;
  height: number;
}

export interface AnalyzeResult {
  pages: { pageId: string; name: string; screens: ScreenStat[] }[];
  colors: ColorStat[];
  typography: StyleStat[];
  radii: RadiusStat[];
  clusters: ClusterStat[];
  summary: {
    pages: number;
    screens: number;
    shapes: number;
    textLayers: number;
    mostUsedColor?: string;
    likelyAccent?: string;
    /** Konvensi halaman/file ringkas (D138): konsistensi iterasi in-session. */
    styleDigest?: string;
  };
}

/** Batas entri per daftar (output MCP terbatas). */
const MAX_COLORS = 12;
const MAX_STYLES = 12;
const MAX_CLUSTERS = 6;
const MAX_USES = 8;

const visible = (s: DesignShape): boolean => !s.hidden && (s.opacity ?? 1) > 0.05;

// ---- warna ----

const hexKey = (c: string): string => `#${c.replace("#", "").toUpperCase()}`;

/** HSL dari hex (h 0-360, s/l 0-1) untuk kandidat aksen. */
function hsl(hex: string): { h: number; s: number; l: number } {
  const h = hex.replace("#", "");
  const v = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  const [r, g, b] = [v(0), v(2), v(4)];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let hh = 0;
  if (max === r) hh = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) hh = ((b - r) / d + 2) * 60;
  else hh = ((r - g) / d + 4) * 60;
  return { h: hh, s, l };
}

function colorStats(shapes: DesignShape[]): ColorStat[] {
  const buckets = new Map<string, { count: number; uses: ColorUse[] }>();
  const put = (value: string, use: ColorUse) => {
    const k = hexKey(value);
    const b = buckets.get(k) ?? { count: 0, uses: [] };
    b.count += 1;
    if (b.uses.length < MAX_USES) b.uses.push(use);
    buckets.set(k, b);
  };
  for (const s of shapes) {
    if (!visible(s)) continue;
    if (s.type === "text") {
      put(s.color, { shapeId: s.id, shapeName: s.name, prop: "text" });
    } else {
      const f = s.fills[0];
      if (f && !f.image) put(f.color, { shapeId: s.id, shapeName: s.name, prop: "fill" });
    }
    if (s.stroke) put(s.stroke.color, { shapeId: s.id, shapeName: s.name, prop: "stroke" });
  }
  return [...buckets.entries()]
    .map(([value, b]) => ({ value, count: b.count, uses: b.uses, ...(b.count > b.uses.length ? { truncated: true } : {}) }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    .slice(0, MAX_COLORS);
}

// ---- tipografi ----

const NEAREST = [...TYPE_SCALE_SIZES].sort((a, b) => a - b);
const nearestSize = (v: number): number => NEAREST.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best), NEAREST[0]!);

function typographyStats(shapes: DesignShape[]): StyleStat[] {
  const groups = new Map<string, { stat: StyleStat; ids: string[] }>();
  for (const s of shapes) {
    if (s.type !== "text" || !visible(s)) continue;
    const t = s as DesignTextShape;
    if (t.text.trim() === "") continue;
    const stat: StyleStat = {
      family: t.fontFamily ?? "(system)",
      size: t.fontSize,
      weight: t.fontWeight ?? 400,
      lineHeight: t.lineHeight ?? 1.4,
      count: 0,
      shapeIds: [],
    };
    const k = `${stat.family}|${stat.size}|${stat.weight}|${stat.lineHeight}`;
    const g = groups.get(k) ?? { stat, ids: [] };
    g.stat.count += 1;
    if (g.ids.length < MAX_USES) g.ids.push(s.id);
    groups.set(k, g);
  }
  return [...groups.values()]
    .map((g) => {
      const stat = { ...g.stat, shapeIds: g.ids, ...(g.stat.count > g.ids.length ? { truncated: true } : {}) };
      if (!TYPE_SCALE_SIZES.has(stat.size)) {
        stat.offScale = true;
        stat.suggestedSize = nearestSize(stat.size);
      }
      return stat;
    })
    .sort((a, b) => b.count - a.count || a.size - b.size || a.family.localeCompare(b.family))
    .slice(0, MAX_STYLES);
}

// ---- radius (D138) ----

function radiusStats(shapes: DesignShape[]): RadiusStat[] {
  const n = new Map<number, number>();
  for (const s of shapes) {
    if (!visible(s)) continue;
    if (s.type !== "rect" && s.type !== "frame" && s.type !== "image") continue;
    const r = s.radius ?? 0;
    n.set(r, (n.get(r) ?? 0) + 1);
  }
  return [...n.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value - b.value)
    .slice(0, MAX_RADII);
}

// ---- D138: konvensi halaman + deviasi (konsistensi iterasi in-session) ----

// Masalah: iterasi berikutnya di session yang sama sering menghasilkan gaya
// berbeda (warna/radius/tipografi baru) karena model tidak membaca ulang
// konvensi yang sudah terlanjur terpakai. Solusi deterministik: ekstrak
// konvensi dari shape yang SUDAH ada, lalu lampirkan hint deviasi di respons
// design_add_shape / design_update_shape — model menyadarinya di turn yang
// sama tanpa perlu design_analyze ekstra.

const MAX_RADII = 8;

interface Conventions {
  palette: string[]; // hex uppercase dipakai >= 2x
  radii: number[]; // nilai radius dipakai >= 2x
  textSizes: number[]; // fontSize dipakai >= 2x
  textFamilies: string[]; // fontFamily (non-system) dipakai >= 2x
  weights: number[]; // fontWeight dipakai >= 2x
}

const hexOf = (c: string): string => `#${c.replace("#", "").toUpperCase()}`;

/** Dua hex "cukup sama" (total deviasi channel <= 36) → tidak dianggap warna baru. */
function nearHex(a: string, b: string): boolean {
  const pa = a.replace("#", "");
  const pb = b.replace("#", "");
  if (pa.length !== 6 || pb.length !== 6) return false;
  let d = 0;
  for (let i = 0; i < 6; i += 2) d += Math.abs(parseInt(pa.slice(i, i + 2), 16) - parseInt(pb.slice(i, i + 2), 16));
  return d <= 36;
}

/** Konvensi dari kumpulan shape (visible): nilai yang sudah terpakai berulang. */
export function conventionsFrom(shapes: DesignShape[]): Conventions {
  const colorN = new Map<string, number>();
  const radiusN = new Map<number, number>();
  const sizeN = new Map<number, number>();
  const familyN = new Map<string, number>();
  const weightN = new Map<number, number>();
  const bump = <K>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const s of shapes) {
    if (!visible(s)) continue;
    if (s.type === "text") {
      const t = s as DesignTextShape;
      if (t.text.trim() === "") continue;
      bump(colorN, hexOf(t.color));
      bump(sizeN, t.fontSize);
      if (t.fontFamily) bump(familyN, t.fontFamily);
      bump(weightN, t.fontWeight ?? 400);
    } else {
      const f = s.fills[0];
      if (f && !f.image) bump(colorN, hexOf(f.color));
      if (s.type === "rect" || s.type === "frame" || s.type === "image") bump(radiusN, s.radius ?? 0);
    }
  }
  const used2 = <K>(m: Map<K, number>): K[] =>
    [...m.entries()]
      .filter(([, n]) => n >= 2)
      .map(([k]) => k)
      .sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  return {
    palette: used2(colorN).slice(0, 6),
    radii: used2(radiusN).slice(0, 6),
    textSizes: used2(sizeN).slice(0, 6),
    textFamilies: used2(familyN).slice(0, 2),
    weights: used2(weightN).slice(0, 4),
  };
}

/** Ringkasan konvensi satu baris (dipakai design_analyze summary.styleDigest). */
export function styleDigestFrom(shapes: DesignShape[]): string {
  const c = conventionsFrom(shapes);
  const parts: string[] = [];
  if (c.palette.length) parts.push(`palette ${c.palette.join(" ")}`);
  if (c.radii.length) parts.push(`radii ${c.radii.join(" ")}`);
  if (c.textSizes.length) parts.push(`text ${c.textSizes.join(" ")}${c.textFamilies.length ? ` ${c.textFamilies.join("/")}` : ""}`);
  if (c.weights.length) parts.push(`weights ${c.weights.join(" ")}`);
  return parts.join(" | ");
}

const MIN_SAMPLES_FOR_DEVIATION = 8; // halaman kecil/waktu awal: bebas berkarya

/** Hint deviasi (English) shape vs konvensi sisa halaman (shape target
 * dikecualikan, jadi cocok untuk add MAUPUN update). Kosong = konsisten /
 * halaman masih kecil. */
export function styleDeviations(page: DesignPage, shapeId: string): string[] {
  const target = page.shapes[shapeId];
  if (!target || !visible(target)) return [];
  const others = Object.values(page.shapes).filter((s) => s.id !== shapeId);
  if (others.filter(visible).length < MIN_SAMPLES_FOR_DEVIATION) return [];
  const c = conventionsFrom(others);
  const hints: string[] = [];

  // warna: fill / teks / stroke
  const myColors: Array<[string, string]> = []; // [prop, hex]
  if (target.type === "text") myColors.push(["text color", hexOf((target as DesignTextShape).color)]);
  else {
    const f = target.fills[0];
    if (f && !f.image) myColors.push(["fill", hexOf(f.color)]);
  }
  if (target.stroke) myColors.push(["stroke", hexOf(target.stroke.color)]);
  for (const [prop, hex] of myColors) {
    if (c.palette.length && !c.palette.some((p) => nearHex(p, hex))) {
      hints.push(`${prop} ${hex} is new to this page; palette in use: ${c.palette.join(" ")} - reuse an existing color unless the deviation is intended`);
      break; // satu hint warna cukup
    }
  }

  // radius (rect/frame/image)
  if (target.type === "rect" || target.type === "frame" || target.type === "image") {
    const r = target.radius ?? 0;
    if (c.radii.length && !c.radii.includes(r)) {
      hints.push(`radius ${r} differs from established radii (${c.radii.join(" ")})`);
    }
  }

  // tipografi
  if (target.type === "text" && (target as DesignTextShape).text.trim() !== "") {
    const t = target as DesignTextShape;
    if (c.textSizes.length && !c.textSizes.includes(t.fontSize)) {
      const near = c.textSizes.reduce((best, s) => (Math.abs(s - t.fontSize) < Math.abs(best - t.fontSize) ? s : best), c.textSizes[0]!);
      hints.push(`fontSize ${t.fontSize} differs from established text sizes (${c.textSizes.join(" ")}); nearest ${near}`);
    }
    if (c.textFamilies.length && (!t.fontFamily || !c.textFamilies.includes(t.fontFamily))) {
      hints.push(`text fontFamily ${t.fontFamily ?? "(default)"} differs from page's ${c.textFamilies.join("/")}`);
    }
  }
  return hints.slice(0, 3);
}

// ---- struktur berulang (kandidat komponen) ----

// Properti yang diabaikan signature: identitas/posisi/ukuran/konten.
// Deviasi kecil dari Lakar: nilai fill[0] ikut (warna+opacity diserialisasi)
// supaya kartu gelap vs terang tidak dianggap struktur sama.
const IGNORED_PROPS = new Set(["id", "name", "x", "y", "width", "height", "children", "text", "parentId", "interaction", "fills"]);

function signature(s: DesignShape, byId: Map<string, DesignShape>): string {
  const props = Object.entries(s as unknown as Record<string, unknown>)
    .filter(([k]) => !IGNORED_PROPS.has(k))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) =>
      typeof v === "string" || typeof v === "number" || typeof v === "boolean"
        ? `${k}=${JSON.stringify(v)}`
        : k === "stroke"
          ? `stroke=${v ? JSON.stringify(v) : "∅"}`
          : k,
    );
  let sig = `${s.type}<${props.join(",")}>`;
  if (s.fills[0]) sig += `+fill${JSON.stringify(s.fills[0])}`;
  if (s.type === "frame" && s.children.length > 0) {
    const kids = s.children.map((id) => byId.get(id)).filter((c): c is DesignShape => Boolean(c)).map((c) => signature(c, byId));
    sig += `[${kids.join("|")}]`;
  }
  return sig;
}

function clusterStats(pages: DesignPage[], min: number): ClusterStat[] {
  const groups = new Map<string, { sig: string; ids: { shapeId: string; name: string }[] }>();
  for (const page of pages) {
    const byId = new Map(Object.entries(page.shapes));
    const roots = new Set(page.roots);
    for (const s of Object.values(page.shapes)) {
      // hanya frame container non-root (root = layar), visible, ber-anak
      if (s.type !== "frame" || roots.has(s.id) || !visible(s) || s.children.length === 0) continue;
      const sig = signature(s, byId);
      const g = groups.get(sig) ?? { sig, ids: [] };
      g.ids.push({ shapeId: s.id, name: s.name });
      groups.set(sig, g);
    }
  }
  return [...groups.values()]
    .filter((g) => g.ids.length >= min)
    .sort((a, b) => b.ids.length - a.ids.length || a.sig.localeCompare(b.sig))
    .map((g) => ({
      shape: g.sig.length > 200 ? `${g.sig.slice(0, 197)}…` : g.sig,
      count: g.ids.length,
      example: g.ids[0]!,
      shapeIds: g.ids.slice(0, MAX_USES).map((x) => x.shapeId),
      ...(g.ids.length > MAX_USES ? { truncated: true } : {}),
    }))
    .slice(0, MAX_CLUSTERS);
}

// ---- analisis utama ----

/** Analisis satu file (atau satu halaman via filter pages). Pure; read-only. */
export function analyzeDesign(file: DesignFile, pageId?: string, min = 3): AnalyzeResult {
  const pages = pageId ? file.pages.filter((p) => p.id === pageId) : file.pages;
  const allShapes = pages.flatMap((p) => Object.values(p.shapes));
  const colors = colorStats(allShapes);
  const typography = typographyStats(allShapes);
  const radii = radiusStats(allShapes);
  const digest = styleDigestFrom(allShapes);
  const clusters = clusterStats(pages, min);
  const screens = pages.map((p) => ({
    pageId: p.id,
    name: p.name,
    screens: p.roots
      .map((id) => p.shapes[id!])
      // paritas DesignPrototype: root frame + isScreen !== false (loose shape bukan layar)
      .filter((s): s is DesignShape => s !== undefined && s.type === "frame" && (s as { isScreen?: boolean }).isScreen !== false && visible(s))
      .map((s) => ({ shapeId: s.id, name: s.name, width: s.width, height: s.height })),
  }));
  // kandidat aksen: warna saturated (bukan netral) dengan pemakaian cukup;
  // skor = saturation * log2(count+1), tie-break count
  let likelyAccent: string | undefined;
  let bestScore = 0;
  for (const c of colors) {
    const { s, l } = hsl(c.value);
    if (s < 0.25 || l < 0.15 || l > 0.9) continue; // netral / near-black / near-white
    const score = s * Math.log2(c.count + 1);
    if (score > bestScore) {
      bestScore = score;
      likelyAccent = c.value;
    }
  }
  const textLayers = allShapes.filter((s) => s.type === "text" && visible(s) && (s as DesignTextShape).text.trim() !== "").length;
  return {
    pages: screens,
    colors,
    typography,
    radii,
    clusters,
    summary: {
      pages: pages.length,
      screens: screens.reduce((n, p) => n + p.screens.length, 0),
      shapes: allShapes.length,
      textLayers,
      ...(colors[0] ? { mostUsedColor: colors[0].value } : {}),
      ...(likelyAccent ? { likelyAccent } : {}),
      ...(digest ? { styleDigest: digest } : {}),
    },
  };
}

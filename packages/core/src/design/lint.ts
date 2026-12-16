// P1 (D133): lint desain — subset rule "LC" Lakar diadaptasi ke model Yuika.
// Pure function atas DesignPage (tanpa IO, tanpa pengukuran render): kontras
// WCAG (LC-04), font < 12 (LC-05), off type-scale (LC-08), > 2 font (LC-09),
// nama default (LC-13), plus rule spesifik model absolut Yuika: overflow teks
// (estimasi), tumpang-tindih shape solid, grid koordinat, whitespace, emoji.
// Adaptasi selektif dari Lakar (D:/projects/lakar, MIT) — lihat
// THIRD-PARTY-NOTICES.md. Temuan di-inject ke respons design_add_shape /
// design_update_shape (hanya yang relevan dengan shape tersentuh) dan bisa
// dibaca penuh lewat tool design_lint.
import type { DesignFill, DesignPage, DesignShape, DesignTextShape } from "./model.js";
import { hasChildren } from "./model.js";
import {
  CHAR_WIDTH_FACTOR,
  CONTRAST_MIN,
  DEFAULT_LAYER_NAME,
  FORBIDDEN_PHRASES,
  LARGE_TEXT,
  MAX_FINDINGS,
  MAX_FONT_FAMILIES,
  MIN_TEXT_SIZE,
  OVERLAP_AREA_RATIO,
  PLACEHOLDER_LAYER_NAME,
  TYPE_SCALE_SIZES,
} from "./tokens.js";

export type LintLevel = "error" | "warn" | "info";

export interface LintFinding {
  rule: string;
  level: LintLevel;
  /** Shape yang terlibat (temuan milik shape; rule page-level tanpa id). */
  shapeIds?: string[];
  shapeName?: string;
  message: string;
}

type RGB = [number, number, number];

// ---- warna / kontras WCAG 2 (rumus Lakar parseHex/contrastRatio) ----

const parseHex = (hex: string): RGB => {
  const h = hex.replace("#", "");
  const v = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  return [v(0), v(2), v(4)];
};

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (c: RGB) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);

/** Rasio kontras WCAG 2. */
export function contrastRatio(a: RGB, b: RGB): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Komposit alpha: warna top (dengan alpha) di atas bottom. */
const over = (top: RGB, alpha: number, bottom: RGB): RGB => [
  top[0]! * alpha + bottom[0]! * (1 - alpha),
  top[1]! * alpha + bottom[1]! * (1 - alpha),
  top[2]! * alpha + bottom[2]! * (1 - alpha),
];

const isLargeText = (t: DesignTextShape): boolean =>
  t.fontSize >= LARGE_TEXT.size || (t.fontSize >= LARGE_TEXT.boldSize && (t.fontWeight ?? 400) >= LARGE_TEXT.boldWeight);

const toHex = (c: RGB) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;

const solidColor = (fill: DesignFill | undefined): { c: RGB; alpha: number } | null => {
  if (!fill || fill.image) return null;
  return { c: parseHex(fill.color), alpha: fill.opacity ?? 1 };
};

/** Rantai leluhur shape (diri sendiri di depan, root di belakang). */
function ancestorsOf(page: DesignPage, shape: DesignShape): DesignShape[] {
  const chain: DesignShape[] = [];
  const seen = new Set<string>();
  let cur: DesignShape | undefined = shape;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.push(cur);
    cur = cur.parentId ? page.shapes[cur.parentId] : undefined;
  }
  return chain;
}

/**
 * Latar efektif di belakang teks: fill leluhur di-composit urutan lukis
 * (luar → dalam), tanpa berhenti di fill opak (fill dalam tetap menutup).
 * Lalu satu sibling DI BELAKANG teks (z-order lebih awal, children index <
 * index teks) yang memuat penuh kotak teks dipakai bila tidak ada fill
 * leluhur sama sekali (pola label di atas rect sejajar). Null = tak tentu
 * (image fill di jalur) → rule kontras dilewati.
 */
function backdropOf(page: DesignPage, t: DesignTextShape): RGB | null {
  const chain = ancestorsOf(page, t);
  let acc: RGB | null = null;
  for (let i = chain.length - 1; i >= 1; i--) {
    const f = solidColor(chain[i]!.fills[0]);
    if (!f) continue;
    acc = over(f.c, f.alpha, acc ?? parseHex(page.background));
  }
  if (acc) return acc;
  // fallback: sibling di belakang yang memuat kotak teks
  const siblings = t.parentId === null ? page.roots : (hasChildren(page.shapes[t.parentId]!) ? (page.shapes[t.parentId] as { children: string[] }).children : []);
  const idx = siblings.indexOf(t.id);
  if (idx < 0) return acc;
  for (let j = idx - 1; j >= 0; j--) {
    const sib = page.shapes[siblings[j]!];
    if (!sib) continue;
    const contains =
      sib.parentId === t.parentId &&
      sib.x <= t.x &&
      sib.y <= t.y &&
      sib.x + sib.width >= t.x + t.width &&
      sib.y + sib.height >= t.y + t.height;
    if (!contains) continue;
    const f = solidColor(sib.fills[0]);
    if (!f) continue; // image/none: coba sibling berikutnya di belakangnya
    // sibling dan teks se-parent: komposit fill sibling di atas latar parent
    let bg: RGB | null = null;
    for (let i = chain.length - 1; i >= 1; i--) {
      const pf = solidColor(chain[i]!.fills[0]);
      if (pf) bg = over(pf.c, pf.alpha, bg ?? parseHex(page.background));
    }
    return over(f.c, f.alpha, bg ?? parseHex(page.background));
  }
  return acc;
}

// ---- shape tree helpers (koordinat absolut untuk rule overlap) ----

interface AbsShape {
  s: DesignShape;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function absShapes(page: DesignPage): AbsShape[] {
  const out: AbsShape[] = [];
  const walk = (parentId: string | null, ox: number, oy: number) => {
    const ids = parentId === null ? page.roots : hasChildren(page.shapes[parentId]!) ? (page.shapes[parentId] as { children: string[] }).children : [];
    for (const id of ids) {
      const s = page.shapes[id!];
      if (!s) continue;
      const x0 = ox + s.x;
      const y0 = oy + s.y;
      out.push({ s, x0, y0, x1: x0 + s.width, y1: y0 + s.height });
      walk(s.id, x0, y0);
    }
  };
  walk(null, 0, 0);
  return out;
}

const visible = (s: DesignShape): boolean => !s.hidden && (s.opacity ?? 1) > 0.05;
const solid = (s: DesignShape): boolean =>
  (s.type === "rect" || s.type === "circle" || s.type === "frame") && (s.fills[0]?.opacity ?? 0) > 0.3 && !s.fills[0]?.image;

const intersectArea = (a: AbsShape, b: AbsShape): number => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
};

const clipText = (s: string, n = 40): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// ---- rules ----

const EMOJI_RE = /\p{Extended_Pictographic}/u;

// slop copy: frasa terlarang kata-utuh tanpa beda huruf; spasi frasa = 1+ whitespace,
// hyphen = ASCII / U+2010 / U+2011 (pola Lakar content-rules).
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phrasePattern = (p: string): RegExp => {
  const body = escapeRe(p).replace(/ /g, "\\s+").replace(/-/g, "[-\u2010\u2011]");
  return new RegExp(`(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])`, "iu");
};
const SLOP_MATCHERS: { phrase: string; lang: string; re: RegExp }[] = (["en", "id"] as const).flatMap((lang) =>
  FORBIDDEN_PHRASES[lang].map((phrase) => ({ phrase, lang, re: phrasePattern(phrase) })),
);

function slopFindings(s: DesignTextShape): LintFinding[] {
  // placeholder/isian contoh (nama layer Input/Placeholder) dikecualikan
  if (PLACEHOLDER_LAYER_NAME.test(s.name)) return [];
  return SLOP_MATCHERS.filter((m) => m.re.test(s.text)).map((m) => ({
    rule: "slop",
    level: "warn" as const,
    shapeIds: [s.id],
    shapeName: s.name,
    message: `"${s.name}": slop copy "${m.phrase}" (${m.lang}) - rewrite with a concrete claim`,
  }));
}

/** Rule per teks. */
function textFindings(page: DesignPage, s: DesignTextShape): LintFinding[] {
  const out: LintFinding[] = [];
  const name = `"${s.name}"`;
  if (s.text.trim() === "") return out;
  if (s.fontSize < MIN_TEXT_SIZE) {
    out.push({ rule: "font-min", level: "error", shapeIds: [s.id], shapeName: s.name, message: `${name}: fontSize ${s.fontSize} < ${MIN_TEXT_SIZE}` });
  } else if (!TYPE_SCALE_SIZES.has(s.fontSize)) {
    const near = [...TYPE_SCALE_SIZES].sort((a, b) => Math.abs(a - s.fontSize) - Math.abs(b - s.fontSize))[0]!;
    out.push({ rule: "type-scale", level: "info", shapeIds: [s.id], shapeName: s.name, message: `${name}: fontSize ${s.fontSize} off type scale (nearest ${near})` });
  }
  // kontras: teks vs latar efektif (leluhur solid / sibling di belakang / background page)
  const bg = backdropOf(page, s);
  if (bg) {
    const ratio = contrastRatio(parseHex(s.color), bg);
    const min = isLargeText(s) ? CONTRAST_MIN.large : CONTRAST_MIN.text;
    if (ratio < min) {
      out.push({
        rule: "contrast",
        level: "warn",
        shapeIds: [s.id],
        shapeName: s.name,
        message: `${name}: contrast ${ratio.toFixed(2)} < ${min} vs bg ${toHex(bg)}`,
      });
    }
  }
  // whitespace
  if (/^\s|\s$|\s\s|\n\s*\n/.test(s.text)) {
    out.push({ rule: "whitespace", level: "info", shapeIds: [s.id], shapeName: s.name, message: `${name}: leading/trailing/double whitespace in "${clipText(s.text)}"` });
  }
  // emoji
  if (EMOJI_RE.test(s.text)) {
    out.push({ rule: "emoji", level: "warn", shapeIds: [s.id], shapeName: s.name, message: `${name}: emoji in text "${clipText(s.text)}"` });
  }
  // slop copy (frasa terlarang)
  out.push(...slopFindings(s));
  // overflow (estimasi tanpa pengukuran render): lebar baris terpanjang dan tinggi block
  const lines: string[] = [];
  for (const ln of s.text.split("\n")) {
    let cur = "";
    for (const word of ln.split(" ")) {
      const t = cur ? `${cur} ${word}` : word;
      if (t.length * s.fontSize * CHAR_WIDTH_FACTOR > s.width && cur) {
        lines.push(cur);
        cur = word;
      } else cur = t;
    }
    lines.push(cur);
  }
  const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
  const estWidth = longest * s.fontSize * CHAR_WIDTH_FACTOR;
  if (estWidth > s.width * 1.02 && lines.length === 1) {
    out.push({ rule: "text-overflow", level: "warn", shapeIds: [s.id], shapeName: s.name, message: `${name}: text may overflow box (~${Math.round(estWidth)}px > ${s.width}px, estimate)` });
  }
  const lh = s.lineHeight ?? 1.35;
  const estHeight = lines.length * s.fontSize * lh;
  if (estHeight > s.height * 1.1) {
    out.push({ rule: "text-overflow", level: "warn", shapeIds: [s.id], shapeName: s.name, message: `${name}: ${lines.length} lines x lh ${lh} ~ ${Math.round(estHeight)}px > height ${s.height}px (estimate)` });
  }
  return out;
}

/** Lint satu halaman: seluruh rule. */
export function lintPage(page: DesignPage): LintFinding[] {
  const out: LintFinding[] = [];
  const shapes = Object.values(page.shapes);
  for (const s of shapes) {
    if (!visible(s)) continue;
    if (s.type === "text") out.push(...textFindings(page, s));
    if (DEFAULT_LAYER_NAME.test(s.name.trim())) {
      out.push({ rule: "default-name", level: "info", shapeIds: [s.id], shapeName: s.name, message: `default name "${s.name}" (${s.type})` });
    }
    // grid genap (koordinat & ukuran shape non-text; teks bebas)
    if (s.type !== "text") {
      const odd: string[] = [];
      for (const [k, v] of [
        ["x", s.x],
        ["y", s.y],
        ["w", s.width],
        ["h", s.height],
      ] as const) {
        if (Math.round(v) % 2 !== 0) odd.push(k);
      }
      if (odd.length) {
        out.push({ rule: "grid", level: "info", shapeIds: [s.id], shapeName: s.name, message: `"${s.name}": odd ${odd.join("/")} (${s.x},${s.y} ${s.width}x${s.height}) - use even / 4px grid` });
      }
    }
  }
  // > 2 keluarga font per halaman
  const fams = new Set<string>();
  for (const s of shapes) {
    if (s.type === "text" && visible(s) && s.text.trim() !== "") fams.add(s.fontFamily ?? "(system)");
  }
  if (fams.size > MAX_FONT_FAMILIES) {
    out.push({
      rule: "fonts",
      level: "warn",
      message: `${fams.size} font families on page "${page.name}": ${[...fams].join(", ")} (max ${MAX_FONT_FAMILIES})`,
    });
  }
  // tumpang-tindih shape solid se-parent (koordinat absolut)
  const abs = absShapes(page).filter((a) => visible(a.s) && solid(a.s));
  const byParent = new Map<string, AbsShape[]>();
  for (const a of abs) {
    const key = a.s.parentId ?? "__root__";
    const list = byParent.get(key) ?? [];
    list.push(a);
    byParent.set(key, list);
  }
  for (const list of byParent.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        const inter = intersectArea(a, b);
        const minArea = Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0));
        if (minArea > 0 && inter > minArea * OVERLAP_AREA_RATIO) {
          out.push({
            rule: "overlap",
            level: "warn",
            shapeIds: [a.s.id, b.s.id],
            message: `"${b.s.name}" overlaps "${a.s.name}" (${Math.round((inter / minArea) * 100)}% of smaller)`,
          });
        }
      }
    }
  }
  return out.slice(0, MAX_FINDINGS * 4);
}

/** Temuan yang relevan dengan shape yang baru ditambah/diubah (milik shape itu + page-level). */
export function findingsFor(findings: LintFinding[], shapeId: string): LintFinding[] {
  return findings.filter((f) => f.shapeIds?.includes(shapeId) || f.shapeIds === undefined).slice(0, MAX_FINDINGS);
}

/** Format ringkas untuk respons tool. */
export function formatFindings(findings: LintFinding[]): string[] {
  return findings.map((f) => `[${f.level}] ${f.rule}: ${f.message}`);
}

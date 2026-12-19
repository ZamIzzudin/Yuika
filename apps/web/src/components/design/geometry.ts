"use client";
// P2-QUA-1 (split dari DesignCanvas.tsx): geometri murni canvas — tipe,
// posisi absolut/rekursif, handle resize, kandidat smart guides, hit-test
// container, dan matematika interaksi (snap/resize/marquee) sebagai fungsi
// PURE (teruji di __tests__/geometry.test.ts; tanpa React, tanpa DOM).
import type { DesignPage, DesignShape } from "@yuika/core/design";

export type Tool = "select" | "frame" | "rect" | "circle" | "text";
export type Pt = { x: number; y: number };
export type Dir = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export const R = (s: number) => Math.round(s * 100) / 100;

/** D92: frame/group punya children (web tidak boleh import nilai dari
 *  core — store menarik node:fs ke bundle). */
export const hasChildren = (
  s: DesignShape,
): s is Extract<DesignShape, { children: string[] }> =>
  s.type === "frame" || s.type === "group";

export const HANDLE_DIRS: Dir[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** D96: satu garis bantu alignment (axis x = garis vertikal). */
export type GuideLine = { axis: "x" | "y"; v: number; a0: number; a1: number };

/** D96: kandidat garis bantu — edge & center semua shape lain (abs),
 *  dihitung SEKALI saat drag mulai (shape lain diam selama drag). */
export function guideTargets(
  page: DesignPage,
  movingIds: Set<string>,
): {
  xs: { v: number; y0: number; y1: number }[];
  ys: { v: number; x0: number; x1: number }[];
} {
  const isMoving = (id: string): boolean => {
    let cur: DesignShape | undefined = page.shapes[id];
    while (cur) {
      if (movingIds.has(cur.id)) return true;
      cur = cur.parentId ? page.shapes[cur.parentId] : undefined;
    }
    return false;
  };
  const xs: { v: number; y0: number; y1: number }[] = [];
  const ys: { v: number; x0: number; x1: number }[] = [];
  for (const sh of Object.values(page.shapes)) {
    if (sh.hidden || isMoving(sh.id)) continue;
    const abs = canvasPos(sh, page);
    const x0 = abs.x;
    const x1 = abs.x + sh.width;
    const y0 = abs.y;
    const y1 = abs.y + sh.height;
    xs.push({ v: x0, y0, y1 }, { v: (x0 + x1) / 2, y0, y1 }, { v: x1, y0, y1 });
    ys.push({ v: y0, x0, x1 }, { v: (y0 + y1) / 2, x0, x1 }, { v: y1, x0, x1 });
  }
  return { xs, ys };
}

/** Posisi absolut shape = koordinat lokal + rantai parent. */
export function canvasPos(
  shape: DesignShape,
  page: DesignPage,
): { x: number; y: number } {
  let x = shape.x;
  let y = shape.y;
  let p = shape.parentId ? page.shapes[shape.parentId] : undefined;
  while (p) {
    x += p.x;
    y += p.y;
    p = p.parentId ? page.shapes[p.parentId] : undefined;
  }
  return { x, y };
}

/** D92: posisi handle (screen px) utk satu shape — dipakai resize drag. */
export function handlePoints(abs: Pt, w: number, h: number): Record<Dir, Pt> {
  return {
    nw: { x: abs.x, y: abs.y },
    n: { x: abs.x + w / 2, y: abs.y },
    ne: { x: abs.x + w, y: abs.y },
    e: { x: abs.x + w, y: abs.y + h / 2 },
    se: { x: abs.x + w, y: abs.y + h },
    s: { x: abs.x + w / 2, y: abs.y + h },
    sw: { x: abs.x, y: abs.y + h },
    w: { x: abs.x, y: abs.y + h / 2 },
  };
}

/** D92: frame/group paling depan yang mengandung titik (world), tidak
 *  termasuk id yang di-exclude (shape yang digerakkan + descendant-nya).
 *  Dipakai auto-parent saat drop / create (perilaku Canva/Figma). */
export function findContainer(
  page: DesignPage,
  wx: number,
  wy: number,
  excl: Set<string>,
): DesignShape | null {
  const test = (id: string): DesignShape | null => {
    const s = page.shapes[id];
    if (!s || s.hidden) return null;
    if (hasChildren(s)) {
      // anak selalu di depan parent — cek anak dulu (z terdepan)
      for (let i = s.children.length - 1; i >= 0; i--) {
        const r = test(s.children[i]!);
        if (r) return r;
      }
    }
    if (excl.has(id)) return null;
    if (!hasChildren(s)) return null;
    const pos = canvasPos(s, page);
    if (
      wx >= pos.x &&
      wx <= pos.x + s.width &&
      wy >= pos.y &&
      wy <= pos.y + s.height
    )
      return s;
    return null;
  };
  for (let i = page.roots.length - 1; i >= 0; i--) {
    const r = test(page.roots[i]!);
    if (r) return r;
  }
  return null;
}

/** D92: apakah `id` berada dalam subtree `anc` (frame/group)? */
export function isDescendantOf(page: DesignPage, anc: string, id: string): boolean {
  let p = page.shapes[id]?.parentId ?? null;
  while (p) {
    if (p === anc) return true;
    p = page.shapes[p]?.parentId ?? null;
  }
  return false;
}

// ── interaksi: matematika PURE (dipakai handler pointer DesignCanvas) ──────

/** D96 smart guides: snap dx/dy seleksi (bbox absolut + kandidat) ke
 *  kandidat terdekat dalam radius `thr` (6px layar / zoom). Alt = caller
 *  melewati fungsi ini. Mengembalikan delta terkoreksi + garis bantu aktif. */
export function computeSnap(
  bbox: { x0: number; y0: number; x1: number; y1: number },
  guides: ReturnType<typeof guideTargets>,
  dx: number,
  dy: number,
  thr: number,
): { dx: number; dy: number; lines: GuideLine[] } {
  const lines: GuideLine[] = [];
  const b = bbox;
  let bestX: { diff: number; v: number; y0: number; y1: number } | null = null;
  for (const se of [b.x0, (b.x0 + b.x1) / 2, b.x1]) {
    for (const g of guides.xs) {
      const diff = se + dx - g.v;
      if (
        Math.abs(diff) <= thr &&
        (!bestX || Math.abs(diff) < Math.abs(bestX.diff))
      )
        bestX = { diff, v: g.v, y0: g.y0, y1: g.y1 };
    }
  }
  if (bestX) {
    dx -= bestX.diff;
    lines.push({
      axis: "x",
      v: bestX.v,
      a0: Math.min(b.y0, bestX.y0) - 24,
      a1: Math.max(b.y1, bestX.y1) + 24,
    });
  }
  let bestY: { diff: number; v: number; x0: number; x1: number } | null = null;
  for (const se of [b.y0, (b.y0 + b.y1) / 2, b.y1]) {
    for (const g of guides.ys) {
      const diff = se + dy - g.v;
      if (
        Math.abs(diff) <= thr &&
        (!bestY || Math.abs(diff) < Math.abs(bestY.diff))
      )
        bestY = { diff, v: g.v, x0: g.x0, x1: g.x1 };
    }
  }
  if (bestY) {
    dy -= bestY.diff;
    lines.push({
      axis: "y",
      v: bestY.v,
      a0: Math.min(b.x0, bestY.x0) - 24,
      a1: Math.max(b.x1, bestY.x1) + 24,
    });
  }
  return { dx, dy, lines };
}

/** D92 resize via handle 8 arah — clamp minimal 2px per sisi. */
export function resizeRect(
  o: { x: number; y: number; width: number; height: number },
  handle: Dir,
  dx: number,
  dy: number,
): { x: number; y: number; width: number; height: number } {
  let { x, y, width, height } = o;
  if (handle.includes("w")) {
    x = o.x + dx;
    width = o.width - dx;
  }
  if (handle.includes("e")) width = o.width + dx;
  if (handle.includes("n")) {
    y = o.y + dy;
    height = o.height - dy;
  }
  if (handle.includes("s")) height = o.height + dy;
  if (width < 2) {
    width = 2;
    if (handle.includes("w")) x = o.x + o.width - 2;
  }
  if (height < 2) {
    height = 2;
    if (handle.includes("n")) y = o.y + o.height - 2;
  }
  return { x, y, width, height };
}

/** D139 finalisasi marquee: kandidat = anak frame konteks (atau roots),
 *  terpilih bila bbox absolut berpotongan dengan rect marquee (AABB).
 *  Frame kandidat terpilih SEBAGAI UNIT (anaknya tidak dibuka). */
export function pickMarquee(
  page: DesignPage,
  context: string | null,
  base: Set<string>,
  rect: { x0: number; y0: number; x1: number; y1: number },
): Set<string> {
  const cands = (() => {
    if (!context) return page.roots;
    const c = page.shapes[context];
    return c && hasChildren(c) ? c.children : page.roots;
  })();
  const picked = new Set(base);
  for (const id of cands) {
    const s = page.shapes[id];
    if (!s || s.hidden || s.locked) continue;
    const pos = canvasPos(s, page);
    if (
      pos.x < rect.x1 &&
      pos.x + s.width > rect.x0 &&
      pos.y < rect.y1 &&
      pos.y + s.height > rect.y0
    )
      picked.add(id);
  }
  return picked;
}

/** D139: frame root yang mengandung titik start marquee (konteks seleksi);
 *  null = level kanvas (roots). Paritas Figma: marquee memilih objek pada
 *  level container tempat mulai. */
export function marqueeContextAt(page: DesignPage, w: Pt): string | null {
  for (let i = page.roots.length - 1; i >= 0; i--) {
    const r = page.shapes[page.roots[i]!];
    if (!r || r.hidden) continue;
    const pos = canvasPos(r, page);
    if (
      w.x >= pos.x &&
      w.x <= pos.x + r.width &&
      w.y >= pos.y &&
      w.y <= pos.y + r.height
    )
      return r.id;
  }
  return null;
}

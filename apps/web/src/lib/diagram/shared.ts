"use client";
// D174: primitif bersama renderer diagram — konstanta token, wrap/format
// teks, bbox node. Modul TANPA import sesama renderer (daun graf) supaya
// bebas siklus/TDZ antar render/nodes/shapes/charts/edges.
import type { DiagramNode } from "@yuika/core/diagram";
import { isPositionedNode } from "@yuika/core/diagram";

// Palet literal (canvas tidak bisa baca CSS var; selaras token globals.css).
export const C = {
  bg: "#1a1a1a",
  card: "#212121",
  cardStroke: "#2e2e2e",
  cardPlain: "rgba(33,33,33,0.45)",
  text: "#ffffff",
  text2: "#b3b3b3",
  dim: "#6a6a6a",
  accent: "#007cf7",
  accentSoft: "#5ba4ff",
  codeBg: "#161616",
  tableHead: "#2a2a2a",
  edge: "#8f8f8f",
  edgeLabel: "#b3b3b3",
  // D174: semantik warna (spec 9.1) — dipakai status node, rel edge,
  // waterfall/funnel, legend default.
  pos: "#3dd68c",
  warn: "#f5b544",
  neg: "#f26d6d",
  insight: "#5ba4ff",
} as const;

export const CHART_COLORS = ["#007cf7", "#5ba4ff", "#9ecbff", "#b3b3b3", "#6a6a6a", "#3d3d3d"] as const;

export const SANS = `Inter, -apple-system, "Segoe UI", Roboto, sans-serif`;
export const MONO = `"JetBrains Mono", Consolas, "SF Mono", monospace`;
export const R = 10; // radius kartu
export const PAD = 14; // padding dalam kartu

/** Status semantik → warna titik (spec 9.1: green/amber/red/blue). */
export const STATUS_COLORS: Record<string, string> = {
  ok: C.pos,
  warn: C.warn,
  fail: C.neg,
  active: C.accent,
};

/** Bungkus teks jadi baris (<= maxW); clip jumlah baris + ellipsis. */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    if (para === "") {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxW && line) {
        out.push(line);
        line = word;
        if (out.length >= maxLines) break;
      } else {
        line = next;
      }
    }
    if (out.length >= maxLines) break;
    if (line) out.push(line);
  }
  if (out.length > 0 && out[out.length - 1] === "" && out.length > 1) out.pop();
  // ellipsis bila terpotong
  const total = text.replace(/\r?\n/g, " ").trim();
  const joined = out.join(" ");
  if (joined !== total && out.length > 0) {
    let last = out[out.length - 1]!;
    while (ctx.measureText(`${last}…`).width > maxW && last.length > 1) last = last.slice(0, -1);
    out[out.length - 1] = `${last}…`;
  }
  return out;
}

/** Format nilai + unit konsisten (spec 7.3): "95,7%", "Rp 30 M". */
export function fmtValue(v: number, unit?: string): string {
  const num =
    Math.abs(v) >= 1000
      ? v.toLocaleString("en-US", { maximumFractionDigits: 0 })
      : Math.abs(v - Math.round(v)) < 0.05
        ? String(Math.round(v))
        : v.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (!unit) return num;
  return unit === "%" ? `${num}%` : `${num} ${unit}`;
}

/** fitCover: skala image memenuhi kotak (cover). */
export function fitCover(
  iw: number,
  ih: number,
  w: number,
  h: number,
): { dx: number; dy: number; dw: number; dh: number } {
  const s = Math.max(w / iw, h / ih);
  const dw = iw * s;
  const dh = ih * s;
  return { dx: (w - dw) / 2, dy: (h - dh) / 2, dw, dh };
}

export function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const { dx, dy, dw, dh } = fitCover(img.naturalWidth, img.naturalHeight, w, h);
  ctx.drawImage(img, x + dx, y + dy, dw, dh);
}

/** Box node world-coords (group: bbox children — dipakai edge endpoint
 *  dan annotation anchor; selaras shapes.drawGroup padding). */
export function nodeBox(
  n: DiagramNode,
  all: Map<string, DiagramNode>,
): { x: number; y: number; w: number; h: number } | null {
  if (isPositionedNode(n)) {
    if (n.x === undefined || n.y === undefined) return null;
    return { x: n.x, y: n.y, w: n.w ?? 0, h: n.h ?? 0 };
  }
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of n.children) {
    const child = all.get(c);
    if (!child || !isPositionedNode(child)) continue;
    const b = nodeBox(child, all);
    if (!b) continue;
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  if (x0 === Infinity) return null;
  return { x: x0 - 18, y: y0 - 34, w: x1 - x0 + 36, h: y1 - y0 + 52 };
}

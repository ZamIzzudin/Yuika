"use client";
// D174: renderer edge (connector system spec 4.2) + annotation callout
// (spec 4.5). Routing: straight / ortho (elbow membulat) / curve (bezier).
// Rel semantik menentukan warna + dash + label default (spec 6.1/9.1);
// edge tetap terikat node (endpoint di-clip bbox node — posisi & ukuran
// node berubah, connector ikut). Label pill anti-overlap vs node.
import type { DiagramAnnotation, DiagramDoc, DiagramEdge, DiagramNode, EdgeRel } from "@yuika/core/diagram";
import { C, SANS, nodeBox, wrapLines } from "./shared";

/** Styling rel semantik: warna makna (spec 9.1) + dash + label default. */
export const EDGE_REL_STYLE: Record<EdgeRel, { color: string; dash: number[] | null }> = {
  causes: { color: "#007cf7", dash: null },
  triggers: { color: "#007cf7", dash: null },
  leads: { color: "#3dd68c", dash: null },
  contributes: { color: "#3dd68c", dash: null },
  supports: { color: "#3dd68c", dash: null },
  depends: { color: "#8f8f8f", dash: null },
  precedes: { color: "#8f8f8f", dash: null },
  contains: { color: "#8f8f8f", dash: [4, 4] },
  measures: { color: "#f5b544", dash: null },
  blocks: { color: "#f26d6d", dash: [6, 4] },
};

/** Iris jalur center→point supaya ujung di batas kotak node (approximasi). */
function clipToRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
): { x: number; y: number } {
  const hw = w / 2;
  const hh = h / 2;
  const dx = x0 - cx;
  const dy = y0 - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const sx = dx === 0 ? Infinity : hw / Math.abs(dx);
  const sy = dy === 0 ? Infinity : hh / Math.abs(dy);
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

interface Pt {
  x: number;
  y: number;
}

/** Path connector sesuai routing; mengembalikan polyline/bezier points
 *  untuk penempatan label (approx midpoint). */
function edgePath(
  routing: string,
  p1: Pt,
  p2: Pt,
  ctx: CanvasRenderingContext2D,
): Pt[] {
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  if (routing === "ortho") {
    // elbow: sambungan dua segmen; arah pertama mengikuti axis dominan.
    const corner: Pt =
      Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y)
        ? { x: p2.x, y: p1.y }
        : { x: p1.x, y: p2.y };
    const r = 8;
    // sudut membulat (arcTo) bila kedua segmen cukup panjang.
    const d1 = Math.hypot(corner.x - p1.x, corner.y - p1.y);
    const d2 = Math.hypot(p2.x - corner.x, p2.y - corner.y);
    if (d1 > r && d2 > r) {
      ctx.lineTo(corner.x - Math.sign(corner.x - p1.x) * r, corner.y - Math.sign(corner.y - p1.y) * 0);
      ctx.arcTo(corner.x, corner.y, p2.x, p2.y, r);
    } else {
      ctx.lineTo(corner.x, corner.y);
    }
    ctx.lineTo(p2.x, p2.y);
    return [p1, corner, p2];
  }
  if (routing === "curve") {
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    // offset tegak-lurus proporsional (bezier lembut).
    const off = Math.min(48, len * 0.18);
    const c: Pt = { x: mx - (dy / len) * off, y: my + (dx / len) * off };
    ctx.quadraticCurveTo(c.x, c.y, p2.x, p2.y);
    return [p1, c, p2];
  }
  ctx.lineTo(p2.x, p2.y);
  return [p1, p2];
}

function arrowHead(ctx: CanvasRenderingContext2D, tip: Pt, from: Pt, color: string): void {
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  const sz = 7;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(tip.x - sz * Math.cos(ang - 0.42), tip.y - sz * Math.sin(ang - 0.42));
  ctx.lineTo(tip.x - sz * Math.cos(ang + 0.42), tip.y - sz * Math.sin(ang + 0.42));
  ctx.closePath();
  ctx.fill();
}

/** Cek pill label menabrak node (bbox sederhana; slack 4px). */
function pillHitsNode(px: number, py: number, tw: number, nodes: Map<string, DiagramNode>, skip: Set<string>): boolean {
  const box = { x: px, y: py - 9, w: tw + 10, h: 18 };
  for (const [id, n] of nodes) {
    if (skip.has(id)) continue;
    const nb = nodeBox(n, nodes);
    if (!nb) continue;
    if (box.x < nb.x + nb.w - 4 && nb.x < box.x + box.w - 4 && box.y < nb.y + nb.h - 4 && nb.y < box.y + box.h - 4) return true;
  }
  return false;
}

export function drawEdge(
  ctx: CanvasRenderingContext2D,
  e: DiagramEdge,
  nodes: Map<string, DiagramNode>,
): void {
  const a = nodes.get(e.from);
  const b = nodes.get(e.to);
  if (!a || !b) return;
  const ab = nodeBox(a, nodes);
  const bb = nodeBox(b, nodes);
  if (!ab || !bb) return;
  const acx = ab.x + ab.w / 2;
  const acy = ab.y + ab.h / 2;
  const bcx = bb.x + bb.w / 2;
  const bcy = bb.y + bb.h / 2;
  const p1 = clipToRect(bcx, bcy, acx, acy, acx, acy, ab.w, ab.h);
  const p2 = clipToRect(acx, acy, bcx, bcy, bcx, bcy, bb.w, bb.h);
  // styling: rel semantik > field eksplisit > default v1.
  const rel = e.rel ? EDGE_REL_STYLE[e.rel] : null;
  const color = e.color ?? rel?.color ?? C.edge;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = e.width ?? (e.rel ? 2 : 1.5);
  const dash = rel?.dash ?? (e.kind === "dashed" ? [6, 4] : null);
  if (dash) ctx.setLineDash(dash);
  const pts = edgePath(e.routing ?? "straight", p1, p2, ctx);
  ctx.stroke();
  ctx.setLineDash([]);
  if (e.kind !== "line" || e.rel) {
    arrowHead(ctx, p2, p1, color);
    if (e.both) arrowHead(ctx, p1, p2, color);
  }
  // label: eksplisit > rel (default semantic). Pill bg supaya terbaca
  // menimpa garis; posisi anti-overlap vs node lain (offset tegak lurus).
  const label = e.label ?? e.rel;
  if (label) {
    const mid = pathMid(pts);
    ctx.font = `10.5px ${SANS}`;
    const tw = ctx.measureText(label).width;
    let px = mid.x;
    let py = mid.y;
    const skip = new Set([e.from, e.to]);
    if (pillHitsNode(px, py, tw, nodes, skip)) {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      for (const off of [24, -24, 46, -46]) {
        const cx = mid.x - (dy / len) * off;
        const cy = mid.y + (dx / len) * off;
        if (!pillHitsNode(cx, cy, tw, nodes, skip)) {
          px = cx;
          py = cy;
          break;
        }
      }
    }
    ctx.fillStyle = C.bg;
    ctx.strokeStyle = C.cardStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px - tw / 2 - 5, py - 9, tw + 10, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = e.color ?? rel?.color ?? C.edgeLabel;
    ctx.fillText(label, px - tw / 2, py + 3.5);
  }
}

function pathMid(pts: Pt[]): Pt {
  if (pts.length === 2) return { x: (pts[0]!.x + pts[1]!.x) / 2, y: (pts[0]!.y + pts[1]!.y) / 2 };
  const a = pts[Math.floor(pts.length / 2) - 1]!;
  const b = pts[Math.floor(pts.length / 2)]!;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Annotations: callout box + leader line ke node target (anchor —
 *  mengikuti node, spec 4.5). Penempatan kandidat sisi node; fallback
 *  strip bawah. */
export function drawAnnotations(
  ctx: CanvasRenderingContext2D,
  doc: DiagramDoc,
  nodes: Map<string, DiagramNode>,
): void {
  const anns = doc.annotations ?? [];
  if (anns.length === 0) return;
  const occupied: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (const n of doc.nodes) {
    const b = nodeBox(n, nodes);
    if (b) occupied.push(b);
  }
  let fallbackY = doc.size.h - 60;
  for (const a of anns) {
    drawAnnotation(ctx, a, nodes, occupied, fallbackY);
    fallbackY -= 56;
  }
}

const ANN_STYLE: Record<string, { color: string; tag: string }> = {
  note: { color: C.edgeLabel, tag: "i" },
  warning: { color: C.warn, tag: "!" },
  insight: { color: C.insight, tag: "*" },
};

function drawAnnotation(
  ctx: CanvasRenderingContext2D,
  a: DiagramAnnotation,
  nodes: Map<string, DiagramNode>,
  occupied: Array<{ x: number; y: number; w: number; h: number }>,
  fallbackY: number,
): void {
  const style = ANN_STYLE[a.kind ?? "note"]!;
  ctx.font = `11px ${SANS}`;
  const lines = wrapLines(ctx, a.text, 220, 3);
  const boxW = 240;
  const boxH = 16 + lines.length * 15;
  let bx = 24;
  let by = 60;
  const target = a.target ? nodes.get(a.target) : undefined;
  const tb = target ? nodeBox(target, nodes) : undefined;
  if (tb) {
    // kandidat: kanan, bawah, kiri, atas node (jarak 26).
    const cands: Array<[number, number]> = [
      [tb.x + tb.w + 26, tb.y],
      [tb.x, tb.y + tb.h + 26],
      [tb.x - boxW - 26, tb.y],
      [tb.x, tb.y - boxH - 26],
    ];
    let placed = false;
    for (const [cx, cy] of cands) {
      const inCanvas = cx >= 8 && cy >= 8 && cx + boxW <= 19200 && cy + boxH <= 19200;
      if (!inCanvas) continue;
      const hits = occupied.some((o) => cx < o.x + o.w + 8 && o.x < cx + boxW + 8 && cy < o.y + o.h + 8 && o.y < cy + boxH + 8);
      if (!hits) {
        bx = cx;
        by = cy;
        placed = true;
        break;
      }
    }
    if (!placed) {
      bx = tb.x;
      by = tb.y + tb.h + 26;
    }
    // leader line dari sisi node ke kotak.
    ctx.strokeStyle = style.color;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const sx = bx >= tb.x + tb.w ? tb.x + tb.w : bx + boxW / 2 < tb.x ? tb.x : tb.x + tb.w / 2;
    const sy = bx >= tb.x + tb.w || bx + boxW / 2 < tb.x ? tb.y + tb.h / 2 : by < tb.y ? tb.y : tb.y + tb.h;
    ctx.moveTo(sx, sy);
    ctx.lineTo(bx + boxW / 2, by < tb.y ? by + boxH : by + boxH / 2 > tb.y + tb.h ? by : by + boxH / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // tanpa target: strip kiri-bawah (naik per annotation).
    bx = 24;
    by = Math.max(60, fallbackY);
  }
  // kotak callout: border kiri tebal warna kind + tag kecil.
  ctx.fillStyle = "rgba(33,33,33,0.92)";
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = style.color;
  ctx.fillRect(bx, by, 3, boxH);
  ctx.font = `700 10px ${SANS}`;
  ctx.fillText(style.tag, bx + 10, by + 15);
  ctx.fillStyle = C.text2;
  ctx.font = `11px ${SANS}`;
  let ly = by + 15;
  for (const ln of lines) {
    ctx.fillText(ln, bx + 24, ly);
    ly += 15;
  }
  occupied.push({ x: bx, y: by, w: boxW, h: boxH });
}

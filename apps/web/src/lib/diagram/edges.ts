"use client";
// D174/D176: renderer edge (connector system spec 4.2). Routing:
// straight / ortho (elbow membulat) / curve (bezier). D176: anchor di
// MIDPOINT SISI node yang saling menghadap (bukan iris center-line) +
// ortho 3-segmen (masuk-horiz, jog, keluar-horiz) dengan pemilihan titik
// jog yang menghindari node lain (obstacle scoring) — edge jadi rapi,
// tidak menekuk banyak dan tidak tertelan node perantara.
// Rel semantik menentukan warna + dash + label default (spec 6.1/9.1);
// label pill anti-overlap vs node. Annotation (D176) BUKAN lagi callout
// selalu-tampil: jadi marker kecil di node target (hover → tooltip di
// DiagramTab) + notes strip saat export PNG (render.ts).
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

/** Warna + label tag annotation (dipakai marker canvas, tooltip web,
 *  notes strip export). */
export const ANN_STYLE: Record<string, { color: string; tag: string }> = {
  note: { color: C.edgeLabel, tag: "NOTE" },
  warning: { color: C.warn, tag: "WARNING" },
  insight: { color: C.insight, tag: "INSIGHT" },
};

interface Pt {
  x: number;
  y: number;
}

/** Annotation dikelompokkan per target node (hit-test tooltip + marker). */
export function annotationsByTarget(doc: DiagramDoc): Map<string, DiagramAnnotation[]> {
  const m = new Map<string, DiagramAnnotation[]>();
  for (const a of doc.annotations ?? []) {
    if (!a.target) continue;
    m.set(a.target, [...(m.get(a.target) ?? []), a]);
  }
  return m;
}

/** Marker annotation: lingkaran kecil di pojok kanan-atas node target
 *  (jumlah catatan; warna kind pertama). Pengganti callout selalu-tampil
 *  (D176): catatan tampil saat hover (tooltip) / notes strip export. */
export function drawAnnotationMarkers(
  ctx: CanvasRenderingContext2D,
  doc: DiagramDoc,
  nodes: Map<string, DiagramNode>,
): void {
  const grouped = annotationsByTarget(doc);
  if (grouped.size === 0) return;
  for (const [target, anns] of grouped) {
    const n = nodes.get(target);
    const b = n ? nodeBox(n, nodes) : null;
    if (!b) continue;
    const cx = b.x + b.w - 10;
    const cy = b.y - 10;
    const style = ANN_STYLE[anns[0]?.kind ?? "note"]!;
    ctx.fillStyle = C.card;
    ctx.strokeStyle = style.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = style.color;
    ctx.font = `700 10px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(anns.length > 1 ? `${anns.length}` : style.tag.slice(0, 1).toLowerCase(), cx, cy + 0.5);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }
}

/** Apakah segmen (x1,y1)-(x2,y2) menabrak kotak (slack px). */
function segHitsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  b: { x: number; y: number; w: number; h: number },
  slack = 4,
): boolean {
  // segmen axis-aligned saja (ortho) — cukup utk scoring.
  if (x1 === x2) {
    const [y0, y1_] = y1 < y2 ? [y1, y2] : [y2, y1];
    return b.x - slack < x1 && x1 < b.x + b.w + slack && y0 < b.y + b.h - slack && b.y < y1_ + slack;
  }
  if (y1 === y2) {
    const [x0, x1_] = x1 < x2 ? [x1, x2] : [x2, x1];
    return b.y - slack < y1 && y1 < b.y + b.h + slack && x0 < b.x + b.w - slack && b.x < x1_ + slack;
  }
  return false;
}

/** Skor obstacle: berapa node (non-group) dilintasi segmen jog. */
function jogScore(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  boxes: Map<string, { x: number; y: number; w: number; h: number }>,
  skip: Set<string>,
  nodes: Map<string, DiagramNode>,
): number {
  let hits = 0;
  for (const [id, b] of boxes.entries()) {
    if (skip.has(id)) continue;
    if (nodes.get(id)?.type === "group") continue; // kontainer boleh dilintasi
    if (segHitsBox(ax, ay, bx, by, b)) hits++;
  }
  return hits;
}

interface PathPlan {
  pts: Pt[];
  /** polyline arc-length mid utk label. */
}

/** Rencana path edge berdasar anchor + obstacle (D176). */
function planEdge(
  e: DiagramEdge,
  ab: { x: number; y: number; w: number; h: number },
  bb: { x: number; y: number; w: number; h: number },
  nodes: Map<string, DiagramNode>,
): PathPlan {
  const acx = ab.x + ab.w / 2;
  const acy = ab.y + ab.h / 2;
  const bcx = bb.x + bb.w / 2;
  const bcy = bb.y + bb.h / 2;
  const dx = bcx - acx;
  const dy = bcy - acy;
  const routing = e.routing ?? "straight";
  // anchor: midpoint sisi yang saling menghadap (axis dominan).
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const p1: Pt = horizontal
    ? { x: dx > 0 ? ab.x + ab.w : ab.x, y: acy }
    : { x: acx, y: dy > 0 ? ab.y + ab.h : ab.y };
  const p2: Pt = horizontal
    ? { x: dx > 0 ? bb.x : bb.x + bb.w, y: bcy }
    : { x: bcx, y: dy > 0 ? bb.y : bb.y + bb.h };
  if (routing === "straight") return { pts: [p1, p2] };
  if (routing === "curve") {
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const ddx = p2.x - p1.x;
    const ddy = p2.y - p1.y;
    const len = Math.hypot(ddx, ddy) || 1;
    const off = Math.min(44, len * 0.18);
    return { pts: [p1, { x: mx - (ddy / len) * off, y: my + (ddx / len) * off }, p2] };
  }
  // ortho: 3 segmen (keluar anchor → jog → masuk anchor), sudut membulat.
  const boxes = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (const [id, n] of nodes) {
    const b = nodeBox(n, nodes);
    if (b) boxes.set(id, b);
  }
  const skip = new Set([e.from, e.to]);
  let c1: Pt;
  let c2: Pt;
  if (horizontal) {
    // jog vertikal di x=m; kandidat: tengah, dekat A, dekat B (pilih yang
    // paling sedikit melintasi node lain).
    const mids = [(p1.x + p2.x) / 2];
    const step = 24;
    mids.push(dx > 0 ? p1.x + step : p1.x - step);
    mids.push(dx > 0 ? p2.x - step : p2.x + step);
    let best = mids[0]!;
    let bestScore = jogScore(best, p1.y, best, p2.y, boxes, skip, nodes);
    for (const m of mids.slice(1)) {
      const s = jogScore(m, p1.y, m, p2.y, boxes, skip, nodes);
      if (s < bestScore) {
        bestScore = s;
        best = m;
      }
    }
    c1 = { x: best, y: p1.y };
    c2 = { x: best, y: p2.y };
  } else {
    const mids = [(p1.y + p2.y) / 2];
    const step = 24;
    mids.push(dy > 0 ? p1.y + step : p1.y - step);
    mids.push(dy > 0 ? p2.y - step : p2.y + step);
    let best = mids[0]!;
    let bestScore = jogScore(p1.x, best, p2.x, best, boxes, skip, nodes);
    for (const m of mids.slice(1)) {
      const s = jogScore(p1.x, m, p2.x, m, boxes, skip, nodes);
      if (s < bestScore) {
        bestScore = s;
        best = m;
      }
    }
    c1 = { x: p1.x, y: best };
    c2 = { x: p2.x, y: best };
  }
  return { pts: [p1, c1, c2, p2] };
}

/** Bangun path canvas dari rencana (elbow membulat via arcTo). */
function strokePath(ctx: CanvasRenderingContext2D, plan: PathPlan): void {
  const pts = plan.pts;
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1]!.x, pts[1]!.y);
    return;
  }
  if (pts.length === 3) {
    // curve: quadratic lewat control point.
    ctx.quadraticCurveTo(pts[1]!.x, pts[1]!.y, pts[2]!.x, pts[2]!.y);
    return;
  }
  // ortho 3 segmen: dua elbow membulat (arcTo) bila segmen cukup panjang.
  const [p1, c1, c2, p2] = [pts[0]!, pts[1]!, pts[2]!, pts[3]!];
  const r = 8;
  const d1 = Math.hypot(c1.x - p1.x, c1.y - p1.y);
  const d2 = Math.hypot(c2.x - c1.x, c2.y - c1.y);
  const d3 = Math.hypot(p2.x - c2.x, p2.y - c2.y);
  if (d2 < 1 || (d1 < 1 && d3 < 1)) {
    // sejajar: garis lurus saja.
    ctx.lineTo(p2.x, p2.y);
    return;
  }
  if (d1 > r && d2 > r) ctx.arcTo(c1.x, c1.y, c2.x, c2.y, r);
  else ctx.lineTo(c1.x, c1.y);
  if (d2 > r && d3 > r) ctx.arcTo(c2.x, c2.y, p2.x, p2.y, r);
  else ctx.lineTo(c2.x, c2.y);
  ctx.lineTo(p2.x, p2.y);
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

/** Titik tengah polyline berdasar panjang busur (label selalu di tengah
 *  jalan, bukan tengah bbox). */
function pathMid(pts: Pt[]): Pt {
  if (pts.length === 2) return { x: (pts[0]!.x + pts[1]!.x) / 2, y: (pts[0]!.y + pts[1]!.y) / 2 };
  if (pts.length === 3) return { x: (pts[0]!.x + 2 * pts[1]!.x + pts[2]!.x) / 4, y: (pts[0]!.y + 2 * pts[1]!.y + pts[2]!.y) / 4 };
  const segs: Array<{ a: Pt; b: Pt; len: number }> = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.y - pts[i]!.y);
    segs.push({ a: pts[i]!, b: pts[i + 1]!, len });
    total += len;
  }
  let target = total / 2;
  for (const s of segs) {
    if (target <= s.len) {
      const t = s.len === 0 ? 0 : target / s.len;
      return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
    }
    target -= s.len;
  }
  return pts[pts.length - 1]!;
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
  const plan = planEdge(e, ab, bb, nodes);
  const p1 = plan.pts[0]!;
  const p2 = plan.pts[plan.pts.length - 1]!;
  // styling: rel semantik > field eksplisit > default v1.
  const rel = e.rel ? EDGE_REL_STYLE[e.rel] : null;
  const color = e.color ?? rel?.color ?? C.edge;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = e.width ?? (e.rel ? 2 : 1.5);
  const dash = rel?.dash ?? (e.kind === "dashed" ? [6, 4] : null);
  if (dash) ctx.setLineDash(dash);
  strokePath(ctx, plan);
  ctx.stroke();
  ctx.setLineDash([]);
  if (e.kind !== "line" || e.rel) {
    const from = plan.pts.length >= 2 ? plan.pts[plan.pts.length - 2]! : p1;
    arrowHead(ctx, p2, from, color);
    if (e.both) arrowHead(ctx, p1, plan.pts[1] ?? p2, color);
  }
  // label: eksplisit > rel (default semantic). Pill bg supaya terbaca
  // menimpa garis; posisi anti-overlap vs node lain (offset tegak lurus).
  const label = e.label ?? e.rel;
  if (label) {
    const mid = pathMid(plan.pts);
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

/** Estimasi tinggi notes strip annotation saat export (dipakai render.ts
 *  utk memperluas bounds export — tidak ada lagi konten kepotong). */
export function annotationStripHeight(ctx: CanvasRenderingContext2D, doc: DiagramDoc, w: number): number {
  const anns = doc.annotations ?? [];
  if (anns.length === 0) return 0;
  ctx.font = `11px ${SANS}`;
  let h = 30; // header NOTES
  for (const a of anns) {
    const lines = wrapLines(ctx, a.text, Math.max(120, w - 96), 5);
    h += 8 + Math.max(16, lines.length * 15);
  }
  return h + 14;
}

/** Notes strip export: daftar annotation di bawah diagram (PNG statis
 *  tidak punya hover — catatan tidak boleh kepotong/menimpa konten). */
export function drawAnnotationStrip(
  ctx: CanvasRenderingContext2D,
  doc: DiagramDoc,
  nodes: Map<string, DiagramNode>,
  y0: number,
  w: number,
): number {
  const anns = doc.annotations ?? [];
  if (anns.length === 0) return y0;
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(24, y0);
  ctx.lineTo(w - 24, y0);
  ctx.stroke();
  ctx.fillStyle = C.dim;
  ctx.font = `700 10px ${SANS}`;
  ctx.fillText("NOTES", 24, y0 + 20);
  let ly = y0 + 34;
  ctx.font = `11px ${SANS}`;
  for (const a of anns) {
    const style = ANN_STYLE[a.kind ?? "note"]!;
    const target = a.target ? nodes.get(a.target) : undefined;
    const tTitle =
      target && "title" in target && target.title ? ` — ${target.title}` : target ? ` — ${target.id}` : "";
    // target title ikut di-wrap (bukan disambung liar di ujung baris).
    const lines = wrapLines(ctx, a.text + tTitle, Math.max(120, w - 96), 6);
    // tag berwarna + teks catatan (baris pertama menyambung tag).
    ctx.fillStyle = style.color;
    ctx.font = `700 10px ${SANS}`;
    const tagW = ctx.measureText(style.tag).width;
    ctx.fillText(style.tag, 28, ly + 11);
    ctx.fillStyle = C.text2;
    ctx.font = `11px ${SANS}`;
    const tx = 28 + tagW + 8;
    const ty = ly + 11;
    ctx.fillText(lines[0] ?? "", tx, ty);
    for (let i = 1; i < lines.length; i++) {
      ctx.fillText(lines[i]!, 28, ty + i * 15);
    }
    ly += Math.max(16, lines.length * 15) + 8;
  }
  return ly;
}

"use client";
// D174: renderer shape (7 bentuk flowchart), timeline (gantt ringkas),
// dan group (kontainer semantik). Label di tengah shape; group digambar
// dari bbox children (idempotent terhadap layout).
import type { DiagramNode } from "@yuika/core/diagram";
import { C, SANS, fmtValue, nodeBox, wrapLines } from "./shared";
import { cardChrome } from "./nodes";

const SHAPE_PAD = 10;

/** Path bentuk (mengisi current path; caller fill+stroke). */
function shapePath(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.beginPath();
  switch (kind) {
    case "circle":
      ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case "diamond":
      ctx.moveTo(cx, y + 6);
      ctx.lineTo(x + w - 6, cy);
      ctx.lineTo(cx, y + h - 6);
      ctx.lineTo(x + 6, cy);
      ctx.closePath();
      break;
    case "hexagon": {
      const k = Math.min(18, w / 4);
      ctx.moveTo(x + k, y);
      ctx.lineTo(x + w - k, y);
      ctx.lineTo(x + w, cy);
      ctx.lineTo(x + w - k, y + h);
      ctx.lineTo(x + k, y + h);
      ctx.lineTo(x, cy);
      ctx.closePath();
      break;
    }
    case "cylinder": {
      const ry = Math.min(10, h / 6);
      ctx.moveTo(x, y + ry);
      ctx.ellipse(cx, y + ry, w / 2, ry, 0, Math.PI, 0);
      ctx.lineTo(x + w, y + h - ry);
      ctx.ellipse(cx, y + h - ry, w / 2, ry, 0, 0, Math.PI);
      ctx.closePath();
      break;
    }
    case "document": {
      const wave = Math.min(12, h / 8);
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h - wave);
      ctx.bezierCurveTo(x + (w * 3) / 4, y + h - wave * 2.4, x + w / 4, y + h + wave * 0.4, x, y + h - wave);
      ctx.closePath();
      break;
    }
    case "parallelogram": {
      const sk = Math.min(24, w / 5);
      ctx.moveTo(x + sk, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - sk, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      break;
    }
    default: // rect
      ctx.roundRect(x, y, w, h, 8);
  }
}

export function drawShape(ctx: CanvasRenderingContext2D, n: Extract<DiagramNode, { type: "shape" }>): void {
  const x = n.x ?? 0;
  const y = n.y ?? 0;
  const w = n.w ?? 0;
  const h = n.h ?? 0;
  const card = n.style !== "plain";
  ctx.strokeStyle = C.edgeLabel;
  ctx.lineWidth = 1.5;
  ctx.fillStyle = card ? C.card : "rgba(26,26,26,0.4)";
  shapePath(ctx, n.shapeKind, x, y, w, h);
  ctx.fill();
  ctx.stroke();
  if (n.label) {
    ctx.fillStyle = C.text;
    ctx.font = `600 12px ${SANS}`;
    const lines = wrapLines(ctx, n.label, w - SHAPE_PAD * 2 - (n.shapeKind === "parallelogram" ? 24 : 0), 3);
    const cy = y + h / 2;
    let ly = cy - ((lines.length - 1) * 15) / 2 + 4;
    for (const ln of lines) {
      ctx.fillText(ln, x + w / 2 - ctx.measureText(ln).width / 2, ly);
      ly += 15;
    }
  }
  if (n.title) {
    ctx.fillStyle = C.dim;
    ctx.font = `11px ${SANS}`;
    ctx.fillText(n.title, x + 2, y - 6);
  }
}

/** Timeline/gantt ringkas (spec 3.5): kolom label kiri, area bar kanan;
 *  baris = aktivitas (progress overlay), milestone = diamond, sumbu
 *  numerik bawah + tick. */
export function drawTimeline(ctx: CanvasRenderingContext2D, n: Extract<DiagramNode, { type: "timeline" }>): void {
  const { tx, ty, tw } = cardChrome(ctx, n, C.card);
  const bottom = (n.y ?? 0) + (n.h ?? 0);
  const h = bottom - 14 - ty;
  const labelW = Math.min(140, tw * 0.28);
  const barX = tx + labelW + 10;
  const barW = tw - labelW - 10;
  const axisH = 20;
  const rowsH = h - axisH;
  // rentang waktu: eksplisit atau auto dari data.
  let t0 = n.timeStart ?? Infinity;
  let t1 = n.timeEnd ?? -Infinity;
  for (const r of n.rows) {
    t0 = Math.min(t0, r.start, r.end);
    t1 = Math.max(t1, r.end, r.start);
    for (const m of r.milestones ?? []) {
      t0 = Math.min(t0, m.at);
      t1 = Math.max(t1, m.at);
    }
  }
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) {
    t0 = 0;
    t1 = 1;
  }
  const toX = (t: number): number => barX + ((t - t0) / (t1 - t0)) * barW;
  const rh = Math.max(18, Math.min(36, rowsH / n.rows.length));
  // baris
  ctx.font = `11px ${SANS}`;
  n.rows.forEach((r, i) => {
    const ry = ty + i * rh;
    if (r.label) {
      ctx.fillStyle = C.text2;
      const ln = wrapLines(ctx, r.label, labelW - 6, 2);
      ctx.fillText(ln[0] ?? "", tx, ry + rh / 2 + 2);
      if (ln[1]) {
        ctx.fillStyle = C.dim;
        ctx.font = `9.5px ${SANS}`;
        ctx.fillText(ln[1], tx, ry + rh / 2 + 12);
        ctx.font = `11px ${SANS}`;
      }
    }
    const bx = toX(r.start);
    const bw = Math.max(4, toX(r.end) - bx);
    const by = ry + 7;
    const bh = Math.max(8, rh - 16);
    ctx.fillStyle = "rgba(0,124,247,0.28)";
    ctx.strokeStyle = C.accentSoft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 4);
    ctx.fill();
    ctx.stroke();
    if (r.progress !== undefined && r.progress > 0) {
      ctx.fillStyle = C.accent;
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(3, (bw * r.progress) / 100), bh, 4);
      ctx.fill();
    }
    for (const m of r.milestones ?? []) {
      const mx = toX(m.at);
      const my = by + bh / 2;
      const color = m.kind === "deadline" ? C.neg : m.kind === "today" ? "#ffffff" : C.accent;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(mx, my - 6);
      ctx.lineTo(mx + 6, my);
      ctx.lineTo(mx, my + 6);
      ctx.lineTo(mx - 6, my);
      ctx.closePath();
      ctx.fill();
      if (m.label) {
        ctx.fillStyle = C.dim;
        ctx.font = `9.5px ${SANS}`;
        const up = i % 2 === 0;
        ctx.fillText(m.label, mx - ctx.measureText(m.label).width / 2, up ? my - 10 : my + 16);
      }
    }
  });
  // sumbu: 4 tick vertikal + label numerik + unit.
  const axisY = ty + rowsH;
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.font = `9.5px ${SANS}`;
  for (let i = 0; i <= 4; i++) {
    const t = t0 + ((t1 - t0) * i) / 4;
    const gx = toX(t);
    ctx.beginPath();
    ctx.moveTo(gx, ty);
    ctx.lineTo(gx, axisY);
    ctx.stroke();
    ctx.fillStyle = C.dim;
    const lbl = fmtValue(Math.round(t * 100) / 100, n.unit);
    ctx.fillText(lbl, gx - ctx.measureText(lbl).width / 2, axisY + 14);
  }
}

/** Group: kotak putus-putus melingkupi bbox children + chip judul. */
export function drawGroup(
  ctx: CanvasRenderingContext2D,
  n: Extract<DiagramNode, { type: "group" }>,
  all: Map<string, DiagramNode>,
): void {
  const b = nodeBox(n, all);
  if (!b) return;
  ctx.fillStyle = "rgba(255,255,255,0.02)";
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  if (n.label) {
    ctx.font = `600 11px ${SANS}`;
    const tw = ctx.measureText(n.label).width;
    ctx.fillStyle = "#262626";
    ctx.beginPath();
    ctx.roundRect(b.x + 10, b.y + 8, tw + 14, 20, 6);
    ctx.fill();
    ctx.fillStyle = C.text2;
    ctx.fillText(n.label, b.x + 17, b.y + 22);
  }
  if (n.description) {
    ctx.fillStyle = C.dim;
    ctx.font = `10px ${SANS}`;
    ctx.fillText(n.description, b.x + 12, b.y + b.h - 8);
  }
}

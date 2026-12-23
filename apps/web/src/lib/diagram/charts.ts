"use client";
// D174/D228: renderer chart — 19 chartKind (bar, line, pie, donut, area,
// stacked-bar, waterfall, lollipop, scatter, heatmap, funnel, bullet).
// Semua di area kartu (cardChrome). Pilihan semantik mengikuti spec 2.1
// (bentuk visual mengikuti makna informasi): perbandingan → bar/lollipop/
// stacked; tren → line/area; komposisi → pie/donut; kontribusi → waterfall;
// hubungan → scatter/heatmap; tahapan → funnel; target → bullet.
// Data label + garis referensi (target/threshold) + unit konsisten.
import type { DiagramNode } from "@yuika/core/diagram";
import { C, CHART_COLORS, SANS, fmtValue, wrapLines } from "./shared";
import { cardChrome } from "./nodes";
// D228: kind baru dipisah file (boundary P2-QUA-1 <800 baris).
import { drawStatsChart } from "./charts-stats";
import { drawFlowChart } from "./charts-flow";

type ChartNode = Extract<DiagramNode, { type: "chart" }>;

export function drawChart(ctx: CanvasRenderingContext2D, n: ChartNode): void {
  const card = n.style !== "plain";
  const { tx, ty, tw } = cardChrome(ctx, n, card ? C.card : C.cardPlain);
  const h = (n.y ?? 0) + (n.h ?? 0) - 14 - ty;
  const unit = n.unit;
  switch (n.chartKind) {
    case "pie":
    case "donut":
      drawPie(ctx, n, tx, ty, tw, h, unit);
      break;
    case "line":
    case "area":
      drawLine(ctx, n, tx, ty, tw, h, unit);
      break;
    case "waterfall":
      drawWaterfall(ctx, n, tx, ty, tw, h, unit);
      break;
    case "lollipop":
      drawLollipop(ctx, n, tx, ty, tw, h, unit, Math.max(0.001, ...seriesVals(n)));
      break;
    case "scatter":
      drawScatter(ctx, n, tx, ty, tw, h);
      break;
    case "heatmap":
      drawHeatmap(ctx, n, tx, ty, tw, h);
      break;
    case "funnel":
      drawFunnel(ctx, n, tx, ty, tw, h, unit);
      break;
    case "bullet":
      drawBullet(ctx, n, tx, ty, tw, h, unit);
      break;
    case "stacked-bar":
      drawStackedBar(ctx, n, tx, ty, tw, h, unit);
      break;
    case "radar":
    case "histogram":
    case "box-plot":
    case "treemap":
    case "cohort":
    case "geo":
      drawStatsChart(ctx, n, tx, ty, tw, h, unit);
      break;
    case "sankey":
    case "network":
      drawFlowChart(ctx, n, tx, ty, tw, h, unit);
      break;
    default: // bar
      drawBar(ctx, n, tx, ty, tw, h, unit, Math.max(0.001, ...seriesVals(n)));
      break;
  }
}

function seriesVals(n: ChartNode): number[] {
  return (n.series ?? []).flatMap((s) => s.values);
}

/** Area plot chart (v/h) + grid + axis labels + data label optional. */
function plotArea(n: ChartNode, tx: number, ty: number, tw: number, h: number, horizontal: boolean): { x0: number; y0: number; pw: number; ph: number } {
  const padB = 16;
  const gh = h - padB - 8;
  if (horizontal) return { x0: tx + 56, y0: ty + 4, pw: tw - 62, ph: gh };
  return { x0: tx + 4, y0: ty + 4, pw: tw - 12, ph: gh };
}

function drawAxisTitles(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number): void {
  if (!n.axisLabels?.x && !n.axisLabels?.y) return;
  ctx.fillStyle = C.dim;
  ctx.font = `10px ${SANS}`;
  if (n.axisLabels?.x) {
    ctx.fillText(n.axisLabels.x, tx + tw / 2 - ctx.measureText(n.axisLabels.x).width / 2, ty + h + 26);
  }
  if (n.axisLabels?.y) {
    ctx.save();
    ctx.translate(tx + 3, ty + 12);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(n.axisLabels.y, -ctx.measureText(n.axisLabels.y).width / 2, 0);
    ctx.restore();
  }
}

function drawCatLabels(ctx: CanvasRenderingContext2D, cats: string[], x0: number, step: number, y: number): void {
  ctx.fillStyle = C.dim;
  ctx.font = `10px ${SANS}`;
  cats.forEach((c, i) => {
    const ln = wrapLines(ctx, c, Math.max(24, step - 6), 1)[0] ?? c;
    ctx.fillText(ln, x0 + i * step - ctx.measureText(ln).width / 2, y + 8);
  });
}

/** Garis referensi (target/rata-rata) — dashed amber + label kecil. */
function drawReference(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  plot: { x0: number; y0: number; pw: number; ph: number },
  vToY: (v: number) => number,
): void {
  const ref = n.reference;
  if (!ref) return;
  const y = vToY(ref.value);
  if (y < plot.y0 || y > plot.y0 + plot.ph) return;
  ctx.strokeStyle = C.warn;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plot.x0, y);
  ctx.lineTo(plot.x0 + plot.pw, y);
  ctx.stroke();
  ctx.setLineDash([]);
  if (ref.label) {
    ctx.fillStyle = C.warn;
    ctx.font = `9.5px ${SANS}`;
    ctx.fillText(ref.label, plot.x0 + plot.pw - ctx.measureText(ref.label).width - 2, y - 4);
  }
}

function drawBar(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number, unit?: string, maxV = 1): void {
  const cats = n.categories ?? n.series?.[0]?.values.map((_, i) => String(i + 1)) ?? [];
  const series = n.series ?? [];
  if (n.horizontal) {
    const plot = plotArea(n, tx, ty, tw, h, true);
    const nCat = Math.max(1, cats.length || series[0]?.values.length || 1);
    const rowH = plot.ph / nCat;
    cats.forEach((c, ci) => {
      series.forEach((s, si) => {
        const v = s.values[ci] ?? 0;
        const bw = (v / maxV) * plot.pw;
        ctx.fillStyle = CHART_COLORS[si % CHART_COLORS.length]!;
        ctx.beginPath();
        ctx.roundRect(plot.x0, plot.y0 + ci * rowH + 4, Math.max(0, bw), Math.max(4, rowH - 10), [0, 3, 3, 0] as unknown as number);
        ctx.fill();
        if (n.showValues && rowH > 20) {
          ctx.fillStyle = C.text2;
          ctx.font = `9.5px ${SANS}`;
          ctx.fillText(fmtValue(v, unit), plot.x0 + bw + 5, plot.y0 + ci * rowH + rowH / 2 + 2);
        }
      });
      ctx.fillStyle = C.dim;
      ctx.font = `10px ${SANS}`;
      const ln = wrapLines(ctx, c, 52, 1)[0] ?? c;
      ctx.fillText(ln, tx + 50 - ctx.measureText(ln).width, plot.y0 + ci * rowH + rowH / 2 + 2);
    });
    return;
  }
  const padB = cats.length ? 16 : 4;
  const gh = h - padB - 8;
  const nCat = Math.max(1, cats.length || Math.max(...series.map((s) => s.values.length)));
  const slot = (tw - 12) / nCat;
  const barW = Math.min(34, (slot * 0.7) / Math.max(1, series.length));
  cats.forEach((_, ci) => {
    const slotX = tx + 6 + ci * slot;
    series.forEach((s, si) => {
      const v = s.values[ci] ?? 0;
      const bh = (v / maxV) * gh;
      ctx.fillStyle = CHART_COLORS[si % CHART_COLORS.length]!;
      ctx.beginPath();
      ctx.roundRect(
        slotX + (slot - barW * series.length) / 2 + si * barW,
        ty + 4 + gh - bh,
        barW - 2,
        Math.max(0, bh),
        [3, 3, 0, 0] as unknown as number,
      );
      ctx.fill();
      if (n.showValues && slot > 34 && series.length === 1) {
        ctx.fillStyle = C.text2;
        ctx.font = `9.5px ${SANS}`;
        const lbl = fmtValue(v, unit);
        ctx.fillText(lbl, slotX + slot / 2 - ctx.measureText(lbl).width / 2, ty + gh - bh - 4);
      }
    });
  });
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx + 4, ty + 4 + gh);
  ctx.lineTo(tx + tw - 8, ty + 4 + gh);
  ctx.stroke();
  drawReference(ctx, n, { x0: tx + 4, y0: ty + 4, pw: tw - 12, ph: gh }, (v) => ty + 4 + gh - (v / maxV) * gh);
  drawCatLabels(ctx, cats, tx + 6 + slot / 2, slot, ty + 4 + gh);
  drawAxisTitles(ctx, n, tx, ty, tw, h);
}

function drawStackedBar(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number, unit?: string): void {
  const series = n.series ?? [];
  const cats = n.categories ?? series[0]?.values.map((_, i) => String(i + 1)) ?? [];
  const totals = cats.map((_, ci) => series.reduce((a, s) => a + (s.values[ci] ?? 0), 0));
  const maxTotal = Math.max(0.001, ...totals);
  const padB = cats.length ? 16 : 4;
  const gh = h - padB - 8;
  const slot = (tw - 12) / Math.max(1, cats.length);
  const barW = Math.min(44, slot * 0.6);
  cats.forEach((_, ci) => {
    const bx = tx + 6 + ci * slot + (slot - barW) / 2;
    let acc = 0;
    series.forEach((s, si) => {
      const v = s.values[ci] ?? 0;
      const segH = (v / maxTotal) * gh;
      ctx.fillStyle = CHART_COLORS[si % CHART_COLORS.length]!;
      ctx.beginPath();
      ctx.roundRect(bx, ty + 4 + gh - acc - segH, barW, Math.max(0, segH), 0);
      ctx.fill();
      acc += segH;
    });
    if (n.showValues) {
      ctx.fillStyle = C.text2;
      ctx.font = `9.5px ${SANS}`;
      const lbl = fmtValue(totals[ci] ?? 0, unit);
      ctx.fillText(lbl, bx + barW / 2 - ctx.measureText(lbl).width / 2, ty + gh - acc - 4);
    }
  });
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx + 4, ty + 4 + gh);
  ctx.lineTo(tx + tw - 8, ty + 4 + gh);
  ctx.stroke();
  drawCatLabels(ctx, cats, tx + 6 + slot / 2, slot, ty + 4 + gh);
  drawAxisTitles(ctx, n, tx, ty, tw, h);
}

function drawLine(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number, unit?: string): void {
  const series = n.series ?? [];
  const cats = n.categories ?? series[0]?.values.map((_, i) => String(i + 1)) ?? [];
  const padB = cats.length ? 16 : 4;
  const gh = h - padB - 8;
  const gx = tx + 4;
  const gy = ty + 4;
  const maxV = Math.max(0.001, ...series.flatMap((s) => s.values));
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx + tw - 12, gy);
  ctx.moveTo(gx, gy + gh);
  ctx.lineTo(gx + tw - 12, gy + gh);
  ctx.stroke();
  series.forEach((s, si) => {
    const color = CHART_COLORS[si % CHART_COLORS.length]!;
    const nPts = Math.max(...series.map((ss) => ss.values.length), 1);
    const stepX = nPts > 1 ? (tw - 12) / (nPts - 1) : 0;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.values.forEach((v, i) => {
      const px = gx + 6 + i * stepX;
      const py = gy + gh - (v / maxV) * gh;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    if (n.chartKind === "area") {
      ctx.fillStyle = `${color}2e`;
      ctx.beginPath();
      s.values.forEach((v, i) => {
        const px = gx + 6 + i * stepX;
        const py = gy + gh - (v / maxV) * gh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.lineTo(gx + 6 + (s.values.length - 1) * stepX, gy + gh);
      ctx.lineTo(gx + 6, gy + gh);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = color;
    s.values.forEach((v, i) => {
      const px = gx + 6 + i * stepX;
      const py = gy + gh - (v / maxV) * gh;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
      if (n.showValues && s.values.length <= 8) {
        ctx.fillStyle = C.text2;
        ctx.font = `9px ${SANS}`;
        const lbl = fmtValue(v, unit);
        ctx.fillText(lbl, px - ctx.measureText(lbl).width / 2, py - 7);
        ctx.fillStyle = color;
      }
    });
  });
  drawReference(ctx, n, { x0: gx, y0: gy, pw: tw - 12, ph: gh }, (v) => gy + gh - (v / maxV) * gh);
  const nPts = Math.max(...series.map((ss) => ss.values.length), 1);
  const stepX = nPts > 1 ? (tw - 12) / (nPts - 1) : 0;
  drawCatLabels(ctx, cats, gx + 6, stepX, gy + gh);
  drawAxisTitles(ctx, n, tx, ty, tw, h);
  void unit;
}

function drawPie(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number, unit?: string): void {
  const vals = n.series?.[0]?.values ?? [];
  const total = vals.reduce((a, b) => a + b, 0) || 1;
  const pr = Math.min(tw, h) / 2 - 4;
  const cx = tx + tw / 2;
  const cy = ty + h / 2;
  const hole = n.chartKind === "donut";
  let ang = -Math.PI / 2;
  vals.forEach((v, i) => {
    const a = (v / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, pr, ang, ang + a);
    ctx.closePath();
    ctx.fillStyle = CHART_COLORS[i % CHART_COLORS.length]!;
    ctx.fill();
    if (v / total >= 0.08) {
      const mid = ang + a / 2;
      ctx.fillStyle = "#0a0a0a";
      ctx.font = `600 10px ${SANS}`;
      const lbl = `${Math.round((v / total) * 100)}%`;
      const rr = hole ? pr * 0.82 : pr * 0.65;
      ctx.fillText(lbl, cx + Math.cos(mid) * rr - 10, cy + Math.sin(mid) * rr + 3);
    }
    ang += a;
  });
  if (hole) {
    ctx.fillStyle = C.card;
    ctx.beginPath();
    ctx.arc(cx, cy, pr * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.font = `700 15px ${SANS}`;
    const lbl = fmtValue(Math.round(total * 10) / 10, unit);
    ctx.fillText(lbl, cx - ctx.measureText(lbl).width / 2, cy + 5);
  }
}

/** Waterfall: values[0] = nilai awal (absolut); sisanya delta (+ hijau,
 *  - merah). Bar TERAKHIR dengan kategori "total"/"end"/"net" (case-
 *  insensitive) digambar absolut sebagai nilai akhir. Konektor dashed
 *  antar bar + label nilai. */
function drawWaterfall(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number, unit?: string): void {
  const vals = n.series?.[0]?.values ?? [];
  const cats = n.categories ?? vals.map((_, i) => (i === 0 ? "start" : `d${i}`));
  // kumulatif: awal absolut + delta berikutnya; bar "total" = absolut.
  const isTotalIdx = (i: number): boolean =>
    i === vals.length - 1 && /^(total|end|net)/i.test(cats[i] ?? "");
  const cum: number[] = [];
  vals.forEach((v, i) => {
    cum.push(i === 0 || isTotalIdx(i) ? v : (cum[i - 1] ?? 0) + v);
  });
  const start = vals[0] ?? 0;
  const end = isTotalIdx(vals.length - 1) ? vals[vals.length - 1]! : cum[cum.length - 1] ?? start;
  const maxAbs = Math.max(Math.abs(start), Math.abs(end), ...cum.map((c) => Math.abs(c))) || 1;
  const padB = cats.length ? 16 : 4;
  const gh = h - padB - 12;
  const gy = ty + 8;
  const zeroY = gy + gh / 2;
  const vToY = (v: number): number => zeroY - (v / (maxAbs * 1.1)) * (gh / 2);
  const slot = (tw - 12) / Math.max(1, vals.length);
  const barW = Math.min(38, slot * 0.66);
  vals.forEach((v, i) => {
    const isStart = i === 0;
    const isTotal = isTotalIdx(i);
    let y0: number;
    let y1: number;
    if (isStart || isTotal) {
      y0 = vToY(0);
      y1 = vToY(isStart ? start : end);
    } else {
      y0 = vToY(cum[i - 1] ?? 0);
      y1 = vToY(cum[i] ?? 0);
    }
    const by = Math.min(y0, y1);
    const bh = Math.max(2, Math.abs(y1 - y0));
    const bx = tx + 6 + i * slot + (slot - barW) / 2;
    ctx.fillStyle = isStart || isTotal ? C.accent : (vals[i] ?? 0) >= 0 ? C.pos : C.neg;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, bh, [3, 3, 0, 0] as unknown as number);
    ctx.fill();
    // konektor dashed ke bar berikutnya.
    if (i < vals.length - 1) {
      ctx.strokeStyle = C.edge;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx + barW, vToY(cum[i] ?? 0));
      ctx.lineTo(tx + 6 + (i + 1) * slot + (slot - barW) / 2, vToY(isTotalIdx(i + 1) ? end : cum[i] ?? 0));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (n.showValues || vals.length <= 6) {
      ctx.fillStyle = C.text2;
      ctx.font = `9.5px ${SANS}`;
      const lbl = fmtValue(isTotal ? end : vals[i] ?? 0, unit);
      ctx.fillText(lbl, bx + barW / 2 - ctx.measureText(lbl).width / 2, by - 3);
    }
  });
  // baseline nol.
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx + 4, zeroY);
  ctx.lineTo(tx + tw - 8, zeroY);
  ctx.stroke();
  drawCatLabels(ctx, cats, tx + 6 + slot / 2, slot, gy + gh);
  drawAxisTitles(ctx, n, tx, ty, tw, h);
}

function drawLollipop(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number, unit?: string, maxV = 1): void {
  const series = n.series ?? [];
  const cats = n.categories ?? series[0]?.values.map((_, i) => String(i + 1)) ?? [];
  const vals = series[0]?.values ?? [];
  const padB = cats.length ? 16 : 4;
  const gh = h - padB - 8;
  const slot = (tw - 12) / Math.max(1, vals.length);
  if (n.horizontal) {
    const plot = plotArea(n, tx, ty, tw, h, true);
    const rowH = plot.ph / Math.max(1, vals.length);
    vals.forEach((v, i) => {
      const cyv = plot.y0 + i * rowH + rowH / 2;
      const lx = plot.x0 + (v / maxV) * plot.pw;
      ctx.strokeStyle = C.edge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(plot.x0, cyv);
      ctx.lineTo(lx, cyv);
      ctx.stroke();
      ctx.fillStyle = C.accent;
      ctx.beginPath();
      ctx.arc(lx, cyv, 5, 0, Math.PI * 2);
      ctx.fill();
      if (n.showValues || vals.length <= 8) {
        ctx.fillStyle = C.text2;
        ctx.font = `9.5px ${SANS}`;
        const lbl = fmtValue(v, unit);
        ctx.fillText(lbl, lx + 8, cyv + 3);
      }
      ctx.fillStyle = C.dim;
      ctx.font = `10px ${SANS}`;
      const c = wrapLines(ctx, cats[i] ?? "", 52, 1)[0] ?? "";
      ctx.fillText(c, tx + 50 - ctx.measureText(c).width, cyv + 3);
    });
    return;
  }
  vals.forEach((v, i) => {
    const cxv = tx + 6 + i * slot + slot / 2;
    const vy = ty + 4 + gh - (v / maxV) * gh;
    ctx.strokeStyle = C.edge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cxv, ty + 4 + gh);
    ctx.lineTo(cxv, vy);
    ctx.stroke();
    ctx.fillStyle = C.accent;
    ctx.beginPath();
    ctx.arc(cxv, vy, 5, 0, Math.PI * 2);
    ctx.fill();
    if (n.showValues || vals.length <= 8) {
      ctx.fillStyle = C.text2;
      ctx.font = `9.5px ${SANS}`;
      const lbl = fmtValue(v, unit);
      ctx.fillText(lbl, cxv - ctx.measureText(lbl).width / 2, vy - 8);
    }
  });
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx + 4, ty + 4 + gh);
  ctx.lineTo(tx + tw - 8, ty + 4 + gh);
  ctx.stroke();
  drawReference(ctx, n, { x0: tx + 4, y0: ty + 4, pw: tw - 12, ph: gh }, (v) => ty + 4 + gh - (v / maxV) * gh);
  drawCatLabels(ctx, cats, tx + 6 + slot / 2, slot, ty + 4 + gh);
  drawAxisTitles(ctx, n, tx, ty, tw, h);
}

function drawScatter(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number): void {
  const pts = n.points ?? [];
  const padB = 18;
  const plot = { x0: tx + 10, y0: ty + 6, pw: tw - 24, ph: h - padB - 12 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const rx = maxX - minX || 1;
  const ry = maxY - minY || 1;
  const toPx = (x: number): number => plot.x0 + ((x - minX) / rx) * plot.pw;
  const toPy = (y: number): number => plot.y0 + plot.ph - ((y - minY) / ry) * plot.ph;
  // kuadran: crosshair di tengah (spec 3.1E quadrant reference).
  ctx.strokeStyle = C.cardStroke;
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plot.x0 + plot.pw / 2, plot.y0);
  ctx.lineTo(plot.x0 + plot.pw / 2, plot.y0 + plot.ph);
  ctx.moveTo(plot.x0, plot.y0 + plot.ph / 2);
  ctx.lineTo(plot.x0 + plot.pw, plot.y0 + plot.ph / 2);
  ctx.stroke();
  ctx.setLineDash([]);
  pts.forEach((p) => {
    ctx.fillStyle = C.accent;
    ctx.beginPath();
    ctx.arc(toPx(p.x), toPy(p.y), 4, 0, Math.PI * 2);
    ctx.fill();
  });
  if (pts.length <= 12) {
    ctx.fillStyle = C.dim;
    ctx.font = `9px ${SANS}`;
    pts.forEach((p) => {
      if (p.label) ctx.fillText(p.label, toPx(p.x) + 6, toPy(p.y) - 6);
    });
  }
  // sumbu min/max ringkas.
  ctx.fillStyle = C.dim;
  ctx.font = `9.5px ${SANS}`;
  ctx.fillText(String(round2(minX)), plot.x0, plot.y0 + plot.ph + 12);
  const maxXL = String(round2(maxX));
  ctx.fillText(maxXL, plot.x0 + plot.pw - ctx.measureText(maxXL).width, plot.y0 + plot.ph + 12);
  ctx.fillText(String(round2(minY)), tx + 2, plot.y0 + plot.ph);
  ctx.fillText(String(round2(maxY)), tx + 2, plot.y0 + 8);
  drawAxisTitles(ctx, n, tx, ty, tw, h);
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function drawHeatmap(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number): void {
  const m = n.matrix;
  if (!m) return;
  const labelW = Math.min(110, tw * 0.24);
  const labelH = 16;
  const gx = tx + labelW + 6;
  const gy = ty + labelH + 6;
  const gw = tw - labelW - 14;
  const gh = h - labelH - 20;
  const cw = gw / m.cols.length;
  const ch = gh / m.rows.length;
  const vals = m.values.flat();
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const norm = (v: number): number => (max - min === 0 ? 0.5 : (v - min) / (max - min));
  m.rows.forEach((_, ri) => {
    m.cols.forEach((_, ci) => {
      const v = m.values[ri]?.[ci] ?? 0;
      const t = norm(v);
      // skala biru gelap → accent (alpha lerp).
      ctx.fillStyle = `rgba(${Math.round(13 + t * 0)}, ${Math.round(38 + 86 * t)}, ${Math.round(58 + 189 * t)}, ${0.25 + 0.75 * t})`;
      ctx.fillRect(gx + ci * cw, gy + ri * ch, Math.max(1, cw - 2), Math.max(1, ch - 2));
      if (cw > 38 && ch > 16) {
        ctx.fillStyle = t > 0.55 ? "#0a0a0a" : C.text2;
        ctx.font = `9.5px ${SANS}`;
        const lbl = String(round2(v));
        ctx.fillText(lbl, gx + ci * cw + cw / 2 - ctx.measureText(lbl).width / 2 - 1, gy + ri * ch + ch / 2 + 3);
      }
    });
  });
  // label kolom (rotasi ringan bila sempit) + baris.
  ctx.fillStyle = C.dim;
  ctx.font = `9.5px ${SANS}`;
  m.cols.forEach((c, ci) => {
    const ln = wrapLines(ctx, c, Math.max(28, cw - 4), 1)[0] ?? c;
    ctx.fillText(ln, gx + ci * cw + cw / 2 - ctx.measureText(ln).width / 2, ty + labelH);
  });
  m.rows.forEach((r, ri) => {
    const ln = wrapLines(ctx, r, labelW - 8, 1)[0] ?? r;
    ctx.fillText(ln, tx + labelW - ctx.measureText(ln).width, gy + ri * ch + ch / 2 + 3);
  });
}

function drawFunnel(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number, unit?: string): void {
  const vals = n.series?.[0]?.values ?? [];
  const cats = n.categories ?? vals.map((_, i) => `stage ${i + 1}`);
  const top = Math.max(0.001, ...vals);
  const nSt = Math.max(1, vals.length);
  const stageH = Math.min(64, (h - 8) / nSt);
  const cx = tx + tw / 2;
  let y = ty + 4;
  vals.forEach((v, i) => {
    const wFrac = Math.max(0.08, v / top);
    const halfTop = (tw * wFrac) / 2;
    const nextV = vals[i + 1] ?? v;
    const halfBot = (tw * Math.max(0.08, nextV / top)) / 2;
    ctx.fillStyle = `rgba(0,124,247,${0.75 - i * 0.07})`;
    ctx.beginPath();
    ctx.moveTo(cx - halfTop, y);
    ctx.lineTo(cx + halfTop, y);
    ctx.lineTo(cx + halfBot, y + stageH - 6);
    ctx.lineTo(cx - halfBot, y + stageH - 6);
    ctx.closePath();
    ctx.fill();
    // label: kategori + nilai + konversi vs stage pertama.
    ctx.fillStyle = C.text;
    ctx.font = `600 10.5px ${SANS}`;
    const c = wrapLines(ctx, cats[i] ?? "", tw / 2, 1)[0] ?? "";
    ctx.fillText(c, cx + halfTop + 8, y + stageH / 2 - 2);
    ctx.fillStyle = C.text2;
    ctx.font = `10px ${SANS}`;
    const lbl = `${fmtValue(v, unit)}${i > 0 ? ` (${Math.round((v / top) * 100)}%)` : ""}`;
    ctx.fillText(lbl, cx + halfTop + 8, y + stageH / 2 + 11);
    y += stageH;
  });
}

function drawBullet(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number, unit?: string): void {
  const b = n.bullet;
  if (!b) return;
  const max = b.max ?? Math.max(b.value, b.target) * 1.15;
  const plot = { x0: tx + 8, y0: ty + 8, pw: tw - 20, ph: h - 34 };
  const vToX = (v: number): number => plot.x0 + (Math.min(v, max) / max) * plot.pw;
  const barH = Math.min(26, plot.ph * 0.5);
  const barY = plot.y0 + (plot.ph - barH) / 2;
  // band kualitatif (zona abu muda → abu).
  const bands = b.bands ?? [];
  const stops = [0, ...bands, max];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]!;
    const z = stops[i + 1]!;
    ctx.fillStyle = `rgba(255,255,255,${0.03 + (i * 0.035) / 1})`;
    ctx.fillRect(vToX(a), plot.y0, vToX(z) - vToX(a), plot.ph);
  }
  // bar actual.
  ctx.fillStyle = C.accent;
  ctx.beginPath();
  ctx.roundRect(plot.x0, barY, Math.max(2, vToX(b.value) - plot.x0), barH, 3);
  ctx.fill();
  // marker target (tick putih).
  const tX = vToX(b.target);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tX, plot.y0 - 3);
  ctx.lineTo(tX, plot.y0 + plot.ph + 3);
  ctx.stroke();
  // label nilai + target.
  ctx.fillStyle = C.text;
  ctx.font = `700 12px ${SANS}`;
  ctx.fillText(fmtValue(b.value, unit), plot.x0 + 2, plot.y0 + plot.ph + 16);
  ctx.fillStyle = C.dim;
  ctx.font = `10px ${SANS}`;
  const tl = `target ${fmtValue(b.target, unit)}`;
  ctx.fillText(tl, tX + 6, plot.y0 + plot.ph + 16);
  drawAxisTitles(ctx, n, tx, ty, tw, h);
}

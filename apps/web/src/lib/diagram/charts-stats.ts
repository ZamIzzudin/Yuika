"use client";
// D228: renderer chart statistik/alur ringkas — radar, histogram,
// box-plot, treemap, cohort. Statistik (bin/kuartil) + treemap layout
// diambil dari @yuika/core/diagram (advanced.ts) supaya preview = export
// satu jalur kebenaran dan bisa di-unit-test di core.
// D231: + geo symbol map (silhouette stylized + marker sqrt-scaled;
// layout dari core geo.ts — proyeksi identik preview/export).
import type { DiagramNode } from "@yuika/core/diagram";
import {
  boxStats,
  defaultBinCount,
  geoLayout,
  geoProject,
  GEO_SILHOUETTE,
  histogramBins,
  squarifyTreemap,
} from "@yuika/core/diagram";
import { C, CHART_COLORS, SANS, fmtValue, wrapLines } from "./shared";

type ChartNode = Extract<DiagramNode, { type: "chart" }>;

export function drawStatsChart(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  tx: number,
  ty: number,
  tw: number,
  h: number,
  unit?: string,
): void {
  switch (n.chartKind) {
    case "radar":
      drawRadar(ctx, n, tx, ty, tw, h);
      break;
    case "histogram":
      drawHistogram(ctx, n, tx, ty, tw, h, unit);
      break;
    case "box-plot":
      drawBoxPlot(ctx, n, tx, ty, tw, h, unit);
      break;
    case "treemap":
      drawTreemap(ctx, n, tx, ty, tw, h, unit);
      break;
    case "geo":
      drawGeo(ctx, n, tx, ty, tw, h, unit);
      break;
    default: // cohort
      drawCohort(ctx, n, tx, ty, tw, h);
      break;
  }
}

/** Radar: sumbu = categories (3..8), polygon per series. */
function drawRadar(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number): void {
  const cats = n.categories ?? [];
  const series = n.series ?? [];
  const axes = Math.max(3, cats.length);
  const cx = tx + tw / 2;
  const cy = ty + h / 2 + 4;
  const R = Math.min(tw, h) / 2 - 26;
  if (R < 20) return;
  const maxV = Math.max(0.001, ...series.flatMap((s) => s.values));
  const ang = (i: number): number => -Math.PI / 2 + (i / axes) * Math.PI * 2;
  // grid rings (3) + spokes
  for (const f of [1 / 3, 2 / 3, 1]) {
    ctx.strokeStyle = C.cardStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= axes; i++) {
      const a = ang(i % axes);
      const px = cx + Math.cos(a) * R * f;
      const py = cy + Math.sin(a) * R * f;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  for (let i = 0; i < axes; i++) {
    const a = ang(i);
    ctx.strokeStyle = C.cardStroke;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.stroke();
    const lbl = wrapLines(ctx, cats[i] ?? String(i + 1), 64, 1)[0] ?? cats[i] ?? "";
    ctx.fillStyle = C.dim;
    ctx.font = `9.5px ${SANS}`;
    const lx = cx + Math.cos(a) * (R + 12);
    const ly = cy + Math.sin(a) * (R + 12);
    const ha = Math.abs(Math.cos(a)) < 0.3 ? "center" : Math.cos(a) > 0 ? "left" : "right";
    ctx.textAlign = ha;
    ctx.textBaseline = Math.sin(a) < -0.5 ? "bottom" : Math.sin(a) > 0.5 ? "top" : "middle";
    ctx.fillText(lbl, lx, ly);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }
  series.forEach((s, si) => {
    const color = CHART_COLORS[si % CHART_COLORS.length]!;
    ctx.beginPath();
    for (let i = 0; i <= axes; i++) {
      const v = s.values[i % Math.max(1, s.values.length)] ?? 0;
      const a = ang(i % axes);
      const r = (v / maxV) * R;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `${color}26`;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let i = 0; i < Math.min(axes, s.values.length); i++) {
      const a = ang(i);
      const r = ((s.values[i] ?? 0) / maxV) * R;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  // legend series (inline bawah)
  if (series.length > 1) {
    let lx = tx + 6;
    const ly = ty + h + 2;
    series.forEach((s, si) => {
      const color = CHART_COLORS[si % CHART_COLORS.length]!;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(lx + 3, ly - 3, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.dim;
      ctx.font = `9.5px ${SANS}`;
      const nm = s.name ?? `S${si + 1}`;
      ctx.fillText(nm, lx + 9, ly);
      lx += 9 + ctx.measureText(nm).width + 14;
    });
  }
}

/** Histogram: bins lebar-sama; y = frekuensi. */
function drawHistogram(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  tx: number,
  ty: number,
  tw: number,
  h: number,
  unit?: string,
): void {
  const values = n.values ?? [];
  if (values.length === 0) return;
  const bins = histogramBins(values, n.bins ?? defaultBinCount(values.length));
  if (bins.length === 0) return;
  const padB = 18;
  const gh = h - padB - 8;
  const maxC = Math.max(1, ...bins.map((b) => b.count));
  const slot = (tw - 12) / bins.length;
  const vMin = bins[0]!.lo;
  const vMax = bins[bins.length - 1]!.hi;
  bins.forEach((b, i) => {
    const bx = tx + 6 + i * slot;
    const bh = (b.count / maxC) * gh;
    ctx.fillStyle = CHART_COLORS[0]!;
    ctx.beginPath();
    ctx.roundRect(bx, ty + 4 + gh - bh, Math.max(2, slot - 3), Math.max(0, bh), [3, 3, 0, 0] as unknown as number);
    ctx.fill();
    if (n.showValues && b.count > 0 && slot > 18) {
      ctx.fillStyle = C.text2;
      ctx.font = `9.5px ${SANS}`;
      const lbl = String(b.count);
      ctx.fillText(lbl, bx + (slot - 3) / 2 - ctx.measureText(lbl).width / 2, ty + gh - bh - 3);
    }
  });
  // sumbu + label bin (label selang-seling bila sempit)
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx + 4, ty + 4 + gh);
  ctx.lineTo(tx + tw - 8, ty + 4 + gh);
  ctx.stroke();
  ctx.fillStyle = C.dim;
  ctx.font = `9px ${SANS}`;
  const skip = slot < 44 ? 2 : 1;
  bins.forEach((b, i) => {
    if (i % skip !== 0 && i !== bins.length - 1) return;
    const lbl = `${fmtValue(Math.round(b.lo * 100) / 100, unit)}–${fmtValue(Math.round(b.hi * 100) / 100, unit)}`;
    const x = tx + 6 + i * slot + (slot - 3) / 2;
    ctx.fillText(lbl, x - ctx.measureText(lbl).width / 2, ty + gh + 11);
  });
  void vMin;
  void vMax;
}

/** Box-plot horizontal per kategori (kuartil + whisker + outlier). */
function drawBoxPlot(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  tx: number,
  ty: number,
  tw: number,
  h: number,
  unit?: string,
): void {
  const boxes = n.boxes ?? [];
  if (boxes.length === 0) return;
  const stats = boxes.map((b) => boxStats(b.values));
  const all = boxes.flatMap((b) => b.values);
  const vMin = Math.min(...all);
  const vMax = Math.max(...all);
  const span = vMax - vMin || 1;
  const labelW = 64;
  const x0 = tx + 6 + labelW;
  const pw = tw - 14 - labelW;
  const vToX = (v: number): number => x0 + ((v - vMin) / span) * pw;
  const rowH = h / boxes.length;
  const boxH = Math.min(26, Math.max(8, rowH - 14));
  boxes.forEach((b, i) => {
    const st = stats[i]!;
    const cy = ty + rowH * i + rowH / 2;
    const nm = wrapLines(ctx, b.label ?? String(i + 1), labelW - 4, 1)[0] ?? "";
    ctx.fillStyle = C.dim;
    ctx.font = `9.5px ${SANS}`;
    ctx.fillText(nm, tx + 6 + (labelW - 6) - ctx.measureText(nm).width, cy + 3);
    // whisker + cap
    ctx.strokeStyle = C.text2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(vToX(st.lo), cy);
    ctx.lineTo(vToX(st.q1), cy);
    ctx.moveTo(vToX(st.q3), cy);
    ctx.lineTo(vToX(st.hi), cy);
    ctx.moveTo(vToX(st.lo), cy - boxH / 4);
    ctx.lineTo(vToX(st.lo), cy + boxH / 4);
    ctx.moveTo(vToX(st.hi), cy - boxH / 4);
    ctx.lineTo(vToX(st.hi), cy + boxH / 4);
    ctx.stroke();
    // box q1..q3 + median
    ctx.fillStyle = `${CHART_COLORS[0]!}55`;
    ctx.strokeStyle = CHART_COLORS[0]!;
    ctx.beginPath();
    ctx.roundRect(vToX(st.q1), cy - boxH / 2, Math.max(1, vToX(st.q3) - vToX(st.q1)), boxH, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = C.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(vToX(st.med), cy - boxH / 2);
    ctx.lineTo(vToX(st.med), cy + boxH / 2);
    ctx.stroke();
    // outlier
    ctx.fillStyle = C.warn;
    for (const o of st.outliers) {
      ctx.beginPath();
      ctx.arc(vToX(o), cy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (n.showValues && rowH > 26) {
      ctx.fillStyle = C.text2;
      ctx.font = `9px ${SANS}`;
      const lbl = fmtValue(Math.round(st.med * 100) / 100, unit);
      ctx.fillText(lbl, vToX(st.hi) + 4, cy + 3);
    }
  });
}

/** Treemap squarified (core layout) — label + nilai bila muat. */
function drawTreemap(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  tx: number,
  ty: number,
  tw: number,
  h: number,
  unit?: string,
): void {
  const items = n.items ?? [];
  if (items.length === 0) return;
  const rects = squarifyTreemap(items, tw - 8, h - 8);
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  items.forEach((it, idx) => {
    const r = rects[idx]!;
    const x = tx + 4 + r.x;
    const y = ty + 4 + r.y;
    const w = Math.max(0, r.w - 2);
    const hh = Math.max(0, r.h - 2);
    ctx.fillStyle = it.color ?? CHART_COLORS[idx % CHART_COLORS.length]!;
    ctx.beginPath();
    ctx.roundRect(x, y, w, hh, 4);
    ctx.fill();
    if (w > 44 && hh > 18) {
      ctx.fillStyle = "#0a0a0a";
      ctx.font = `600 10px ${SANS}`;
      const lbl = wrapLines(ctx, it.label, w - 10, 1)[0] ?? it.label;
      ctx.fillText(lbl, x + 5, y + 13);
      if (hh > 32) {
        ctx.font = `9px ${SANS}`;
        const vl = `${fmtValue(it.value, unit)} (${Math.round((it.value / total) * 100)}%)`;
        ctx.fillText(vl, x + 5, y + 25);
      }
    }
  });
}

/** Cohort retention: baris periode, sel = persentase (null = absent). */
function drawCohort(ctx: CanvasRenderingContext2D, n: ChartNode, tx: number, ty: number, tw: number, h: number): void {
  const co = n.cohort;
  if (!co) return;
  const periods = co.periods;
  const labelW = 92;
  const headH = 18;
  const cellW = (tw - 10 - labelW) / periods.length;
  const rowH = (h - headH - 4) / co.rows.length;
  const ch = Math.max(6, rowH - 4);
  ctx.fillStyle = C.dim;
  ctx.font = `9px ${SANS}`;
  periods.forEach((p, i) => {
    const lbl = wrapLines(ctx, p, Math.max(20, cellW - 4), 1)[0] ?? p;
    ctx.fillText(lbl, tx + 6 + labelW + i * cellW + (cellW - 4) / 2 - ctx.measureText(lbl).width / 2, ty + 12);
  });
  co.rows.forEach((row, ri) => {
    const cy = ty + headH + ri * rowH;
    const nm = wrapLines(ctx, row.label, labelW - 6, 1)[0] ?? row.label;
    ctx.fillStyle = C.dim;
    ctx.font = `9.5px ${SANS}`;
    ctx.fillText(nm, tx + 6 + (labelW - 6) - ctx.measureText(nm).width, cy + rowH / 2 + 3);
    row.values.forEach((v, i) => {
      const x = tx + 6 + labelW + i * cellW;
      const pct = v === null ? 0 : Math.max(0, Math.min(100, v));
      const alpha = v === null ? 0 : 0.1 + (pct / 100) * 0.55;
      ctx.fillStyle = v === null ? "rgba(255,255,255,0.04)" : `rgba(0,124,247,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(x + 1, cy + 2, Math.max(2, cellW - 5), ch, 3);
      ctx.fill();
      if (cellW > 34 && rowH > 16) {
        ctx.fillStyle = v === null ? C.dim : alpha > 0.38 ? "#e8f1ff" : C.text2;
        ctx.font = `9px ${SANS}`;
        const lbl = v === null ? "-" : `${Math.round(v)}%`;
        ctx.fillText(lbl, x + 1 + (cellW - 5) / 2 - ctx.measureText(lbl).width / 2, cy + rowH / 2 + 3);
      }
    });
  });
}

/** D231: geo symbol map — silhouette dunia stylized (dari core geo.ts,
 *  proyeksi identik) + graticule 30 derajat + marker radius sqrt-scaled.
 *  Silhouette = stylized (bukan survei); marker koordinat tetap presisi. */
function drawGeo(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  tx: number,
  ty: number,
  tw: number,
  h: number,
  unit?: string,
): void {
  const g = n.geo;
  if (!g) return;
  const lay = geoLayout(g.points, tw - 8, h - 8);
  if (lay.rect.h < 30 || lay.rect.w < 60) return;
  const ox = tx + 4;
  const oy = ty + 4;
  // graticule tipis tiap 30 derajat (bingkai peta, bukan data).
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let lon = -150; lon <= 150; lon += 30) {
    const a = geoProject(0, lon, lay.rect);
    ctx.beginPath();
    ctx.moveTo(ox + a.x, oy + lay.rect.y);
    ctx.lineTo(ox + a.x, oy + lay.rect.y + lay.rect.h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const b = geoProject(lat, 0, lay.rect);
    ctx.beginPath();
    ctx.moveTo(ox + lay.rect.x, oy + b.y);
    ctx.lineTo(ox + lay.rect.x + lay.rect.w, oy + b.y);
    ctx.stroke();
  }
  // silhouette daratan (fill lembut + stroke halus).
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  for (const ring of GEO_SILHOUETTE) {
    if (ring.length < 3) continue;
    ctx.beginPath();
    ring.forEach(([lon, lat], i) => {
      const p = geoProject(lat, lon, lay.rect);
      if (i === 0) ctx.moveTo(ox + p.x, oy + p.y);
      else ctx.lineTo(ox + p.x, oy + p.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // marker: lingkaran accent + label (flip bawah saat dekat tepi atas).
  for (const m of lay.markers) {
    ctx.fillStyle = C.accent;
    ctx.beginPath();
    ctx.arc(ox + m.x, oy + m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    if (tw > 150) {
      const vtxt = lay.hasValues && n.showValues && m.value !== undefined ? ` ${fmtValue(m.value, unit)}` : "";
      const lbl = wrapLines(ctx, `${m.label}${vtxt}`, 96, 1)[0] ?? m.label;
      ctx.font = `9.5px ${SANS}`;
      const lx = ox + m.x + m.r + 3;
      const ly = oy + m.y + (m.labelBelow ? m.r + 11 : -3);
      ctx.fillStyle = "rgba(26,26,26,0.72)";
      ctx.fillRect(lx - 2, ly - 9, ctx.measureText(lbl).width + 4, 12);
      ctx.fillStyle = C.text2;
      ctx.fillText(lbl, lx, ly);
    }
  }
}

"use client";
// D228: renderer chart alur — sankey (band + ribbon) dan network
// (force-directed deterministik). Layout keduanya dari @yuika/core/
// diagram (advanced.ts): sankeyLayer murni algoritmik, network pakai
// seed = hash konten graph → input sama menghasilkan gambar sama
// (invariant preview = export).
import type { DiagramNode } from "@yuika/core/diagram";
import { hashSeed, networkLayout, sankeyLayout } from "@yuika/core/diagram";
import { C, CHART_COLORS, SANS, fmtValue, wrapLines } from "./shared";

type ChartNode = Extract<DiagramNode, { type: "chart" }>;

export function drawFlowChart(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  tx: number,
  ty: number,
  tw: number,
  h: number,
  unit?: string,
): void {
  if (n.chartKind === "sankey") drawSankey(ctx, n, tx, ty, tw, h, unit);
  else drawNetwork(ctx, n, tx, ty, tw, h);
}

function nodeColor(i: number): string {
  return CHART_COLORS[i % CHART_COLORS.length]!;
}

/** Sankey: kolom = layer (jalur terpanjang); tinggi band ∝ magnitudo;
 *  ribbon bezier alpha rendah. Label node di sisi luar kolom. */
function drawSankey(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  tx: number,
  ty: number,
  tw: number,
  h: number,
  unit?: string,
): void {
  const sk = n.sankey;
  if (!sk || sk.nodes.length === 0) return;
  const lay = sankeyLayout(sk.nodes, sk.links, tw - 8, h - 26, { nodeW: 12, gap: 8, pad: 2 });
  const ox = tx + 4;
  const oy = ty + 4;
  // ribbons dulu (di belakang band)
  sk.links.forEach((l, li) => {
    const r = lay.links[li]!;
    const color = nodeColor(l.from);
    ctx.fillStyle = `${color}30`;
    const x0 = ox + r.x0;
    const x1 = ox + r.x1;
    const mx = (x0 + x1) / 2;
    ctx.beginPath();
    ctx.moveTo(x0, oy + r.y0);
    ctx.bezierCurveTo(mx, oy + r.y0, mx, oy + r.y1, x1, oy + r.y1);
    ctx.lineTo(x1, oy + r.y1 + r.h1);
    ctx.bezierCurveTo(mx, oy + r.y1 + r.h1, mx, oy + r.y0 + r.h0, x0, oy + r.y0 + r.h0);
    ctx.closePath();
    ctx.fill();
  });
  // band node + label
  const lastCol = lay.columns - 1;
  sk.nodes.forEach((nd, i) => {
    const b = lay.nodes[i]!;
    const color = nodeColor(i);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(ox + b.x, oy + b.y, b.w, b.h, 2);
    ctx.fill();
    const lbl = wrapLines(ctx, nd.label, 72, 1)[0] ?? nd.label;
    ctx.fillStyle = C.text2;
    ctx.font = `9.5px ${SANS}`;
    const val = fmtValue(Math.round(b.h * 10) / 10, unit);
    if (b.layer === 0) {
      ctx.fillText(lbl, ox + b.x + b.w + 5, oy + b.y + 9);
    } else if (b.layer === lastCol) {
      const wv = ctx.measureText(lbl).width;
      ctx.fillText(lbl, ox + b.x - wv - 5, oy + b.y + 9);
    } else {
      ctx.fillText(lbl, ox + b.x + b.w + 5, oy + b.y + 9);
    }
    if (n.showValues && b.h > 18) {
      ctx.fillStyle = C.dim;
      ctx.font = `9px ${SANS}`;
      if (b.layer === lastCol) {
        const wv = ctx.measureText(val).width;
        ctx.fillText(val, ox + b.x - wv - 5, oy + b.y + b.h - 4);
      } else {
        ctx.fillText(val, ox + b.x + b.w + 5, oy + b.y + b.h - 4);
      }
    }
  });
}

/** Network: node lingkaran (radius ∝ size), edge garis (tebal ∝ weight),
 *  label di samping node. Layout deterministik (seed = hash graph). */
function drawNetwork(
  ctx: CanvasRenderingContext2D,
  n: ChartNode,
  tx: number,
  ty: number,
  tw: number,
  h: number,
): void {
  const g = n.graph;
  if (!g || g.nodes.length === 0) return;
  const seed = hashSeed(JSON.stringify({ n: g.nodes, e: g.edges }));
  const pos = networkLayout(g.nodes, g.edges, tw - 8, h - 8, seed, { margin: 26 });
  const ox = tx + 4;
  const oy = ty + 4;
  const maxW = Math.max(...g.edges.map((e) => e.weight ?? 1), 1);
  const maxSize = Math.max(...g.nodes.map((v) => v.size ?? 0), 1);
  // edges
  for (const e of g.edges) {
    const pa = pos[e.a];
    const pb = pos[e.b];
    if (!pa || !pb) continue;
    const wgt = (e.weight ?? 1) / maxW;
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 0.8 + wgt * 2.2;
    ctx.beginPath();
    ctx.moveTo(ox + pa.x, oy + pa.y);
    ctx.lineTo(ox + pb.x, oy + pb.y);
    ctx.stroke();
  }
  // nodes + label
  g.nodes.forEach((nd, i) => {
    const p = pos[i]!;
    const r = 4 + (nd.size ? Math.sqrt(nd.size / maxSize) * 8 : 2);
    ctx.fillStyle = nodeColor(i);
    ctx.beginPath();
    ctx.arc(ox + p.x, oy + p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 1;
    ctx.stroke();
    if (tw > 120) {
      const lbl = wrapLines(ctx, nd.label, 84, 1)[0] ?? nd.label;
      ctx.fillStyle = C.text2;
      ctx.font = `9.5px ${SANS}`;
      ctx.fillText(lbl, ox + p.x + r + 3, oy + p.y + 3);
    }
  });
}

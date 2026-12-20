"use client";
// D174: renderer node kaya — card chrome (title + subtitle + status dot),
// text/metric/table/image/code. Shape/timeline/group di shapes.ts, chart
// di charts.ts. Dipanggil drawDiagramDoc (render.ts).
import type { DiagramNode } from "@yuika/core/diagram";
import { C, MONO, PAD, R, SANS, STATUS_COLORS, wrapLines, drawImageCover } from "./shared";
import { drawChart } from "./charts";
import { drawShape, drawTimeline, drawGroup } from "./shapes";
import { getAssetImage, loadAsset } from "../designAssets";

type PositionedNode = Exclude<DiagramNode, { type: "group" }>;

/** Kotak kartu + status dot SAJA (tanpa judul) — dipakai node yang
 *  mengatur sendiri layout konten (text: block center, D176). */
export function cardBase(
  ctx: CanvasRenderingContext2D,
  n: PositionedNode,
  fill: string,
): void {
  const x = n.x ?? 0;
  const y = n.y ?? 0;
  const w = n.w ?? 0;
  const h = n.h ?? 0;
  ctx.fillStyle = fill;
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(R, w / 2, h / 2));
  ctx.fill();
  ctx.stroke();
  const status = "status" in n ? n.status : undefined;
  if (status) {
    ctx.fillStyle = STATUS_COLORS[status] ?? C.accent;
    ctx.beginPath();
    ctx.arc(x + w - 12, y + 12, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Judul + subtitle + area konten dalam kartu + status dot. */
export function cardChrome(
  ctx: CanvasRenderingContext2D,
  n: PositionedNode,
  fill: string,
  opts: { titleFont?: string; titleGap?: number } = {},
): { tx: number; ty: number; tw: number } {
  const x = n.x ?? 0;
  const y = n.y ?? 0;
  const w = n.w ?? 0;
  const h = n.h ?? 0;
  ctx.fillStyle = fill;
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(R, w / 2, h / 2));
  ctx.fill();
  ctx.stroke();
  let ty = y + PAD;
  const title = "title" in n ? n.title : undefined;
  if (title) {
    ctx.fillStyle = C.text;
    ctx.font = opts.titleFont ?? `600 14px ${SANS}`;
    const lines = wrapLines(ctx, title, w - PAD * 2, 2);
    for (const ln of lines) {
      ctx.fillText(ln, x + PAD, ty + 12);
      ty += 17;
    }
  } else {
    ty += 6;
  }
  const subtitle = "subtitle" in n ? n.subtitle : undefined;
  if (subtitle) {
    ctx.fillStyle = C.dim;
    ctx.font = `10.5px ${SANS}`;
    for (const ln of wrapLines(ctx, subtitle, w - PAD * 2, 1)) {
      ctx.fillText(ln, x + PAD, ty + 9);
      ty += 14;
    }
  }
  if (title || subtitle) ty += opts.titleGap ?? 4;
  // status dot pojok kanan-atas (setelah stroke supaya jelas).
  const status = "status" in n ? n.status : undefined;
  if (status) {
    ctx.fillStyle = STATUS_COLORS[status] ?? C.accent;
    ctx.beginPath();
    ctx.arc(x + w - 12, y + 12, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  return { tx: x + PAD, ty, tw: w - PAD * 2 };
}

export function drawNode(ctx: CanvasRenderingContext2D, n: DiagramNode, all: Map<string, DiagramNode>): void {
  switch (n.type) {
    case "text":
    case "metric":
    case "table":
    case "image":
    case "code":
      drawContentNode(ctx, n);
      break;
    case "chart":
      drawChart(ctx, n);
      break;
    case "shape":
      drawShape(ctx, n);
      break;
    case "timeline":
      drawTimeline(ctx, n);
      break;
    case "group":
      drawGroup(ctx, n, all);
      break;
  }
}

function drawContentNode(ctx: CanvasRenderingContext2D, n: PositionedNode): void {
  const card = n.style !== "plain";
  switch (n.type) {
    case "text": {
      // D176: konten dipusatkan VERTIKAL di kartu; judul lebih besar +
      // jarak judul→teks lebih lega (dari feedback output nyata).
      const x = n.x ?? 0;
      const y = n.y ?? 0;
      const w = n.w ?? 0;
      const h = n.h ?? 0;
      const card = n.style !== "plain";
      cardBase(ctx, n, card ? C.card : C.cardPlain);
      const tw = w - PAD * 2;
      ctx.font = `600 15px ${SANS}`;
      const titleLines = n.title ? wrapLines(ctx, n.title, tw, 2) : [];
      ctx.font = `12.5px ${SANS}`;
      const bodyLines = wrapLines(ctx, n.text, tw, 24);
      const titleH = titleLines.length * 18;
      const gap = titleLines.length > 0 ? 12 : 0;
      const bodyH = bodyLines.length * 17;
      let cy = y + Math.max(PAD, (h - (titleH + gap + bodyH)) / 2);
      if (titleLines.length > 0) {
        ctx.fillStyle = C.text;
        ctx.font = `600 15px ${SANS}`;
        let ly = cy + 14;
        for (const ln of titleLines) {
          ctx.fillText(ln, x + PAD, ly);
          ly += 18;
        }
        cy += titleH + gap;
      }
      ctx.fillStyle = C.text2;
      ctx.font = `12.5px ${SANS}`;
      let ly = cy + 12;
      for (const ln of bodyLines) {
        ctx.fillText(ln, x + PAD, ly);
        ly += 17;
      }
      break;
    }
    case "metric": {
      // D176: stack VERTIKAL label → value → delta (delta tidak lagi
      // menempel di samping value — mudah overflow); semua center.
      const x = n.x ?? 0;
      const y = n.y ?? 0;
      const w = n.w ?? 0;
      const h = n.h ?? 0;
      const card = n.style !== "plain";
      cardBase(ctx, n, card ? C.card : C.cardPlain);
      const tw = w - PAD * 2;
      const cx = x + w / 2;
      ctx.font = `12px ${SANS}`;
      const labelLines = n.label ? wrapLines(ctx, n.label, tw, 2) : [];
      ctx.font = `600 12.5px ${SANS}`;
      const deltaLines = n.delta ? wrapLines(ctx, n.delta, tw, 2) : [];
      const labelH = labelLines.length * 15;
      const deltaH = deltaLines.length * 15;
      // D177: gap value→delta proporsional (baseline spacing), bukan +6px
      // yang membuat delta menempel di bawah value. Pad vertikal 10.
      const vPad = 10;
      const fsBudget =
        h - vPad * 2 - labelH - (labelH > 0 ? 5 : 0) - (deltaH > 0 ? 32 + deltaH - 12 : 0);
      const fs = Math.min(38, Math.max(16, fsBudget));
      const dy = deltaH > 0 ? Math.round(fs * 0.21) + 23 : 0;
      const contentH =
        labelH + (labelH > 0 ? 5 : 0) + fs + (deltaH > 0 ? dy + deltaH - 12 : 0);
      let cy = y + Math.max(vPad, (h - contentH) / 2);
      if (labelLines.length > 0) {
        ctx.fillStyle = C.dim;
        ctx.font = `12px ${SANS}`;
        ctx.textAlign = "center";
        let ly = cy + 12;
        for (const ln of labelLines) {
          ctx.fillText(ln, cx, ly);
          ly += 15;
        }
        cy += labelH + 5;
      }
      ctx.fillStyle = C.text;
      ctx.font = `700 ${fs}px ${SANS}`;
      ctx.textAlign = "center";
      const vBase = cy + fs;
      ctx.fillText(n.value, cx, vBase);
      if (deltaLines.length > 0) {
        ctx.fillStyle = (n.delta ?? "").startsWith("-") ? C.neg : C.accentSoft;
        ctx.font = `600 12.5px ${SANS}`;
        let ly = vBase + dy;
        for (const ln of deltaLines) {
          ctx.fillText(ln, cx, ly);
          ly += 15;
        }
      }
      ctx.textAlign = "left";
      break;
    }
    case "table": {
      const { tx, ty, tw } = cardChrome(ctx, n, card ? C.card : C.cardPlain);
      const th = 26;
      const bottom = (n.y ?? 0) + (n.h ?? 0);
      const rh = Math.max(20, (bottom - PAD - ty - th) / Math.max(1, n.rows.length));
      const cw = tw / n.columns.length;
      // header
      ctx.fillStyle = C.tableHead;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, th, [4, 4, 0, 0] as unknown as number);
      ctx.fill();
      ctx.fillStyle = C.text2;
      ctx.font = `600 11px ${SANS}`;
      n.columns.forEach((col, i) => {
        const ln = wrapLines(ctx, col, cw - 12, 1)[0] ?? col;
        ctx.fillText(ln, tx + i * cw + 6, ty + 16);
      });
      // rows
      ctx.font = `11.5px ${SANS}`;
      n.rows.forEach((row, r) => {
        const ry = ty + th + r * rh;
        if (r % 2 === 1) {
          ctx.fillStyle = "rgba(255,255,255,0.025)";
          ctx.fillRect(tx, ry, tw, rh);
        }
        ctx.fillStyle = C.text2;
        row.forEach((cell, ci) => {
          const ln = wrapLines(ctx, cell, cw - 12, 1)[0] ?? cell;
          ctx.fillText(ln, tx + ci * cw + 6, ry + rh / 2 + 4);
        });
      });
      break;
    }
    case "image": {
      const x = n.x ?? 0;
      const y = n.y ?? 0;
      const w = n.w ?? 0;
      const h = n.h ?? 0;
      const img = getAssetImage(n.src);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, Math.min(R, w / 2, h / 2));
      ctx.clip();
      if (img) {
        drawImageCover(ctx, img, x, y, w, h);
      } else {
        loadAsset(n.src);
        ctx.fillStyle = C.cardPlain;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = C.dim;
        ctx.font = `11px ${SANS}`;
        ctx.fillText("loading image…", x + PAD, y + 24);
      }
      ctx.restore();
      ctx.strokeStyle = C.cardStroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, Math.min(R, w / 2, h / 2));
      ctx.stroke();
      if (n.title) {
        ctx.fillStyle = C.dim;
        ctx.font = `11px ${SANS}`;
        ctx.fillText(n.title, x + 2, y - 6);
      }
      break;
    }
    case "code": {
      const { tx, ty, tw } = cardChrome(ctx, n, card ? C.codeBg : "rgba(22,22,22,0.55)");
      ctx.fillStyle = C.text2;
      ctx.font = `11px ${MONO}`;
      const bottom = (n.y ?? 0) + (n.h ?? 0);
      const maxLines = Math.max(1, Math.floor((bottom - PAD - ty) / 15));
      let ly = ty + 11;
      for (const ln of n.code.split(/\r?\n/).slice(0, maxLines)) {
        ctx.fillText(ln.slice(0, 120), tx, ly);
        ly += 15;
      }
      void tw;
      break;
    }
    default:
      break;
  }
}

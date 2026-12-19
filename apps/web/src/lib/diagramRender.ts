"use client";
// D172: renderer diagram (.diagram.json) — canvas 2D, dipakai tab Diagram
// (preview read-only, auto-fit + zoom/pan) DAN export PNG (render ulang 2x
// ke offscreen canvas; satu jalur render → preview = export). Gaya visual
// mengikuti token Yuika (surface #212121, text #ffffff, accent #007cf7)
// supaya diagram terasa "punya" aplikasi, bukan plugin asing.
// Read-only by design: fungsi ini TIDAK mengedit doc; sumber kebenaran
// = persona (raw JSON), user = konsumen visual.
import type { DiagramDoc, DiagramNode } from "@yuika/core/diagram";
import { getAssetImage, loadAsset } from "./designAssets";

// Palet literal (canvas tidak bisa baca CSS var; selaras token globals.css).
const C = {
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
} as const;

const CHART_COLORS = ["#007cf7", "#5ba4ff", "#9ecbff", "#b3b3b3", "#6a6a6a", "#3d3d3d"] as const;

const SANS = `Inter, -apple-system, "Segoe UI", Roboto, sans-serif`;
const MONO = `"JetBrains Mono", Consolas, "SF Mono", monospace`;
const R = 10; // radius kartu
const PAD = 14; // padding dalam kartu

/** Bungkus teks jadi baris (<= maxW); clip jumlah baris + ellipsis. */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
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

function fitCover(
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

function drawImageCover(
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

/** Judul + area konten dalam kartu. */
function cardChrome(ctx: CanvasRenderingContext2D, n: DiagramNode, fill: string): { tx: number; ty: number; tw: number } {
  ctx.fillStyle = fill;
  ctx.strokeStyle = C.cardStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(n.x, n.y, n.w, n.h, Math.min(R, n.w / 2, n.h / 2));
  ctx.fill();
  ctx.stroke();
  let ty = n.y + PAD;
  if (n.title) {
    ctx.fillStyle = C.text;
    ctx.font = `600 14px ${SANS}`;
    const lines = wrapLines(ctx, n.title, n.w - PAD * 2, 2);
    for (const ln of lines) {
      ctx.fillText(ln, n.x + PAD, ty + 12);
      ty += 17;
    }
    ty += 4;
  } else {
    ty += 6;
  }
  return { tx: n.x + PAD, ty, tw: n.w - PAD * 2 };
}

function drawNode(ctx: CanvasRenderingContext2D, n: DiagramNode): void {
  const card = n.style !== "plain";
  switch (n.type) {
    case "text": {
      const { tx, ty, tw } = cardChrome(ctx, n, card ? C.card : C.cardPlain);
      ctx.fillStyle = C.text2;
      ctx.font = `12.5px ${SANS}`;
      const maxBody = Math.max(1, Math.floor((n.y + n.h - PAD - ty) / 17));
      let ly = ty + 11;
      for (const ln of wrapLines(ctx, n.text, tw, Math.min(24, maxBody))) {
        ctx.fillText(ln, tx, ly);
        ly += 17;
      }
      break;
    }
    case "metric": {
      const { tx, ty, tw } = cardChrome(ctx, n, card ? C.card : C.cardPlain);
      ctx.fillStyle = C.text;
      const fs = Math.min(40, Math.max(22, n.h / 3));
      ctx.font = `700 ${fs}px ${SANS}`;
      ctx.fillText(n.value, tx, ty + fs);
      let ox = tx + ctx.measureText(n.value).width + 10;
      if (n.delta) {
        ctx.fillStyle = n.delta.startsWith("-") ? C.text2 : C.accentSoft;
        ctx.font = `600 13px ${SANS}`;
        ctx.fillText(n.delta, ox, ty + fs - 2);
        ox += ctx.measureText(n.delta).width;
      }
      if (n.label) {
        ctx.fillStyle = C.dim;
        ctx.font = `12px ${SANS}`;
        for (const ln of wrapLines(ctx, n.label, Math.max(80, tw), 2)) {
          ctx.fillText(ln, tx, ty + fs + 18);
        }
      }
      break;
    }
    case "shape": {
      // shape: outline sentris (flow), bukan kartu — label di tengah.
      const cx = n.x + n.w / 2;
      const cy = n.y + n.h / 2;
      ctx.strokeStyle = C.edgeLabel;
      ctx.lineWidth = 1.5;
      ctx.fillStyle = card ? C.card : "rgba(26,26,26,0.4)";
      ctx.beginPath();
      if (n.shapeKind === "circle") {
        ctx.ellipse(cx, cy, n.w / 2, n.h / 2, 0, 0, Math.PI * 2);
      } else if (n.shapeKind === "diamond") {
        ctx.moveTo(cx, n.y + 6);
        ctx.lineTo(n.x + n.w - 6, cy);
        ctx.lineTo(cx, n.y + n.h - 6);
        ctx.lineTo(n.x + 6, cy);
        ctx.closePath();
      } else {
        ctx.roundRect(n.x, n.y, n.w, n.h, 8);
      }
      ctx.fill();
      ctx.stroke();
      if (n.label) {
        ctx.fillStyle = C.text;
        ctx.font = `600 12px ${SANS}`;
        const lines = wrapLines(ctx, n.label, n.w - 24, 3);
        let ly = cy - ((lines.length - 1) * 15) / 2 + 4;
        for (const ln of lines) {
          ctx.fillText(ln, cx - ctx.measureText(ln).width / 2, ly);
          ly += 15;
        }
      }
      if (n.title) {
        ctx.fillStyle = C.dim;
        ctx.font = `11px ${SANS}`;
        ctx.fillText(n.title, n.x + 2, n.y - 6);
      }
      break;
    }
    case "table": {
      const { tx, ty, tw } = cardChrome(ctx, n, card ? C.card : C.cardPlain);
      const th = 26;
      const rh = Math.max(20, (n.y + n.h - PAD - ty - th) / Math.max(1, n.rows.length));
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
    case "chart": {
      const { tx, ty, tw } = cardChrome(ctx, n, card ? C.card : C.cardPlain);
      const w = tw;
      const h = n.y + n.h - PAD - ty;
      const flat = n.series.flatMap((s) => s.values);
      const maxV = Math.max(0.001, ...flat);
      const cats = n.categories ?? n.series[0]?.values.map((_, i) => String(i + 1)) ?? [];
      if (n.chartKind === "pie") {
        const vals = n.series[0]?.values ?? [];
        const total = vals.reduce((a, b) => a + b, 0) || 1;
        const pr = Math.min(w, h) / 2 - 4;
        const cx = tx + w / 2;
        const cy = ty + h / 2;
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
            ctx.fillText(lbl, cx + Math.cos(mid) * pr * 0.65 - 10, cy + Math.sin(mid) * pr * 0.65 + 3);
          }
          ang += a;
        });
      } else if (n.chartKind === "line") {
        const padB = cats.length ? 16 : 4;
        const gh = h - padB - 8;
        const gx = tx + 4;
        const gy = ty + 4;
        const nPts = Math.max(...n.series.map((s) => s.values.length), 1);
        const stepX = nPts > 1 ? (w - 12) / (nPts - 1) : 0;
        // grid: garis max + 0
        ctx.strokeStyle = C.cardStroke;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + w - 12, gy);
        ctx.moveTo(gx, gy + gh);
        ctx.lineTo(gx + w - 12, gy + gh);
        ctx.stroke();
        n.series.forEach((s, si) => {
          ctx.strokeStyle = CHART_COLORS[si % CHART_COLORS.length]!;
          ctx.lineWidth = 2;
          ctx.beginPath();
          s.values.forEach((v, i) => {
            const px = gx + 6 + i * stepX;
            const py = gy + gh - (v / maxV) * gh;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
          ctx.fillStyle = CHART_COLORS[si % CHART_COLORS.length]!;
          s.values.forEach((v, i) => {
            const px = gx + 6 + i * stepX;
            const py = gy + gh - (v / maxV) * gh;
            ctx.beginPath();
            ctx.arc(px, py, 3, 0, Math.PI * 2);
            ctx.fill();
          });
        });
        drawCatLabels(ctx, cats, gx + 6, stepX, gy + gh + 12);
      } else {
        // bar: kelompok seri berdampingan
        const padB = cats.length ? 16 : 4;
        const gh = h - padB - 8;
        const nCat = Math.max(1, cats.length || Math.max(...n.series.map((s) => s.values.length)));
        const slot = (w - 12) / nCat;
        const barW = Math.min(34, (slot * 0.7) / n.series.length);
        cats.forEach((_, ci) => {
          const slotX = tx + 6 + ci * slot;
          n.series.forEach((s, si) => {
            const v = s.values[ci] ?? 0;
            const bh = (v / maxV) * gh;
            ctx.fillStyle = CHART_COLORS[si % CHART_COLORS.length]!;
            ctx.beginPath();
            ctx.roundRect(
              slotX + (slot - barW * n.series.length) / 2 + si * barW,
              ty + 4 + gh - bh,
              barW - 2,
              Math.max(0, bh),
              [3, 3, 0, 0] as unknown as number,
            );
            ctx.fill();
          });
        });
        // baseline
        ctx.strokeStyle = C.cardStroke;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx + 4, ty + 4 + gh);
        ctx.lineTo(tx + w - 8, ty + 4 + gh);
        ctx.stroke();
        drawCatLabels(ctx, cats, tx + 6 + slot / 2, slot, ty + 4 + gh + 12);
      }
      break;
    }
    case "image": {
      const img = getAssetImage(n.src);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(n.x, n.y, n.w, n.h, Math.min(R, n.w / 2, n.h / 2));
      ctx.clip();
      if (img) {
        drawImageCover(ctx, img, n.x, n.y, n.w, n.h);
      } else {
        loadAsset(n.src);
        ctx.fillStyle = C.cardPlain;
        ctx.fillRect(n.x, n.y, n.w, n.h);
        ctx.fillStyle = C.dim;
        ctx.font = `11px ${SANS}`;
        ctx.fillText("loading image…", n.x + PAD, n.y + 24);
      }
      ctx.restore();
      ctx.strokeStyle = C.cardStroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(n.x, n.y, n.w, n.h, Math.min(R, n.w / 2, n.h / 2));
      ctx.stroke();
      if (n.title) {
        ctx.fillStyle = C.dim;
        ctx.font = `11px ${SANS}`;
        ctx.fillText(n.title, n.x + 2, n.y - 6);
      }
      break;
    }
    case "code": {
      const { tx, ty, tw } = cardChrome(ctx, n, card ? C.codeBg : "rgba(22,22,22,0.55)");
      ctx.fillStyle = C.text2;
      ctx.font = `11px ${MONO}`;
      const maxLines = Math.max(1, Math.floor((n.y + n.h - PAD - ty) / 15));
      let ly = ty + 11;
      for (const ln of n.code.split(/\r?\n/).slice(0, maxLines)) {
        ctx.fillText(ln.slice(0, 120), tx, ly);
        ly += 15;
      }
      break;
    }
  }
}

function drawCatLabels(
  ctx: CanvasRenderingContext2D,
  cats: string[],
  x0: number,
  step: number,
  y: number,
): void {
  ctx.fillStyle = C.dim;
  ctx.font = `10px ${SANS}`;
  cats.forEach((c, i) => {
    const ln = wrapLines(ctx, c, Math.max(24, step - 6), 1)[0] ?? c;
    ctx.fillText(ln, x0 + i * step - ctx.measureText(ln).width / 2, y + 8);
  });
}

/** Iris segmen garis supaya ujungnya di batas kotak node (panah tak
 * menembus kartu). Approximasi: kotak berisi node. */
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
  // titik (x,y) di jalur center→(x0,y0), cari intersect boundary rect.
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

function drawEdge(
  ctx: CanvasRenderingContext2D,
  e: { from: string; to: string; label?: string; kind?: string },
  nodes: Map<string, DiagramNode>,
): void {
  const a = nodes.get(e.from);
  const b = nodes.get(e.to);
  if (!a || !b) return;
  const acx = a.x + a.w / 2;
  const acy = a.y + a.h / 2;
  const bcx = b.x + b.w / 2;
  const bcy = b.y + b.h / 2;
  const p1 = clipToRect(bcx, bcy, acx, acy, acx, acy, a.w, a.h);
  const p2 = clipToRect(acx, acy, bcx, bcy, bcx, bcy, b.w, b.h);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 1.5;
  if (e.kind === "dashed") ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.stroke();
  ctx.setLineDash([]);
  if (e.kind !== "line") {
    // arrowhead di p2, arah dari p1
    const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const sz = 7;
    ctx.fillStyle = C.edge;
    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p2.x - sz * Math.cos(ang - 0.42), p2.y - sz * Math.sin(ang - 0.42));
    ctx.lineTo(p2.x - sz * Math.cos(ang + 0.42), p2.y - sz * Math.sin(ang + 0.42));
    ctx.closePath();
    ctx.fill();
  }
  if (e.label) {
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    ctx.font = `10.5px ${SANS}`;
    const tw = ctx.measureText(e.label).width + 10;
    ctx.fillStyle = C.bg;
    ctx.strokeStyle = C.cardStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mx - tw / 2, my - 9, tw, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.edgeLabel;
    ctx.fillText(e.label, mx - tw / 2 + 5, my + 3.5);
  }
}

/** Gambar dokumen penuh (world coords; caller sudah set transform). */
export function drawDiagramDoc(ctx: CanvasRenderingContext2D, doc: DiagramDoc): void {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  for (const e of doc.edges) drawEdge(ctx, e, nodes);
  for (const n of doc.nodes) drawNode(ctx, n);
}

/** Preload image node (network) supaya render berikutnya lengkap. */
export async function prerenderDiagramAssets(doc: DiagramDoc): Promise<void> {
  const srcs = doc.nodes.filter((n) => n.type === "image").map((n) => (n as { src: string }).src);
  for (const src of srcs) loadAsset(src);
  if (!srcs.length) return;
  const t0 = Date.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const pending = srcs.filter((s) => !getAssetImage(s)).length;
      if (pending === 0 || Date.now() - t0 > 6000) resolve();
      else setTimeout(tick, 120);
    };
    tick();
  });
}

/** Offscreen canvas utk export PNG: ukuran doc.size × scale, bg gelap. */
export async function renderDiagramCanvas(doc: DiagramDoc, scale = 2): Promise<HTMLCanvasElement> {
  await prerenderDiagramAssets(doc);
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(doc.size.w * scale));
  cv.height = Math.max(1, Math.round(doc.size.h * scale));
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, doc.size.w, doc.size.h);
  drawDiagramDoc(ctx, doc);
  return cv;
}

/** Export PNG doc (scale 2x) → unduh; return nama file. */
export async function exportDiagramPng(doc: DiagramDoc): Promise<string> {
  const cv = await renderDiagramCanvas(doc, 2);
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, "image/png"));
  if (!blob) throw new Error("failed to encode PNG");
  const name = `${slug(doc.title)}.png`;
  download(blob, name);
  return name;
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "diagram"
  );
}

function download(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}

/** Transform auto-fit doc ke viewport (padding). */
export function diagramFit(
  doc: DiagramDoc,
  vw: number,
  vh: number,
): { scale: number; ox: number; oy: number } {
  const pad = 28;
  const s = Math.min((vw - pad * 2) / doc.size.w, (vh - pad * 2) / doc.size.h, 1);
  return {
    scale: s,
    ox: (vw - doc.size.w * s) / 2,
    oy: (vh - doc.size.h * s) / 2,
  };
}

"use client";
// D172/D174: renderer diagram (.diagram.json) — canvas 2D, dipakai tab Diagram
// (preview read-only, auto-fit + zoom/pan) DAN export PNG (render ulang 2x
// ke offscreen canvas; satu jalur render → preview = export). Gaya visual
// mengikuti token Yuika (surface #212121, text #ffffff, accent #007cf7)
// supaya diagram terasa "punya" aplikasi, bukan plugin asing.
// Read-only by design: fungsi ini TIDAK mengedit doc; sumber kebenaran
// = persona (raw JSON), user = konsumen visual.
//
// D174 (spec enhancement): dokumen di-prepare dulu (prepareDiagramDoc —
// auto-layout + band judul/legend), lalu digambar berlapis: group → edge →
// node → annotation → chrome dokumen (title/subtitle/footer/legend).
// Primitif bersama di shared.ts (daun graf, bebas siklus); modul terpecah:
// nodes.ts (node kaya), shapes.ts (shape/timeline/group), charts.ts (12
// chartKind), edges.ts (routing + rel semantik + annotation).
import type { DiagramDoc, DiagramLegend } from "@yuika/core/diagram";
import { diagramBounds } from "@yuika/core/diagram";
import { getAssetImage, loadAsset } from "../designAssets";
import { drawNode } from "./nodes";
import { drawEdge, drawAnnotationMarkers, drawAnnotationStrip, annotationStripHeight } from "./edges";
import { C, SANS } from "./shared";

export * from "./shared";

type DiagramLegendItem = DiagramLegend["items"][number];

/** Gambar dokumen penuh (world coords; caller sudah set transform). */
export function drawDiagramDoc(ctx: CanvasRenderingContext2D, doc: DiagramDoc): void {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  // 1. chrome kanvas: band judul (v2: + subtitle), footer, legend.
  drawDocChrome(ctx, doc);
  // 2. group containers di belakang segalanya.
  for (const n of doc.nodes) if (n.type === "group") drawNode(ctx, n, nodes);
  // 3. edges.
  for (const e of doc.edges) drawEdge(ctx, e, nodes);
  // 4. nodes.
  for (const n of doc.nodes) if (n.type !== "group") drawNode(ctx, n, nodes);
  // 5. marker annotation di node target (D176: catatan tampil saat HOVER
  //    sebagai tooltip di tab Diagram; callout selalu-tampil dihapus —
  //    PNG statis mendapat notes strip dari renderDiagramCanvas).
  drawAnnotationMarkers(ctx, doc, nodes);
}

/** Chrome dokumen: title band + subtitle + footer + legend panel (v2).
 *  v1 legacy: hanya title (di margin 40px, tanpa subtitle/footer). */
function drawDocChrome(ctx: CanvasRenderingContext2D, doc: DiagramDoc): void {
  const v2 = doc.version >= 2;
  if (doc.title) {
    ctx.fillStyle = C.text;
    ctx.font = `700 17px ${SANS}`;
    ctx.fillText(doc.title, 24, 28);
  }
  if (v2 && doc.subtitle) {
    ctx.fillStyle = C.dim;
    ctx.font = `12px ${SANS}`;
    ctx.fillText(doc.subtitle, 24, 48);
  }
  if (v2 && doc.footer) {
    // D176: footer di tengah lebar diagram (sejajar sumbu konten).
    ctx.fillStyle = C.dim;
    ctx.font = `10px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText(doc.footer, doc.size.w / 2, doc.size.h - 10);
    ctx.textAlign = "left";
  }
  if (v2 && doc.legend) drawLegend(ctx, doc);
}

/** Legend: jelaskan encoding visual (spec 4.4). Bottom = strip horizontal
 *  wrap di atas footer; left/right = panel vertikal pinggir; top = baris
 *  di bawah subtitle. */
function drawLegend(ctx: CanvasRenderingContext2D, doc: DiagramDoc): void {
  const lg = doc.legend!;
  const placement = lg.placement ?? "bottom";
  const itemH = 24;
  const drawItem = (x: number, y: number, item: DiagramLegendItem): number => {
    const color = item.color ?? C.accent;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    if (item.lineStyle === "dashed") ctx.setLineDash([5, 3]);
    if (item.lineStyle === "dotted") ctx.setLineDash([2, 3]);
    const shape = item.shape ?? "rect";
    if (shape === "line") {
      ctx.beginPath();
      ctx.moveTo(x, y + itemH / 2 - 4);
      ctx.lineTo(x + 16, y + itemH / 2 - 4);
      ctx.stroke();
    } else if (shape === "circle") {
      ctx.beginPath();
      ctx.arc(x + 8, y + itemH / 2 - 4, 6, 0, Math.PI * 2);
      if (item.lineStyle) ctx.stroke();
      else ctx.fill();
    } else {
      ctx.fillRect(x, y + itemH / 2 - 10, 14, 12);
    }
    ctx.setLineDash([]);
    ctx.fillStyle = C.text2;
    ctx.font = `11px ${SANS}`;
    ctx.fillText(item.label, x + 22, y + itemH / 2 - 1);
    if (item.note) {
      ctx.fillStyle = C.dim;
      ctx.font = `10px ${SANS}`;
      ctx.fillText(`(${item.note})`, x + 22 + ctx.measureText(item.label).width + 10, y + itemH / 2 - 1);
    }
    ctx.font = `11px ${SANS}`;
    return 22 + ctx.measureText(item.label).width + (item.note ? ctx.measureText(item.note).width + 20 : 0) + 18;
  };
  if (lg.title) {
    ctx.fillStyle = C.dim;
    ctx.font = `600 10px ${SANS}`;
    const title = `LEGEND${lg.title ? ` — ${lg.title}` : ""}`;
    ctx.fillText(title.toUpperCase(), 24, doc.size.h - (doc.footer ? 46 : 30));
  }
  if (placement === "bottom" || placement === "top") {
    const baseY = placement === "bottom" ? doc.size.h - (doc.footer ? 40 : 24) - itemH : (doc.subtitle ? 64 : 44);
    let x = 24;
    let y = baseY;
    const maxW = doc.size.w - 48;
    for (const item of lg.items) {
      ctx.font = `11px ${SANS}`;
      const w = 22 + ctx.measureText(item.label).width + (item.note ? ctx.measureText(item.note).width + 20 : 0) + 18;
      if (x + w > maxW + 24 && x > 24) {
        x = 24;
        y -= itemH;
      }
      drawItem(x, y, item);
      x += w;
    }
  } else {
    // left/right panel vertikal dengan backdrop.
    const panelW = 190;
    const px = placement === "right" ? doc.size.w - panelW - 12 : 12;
    ctx.fillStyle = "rgba(26,26,26,0.72)";
    ctx.strokeStyle = C.cardStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px, 90, panelW, lg.items.length * itemH + 18, 8);
    ctx.fill();
    ctx.stroke();
    lg.items.forEach((item, i) => {
      drawItem(px + 12, 100 + i * itemH, item);
    });
  }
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

/** Offscreen canvas utk export PNG: ukuran EXPORT BOUNDS (auto-expand bila
 *  konten melebihi size — spec 5.4: canvas bukan pemotong tak terlihat),
 *  bg gelap. D176: annotation (hover tooltip di viewer) dirender sebagai
 *  NOTES STRIP di bawah diagram — PNG statis tidak punya hover, catatan
 *  tidak boleh kepotong / menimpa konten. */
export async function renderDiagramCanvas(doc: DiagramDoc, scale = 2): Promise<HTMLCanvasElement> {
  await prerenderDiagramAssets(doc);
  const b = diagramBounds(doc);
  const w = Math.max(doc.size.w, Math.round(b.x + b.w + 40));
  // ukur tinggi strip annotation dulu (canvas ukur sebelum alokasi final).
  const meas = document.createElement("canvas").getContext("2d");
  const stripH = meas ? annotationStripHeight(meas, doc, w) : 0;
  const bodyH = Math.max(doc.size.h, Math.round(b.y + b.h + 40));
  const h = bodyH + stripH;
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(w * scale));
  cv.height = Math.max(1, Math.round(h * scale));
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, h);
  drawDiagramDoc(ctx, doc);
  if (stripH > 0) {
    const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
    drawAnnotationStrip(ctx, doc, nodes, bodyH + 12, w);
  }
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

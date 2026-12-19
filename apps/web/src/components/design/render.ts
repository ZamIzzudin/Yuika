"use client";
// P2-QUA-1 (split dari DesignCanvas.tsx): renderer canvas 2D murni —
// satu-satunya pemilik cara bentuk DIGAMBAR (fill/stroke/teks wrap/icon/
// image/radius + seleksi & handle 8 arah + clip children). Dipakai juga
// oleh lib/designExport.ts via jalur yang sama.
import type { DesignPage, DesignShape } from "@yuika/core/design";
import { getAssetImage, loadAsset } from "@/lib/designAssets";
import { getIconImage, loadIcon } from "@/lib/iconAssets";
import { canvasPos, handlePoints, hasChildren } from "./geometry";

export function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: DesignShape,
  page: DesignPage,
  selIds: Set<string>,
  view: { zoom: number; ox: number; oy: number },
  depth = 0,
  singleSel = false,
): void {
  if (shape.hidden) return;
  const pos = canvasPos(shape, page);
  const x = (pos.x + view.ox) * view.zoom;
  const y = (pos.y + view.oy) * view.zoom;
  const w = shape.width * view.zoom;
  const h = shape.height * view.zoom;
  ctx.save();
  ctx.globalAlpha = (shape.opacity ?? 1) * (shape.fills[0]?.opacity ?? 1);
  const fill = shape.fills[0]?.color ?? "#00000000";
  ctx.fillStyle = fill;  if (shape.type === "circle") {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    if (shape.stroke && shape.stroke.width > 0) {
      ctx.strokeStyle = shape.stroke.color;
      ctx.lineWidth = shape.stroke.width * view.zoom;
      ctx.stroke();
    }
  } else if (shape.type === "text") {
    // D127 (fix "label tidak tampil"): alpha teks HANYA shape.opacity - paritas
    // dengan prototype. Kalikan fills[0].opacity (fillOpacity tool) membuat
    // label alpha-0 / pudar di canvas padahal di "Try it" tampil normal.
    ctx.globalAlpha = shape.opacity ?? 1;
    ctx.fillStyle = shape.color;
    const fs = shape.fontSize * view.zoom;
    ctx.font = `${shape.fontWeight ?? 400} ${fs}px ${shape.fontFamily ? `"${shape.fontFamily}", ` : ""}ui-sans-serif, system-ui, sans-serif`;
    ctx.textBaseline = "alphabetic";
    const lh = fs * (shape.lineHeight ?? 1.35);
    const lines = shape.text.split("\n");
    // word wrap sederhana
    const wrapped: string[] = [];
    for (const ln of lines) {
      let cur = "";
      for (const word of ln.split(" ")) {
        const t = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(t).width > w && cur) {
          wrapped.push(cur);
          cur = word;
        } else cur = t;
      }
      wrapped.push(cur);
    }
    const tx =
      shape.align === "center"
        ? x + w / 2
        : shape.align === "right"
          ? x + w
          : x;
    ctx.textAlign =
      shape.align === "center"
        ? "center"
        : shape.align === "right"
          ? "right"
          : "left";
    // D132: paritas penuh dengan prototype (DOM flex center + overflow hidden).
    // DOM menempatkan baseline tiap baris di top + half-leading + ascent, dengan
    // half-leading = (lineHeight - (ascent + descent)) / 2 (distribusi leading
    // CSS). Block teks di-center TANPA clamp (flex center juga saat teks lebih
    // tinggi dari kotak) lalu di-clip ke kotak shape (overflow: hidden).
    // textBaseline "top" (D129) meng-anchor em box, bukan baseline DOM, sehingga
    // ink teks selalu ~half-leading lebih tinggi daripada "Try it"; clamp
    // Math.max membuat teks menempel atas saat overflow (DOM tetap center).
    const met = ctx.measureText("Mg");
    const asc = (met as TextMetrics).fontBoundingBoxAscent ?? fs * 0.8;
    const desc = (met as TextMetrics).fontBoundingBoxDescent ?? fs * 0.2;
    const half = (lh - (asc + desc)) / 2;
    const blockTop = (h - wrapped.length * lh) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    wrapped.forEach((t, i) => { ctx.fillText(t, tx, y + blockTop + i * lh + half + asc); });
    ctx.restore();
  } else if (shape.type === "icon") {
    // D103: ikon SVG bank — image pre-warna (data URL), contain di kotak shape
    const img = getIconImage(shape.icon, fill);
    if (img) {
      ctx.drawImage(img, x, y, w, h);
    } else {
      loadIcon(shape.icon, fill); // trigger decode; re-render saat siap
      ctx.strokeStyle = "#52525b";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
    }
  } else if (shape.type === "image") {
    const img = getAssetImage(shape.src);
    // D137: clamp radius di unit WORLD (shape.*), baru diskalakan zoom —
    // sebelumnya min(radius, w/2, h/2) campur unit (w/h sudah ×zoom) lalu
    // dikali zoom LAGI: saat zoom-out radius menyusut ~zoom² → subpixel →
    // sudut tampak kotak, padahal zoom-in normal (laporan user D137).
    const r0 = Math.min(shape.radius ?? 0, shape.width / 2, shape.height / 2) * view.zoom;
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r0);
      ctx.clip();
      const fit = shape.fit ?? "cover";
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      let dw = w;
      let dh = h;
      let dx = x;
      let dy = y;
      if (fit !== "stretch") {
        const sc =
          fit === "cover" ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
        dw = iw * sc;
        dh = ih * sc;
        dx = x + (w - dw) / 2;
        dy = y + (h - dh) / 2;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    } else {
      loadAsset(shape.src); // trigger fetch; re-render saat siap
      ctx.fillStyle = shape.fills[0]?.color ?? "#1c1c24";
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r0);
      ctx.fill();
      ctx.strokeStyle = "#3a3a44";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y);
      ctx.strokeStyle = "#2c2c34";
      ctx.stroke();
    }
  } else if (shape.type === "group") {
    // group = wadah logis tanpa visual sendiri (hanya children + selection)
  } else {
    const r = Math.min(shape.radius ?? 0, shape.width / 2, shape.height / 2) * view.zoom;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    // D92: background image frame (cover, di-clip bentuk rounded)
    if (shape.type === "frame" && shape.fills[0]?.image) {
      const img = getAssetImage(shape.fills[0].image);
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        ctx.clip();
        const sc = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * sc;
        const dh = img.naturalHeight * sc;
        ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        ctx.restore();
      } else loadAsset(shape.fills[0].image);
    }
    if (shape.stroke && shape.stroke.width > 0) {
      ctx.strokeStyle = shape.stroke.color;
      ctx.lineWidth = shape.stroke.width * view.zoom;
      ctx.stroke();
    }
    if (shape.type === "frame" && selIds.has(shape.id)) {
      // D128: nama frame hanya saat TERPILIH (gaya Figma) + warna aksen
      // seleksi. Sebelumnya setiap frame menggambar namanya abu-abu — di
      // komponen bersarang nama menumpuk dengan konten komponen lain dan
      // sulit dibedakan dari teks sungguhan. Identifikasi nama tetap ada di
      // layers tree + panel properties; label on-canvas muncul saat terpilih.
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#38bdf8";
      ctx.font = `${11 * view.zoom}px ui-sans-serif, system-ui`;
      ctx.textAlign = "left";
      ctx.fillText(shape.name, x, y - 6 * view.zoom);
    }
  }
  ctx.restore();
  if (selIds.has(shape.id)) {
    ctx.save();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 1, y - 1, w + 2, h + 2, 3);
    ctx.stroke();
    if (depth === 0 && singleSel) {
      // D92: 8 handle resize (sudut + sisi) — hanya seleksi tunggal
      ctx.fillStyle = "#0c0c10";
      for (const hp of Object.values(handlePoints({ x, y }, w, h))) {
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  if (hasChildren(shape)) {
    // D137: paritas prototype — frame = overflow:hidden + borderRadius,
    // jadi children DI-CLIP ke bentuk frame (termasuk sudut rounded).
    // Tanpa ini, ubah radius frame yang punya child full-bleed tidak
    // terlihat di canvas (sudut child tetap kotak) padahal di "Try it"
    // sudah rounded — laporan user D137.
    if (shape.type === "frame") {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, Math.min(shape.radius ?? 0, shape.width / 2, shape.height / 2) * view.zoom);
      ctx.clip();
      for (const c of shape.children) {
        const ch = page.shapes[c];
        if (ch) drawShape(ctx, ch, page, selIds, view, depth + 1, singleSel);
      }
      ctx.restore();
    } else {
      for (const c of shape.children) {
        const ch = page.shapes[c];
        if (ch) drawShape(ctx, ch, page, selIds, view, depth + 1, singleSel);
      }
    }
  }
}


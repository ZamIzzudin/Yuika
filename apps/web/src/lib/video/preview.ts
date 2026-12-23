"use client";
// D233: renderer preview video (.video.json) — canvas 2D deterministik
// function-of-t (satu jalur render: preview; export frame = batch
// berikutnya). Kinetic text fade+rise stagger, image scene (asset
// engine design canvas), caption bar, indikator voice-over (TTS belum —
// batch D; indikator jujur, bukan audio palsu), progress bar timeline
// per scene. Read-only by design: sumber kebenaran = persona (raw JSON).
//
// Deterministik: fungsi ini murni (ctx, doc, t) — tidak membaca waktu
// riil; player (VideoTab) yang menggerakkan t (rAF / scrub manual).
import type { VideoDoc, VideoScene } from "@yuika/core/video";
import { sceneMotion } from "@yuika/core/video";
import { getAssetImage, loadAsset } from "../designAssets";
import { C, SANS } from "@/lib/diagram/shared";

/** Format 0:04.2 (menit:detik.persepuluh) utk UI player. */
export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(1)}`;
}

/** Preload semua image scene (network) → render berikutnya lengkap
 *  (pola preloadDiagramImages). */
export function preloadVideoImages(doc: VideoDoc): void {
  for (const s of doc.scenes) {
    if (s.visual.kind === "image") loadAsset(s.visual.path);
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) {
      out.push(line);
      line = w;
    } else {
      line = t;
    }
  }
  if (line) out.push(line);
  return out;
}

/** Alpha masuk tiap baris: stagger 12% durasi scene, rise 25%. */
function lineAlpha(p: number, i: number): number {
  const start = i * 0.12;
  return Math.max(0, Math.min(1, (p - start) / 0.25));
}

function drawKineticText(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  s: VideoScene,
  p: number,
): void {
  const emphasis = s.visual.kind === "kinetic-text" ? s.visual.emphasis : "none";
  const lines = s.visual.kind === "kinetic-text" ? s.visual.lines : [];
  const maxW = W * 0.78;
  let font: string;
  let lh: number;
  if (emphasis === "title") {
    font = `700 ${Math.round(W / 22)}px ${SANS}`;
    lh = Math.round(W / 15);
  } else if (emphasis === "quote") {
    font = `500 ${Math.round(W / 30)}px ${SANS}`;
    lh = Math.round(W / 19);
  } else {
    font = `400 ${Math.round(W / 34)}px ${SANS}`;
    lh = Math.round(W / 22);
  }
  ctx.font = font;
  ctx.textAlign = "center";
  const laid = lines.map((l) => wrap(ctx, l, maxW));
  const total = laid.reduce((n, ls) => n + ls.length, 0);
  let y = H / 2 - ((total - 1) * lh) / 2;
  for (let li = 0; li < laid.length; li++) {
    for (const text of laid[li]!) {
      const a = lineAlpha(p, li);
      if (a > 0) {
        ctx.globalAlpha = a;
        ctx.fillStyle = emphasis === "quote" ? C.text : C.text;
        ctx.fillText(text, W / 2, y + (1 - a) * lh * 0.35);
      }
      y += lh;
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
}

function drawImageScene(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  s: VideoScene,
): void {
  if (s.visual.kind !== "image") return;
  const img = getAssetImage(s.visual.path);
  if (!img) {
    ctx.fillStyle = C.dim;
    ctx.font = `400 ${Math.round(W / 48)}px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText("loading image...", W / 2, H / 2);
    ctx.textAlign = "left";
    return;
  }
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale =
    s.visual.fit === "cover"
      ? Math.max(W / iw, H / ih)
      : Math.min(W / iw, H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  if (s.visual.credit) {
    const t = s.visual.credit;
    ctx.font = `400 ${Math.round(W / 56)}px ${SANS}`;
    const tw = ctx.measureText(t).width;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(W - tw - 28, H - 46, tw + 20, 26);
    ctx.fillStyle = C.dim;
    ctx.fillText(t, W - tw - 18, H - 28);
  }
}

/** SATU frame pada waktu t (detik). Player memanggil ini per rAF.
 *  D235: `sculptMode` — scene aktif berkind sculpt: visual 3D dirender
 *  layer WebGL DI BAWAH canvas ini → background TIDAK diisi (canvas
 *  transparan) dan konten 2D dilewati; overlay (caption, chip voice,
 *  counter, progress) tetap digambar di sini.
 *  D237: `selectedSceneIds` — outline accent pada segmen scene terpilih
 *  di progress bar (seleksi utk attach ke chat; hanya player, tidak
 *  pernah masuk file — video doc read-only by design).
 *  D239: `overlay: false` — MODE EXPORT: elemen player (chip voice,
 *  counter, progress bar, outline seleksi, teks diagnostik gap)
 *  DILEWATI; konten scene (kinetic text, image, credit, caption)
 *  tetap — satu jalur render preview = export, bedanya hanya chrome
 *  player (bukan render duplikat). */
export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  doc: VideoDoc,
  t: number,
  opts?: { sculptMode?: boolean; loadingText?: string | null; selectedSceneIds?: string[]; overlay?: boolean; voiceMuted?: boolean },
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  // background: scene aktif atau layar kosong (gap = warning lint).
  const s =
    doc.scenes.find((sc) => t >= sc.t0 && t < sc.t1) ?? null;
  const sculptMode = opts?.sculptMode === true && s !== null;
  if (sculptMode) ctx.clearRect(0, 0, W, H);
  else {
    ctx.fillStyle = s?.background ?? "#07090c";
    ctx.fillRect(0, 0, W, H);
  }

  if (s) {
    const d = s.t1 - s.t0;
    const p = d > 0 ? Math.max(0, Math.min(1, (t - s.t0) / d)) : 0;

    // D234: motion keyframe (pan/zoom) — hanya visual scene yang bergerak;
    // overlay (caption, chip voice, counter, progress) tetap diam.
    const m = sceneMotion(s, t);
    const moving = m.panX !== 0 || m.panY !== 0 || m.zoom !== 1;
    if (moving && !sculptMode) {
      ctx.save();
      ctx.translate(W / 2 + m.panX * W, H / 2 + m.panY * H);
      ctx.scale(m.zoom, m.zoom);
      ctx.translate(-W / 2, -H / 2);
    }
    if (s.visual.kind === "image" && !sculptMode) drawImageScene(ctx, W, H, s);
    else if (s.visual.kind === "kinetic-text" && !sculptMode) drawKineticText(ctx, W, H, s, p);
    else if (sculptMode && opts?.loadingText) {
      ctx.fillStyle = C.dim;
      ctx.font = `400 ${Math.round(W / 48)}px ${SANS}`;
      ctx.textAlign = "center";
      ctx.fillText(opts.loadingText, W / 2, H / 2);
      ctx.textAlign = "left";
    }
    if (moving && !sculptMode) ctx.restore();

    // caption bar (subtitle selalu tampil sepanjang scene).
    if (s.caption) {
      const fs = Math.round(W / 44);
      ctx.font = `400 ${fs}px ${SANS}`;
      const tw = ctx.measureText(s.caption).width;
      const bw = tw + 36;
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.fillRect((W - bw) / 2, H - fs * 3.2, bw, fs * 1.9);
      ctx.fillStyle = C.text;
      ctx.textAlign = "center";
      ctx.fillText(s.caption, W / 2, H - fs * 1.9);
      ctx.textAlign = "left";
    }

    // indikator voice-over (jujur: preview tanpa suara bila TTS belum
    // siap/gagal; D240 voiceMuted=false saat audio scene aktif bunyi).
    if (s.voice && opts?.overlay !== false) {
      ctx.font = `500 ${Math.round(W / 64)}px ${SANS}`;
      const label = opts?.voiceMuted === false ? "voice-over" : "voice-over (muted)";
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(W - tw - 34, 26, tw + 22, 30);
      ctx.fillStyle = C.dim;
      ctx.fillText(label, W - tw - 23, 46);
    }

    // pojok kiri: counter scene + judul scene kecil (chrome player).
    if (opts?.overlay !== false) {
      ctx.font = `500 ${Math.round(W / 64)}px ${SANS}`;
      const idx = doc.scenes.indexOf(s) + 1;
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillText(`${String(idx).padStart(2, "0")}/${String(doc.scenes.length).padStart(2, "0")} ${s.title}`, 24, 46);
    }
  } else if (t < Math.max(...doc.scenes.map((x) => x.t1)) && opts?.overlay !== false) {
    // teks diagnostik gap = peringatan player, bukan konten video.
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.font = `400 ${Math.round(W / 44)}px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText("gap between scenes", W / 2, H / 2);
    ctx.textAlign = "left";
  }

  // progress bar: segmen scene + playhead (chrome player; export skip).
  const total = Math.max(...doc.scenes.map((x) => x.t1));
  if (total > 0 && opts?.overlay !== false) {
    const barH = 6;
    const y = H - barH - 10;
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(0, y, W, barH);
    for (const sc of doc.scenes) {
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect((sc.t0 / total) * W, y, ((sc.t1 - sc.t0) / total) * W, barH);
    }
    ctx.fillStyle = C.accent;
    ctx.fillRect(0, y, Math.min(1, t / total) * W, barH);
    // D237: seleksi scene (attach ke chat) — outline accent di sekitar
    // segmen scene terpilih (digambar SETELAH bar; murni display player).
    const selIds = opts?.selectedSceneIds;
    if (selIds && selIds.length > 0) {
      const selSet = new Set(selIds);
      for (const sc of doc.scenes) {
        if (!selSet.has(sc.id)) continue;
        const x = (sc.t0 / total) * W;
        const w = ((sc.t1 - sc.t0) / total) * W;
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = Math.max(2, Math.round(barH / 3));
        ctx.strokeRect(x - ctx.lineWidth / 2, y - ctx.lineWidth / 2, w + ctx.lineWidth, barH + ctx.lineWidth);
      }
    }
  }
}

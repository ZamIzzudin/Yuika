"use client";
// D239: export video client-side — timeline .video.json → file .webm
// via MediaRecorder + canvas.captureStream (encode VP8/9 di browser,
// TANPA server). Satu jalur render dengan preview (renderVideoFrame;
// overlay=false → chrome player dilewati, konten tetap) → invariant
// preview = export per frame.
//
// Kejujuran batasan (didokumentasikan, bukan disembunyikan):
// - REALTIME: MediaRecorder men-stamp frame dari jam dinding saat
//   requestFrame/captureStream sampling → ekspor berjalan sepanjang
//   durasi video (8s video = 8s ekspor). Encode offline lebih cepat
//   itu batch WebCodecs berikutnya.
// - TANPA AUDIO: voice-over masih teks (chip muted di preview);
//   TTS + mux audio = batch berikutnya.
// - Scene sculpt: layer WebGL export terpisah (canvas doc.size,
//   dpr=1) — sama kernel previewSculpt (invariant geometri).
import type { VideoDoc, VideoScene } from "@yuika/core/video";
import { videoDuration } from "@yuika/core/video";
import { getAssetImage, loadAsset } from "../designAssets";
import { renderVideoFrame } from "./preview";
import { createSculptLayer, type SculptLayer } from "./sculptLayer";

export interface ExportProgress {
  phase: "prepare" | "encode" | "done";
  /** detik timeline yang sudah dirender (encode), 0 utk fase lain. */
  t: number;
  duration: number;
}

/** Nama file hasil: videos/teaser.video.json → teaser.webm. */
export function exportVideoName(relPath: string): string {
  const base = relPath.replace(/\\/g, "/").split("/").pop() ?? "video";
  return `${base.replace(/\.video\.json$/i, "").replace(/\.json$/i, "")}.webm`;
}

/** Pilih mime encoder: VP9 → VP8 → webm polos (fallback jejak jujur). */
export function pickRecorderMime(isSupported: (t: string) => boolean): string | null {
  for (const m of ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    if (isSupported(m)) return m;
  }
  return null;
}

/** Tunggu image scene siap (poll cache asset; cap timeout). */
async function waitForAssets(paths: string[], timeoutMs: number): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    if (paths.every((p) => getAssetImage(p) !== null)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Render satu frame export ke ctx (2D konten + caption; tanpa chrome). */
function renderExportFrame(
  ctx: CanvasRenderingContext2D,
  doc: VideoDoc,
  t: number,
  gl: HTMLCanvasElement | null,
): void {
  const s = doc.scenes.find((sc) => t >= sc.t0 && t < sc.t1) ?? null;
  if (s?.visual.kind === "sculpt" && gl) {
    // sculpt: layer WebGL export sudah render frame ini di gl → komposit
    // DI BAWAH overlay 2D transparan (pola stacking player D235).
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(gl, 0, 0, ctx.canvas.width, ctx.canvas.height);
    renderVideoFrame(ctx, doc, t, { sculptMode: true, overlay: false });
  } else {
    renderVideoFrame(ctx, doc, t, { overlay: false });
  }
}

/** Ekspor penuh: render realtime + MediaRecorder → blob webm.
 *  Melempar Error dengan pesan Inggris (UI menampilkannya apa adanya). */
export async function exportVideoDoc(opts: {
  doc: VideoDoc;
  relPath: string;
  fetchSculpt: (path: string) => Promise<string>;
  onProgress?: (p: ExportProgress) => void;
}): Promise<{ blob: Blob; name: string; mime: string }> {
  const { doc, relPath, fetchSculpt, onProgress } = opts;
  if (typeof MediaRecorder === "undefined") {
    throw new Error("This browser cannot export video (MediaRecorder is missing)");
  }
  const mime = pickRecorderMime((t) => MediaRecorder.isTypeSupported(t));
  if (!mime) throw new Error("This browser cannot export video (no webm encoder)");
  const duration = videoDuration(doc);
  if (duration <= 0) throw new Error("video document has zero duration");

  onProgress?.({ phase: "prepare", t: 0, duration });
  // warmup image (network) — jangan mulai encode dengan frame "loading".
  const imgPaths = doc.scenes.flatMap((s) => (s.visual.kind === "image" ? [s.visual.path] : []));
  for (const p of imgPaths) loadAsset(p);
  if (imgPaths.length > 0) await waitForAssets(imgPaths, 15_000);

  // canvas export pada resolusi dokumen (bukan ukuran player box).
  const canvas = document.createElement("canvas");
  canvas.width = doc.size.w;
  canvas.height = doc.size.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("failed to create export canvas");
  ctx.fillStyle = "#07090c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // layer WebGL export (hanya bila ada scene sculpt): resolusi dokumen,
  // kernel sama dengan preview (invariant preview = export).
  const sculptScenes = doc.scenes.filter((s) => s.visual.kind === "sculpt");
  let gl: HTMLCanvasElement | null = null;
  let layer: SculptLayer | null = null;
  let layerPath: string | null = null;
  try {
    if (sculptScenes.length > 0) {
      gl = document.createElement("canvas");
      gl.width = doc.size.w;
      gl.height = doc.size.h;
      layer = await createSculptLayer(gl);
      const first = sculptScenes.find((s) => s.visual.kind === "sculpt")!;
      layerPath = (first.visual as { path: string }).path;
      await layer.setSource(await fetchSculpt(layerPath));
      layer.resize(doc.size.w, doc.size.h, 1);
    }

    const stream = canvas.captureStream(doc.fps);
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error("export recorder failed"));
    });
    recorder.start(250);

    // loop realtime (jam dinding — MediaRecorder men-stamp waktu riil;
    // 8s video = 8s ekspor, didokumentasikan di header modul).
    await new Promise<void>((resolve) => {
      const start = performance.now();
      const renderScene = (s: VideoScene, t: number) => {
        if (s.visual.kind === "sculpt" && layer) {
          const p = s.visual.path;
          return (async () => {
            // scene sculpt berganti file → muat source-nya dulu (stall
            // singkat; canvas memegang frame terakhir — timing aman).
            if (p !== layerPath) {
              layerPath = p;
              await layer.setSource(await fetchSculpt(p));
              layer.resize(doc.size.w, doc.size.h, 1);
            }
            layer.render(s, t);
          })();
        }
        return undefined;
      };
      const step = () => {
        const t = (performance.now() - start) / 1000;
        if (t >= duration) {
          renderExportFrame(ctx, doc, Math.max(0, duration - 0.001), gl);
          resolve();
          return;
        }
        const s = doc.scenes.find((sc) => t >= sc.t0 && t < sc.t1) ?? null;
        const pending = s ? renderScene(s, t) : undefined;
        if (pending) void pending.then(() => {});
        renderExportFrame(ctx, doc, t, gl);
        onProgress?.({ phase: "encode", t, duration });
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

    // beri recorder 250ms ekor supaya frame akhir ikut ter-sample.
    await new Promise((r) => setTimeout(r, 300));
    recorder.stop();
    await stopped;
    onProgress?.({ phase: "done", t: duration, duration });
    return { blob: new Blob(chunks, { type: mime }), name: exportVideoName(relPath), mime };
  } finally {
    layer?.dispose();
  }
}

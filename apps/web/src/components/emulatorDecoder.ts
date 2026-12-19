"use client";

// D142: decoder stream emulator tapflow untuk kanvas 2D Yuika.
// Subset dari pipeline decoder tapflow (MIT, github.com/jo-duhan/tapflow):
// H.264 Annex-B → NAL → AVCC → WebCodecs VideoDecoder → kanvas; plus
// frame JPEG (jalur iOS). Audio, clipboard, perf, posture = di luar cakupan.
import {
  splitNalUnits,
  h264CodecString,
  buildAvccRecord,
  buildAvccAccessUnit,
  TAPFLOW_CODEC_H264,
  TAPFLOW_CODEC_JPEG,
  type TapflowEnvelope,
} from "@yuika/core/emulator";

/** Render frame emulator ke satu kanvas 2D. */
export class EmulatorDecoder {
  private ctx: CanvasRenderingContext2D | null = null;
  private video: VideoDecoder | null = null;
  private sps: Uint8Array | null = null;
  private pps: Uint8Array | null = null;
  private frameCount = 0;
  /** Terakhir fps terhitung (dihitung caller via countFrame). */
  frames = 0;
  lastFps = 0;
  private fpsWindow = { at: 0, n: 0 };

  /** D165: ukuran frame ASLI terakhir (displayWidth/Height h264, bitmap
   * JPEG/PNG) — dipanggil setiap kali berubah (frame pertama / rotasi /
   * resolusi berganti). Client memakai ini sebagai sumber rasio utama
   * supaya canvas TIDAK pernah ter-stretch walau pesan "ready" hilang. */
  private readonly onSize: ((w: number, h: number) => void) | null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    onSize?: (w: number, h: number) => void,
  ) {
    this.ctx = canvas.getContext("2d");
    this.onSize = onSize ?? null;
  }

  /** Ukuran kanvas di-update dari frame pertama / perubahan resolusi. */
  private ensureSize(w: number, h: number): void {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.onSize?.(w, h);
    }
  }

  handleFrame(env: TapflowEnvelope): void {
    if (env.codec === TAPFLOW_CODEC_H264) {
      this.decodeH264(env.body);
    } else if (env.codec === TAPFLOW_CODEC_JPEG) {
      void this.decodeJpeg(env.body);
    }
    // AUDIO diabaikan (v1: tanpa suara).
  }

  private countFrame(): void {
    this.frames++;
    const now = performance.now();
    this.fpsWindow.n++;
    if (now - this.fpsWindow.at >= 1000) {
      this.lastFps = Math.round((this.fpsWindow.n * 1000) / (now - this.fpsWindow.at));
      this.fpsWindow = { at: now, n: 0 };
    }
  }

  private decodeH264(data: Uint8Array): void {
    const vcl: Uint8Array[] = [];
    let hasIDR = false;
    for (const nal of splitNalUnits(data)) {
      const t = (nal[0] ?? 0) & 0x1f;
      if (t === 7) {
        const changed =
          !this.sps ||
          nal.length !== this.sps.length ||
          nal.some((b, i) => b !== this.sps![i]);
        this.sps = nal;
        if (changed && this.video) {
          // SPS berganti (rotasi/restart stream): decoder dibangun ulang.
          try {
            this.video.close();
          } catch {
            /* sudah tertutup */
          }
          this.video = null;
        }
      } else if (t === 8) {
        this.pps = nal;
      } else if (t >= 1 && t <= 5) {
        if (t === 5) hasIDR = true;
        vcl.push(nal);
      }
    }
    if (hasIDR && this.sps && this.pps && !this.video) this.initDecoder(this.sps, this.pps);
    if (!this.video || vcl.length === 0) return;
    const au = buildAvccAccessUnit(vcl);
    const timestamp = Math.round(this.frameCount++ * (1_000_000 / 30));
    try {
      this.video.decode(
        new EncodedVideoChunk({ type: hasIDR ? "key" : "delta", timestamp, data: au }),
      );
    } catch {
      // decoder tertutup/error: frame dibuang, keyframe berikutnya membangun ulang
    }
  }

  private initDecoder(sps: Uint8Array, pps: Uint8Array): void {
    if (typeof VideoDecoder === "undefined") return; // browser tanpa WebCodecs
    const output = (frame: VideoFrame): void => {
      const ctx = this.ctx;
      if (ctx) {
        this.ensureSize(frame.displayWidth, frame.displayHeight);
        ctx.drawImage(frame, 0, 0, frame.displayWidth, frame.displayHeight);
        this.countFrame();
      }
      frame.close();
    };
    try {
      this.video = new VideoDecoder({
        output,
        error: () => {
          this.video = null;
        },
      });
      this.video.configure({
        codec: h264CodecString(sps),
        description: buildAvccRecord(sps, pps),
        optimizeForLatency: true,
      });
    } catch {
      this.video = null;
    }
  }

  private async decodeJpeg(data: Uint8Array): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const bmp = await createImageBitmap(
        new Blob([new Uint8Array(data)], { type: "image/jpeg" }),
      );
      this.ensureSize(bmp.width, bmp.height);
      ctx.drawImage(bmp, 0, 0, bmp.width, bmp.height);
      this.countFrame();
      bmp.close();
    } catch {
      // frame JPEG rusak: dilewati
    }
  }

  close(): void {
    try {
      this.video?.close();
    } catch {
      /* sudah tertutup */
    }
    this.video = null;
    this.sps = null;
    this.pps = null;
  }
}

export { TAPFLOW_CODEC_H264, TAPFLOW_CODEC_JPEG };

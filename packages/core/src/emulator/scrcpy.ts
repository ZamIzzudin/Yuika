// @yuika/core, D143: sesi scrcpy-server (video + kontrol) — port inti dari
// tapflow android-agent (MIT), dipangkas ke subset Yuika:
//   * push scrcpy-server.jar (vendored, Apache-2.0) → app_process di device
//   * tunnel_forward ke abstract socket, DUA koneksi TCP berurutan:
//     accept #1 = video socket, accept #2 = control socket
//   * header meta 76 byte (nama 64 + codec 4 + W,H u32be) + 12 byte
//     packet meta (PTS+flags CONFIG/KEY_FRAME, length) per paket
//   * kontrol biner: INJECT_TOUCH_EVENT 32 byte, INJECT_KEYCODE 14 byte,
//     RESET_VIDEO 1 byte (minta IDR baru utk recovery cepat)
// Video: H.264 Annex-B, encoder software OMX, portrait terkunci
// (capture_orientation=@0 → SPS tidak pernah berganti saat rotasi).
import net from "node:net";
import path from "node:path";
import fs from "node:fs";
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { adbPath, cmdOf } from "./adb.js";
import { moduleLogger } from "../logger.js";

const log = moduleLogger("emulator:scrcpy");

const SCRCPY_SERVER_VERSION = "3.3.4";
const DEVICE_PATH = "/data/local/tmp/scrcpy-server.jar";

// Args per-sesi (scid unik → socket name scrcpy_<scid> harus dikirim ke
// server; tanpa ini server bind socket "scrcpy" polos dan adb forward kita
// tidak pernah nyambung — bug tersembunyi sejak D143, JPEG polling yang
// menutupi; ketahuan saat redroid Android 16 D155).
function serverArgs(scid: string): string[] {
  return [
    `CLASSPATH=${DEVICE_PATH} app_process / com.genymobile.scrcpy.Server`,
    SCRCPY_SERVER_VERSION,
    `scid=${scid}`,
    "tunnel_forward=true",
    "video_codec=h264",
    // D169: JANGAN pin video_encoder. Diagnosis VPS (redroid 15.0.0-250627):
    // image itu HANYA punya OMX.google.h264.encoder — c2.android.avc.encoder
    // tidak ada → "Video encoder not found" → JPEG fallback selamanya.
    // Device lain (hp fisik, Android 16+) kebalikannya (OMX dihapus, ada c2).
    // Default scrcpy = auto-select encoder pertama yang tersedia di device
    // (server mencoba codec terdaftar; benar di semua device).
    "video_bit_rate=4000000",
    "max_fps=30",
    "audio=false",
    "stay_awake=true",
    "capture_orientation=@0", // kunci portrait; rotasi via CSS client
    "send_device_meta=true",
    "send_frame_meta=true",
    "send_dummy_byte=false",
    // D169: video_codec_options DIHAPUS. profile:int=1 + i-frame-interval:int
    // bikin OMX.google.h264.encoder CodecException di configure() (laporan VPS;
    // i-frame-interval resminya key Float di MediaFormat). Tanpa options,
    // encoder pakai default profile + IDR on-demand lewat RESET_VIDEO —
    // terverifikasi h264 streaming 720x1600 di redroid user.
  ];
}

// Header meta perangkat: [0..63] nama (null-padded), [64..67] codec ASCII,
// [68..71] width u32be, [72..75] height u32be.
const META_HEADER_SIZE = 76;
const DEVICE_NAME_SIZE = 64;
// Packet meta per frame: [0..7] pts_flags u64be (bit63 CONFIG, bit62 KEY_FRAME),
// [8..11] length u32be. (scrcpy 3.3 demuxer.c: SC_PACKET_HEADER_SIZE 12.)
const PACKET_HEADER_SIZE = 12;
const FLAG_CONFIG = 0x80000000;
const FLAG_KEY_FRAME = 0x40000000;

const TYPE_INJECT_KEYCODE = 0;
const TYPE_INJECT_TOUCH_EVENT = 2;
const TYPE_RESET_VIDEO = 17;

const ACTION_DOWN = 0;
const ACTION_UP = 1;
const ACTION_MOVE = 2;

const execFileAsync = (bin: string, args: string[]): Promise<void> =>
  new Promise((resolve, reject) => {
    const { cmd, pre } = cmdOf(bin);
    execFile(cmd, [...pre, ...args], (e) => (e ? reject(e) : resolve()));
  });

function jarPath(): string {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  // src/emulator/ → bin/ (tsx) atau dist/emulator/ → ../bin/ (build)
  const a = path.resolve(dir, "bin", "scrcpy-server.jar");
  if (path.basename(path.dirname(dir)) === "dist") {
    const b = path.resolve(dir, "..", "..", "bin", "scrcpy-server.jar");
    return [a, b].find((p) => fs.existsSync(p)) ?? a;
  }
  return a;
}

export interface ScrcpyDeviceInfo {
  deviceName: string;
  width: number;
  height: number;
}

export interface ScrcpyFrame {
  payload: Buffer;
  keyframe: boolean;
}

export class ScrcpySession {
  private readonly scid: string;
  private readonly socketName: string;
  private serverProc: ReturnType<typeof spawn> | null = null;
  private videoSocket: net.Socket | null = null;
  private controlSocket: net.Socket | null = null;
  private port = 0;
  private stopped = false;
  private pending = Buffer.alloc(0);
  private headerConsumed = false;
  private pendingConfig: Buffer | null = null;
  private width = 0;
  private height = 0;
  private onFrame: ((f: ScrcpyFrame) => void) | null = null;
  private onEnd: (() => void) | null = null;
  /** Frame yang datang sebelum onVideo terpasang (flush saat dipasang). */
  private frameQueue: ScrcpyFrame[] = [];

  constructor() {
    const buf = randomBytes(4);
    buf[0]! &= 0x7f; // Integer.parseInt Java menolak > 0x7FFFFFFF
    this.scid = buf.toString("hex");
    this.socketName = `scrcpy_${this.scid}`;
  }

  /** stderr server (adb shell menggabung stdout+stderr lokal) — ekor
   *  ring buffer ini disertakan di pesan error supaya crash server
   *  (mis. encoder hilang) terbaca dari log api, tidak cuma exit code. */
  private stderrTail = "";

  /** Mulai sesi di device `serial`; resolve setelah meta header terbaca. */
  async start(serial: string): Promise<ScrcpyDeviceInfo> {
    try {
      return await this.startInner(serial);
    } catch (e) {
      // Gagal → bersihkan TOTAL (proc, socket, adb forward) supaya tidak
      // ada event socket sisa yang memicu restartStream berulang (spam log
      // "scrcpy failed; falling back to JPEG polling" tiap beberapa detik).
      this.stop(serial);
      const tail = this.stderrTail.trim();
      if (tail && e instanceof Error) e.message += `; server: ${tail.slice(-300)}`;
      throw e;
    }
  }

  private async startInner(serial: string): Promise<ScrcpyDeviceInfo> {
    const adb = adbPath();
    const port = 32000 + Math.floor(Math.random() * 20000);
    this.port = port;

    await execFileAsync(adb, ["-s", serial, "push", jarPath(), DEVICE_PATH]);

    const { cmd, pre } = cmdOf(adb);
    const proc = spawn(cmd, [...pre, "-s", serial, "shell", serverArgs(this.scid).join(" ")], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.serverProc = proc;
    // D169: scrcpy menulis ERROR ke stderr (adb shell v2 memisahkan stdout/
    // stderr lokal) — stderr tadinya di-ignore, jadi "Video encoder not
    // found" tidak pernah terlihat di log API dan kegagalan h264 selama ini
    // terdiagnosis buta. Kedua stream masuk ring buffer yang sama.
    const appendTail = (d: Buffer): void => {
      const s = d.toString();
      // ring kecil: simpan ~2 KB terakhir saja
      this.stderrTail = (this.stderrTail + s).slice(-2048);
    };
    proc.stdout?.on("data", appendTail);
    proc.stderr?.on("data", appendTail);
    proc.on("error", (e) => log.warn({ serial, err: e.message }, "scrcpy server spawn failed"));
    proc.unref();

    // Tunggu abstract socket ter-bind di device. (P1-QUA-3: knob env —
    // test memakai 50ms; default 1.5 dtk menjaga cold start perangkat asli.)
    const bindWaitMs = Number(process.env.YUI_SCRCPY_BIND_WAIT_MS ?? "1500");
    await new Promise((r) => setTimeout(r, bindWaitMs));
    if (proc.exitCode !== null && proc.exitCode !== 0) {
      throw new Error(`scrcpy server exited immediately (${proc.exitCode})`);
    }

    await execFileAsync(adb, ["-s", serial, "forward", `tcp:${port}`, `localabstract:${this.socketName}`]);

    // Dua koneksi berurutan ke port forward yang sama:
    // accept #1 = video, accept #2 = control (semantik scrcpy tunnel_forward).
    // KEDUA-DUANYA terhubung dulu, baru meta dibaca: DesktopConnection.open()
    // server v3.3 blocking sampai SEMUA socket ter-accept — meta device hanya
    // dikirim SETELAH control socket connect (port awal kita baca meta dulu
    // = deadlock, JPEG polling menutupinya sejak D143; ketahuan D155).
    // Retry sampai deadline: cold start server (JIT + class loading) kadang
    // > 1.5 dtk — connect pertama bisa kena socket belum ter-bind (adb
    // terima TCP lalu tutup diam-diam).
    let info: ScrcpyDeviceInfo | null = null;
    let lastErr: unknown = null;
    const deadline = Date.now() + 12_000;
    while (Date.now() < deadline && !this.stopped && !info) {
      try {
        this.videoSocket = await this.connectTcp(port);
        this.controlSocket = await this.connectTcp(port);
        info = await this.readMetaHeader(5_000);
      } catch (e) {
        this.videoSocket?.destroy();
        this.controlSocket?.destroy();
        this.videoSocket = null;
        this.controlSocket = null;
        lastErr = e;
        await new Promise((r) => setTimeout(r, 350));
      }
    }
    if (!info) {
      throw new Error(
        `scrcpy video connect/meta failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`,
      );
    }
    log.info({ serial }, `scrcpy ready: ${info.deviceName} ${info.width}x${info.height}`);
    // D161: control socket mati mid-stream tadinya senyap (input mati tanpa jejak)
    for (const [name, sock] of [
      ["control", this.controlSocket],
      ["video", this.videoSocket],
    ] as const) {
      sock?.on("close", (hadErr) => {
        if (!this.stopped) log.warn({ serial, socket: name, hadError: hadErr }, `scrcpy ${name} socket closed`);
      });
    }
    return info;
  }

  /** Callback frame video (dipasang setelah start; frame yang datang lebih awal di-flush). */
  onVideo(cb: (f: ScrcpyFrame) => void): void {
    this.onFrame = cb;
    const q = this.frameQueue;
    this.frameQueue = [];
    for (const f of q) cb(f);
  }

  onStreamEnd(cb: () => void): void {
    this.onEnd = cb;
  }

  get dimensions(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  controlReady(): boolean {
    return this.controlSocket?.writable ?? false;
  }

  touchDown(pointerId: number, x: number, y: number): void {
    this.writeTouch(ACTION_DOWN, pointerId, x, y);
  }

  touchMove(pointerId: number, x: number, y: number): void {
    this.writeTouch(ACTION_MOVE, pointerId, x, y);
  }

  touchUp(pointerId: number): void {
    this.writeTouch(ACTION_UP, pointerId, 0, 0);
  }

  keyEvent(keyCode: number): void {
    const s = this.controlSocket;
    if (!s?.writable) return;
    const buf = Buffer.alloc(14);
    buf.writeUInt8(TYPE_INJECT_KEYCODE, 0);
    buf.writeUInt8(ACTION_DOWN, 1);
    buf.writeInt32BE(keyCode, 2);
    buf.writeInt32BE(0, 6);
    buf.writeInt32BE(0, 10);
    s.write(buf);
  }

  /** Paksa encoder device reset → IDR baru (recovery drop-to-keyframe). */
  resetVideo(): void {
    this.controlSocket?.write(Buffer.from([TYPE_RESET_VIDEO]));
  }

  stop(serial: string): void {
    this.stopped = true;
    this.serverProc?.kill();
    this.serverProc = null;
    this.videoSocket?.destroy();
    this.controlSocket?.destroy();
    this.videoSocket = null;
    this.controlSocket = null;
    const { cmd, pre } = cmdOf(adbPath());
    execFile(cmd, [...pre, "-s", serial, "forward", "--remove", `tcp:${this.port}`], () => {});
  }

  private connectTcp(port: number): Promise<net.Socket> {
    // retry kecil: server di belakang adb forward bisa saja baru bind
    // (race normal, juga terjadi di adb asli saat server start).
    const tryOnce = (): Promise<net.Socket> =>
      new Promise((resolve, reject) => {
        const socket = net.connect(port, "127.0.0.1", () => resolve(socket));
        socket.once("error", (e) => reject(new Error(`connect failed: ${e.message}`)));
      });
    return (async () => {
      let last: Error | null = null;
      for (let i = 0; i < 5; i++) {
        try {
          return await tryOnce();
        } catch (e) {
          last = e as Error;
          await new Promise((r) => setTimeout(r, 300));
        }
      }
      throw new Error(`scrcpy socket connect failed: ${last?.message ?? "unknown"}`);
    })();
  }

  private readMetaHeader(timeoutMs = 10_000): Promise<ScrcpyDeviceInfo> {
    return new Promise((resolve, reject) => {
      const sock = this.videoSocket!;
      const timer = setTimeout(() => reject(new Error("scrcpy meta header timeout")), timeoutMs);
      const onEarlyClose = (): void => {
        if (!this.headerConsumed) {
          clearTimeout(timer);
          reject(new Error("video socket closed before meta header"));
        }
      };
      sock.once("close", onEarlyClose);
      sock.once("error", onEarlyClose);
      const onData = (chunk: Buffer): void => {
        this.pending = Buffer.concat([this.pending, chunk]);
        if (this.pending.length < META_HEADER_SIZE) return;
        sock.off("data", onData);
        sock.off("close", onEarlyClose);
        sock.off("error", onEarlyClose);
        clearTimeout(timer);
        const header = this.pending.subarray(0, META_HEADER_SIZE);
        this.pending = this.pending.subarray(META_HEADER_SIZE);
        this.headerConsumed = true;
        const deviceName = header.subarray(0, DEVICE_NAME_SIZE).toString("utf8").replace(/\0.*/, "");
        this.width = header.readUInt32BE(68);
        this.height = header.readUInt32BE(72);
        this.drainPackets();
        sock.on("data", (c: Buffer) => {
          this.pending = Buffer.concat([this.pending, c]);
          this.drainPackets();
        });
        sock.on("end", () => this.onEnd?.());
        sock.on("close", () => this.onEnd?.());
        sock.on("error", () => this.onEnd?.());
        resolve({ deviceName, width: this.width, height: this.height });
      };
      sock.on("data", onData);
    });
  }

  private drainPackets(): void {
    while (this.pending.length >= PACKET_HEADER_SIZE) {
      const flagsHi = this.pending.readUInt32BE(0);
      const len = this.pending.readUInt32BE(8);
      if (this.pending.length < PACKET_HEADER_SIZE + len) break;

      const payload = Buffer.from(this.pending.subarray(PACKET_HEADER_SIZE, PACKET_HEADER_SIZE + len));
      this.pending = this.pending.subarray(PACKET_HEADER_SIZE + len);

      // CONFIG (SPS/PPS) ditahan sampai paket berikutnya (IDR) supaya
      // access unit keyframe membawa parameter sets-nya.
      if ((flagsHi & FLAG_CONFIG) !== 0) {
        this.pendingConfig = this.pendingConfig ? Buffer.concat([this.pendingConfig, payload]) : payload;
        continue;
      }
      const keyframe = (flagsHi & FLAG_KEY_FRAME) !== 0;
      let frame = payload;
      if (this.pendingConfig) {
        frame = Buffer.concat([this.pendingConfig, payload]);
        this.pendingConfig = null;
      }
      if (this.stopped) return;
      if (this.onFrame) this.onFrame({ payload: frame, keyframe });
      else this.frameQueue.push({ payload: frame, keyframe });
    }
  }

  // scrcpy 3.x INJECT_TOUCH_EVENT (32 byte):
  // [0] type [1] action [2..9] pointerId [10..13] x [14..17] y
  // [18..19] screenW [20..21] screenH [22..23] pressure
  // [24..27] actionButton [28..31] buttons
  private writeTouch(action: number, pointerId: number, x: number, y: number): void {
    const s = this.controlSocket;
    if (!s?.writable) return;
    const buf = Buffer.allocUnsafe(32);
    buf.writeUInt8(TYPE_INJECT_TOUCH_EVENT, 0);
    buf.writeUInt8(action, 1);
    buf.writeBigInt64BE(BigInt(pointerId), 2);
    buf.writeInt32BE(Math.round(x), 10);
    buf.writeInt32BE(Math.round(y), 14);
    buf.writeUInt16BE(this.width, 18);
    buf.writeUInt16BE(this.height, 20);
    buf.writeUInt16BE(action === ACTION_UP ? 0 : 0xffff, 22);
    buf.writeInt32BE(0x1, 24);
    buf.writeInt32BE(0, 28);
    s.write(buf);
  }
}

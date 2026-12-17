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

const SCRCPY_SERVER_VERSION = "3.3";
const DEVICE_PATH = "/data/local/tmp/scrcpy-server.jar";

// 3.0+ parameter supaya mid-stream joiner bisa gate keyframe dengan benar.
const SERVER_ARGS = [
  `CLASSPATH=${DEVICE_PATH} app_process / com.genymobile.scrcpy.Server`,
  SCRCPY_SERVER_VERSION,
  "tunnel_forward=true",
  "video_codec=h264",
  "video_encoder=OMX.google.h264.encoder", // software: stabil di bawah beban
  "video_bit_rate=4000000",
  "max_fps=30",
  "audio=false",
  "stay_awake=true",
  "capture_orientation=@0", // kunci portrait; rotasi via CSS client
  "send_device_meta=true",
  "send_frame_meta=true",
  "send_dummy_byte=false",
  "video_codec_options=profile:int=1,i-frame-interval:int=1",
];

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

  /** Mulai sesi di device `serial`; resolve setelah meta header terbaca. */
  async start(serial: string): Promise<ScrcpyDeviceInfo> {
    const adb = adbPath();
    const port = 32000 + Math.floor(Math.random() * 20000);
    this.port = port;

    await execFileAsync(adb, ["-s", serial, "push", jarPath(), DEVICE_PATH]);

    const { cmd, pre } = cmdOf(adb);
    const proc = spawn(cmd, [...pre, "-s", serial, "shell", SERVER_ARGS.join(" ")], {
      stdio: ["ignore", "ignore", "ignore"],
    });
    this.serverProc = proc;
    proc.on("error", (e) => log.warn({ serial, err: e.message }, "scrcpy server spawn failed"));
    proc.unref();

    // Tunggu abstract socket ter-bind di device.
    await new Promise((r) => setTimeout(r, 1500));
    if (proc.exitCode !== null && proc.exitCode !== 0) {
      throw new Error(`scrcpy server exited immediately (${proc.exitCode})`);
    }

    await execFileAsync(adb, ["-s", serial, "forward", `tcp:${port}`, `localabstract:${this.socketName}`]);

    // Dua koneksi berurutan ke port forward yang sama:
    // accept #1 = video, accept #2 = control (semantik scrcpy tunnel_forward).
    this.videoSocket = await this.connectTcp(port);
    const info = await this.readMetaHeader();
    this.controlSocket = await this.connectTcp(port);
    log.info({ serial }, `scrcpy ready: ${info.deviceName} ${info.width}x${info.height}`);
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

  private readMetaHeader(): Promise<ScrcpyDeviceInfo> {
    return new Promise((resolve, reject) => {
      const sock = this.videoSocket!;
      const timer = setTimeout(() => reject(new Error("scrcpy meta header timeout")), 10_000);
      const onData = (chunk: Buffer): void => {
        this.pending = Buffer.concat([this.pending, chunk]);
        if (this.pending.length < META_HEADER_SIZE) return;
        sock.off("data", onData);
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

// @yuika/core, D143: EmulatorManager — otak emulator Android Yuika-native
// (konsep CDP/canvas: embedded, bukan MCP/relay eksternal).
//   * lifecycle: boot AVD headless → tunggu serial + sys.boot_completed
//   * stream: scrcpy-server di device (H.264 30fps) dengan fallback
//     JPEG polling (`adb exec-out screencap`) bila scrcpy gagal/di-skip
//   * fan-out: subscriber (WS route user + tools persona), per-subscriber
//     keyframe-aware dropper (backpressure tanpa P-frame tearing)
//   * input: touch (koordinat ternormalisasi → px), key, button, type
//   * holder: siapa yang mengemudikan ("user" | personaId) — tampil di
//     floating window; persona tool input menandai holder otomatis
import { moduleLogger } from "../logger.js";
import {
  listDevices, listAvds, launchAvd, waitForBoot, screencap, inputText, kvmAvailable,
  remoteAndroid, ensureRemoteDevice,
  keyEvent, swipe, installApk, launchApp, shutdown as adbShutdown,
  uiDump, type AndroidDevice,
} from "./adb.js";
import { ScrcpySession, type ScrcpyFrame } from "./scrcpy.js";
import { buildEnvelope, type EmuDeviceInfo, type EmuAvd, type EmuServerMsg, type EmuInputMsg } from "./envelope.js";

const log = moduleLogger("emulator:manager");

const DEVICES_POLL_MS = 5_000;
const BOOT_WAIT_SERIAL_MS = 180_000;
const JPEG_FPS = Number(process.env.YUI_EMULATOR_FPS ?? 4);

/** Subscriber stream (dibuat oleh route WS / tools). */
export interface EmuSubscriber {
  mode: "use" | "watch";
  /** Kirim frame envelope TFFE (binary). */
  onFrame(buf: Buffer): void;
  onJson(msg: EmuServerMsg): void;
  /** Backpressure gate: false → frame di-drop sampai keyframe berikutnya. */
  ready(): boolean;
}

interface DeviceState {
  id: string;
  name: string;
  state: string;
  holder: string | null;
  scrcpy: ScrcpySession | null;
  streamKind: "h264" | "jpeg" | null;
  subs: Set<EmuSubscriber>;
  width: number;
  height: number;
  jpegTimer: NodeJS.Timeout | null;
  lastJpeg: Buffer | null;
  /** D166: multiplier periode polling JPEG (1 = base; layar diam → tumbuh). */
  jpegBackoff: number;
  restarting: boolean;
  /** D169: startStream in-flight (guard race: dua subscriber hampir bersamaan
   *  memicu dua loop scrcpy paralel di device yang sama — dua server + dua
   *  proses CleanUp + dua push jar; log VPS menunjukkan dua attempt=1 gagal
   *  berdampingan). Subscriber kedua menunggu promise yang sama. */
  starting: Promise<{ width: number; height: number }> | null;
}

class EmulatorManager {
  private states = new Map<string, DeviceState>();
  private booting = new Map<string, NodeJS.Timeout>(); // avd → poll timer
  private avdSerial = new Map<string, string>(); // avd → serial setelah boot
  private pollTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.pollTimer = setInterval(() => void this.pollDevices(), DEVICES_POLL_MS);
    this.pollTimer.unref?.();
  }

  // ── daftar device / avd ──────────────────────────────────────────────
  async devices(): Promise<EmuDeviceInfo[]> {
    try {
      // D151: remote Android container (redroid) — auto adb connect SEBELUM
      // listing, device jadi bagian daftar seperti emulator lokal (pola CDP).
      if (remoteAndroid()) await ensureRemoteDevice().catch(() => null);
      const devices = await listDevices();
      const known = new Set(this.states.keys());
      for (const d of devices) {
        if (!this.states.has(d.id)) {
          this.states.set(d.id, this.newState(d));
        } else {
          const st = this.states.get(d.id)!;
          if (st.name !== d.name || st.state !== d.state) {
            st.name = d.name;
            st.state = d.state;
          }
        }
        known.delete(d.id);
      }
      // device hilang (unplug/shutdown) → bersihkan stream
      for (const id of known) {
        const st = this.states.get(id);
        if (st && st.state !== "gone") {
          this.teardown(id, "device removed");
          this.states.delete(id);
        }
      }
    } catch (e) {
      log.debug({ err: String(e) }, "adb devices poll failed");
    }
    return Array.from(this.states.values()).map((s) => ({
      id: s.id,
      name: s.name,
      platform: "android" as const,
      state: s.state === "device" ? ("device" as const) : s.state === "offline" ? ("offline" as const) : ("booting" as const),
      holder: s.holder,
      streaming: s.streamKind !== null,
    }));
  }

  async avds(): Promise<EmuAvd[]> {
    const names = await listAvds();
    const devices = await this.devices();
    const bootedSerials = new Set(devices.filter((d) => d.id.startsWith("emulator-")).map((d) => d.id));
    return names.map((name) => ({
      name,
      running: this.avdSerial.has(name) && bootedSerials.has(this.avdSerial.get(name)!),
    }));
  }

  // ── boot / shutdown ──────────────────────────────────────────────────
  /** Boot AVD → resolve serial device yang baru muncul (untuk event/emit). */
  async boot(avd: string): Promise<string> {
    // Linux tanpa KVM (mis. container tanpa devices /dev/kvm): emulator
    // x86_64 tidak bisa jalan sama sekali — gagal cepat dengan pesan jelas.
    if (process.platform === "linux" && !kvmAvailable()) {
      throw new Error(
        "this host has no /dev/kvm — Android emulators need KVM; mount it into the container (docker: devices: [/dev/kvm]) or run QA on your machine with local Studio",
      );
    }
    if (this.booting.has(avd)) {
      // P1-QUA-3: knob env — test memakai nilai kecil; default 500ms.
      const dupWaitMs = Number(process.env.YUI_EMU_DUP_WAIT_MS ?? "500");
      await new Promise<void>((r) => setTimeout(r, dupWaitMs));
      return this.avdSerial.get(avd) ?? "";
    }
    const before = new Set((await this.devices()).map((d) => d.id));
    launchAvd(avd);
    const startedAt = Date.now();
    // P1-QUA-3: knob env — boot polling test 100ms; default 3 dtk.
    const bootPollMs = Number(process.env.YUI_EMU_BOOT_POLL_MS ?? "3000");
    const serial = await new Promise<string>((resolve, reject) => {
      const t = setInterval(() => {
        void (async () => {
          const now = new Set((await this.devices()).map((d) => d.id));
          const fresh = Array.from(now).filter((id) => !before.has(id) && /^emulator-\d+$/.test(id));
          const serial = fresh[0];
          if (!serial) {
            if (Date.now() - startedAt > BOOT_WAIT_SERIAL_MS) {
              clearInterval(t);
              this.booting.delete(avd);
              reject(new Error(`boot timeout: emulator for AVD ${avd} did not appear in adb devices`));
            }
            return;
          }
          clearInterval(t);
          this.booting.delete(avd);
          this.avdSerial.set(avd, serial);
          try {
            await waitForBoot(serial);
            resolve(serial);
          } catch (e) {
            reject(e instanceof Error ? e : new Error(String(e)));
          }
        })().catch(() => clearInterval(t));
      }, bootPollMs);
      this.booting.set(avd, t);
    });
    return serial;
  }

  async shutdown(deviceId: string): Promise<void> {
    this.teardown(deviceId, "shutdown");
    await adbShutdown(deviceId);
  }

  // ── stream ───────────────────────────────────────────────────────────
  /**
   * Subscribe ke stream device. Resolve {width,height,codec} saat stream
   * siap; subscriber menerima frame envelope TFFE (binary) + pesan JSON.
   */
  subscribe(
    deviceId: string,
    mode: "use" | "watch",
    sub: EmuSubscriber,
  ): Promise<{ width: number; height: number; codec: "h264" | "jpeg" }> {
    const st = this.states.get(deviceId);
    if (!st) return Promise.reject(new Error(`no device ${deviceId}; call devices() first`));
    st.subs.add(sub);
    if (mode === "use") st.holder = "user";
    if (!st.streamKind && !st.restarting) {
      // D169: serialize startStream — subscriber berikutnya yang datang saat
      // start masih berjalan (scrcpy connect ~5 dtk) menunggu promise yang
      // sama, bukan memulai stream kedua.
      if (!st.starting) {
        st.starting = this.startStream(st);
        st.starting.finally(() => {
          st.starting = null;
        }).catch(() => {});
      }
      return st.starting.then((info) => ({ width: info.width, height: info.height, codec: st.streamKind! }));
    }
    if (st.streamKind) {
      sub.onJson({ type: "ready", deviceId, width: st.width, height: st.height, codec: st.streamKind });
    }
    return Promise.resolve({ width: st.width, height: st.height, codec: st.streamKind ?? "jpeg" });
  }

  unsubscribe(deviceId: string, sub: EmuSubscriber): void {
    const st = this.states.get(deviceId);
    if (!st) return;
    st.subs.delete(sub);
    if (st.subs.size === 0) this.stopStream(st, "last subscriber left");
  }

  /** Input dari user (WS) atau persona (tools). from = "user" | personaId. */
  input(msg: EmuInputMsg, from: string): void {
    if (msg.type !== "input") return;
    const st = this.states.get(msg.deviceId);
    if (!st || st.state !== "device") return;
    if (st.holder !== null && st.holder !== from && st.holder !== "user" && from !== "user") {
      // persona lain pegang → tolak dengan pesan jelas (pola lease screen)
      // v1: tidak memblok; holder terakhir menang (input terbaru = aktif).
    }
    st.holder = from === "user" ? "user" : from;
    const w = st.width || 1080;
    const h = st.height || 2340;
    const x = Math.round((msg as { x?: number }).x ?? 0.5 * w);
    const y = Math.round((msg as { y?: number }).y ?? 0.5 * h);
    switch (msg.action) {
      case "touchstart":
        if (st.scrcpy?.controlReady()) st.scrcpy.touchDown(0, x, y);
        else {
          // D161: jalur fallback adb — log supaya input mati kelihatan di log
          // (codec h264 + control mati = control socket closed, layak dicurigai).
          log.info(
            { device: st.id, x, y, codec: st.streamKind, control: false },
            "emu input via adb fallback (scrcpy control not ready)",
          );
          (st as DeviceState & { pendingTap?: { x: number; y: number } }).pendingTap = { x, y };
        }
        break;
      case "touchmove":
        if (st.scrcpy?.controlReady()) st.scrcpy.touchMove(0, x, y);
        break;
      case "touchend":
        if (st.scrcpy?.controlReady()) st.scrcpy.touchUp(0);
        else {
          // fallback JPEG mode: tap = input tap (start + end berurutan)
          const s = st as DeviceState & { pendingTap?: { x: number; y: number } };
          const p = s.pendingTap ?? { x, y };
          s.pendingTap = undefined;
          void this.tap(st.id, p.x, p.y);
        }
        break;
      case "key": {
        const code = KEY_CODES[msg.code];
        if (code !== undefined) void keyEvent(st.id, code).catch((e: unknown) => log.warn({ device: st.id, err: String(e) }, "emu key via adb failed"));
        break;
      }
      case "button":
        void keyEvent(st.id, msg.name === "home" ? 3 : 4).catch((e: unknown) => log.warn({ device: st.id, err: String(e) }, "emu button via adb failed"));
        break;
      case "type":
        void inputText(st.id, msg.text).catch((e: unknown) => log.warn({ device: st.id, err: String(e) }, "emu type via adb failed"));
        break;
    }
  }

  private async tap(deviceId: string, x: number, y: number): Promise<void> {
    try {
      const { sendInput } = await import("./adb.js");
      await sendInput(deviceId, "tap", String(x), String(y));
    } catch (e) {
      // D161: sebelumnya senyap — error adb input terlihat di log
      log.warn({ device: deviceId, x, y, err: String(e) }, "emu tap via adb failed");
    }
  }

  async screenshot(deviceId: string): Promise<Buffer> {
    return screencap(deviceId);
  }

  async install(deviceId: string, apkPath: string, holder: string): Promise<string> {
    const st = this.states.get(deviceId);
    if (st) st.holder = holder;
    return installApk(deviceId, apkPath);
  }

  async launch(deviceId: string, pkg: string, holder: string): Promise<string> {
    const st = this.states.get(deviceId);
    if (st) st.holder = holder;
    return launchApp(deviceId, pkg);
  }

  async uiTree(deviceId: string): Promise<UIElement[]> {
    return parseUiTree(await uiDump(deviceId));
  }

  holderOf(deviceId: string): string | null {
    return this.states.get(deviceId)?.holder ?? null;
  }

  dimensions(deviceId: string): { width: number; height: number } {
    const st = this.states.get(deviceId);
    return { width: st?.width ?? 0, height: st?.height ?? 0 };
  }

  // ── internal ─────────────────────────────────────────────────────────
  private newState(d: AndroidDevice): DeviceState {
    return {
      id: d.id, name: d.name, state: d.state, holder: null,
      scrcpy: null, streamKind: null, subs: new Set(),
      width: 0, height: 0, jpegTimer: null, lastJpeg: null, jpegBackoff: 1, restarting: false, starting: null,
    };
  }

  private async startStream(st: DeviceState): Promise<{ width: number; height: number }> {
    if (process.env.YUI_EMULATOR_NO_SCRCPY !== "1") {
      // D167: kegagalan startScrcpy dulu = JPEG fallback PERMANEN untuk sesi
      // itu (laporan VPS: sekali gagal push/server exit → video 4 fps selamanya).
      // Sekarang: satu retry (jeda 1.2s) — kegagalan transien (push, server exit
      // cepat, port forward) pulih; kegagalan dua kali baru jatuh ke JPEG.
      // restartStream (scrcpy mati mid-stream) lewat sini juga → pemulihan h264.
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const info = await this.startScrcpy(st);
          if (attempt > 1) log.info({ device: st.id }, "scrcpy recovered on retry");
          return { width: info.width, height: info.height };
        } catch (e) {
          log.warn(
            { device: st.id, err: String(e), attempt },
            attempt === 1
              ? "scrcpy failed; retrying once before JPEG fallback"
              : "scrcpy failed twice; falling back to JPEG polling",
          );
          if (attempt === 1) {
            // P1-QUA-3: knob env — test 30ms; default 1.2 dtk.
            const retryMs = Number(process.env.YUI_EMU_STREAM_RETRY_MS ?? "1200");
            await new Promise((r) => setTimeout(r, retryMs));
          }
        }
      }
    }
    return this.startJpeg(st);
  }

  private startScrcpy(st: DeviceState): Promise<{ width: number; height: number }> {
    const session = new ScrcpySession();
    return session.start(st.id).then((info) => {
      st.scrcpy = session;
      st.streamKind = "h264";
      st.width = info.width;
      st.height = info.height;
      session.onVideo((f: ScrcpyFrame) => this.broadcast(st, buildEnvelope(1, f.keyframe, f.payload)));
      session.onStreamEnd(() => void this.restartStream(st));
      this.broadcastJson(st, { type: "ready", deviceId: st.id, width: st.width, height: st.height, codec: "h264" });
      return info;
    });
  }

  private startJpeg(st: DeviceState): { width: number; height: number } {
    st.streamKind = "jpeg";
    // D165: warm re-subscribe (dims sudah diketahui dari stream sebelumnya)
    // → kirim ready LANGSUNG; kalau tidak, client baru tidak pernah menerima
    // dims (sync per-frame hanya broadcast saat dims BERUBAH).
    if (st.width && st.height) {
      this.broadcastJson(st, { type: "ready", deviceId: st.id, width: st.width, height: st.height, codec: "jpeg" });
    }
    // D166: loop DULU setInterval + capture async tanpa busy-guard — capture
    // >250ms (device lambat) → tick menumpuk → BEBERAPA `screencap` jalan
    // bersamaan → adbd + surfaceflinger panas (laporan VPS: 2 screencap
    // paralel, CPU tinggi). Sekarang: poll berikutnya DUAJADWALKAN SETELAH
    // capture selesai (overlap mustahil) + periode adaptif:
    // - minimal base (YUI_EMULATOR_FPS),
    // - menghormati durasi capture (took + 80ms headroom),
    // - idle backoff: frame identik (layar diam) → periode x1.5 (cap 5x =
    //   layar diam di-poll ~1/detik, bukan 4-5/detik); frame berubah → reset.
    // P1-QUA-3: knob env untuk floor base — test memakai 10ms agar polling
    // cepat deterministik; default 200ms menjaga perangkat nyata.
    const baseMinMs = Number(process.env.YUI_EMULATOR_JPEG_MIN_MS ?? "200");
    const base = Math.max(baseMinMs, Math.round(1000 / JPEG_FPS));
    st.jpegBackoff = 1;
    const tick = async (): Promise<void> => {
      if (!st.streamKind || st.restarting) return; // stream berhenti → jangan jadwalkan lagi
      let period = base;
      try {
        const t0 = Date.now();
        const jpeg = await screencap(st.id);
        const took = Date.now() - t0;
        if (!jpeg || jpeg.length === 0) {
          // frame kosong (device sementara sibuk) — loop tetap hidup.
        } else if (st.lastJpeg && jpeg.equals(st.lastJpeg)) {
          st.jpegBackoff = Math.min(st.jpegBackoff * 1.5, 5); // layar diam → melambat
        } else {
          st.jpegBackoff = 1;
          st.lastJpeg = jpeg;
          // D165: ukur dari SETIAP frame (PNG IHDR = O(1)) — dims nyata,
          // sinkron saat rotasi/ubah resolusi, bukan hanya frame pertama.
          // AKAR BUG VPS: `screencap -p` = PNG (magic 89 50), jpegSize menolak
          // → "ready" TIDAK PERNAH terkirim → client dims null → canvas
          // ter-stretch + pointOf null = input mati total di mode JPEG.
          const dim = imageSize(jpeg);
          if (dim && (dim.width !== st.width || dim.height !== st.height)) {
            st.width = dim.width;
            st.height = dim.height;
            this.broadcastJson(st, { type: "ready", deviceId: st.id, width: st.width, height: st.height, codec: "jpeg" });
          }
          this.broadcast(st, buildEnvelope(0, false, jpeg));
        }
        period = Math.max(base, took + 80, Math.round(base * st.jpegBackoff));
      } catch {
        // capture gagal (adb mati sesaat) — keep looping.
      }
      if (st.streamKind && !st.restarting) {
        const t = setTimeout(() => void tick(), period);
        st.jpegTimer = t;
        t.unref?.();
      }
    };
    const first = setTimeout(() => void tick(), base);
    st.jpegTimer = first;
    first.unref?.();
    return { width: st.width, height: st.height };
  }

  private async restartStream(st: DeviceState): Promise<void> {
    if (st.restarting || st.subs.size === 0) return;
    st.restarting = true;
    this.stopStream(st, "stream ended");
    await new Promise((r) => setTimeout(r, 1000));
    st.restarting = false;
    if (st.subs.size > 0) await this.startStream(st);
  }

  private stopStream(st: DeviceState, reason: string): void {
    if (st.scrcpy) {
      st.scrcpy.stop(st.id);
      st.scrcpy = null;
    }
    if (st.jpegTimer) {
      clearTimeout(st.jpegTimer);
      st.jpegTimer = null;
    }
    st.lastJpeg = null;
    if (st.streamKind) {
      st.streamKind = null;
      this.broadcastJson(st, { type: "stream-end", deviceId: st.id, reason });
    }
  }

  private teardown(deviceId: string, reason: string): void {
    const st = this.states.get(deviceId);
    if (!st) return;
    this.stopStream(st, reason);
    st.subs.clear();
  }

  private broadcast(st: DeviceState, frame: Buffer): void {
    for (const sub of st.subs) {
      if (!sub.ready()) {
        // backpressure: drop sampai keyframe berikutnya (H.264) / frame
        // berikutnya (JPEG, semua frame adalah resync point).
        (sub as EmuSubscriber & { dropping?: boolean }).dropping = true;
      }
      const s = sub as EmuSubscriber & { dropping?: boolean };
      if (s.dropping && st.streamKind === "h264") {
        const key = frame.length > 22 && (frame[5]! & 0x02) !== 0 && (frame[5]! & 0x01) !== 0;
        if (!key) continue;
        s.dropping = false;
      } else if (s.dropping) {
        s.dropping = false;
      }
      try {
        sub.onFrame(frame);
      } catch {
        /* subscriber mati — biarkan route yang bersihkan */
      }
    }
  }

  private broadcastJson(st: DeviceState, msg: EmuServerMsg): void {
    for (const sub of st.subs) {
      try {
        sub.onJson(msg);
      } catch {
        /* noop */
      }
    }
  }

  private async pollDevices(): Promise<void> {
    // refresh state device (muncul/hilang) — broadcast devices list
    // dilakukan route WS / pemanggil tools, manager hanya menjaga state.
    await this.devices();
  }
}

/** keyevent codes untuk key umum. */
const KEY_CODES: Record<string, number> = {
  enter: 66, backspace: 67, tab: 61, escape: 111, delete: 112,
  arrowup: 19, arrowdown: 20, arrowleft: 21, arrowright: 22,
  home: 3, back: 4,
};

/** Elemen UI hasil uiautomator dump (QA assertions). */
export interface UIElement {
  text: string;
  contentDesc: string;
  bounds: string;
  clickable: boolean;
  resource: string;
}

/** Parse XML uiautomator → elemen beratribut (ringkas, tanpa DOM parser). */
export function parseUiTree(xml: string): UIElement[] {
  const out: UIElement[] = [];
  const re = /<node\b[^>]*>/g;
  let m: RegExpExecArray | null;
  const attr = (tag: string, name: string): string => {
    const a = tag.match(new RegExp(`${name}="([^"]*)"`));
    return a ? a[1]! : "";
  };
  while ((m = re.exec(xml))) {
    const tag = m[0];
    const text = attr(tag, "text");
    const desc = attr(tag, "content-desc");
    if (!text && !desc) continue;
    out.push({
      text,
      contentDesc: desc,
      bounds: attr(tag, "bounds"),
      clickable: attr(tag, "clickable") === "true",
      resource: attr(tag, "resource-id"),
    });
  }
  return out;
}

/** Ukuran PNG dari IHDR (magic + offset tetap — O(1), tanpa decode). */
export function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (
    buf.length < 24 ||
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47 ||
    buf[4] !== 0x0d ||
    buf[5] !== 0x0a ||
    buf[6] !== 0x1a ||
    buf[7] !== 0x0a
  )
    return null;
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (w > 0 && h > 0 && w < 20000 && h < 20000) return { width: w, height: h };
  return null;
}

/** Ukuran JPEG dari marker SOF (tanpa decode). Byte-scan dengan
 * validasi sanity — beberapa JPEG minimal punya segment-length yang tidak
 * konforman, jadi walk-by-length tidak reliable. */
export function jpegSize(jpeg: Buffer): { width: number; height: number } | null {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < jpeg.length; i++) {
    if (jpeg[i] !== 0xff) continue;
    const m = jpeg[i + 1]!;
    if (m === 0x00 || m === 0xff) continue; // FF stuffing / fill byte
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const len = jpeg.readUInt16BE(i + 2);
      const precision = jpeg[i + 4]!;
      const h = jpeg.readUInt16BE(i + 5);
      const w = jpeg.readUInt16BE(i + 7);
      if (len >= 8 && len <= 32 && (precision === 8 || precision === 12) && w > 0 && h > 0 && w < 20000 && h < 20000) {
        return { width: w, height: h };
      }
    }
  }
  return null;
}

/** Dims frame screenshot (D165): PNG (screencap -p nyata) dulu, lalu JPEG.
 * Fixture lama hanya mengeluarkan JPEG → bug produksi PNG tak terdeteksi. */
export function imageSize(buf: Buffer): { width: number; height: number } | null {
  return pngSize(buf) ?? jpegSize(buf);
}

let instance: EmulatorManager | null = null;

/** Singleton emulator (per-proses API). */
export function getEmulator(): EmulatorManager {
  if (!instance) instance = new EmulatorManager();
  return instance;
}

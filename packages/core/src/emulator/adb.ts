// @yuika/core, D143: adb wrapper untuk emulator Android Yuika-native.
// Port selektif dari konsep tapflow (MIT) — hanya yang dipakai Yuika:
// daftar device, boot AVD headless, tunggu boot, screencap, input,
// install/launch app, shutdown. Tanpa network-control/fold/posture.
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { moduleLogger } from "../logger.js";

const log = moduleLogger("emulator:adb");

const EXEC_TIMEOUT_MS = 30_000;

/** Root SDK hasil one-click setup (D144): `~/.yuika/android-sdk`.
 *  Fixed location — adbPath/emulatorPath/setup saling menemukan tanpa konfigurasi. */
export function sdkRoot(): string {
  return path.join(os.homedir(), ".yuika", "android-sdk");
}

/** Lokasi SDK standar pilihan Android Studio (auto-detect, tanpa env var). */
function standardSdkRoots(): string[] {
  if (process.platform === "win32") {
    const la = process.env.LOCALAPPDATA;
    return la ? [path.join(la, "Android", "Sdk")] : [];
  }
  if (process.platform === "darwin") {
    return [path.join(os.homedir(), "Library", "Android", "sdk")];
  }
  return [path.join(os.homedir(), "Android", "Sdk"), "/opt/android-sdk"];
}

/** Semua kandidat root SDK, urut preferensi: env > ~/.yuika > standar. */
export function sdkCandidateRoots(): string[] {
  const out: string[] = [];
  const home = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (home) out.push(home);
  out.push(sdkRoot(), ...standardSdkRoots());
  return out;
}

/** Root SDK efektif: kandidat pertama yang punya platform-tools. */
export function detectSdkRoot(): string | null {
  for (const r of sdkCandidateRoots()) {
    if (fs.existsSync(path.join(r, "platform-tools"))) return r;
  }
  return null;
}

/** Env ANDROID_HOME efektif untuk spawn emulator/avdmanager (SDK terdeteksi > tanpa env). */
export function androidHomeEnv(): Record<string, string> {
  const root = detectSdkRoot();
  return root ? { ANDROID_HOME: root } : {};
}

/** Path adb: env override (test/CI) → kandidat SDK (env > ~/.yuika > standar Android Studio) → PATH. */
export function adbPath(): string {
  if (process.env.YUI_EMULATOR_ADB) return process.env.YUI_EMULATOR_ADB;
  const exe = process.platform === "win32" ? "adb.exe" : "adb";
  for (const r of sdkCandidateRoots()) {
    const cand = path.join(r, "platform-tools", exe);
    if (fs.existsSync(cand)) return cand;
  }
  return "adb";
}

/** Path emulator binary (env override → kandidat SDK → PATH). */
export function emulatorPath(): string {
  if (process.env.YUI_EMULATOR_EMULATOR) return process.env.YUI_EMULATOR_EMULATOR;
  const exe = process.platform === "win32" ? "emulator.exe" : "emulator";
  for (const r of sdkCandidateRoots()) {
    const cand = path.join(r, "emulator", exe);
    if (fs.existsSync(cand)) return cand;
  }
  return "emulator";
}

/** Skrip node dipakai sebagai fake adb di test: spawn via process.execPath. */
export function cmdOf(bin: string): { cmd: string; pre: string[] } {
  if (/\.(mjs|cjs|js|mts|cts|ts)$/.test(bin) || bin.endsWith(".ts")) {
    return { cmd: process.execPath, pre: [bin] };
  }
  return { cmd: bin, pre: [] };
}

export interface ExecResult {
  code: number;
  stdout: Buffer;
  stderr: string;
}

/** Jalankan adb (atau emulator) + args; stdout Buffer (exec-out biner aman). */
export async function execBin(bin: string, args: string[], timeoutMs = EXEC_TIMEOUT_MS): Promise<ExecResult> {
  const { cmd, pre } = cmdOf(bin);
  return new Promise((resolve) => {
    const p = spawn(cmd, [...pre, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: string[] = [];
    const t = setTimeout(() => p.kill("SIGKILL"), timeoutMs);
    p.stdout?.on("data", (d: Buffer) => out.push(d));
    p.stderr?.on("data", (d: Buffer) => err.push(d.toString("utf8")));
    p.on("error", (e) => {
      clearTimeout(t);
      resolve({ code: 127, stdout: Buffer.alloc(0), stderr: e.message });
    });
    p.on("close", (code) => {
      clearTimeout(t);
      resolve({ code: code ?? 1, stdout: Buffer.concat(out), stderr: err.join("") });
    });
  });
}

/** `adb [-s serial] <args...>` — resolve code!=0 jadi throw. */
export async function adb(args: string[], opts?: { timeoutMs?: number; binary?: false }): Promise<string>;
export async function adb(args: string[], opts?: { timeoutMs?: number; binary: true }): Promise<Buffer>;
export async function adb(args: string[], opts?: { timeoutMs?: number; binary?: boolean }): Promise<string | Buffer> {
  const r = await execBin(adbPath(), args, opts?.timeoutMs);
  if (r.code !== 0) throw new Error(`adb ${args.join(" ")} failed (${r.code}): ${r.stderr.trim().slice(0, 400)}`);
  return opts?.binary ? r.stdout : r.stdout.toString("utf8");
}

export interface AndroidDevice {
  /** serial adb (id device). */
  id: string;
  /** model manusiawi (dari devices -l) atau serial. */
  name: string;
  state: string;
}

/** Parse `adb devices -l` → daftar device. */
export function parseDevicesL(out: string): AndroidDevice[] {
  const devices: AndroidDevice[] = [];
  for (const line of out.split("\n").slice(1)) {
    const t = line.trim();
    if (!t) continue;
    const [serial, state, ...rest] = t.split(/\s+/);
    if (!serial || !state || state === "*") continue;
    const model = rest.find((r) => r.startsWith("model:"))?.slice("model:".length).replace(/_/g, " ");
    devices.push({ id: serial, name: model ?? serial, state });
  }
  return devices;
}

export async function listDevices(): Promise<AndroidDevice[]> {
  const out = await adb(["devices", "-l"], { timeoutMs: 10_000 });
  return parseDevicesL(out).filter((d) => d.state === "device" || d.state === "offline");
}

/** Target remote Android container (D151, pola layak CDP chromium): env
 *  YUI_EMULATOR_REMOTE = host[:port] (default 5555) — container redroid
 *  sendiri di compose, api terhubung via `adb connect` di network docker. */
export function remoteAndroid(): string | null {
  const v = process.env.YUI_EMULATOR_REMOTE?.trim();
  if (!v) return null;
  return v.includes(":") ? v : `${v}:5555`;
}

/** `adb connect <host:port>` — idempoten ("already connected" juga ok).
 *  Return true kalau koneksi berhasil/udah ada. */
export async function adbConnect(hostport: string): Promise<boolean> {
  try {
    const out = await adb(["connect", hostport], { timeoutMs: 10_000 });
    return /connected|already/i.test(out);
  } catch {
    return false;
  }
}

/** Pastikan device remote online (auto-connect kalau belum); null kalau mati.
 *  Dipanggil dari poll devices() — container yang sedang boot = null dulu. */
export async function ensureRemoteDevice(): Promise<AndroidDevice | null> {
  const target = remoteAndroid();
  if (!target) return null;
  const list = await listDevices().catch(() => [] as AndroidDevice[]);
  const found = list.find((d) => d.id === target && d.state === "device");
  if (found) return found;
  if (await adbConnect(target)) {
    const now = await listDevices().catch(() => [] as AndroidDevice[]);
    return now.find((d) => d.id === target && d.state === "device") ?? null;
  }
  return null;
}

/** `emulator -list-avds` → nama AVD. Error (SDK hilang) → []. */
export async function listAvds(): Promise<string[]> {
  const r = await execBin(emulatorPath(), ["-list-avds"], 15_000);
  if (r.code !== 0) return [];
  return r.stdout
    .toString("utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** /dev/kvm ada? (linux server/container — dibutuhkan emulator x86_64).
 *  Override test: YUI_EMULATOR_FAKE_KVM=1|0. */
export function kvmAvailable(): boolean {
  const o = process.env.YUI_EMULATOR_FAKE_KVM;
  if (o === "1") return true;
  if (o === "0") return false;
  if (process.platform !== "linux") return true; // win/mac: akselerasi hypervisor host
  try {
    return fs.existsSync("/dev/kvm");
  } catch {
    return false;
  }
}

/** Argumen boot headless (port konsep tapflow, tanpa -grpc v1).
 *  Linux (termasuk container server): software rendering swiftshader —
 *  aman tanpa GPU host; akselerasi CPU tetap lewat KVM. */
export function buildEmulatorArgs(avdName: string): string[] {
  const gpu = process.platform === "linux" ? "swiftshader_indirect" : "host";
  return ["-avd", avdName, "-no-audio", "-no-snapshot", "-no-window", "-gpu", gpu];
}

/** Boot AVD detached (tidak menunggu); gunakan waitForDevice/waitForBoot.
 *  ANDROID_HOME di-set ke SDK one-click agar AVD/imagery ketemu tanpa shell rc. */
export function launchAvd(avdName: string): void {
  const { cmd, pre } = cmdOf(emulatorPath());
  const p = spawn(cmd, [...pre, ...buildEmulatorArgs(avdName)], {
    detached: true,
    stdio: "ignore",
    env: { ...process.env, ...androidHomeEnv() },
  });
  p.on("error", (e) => log.warn({ avdName, err: e.message }, "emulator launch failed"));
  p.unref();
}

export async function getProp(serial: string, key: string): Promise<string> {
  const out = await adb(["-s", serial, "shell", "getprop", key], { timeoutMs: 10_000 });
  return out.trim();
}

/** Poll sampai `sys.boot_completed=1` (timeout → throw). */
export async function waitForBoot(serial: string, timeoutMs = 180_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (Date.now() > deadline) throw new Error(`boot timeout for ${serial}`);
    try {
      const v = await getProp(serial, "sys.boot_completed");
      if (v === "1") return;
    } catch {
      /* device belum siap menerima shell — poll lagi */
    }
    await new Promise((r) => setTimeout(r, 3_000));
  }
}

/** JPEG screenshot via exec-out (tanpa korupsi CRLF shell). */
export async function screencap(serial: string): Promise<Buffer> {
  return adb(["-s", serial, "exec-out", "screencap", "-p"], { timeoutMs: 15_000, binary: true });
}

export async function sendInput(serial: string, ...args: string[]): Promise<void> {
  await adb(["-s", serial, "shell", "input", ...args], { timeoutMs: 15_000 });
}

/** Escape teks utk `input text` (spasi → %s, karakter khusus di-escape). */
export function encodeInputText(text: string): string {
  return text
    .replace(/([\\%$"'])/g, "\\$1")
    .replace(/ /g, "%s");
}

export async function inputText(serial: string, text: string): Promise<void> {
  if (!text) return;
  await sendInput(serial, "text", encodeInputText(text));
}

/** keyevent by code (3=HOME, 4=BACK, 66=ENTER, ...). */
export async function keyEvent(serial: string, keyCode: number): Promise<void> {
  await sendInput(serial, "keyevent", String(keyCode));
}

export async function swipe(serial: string, x1: number, y1: number, x2: number, y2: number, durMs: number): Promise<void> {
  await sendInput(serial, "swipe", String(Math.round(x1)), String(Math.round(y1)), String(Math.round(x2)), String(Math.round(y2)), String(Math.round(durMs)));
}

export async function installApk(serial: string, apkPath: string): Promise<string> {
  const out = await adb(["-s", serial, "install", "-r", "-t", apkPath], { timeoutMs: 180_000 });
  return out.trim();
}

/** Launch by package (monkey → resolve launcher activity sendiri). */
export async function launchApp(serial: string, pkg: string): Promise<string> {
  const out = await adb(
    ["-s", serial, "shell", "monkey", "-p", pkg, "-c", "android.intent.category.LAUNCHER", "1"],
    { timeoutMs: 30_000 },
  );
  return out.trim();
}

/** Shutdown emulator (adb emu kill); device remote (D151) → disconnect
 *  (container-nya tetap jalan — kelola lewat compose); device fisik → no-op aman. */
export async function shutdown(serial: string): Promise<void> {
  const remote = remoteAndroid();
  if (remote && serial === remote) {
    await adb(["disconnect", serial], { timeoutMs: 15_000 });
    return;
  }
  if (!/^emulator-\d+$/.test(serial)) {
    throw new Error(`${serial} is not an emulator; refusing device shutdown (unplug it instead)`);
  }
  await adb(["-s", serial, "emu", "kill"], { timeoutMs: 15_000 });
}

/** UI hierarchy via uiautomator dump (XML) — utk QA assertions.
 * D162 (laporan QA redroid): uiautomator BISA exit 0 tanpa menulis file
 * saat layar mati ("could not get idle state", dump senyap). Wake layar
 * lalu retry sekali; bila tetap gagal lempar error berisi output dump
 * aslinya supaya bisa didiagnosis remote. */
export async function uiDump(serial: string): Promise<string> {
  let dumpOut = "";
  for (let attempt = 0; ; attempt++) {
    dumpOut = (
      await adb(["-s", serial, "shell", "uiautomator", "dump", "/sdcard/uidump.xml"], { timeoutMs: 20_000 })
    ).trim();
    if (/dumped to/i.test(dumpOut)) break;
    if (attempt >= 1) break;
    await adb(["-s", serial, "shell", "input", "keyevent", "224"], { timeoutMs: 10_000 }); // KEYCODE_WAKEUP
    await new Promise((r) => setTimeout(r, 800));
  }
  let xml: string | null = null;
  try {
    xml = (await adb(["-s", serial, "shell", "cat", "/sdcard/uidump.xml"], { timeoutMs: 10_000 })).trim();
  } catch {
    xml = null;
  }
  if (!xml || !xml.startsWith("<?xml")) {
    throw new Error(
      `uiautomator dump produced no uidump.xml (screen off or uiautomator failed); dump output: ${dumpOut.slice(0, 200) || "(empty)"}`,
    );
  }
  return xml;
}

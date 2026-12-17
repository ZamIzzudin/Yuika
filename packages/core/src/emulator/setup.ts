// @yuika/core, D144: one-click Android SDK setup (ala tapflow), embedded
// add-on untuk emulator Yuika-native. Di-install DI MESIN USER dengan
// konfirmasi eksplisit (standar Yuika, beda dari tapflow yang diam-diam):
//
//   1. java       — deteksi java di PATH/Adoptium; kalau tidak ada, install
//                   Temurin 17 (win: winget, mac: brew, linux: manual hint).
//   2. cmdline    — download commandline-tools resmi dl.google.com ke
//                   ~/.yuika/android-sdk/cmdline-tools/latest.
//   3. sdk        — sdkmanager install platform-tools + emulator +
//                   system image android-35 (google_apis/x86_64), license
//                   di-accept otomatis (step terpisah).
//   4. avd        — avdmanager create avd yuika-phone (pixel_8).
//   5. verify     — adb + emulator binary baru terdeteksi, AVD ter-list.
//
// Semua langkah berjalan sebagai background job (download ±1.2 GB, 5-15
// menit); UI mem-poll GET /api/emulator/setup. Setelah selesai adbPath()/
// emulatorPath() (adb.ts) otomatis menemukan ~/.yuika/android-sdk.
import { spawn, execFile, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { moduleLogger } from "../logger.js";
import { adbPath, emulatorPath, execBin, sdkRoot, detectSdkRoot, androidHomeEnv, kvmAvailable } from "./adb.js";

const log = moduleLogger("emulator:setup");

const SYSTEM_IMAGE = "system-images;android-35;google_apis;x86_64";
export const DEFAULT_AVD = "yuika-phone";

/** Build commandline-tools zip resmi per platform (build 11076708, 2025). */
function cmdlineToolsUrl(): string {
  const p = process.platform === "win32" ? "win" : process.platform === "darwin" ? "mac" : "linux";
  return `https://dl.google.com/android/repository/commandlinetools-${p}-11076708_latest.zip`;
}

function isWin(): boolean {
  return process.platform === "win32";
}

function bin(name: string): string {
  return isWin() ? `${name}.bat` : name;
}

// ── Status lingkungan (cepat, cache 5 dtk) ─────────────────────────────

export interface EmuEnvStatus {
  /** java jalan (dibutuhkan sdkmanager/avdmanager saat setup, bukan runtime). */
  java: boolean;
  javaVersion: string | null;
  /** adb terdeteksi (env override, ANDROID_HOME, SDK D144, atau PATH). */
  adb: boolean;
  adbPath: string;
  /** SDK one-click sudah ter-install di ~/.yuika/android-sdk. */
  sdkInstalled: boolean;
  sdkRoot: string;
  /** Nama AVD yang dikenal emulator binary. */
  avds: string[];
  /** KVM tersedia (linux server/container — prasyarat boot emulator). */
  kvm: boolean;
  /** adb hidup + minimal satu AVD → emulator siap dipakai. */
  ready: boolean;
}

function javaCandidates(home: string = os.homedir()): string[] {
  const out = ["java"];
  // JDK ter-manage D149 (linux self-hosted: tarball Temurin di ~/.yuika/java).
  const managed = path.join(home, ".yuika", "java");
  if (fs.existsSync(managed)) {
    for (const d of fs.readdirSync(managed)) {
      const cand = path.join(managed, d, "bin", isWin() ? "java.exe" : "java");
      if (fs.existsSync(cand)) out.push(cand);
    }
  }
  if (isWin()) {
    const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
    const adoptium = path.join(programFiles, "Eclipse Adoptium");
    if (fs.existsSync(adoptium)) {
      for (const d of fs.readdirSync(adoptium)) {
        const cand = path.join(adoptium, d, "bin", "java.exe");
        if (fs.existsSync(cand)) out.push(cand);
      }
    }
    // JBR bundelan Android Studio — java milik user tanpa PATH.
    const jbr = path.join(programFiles, "Android", "Android Studio", "jbr", "bin", "java.exe");
    if (fs.existsSync(jbr)) out.push(jbr);
  } else {
    const home = os.homedir();
    const base = path.join(home, ".sdkman", "candidates", "java");
    if (fs.existsSync(base)) for (const d of fs.readdirSync(base)) out.push(path.join(base, d, "bin", "java"));
    // JBR Android Studio (linux/mac) — java milik user tanpa PATH.
    const jbrs = [
      "/opt/android-studio/jbr/bin/java",
      path.join(home, "android-studio", "jbr", "bin", "java"),
      "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/java",
    ];
    for (const j of jbrs) if (fs.existsSync(j)) out.push(j);
  }
  return out;
}

/** Cari java yang bisa jalan → {path, version} (null bila tidak ada). */
export async function findJava(): Promise<{ path: string; version: string } | null> {
  for (const p of javaCandidates()) {
    const r = await new Promise<string | null>((resolve) => {
      const { cmd, pre } = p.endsWith(".js") || p.endsWith(".mjs") ? { cmd: process.execPath, pre: [p] } : { cmd: p, pre: [] };
      execFile(cmd, [...pre, "-version"], { timeout: 8000, windowsHide: true }, (err, _so, se) => {
        // java -version menulis ke stderr — itu sukses, bukan error
        resolve(err ? null : `${_so ?? ""}${se ?? ""}`.trim());
      });
    });
    if (r) {
      const line = r.split(/\r?\n/).find((l) => l.includes(" version ")) ?? r.split(/\r?\n/)[0] ?? "";
      return { path: p, version: line.trim() };
    }
  }
  return null;
}

let statusCache: { at: number; value: EmuEnvStatus } | null = null;

/** Snapshot lingkungan emulator (cache 5 dtk — dipoll UI). */
export async function emulatorEnvStatus(): Promise<EmuEnvStatus> {
  if (statusCache && Date.now() - statusCache.at < 5_000) return statusCache.value;
  const j = await findJava();
  const adbOk = await probeAdb();
  const sdkInstalled = fs.existsSync(path.join(sdkRoot(), "cmdline-tools"));
  let avds: string[] = [];
  if (adbOk) {
    const r = await execBin(emulatorPath(), ["-list-avds"], 15_000);
    if (r.code === 0) avds = r.stdout.toString("utf8").split("\n").map((l) => l.trim()).filter(Boolean);
  }
  const value: EmuEnvStatus = {
    java: Boolean(j),
    javaVersion: j?.version ?? null,
    adb: adbOk,
    adbPath: adbPath(),
    sdkInstalled,
    sdkRoot: detectSdkRoot() ?? sdkRoot(),
    avds,
    kvm: kvmAvailable(),
    ready: adbOk && avds.length > 0,
  };
  statusCache = { at: Date.now(), value };
  return value;
}

export function invalidateEmulatorEnvCache(): void {
  statusCache = null;
}

async function probeAdb(): Promise<boolean> {
  const r = await execBin(adbPath(), ["version"], 10_000);
  return r.code === 0;
}

// ── Background job ────────────────────────────────────────────────────

export interface EmuSetupStep {
  id: string;
  label: string;
  status: "pending" | "running" | "ok" | "fail";
  detail?: string;
}

export interface EmuSetupJob {
  running: boolean;
  startedAt: number;
  finishedAt: number | null;
  steps: EmuSetupStep[];
  /** Ekor log step terakhir (UI). */
  logTail: string;
  error: string | null;
}

interface SetupDeps {
  /** Deteksi java → null kalau tidak ada (default: findJava). */
  findJava?: () => Promise<{ path: string; version: string } | null>;
  /** Install JDK Temurin 17 (default: winget/brew; linux → throw hint). */
  installJava?: () => Promise<string>;
  /** Download + ekstrak cmdline-tools ke sdkRoot/cmdline-tools/latest. */
  installCmdlineTools?: () => Promise<string>;
  /** sdkmanager: accept licenses + install paket. */
  runSdkmanager?: (packages: string[]) => Promise<string>;
  /** avdmanager create avd. */
  createAvd?: () => Promise<string>;
}

let job: EmuSetupJob | null = null;
let currentChild: ChildProcess | null = null;
let cancelled = false;

export function getEmulatorSetup(): EmuSetupJob | null {
  return job;
}

export function startEmulatorSetup(deps?: SetupDeps): { ok: boolean; already?: boolean } {
  if (job?.running) return { ok: false, already: true };
  cancelled = false;
  job = {
    running: true,
    startedAt: Date.now(),
    finishedAt: null,
    steps: [
      { id: "java", label: "Java (JDK 17, Temurin)", status: "pending" },
      { id: "cmdline", label: "Android command-line tools", status: "pending" },
      { id: "sdk", label: "SDK: platform-tools, emulator, system image (android-35)", status: "pending" },
      { id: "avd", label: "AVD: yuika-phone (pixel_8)", status: "pending" },
      { id: "verify", label: "Verify: adb + emulator + AVD", status: "pending" },
    ],
    logTail: "",
    error: null,
  };
  void runJob(deps ?? {});
  return { ok: true };
}

export function cancelEmulatorSetup(): boolean {
  if (!job?.running) return false;
  cancelled = true;
  job.running = false;
  job.finishedAt = Date.now();
  job.error = "cancelled by user";
  try {
    currentChild?.kill();
  } catch {
    /* best effort */
  }
  return true;
}

function step(id: string): EmuSetupStep | undefined {
  return job?.steps.find((s) => s.id === id);
}

function setLog(tail: string): void {
  if (!job) return;
  job.logTail = tail.split(/\r?\n/).filter(Boolean).slice(-12).join("\n");
}

async function runJob(deps: SetupDeps): Promise<void> {
  try {
    // 1. java
    step("java")!.status = "running";
    const j = await (deps.findJava ?? findJava)();
    if (!j) {
      const out = await (deps.installJava ?? installJava)();
      step("java")!.status = "ok";
      step("java")!.detail = out.slice(0, 120);
    } else {
      step("java")!.status = "ok";
      step("java")!.detail = j.version.slice(0, 120);
    }

    // 2. cmdline-tools
    step("cmdline")!.status = "running";
    const ct = await (deps.installCmdlineTools ?? installCmdlineTools)();
    step("cmdline")!.status = "ok";
    step("cmdline")!.detail = ct.slice(0, 120);

    // 3. sdk packages (licenses otomatis di-accept oleh feeder "y")
    step("sdk")!.status = "running";
    const sdkOut = await (deps.runSdkmanager ?? runSdkmanager)([
      "platform-tools",
      "emulator",
      SYSTEM_IMAGE,
    ]);
    step("sdk")!.status = "ok";
    step("sdk")!.detail = `${sdkOut.split(/\r?\n/).filter((l) => l.includes("installed") || l.includes("100%")).slice(-1)[0] ?? "done"}`.slice(0, 120);

    // 4. AVD
    step("avd")!.status = "running";
    const avdOut = await (deps.createAvd ?? createAvd)();
    step("avd")!.status = "ok";
    step("avd")!.detail = avdOut.slice(0, 120);

    // 5. verify (pakai path resolver baru — cache status dibersihkan)
    step("verify")!.status = "running";
    invalidateEmulatorEnvCache();
    const st = await emulatorEnvStatus();
    if (!st.adb) throw new Error("adb not detected after setup — check antivirus/PATH");
    if (st.avds.length === 0) throw new Error("no AVDs listed after setup — check avdmanager output");
    step("verify")!.status = "ok";
    step("verify")!.detail = `adb ok, ${st.avds.length} AVD(s)`;
    job!.error = null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log.warn({ err: msg }, "emulator setup failed");
    const running = job?.steps.find((s) => s.status === "running");
    if (running && !cancelled) running.status = "fail";
    if (job) {
      job.error = msg;
      job.running = false;
      job.finishedAt = Date.now();
    }
    return;
  }
  if (job) {
    job.running = false;
    job.finishedAt = Date.now();
  }
}

// ── Implementasi default tiap langkah ────────────────────────────────

function run(cmd: string, args: string[], opts: { timeoutMs: number; stdin?: string[] }): Promise<string> {
  return new Promise((resolve, reject) => {
    const { cmd: c, pre } = cmd.endsWith(".js") || cmd.endsWith(".mjs") || cmd.endsWith(".cjs")
      ? { cmd: process.execPath, pre: [cmd] }
      : { cmd, pre: [] };
    const child = execFile(
      c,
      [...pre, ...args],
      { timeout: opts.timeoutMs, windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
      (err, stdout, stderr) => {
        currentChild = null;
        const out = `${stdout ?? ""}${stderr ?? ""}`.trim();
        if (err && !((err as { killed?: boolean }).killed)) {
          // non-zero exit tapi output ada → tetap periksa konteks per-langkah
          if (out) resolve(out);
          else reject(new Error(`${cmd} failed: ${err.message}`));
        } else if (err) reject(new Error(`${cmd} timed out or killed`));
        else resolve(out);
      },
    );
    currentChild = child;
    if (opts.stdin) for (const line of opts.stdin) child.stdin?.write(`${line}\n`);
  });
}

async function installJava(): Promise<string> {
  if (isWin()) {
    const out = await run(
      "winget",
      [
        "install",
        "-e",
        "--id",
        "EclipseAdoptium.Temurin.17.JDK",
        "--accept-source-agreements",
        "--accept-package-agreements",
        "--silent",
      ],
      { timeoutMs: 15 * 60_000 },
    );
    const j = await findJava();
    if (!j) throw new Error("JDK installed but java not detected — restart the server and run setup again");
    return out || j.version;
  }
  if (process.platform === "darwin") {
    const out = await run("brew", ["install", "--cask", "temurin@17"], { timeoutMs: 15 * 60_000 });
    return out || "temurin@17 installed";
  }
  // Linux (desktop lokal ATAU self-hosted container): download tarball Temurin
  // ke ~/.yuika/java — tanpa root, tanpa apt (konsep tapflow: setup self-hosted
  // memasang sendiri JDK-nya, bukan minta user sudo apt-get).
  const arch = process.arch === "arm64" ? "aarch64" : "x64";
  const url = `https://api.adoptium.net/v3/binary/latest/17/ga/linux/${arch}/jdk/hotspot/normal/eclipse`;
  const tmp = path.join(os.homedir(), ".yuika", "tmp");
  fs.mkdirSync(tmp, { recursive: true });
  const tgz = path.join(tmp, "temurin17.tar.gz");
  setLog(`downloading Temurin 17 JDK (linux ${arch})…`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`JDK download failed: ${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(tgz, buf);
  setLog(`downloaded ${(buf.length / 1024 / 1024).toFixed(0)} MB — extracting…`);
  const dest = path.join(os.homedir(), ".yuika", "java");
  fs.mkdirSync(dest, { recursive: true });
  await run("tar", ["-xf", tgz, "-C", dest], { timeoutMs: 5 * 60_000 });
  fs.rmSync(tgz, { force: true });
  const j = await findJava();
  if (!j) throw new Error("JDK extracted but java not detected at ~/.yuika/java — run setup again");
  return `Temurin 17 ready at ${j.path}`;
}

async function installCmdlineTools(): Promise<string> {
  const root = sdkRoot();
  const tmp = path.join(os.homedir(), ".yuika", "tmp");
  fs.mkdirSync(tmp, { recursive: true });
  const zipPath = path.join(tmp, "commandlinetools.zip");
  const url = cmdlineToolsUrl();
  // Download streaming (±130 MB) dengan progress di log job.
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`download failed: ${res.status} ${url}`);
  const total = Number(res.headers.get("content-length") ?? 0);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(zipPath, buf);
  setLog(`downloaded command-line tools ${total ? `${(total / 1024 / 1024).toFixed(0)} MB` : `${(buf.length / 1024 / 1024).toFixed(0)} MB`}`);
  // Ekstrak (win: Expand-Archive; unix: unzip → fallback tar bsdtar).
  const staging = path.join(tmp, "cmdline-tools-extract");
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  if (isWin()) {
    await run(
      "powershell",
      ["-NoProfile", "-Command", `Expand-Archive -Force -Path "${zipPath}" -DestinationPath "${staging}"`],
      { timeoutMs: 5 * 60_000 },
    );
  } else {
    try {
      await run("unzip", ["-q", zipPath, "-d", staging], { timeoutMs: 5 * 60_000 });
    } catch {
      await run("tar", ["-xf", zipPath, "-C", staging], { timeoutMs: 5 * 60_000 });
    }
  }
  // Zip berisi cmdline-tools/ → jadikan sdk/cmdline-tools/latest.
  const inner = path.join(staging, "cmdline-tools");
  if (!fs.existsSync(inner)) throw new Error("command-line tools archive layout unexpected (no cmdline-tools/ folder)");
  const dest = path.join(root, "cmdline-tools");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  fs.renameSync(inner, path.join(dest, "latest"));
  fs.rmSync(staging, { recursive: true, force: true });
  try {
    fs.rmSync(zipPath, { force: true });
  } catch {
    /* best effort */
  }
  return "command-line tools ready at ~/.yuika/android-sdk/cmdline-tools/latest";
}

function javaHomeEnv(): Record<string, string> {
  // sdkmanager.bat mencari java via JAVA_HOME; resolve dari kandidat absolut.
  for (const c of javaCandidates().slice(1)) {
    if (!fs.existsSync(c)) continue;
    return { JAVA_HOME: path.dirname(path.dirname(c)) };
  }
  return {};
}

async function runSdkmanager(packages: string[]): Promise<string> {
  const sdk = sdkRoot();
  const sm = path.join(sdk, "cmdline-tools", "latest", "bin", bin("sdkmanager"));
  if (!fs.existsSync(sm)) throw new Error("sdkmanager not found — command-line tools step failed");
  // Licenses: feeder "y" di stdin; lalu install paket (prompt license juga
  // ke stdin). execFile dengan stdin string berulang.
  const env = { ...process.env, ...javaHomeEnv(), ...androidHomeEnv() };
  const feedYes = () =>
    new Promise<void>((resolve) => {
      const child = spawn(sm, [`--sdk_root=${sdk}`, "--licenses"], {
        env,
        windowsHide: true,
        stdio: ["pipe", "ignore", "ignore"],
      });
      currentChild = child;
      const t = setInterval(() => child.stdin?.write("y\n"), 300);
      child.on("exit", () => {
        clearInterval(t);
        currentChild = null;
        resolve();
      });
      child.on("error", () => {
        clearInterval(t);
        resolve();
      });
      setTimeout(() => {
        clearInterval(t);
        child.kill();
      }, 5 * 60_000);
    });
  await feedYes();
  return await new Promise<string>((resolve, reject) => {
    const child = spawn(sm, [`--sdk_root=${sdk}`, ...packages], {
      env,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    currentChild = child;
    let out = "";
    child.stdout?.on("data", (d: Buffer) => {
      const s = d.toString("utf8");
      out += s;
      const m = s.match(/\[=(\s?\d+)%\]/);
      if (m) setLog(`sdkmanager ${m[1]}% — ${s.split(/\r?\n/).filter(Boolean).slice(-1)[0] ?? ""}`);
    });
    child.stderr?.on("data", (d: Buffer) => {
      out += d.toString("utf8");
    });
    const t = setInterval(() => child.stdin?.write("y\n"), 500);
    const done = (code: number | null) => {
      clearInterval(t);
      currentChild = null;
      if (code === 0) resolve(out);
      else reject(new Error(`sdkmanager exited ${code}: ${out.split(/\r?\n/).slice(-3).join(" ")}`.slice(0, 300)));
    };
    child.on("exit", done);
    child.on("error", (e) => {
      clearInterval(t);
      currentChild = null;
      reject(new Error(`sdkmanager failed: ${e.message}`));
    });
    setTimeout(() => {
      clearInterval(t);
      child.kill();
    }, 30 * 60_000);
  });
}

async function createAvd(): Promise<string> {
  const sdk = sdkRoot();
  const av = path.join(sdk, "cmdline-tools", "latest", "bin", bin("avdmanager"));
  if (!fs.existsSync(av)) throw new Error("avdmanager not found — command-line tools step failed");
  const env = { ...process.env, ...javaHomeEnv(), ...androidHomeEnv() };
  const runAvd = (extra: string[]) =>
    new Promise<string>((resolve, reject) => {
      const child = spawn(av, ["create", "avd", "-n", DEFAULT_AVD, "-k", SYSTEM_IMAGE, "--force", ...extra], { env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
      currentChild = child;
      let out = "";
      child.stdout?.on("data", (d: Buffer) => (out += d.toString("utf8")));
      child.stderr?.on("data", (d: Buffer) => (out += d.toString("utf8")));
      child.stdin?.write("no\n"); // custom hardware profile? no
      child.on("exit", (code) => {
        currentChild = null;
        if (code === 0) resolve(out || `AVD ${DEFAULT_AVD} created`);
        else reject(new Error(`avdmanager exited ${code}: ${out.slice(0, 200)}`));
      });
      child.on("error", (e) => {
        currentChild = null;
        reject(new Error(`avdmanager failed: ${e.message}`));
      });
    });
  try {
    return await runAvd(["-d", "pixel_8"]);
  } catch {
    // profil pixel_8 mungkin tidak dikenal cmdline-tools lama → default hw.
    return await runAvd([]);
  }
}

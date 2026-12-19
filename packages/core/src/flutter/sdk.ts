// @yuika/core, Flutter SDK (D154): `flutter run`/`flutter build apk`
// server-side di deployment self-hosted (Dokploy + redroid D151).
// Pola installer root-free yang sama seperti JDK Temurin (D149), gh (D150),
// platform-tools (D151): tarball resmi → ~/.yuika/flutter, tanpa sudo.
//
// Job setup = 4 langkah (server linux):
//   1. flutter   — SDK tar.xz (~700 MB; bootstrap Dart SDK saat verify)
//   2. java      — JDK 17 Temurin (reuse D149 installJava)
//   3. android   — cmdline-tools + sdkmanager: build-tools + platforms
//   4. verify    — flutter --version + flutter config --android-sdk
//
// Windows/macOS: deteksi PATH saja (flutter sudah ter-install lokal);
// tombol Install hanya untuk linux (server). Versi manifest resmi:
//   https://storage.googleapis.com/flutter_infra_release/releases/releases_linux.json
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cmdOf, sdkRoot } from "../emulator/adb.js";
import { findJava, installCmdlineTools, installJava, runSdkmanager } from "../emulator/setup.js";
import { goVersionDirs } from "../golang/sdk.js";
import { cargoHome, rustToolchainEnv } from "../rust/sdk.js";

const STATUS_CACHE_MS = 30_000;
const MANIFEST_URL = "https://storage.googleapis.com/flutter_infra_release/releases/releases_linux.json";
const RELEASES_BASE = "https://storage.googleapis.com/flutter_infra_release/releases/";

/** Home flutter — override test YUI_FLUTTER_HOME; default os.homedir(). */
export function flutterHome(): string {
  return process.env.YUI_FLUTTER_HOME ?? os.homedir();
}

/** Path SDK flutter managed (~/.yuika/flutter). */
export function flutterManagedRoot(home: string = flutterHome()): string {
  return path.join(home, ".yuika", "flutter");
}

/** Kandidat biner flutter: managed dulu, lalu PATH ("flutter"). */
export function flutterCandidates(home: string = flutterHome()): string[] {
  const out: string[] = [];
  const managed = flutterManagedRoot(home);
  const names = process.platform === "win32" ? ["flutter.bat", "flutter"] : ["flutter"];
  for (const name of names) {
    const cand = path.join(managed, "bin", name);
    if (fs.existsSync(cand) && !out.includes(cand)) out.push(cand);
  }
  out.push("flutter");
  return out;
}

/** Env toolchain server-side (D162, laporan QA VPS "flutter: not found"):
 * PATH + JAVA_HOME + ANDROID_HOME dari SDK ter-manage ~/.yuika/* supaya
 * `flutter`/`java`/`adb` LANGSUNG jalan di terminal project (dev loop D154).
 * D163: gh (managed D150 ~/.yuika/gh/<v>/bin) ikut masuk PATH — loop build
 * via GitHub Actions butuh `gh` di sesi terminal tanpa path absolut.
 * D168: Go (managed ~/.yuika/go/<v>/bin) + Rust (managed ~/.yuika/rust —
 * PATH <cargo>/bin + RUSTUP_HOME/CARGO_HOME; proxy rustup butuh env ini
 * untuk menemukan toolchain managed, bukan ~/.rustup default).
 * Best-effort: hanya menambah bila ada; tidak menyentuh env yang sudah ada. */
export function toolchainEnv(): NodeJS.ProcessEnv {
  const env: Record<string, string> = {};
  const extra: string[] = [];
  const ghManaged = path.join(flutterHome(), ".yuika", "gh");
  if (fs.existsSync(ghManaged))
    for (const d of fs.readdirSync(ghManaged)) {
      const gb = path.join(ghManaged, d, "bin");
      // gh.exe (win) + gh (unix) — paritas ghCandidates (tarball linux juga dipakai utk test win)
      const names = process.platform === "win32" ? ["gh.exe", "gh"] : ["gh"];
      if (names.some((n) => fs.existsSync(path.join(gb, n)))) extra.push(gb);
    }
  const fb = path.join(flutterManagedRoot(), "bin");
  if (fs.existsSync(path.join(fb, process.platform === "win32" ? "flutter.bat" : "flutter"))) extra.push(fb);
  // Go ter-manage (D168): ~/.yuika/go/<versi>/bin — terbaru dulu.
  for (const d of goVersionDirs()) {
    const bin = path.join(d, "bin");
    if (!extra.includes(bin)) extra.push(bin);
  }
  // Rust ter-manage (D168): <cargo>/bin + RUSTUP_HOME/CARGO_HOME.
  const cbin = path.join(cargoHome(), "bin");
  const rustBin = process.platform === "win32" ? "cargo.exe" : "cargo";
  if (fs.existsSync(path.join(cbin, rustBin))) {
    if (!extra.includes(cbin)) extra.push(cbin);
    Object.assign(env, rustToolchainEnv());
  }
  // JDK ter-manage (D149): ~/.yuika/java/<dir>/bin — JAVA_HOME = dir-nya.
  const jhome = path.join(flutterHome(), ".yuika", "java");
  if (fs.existsSync(jhome)) {
    for (const d of fs.readdirSync(jhome)) {
      const bin = path.join(jhome, d, "bin");
      if (fs.existsSync(path.join(bin, process.platform === "win32" ? "java.exe" : "java"))) {
        extra.push(bin);
        env.JAVA_HOME = path.join(jhome, d);
        break;
      }
    }
  }
  const sdk = sdkRoot();
  if (fs.existsSync(path.join(sdk, "platform-tools"))) {
    env.ANDROID_HOME = sdk;
    env.ANDROID_SDK_ROOT = sdk;
  }
  if (extra.length) env.PATH = [...extra, process.env.PATH ?? ""].join(path.delimiter);
  return env;
}

export interface FlutterStatus {
  installed: boolean;
  path: string | null;
  version: string | null;
}

interface StatusCache {
  at: number;
  value: FlutterStatus;
}
let statusCache: StatusCache | null = null;

export function invalidateFlutterCache(): void {
  statusCache = null;
}

/** Parse manifest rilis resmi → { version, url } stable terbaru. Murni, diuji. */
export function parseFlutterManifest(json: string): { version: string; url: string } {
  const j = JSON.parse(json) as {
    current_release?: { stable?: string };
    releases?: { hash?: string; version?: string; archive?: string; channel?: string }[];
  };
  const stableHash = j.current_release?.stable;
  if (!stableHash) throw new Error("flutter manifest: no current stable");
  const rel = (j.releases ?? []).find((r) => r.hash === stableHash && r.channel === "stable");
  if (!rel?.version || !rel.archive) throw new Error("flutter manifest: stable release incomplete");
  return { version: rel.version, url: RELEASES_BASE + rel.archive };
}

function runFlutter(bin: string, args: string[], timeoutMs = 60_000): Promise<{ code: number | null; out: string }> {
  const { cmd, pre } = cmdOf(bin);
  return new Promise((resolve) => {
    execFile(cmd, [...pre, ...args], { timeout: timeoutMs, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, so, se) => {
      const out = `${so ?? ""}${se ?? ""}`.trim();
      const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
      // Timeout/spawn-failure messages otherwise invisible to callers.
      resolve({ code, out: err && code !== 0 ? `${out}\n[exec] ${err.message}`.trim() : out });
    });
  });
}

/** Diagnostik kegagalan `--version` terakhir (D156: "installed but not
 *  detected" tanpa penyebab — output asli ditelan). Dipakai pesan error. */
let lastStatusDiag: string | null = null;

export function flutterLastDiag(): string | null {
  return lastStatusDiag;
}

/** Status flutter: kandidat pertama yang `--version`-nya jalan. */
export async function flutterStatus(): Promise<FlutterStatus> {
  if (statusCache && Date.now() - statusCache.at < STATUS_CACHE_MS) return statusCache.value;
  const value: FlutterStatus = { installed: false, path: null, version: null };
  for (const c of flutterCandidates()) {
    // Flutter bootstrap pertama bisa makan menit — timeout longgar.
    const r = await runFlutter(c, ["--version"], 10 * 60_000);
    if (r.code === 0) {
      value.installed = true;
      value.path = c === "flutter" ? null : c;
      const line = r.out.split(/\r?\n/).find((l) => l.startsWith("Flutter ")) ?? "";
      value.version = line.replace(/^Flutter\s+/, "").split(/\s+-\s+/)[0]?.trim() ?? null;
      lastStatusDiag = null;
      break;
    }
    lastStatusDiag = `${c} --version exit ${r.code}: ${r.out.slice(-300)}`;
  }
  statusCache = { at: Date.now(), value };
  return value;
}

export interface FlutterInstallDeps {
  /** Baca manifest rilis (default: fetch). Dipakai test. */
  fetchManifest?: () => Promise<string>;
  /** Download tarball → file di disk (default: fetch + stream; buffer 700 MB
   *  di RAM bisa OOM container kecil). Dipakai test: tulis stub. */
  fetchTarball?: (url: string, destFile: string) => Promise<void>;
  /** Ekstrak tar.xz → harus menghasilkan <cwd>/flutter/ (default: tar -xJf). Dipakai test. */
  extract?: (file: string, cwd: string) => Promise<void>;
  /** Verifikasi pasca-install (default: flutter --version). Dipakai test. */
  verify?: () => Promise<boolean>;
  /** Sudah-terpasang → skip download 700 MB (default: bin managed + `--version`
   *  exit 0; khusus bin managed, bukan PATH — Flutter lokal developer di PATH
   *  tidak boleh membuat server skip install). Dipakai test. */
  alreadyInstalled?: () => Promise<boolean>;
}

/** Install Flutter SDK linux via tarball resmi (root-free, ~700 MB download).
 *  Dipisah dari installFlutter agar bisa dites dengan deps ter-inject. */
export async function installFlutterLinux(deps: FlutterInstallDeps = {}): Promise<string> {
  const fetchManifest =
    deps.fetchManifest ??
    (async () => {
      const res = await fetch(MANIFEST_URL, { redirect: "follow" });
      if (!res.ok) throw new Error(`flutter manifest failed: ${res.status}`);
      return res.text();
    });
  const fetchTarball =
    deps.fetchTarball ??
    (async (url: string, destFile: string) => {
      const res = await fetch(url, { redirect: "follow" });
      if (!res.ok || !res.body) throw new Error(`download failed: ${res.status} ${url}`);
      // Streaming ke disk: tarball ~700 MB — jangan buffer di RAM.
      const { Readable } = await import("node:stream");
      const { pipeline } = await import("node:stream/promises");
      await pipeline(Readable.fromWeb(res.body as import("node:stream/web").ReadableStream), fs.createWriteStream(destFile));
    });
  const extract =
    deps.extract ??
    (async (file: string, cwd: string) => {
      // GNU tar: -J = xz. Nama relatif + cwd (trap D150: "C:" dibaca remote
      // host). FILE HARUS DI DALAM cwd: tar jalan dengan cwd=staging — file
      // di luar cwd tidak pernah ketemu (bug D155: "Cannot open: No such file
      // or directory").
      // --no-same-owner (D156): tar as ROOT mempertahankan uid pemilik dari
      // arsip → file flutter bukan milik uid api → git menolak "dubious
      // ownership" → flutter --version gagal (laporan VPS: "installed but not
      // detected"). Opsi ini membuat semua file milik uid extractor.
      await new Promise<void>((resolve, reject) => {
        execFile("tar", ["-xJf", file, "--no-same-owner"], { timeout: 20 * 60_000, windowsHide: true, cwd }, (err) => {
          if (err) reject(new Error(`tar failed: ${err.message}`));
          else resolve();
        });
      });
    });
  const verify = deps.verify ?? (async () => (await flutterStatus()).installed);
  const alreadyInstalled =
    deps.alreadyInstalled ??
    (async () => {
      // Khusus bin managed (bukan PATH): kalau `--version` jalan, "Set Up"
      // ulang tidak perlu download 700 MB lagi.
      const managed = path.join(flutterManagedRoot(), "bin", "flutter");
      if (!fs.existsSync(managed)) return false;
      const r = await runFlutter(managed, ["--version"], 5 * 60_000);
      return r.code === 0;
    });

  // Re-run "Set Up" setelah install sukses → deteksi dulu (murah, detik).
  if (await alreadyInstalled()) return `Flutter already installed at ${flutterManagedRoot()}`;

  const { version, url } = parseFlutterManifest(await fetchManifest());

  const tmp = path.join(flutterHome(), ".yuika", "tmp");
  const staging = path.join(tmp, "flutter-sdk-extract");
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  const file = path.join(staging, "flutter-sdk.tar.xz");
  await fetchTarball(url, file);
  if (!fs.existsSync(file)) throw new Error("flutter tarball missing after download");
  await extract("flutter-sdk.tar.xz", staging);
  const inner = path.join(staging, "flutter");
  if (!fs.existsSync(inner)) throw new Error("flutter archive layout unexpected (no flutter/ folder)");
  const dest = flutterManagedRoot();
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.rmSync(dest, { recursive: true, force: true });
  fs.renameSync(inner, dest);
  // Belt-and-braces (D153): flutter = script shell → wajib executable.
  for (const name of ["flutter", "dart"]) {
    const bin = path.join(dest, "bin", name);
    if (fs.existsSync(bin)) {
      try {
        fs.chmodSync(bin, 0o755);
      } catch {
        /* best effort */
      }
    }
  }
  // Belt-and-braces (D156): git "dubious ownership" bila uid file ≠ uid
  // proses (ekstraksi lama tanpa --no-same-owner, atau kontainer non-root).
  // best-effort: git tidak wajib ada.
  await new Promise<void>((resolve) => {
    execFile("git", ["config", "--global", "--add", "safe.directory", dest], { windowsHide: true }, () => resolve());
  });
  fs.rmSync(staging, { recursive: true, force: true });
  invalidateFlutterCache();
  if (!(await verify())) {
    const diag = flutterLastDiag() ?? "no output captured";
    throw new Error(`flutter installed but not detected — run setup again (${diag})`);
  }
  return `Flutter ${version} ready at ${dest}`;
}

// ── Job setup (pola EmuSetupJob D144) ────────────────────────────────────

export interface FlutterSetupStep {
  id: "flutter" | "java" | "android" | "verify";
  label: string;
  status: "pending" | "running" | "ok" | "fail";
  detail?: string;
}

export interface FlutterSetupJob {
  running: boolean;
  startedAt: number;
  finishedAt: number | null;
  steps: FlutterSetupStep[];
  logTail: string;
  error: string | null;
}

export interface FlutterSetupDeps extends FlutterInstallDeps {
  /** Semua di-inject di test; default = fungsi asli. */
  findJava?: () => Promise<{ path: string; version: string } | null>;
  installJavaStep?: () => Promise<string>;
  installCmdline?: () => Promise<string>;
  runSdk?: (packages: string[]) => Promise<string>;
  runVerify?: () => Promise<boolean>;
}

let job: FlutterSetupJob | null = null;

export function getFlutterSetup(): FlutterSetupJob | null {
  return job;
}

const STEP_LABELS: Record<FlutterSetupStep["id"], string> = {
  flutter: "Flutter SDK (tarball, ~700 MB)",
  java: "Java (JDK 17, Temurin)",
  android: "Android SDK: build-tools + platforms (via sdkmanager)",
  verify: "Verify: flutter --version + android config",
};

export function startFlutterSetup(deps: FlutterSetupDeps = {}): { ok: boolean; already?: boolean } {
  if (job?.running) return { ok: false, already: true };
  job = {
    running: true,
    startedAt: Date.now(),
    finishedAt: null,
    steps: (Object.keys(STEP_LABELS) as FlutterSetupStep["id"][]).map((id) => ({
      id,
      label: STEP_LABELS[id],
      status: "pending",
    })),
    logTail: "",
    error: null,
  };
  void runFlutterJob(deps);
  return { ok: true };
}

function step(id: FlutterSetupStep["id"]): FlutterSetupStep | undefined {
  return job?.steps.find((s) => s.id === id);
}

function setLog(tail: string): void {
  if (!job) return;
  job.logTail = tail.split(/\r?\n/).filter(Boolean).slice(-12).join("\n");
}

async function runFlutterJob(deps: FlutterSetupDeps): Promise<void> {
  try {
    // 1. Flutter SDK
    step("flutter")!.status = "running";
    setLog("downloading Flutter SDK (~700 MB)…");
    const out1 = await installFlutterLinux(deps);
    step("flutter")!.status = "ok";
    step("flutter")!.detail = out1.slice(0, 120);

    // 2. Java (skip bila sudah ada)
    step("java")!.status = "running";
    const j = await (deps.findJava ?? findJava)();
    if (j) {
      step("java")!.status = "ok";
      step("java")!.detail = j.version.slice(0, 120);
    } else {
      const outJ = await (deps.installJavaStep ?? installJava)();
      step("java")!.status = "ok";
      step("java")!.detail = outJ.slice(0, 120);
    }

    // 3. Android build SDK (cmdline-tools + sdkmanager, licenses auto-accept
    //    sama seperti setup emulator D144).
    step("android")!.status = "running";
    const outC = await (deps.installCmdline ?? installCmdlineTools)();
    step("android")!.detail = outC.slice(0, 120);
    setLog("sdkmanager: build-tools + platforms…");
    const outS = await (deps.runSdk ?? runSdkmanager)([
      "platform-tools",
      "build-tools;35.0.0",
      "platforms;android-35",
      "build-tools;36.0.0",
      "platforms;android-36",
    ]);
    step("android")!.status = "ok";
    step("android")!.detail = `${outC.slice(0, 60)} / ${outS.slice(0, 60)}`;

    // 4. Verify: flutter --version + config android sdk (persist di
    //    ~/.config/flutter — ikut HOME /data, selamat lintas redeploy).
    step("verify")!.status = "running";
    const ok = await (deps.runVerify ?? (async () => {
      const st = await flutterStatus();
      if (!st.installed) return false;
      const bin = st.path ?? "flutter";
      await runFlutter(bin, ["config", "--android-sdk", sdkRoot()], 60_000);
      return true;
    }))();
    if (!ok) throw new Error(`flutter verify failed — run setup again (${flutterLastDiag() ?? "no output captured"})`);
    step("verify")!.status = "ok";
    const st = await flutterStatus();
    step("verify")!.detail = st.version ? `flutter ${st.version}` : "flutter ready";
    setLog("flutter setup done");
    if (job) {
      job.running = false;
      job.finishedAt = Date.now();
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (job) {
      for (const s of job.steps) if (s.status === "running") s.status = "fail";
      job.running = false;
      job.finishedAt = Date.now();
      job.error = msg;
    }
  }
}

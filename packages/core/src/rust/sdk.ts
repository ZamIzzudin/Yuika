// @yuika/core, Rust toolchain (D168): `cargo build`/`cargo run`/`cargo test`
// server-side di deployment self-hosted (Dokploy). Pola installer root-free
// yang sama seperti Flutter SDK (D154) dan gh (D150): rustup resmi dengan
// RUSTUP_HOME/CARGO_HOME di ~/.yuika/rust — tanpa sudo, persist lintas
// redeploy (volume /data).
//
// Job setup = 2 langkah (server linux):
//   1. rustup  — rustup-init official + toolchain stable (minimal profile)
//   2. verify  — `cargo --version` + `rustc --version`
//
// Windows/macOS: deteksi PATH saja (Rust ter-install lokal); tombol Install
// hanya untuk linux (server). rustup-init: https://static.rust-lang.org/rustup/dist/
//
// PENTING: biner di <CARGO_HOME>/bin adalah proxy rustup — mereka membaca
// RUSTUP_HOME/CARGO_HOME dari ENV (default ~/.rustup + ~/.cargo). Semua
// pemanggilan (status, verify, terminal) WAJIB menyuntikkan env managed —
// tanpa itu proxy mencari toolchain di home default dan gagal.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cmdOf } from "../emulator/adb.js";

const STATUS_CACHE_MS = 30_000;
const RUSTUP_DIST = "https://static.rust-lang.org/rustup/dist/";

/** Home Rust — override test YUI_RUST_HOME; default os.homedir(). */
export function rustHome(): string {
  return process.env.YUI_RUST_HOME ?? os.homedir();
}

/** Root toolchain managed (~/.yuika/rust: rustup/ + cargo/). */
export function rustManagedRoot(home: string = rustHome()): string {
  return path.join(home, ".yuika", "rust");
}

export function cargoHome(home: string = rustHome()): string {
  return path.join(rustManagedRoot(home), "cargo");
}

export function rustupHome(home: string = rustHome()): string {
  return path.join(rustManagedRoot(home), "rustup");
}

/** Env toolchain managed — disuntikkan ke SEMUA pemanggilan biner managed
 *  (status, verify) dan ke sesi terminal (toolchainEnv). */
export function rustToolchainEnv(home: string = rustHome()): NodeJS.ProcessEnv {
  const env: Record<string, string> = {};
  if (!process.env.RUSTUP_HOME) env.RUSTUP_HOME = rustupHome(home);
  if (!process.env.CARGO_HOME) env.CARGO_HOME = cargoHome(home);
  return env;
}

/** Triple target rustup-init. Murni, diuji. */
export function rustTriple(platform: NodeJS.Platform, arch: string): string {
  if (platform === "win32") return arch === "arm64" ? "aarch64-pc-windows-msvc" : "x86_64-pc-windows-msvc";
  if (platform === "darwin") return arch === "arm64" ? "aarch64-apple-darwin" : "x86_64-apple-darwin";
  return arch === "arm64" ? "aarch64-unknown-linux-gnu" : "x86_64-unknown-linux-gnu";
}

/** URL rustup-init untuk triple. Murni, diuji. */
export function rustupInitUrl(platform: NodeJS.Platform, arch: string): string {
  const triple = rustTriple(platform, arch);
  const ext = platform === "win32" ? ".exe" : "";
  return `${RUSTUP_DIST}${triple}/rustup-init${ext}`;
}

/** Kandidat biner cargo: managed dulu, lalu PATH ("cargo"). */
export function rustCandidates(home: string = rustHome()): string[] {
  const out: string[] = [];
  const names = process.platform === "win32" ? ["cargo.exe", "cargo"] : ["cargo"];
  for (const name of names) {
    const cand = path.join(cargoHome(home), "bin", name);
    if (fs.existsSync(cand)) {
      out.push(cand);
      break;
    }
  }
  out.push("cargo");
  return out;
}

export interface RustStatus {
  installed: boolean;
  path: string | null;
  version: string | null;
  /** Versi rustc (diagnosa card; null bila tidak terbaca). */
  rustcVersion: string | null;
}

interface StatusCache {
  at: number;
  value: RustStatus;
}
let statusCache: StatusCache | null = null;

export function invalidateRustCache(): void {
  statusCache = null;
}

function runRust(bin: string, args: string[], timeoutMs = 60_000): Promise<{ code: number | null; out: string }> {
  const { cmd, pre } = cmdOf(bin);
  const env = { ...process.env, ...rustToolchainEnv() };
  return new Promise((resolve) => {
    execFile(cmd, [...pre, ...args], { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024, env }, (err, so, se) => {
      const out = `${so ?? ""}${se ?? ""}`.trim();
      const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
      resolve({ code, out: err && code !== 0 ? `${out}\n[exec] ${err.message}`.trim() : out });
    });
  });
}

/** Diagnostik kegagalan `cargo --version` terakhir — dipakai pesan error (pola D156). */
let lastStatusDiag: string | null = null;

export function rustLastDiag(): string | null {
  return lastStatusDiag;
}

/** Status rust: kandidat pertama yang `--version`-nya jalan. */
export async function rustStatus(): Promise<RustStatus> {
  if (statusCache && Date.now() - statusCache.at < STATUS_CACHE_MS) return statusCache.value;
  const value: RustStatus = { installed: false, path: null, version: null, rustcVersion: null };
  for (const c of rustCandidates()) {
    const r = await runRust(c, ["--version"], 30_000);
    if (r.code === 0) {
      value.installed = true;
      value.path = c === "cargo" ? null : c;
      const tok = r.out.split(/\s+/)[1] ?? ""; // "cargo 1.83.0 (4ffbe0064 2024-10-29)"
      value.version = tok || null;
      lastStatusDiag = null;
      break;
    }
    lastStatusDiag = `${c} --version exit ${r.code}: ${r.out.slice(-300)}`;
  }
  if (value.installed) {
    const names = process.platform === "win32" ? ["rustc.exe", "rustc"] : ["rustc"];
    const rc = names.map((n) => path.join(cargoHome(), "bin", n)).find((p) => fs.existsSync(p));
    if (rc) {
      const r2 = await runRust(rc, ["--version"], 30_000);
      if (r2.code === 0) value.rustcVersion = r2.out.split(/\s+/)[1] ?? null;
    } else {
      const r2 = await runRust("rustc", ["--version"], 30_000);
      if (r2.code === 0) value.rustcVersion = r2.out.split(/\s+/)[1] ?? null;
    }
  }
  statusCache = { at: Date.now(), value };
  return value;
}

export interface RustInstallDeps {
  /** Download rustup-init → file di disk (default: fetch + stream). Dipakai test. */
  fetchInit?: (url: string, destFile: string) => Promise<void>;
  /** Jalankan rustup-init -y (default: execFile dengan env managed). Dipakai test. */
  runInit?: (initFile: string) => Promise<{ code: number | null; out: string }>;
  /** Verifikasi pasca-install (default: rustStatus). Dipakai test. */
  verify?: () => Promise<boolean>;
  /** Sudah-terpasang → skip download (default: bin managed jalan). Dipakai test. */
  alreadyInstalled?: () => Promise<boolean>;
}

/** Install Rust linux via rustup-init resmi (root-free, ~400 MB termasuk
 *  toolchain stable minimal). Dipisah agar bisa dites tanpa network. */
export async function installRustLinux(deps: RustInstallDeps = {}): Promise<string> {
  const fetchInit =
    deps.fetchInit ??
    (async (url: string, destFile: string) => {
      const res = await fetch(url, { redirect: "follow" });
      if (!res.ok || !res.body) throw new Error(`download failed: ${res.status} ${url}`);
      const { Readable } = await import("node:stream");
      const { pipeline } = await import("node:stream/promises");
      await pipeline(Readable.fromWeb(res.body as import("node:stream/web").ReadableStream), fs.createWriteStream(destFile));
    });
  const runInit =
    deps.runInit ??
    (async (initFile: string) => {
      // -y = non-interaktif; --no-modify-path = jangan sentuh .profile/.bashrc
      // (PATH disuntik toolchainEnv, bukan file shell user); profile minimal =
      // rustc + cargo + rustup tanpa docs (~400 MB total, bukan ~1.3 GB).
      const env = { ...process.env, ...rustToolchainEnv() };
      return await new Promise<{ code: number | null; out: string }>((resolve) => {
        execFile(
          initFile,
          ["-y", "--no-modify-path", "--default-toolchain", "stable", "--profile", "minimal"],
          { timeout: 20 * 60_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024, env },
          (err, so, se) => {
            const out = `${so ?? ""}${se ?? ""}`.trim();
            const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
            resolve({ code, out: err && code !== 0 ? `${out}\n[exec] ${err.message}`.trim() : out });
          },
        );
      });
    });
  const verify = deps.verify ?? (async () => (await rustStatus()).installed);
  const alreadyInstalled =
    deps.alreadyInstalled ??
    (async () => {
      // Khusus bin managed: kalau `--version` jalan, "Set Up" ulang tidak perlu
      // download lagi. Rust lokal developer di PATH tidak boleh membuat server
      // skip install.
      const names = process.platform === "win32" ? ["cargo.exe", "cargo"] : ["cargo"];
      const bin = names.map((n) => path.join(cargoHome(), "bin", n)).find((p) => fs.existsSync(p));
      if (!bin) return false;
      return (await runRust(bin, ["--version"], 30_000)).code === 0;
    });

  if (await alreadyInstalled()) return `Rust already installed at ${rustManagedRoot()}`;

  const arch = process.arch === "arm64" ? "arm64" : "x64";
  const url = rustupInitUrl(process.platform, arch);

  const tmp = path.join(rustHome(), ".yuika", "tmp");
  const staging = path.join(tmp, "rust-init");
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  const init = path.join(staging, process.platform === "win32" ? "rustup-init.exe" : "rustup-init");
  await fetchInit(url, init);
  if (!fs.existsSync(init)) throw new Error("rustup-init missing after download");
  try {
    fs.chmodSync(init, 0o755);
  } catch {
    /* best effort (win) */
  }
  const r = await runInit(init);
  fs.rmSync(staging, { recursive: true, force: true });
  if (r.code !== 0) {
    const tail = r.out.split(/\r?\n/).filter(Boolean).slice(-4).join(" | ");
    throw new Error(`rustup-init failed (exit ${r.code}): ${tail.slice(-300)}`);
  }
  invalidateRustCache();
  if (!(await verify())) {
    const diag = rustLastDiag() ?? "no output captured";
    throw new Error(`rust installed but not detected — run setup again (${diag})`);
  }
  return `Rust stable ready at ${rustManagedRoot()}`;
}

// ── Job setup (pola FlutterSetupJob D154) ────────────────────────────────

export interface RustSetupStep {
  id: "rustup" | "verify";
  label: string;
  status: "pending" | "running" | "ok" | "fail";
  detail?: string;
}

export interface RustSetupJob {
  running: boolean;
  startedAt: number;
  finishedAt: number | null;
  steps: RustSetupStep[];
  logTail: string;
  error: string | null;
}

export type RustSetupDeps = RustInstallDeps;

let job: RustSetupJob | null = null;

export function getRustSetup(): RustSetupJob | null {
  return job;
}

const STEP_LABELS: Record<RustSetupStep["id"], string> = {
  rustup: "Rust toolchain (rustup, stable, ~400 MB)",
  verify: "Verify: cargo + rustc",
};

export function startRustSetup(deps: RustSetupDeps = {}): { ok: boolean; already?: boolean } {
  if (job?.running) return { ok: false, already: true };
  job = {
    running: true,
    startedAt: Date.now(),
    finishedAt: null,
    steps: (Object.keys(STEP_LABELS) as RustSetupStep["id"][]).map((id) => ({ id, label: STEP_LABELS[id], status: "pending" })),
    logTail: "",
    error: null,
  };
  void runRustJob(deps);
  return { ok: true };
}

function step(id: RustSetupStep["id"]): RustSetupStep | undefined {
  return job?.steps.find((s) => s.id === id);
}

function setLog(tail: string): void {
  if (!job) return;
  job.logTail = tail.split(/\r?\n/).filter(Boolean).slice(-12).join("\n");
}

async function runRustJob(deps: RustSetupDeps): Promise<void> {
  try {
    step("rustup")!.status = "running";
    setLog("downloading rustup + stable toolchain (~400 MB)…");
    const out = await installRustLinux(deps);
    step("rustup")!.status = "ok";
    step("rustup")!.detail = out.slice(0, 120);

    step("verify")!.status = "running";
    setLog("cargo --version…");
    // deps.verify default = rustStatus — hermetic di test (pola runVerify D154).
    const runVerify = deps.verify ?? (async () => (await rustStatus()).installed);
    if (!(await runVerify())) throw new Error(`rust verify failed — run setup again (${rustLastDiag() ?? "no output captured"})`);
    step("verify")!.status = "ok";
    const st = await rustStatus();
    step("verify")!.detail =
      st.installed && st.version ? `cargo ${st.version}${st.rustcVersion ? `, rustc ${st.rustcVersion}` : ""}` : "rust ready";
    setLog("rust setup done");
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

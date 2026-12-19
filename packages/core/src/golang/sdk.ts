// @yuika/core, Go toolchain (D168): `go build`/`go run`/`go test` server-side
// di deployment self-hosted (Dokploy). Pola installer root-free yang sama
// seperti Flutter SDK (D154) dan gh (D150): arsip resmi → ~/.yuika/go/<versi>,
// tanpa sudo, persist lintas redeploy (volume /data).
//
// Job setup = 2 langkah (server linux):
//   1. go      — arsip resmi go.dev (~70 MB) → ~/.yuika/go/<versi>
//   2. verify  — `go version`
//
// Windows/macOS: deteksi PATH saja (Go ter-install lokal); tombol Install
// hanya untuk linux (server). Manifest rilis resmi: https://go.dev/dl/?mode=json
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cmdOf } from "../emulator/adb.js";

const STATUS_CACHE_MS = 30_000;
const DL_URL = "https://go.dev/dl/";

/** Home Go — override test YUI_GO_HOME; default os.homedir(). */
export function goHome(): string {
  return process.env.YUI_GO_HOME ?? os.homedir();
}

/** Root toolchain managed (~/.yuika/go). */
export function goManagedRoot(home: string = goHome()): string {
  return path.join(home, ".yuika", "go");
}

/** Bandingkan dua nama versi ("1.24.5") desc — numeric per komponen
 *  ("1.9.0" < "1.24.5"; urutan alfabetis akan salah). Murni, diuji. */
export function cmpGoVersion(a: string, b: string): number {
  const pa = a.replace(/^go/, "").split(".").map((n) => Number(n) || 0);
  const pb = b.replace(/^go/, "").split(".").map((n) => Number(n) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pb[i] ?? 0) - (pa[i] ?? 0); // desc: b dulu
    if (d !== 0) return d;
  }
  return 0;
}

/** Dir versi ter-manage (terbaru dulu) yang bin-nya ada. */
export function goVersionDirs(home: string = goHome()): string[] {
  const root = goManagedRoot(home);
  const out: string[] = [];
  if (!fs.existsSync(root)) return out;
  for (const d of fs.readdirSync(root).sort(cmpGoVersion)) {
    const names = process.platform === "win32" ? ["go.exe", "go"] : ["go"];
    if (names.some((n) => fs.existsSync(path.join(root, d, "bin", n)))) out.push(path.join(root, d));
  }
  return out;
}

/** Kandidat biner go: managed (terbaru dulu), lalu PATH ("go"). */
export function goCandidates(home: string = goHome()): string[] {
  const out: string[] = [];
  for (const d of goVersionDirs(home)) {
    const names = process.platform === "win32" ? ["go.exe", "go"] : ["go"];
    for (const name of names) {
      const cand = path.join(d, "bin", name);
      if (fs.existsSync(cand)) {
        out.push(cand);
        break;
      }
    }
  }
  out.push("go");
  return out;
}

export interface GoStatus {
  installed: boolean;
  path: string | null;
  version: string | null;
}

interface StatusCache {
  at: number;
  value: GoStatus;
}
let statusCache: StatusCache | null = null;

export function invalidateGoCache(): void {
  statusCache = null;
}

/** Parse manifest rilis resmi (?mode=json) → rilis stable terbaru + arsip
 *  untuk platform. Murni, diuji. Platform: "linux" | "darwin" | "windows";
 *  arch: "amd64" | "arm64". */
export function parseGoReleases(
  json: string,
  platform: NodeJS.Platform,
  arch: string,
): { version: string; url: string } {
  const j = JSON.parse(json) as {
    version?: string;
    stable?: boolean;
    files?: { filename?: string; os?: string; arch?: string; kind?: string }[];
  }[];
  if (!Array.isArray(j) || j.length === 0) throw new Error("go releases: empty");
  const osName = platform === "win32" ? "windows" : platform === "darwin" ? "darwin" : "linux";
  const rel = j[0]!;
  if (!rel.version) throw new Error("go releases: no version");
  const file = (rel.files ?? []).find((f) => f.os === osName && f.arch === arch && f.kind === "archive");
  if (!file?.filename) throw new Error(`go releases: no archive for ${osName}-${arch}`);
  return { version: rel.version, url: DL_URL + file.filename };
}

function runGo(bin: string, args: string[], timeoutMs = 60_000): Promise<{ code: number | null; out: string }> {
  const { cmd, pre } = cmdOf(bin);
  return new Promise((resolve) => {
    execFile(cmd, [...pre, ...args], { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, so, se) => {
      const out = `${so ?? ""}${se ?? ""}`.trim();
      const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
      resolve({ code, out: err && code !== 0 ? `${out}\n[exec] ${err.message}`.trim() : out });
    });
  });
}

/** Diagnostik kegagalan `go version` terakhir — dipakai pesan error (pola D156). */
let lastStatusDiag: string | null = null;

export function goLastDiag(): string | null {
  return lastStatusDiag;
}

/** Status go: kandidat pertama yang `version`-nya jalan. */
export async function goStatus(): Promise<GoStatus> {
  if (statusCache && Date.now() - statusCache.at < STATUS_CACHE_MS) return statusCache.value;
  const value: GoStatus = { installed: false, path: null, version: null };
  for (const c of goCandidates()) {
    const r = await runGo(c, ["version"], 30_000);
    if (r.code === 0) {
      value.installed = true;
      value.path = c === "go" ? null : c;
      const tok = r.out.split(/\s+/)[2] ?? ""; // "go version go1.24.5 linux/amd64"
      value.version = tok.replace(/^go/, "") || null;
      lastStatusDiag = null;
      break;
    }
    lastStatusDiag = `${c} version exit ${r.code}: ${r.out.slice(-300)}`;
  }
  statusCache = { at: Date.now(), value };
  return value;
}

export interface GoInstallDeps {
  /** Baca manifest rilis (default: fetch ?mode=json). Dipakai test. */
  fetchReleases?: () => Promise<string>;
  /** Download arsip → file di disk (default: fetch + stream). Dipakai test. */
  fetchArchive?: (url: string, destFile: string) => Promise<void>;
  /** Ekstrak arsip → harus menghasilkan <cwd>/go/ (default: tar -xzf). Dipakai test. */
  extract?: (file: string, cwd: string) => Promise<void>;
  /** Verifikasi pasca-install (default: goStatus). Dipakai test. */
  verify?: () => Promise<boolean>;
  /** Sudah-terpasang → skip download (default: bin managed terbaru jalan). Dipakai test. */
  alreadyInstalled?: () => Promise<boolean>;
}

/** Install Go linux via arsip resmi (root-free, ~70 MB). Dipisah agar bisa
 *  dites dengan deps ter-inject tanpa network. */
export async function installGoLinux(deps: GoInstallDeps = {}): Promise<string> {
  const fetchReleases =
    deps.fetchReleases ??
    (async () => {
      const res = await fetch(`${DL_URL}?mode=json`, { redirect: "follow" });
      if (!res.ok) throw new Error(`go releases failed: ${res.status}`);
      return res.text();
    });
  const fetchArchive =
    deps.fetchArchive ??
    (async (url: string, destFile: string) => {
      const res = await fetch(url, { redirect: "follow" });
      if (!res.ok || !res.body) throw new Error(`download failed: ${res.status} ${url}`);
      const { Readable } = await import("node:stream");
      const { pipeline } = await import("node:stream/promises");
      await pipeline(Readable.fromWeb(res.body as import("node:stream/web").ReadableStream), fs.createWriteStream(destFile));
    });
  const extract =
    deps.extract ??
    (async (file: string, cwd: string) => {
      // GNU tar: -z = gzip; nama relatif + cwd (trap D150 "C:" = remote host);
      // --no-same-owner (pola D156): uid file = uid extractor.
      await new Promise<void>((resolve, reject) => {
        execFile("tar", ["-xzf", file, "--no-same-owner"], { timeout: 10 * 60_000, windowsHide: true, cwd }, (err) => {
          if (err) reject(new Error(`tar failed: ${err.message}`));
          else resolve();
        });
      });
    });
  const verify = deps.verify ?? (async () => (await goStatus()).installed);
  const alreadyInstalled =
    deps.alreadyInstalled ??
    (async () => {
      // Khusus bin managed: kalau `version` jalan, "Set Up" ulang tidak perlu
      // download lagi. Go lokal developer di PATH tidak boleh membuat server
      // skip install.
      const dirs = goVersionDirs();
      if (dirs.length === 0) return false;
      const names = process.platform === "win32" ? ["go.exe", "go"] : ["go"];
      const bin = names.map((n) => path.join(dirs[0]!, "bin", n)).find((p) => fs.existsSync(p));
      if (!bin) return false;
      return (await runGo(bin, ["version"], 30_000)).code === 0;
    });

  if (await alreadyInstalled()) return `Go already installed at ${goManagedRoot()}`;

  const arch = process.arch === "arm64" ? "arm64" : "amd64";
  const { version, url } = parseGoReleases(await fetchReleases(), process.platform, arch);

  const tmp = path.join(goHome(), ".yuika", "tmp");
  const staging = path.join(tmp, "go-extract");
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  const file = path.join(staging, "go-archive.tar.gz");
  await fetchArchive(url, file);
  if (!fs.existsSync(file)) throw new Error("go archive missing after download");
  await extract("go-archive.tar.gz", staging);
  const inner = path.join(staging, "go");
  if (!fs.existsSync(inner)) throw new Error("go archive layout unexpected (no go/ folder)");
  const dest = path.join(goManagedRoot(), version);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.rmSync(dest, { recursive: true, force: true });
  fs.renameSync(inner, dest);
  for (const name of process.platform === "win32" ? ["go.exe", "gofmt.exe"] : ["go", "gofmt"]) {
    const bin = path.join(dest, "bin", name);
    if (fs.existsSync(bin)) {
      try {
        fs.chmodSync(bin, 0o755);
      } catch {
        /* best effort */
      }
    }
  }
  fs.rmSync(staging, { recursive: true, force: true });
  invalidateGoCache();
  if (!(await verify())) {
    const diag = goLastDiag() ?? "no output captured";
    throw new Error(`go installed but not detected — run setup again (${diag})`);
  }
  return `Go ${version} ready at ${dest}`;
}

// ── Job setup (pola FlutterSetupJob D154) ────────────────────────────────

export interface GoSetupStep {
  id: "go" | "verify";
  label: string;
  status: "pending" | "running" | "ok" | "fail";
  detail?: string;
}

export interface GoSetupJob {
  running: boolean;
  startedAt: number;
  finishedAt: number | null;
  steps: GoSetupStep[];
  logTail: string;
  error: string | null;
}

export type GoSetupDeps = GoInstallDeps;

let job: GoSetupJob | null = null;

export function getGoSetup(): GoSetupJob | null {
  return job;
}

const STEP_LABELS: Record<GoSetupStep["id"], string> = {
  go: "Go toolchain (archive, ~70 MB)",
  verify: "Verify: go version",
};

export function startGoSetup(deps: GoSetupDeps = {}): { ok: boolean; already?: boolean } {
  if (job?.running) return { ok: false, already: true };
  job = {
    running: true,
    startedAt: Date.now(),
    finishedAt: null,
    steps: (Object.keys(STEP_LABELS) as GoSetupStep["id"][]).map((id) => ({ id, label: STEP_LABELS[id], status: "pending" })),
    logTail: "",
    error: null,
  };
  void runGoJob(deps);
  return { ok: true };
}

function step(id: GoSetupStep["id"]): GoSetupStep | undefined {
  return job?.steps.find((s) => s.id === id);
}

function setLog(tail: string): void {
  if (!job) return;
  job.logTail = tail.split(/\r?\n/).filter(Boolean).slice(-12).join("\n");
}

async function runGoJob(deps: GoSetupDeps): Promise<void> {
  try {
    step("go")!.status = "running";
    setLog("downloading Go toolchain (~70 MB)…");
    const out = await installGoLinux(deps);
    step("go")!.status = "ok";
    step("go")!.detail = out.slice(0, 120);

    step("verify")!.status = "running";
    setLog("go version…");
    // deps.verify default = goStatus — hermetic di test (pola runVerify D154).
    const runVerify = deps.verify ?? (async () => (await goStatus()).installed);
    if (!(await runVerify())) throw new Error(`go verify failed — run setup again (${goLastDiag() ?? "no output captured"})`);
    step("verify")!.status = "ok";
    const st = await goStatus();
    step("verify")!.detail = st.installed && st.version ? `go ${st.version}` : "go ready";
    setLog("go setup done");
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

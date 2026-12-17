// @yuika/core, GitHub CLI (gh) support (D148): release build via GitHub
// Actions (skill github-actions-build) butuh gh. Modul: (1) deteksi gh di
// PATH + path absolut winget/brew, (2) status auth (`gh auth status`),
// (3) one-click install (win: winget, mac: brew; linux: instruksi manual
// - apt butuh sudo). Fallback absolut membuat card "Install" langsung
// terpakai tanpa restart dev server.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mergeMcpConfig, readMcpConfig, readUserConfig } from "./install.js";

const CACHE_TTL_MS = 30_000;
interface GhCache {
  at: number;
  installed: boolean;
  path: string | null;
  version: string | null;
  /** null = tidak bisa dicek (gh tidak ada); true/false = hasil auth status. */
  authenticated: boolean | null;
}
let cache: GhCache | null = null;

/** Home untuk state gh — override test YUI_GH_HOME; default os.homedir(). */
function ghHome(): string {
  return process.env.YUI_GH_HOME ?? os.homedir();
}

/** Kandidat path absolut gh per-OS (winget → Program Files; brew) +
 *  managed D150: tarball self-hosted di ~/.yuika/gh/<versi>/bin (root-free). */
export function ghCandidates(home: string = ghHome()): string[] {
  const out: string[] = [];
  const managed = path.join(home, ".yuika", "gh");
  if (fs.existsSync(managed)) {
    for (const d of fs.readdirSync(managed)) {
      // gh.exe (win) + gh (unix — tarball linux, juga di windows untuk test).
      for (const name of process.platform === "win32" ? ["gh.exe", "gh"] : ["gh"]) {
        const cand = path.join(managed, d, "bin", name);
        if (fs.existsSync(cand) && !out.includes(cand)) out.push(cand);
      }
    }
  }
  if (process.platform === "win32") {
    const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
    const localAppData = process.env.LOCALAPPDATA;
    out.push(path.join(programFiles, "GitHub CLI", "gh.exe"));
    if (localAppData) out.push(path.join(localAppData, "Programs", "GitHub CLI", "gh.exe"));
    return out;
  }
  out.push("/opt/homebrew/bin/gh", "/usr/local/bin/gh", "/usr/bin/gh");
  return out;
}

/** Override utk test/CI (fixture .mjs di-spawn via node). */
function ghPathForRun(): string {
  if (process.env.YUI_GH) return process.env.YUI_GH;
  return "gh";
}

function isNodeScript(p: string): boolean {
  if (/\.(mjs|cjs|js|mts|cts)$/.test(p)) return true;
  // Script shebang (fixture test di-copy tanpa ekstensi) → jalankan via node.
  try {
    const fd = fs.openSync(p, "r");
    try {
      const b = Buffer.alloc(2);
      return fs.readSync(fd, b, 0, 2, 0) === 2 && b.toString("utf8") === "#!";
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

function runGh(bin: string, args: string[], timeoutMs = 10_000, input?: string): Promise<{ code: number | null; out: string }> {
  const { cmd, pre } = isNodeScript(bin)
    ? { cmd: process.execPath, pre: [bin] }
    : { cmd: bin, pre: [] as string[] };
  return new Promise((resolve) => {
    const child = execFile(
      cmd,
      [...pre, ...args],
      { timeout: timeoutMs, windowsHide: true },
      (err, stdout, stderr) => {
        resolve({
          code: err && typeof (err as { code?: number }).code === "number" ? (err as { code: number }).code : err ? 1 : 0,
          out: `${stdout ?? ""}${stderr ?? ""}`.trim(),
        });
      },
    );
    if (input !== undefined && child.stdin) {
      child.stdin.write(input);
      child.stdin.end();
    }
  });
}

async function probe(bin: string): Promise<{ version: string | null; authenticated: boolean | null } | null> {
  // biner palsu env override: probe pakai bin itu; PATH "gh": coba run + kandidat absolut.
  const v = await runGh(bin, ["--version"]);
  if (v.code !== 0) return null;
  const version = v.out.split("\n")[0]?.trim() ?? null;
  // exit 0 = terautentikasi; exit 1 = belum login (gh menulis ke stderr).
  const a = await runGh(bin, ["auth", "status"], 15_000);
  return { version, authenticated: a.code === 0 };
}

/** Status gh: installed/version/authenticated. Cache 30 dtk. */
export async function ghStatus(): Promise<{
  installed: boolean;
  path: string | null;
  version: string | null;
  authenticated: boolean | null;
}> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache;
  let value: GhCache;
  if (process.env.YUI_GH) {
    const r = await probe(process.env.YUI_GH);
    value = { at: Date.now(), installed: Boolean(r), path: r ? process.env.YUI_GH : null, version: r?.version ?? null, authenticated: r?.authenticated ?? null };
  } else {
    const fromPath = await probe("gh");
    if (fromPath) {
      value = { at: Date.now(), installed: true, path: "gh", version: fromPath.version, authenticated: fromPath.authenticated };
    } else {
      // winget/brew install di luar PATH proses dev server → fallback absolut
      let hit: { version: string | null; authenticated: boolean | null } | null = null;
      let hitPath: string | null = null;
      for (const p of ghCandidates()) {
        if (!fs.existsSync(p)) continue;
        const r = await probe(p);
        if (r) {
          hit = r;
          hitPath = p;
          break;
        }
      }
      value = { at: Date.now(), installed: Boolean(hit), path: hitPath, version: hit?.version ?? null, authenticated: hit?.authenticated ?? null };
    }
  }
  cache = value;
  return value;
}

export function invalidateGhCache() {
  cache = null;
}

/**
 * Install gh. Windows: `winget install GitHub.cli` silent; macOS: brew install
 * gh; Linux: download tarball resmi ke ~/.yuika/gh — root-free, jalan di
 * desktop lokal maupun self-hosted container (repo CI loop ada di workspace
 * server, login via sync PAT MCP — tanpa gh auth login interaktif).
 */
export interface GhInstallDeps {
  /** Resolve tag rilis terbaru (default: GitHub API). Dipakai test. */
  latestTag?: () => Promise<string>;
  /** Download tarball (default: fetch). Dipakai test. */
  fetchTarball?: (url: string) => Promise<Buffer>;
}

async function runPlain(cmd: string, args: string[], timeoutMs: number, cwd?: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true, cwd }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

/** Install gh linux via tarball resmi (root-free, ~20 MB). Dipakai installGh
 *  di linux — dipisah agar bisa dites dengan deps ter-inject tanpa network. */
export async function installGhLinux(deps: GhInstallDeps = {}): Promise<{ ok: boolean; reason?: "not-detected"; log: string }> {
  const latestTag =
    deps.latestTag ??
    (async () => {
      const res = await fetch("https://api.github.com/repos/cli/cli/releases/latest", {
        headers: { "user-agent": "yuika" },
        redirect: "follow",
      });
      if (!res.ok) throw new Error(`gh release api failed: ${res.status}`);
      const j = (await res.json()) as { tag_name?: string };
      if (!j.tag_name) throw new Error("gh release api: no tag_name");
      return j.tag_name;
    });
  const fetchTarball =
    deps.fetchTarball ??
    (async (url: string) => {
      const res = await fetch(url, { headers: { "user-agent": "yuika" }, redirect: "follow" });
      if (!res.ok) throw new Error(`download failed: ${res.status} ${url}`);
      return Buffer.from(await res.arrayBuffer());
    });

  const tag = (await latestTag()).replace(/^v/, "");
  const arch = process.arch === "arm64" ? "arm64" : "amd64";
  const url = `https://github.com/cli/cli/releases/download/v${tag}/gh_${tag}_linux_${arch}.tar.gz`;
  const buf = await fetchTarball(url);

  const tmp = path.join(ghHome(), ".yuika", "tmp");
  fs.mkdirSync(tmp, { recursive: true });
  const tgz = path.join(tmp, "gh-linux.tar.gz");
  fs.writeFileSync(tgz, buf);
  const dest = path.join(ghHome(), ".yuika", "gh");
  fs.mkdirSync(dest, { recursive: true });
  // GNU tar di windows membaca "C:" sebagai remote host — ekstrak pakai nama
  // relatif dengan cwd tmp, lalu pindahkan folder hasil ekstrak ke dest.
  await runPlain("tar", ["-xf", "gh-linux.tar.gz"], 5 * 60_000, tmp);
  fs.rmSync(tgz, { force: true });
  const dirName = `gh_${tag}_linux_${arch}`;
  const extracted = path.join(tmp, dirName);
  if (!fs.existsSync(extracted)) {
    return { ok: false, reason: "not-detected", log: `archive layout unexpected (no ${dirName}/ folder)` };
  }
  fs.rmSync(path.join(dest, dirName), { recursive: true, force: true });
  fs.renameSync(extracted, path.join(dest, dirName));
  // Biner managed: pastikan executable (ekstraksi fs bisa menurunkan mode).
  const managed = path.join(dest, dirName, "bin", "gh");
  if (fs.existsSync(managed)) {
    try {
      fs.chmodSync(managed, 0o755);
    } catch {
      /* best effort */
    }
  }
  invalidateGhCache();
  const st = await ghStatus();
  if (st.installed) return { ok: true, log: `gh ${tag} installed at ${st.path}` };
  return { ok: false, reason: "not-detected", log: `tarball extracted to ${dest} but gh was not detected` };
}
export async function installGh(): Promise<{ ok: boolean; reason?: "not-detected"; log: string }> {
  const isWin = process.platform === "win32";
  // Linux (desktop lokal ATAU self-hosted container): tarball root-free ke
  // ~/.yuika/gh — konsep tapflow (D150): setup self-hosted memasang sendiri,
  // bukan minta user sudo apt-get.
  if (!isWin && process.platform !== "darwin") {
    return await installGhLinux();
  }
  const { cmd, args } = isWin
    ? {
        cmd: "winget",
        args: ["install", "--id", "GitHub.cli", "-e", "--silent", "--accept-source-agreements", "--accept-package-agreements", "--disable-interactivity"],
      }
    : { cmd: "brew", args: ["install", "gh"] };
  const out = await new Promise<string>((resolve) => {
    execFile(cmd, args, { timeout: 300_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve(`${stdout ?? ""}${stderr ?? ""}`.trim());
    });
  });
  invalidateGhCache();
  const st = await ghStatus();
  if (st.installed) return { ok: true, log: out.split(/\r?\n/).slice(-6).join("\n") };
  return {
    ok: false,
    reason: "not-detected",
    log: [
      out.split(/\r?\n/).slice(-6).join("\n"),
      isWin
        ? "winget finished but gh was not detected; check the log above, then restart the dev server"
        : process.platform === "darwin"
          ? "brew finished but gh was not detected; check the log above"
          : "linux: install manually (sudo apt install gh) and restart the dev server",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

/**
 * Cari token PAT GitHub dari deklarasi MCP yang efektif (base mcp.json ∪
 * overlay user mcp.user.json). Server GitHub katalog: name "github" atau
 * command mengandung server-github. Return token atau null (JANGAN pernah
 * menampilkan token ini ke UI — hanya untuk login gh).
 */
export function findGithubMcpToken(mcpConfigPath: string | null, workspacePath: string): string | null {
  const base = mcpConfigPath && fs.existsSync(mcpConfigPath) ? readMcpConfig(mcpConfigPath) : null;
  const merged = mergeMcpConfig(base, readUserConfig(workspacePath));
  for (const [name, srv] of Object.entries(merged.mcpServers)) {
    const isGithub =
      name === "github" ||
      (srv.command ?? "").includes("server-github") ||
      (srv.args ?? []).some((a) => String(a).includes("server-github"));
    if (!isGithub) continue;
    const tok = srv.env?.GITHUB_PERSONAL_ACCESS_TOKEN;
    if (tok && tok.trim()) return tok.trim();
  }
  return null;
}

/** Biner gh yang bisa dijalankan (env override → PATH → kandidat absolut). */
async function ghBin(): Promise<string | null> {
  if (process.env.YUI_GH) return process.env.YUI_GH;
  const fromPath = await probe("gh");
  if (fromPath) return "gh";
  for (const p of ghCandidates()) {
    if (!fs.existsSync(p)) continue;
    const r = await probe(p);
    if (r) return p;
  }
  return null;
}

/**
 * Login gh dengan token (stdin `gh auth login --with-token`) — dipakai untuk
 * sinkronisasi PAT server MCP GitHub → gh CLI, jadi gh langsung terpakai
 * tanpa `gh auth login` interaktif.
 */
export async function ghLoginWithToken(token: string): Promise<{ ok: boolean; log: string }> {
  const bin = await ghBin();
  if (!bin) return { ok: false, log: "gh is not installed" };
  const r = await runGh(bin, ["auth", "login", "--with-token"], 20_000, `${token}\n`);
  invalidateGhCache();
  const st = await ghStatus();
  return {
    ok: r.code === 0 && st.authenticated === true,
    log: r.out.split(/\r?\n/).slice(-4).join("\n"),
  };
}

/**
 * Sinkronisasi penuh: bila server MCP GitHub ter-deklarasi (token ada) DAN gh
 * ter-install, login gh pakai token itu. Idempoten — dipanggil setelah install
 * gh (loop "langsung terpakai") atau manual dari card.
 */
export async function syncGhFromMcp(
  mcpConfigPath: string | null,
  workspacePath: string,
): Promise<{ ok: boolean; reason: "synced" | "no-token" | "gh-not-installed" | "login-failed"; log: string }> {
  const st = await ghStatus();
  if (!st.installed) return { ok: false, reason: "gh-not-installed", log: "" };
  const token = findGithubMcpToken(mcpConfigPath, workspacePath);
  if (!token) return { ok: false, reason: "no-token", log: "" };
  if (st.authenticated === true) return { ok: true, reason: "synced", log: "already signed in" };
  const r = await ghLoginWithToken(token);
  return { ok: r.ok, reason: r.ok ? "synced" : "login-failed", log: r.log };
}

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

/** Kandidat path absolut gh per-OS (winget → Program Files; brew). */
export function ghCandidates(): string[] {
  if (process.platform === "win32") {
    const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
    const localAppData = process.env.LOCALAPPDATA;
    return [
      path.join(programFiles, "GitHub CLI", "gh.exe"),
      localAppData ? path.join(localAppData, "Programs", "GitHub CLI", "gh.exe") : "",
    ].filter(Boolean);
  }
  return ["/opt/homebrew/bin/gh", "/usr/local/bin/gh", "/usr/bin/gh"];
}

/** Override utk test/CI (fixture .mjs di-spawn via node). */
function ghPathForRun(): string {
  if (process.env.YUI_GH) return process.env.YUI_GH;
  return "gh";
}

function isNodeScript(p: string): boolean {
  return /\.(mjs|cjs|js|mts|cts)$/.test(p);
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
 * gh; Linux: instruksi manual (apt membutuhkan sudo, tidak dijalankan diam-diam).
 */
export async function installGh(): Promise<{ ok: boolean; reason?: "manual-hosted" | "not-detected"; log: string }> {
  const isWin = process.platform === "win32";
  // Linux (server/container): gh menggerakkan loop build Actions yang jalan
  // di MESIN USER (tempat repo + Studio lokal), bukan di web host — install
  // di container tidak berguna dan ephemeral. Beri langkah manual, jangan spawn.
  if (!isWin && process.platform !== "darwin") {
    return {
      ok: false,
      reason: "manual-hosted",
      log: [
        "This host runs Linux; automatic install (winget/brew) is for Windows and macOS machines.",
        "The Actions build loop runs on YOUR machine, not on a hosted web server — install gh there:",
        "  Windows: winget install GitHub.cli",
        "  macOS:   brew install gh",
        "  Linux:   sudo apt install gh (add the GitHub apt repo first — cli.github.com)",
      ].join("\n"),
    };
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

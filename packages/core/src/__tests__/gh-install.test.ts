// D148: unit test deteksi GitHub CLI (gh) — env override fake, cache, auth seam.
import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// P1-QUA-3: test spawn proses `gh` fake — di mesin terbebani spawn bisa
// melewati default 5 dtk; timeout file dinaikkan (tidak memperlambat run
// sehat — timeout hanya batas atas).
vi.setConfig({ testTimeout: 30_000 });

const FAKE_GH = path.resolve(__dirname, "fixtures", "fake-gh.mjs");

async function fresh() {
  vi.resetModules();
  return await import("../mcp/gh.js");
}

describe("gh CLI detection (D148)", () => {
  beforeEach(() => {
    process.env.YUI_GH = FAKE_GH;
    process.env.FAKE_GH_AUTH = "ok";
  });

  it("installed + terautentikasi (fake gh menjawab --version & auth ok)", async () => {
    const m = await fresh();
    const st = await m.ghStatus();
    expect(st.installed).toBe(true);
    expect(st.version).toBe("gh version 2.0.0-test (fake)");
    expect(st.authenticated).toBe(true);
    expect(st.path).toBe(FAKE_GH);
  });

  it("belum login: auth status exit 1 → authenticated false", async () => {
    const m = await fresh();
    process.env.FAKE_GH_AUTH = "no";
    m.invalidateGhCache();
    const st = await m.ghStatus();
    expect(st.installed).toBe(true);
    expect(st.authenticated).toBe(false);
    process.env.FAKE_GH_AUTH = "ok";
  });

  it("cache 30 dtk: hasil kedua tanpa spawn ulang; invalidate memaksa probe baru", async () => {
    const m = await fresh();
    const a = await m.ghStatus();
    const b = await m.ghStatus();
    expect(b).toBe(a); // objek cache yang sama (tanpa spawn baru)
    process.env.FAKE_GH_AUTH = "no";
    m.invalidateGhCache();
    const c = await m.ghStatus();
    expect(c.authenticated).toBe(false);
    process.env.FAKE_GH_AUTH = "ok";
  });

  it("gh tidak ada (env override path kosong) → installed false, tidak throw", async () => {
    const m = await fresh();
    process.env.YUI_GH = path.join(__dirname, "fixtures", "tidak-ada-gh.bin");
    m.invalidateGhCache();
    const st = await m.ghStatus();
    expect(st.installed).toBe(false);
    expect(st.authenticated).toBeNull();
    process.env.YUI_GH = FAKE_GH;
  });

  it("kandidat absolut per-OS tidak kosong", async () => {
    const m = await fresh();
    expect(m.ghCandidates().length).toBeGreaterThan(0);
  });

  it("ghLoginWithToken: login stdin → status berubah jadi terautentikasi (state file)", async () => {
    const m = await fresh();
    delete process.env.FAKE_GH_AUTH; // auth status pakai file state
    const state = path.join(os.tmpdir(), `fake-gh-state-${Date.now()}.json`);
    process.env.FAKE_GH_STATE = state;
    m.invalidateGhCache();
    const before = await m.ghStatus();
    expect(before.authenticated).toBe(false);
    const r = await m.ghLoginWithToken("ghp_token_sync_test");
    expect(r.ok).toBe(true);
    // token tersimpan via stdin fake (bukan argumen — tidak bocor ke ps)
    expect(fs.readFileSync(state, "utf8")).toBe("ghp_token_sync_test");
    const after = await m.ghStatus();
    expect(after.authenticated).toBe(true);
    fs.rmSync(state, { force: true });
    delete process.env.FAKE_GH_STATE;
  });

  it("findGithubMcpToken: overlay user mcp.user.json server github → token; tanpa server → null", async () => {
    const m = await fresh();
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), "gh-mcp-"));
    fs.writeFileSync(
      path.join(ws, "mcp.user.json"),
      JSON.stringify({ mcpServers: { github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"], env: { GITHUB_PERSONAL_ACCESS_TOKEN: "ghp_mcp_test" } } } }),
    );
    expect(m.findGithubMcpToken(null, ws)).toBe("ghp_mcp_test");
    expect(m.findGithubMcpToken("tidak-ada.json", ws)).toBe("ghp_mcp_test");
    const kosong = fs.mkdtempSync(path.join(os.tmpdir(), "gh-mcp-2-"));
    expect(m.findGithubMcpToken(null, kosong)).toBeNull();
  });

  it("syncGhFromMcp: gh ter-install + token ada + belum login → synced", async () => {
    const m = await fresh();
    delete process.env.FAKE_GH_AUTH;
    const state = path.join(os.tmpdir(), `fake-gh-state-${Date.now()}.json`);
    process.env.FAKE_GH_STATE = state;
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), "gh-sync-"));
    fs.writeFileSync(
      path.join(ws, "mcp.user.json"),
      JSON.stringify({ mcpServers: { github: { command: "npx", env: { GITHUB_PERSONAL_ACCESS_TOKEN: "ghp_sync" } } } }),
    );
    m.invalidateGhCache();
    const r = await m.syncGhFromMcp(null, ws);
    expect(r.ok).toBe(true);
    expect(r.reason).toBe("synced");
    fs.rmSync(state, { force: true });
    delete process.env.FAKE_GH_STATE;
  });

  it("syncGhFromMcp: tanpa token → reason no-token; gh tidak ada → gh-not-installed", async () => {
    const m = await fresh();
    const kosong = fs.mkdtempSync(path.join(os.tmpdir(), "gh-sync-2-"));
    let r = await m.syncGhFromMcp(null, kosong);
    expect(r.reason).toBe("no-token");
    process.env.YUI_GH = path.join(__dirname, "fixtures", "tidak-ada-gh.bin");
    m.invalidateGhCache();
    r = await m.syncGhFromMcp(null, kosong);
    expect(r.reason).toBe("gh-not-installed");
    process.env.YUI_GH = FAKE_GH;
  });
});

// D150: install gh linux via tarball root-free (self-hosted container).
describe("gh install linux tarball (D150)", () => {
  it("installGhLinux: deps injected → ekstrak, kandidat managed terdeteksi ghStatus", async () => {
    const { execFileSync } = await import("node:child_process");
    const m = await fresh();
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), "gh-tgz-"));
    // Bungkus biner palsu sebagai tarball gh_<tag>_linux_amd64/bin/gh — layout
    // resmi rilis GitHub, supaya jalur ekstrak-chmod-detect nyata.
    const pkgDir = path.join(staging, "gh_2.0.0_linux_amd64");
    fs.mkdirSync(path.join(pkgDir, "bin"), { recursive: true });
    fs.copyFileSync(FAKE_GH, path.join(pkgDir, "bin", "gh"));
    const tgz = path.join(staging, "gh.tgz");
    // GNU tar windows: "C:" di path absolut dianggap remote host → relative + cwd.
    execFileSync("tar", ["-czf", "gh.tgz", "gh_2.0.0_linux_amd64"], { cwd: staging });
    const buf = fs.readFileSync(tgz);

    // Home state gh → temp via env override (namespace node:os beku).
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "gh-d150-"));
    const prevGhHome = process.env.YUI_GH_HOME;
    process.env.YUI_GH_HOME = home;
    try {
      process.env.YUI_GH = path.join(home, ".yuika", "gh", "gh_2.0.0_linux_amd64", "bin", "gh");
      process.env.FAKE_GH_AUTH = "ok";
      m.invalidateGhCache();
      const before = await m.ghStatus();
      expect(before.installed).toBe(false);
      const r = await m.installGhLinux({
        latestTag: async () => "v2.0.0",
        fetchTarball: async () => buf,
      });
      expect(r.ok).toBe(true);
      const st = await m.ghStatus();
      expect(st.installed).toBe(true);
      expect(st.path).toContain(path.join(".yuika", "gh"));
      expect(m.ghCandidates(home).some((p) => p.includes("gh_2.0.0_linux_amd64"))).toBe(true);
    } finally {
      process.env.YUI_GH_HOME = prevGhHome;
      process.env.YUI_GH = FAKE_GH;
      m.invalidateGhCache();
      fs.rmSync(home, { recursive: true, force: true });
      fs.rmSync(staging, { recursive: true, force: true });
    }
  });

  it("installGhLinux: fetch gagal → throw (diteruskan API jadi 500 + log)", async () => {
    const m = await fresh();
    await expect(
      m.installGhLinux({
        latestTag: async () => "v2.0.0",
        fetchTarball: async () => {
          throw new Error("download failed: 403");
        },
      }),
    ).rejects.toThrow(/download failed/);
  });
});

// (P2-SCR), Live Screen: lease fence (rokazo), CDP parse, manager
// dengan browser ASLI (skipIf tak ada executable, mesin dev Edge terbukti
// via probe SCR-0), tools browser_* end-to-end, takeover pending, dan guard
// eksklusi .yuika dari Files (SCR-3).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// P1-QUA-3: vi.waitFor default 1s timpang saat suite penuh berjalan paralel
// (beban mesin tinggi → 8 test flake). Helper: 5s + polling rapat.
const waitFor = (fn: () => void | Promise<void>, opts?: { timeout: number; interval?: number }) =>
  vi.waitFor(fn, opts ?? { timeout: 5_000, interval: 25 });
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { WebSocketServer } from "ws";

// : Chrome DevTools menolak Host non-IP (HTTP 500, Chrome 66+). Test
// resolver butuh hostname yang resolve ke loopback; mock lookup file-wide
// (hanya resolver CDP yang memanggilnya — host literal tidak kena).
vi.mock("node:dns/promises", async (importOriginal) => {
  const orig = await importOriginal<typeof import("node:dns/promises")>();
  return {
    ...orig,
    lookup: (async () => ({ address: "127.0.0.1", family: 4 })) as unknown as typeof orig.lookup,
  };
});

import {
  screenLeaseId, parseScreenLeaseId, canTakeScreenLease, canReleaseScreenLease,
} from "../screen/lease.js";
import { parseDevToolsUrl, resolveCdpEndpoint } from "../screen/cdp.js";
import { detectBrowserExec } from "../screen/manager.js";
import {
  ensureScreen, stopScreen, screenKey, takeLease, yieldLease, leaseOwner,
  subscribeScreen, screenNavigate, screenSnapshot, screenClick, screenType,
  openTakeoverRequest, resolveTakeover, listPendingTakeovers, closeAllScreens,
  getScreenState,
} from "../screen/manager.js";
import { registry, resetRegistryForTests, type ToolContext } from "../registry.js";
import { registerScreenTools } from "../tools/screen-tools.js";
import { buildFileTree } from "../project/files.js";
import { VaultManager, getVault, setVaultForTests } from "../vault/manager.js";
import { VaultStore } from "../vault/store.js";
import { loadVaultMasterKey } from "../vault/store.js";
import { openLoginRequest, resolveLogin, listPendingLogins, screenEvalJson } from "../screen/manager.js";

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-screen-"));
  resetRegistryForTests();
  registerScreenTools({ dataDir: dir });
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await closeAllScreens();
});

const PROJECT = "p_scr_test";
const PERSONA = "yui-tester";

function ctx(): ToolContext {
  return {
    sessionId: "s_scr",
    turnId: "t_scr",
    workspacePath: dir,
    personaId: PERSONA,
    projectId: PROJECT,
    emit: () => undefined,
    requestApproval: async () => true,
  };
}

/** Halaman data: URL deterministik (tanpa network), di-encode karena
 *  data: URL tak boleh memuat spasi mentah. */
const PAGE_HTML = `<title>SCR test</title><input id=q placeholder=Type here><button onclick="this.textContent='clicked-' + document.getElementById('q').value">go</button><a href="#" id=l1>link one</a><p>hello screen</p>`;
const PAGE = `data:text/html,${encodeURIComponent(PAGE_HTML)}`;

// ── lease fence (rokazo port) ────────────────────────────────────────────────

describe("SCR lease fence", () => {
  it("take: kosong / sama / fence lebih tinggi boleh; fence lebih rendah ditolak", () => {
    expect(canTakeScreenLease(undefined, "user:1")).toBe(true);
    expect(canTakeScreenLease("user:1", "user:1")).toBe(true);
    expect(canTakeScreenLease("user:1", "yui-scholar:2")).toBe(true);
    expect(canTakeScreenLease("yui-scholar:2", "user:1")).toBe(false);
    expect(canTakeScreenLease("user:5", undefined)).toBe(false);
  });

  it("release: hanya owner sendiri dengan fence tak mundur", () => {
    expect(canReleaseScreenLease("user:2", "user:2")).toBe(true);
    expect(canReleaseScreenLease("user:2", "user:3")).toBe(true);
    expect(canReleaseScreenLease("user:2", "yui-scholar:9")).toBe(false);
    expect(canReleaseScreenLease("user:3", "user:2")).toBe(false);
    expect(canReleaseScreenLease(undefined, "user:1")).toBe(true);
  });

  it("parse: id tanpa fence → 0; garbage fence → 0", () => {
    expect(parseScreenLeaseId("user:12")).toEqual({ ownerId: "user", fence: 12 });
    expect(parseScreenLeaseId("yui-scholar:3")).toEqual({ ownerId: "yui-scholar", fence: 3 });
    expect(parseScreenLeaseId("user")).toEqual({ ownerId: "user", fence: 0 });
    expect(parseScreenLeaseId("user:x")).toEqual({ ownerId: "user:x", fence: 0 }); // port rokazo: id utuh
    expect(screenLeaseId("user", 7)).toBe("user:7");
  });
});

// ── CDP util ─────────────────────────────────────────────────────────────────

describe("SCR cdp util", () => {
  it("parseDevToolsUrl dari baris stderr", () => {
    expect(parseDevToolsUrl('some log\r\nDevTools listening on ws://127.0.0.1:51777/devtools/browser/abc-def\nmore'))
      .toBe("ws://127.0.0.1:51777/devtools/browser/abc-def");
    expect(parseDevToolsUrl("nothing here")).toBeNull();
  });
});

// ── manager dengan browser asli (regression probe SCR-0) ────────────────────

const browserAvailable = (): boolean => detectBrowserExec() !== null;

describe.skipIf(!browserAvailable())("SCR manager (real browser)", () => {
  beforeEach(() => {
    vi.stubEnv("YUI_SCREEN_IDLE_MS", "0"); // jangan bunuh sesi saat test
    vi.stubEnv("YUI_SCREEN_FPS_ACTIVE", "10");
  });

  it("ensure → running + frame + navigate + snapshot + click + type", async () => {
    const st = await ensureScreen(dir, PROJECT, PERSONA);
    expect(st.status).toBe("running");
    expect(st.leaseOwner).toBeNull();

    // frame datang (subscribe SSE-like)
    const key = screenKey(PROJECT, PERSONA);
    let frameData: string | null = null;
    const sub = subscribeScreen(key, (f) => { frameData = f.data; }, () => undefined);
    expect(sub).not.toBeNull();
    await waitFor(() => expect(frameData).not.toBeNull(), { timeout: 25_000 });

    // navigate ke halaman test deterministik
    const nav = await screenNavigate(key, PERSONA, PAGE);
    expect(nav.title).toBe("SCR test");

    // snapshot: ada input + button + link + teks
    const snap = await screenSnapshot(key);
    expect(snap.title).toBe("SCR test");
    expect(snap.text).toContain("hello screen");
    const inputRef = snap.items.findIndex((i) => i.tag === "input");
    const btnRef = snap.items.findIndex((i) => i.tag === "button");
    expect(inputRef).toBeGreaterThanOrEqual(0);
    expect(btnRef).toBeGreaterThanOrEqual(0);

    // ketik ke input lalu klik tombol → tombol memantulkan nilai input
    await screenClick(key, PERSONA, snap.items[inputRef!]!.x, snap.items[inputRef!]!.y);
    await screenType(key, PERSONA, "kucing");
    await screenClick(key, PERSONA, snap.items[btnRef!]!.x, snap.items[btnRef!]!.y);
    await waitFor(async () => {
      const s2 = await screenSnapshot(key);
      expect(s2.items.find((i) => i.tag === "button")?.name).toContain("clicked-kucing");
    }, { timeout: 5_000 });

    sub!.unsubscribe();
  }, 30_000);

  it("lease: agent pegang → user input ditolak → user take → agent ditolak → yield → agent ok", async () => {
    const key = screenKey(PROJECT, PERSONA);
    await ensureScreen(dir, PROJECT, PERSONA);
    await screenNavigate(key, PERSONA, PAGE);

    expect(takeLease(key, PERSONA).ok).toBe(true);
    await expect(screenNavigate(key, "user", PAGE)).rejects.toThrow(/user control|under control/i);

    expect(takeLease(key, "user").ok).toBe(true); // fence lebih tinggi → user ambil
    await expect(screenNavigate(key, PERSONA, PAGE)).rejects.toThrow(/under user control/i);

    expect(yieldLease(key, "user")).toBe(true);
    await expect(screenNavigate(key, PERSONA, PAGE)).resolves.toMatchObject({ title: "SCR test" });
  }, 30_000);

  it("request_takeover tool: kartu event + resolve grant → lease pindah ke persona", async () => {
    const key = screenKey(PROJECT, PERSONA);
    vi.stubEnv("YUI_TAKEOVER_TIMEOUT_MS", "0"); // tanpa deadline utk test flow
    await ensureScreen(dir, PROJECT, PERSONA);
    takeLease(key, "user"); // user pegang

    const events: { type: string; requestId?: string }[] = [];
    const c: ToolContext = { ...ctx(), emit: (d) => events.push(d as { type: string }) };
    const p = registry.dispatch("request_takeover", { reason: "need to finish the form" }, c);
    await waitFor(() => expect(listPendingTakeovers(key).length).toBe(1));
    const req = listPendingTakeovers(key)[0]!;
    expect(events.at(-1)?.type).toBe("takeover.requested");

    expect(resolveTakeover(req.requestId, true)).toBe(true);
    const res = await p;
    expect(res.isError).toBeFalsy();
    expect((res.result as { status: string }).status).toBe("granted");
    expect(leaseOwner(key)).toBe(PERSONA);
    expect(events.some((e) => e.type === "takeover.resolved")).toBe(true);
  }, 30_000);

  it("deny → agent read-only hint; expired (deadline pendek) → takeover_expired", async () => {
    const key = screenKey(PROJECT, PERSONA);
    await ensureScreen(dir, PROJECT, PERSONA);
    takeLease(key, "user");

    // deny
    const p1 = registry.dispatch("request_takeover", { reason: "r1" }, ctx());
    await waitFor(() => expect(listPendingTakeovers(key).length).toBe(1));
    resolveTakeover(listPendingTakeovers(key)[0]!.requestId, false);
    const r1 = await p1;
    expect(r1.isError).toBe(true);
    expect((r1.result as { error: string }).error).toBe("takeover_denied");

    // expired
    vi.stubEnv("YUI_TAKEOVER_TIMEOUT_MS", "60");
    const p2 = registry.dispatch("request_takeover", { reason: "r2" }, ctx());
    const r2 = await p2;
    expect((r2.result as { error: string }).error).toBe("takeover_expired");
  }, 30_000);

  it("browser_open sesi BARU → emit screen.state (bubble chat); sesi lama → tidak", async () => {
    const events: { type: string }[] = [];
    const c: ToolContext = { ...ctx(), emit: (d) => events.push(d as { type: string }) };
    await registry.dispatch("browser_open", { url: PAGE }, c);
    expect(events.some((e) => e.type === "screen.state")).toBe(true);
    events.length = 0;
    await registry.dispatch("browser_open", { url: PAGE }, c);
    expect(events.filter((e) => e.type === "screen.state")).toHaveLength(0);
  }, 30_000);

  it("tool-idle auto-close: tanpa viewer & tanpa aktivitas → sesi berhenti sendiri", async () => {
    vi.stubEnv("YUI_SCREEN_TOOL_IDLE_MS", "100");
    await ensureScreen(dir, PROJECT, PERSONA);
    const key = screenKey(PROJECT, PERSONA);
    expect(getScreenState(key)).toBeDefined();
    await waitFor(() => expect(getScreenState(key)).toBeUndefined(), { timeout: 5_000 });
  }, 30_000);

 // ── fill_login ─────────────────────────────────────────────
  // Halaman login deterministik (data: URL, tanpa network): form
  // username+password; submit dicegah default → title berubah jadi marker
  // supaya isi form TERBUKTI tanpa membocorkan nilai ke assertion.
  const LOGIN_HTML = `<title>Sign in</title><form onsubmit="event.preventDefault();document.title='LOGGED-IN:'+document.getElementById('u').value"><input id=u type=text><input id=p type=password><button type=submit>Sign in</button></form>`;
  const LOGIN_PAGE = `data:text/html,${encodeURIComponent(LOGIN_HTML)}`;
  const ORIGIN = "data-local-test"; // origin fiktif utk nama record vault

  it("request_login → kartu → REST fill mengisi form + submit (nilai tak pernah di event)", async () => {
    await registry.dispatch("browser_open", { url: LOGIN_PAGE }, ctx());
    const events: { type: string }[] = [];
    const c: ToolContext = { ...ctx(), emit: (d) => events.push(d as { type: string }) };
    const p = registry.dispatch("request_login", { origin: ORIGIN }, c);
    // kartu aktif → jawab seperti REST (fill + submit)
    await waitFor(() => expect(listPendingLogins()).toHaveLength(1), { timeout: 3_000 });
    const req = listPendingLogins()[0]!;
    expect(req.origin).toBe(ORIGIN);
    expect(await resolveLogin(req.requestId, { user: "tester", pass: "s3cret-value", save: false, submit: true })).toBe(true);
    const r = await p;
    expect(r.isError).toBeFalsy();
    expect(r.result).toMatchObject({ status: "filled", source: "user" });
    // form benar-benar terisi + submit → title marker (tanpa nilai pass)
    const key = screenKey(PROJECT, PERSONA);
    await vi.waitFor(
      async () => expect(await screenEvalJson<string>(key, "document.title")).toBe("LOGGED-IN:tester"),
      { timeout: 5_000 },
    );
 // INVARIAN (hardening): snapshot pasca-fill TIDAK membocorkan
    // password, input[type=password] di-mask di sumber + redactActive di
    // tool result. Username (type=text) tetap terlihat (by design).
    const snapRes = await registry.dispatch("browser_snapshot", {}, ctx());
    const snapStr = JSON.stringify(snapRes.result);
    expect(snapStr).not.toContain("s3cret-value");
    expect(snapStr).toContain("tester");
    // INVARIAN: nilai tidak pernah muncul di event
    expect(JSON.stringify(events)).not.toContain("s3cret-value");
  }, 30_000);

  it("request_login auto-pakai vault record login:<origin> tanpa kartu", async () => {
    // siapkan vault dgn record login (seperti disimpan kartu save=true)
    const { key: vk } = loadVaultMasterKey(dir);
    setVaultForTests(new VaultManager(new VaultStore(path.join(dir, "vault.db"), vk)));
    try {
      const vm = getVault();
      vm.store.put({
        name: `login:${ORIGIN}`,
        kind: "login",
        scope: "persona",
        projectId: PROJECT,
        personaId: PERSONA,
        runId: null,
        value: JSON.stringify({ user: "vaultuser", pass: "vault-pass-9" }),
      });
      await registry.dispatch("browser_open", { url: LOGIN_PAGE }, ctx());
      const events: { type: string }[] = [];
      const c: ToolContext = { ...ctx(), emit: (d) => events.push(d as { type: string }) };
      const r = await registry.dispatch("request_login", { origin: ORIGIN }, c);
      expect(r.isError).toBeFalsy();
      expect(r.result).toMatchObject({ status: "filled", source: "vault" });
      expect(listPendingLogins()).toHaveLength(0); // tanpa kartu
      expect(events.filter((e) => e.type === "login.requested")).toHaveLength(0);
      const key = screenKey(PROJECT, PERSONA);
      await vi.waitFor(
        async () => expect(await screenEvalJson<string>(key, "document.title")).toBe("LOGGED-IN:vaultuser"),
        { timeout: 5_000 },
      );
    } finally {
      setVaultForTests(null);
    }
  }, 30_000);

  it("request_login deadline habis → login_expired (error jelas)", async () => {
    vi.stubEnv("YUI_LOGIN_TIMEOUT_MS", "60");
    await registry.dispatch("browser_open", { url: LOGIN_PAGE }, ctx());
    const r = await registry.dispatch("request_login", { origin: ORIGIN }, ctx());
    expect(r.isError).toBe(true);
    const res = r.result as { error?: string };
    expect(res.error).toBe("login_expired");
  }, 30_000);

  it("tools browser_open/snapshot/click via registry (persona path)", async () => {
    const open = await registry.dispatch("browser_open", { url: PAGE }, ctx());
    if (open.isError) throw new Error("browser_open failed: " + JSON.stringify(open.result));
    const snap = await registry.dispatch("browser_snapshot", {}, ctx());
    expect((snap.result as { title: string }).title).toBe("SCR test");
    const items = (snap.result as { items: { ref: number; tag: string }[] }).items;
    const btn = items.find((i) => i.tag === "button")!;
    const click = await registry.dispatch("browser_click", { ref: btn.ref }, ctx());
    expect((click.result as { clicked: number }).clicked).toBe(btn.ref);
    await stopScreen(screenKey(PROJECT, PERSONA), "test");
    const gone = await registry.dispatch("browser_snapshot", {}, ctx()); // sesi baru dibuat otomatis
    expect(gone.isError).toBeFalsy(); // needScreen restart sesi
  }, 30_000);
});

// ── SCR-3: profil browser TIDAK jadi artefak Files ──────────────────────────

describe("SCR-3 files exclusion", () => {
  it(".yuika (profil browser) tak muncul di tree, dotfile rule dijaga", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "yui-files-"));
    fs.mkdirSync(path.join(root, ".yuika", "browser", PROJECT, PERSONA), { recursive: true });
    fs.writeFileSync(path.join(root, ".yuika", "browser", PROJECT, PERSONA, "Cookies"), "x");
    fs.writeFileSync(path.join(root, "README.md"), "hi");
    const tree = buildFileTree(root);
    const flat = JSON.stringify(tree);
    expect(flat).not.toContain(".yuika");
    expect(flat).toContain("README.md");
  });
});

// ── Sidecar mode (YUI_SCREEN_CDP_URL): browser remote shared ────────────────
// Fake CDP server (ws) + http /json/version: buktikan (a) endpoint http
// di-resolve ke ws URL, (b) tiap key mendapat browser CONTEXT sendiri,
// (c) stop satu key menutup target+context-nya tanpa membunuh browser
// shared, dan (d) koneksi dibuat ulang setelah sidecar restart.

describe("screen sidecar (YUI_SCREEN_CDP_URL)", () => {
  class FakeCdp {
    readonly calls: string[] = [];
    private wss = new WebSocketServer({ port: 0 });
    readonly wsPort: Promise<number>;
    private seq = 0;
    readonly contexts = new Map<string, string>(); // ctxId → targetId

    constructor() {
      this.wsPort = new Promise((res) => this.wss.on("listening", () => res((this.wss.address() as { port: number }).port)));
      this.wss.on("connection", (ws) => {
        ws.on("message", (raw) => {
          const m = JSON.parse(String(raw)) as { id?: number; method: string; params: Record<string, unknown>; sessionId?: string };
          const result = this.handle(m.method, m.params, m.sessionId);
          this.calls.push(m.method);
          ws.send(JSON.stringify({ id: m.id, result }));
        });
      });
    }

    private handle(method: string, p: Record<string, unknown>, sessionId?: string): Record<string, unknown> {
      switch (method) {
        case "Target.createBrowserContext": {
          const id = `ctx_${++this.seq}`;
          this.contexts.set(id, "");
          return { browserContextId: id };
        }
        case "Target.createTarget": {
          const tid = `tgt_${++this.seq}`;
          const ctx = String(p.browserContextId ?? "");
          if (this.contexts.has(ctx)) this.contexts.set(ctx, tid);
          return { targetId: tid };
        }
        case "Target.attachToTarget":
          return { sessionId: `sess_${++this.seq}` };
        case "Target.closeTarget":
          return { success: true };
        case "Target.disposeBrowserContext":
          return {};
        default:
          // Page.enable, Runtime.enable, Page.startScreencast, dst.
          return { ok: !!sessionId };
      }
    }

    async close(): Promise<void> {
      for (const c of this.wss.clients) c.terminate();
      await new Promise<void>((res) => this.wss.close(() => res()));
    }
  }

  it("http endpoint → /json/version → ws; context per key; stop = dispose context saja", async () => {
    const fake = new FakeCdp();
    const wsPort = await fake.wsPort;
    const httpSrv = http.createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ webSocketDebuggerUrl: `ws://127.0.0.1:${wsPort}/devtools/browser/fake` }));
    }).listen(0);
    await new Promise<void>((res) => httpSrv.once("listening", res));
    const httpPort = (httpSrv.address() as { port: number }).port;

    // (a) resolver: ws:// lolos langsung, http → /json/version
    expect(await resolveCdpEndpoint(`ws://x/devtools/browser/y`)).toBe("ws://x/devtools/browser/y");
    expect(await resolveCdpEndpoint(`http://127.0.0.1:${httpPort}`)).toContain(`127.0.0.1:${wsPort}`);

    vi.stubEnv("YUI_SCREEN_CDP_URL", `http://127.0.0.1:${httpPort}`);
    const K1 = screenKey("p_sidecar", "yui-side-a");
    const K2 = screenKey("p_sidecar", "yui-side-b");

    // (b) dua key → dua context terpisah, keduanya running di satu "browser"
    const a = await ensureScreen(dir, "p_sidecar", "yui-side-a");
    expect(a.status).toBe("running");
    const b = await ensureScreen(dir, "p_sidecar", "yui-side-b");
    expect(b.status).toBe("running");
    expect(fake.calls.filter((c) => c === "Target.createBrowserContext")).toHaveLength(2);

    // (c) stop key a → closeTarget + disposeBrowserContext utk ctx a SAJA;
    // koneksi shared & sesi b tidak tersentuh.
    const ctxCountBefore = fake.calls.filter((c) => c === "Target.disposeBrowserContext").length;
    await stopScreen(K1, "test");
    expect(fake.calls.filter((c) => c === "Target.disposeBrowserContext").length).toBeGreaterThan(ctxCountBefore);
    expect(fake.calls).toContain("Target.closeTarget");
    expect(getScreenState(K2)?.status).toBe("running");

    // (d) sidecar restart → sesi b gagal & terhapus; buka ulang → koneksi baru
    await fake.close();
    await new Promise((res) => setTimeout(res, 50));
    expect(getScreenState(K2)?.status ?? "gone").not.toBe("running");
    const fake2 = new FakeCdp();
    const wsPort2 = await fake2.wsPort;
    httpSrv.removeAllListeners("request");
    httpSrv.on("request", (_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ webSocketDebuggerUrl: `ws://127.0.0.1:${wsPort2}/devtools/browser/fake` }));
    });
    const c = await ensureScreen(dir, "p_sidecar", "yui-side-b");
    expect(c.status).toBe("running");

    await stopScreen(K2, "test");
    await fake2.close();
    await new Promise<void>((res) => httpSrv.close(() => res()));
  }, 30_000);

  it("resolver: hostname (chromium:9222) → DNS → IP, lolos proteksi Host DevTools (Chrome 66+)", async () => {
    // Chrome menolak Host non-IP/localhost dgn HTTP 500 (DNS rebinding
    // protection) — persis yang terjadi di deployment: sidecar sehat tapi
    // probe http://chromium:9222 dibalas 500. Fake server meniru itu;
    // resolver harus resolve hostname → IP (mock DNS) dan sukses.
    let sawHost = "";
    const chromeSrv = http
      .createServer((req, res) => {
        sawHost = req.headers.host ?? "";
        if (!/^(\d{1,3}\.){3}\d{1,3}:\d+$/.test(sawHost)) {
          res.writeHead(500);
          res.end("Host header is specified and is not an IP address or localhost");
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ webSocketDebuggerUrl: `ws://${sawHost}/devtools/browser/fake` }));
      })
      .listen(0);
    await new Promise<void>((res) => chromeSrv.once("listening", res));
    const port = (chromeSrv.address() as { port: number }).port;
    try {
      const ws = await resolveCdpEndpoint(`http://chromium:${port}`);
      expect(sawHost).toBe(`127.0.0.1:${port}`); // request datang dengan Host IP
      expect(ws).toBe(`ws://127.0.0.1:${port}/devtools/browser/fake`); // ws balasan pakai IP (reachable)
    } finally {
      await new Promise<void>((res) => chromeSrv.close(() => res()));
    }
  });
});

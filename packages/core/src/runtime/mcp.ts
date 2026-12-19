// MCP runtime (P2-QUA-1 split dari runtime.ts): lifecycle server stdio —
// config overlay (base mcp.json ∪ workspace user), TOFU trust + pin
// P2-QUA-4, reconnect backoff (parked setelah 5 percobaan), health ping
// 60s, dan startup-connect semua server trusted.
import fs from "node:fs";
import { moduleLogger } from "../logger.js";
import { registry } from "../registry.js";
import { connectMcpServer, type McpCallInfo, type McpRegistry } from "../mcp/client.js";
import { mergeMcpConfig, readUserConfig } from "../mcp/install.js";
import { loadTrust, trustOf, pinForServer, pinMatches } from "../mcp/trust.js";
import type { McpServerStatus } from "@yuika/contracts";
import type { YuiPaths } from "../paths.js";

export interface McpRuntime {
  /** Config efektif pasca substitusi {workspace}. */
  config(): McpRegistry | null;
  /** Config RAW pre-substitusi (untuk pin trust stabil lintas path). */
  rawConfig(): McpRegistry | null;
  reload(): McpRegistry | null;
  statuses(): McpServerStatus[];
  trust(): ReturnType<typeof loadTrust>;
  connect(name: string): Promise<boolean>;
  disconnect(name: string): Promise<void>;
  /** Matikan health timer + semua koneksi + retry tertunda (dispose runtime). */
  dispose(): Promise<void>;
}

/** Semua state koneksi hidup di sini (tidak dibagikan); startup-connect
 *  + health timer berjalan saat factory dipanggil — persis posisi lama
 *  di createYuiRuntime (setelah mcpAudit siap). */
export function createMcpRuntime(deps: {
  paths: YuiPaths;
  onCall: (info: McpCallInfo) => void;
}): McpRuntime {
  const paths = deps.paths;
  const onMcpCall = deps.onCall;
let mcpConfig: McpRegistry | null = null;
// P2-QUA-4: salinan PRE-substitusi (placeholder {workspace} apa adanya) —
// dipakai menghitung pin trust supaya hash stabil lintas mesin/path.
let mcpRawConfig: McpRegistry | null = null;
const reloadMcpConfig = (): McpRegistry | null => {
  // Base (mcp.json, layer image) ∪ overlay user (workspace/mcp.user.json,
  // volume persist): instalasi + token user selamat lintas redeploy.
  const base =
    paths.mcpConfigPath && fs.existsSync(paths.mcpConfigPath)
      ? (JSON.parse(fs.readFileSync(paths.mcpConfigPath, "utf-8")) as McpRegistry)
      : null;
  const merged = mergeMcpConfig(base, readUserConfig(paths.workspacePath));
  if (!base && Object.keys(merged.mcpServers).length === 0) return null;
  mcpRawConfig = merged; // simpan raw SEBELUM substitusi
  for (const cfg of Object.values(merged.mcpServers)) {
    cfg.args = cfg.args?.map((a) => a.replaceAll("{workspace}", paths.workspacePath));
  }
  return merged;
};
mcpConfig = reloadMcpConfig();
/** Connection state: connected -> (down) reconnecting with backoff -> parked
 *  (manual retry); deliberate close (uninstall/toggle) never retries. */
const mcpConns = new Map<
  string,
  { close: () => Promise<void>; toolNames: string[]; ping: () => Promise<boolean>; state: "connected" | "reconnecting" | "parked"; lastError: string | null; nextRetryAt: number | null }
>();
const mcpRetry = new Map<string, { timer: NodeJS.Timeout; attempt: number }>();
const deliberateClose = new Set<string>();
const RETRY_DELAYS = [2_000, 5_000, 15_000, 60_000, 300_000]; // backoff, cap 5 mnt

function clearMcpRetry(name: string): void {
  const r = mcpRetry.get(name);
  if (r) clearTimeout(r.timer);
  mcpRetry.delete(name);
}

function trustConfig() {
  return loadTrust(paths.workspacePath);
}

function serverStatuses(): McpServerStatus[] {
  const trust = trustConfig();
  const names = new Set([...Object.keys(mcpConfig?.mcpServers ?? {}), ...trust.servers.map((s) => s.server)]);
  return [...names].sort().map((name) => {
    const entry = trustOf(trust, name);
    const conn = mcpConns.get(name);
    const raw = mcpRawConfig?.mcpServers[name];
    return {
      name,
      declared: Boolean(mcpConfig?.mcpServers[name]),
      trusted: entry?.trusted ?? false,
      denyTools: entry?.denyTools ?? [],
      connected: conn?.state === "connected",
      toolCount: conn?.toolNames.length ?? 0,
      tools: conn?.toolNames.map((t) => t.replace(`mcp__${name}__`, "")) ?? [],
      state: conn?.state ?? "off",
      lastError: conn?.lastError ?? null,
      nextRetryAt: conn?.nextRetryAt ?? null,
      trustStale: Boolean(entry?.trusted && !pinMatches(entry, raw)), // P2-QUA-4
    };
  });
}

async function disconnectMcp(name: string): Promise<void> {
  deliberateClose.add(name); // onclose transitif tak memicu auto-reconnect
  clearMcpRetry(name);
  const conn = mcpConns.get(name);
  if (conn) {
    mcpConns.delete(name);
    conn.toolNames.forEach((t) => { registry.unregister(t); });
    await conn.close().catch(() => undefined);
  }
  deliberateClose.delete(name);
}

/** Server down/crash: drop its tools, schedule a backoff reconnect;
 *  after 5 failed attempts -> PARKED (raise it manually in the MCP panel). */
function onMcpDown(name: string, reason: string): void {
  if (deliberateClose.has(name)) return; // ditutup disengaja (toggle/uninstall)
  const conn = mcpConns.get(name);
  if (!conn || conn.state !== "connected") return; // sudah dalam siklus retry
  mcpConns.delete(name);
  conn.toolNames.forEach((t) => { registry.unregister(t); });
  void conn.close().catch(() => undefined);
  scheduleMcpRetry(name, reason);
}

function scheduleMcpRetry(name: string, err: string): void {
  const prev = mcpRetry.get(name);
  const attempt = (prev?.attempt ?? 0) + 1;
  if (attempt > RETRY_DELAYS.length) {
    clearMcpRetry(name);
    mcpConns.set(name, { close: async () => undefined, toolNames: [], ping: async () => false, state: "parked", lastError: err, nextRetryAt: null });
    moduleLogger("mcp").warn({ server: name, kind: "mcp", code: "MCP_PARKED" }, `parked after ${RETRY_DELAYS.length} reconnect attempts (${err}), re-enable from the MCP panel`);
    return;
  }
  const delay = RETRY_DELAYS[Math.min(attempt - 1, RETRY_DELAYS.length - 1)]!;
  const nextRetryAt = Date.now() + delay;
  mcpConns.set(name, { close: async () => undefined, toolNames: [], ping: async () => false, state: "reconnecting", lastError: err, nextRetryAt });
  moduleLogger("mcp").warn({ server: name, kind: "mcp", code: "MCP_RECONNECT", attempt, retryInMs: delay }, `down (${err}), reconnecting`);
  const timer = setTimeout(
    () => {
      void connectMcp(name)
        .then(() => clearMcpRetry(name))
        .catch((e: unknown) => scheduleMcpRetry(name, e instanceof Error ? e.message : String(e)));
    },
    delay,
  );
  mcpRetry.set(name, { timer, attempt });
}

async function connectMcp(name: string): Promise<boolean> {
  const cfg = mcpConfig?.mcpServers[name];
  if (!cfg) throw new Error(`server MCP tidak dideklarasikan di mcp.json: ${name}`);
  const entry = trustOf(trustConfig(), name);
  if (!entry?.trusted) throw new Error(`server MCP belum di-trust: ${name}`);
  // P2-QUA-4 (pin TOFU): server berubah pasca-trust (command/args/sandbox
  // beda) → fail-closed: TOLAK koneksi, minta trust ulang. Entri lama tanpa
  // pin (sebelum fitur ini) tetap boleh — pin ditulis saat trust berikutnya.
  const raw = mcpRawConfig?.mcpServers[name];
  if (!pinMatches(entry, raw)) {
    const e = new Error(
      `server MCP '${name}' BERUBAH sejak di-trust (command/args beda) — buka panel MCP dan trust ulang (pin lama ${entry.pinned?.hash.slice(0, 8)}… → baru ${raw ? pinForServer(raw).hash.slice(0, 8) : "-"}…)`,
    );
    e.name = "McpTrustStaleError";
    throw e;
  }
  const conn = await connectMcpServer(name, cfg, {
    denyTools: entry.denyTools,
    onCall: onMcpCall,
    onDown: (reason) => onMcpDown(name, reason),
    workspacePath: paths.workspacePath, // mount for cfg.sandbox
    // The server's tool list changed (notification) -> refresh the snapshot
    // (McpPanel polls it); personas pick up new tools without a restart.
    onToolsChanged: (r) => {
      const c = mcpConns.get(name);
      if (c) c.toolNames = r.toolNames;
      moduleLogger("mcp").info({ server: name, added: r.added.length, removed: r.removed.length, total: r.toolNames.length }, "tool list changed");
    },
    connectTimeoutMs: 150_000,
  });
  clearMcpRetry(name);
  mcpConns.set(name, { ...conn, state: "connected", lastError: null, nextRetryAt: null });
  moduleLogger("mcp").info({ server: name, tools: conn.toolCount }, "connected");
  return true;
}

// Startup: connect semua server yang sudah di-trust (via helper di atas supaya
// mcpConns terisi, connectMcpFromConfig hanya untuk pemakaian standalone).
// Gagal startup → scheduleMcpRetry (sama seperti server mati): cold start
// `uvx`/`npx` (unduh paket pertama) bisa timeout, retry backoff akan sukses
// begitu cache terisi; tanpa ini server mati permanen sampai restart proses.
for (const name of Object.keys(mcpConfig?.mcpServers ?? {})) {
  void connectMcp(name).catch((e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e);
    // P2-QUA-4: trust stale = kondisi PERMANEN sampai user trust ulang —
    // jangan buang-buang cycle retry backoff.
    if (e instanceof Error && e.name === "McpTrustStaleError") {
      moduleLogger("mcp").warn({ server: name }, `trust stale: ${msg}`);
      return;
    }
    moduleLogger("mcp").warn({ server: name }, `startup connect gagal: ${msg}`);
    scheduleMcpRetry(name, msg);
  });
}

// Health check: ping every 60s (30s proved too frequent: dev recreates the
// runtime often and pings pile up; with many servers the load adds up.
// stdio pings are cheap, but no spamming).
const mcpHealthTimer = setInterval(() => {
  for (const [name, conn] of mcpConns) {
    if (conn.state !== "connected") continue;
    void conn.ping().then((ok) => {
      if (!ok) onMcpDown(name, "health check: ping gagal");
    });
  }
}, 60_000);
mcpHealthTimer.unref?.();

  async function disposeMcp(): Promise<void> {
    clearInterval(mcpHealthTimer);
    for (const name of [...mcpConns.keys()]) await disconnectMcp(name); // matikan proses stdio anak + unregister tools
    for (const r of mcpRetry.values()) clearTimeout(r.timer); // retry tertunda (parked/reconnecting)
    mcpRetry.clear();
  }

  return {
    config: () => mcpConfig,
    rawConfig: () => mcpRawConfig,
    reload: reloadMcpConfig,
    statuses: serverStatuses,
    trust: trustConfig,
    connect: connectMcp,
    disconnect: disconnectMcp,
    dispose: disposeMcp,
  };
}

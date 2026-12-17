// @yuika/api, MCP: katalog, install, trust, audit, runtime uvx.
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { YuiRuntime } from "@yuika/core";
import { isHostedDeployment } from "@yuika/core";
import { InstallMcpRequest, SetMcpTrustRequest } from "@yuika/contracts";

export function registerMcpRoutes(app: FastifyInstance, getRt: () => YuiRuntime): void {
  /** GET /api/mcp/audit?limit=50, audit panggilan tool MCP (terbaru dulu). */
  app.get("/api/mcp/audit", async (req) => {
    const q = (req.query as Record<string, string | undefined>).limit;
    const limit = Math.min(Number(q ?? 50) || 50, 200);
    return { entries: getRt().mcpAuditRecent(limit) };
  });

  /** GET /api/mcp/catalog, curated MCP server catalog. */
  app.get("/api/mcp/catalog", async () => ({ catalog: getRt().mcpCatalog() }));

  /** POST /api/mcp/install, add a catalog server to mcp.json.
   *  No auto-connect (fail-closed): the user must Trust it afterwards. */
  app.post("/api/mcp/install", async (req, reply) => {
    const body = InstallMcpRequest.parse(req.body);
    try {
      return getRt().installMcpServer(body.catalogId, body.env);
    } catch (e) {
      return reply.code(400).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** DELETE /api/mcp/install?name=…, lepas server (disconnect + hapus deklarasi). */
  app.delete("/api/mcp/install", async (req, reply) => {
    const name = (req.query as Record<string, string | undefined>).name;
    if (!name) return reply.code(400).send({ error: "parameter name wajib" });
    try {
      return await getRt().uninstallMcpServer(name);
    } catch (e) {
      return reply.code(400).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** GET /api/github/cli, status GitHub CLI (gh): installed + authenticated + token MCP ada + hosted. */
  app.get("/api/github/cli", async () => {
    const st = await getRt().ghCheck();
    return { ...st, mcpToken: getRt().ghMcpTokenPresent(), hosted: isHostedDeployment() };
  });

  /** POST /api/github/cli, install gh (winget/brew) LALU sinkronisasi PAT
   *  server MCP GitHub → gh auth (bila server terhubung) supaya gh langsung
   *  terpakai. UI WAJIB konfirmasi eksplisit dulu: ini memasang tool di mesin user.
   *  Hosted/linux server → ok:false reason manual-hosted (langkah manual, tidak spawn). */
  app.post("/api/github/cli", async (req, reply) => {
    const r = await getRt().ghInstall();
    if (!r.ok) return reply.code(500).send({ ok: false, reason: r.reason ?? null, log: r.log });
    const sync = await getRt().ghSyncFromMcp();
    return { ok: true, log: r.log, synced: sync.reason === "synced", syncLog: sync.log, status: { ...(await getRt().ghCheck()), mcpToken: getRt().ghMcpTokenPresent() } };
  });

  /** POST /api/github/cli/auth, login gh pakai PAT server MCP GitHub (manual,
   *  dari card saat gh ter-install tapi belum login dan token ada). */
  app.post("/api/github/cli/auth", async (req, reply) => {
    const r = await getRt().ghSyncFromMcp();
    if (!r.ok) return reply.code(400).send({ ok: false, reason: r.reason, log: r.log });
    return { ok: true, log: r.log, status: { ...(await getRt().ghCheck()), mcpToken: getRt().ghMcpTokenPresent() } };
  });

  /** GET /api/mcp/runtime, status uvx (server Python: git, time, sentry). */
  app.get("/api/mcp/runtime", async () => getRt().mcpUvxCheck());

  /** POST /api/mcp/runtime, jalankan installer resmi uv (astral.sh).
   *  UI WAJIB konfirmasi eksplisit dulu: ini memasang tool di mesin user. */
  app.post("/api/mcp/runtime", async (req, reply) => {
    const r = await getRt().mcpInstallUv();
    return reply.code(r.ok ? 200 : 500).send(r);
  });

  /** GET /api/mcp/servers, status trust + koneksi semua server MCP workspace. */
  app.get("/api/mcp/servers", async () => ({ servers: getRt().mcpServerStatuses() }));

  /** POST /api/mcp/servers: reconnect a parked/reconnecting server now,
   *  without waiting for the backoff. */
  app.post("/api/mcp/servers", async (req, reply) => {
    const { server } = z.object({ server: z.string().min(1) }).parse(req.body);
    try {
      await getRt().mcpRetryConnect(server);
      return { ok: true };
    } catch (e) {
      return reply.code(400).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** PUT /api/mcp/servers, set trust + deny list (connect/disconnect dinamis). */
  app.put("/api/mcp/servers", async (req, reply) => {
    const body = SetMcpTrustRequest.parse(req.body);
    try {
      return { entry: await getRt().setMcpTrust(body) };
    } catch (e) {
      return reply.code(400).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });
}

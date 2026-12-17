// @yuika/api, D143: routes emulator Android Yuika-native (embedded, ala
// screen/CDP). Tanpa MCP, tanpa relay eksternal.
//   GET  /api/emulator/devices            → {devices, avds}
//   POST /api/emulator/boot               {avd}
//   POST /api/emulator/shutdown           {deviceId}
//   WS   /api/emulator/stream?auth_token= → devices push (JSON) + frame
//        envelope TFFE (biner) + input JSON client→server
//
// Auth: REST lewat preHandler bearer biasa; WS di-validasi manual di
// upgrade (bearer/auth_token query) — preHandler Fastify tidak jalan
// untuk handshake upgrade.
import type { FastifyInstance } from "fastify";
import type { WebSocket } from "ws";
import { WebSocketServer } from "ws";
import { z } from "zod";
import type { EmuSubscriber, EmuServerMsg, EmuInputMsg } from "@yuika/core";
import { getEmulator, emulatorEnvStatus, startEmulatorSetup, cancelEmulatorSetup, getEmulatorSetup, isHostedDeployment } from "@yuika/core";
import { bearerToken } from "./auth.js";
import { validateToken, authUserCount } from "../auth/store.js";
import { moduleLogger } from "@yuika/core";

const log = moduleLogger("api:emulator");

const bootBody = z.object({ avd: z.string().min(1).max(80) });
const shutdownBody = z.object({ deviceId: z.string().min(1).max(80) });

interface WsSub {
  ws: WebSocket;
  deviceId: string | null;
  mode: "use" | "watch";
  emuSub: EmuSubscriber | null;
}

export function registerEmulatorRoutes(app: FastifyInstance): void {
  const emu = () => getEmulator();

  app.get("/api/emulator/devices", async () => {
    const [devices, avds] = await Promise.all([emu().devices(), emu().avds()]);
    return { devices, avds };
  });

  // ── D144: one-click setup (add-on card di panel MCP & Tools) ──
  app.get("/api/emulator/setup", async () => ({
    status: await emulatorEnvStatus(),
    job: getEmulatorSetup(),
    // D148-fix: deployment hosted → card tidak menawarkan setup machine-local.
    hosted: isHostedDeployment(),
  }));

  app.post("/api/emulator/setup", async (req, reply) => {
    const r = startEmulatorSetup();
    if (!r.ok) return reply.code(409).send({ error: "setup already running" });
    return { started: true };
  });

  app.post("/api/emulator/setup/cancel", async () => ({ cancelled: cancelEmulatorSetup() }));

  app.post("/api/emulator/boot", async (req, reply) => {
    const parsed = bootBody.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: "avd required" });
    try {
      await emu().boot(parsed.data.avd);
      return { booted: parsed.data.avd };
    } catch (e) {
      return reply.code(500).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  app.post("/api/emulator/shutdown", async (req, reply) => {
    const parsed = shutdownBody.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: "deviceId required" });
    try {
      await emu().shutdown(parsed.data.deviceId);
      return { shutDown: parsed.data.deviceId };
    } catch (e) {
      return reply.code(500).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  // ── WS stream + input ────────────────────────────────────────────────
  // Dipasang setelah listen (app.server tersedia).
  app.addHook("onReady", () => {
    const server = app.server;
    if (!server) {
      log.warn("emulator ws skipped: no http server");
      return;
    }
    const wss = new WebSocketServer({ noServer: true });
    const subs = new Set<WsSub>();

    const sendJson = (sub: WsSub, msg: unknown): void => {
      if (sub.ws.readyState === sub.ws.OPEN) sub.ws.send(JSON.stringify(msg));
    };

    // push daftar device periodic ke semua ws (device picker live)
    const pushDevices = (): void => {
      void emu()
        .devices()
        .then(async (devices) => {
          const avds = await emu().avds();
          for (const sub of subs) sendJson(sub, { type: "devices", devices, avds });
        })
        .catch(() => {});
    };
    const devTimer = setInterval(pushDevices, 3_000);
    devTimer.unref?.();

    const cleanup = (sub: WsSub): void => {
      subs.delete(sub);
      if (sub.deviceId && sub.emuSub) emu().unsubscribe(sub.deviceId, sub.emuSub);
      sub.deviceId = null;
      sub.emuSub = null;
    };

    server.on("upgrade", (req, socket, head) => {
      const url = req.url ?? "";
      if (!url.startsWith("/api/emulator/stream")) return; // bukan milik kita
      // Mirror gerbang preHandler app.ts: open mode (belum ada user) tetap
      // boleh; instance dengan user wajib token valid.
      const open = authUserCount() === 0 && process.env.YUI_AUTH_REQUIRED !== "1";
      const token = new URL(req.url ?? "/", "http://x").searchParams.get("auth_token");
      const user = token ? validateToken(token) : null;
      if (!open && !user) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        const sub: WsSub = { ws, deviceId: null, mode: "use", emuSub: null };
        subs.add(sub);
        pushDevices();

        ws.on("message", (data, isBinary) => {
          if (isBinary) return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(String(data)) as Record<string, unknown>;
          } catch {
            return;
          }
          if (msg.type === "subscribe" && typeof msg.deviceId === "string") {
            const deviceId = msg.deviceId;
            const mode = msg.mode === "watch" ? "watch" : "use";
            if (sub.deviceId && sub.emuSub) {
              emu().unsubscribe(sub.deviceId, sub.emuSub);
              sub.emuSub = null;
            }
            sub.deviceId = deviceId;
            sub.mode = mode;
            const emuSub: EmuSubscriber = {
              mode,
              onFrame: (buf: Buffer) => {
                if (ws.readyState === ws.OPEN) ws.send(buf);
              },
              onJson: (m: EmuServerMsg) => sendJson(sub, m),
              ready: () => ws.readyState === ws.OPEN && ws.bufferedAmount < 4 * 1024 * 1024,
            };
            sub.emuSub = emuSub;
            emu()
              .subscribe(deviceId, mode, emuSub)
              .catch((e: unknown) => {
                sendJson(sub, { type: "error", message: e instanceof Error ? e.message : String(e) });
                sub.deviceId = null;
                sub.emuSub = null;
              });
            return;
          }
          if (msg.type === "unsubscribe" && sub.deviceId) {
            if (sub.emuSub) emu().unsubscribe(sub.deviceId, sub.emuSub);
            sub.deviceId = null;
            sub.emuSub = null;
            return;
          }
          if (msg.type === "input") {
            if (!sub.deviceId || sub.mode !== "use") {
              sendJson(sub, { type: "error", message: "input requires an active subscription in use mode" });
              return;
            }
            if (typeof msg.deviceId !== "string") return;
            emu().input(msg as EmuInputMsg, "user");
          }
        });

        ws.on("close", () => cleanup(sub));
        ws.on("error", () => cleanup(sub));
      });
    });

    app.addHook("onClose", async () => {
      clearInterval(devTimer);
      for (const sub of subs) {
        try {
          sub.ws.close();
        } catch {
          /* noop */
        }
      }
    });
  });
}

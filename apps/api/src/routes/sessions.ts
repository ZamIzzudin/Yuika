// @yuika/api, routes sesi (, port 1:1 dari Next route handlers).
import type { FastifyInstance } from "fastify";
import type { YuiRuntime } from "@yuika/core";
import type { YuiEvent } from "@yuika/contracts";
import { CreateSessionRequest, SendMessageRequest } from "@yuika/contracts";

export function registerSessionRoutes(app: FastifyInstance, getRt: () => YuiRuntime): void {
  app.post("/api/sessions", async (req, reply) => {
    // Lazy-config (D49): tanpa provider, jangan buat sesi — UI menunjuk Settings.
    if (!getRt().providerConfigured()) {
      return reply.code(400).send({ error: "Provider is not configured. Open Settings to set base URL, API key and model." });
    }
    const body = CreateSessionRequest.parse(req.body);
    const { sessionId, persona, projectId } = getRt().createSession(body.personaId, body.projectId ?? null);
    return reply.code(200).send({ sessionId, persona, projectId });
  });

  /** Riwayat sesi sebuah project (terbaru dulu), pintu resume percakapan. */
  app.get("/api/sessions", async (req) => {
    const projectId = (req.query as Record<string, string | undefined>).projectId;
    if (!projectId) return { sessions: [] };
    return { sessions: getRt().listProjectSessions(projectId) };
  });

 /** POST /api/sessions/:id/cancel, tombol Stop .
   *  Abort HTTP provider + loop; progres tersimpan, turn berakhir graceful. */
  app.post("/api/sessions/:id/cancel", async (req) => ({ cancelled: getRt().cancelTurn((req.params as { id: string }).id) }));

  /** Riwayat pesan mentah (messages table, seq monoton): sumber bubble
   *  USER utk sesi lama sebelum event user.message ada (fix 2026-11).
   *  D123: `?beforeSeq=&limit=` → satu halaman keyset (hydration chat
   *  panjang + "load earlier"); tanpa param = perilaku lama (semua).
   *  D127: `tools` = baris role "tool" yang bentuknya hasil penulisan file
   *  ({path, bytes}) - sumber KARTU ARTEFAK yang persist (dulu hanya event
   *  ekor tail-80 → kartu hilang setelah reload). Additive; remote/mobile
   *  parse zod non-strict mengabaikan field baru. */
  app.get("/api/sessions/:id/messages", async (req) => {
    const { id } = req.params as { id: string };
    const q = req.query as Record<string, string | undefined>;
    const shape = (r: { seq: number; msg: { role: string; content: string } }) => ({
      seq: r.seq,
      role: r.msg.role,
      content: r.msg.content,
    });
    const artifactsOf = (
      rows: Array<{ seq: number; msg: { role: string; content: string } }>,
    ): Array<{ seq: number; path: string; bytes: number }> => {
      const out: Array<{ seq: number; path: string; bytes: number }> = [];
      for (const r of rows) {
        if (r.msg.role !== "tool") continue;
        try {
          const j = JSON.parse(r.msg.content) as { path?: unknown; bytes?: unknown } | null;
          if (
            j &&
            typeof j === "object" &&
            typeof j.path === "string" &&
            typeof j.bytes === "number"
          ) {
            out.push({ seq: r.seq, path: j.path, bytes: j.bytes });
          }
        } catch {
          /* bukan JSON / bukan hasil penulisan file */
        }
      }
      return out;
    };
    if (q.beforeSeq !== undefined || q.limit !== undefined) {
      const w = getRt().getMessagesWindow(id, {
        ...(q.beforeSeq ? { beforeSeq: Number(q.beforeSeq) } : {}),
        ...(q.limit ? { limit: Number(q.limit) } : {}),
      });
      // firstSeq = batas ATAS halaman MENTAH (semua role). Klien memakai ini
      // sebagai kursor prepend, bukan messages[0].seq yang bisa melompat bila
      // baris terdepan yang lolos filter user/assistant jauh di belakang - atau
      // tak ada sama sekali (halaman penuh tool row) sehingga kursor macet.
      const firstSeq = w.messages[0]?.seq;
      return {
        messages: w.messages.filter((r) => r.msg.role === "user" || r.msg.role === "assistant").map(shape),
        tools: artifactsOf(w.messages),
        hasMore: w.hasMore,
        ...(typeof firstSeq === "number" ? { firstSeq } : {}),
      };
    }
    const all = getRt().getMessagesWithSeq(id);
    return {
      messages: all.filter((r) => r.msg.role === "user" || r.msg.role === "assistant").map(shape),
      tools: artifactsOf(all),
    };
  });

  /** Replay event (resume/reconnect), pola events.since Hermes.
   *  D123: `?before=&limit=` → satu halaman keyset terbaru-dulu-batas (tail
   *  bila `before` absen), respons `{ events, hasMore }` untuk hydration UI
   *  ringkas + tombol "load earlier" (chat panjang tanpa replay penuh). */
  app.get("/api/sessions/:id/events", async (req) => {
    const { id } = req.params as { id: string };
    const q = req.query as Record<string, string | undefined>;
    if (q.before !== undefined || q.limit !== undefined) {
      const w = getRt().getEventsWindow(id, {
        ...(q.before ? { beforeId: Number(q.before) } : {}),
        ...(q.limit ? { limit: Number(q.limit) } : {}),
      });
      // D226: marker sintetis state live di ekor jendela. Hydration UI hanya
      // melihat jendela ekor (kartu aksi + pesan), bukan log penuh: bila
      // transisi persona.state terakhir sudah tergeser keluar jendela oleh
      // delta streaming fase panjang, sesi yang dibuka ulang tampil pill
      // "Waiting" walau turn masih jalan di server. Marker id = id ekor
      // jendela (cursor client tidak melompat; event hidup berikutnya
      // tetap dikirim SSE, dedupe client aman). turn.started ikut disintesis
      // supaya busy/composer konsisten dengan kenyataan.
      const live = getRt().livePersonaState(id);
      if (
        live !== null &&
        w.events.length > 0 &&
        (live.state === "thinking" || live.state === "working" || live.state === "awaiting_input")
      ) {
        const tailId = w.events.reduce((m, e) => Math.max(m, e.id), 0);
        const tail = w.events[w.events.length - 1]!;
        w.events.push({
          id: tailId,
          ts: tail.ts,
          sessionId: id,
          type: "turn.started",
          turnId: "live-" + tailId,
        });
        w.events.push({
          id: tailId,
          ts: tail.ts,
          sessionId: id,
          type: "persona.state",
          personaId: live.personaId,
          state: live.state,
        });
      }
      return { events: w.events, hasMore: w.hasMore };
    }
    const since = Number(q.since ?? 0);
    return { events: getRt().getEvents(id, since) };
  });

  app.post("/api/sessions/:id/message", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = SendMessageRequest.parse(req.body);
    const rt = getRt();
    // Fire-and-forget: turn jalan async; client menerima progres via SSE stream.
    void rt.runTurn(id, body.text).catch((err: unknown) => {
      console.error("[yui] turn gagal:", err);
      rt.emitSessionError(id, err instanceof Error ? err.message : String(err));
    });
    return reply.code(200).send({ accepted: true });
  });

 /** GET → trace per turn sesi ini : langkah kronologis (model/tool/
   *  delegasi/approval/error) + token per turn dari ledger. UI: panel Trace. */
  app.get("/api/sessions/:id/trace", async (req) => getRt().getTrace((req.params as { id: string }).id));

  /** SSE stream: replay dari store (since) lalu live via EventBus.
   *  - `id: <eventId>` dikirim agar auto-reconnect browser membawa Last-Event-Id
   *    (replay reconnect mulai dari titik yang benar, bukan since awal URL).
   *  - `?snapshot=1` = replay lalu TUTUP (sekali baca, dipakai client resync
   *    saat window fokus: menutup celah event yang terlewat, tanpa SSE ganda). */
  app.get("/api/sessions/:id/stream", (req, reply) => {
    const { id } = req.params as { id: string };
    const q = req.query as Record<string, string | undefined>;
    const headerSince = Number(req.headers["last-event-id"] ?? 0) || 0;
    const since = Math.max(Number(q.since ?? 0) || 0, headerSince);
    const snapshot = q.snapshot === "1";
    const rt = getRt();

    reply.hijack();
    // hijack() melewati pipeline reply Fastify, header @fastify/cors (onRequest)
    // tak pernah tersalin ke raw response. Browser (web:3000 → api:3211, atau
    // E2E :3990 → :3291) memblokir stream tanpa ACAO. Refleksikan origin manual,
    // selaras kebijakan cors { origin: true } app.ts.
    const origin = req.headers.origin;
    reply.raw.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      ...(origin ? { "access-control-allow-origin": origin, vary: "Origin" } : {}),
    });

    let closed = false;
    const send = (e: YuiEvent) => {
      if (closed) return;
      reply.raw.write(`id: ${e.id}\ndata: ${JSON.stringify(e)}\n\n`);
    };
    // Anti-race & anti-duplikat: subscribe dulu (buffer), replay dari store, lalu
    // flush buffer, event hidup hanya dikirim bila id > lastSent (id monotonic).
    const buffer: YuiEvent[] = [];
    let flushing = true;
    let lastSent = since;
    const finish = () => {
      if (closed) return;
      closed = true;
      unsub();
      reply.raw.end();
    };
    const unsub = rt.subscribe(id, (e) => {
      if (flushing) buffer.push(e);
      else if (e.id > lastSent) {
        lastSent = e.id;
        send(e);
        if (snapshot) finish(); // mode sekali baca: cukup satu event terbaru
      }
    });
    for (const e of rt.getEvents(id, since)) {
      lastSent = Math.max(lastSent, e.id);
      send(e);
    }
    for (const e of buffer) {
      if (e.id > lastSent) {
        lastSent = e.id;
        send(e);
      }
    }
    buffer.length = 0;
    if (snapshot) {
      finish();
      return;
    }
    flushing = false;
    // Heartbeat SSE: proxy publik (Cloudflare ~100s, sebagian LB lebih
    // pendek) memutus koneksi idle. Baris komentar `: ping` diabaikan
    // EventSource tapi menjaga koneksi hangat dan membuat koneksi mati
    // terdeteksi lebih cepat di kedua sisi.
    const ping = setInterval(() => {
      if (!closed) reply.raw.write(": ping\n\n");
    }, 25_000);
    req.raw.on("close", () => {
      closed = true;
      clearInterval(ping);
      unsub();
      reply.raw.end();
    });
  });
}

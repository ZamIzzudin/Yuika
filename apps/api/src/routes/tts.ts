// @yuika/api, TTS voice-over (D240): POST /api/projects/:id/tts
// {text, tone} → audio/wav (Gemini generateContent TTS, core @yuika/core/tts).
// Cache per project di <workspace>/.yui/tts/<sha1>.wav — naskah identik
// tidak di-sintesis dua kali (biaya + latensi). Tidak dikonfigurasi →
// 503 jujur (UI preview turun ke muted, tanpa spam retry per frame:
// client menyimpan status gagal per scene).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import type { YuiRuntime } from "@yuika/core";
import { safeProjectPath } from "@yuika/core/project/files";
import { synthesizeSpeech, ttsFromEnv } from "@yuika/core/tts";

const MAX_TEXT = 2000;

export function registerTtsRoutes(app: FastifyInstance, getRt: () => YuiRuntime): void {
  app.post("/api/projects/:id/tts", async (req, reply) => {
    const { id } = req.params as { id: string };
    const rt = getRt();
    if (!rt.getProject(id)) return reply.code(404).send({ error: "project not found" });
    const body = (req.body ?? {}) as { text?: unknown; tone?: unknown };
    const text = typeof body.text === "string" ? body.text : "";
    const tone = typeof body.tone === "string" ? body.tone : undefined;
    if (text.trim().length === 0) return reply.code(400).send({ error: "text is required" });
    if (text.length > MAX_TEXT) {
      return reply.code(400).send({ error: `text too long (max ${MAX_TEXT} characters)` });
    }

    const cfg = ttsFromEnv();
    if (!cfg) {
      return reply.code(503).send({ error: "TTS is not configured (set YUI_TTS_API_KEY)" });
    }

    // cache: naskah + tone + model identik → file sama.
    const sha = createHash("sha1").update(`${cfg.model}\n${tone ?? "neutral"}\n${text}`).digest("hex");
    const rel = `.yui/tts/${sha}.wav`;
    try {
      const abs = safeProjectPath(rt.projectWorkspacePath(id), rel);
      const hit = await fs.promises
        .stat(abs)
        .then((st) => st.isFile())
        .catch(() => false);
      const wav = hit
        ? await fs.promises.readFile(abs)
        : await synthesizeSpeech({ text, tone, config: cfg }).then((r) => r.wav);
      if (!hit) {
        await fs.promises.mkdir(path.dirname(abs), { recursive: true });
        await fs.promises.writeFile(abs, wav);
      }
      reply.header("content-type", "audio/wav");
      reply.header("cache-control", "private, max-age=86400");
      return reply.send(wav);
    } catch (e) {
      return reply.code(502).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });
}

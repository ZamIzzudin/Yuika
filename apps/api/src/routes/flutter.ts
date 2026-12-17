// @yuika/api, Flutter SDK (D154): build chain server-side untuk
// `flutter build apk` + install ke redroid (D151) — QA Android penuh
// di VPS tanpa KVM. Pola gh CLI (D148/D150): GET status, POST install
// dengan konfirmasi UI; job di-poll lewat GET (steps + log).
import type { FastifyInstance } from "fastify";
import type { YuiRuntime } from "@yuika/core";
import { isHostedDeployment } from "@yuika/core";

export function registerFlutterRoutes(app: FastifyInstance, getRt: () => YuiRuntime): void {
  /** GET /api/flutter/sdk, status Flutter SDK + snapshot job setup.
   *  hosted=true → container linux: tombol Set Up memasang chain root-free
   *  (flutter + JDK + build-tools). Lokal (win/mac) → deteksi PATH saja. */
  app.get("/api/flutter/sdk", async () => {
    const st = await getRt().flutterCheck();
    return { ...st, hosted: isHostedDeployment(), job: getRt().flutterJob() };
  });

  /** POST /api/flutter/sdk, mulai job setup build chain (idempoten:
   *  job berjalan → already). UI WAJIB konfirmasi eksplisit dulu:
   *  download ~700 MB + JDK + SDK Android build (~1 GB) ke ~/.yuika
   *  (persist di volume /data). */
  app.post("/api/flutter/sdk", async (_req, reply) => {
    const r = getRt().flutterSetupStart();
    if (!r.ok) return reply.code(409).send({ ok: false, already: true });
    return { ok: true, job: getRt().flutterJob() };
  });
}

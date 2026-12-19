// @yuika/api, Go toolchain (D168): server-side `go build`/`go run`/`go test`
// untuk project CLI/backend/services. Pola flutter.ts (D154): GET status,
// POST install dengan konfirmasi UI; job di-poll lewat GET (steps + log).
import type { FastifyInstance } from "fastify";
import type { YuiRuntime } from "@yuika/core";
import { isHostedDeployment } from "@yuika/core";

export function registerGolangRoutes(app: FastifyInstance, getRt: () => YuiRuntime): void {
  /** GET /api/golang/sdk — status toolchain + snapshot job setup.
   *  hosted=true → container linux: tombol Set Up memasang arsip resmi
   *  root-free (~70 MB) ke ~/.yuika/go/<versi>. Lokal (win/mac) → deteksi
   *  PATH saja. */
  app.get("/api/golang/sdk", async () => {
    const st = await getRt().goCheck();
    return { ...st, hosted: isHostedDeployment(), job: getRt().goJob() };
  });

  /** POST /api/golang/sdk — mulai job setup (idempoten: job berjalan →
   *  already). UI WAJIB konfirmasi eksplisit dulu: download ~70 MB ke
   *  ~/.yuika (persist di volume /data). */
  app.post("/api/golang/sdk", async (_req, reply) => {
    const r = getRt().goSetupStart();
    if (!r.ok) return reply.code(409).send({ ok: false, already: true });
    return { ok: true, job: getRt().goJob() };
  });
}

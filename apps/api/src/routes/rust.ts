// @yuika/api, Rust toolchain (D168): server-side `cargo build`/`cargo
// run`/`cargo test` untuk project CLI/services/wasm. Pola flutter.ts (D154):
// GET status, POST install dengan konfirmasi UI; job di-poll lewat GET.
import type { FastifyInstance } from "fastify";
import type { YuiRuntime } from "@yuika/core";
import { isHostedDeployment } from "@yuika/core";

export function registerRustRoutes(app: FastifyInstance, getRt: () => YuiRuntime): void {
  /** GET /api/rust/sdk — status toolchain + snapshot job setup.
   *  hosted=true → container linux: tombol Set Up memasang rustup + stable
   *  toolchain root-free (~400 MB) ke ~/.yuika/rust. Lokal (win/mac) →
   *  deteksi PATH saja. */
  app.get("/api/rust/sdk", async () => {
    const st = await getRt().rustCheck();
    return { ...st, hosted: isHostedDeployment(), job: getRt().rustJob() };
  });

  /** POST /api/rust/sdk — mulai job setup (idempoten: job berjalan →
   *  already). UI WAJIB konfirmasi eksplisit dulu: download rustup +
   *  stable toolchain ~400 MB ke ~/.yuika (persist di volume /data). */
  app.post("/api/rust/sdk", async (_req, reply) => {
    const r = getRt().rustSetupStart();
    if (!r.ok) return reply.code(409).send({ ok: false, already: true });
    return { ok: true, job: getRt().rustJob() };
  });
}

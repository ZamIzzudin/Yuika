// @yuika/api, .env boot loader .
// Next.js dulu memuat .env root via next.config.ts loadRootEnv(); proses api
// adalah Node biasa → muat DI SINI, sebelum modul @yuika/core dievaluasi (env.ts
// divalidasi zod saat import, fail-fast). Set hanya jika belum ada di proses.
// D198: YUI_ENV_PERSIST_FILE (Docker: /data/provider.env di volume yui-data)
// dimuat SETELAH .env root dan MENIMPA — file itu tulisan UI Settings terbaru
// (updateProviderSettings menulis ke sana bila env ini di-set), jadi nilai UI
// bertahan lintas rebuild container; hapus file itu untuk memaksa env
// deployment host kembali berlaku. env-file.js aman di-import lebih dulu: ia
// hanya memakai node:fs/node:path (tanpa env.ts yang fail-fast).
import fs from "node:fs";
import path from "node:path";
import { loadEnvOverride } from "@yuika/core/env-file";

export function loadRootEnv(): void {
  let dir = process.cwd();
  for (let i = 0; i < 5 && !fs.existsSync(path.join(dir, "turbo.json")); i++) dir = path.dirname(dir);
  const file = path.join(dir, ".env");
  if (!fs.existsSync(file)) return;
  loadEnvOverride(file, { override: false });
}

loadRootEnv();
// D198: persist-file UI Settings (override — lihat komentar atas).
loadEnvOverride(process.env.YUI_ENV_PERSIST_FILE?.trim() ?? "", { override: true });

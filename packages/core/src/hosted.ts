import fs from "node:fs";

/**
 * True bila API ini berjalan sebagai deployment HOSTED (web server publik /
 * container): card add-on machine-local (install gh CLI, setup SDK Android)
 * tidak boleh menawarkan aksi dari sini — loop build Actions dan QA emulator
 * jalan di mesin USER (tempat repo + Studio lokal), bukan di server.
 * Sinyal: env YUI_HOSTED=1 (docker-compose.prod) atau container Linux
 * (/.dockerenv — docker dev/prod sama-sama container).
 */
export function isHostedDeployment(): boolean {
  if (process.env.YUI_HOSTED === "1") return true;
  try {
    return fs.existsSync("/.dockerenv");
  } catch {
    return false;
  }
}

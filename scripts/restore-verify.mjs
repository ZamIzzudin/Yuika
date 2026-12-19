// P3-QUA-4: ritual uji restore backup per rilis mayor.
// Alur PENUH (bukan sekadar unit): boot api sumber (mock provider, data
// segar) → seed marker → GET /api/backup + /api/backup/script → matikan →
// jalankan yuika-restore.mjs di repo target kosong → boot api TUJUAN pada
// workspace/db hasil restore → smoke (marker terbaca kembali).
// Exit 0 = restore terbukti; nonzero = ritual gagal (jangan rilis).
// Zero-dep. Jalankan dari root repo:
//   node scripts/restore-verify.mjs
// Catat hasil di benchmarks/restore-log.md (baris per rilis mayor).
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.env.RESTORE_VERIFY_PORT ?? 3491);
const MOCK_PORT = 3299;
const BASE = `http://127.0.0.1:${PORT}`;
const MARKER = `restore-verify-${Date.now()}`;
const DIR = path.resolve(".tmp-restore");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** rm best-effort: sqlite/Windows sering terunci proses baru mati; kegagalan
 *  bersih TIDAK boleh menggagalkan verdict ritual. */
function rmSafe(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); return; } catch {}
  try { fs.renameSync(dir, dir + "-stale-" + Date.now()); } catch {}
}

async function api(p, init) {
  const r = await fetch(BASE + p, { ...init, headers: { "content-type": "application/json" } });
  if (!r.ok) throw new Error(`${p} -> ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

function startApi(env, log) {
  const child = spawn("npx", ["tsx", "apps/api/src/server.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    shell: process.platform === "win32",
  });
  child.stdout.on("data", (d) => fs.appendFileSync(log, d.toString()));
  child.stderr.on("data", (d) => fs.appendFileSync(log, d.toString()));
  return child;
}

async function waitApi(up) {
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(`${BASE}/api/personas`);
      if (r.status === 200) return;
    } catch {}
    await sleep(1000);
  }
  throw new Error(up);
}

const kill = (child) =>
  new Promise((res) => {
    if (!child || child.exitCode !== null) return res();
    child.kill();
    let n = 0;
    const iv = setInterval(() => {
      if (child.exitCode !== null || n++ > 10) {
        clearInterval(iv);
        try { child.kill("SIGKILL"); } catch {}
        res();
      }
    }, 300);
  });

// ── 1. stack sumber (data segar) ─────────────────────────────────────
rmSafe(DIR);
fs.mkdirSync(path.join(DIR, "src"), { recursive: true });
const srcEnv = {
  YUI_API_PORT: String(PORT),
  YUI_API_HOST: "127.0.0.1",
  YUI_OPENAI_BASE_URL: `http://127.0.0.1:${MOCK_PORT}/v1`,
  YUI_OPENAI_API_KEY: "x",
  YUI_MODEL: "mock-model",
  YUI_DB_PATH: path.join(DIR, "src", "load.db"),
  YUI_AUTH_DB: path.join(DIR, "src", "auth.db"),
  YUI_PORTAL_DEVICE_DB: path.join(DIR, "src", "portal-device.db"),
  YUI_WORKSPACE_DIR: path.join(DIR, "src", "ws"),
  YUI_MCP_CONFIG: "",
  YUI_LEARN: "0",
  YUI_TRACE: "0",
  YUI_LOG_LEVEL: "warn",
  YUI_EMULATOR_NO_SCRCPY: "1",
};
console.log(`[restore-verify] 1/5 boot api sumber (${BASE})…`);
const src = startApi(srcEnv, path.join(DIR, "src-api.log"));
let bundleJson = null;
try {
  await waitApi("api sumber tidak naik");
  // seed marker: project bernama unik (bundle memuat db + workspace)
  const r = await api("/api/projects", { method: "POST", body: JSON.stringify({ name: MARKER, description: "restore ritual marker" }) });
  const proj = (await r.json()).project ?? (await r.json());
  if (!proj?.id) throw new Error("gagal seed project marker");
  console.log(`[restore-verify] 2/5 marker ter-seed (project: ${MARKER})`);

  // ── 2. unduh bundle + script restore ─────────────────────────────
  bundleJson = await (await api("/api/backup")).json();
  const bundle = bundleJson;
  const scriptText = await (await api("/api/backup/script")).text();
  fs.writeFileSync(path.join(DIR, "yuika-backup.json"), JSON.stringify(bundle));
  fs.writeFileSync(path.join(DIR, "yuika-restore.mjs"), scriptText);
  const B0 = bundle.bundle ?? bundle;
  console.log(`[restore-verify] 3/5 bundle diunduh (${B0.files?.length ?? "?"} files, db: ${B0.dbRel})`);
} finally {
  await kill(src);
}

// ── 3. restore ke repo target kosong (turbo.json = penanda root) ────
const target = path.join(DIR, "target-repo");
fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(path.join(target, "turbo.json"), "{}", "utf-8");
await new Promise((resolve, reject) => {
  const p = spawn("node", [path.join(DIR, "yuika-restore.mjs")], {
    cwd: target,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  let out = "";
  p.stdout.on("data", (d) => (out += d.toString()));
  p.stderr.on("data", (d) => (out += d.toString()));
  p.stdin.write("y\n");
  p.stdin.end();
  p.on("error", reject);
  p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error("restore exit " + code + ": " + out.slice(0, 400)))));
});
console.log("[restore-verify] 4/5 script restore dijalankan di repo target (exit 0)");

// ── 4. boot api TUJUAN pada data hasil restore + smoke marker ──────
const B = bundleJson?.bundle ?? { files: [], dbRel: "workspace/load.db", workspaceRel: "workspace" }; // route: { bundle: BackupBundle }
const wsRelOf = (rel) => path.join(target, rel);
const tgtEnv = {
  ...srcEnv,
  YUI_DB_PATH: wsRelOf(B.dbRel ?? "workspace/load.db"),
  // auth/portal sengaja FRESH (bundle F2 = data project + workspace, bukan
  // akun; tanpa user = open mode) - smoke tidak butuh login.
  YUI_AUTH_DB: path.join(DIR, "tgt-auth.db"),
  YUI_PORTAL_DEVICE_DB: path.join(DIR, "tgt-portal.db"),
  YUI_WORKSPACE_DIR: wsRelOf(B.workspaceRel ?? "workspace"),
};
const tgt = startApi(tgtEnv, path.join(DIR, "tgt-api.log"));
let ok = false;
let detail = "";
try {
  await waitApi("api target (hasil restore) tidak naik");
  const list = (await (await api("/api/projects")).json()).projects ?? [];
  const found = list.some((p) => p.name === MARKER);
  detail = `projects=${list.length}, marker=${found ? "FOUND" : "MISSING"}`;
  ok = found;
} finally {
  await kill(tgt);
}
console.log(`[restore-verify] 5/5 smoke api target: ${detail}`);
rmSafe(DIR);
if (ok) {
  console.log("[restore-verify] PASS - restore terbukti end-to-end; catat di benchmarks/restore-log.md");
  process.exit(0);
}
console.error("[restore-verify] FAIL - marker hilang setelah restore; JANGAN rilis.");
process.exit(1);

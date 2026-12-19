// P1-QUA-1 mode (ii): eval persona vs PROVIDER NYATA (pra-rilis manual).
// CI tidak menjalankan ini (biaya + non-deterministik); jalankan sebelum
// tag rilis: `npx tsx scripts/persona-eval.mts --tasks 6`
// Stack: boot api FRESH (workspace/db baru) dengan env provider APA ADANYA
// (.env; TIDAK dioverride mock), lalu golden task per persona dikirim, tunggu
// turn selesai (SSE), baca artifact dari disk, skor pakai rubric yang SAMA
// dengan CI/live post-turn. Hasil + tren: benchmarks/persona-eval-trend.md.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { SCHOLAR_GOLDEN_TASKS, runPersonaEval, formatEvalReport, type PersonaEvalTask } from "../packages/core/src/personas/eval.js";

const args = process.argv.slice(2);
const flag = (name: string, def: string) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : def;
};
const PERSONA = flag("persona", "yui-scholar");
const PORT = Number(flag("port", "3591"));
const TASKS = Number(flag("tasks", "6"));
const TURN_TIMEOUT_MS = Number(flag("timeout-ms", String(8 * 60_000)));
const DIR = path.resolve(".tmp-peval-live");
const BASE = `http://127.0.0.1:${PORT}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function rmSafe(dir: string): void {
  try { fs.rmSync(dir, { recursive: true, force: true }); return; } catch {}
  try { fs.renameSync(dir, dir + "-stale-" + Date.now()); } catch {}
}

function tasksFor(persona: string, n: number): PersonaEvalTask[] {
  const all = persona === "yui-scholar" ? SCHOLAR_GOLDEN_TASKS : [];
  if (!all.length) throw new Error(`belum ada golden task utk persona ${persona} (v1: yui-scholar)`);
  return all.slice(0, n);
}

async function api(p: string, init?: RequestInit) {
  const r = await fetch(BASE + p, { ...init, headers: { "content-type": "application/json" } });
  if (!r.ok) throw new Error(`${p} -> ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json() as Promise<Record<string, unknown>>;
}

/** Tunggu turn selesai via SSE (message.done / session.error). */
async function waitTurnDone(sessionId: string, timeoutMs: number): Promise<"done" | "error" | "timeout"> {
  const ctrl = new AbortController();
  const killer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}/api/sessions/${sessionId}/stream?since=0`, { signal: ctrl.signal });
    if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let last = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return last ? "done" : "error";
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        try {
          const ev = JSON.parse(line.slice(5).trim()) as { type: string };
          last = Date.now();
          if (ev.type === "message.done") return "done";
          if (ev.type === "session.error" || ev.type === "turn.failed") return "error";
        } catch { /* baris non-JSON */ }
      }
    }
  } catch {
    return "timeout";
  } finally {
    clearTimeout(killer);
    ctrl.abort();
  }
}

// ── boot stack fresh (env provider APA ADANYA: .env real) ─────────────
rmSafe(DIR);
fs.mkdirSync(path.join(DIR, "ws"), { recursive: true });
console.log(`[persona-eval] boot api fresh (${BASE}), provider: env asli (.env), persona ${PERSONA}, tasks ${TASKS}`);
const child = spawn("npx", ["tsx", "apps/api/src/server.ts"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    YUI_API_PORT: String(PORT),
    YUI_API_HOST: "127.0.0.1",
    YUI_DB_PATH: path.join(DIR, "load.db"),
    YUI_AUTH_DB: path.join(DIR, "auth.db"),
    YUI_PORTAL_DEVICE_DB: path.join(DIR, "portal-device.db"),
    YUI_WORKSPACE_DIR: path.join(DIR, "ws"),
    YUI_MCP_CONFIG: "",
    YUI_LEARN: "0",
    YUI_TRACE: "0",
  },
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
  shell: process.platform === "win32",
});
fs.writeFileSync(path.join(DIR, "api.log"), "");
child.stdout?.on("data", (d: Buffer) => fs.appendFileSync(path.join(DIR, "api.log"), d.toString()));
child.stderr?.on("data", (d: Buffer) => fs.appendFileSync(path.join(DIR, "api.log"), d.toString()));
const kill = () =>
  new Promise<void>((res) => {
    if (child.exitCode !== null) return res();
    child.kill();
    // shell:true (wajib utk npx di Windows) membuat PID = wrapper cmd;
    // kill tree agar server tidak jadi orphan (terjadi saat validasi: skor
    // sudah tercatat tapi process hang + sqlite ter-lock).
    if (process.platform === "win32" && child.pid) {
      try {
        spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      } catch { /* best effort */ }
    }
    let n = 0;
    const iv = setInterval(() => {
      if (child.exitCode !== null || n++ > 10) { clearInterval(iv); res(); }
    }, 300);
  });

try {
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(`${BASE}/api/personas`);
      if (r.status === 200) break;
    } catch {}
    await sleep(1000);
  }
  // project + roster persona
  const proj = (await api("/api/projects", { method: "POST", body: JSON.stringify({ name: `persona-eval ${new Date().toISOString()}`, description: "P1-QUA-1 live eval" }) })) as { project?: { id: string } };
  const projectId = proj.project?.id;
  if (!projectId) throw new Error("gagal buat project");
  await api(`/api/projects/${projectId}/roster`, { method: "PUT", body: JSON.stringify({ roster: [{ personaId: PERSONA, role: "eval", phases: [], mcp: [] }] }) });

  const tasks = tasksFor(PERSONA, TASKS);
  const written: string[] = [];
  for (const task of tasks) {
    console.log(`[persona-eval] task ${task.id}: kirim prompt…`);
    const { sessionId } = (await api("/api/sessions", { method: "POST", body: JSON.stringify({ personaId: PERSONA, projectId }) })) as { sessionId: string };
    // stream dibuka SEBELUM message agar event turn tidak terlewat
    const doneP = waitTurnDone(sessionId, TURN_TIMEOUT_MS);
    await sleep(300);
    await api(`/api/sessions/${sessionId}/message`, { method: "POST", body: JSON.stringify({ text: task.prompt }) });
    const verdict = await doneP;
    console.log(`[persona-eval] task ${task.id}: turn ${verdict}`);
    written.push(task.expectPath);
    await sleep(500);
  }

  // baca artifact dari workspace project + skor (rubric sama dengan CI)
  const projectRoot = path.join(DIR, "ws", "projects", projectId);
  const report = runPersonaEval(tasks, (rel) => {
    try {
      return fs.readFileSync(path.join(projectRoot, rel), "utf-8");
    } catch {
      return null;
    }
  });
  console.log("\n" + formatEvalReport(report));
  const line = `| ${new Date().toISOString().slice(0, 10)} | ${PERSONA} | live (.env provider) | ${report.passed}/${report.total} | skor ${report.score} |`;
  const trendPath = path.resolve("benchmarks/persona-eval-trend.md");
  fs.appendFileSync(trendPath, line + "\n");
  console.log(`\n[persona-eval] tren dicatat: benchmarks/persona-eval-trend.md`);
  process.exitCode = report.score === 100 ? 0 : 1; // pra-rilis: <100 = bahas dulu
} catch (e) {
  console.error("[persona-eval] GAGAL:", e instanceof Error ? e.message : e);
  process.exitCode = 2;
} finally {
  await kill();
  rmSafe(DIR);
  // SSE reader + pipe child bisa menahan event loop hidup setelah main
  // selesai (terjadi saat validasi live) - exit eksplisit dengan kode hasil.
  process.exit(process.exitCode ?? 0);
}

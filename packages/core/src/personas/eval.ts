// @yuika/core, P1-QUA-1: eval harness persona (v1: Scholar).
// Golden task = prompt + artifact yang DIHARAPKAN + kriteria rubric
// deterministik (personas/rubric.ts — satu definisi kriteria, dipakai juga
// live pasca-turn). Dua mode:
//   (i) mock provider (CI, deterministik): persona loop menulis file via
//       write_file script; skor mengukur WIRING (toolset, routing path,
//       routing approval) + rubric — regression guard jalur artifact.
//   (ii) provider nyata (pra-rilis manual, scripts/persona-eval.mjs):
//       skor mengukur OUTPUT persona sungguhan; dicatat ke trend log.
// v1: 6 golden task Scholar (target plan 20-50, bertahap per rilis).
import type { RubricCriterion } from "./rubric.js";
import { checkArtifact } from "./rubric.js";

export interface PersonaEvalTask {
  id: string;
  personaId: string;
  prompt: string;
  /** Path relatif workspace yang diharapkan ter-tulis. */
  expectPath: string;
  /** Kriteria tambahan di luar rubric default path itu. */
  extraCriteria?: RubricCriterion[];
}

export interface PersonaEvalTaskResult {
  id: string;
  pass: boolean;
  /** null bila file tidak ada sama sekali. */
  found: boolean;
  checks: Array<{ item: string; status: string; note?: string }>;
}

export interface PersonaEvalReport {
  personaId: string;
  tasks: PersonaEvalTaskResult[];
  passed: number;
  total: number;
  score: number;
}

/** Golden tasks Scholar v1: laporan riset + memo + pembanding + risiko +
 *  visual (diagram) + sintesis multi-sumber. Deterministik kriterianya,
 *  bahasa prompt sama seperti permintaan user nyata. */
export const SCHOLAR_GOLDEN_TASKS: PersonaEvalTask[] = [
  {
    id: "sch-report",
    personaId: "yui-scholar",
    prompt: "Riset singkat pasar voice AI 2026, tulis laporan reports/voice-ai.md dengan sumber ter-rujuk.",
    expectPath: "reports/voice-ai.md",
  },
  {
    id: "sch-memo",
    personaId: "yui-scholar",
    prompt: "Tulis memo eksekutif dua halaman tentang trade-off fine-tuning vs RAG utk startup, simpan reports/ft-vs-rag.md.",
    expectPath: "reports/ft-vs-rag.md",
  },
  {
    id: "sch-compare",
    personaId: "yui-scholar",
    prompt: "Bandingkan 3 engine TTS open source (licence, kualitas, latensi) dalam laporan reports/tts-compare.md dengan tabel.",
    expectPath: "reports/tts-compare.md",
  },
  {
    id: "sch-risk",
    personaId: "yui-scholar",
    prompt: "Susun daftar risiko regulasi AI di Asia Tenggara utk produk kita, tulis reports/sea-ai-risk.md.",
    expectPath: "reports/sea-ai-risk.md",
  },
  {
    id: "sch-diagram",
    personaId: "yui-scholar",
    prompt: "Buat diagram alur pipeline data riset kita sebagai reports/pipeline.diagram.json (format diagram Yuika).",
    expectPath: "reports/pipeline.diagram.json",
  },
  {
    id: "sch-synthesis",
    personaId: "yui-scholar",
    prompt: "Sintesis tiga angle (teknis, bisnis, legal) topik agent-to-agent protocol jadi satu laporan reports/a2a-synthesis.md.",
    expectPath: "reports/a2a-synthesis.md",
  },
];

/** Skor satu task terhadap artifact yang benar-benar ada di disk.
 *  `readFile` = injectable (mock mode: file hasil loop; live: baca fs). */
function scoreTask(
  task: PersonaEvalTask,
  readFile: (relPath: string) => string | null,
): PersonaEvalTaskResult {
  const content = readFile(task.expectPath);
  if (content === null) {
    return { id: task.id, pass: false, found: false, checks: [{ item: `${task.expectPath}: ada`, status: "fail", note: "file tidak ditemukan" }] };
  }
  const checks = checkArtifact(task.personaId, task.expectPath, content);
  const extra = (task.extraCriteria ?? [])
    .map((c) => c.check({ personaId: task.personaId, path: task.expectPath, content }))
    .filter((r): r is NonNullable<typeof r> => r !== null);
  const all = [...checks, ...extra];
  const pass = all.every((c) => c.status !== "fail");
  return { id: task.id, pass, found: true, checks: all.map(({ item, status, note }) => ({ item, status, note })) };
}

/** Jalankan seluruh golden task persona. */
export function runPersonaEval(
  tasks: PersonaEvalTask[],
  readFile: (relPath: string) => string | null,
): PersonaEvalReport {
  const results = tasks.map((t) => scoreTask(t, readFile));
  const passed = results.filter((r) => r.pass).length;
  return {
    personaId: tasks[0]?.personaId ?? "-",
    tasks: results,
    passed,
    total: results.length,
    score: results.length ? Math.round((passed / results.length) * 100) : 0,
  };
}

/** Cetak ringkas (script live/manual + log trend). */
export function formatEvalReport(r: PersonaEvalReport): string {
  const lines = [
    `persona ${r.personaId}: ${r.passed}/${r.total} lulus (skor ${r.score})`,
    ...r.tasks.map((t) => {
      const fails = t.checks.filter((c) => c.status === "fail").map((c) => `${c.item}${c.note ? ` (${c.note})` : ""}`);
      return `  ${t.pass ? "PASS" : "FAIL"} ${t.id}${t.found ? "" : " [file hilang]"}${fails.length ? `\n    ${fails.join("\n    ")}` : ""}`;
    }),
  ];
  return lines.join("\n");
}

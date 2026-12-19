// @yuika/core, P1-QUA-5 + P1-QUA-1: rubric artifact deterministik.
// Validator ringan pasca-turn: file yang persona tulis (reports/docs md,
// .diagram.json) diperiksa kriteria objektif (struktur heading, house style
// tanpa emoji/em-dash, sumber ter-rujuk, rentang panjang, tanpa secret, JSON
// valid). Hasil = event `qa.check` (non-blocking, muncul di tab Logs) —
// feedback implisit utk iterasi persona + angka kualitas utk user.
// Dipakai JUGA oleh eval harness persona (personas/eval.ts) — satu definisi
// kriteria, dua pemakai: observability live + skor golden task.
import { parseDiagramDoc } from "../diagram/model.js";
import { redactSecrets } from "../redact.js";

export interface RubricCheckResult {
  item: string;
  status: "pass" | "fail" | "warn";
  note?: string;
}

export interface RubricCtx {
  personaId: string;
  /** Path relatif workspace (mis. reports/tts.md). */
  path: string;
  content: string;
}

export interface RubricCriterion {
  id: string;
  description: string;
  check: (ctx: RubricCtx) => RubricCheckResult | null;
}

const res = (ctx: RubricCtx, id: string, status: RubricCheckResult["status"], note?: string): RubricCheckResult => ({
  item: `${ctx.path}: ${id}`,
  status,
  note,
});

// ── Kriteria dasar (deterministik, tanpa model) ─────────────────────────────

/** Struktur: minimal N heading markdown (`#`..`###`). */
export const hasHeadings = (min: number): RubricCriterion => ({
  id: `headings>=${min}`,
  description: `dokumen punya >= ${min} heading markdown`,
  check: (ctx) => {
    const n = (ctx.content.match(/^#{1,3} .+/gm) ?? []).length;
    return res(ctx, `headings>=${min}`, n >= min ? "pass" : "fail", `ditemukan ${n}`);
  },
});

/** House style: tanpa emoji (aturan produk Yuika). */
export const noEmoji: RubricCriterion = {
  id: "no-emoji",
  description: "tanpa emoji",
  check: (ctx) => {
    const emoji = ctx.content.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu);
    return emoji ? res(ctx, "no-emoji", "fail", `emoji: ${[...new Set(emoji)].slice(0, 5).join(" ")}`) : res(ctx, "no-emoji", "pass");
  },
};

/** House style: tanpa em dash (aturan copy UI/README/docs Yuika). */
export const noEmDash: RubricCriterion = {
  id: "no-em-dash",
  description: "tanpa em dash",
  check: (ctx) =>
    ctx.content.includes("\u2014")
      ? res(ctx, "no-em-dash", "fail", "karakter — ditemukan (pakai koma/titik dua)")
      : res(ctx, "no-em-dash", "pass"),
};

/** Riset: minimal N URL sumber (http/https) ter-rujuk di dokumen. */
export const hasSourceUrls = (min: number): RubricCriterion => ({
  id: `sources>=${min}`,
  description: `minimal ${min} URL sumber`,
  check: (ctx) => {
    const n = (ctx.content.match(/https?:\/\/[^\s)\]]+/g) ?? []).length;
    return res(ctx, `sources>=${min}`, n >= min ? "pass" : "fail", `ditemukan ${n}`);
  },
});

/** Sanity panjang (kata): terlalu pendek = bukan laporan, terlalu panjang = padding. */
export const wordRange = (lo: number, hi: number): RubricCriterion => ({
  id: `words ${lo}-${hi}`,
  description: `panjang ${lo}-${hi} kata`,
  check: (ctx) => {
    const n = ctx.content.trim().split(/\s+/).filter(Boolean).length;
    const ok = n >= lo && n <= hi;
    return res(ctx, `words ${lo}-${hi}`, ok ? "pass" : n < lo ? "fail" : "warn", `${n} kata`);
  },
});

/** Keamanan: artifact TIDAK boleh memuat secret bentuk-baku (test redaksi). */
export const noSecrets: RubricCriterion = {
  id: "no-secrets",
  description: "tanpa secret bentuk-baku",
  check: (ctx) => {
    const redacted = redactSecrets(ctx.content);
    return redacted === ctx.content
      ? res(ctx, "no-secrets", "pass")
      : res(ctx, "no-secrets", "fail", "nilai terlihat seperti kunci/token (redaksi mengubahnya)");
  },
};

/** Diagram: .diagram.json valid ter-parse (skema zod). */
export const diagramValid: RubricCriterion = {
  id: "diagram-valid",
  description: "JSON diagram valid (skema yui-diagram)",
  check: (ctx) => {
    const r = parseDiagramDoc(ctx.content);
    return r.ok ? res(ctx, "diagram-valid", "pass", `${r.doc.nodes.length} node`) : res(ctx, "diagram-valid", "fail", r.errors.slice(0, 2).join("; "));
  },
};

// ── Rubric per jenis artifact ───────────────────────────────────────────────

/** Pilih kriteria untuk sebuah file yang baru ditulis persona.
 *  v1: laporan md (reports/ + docs/) + diagram. Persona riset (scholar)
 *  wajib sumber ter-rujuk. */
export function rubricForArtifact(personaId: string, relPath: string): RubricCriterion[] {
  const lower = relPath.toLowerCase();
  if (lower.endsWith(".diagram.json")) return [diagramValid, noSecrets];
  if (!lower.endsWith(".md")) return []; // v1: hanya md + diagram
  const isReport = lower.startsWith("reports/") || lower.startsWith("docs/");
  if (!isReport) return [];
  const base: RubricCriterion[] = [hasHeadings(2), noEmoji, noEmDash, noSecrets, wordRange(120, 6_000)];
  if (personaId === "yui-scholar") base.push(hasSourceUrls(1)); // laporan riset wajib rujukan
  return base;
}

/** Jalankan rubric satu artifact. */
export function checkArtifact(personaId: string, relPath: string, content: string): RubricCheckResult[] {
  return rubricForArtifact(personaId, relPath)
    .map((c) => c.check({ personaId, path: relPath, content }))
    .filter((r): r is RubricCheckResult => r !== null);
}

/** Nama tool yang menulis file artifact (dipantau pasca-turn). */
export const ARTIFACT_WRITE_TOOLS = new Set(["write_file", "diagram_write"]);

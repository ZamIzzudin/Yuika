// @yuika/core, D227: photo comparison via vision (F7 sisa terakhir).
// Perbandingan render vs FOTO REFERENSI NYATA - bagian pipeline yang
// D187 tandai unavailable (colorAndMaterial, majorGeometry, details)
// karena foto nyata punya lighting/proyeksi/antialiasing beda dan
// TIDAK bisa dinilai piksel-deterministik (spec 10.1 melarang
// pura-pura pixel-perfect). Dinilai model vision dengan kontrak JSON
// ketat; skor = ESTIMASI MODEL (assessedBy "vision"), bukan pengukuran
// - cek geometri deterministik tetap milik compare.ts/asset3d_eval.
// Modul murni: prompt + parser + pemanggilan provider. fs/patch tool
// hidup di tools/reference-tools.ts.
import type { ChatRequest, ImageBlock, InternalMessage, ProviderAdapter, ProviderChunk } from "../provider/adapter.js";

/** Metrik yang diminta ke judge (urutan = urutan penyajian di prompt). */
export const PHOTO_METRICS = ["silhouette", "proportions", "components", "details", "colors"] as const;
export type PhotoMetric = (typeof PHOTO_METRICS)[number];

export interface PhotoComparisonReport {
  referencePhoto: string;
  sculptPath: string;
  renderView: { az: number; el: number };
  /** Jujur: nilai adalah estimasi model vision, bukan pengukuran. */
  assessedBy: "vision";
  model: string;
  /** 0..100 per metrik (clamped, rounded). */
  scores: Record<PhotoMetric, number>;
  /** Kalimat penilaian judge per metrik (string bebas). */
  notes: Record<PhotoMetric, string>;
  /** Sudut pandang foto menurut judge (string bebas, jujur). */
  viewpoint: string;
  /** Metrik terburuk (deterministik dari scores, bukan klaim model). */
  worst: PhotoMetric;
  recommendation: "pass" | "refine" | "manual_review";
}

/** Sistem judge: Inggris, ketat, jujur soal lighting/camera. */
export const PHOTO_JUDGE_SYSTEM = [
  "You are a strict 3D asset comparison judge.",
  "You receive two images: image 1 is a reference photo of a real object,",
  "image 2 is a deterministic studio render of a 3D model built to match it.",
  "Rules:",
  "- First state the photo viewpoint (angle you estimate the photo was taken from).",
  "- Compare FORM first: silhouette (outline shape), proportions (size ratios between parts),",
  "components (count/placement of parts). Then surface details (feature-level shapes).",
  "Then colors (approximate only: lighting differs between photo and render; never let",
  "lighting differences alone drop the colors score below 40 unless hues themselves differ).",
  "- Score each metric 0..100. 100 only for an exact match. Be conservative: partial",
  "agreement is 40..70, clear mismatch is below 40.",
  "- Notes must be specific (which part, which ratio), never generic.",
  "- Do not guess details you cannot see; say so in the note instead.",
  "Respond with ONLY a JSON object, no markdown fence, no prose:",
  '{"viewpoint":"...","scores":{"silhouette":0,"proportions":0,"components":0,"details":0,"colors":0},"notes":{"silhouette":"...","proportions":"...","components":"...","details":"...","colors":"..."}}',
].join("\n");

/** Prompt user: identifikasi gambar + sudut render + kontrak output. */
export function buildPhotoComparisonPrompt(meta: {
  referencePhoto: string;
  sculptPath: string;
  az: number;
  el: number;
}): string {
  return [
    `Reference photo: image 1 (file "${meta.referencePhoto}").`,
    `Studio render of the model built from "${meta.sculptPath}": image 2 (camera azimuth ${meta.az} degrees, elevation ${meta.el} degrees, neutral studio lighting, flat background).`,
    "Judge how well the rendered model matches the reference photo and respond with the JSON object exactly as instructed.",
  ].join("\n");
}

/** Ambil substring JSON pertama (objek terluas): fence ```json atau {..}. */
function extractJson(text: string): string | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced !== null ? fenced[1]! : text;
  const start = body.indexOf("{");
  if (start < 0) return null;
  // scan brace berpasangan (string-aware) supaya objek bersarang utuh.
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < body.length; i++) {
    const ch = body[i]!;
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return body.slice(start, i + 1);
    }
  }
  return null;
}

function clampScore(x: unknown): number | undefined {
  const n = typeof x === "number" ? x : Number(x);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Parse respons judge -> draft skor (tanpa meta render; pemanggil menambah). */
export function parsePhotoComparison(
  text: string,
): { scores: Record<PhotoMetric, number>; notes: Record<PhotoMetric, string>; viewpoint: string } | { error: string } {
  const raw = extractJson(text);
  if (raw === null) return { error: "vision judge returned no JSON object" };
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { error: "vision judge returned invalid JSON" };
  }
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    return { error: "vision judge JSON is not an object" };
  }
  const o = obj as Record<string, unknown>;
  const rawScores = o.scores;
  const rawNotes = o.notes;
  if (rawScores === null || typeof rawScores !== "object" || Array.isArray(rawScores)) {
    return { error: "vision judge JSON missing scores object" };
  }
  if (rawNotes === null || typeof rawNotes !== "object" || Array.isArray(rawNotes)) {
    return { error: "vision judge JSON missing notes object" };
  }
  const scores = {} as Record<PhotoMetric, number>;
  const notes = {} as Record<PhotoMetric, string>;
  for (const m of PHOTO_METRICS) {
    const s = clampScore((rawScores as Record<string, unknown>)[m]);
    if (s === undefined) return { error: `vision judge score "${m}" is missing or not a finite number` };
    scores[m] = s;
    const n = (rawNotes as Record<string, unknown>)[m];
    notes[m] = typeof n === "string" ? n : "";
  }
  const viewpoint = typeof o.viewpoint === "string" && o.viewpoint.trim().length > 0 ? o.viewpoint.trim() : "not stated";
  return { scores, notes, viewpoint };
}

/** Rekomendasi deterministik dari skor (bukan klaim model; ambang sejajar compare.ts: >=80 pass, >=50 refine). */
export function photoRecommendation(scores: Record<PhotoMetric, number>): { worst: PhotoMetric; recommendation: PhotoComparisonReport["recommendation"] } {
  let worst: PhotoMetric = PHOTO_METRICS[0]!;
  for (const m of PHOTO_METRICS) {
    if (scores[m]! < scores[worst]!) worst = m;
  }
  const low = scores[worst]!;
  return { worst, recommendation: low >= 80 ? "pass" : low >= 50 ? "refine" : "manual_review" };
}

/**
 * Jalankan pemanggilan vision: dua image block (foto dulu, render
 * kemudian) + kontrak JSON. Mengembalikan report penuh atau error
 * jujur (string Inggris). Tidak menyentuh fs; tidak me-meter usage
 * (biaya provider vision dicatat loop utama, bukan di sini).
 */
export async function runPhotoComparison(
  vision: { provider: ProviderAdapter; model: string },
  blocks: { photo: ImageBlock; render: ImageBlock },
  meta: { referencePhoto: string; sculptPath: string; az: number; el: number },
  signal?: AbortSignal,
): Promise<PhotoComparisonReport | { error: string }> {
  const messages: InternalMessage[] = [
    { role: "system", content: PHOTO_JUDGE_SYSTEM },
    { role: "user", content: buildPhotoComparisonPrompt(meta), images: [blocks.photo, blocks.render] },
  ];
  const req: ChatRequest = { model: vision.model, messages, tools: [], ...(signal ? { signal } : {}) };
  let text = "";
  try {
    const done = await vision.provider.chatStream(req, (c: ProviderChunk) => {
      if (c.type === "text_delta") text += c.delta;
    });
    if (text.length === 0 && done.text.length > 0) text = done.text;
  } catch (err) {
    return { error: `vision judge call failed: ${err instanceof Error ? err.message : String(err)}` };
  }
  const parsed = parsePhotoComparison(text);
  if ("error" in parsed) return { error: parsed.error };
  const { worst, recommendation } = photoRecommendation(parsed.scores);
  return {
    referencePhoto: meta.referencePhoto,
    sculptPath: meta.sculptPath,
    renderView: { az: meta.az, el: meta.el },
    assessedBy: "vision",
    model: vision.model,
    scores: parsed.scores,
    notes: parsed.notes,
    viewpoint: parsed.viewpoint,
    worst,
    recommendation,
  };
}

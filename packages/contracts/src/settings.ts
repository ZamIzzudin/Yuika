// @yuika/contracts, Settings (UI Pengaturan): provider & model (swap panas),
// fondasi seksi setelan lain (API key, fallback model, dst).
import { z } from "zod";

/** GET /api/settings/provider, config aktif (key TIDAK pernah dikirim penuh). */
export const ProviderKindSchema = z.enum(["openai-compat", "anthropic", "gemini"]);
export type ProviderKind = z.infer<typeof ProviderKindSchema>;

/** D184: provider VISION terpisah - turn ber-lampiran gambar dirutekan ke
 *  sini (kind/baseUrl/model sendiri). Kosong = mati (model utama menangani
 *  gambar apa adanya, bila vision-capable). */
export const VisionProviderSettings = z.object({
  kind: ProviderKindSchema.default("openai-compat"),
  baseUrl: z.string().default(""),
  model: z.string().default(""),
  hasApiKey: z.boolean().default(false),
  keyPreview: z.string().default(""),
});
export type VisionProviderSettings = z.infer<typeof VisionProviderSettings>;

export const ProviderSettings = z.object({
  kind: ProviderKindSchema.default("openai-compat"),
  baseUrl: z.string(),
  model: z.string(),
  fallbackModel: z.string().default(""),
 /** model aux (tugas ringan, learn nudge); kosong = model utama. */
  auxModel: z.string().default(""),
  hasApiKey: z.boolean(),
  keyPreview: z.string(),
  /** D184: slot vision (opsional - GET selalu mengirim objek, kosong = mati). */
  vision: VisionProviderSettings.default({ kind: "openai-compat", baseUrl: "", model: "", hasApiKey: false, keyPreview: "" }),
});
export type ProviderSettings = z.infer<typeof ProviderSettings>;

/** PUT /api/settings/provider, field kosong/undefined = tidak diubah. */
/** D184: update slot vision. baseUrl/model null/kosong = HAPUS (vision
 *  mati); apiKey di-omit = keep. */
export const UpdateVisionProviderRequest = z.object({
  kind: ProviderKindSchema.optional(),
  baseUrl: z.string().max(500).nullable().optional(),
  apiKey: z.string().min(8).max(400).optional(),
  model: z.string().max(200).nullable().optional(),
});
export type UpdateVisionProviderRequest = z.infer<typeof UpdateVisionProviderRequest>;

export const UpdateProviderSettingsRequest = z.object({
  kind: ProviderKindSchema.optional(),
  baseUrl: z.string().url().max(500).optional(),
  apiKey: z.string().min(8).max(400).optional(),
  model: z.string().min(1).max(200).optional(),
  /** String kosong = hapus fallback. */
  fallbackModel: z.string().max(200).nullable().optional(),
 /** model aux, null/kosong = pakai model utama. */
  auxModel: z.string().max(200).nullable().optional(),
 /** D184: slot vision (opsional, semantic sama blok utama). */
  vision: UpdateVisionProviderRequest.optional(),
});
export type UpdateProviderSettingsRequest = z.infer<typeof UpdateProviderSettingsRequest>;

/** P1-MDL: override model per persona (UI Settings), sumber router model. */
export const ModelOverrideEntry = z.object({
  model: z.string().optional(),
  fallback: z.string().optional(),
});
export type ModelOverrideEntry = z.infer<typeof ModelOverrideEntry>;

/** GET /api/settings/models, default + override per persona + daftar persona. */
export const ModelRoutes = z.object({
  defaultModel: z.string(),
  defaultFallback: z.string(),
  overrides: z.record(z.string(), ModelOverrideEntry),
  personas: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type ModelRoutes = z.infer<typeof ModelRoutes>;

/** PUT /api/settings/models, {personaId, model?, fallback?} (string kosong = hapus). */
export const UpdateModelRouteRequest = z.object({
  personaId: z.string().min(1),
  model: z.string().optional(),
  fallback: z.string().optional(),
});
export type UpdateModelRouteRequest = z.infer<typeof UpdateModelRouteRequest>;

/** harga per model, dasar indikator biaya dari metering .
 *  perMillion = harga per 1.000.000 token; 0/absen = biaya tak dihitung (jujur). */
export const ModelPrice = z.object({
  inputPerMillion: z.number().nonnegative().default(0),
  outputPerMillion: z.number().nonnegative().default(0),
  currency: z.enum(["USD", "IDR"]).default("USD"),
});
export type ModelPrice = z.infer<typeof ModelPrice>;
/** key = nama model persis (mis. "glm/glm-5.1"). */
export const PriceBook = z.record(z.string(), ModelPrice);
export type PriceBook = z.infer<typeof PriceBook>;

/** PUT /api/settings/models/prices, upsert satu model (string kosong tak mungkin; hapus via nol). */
export const UpdateModelPriceRequest = z.object({
  model: z.string().min(1),
  price: ModelPrice,
});
export type UpdateModelPriceRequest = z.infer<typeof UpdateModelPriceRequest>;

/** hasil smoke test satu model (tool-call 2 langkah minimal). */
export const ModelSmokeResult = z.object({
  model: z.string(),
  ok: z.boolean(),
  latencyMs: z.number().int(),
  error: z.string().nullable().default(null),
});
export type ModelSmokeResult = z.infer<typeof ModelSmokeResult>;

/** GET/POST /api/settings/provider/smoke, status terakhir / jalankan ulang. */
export const ModelSmokeResponse = z.object({
  running: z.boolean(),
  results: z.array(ModelSmokeResult),
});
export type ModelSmokeResponse = z.infer<typeof ModelSmokeResponse>;

/** Mode approval (fix dev-10 user: approval kedaluwarsa → turn terasa stuck).
 *  "auto" = write_file & run_command disetujui otomatis (mode cepat alur
 *  tulis+jalankan kode); tool lain tetap minta persetujuan. */
export const ApprovalModeSetting = z.enum(["ask", "auto"]);
export type ApprovalModeSetting = z.infer<typeof ApprovalModeSetting>;

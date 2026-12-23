// @yuika/core, D233: Video Studio Batch A — dokumen `.video.json`
// (code-to-video: dokumen deklaratif DIRENDER menjadi video, bukan
// timeline editor GUI). Filosofi sama dengan diagram/sculpt: dokumen
// JSON divalidasi ketat (zod), render deterministik function-of-t di
// web, persona = satu-satunya penulis (read-only bagi user).
//
// Konvensi storyboard-first (keputusan user): storyboard = file
// `.diagram.json` TERPISah (tab Diagram + lint + attach D229 jalan
// gratis), scene video merefer node storyboard via `storyboardNodeId`
// (shared scene ID — review dua arah: klik node storyboard ATAU section
// video resolve ke scene sama; attach section = Batch C).
//
// Batch A: scene statis per rentang waktu + kinetic text + image +
// caption + track voice-over (teks; TTS = Batch D). Keyframe 3D +
// pipeline multi-persona (delegasi Pierre/Poe) = Batch B.
import { z } from "zod";

const ID_RE = /^[a-z0-9][a-z0-9-]{0,38}$/;
const HEX_RE = /^#[0-9a-f]{6}$/;

const TEXT_MAX = 240;

/** Visual sebuah scene — v0: kinetic text / image (chart-ref + 3D = Batch B+). */
const kineticVisual = z.object({
  kind: z.literal("kinetic-text"),
  /** 1-4 baris; fade+rise per baris, stagger deterministik. */
  lines: z.array(z.string().min(1).max(90)).min(1).max(4),
  /** emphasis utk baris pertama (judul besar). */
  emphasis: z.enum(["none", "title", "quote"]).default("none"),
});

const imageVisual = z.object({
  kind: z.literal("image"),
  /** path relatif workspace (pola image node diagram). */
  path: z.string().min(1).max(300),
  fit: z.enum(["cover", "contain"]).default("contain"),
  /** caption gambar opsional (chips bawah). */
  credit: z.string().max(90).optional(),
});

const Visual = z.discriminatedUnion("kind", [kineticVisual, imageVisual]);

const Scene = z.object({
  id: z.string().regex(ID_RE, "scene id: lowercase, angka, strip"),
  title: z.string().min(1).max(80),
  /** detik sejak awal video; rentang [t0, t1). */
  t0: z.number().min(0).max(600),
  t1: z.number().min(0.2).max(600),
  /** shared ID ke node storyboard (.diagram.json terpisah). */
  storyboardNodeId: z.string().min(1).max(60).optional(),
  background: z.string().regex(HEX_RE).default("#101418"),
  visual: Visual,
  /** subtitle bawah (selalu tampil sepanjang scene). */
  caption: z.string().max(120).optional(),
  /** naskah voice-over (TTS Batch D; kini indikator + lint pacing). */
  voice: z
    .object({
      text: z.string().min(1).max(600),
      /** petunjuk delivery utk TTS nanti. */
      tone: z.enum(["neutral", "calm", "energetic"]).default("neutral"),
    })
    .optional(),
});

export const VideoDoc = z
  .object({
    format: z.literal("yui-video"),
    version: z.literal(1),
    title: z.string().min(1).max(120),
    description: z.string().max(400).optional(),
    /** fps hanya metadata (preview render on-demand); 8..60. */
    fps: z.number().int().min(8).max(60).default(30),
    size: z
      .object({ w: z.number().int().min(320).max(3840), h: z.number().int().min(240).max(2160) })
      .default({ w: 1280, h: 720 }),
    scenes: z.array(Scene).min(1).max(40),
  })
  .superRefine((doc, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < doc.scenes.length; i++) {
      const s = doc.scenes[i]!;
      if (seen.has(s.id)) {
        ctx.addIssue({ code: "custom", path: ["scenes", i, "id"], message: `duplicate scene id: ${s.id}` });
      }
      seen.add(s.id);
      if (s.t1 <= s.t0) {
        ctx.addIssue({
          code: "custom",
          path: ["scenes", i, "t1"],
          message: `scene ${s.id}: t1 must be greater than t0`,
        });
      }
      if (s.visual.kind === "kinetic-text" && s.visual.lines.join("").length > TEXT_MAX) {
        ctx.addIssue({
          code: "custom",
          path: ["scenes", i, "visual"],
          message: `scene ${s.id}: total kinetic text exceeds ${TEXT_MAX} chars`,
        });
      }
    }
    // Overlap = error: dua scene di waktu sama → render ambigu.
    const sorted = [...doc.scenes].sort((a, b) => a.t0 - b.t0);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const cur = sorted[i]!;
      if (cur.t0 < prev.t1) {
        ctx.addIssue({
          code: "custom",
          path: ["scenes"],
          message: `scenes ${prev.id} and ${cur.id} overlap in time (${prev.t1}s vs ${cur.t0}s)`,
        });
      }
    }
  });

export type VideoDoc = z.infer<typeof VideoDoc>;
export type VideoScene = z.infer<typeof Scene>;
export type VideoVisual = z.infer<typeof Visual>;

/** Durasi total (detik) = akhir scene terakhir. */
export function videoDuration(doc: VideoDoc): number {
  return Math.max(...doc.scenes.map((s) => s.t1));
}

/** Parse + validasi penuh; result style diagram ({ok,doc}|{ok,errors})
 *  supaya UI/tool menampilkan error terstruktur, bukan exception. */
export function parseVideoDoc(
  raw: string,
): { ok: true; doc: VideoDoc } | { ok: false; errors: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    return { ok: false, errors: [`JSON tidak valid: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const parsed = VideoDoc.safeParse(json);
  if (!parsed.success) {
    const errors = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    return { ok: false, errors };
  }
  return { ok: true, doc: parsed.data };
}

/** Scene aktif pada t (null saat gap antar scene — background kosong). */
export function sceneAt(doc: VideoDoc, t: number): VideoScene | null {
  for (const s of doc.scenes) {
    if (t >= s.t0 && t < s.t1) return s;
  }
  return null;
}

/** Progres lokal scene 0..1 (0 di luar scene). */
export function sceneProgress(s: VideoScene, t: number): number {
  const d = s.t1 - s.t0;
  if (d <= 0) return 0;
  return Math.max(0, Math.min(1, (t - s.t0) / d));
}

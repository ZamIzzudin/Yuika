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
// caption + track voice-over (teks; TTS = Batch D).
// Batch B (D234): motion keyframe per scene (pan/zoom, grammar sama
// dengan sculpt keys[{t,value,ease}] D219/D223) + gate storyboard di
// tool (cross-file, lihat video-tools) + pipeline crew paralel
// (dokumen persona/skill; mekanik = delegate_task + Promise.all loop).
// D235 (B2): visual kind "sculpt" — scene 3D dari file .sculpt +
// anim track sinkron jam video + camera shot per scene.
import { z } from "zod";

const ID_RE = /^[a-z0-9][a-z0-9-]{0,38}$/;
const HEX_RE = /^#[0-9a-f]{6}$/;

const TEXT_MAX = 240;

/** Mode easing keyframe — identik keluarga sculpt (D223). */
export const MOTION_EASE_MODES = ["linear", "in", "out", "inout"] as const;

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

// D235 (Batch B2): scene 3D = file .sculpt TERPISAH di workspace
// (pola storyboard-first: video doc REFERENSI aset, tidak menanam).
// Player mengevaluasi kernel sculpt yang sama (invariant "preview =
// export") + memutar track anim sinkron JAM VIDEO (function-of-t,
// deterministik — scrub maju/mundur aman). Anim/camera diovalidasi
// cross-file oleh video_write (gate, pola storyboard D234).
const sculptVisual = z.object({
  kind: z.literal("sculpt"),
  /** path .sculpt relatif workspace (mis. assets/hero.sculpt). */
  path: z.string().min(1).max(300),
  /** nama track anim sculpt yang dimainkan selama scene (opsional;
   *  tanpa ini scene menampilkan rest pose). */
  anim: z.string().min(1).max(60).optional(),
  /** framing kamera deterministik per scene (default az 35, el 18,
   *  dist auto-frame). Derajat; dist = multiplier jarak auto-frame. */
  camera: z
    .object({
      az: z.number().min(-360).max(360).optional(),
      el: z.number().min(-89).max(89).optional(),
      dist: z.number().min(0.2).max(8).optional(),
    })
    .optional(),
});

const Visual = z.discriminatedUnion("kind", [kineticVisual, imageVisual, sculptVisual]);

// ---- D234: motion keyframe (function-of-t, deterministik) ----
// t = detik LOKAL dari awal scene (key pertama biasanya t:0).
// value: panX/panY = fraksi ukuran frame (0.1 = 10% lebar); zoom =
// skala (1 = tanpa zoom). Ease berlaku pada segmen MENUJU key tsb.
const motionKey = z.object({
  t: z.number().min(0).max(600),
  value: z.number(),
  ease: z.enum(MOTION_EASE_MODES).default("linear"),
});

const keyTrack = z.object({
  keys: z.array(motionKey).min(2).max(16),
});

const Motion = z.object({
  panX: keyTrack.optional(),
  panY: keyTrack.optional(),
  zoom: keyTrack.optional(),
});

export type MotionKey = z.infer<typeof motionKey>;
export type KeyTrack = z.infer<typeof keyTrack>;
export type SceneMotionSpec = z.infer<typeof Motion>;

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
  /** D234: gerak kamera 2D deklaratif (pan/zoom) — render di preview. */
  motion: Motion.optional(),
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
    /** D237: path .diagram.json storyboard yang dipakai saat menulis
     *  (gate verifikasi video_write) — persist supaya pembaca lanjutan
     *  (preview, attach, persona lain) bisa menemukan board-nya; dua arah
     *  review video ↔ storyboard via shared scene id. Tidak diverifikasi
     *  di level skema (gate tool yang memegang). */
    storyboard: z.string().min(1).max(300).optional(),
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
      // D234: validasi track motion (batas nilai + t strictly increasing).
      const tracks: [string, KeyTrack | undefined, number, number][] = [
        ["panX", s.motion?.panX, -0.5, 0.5],
        ["panY", s.motion?.panY, -0.5, 0.5],
        ["zoom", s.motion?.zoom, 0.5, 3],
      ];
      for (const [name, tr, lo, hi] of tracks) {
        if (!tr) continue;
        for (let k = 0; k < tr.keys.length; k++) {
          const key = tr.keys[k]!;
          if (key.value < lo || key.value > hi) {
            ctx.addIssue({
              code: "custom",
              path: ["scenes", i, "motion", name, "keys", k, "value"],
              message: `scene ${s.id}: ${name} value must be within ${lo}..${hi}`,
            });
          }
          if (k > 0 && key.t <= tr.keys[k - 1]!.t) {
            ctx.addIssue({
              code: "custom",
              path: ["scenes", i, "motion", name, "keys", k, "t"],
              message: `scene ${s.id}: motion ${name} key times must be strictly increasing`,
            });
          }
        }
        if (tr.keys[0]!.t > 0.001) {
          ctx.addIssue({
            code: "custom",
            path: ["scenes", i, "motion", name, "keys"],
            message: `scene ${s.id}: motion ${name} must start with a key at t:0 (else the cut snaps mid-motion)`,
          });
        }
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

// ---- D234: evaluasi keyframe (murni, dipakai web preview) ----

/** Interpolasi satu track pada waktu lokal t (detik). Clamp di luar
 *  rentang key (key pertama/terakhir menahan). Ease kuadratik — keluarga
 *  sama dengan sculpt D223 (linear/in/out/inout). */
export function evalKeyTrack(track: KeyTrack, tLocal: number): number {
  const keys = track.keys;
  const first = keys[0]!;
  if (tLocal <= first.t) return first.value;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    if (tLocal >= a.t && tLocal <= b.t) {
      const span = b.t - a.t;
      let u = span > 0 ? (tLocal - a.t) / span : 1;
      if (b.ease === "in") u = u * u;
      else if (b.ease === "out") u = 1 - (1 - u) * (1 - u);
      else if (b.ease === "inout") u = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      return a.value + (b.value - a.value) * u;
    }
  }
  return keys[keys.length - 1]!.value;
}

/** Gerak scene pada waktu global t (detik video) — default tanpa gerak. */
export interface SceneMotion {
  panX: number;
  panY: number;
  zoom: number;
}

export function sceneMotion(s: VideoScene, t: number): SceneMotion {
  return {
    panX: s.motion?.panX ? evalKeyTrack(s.motion.panX, t - s.t0) : 0,
    panY: s.motion?.panY ? evalKeyTrack(s.motion.panY, t - s.t0) : 0,
    zoom: s.motion?.zoom ? evalKeyTrack(s.motion.zoom, t - s.t0) : 1,
  };
}

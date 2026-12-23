// @yuika/core, D233: tools video — persona Nolan menulis dokumen video
// (code-to-video) sebagai file ".video.json" di workspace project. User
// melihatnya di tab Video (preview player deterministik function-of-t,
// read-only by design — persona = sumber kebenaran). Konvensi
// storyboard-first: storyboard = .diagram.json terpisah (D229 attach +
// lint diagram jalan gratis), scene video merefer storyboardNodeId.
import { z } from "zod";
import { registry } from "../registry.js";
import { VideoDoc, videoDuration, videoLint, VideoLintIssue } from "../video/index.js";
import { safeProjectPath } from "../project/files.js";
import { moduleLogger } from "../logger.js";
import * as fs from "node:fs";
import * as path from "node:path";

const log = moduleLogger("video");

const writeSchema = z.object({
  path: z
    .string()
    .min(1)
    .describe("path relatif workspace, harus berakhir .video.json (mis. videos/launch.video.json)"),
  doc: VideoDoc,
});

export function registerVideoTools(): void {
  registry.register({
    name: "video_write",
    description:
      "Tulis dokumen video code-to-video (yui-video v1) sebagai file .video.json di workspace — user melihat PREVIEW PLAYER di tab Video (scene per rentang waktu, kinetic text, image, caption, voice-over track). Struktur: fps, size, scenes[{id, title, t0, t1 detik, storyboardNodeId?, background hex, visual (kinetic-text: lines+emphasis | image: path workspace+fit), caption?, voice{text, tone}?}]. Aturan: id unik, t1 > t0, scene TIDAK BOLEH overlap (gap = warning lint). Konvensi storyboard-first: buat DULU storyboard .diagram.json (beat = node, urutan = edge, moodboard = image node, timing = timeline node), lalu setiap scene wajib merefer storyboardNodeId. Hasil tulis menyertakan LINT (gap, rapid cut <1.5s, static >12s, voice pacing ~2.5 kata/detik, caption panjang) — perbaiki lalu tulis ulang. Preview saat ini tanpa suara (TTS = batch berikutnya); naskah voice tetap ditulis agar pacing bisa dilint.",
    parameters: writeSchema,
    approvalPolicy: (args: z.infer<typeof writeSchema>) => {
      const rel = args.path.replace(/\\/g, "/");
      const ok = ["code/", "docs/", "reports/", "videos/"].some((p) => rel.startsWith(p));
      return ok ? null : `Menulis file di luar code|docs|reports|videos (${rel.split("/")[0] ?? "root"})`;
    },
    handler: async (args: z.infer<typeof writeSchema>, ctx) => {
      const rel = args.path.replace(/\\/g, "/");
      if (!rel.toLowerCase().endsWith(".video.json")) {
        return { result: { error: "path harus berakhiran .video.json" }, isError: true };
      }
      const parsed = VideoDoc.safeParse(args.doc);
      if (!parsed.success) {
        const errors = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
        return { result: { error: `video invalid: ${errors.join("; ")}` }, isError: true };
      }
      const doc = parsed.data;
      const abs = safeProjectPath(ctx.workspacePath, rel);
      await fs.promises.mkdir(path.dirname(abs), { recursive: true });
      await fs.promises.writeFile(abs, JSON.stringify(doc, null, 1), "utf-8");
      const issues: VideoLintIssue[] = videoLint(doc);
      log.info({ path: rel, scenes: doc.scenes.length, issues: issues.length }, "video doc written");
      return {
        result: {
          path: rel,
          title: doc.title,
          durationSec: Math.round(videoDuration(doc) * 10) / 10,
          scenes: doc.scenes.length,
          lint: issues,
          note: issues.length
            ? "perbaiki warning lint lalu video_write ulang (file sama, tab Video reload otomatis)"
            : undefined,
        },
      };
    },
  });
}

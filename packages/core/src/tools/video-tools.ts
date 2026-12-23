// @yuika/core, D233: tools video — persona Nolan menulis dokumen video
// (code-to-video) sebagai file ".video.json" di workspace project. User
// melihatnya di tab Video (preview player deterministik function-of-t,
// read-only by design — persona = sumber kebenaran). Konvensi
// storyboard-first: storyboard = .diagram.json terpisah (D229 attach +
// lint diagram jalan gratis), scene video merefer storyboardNodeId.
import { z } from "zod";
import { registry } from "../registry.js";
import { VideoDoc, videoDuration, videoLint, VideoLintIssue } from "../video/index.js";
import { parseDiagramDoc } from "../diagram/model.js";
import { parseSculpt } from "@yuika/sculpt";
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
  /** D234: gate storyboard-first — tool memverifikasi cross-file bahwa
   *  semua scene.storyboardNodeId ada sebagai node id di storyboard. */
  storyboard: z
    .string()
    .min(1)
    .max(300)
    .optional()
    .describe(
      "path .diagram.json storyboard (mis. storyboard/teaser.diagram.json); bila diisi, tool memverifikasi setiap scene.storyboardNodeId ada sebagai node di storyboard — mismatch ditolak",
    ),
});

export function registerVideoTools(): void {
  registry.register({
    name: "video_write",
    description:
      "Tulis dokumen video code-to-video (yui-video v1) sebagai file .video.json di workspace — user melihat PREVIEW PLAYER di tab Video (scene per rentang waktu, kinetic text, image, SCULPT 3D scene, caption, voice-over track, motion keyframe pan/zoom). Struktur: fps, size, scenes[{id, title, t0, t1 detik, storyboardNodeId?, background hex, visual (kinetic-text: lines+emphasis | image: path workspace+fit | sculpt: path .sculpt + anim? nama track + camera? {az, el, dist}), caption?, voice{text, tone}?, motion{panX?, panY?, zoom?: {keys[{t detik lokal, value, ease linear|in|out|inout}]}}?}]. Aturan: id unik, t1 > t0, scene TIDAK BOLEH overlap (gap = warning lint), motion key pertama wajib t:0, t strictly increasing. Konvensi storyboard-first: buat DULU storyboard .diagram.json (beat = node, urutan = edge, moodboard = image node, timing = timeline node), lalu setiap scene wajib merefer storyboardNodeId; pass arg `storyboard: path` supaya tool MEMVERIFIKASI cross-file bahwa semua storyboardNodeId ada (mismatch ditolak). Sculpt scene: file .sculpt harus SUDAH ADA (asset3d_eval); tool memverifikasi file terbaca + track anim yang direfer ada (anim mismatch ditolak). Hasil tulis menyertakan LINT (gap, rapid cut <1.5s, static >12s, voice pacing ~2.5 kata/detik, caption panjang, motion overflow) — perbaiki lalu tulis ulang. Preview saat ini tanpa suara (TTS = batch berikutnya); naskah voice tetap ditulis agar pacing bisa dilint.",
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
      // D235: gate sculpt — scene 3D merefer file .sculpt + anim track;
      // tool MEMBACA file itu dan memverifikasi track ada (pola gate
      // storyboard D234: cross-file, mismatch ditolak, bukan warning).
      const sculptAnimsByPath = new Map<string, Set<string>>();
      for (const s of doc.scenes) {
        if (s.visual.kind !== "sculpt") continue;
        const sp = s.visual.path.replace(/\\/g, "/");
        if (!sp.toLowerCase().endsWith(".sculpt")) {
          return {
            result: { error: `sculpt scene ${s.id}: path harus berakhir .sculpt (got ${sp})` },
            isError: true,
          };
        }
        let anims: Set<string> | undefined = sculptAnimsByPath.get(sp);
        if (!anims) {
          const abs = safeProjectPath(ctx.workspacePath, sp);
          let raw: string;
          try {
            raw = await fs.promises.readFile(abs, "utf-8");
          } catch {
            return {
              result: {
                error: `sculpt scene ${s.id}: file tidak terbaca: ${sp} (evaluasi aset dengan asset3d_eval dulu — sculpt scene merefer file yang sudah ada)`,
              },
              isError: true,
            };
          }
          const parsedS = parseSculpt(raw);
          if (!parsedS.doc) {
            return {
              result: {
                error: `sculpt scene ${s.id}: file .sculpt invalid: ${parsedS.issues
                  .slice(0, 3)
                  .map((i) => `line ${i.line}: ${i.message}`)
                  .join("; ")}`,
              },
              isError: true,
            };
          }
          anims = new Set(parsedS.doc.anims.map((a) => a.name));
          sculptAnimsByPath.set(sp, anims);
        }
        if (s.visual.anim && !anims.has(s.visual.anim)) {
          return {
            result: {
              error: `sculpt anim mismatch: scene ${s.id} memutar "${s.visual.anim}" yang tidak ada di ${sp} (track tersedia: ${
                [...anims].join(", ") || "tidak ada — tambahkan track anim ke file .sculpt"
              })`,
            },
            isError: true,
          };
        }
      }
      const sculptSummary =
        sculptAnimsByPath.size > 0
          ? [...sculptAnimsByPath].map(([p, a]) => ({ path: p, anims: [...a] }))
          : undefined;
      // D234: gate storyboard — scene wajib bisa dilacak ke node storyboard
      // (approval review tetap disiplin chat; ini verifikasi mekanis).
      let storyboardSummary:
        | { path: string; nodes: number; matched: number; missing: string[] }
        | undefined;
      const referenced = doc.scenes
        .map((s) => s.storyboardNodeId)
        .filter((x): x is string => typeof x === "string");
      if (args.storyboard) {
        const sbRel = args.storyboard.replace(/\\/g, "/");
        if (!sbRel.toLowerCase().endsWith(".diagram.json")) {
          return {
            result: { error: "storyboard path harus berakhir .diagram.json" },
            isError: true,
          };
        }
        const sbAbs = safeProjectPath(ctx.workspacePath, sbRel);
        let sbRaw: string;
        try {
          sbRaw = await fs.promises.readFile(sbAbs, "utf-8");
        } catch {
          return {
            result: {
              error: `storyboard tidak terbaca: ${sbRel} (tulis storyboard dengan diagram_write dulu — storyboard-first)`,
            },
            isError: true,
          };
        }
        const sb = parseDiagramDoc(sbRaw);
        if (!sb.ok) {
          return {
            result: { error: `storyboard invalid: ${sb.errors.join("; ")}` },
            isError: true,
          };
        }
        const ids = new Set(sb.doc.nodes.map((n) => n.id));
        const missing = [...new Set(referenced.filter((r) => !ids.has(r)))];
        if (missing.length > 0) {
          return {
            result: {
              error: `storyboard mismatch: scene storyboardNodeId tidak ada di storyboard (${missing.join(", ")}) — samakan id beat storyboard dengan scene, lalu tulis ulang`,
            },
            isError: true,
          };
        }
        storyboardSummary = {
          path: sbRel,
          nodes: ids.size,
          matched: referenced.length,
          missing,
        };
        // D237: persist referensi storyboard ke doc — dua arah review
        // (preview/attach bisa membuka board via shared scene id).
        doc.storyboard = sbRel;
      }
      const abs = safeProjectPath(ctx.workspacePath, rel);
      await fs.promises.mkdir(path.dirname(abs), { recursive: true });
      // D238: bytes di result → kartu artefak di chat (pola write_file;
      // hydration parses tool row {path, bytes}).
      const written = JSON.stringify(doc, null, 1);
      await fs.promises.writeFile(abs, written, "utf-8");
      const issues: VideoLintIssue[] = videoLint(doc);
      log.info({ path: rel, scenes: doc.scenes.length, issues: issues.length }, "video doc written");
      return {
        result: {
          path: rel,
          title: doc.title,
          durationSec: Math.round(videoDuration(doc) * 10) / 10,
          scenes: doc.scenes.length,
          bytes: Buffer.byteLength(written, "utf-8"),
          storyboard: storyboardSummary,
          sculpts: sculptSummary,
          lint: issues,
          note: [
            issues.length
              ? "perbaiki warning lint lalu video_write ulang (file sama, tab Video reload otomatis)"
              : "",
            storyboardSummary
              ? ""
              : referenced.length > 0
                ? "tip: pass storyboard: path .diagram.json agar tool memverifikasi scene.storyboardNodeId (gate storyboard-first)"
                : "",
          ]
            .filter(Boolean)
            .join(" | ") || undefined,
        },
      };
    },
  });
}

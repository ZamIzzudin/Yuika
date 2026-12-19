// @yuika/core, D172: tools diagram — persona (SEMUA persona, toolset
// masing-masing) menulis dokumen diagram visual tervalidasi ke workspace
// project sebagai file biasa ".diagram.json". User melihatnya di tab
// Diagram (renderer read-only + export PNG); persona membaca balik via
// read_file biasa dan meng-attach ke chat via attach_artifact. Format:
// @yuika/core/diagram (model zod).
import { z } from "zod";
import { registry } from "../registry.js";
import { DiagramDoc } from "../diagram/model.js";
import { safeProjectPath } from "../project/files.js";
import { moduleLogger } from "../logger.js";
import * as fs from "node:fs";
import * as path from "node:path";

const log = moduleLogger("diagram");

const writeSchema = z.object({
  path: z
    .string()
    .min(1)
    .describe("path relatif workspace, harus berakhir .diagram.json (mis. reports/tts-landscape.diagram.json)"),
  doc: DiagramDoc,
});

export function registerDiagramTools(): void {
  registry.register({
    name: "diagram_write",
    description:
      "Tulis dokumen diagram visual (node + edge) sebagai file .diagram.json di workspace — user melihatnya di tab Diagram (read-only, bisa export PNG) tanpa perlu membaca kode. Node types: text, shape (rect/circle/diamond), table, chart (bar/line/pie), image (src = path workspace atau URL http), metric, code. Edge: arrow/line/dashed dengan label. Untuk alur, konsep, statistik, tabel, laporan riset visual. Validasi skema dilakukan SEBELUM menulis; minta skema lengkap + contoh lewat skill_view diagram-maker. Baca ulang hasil (termasuk edit orang lain) dengan read_file; attach ke chat dengan attach_artifact.",
    parameters: writeSchema,
    approvalPolicy: (args: z.infer<typeof writeSchema>) => {
      const rel = args.path.replace(/\\/g, "/");
      const ok = ["code/", "docs/", "reports/"].some((p) => rel.startsWith(p));
      return ok ? null : `Menulis file di luar code|docs|reports (${rel.split("/")[0] ?? "root"})`;
    },
    handler: async (args: z.infer<typeof writeSchema>, ctx) => {
      const rel = args.path.replace(/\\/g, "/");
      // ekstensi dijaga dua lapis: describe skema + guard eksplisit di sini.
      if (!rel.toLowerCase().endsWith(".diagram.json")) {
        return { result: { error: "path harus berakhiran .diagram.json" }, isError: true };
      }
      // re-validate eksplisit agar error message utuh sampai ke agent.
      const parsed = DiagramDoc.safeParse(args.doc);
      if (!parsed.success) {
        const errors = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
        return { result: { error: `diagram invalid: ${errors.join("; ")}` }, isError: true };
      }
      const doc = parsed.data;
      // ctx.workspacePath = project root sesi ini (pola write_file); file
      // diagram = file project biasa, terlihat di tab Files + Diagram.
      const abs = safeProjectPath(ctx.workspacePath, rel);
      await fs.promises.mkdir(path.dirname(abs), { recursive: true });
      await fs.promises.writeFile(abs, JSON.stringify(doc, null, 1), "utf-8");
      log.info({ path: rel, nodes: doc.nodes.length, edges: doc.edges.length }, "diagram written");
      return {
        result: {
          path: rel,
          title: doc.title,
          nodes: doc.nodes.length,
          edges: doc.edges.length,
          size: doc.size,
          note: "file siap dilihat user di tab Diagram; attach_artifact bila ingin kartu di chat",
        },
      };
    },
  });

  // diagram_read sengaja tidak ada: read_file sudah membaca file
  // .diagram.json (teks JSON) — tanpa duplikasi tool. Search pakai search_files.
}

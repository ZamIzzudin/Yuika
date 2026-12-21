// @yuika/core, D188: tool rekonstruksi referensi (plan v1.1 section 12.1/
// 12.2 + section 22 DoD). Manifest JSON (diproduksi Angelo via skill
// 3d-reference-analysis setelah membaca gambar referensi) -> validasi ->
// modeling plan -> source .sculpt blockout deterministik. Tool ini
// jembatan terakhir pipeline: skill mengajarkan kontrak, tool mengeksekusi
// deterministik. Output jujur: error validasi actionable, warning builder,
// asumsi tercatat - tidak ada yang dihilangkan diam-diam.
import { z } from "zod";
import { registry } from "../registry.js";
import { validateManifest, planModeling, resolveScalePolicy, buildSculptSource } from "../reference/index.js";
import type { ReferenceManifest } from "../reference/index.js";
import { safeProjectPath } from "../project/files.js";
import { moduleLogger } from "../logger.js";
import * as fs from "node:fs";
import * as path from "node:path";

const log = moduleLogger("reference");

const ALLOWED_PREFIXES = ["assets/", "code/", "docs/", "reports/"];

const reconstructSchema = z.object({
  manifest: z.string().min(2).describe("manifest referensi JSON lengkap (kontrak skill 3d-reference-analysis: schemaVersion 1.0, views, parts dengan shapeHypotheses+relativeBounds, materials, uncertainties)"),
  path: z
    .string()
    .min(1)
    .optional()
    .describe("path relatif workspace untuk menyimpan source .sculpt blockout (mis. assets/robot.sculpt); tanpa ini source hanya dikembalikan"),
});

export function registerReferenceTools(): void {
  registry.register({
    name: "asset3d_reconstruct",
    description:
      "Validasi manifest referensi lalu bangun blockout `.sculpt` DETERMINISTIK (pipeline D184-D187: manifest -> modeling plan -> source). Input: manifest JSON dari skill 3d-reference-analysis (gambar referensi dibaca via lampiran chat). Proses: (1) validasi kontrak - error actionable per path bila manifest invalid; (2) modeling plan - profil stylized/realistic, kebijakan skala (skala tak diketahui TIDAK diklaim terukur), strategi geometri per part; (3) builder source - hanya direktif kernel yang didukung, kebutuhan tak terpenuhi dilaporkan di warnings (fallback konservatif, bukan sintaks karangan). Hasil: source siap di-refine manual lalu di-eval asset3d_eval; partNames = peta id part -> nama di source. Selalu baca warnings sebelum lanjut.",
    parameters: reconstructSchema,
    approvalPolicy: (args: z.infer<typeof reconstructSchema>) => {
      if (args.path === undefined) return null;
      const rel = args.path.replace(/\\/g, "/");
      return ALLOWED_PREFIXES.some((p) => rel.startsWith(p))
        ? null
        : `Menulis file 3D di luar assets|code|docs|reports (${rel.split("/")[0] ?? "root"})`;
    },
    handler: async (args: z.infer<typeof reconstructSchema>, ctx) => {
      let manifest: ReferenceManifest;
      try {
        manifest = JSON.parse(args.manifest) as ReferenceManifest;
      } catch (e) {
        return { result: { error: `manifest is not valid JSON: ${(e as Error).message}` }, isError: true };
      }
      const validation = validateManifest(manifest);
      if (!validation.valid) {
        const errors = validation.errors.slice(0, 12).map((x) => `${x.path}: ${x.message}`);
        return {
          result: {
            error: `manifest invalid (${validation.errors.length} issue(s)); fix these and re-submit`,
            errors,
          },
          isError: true,
        };
      }
      const plan = planModeling(manifest);
      const scale = resolveScalePolicy(manifest);
      const build = buildSculptSource(plan, { scale });

      let savedPath: string | undefined;
      if (args.path !== undefined) {
        const rel = args.path.replace(/\\/g, "/");
        if (!rel.toLowerCase().endsWith(".sculpt")) {
          return { result: { error: "path harus berakhiran .sculpt" }, isError: true };
        }
        const abs = safeProjectPath(ctx.workspacePath, rel);
        await fs.promises.mkdir(path.dirname(abs), { recursive: true });
        await fs.promises.writeFile(abs, build.source, "utf-8");
        savedPath = rel;
        log.info({ path: rel, parts: plan.parts.length, reference: plan.referenceId }, "reference blockout built");
      }

      return {
        result: {
          referenceId: plan.referenceId,
          profile: plan.profile,
          complexity: plan.estimatedComplexity,
          parts: plan.parts.length,
          primitives: plan.parts.reduce((s, p) => s + p.primitivePlan.length, 0),
          scale: { heightM: scale.heightM, normalized: scale.normalized, assumption: scale.assumption },
          assumptions: plan.assumptions.length > 0 ? plan.assumptions : undefined,
          warnings: build.warnings.length > 0 ? build.warnings : undefined,
          partNames: build.partNames,
          source: build.source,
          savedPath,
          note: savedPath
            ? `blockout tersimpan di ${savedPath}; refine source lalu asset3d_eval untuk GLB/PNG, atau asset3d_inspect dulu untuk facts`
            : "source dikembalikan tanpa menulis file; refine lalu asset3d_eval; sertakan path bila ingin blockout disimpan",
        },
      };
    },
  });
}

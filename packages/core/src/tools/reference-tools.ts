// @yuika/core, D188: tool rekonstruksi referensi (plan v1.1 section 12.1/
// 12.2 + section 22 DoD). Manifest JSON (diproduksi Angelo via skill
// 3d-reference-analysis setelah membaca gambar referensi) -> validasi ->
// modeling plan -> source .sculpt blockout deterministik. Tool ini
// jembatan terakhir pipeline: skill mengajarkan kontrak, tool mengeksekusi
// deterministik. Output jujur: error validasi actionable, warning builder,
// asumsi tercatat - tidak ada yang dihilangkan diam-diam.
import { z } from "zod";
import { registry } from "../registry.js";
import {
  validateManifest,
  planModeling,
  resolveScalePolicy,
  buildSculptSource,
  type StageTimings,
} from "../reference/index.js";
import { manifestCacheKey, sharedReferenceCache } from "../reference/cache.js";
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
      const tValidate0 = performance.now();
      const validation = validateManifest(manifest);
      const tValidate1 = performance.now();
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
      // D192 (upgrade v1.2 Batch 6): reuse plan+source dari cache keyed
      // hash konten manifest (satu field beda = key beda = invalidasi
      // otomatis). Validasi kontrak tetap dijalankan TIAP panggilan.
      const cacheKey = manifestCacheKey(manifest);
      const cached = sharedReferenceCache.get(cacheKey);
      let plan = cached?.plan;
      let scale = cached?.scale;
      let build = cached?.build;
      let tBuild = 0;
      const tPlan0 = performance.now();
      if (plan === undefined || scale === undefined || build === undefined) {
        plan = planModeling(manifest);
        scale = resolveScalePolicy(manifest);
        const tBuild0 = performance.now();
        build = buildSculptSource(plan, { scale });
        const tBuild1 = performance.now();
        tBuild = tBuild1 - tBuild0;
        sharedReferenceCache.set(cacheKey, { plan, scale, build });
      }
      const tPlan1 = performance.now();

      let savedPath: string | undefined;
      const tWrite0 = performance.now();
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
      const tWrite1 = performance.now();
      // D191 (upgrade v1.2 section 8.1): timings per-stage hanya di output
      // tool (TIDAK masuk source/artefact deterministik).
      const timings: StageTimings = {
        validateMs: tValidate1 - tValidate0,
        planMs: tPlan1 - tPlan0,
        buildMs: tBuild,
        writeMs: savedPath !== undefined ? tWrite1 - tWrite0 : undefined,
      };
      const cacheStats = sharedReferenceCache.stats();

      return {
        result: {
          referenceId: plan.referenceId,
          profile: plan.profile,
          complexity: plan.estimatedComplexity,
          complexityClass: plan.complexityClass,
          route: plan.route,
          routeReason: plan.routeReason,
          maxRefinements: plan.maxRefinements,
          findings: plan.findings.length > 0 ? plan.findings : undefined,
          primaryCamera: plan.primaryCamera,
          parts: plan.parts.length,
          primitives: plan.parts.reduce((s, p) => s + p.primitivePlan.length, 0),
          scale: { heightM: scale.heightM, normalized: scale.normalized, assumption: scale.assumption },
          assumptions: plan.assumptions.length > 0 ? plan.assumptions : undefined,
          warnings: build.warnings.length > 0 ? build.warnings : undefined,
          partNames: build.partNames,
          timingsMs: {
            validate: Math.round((timings.validateMs ?? 0) * 10) / 10,
            plan: Math.round((timings.planMs ?? 0) * 10) / 10,
            build: Math.round((timings.buildMs ?? 0) * 10) / 10,
            write: timings.writeMs !== undefined ? Math.round(timings.writeMs * 10) / 10 : 0,
          },
          cache: {
            hit: cached !== undefined,
            hits: cacheStats.hits,
            misses: cacheStats.misses,
            evictions: cacheStats.evictions,
            entries: cacheStats.entries,
          },
          source: build.source,
          savedPath,
          note: savedPath
            ? `blockout tersimpan di ${savedPath}; refine source lalu asset3d_eval untuk GLB/PNG, atau asset3d_inspect dulu untuk facts`
            : "source dikembalikan tanpa menulis file; refine lalu asset3d_eval; sertakan path bila ingin blockout disimpan",
          cacheNote:
            cached !== undefined
              ? "plan and source reused from the in-process cache (manifest content hash unchanged; validation still ran)"
              : "computed fresh and stored in the in-process cache (keyed by manifest content hash)",
        },
      };
    },
  });
}

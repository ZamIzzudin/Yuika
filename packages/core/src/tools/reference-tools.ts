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
  refineReconstruction,
  type StageTimings,
} from "../reference/index.js";
import type { BuildSculptResult, ModelingPlan, ScalePolicyResult, RefineSummary } from "../reference/index.js";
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
      "Validasi manifest referensi lalu bangun blockout `.sculpt` DETERMINISTIK (pipeline D184-D187: manifest -> modeling plan -> source) + loop reparasi TERARAH otomatis (D194, upgrade v1.2 section 9 + Batch 7): satu properti salah = satu reparasi (warna material, offset mirror, snap kontak), early stopping saat semua cek lolos, checkpoint best-known-good (hasil memburuk = ditolak + kembali ke terbaik), budget iterasi per kelas kompleksitas, kegagalan critical tetap dilaporkan di remainingIssues. Input: manifest JSON dari skill 3d-reference-analysis (gambar referensi dibaca via lampiran chat). Proses: (1) validasi kontrak - error actionable per path bila manifest invalid; (2) modeling plan - profil stylized/realistic, kebijakan skala (skala tak diketahui TIDAK diklaim terukur), strategi geometri per part; (3) builder source - hanya direktif kernel yang didukung, kebutuhan tak terpenuhi dilaporkan di warnings (fallback konservatif, bukan sintaks karangan); (4) loop reparasi - tiap iterasi parse/eval/render kontras/compare lalu terapkan SATU reparasi bila membaik. Hasil: source siap di-refine manual lalu di-eval asset3d_eval; partNames = peta id part -> nama di source; refinement = jejak iterasi + remainingIssues. Selalu baca warnings + refinement.remainingIssues sebelum lanjut.",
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
      let tBuild = 0;
      let tRefine = 0;
      let plan: ModelingPlan;
      let scale: ScalePolicyResult;
      let build: BuildSculptResult;
      let refinement: RefineSummary;
      const tPlan0 = performance.now();
      if (cached === undefined) {
        plan = planModeling(manifest);
        scale = resolveScalePolicy(manifest);
        const tBuild0 = performance.now();
        const initialBuild = buildSculptSource(plan, { scale });
        const tBuild1 = performance.now();
        tBuild = tBuild1 - tBuild0;
        // D194 (Batch 7 sisa, section 9): loop reparasi TERARAH + early
        // stopping + checkpoint best-known-good. Loop jalan pada salinan;
        // hasil TERBAIK (bukan terakhir) yang di-cache supaya cache-hit
        // dan fresh-compute mengembalikan output identik (summary =
        // fungsi murni konten manifest).
        const tRefine0 = performance.now();
        const outcome = await refineReconstruction({ manifest, plan, scale, build: initialBuild });
        const tRefine1 = performance.now();
        tRefine = tRefine1 - tRefine0;
        plan = outcome.plan;
        build = outcome.build;
        refinement = outcome.summary;
        sharedReferenceCache.set(cacheKey, { plan, scale, build, refinement });
      } else {
        plan = cached.plan;
        scale = cached.scale;
        build = cached.build;
        refinement = cached.refinement;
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
        refineMs: tRefine,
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
            refine: Math.round((timings.refineMs ?? 0) * 10) / 10,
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
          refinement: {
            iterations: refinement.iterations,
            // D201: durasi loop reparasi (ms) + per iterasi ada di field
            // durationMs tiap elemen iterations — user melihat lama iterasi.
            totalMs: refinement.totalMs,
            stoppedReason: refinement.stoppedReason,
            repairsApplied: refinement.repairsApplied,
            bestKnownGood: {
              iteration: refinement.bestIteration,
              minScore: refinement.bestMinScore,
              gate: refinement.bestGate,
            },
            remainingIssues: refinement.remainingIssues.length > 0 ? refinement.remainingIssues : undefined,
          },
          note: savedPath
            ? `blockout tersimpan di ${savedPath}; targeted repairs auto-applied (best-known-good kept; budget ${plan.maxRefinements} for class ${plan.complexityClass}); refine source lalu asset3d_eval untuk GLB/PNG, atau asset3d_inspect dulu untuk facts`
            : "source dikembalikan tanpa menulis file; targeted repairs auto-applied (best-known-good kept); refine lalu asset3d_eval; sertakan path bila ingin blockout disimpan",
          cacheNote:
            cached !== undefined
              ? "plan, source, and refinement outcome reused from the in-process cache (manifest content hash unchanged; validation still ran)"
              : "computed fresh (including the targeted repair loop) and stored in the in-process cache (keyed by manifest content hash)",
        },
      };
    },
  });
}

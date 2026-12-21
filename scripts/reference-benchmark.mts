// D192: benchmark pipeline reference-to-3D (upgrade v1.2 Batch 5 +
// section 13.3). Menjalankan manifest fixture N kali per skenario,
// mengukur latensi per-stage (validate/plan/build) jalur DINGIN (tanpa
// cache) vs jalur HANGAT (cache hit), lalu satu pass kualitas penuh
// (parse -> eval -> render kontras -> siluet camera-matched -> gate
// kernel). Agregat: p50/p90/p95/mean + hit rate cache + determinisme.
//
// Target p95 bersifat PROVISIONAL (belum ada angka resmi di spec;
// mesin berbeda TIDAK dibandingkan - section 13.3). Gerbang opsional:
//   node --experimental-strip-types? tidak - jalankan:
//   npx tsx scripts/reference-benchmark.mts --runs 20 --target-warm-p95 5
// Zero-dep selain modul repo; hasil cetak ke stdout (tidak menulis file).
import { performance } from "node:perf_hooks";
import {
  validateManifest,
  planModeling,
  resolveScalePolicy,
  buildSculptSource,
  compareAgainstPlan,
  ReferenceCache,
  manifestCacheKey,
} from "../packages/core/src/reference/index.js";
import { parseSculpt, evalSculpt, renderScene } from "../packages/sculpt/src/index.js";
import { mascotManifest, kettleManifest } from "../packages/core/src/__tests__/fixtures/reference.js";
import type { ReferenceManifest } from "../packages/core/src/reference/types.js";

const args = process.argv.slice(2);
const flag = (name: string, def: string): string => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? (args[i + 1] ?? def) : def;
};
const RUNS = Math.max(2, Number(flag("runs", "20")));
const TARGET_WARM_P95 = Number(flag("target-warm-p95", "0")); // 0 = informational

function pct(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? 0;
}

function stats(samples: number[]): { p50: number; p90: number; p95: number; mean: number } {
  const s = [...samples].sort((a, b) => a - b);
  const mean = s.reduce((x, y) => x + y, 0) / Math.max(1, s.length);
  return { p50: pct(s, 50), p90: pct(s, 90), p95: pct(s, 95), mean };
}

const fmt = (x: number): string => `${x.toFixed(2)} ms`;

interface Scenario {
  name: string;
  manifest: ReferenceManifest;
}

const scenarios: Scenario[] = [
  { name: "Benchmark A (mascot, C1 fast)", manifest: mascotManifest() },
  { name: "Benchmark C (kettle, C2 structured)", manifest: kettleManifest() },
];

const WARMUP = 2;

console.log(`reference-benchmark: runs=${RUNS} per scenario (warmup ${WARMUP} excluded), node ${process.version}`);
let failed = false;

for (const sc of scenarios) {
  // determinisme: semua run HARUS menghasilkan source identik.
  const sources: string[] = [];
  const coldValidate: number[] = [];
  const coldPlan: number[] = [];
  const coldBuild: number[] = [];
  const coldTotal: number[] = [];
  const warmValidate: number[] = [];
  const warmTotal: number[] = [];
  const cache = new ReferenceCache();

  // warmup (tidak diukur; mengisi cache untuk jalur hangat).
  for (let i = 0; i < WARMUP; i++) {
    const key = manifestCacheKey(sc.manifest);
    if (cache.get(key) === undefined) {
      const plan = planModeling(sc.manifest);
      const scale = resolveScalePolicy(sc.manifest);
      cache.set(key, { plan, scale, build: buildSculptSource(plan, { scale }) });
    }
  }

  for (let i = 0; i < RUNS; i++) {
    // jalur DINGIN (komputasi penuh; cache dilewati).
    let t0 = performance.now();
    const validation = validateManifest(sc.manifest);
    let t1 = performance.now();
    coldValidate.push(t1 - t0);
    if (!validation.valid) throw new Error(`${sc.name}: manifest invalid saat benchmark`);
    t0 = performance.now();
    const plan = planModeling(sc.manifest);
    const scale = resolveScalePolicy(sc.manifest);
    t1 = performance.now();
    coldPlan.push(t1 - t0);
    t0 = performance.now();
    const build = buildSculptSource(plan, { scale });
    t1 = performance.now();
    coldBuild.push(t1 - t0);
    sources.push(build.source);
    coldTotal.push(coldValidate[coldValidate.length - 1]! + coldPlan[coldPlan.length - 1]! + coldBuild[coldBuild.length - 1]!);

    // jalur HANGAT (cache hit; validasi tetap dijalankan tiap panggilan).
    t0 = performance.now();
    const v2 = validateManifest(sc.manifest);
    t1 = performance.now();
    warmValidate.push(t1 - t0);
    if (!v2.valid) throw new Error(`${sc.name}: manifest invalid saat benchmark (warm)`);
    const key = manifestCacheKey(sc.manifest);
    const hit = cache.get(key);
    if (hit === undefined) throw new Error(`${sc.name}: cache miss pada jalur hangat (key tidak stabil)`);
    warmTotal.push(performance.now() - t0);
    if (hit.build.source !== build.source) throw new Error(`${sc.name}: cache menyimpan artefak beda dari fresh compute`);
  }

  // kualitas sekali per skenario (di luar pengukuran latensi).
  const plan = planModeling(sc.manifest);
  const scale = resolveScalePolicy(sc.manifest);
  const build = buildSculptSource(plan, { scale });
  const parsed = parseSculpt(build.source);
  if (parsed.issues.length > 0) throw new Error(`${sc.name}: parse issues ${JSON.stringify(parsed.issues)}`);
  const evaluation = await evalSculpt(parsed.doc!);
  const camera = { az: evaluation.render.az ?? plan.primaryCamera.az, el: evaluation.render.el ?? plan.primaryCamera.el };
  const render = await renderScene(evaluation.parts, { ...evaluation.render, bg: "#ff00ff" });
  const comparison = compareAgainstPlan(plan, evaluation.parts, build.partNames, {
    png: render.png,
    backgroundColor: "#ff00ff",
    camera,
  });
  const silhouette = comparison.compared.find((c) => c.metric === "silhouette");
  const cs = stats(coldValidate);
  const cpp = stats(coldPlan);
  const cb = stats(coldBuild);
  const ct = stats(coldTotal);
  const wv = stats(warmValidate);
  const wt = stats(warmTotal);
  const cacheStats = cache.stats();
  const deterministic = sources.every((s) => s === sources[0]);
  const cacheHitRate = (cacheStats.hits + cacheStats.misses) > 0 ? cacheStats.hits / (cacheStats.hits + cacheStats.misses) : 0;

  console.log(`\n=== ${sc.name} ===`);
  console.log(`route: ${plan.route} (class ${plan.complexityClass}), parts: ${plan.parts.length}, planned render views: ${plan.renderViews.length}`);
  console.log(`cold  validate: p50 ${fmt(cs.p50)} p90 ${fmt(cs.p90)} p95 ${fmt(cs.p95)} mean ${fmt(cs.mean)}`);
  console.log(`cold  plan    : p50 ${fmt(cpp.p50)} p90 ${fmt(cpp.p90)} p95 ${fmt(cpp.p95)} mean ${fmt(cpp.mean)}`);
  console.log(`cold  build   : p50 ${fmt(cb.p50)} p90 ${fmt(cb.p90)} p95 ${fmt(cb.p95)} mean ${fmt(cb.mean)}`);
  console.log(`cold  TOTAL   : p50 ${fmt(ct.p50)} p90 ${fmt(ct.p90)} p95 ${fmt(ct.p95)} mean ${fmt(ct.mean)}`);
  console.log(`warm  validate: p50 ${fmt(wv.p50)} p95 ${fmt(wv.p95)}; warm TOTAL p50 ${fmt(wt.p50)} p95 ${fmt(wt.p95)}`);
  console.log(
    `cache: hits ${cacheStats.hits}, misses ${cacheStats.misses}, hit rate ${(cacheHitRate * 100).toFixed(1)}%, evictions ${cacheStats.evictions}`,
  );
  console.log(`determinism: source identical across ${RUNS} runs: ${deterministic ? "PASS" : "FAIL"}`);
  console.log(
    `quality: recommendation ${comparison.recommendation}, silhouette ${silhouette?.score ?? "n/a"}/100, kernel mesh parts ${evaluation.parts.length}, tris ${evaluation.parts.reduce((s, p) => s + p.tris, 0)}`,
  );
  console.log(`renders executed by this script: 1 (validation, contrast background) + ${WARMUP} warmup (not quality)`);

  if (!deterministic) failed = true;
  if (silhouette === undefined || silhouette.score < 60) failed = true;
  if (TARGET_WARM_P95 > 0 && wt.p95 > TARGET_WARM_P95) {
    console.log(`GATE FAIL: warm p95 ${fmt(wt.p95)} exceeds provisional target ${fmt(TARGET_WARM_P95)}`);
    failed = true;
  }
}

console.log(`\nbenchmark ${failed ? "FAILED" : "PASSED"} (runs=${RUNS}; targets provisional on this machine only - do not compare across machines or kernel versions)`);
process.exit(failed ? 1 : 0);

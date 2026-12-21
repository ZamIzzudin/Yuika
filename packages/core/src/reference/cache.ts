// @yuika/core, D192: cache rekonstruksi referensi (upgrade v1.2 Batch 6 -
// "reuse validated reference specs" + "stable cache keys"). Key = sha256
// dari JSON KANONIK manifest (kunci diurutkan rekursif) sehingga:
// manifest sama (urutan properti beda) = key sama; satu field beda =
// key beda (invalidasi otomatis by content). Cache menyimpan plan +
// hasil build (source/warnings/partNames) + skala; validasi TETAP
// dijalankan tiap panggilan (kontrak ditegakkan, murah). Deterministik:
// hit mengembalikan artefak byte-identik (plan/source tidak memuat
// waktu). LRU sederhana + statistik hit/miss/eviction untuk benchmark
// (section 11.4 "cache hit rate").
import { createHash } from "node:crypto";
import type { ModelingPlan, ReferenceManifest } from "./types.js";
import type { ScalePolicyResult } from "./planner.js";
import type { BuildSculptResult } from "./builder.js";
import type { RefineSummary } from "./refine.js";

export interface CachedReconstruction {
  plan: ModelingPlan;
  scale: ScalePolicyResult;
  build: Pick<BuildSculptResult, "source" | "warnings" | "partNames">;
  /** D194 (Batch 7): hasil loop reparasi (deterministik by content). */
  refinement: RefineSummary;
}

export interface CacheStats {
  hits: number;
  misses: number;
  evictions: number;
  entries: number;
}

/** JSON kanonik: objek/array direkursif dengan kunci terurut. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Key stabil untuk manifest: sha256 dari bentuk kanoniknya. */
export function manifestCacheKey(manifest: ReferenceManifest): string {
  return createHash("sha256").update(canonicalJson(manifest)).digest("hex");
}

/** LRU + statistik (per-proses; tidak pernah di-persist ke disk). */
export class ReferenceCache {
  private readonly map = new Map<string, CachedReconstruction>();
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  constructor(maxEntries = 64) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  get(key: string): CachedReconstruction | undefined {
    const hit = this.map.get(key);
    if (hit === undefined) {
      this.misses++;
      return undefined;
    }
    // LRU: re-insert supaya entry paling baru dipakai berada di ujung.
    this.map.delete(key);
    this.map.set(key, hit);
    this.hits++;
    return hit;
  }

  set(key: string, value: CachedReconstruction): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
      this.evictions++;
    }
  }

  stats(): CacheStats {
    return { hits: this.hits, misses: this.misses, evictions: this.evictions, entries: this.map.size };
  }

  clear(): void {
    this.map.clear();
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
  }
}

/** Cache bersama dipakai tool asset3d_reconstruct (per-proses runtime). */
export const sharedReferenceCache = new ReferenceCache();

/** Reset untuk test (isolasi antar test; bukan jalur produksi). */
export function resetSharedReferenceCache(): void {
  sharedReferenceCache.clear();
}

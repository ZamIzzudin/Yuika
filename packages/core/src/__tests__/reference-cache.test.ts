// D192: unit test cache rekonstruksi (upgrade v1.2 Batch 6). Key =
// sha256 JSON kanonik (kunci terurut rekursif) - urutan properti tidak
// memengaruhi key; satu field beda = key beda. LRU + statistik.
import { describe, expect, it } from "vitest";
import { ReferenceCache, canonicalJson, manifestCacheKey } from "../reference/cache.js";
import { lampManifest, mascotManifest } from "./fixtures/reference.js";
import type { RefineSummary } from "../reference/refine.js";

/** Refinement dummy (cache test tidak peduli isi; tipe harus cocok). */
function fakeRefinement(): RefineSummary {
  return {
    iterations: [],
    totalMs: 0,
    stoppedReason: "gate-pass",
    repairsApplied: 0,
    bestIteration: 0,
    bestMinScore: 100,
    bestGate: "pass",
    remainingIssues: [],
  };
}

describe("canonicalJson (D192)", () => {
  it("urutan kunci objek tidak memengaruhi bentuk kanonik", () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(canonicalJson({ a: [2, { c: 4, d: 3 }], b: 1 }));
  });

  it("field undefined dibuang; null dan string tetap dibedakan", () => {
    expect(canonicalJson({ a: undefined, b: null })).toBe('{"b":null}');
    expect(canonicalJson({ a: "x" })).not.toBe(canonicalJson({ a: null }));
  });

  it("array TIDAK diurutkan (urutan elemen bermakna)", () => {
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });
});

describe("manifestCacheKey (D192)", () => {
  it("manifest sama dengan urutan properti beda = key sama", () => {
    const a = mascotManifest() as unknown as Record<string, unknown>;
    const b: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(a).reverse()) b[k] = v;
    expect(manifestCacheKey(b as never)).toBe(manifestCacheKey(a as never));
  });

  it("satu field beda = key beda (invalidasi by content)", () => {
    const a = lampManifest();
    const b = lampManifest();
    b.estimatedDimensions!.heightM = 0.9;
    expect(manifestCacheKey(b)).not.toBe(manifestCacheKey(a));
  });
});

describe("ReferenceCache (D192, LRU + statistik)", () => {
  it("miss lalu set lalu hit; statistik tercatat", () => {
    const cache = new ReferenceCache();
    const value = {
      plan: { referenceId: "x" } as never,
      scale: { heightM: 1, normalized: false, assumption: "a" },
      build: { source: "scene", warnings: [], partNames: {} },
      refinement: fakeRefinement(),
    };
    expect(cache.get("k")).toBeUndefined();
    expect(cache.stats()).toEqual({ hits: 0, misses: 1, evictions: 0, entries: 0 });
    cache.set("k", value);
    expect(cache.get("k")).toBe(value);
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, evictions: 0, entries: 1 });
  });

  it("eviction LRU: entry paling lama terlepas dulu", () => {
    const cache = new ReferenceCache(2);
    const v = (id: string) => ({
      plan: { referenceId: id } as never,
      scale: { heightM: 1, normalized: false, assumption: "a" },
      build: { source: `scene ${id}`, warnings: [], partNames: {} },
      refinement: fakeRefinement(),
    });
    cache.set("a", v("a"));
    cache.set("b", v("b"));
    cache.set("c", v("c"));
    expect(cache.stats().evictions).toBe(1);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toBeDefined();
    expect(cache.get("c")).toBeDefined();
  });

  it("get menyegarkan urutan LRU (entry baru dipakai tidak dievict)", () => {
    const cache = new ReferenceCache(2);
    const v = (id: string) => ({
      plan: { referenceId: id } as never,
      scale: { heightM: 1, normalized: false, assumption: "a" },
      build: { source: `scene ${id}`, warnings: [], partNames: {} },
      refinement: fakeRefinement(),
    });
    cache.set("a", v("a"));
    cache.set("b", v("b"));
    expect(cache.get("a")).toBeDefined(); // a jadi paling baru
    cache.set("c", v("c")); // b dievict, bukan a
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBeDefined();
  });

  it("clear mereset entry dan statistik", () => {
    const cache = new ReferenceCache();
    cache.set("k", {
      plan: {} as never,
      scale: { heightM: 1, normalized: false, assumption: "a" },
      build: { source: "s", warnings: [], partNames: {} },
      refinement: fakeRefinement(),
    });
    cache.get("k");
    cache.clear();
    expect(cache.stats()).toEqual({ hits: 0, misses: 0, evictions: 0, entries: 0 });
    expect(cache.get("k")).toBeUndefined();
  });
});

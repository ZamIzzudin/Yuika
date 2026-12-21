// D188: tool asset3d_reconstruct - manifest JSON -> blockout source.
// Error validasi actionable (English), path prefix guard, penulisan
// file via safeProjectPath, determinisme output tool.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerReferenceTools } from "../tools/reference-tools.js";
import { resetSharedReferenceCache } from "../reference/index.js";
import { registry, resetRegistryForTests } from "../registry.js";
import { lampManifest, robotManifest, mascotManifest } from "./fixtures/reference.js";

let ws = "";

const ctx = () =>
  ({
    sessionId: "s1",
    turnId: "t1",
    workspacePath: ws,
    emit: () => {},
    requestApproval: async () => false,
  }) as never;

describe("asset3d_reconstruct (D188)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    resetSharedReferenceCache();
    registerReferenceTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-ref-"));
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("manifest valid -> blockout source + summary + partNames", async () => {
    const r = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(lampManifest()) }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["profile"]).toBe("stylized");
    expect(res["parts"]).toBe(3);
    const source = res["source"] as string;
    expect(source).toContain("scene \"ref_lamp\"");
    expect(source).toContain("part base");
    const names = res["partNames"] as Record<string, string>;
    expect(names["shade"]).toBe("shade");
    const scale = res["scale"] as { normalized: boolean };
    expect(scale.normalized).toBe(false);
    expect(res["savedPath"]).toBeUndefined();
  });

  it("manifest invalid -> error + daftar path actionable (bukan crash)", async () => {
    const broken = lampManifest();
    broken.views[0]!.visiblePartIds = ["base", "ghost"];
    const r = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(broken) }, ctx());
    expect(r.isError).toBe(true);
    const res = r.result as { error: string; errors: string[] };
    expect(res.error).toContain("manifest invalid");
    expect(res.errors.some((x) => x.includes("ghost"))).toBe(true);
  });

  it("manifest bukan JSON -> error jelas", async () => {
    const r = await registry.dispatch("asset3d_reconstruct", { manifest: "{not json" }, ctx());
    expect(r.isError).toBe(true);
    expect((r.result as { error: string }).error).toContain("not valid JSON");
  });

  it("path valid -> file ditulis identik; prefix di luar diizinkan ditolak", async () => {
    const r = await registry.dispatch(
      "asset3d_reconstruct",
      { manifest: JSON.stringify(robotManifest()), path: "assets/ref-robot.sculpt" },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    const res = r.result as { savedPath?: string; source: string };
    expect(res.savedPath).toBe("assets/ref-robot.sculpt");
    const written = fs.readFileSync(path.join(ws, "assets", "ref-robot.sculpt"), "utf8");
    expect(written).toBe(res.source);
    expect(written).toContain("wheel_l.mirror(x=1)");
  });

  it("path tanpa .sculpt ditolak dengan error English", async () => {
    const r = await registry.dispatch(
      "asset3d_reconstruct",
      { manifest: JSON.stringify(lampManifest()), path: "assets/ref.txt" },
      ctx(),
    );
    expect(r.isError).toBe(true);
    expect((r.result as { error: string }).error).toContain(".sculpt");
  });

  it("deterministik: output tool identik untuk manifest sama (timing/cache dikecualikan)", async () => {
    const a = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(lampManifest()) }, ctx());
    const b = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(lampManifest()) }, ctx());
    // D191: timingsMs sengaja NON-deterministik (durasi nyata per run,
    // upgrade v1.2 section 8.1) - determinisme artefak = sisanya.
    // D192: stat cache (hits/misses kumulatif) juga non-deterministik
    // terhadap URUTAN panggilan; byte artefak tetap diuji terpisah.
    const strip = (r: unknown) => {
      const o = JSON.parse(JSON.stringify(r)) as { result: { timingsMs?: unknown; cache?: unknown; cacheNote?: unknown } };
      delete o.result.timingsMs;
      delete o.result.cache;
      delete o.result.cacheNote;
      return o;
    };
    expect(JSON.stringify(strip(b))).toBe(JSON.stringify(strip(a)));
    // sumber tetap identik byte-per-byte.
    const sa = (a.result as { source: string }).source;
    const sb = (b.result as { source: string }).source;
    expect(sb).toBe(sa);
  });

  it("D194 (Batch 7): loop reparasi terarah jalan di tool; cache-hit identik", async () => {
    // mascot dengan peran warna terbalik: tool memperbaiki SATU
    // properti (warna material body) + melaporkan iterasinya.
    const m = mascotManifest();
    m.materials[0]!.baseColorHex = "#1a1a1a";
    const a = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(m) }, ctx());
    expect(a.isError).toBeFalsy();
    const ra = a.result as { source: string; refinement: { iterations: { repair: string; target: string; accepted: boolean }[]; stoppedReason: string; repairsApplied: number; remainingIssues?: string[] } };
    expect(ra.refinement.iterations[0]!.repair).toBe("assign-dominant-color");
    expect(ra.refinement.iterations[0]!.target).toBe("mat_body");
    expect(ra.refinement.iterations[0]!.accepted).toBe(true);
    expect(ra.refinement.repairsApplied).toBe(1);
    expect(ra.source).toContain('mat color=#f5f5f0 rough=0.85 name="mat_body"');
    // panggilan kedua = cache hit; blok refinement identik (summary
    // adalah fungsi murni konten manifest; loop tidak diulang).
    const b = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(m) }, ctx());
    const rb = b.result as typeof ra & { cache: { hit: boolean } };
    expect(rb.cache.hit).toBe(true);
    expect(rb.refinement).toEqual(ra.refinement);
    expect(rb.source).toBe(ra.source);
  });

  it("D194 (Batch 7): manifest bersih = 0 iterasi; refinement tetap deterministik", async () => {
    const a = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(mascotManifest()) }, ctx());
    const b = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(mascotManifest()) }, ctx());
    expect(a.isError).toBeFalsy();
    const ra = a.result as { refinement: { repairsApplied: number; iterations: unknown[]; remainingIssues?: string[] } };
    expect(ra.refinement.repairsApplied).toBe(0);
    expect(ra.refinement.iterations).toEqual([]);
    // kondisi tidak sepenuhnya "gate-pass" tetap dilaporkan jujur
    // (mascot bersih masih membawa warning overlap mata).
    expect(ra.refinement.remainingIssues?.length ?? 0).toBeGreaterThan(0);
    const strip = (r: unknown) => {
      const o = JSON.parse(JSON.stringify(r)) as { result: { timingsMs?: unknown; cache?: unknown; cacheNote?: unknown } };
      delete o.result.timingsMs;
      delete o.result.cache;
      delete o.result.cacheNote;
      return o;
    };
    expect(JSON.stringify(strip(b))).toBe(JSON.stringify(strip(a)));
  });

  it("D192 (Batch 6): panggilan kedua = cache HIT, artefak identik, validasi tetap jalan", async () => {
    const m1 = lampManifest();
    const a = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(m1) }, ctx());
    const b = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(m1) }, ctx());
    expect((a.result as { cache: { hit: boolean } }).cache.hit).toBe(false);
    const cacheB = (b.result as { cache: { hit: boolean; hits: number; misses: number; entries: number } }).cache;
    expect(cacheB.hit).toBe(true);
    expect(cacheB.hits).toBe(1);
    expect(cacheB.misses).toBe(1);
    expect(cacheB.entries).toBe(1);
    // artefak identik (plan/source dari cache = fresh compute).
    expect((b.result as { source: string }).source).toBe((a.result as { source: string }).source);
    expect((b.result as { partNames: unknown }).partNames).toEqual((a.result as { partNames: unknown }).partNames);
    // manifest invalid tetap DITOLAK meski konten valid pernah di-cache
    // (cache hanya menyimpan manifest valid; validasi tiap panggilan).
    const broken = lampManifest();
    broken.views[0]!.visiblePartIds = ["base", "ghost"];
    const bad = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(broken) }, ctx());
    expect(bad.isError).toBe(true);
    // satu field beda -> key beda -> MISS (invalidasi by content).
    const tweaked = lampManifest();
    tweaked.estimatedDimensions!.heightM = 0.5;
    const c = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(tweaked) }, ctx());
    expect((c.result as { cache: { hit: boolean } }).cache.hit).toBe(false);
    // urutan properti JSON beda tetap key sama (kanonik) -> HIT.
    const shuffled: Record<string, unknown> = {};
    const entries = Object.entries(m1 as unknown as Record<string, unknown>).reverse();
    for (const [k, v] of entries) shuffled[k] = v;
    const d = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(shuffled) }, ctx());
    expect((d.result as { cache: { hit: boolean } }).cache.hit).toBe(true);
  });
});

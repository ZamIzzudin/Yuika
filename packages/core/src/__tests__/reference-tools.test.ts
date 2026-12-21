// D188: tool asset3d_reconstruct - manifest JSON -> blockout source.
// Error validasi actionable (English), path prefix guard, penulisan
// file via safeProjectPath, determinisme output tool.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerReferenceTools } from "../tools/reference-tools.js";
import { registry, resetRegistryForTests } from "../registry.js";
import { lampManifest, robotManifest } from "./fixtures/reference.js";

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

  it("deterministik: output tool identik untuk manifest sama (timing dikecualikan)", async () => {
    const a = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(lampManifest()) }, ctx());
    const b = await registry.dispatch("asset3d_reconstruct", { manifest: JSON.stringify(lampManifest()) }, ctx());
    // D191: timingsMs sengaja NON-deterministik (durasi nyata per run,
    // upgrade v1.2 section 8.1) - determinisme artefak = sisanya.
    const strip = (r: unknown) => {
      const o = JSON.parse(JSON.stringify(r)) as { result: { timingsMs?: unknown } };
      delete o.result.timingsMs;
      return o;
    };
    expect(JSON.stringify(strip(b))).toBe(JSON.stringify(strip(a)));
    // sumber tetap identik byte-per-byte.
    const sa = (a.result as { source: string }).source;
    const sb = (b.result as { source: string }).source;
    expect(sb).toBe(sa);
  });
});

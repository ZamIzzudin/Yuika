// D173: tools asset3d_* — eval menulis .sculpt/.glb/.png + facts English,
// inspect baca facts tanpa tulis, render iterasi kamera, ekstensi dijaga,
// approval mengikuti prefix assets/code/docs/reports, path traversal
// ditolak. Kernel NYATA (manifold in-process) — bukan fixture.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerSculptTools } from "../tools/sculpt-tools.js";
import { registry, resetRegistryForTests } from "../registry.js";

let ws = "";

const ctx = () =>
  ({
    sessionId: "s1",
    turnId: "t1",
    workspacePath: ws,
    emit: () => {},
    requestApproval: async () => false,
  }) as never;

const BOT = `scene "Bot"
part body = cyl(r=0.3, h=1.0, seg=32)
  mat color=#cfd4da metal=0.2 rough=0.4
part head = sphere(r=0.25, seg=24).on(body, top, gap=0.02)
  mat color=#e8eaee rough=0.5
`;

describe("asset3d_eval (D173)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerSculptTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-sculpt-"));
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("menulis .sculpt + .glb + .png dan mengembalikan facts", async () => {
    const r = await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["path"]).toBe("assets/bot.sculpt");
    expect(res["glb"]).toBe("assets/bot.glb");
    expect(res["png"]).toBe("assets/bot.png");
    expect(res["parts"]).toBe(2);
    expect(res["heightM"]).toBeGreaterThan(1);
    const glb = fs.readFileSync(path.join(ws, "assets", "bot.glb"));
    expect(glb.slice(0, 4).toString()).toBe("glTF");
    const png = fs.readFileSync(path.join(ws, "assets", "bot.png"));
    expect(png[0]).toBe(0x89);
    expect(fs.readFileSync(path.join(ws, "assets", "bot.sculpt"), "utf-8")).toBe(BOT);
  });

  it("tolak path tanpa ekstensi .sculpt", async () => {
    const r = await registry.dispatch("asset3d_eval", { path: "assets/bot.txt", source: BOT }, ctx());
    expect(r.isError).toBe(true);
    expect(String((r.result as { error: string }).error)).toContain(".sculpt");
  });

  it("tolak path traversal", async () => {
    const r = await registry.dispatch(
      "asset3d_eval",
      { path: "assets/../../etc/x.sculpt", source: BOT },
      ctx(),
    );
    expect(r.isError).toBe(true);
  });

  it("invalid DSL → error English dengan nomor baris", async () => {
    const r = await registry.dispatch(
      "asset3d_eval",
      { path: "assets/bad.sculpt", source: "part a = box(1, 1)\n  mat color=#zzz\n" },
      ctx(),
    );
    expect(r.isError).toBe(true);
    const err = String((r.result as { error: string }).error);
    expect(err).toContain("sculpt invalid");
    expect(err).toContain("line 2");
  });

  it("error eval unknown arg English", async () => {
    const r = await registry.dispatch(
      "asset3d_eval",
      { path: "assets/bad.sculpt", source: "part a = cyl(rad=0.3)\n" },
      ctx(),
    );
    expect(r.isError).toBe(true);
    expect(String((r.result as { error: string }).error)).toContain('unknown argument "rad"');
  });

  it("approval: prefix di luar assets/code/docs/reports minta persetujuan", async () => {
    // ctx menolak approval → tool ditolak (bukan handler jalan).
    const deny = () =>
      ({
        sessionId: "s1",
        turnId: "t1",
        workspacePath: ws,
        emit: () => {},
        requestApproval: async () => false,
      }) as never;
    const r = await registry.dispatch(
      "asset3d_eval",
      { path: "root.sculpt", source: BOT },
      deny(),
    );
    expect(r.isError).toBe(true);
    expect(String((r.result as { error: string }).error)).toContain("denied");
    expect(fs.existsSync(path.join(ws, "root.sculpt"))).toBe(false);
    // prefix allowed jalan tanpa approval
    const ok = await registry.dispatch("asset3d_eval", { path: "assets/x.sculpt", source: BOT }, ctx());
    expect(ok.isError).toBeFalsy();
  });

  it("D198 probe=true: facts lengkap TANPA menulis file apa pun", async () => {
    const r = await registry.dispatch("asset3d_eval", { probe: true, source: BOT }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["probed"]).toBe(true);
    expect(res["parts"]).toBe(2);
    expect(res["path"]).toBeUndefined();
    expect(String(res["note"])).toContain("tidak ada file yang ditulis");
    // workspace tetap kosong total
    expect(fs.readdirSync(ws)).toEqual([]);
  });

  it("D198: path wajib saat probe tidak di-set (error English actionable)", async () => {
    const r = await registry.dispatch("asset3d_eval", { source: BOT }, ctx());
    expect(r.isError).toBe(true);
    // refine zod: message hidup di issues (pola "invalid args" + issues).
    const issues = ((r.result as { issues?: Array<{ message?: string }> }).issues ?? []).map((i) => i.message ?? "");
    expect(issues.join("; ")).toContain("probe=true");
    expect(fs.readdirSync(ws)).toEqual([]);
  });
});

describe("asset3d_inspect (D173)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerSculptTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-sculpt-"));
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("baca facts tanpa menulis output", async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    const before = fs.statSync(path.join(ws, "assets", "bot.glb")).mtimeMs;
    const r = await registry.dispatch("asset3d_inspect", { path: "assets/bot.sculpt" }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["title"]).toBe("Bot");
    const parts = res["parts"] as { name: string; tris: number; volumeM3: number }[];
    expect(parts).toHaveLength(2);
    expect(parts[0]?.name).toBe("body");
    expect(parts[0]?.volumeM3).toBeGreaterThan(0);
    expect(fs.statSync(path.join(ws, "assets", "bot.glb")).mtimeMs).toBe(before);
  });

  it("file tidak ditemukan → error English", async () => {
    const r = await registry.dispatch("asset3d_inspect", { path: "assets/nope.sculpt" }, ctx());
    expect(r.isError).toBe(true);
    expect(String((r.result as { error: string }).error)).toContain("tidak ditemukan");
  });
});

describe("asset3d_render (D173)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerSculptTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-sculpt-"));
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("render ulang dengan kamera baru (png berubah, glb identik)", async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    const glb1 = fs.readFileSync(path.join(ws, "assets", "bot.glb"));
    const png1 = fs.readFileSync(path.join(ws, "assets", "bot.png"));
    const r = await registry.dispatch(
      "asset3d_render",
      { path: "assets/bot.sculpt", az: 120, el: 40, w: 200, h: 160 },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["w"]).toBe(200);
    const png2 = fs.readFileSync(path.join(ws, "assets", "bot.png"));
    expect(png2.length).not.toBe(png1.length);
    const glb2 = fs.readFileSync(path.join(ws, "assets", "bot.glb"));
    expect(glb2.equals(glb1)).toBe(true);
  });

  it("D206: clay + views multi-sudut dalam satu perintah", async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    const r = await registry.dispatch(
      "asset3d_render",
      { path: "assets/bot.sculpt", clay: true, views: "front,top" },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["clay"]).toBe(true);
    const views = res["views"] as { view: string; png: string }[];
    expect(views.length).toBe(2);
    expect(views[0]!["view"]).toBe("front");
    expect(views[1]!["view"]).toBe("top");
    expect(views[0]!["png"]).toContain("bot-front.png");
    expect(views[1]!["png"]).toContain("bot-top.png");
    expect(fs.existsSync(path.join(ws, "assets", "bot-front.png"))).toBe(true);
    expect(fs.existsSync(path.join(ws, "assets", "bot-top.png"))).toBe(true);
  });

  it("D209: probe render menulis ke _probes/ (hidden), bukan di samping aset", async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    const r = await registry.dispatch(
      "asset3d_render",
      { path: "assets/bot.sculpt", probe: true, clay: true, views: "front,top" },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["probed"]).toBe(true);
    const views = res["views"] as { view: string; png: string }[];
    expect(views[0]!["png"]).toBe("_probes/bot-front.png");
    expect(views[1]!["png"]).toBe("_probes/bot-top.png");
    expect(fs.existsSync(path.join(ws, "_probes", "bot-front.png"))).toBe(true);
    expect(fs.existsSync(path.join(ws, "assets", "bot-front.png"))).toBe(false);
  });

  it("D209: probe render keep-last — set probe baru membersihkan probe lama", async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    await registry.dispatch(
      "asset3d_render",
      { path: "assets/bot.sculpt", probe: true, views: "front,top" },
      ctx(),
    );
    expect(fs.existsSync(path.join(ws, "_probes", "bot-front.png"))).toBe(true);
    await registry.dispatch(
      "asset3d_render",
      { path: "assets/bot.sculpt", probe: true, views: "iso" },
      ctx(),
    );
    expect(fs.existsSync(path.join(ws, "_probes", "bot-front.png"))).toBe(false);
    expect(fs.existsSync(path.join(ws, "_probes", "bot-iso.png"))).toBe(true);
  });

  it("D209: simpan aset final (eval non-probe) membersihkan _probes/ + PNG sudut basi", async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    // review non-probe: PNG sudut tersimpan di samping aset
    await registry.dispatch("asset3d_render", { path: "assets/bot.sculpt", views: "front" }, ctx());
    expect(fs.existsSync(path.join(ws, "assets", "bot-front.png"))).toBe(true);
    // probe render mengotori _probes/
    await registry.dispatch("asset3d_render", { path: "assets/bot.sculpt", probe: true, views: "iso" }, ctx());
    // simpan ulang (geometri berubah) → keduanya dibersihkan
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    expect(fs.existsSync(path.join(ws, "assets", "bot-front.png"))).toBe(false);
    expect(fs.existsSync(path.join(ws, "_probes"))).toBe(false);
    // aset final tetap utuh
    expect(fs.existsSync(path.join(ws, "assets", "bot.png"))).toBe(true);
    expect(fs.existsSync(path.join(ws, "assets", "bot.glb"))).toBe(true);
  });

  it("D209: probe render bebas-approval (path di luar prefix pun jalan saat probe)", async () => {
    // ctx menolak semua approval; probe tidak meminta persetujuan
    const rejectCtx = () =>
      ({
        sessionId: "s1",
        turnId: "t1",
        workspacePath: ws,
        emit: () => {},
        requestApproval: async () => { throw new Error("approval tidak boleh diminta untuk probe render"); },
      }) as never;
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    const r = await registry.dispatch(
      "asset3d_render",
      { path: "assets/bot.sculpt", probe: true },
      rejectCtx(),
    );
    expect(r.isError).toBeFalsy();
  });

  it("tolak az di luar jangkauan (zod guard)", async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    const r = await registry.dispatch("asset3d_render", { path: "assets/bot.sculpt", az: 999 }, ctx());
    expect(r.isError).toBe(true);
  });

  it("D190 (Batch 4): quality gate FAIL untuk part terputus, critical tercantum", async () => {
    const BAD = 'scene "Bad"\npart two = box(1, 1, 1) + box(1, 1, 1).move(5, 0, 0)\n';
    const r = await registry.dispatch("asset3d_eval", { path: "assets/bad.sculpt", source: BAD }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["quality"]).toBe("fail");
    const crit = res["criticalIssues"] as string[];
    expect(crit.some((c) => c.includes("disconnected"))).toBe(true);
    expect(String(res["note"])).toContain("FAIL");
  });

  it("D190 (Batch 4): scene bersih → quality pass + junctions tercatat", async () => {
    const r = await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["quality"]).toBe("pass");
    expect(res["criticalIssues"]).toBeUndefined();
  });
});

describe("asset3d_bake (D215)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerSculptTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-sculpt-"));
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("menulis <stem>-baked.glb unlit + report deterministik", { timeout: 60000 }, async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    const r = await registry.dispatch("asset3d_bake", { path: "assets/bot.sculpt" }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as Record<string, unknown>;
    expect(res["baked"]).toBe("assets/bot-baked.glb");
    const bytes = fs.readFileSync(path.join(ws, "assets", "bot-baked.glb"));
    expect(bytes.length).toBeGreaterThan(100);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(dv.getUint32(0, true)).toBe(0x46546c67);
    const jsonLen = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen))) as Record<string, unknown>;
    expect(json.extensionsUsed).toEqual(["KHR_materials_unlit"]);
    expect((json.meshes as unknown[]).length).toBe(2);
    expect((json.images as unknown[]).length).toBe(1);
    const rep = res["report"] as Record<string, Record<string, unknown>>;
    expect(rep?.["mode"]).toBe("stylized");
    expect(rep?.["invalidation"]?.["algo"]).toBe("bake1");
    expect(rep?.["invalidation"]?.["pose"]).toBe("rest");
    expect((rep?.["atlas"] as Record<string, unknown> | undefined)?.["parts"]).toBe(2);
    // deterministik: bake ulang byte identik
    await registry.dispatch("asset3d_bake", { path: "assets/bot.sculpt" }, ctx());
    const bytes2 = fs.readFileSync(path.join(ws, "assets", "bot-baked.glb"));
    expect(bytes2.equals(bytes)).toBe(true);
  });

  it("opsi resolution/aoRays mengubah atlas dan hash invalidation", { timeout: 60000 }, async () => {
    await registry.dispatch("asset3d_eval", { path: "assets/bot.sculpt", source: BOT }, ctx());
    const a = await registry.dispatch("asset3d_bake", { path: "assets/bot.sculpt", resolution: 128, aoRays: 8 }, ctx());
    const b = await registry.dispatch("asset3d_bake", { path: "assets/bot.sculpt", resolution: 128 }, ctx());
    expect(a.isError).toBeFalsy();
    expect(b.isError).toBeFalsy();
    const ra = ((a.result as Record<string, unknown>)["report"] ?? {}) as Record<string, Record<string, unknown>>["report"];
    const rb = ((b.result as Record<string, unknown>)["report"] ?? {}) as Record<string, Record<string, unknown>>["report"];
    expect((ra["atlas"] as Record<string, unknown> | undefined)?.["size"]).toBe(128);
    expect((ra["invalidation"] as Record<string, unknown> | undefined)?.["aoRays"]).toBe(8);
    expect((rb["invalidation"] as Record<string, unknown> | undefined)?.["aoRays"]).toBe(24);
    expect((ra["invalidation"] as Record<string, unknown>)["geometry"]).toBe((rb["invalidation"] as Record<string, unknown>)["geometry"]);
  });

  it("error path: path tanpa .sculpt / file tak ada", async () => {
    const r1 = await registry.dispatch("asset3d_bake", { path: "assets/bot.txt" }, ctx());
    expect(r1.isError).toBe(true);
    const r2 = await registry.dispatch("asset3d_bake", { path: "assets/ghost.sculpt" }, ctx());
    expect(r2.isError).toBe(true);
  });
});

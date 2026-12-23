// D233: tool video_write — validasi skema sebelum tulis, ekstensi
// .video.json dijaga, path traversal ditolak, approval mengikuti pola
// diagram_write (code|docs|reports + videos/), root = ctx.workspacePath,
// hasil tulis menyertakan lint + durasi.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerVideoTools } from "../tools/video-tools.js";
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

const validDoc = {
  format: "yui-video",
  version: 1,
  title: "Launch teaser",
  scenes: [
    {
      id: "hook",
      title: "The problem",
      t0: 0,
      t1: 3,
      storyboardNodeId: "beat-01",
      visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
      caption: "The problem",
      voice: { text: "Every studio ships slower than it plans.", tone: "calm" },
    },
    {
      id: "reveal",
      title: "The answer",
      t0: 3,
      t1: 7,
      storyboardNodeId: "beat-02",
      visual: { kind: "kinetic-text", lines: ["Persona teams", "with storyboard review"] },
    },
  ],
};

describe("video_write (D233)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerVideoTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-video-"));
    fs.mkdirSync(path.join(ws, "videos"), { recursive: true });
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("menulis dokumen valid + ringkasan durasi/scene + lint kosong", async () => {
    const r = await registry.dispatch("video_write", { path: "videos/teaser.video.json", doc: validDoc }, ctx());
    expect(r.isError).toBeFalsy();
    expect(r.result).toMatchObject({ path: "videos/teaser.video.json", title: "Launch teaser", durationSec: 7, scenes: 2 });
    expect(fs.existsSync(path.join(ws, "videos/teaser.video.json"))).toBe(true);
  });

  it("tolak path tanpa ekstensi .video.json + traversal", async () => {
    const r1 = await registry.dispatch("video_write", { path: "videos/teaser.json", doc: validDoc }, ctx());
    expect(r1.isError).toBe(true);
    const r2 = await registry.dispatch("video_write", { path: "../evil.video.json", doc: validDoc }, ctx());
    expect(r2.isError).toBe(true);
  });

  it("tolak doc invalid (overlap) dengan pesan terstruktur", async () => {
    const overlap = {
      ...validDoc,
      scenes: [
        validDoc.scenes[0],
        { ...validDoc.scenes[1]!, t0: 2, t1: 7 },
      ],
    };
    const r = await registry.dispatch("video_write", { path: "videos/bad.video.json", doc: overlap }, ctx());
    expect(r.isError).toBe(true);
    expect(JSON.stringify(r.result)).toMatch(/overlap/);
    expect(fs.existsSync(path.join(ws, "videos/bad.video.json"))).toBe(false);
  });

  it("hasil tulis menyertakan lint (gap) — persona self-correct", async () => {
    const gap = {
      ...validDoc,
      scenes: [
        validDoc.scenes[0],
        { ...validDoc.scenes[1]!, t0: 5, t1: 8 },
      ],
    };
    const r = await registry.dispatch("video_write", { path: "videos/gap.video.json", doc: gap }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as { lint: { rule: string }[]; note?: string };
    expect(res.lint.map((l) => l.rule)).toContain("video-scene-gap");
    expect(res.note).toBeTruthy();
  });

  it("approval: bebas di videos/, minta persetujuan di luar (root file)", async () => {
    const ok = await registry.dispatch("video_write", { path: "videos/x.video.json", doc: validDoc }, ctx());
    expect(ok.isError).toBeFalsy();
    // root: minta persetujuan; ctx menolak → tool TIDAK menulis.
    const root = await registry.dispatch("video_write", { path: "x.video.json", doc: validDoc }, ctx());
    expect(root.isError).toBe(true);
    expect(fs.existsSync(path.join(ws, "x.video.json"))).toBe(false);
  });
});

// ---- D234: gate storyboard-first (verifikasi cross-file) ----
const storyboardDoc = {
  format: "yui-diagram",
  version: 1,
  title: "Teaser storyboard",
  size: { w: 1200, h: 800 },
  nodes: [
    { id: "beat-01", type: "text", x: 40, y: 40, w: 320, h: 120, title: "The problem", text: "hook" },
    { id: "beat-02", type: "text", x: 40, y: 200, w: 320, h: 120, title: "The answer", text: "reveal" },
  ],
  edges: [{ from: "beat-01", to: "beat-02", kind: "arrow" }],
};

describe("video_write storyboard gate (D234)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerVideoTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-video-sb-"));
    fs.mkdirSync(path.join(ws, "videos"), { recursive: true });
    fs.mkdirSync(path.join(ws, "storyboard"), { recursive: true });
    fs.writeFileSync(
      path.join(ws, "storyboard", "teaser.diagram.json"),
      JSON.stringify(storyboardDoc, null, 1),
    );
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("storyboard cocok: ringkasan nodes/matched + file tertulis", async () => {
    const r = await registry.dispatch(
      "video_write",
      { path: "videos/teaser.video.json", doc: validDoc, storyboard: "storyboard/teaser.diagram.json" },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    const res = r.result as { storyboard?: { path: string; nodes: number; matched: number; missing: string[] }; bytes?: number };
    expect(res.storyboard).toEqual({ path: "storyboard/teaser.diagram.json", nodes: 2, matched: 2, missing: [] });
    expect(fs.existsSync(path.join(ws, "videos", "teaser.video.json"))).toBe(true);
    // D238: bytes di result → kartu artefak chat (hydration {path, bytes}).
    expect(res.bytes).toBe(fs.statSync(path.join(ws, "videos", "teaser.video.json")).size);
    // D237: refer storyboard di-PERSIST ke doc (dua arah review).
    const written = JSON.parse(fs.readFileSync(path.join(ws, "videos", "teaser.video.json"), "utf-8"));
    expect(written.storyboard).toBe("storyboard/teaser.diagram.json");
  });

  it("D237: tanpa arg storyboard → doc tanpa field storyboard (payload bersih)", async () => {
    await registry.dispatch("video_write", { path: "videos/plain.video.json", doc: validDoc }, ctx());
    const written = JSON.parse(fs.readFileSync(path.join(ws, "videos", "plain.video.json"), "utf-8"));
    expect(written.storyboard).toBeUndefined();
  });

  it("storyboardNodeId tidak ada di storyboard → DITOLAK (gate), file tidak tertulis", async () => {
    const mismatched = {
      ...validDoc,
      scenes: [validDoc.scenes[0], { ...validDoc.scenes[1]!, storyboardNodeId: "beat-99" }],
    };
    const r = await registry.dispatch(
      "video_write",
      { path: "videos/bad.video.json", doc: mismatched, storyboard: "storyboard/teaser.diagram.json" },
      ctx(),
    );
    expect(r.isError).toBe(true);
    expect(JSON.stringify(r.result)).toMatch(/storyboard mismatch/);
    expect(JSON.stringify(r.result)).toMatch(/beat-99/);
    expect(fs.existsSync(path.join(ws, "videos/bad.video.json"))).toBe(false);
  });

  it("storyboard tidak terbaca / ekstensi salah → error jujur (storyboard-first)", async () => {
    const r1 = await registry.dispatch(
      "video_write",
      { path: "videos/x.video.json", doc: validDoc, storyboard: "storyboard/missing.diagram.json" },
      ctx(),
    );
    expect(r1.isError).toBe(true);
    expect(JSON.stringify(r1.result)).toMatch(/tidak terbaca/);
    const r2 = await registry.dispatch(
      "video_write",
      { path: "videos/x.video.json", doc: validDoc, storyboard: "storyboard/teaser.json" },
      ctx(),
    );
    expect(r2.isError).toBe(true);
    expect(JSON.stringify(r2.result)).toMatch(/.diagram.json/);
  });

  it("tanpa param storyboard tapi scene merefer node → tip di note", async () => {
    const r = await registry.dispatch("video_write", { path: "videos/teaser.video.json", doc: validDoc }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as { note?: string; storyboard?: unknown };
    expect(res.storyboard).toBeUndefined();
    expect(res.note).toMatch(/storyboard/);
  });
});

// ---- D235: gate sculpt (cross-file, pola storyboard) ----
const SPIN_BOT = `scene "SpinBot"
part base = box(0.8, 0.4, 0.8)
  mat matte_plastic
part lamp = sphere(r=0.25, seg=24).on(base, top, gap=0.02)
  mat metal
  parent base
anim spin part=lamp prop=rot
  key 0.0 (0, 0, 0)
  key 2.0 (0, 360, 0)
`;

const sculptDoc = {
  format: "yui-video",
  version: 1,
  title: "Sculpt teaser",
  scenes: [
    {
      id: "shot",
      title: "Hero spin",
      t0: 0,
      t1: 4,
      storyboardNodeId: "beat-01",
      visual: {
        kind: "sculpt",
        path: "assets/spin.sculpt",
        anim: "spin",
        camera: { az: 20, el: 10, dist: 1.2 },
      },
      caption: "The hero, turning",
    },
    {
      id: "outro",
      title: "Outro",
      t0: 4,
      t1: 7,
      storyboardNodeId: "beat-02",
      visual: { kind: "kinetic-text", lines: ["Studio persona"] },
    },
  ],
};

describe("video_write sculpt gate (D235)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerVideoTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-video-s2-"));
    fs.mkdirSync(path.join(ws, "videos"), { recursive: true });
    fs.mkdirSync(path.join(ws, "assets"), { recursive: true });
    fs.writeFileSync(path.join(ws, "assets", "spin.sculpt"), SPIN_BOT);
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("sculpt scene valid: file terbaca, anim cocok, ringkasan sculpts", async () => {
    const r = await registry.dispatch("video_write", { path: "videos/hero.video.json", doc: sculptDoc }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as { sculpts?: { path: string; anims: string[] }[] };
    expect(res.sculpts).toEqual([{ path: "assets/spin.sculpt", anims: ["spin"] }]);
    expect(fs.existsSync(path.join(ws, "videos", "hero.video.json"))).toBe(true);
  });

  it("anim tidak ada di file .sculpt → DITOLAK, file tidak tertulis", async () => {
    const bad = JSON.parse(JSON.stringify(sculptDoc)) as typeof sculptDoc;
    (bad.scenes[0]!.visual as { anim: string }).anim = "nope";
    const r = await registry.dispatch("video_write", { path: "videos/bad.video.json", doc: bad }, ctx());
    expect(r.isError).toBe(true);
    expect(JSON.stringify(r.result)).toMatch(/sculpt anim mismatch/);
    expect(JSON.stringify(r.result)).toMatch(/spin/); // track tersedia disebut
    expect(fs.existsSync(path.join(ws, "videos", "bad.video.json"))).toBe(false);
  });

  it("file .sculpt tidak ada → error jujur; ekstensi salah → ditolak", async () => {
    const missing = JSON.parse(JSON.stringify(sculptDoc)) as typeof sculptDoc;
    (missing.scenes[0]!.visual as { path: string }).path = "assets/ghost.sculpt";
    const r1 = await registry.dispatch("video_write", { path: "videos/x.video.json", doc: missing }, ctx());
    expect(r1.isError).toBe(true);
    expect(JSON.stringify(r1.result)).toMatch(/tidak terbaca/);
    const wrongExt = JSON.parse(JSON.stringify(sculptDoc)) as typeof sculptDoc;
    (wrongExt.scenes[0]!.visual as { path: string }).path = "assets/spin.json";
    const r2 = await registry.dispatch("video_write", { path: "videos/x.video.json", doc: wrongExt }, ctx());
    expect(r2.isError).toBe(true);
    expect(JSON.stringify(r2.result)).toMatch(/.sculpt/);
  });

  it("sculpt tanpa anim + durasi 12s+ → static-scene (anim = motion)", async () => {
    const still = JSON.parse(JSON.stringify(sculptDoc)) as typeof sculptDoc;
    const v = still.scenes[0]!.visual as { anim?: string };
    delete v.anim;
    still.scenes[0]!.t1 = 14;
    still.scenes[1]!.t0 = 14;
    still.scenes[1]!.t1 = 17;
    const r = await registry.dispatch("video_write", { path: "videos/still.video.json", doc: still }, ctx());
    expect(r.isError).toBeFalsy();
    const res = r.result as { lint: { rule: string }[] };
    expect(res.lint.map((i) => i.rule)).toContain("video-static-scene");
  });
});

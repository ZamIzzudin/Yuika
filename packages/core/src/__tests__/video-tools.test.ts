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
    const res = r.result as { storyboard?: { path: string; nodes: number; matched: number; missing: string[] } };
    expect(res.storyboard).toEqual({ path: "storyboard/teaser.diagram.json", nodes: 2, matched: 2, missing: [] });
    expect(fs.existsSync(path.join(ws, "videos", "teaser.video.json"))).toBe(true);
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

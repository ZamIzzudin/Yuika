// D233: test dokumen video (.video.json) — skema (overlap, duplikat id,
// t1>t0, kinetic-text budget), parse error terstruktur, durasi,
// sceneAt/sceneProgress, lint pacing/timing.
import { describe, expect, it } from "vitest";
import { sceneAt, sceneProgress, videoDuration, VideoDoc, parseVideoDoc, videoLint } from "../video/index.js";

const scene = (id: string, t0: number, t1: number, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Scene ${id}`,
  t0,
  t1,
  visual: { kind: "kinetic-text", lines: ["hello world"] },
  ...extra,
});

const doc = (scenes: unknown[]) => VideoDoc.parse({ format: "yui-video", version: 1, title: "demo", scenes });

describe("D233 VideoDoc schema", () => {
  it("valid: scene minimal + default (fps 30, size 1280x720, background default)", () => {
    const d = doc([scene("a", 0, 2)]);
    expect(d.fps).toBe(30);
    expect(d.size).toEqual({ w: 1280, h: 720 });
    expect(d.scenes[0]!.background).toBe("#101418");
    expect(d.scenes[0]!.visual.kind).toBe("kinetic-text");
  });

  it("tolak overlap waktu antar scene (error, bukan lint)", () => {
    expect(() => doc([scene("a", 0, 4), scene("b", 3, 6)])).toThrow(/overlap/);
  });

  it("tolak id duplikat + t1 <= t0 + doc kosong", () => {
    expect(() => doc([scene("a", 0, 3), scene("a", 4, 6)])).toThrow(/duplicate/);
    expect(() => doc([scene("a", 4, 4)])).toThrow(/greater than t0/);
    expect(() => VideoDoc.parse({ format: "yui-video", version: 1, title: "x", scenes: [] })).toThrow();
  });

  it("kinetic text total > 240 char ditolak; image scene valid", () => {
    expect(() =>
      doc([scene("a", 0, 3, { visual: { kind: "kinetic-text", lines: ["x".repeat(130), "y".repeat(130)] } })]),
    ).toThrow(/exceeds/);
    const d = doc([
      scene("a", 0, 3, { visual: { kind: "image", path: "uploads/mood.png", fit: "cover", credit: "ref" } }),
    ]);
    expect(d.scenes[0]!.visual.kind).toBe("image");
  });

  it("gap antar scene VALID di skema (jadi warning lint, bukan error)", () => {
    expect(() => doc([scene("a", 0, 2), scene("b", 3, 5)])).not.toThrow();
  });
});

describe("D233 parseVideoDoc / durasi / waktu", () => {
  const raw = JSON.stringify({ format: "yui-video", version: 1, title: "t", scenes: [scene("a", 0, 2), scene("b", 2, 5)] });

  it("parse ok → doc; JSON korup → error terstruktur", () => {
    const r = parseVideoDoc(raw);
    expect(r.ok).toBe(true);
    const bad = parseVideoDoc("{oops");
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toMatch(/JSON/);
  });

  it("videoDuration = akhir scene terakhir (bukan fps)", () => {
    expect(videoDuration(doc([scene("a", 0, 2), scene("b", 2, 5.5)]))).toBeCloseTo(5.5, 5);
  });

  it("sceneAt: rentang [t0,t1); null di gap; sceneProgress clamp", () => {
    const d = doc([scene("a", 0, 2), scene("b", 3, 5)]);
    expect(sceneAt(d, 0)!.id).toBe("a");
    expect(sceneAt(d, 1.999)!.id).toBe("a");
    expect(sceneAt(d, 2)).toBeNull(); // gap
    expect(sceneAt(d, 4)!.id).toBe("b");
    expect(sceneAt(d, 99)).toBeNull();
    expect(sceneProgress(d.scenes[1]!, 3)).toBe(0);
    expect(sceneProgress(d.scenes[1]!, 4)).toBeCloseTo(0.5, 5);
    expect(sceneProgress(d.scenes[1]!, 99)).toBe(1);
  });
});

describe("D233 videoLint", () => {
  it("gap + opening gap + tanpa storyboard ref", () => {
    const issues = videoLint(doc([scene("a", 1, 2), scene("b", 3, 5)]));
    const rules = issues.map((i) => i.rule);
    expect(rules).toContain("video-opening-gap");
    expect(rules).toContain("video-scene-gap");
    expect(rules.filter((r) => r === "video-no-storyboard-ref").length).toBe(2);
  });

  it("rapid cut < 1.5s; static scene > 12s", () => {
    const issues = videoLint(doc([scene("a", 0, 1), scene("b", 1, 20)]));
    expect(issues.find((i) => i.rule === "video-rapid-cut")?.target).toBe("a");
    expect(issues.find((i) => i.rule === "video-static-scene")?.target).toBe("b");
  });

  it("voice pace: 30 kata butuh ~12s; scene 4s → warn; caption panjang → info", () => {
    const words = "word ".repeat(30).trim();
    const issues = videoLint(
      doc([scene("a", 0, 4, { voice: { text: words }, caption: "c".repeat(90) })]),
    );
    const pace = issues.find((i) => i.rule === "voice-pace");
    expect(pace).toBeTruthy();
    expect(pace!.message).toMatch(/about 12s/);
    expect(issues.find((i) => i.rule === "caption-long")).toBeTruthy();
  });

  it("doc sehat: hanya info no-storyboard (atau kosong bila semua direfer)", () => {
    const issues = videoLint(
      doc([scene("a", 0, 4, { storyboardNodeId: "beat-01" }), scene("b", 4, 8, { storyboardNodeId: "beat-02" })]),
    );
    expect(issues).toEqual([]);
  });
});

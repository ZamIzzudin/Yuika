// D233: test dokumen video (.video.json) — skema (overlap, duplikat id,
// t1>t0, kinetic-text budget), parse error terstruktur, durasi,
// sceneAt/sceneProgress, lint pacing/timing.
import { describe, expect, it } from "vitest";
import {
  sceneAt,
  sceneProgress,
  videoDuration,
  VideoDoc,
  parseVideoDoc,
  videoLint,
  evalKeyTrack,
  sceneMotion,
  type KeyTrack,
} from "../video/index.js";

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
    expect(d.storyboard).toBeUndefined();
  });

  it("D237: storyboard optional di-persist (refer .diagram.json, dua arah)", () => {
    const d = VideoDoc.parse({ ...doc([scene("a", 0, 2)]), storyboard: "storyboard/teaser.diagram.json" });
    expect(d.storyboard).toBe("storyboard/teaser.diagram.json");
    // string kosong ditolak (min 1).
    expect(() =>
      VideoDoc.parse({ ...doc([scene("a", 0, 2)]), storyboard: "" })).toThrow(/storyboard/);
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

// ---- D234: motion keyframe ----
const tr = (keys: [number, number, string?][]): KeyTrack => ({
  keys: keys.map(([t, value, ease]) => ({
    t,
    value,
    ease: ((ease ?? "linear") as KeyTrack["keys"][number]["ease"]),
  })),
});

describe("D234 evalKeyTrack / sceneMotion", () => {
  it("linear: midpoint tepat; clamp sebelum key pertama & sesudah terakhir", () => {
    const t = tr([
      [0, 0],
      [4, 1],
    ]);
    expect(evalKeyTrack(t, 2)).toBeCloseTo(0.5, 6);
    expect(evalKeyTrack(t, -1)).toBe(0);
    expect(evalKeyTrack(t, 99)).toBe(1);
  });

  it("ease kuadratik: in lambat-mulai, out cepat-mulai, inout S-curve", () => {
    const seg = (ease: string) =>
      tr([
        [0, 0, "linear"],
        [1, 1, ease],
      ]);
    expect(evalKeyTrack(seg("in"), 0.5)).toBeCloseTo(0.25, 6);
    expect(evalKeyTrack(seg("out"), 0.5)).toBeCloseTo(0.75, 6);
    expect(evalKeyTrack(seg("inout"), 0.25)).toBeCloseTo(0.125, 6);
    expect(evalKeyTrack(seg("inout"), 0.75)).toBeCloseTo(0.875, 6);
  });

  it("multi-key: segmen yang benar dipakai (bukan global)", () => {
    const t = tr([
      [0, 0],
      [2, 2],
      [4, 2],
    ]); // segmen kedua datar
    expect(evalKeyTrack(t, 1)).toBeCloseTo(1, 6);
    expect(evalKeyTrack(t, 3)).toBeCloseTo(2, 6);
  });

  it("sceneMotion: t GLOBAL dievaluasi relatif t0; default tanpa gerak", () => {
    const d = doc([
      scene("a", 2, 6, {
        motion: {
          panX: tr([
            [0, 0],
            [4, 0.1],
          ]),
          zoom: tr([
            [0, 1],
            [4, 1.12],
          ]),
        },
      }),
    ]);
    expect(sceneMotion(d.scenes[0]!, 2)).toEqual({ panX: 0, panY: 0, zoom: 1 });
    expect(sceneMotion(d.scenes[0]!, 4).panX).toBeCloseTo(0.05, 6);
    expect(sceneMotion(d.scenes[0]!, 4).zoom).toBeCloseTo(1.06, 6);
    const plain = doc([scene("b", 0, 2)]);
    expect(sceneMotion(plain.scenes[0]!, 1)).toEqual({ panX: 0, panY: 0, zoom: 1 });
  });
});

describe("D234 motion schema + lint", () => {
  const motion = (panKeys: unknown, zoomKeys?: unknown) => ({
    motion: {
      panX: panKeys,
      ...(zoomKeys ? { zoom: zoomKeys } : {}),
    },
  });

  it("valid: motion pan/zoom lolos + tidak memicu static-scene", () => {
    const d = doc([
      scene("a", 0, 20, {
        motion: {
          panX: tr([
            [0, 0],
            [20, 0.08],
          ]),
          zoom: tr([
            [0, 1],
            [20, 1.05],
          ]),
        },
      }),
    ]);
    expect(d.scenes[0]!.motion?.zoom?.keys[0]?.value).toBe(1);
    const rules = videoLint(d).map((i) => i.rule);
    expect(rules).not.toContain("video-static-scene");
  });

  it("tolak: t tidak naik, value di luar batas, key pertama bukan t:0", () => {
    expect(() =>
      doc([scene("a", 0, 4, motion({ keys: [{ t: 0, value: 0 }, { t: 0, value: 1 }] }))]),
    ).toThrow(/strictly increasing/);
    expect(() =>
      doc([scene("a", 0, 4, motion({ keys: [{ t: 0, value: 0.9 }, { t: 2, value: 0.1 }] }))]),
    ).toThrow(/within -0.5..0.5/);
    expect(() =>
      doc([scene("a", 0, 4, motion(undefined, { keys: [{ t: 0, value: 0.4 }, { t: 2, value: 9 }] }))]),
    ).toThrow(/within 0.5..3/);
    expect(() =>
      doc([scene("a", 0, 4, motion({ keys: [{ t: 1, value: 0 }, { t: 2, value: 0.1 }] }))]),
    ).toThrow(/key at t:0/);
  });

  it("lint: key ekor melebihi durasi scene → info; pan pada image contain → warn", () => {
    const d = doc([
      scene("a", 0, 4, {
        visual: { kind: "image", path: "uploads/mood.png", fit: "contain" },
        motion: {
          panX: tr([
            [0, 0],
            [9, 0.1],
          ]),
        },
      }),
    ]);
    const issues = videoLint(d);
    expect(issues.find((i) => i.rule === "video-motion-keys-overflow")?.message).toMatch(/beyond the scene end/);
    expect(issues.find((i) => i.rule === "video-motion-contain-pan")?.message).toMatch(/contain-fit/);
  });
});

// ---- D235: visual kind "sculpt" ----
describe("D235 sculpt visual (schema + lint)", () => {
  const sculpt = (extra: Record<string, unknown> = {}) => ({
    kind: "sculpt",
    path: "assets/hero.sculpt",
    ...extra,
  });

  it("valid: path + anim + camera lolos; default tanpa anim/camera", () => {
    const d = doc([
      scene("a", 0, 4, {
        visual: sculpt({ anim: "spin", camera: { az: 20, el: 10, dist: 1.2 } }),
      }),
    ]);
    expect(d.scenes[0]!.visual.kind).toBe("sculpt");
    if (d.scenes[0]!.visual.kind === "sculpt") {
      expect(d.scenes[0]!.visual.anim).toBe("spin");
      expect(d.scenes[0]!.visual.camera?.el).toBe(10);
    }
    const plain = doc([scene("b", 0, 2, { visual: sculpt() })]);
    expect(plain.scenes[0]!.visual.kind).toBe("sculpt");
  });

  it("tolak: camera di luar rentang (el 90 / dist 0.1)", () => {
    expect(() => doc([scene("a", 0, 4, { visual: sculpt({ camera: { el: 90 } }) })])).toThrow();
    expect(() => doc([scene("a", 0, 4, { visual: sculpt({ camera: { dist: 0.1 } }) })])).toThrow();
  });

  it("lint: sculpt + anim = bergerak (bukan static); tanpa anim = static >12s", () => {
    const withAnim = doc([
      scene("a", 0, 20, { visual: sculpt({ anim: "spin" }) }),
    ]);
    expect(videoLint(withAnim).map((i) => i.rule)).not.toContain("video-static-scene");
    const still = doc([scene("a", 0, 20, { visual: sculpt() })]);
    expect(videoLint(still).map((i) => i.rule)).toContain("video-static-scene");
  });
});

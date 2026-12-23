// D237: unit test contract attach section video (lib/video/ref.ts) —
// payload, kap, roundtrip build/parse, label, dua arah via storyboardNodeId.
import { describe, expect, it } from "vitest";
import { parseVideoDoc } from "@yuika/core/video";
import {
  buildVideoAttachmentText,
  makeVideoRefs,
  MAX_VIDEO_SCENES_PER_REF,
  parseVideoAttachment,
  videoRefLabel,
  VIDEO_ATTACH_MARKER,
} from "../ref";

const RAW = JSON.stringify({
  format: "yui-video",
  version: 1,
  title: "Crew teaser",
  scenes: [
    {
      id: "hook",
      title: "The problem",
      t0: 0,
      t1: 4,
      storyboardNodeId: "beat-01",
      background: "#101418",
      visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
      caption: "The problem",
      voice: { text: "Studios ship slow when review comes last", tone: "neutral" },
    },
    {
      id: "reveal",
      title: "The answer",
      t0: 4,
      t1: 8,
      storyboardNodeId: "beat-02",
      visual: { kind: "kinetic-text", lines: ["Storyboard review"] },
    },
    { id: "outro", title: "Logo", t0: 8, t1: 10, visual: { kind: "kinetic-text", lines: ["Yuika"] } },
  ],
});

function doc() {
  const p = parseVideoDoc(RAW);
  if (!p.ok) throw new Error("fixture invalid");
  return p.doc;
}

describe("D237 makeVideoRefs", () => {
  it("payload: scene terpilih (urut dokumen), ringkasan + JSON verbatim", () => {
    const refs = makeVideoRefs("videos/teaser.video.json", doc(), ["outro", "hook"]);
    expect(refs).toHaveLength(1);
    const r = refs[0]!;
    expect(r.relPath).toBe("videos/teaser.video.json");
    expect(r.fileName).toBe("teaser.video.json");
    expect(r.title).toBe("Crew teaser");
    expect(r.totalScenes).toBe(3);
    expect(r.durationSec).toBe(10);
    expect(r.sceneIds).toEqual(["hook", "outro"]);
    expect(r.sceneSummaries[0]).toBe("hook 0-4s (kinetic-text [beat-01])");
    expect(r.sceneSummaries[1]).toBe("outro 8-10s (kinetic-text)");
    expect(JSON.parse(r.sceneSources[0]!)).toMatchObject({ id: "hook", storyboardNodeId: "beat-01" });
  });

  it("kap: maks scene per ref; scene tak dikenal diabaikan; kosong → []", () => {
    const d = doc();
    const many = {
      ...d,
      scenes: Array.from({ length: 20 }, (_, i) => ({
        id: `s${i}`,
        title: `S${i}`,
        t0: i,
        t1: i + 1,
        background: "#101418",
        visual: { kind: "kinetic-text" as const, lines: ["x"], emphasis: "none" as const },
      })),
    };
    const all = many.scenes.map((s) => s.id);
    const capped = makeVideoRefs("videos/many.video.json", many, all)[0]!;
    expect(capped.sceneIds).toHaveLength(MAX_VIDEO_SCENES_PER_REF);
    expect(capped.sceneIds[0]).toBe("s0");
    // id tak dikenal saja → []
    expect(makeVideoRefs("videos/x.video.json", d, ["nope"])).toEqual([]);
    expect(makeVideoRefs("videos/x.video.json", d, [])).toEqual([]);
  });

  it("label chip dipangkas bila lebih dari 2 scene", () => {
    const r = makeVideoRefs("videos/teaser.video.json", doc(), ["hook", "reveal", "outro"])[0]!;
    const l = videoRefLabel(r);
    expect(l).toContain('teaser.video.json "Crew teaser"');
    expect(l).toContain("hook 0-4s");
    expect(l).toContain("+1");
  });
});

describe("D237 buildVideoAttachmentText / parseVideoAttachment", () => {
  it("roundtrip: marker + baris ringkasan + fenced json + hint dua arah", () => {
    const refs = makeVideoRefs("videos/teaser.video.json", doc(), ["hook", "reveal"]);
    const text = buildVideoAttachmentText(refs);
    expect(text.startsWith(VIDEO_ATTACH_MARKER)).toBe(true);
    expect(text).toContain('- videos/teaser.video.json "Crew teaser" / scenes: hook 0-4s (kinetic-text [beat-01])');
    expect(text).toContain("(2 of 3, total 10s)");
    expect(text).toContain("```json");
    expect(text).toContain("storyboard node ids");
    expect(text).toContain("video_write");

    const parsed = parseVideoAttachment(`Tighten the hook.\n\n${text}`);
    expect(parsed).not.toBeNull();
    expect(parsed!.text).toBe("Tighten the hook.");
    expect(parsed!.labels).toHaveLength(1);
    expect(parsed!.labels[0]).toContain("hook 0-4s");
    // source = beberapa JSON scene digabung "\n\n" (bukan satu dokumen):
    // verbatim per scene, dipisah utk parse.
    const parts = parsed!.source.split("\n\n");
    expect(parts).toHaveLength(2);
    expect(JSON.parse(parts[0]!)).toMatchObject({ id: "hook" });
    expect(JSON.parse(parts[1]!)).toMatchObject({ id: "reveal", storyboardNodeId: "beat-02" });
  });

  it("tanpa marker → null; marker polos tanpa data → null", () => {
    expect(parseVideoAttachment("plain message")).toBeNull();
    expect(parseVideoAttachment(VIDEO_ATTACH_MARKER)).toBeNull();
  });
});

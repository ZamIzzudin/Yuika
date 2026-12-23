// D239: unit test helper murni export (lib/video/export.ts) — nama file
// + pemilihan mime. Loop MediaRecorder/timeline = DOM realtime, dibuktikan
// di e2e video.spec (D239).
import { describe, expect, it } from "vitest";
import { exportVideoName, pickRecorderMime } from "../export";

describe("D239 exportVideoName", () => {
  it("basename + .webm; ekstensi lama dipangkas", () => {
    expect(exportVideoName("videos/teaser.video.json")).toBe("teaser.webm");
    expect(exportVideoName("Videos/UP.Video.JSON")).toBe("UP.webm");
    expect(exportVideoName("x.json")).toBe("x.webm");
    expect(exportVideoName("a\\b\\cut.video.json")).toBe("cut.webm");
  });
});

describe("D239 pickRecorderMime", () => {
  it("preferensi VP9 → VP8 → webm polos; tak ada → null (error jujur)", () => {
    expect(pickRecorderMime(() => true)).toBe("video/webm;codecs=vp9");
    expect(pickRecorderMime((t) => !t.includes("vp9"))).toBe("video/webm;codecs=vp8");
    expect(pickRecorderMime((t) => t === "video/webm")).toBe("video/webm");
    expect(pickRecorderMime(() => false)).toBeNull();
  });

  it("D241: varian audio (opus) bila trek voice disertakan", () => {
    expect(pickRecorderMime(() => true, true)).toBe("video/webm;codecs=vp9,opus");
    expect(pickRecorderMime((t) => !t.includes("vp9"), true)).toBe("video/webm;codecs=vp8,opus");
    // fallback terakhir tetap webm polos (audio ikut, codec default).
    expect(pickRecorderMime((t) => t === "video/webm", true)).toBe("video/webm");
  });
});

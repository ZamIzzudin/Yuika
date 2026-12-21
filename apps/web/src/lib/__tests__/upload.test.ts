// D183: unit test helper upload — query builder + pemetaan error (bagian
// murni; XHR sendiri tidak di-unit-test, jalur penuh lewat e2e).
import { describe, expect, it } from "vitest";
import { buildUploadQuery, mapUploadError } from "../upload";

describe("D183: buildUploadQuery", () => {
  it("scope session (lampiran chat)", () => {
    expect(buildUploadQuery("robot.glb", { session: "s1" })).toBe(
      "name=robot.glb&session=s1",
    );
  });

  it("scope project (Files) + kind image (D92)", () => {
    expect(buildUploadQuery("tex.png", { project: "p1", kind: "image" })).toBe(
      "name=tex.png&project=p1&kind=image",
    );
  });

  it("nama di-encode (spasi → '+', decode URLSearchParams server mengerti)", () => {
    const q = buildUploadQuery("my file.md", { project: "p1" });
    expect(q).toContain("name=my+file.md");
  });
});

describe("D183: mapUploadError", () => {
  it("413 Fastify → pesan limit English (bukan 'Payload Too Large' teknis)", () => {
    expect(mapUploadError(413, { statusCode: 413, message: "request body too large" } as never)).toBe(
      "file too large (max 64 MB)",
    );
  });

  it("400 route → error field dipakai", () => {
    expect(mapUploadError(400, { error: "unsupported format .exe (allowed: pdf, xlsx, xls, csv, md, txt, json, html, yaml, glb, gltf, sculpt)" })).toContain(
      "unsupported format .exe",
    );
  });

  it("fallback saat body kosong", () => {
    expect(mapUploadError(500, {})).toBe("upload failed");
  });
});

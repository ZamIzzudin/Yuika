// D184: sanitizeUploadName mode "any" (lampiran chat: dokumen ATAU gambar).
import { describe, expect, it } from "vitest";
import { sanitizeUploadName } from "../upload-util.js";

describe("sanitizeUploadName any-mode (D184)", () => {
  it("mode any: gambar + dokumen + 3D lolos", () => {
    for (const name of ["a.png", "b.JPG", "c.webp", "d.gif", "e.pdf", "f.md", "g.glb", "h.sculpt"]) {
      const r = sanitizeUploadName(name, { any: true });
      expect("error" in r ? r.error : r.name).toBe(name.toLowerCase() === "b.jpg" ? "b.JPG" : name);
    }
  });

  it("mode any: exe tetap ditolak dengan daftar allowed gabungan", () => {
    const r = sanitizeUploadName("v.exe", { any: true });
    expect("error" in r && r.error).toContain("unsupported format .exe");
    expect("error" in r && r.error).toContain("png, jpg, jpeg, webp, gif");
    expect("error" in r && r.error).toContain("glb, gltf, sculpt");
  });

  it("mode docs default: png ditolak (perilaku lama)", () => {
    const r = sanitizeUploadName("a.png");
    expect("error" in r && r.error).toContain("unsupported format .png");
  });

  it("mode images (canvas D92): png lolos, pdf ditolak", () => {
    expect("error" in sanitizeUploadName("a.png", { images: true })).toBe(false);
    const r = sanitizeUploadName("a.pdf", { images: true });
    expect("error" in r && r.error).toContain("unsupported image format .pdf");
  });

  it("svg lolos mode any (aset gambar D92) tapi bukan blok vision (vector)", () => {
    const r = sanitizeUploadName("a.svg", { any: true });
    expect("error" in r).toBe(false);
  });
});

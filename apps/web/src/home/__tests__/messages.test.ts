// P2-QUA-1 file #2: unit test pure helpers home/messages.ts —
// konstruksi bubble dari messages table (D123), kartu artefak dedupe
// per path (D125/D127), klasifikasi artefak (D145 build output).
import { describe, expect, it } from "vitest";
import { isDocArtifact, messagesToBubbles, short } from "../messages";

describe("messagesToBubbles", () => {
  it("baris user/assistant jadi bubble sesuai urutan seq", () => {
    const out = messagesToBubbles([
      { seq: 1, role: "user", content: "halo" },
      { seq: 2, role: "assistant", content: "hai" },
      { seq: 3, role: "assistant", content: "lanjut" },
    ]);
    expect(out).toEqual([
      { kind: "msg", role: "user", text: "halo" },
      { kind: "msg", role: "assistant", text: "hai" },
      { kind: "msg", role: "assistant", text: "lanjut" },
    ]);
  });

  it("nudge internal [sistem] dibuang; steering user tetap tampil", () => {
    const out = messagesToBubbles([
      { seq: 1, role: "user", content: "[sistem] nudge internal" },
      { seq: 2, role: "user", content: "arahan user mid-turn" },
      { seq: 3, role: "assistant", content: "ok" },
    ]);
    expect(out).toEqual([
      { kind: "msg", role: "user", text: "arahan user mid-turn" },
      { kind: "msg", role: "assistant", text: "ok" },
    ]);
  });

  it("role lain & konten kosong dibuang", () => {
    const out = messagesToBubbles([
      { seq: 1, role: "tool", content: "tool row" },
      { seq: 2, role: "user", content: "   " },
      { seq: 3, role: "assistant", content: "valid" },
    ]);
    expect(out).toEqual([{ kind: "msg", role: "assistant", text: "valid" }]);
  });

  it("artefak disisipkan di posisi seq asli (kartu di antara pesan)", () => {
    const out = messagesToBubbles(
      [
        { seq: 1, role: "user", content: "tulis laporan" },
        { seq: 3, role: "assistant", content: "selesai" },
      ],
      [{ seq: 2, path: "reports/laporan.md", bytes: 1024 }],
    );
    expect(out[0]).toEqual({ kind: "msg", role: "user", text: "tulis laporan" });
    expect(out[1]).toEqual({
      kind: "artifact",
      artifactPath: "reports/laporan.md",
      artifactBytes: 1024,
      artifactRev: 1,
    });
    expect(out[2]).toEqual({ kind: "msg", role: "assistant", text: "selesai" });
  });

  it("dedupe per path: tulis ulang = update bytes + rev, tidak menumpuk (D127)", () => {
    const out = messagesToBubbles(
      [{ seq: 1, role: "user", content: "draft" }],
      [
        { seq: 2, path: "reports/memo.md", bytes: 10 },
        { seq: 4, path: "reports/memo.md", bytes: 99 },
      ],
    );
    const cards = out.filter((b) => b.kind === "artifact");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toEqual({
      kind: "artifact",
      artifactPath: "reports/memo.md",
      artifactBytes: 99,
      artifactRev: 2,
    });
  });

  it("artefak non-dokumentasi (kode) tidak jadi kartu", () => {
    const out = messagesToBubbles(
      [{ seq: 1, role: "user", content: "x" }],
      [
        { seq: 2, path: "src/index.ts", bytes: 10 },
        { seq: 3, path: "code/app.ts", bytes: 10 },
      ],
    );
    expect(out.filter((b) => b.kind === "artifact")).toHaveLength(0);
  });

  it("input kosong: array kosong", () => {
    expect(messagesToBubbles([], [])).toEqual([]);
  });
});

describe("isDocArtifact (D125/D145)", () => {
  it("path docs/ dan reports/ selalu artefak", () => {
    expect(isDocArtifact("docs/arsitektur.png")).toBe(true);
    expect(isDocArtifact("reports/analisis.bin")).toBe(true);
  });

  it("D238: .video.json = artefak (kartu chat + tombol tab Video)", () => {
    expect(isDocArtifact("videos/teaser.video.json")).toBe(true);
    expect(isDocArtifact("Videos/UPPER.Video.JSON")).toBe(true);
    expect(isDocArtifact("videos/notes.json")).toBe(false); // json polos bukan
  });

  it("output build flutter/android/ios/web (D145)", () => {
    expect(isDocArtifact("build/app/outputs/flutter-apk/app.apk")).toBe(true);
    expect(isDocArtifact("build/ios/iphoneos/Runner.app")).toBe(true);
    expect(isDocArtifact("build/web/index.html")).toBe(true);
  });

  it("ekstensi dokumen & bundle di mana pun", () => {
    for (const p of ["readme.md", "notes.mdx", "data.txt", "app.apk", "bundle.zip", "tool.tar", "a.b.gz", "x.7z", "y.exe", "z.ipa"]) {
      expect(isDocArtifact(p)).toBe(true);
    }
  });

  it("file kode biasa bukan artefak", () => {
    expect(isDocArtifact("src/main.ts")).toBe(false);
    expect(isDocArtifact("src/component.tsx")).toBe(false);
  });

  it("normalisasi separator windows + case-insensitive", () => {
    expect(isDocArtifact("Docs\\Rapport.PDF.md")).toBe(true);
    expect(isDocArtifact("SRC\\Index.TS")).toBe(false);
  });
});

describe("short", () => {
  it("potong + ellipsis saat melebihi batas", () => {
    expect(short("abcdef", 4)).toBe("abcd\u2026");
    expect(short("ab", 4)).toBe("ab");
    expect(short("12345")).toBe("12345"); // default n=140
  });
});

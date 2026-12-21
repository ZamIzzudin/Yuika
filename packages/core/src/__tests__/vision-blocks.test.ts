// D184: vision blocks helpers (pure).
import { describe, expect, it } from "vitest";
import path from "node:path";
import {
  ATTACH_MARKER,
  applyImageBlocks,
  isImagePath,
  loadImageBlocks,
  parseAttachedPaths,
} from "../provider/blocks.js";
import type { ImageBlock, InternalMessage } from "../provider/adapter.js";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

describe("parseAttachedPaths", () => {
  it("mengembalikan [] tanpa marker", () => {
    expect(parseAttachedPaths("halo, tolong analisa")).toEqual([]);
  });

  it("mengambil daftar path setelah marker", () => {
    const text = `lihat ini\n\n${ATTACH_MARKER}\n- uploads/a.png\n- uploads/b.jpg`;
    expect(parseAttachedPaths(text)).toEqual(["uploads/a.png", "uploads/b.jpg"]);
  });

  it("berhenti di baris non-list (blok marker berakhir)", () => {
    const text = `${ATTACH_MARKER}\n- uploads/a.png\nterima kasih`;
    expect(parseAttachedPaths(text)).toEqual(["uploads/a.png"]);
  });
});

describe("isImagePath", () => {
  it("png/jpg/jpeg/webp/gif lolos, svg (vector) dan docs tidak", () => {
    expect(isImagePath("uploads/x.png")).toBe(true);
    expect(isImagePath("uploads/X.JPG")).toBe(true);
    expect(isImagePath("uploads/x.webp")).toBe(true);
    expect(isImagePath("uploads/x.gif")).toBe(true);
    expect(isImagePath("uploads/x.svg")).toBe(false);
    expect(isImagePath("uploads/x.pdf")).toBe(false);
    expect(isImagePath("uploads/x.txt")).toBe(false);
  });
});

describe("applyImageBlocks", () => {
  it("menempel blocks ke pesan user TERAKHIR yang cocok persis", () => {
    const msg = { role: "user", content: "cek gambar" } as InternalMessage;
    const messages: InternalMessage[] = [
      { role: "system", content: "sys" },
      { role: "user", content: "cek gambar" },
      { role: "assistant", content: "oke" },
      msg,
    ];
    const blocks: ImageBlock[] = [{ type: "image", mimeType: "image/png", data: "AAAA" }];
    applyImageBlocks(messages, "cek gambar", blocks);
    expect(messages[3]!.images).toEqual(blocks);
    expect(messages[1]!.images).toBeUndefined();
  });

  it("no-op saat blocks kosong", () => {
    const messages: InternalMessage[] = [{ role: "user", content: "x" }];
    applyImageBlocks(messages, "x", []);
    expect(messages[0]!.images).toBeUndefined();
  });
});

describe("loadImageBlocks", () => {
  it("memuat PNG jadi blok base64 + mime", async () => {
    const files = new Map([[path.resolve("/ws", "uploads", "a.png"), PNG]]);
    const { images, skipped } = await loadImageBlocks("/ws", ["uploads/a.png"], (abs) =>
      Promise.resolve(files.get(abs) ?? new Uint8Array()),
    );
    expect(skipped).toEqual([]);
    expect(images).toHaveLength(1);
    expect(images[0]!.block.mimeType).toBe("image/png");
    expect(images[0]!.block.data.length).toBeGreaterThan(0);
  });

  it("D184: sesi ber-project - rel relatif-workspace lolos via wsRoot kandidat", async () => {
    // embed composer = path relatif WORKSPACE (p_x/uploads/shot.png) sedangkan
    // workspacePath sesi = PROJECT ROOT. Kandidat wsRoot wajib menemukan file.
    const files = new Map([[path.resolve("/ws", "p_x", "uploads", "shot.png"), PNG]]);
    const { images, skipped } = await loadImageBlocks(
      "/ws/p_x",
      ["p_x/uploads/shot.png"],
      (abs) => Promise.resolve(files.get(abs) ?? new Uint8Array()),
      "/ws",
    );
    expect(skipped).toEqual([]);
    expect(images).toHaveLength(1);
    expect(images[0]!.block.mimeType).toBe("image/png");
  });

  it("skip path traversal + file hilang + non-gambar", async () => {
    const { images, skipped } = await loadImageBlocks(
      "/ws",
      ["../secret.png", "uploads/takada.png", "uploads/note.txt"],
      () => Promise.reject(new Error("no file")),
    );
    expect(images).toEqual([]);
    expect(skipped).toEqual(["../secret.png", "uploads/takada.png"]);
  });
});

// D141: interaksi prototype Figma-like — validasi store untuk navigate
// (transisi), open overlay (sheet/modal/popover), toggle, back, url, plus
// scroll container; cleanup wiring saat target dihapus/halaman dihapus.
import { it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetRegistryForTests } from "../registry.js";
import {
  addDesignShape,
  createDesignFile,
  getDesignFile,
  updateDesignShape,
  deleteDesignShape,
} from "../design/store.js";

let dir: string = "";
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-proto-"));
  resetRegistryForTests();
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const gf = (fileId: string) => {
  const f = getDesignFile(dir, fileId);
  if (!f) throw new Error("file missing");
  return f;
};

function setup(): { fileId: string; pageId: string; rootId: string; cardId: string } {
  const file = createDesignFile(dir, "ProtoTest");
  const fileId = file.id;
  const pageId = file.pages[0]!.id;
  const root = addDesignShape(dir, fileId, pageId, { type: "frame", name: "Home", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" } as never, null);
  const card = addDesignShape(dir, fileId, pageId, { type: "frame", name: "Sheet", x: 0, y: 544, width: 390, height: 300, fill: "#22222a" } as never, root.id);
  return { fileId, pageId, rootId: root.id, cardId: card.id };
}

it("navigate: transisi tervalidasi + format lama tetap diterima", () => {
  const { fileId, pageId, rootId, cardId } = setup();
  updateDesignShape(dir, fileId, pageId, cardId, {
    interaction: { event: "click", action: "navigate", target: rootId, transition: "slide-left" },
  });
  const s = gf(fileId).pages[0]!.shapes[cardId]!;
  expect(s.interaction).toEqual({ event: "click", action: "navigate", target: rootId, transition: "slide-left" });

  // hover + tanpa event (default click)
  updateDesignShape(dir, fileId, pageId, cardId, {
    interaction: { action: "navigate", target: rootId },
  });
  expect(gf(fileId).pages[0]!.shapes[cardId]!.interaction).toEqual({
    event: "click",
    action: "navigate",
    target: rootId,
  });

  // transisi tak dikenal di-drop (bukan error — tidak masuk persediaan valid)
  updateDesignShape(dir, fileId, pageId, cardId, {
    interaction: { event: "hover", action: "navigate", target: rootId, transition: "bogus" } as never,
  });
  expect(gf(fileId).pages[0]!.shapes[cardId]!.interaction).toEqual({
    event: "hover",
    action: "navigate",
    target: rootId,
  });
});

it("open overlay: target shape apa pun di halaman, style default sheet", () => {
  const { fileId, pageId, rootId, cardId } = setup();
  updateDesignShape(dir, fileId, pageId, rootId, {
    interaction: { event: "click", action: "open", target: cardId },
  });
  expect(gf(fileId).pages[0]!.shapes[rootId]!.interaction).toEqual({
    event: "click",
    action: "open",
    target: cardId,
    style: "sheet",
  });
  updateDesignShape(dir, fileId, pageId, rootId, {
    interaction: { event: "click", action: "open", target: cardId, style: "modal", transition: "zoom" },
  });
  expect(gf(fileId).pages[0]!.shapes[rootId]!.interaction).toEqual({
    event: "click",
    action: "open",
    target: cardId,
    style: "modal",
    transition: "zoom",
  });
  expect(() =>
    updateDesignShape(dir, fileId, pageId, rootId, {
      interaction: { event: "click", action: "open", target: "nope" },
    }),
  ).toThrow(/interaction target not found/);
});

it("toggle / back / url: valid + error URL", () => {
  const { fileId, pageId, rootId, cardId } = setup();
  updateDesignShape(dir, fileId, pageId, rootId, {
    interaction: { event: "click", action: "toggle", target: cardId },
  });
  expect(gf(fileId).pages[0]!.shapes[rootId]!.interaction).toEqual({
    event: "click",
    action: "toggle",
    target: cardId,
  });
  updateDesignShape(dir, fileId, pageId, rootId, { interaction: { action: "back" } });
  expect(gf(fileId).pages[0]!.shapes[rootId]!.interaction).toEqual({ event: "click", action: "back" });
  updateDesignShape(dir, fileId, pageId, rootId, {
    interaction: { event: "hover", action: "url", href: "https://example.com" },
  });
  expect(gf(fileId).pages[0]!.shapes[rootId]!.interaction).toEqual({
    event: "hover",
    action: "url",
    href: "https://example.com",
  });
  expect(() =>
    updateDesignShape(dir, fileId, pageId, rootId, {
      interaction: { action: "url", href: "javascript:alert(1)" },
    }),
  ).toThrow(/http/);
  expect(() =>
    updateDesignShape(dir, fileId, pageId, rootId, {
      interaction: { action: "explode" } as never,
    }),
  ).toThrow(/interaction must be one of/);
});

it("scroll: hanya frame, vertical / null", () => {
  const { fileId, pageId, rootId, cardId } = setup();
  updateDesignShape(dir, fileId, pageId, cardId, { scroll: "vertical" });
  expect((gf(fileId).pages[0]!.shapes[cardId]! as { scroll?: string }).scroll).toBe("vertical");
  updateDesignShape(dir, fileId, pageId, cardId, { scroll: null });
  expect((gf(fileId).pages[0]!.shapes[cardId]! as { scroll?: string }).scroll).toBeUndefined();
  const rect = addDesignShape(dir, fileId, pageId, { type: "rect", name: "r", x: 0, y: 0, width: 10, height: 10, fill: "#111111" } as never, null);
  expect(() => updateDesignShape(dir, fileId, pageId, rect.id, { scroll: "vertical" })).toThrow(/scroll can only be set on frames/);
});

it("shape terhapus → wiring interaksi kepadanya ikut terhapus", () => {
  const { fileId, pageId, rootId, cardId } = setup();
  updateDesignShape(dir, fileId, pageId, rootId, {
    interaction: { event: "click", action: "open", target: cardId },
  });
  deleteDesignShape(dir, fileId, pageId, cardId);
  expect(gf(fileId).pages[0]!.shapes[rootId]!.interaction).toBeUndefined();
});

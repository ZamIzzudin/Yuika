// P1/P2 (D133): lint desain — subset rule LC Lakar + token. Unit lintPage +
// integrasi respons design_add_shape / design_update_shape + tool design_lint.
import { it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registry, resetRegistryForTests } from "../registry.js";
import { registerDesignTools } from "../tools/design-tools.js";
import { createDesignFile, addDesignShape, getDesignFile } from "../design/store.js";
import { contrastRatio, findingsFor, lintPage } from "../design/lint.js";

let dir: string = "";
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-lint-"));
  resetRegistryForTests();
  registerDesignTools(dir);
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const ctx = { sessionId: "s", turnId: "t", workspacePath: dir, emit: () => {}, requestApproval: async () => true };
const run = async (name: string, args: unknown) => {
  const res = await registry.dispatch(name, args, ctx);
  const r = res.result as Record<string, unknown>;
  if (res.isError) throw new Error(String(r.error));
  return r;
};

interface Setup {
  fileId: string;
  pageId: string;
  page: () => ReturnType<typeof pageOf>;
}
const pageOf = (f: NonNullable<ReturnType<typeof getDesignFile>>, pageId: string) => f.pages.find((p) => p.id === pageId)!;

async function setup(): Promise<Setup> {
  const f = (await run("design_create_file", { name: "Lint" })) as { fileId: string; page: { id: string } };
  const s: Setup = { fileId: f.fileId, pageId: f.page.id, page: () => pageOf(getDesignFile(dir, f.fileId)!, f.page.id) };
  return s;
}

const addShape = (s: Setup, shape: Record<string, unknown>, parentId?: string) =>
  addDesignShape(dir, s.fileId, s.pageId, shape as never, parentId ?? null);

const rules = (s: Setup, type: string, level?: string) =>
  lintPage(s.page()).filter((f) => f.rule === type && (!level || f.level === level)).map((f) => f.message);

it("contrastRatio: putih vs hampir hitam ≈ 17, vs abu mid ≈ 4.5", () => {
  expect(contrastRatio([1, 1, 1], [0.086, 0.086, 0.11])).toBeGreaterThan(15);
  const gray = [0x77 / 255, 0x77 / 255, 0x77 / 255] as [number, number, number];
  expect(contrastRatio(gray, [0.086, 0.086, 0.11])).toBeLessThan(4.5);
  expect(contrastRatio(gray, [0.086, 0.086, 0.11])).toBeGreaterThan(3);
});

it("kontras: teks normal < 4.5 → warn; teks besar threshold 3", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "text", name: "Normal", x: 0, y: 0, width: 200, height: 20, text: "Normal text", fontSize: 16, color: "#777777" }, frame.id);
  addShape(s, { type: "text", name: "Large", x: 0, y: 40, width: 200, height: 40, text: "Large text", fontSize: 24, color: "#777777" }, frame.id);
  addShape(s, { type: "text", name: "White", x: 0, y: 90, width: 200, height: 20, text: "White text", fontSize: 16, color: "#ffffff" }, frame.id);
  const contrast = rules(s, "contrast");
  expect(contrast).toHaveLength(1);
  expect(contrast[0]).toContain('"Normal"');
  expect(contrast[0]).toContain("4.5");
});

it("kontras: backdrop = fill leluhur (bukan background page)", async () => {
  const s = await setup();
  // page background putih (createDesignFile default?), frame gelap, teks putih
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "text", name: "Label", x: 16, y: 16, width: 200, height: 20, text: "Label", fontSize: 16, color: "#ffffff" }, frame.id);
  expect(rules(s, "contrast")).toHaveLength(0);
});

it("kontras: fallback sibling di belakang teks (pola label di atas rect)", async () => {
  const s = await setup();
  // rect gelap dulu (z-order belakang), lalu teks putih se-parent yang termuat rect
  addShape(s, { type: "rect", name: "Button", x: 40, y: 100, width: 294, height: 48, fill: "#16161c" });
  addShape(s, { type: "text", name: "Label", x: 40, y: 100, width: 294, height: 48, text: "Sign in", fontSize: 16, color: "#ffffff", align: "center" });
  expect(rules(s, "contrast")).toHaveLength(0);
});

it("font-min: fontSize < 12 → error; type-scale: off scale → info", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "text", name: "Tiny", x: 0, y: 0, width: 200, height: 16, text: "tiny", fontSize: 11, color: "#ffffff" }, frame.id);
  addShape(s, { type: "text", name: "OddSize", x: 0, y: 30, width: 200, height: 20, text: "odd", fontSize: 17, color: "#ffffff" }, frame.id);
  addShape(s, { type: "text", name: "Ok", x: 0, y: 60, width: 200, height: 20, text: "ok", fontSize: 16, color: "#ffffff" }, frame.id);
  expect(rules(s, "font-min")).toEqual([expect.stringContaining("fontSize 11 < 12")]);
  expect(rules(s, "type-scale")).toEqual([expect.stringContaining("17 off type scale")]);
});

it("fonts: > 2 keluarga font per halaman → warn", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "text", name: "A", x: 0, y: 0, width: 200, height: 20, text: "a", fontSize: 16, color: "#ffffff", fontFamily: "Inter" }, frame.id);
  addShape(s, { type: "text", name: "B", x: 0, y: 30, width: 200, height: 20, text: "b", fontSize: 16, color: "#ffffff", fontFamily: "Geist" }, frame.id);
  addShape(s, { type: "text", name: "C", x: 0, y: 60, width: 200, height: 20, text: "c", fontSize: 16, color: "#ffffff", fontFamily: "Manrope" }, frame.id);
  const fonts = rules(s, "fonts");
  expect(fonts).toHaveLength(1);
  expect(fonts[0]).toContain("3 font families");
  // hanya 2 keluarga → tidak ada temuan page-level fonts
  const s2 = await setup();
  const frame2 = addShape(s2, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s2, { type: "text", name: "A", x: 0, y: 0, width: 200, height: 20, text: "a", fontSize: 16, color: "#ffffff", fontFamily: "Inter" }, frame2.id);
  addShape(s2, { type: "text", name: "B", x: 0, y: 30, width: 200, height: 20, text: "b", fontSize: 16, color: "#ffffff", fontFamily: "Geist" }, frame2.id);
  expect(rules(s2, "fonts")).toEqual([]);
});

it("default-name + whitespace + emoji", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "text", name: "Text 1", x: 0, y: 0, width: 300, height: 20, text: "  double  space ", fontSize: 16, color: "#ffffff" }, frame.id);
  addShape(s, { type: "text", name: "Wave", x: 0, y: 30, width: 300, height: 20, text: "Hi there", fontSize: 16, color: "#ffffff" }, frame.id);
  // update teks Wave agar berisi emoji (via store langsung, patch text)
  addShape(s, { type: "text", name: "Emoji", x: 0, y: 60, width: 300, height: 20, text: "Hi \u{1F44B}", fontSize: 16, color: "#ffffff" }, frame.id);
  expect(rules(s, "default-name")).toEqual([expect.stringContaining('default name "Text 1"')]);
  expect(rules(s, "whitespace")).toEqual([expect.stringContaining("double  space")]);
  expect(rules(s, "emoji")).toHaveLength(1);
});

it("text-overflow: lebar (estimasi) dan tinggi block", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "text", name: "Wide", x: 0, y: 0, width: 80, height: 20, text: "Continuewithyouremailplease", fontSize: 16, color: "#ffffff" }, frame.id);
  addShape(s, { type: "text", name: "Tall", x: 0, y: 40, width: 240, height: 18, text: "Save your work and sync across devices", fontSize: 16, color: "#ffffff" }, frame.id);
  addShape(s, { type: "text", name: "Fits", x: 0, y: 80, width: 300, height: 24, text: "Hi", fontSize: 16, color: "#ffffff" }, frame.id);
  const of = rules(s, "text-overflow");
  expect(of).toHaveLength(2);
  expect(of[0]).toContain("may overflow");
  expect(of[1]).toContain("lines x lh");
});

it("overlap: shape solid se-parent > 25% shape kecil → warn; teks tidak dihitung", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "rect", name: "Card A", x: 0, y: 0, width: 200, height: 100, fill: "#2c2c34" }, frame.id);
  addShape(s, { type: "rect", name: "Card B", x: 100, y: 0, width: 200, height: 100, fill: "#2c2c34" }, frame.id);
  addShape(s, { type: "text", name: "Label", x: 100, y: 0, width: 200, height: 100, text: "over cards", fontSize: 16, color: "#ffffff" }, frame.id);
  addShape(s, { type: "rect", name: "Card C", x: 0, y: 200, width: 200, height: 100, fill: "#2c2c34" }, frame.id);
  const ov = rules(s, "overlap");
  expect(ov).toHaveLength(1);
  expect(ov[0]).toContain('"Card B" overlaps "Card A"');
  // temuan overlap di-atribusi ke KEDUA shape (findingsFor match keduanya)
  const page = s.page();
  const ids = Object.values(page.shapes).filter((x) => x.name === "Card A" || x.name === "Card B").map((x) => x.id);
  expect(findingsFor(lintPage(page), ids[0]!).some((f) => f.rule === "overlap")).toBe(true);
  expect(findingsFor(lintPage(page), ids[1]!).some((f) => f.rule === "overlap")).toBe(true);
});

it("grid: koordinat/ukuran ganjil (non-text) → info", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "rect", name: "Odd", x: 33, y: 51, width: 101, height: 49, fill: "#2c2c34" }, frame.id);
  const grid = rules(s, "grid");
  expect(grid).toHaveLength(1);
  expect(grid[0]).toContain("odd x/y/w/h");
});

it("integrasi tool: design_add_shape menyertakan lint relevan; clean tanpa lint", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  const bad = await run("design_add_shape", {
    fileId: s.fileId,
    pageId: s.pageId,
    parentId: frame.id,
    shape: { type: "text", name: "Tiny", x: 0, y: 0, width: 300, height: 16, text: "tiny", fontSize: 11, color: "#777777" },
  });
  expect(bad.lint).toEqual([expect.stringContaining("[error] font-min"), expect.stringContaining("[warn] contrast")]);
  const clean = await run("design_add_shape", {
    fileId: s.fileId,
    pageId: s.pageId,
    parentId: frame.id,
    shape: { type: "text", name: "Body", x: 0, y: 40, width: 300, height: 24, text: "Body", fontSize: 16, color: "#ffffff" },
  });
  expect(clean.lint).toBeUndefined();
});

it("integrasi tool: design_update_shape lint muncul saat patch membuat masalah", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  const label = addShape(s, { type: "text", name: "Label", x: 0, y: 0, width: 300, height: 24, text: "Label", fontSize: 16, color: "#ffffff" }, frame.id);
  const res = await run("design_update_shape", {
    fileId: s.fileId,
    pageId: s.pageId,
    id: label.id,
    patch: { color: "#3a3a44" },
  });
  expect(res.lint).toEqual([expect.stringContaining("[warn] contrast")]);
});

it("integrasi tool: design_lint mengembalikan counts + findings", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "text", name: "Tiny", x: 0, y: 0, width: 300, height: 16, text: "tiny", fontSize: 11, color: "#ffffff" }, frame.id);
  const res = await run("design_lint", { fileId: s.fileId });
  expect(res.counts).toMatchObject({ error: 1 });
  expect((res.findings as Array<{ rule: string; shapeName?: string }>)[0]!.rule).toBe("font-min");
});

it("slop: frasa terlarang en + id terdeteksi; kata utuh (bukan substring); placeholder layer dikecualikan", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  addShape(s, { type: "text", name: "Headline", x: 0, y: 0, width: 340, height: 24, text: "Unlock your team's potential today", fontSize: 24, color: "#ffffff" }, frame.id);
  addShape(s, { type: "text", name: "Body", x: 0, y: 40, width: 340, height: 24, text: "Klik di sini untuk solusi terbaik", fontSize: 16, color: "#ffffff" }, frame.id);
  addShape(s, { type: "text", name: "Ok", x: 0, y: 80, width: 340, height: 24, text: "Unlocked features, seamlessly", fontSize: 16, color: "#ffffff" }, frame.id);
  addShape(s, { type: "text", name: "Input", x: 0, y: 120, width: 340, height: 24, text: "Learn more", fontSize: 16, color: "#ffffff" }, frame.id);
  const slop = rules(s, "slop");
  // Headline: "Unlock" + "empower your"? teksnya: unlock + your... "unlock" match; Body: "klik di sini" + "solusi terbaik" = 2 match;
  // Ok: "Unlocked"/"seamlessly" = kata utuh TIDAK match; Input: layer placeholder = dikecualikan.
  expect(slop).toHaveLength(3);
  expect(slop[0]).toContain('slop copy "unlock" (en)');
  expect(slop[1]).toContain('slop copy "solusi terbaik" (id)');
  expect(slop[2]).toContain('slop copy "klik di sini" (id)');
});

it("slop: muncul di respons design_add_shape", async () => {
  const s = await setup();
  const frame = addShape(s, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  const res = await run("design_add_shape", {
    fileId: s.fileId,
    pageId: s.pageId,
    parentId: frame.id,
    shape: { type: "text", name: "CTA", x: 0, y: 0, width: 300, height: 24, text: "Learn more", fontSize: 16, color: "#ffffff" },
  });
  expect(res.lint).toEqual([expect.stringContaining('[warn] slop: "CTA": slop copy "learn more" (en)')]);
});

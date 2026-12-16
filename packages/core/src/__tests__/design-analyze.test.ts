// P4 (D135): design_analyze — analisis read-only (warna/tipografi/klaster/
// layar). Unit analyzeDesign + integrasi tool via registry.
import { it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registry, resetRegistryForTests } from "../registry.js";
import { registerDesignTools } from "../tools/design-tools.js";
import { addDesignShape, createDesignFile, getDesignFile } from "../design/store.js";
import { analyzeDesign } from "../design/analyze.js";

let dir: string = "";
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-analyze-"));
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

async function setup(): Promise<{ fileId: string; pageId: string }> {
  const f = (await run("design_create_file", { name: "Analyze" })) as { fileId: string; page: { id: string } };
  return { fileId: f.fileId, pageId: f.page.id };
}

const add = (fileId: string, pageId: string, shape: Record<string, unknown>, parentId?: string) =>
  addDesignShape(dir, fileId, pageId, shape as never, parentId ?? null);

it("colors: frekuensi fill/stroke/teks, uppercase, sorted; hidden tidak dihitung", async () => {
  const { fileId, pageId } = await setup();
  const frame = add(fileId, pageId, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  add(fileId, pageId, { type: "rect", name: "Card A", x: 0, y: 0, width: 200, height: 100, fill: "#2c2c34" }, frame.id);
  add(fileId, pageId, { type: "rect", name: "Card B", x: 0, y: 120, width: 200, height: 100, fill: "#2C2C34" }, frame.id);
  add(fileId, pageId, { type: "rect", name: "Outline", x: 0, y: 240, width: 200, height: 100, fill: "#2c2c34", strokeColor: "#52525b", strokeWidth: 1 }, frame.id);
  add(fileId, pageId, { type: "text", name: "T1", x: 0, y: 360, width: 200, height: 20, text: "hello", fontSize: 16, color: "#f4f4f5" }, frame.id);
  add(fileId, pageId, { type: "rect", name: "Hidden", x: 0, y: 400, width: 200, height: 100, fill: "#ff0000", hidden: true }, frame.id);
  const res = analyzeDesign(getDesignFile(dir, fileId)!);
  // #2c2c34 = Card A + Card B + Outline = 3; frame bg = 1; text = 1; stroke = 1
  expect(res.colors[0]).toMatchObject({ value: "#2C2C34", count: 3 });
  expect(res.colors.map((c) => c.value)).toContain("#16161C");
  expect(res.colors.map((c) => c.value)).not.toContain("#FF0000");
  const stroke = res.colors.find((c) => c.value === "#52525B");
  expect(stroke?.uses[0]).toMatchObject({ prop: "stroke", shapeName: "Outline" });
  const text = res.colors.find((c) => c.value === "#F4F4F5");
  expect(text?.uses[0]).toMatchObject({ prop: "text", shapeName: "T1" });
});

it("summary: mostUsedColor + likelyAccent (saturated, bukan netral)", async () => {
  const { fileId, pageId } = await setup();
  const frame = add(fileId, pageId, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  add(fileId, pageId, { type: "rect", name: "A", x: 0, y: 0, width: 100, height: 40, fill: "#16161c" }, frame.id);
  add(fileId, pageId, { type: "rect", name: "B", x: 0, y: 48, width: 100, height: 40, fill: "#2c2c34" }, frame.id);
  add(fileId, pageId, { type: "rect", name: "Btn1", x: 0, y: 96, width: 100, height: 40, fill: "#2dd4bf" }, frame.id);
  add(fileId, pageId, { type: "rect", name: "Btn2", x: 0, y: 144, width: 100, height: 40, fill: "#2dd4bf" }, frame.id);
  const res = analyzeDesign(getDesignFile(dir, fileId)!);
  expect(res.summary.mostUsedColor).toBe("#16161C");
  expect(res.summary.likelyAccent).toBe("#2DD4BF");
  expect(res.summary).toMatchObject({ pages: 1, screens: 1, textLayers: 0 });
});

it("typography: grup family/size/weight/lh; offScale + suggestedSize; teks kosong dihitung tidak", async () => {
  const { fileId, pageId } = await setup();
  const frame = add(fileId, pageId, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  const body = (name: string, y: number, extra: Record<string, unknown> = {}) =>
    add(fileId, pageId, { type: "text", name, x: 0, y, width: 300, height: 24, text: `t ${name}`, fontSize: 16, color: "#ffffff", ...extra }, frame.id);
  body("B1", 0);
  body("B2", 40);
  body("B1b", 80, { fontFamily: "Inter" });
  body("Odd", 120, { fontSize: 17 });
  body("Bold", 160, { fontWeight: 700 });
  add(fileId, pageId, { type: "text", name: "Empty", x: 0, y: 200, width: 300, height: 24, text: "   ", fontSize: 16, color: "#ffffff" }, frame.id);
  const res = analyzeDesign(getDesignFile(dir, fileId)!);
  expect(res.summary.textLayers).toBe(5);
  const first = res.typography[0]!;
  expect(first).toMatchObject({ family: "(system)", size: 16, weight: 400, count: 2 });
  const odd = res.typography.find((t) => t.size === 17);
  expect(odd).toMatchObject({ offScale: true, suggestedSize: 16 });
  const inter = res.typography.find((t) => t.family === "Inter");
  expect(inter?.count).toBe(1);
  expect(res.typography.find((t) => t.weight === 700)?.count).toBe(1);
});

it("clusters: struktur berulang jadi kandidat komponen (isi teks & posisi diabaikan); root screen tidak", async () => {
  const { fileId, pageId } = await setup();
  const frame = add(fileId, pageId, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  const card = (name: string, y: number, label: string) => {
    const c = add(fileId, pageId, { type: "frame", name, x: 16, y, width: 358, height: 96, fill: "#2c2c34", radius: 8 }, frame.id);
    add(fileId, pageId, { type: "text", name: "L", x: 12, y: 12, width: 200, height: 20, text: label, fontSize: 14, color: "#f4f4f5" }, c.id);
  };
  card("Card 1", 0, "Alpha");
  card("Card 2", 104, "Beta");
  card("Card 3", 208, "Gamma");
  card("Card 4", 312, "Delta");
  add(fileId, pageId, { type: "text", name: "Loose", x: 0, y: 420, width: 300, height: 24, text: "loose", fontSize: 16, color: "#ffffff" }, frame.id);
  const res = analyzeDesign(getDesignFile(dir, fileId)!, undefined, 3);
  expect(res.clusters).toHaveLength(1);
  expect(res.clusters[0]!.count).toBe(4);
  expect(res.clusters[0]!.example.name).toBe("Card 1");
  // min lebih tinggi → klaster hilang
  expect(analyzeDesign(getDesignFile(dir, fileId)!, undefined, 5).clusters).toHaveLength(0);
});

it("pages: inventaris layar (root visible) + filter pageId", async () => {
  const { fileId, pageId } = await setup();
  const p = (await run("design_add_page", { fileId, name: "Page Two" })) as { pageId: string };
  add(fileId, pageId, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  add(fileId, p.pageId, { type: "frame", name: "Detail", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  add(fileId, p.pageId, { type: "rect", name: "Loose", x: 500, y: 0, width: 200, height: 100, fill: "#2c2c34" });
  const res = analyzeDesign(getDesignFile(dir, fileId)!);
  expect(res.pages).toHaveLength(2);
  expect(res.pages[1]!.screens).toEqual([expect.objectContaining({ name: "Detail", width: 390, height: 844 })]);
  expect(res.pages[1]!.screens.map((s) => s.name)).not.toContain("Loose");
  expect(res.summary.screens).toBe(2);
  // filter pageId → hanya halaman itu
  const one = analyzeDesign(getDesignFile(dir, fileId)!, pageId);
  expect(one.pages).toHaveLength(1);
  expect(one.summary.screens).toBe(1);
});

it("integrasi tool: design_analyze lewat registry", async () => {
  const { fileId, pageId } = await setup();
  const frame = add(fileId, pageId, { type: "frame", name: "Screen", x: 0, y: 0, width: 390, height: 844, fill: "#16161c" });
  add(fileId, pageId, { type: "rect", name: "Btn", x: 0, y: 0, width: 200, height: 48, fill: "#2dd4bf" }, frame.id);
  add(fileId, pageId, { type: "text", name: "Label", x: 0, y: 60, width: 200, height: 20, text: "Hi", fontSize: 16, color: "#ffffff" }, frame.id);
  const res = await run("design_analyze", { fileId });
  expect(res.summary).toMatchObject({ pages: 1, screens: 1, shapes: 3, mostUsedColor: "#16161C", likelyAccent: "#2DD4BF" });
  expect((res.colors as unknown[]).length).toBeGreaterThanOrEqual(2);
  expect((res.typography as unknown[]).length).toBe(1);
  // pageId salah → error
  const bad = await registry.dispatch("design_analyze", { fileId, pageId: "nope" }, ctx);
  expect(bad.isError).toBe(true);
});

// D172: tool diagram_write — validasi skema sebelum tulis, ekstensi
// .diagram.json dijaga, path traversal ditolak, approval mengikuti
// write_file (code/docs/reports bebas, di luar itu minta persetujuan),
// dan root = ctx.workspacePath (project root sesi; pola write_file —
// file diagram adalah file project biasa, terlihat di tab Files+Diagram).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerDiagramTools } from "../tools/diagram-tools.js";
import { registry, resetRegistryForTests } from "../registry.js";
import { parseDiagramDoc, DiagramDoc } from "../diagram/model.js";

let ws = "";

const ctx = () =>
  ({
    sessionId: "s1",
    turnId: "t1",
    workspacePath: ws,
    emit: () => {},
    requestApproval: async () => false,
  }) as never;

const validDoc = {
  format: "yui-diagram",
  version: 1,
  title: "TTS Landscape",
  size: { w: 1200, h: 800 },
  nodes: [
    { id: "n1", type: "text", x: 40, y: 40, w: 320, h: 120, title: "Intro", text: "Voice AI market overview 2026" },
    { id: "n2", type: "metric", x: 400, y: 40, w: 200, h: 120, value: "3.4x", label: "growth vs 2024", delta: "+240%" },
    { id: "n3", type: "chart", x: 40, y: 200, w: 360, h: 240, chartKind: "bar", series: [{ name: "vendors", values: [12, 30, 8, 22] }] },
    { id: "n4", type: "shape", x: 460, y: 260, w: 140, h: 80, shapeKind: "diamond", label: "decide" },
  ],
  edges: [
    { from: "n1", to: "n4", label: "next", kind: "arrow" },
    { from: "n2", to: "n4", kind: "dashed" },
  ],
};

describe("diagram_write (D172)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerDiagramTools();
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-diagram-"));
    fs.mkdirSync(path.join(ws, "reports"), { recursive: true });
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("menulis dokumen valid + ringkasan (di root ctx.workspacePath)", async () => {
    const r = await registry.dispatch(
      "diagram_write",
      { path: "reports/tts.diagram.json", doc: validDoc },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    expect(r.result).toMatchObject({ path: "reports/tts.diagram.json", title: "TTS Landscape", nodes: 4, edges: 2 });
    const onDisk = parseDiagramDoc(fs.readFileSync(path.join(ws, "reports", "tts.diagram.json"), "utf-8"));
    expect(onDisk.ok).toBe(true);
  });

  it("tolak path tanpa ekstensi .diagram.json", async () => {
    const r = await registry.dispatch("diagram_write", { path: "reports/tts.json", doc: validDoc }, ctx());
    expect(r.isError).toBe(true);
    expect(String((r.result as { error: string }).error)).toContain(".diagram.json");
  });

  it("tolak path traversal", async () => {
    const r = await registry.dispatch(
      "diagram_write",
      { path: "code/../../etc/x.diagram.json", doc: validDoc },
      ctx(),
    );
    expect(r.isError).toBe(true);
  });

  it("tolak doc invalid (node type tak dikenal / edge menggantung)", async () => {
    // skema parameter zod menolak SEBELUM handler (error registry standar
    // "invalid args" + issues) — sama seperti design tools.
    const bad = { ...validDoc, nodes: [{ ...validDoc.nodes[0], type: "blob" }] };
    const r = await registry.dispatch("diagram_write", { path: "reports/bad.diagram.json", doc: bad }, ctx());
    expect(r.isError).toBe(true);
    expect(JSON.stringify(r.result)).toContain("invalid args");

    const dangling = { ...validDoc, edges: [{ from: "ghost", to: "n1" }] };
    const r2 = await registry.dispatch("diagram_write", { path: "reports/dangling.diagram.json", doc: dangling }, ctx());
    expect(r2.isError).toBe(true);
    expect(JSON.stringify(r2.result)).toContain("edges");
  });

  it("tolak table dengan baris tak sejajar kolom", async () => {
    const bad = {
      ...validDoc,
      nodes: [{ id: "t1", type: "table", x: 0, y: 0, w: 300, h: 120, columns: ["a", "b"], rows: [["1"]] }],
    };
    const r = await registry.dispatch("diagram_write", { path: "reports/t.diagram.json", doc: bad }, ctx());
    expect(r.isError).toBe(true);
  });

  it("approval: bebas di code|docs|reports, minta persetujuan di luar", async () => {
    // requestApproval selalu menolak → path bebas-approval tetap JALAN,
    // path di luar dikembalikan denied + alasan.
    const r = await registry.dispatch("diagram_write", { path: "reports/x.diagram.json", doc: validDoc }, ctx());
    expect(r.isError).toBeFalsy();
    const r2 = await registry.dispatch("diagram_write", { path: "x.diagram.json", doc: validDoc }, ctx());
    expect(r2.isError).toBe(true);
    expect(String((r2.result as { error: string }).error)).toContain("denied");
  });

  it("skema zod → JSON schema draft-7 ramah provider (discriminated union)", () => {
    const schemas = registry.toolSchemas(["diagram_write"]);
    expect(schemas).toHaveLength(1);
    const params = schemas[0]!.parameters as Record<string, unknown>;
    expect(params).toHaveProperty("properties.doc");
    const json = JSON.stringify(params);
    expect(json).toContain("chartKind"); // union ter-serialize
  });

  it("parseDiagramDoc: error terstruktur utk JSON korup", () => {
    const bad = parseDiagramDoc("{oops");
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toContain("JSON tidak valid");
  });

  it("D174: hasil tulis menyertakan lint warning (self-correct loop); doc bersih tanpa lint", async () => {
    const overlapDoc = {
      ...validDoc,
      version: 2,
      nodes: [
        { id: "a", type: "text", x: 40, y: 40, w: 200, h: 80, text: "x" },
        { id: "b", type: "text", x: 60, y: 60, w: 200, h: 80, text: "y" },
      ],
      edges: [],
    };
    const r = await registry.dispatch(
      "diagram_write",
      { path: "reports/bad.diagram.json", doc: overlapDoc },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    const res = r.result as { lint?: string[]; note: string };
    expect(res.lint?.some((m) => /overlap/i.test(m))).toBe(true);
    expect(res.note).toContain("perbaiki");

    const clean = await registry.dispatch(
      "diagram_write",
      {
        path: "reports/ok.diagram.json",
        doc: {
          ...validDoc,
          nodes: [
            { id: "a", type: "text", x: 40, y: 40, w: 300, h: 100, text: "x" },
            { id: "b", type: "text", x: 400, y: 40, w: 300, h: 100, text: "y" },
          ],
          edges: [{ from: "a", to: "b" }],
        },
      },
      ctx(),
    );
    const resClean = clean.result as { lint?: string[] };
    expect(resClean.lint).toBeUndefined();
  });

  it("DiagramDoc: format/version literal dijaga", () => {
    const r = DiagramDoc.safeParse({ ...validDoc, format: "mermaid" });
    expect(r.success).toBe(false);
  });
});

// Fix user 2026-12: persona nyata kena "nodes.8.label: Too big <=120" —
// label deskriptif panjang adalah perilaku model normal, renderer wrap text.
// Skema kini toleran; cap keras hanya penjaga payload absurd.
describe("diagram text length limits (fix label <=120)", () => {
  it("label shape 300 karakter + title panjang + edge label panjang → diterima", async () => {
    const longLabel = "L".repeat(300);
    const doc = {
      ...validDoc,
      title: "T".repeat(200),
      nodes: [
        ...validDoc.nodes,
        { id: "big", type: "shape", x: 700, y: 500, w: 300, h: 120, shapeKind: "rect", label: longLabel, title: "T".repeat(250) },
      ],
      edges: [...validDoc.edges, { from: "n1", to: "big", label: "E".repeat(150) }],
    };
    const r = await registry.dispatch("diagram_write", { path: "reports/long.diagram.json", doc }, ctx());
    expect(r.isError).toBeFalsy();
  });

  it("payload absurd (label 5000) tetap ditolak dengan path jelas", async () => {
    const doc = {
      ...validDoc,
      nodes: [{ ...validDoc.nodes[0], title: "X".repeat(5000) }],
    };
    const r = await registry.dispatch("diagram_write", { path: "reports/absurd.diagram.json", doc }, ctx());
    expect(r.isError).toBe(true);
  });
});
describe("diagram_recommend (D232)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerDiagramTools();
  });

  it("ranking + scaffold teratas siap diagram_write (read-only)", async () => {
    const r = await registry.dispatch(
      "diagram_recommend",
      {
        data: {
          categories: ["2021", "2022", "2023", "2024"],
          series: [{ name: "mrr", values: [10, 12, 18, 25] }],
          goal: "trend",
        },
        title: "MRR growth",
        unit: "Rp M",
      },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    const res = r.result as { recommendations: { kind: string }[]; topScaffold: Record<string, unknown> };
    expect(res.recommendations[0]!.kind).toBe("line");
    expect(res.topScaffold).toMatchObject({
      type: "chart",
      chartKind: "line",
      title: "MRR growth",
      unit: "Rp M",
    });
  });

  it("profil tanpa chartKind → error jujur (bukan crash)", async () => {
    const r = await registry.dispatch("diagram_recommend", { data: {} }, ctx());
    expect(r.isError).toBe(true);
    expect(JSON.stringify(r.result)).toMatch(/no chart kind/i);
  });
});

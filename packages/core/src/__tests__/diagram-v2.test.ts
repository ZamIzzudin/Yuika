// D174: test model v2 + layout engine + lint — murni (tanpa fs/network).
// Konvensi: dokumen minimal valid + varian per aturan.
import { describe, expect, it } from "vitest";
import {
  DiagramDoc,
  computeAutoLayout,
  diagramBounds,
  diagramLint,
  diagramLintToolReport,
  parseDiagramDoc,
  prepareDiagramDoc,
} from "../diagram/index.js";

const W = 400;

function baseDoc(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: "yui-diagram",
    version: 2,
    title: "T",
    size: { w: 1200, h: 700 },
    nodes: [
      { id: "a", type: "text", x: 40, y: 40, w: W, h: 120, text: "x" },
      { id: "b", type: "text", x: 480, y: 40, w: W, h: 120, text: "y" },
    ],
    ...over,
  };
}

function parse(o: Record<string, unknown>): { ok: true; doc: DiagramDoc } {
  const r = parseDiagramDoc(JSON.stringify(o));
  if (!r.ok) throw new Error(`invalid: ${r.errors.join("; ")}`);
  return r;
}

describe("diagram model v2 (D174)", () => {
  it("v1 dokumen legacy tetap valid + x/y wajib", () => {
    const r = parse(baseDoc({ version: 1 }));
    expect(r.doc.version).toBe(1);
    const bad = baseDoc({ version: 1, nodes: [{ id: "a", type: "text", w: 100, h: 50, text: "x" }] });
    const p = parseDiagramDoc(JSON.stringify(bad));
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.errors.join()).toContain("x/y required");
  });

  it("chartKind baru + fields semantik (unit/reference/showValues/axisLabels)", () => {
    const doc = parse(
      baseDoc({
        layout: { algorithm: "grid" },
        nodes: [
          {
            id: "w",
            type: "chart",
            chartKind: "waterfall",
            categories: ["start", "q1", "q2"],
            series: [{ name: "revenue", values: [100, 30, -20] }],
            unit: "Rp M",
            showValues: true,
            axisLabels: { x: "quarter", y: "revenue" },
          },
        ],
      }),
    );
    const n = doc.doc.nodes[0]!;
    expect(n.type === "chart" && n.chartKind).toBe("waterfall");
    expect(n.type === "chart" && n.unit).toBe("Rp M");
  });

  it("superRefine per chartKind: scatter tanpa points, heatmap matriks tak sejajar, bullet tanpa spec", () => {
    const noPts = parseDiagramDoc(
      JSON.stringify(baseDoc({ nodes: [{ id: "s", type: "chart", chartKind: "scatter" }] })),
    );
    expect(noPts.ok).toBe(false);
    if (!noPts.ok) expect(noPts.errors.join()).toContain("scatter requires points");

    const badMatrix = parseDiagramDoc(
      JSON.stringify(
        baseDoc({
          nodes: [
            {
              id: "h",
              type: "chart",
              chartKind: "heatmap",
              matrix: { cols: ["a", "b"], rows: ["r1"], values: [[1, 2], [3, 4]] },
            },
          ],
        }),
      ),
    );
    expect(badMatrix.ok).toBe(false);

    const noBullet = parseDiagramDoc(
      JSON.stringify(baseDoc({ nodes: [{ id: "b", type: "chart", chartKind: "bullet" }] })),
    );
    expect(noBullet.ok).toBe(false);
  });

  it("shapeKind baru (hexagon/cylinder/document/parallelogram) + status/subtitle", () => {
    const doc = parse(
      baseDoc({
        nodes: [
          {
            id: "g",
            type: "shape",
            x: 10,
            y: 10,
            w: 120,
            h: 80,
            shapeKind: "cylinder",
            label: "db",
            status: "ok",
            subtitle: "primary",
          },
        ],
      }),
    );
    const n = doc.doc.nodes[0]!;
    expect(n.type === "shape" && n.shapeKind).toBe("cylinder");
    expect(n.type === "shape" && n.status).toBe("ok");
  });

  it("timeline: rows valid, end < start ditolak", () => {
    const ok = parse(
      baseDoc({
        layout: { algorithm: "grid" },
        nodes: [
          {
            id: "t",
            type: "timeline",
            rows: [
              { label: "design", start: 0, end: 10, progress: 60, milestones: [{ at: 10, label: "v1", kind: "milestone" }] },
            ],
          },
        ],
      }),
    );
    expect(ok.doc.nodes[0]!.type).toBe("timeline");
    const bad = parseDiagramDoc(
      JSON.stringify(
        baseDoc({
          nodes: [{ id: "t", type: "timeline", rows: [{ start: 10, end: 5 }] }],
        }),
      ),
    );
    expect(bad.ok).toBe(false);
  });

  it("group: child hilang / nested group / dua group ditolak", () => {
    const missing = parseDiagramDoc(
      JSON.stringify(baseDoc({ nodes: [{ id: "a", type: "text", x: 1, y: 1, w: 40, h: 40, text: "x" }, { id: "g", type: "group", children: ["nope"] }] })),
    );
    expect(missing.ok).toBe(false);

    const double = parseDiagramDoc(
      JSON.stringify(
        baseDoc({
          nodes: [
            { id: "a", type: "text", x: 1, y: 1, w: 40, h: 40, text: "x" },
            { id: "g1", type: "group", children: ["a"] },
            { id: "g2", type: "group", children: ["a"] },
          ],
        }),
      ),
    );
    expect(double.ok).toBe(false);
    if (!double.ok) expect(double.errors.join()).toContain("two groups");

    const nested = parseDiagramDoc(
      JSON.stringify(
        baseDoc({
          nodes: [
            { id: "a", type: "text", x: 1, y: 1, w: 40, h: 40, text: "x" },
            { id: "g", type: "group", children: ["a"] },
            { id: "g2", type: "group", children: ["g"] },
          ],
        }),
      ),
    );
    expect(nested.ok).toBe(false);
    if (!nested.ok) expect(nested.errors.join()).toContain("child cannot be a group");
  });

  it("edge v2: rel/routing/both/color/width; self-loop ditolak", () => {
    const doc = parse(
      baseDoc({
        nodes: [
          { id: "a", type: "text", x: 1, y: 1, w: 40, h: 40, text: "x" },
          { id: "b", type: "text", x: 60, y: 1, w: 40, h: 40, text: "y" },
        ],
        edges: [{ from: "a", to: "b", rel: "causes", routing: "ortho", both: true, color: "#007cf7", width: 2 }],
      }),
    );
    const e = doc.doc.edges[0]!;
    expect(e.rel).toBe("causes");
    expect(e.routing).toBe("ortho");
    const loop = parseDiagramDoc(
      JSON.stringify(
        baseDoc({
          nodes: [{ id: "a", type: "text", x: 1, y: 1, w: 40, h: 40, text: "x" }],
          edges: [{ from: "a", to: "a" }],
        }),
      ),
    );
    expect(loop.ok).toBe(false);
  });

  it("legend/annotations/layout/footer/subtitle diterima; annotation target hilang ditolak", () => {
    const doc = parse(
      baseDoc({
        subtitle: "Q4 review",
        footer: "source: internal CRM, Oct-Dec 2026",
        legend: { title: "Encoding", placement: "bottom", items: [{ label: "actual", color: "#007cf7", shape: "rect" }] },
        annotations: [{ text: "spike from campaign", target: "a", kind: "insight" }],
        layout: { algorithm: "flow-lr", spacing: 80 },
      }),
    );
    expect(doc.doc.legend?.items[0]?.label).toBe("actual");
    const bad = parseDiagramDoc(
      JSON.stringify(baseDoc({ annotations: [{ text: "x", target: "zzz" }] })),
    );
    expect(bad.ok).toBe(false);
  });
});

describe("diagram layout (D174)", () => {
  it("applyNodeDefaults: w/h diisi default per tipe, x/y tak disentuh", () => {
    const doc = parse(
      baseDoc({
        layout: { algorithm: "flow-lr" },
        nodes: [{ id: "m", type: "metric", value: "3x" }],
      }),
    ).doc;
    const prepared = prepareDiagramDoc(doc);
    const n = prepared.nodes[0]!;
    expect(n.type === "metric" && n.w).toBe(240);
    expect(n.type === "metric" && n.h).toBe(132);
    expect(n.type === "metric" && n.x).toBeGreaterThanOrEqual(40);
  });

  it("flow-lr: layering topologis + bebas tabrakan by construction", () => {
    const doc = parse(
      baseDoc({
        layout: { algorithm: "flow-lr", spacing: 60 },
        nodes: [
          { id: "s", type: "shape", shapeKind: "circle", label: "start" },
          { id: "p", type: "shape", shapeKind: "rect", label: "process" },
          { id: "d", type: "shape", shapeKind: "diamond", label: "decision" },
          { id: "e", type: "shape", shapeKind: "circle", label: "end" },
        ],
        edges: [
          { from: "s", to: "p" },
          { from: "p", to: "d" },
          { from: "d", to: "e" },
        ],
      }),
    ).doc;
    const { nodes, size } = computeAutoLayout(doc);
    const pos = (id: string) => nodes.get(id)!;
    expect(pos("s").x).toBeLessThan(pos("p").x);
    expect(pos("p").x).toBeLessThan(pos("d").x);
    expect(pos("d").x).toBeLessThan(pos("e").x);
    // bbox + margin
    expect(size.w).toBeGreaterThanOrEqual(pos("e").x + pos("e").w + 40);
    // pairwise no overlap
    const ids = ["s", "p", "d", "e"];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = pos(ids[i]!);
        const b = pos(ids[j]!);
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
  });

  it("flow-lr branch: dua node satu layer ditata vertikal (stack)", () => {
    const doc = parse(
      baseDoc({
        layout: { algorithm: "flow-lr" },
        nodes: [
          { id: "s", type: "shape", shapeKind: "circle", label: "s" },
          { id: "x", type: "shape", shapeKind: "rect", label: "x" },
          { id: "y", type: "shape", shapeKind: "rect", label: "y" },
        ],
        edges: [
          { from: "s", to: "x" },
          { from: "s", to: "y" },
        ],
      }),
    ).doc;
    const { nodes } = computeAutoLayout(doc);
    expect(nodes.get("x")!.x).toBe(nodes.get("y")!.x);
    expect(Math.abs(nodes.get("x")!.y - nodes.get("y")!.y)).toBeGreaterThanOrEqual(90 + 60);
  });

  it("tree-td: parent dipusatkan di atas anak (rentang anak)", () => {
    const doc = parse(
      baseDoc({
        layout: { algorithm: "tree-td" },
        nodes: [
          { id: "root", type: "shape", shapeKind: "rect", label: "r" },
          { id: "l", type: "shape", shapeKind: "rect", label: "l" },
          { id: "r", type: "shape", shapeKind: "rect", label: "r2" },
        ],
        edges: [
          { from: "root", to: "l" },
          { from: "root", to: "r" },
        ],
      }),
    ).doc;
    const { nodes } = computeAutoLayout(doc);
    const root = nodes.get("root")!;
    const l = nodes.get("l")!;
    const r = nodes.get("r")!;
    expect(root.y).toBeLessThan(l.y);
    expect(l.y).toBe(r.y);
    const rootMid = root.x + root.w / 2;
    expect(rootMid).toBeGreaterThanOrEqual(l.x - 4);
    expect(rootMid).toBeLessThanOrEqual(r.x + r.w + 4);
  });

  it("grid: node berurutan membentuk kolom sqrt(n)", () => {
    const doc = parse(
      baseDoc({
        layout: { algorithm: "grid" },
        nodes: [1, 2, 3, 4, 5, 6].map((i) => ({
          id: `n${i}`,
          type: "metric" as const,
          value: String(i),
        })),
      }),
    ).doc;
    const { nodes } = computeAutoLayout(doc);
    // 6 node → 3 kolom; n1..n3 baris pertama (y sama), n4 baris kedua.
    expect(nodes.get("n1")!.y).toBe(nodes.get("n3")!.y);
    expect(nodes.get("n4")!.y).toBeGreaterThan(nodes.get("n1")!.y);
    expect(nodes.get("n4")!.x).toBe(nodes.get("n1")!.x);
  });

  it("cycle tidak menggantung (cycle-safe) + prepare recomputes size", () => {
    const doc = parse(
      baseDoc({
        layout: { algorithm: "flow-lr" },
        nodes: [
          { id: "a", type: "shape", shapeKind: "rect", label: "a" },
          { id: "b", type: "shape", shapeKind: "rect", label: "b" },
        ],
        edges: [
          { from: "a", to: "b" },
          { from: "b", to: "a" },
        ],
      }),
    ).doc;
    const { nodes } = computeAutoLayout(doc);
    expect(nodes.size).toBe(2);
    const prepared = prepareDiagramDoc(doc);
    expect(prepared.size.w).toBeGreaterThan(0);
    // lint menandai siklus
    const issues = diagramLint(prepared);
    expect(issues.some((i) => i.code === "layout-cycle")).toBe(true);
  });

  it("prepare: v2 dengan subtitle menambah band atas; node y kecil digeser", () => {
    const doc = parse(
      baseDoc({
        subtitle: "sub",
        layout: { algorithm: "grid" },
        nodes: [{ id: "m", type: "metric", value: "1" }],
      }),
    ).doc;
    const prepared = prepareDiagramDoc(doc);
    const n = prepared.nodes[0]!;
    expect(n.type === "metric" && n.y).toBeGreaterThan(40); // digeser keluar band judul
  });

  it("diagramBounds: group tidak dihitung langsung (children yang menentukan)", () => {
    const doc = parse(
      baseDoc({
        nodes: [
          { id: "a", type: "text", x: 100, y: 100, w: 200, h: 100, text: "x" },
          { id: "g", type: "group", label: "grp", children: ["a"] },
        ],
      }),
    ).doc;
    const b = diagramBounds(doc);
    expect(b).toEqual({ x: 100, y: 100, w: 200, h: 100 });
  });
});

describe("diagramLint (D174)", () => {
  it("node-overlap + canvas-clip terdeteksi; dokumen bersih = kosong", () => {
    const overlap = parse(
      baseDoc({
        nodes: [
          { id: "a", type: "text", x: 40, y: 40, w: W, h: 120, text: "x" },
          { id: "b", type: "text", x: 60, y: 60, w: W, h: 120, text: "y" },
        ],
      }),
    ).doc;
    const issues = diagramLint(overlap);
    expect(issues.some((i) => i.code === "node-overlap")).toBe(true);

    const clip = parse(
      baseDoc({
        size: { w: 300, h: 200 },
        nodes: [{ id: "a", type: "text", x: 40, y: 40, w: 400, h: 300, text: "x" }],
      }),
    ).doc;
    expect(diagramLint(clip).some((i) => i.code === "canvas-clip")).toBe(true);

    const clean = parse(baseDoc()).doc;
    expect(diagramLint(clean)).toEqual([]);
  });

  it("orphan-node, duplicate-edge, legend-missing, pie-slices", () => {
    const doc = parse(
      baseDoc({
        nodes: [
          { id: "a", type: "text", x: 40, y: 40, w: 200, h: 80, text: "x" },
          { id: "b", type: "text", x: 300, y: 40, w: 200, h: 80, text: "y" },
          {
            id: "c",
            type: "chart",
            x: 40,
            y: 160,
            w: 320,
            h: 220,
            chartKind: "bar",
            series: [
              { name: "s1", values: [1, 2, 3] },
              { name: "s2", values: [1, 2, 3] },
            ],
          },
          {
            id: "p",
            type: "chart",
            x: 400,
            y: 160,
            w: 320,
            h: 220,
            chartKind: "pie",
            series: [{ name: "share", values: [1, 2, 3, 4, 5, 6, 7, 8, 9] }],
          },
        ],
        edges: [
          { from: "a", to: "b" },
          { from: "a", to: "b" },
        ],
      }),
    ).doc;
    const codes = diagramLint(doc).map((i) => i.code);
    expect(codes).toContain("orphan-node");
    expect(codes).toContain("duplicate-edge");
    expect(codes).toContain("legend-missing");
    expect(codes).toContain("pie-slices");
  });

  it("text-overflow & table-overflow heuristik; title-overlap v2", () => {
    const doc = parse(
      baseDoc({
        subtitle: "s",
        nodes: [
          { id: "a", type: "text", x: 40, y: 40, w: 180, h: 60, text: "teks sangat panjang yang tidak akan muat dalam enam puluh piksel tinggi sama sekali" },
          { id: "t", type: "table", x: 40, y: 200, w: 240, h: 140, columns: ["kolom", "dua"], rows: [["nilai yang panjang sekali ini", "x"]] },
          { id: "n", type: "text", x: 40, y: 70, w: 200, h: 60, text: "z" },
        ],
      }),
    ).doc;
    const codes = diagramLint(doc).map((i) => i.code);
    expect(codes).toContain("text-overflow");
    expect(codes).toContain("table-overflow");
  });

  it("diagramLintToolReport: hanya warn/error (info disembunyikan dari tool)", () => {
    const doc = parse(
      baseDoc({
        nodes: [
          { id: "a", type: "text", x: 40, y: 40, w: 200, h: 80, text: "x" },
          { id: "b", type: "text", x: 60, y: 60, w: 200, h: 80, text: "y" },
        ],
        edges: [{ from: "a", to: "b" }, { from: "a", to: "b" }],
      }),
    ).doc;
    // node-overlap = warn → muncul; duplicate-edge = info → disembunyikan.
    const report = diagramLintToolReport(diagramLint(doc));
    expect(report.some((m) => /overlap/i.test(m))).toBe(true);
    expect(report.some((m) => /Duplicate/i.test(m))).toBe(false);
  });
});

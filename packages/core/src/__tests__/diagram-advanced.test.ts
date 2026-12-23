// D228: test chartKind baru — model (validasi per kind) + advanced.ts
// (statistik histogram/box-plot, treemap squarify, sankey layer, network
// force deterministik). Murni, tanpa fs/network.
import { describe, expect, it } from "vitest";
import {
  boxStats,
  defaultBinCount,
  hashSeed,
  histogramBins,
  networkLayout,
  diagramLint,
  parseDiagramDoc,
  prepareDiagramDoc,
  sankeyLayout,
  squarifyTreemap,
} from "../diagram/index.js";

function baseDoc(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: "yui-diagram",
    version: 2,
    title: "T",
    size: { w: 400, h: 300 },
    nodes: [
      {
        id: "n1",
        type: "chart",
        x: 10,
        y: 10,
        w: 380,
        h: 260,
        ...over,
      },
    ],
    edges: [],
  };
}

function chartDoc(kind: string, data: Record<string, unknown>): { ok: true } | { ok: false; errors: string[] } {
  return parseDiagramDoc(JSON.stringify(baseDoc({ chartKind: kind, ...data })));
}

// ── model: happy path tiap kind ─────────────────────────────────────────

describe("D228 model: new chartKind parse", () => {
  it("radar valid (categories + series)", () => {
    const r = chartDoc("radar", { categories: ["a", "b", "c", "d"], series: [{ values: [1, 2, 3, 4] }] });
    expect(r.ok).toBe(true);
  });

  it("radar tanpa categories → error", () => {
    const r = chartDoc("radar", { series: [{ values: [1, 2, 3, 4] }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.includes("radar requires"))).toBe(true);
  });

  it("radar 9 axes → error (max 8)", () => {
    const cats = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
    const r = chartDoc("radar", { categories: cats, series: [{ values: cats.map(() => 1) }] });
    expect(r.ok).toBe(false);
  });

  it("histogram valid + bins", () => {
    const r = chartDoc("histogram", { values: [1, 2, 2, 3, 3, 3, 4, 5], bins: 4 });
    expect(r.ok).toBe(true);
  });

  it("histogram tanpa values → error", () => {
    const r = chartDoc("histogram", {});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.includes("histogram requires"))).toBe(true);
  });

  it("box-plot valid; tanpa boxes → error", () => {
    expect(chartDoc("box-plot", { boxes: [{ label: "A", values: [1, 2, 3, 4, 5] }] }).ok).toBe(true);
    const r = chartDoc("box-plot", {});
    expect(r.ok).toBe(false);
  });

  it("treemap valid; <3 items → error schema", () => {
    expect(chartDoc("treemap", { items: [{ label: "a", value: 1 }, { label: "b", value: 2 }, { label: "c", value: 3 }] }).ok).toBe(true);
    expect(chartDoc("treemap", { items: [{ label: "a", value: 1 }] }).ok).toBe(false);
  });

  it("cohort valid; panjang values ≠ periods → error", () => {
    expect(
      chartDoc("cohort", { cohort: { periods: ["w1", "w2"], rows: [{ label: "Jan", values: [100, 60] }] } }).ok,
    ).toBe(true);
    const r = chartDoc("cohort", { cohort: { periods: ["w1", "w2"], rows: [{ label: "Jan", values: [100] }] } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.includes("as many values as periods"))).toBe(true);
  });

  it("cohort nilai null diterima", () => {
    expect(
      chartDoc("cohort", { cohort: { periods: ["w1", "w2"], rows: [{ label: "Jan", values: [100, null] }] } }).ok,
    ).toBe(true);
  });

  it("sankey valid; indeks out-of-range / self-loop → error", () => {
    const nodes = [{ label: "A" }, { label: "B" }, { label: "C" }];
    expect(
      chartDoc("sankey", { sankey: { nodes, links: [{ from: 0, to: 1, value: 10 }, { from: 1, to: 2, value: 5 }] } }).ok,
    ).toBe(true);
    const bad = chartDoc("sankey", { sankey: { nodes, links: [{ from: 0, to: 3, value: 10 }] } });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.some((e) => e.includes("out of range"))).toBe(true);
    const self = chartDoc("sankey", { sankey: { nodes, links: [{ from: 0, to: 0, value: 10 }] } });
    expect(self.ok).toBe(false);
    if (!self.ok) expect(self.errors.some((e) => e.includes("self-loop"))).toBe(true);
  });

  it("network valid; a===b → error", () => {
    const nodes = [{ label: "A" }, { label: "B" }];
    expect(chartDoc("network", { graph: { nodes, edges: [{ a: 0, b: 1 }] } }).ok).toBe(true);
    const r = chartDoc("network", { graph: { nodes, edges: [{ a: 0, b: 0 }] } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.includes("self-loop"))).toBe(true);
  });

  it("kind lama tetap valid (regresi)", () => {
    expect(chartDoc("bar", { series: [{ values: [1, 2] }] }).ok).toBe(true);
    expect(chartDoc("scatter", { points: [{ x: 1, y: 2 }] }).ok).toBe(true);
    expect(chartDoc("heatmap", { matrix: { cols: ["a"], rows: ["r"], values: [[1]] } }).ok).toBe(true);
    expect(chartDoc("bullet", { bullet: { value: 3, target: 4 } }).ok).toBe(true);
  });
});

// ── advanced: histogram / box-plot ───────────────────────────────────────

describe("D228 histogramBins", () => {
  it("jumlah count = jumlah data; tepi monoton", () => {
    const vals = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const bins = histogramBins(vals, 4);
    expect(bins.reduce((a, b) => a + b.count, 0)).toBe(10);
    for (let i = 1; i < bins.length; i++) expect(bins[i]!.lo).toBeGreaterThanOrEqual(bins[i - 1]!.hi);
  });

  it("semua nilai sama → satu bin", () => {
    const bins = histogramBins([5, 5, 5], 4);
    expect(bins).toHaveLength(1);
    expect(bins[0]!.count).toBe(3);
  });

  it("defaultBinCount clamp 3..12", () => {
    expect(defaultBinCount(4)).toBe(3);
    expect(defaultBinCount(400)).toBe(12);
    expect(defaultBinCount(100)).toBe(10);
  });
});

describe("D228 boxStats", () => {
  it("kuartil interpolasi linear (1..5)", () => {
    const st = boxStats([1, 2, 3, 4, 5]);
    expect(st.q1).toBe(2);
    expect(st.med).toBe(3);
    expect(st.q3).toBe(4);
    expect(st.outliers).toHaveLength(0);
    expect(st.lo).toBe(1);
    expect(st.hi).toBe(5);
  });

  it("outlier di luar fence 1.5*IQR", () => {
    const st = boxStats([1, 2, 3, 4, 100]);
    expect(st.outliers).toEqual([100]);
    expect(st.hi).toBeLessThan(100);
  });
});

// ── advanced: treemap squarify ───────────────────────────────────────────

describe("D228 squarifyTreemap", () => {
  const items = [
    { label: "a", value: 50 },
    { label: "b", value: 25 },
    { label: "c", value: 15 },
    { label: "d", value: 10 },
  ];

  it("total area terjaga + dalam batas + tanpa tumpang tindih", () => {
    const W = 200;
    const H = 120;
    const rects = squarifyTreemap(items, W, H);
    const sum = rects.reduce((a, r) => a + r.w * r.h, 0);
    expect(Math.abs(sum - W * H)).toBeLessThan(1e-6);
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(W + 1e-9);
      expect(r.y + r.h).toBeLessThanOrEqual(H + 1e-9);
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]!;
        const b = rects[j]!;
        const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        expect(ix * iy).toBeLessThan(1e-9);
      }
    }
  });

  it("deterministik (urutan hasil identik dua kali)", () => {
    expect(squarifyTreemap(items, 300, 200)).toEqual(squarifyTreemap(items, 300, 200));
  });

  it("rect kembali dengan indeks item asli", () => {
    const rects = squarifyTreemap(items, 300, 200);
    expect(new Set(rects.map((r) => r.i))).toEqual(new Set([0, 1, 2, 3]));
  });
});

// ── advanced: sankey layout ──────────────────────────────────────────────

describe("D228 sankeyLayout", () => {
  it("rantai 3 node → 3 kolom, tinggi ∝ magnitudo", () => {
    const nodes = [{ label: "A" }, { label: "B" }, { label: "C" }];
    const links = [
      { from: 0, to: 1, value: 10 },
      { from: 1, to: 2, value: 5 },
    ];
    const lay = sankeyLayout(nodes, links, 400, 200);
    expect(lay.columns).toBe(3);
    expect(lay.nodes[0]!.layer).toBe(0);
    expect(lay.nodes[1]!.layer).toBe(1);
    expect(lay.nodes[2]!.layer).toBe(2);
    // B: magnitudo = max(in 10, out 5) = 10; C = 5 → rasio 2.
    expect(lay.nodes[1]!.h / lay.nodes[2]!.h).toBeCloseTo(2, 1);
  });

  it("offset link berurutan dalam band (tanpa tumpang tindih)", () => {
    const nodes = [{ label: "A" }, { label: "B" }, { label: "C" }, { label: "D" }];
    const links = [
      { from: 0, to: 3, value: 4 },
      { from: 1, to: 3, value: 4 },
      { from: 2, to: 3, value: 4 },
    ];
    const lay = sankeyLayout(nodes, links, 400, 200);
    const target = lay.nodes[3]!;
    let y = 0;
    for (const li of [0, 1, 2]) {
      const r = lay.links[li]!;
      expect(r.y1).toBeCloseTo(target.y + y, 6);
      y += r.h1;
    }
    expect(y).toBeLessThanOrEqual(target.h + 1e-6);
  });

  it("siklus ditoleransi (tidak loop tanpa henti)", () => {
    const nodes = [{ label: "A" }, { label: "B" }];
    const links = [
      { from: 0, to: 1, value: 5 },
      { from: 1, to: 0, value: 5 },
    ];
    const lay = sankeyLayout(nodes, links, 400, 200);
    expect(lay.columns).toBeGreaterThanOrEqual(2);
    expect(lay.nodes.every((b) => Number.isFinite(b.y))).toBe(true);
  });
});

// ── advanced: network force (seeded) ─────────────────────────────────────

describe("D228 networkLayout", () => {
  const nodes = Array.from({ length: 8 }, (_, i) => ({ label: `n${i}` }));
  const edges = [
    { a: 0, b: 1 },
    { a: 1, b: 2 },
    { a: 2, b: 3 },
    { a: 0, b: 4 },
    { a: 4, b: 5 },
    { a: 5, b: 6 },
    { a: 6, b: 7 },
    { a: 3, b: 7 },
  ];

  it("deterministik: seed sama → posisi identik", () => {
    const a = networkLayout(nodes, edges, 400, 300, 42);
    const b = networkLayout(nodes, edges, 400, 300, 42);
    expect(a).toEqual(b);
  });

  it("seed beda → posisi berbeda", () => {
    const a = networkLayout(nodes, edges, 400, 300, 42);
    const b = networkLayout(nodes, edges, 400, 300, 43);
    expect(a.some((p, i) => p.x !== b[i]!.x || p.y !== b[i]!.y)).toBe(true);
  });

  it("semua posisi dalam batas kanvas", () => {
    const pos = networkLayout(nodes, edges, 400, 300, 7);
    for (const p of pos) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(400);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(300);
    }
  });

  it("node tunggal → pusat kanvas", () => {
    expect(networkLayout([{ label: "x" }], [], 100, 80, 1)).toEqual([{ x: 50, y: 40 }]);
  });
});

describe("D228 hashSeed", () => {
  it("deterministik + beda input beda seed", () => {
    expect(hashSeed("abc")).toBe(hashSeed("abc"));
    expect(hashSeed("abc")).not.toBe(hashSeed("abd"));
    expect(Number.isInteger(hashSeed("x"))).toBe(true);
  });
});

describe("D228 prepareDiagramDoc/lint kind baru", () => {
  it("prepare + lint jalan tanpa error runtime (sankey + network + cohort)", () => {
    const doc = parseDiagramDoc(
      JSON.stringify(baseDoc({
        w: undefined,
        h: undefined,
        chartKind: "sankey",
        sankey: {
          nodes: [{ label: "A" }, { label: "B" }, { label: "C" }],
          links: [
            { from: 0, to: 1, value: 10 },
            { from: 1, to: 2, value: 5 },
          ],
        },
      })),
    );
    expect(doc.ok).toBe(true);
    if (doc.ok) {
      const prepared = prepareDiagramDoc(doc.doc);
      expect((prepared.nodes[0] as { w?: number }).w).toBe(520);
      expect(() => diagramLint(prepared)).not.toThrow();
    }
    const nd = parseDiagramDoc(
      JSON.stringify(baseDoc({
        w: undefined,
        h: undefined,
        chartKind: "network",
        graph: { nodes: [{ label: "a" }, { label: "b" }], edges: [{ a: 0, b: 1 }] },
      })),
    );
    expect(nd.ok).toBe(true);
    if (nd.ok) {
      const prepared = prepareDiagramDoc(nd.doc);
      expect((prepared.nodes[0] as { w?: number }).w).toBe(460);
      expect(() => diagramLint(prepared)).not.toThrow();
    }
  });

  it("lint readability: histogram tipis → info", () => {
    const doc = parseDiagramDoc(JSON.stringify(baseDoc({ chartKind: "histogram", values: [1, 2, 3, 4] })));
    expect(doc.ok).toBe(true);
    if (doc.ok) {
      const issues = diagramLint(prepareDiagramDoc(doc.doc));
      expect(issues.some((i) => i.code === "histogram-thin")).toBe(true);
    }
  });
});

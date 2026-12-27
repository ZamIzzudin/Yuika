import { describe, expect, it } from "vitest";
import { chartLegendItems, filterDiagramDoc, groupNodes, isViewPristine } from "../diagram/view.js";
import type { DiagramDoc } from "../diagram/model.js";
import { parseDiagramDoc } from "../diagram/model.js";

function doc(nodes: unknown[], edges: unknown[] = []): DiagramDoc {
  const fixed = nodes.map((n) =>
    n && typeof n === "object" && !("x" in n) && (n as { type?: string }).type !== "group"
      ? { x: 10, y: 10, ...(n as object) }
      : n,
  );
  const r = parseDiagramDoc(
    JSON.stringify({
      format: "yui-diagram",
      version: 1,
      title: "View doc",
      size: { w: 800, h: 600 },
      nodes: fixed,
      edges,
    }),
  );
  if (!r.ok) throw new Error(`bad doc: ${r.errors.join("; ")}`);
  return r.doc;
}

const flow = () =>
  doc(
    [
      { id: "g1", type: "group", label: "Research", children: ["n1", "n2"] },
      { id: "n1", type: "text", title: "Sources", text: "a" },
      { id: "n2", type: "text", title: "Synthesis", text: "b" },
      { id: "n3", type: "text", title: "Outside", text: "c" },
      {
        id: "ch",
        type: "chart",
        title: "Share",
        chartKind: "bar",
        categories: ["x", "y"],
        series: [
          { name: "A", values: [1, 2] },
          { name: "B", values: [3, 4] },
        ],
      },
    ],
    [
      { from: "n1", to: "n2" },
      { from: "n2", to: "n3" },
      { from: "n3", to: "ch" },
    ],
  );

describe("D243 filterDiagramDoc — pristine", () => {
  it("filter kosong → identitas (objek sama, tanpa salinan)", () => {
    const d = flow();
    expect(filterDiagramDoc(d, { hiddenSeries: [], collapsedGroups: [] })).toBe(d);
    expect(isViewPristine({ hiddenSeries: [], collapsedGroups: [] })).toBe(true);
  });
});

describe("D243 filterDiagramDoc — collapse group", () => {
  it("anak group dibuang + edge yang menyentuh; group & node luar tetap", () => {
    const d = flow();
    const v = filterDiagramDoc(d, { hiddenSeries: [], collapsedGroups: ["g1"] });
    expect(v.nodes.map((n) => n.id)).toEqual(["g1", "n3", "ch"]);
    // edge n1→n2 (kedua ujung hilang) dan n2→n3 (satu ujung hilang) buang.
    expect(v.edges.map((e) => `${e.from}->${e.to}`)).toEqual(["n3->ch"]);
    // doc asli tidak dimutasi.
    expect(d.nodes.length).toBe(5);
    expect(d.edges.length).toBe(3);
  });

  it("collapse id group yang tidak ada → isi tidak berubah (schema menjamin anak selalu ada)", () => {
    const d = flow();
    const v = filterDiagramDoc(d, { hiddenSeries: [], collapsedGroups: ["missing"] });
    expect(v.nodes.map((n) => n.id)).toEqual(d.nodes.map((n) => n.id));
    expect(v.edges.length).toBe(3);
  });
});

describe("D243 filterDiagramDoc — series hidden", () => {
  it("series bernama dibuang; unnamed tidak bisa disembunyikan", () => {
    const d = flow();
    const v = filterDiagramDoc(d, { hiddenSeries: ["A"], collapsedGroups: [] });
    const ch = v.nodes.find((n) => n.id === "ch");
    expect(ch && ch.type === "chart" ? ch.series?.map((s) => s.name) : null).toEqual(["B"]);
    // node asli tidak berubah.
    const ch0 = d.nodes.find((n) => n.id === "ch");
    expect(ch0 && ch0.type === "chart" ? ch0.series?.length : 0).toBe(2);
  });

  it("semua series tersembunyi → field series hilang (frame kosong, node tetap)", () => {
    const d = flow();
    const v = filterDiagramDoc(d, { hiddenSeries: ["A", "B"], collapsedGroups: [] });
    const ch = v.nodes.find((n) => n.id === "ch");
    expect(ch && ch.type === "chart" ? ch.series : "still-here").toBeUndefined();
    expect(v.nodes.map((n) => n.id)).toContain("ch");
  });

  it("series tanpa nama + multi-series → nama sintetis 'series N' dari legend", () => {
    const d = doc([
      {
        id: "c",
        type: "chart",
        title: "S",
        chartKind: "line",
        series: [
          { values: [1, 2] },
          { name: "B", values: [3, 4] },
        ],
      },
    ]);
    // hanya series bernama yang bisa di-toggle.
    const v = filterDiagramDoc(d, { hiddenSeries: ["B"], collapsedGroups: [] });
    const c = v.nodes[0]!;
    expect(c.type === "chart" && c.series?.length).toBe(1);
  });
});

describe("D243 helpers UI", () => {
  it("chartLegendItems: hanya chart dengan series bernama; single unnamed → skip", () => {
    expect(chartLegendItems(flow())).toEqual([
      { nodeId: "ch", nodeTitle: "Share", series: ["A", "B"] },
    ]);
    const single = doc([
      { id: "c", type: "chart", title: "One", chartKind: "bar", series: [{ values: [1] }] },
    ]);
    expect(chartLegendItems(single)).toEqual([]);
  });

  it("groupNodes: label + jumlah anak", () => {
    expect(groupNodes(flow())).toEqual([{ id: "g1", label: "Research", children: 2 }]);
  });
});

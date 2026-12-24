import { describe, expect, it } from "vitest";
import { csvCell, csvRow, diagramCsv, nodeCsvTable } from "../diagram/csv.js";
import type { DiagramDoc } from "../diagram/model.js";
import { parseDiagramDoc } from "../diagram/model.js";

function doc(nodes: unknown[]): DiagramDoc {
  // chart/table butuh x/y (schema); injeksi default utk fixture ringkas.
  const fixed = nodes.map((n) =>
    n && typeof n === "object" && !("x" in n) && (n as { type?: string }).type !== "group"
      ? { x: 10, y: 10, ...(n as object) }
      : n,
  );
  const r = parseDiagramDoc(
    JSON.stringify({
      format: "yui-diagram",
      version: 1,
      title: "Csv doc",
      size: { w: 800, h: 600 },
      nodes: fixed,
    }),
  );
  if (!r.ok) throw new Error(`bad doc: ${r.errors.join("; ")}`);
  return r.doc;
}

describe("D242 csvCell / csvRow (RFC 4180-lite)", () => {
  it("escape: koma, quote ganda, newline → dikutip", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("l1\nl2")).toBe('"l1\nl2"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(12.5)).toBe("12.5");
  });

  it("row join koma", () => {
    expect(csvRow(["cat", 3, null])).toBe("cat,3,");
    expect(csvRow(["a,b", 1])).toBe('"a,b",1');
  });
});

describe("D242 nodeCsvTable — series & categories", () => {
  it("categories+series → category + kolom per series", () => {
    const t = nodeCsvTable(
      doc([
        {
          id: "c1",
          type: "chart",
          title: "Revenue",
          x: 0,
          y: 0,
          w: 400,
          h: 300,
          chartKind: "bar",
          categories: ["Jan", "Feb"],
          series: [
            { name: "2025", values: [10, 20] },
            { name: "2026", values: [15, 25] },
          ],
        },
      ]).nodes[0]!,
    );
    expect(t?.header).toEqual(["category", "2025", "2026"]);
    expect(t?.rows).toEqual([
      ["Jan", 10, 15],
      ["Feb", 20, 25],
    ]);
  });

  it("series tanpa categories → transpos per indeks", () => {
    const t = nodeCsvTable(
      doc([
        {
          id: "c2",
          type: "chart",
          title: "Funnel",
          chartKind: "line",
          series: [{ values: [100, 60] }, { name: "S2", values: [90, 50] }],
        },
      ]).nodes[0]!,
    );
    expect(t?.header).toEqual(["series 1", "S2"]);
    expect(t?.rows).toEqual([
      [100, 90],
      [60, 50],
    ]);
  });

  it("chart tanpa field data / node non-data → null (guard runtime)", () => {
    // doc valid tidak pernah begini (schema refine), tapi guard tetap jujur.
    const bare = { id: "c3", type: "chart", chartKind: "bar" } as unknown as Parameters<typeof nodeCsvTable>[0];
    expect(nodeCsvTable(bare)).toBeNull();
    expect(nodeCsvTable(doc([{ id: "t1", type: "text", text: "hi" }]).nodes[0]!)).toBeNull();
  });
});

describe("D242 nodeCsvTable — chartKind data mentah", () => {
  it("table verbatim", () => {
    const t = nodeCsvTable(
      doc([{ id: "tb", type: "table", columns: ["k", "v"], rows: [["a", "1"], ["b", "2"]] }]).nodes[0]!,
    );
    expect(t?.header).toEqual(["k", "v"]);
    expect(t?.rows).toEqual([
      ["a", "1"],
      ["b", "2"],
    ]);
  });

  it("scatter: x,y,label", () => {
    const t = nodeCsvTable(
      doc([
        {
          id: "sc",
          type: "chart",
          title: "Scatter",
          chartKind: "scatter",
          points: [
            { x: 1, y: 2, label: "p1" },
            { x: 3, y: 4 },
          ],
        },
      ]).nodes[0]!,
    );
    expect(t?.header).toEqual(["x", "y", "label"]);
    expect(t?.rows).toEqual([
      [1, 2, "p1"],
      [3, 4, null],
    ]);
  });

  it("heatmap: header kolom + baris ber-label", () => {
    const t = nodeCsvTable(
      doc([
        {
          id: "hm",
          type: "chart",
          title: "Heat",
          chartKind: "heatmap",
          matrix: { cols: ["a", "b"], rows: ["r1", "r2"], values: [[1, 2], [3, 4]] },
        },
      ]).nodes[0]!,
    );
    expect(t?.header).toEqual(["", "a", "b"]);
    expect(t?.rows).toEqual([
      ["r1", 1, 2],
      ["r2", 3, 4],
    ]);
  });

  it("histogram mentah; box-plot format panjang; treemap label+value", () => {
    const hist = nodeCsvTable(
      doc([{ id: "h", type: "chart", title: "H", chartKind: "histogram", values: [1, 2, 2, 3] }]).nodes[0]!,
    );
    expect(hist?.header).toEqual(["value"]);
    expect(hist?.rows.length).toBe(4);

    const box = nodeCsvTable(
      doc([
        {
          id: "b",
          type: "chart",
          title: "B",
          chartKind: "box-plot",
          boxes: [
            { label: "x", values: [1, 2, 3, 4] },
            { label: "y", values: [5, 6, 7, 8] },
          ],
        },
      ]).nodes[0]!,
    );
    expect(box?.header).toEqual(["category", "value"]);
    expect(box?.rows).toEqual([
      ["x", 1],
      ["x", 2],
      ["x", 3],
      ["x", 4],
      ["y", 5],
      ["y", 6],
      ["y", 7],
      ["y", 8],
    ]);

    const tree = nodeCsvTable(
      doc([
        {
          id: "tm",
          type: "chart",
          title: "T",
          chartKind: "treemap",
          items: [
            { label: "alpha", value: 40 },
            { label: "beta", value: 30 },
            { label: "gamma", value: 20 },
          ],
        },
      ]).nodes[0]!,
    );
    expect(tree?.rows).toEqual([
      ["alpha", 40],
      ["beta", 30],
      ["gamma", 20],
    ]);
  });

  it("cohort periods; sankey/network label via indeks; geo lat/lon", () => {
    const co = nodeCsvTable(
      doc([
        {
          id: "ch",
          type: "chart",
          title: "C",
          chartKind: "cohort",
          cohort: {
            periods: ["d0", "d1"],
            rows: [{ label: "Jan", values: [100, 45] }],
          },
        },
      ]).nodes[0]!,
    );
    expect(co?.header).toEqual(["cohort", "d0", "d1"]);
    expect(co?.rows).toEqual([["Jan", 100, 45]]);

    const sk = nodeCsvTable(
      doc([
        {
          id: "sk",
          type: "chart",
          title: "S",
          chartKind: "sankey",
          sankey: {
            nodes: [{ label: "visit" }, { label: "cart" }, { label: "buy" }],
            links: [
              { from: 0, to: 1, value: 80 },
              { from: 1, to: 2, value: 30 },
            ],
          },
        },
      ]).nodes[0]!,
    );
    expect(sk?.rows).toEqual([
      ["visit", "cart", 80],
      ["cart", "buy", 30],
    ]);

    const nw = nodeCsvTable(
      doc([
        {
          id: "nw",
          type: "chart",
          title: "N",
          chartKind: "network",
          graph: {
            nodes: [{ label: "a" }, { label: "b" }],
            edges: [{ a: 0, b: 1, weight: 2 }],
          },
        },
      ]).nodes[0]!,
    );
    expect(nw?.rows).toEqual([["a", "b", 2]]);

    const geo = nodeCsvTable(
      doc([
        {
          id: "g",
          type: "chart",
          title: "G",
          chartKind: "geo",
          geo: { points: [{ lat: -6.2, lon: 106.8, value: 9, label: "Jakarta" }] },
        },
      ]).nodes[0]!,
    );
    expect(geo?.rows).toEqual([[-6.2, 106.8, 9, "Jakarta"]]);
  });

  it("bullet: value,target,max", () => {
    const t = nodeCsvTable(
      doc([{ id: "bl", type: "chart", title: "BL", chartKind: "bullet", bullet: { value: 7, target: 9 } }]).nodes[0]!,
    );
    expect(t?.header).toEqual(["value", "target", "max"]);
    expect(t?.rows).toEqual([[7, 9, null]]);
  });
});

describe("D242 diagramCsv — file tunggal", () => {
  it("satu chart → CSV polos tanpa komentar", () => {
    const r = diagramCsv(
      doc([
        {
          id: "c1",
          type: "chart",
          title: "R",
          chartKind: "bar",
          categories: ["a", "b"],
          series: [{ name: "s", values: [1, 2] }],
        },
      ]),
    );
    expect(r?.sections).toBe(1);
    expect(r?.csv).toBe("category,s\r\na,1\r\nb,2\r\n");
  });

  it("node data >1 → seksi per node dengan # komentar", () => {
    const r = diagramCsv(
      doc([
        {
          id: "c1",
          type: "chart",
          title: "Revenue, 2025",
          chartKind: "bar",
          categories: ["a"],
          series: [{ values: [1] }],
        },
        { id: "tb", type: "table", title: "Notes", columns: ["k"], rows: [["v"]] },
      ]),
    );
    expect(r?.sections).toBe(2);
    // judul dengan koma dikutip di komentar (tetap satu baris).
    expect(r?.csv).toContain('# node "Revenue, 2025"\r\ncategory,series 1\r\na,1\r\n');
    expect(r?.csv).toContain('# node "Notes"\r\nk\r\nv\r\n');
    // seksi dipisah baris kosong persis satu.
    expect(r?.csv).toMatch(/\r\n\r\n# node "Notes"/);
  });

  it("tanpa node data → null", () => {
    expect(diagramCsv(doc([{ id: "t", type: "text", text: "hi" }]))).toBeNull();
  });

  it("node tanpa title → fallback id di komentar", () => {
    const r = diagramCsv(
      doc([
        { id: "tb", type: "table", columns: ["k"], rows: [["v"]] },
        {
          id: "c1",
          type: "chart",
          title: "X",
          chartKind: "bar",
          categories: ["a"],
          series: [{ values: [1] }],
        },
      ]),
    );
    expect(r?.csv).toContain('# node "tb"\r\nk\r\nv\r\n');
  });
});

// D232: test rekomendasi chartKind otomatis — heuristik temporal/composition/
// flow/distribusi/geo, goal boost, determinisme, dedupe+cap, scaffold mapping.
// Murni, tanpa fs/network.
import { describe, expect, it } from "vitest";
import { buildChartScaffold, recommendChartKinds, RecommendInputSchema } from "../diagram/recommend.js";

const rec = (input: Record<string, unknown>) => recommendChartKinds(RecommendInputSchema.parse(input));

describe("D232 recommendChartKinds", () => {
  it("categories tahun → line teratas (temporal)", () => {
    const r = rec({
      categories: ["2021", "2022", "2023", "2024"],
      series: [{ values: [10, 12, 18, 25] }],
    });
    expect(r[0]!.kind).toBe("line");
    expect(r[0]!.reason).toMatch(/period|time/i);
  });

  it("categories non-temporal → bar default; long names tetap bar (horizontal hint)", () => {
    const r = rec({
      categories: ["South America region", "Europe region", "Asia region"],
      series: [{ values: [4, 8, 15] }],
    });
    expect(r.map((x) => x.kind)).toContain("bar");
  });

  it("items <=6 positif → pie; items banyak → treemap; items negatif → waterfall", () => {
    const small = rec({ items: [{ label: "a", value: 3 }, { label: "b", value: 7 }, { label: "c", value: 5 }] });
    expect(small[0]!.kind).toBe("pie");
    const many = rec({
      items: Array.from({ length: 10 }, (_, i) => ({ label: `i${i}`, value: i + 1 })),
    });
    expect(many[0]!.kind).toBe("treemap");
    const neg = rec({
      items: [{ label: "base", value: 100 }, { label: "gain", value: 20 }, { label: "loss", value: -30 }],
    });
    expect(neg.map((x) => x.kind)).toContain("waterfall");
  });

  it("rawValues >=8 → histogram; <8 → bukan histogram", () => {
    const big = rec({ rawValues: Array.from({ length: 50 }, (_, i) => i * 3) });
    expect(big[0]!.kind).toBe("histogram");
    const small = rec({ rawValues: [1, 2, 2, 5] });
    expect(small.map((x) => x.kind)).not.toContain("histogram");
  });

  it("groups → box-plot; points → scatter; geoPoints → geo; cohort → cohort", () => {
    expect(rec({ groups: [{ label: "a", values: [1, 2, 3] }, { label: "b", values: [4, 5, 6] }] })[0]!.kind).toBe("box-plot");
    expect(
      rec({ points: [{ x: 1, y: 2 }, { x: 2, y: 3 }, { x: 5, y: 1 }] })[0]!.kind,
    ).toBe("scatter");
    expect(
      rec({ geoPoints: [{ label: "Jakarta", lat: -6, lon: 106, value: 10 }] })[0]!.kind,
    ).toBe("geo");
    expect(
      rec({
        cohort: { periods: ["w1", "w2"], rows: [{ label: "c1", values: [100, 60] }] },
      })[0]!.kind,
    ).toBe("cohort");
  });

  it("links dengan value mayoritas → sankey; tanpa value → network", () => {
    const flow = rec({
      links: [
        { from: "visits", to: "signups", value: 120 },
        { from: "signups", to: "paid", value: 40 },
      ],
    });
    expect(flow[0]!.kind).toBe("sankey");
    const rel = rec({ links: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a" }] });
    expect(rel[0]!.kind).toBe("network");
  });

  it("goal boost mengangkat kind semantik (distribution → histogram)", () => {
    const r = rec({
      categories: ["a", "b", "c"],
      series: [{ values: [1, 5, 20] }],
      rawValues: Array.from({ length: 40 }, (_, i) => i),
      goal: "distribution",
    });
    expect(r[0]!.kind).toBe("histogram");
    const base = rec({
      categories: ["a", "b", "c"],
      series: [{ values: [1, 5, 20] }],
      rawValues: Array.from({ length: 40 }, (_, i) => i),
    });
    expect(base.find((x) => x.kind === "histogram")!.score).toBeLessThan(
      r.find((x) => x.kind === "histogram")!.score,
    );
  });

  it("maksimal 5 entri, satu per kind, terurut skor", () => {
    const r = rec({
      categories: Array.from({ length: 20 }, (_, i) => `cat${i}`),
      series: [{ values: Array.from({ length: 20 }, () => 5) }, { values: Array.from({ length: 20 }, () => 3) }],
      rawValues: Array.from({ length: 60 }, (_, i) => i),
      points: Array.from({ length: 30 }, (_, i) => ({ x: i, y: i * 2 })),
    });
    expect(r.length).toBeLessThanOrEqual(5);
    expect(new Set(r.map((x) => x.kind)).size).toBe(r.length);
    for (let i = 1; i < r.length; i++) expect(r[i]!.score).toBeLessThanOrEqual(r[i - 1]!.score);
  });

  it("deterministik: input sama → hasil identik", () => {
    const input = {
      categories: ["2021", "2022", "2023"],
      series: [{ values: [3, 5, 8] }],
      goal: "trend" as const,
    };
    expect(JSON.stringify(rec(input))).toBe(JSON.stringify(rec(input)));
  });

  it("input kosong → [] (tidak ada chart)", () => {
    expect(rec({})).toEqual([]);
  });
});

describe("D232 buildChartScaffold", () => {
  it("scaffold sankey: node unik urut kemunculan + indeks link + default value 1", () => {
    const sc = buildChartScaffold(
      {
        links: [
          { from: "visits", to: "signups", value: 120 },
          { from: "signups", to: "paid" },
        ],
      },
      "sankey",
    ) as { sankey: { nodes: { label: string }[]; links: { from: number; to: number; value: number }[] } };
    expect(sc.sankey.nodes.map((n) => n.label)).toEqual(["visits", "signups", "paid"]);
    expect(sc.sankey.links).toEqual([
      { from: 0, to: 1, value: 120 },
      { from: 1, to: 2, value: 1 },
    ]);
  });

  it("scaffold pie dari items → categories + series termap", () => {
    const sc = buildChartScaffold({ items: [{ label: "a", value: 3 }, { label: "b", value: 7 }] }, "pie") as {
      chartKind: string;
      categories: string[];
      series: { values: number[] }[];
    };
    expect(sc.chartKind).toBe("pie");
    expect(sc.categories).toEqual(["a", "b"]);
    expect(sc.series[0]!.values).toEqual([3, 7]);
  });

  it("scaffold line dari categories+series dipertahankan verbatim", () => {
    const data = { categories: ["2021", "2022"], series: [{ name: "mrr", values: [10, 20] }] };
    const sc = buildChartScaffold(data, "line") as typeof data & { chartKind: string };
    expect(sc.chartKind).toBe("line");
    expect(sc.series).toEqual(data.series);
  });

  it("scaffold geo / histogram / box-plot / scatter / treemap memetakan field benar", () => {
    const geo = buildChartScaffold({ geoPoints: [{ label: "x", lat: 1, lon: 2 }] }, "geo") as {
      geo: { points: unknown[] };
    };
    expect(geo.geo.points.length).toBe(1);
    const hist = buildChartScaffold({ rawValues: [1, 2, 3, 4] }, "histogram") as { values: number[] };
    expect(hist.values).toEqual([1, 2, 3, 4]);
    const box = buildChartScaffold({ groups: [{ label: "g", values: [1, 2] }] }, "box-plot") as {
      boxes: unknown[];
    };
    expect(box.boxes.length).toBe(1);
    const sc = buildChartScaffold({ points: [{ x: 1, y: 2 }] }, "scatter") as { points: unknown[] };
    expect(sc.points.length).toBe(1);
    const tm = buildChartScaffold({ items: [{ label: "a", value: 1 }, { label: "b", value: 2 }, { label: "c", value: 3 }] }, "treemap") as {
      items: unknown[];
    };
    expect(tm.items.length).toBe(3);
  });

  it("scaffold null bila data untuk kind tidak ada", () => {
    expect(buildChartScaffold({}, "sankey")).toBeNull();
    expect(buildChartScaffold({}, "geo")).toBeNull();
    expect(buildChartScaffold({}, "nope")).toBeNull();
  });
});

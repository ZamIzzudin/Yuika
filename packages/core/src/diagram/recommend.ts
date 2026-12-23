// @yuika/core, D232: rekomendasi chartKind otomatis dari BENTUK data.
// Persona punya data; sebelum memilih chartKind secara manual dari
// tabel skill, tool diagram_recommend memanggil mesin ini: input =
// profil data (label + angka yang dimiliki), output = ranking chartKind
// + alasan ENGLISH (tampil ke agent) + scaffold node chart siap pakai
// (data dipetakan ke field kind terpilih). Deterministik murni: input
// sama → rekomendasi sama (bisa di-unit-test, tidak butuh fs/model).
//
// Filosofi sama dengan tabel "form follows meaning" di skill
// diagram-maker: bentuk visual mengikuti makna informasi. Mesin ini
// adalah versi EKSEKUSI tabel tersebut (heuristik skor + deteksi
// pola temporal/hierarki/flow), bukan pengganti pertimbangan persona —
// persona tetap boleh menolak rekomendasi dengan alasan domain.
import { z } from "zod";

/** Profil data yang dimiliki persona (semua field opsional; berikan
 *  yang ada). Semua skala zod longgar: recommender tidak memvalidasi
 *  ulang penuh — scaffold tetap harus lolos diagram_write. */
export const RecommendInputSchema = z.object({
  /** label per nilai (bar/line/pie/...). */
  categories: z.array(z.string().min(1)).max(40).optional(),
  /** 1-3 seri nilai (dipasangkan categories bila ada). */
  series: z
    .array(z.object({ name: z.string().optional(), values: z.array(z.number()).min(1).max(40) }))
    .min(1)
    .max(3)
    .optional(),
  /** sampel numerik mentah tanpa label (distribution). */
  rawValues: z.array(z.number()).min(1).max(400).optional(),
  /** pasangan numerik x/y (relation). */
  points: z
    .array(z.object({ x: z.number(), y: z.number(), label: z.string().optional() }))
    .min(1)
    .max(60)
    .optional(),
  /** nilai mentah per kelompok (spread). */
  groups: z
    .array(z.object({ label: z.string().min(1), values: z.array(z.number()).min(1).max(400) }))
    .min(1)
    .max(12)
    .optional(),
  /** bagian dari total (part-to-whole). */
  items: z
    .array(z.object({ label: z.string().min(1), value: z.number() }))
    .min(1)
    .max(36)
    .optional(),
  /** alur/relasi antar entitas (flow/relation). */
  links: z
    .array(z.object({ from: z.string().min(1), to: z.string().min(1), value: z.number().positive().optional() }))
    .min(1)
    .max(60)
    .optional(),
  /** lokasi geografis (D231 geo). */
  geoPoints: z
    .array(
      z.object({
        label: z.string().min(1),
        lat: z.number().min(-85).max(85),
        lon: z.number().min(-180).max(180),
        value: z.number().optional(),
      }),
    )
    .min(1)
    .max(40)
    .optional(),
  /** matriks retensi cohort. */
  cohort: z
    .object({
      periods: z.array(z.string().min(1)).min(2).max(14),
      rows: z
        .array(z.object({ label: z.string().min(1), values: z.array(z.number().min(0).max(100).nullable()).min(2) }))
        .min(1)
        .max(12),
    })
    .optional(),
  /** petunjuk maksud (boost heuristik; tidak wajib). */
  goal: z
    .enum(["compare", "trend", "composition", "distribution", "relation", "flow", "geo"])
    .optional(),
});

export type RecommendInput = z.infer<typeof RecommendInputSchema>;

export interface ChartRecommendation {
  kind: string;
  /** 0..100 — heuristik; hanya utk URUTAN, bukan kualitas mutlak. */
  score: number;
  reason: string;
}

// ── heuristik pendukung ─────────────────────────────────────────────────

const MONTHS = new Set([
  "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
  "january", "february", "march", "april", "june", "july", "august", "september",
  "october", "november", "december",
]);

/** Kategori terlihat temporal (tahun/bulan/tanggal/kuartal/minggu)?
 *  Minimal 3 kategori dan >= 60% cocok. */
function looksTemporal(categories: readonly string[]): boolean {
  if (categories.length < 3) return false;
  let hits = 0;
  for (const c of categories) {
    const s = c.trim().toLowerCase();
    const year = /^\d{4}$/.test(s) && Number(s) >= 1800 && Number(s) <= 2199;
    const iso = /^\d{4}-\d{2}(-\d{2})?$/.test(s);
    const quarter = /^q[1-4]$/.test(s) || /^\d{4}-q[1-4]$/.test(s) || /^fy\d{2,4}$/.test(s);
    const week = /^[wm]\d{1,2}$/.test(s);
    if (year || iso || quarter || week || MONTHS.has(s)) hits++;
  }
  return hits / categories.length >= 0.6;
}

function allPositive(values: readonly number[]): boolean {
  return values.every((v) => v > 0);
}

function hasNegative(values: readonly number[]): boolean {
  return values.some((v) => v < 0);
}

// ── mesin rekomendasi ────────────────────────────────────────────────────

/** Ranking chartKind dari profil data (deterministik, murni).
 *  Hasil diurutkan skor, maksimal 5, satu entri per kind. */
export function recommendChartKinds(input: RecommendInput): ChartRecommendation[] {
  const out: ChartRecommendation[] = [];
  const push = (kind: string, score: number, reason: string): void => {
    out.push({ kind, score: Math.max(0, Math.min(100, score)), reason });
  };

  // geo — data lat/lon eksplisit.
  if (input.geoPoints && input.geoPoints.length > 0) {
    push(
      "geo",
      95,
      `lat/lon coordinates are geographic data; ${input.geoPoints.length} locations, radius = ${input.geoPoints.some((p) => p.value !== undefined) ? "sqrt(value)" : "uniform"}`,
    );
  }

  // cohort — matriks retensi eksplisit.
  if (input.cohort) {
    push("cohort", 92, "period x cohort matrix is exactly a retention heatmap; null renders as absent");
  }

  // links — flow bernilai vs relasi tanpa nilai.
  if (input.links && input.links.length > 0) {
    const weighted = input.links.filter((l) => l.value !== undefined).length;
    if (weighted >= Math.max(1, Math.floor(input.links.length / 2))) {
      push(
        "sankey",
        88,
        `${weighted}/${input.links.length} links carry quantities; sankey shows the flow of amounts between stages`,
      );
    } else {
      push("network", 80, "links without quantities are relations; network shows structure without implying amounts");
    }
  }

  // groups — sebaran mentah per kelompok.
  if (input.groups && input.groups.length >= 2) {
    push(
      "box-plot",
      82,
      `raw samples per group (${input.groups.length} groups); box-plot shows spread, median and outliers`,
    );
  }

  // rawValues — distribusi sampel.
  if (input.rawValues) {
    if (input.rawValues.length >= 8) {
      push("histogram", 84, `${input.rawValues.length} raw samples; histogram shows the distribution shape`);
    } else {
      push("lollipop", 45, `only ${input.rawValues.length} samples; a histogram needs more data points`);
    }
  }

  // points — dua variabel numerik.
  if (input.points && input.points.length >= 3) {
    push("scatter", 85, "x/y pairs per item; scatter reveals correlation, clusters and outliers");
  }

  // items — part-to-whole datar.
  if (input.items && input.items.length >= 3) {
    const n = input.items.length;
    if (n <= 6 && allPositive(input.items.map((i) => i.value))) {
      push("pie", 86, `${n} parts of a whole, all positive; pie/donut reads composition at a glance`);
    } else if (hasNegative(input.items.map((i) => i.value))) {
      push(
        "waterfall",
        78,
        "parts include negative values; waterfall shows contributions and the resulting total",
      );
    } else {
      push("treemap", 76, `${n} parts of a whole; treemap keeps labels readable beyond 6 parts`);
    }
  }

  // categories + series — jalur klasik.
  const cats = input.categories ?? [];
  const series = input.series ?? [];
  if (cats.length > 0 && series.length > 0) {
    const vals = series.flatMap((s) => s.values);
    const n = cats.length;
    const temporal = looksTemporal(cats);
    if (temporal) {
      push("line", 90, "labels are periods (time); line is the canonical shape for change over time");
      if (series.length === 1 && allPositive(vals)) {
        push("area", 68, "single positive series over time; area emphasizes cumulative volume");
      }
      if (series.length >= 2) {
        push("stacked-bar", 62, "multiple series over time; stacked-bar shows composition per period");
      }
    } else {
      if (n <= 6 && series.length === 1 && allPositive(vals)) {
        push("pie", 72, "few categories, one positive series; composition reads at a glance");
      }
      if (series.length >= 2) {
        push("stacked-bar", 68, "multiple series per category; stacked-bar compares totals and composition");
      }
      if (hasNegative(vals)) {
        push("waterfall", 74, "values include negatives; waterfall shows contributions toward a total");
      }
      push("bar", 70, `${n} categories to compare; bar is the default comparison shape`);
      if (n > 12) {
        push("lollipop", 60, `${n} categories; lollipop stays readable on a long axis`);
      }
      if (cats.some((c) => c.length > 14)) {
        push("bar", 70, "long category names; set horizontal: true so labels fit");
      }
    }
    if (cats.length >= 3 && cats.length <= 8 && series.length >= 2) {
      push("radar", 58, "3-8 categories as axes; radar profiles multiple entities at once");
    }
  }

  // goal boost: maksud user menaikkan kind yang semantically cocok.
  const goalBoost: Record<string, string[]> = {
    compare: ["bar", "lollipop", "stacked-bar"],
    trend: ["line", "area"],
    composition: ["pie", "donut", "treemap", "stacked-bar", "waterfall"],
    distribution: ["histogram", "box-plot"],
    relation: ["scatter", "network"],
    flow: ["sankey"],
    geo: ["geo"],
  };
  if (input.goal) {
    const boosts = goalBoost[input.goal] ?? [];
    for (const r of out) {
      if (boosts.includes(r.kind)) r.score = Math.min(100, r.score + 12);
    }
  }

  // urut + dedupe per kind + cap 5.
  out.sort((a, b) => b.score - a.score || a.kind.localeCompare(b.kind));
  const seen = new Set<string>();
  const final: ChartRecommendation[] = [];
  for (const r of out) {
    if (seen.has(r.kind)) continue;
    seen.add(r.kind);
    final.push(r);
    if (final.length >= 5) break;
  }
  return final;
}

// ── scaffold node chart siap diagram_write ───────────────────────────────

/** Bentuk chart node (tanpa id/x/y — persona menambahkan sendiri).
 *  Data dipetakan ke field kind terpilih; hasil tetap harus lolos
 *  validasi diagram_write (sudah dijamin mapping di sini konsisten
 *  dengan skema model). */
export function buildChartScaffold(
  input: RecommendInput,
  kind: string,
): Record<string, unknown> | null {
  switch (kind) {
    case "geo":
      if (!input.geoPoints) return null;
      return { type: "chart", chartKind: "geo", geo: { points: input.geoPoints } };
    case "cohort":
      if (!input.cohort) return null;
      return { type: "chart", chartKind: "cohort", cohort: input.cohort };
    case "sankey": {
      if (!input.links) return null;
      const names: string[] = [];
      for (const l of input.links) {
        if (!names.includes(l.from)) names.push(l.from);
        if (!names.includes(l.to)) names.push(l.to);
      }
      return {
        type: "chart",
        chartKind: "sankey",
        sankey: {
          nodes: names.map((label) => ({ label })),
          links: input.links.map((l) => ({
            from: names.indexOf(l.from),
            to: names.indexOf(l.to),
            value: l.value ?? 1,
          })),
        },
      };
    }
    case "network": {
      if (!input.links) return null;
      const names: string[] = [];
      for (const l of input.links) {
        if (!names.includes(l.from)) names.push(l.from);
        if (!names.includes(l.to)) names.push(l.to);
      }
      const idx = new Map(names.map((n, i) => [n, i]));
      return {
        type: "chart",
        chartKind: "network",
        graph: {
          nodes: names.map((label) => ({ label })),
          edges: input.links.map((l) => ({ a: idx.get(l.from) ?? 0, b: idx.get(l.to) ?? 0 })),
        },
      };
    }
    case "box-plot":
      if (!input.groups) return null;
      return { type: "chart", chartKind: "box-plot", boxes: input.groups };
    case "histogram":
      if (!input.rawValues) return null;
      return { type: "chart", chartKind: "histogram", values: input.rawValues };
    case "scatter":
      if (!input.points) return null;
      return { type: "chart", chartKind: "scatter", points: input.points };
    case "treemap":
      if (!input.items) return null;
      return { type: "chart", chartKind: "treemap", items: input.items };
    case "pie":
    case "donut": {
      if (!input.items && !(input.categories && input.series)) return null;
      if (input.items) {
        return {
          type: "chart",
          chartKind: kind,
          categories: input.items.map((i) => i.label),
          series: [{ name: "value", values: input.items.map((i) => i.value) }],
        };
      }
      return { type: "chart", chartKind: kind, categories: input.categories, series: input.series };
    }
    case "waterfall":
    case "bar":
    case "lollipop":
    case "line":
    case "area":
    case "stacked-bar":
      if (!input.categories && !input.series) {
        if (!input.items) return null;
        return {
          type: "chart",
          chartKind: kind,
          categories: input.items.map((i) => i.label),
          series: [{ name: "value", values: input.items.map((i) => i.value) }],
        };
      }
      return { type: "chart", chartKind: kind, categories: input.categories, series: input.series };
    case "radar":
      if (!input.categories || !input.series) return null;
      return { type: "chart", chartKind: "radar", categories: input.categories, series: input.series };
    default:
      return null;
  }
}

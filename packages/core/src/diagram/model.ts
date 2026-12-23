// @yuika/core, D172/D174: model data diagram visual (.diagram.json).
// Persona menulis dokumen deklaratif via tool diagram_write; user melihat
// preview read-only di tab Diagram (canvas renderer + export PNG).
// Berbeda dari skill diagram-design (HTML/SVG mandiri), format ini
// NATIVE Yuika: tervalidasi zod, node kaya (tabel/chart/metric/image/
// shape/code/timeline/group) untuk laporan riset visual ala pitching deck.
// Referensi konsep: draw.io (node-edge), Mermaid (deklaratif) — dilebur
// jadi JSON milik sendiri karena kebutuhan melampaui flowchart.
//
// D174 (spec diagram-maker-product-enhancement): prinsip "bentuk visual
// mengikuti makna informasi" — versi 2 memisahkan data dari rendering
// (layout otomatis: x/y boleh absen), memperluas katalog chart (donut,
// area, stacked-bar, waterfall, lollipop, scatter, heatmap, funnel,
// bullet), node timeline (gantt ringkas) + group (swimlane/kontainer),
// relationship semantik pada edge (rel), legend/annotation/footer
// dokumen, dan status semantik node. Versi 1 tetap diterima (render
// legacy: tanpa band judul baru kecuali title, tanpa legend/footer).
import { z } from "zod";

/** Batas ukuran supaya canvas tetap sehat (read-only, tanpa editor). */
export const DIAGRAM_MAX_NODES = 80;
export const DIAGRAM_MAX_EDGES = 120;
export const DIAGRAM_MAX_ANNOTATIONS = 20;
export const DIAGRAM_MAX_LEGEND_ITEMS = 12;
export const DIAGRAM_MAX_TIMELINE_ROWS = 30;

const idField = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9._-]*$/i, "id: huruf/angka (mulai alfanumerik), titik, garis, underscore");

const titleField = z.string().min(1).max(300);

/** Filosofi panjang teks (fix user 2026-12): renderer me-WRAP semua label
 *  di dalam kotak node, jadi cap keras hanya menjaga payload absurd — bukan
 *  gaya. Kegagalan nyata "nodes.8.label: Too big <=120" saat persona menulis
 *  label deskriptif panjang → limit dinaikkan toleran; panduan "label pendek"
 *  tetap tanggung jawab skill diagram-maker, bukan validator. */
const LABEL_MAX = 400;
const TEXT_MAX = 4000;

/** Warna hex 6 digit (edge/legend). */
const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "warna harus hex #rrggbb");

/** Common fields semua node. D174: x/y/w/h OPSIONAL — posisi bisa
 *  dipegang layout otomatis (doc.layout.algorithm), ukuran di-default
 *  per tipe (prepareDiagramDoc). Dokumen manual (tanpa layout) wajib
 *  menyertakan x dan y per node non-group (dicek superRefine). */
const nodeCommon = {
  id: idField,
  x: z.number().min(-2000).max(20000).optional(),
  y: z.number().min(-2000).max(20000).optional(),
  w: z.number().min(24).max(4000).optional(),
  h: z.number().min(24).max(4000).optional(),
  /** card = panel fill + stroke (default); plain = tanpa latar. */
  style: z.enum(["card", "plain"]).optional(),
  title: z.string().max(300).optional(),
  /** D174: baris kecil di bawah title (konteks/unit/periode). */
  subtitle: z.string().max(200).optional(),
  /** D174: status semantik → titik warna pojok (ok hijau, warn amber,
   *  fail merah, active biru) + dipakai lint. */
  status: z.enum(["ok", "warn", "fail", "active"]).optional(),
};

const textNode = z.object({ ...nodeCommon, type: z.literal("text"), text: z.string().max(TEXT_MAX) });

const shapeNode = z.object({
  ...nodeCommon,
  type: z.literal("shape"),
  /** D174: + hexagon, cylinder (storage), document, parallelogram (I/O)
   *  — kosakata flowchart standar (spec 4.1). */
  shapeKind: z.enum(["rect", "circle", "diamond", "hexagon", "cylinder", "document", "parallelogram"]),
  label: z.string().max(LABEL_MAX).optional(),
});

const tableNode = z
  .object({
    ...nodeCommon,
    type: z.literal("table"),
    columns: z.array(z.string().max(200)).min(1).max(8),
    rows: z.array(z.array(z.string().max(LABEL_MAX)).min(1).max(8)).max(20),
  })
  .refine((t) => t.rows.every((r) => r.length === t.columns.length), {
    message: "each row must have one cell per column",
  });

/** D174: scatter butuh titik eksplisit (bukan series values). */
const scatterPoint = z.object({
  x: z.number(),
  y: z.number(),
  label: z.string().max(40).optional(),
});

/** D174: heatmap butuh matriks cols x rows. */
const heatMatrix = z.object({
  cols: z.array(z.string().max(40)).min(1).max(12),
  rows: z.array(z.string().max(40)).min(1).max(12),
  values: z.array(z.array(z.number()).min(1).max(12)).min(1).max(12),
});

/** D174: bullet = value vs target (vs max/bands kualitatif). */
const bulletSpec = z.object({
  value: z.number(),
  target: z.number(),
  max: z.number().optional(),
  /** breakpoint band kualitatif (maks 3, naik). */
  bands: z.array(z.number()).max(3).optional(),
});

/** D228: box-plot — kategori + data mentah (kuartil/fence dihitung). */
const boxPlotSpec = z.object({
  label: z.string().max(40).optional(),
  values: z.array(z.number()).min(4).max(400),
});

/** D228: treemap item (label + bobot positif). */
const treemapItem = z.object({
  label: z.string().max(60),
  value: z.number().positive(),
  color: hexColor.optional(),
});

/** D228: cohort retention — rows.values sejajar periods (null = absent). */
const cohortSpec = z.object({
  periods: z.array(z.string().max(24)).min(2).max(14),
  rows: z
    .array(
      z.object({
        label: z.string().max(60),
        values: z.array(z.union([z.number().min(0).max(100), z.null()])).min(2).max(14),
      }),
    )
    .min(1)
    .max(12),
});

/** D228: sankey — link merujuk indeks nodes (0-based). */
const sankeySpec = z.object({
  nodes: z.array(z.object({ label: z.string().max(40) })).min(2).max(16),
  links: z
    .array(
      z.object({ from: z.number().int().min(0), to: z.number().int().min(0), value: z.number().positive() }))
    .min(1)
    .max(60),
});

/** D228: network graph — node + edge by indeks (a != b). */
// D231: geo symbol map — marker per lokasi (lat/lon), radius ∝ sqrt|value|.
const geoSpec = z.object({
  points: z
    .array(
      z.object({
        label: z.string().min(1).max(60),
        lat: z.number().min(-85).max(85),
        lon: z.number().min(-180).max(180),
        value: z.number().optional(),
      }),
    )
    .min(1)
    .max(40)
    .describe('marker geo: label + lat (-85..85) + lon (-180..180) + value ops (radius sqrt-scaled)'),
});

const graphSpec = z.object({
  nodes: z.array(z.object({ label: z.string().max(40), size: z.number().positive().optional() })).min(2).max(48),
  edges: z
    .array(
      z.object({ a: z.number().int().min(0), b: z.number().int().min(0), weight: z.number().positive().optional() }))
    .min(1)
    .max(96),
});

const chartNode = z
  .object({
    ...nodeCommon,
    type: z.literal("chart"),
    /** D174: 12 chartKind (dari 3). Pemilihan semantik (spec 2.1):
     *  bar/lollipop/stacked-bar = perbandingan; line/area = tren;
     *  pie/donut = komposisi; waterfall = kontribusi kumulatif;
     *  scatter = hubungan 2 variabel; heatmap = korelasi/matriks;
     *  funnel = tahapan; bullet = target vs actual. */
    chartKind: z.enum([
      "bar",
      "line",
      "pie",
      "donut",
      "area",
      "stacked-bar",
      "waterfall",
      "lollipop",
      "scatter",
      "heatmap",
      "funnel",
      "bullet",
      "radar",
      "histogram",
      "box-plot",
      "treemap",
      "cohort",
      "sankey",
      "network",
      "geo",
    ]),
    categories: z.array(z.string().max(200)).max(24).optional(),
    series: z
      .array(
        z.object({
          name: z.string().max(200).optional(),
          values: z.array(z.number()).min(1).max(24),
        }),
      )
      .min(1)
      .max(3)
      .optional(),
    /** D174: unit nilai ("%", "Rp M", "ms") — konsisten di data label. */
    unit: z.string().max(16).optional(),
    /** bar/stacked-bar/lollipop: orientasi horizontal. */
    horizontal: z.boolean().optional(),
    /** data label nilai pada batang/titik (bila muat). */
    showValues: z.boolean().optional(),
    /** judul axis (spec 7.1 dimension label). */
    axisLabels: z.object({ x: z.string().max(40).optional(), y: z.string().max(40).optional() }).optional(),
    /** garis referensi (target/rata-rata/threshold) utk bar/line/area/lollipop. */
    reference: z.object({ value: z.number(), label: z.string().max(40).optional() }).optional(),
    points: z.array(scatterPoint).min(1).max(60).optional(),
    matrix: heatMatrix.optional(),
    bullet: bulletSpec.optional(),
    /** D228: data mentah histogram (bukan series). */
    values: z.array(z.number()).min(4).max(400).optional(),
    /** D228: jumlah bin histogram (default sqrt(n) clamp 3..12). */
    bins: z.number().int().min(2).max(24).optional(),
    /** D228: box-plot per kategori (data mentah; kuartil dihitung). */
    boxes: z.array(boxPlotSpec).min(1).max(12).optional(),
    /** D228: treemap datar 1 level (nested = future). */
    items: z.array(treemapItem).min(3).max(36).optional(),
    /** D228: cohort retention (persentase 0..100, null = tidak ada data). */
    cohort: cohortSpec.optional(),
    /** D228: alur sankey (node + link by index). */
    sankey: sankeySpec.optional(),
    /** D228: graph network (layout force-directed deterministik). */
    graph: graphSpec.optional(),
    /** D231: geo symbol map (points: lat/lon/value). */
    geo: geoSpec.optional(),
  })
  .superRefine((n, add) => {
    const k = n.chartKind;
    const needsSeries = ["bar", "line", "area", "stacked-bar", "lollipop", "pie", "donut", "waterfall", "funnel"];
    if (needsSeries.includes(k) && !n.series) {
      add.addIssue({ code: "custom", path: ["series"], message: `chartKind ${k} requires series (values)` });
    }
    if (k === "scatter" && !n.points) {
      add.addIssue({ code: "custom", path: ["points"], message: "chartKind scatter requires points [{x,y}]" });
    }
    if (k === "heatmap" && !n.matrix) {
      add.addIssue({ code: "custom", path: ["matrix"], message: "chartKind heatmap requires matrix {cols,rows,values}" });
    }
    if (k === "bullet" && !n.bullet) {
      add.addIssue({ code: "custom", path: ["bullet"], message: "chartKind bullet requires bullet {value,target}" });
    }
    if ((k === "pie" || k === "donut" || k === "funnel" || k === "waterfall") && n.series && n.series.length > 1) {
      add.addIssue({ code: "custom", path: ["series"], message: `chartKind ${k} supports only 1 series` });
    }
    if (n.matrix && (!n.matrix.rows || n.matrix.values.length !== n.matrix.rows.length)) {
      add.addIssue({ code: "custom", path: ["matrix", "values"], message: "matrix.values must have as many rows as matrix.rows" });
    }
    if (n.matrix?.values.some((row) => row.length !== n.matrix?.cols.length)) {
      add.addIssue({ code: "custom", path: ["matrix", "values"], message: "each values row must be as long as matrix.cols" });
    }
    if (k === "waterfall" && n.series && n.series[0] && n.series[0].values.length < 2) {
      add.addIssue({ code: "custom", path: ["series"], message: "waterfall needs at least 2 values (start + delta)" });
    }
    if (n.bullet?.max !== undefined && n.bullet.max < n.bullet.value) {
      add.addIssue({ code: "custom", path: ["bullet", "max"], message: "bullet.max must be >= bullet.value" });
    }
    const k2 = n.chartKind;
    if (k2 === "radar") {
      if (!n.series || !n.categories || n.categories.length < 3) {
        add.addIssue({ code: "custom", path: ["categories"], message: "chartKind radar requires categories (>=3 axes) and series" });
      } else if (n.categories.length > 8) {
        add.addIssue({ code: "custom", path: ["categories"], message: "radar supports at most 8 axes" });
      }
    }
    if (k2 === "histogram" && !n.values) {
      add.addIssue({ code: "custom", path: ["values"], message: "chartKind histogram requires values (raw numbers)" });
    }
    if (k2 === "box-plot" && !n.boxes) {
      add.addIssue({ code: "custom", path: ["boxes"], message: "chartKind box-plot requires boxes [{label?, values}]" });
    }
    if (k2 === "treemap" && !n.items) {
      add.addIssue({ code: "custom", path: ["items"], message: "chartKind treemap requires items [{label, value}]" });
    }
    if (k2 === "cohort") {
      if (!n.cohort) {
        add.addIssue({ code: "custom", path: ["cohort"], message: "chartKind cohort requires cohort {periods, rows}" });
      } else if (n.cohort.rows.some((r) => r.values.length !== n.cohort?.periods.length)) {
        add.addIssue({ code: "custom", path: ["cohort", "rows"], message: "each cohort row must have as many values as periods (use null for absent)" });
      }
    }
    if (k2 === "sankey") {
      if (!n.sankey) {
        add.addIssue({ code: "custom", path: ["sankey"], message: "chartKind sankey requires sankey {nodes, links}" });
      } else {
        const nn = n.sankey.nodes.length;
        for (const [li, l] of n.sankey.links.entries()) {
          if (l.from >= nn || l.to >= nn) {
            add.addIssue({ code: "custom", path: ["sankey", "links", String(li)], message: "sankey link index out of range (nodes: 0.." + String(nn - 1) + ")" });
          }
          if (l.from === l.to) {
            add.addIssue({ code: "custom", path: ["sankey", "links", String(li)], message: "sankey link cannot be a self-loop" });
          }
        }
      }
    }
    if (k2 === "network") {
      if (!n.graph) {
        add.addIssue({ code: "custom", path: ["graph"], message: "chartKind network requires graph {nodes, edges}" });
      } else {
        const gn = n.graph.nodes.length;
        for (const [ei, e] of n.graph.edges.entries()) {
          if (e.a >= gn || e.b >= gn) {
            add.addIssue({ code: "custom", path: ["graph", "edges", String(ei)], message: "network edge index out of range (nodes: 0.." + String(gn - 1) + ")" });
          }
          if (e.a === e.b) {
            add.addIssue({ code: "custom", path: ["graph", "edges", String(ei)], message: "network edge cannot be a self-loop" });
          }
        }
      }
    }
    if (k2 === "geo" && !n.geo) {
      add.addIssue({ code: "custom", path: ["geo"], message: "chartKind geo requires geo {points: [{label, lat, lon, value?}]}" });
    }
  });

const imageNode = z.object({
  ...nodeCommon,
  type: z.literal("image"),
  /** path relatif workspace project atau URL http(s). */
  src: z.string().min(1).max(500),
});

const metricNode = z.object({
  ...nodeCommon,
  type: z.literal("metric"),
  value: z.string().min(1).max(32),
  label: z.string().max(300).optional(),
  delta: z.string().max(64).optional(),
});

const codeNode = z.object({
  ...nodeCommon,
  type: z.literal("code"),
  code: z.string().max(2000),
});

/** D174: timeline/gantt ringkas — baris aktivitas (start..end, progress,
 *  milestone) di dalam satu node; sumbu waktu numerik (persona memetakan
 *  tanggal ke angka, mis. hari ke-n atau bulan 1..12). */
const timelineNode = z
  .object({
    ...nodeCommon,
    type: z.literal("timeline"),
    unit: z.string().max(16).optional(),
    timeStart: z.number().optional(),
    timeEnd: z.number().optional(),
    rows: z
      .array(
        z
          .object({
            label: z.string().max(80).optional(),
            start: z.number(),
            end: z.number(),
            progress: z.number().min(0).max(100).optional(),
            milestones: z
              .array(
                z.object({
                  at: z.number(),
                  label: z.string().max(40).optional(),
                  kind: z.enum(["milestone", "deadline", "today"]).optional(),
                }),
              )
              .max(6)
              .optional(),
          })
          .refine((r) => r.end >= r.start, { message: "row.end must be >= row.start" }),
      )
      .min(1)
      .max(DIAGRAM_MAX_TIMELINE_ROWS),
  })
  .refine((t) => t.timeStart === undefined || t.timeEnd === undefined || t.timeEnd > t.timeStart, {
    message: "timeEnd must be > timeStart",
  });

/** D174: group = kontainer semantik (swimlane/section/cluster) —
 *  TIDAK punya x/y/w/h sendiri; kotaknya dihitung dari bbox children
 *  (renderer + bounds). Children tidak boleh group lain (1 level). */
const groupNode = z.object({
  id: idField,
  type: z.literal("group"),
  label: z.string().max(120).optional(),
  description: z.string().max(200).optional(),
  children: z.array(idField).min(1).max(20),
});

export const DiagramNode = z.discriminatedUnion("type", [
  textNode,
  shapeNode,
  tableNode,
  chartNode,
  imageNode,
  metricNode,
  codeNode,
  timelineNode,
  groupNode,
]);

/** Node yang punya posisi/ukuran (semua kecuali group). */
export type PositionedNode = Exclude<DiagramNode, { type: "group" }>;
export function isPositionedNode(n: DiagramNode): n is PositionedNode {
  return n.type !== "group";
}

/** D174: relationship semantik edge (spec 6.1) — menentukan arah, warna,
 *  dash, dan label default saat label kosong. */
export const EDGE_RELS = ["causes", "depends", "leads", "contributes", "contains", "triggers", "blocks", "measures", "supports", "precedes"] as const;
export type EdgeRel = (typeof EDGE_RELS)[number];

export const DiagramEdge = z.object({
  from: idField,
  to: idField,
  label: z.string().max(200).optional(),
  kind: z.enum(["arrow", "line", "dashed"]).optional(),
  /** D174: relasi semantik → styling konsisten (lihat EDGE_REL_STYLE). */
  rel: z.enum(EDGE_RELS).optional(),
  /** D174: routing: straight (default v1), ortho (elbow), curve (bezier). */
  routing: z.enum(["straight", "ortho", "curve"]).optional(),
  /** panah dua arah (bidirectional). */
  both: z.boolean().optional(),
  color: hexColor.optional(),
  width: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
});

export const DiagramLegend = z.object({
  title: z.string().max(80).optional(),
  placement: z.enum(["top", "bottom", "left", "right"]).optional(),
  items: z
    .array(
      z.object({
        label: z.string().max(80),
        color: hexColor.optional(),
        lineStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
        shape: z.enum(["rect", "circle", "line"]).optional(),
        note: z.string().max(80).optional(),
      }),
    )
    .min(1)
    .max(DIAGRAM_MAX_LEGEND_ITEMS),
});

/** D174: annotation/callout dokumen (spec 4.5) — teks konteks dengan
 *  anchor opsional ke node (leader line dari node ke kotak callout). */
export const DiagramAnnotation = z.object({
  text: z.string().max(200),
  target: idField.optional(),
  kind: z.enum(["note", "warning", "insight"]).optional(),
});

export const DiagramLayout = z.object({
  algorithm: z.enum(["manual", "flow-lr", "flow-td", "tree-td", "tree-lr", "grid"]),
  spacing: z.number().min(24).max(200).optional(),
});

export const DiagramDoc = z
  .object({
    format: z.literal("yui-diagram"),
    /** D174: version 2 = kapabilitas baru; 1 tetap valid (legacy). */
    version: z.union([z.literal(1), z.literal(2)]),
    title: titleField,
    subtitle: z.string().max(300).optional(),
    /** catatan kaki: sumber data / unit / periode (spec 7.1). */
    footer: z.string().max(300).optional(),
    size: z.object({ w: z.number().min(200).max(12000), h: z.number().min(200).max(12000) }),
    nodes: z.array(DiagramNode).min(1).max(DIAGRAM_MAX_NODES),
    edges: z.array(DiagramEdge).max(DIAGRAM_MAX_EDGES).default([]),
    legend: DiagramLegend.optional(),
    annotations: z.array(DiagramAnnotation).max(DIAGRAM_MAX_ANNOTATIONS).optional(),
    layout: DiagramLayout.optional(),
  })
  .superRefine((doc, add) => {
    const ids = new Set<string>();
    for (const n of doc.nodes) {
      if (ids.has(n.id)) add.addIssue({ code: "custom", path: ["nodes"], message: `duplicate id: ${n.id}` });
      ids.add(n.id);
    }
    for (const e of doc.edges) {
      if (!ids.has(e.from)) add.addIssue({ code: "custom", path: ["edges"], message: `edge.from not found in nodes: ${e.from}` });
      if (!ids.has(e.to)) add.addIssue({ code: "custom", path: ["edges"], message: `edge.to not found in nodes: ${e.to}` });
      if (e.from === e.to) add.addIssue({ code: "custom", path: ["edges"], message: `edge self-loop: ${e.from}` });
    }
    // D174: layout manual (default) wajib x/y per node non-group; layout
    // otomatis boleh absen (dihitung prepareDiagramDoc).
    const auto = doc.layout?.algorithm && doc.layout.algorithm !== "manual";
    if (!auto) {
      for (const n of doc.nodes) {
        if (isPositionedNode(n) && (n.x === undefined || n.y === undefined)) {
          add.addIssue({
            code: "custom",
            path: ["nodes"],
            message: `node ${n.id}: x/y required (only optional with an automatic doc.layout.algorithm)`,
          });
        }
      }
    }
    // group: children ada, bukan group, satu group per node.
    const nodeById = new Map(doc.nodes.map((n) => [n.id, n] as const));
    const groupOf = new Map<string, string>();
    for (const n of doc.nodes) {
      if (n.type !== "group") continue;
      for (const c of n.children) {
        const child = nodeById.get(c);
        if (!child) {
          add.addIssue({ code: "custom", path: ["nodes"], message: `group ${n.id}: child not found: ${c}` });
          continue;
        }
        if (child.type === "group") {
          add.addIssue({ code: "custom", path: ["nodes"], message: `group ${n.id}: child cannot be a group: ${c}` });
        }
        if (groupOf.has(c)) {
          add.addIssue({ code: "custom", path: ["nodes"], message: `node ${c} belongs to two groups: ${groupOf.get(c)}, ${n.id}` });
        }
        groupOf.set(c, n.id);
      }
    }
    for (const a of doc.annotations ?? []) {
      if (a.target && !ids.has(a.target)) {
        add.addIssue({ code: "custom", path: ["annotations"], message: `annotation.target not found in nodes: ${a.target}` });
      }
    }
  });

export type DiagramNode = z.infer<typeof DiagramNode>;
export type DiagramEdge = z.infer<typeof DiagramEdge>;
export type DiagramDoc = z.infer<typeof DiagramDoc>;
export type DiagramLegend = z.infer<typeof DiagramLegend>;
export type DiagramAnnotation = z.infer<typeof DiagramAnnotation>;
export type DiagramLayout = z.infer<typeof DiagramLayout>;

/** Parse + validasi JSON mentah jadi DiagramDoc; kembalikan error ramah. */
export function parseDiagramDoc(raw: string): { ok: true; doc: DiagramDoc } | { ok: false; errors: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    return { ok: false, errors: [`JSON tidak valid: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const parsed = DiagramDoc.safeParse(json);
  if (!parsed.success) {
    const errors = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    return { ok: false, errors };
  }
  return { ok: true, doc: parsed.data };
}

/** Bounding box node (world); group dihitung dari children (bbox union);
 *  dipakai auto-fit + cek node di luar kanvas + export bounds. */
export function diagramBounds(doc: DiagramDoc): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of doc.nodes) {
    if (!isPositionedNode(n)) continue;
    const x = n.x ?? 0;
    const y = n.y ?? 0;
    const w = n.w ?? 0;
    const h = n.h ?? 0;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + w);
    y1 = Math.max(y1, y + h);
  }
  if (x0 === Infinity) return { x: 0, y: 0, w: doc.size.w, h: doc.size.h };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

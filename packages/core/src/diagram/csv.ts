// D242: ekstraksi data chart/table diagram → CSV (RFC 4180-lite).
// MURNI data (isomorphic, tanpa DOM) — paritas stat/layout di core;
// dipakai tab Diagram web ("Export CSV"). Jujur: hanya node yang
// MEMBAWA data (chart/table) yang diekspor; node visual murni
// (text/shape) bukan data — bukan bagian ekspor.
import type { DiagramDoc, DiagramNode } from "./model.js";

/** Sel CSV: quote bila ada koma/quote/newline (escape ganda). */
export function csvCell(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

/** Baris CSV dari array sel. */
export function csvRow(cells: readonly (string | number | null)[]): string {
  return cells.map(csvCell).join(",");
}

export interface CsvTable {
  header: readonly (string | number)[];
  rows: readonly (readonly (string | number | null)[])[];
}

const SERIES_KINDS = new Set([
  "bar",
  "line",
  "pie",
  "donut",
  "area",
  "stacked-bar",
  "waterfall",
  "lollipop",
  "funnel",
  "radar",
]);

/** Node → tabel data; null bila node tidak membawa data (bukan
 *  chart/table, atau chartKind tanpa field data yang dikenal). */
export function nodeCsvTable(node: DiagramNode): CsvTable | null {
  if (node.type === "table") {
    return { header: node.columns, rows: node.rows };
  }
  if (node.type !== "chart") return null;
  const k = node.chartKind;

  if (SERIES_KINDS.has(k) && (node.series || node.categories)) {
    const cats = node.categories ?? [];
    const names = (node.series ?? []).map((s, i) => s.name ?? `series ${i + 1}`);
    if (cats.length > 0) {
      return {
        header: ["category", ...names],
        rows: cats.map((c, ci) => [c, ...(node.series ?? []).map((s) => s.values[ci] ?? null)]),
      };
    }
    return {
      header: names,
      rows: transpose((node.series ?? []).map((s) => s.values)),
    };
  }

  if (k === "scatter" && node.points) {
    return {
      header: ["x", "y", "label"],
      rows: node.points.map((p) => [p.x, p.y, p.label ?? null]),
    };
  }
  if (k === "heatmap" && node.matrix) {
    const m = node.matrix;
    return {
      header: ["", ...m.cols],
      rows: m.rows.map((r, ri) => [r, ...(m.values[ri] ?? [])]),
    };
  }
  if (k === "histogram" && node.values) {
    return { header: ["value"], rows: node.values.map((v) => [v]) };
  }
  if (k === "box-plot" && node.boxes) {
    // format panjang: satu baris per nilai mentah (kuartil dibiarkan
    // sebagai derivasi render, bukan data sumber).
    return {
      header: ["category", "value"],
      rows: node.boxes.flatMap((b) => b.values.map((v) => [b.label ?? "", v])),
    };
  }
  if (k === "treemap" && node.items) {
    return { header: ["label", "value"], rows: node.items.map((it) => [it.label, it.value]) };
  }
  if (k === "cohort" && node.cohort) {
    return {
      header: ["cohort", ...node.cohort.periods],
      rows: node.cohort.rows.map((r) => [r.label, ...r.values]),
    };
  }
  if (k === "sankey" && node.sankey) {
    const labels = node.sankey.nodes.map((n) => n.label);
    return {
      header: ["from", "to", "value"],
      rows: node.sankey.links.map((l) => [labels[l.from] ?? l.from, labels[l.to] ?? l.to, l.value]),
    };
  }
  if (k === "network" && node.graph) {
    const labels = node.graph.nodes.map((n) => n.label);
    return {
      header: ["from", "to", "weight"],
      rows: node.graph.edges.map((e) => [labels[e.a] ?? e.a, labels[e.b] ?? e.b, e.weight ?? null]),
    };
  }
  if (k === "geo" && node.geo) {
    return {
      header: ["lat", "lon", "value", "label"],
      rows: node.geo.points.map((p) => [p.lat, p.lon, p.value ?? null, p.label ?? null]),
    };
  }
  if (k === "bullet" && node.bullet) {
    return {
      header: ["value", "target", "max"],
      rows: [[node.bullet.value, node.bullet.target, node.bullet.max ?? null]],
    };
  }
  return null;
}

function transpose(cols: readonly (readonly number[])[]): (number | null)[][] {
  const h = Math.max(0, ...cols.map((c) => c.length));
  const out: (number | null)[][] = [];
  for (let i = 0; i < h; i++) out.push(cols.map((c) => c[i] ?? null));
  return out;
}

export interface DiagramCsvResult {
  csv: string;
  /** jumlah node data yang ikut (≥1). */
  sections: number;
}

/** Doc → satu file CSV. Node data >1 → tiap node satu seksi dipisah
 *  baris kosong + komentar `# node "<title>"` (didokumentasikan; file
 *  tunggal, spreadsheet-friendly utk kasus umum 1 chart). Null bila
 *  tidak ada node data sama sekali. */
export function diagramCsv(doc: DiagramDoc): DiagramCsvResult | null {
  const tables: { title: string; table: CsvTable }[] = [];
  for (const n of doc.nodes) {
    const t = nodeCsvTable(n);
    if (t) tables.push({ title: (n.type === "group" ? undefined : n.title) ?? n.id, table: t });
  }
  if (tables.length === 0) return null;
  const parts: string[] = [];
  for (const { title, table } of tables) {
    const block = [csvRow(table.header), ...table.rows.map(csvRow)].join("\r\n");
    parts.push(tables.length > 1 ? `# node "${title}"\r\n${block}` : block);
  }
  return { csv: parts.join("\r\n\r\n") + "\r\n", sections: tables.length };
}

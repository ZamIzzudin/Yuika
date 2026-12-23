// @yuika/core, D174: validation layer diagram (spec seksi 13) — masalah
// struktural, data, dan visual DIDETEKSI dengan pesan yang bisa
// ditindaklanjuti (bukan error generik). Dijalankan di dua tempat:
// tool diagram_write (persona melihat warning → self-correct loop) dan
// tab Diagram web (bar amber utk user). Murni & isomorphic.
//
// Konvensi: jalankan pada doc SUDAH di-prepare (prepareDiagramDoc —
// posisi final). Pesan ENGLISH (tampil di UI).
import type { DiagramDoc, DiagramNode } from "./model.js";
import { isPositionedNode } from "./model.js";

export interface DiagramIssue {
  code: string;
  severity: "error" | "warn" | "info";
  message: string;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function boxOf(n: DiagramNode): Box | null {
  if (!isPositionedNode(n)) return null;
  if (n.x === undefined || n.y === undefined) return null;
  return { x: n.x, y: n.y, w: n.w ?? 0, h: n.h ?? 0 };
}

function intersects(a: Box, b: Box, slack = 0): boolean {
  return (
    a.x < b.x + b.w - slack &&
    b.x < a.x + a.w - slack &&
    a.y < b.y + b.h - slack &&
    b.y < a.y + a.h - slack
  );
}

/** Estimasi baris teks yang muat di kotak (heuristik: ~7.4px/karakter
 *  pada font 12.5px; core tidak bisa measureText). Dipakai aturan
 *  text-overflow + table-overflow. */
function estLines(text: string, w: number): number {
  const perLine = Math.max(8, Math.floor((w - 28) / 7.4));
  let lines = 0;
  for (const para of text.split(/\r?\n/)) {
    lines += para === "" ? 1 : Math.ceil(para.length / perLine);
  }
  return Math.max(1, lines);
}

/** Validasi kualitas dokumen diagram (posisi final). */
export function diagramLint(doc: DiagramDoc): DiagramIssue[] {
  const issues: DiagramIssue[] = [];
  const boxes = new Map<string, Box>();
  for (const n of doc.nodes) {
    const b = boxOf(n);
    if (b) boxes.set(n.id, b);
  }

  // ── node-overlap: kotak node saling menabrak (spec 13.2) ──────────────
  const entries = [...boxes.entries()];
  let overlapCount = 0;
  for (let i = 0; i < entries.length && overlapCount < 5; i++) {
    for (let j = i + 1; j < entries.length && overlapCount < 5; j++) {
      if (intersects(entries[i]![1], entries[j]![1])) {
        overlapCount++;
        issues.push({
          code: "node-overlap",
          severity: "warn",
          message: `Nodes overlap: ${entries[i]![0]}, ${entries[j]![0]} — add spacing or move them apart`,
        });
      }
    }
  }

  // ── canvas-clip: node keluar kanvas (preview memotong; export auto-expand) ─
  const clipped: string[] = [];
  for (const [id, b] of boxes) {
    if (b.x < 0 || b.y < 0 || b.x + b.w > doc.size.w || b.y + b.h > doc.size.h) clipped.push(id);
  }
  if (clipped.length > 0) {
    issues.push({
      code: "canvas-clip",
      severity: "warn",
      message: `${clipped.length} node${clipped.length > 1 ? "s" : ""} outside the canvas: ${clipped.slice(0, 4).join(", ")} — export auto-expands, but increase size.w/h for a clean preview`,
    });
  }

  // ── title-overlap: node menabrak band judul/subtitle (v2) ───────────
  // Judul sendiri muat di gutter 40px; hanya subtitle yang butuh band.
  if (doc.version >= 2 && doc.subtitle) {
    const bandH = 60;
    const band: Box = { x: 0, y: 0, w: doc.size.w, h: bandH };
    const hits: string[] = [];
    for (const [id, b] of boxes) if (intersects(band, b, 2)) hits.push(id);
    if (hits.length > 0) {
      issues.push({
        code: "title-overlap",
        severity: "warn",
        message: `Node${hits.length > 1 ? "s" : ""} overlap the title area: ${hits.slice(0, 4).join(", ")} — keep content below y=${bandH}`,
      });
    }
  }

  // ── edge-label-overlap: pill label edge menutup node ──────────────────
  if (doc.edges.some((e) => e.label || e.rel)) {
    const nodes = new Map(doc.nodes.map((n) => [n.id, n] as const));
    let labelHits = 0;
    for (const e of doc.edges) {
      if (labelHits >= 4) break;
      const text = e.label ?? e.rel;
      if (!text) continue;
      const a = nodes.get(e.from);
      const b = nodes.get(e.to);
      if (!a || !b) continue;
      const ab = boxOf(a);
      const bb = boxOf(b);
      if (!ab || !bb) continue;
      const mx = (ab.x + ab.w / 2 + bb.x + bb.w / 2) / 2;
      const my = (ab.y + ab.h / 2 + bb.y + bb.h / 2) / 2;
      const pill: Box = { x: mx - 60, y: my - 10, w: 120, h: 20 };
      for (const [id, nb] of boxes) {
        if (id === e.from || id === e.to) continue;
        if (intersects(pill, nb)) {
          labelHits++;
          issues.push({
            code: "edge-label-overlap",
            severity: "warn",
            message: `Edge label "${text.slice(0, 24)}" overlaps node ${id} — shorten it or move the edge`,
          });
          break;
        }
      }
    }
  }

  // ── orphan-node: ada edge tapi node tanpa koneksi ─────────────────────
  if (doc.edges.length > 0) {
    const connected = new Set<string>();
    for (const e of doc.edges) {
      connected.add(e.from);
      connected.add(e.to);
    }
    const orphans = doc.nodes.filter((n) => isPositionedNode(n) && !connected.has(n.id)).map((n) => n.id);
    if (orphans.length > 0) {
      issues.push({
        code: "orphan-node",
        severity: "info",
        message: `${orphans.length} node${orphans.length > 1 ? "s" : ""} not connected: ${orphans.slice(0, 4).join(", ")} — connect them or drop the edges elsewhere`,
      });
    }
  }

  // ── layout-cycle: siklus menghalangi layering flow/tree ───────────────
  const algo = doc.layout?.algorithm;
  if (algo && (algo.startsWith("flow") || algo.startsWith("tree"))) {
    const ids = doc.nodes.filter(isPositionedNode).map((n) => n.id);
    const idSet = new Set(ids);
    const adj = new Map<string, string[]>();
    for (const e of doc.edges) {
      if (e.from === e.to || !idSet.has(e.from) || !idSet.has(e.to)) continue;
      adj.set(e.from, [...(adj.get(e.from) ?? []), e.to]);
    }
    const state = new Map<string, "visiting" | "done">();
    const cyc: string[] = [];
    const visit = (id: string): boolean => {
      const st = state.get(id);
      if (st === "visiting") {
        cyc.push(id);
        return true;
      }
      if (st === "done") return false;
      state.set(id, "visiting");
      for (const c of adj.get(id) ?? []) {
        if (visit(c)) {
          state.set(id, "done");
          return true;
        }
      }
      state.set(id, "done");
      return false;
    };
    for (const id of ids) {
      if (visit(id)) break;
    }
    if (cyc.length > 0) {
      issues.push({
        code: "layout-cycle",
        severity: "warn",
        message: `Circular dependency: ${cyc.slice(0, 3).join(" -> ")} — layering cannot place it cleanly`,
      });
    }
  }

  // ── duplicate-edge ────────────────────────────────────────────────────
  const seenPair = new Map<string, number>();
  for (const e of doc.edges) {
    const k = `${e.from}->${e.to}`;
    seenPair.set(k, (seenPair.get(k) ?? 0) + 1);
  }
  for (const [k, count] of seenPair) {
    if (count > 1) {
      issues.push({
        code: "duplicate-edge",
        severity: "info",
        message: `Duplicate edge ${k} (${count}x) — merge or differentiate them`,
      });
    }
  }

  // ── chart-specific (spec 13.3 data validation) ────────────────────────
  const multiSeriesCharts = doc.nodes.filter(
    (n) => n.type === "chart" && (n.series?.length ?? 0) >= 2,
  );
  for (const n of doc.nodes) {
    if (n.type !== "chart") continue;
    const vals = n.series?.[0]?.values.length ?? 0;
    if ((n.chartKind === "pie" || n.chartKind === "donut") && vals > 8) {
      issues.push({
        code: "pie-slices",
        severity: "info",
        message: `${n.chartKind} has ${vals} slices — hard to read; group small slices or switch to bar`,
      });
    }
  }
  if (multiSeriesCharts.length > 0 && !doc.legend) {
    issues.push({
      code: "legend-missing",
      severity: "info",
      message: `${multiSeriesCharts.length} chart${multiSeriesCharts.length > 1 ? "s" : ""} use multiple series without a document legend — add doc.legend to explain the colors`,
    });
  }

  // D228: readability kind baru.
  for (const n of doc.nodes) {
    if (n.type !== "chart") continue;
    if (n.chartKind === "histogram" && (n.values?.length ?? 0) < 8) {
      issues.push({
        code: "histogram-thin",
        severity: "info",
        message: `${n.id}: histogram with ${n.values?.length ?? 0} samples — bar/lollipop reads better for few data points`,
      });
    }
    if (n.chartKind === "treemap" && (n.items?.length ?? 0) > 24) {
      issues.push({
        code: "treemap-dense",
        severity: "warn",
        message: `${n.id}: treemap with ${n.items?.length ?? 0} items — labels stop fitting; group small items or switch to bar`,
      });
    }
    if (n.chartKind === "network" && (n.graph?.nodes.length ?? 0) > 30) {
      issues.push({
        code: "network-dense",
        severity: "warn",
        message: `${n.id}: network with ${n.graph?.nodes.length ?? 0} nodes — hard to read; cluster or split into two charts`,
      });
    }
    if (n.chartKind === "sankey" && (n.sankey?.links.length ?? 0) > 40) {
      issues.push({
        code: "sankey-dense",
        severity: "warn",
        message: `${n.id}: sankey with ${n.sankey?.links.length ?? 0} links — ribbons overlap; aggregate minor flows`,
      });
    }
  }

  // D231: readability geo symbol map.
  for (const n of doc.nodes) {
    if (n.type !== "chart" || n.chartKind !== "geo") continue;
    const pts = n.geo?.points ?? [];
    if (pts.length > 24) {
      issues.push({
        code: "geo-dense",
        severity: "warn",
        message: `${n.id}: geo map with ${pts.length} markers — labels collide; keep top regions or split by zoom`,
      });
    }
    const withVal = pts.filter((p) => typeof p.value === "number").length;
    if (withVal > 0 && withVal < pts.length) {
      issues.push({
        code: "geo-mixed-values",
        severity: "info",
        message: `${n.id}: geo map mixes markers with and without values — give every point a value (or none) so radii stay comparable`,
      });
    }
  }

  // ── text-overflow: estimasi baris melebihi tinggi kotak ───────────────
  for (const n of doc.nodes) {
    if (!isPositionedNode(n)) continue;
    const b = boxOf(n);
    if (!b) continue;
    if (n.type === "text") {
      const est = estLines(n.text, b.w) * 17 + (n.title ? 34 : 0) + 28;
      if (est > b.h + 12) {
        issues.push({
          code: "text-overflow",
          severity: "info",
          message: `Text in "${n.id}" may not fit (est. ${Math.ceil(estLines(n.text, b.w))} lines) — increase h or shorten`,
        });
      }
    }
    if (n.type === "table") {
      const cw = (b.w - 28) / n.columns.length;
      const tight = n.rows.some((r) => r.some((cell) => cell.length > Math.floor((cw - 12) / 7.4)));
      if (tight) {
        issues.push({
          code: "table-overflow",
          severity: "info",
          message: `Table "${n.id}" cells may truncate — increase w or shorten cell text`,
        });
      }
    }
  }

  return issues;
}

/** Ringkas utk hasil tool: hanya error+warn (persona action loop). */
export function diagramLintToolReport(issues: DiagramIssue[], max = 6): string[] {
  return issues
    .filter((i) => i.severity !== "info")
    .slice(0, max)
    .map((i) => i.message);
}

// @yuika/core, D174: layout engine diagram — pisahkan data dari rendering
// (spec 2.2): persona menulis konten, platform yang menempatkan. Algoritma:
// flow-lr/flow-td (layered DAG: layer = jalur-terpanjang dari source),
// tree-td/tree-lr (hierarki: subtree stacking + parent dipusatkan di atas
// anak), grid (kartu berurutan). Semua berbasis UKURAN AKTUAL node (spec
// 5.1) sehingga bebas tabrakan by construction. Plus applyNodeDefaults
// (auto-size per tipe) + prepareDiagramDoc (pipeline: defaults → layout →
// size). Murni & isomorphic (tanpa node:*), unit-testable di core.
import type { DiagramDoc, DiagramNode, PositionedNode } from "./model.js";
import { isPositionedNode } from "./model.js";

/** Margin kanvas di sekeliling konten (gutter). */
export const LAYOUT_MARGIN = 40;

/** Default ukuran per tipe node (D174 auto-size dasar; renderer tetap
 *  wrap teks di dalam kotak). Table tinggi mengikuti jumlah baris. */
function nodeSizeDefaults(n: DiagramNode): { w: number; h: number } {
  switch (n.type) {
    case "text":
      return { w: 320, h: 140 };
    case "shape":
      return n.shapeKind === "diamond" ? { w: 180, h: 110 } : { w: 160, h: 90 };
    case "table":
      return { w: 420, h: 58 + 26 * Math.max(1, n.rows.length) };
    case "chart": {
      // D228: kind alur/tabel butuh kanvas lebih lega.
      const k = n.chartKind;
      if (k === "sankey") return { w: 520, h: 340 };
      if (k === "network") return { w: 460, h: 320 };
      if (k === "treemap") return { w: 440, h: 300 };
      if (k === "cohort") return { w: 480, h: 300 };
      if (k === "box-plot") return { w: 460, h: 280 };
      if (k === "radar") return { w: 400, h: 320 };
      if (k === "histogram") return { w: 400, h: 260 };
      if (k === "geo") return { w: 480, h: 300 };
      return { w: 380, h: 260 };
    }
    case "image":
      return { w: 320, h: 220 };
    case "metric":
      // D176: stack vertikal label→value→delta butuh tinggi lebih.
      return { w: 240, h: 132 };
    case "code":
      return { w: 380, h: 200 };
    case "timeline":
      return { w: 640, h: 320 };
    case "group":
      return { w: 0, h: 0 };
  }
}

/** Isi w/h yang absen dengan default per tipe (posisi TIDAK diisi di sini). */
export function applyNodeDefaults(doc: DiagramDoc): DiagramDoc {
  const nodes = doc.nodes.map((n) => {
    if (!isPositionedNode(n)) return n;
    const d = nodeSizeDefaults(n);
    const w = n.w ?? d.w;
    const h = n.h ?? d.h;
    return n.w === w && n.h === h ? n : { ...n, w, h };
  });
  return nodes === doc.nodes ? doc : { ...doc, nodes };
}

interface Pos {
  x: number;
  y: number;
  w: number;
  h: number;
}

function positionsOf(doc: DiagramDoc): Map<string, Pos> {
  const m = new Map<string, Pos>();
  for (const n of doc.nodes) {
    if (!isPositionedNode(n)) continue;
    m.set(n.id, { x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? 0, h: n.h ?? 0 });
  }
  return m;
}

/** In-degree per node berdasarkan edges. */
function inDegree(doc: DiagramDoc): Map<string, number> {
  const m = new Map<string, number>();
  for (const n of doc.nodes) if (isPositionedNode(n)) m.set(n.id, 0);
  for (const e of doc.edges) {
    if (e.from === e.to) continue;
    const cur = m.get(e.to);
    if (cur !== undefined) m.set(e.to, cur + 1);
  }
  return m;
}

/** Layer = longest-path dari source (DAG layering klasik); cycle-safe:
 *  node dalam siklus mendapat layer berbasis kunjungan (di-poll lint
 *  terpisah sebagai layout-cycle). Orphan (tanpa edge) = layer 0. */
function assignLayers(doc: DiagramDoc, positioned: PositionedNode[]): Map<string, number> {
  const layer = new Map<string, number>();
  const preds = new Map<string, string[]>();
  for (const e of doc.edges) {
    if (e.from === e.to) continue;
    const arr = preds.get(e.to) ?? [];
    arr.push(e.from);
    preds.set(e.to, arr);
  }
  const memo = new Map<string, number>();
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    const hit = memo.get(id);
    if (hit !== undefined) return hit;
    if (visiting.has(id)) return 0; // cycle: potong di sini
    visiting.add(id);
    let d = 0;
    for (const p of preds.get(id) ?? []) d = Math.max(d, depth(p) + 1);
    visiting.delete(id);
    memo.set(id, d);
    return d;
  };
  for (const n of positioned) layer.set(n.id, depth(n.id));
  return layer;
}

/** flow-lr/flow-td: kolom/baris per layer; dalam layer urut sesuai doc
 *  (stabil), ditata menyamping dengan spacing. */
function layoutFlow(doc: DiagramDoc, horizontal: boolean, spacing: number): Map<string, Pos> {
  const positioned = doc.nodes.filter(isPositionedNode);
  const layer = assignLayers(doc, positioned);
  const byLayer = new Map<number, PositionedNode[]>();
  for (const n of positioned) {
    const l = layer.get(n.id) ?? 0;
    const arr = byLayer.get(l) ?? [];
    arr.push(n);
    byLayer.set(l, arr);
  }
  const out = new Map<string, Pos>();
  let cross = LAYOUT_MARGIN; // offset sepanjang arah alur
  const layers = [...byLayer.keys()].sort((a, b) => a - b);
  for (const l of layers) {
    const ns = byLayer.get(l)!;
    let stack = 0;
    for (const n of ns) {
      const w = n.w ?? 0;
      const h = n.h ?? 0;
      if (horizontal) {
        out.set(n.id, { x: cross, y: LAYOUT_MARGIN + stack, w, h });
        stack += h + spacing;
      } else {
        out.set(n.id, { x: LAYOUT_MARGIN + stack, y: cross, w, h });
        stack += w + spacing;
      }
    }
    cross += Math.max(...ns.map((n) => (horizontal ? n.w ?? 0 : n.h ?? 0))) + spacing;
  }
  return out;
}

/** tree-td/tree-lr: akar = in-degree 0 (fallback node pertama); anak
 *  ditumpuk (stacking), parent dipusatkan di tengah rentang anaknya;
 *  node multi-parent ditempatkan di depth minimum. */
function layoutTree(doc: DiagramDoc, horizontal: boolean, spacing: number): Map<string, Pos> {
  const positioned = doc.nodes.filter(isPositionedNode);
  const children = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  for (const n of positioned) {
    indeg.set(n.id, 0);
    children.set(n.id, []);
  }
  for (const e of doc.edges) {
    if (e.from === e.to) continue;
    if (!indeg.has(e.from) || !indeg.has(e.to)) continue;
    children.get(e.from)!.push(e.to);
    indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  }
  const roots = positioned.filter((n) => (indeg.get(n.id) ?? 0) === 0).map((n) => n.id);
  if (roots.length === 0 && positioned.length > 0) roots.push(positioned[0]!.id);
  // BFS depth minimum (multi-parent aman).
  const depth = new Map<string, number>();
  const queue: Array<[string, number]> = roots.map((r) => [r, 0]);
  while (queue.length > 0) {
    const [id, d] = queue.shift()!;
    const cur = depth.get(id);
    if (cur !== undefined && cur <= d) continue;
    depth.set(id, d);
    for (const c of children.get(id) ?? []) queue.push([c, d + 1]);
  }
  for (const n of positioned) if (!depth.has(n.id)) depth.set(n.id, 0);
  // tata: depth-major axis, leaf stacking pada minor axis. Offset tiap
  // depth di-PRECOMPUTE dari ukuran maksimum depth sebelumnya (stabil,
  // tidak bergantung urutan kunjungan).
  const axisByDepth = new Map<number, number>();
  const depthNodes = new Map<number, PositionedNode[]>();
  for (const n of positioned) {
    const d = depth.get(n.id) ?? 0;
    depthNodes.set(d, [...(depthNodes.get(d) ?? []), n]);
  }
  let axis = LAYOUT_MARGIN;
  for (const d of [...depthNodes.keys()].sort((a, b) => a - b)) {
    axisByDepth.set(d, axis);
    const maxExtent = Math.max(
      ...depthNodes.get(d)!.map((n) => (horizontal ? n.w ?? 0 : n.h ?? 0)),
    );
    axis += maxExtent + spacing;
  }
  const out = new Map<string, Pos>();
  const nodeById = new Map(positioned.map((n) => [n.id, n] as const));
  const place = (id: string, minorStart: number): number => {
    const n = nodeById.get(id)!;
    const w = n.w ?? 0;
    const h = n.h ?? 0;
    const d = depth.get(id) ?? 0;
    const axisPos = axisByDepth.get(d) ?? LAYOUT_MARGIN;
    const kids = (children.get(id) ?? []).filter((c) => (depth.get(c) ?? 0) === d + 1);
    let extent: number;
    if (kids.length === 0) {
      if (horizontal) out.set(id, { x: axisPos, y: minorStart, w, h });
      else out.set(id, { x: minorStart, y: axisPos, w, h });
      extent = (horizontal ? h : w) + spacing;
    } else {
      let acc = minorStart;
      for (const kid of kids) acc = place(kid, acc);
      // pusatkan parent di tengah rentang anak.
      const mid = (minorStart + (acc - spacing)) / 2;
      const selfSize = horizontal ? h : w;
      if (horizontal) out.set(id, { x: axisPos, y: mid - selfSize / 2, w, h });
      else out.set(id, { x: mid - selfSize / 2, y: axisPos, w, h });
      extent = acc - minorStart;
    }
    return minorStart + extent;
  };
  let cursor = LAYOUT_MARGIN;
  for (const r of roots) {
    cursor = place(r, cursor);
  }
  // node yang tidak tersentuh tree (siklus murni) → susun di bawah.
  let extra = LAYOUT_MARGIN;
  for (const n of positioned) {
    if (out.has(n.id)) continue;
    const w = n.w ?? 0;
    const h = n.h ?? 0;
    if (horizontal) out.set(n.id, { x: LAYOUT_MARGIN, y: cursor + extra, w, h });
    else out.set(n.id, { x: LAYOUT_MARGIN, y: cursor + extra, w, h });
    extra += (horizontal ? h : w) + spacing;
  }
  return out;
}

/** grid: kartu berurutan doc-order, kolom = ceil(sqrt(n)), lebar kolom
 *  = max w + spacing (baris tinggi per baris). */
function layoutGrid(doc: DiagramDoc, spacing: number): Map<string, Pos> {
  const positioned = doc.nodes.filter(isPositionedNode);
  const cols = Math.max(1, Math.ceil(Math.sqrt(positioned.length)));
  const colW: number[] = new Array(cols).fill(0);
  positioned.forEach((n, i) => {
    colW[i % cols] = Math.max(colW[i % cols]!, n.w ?? 0);
  });
  const out = new Map<string, Pos>();
  let y = LAYOUT_MARGIN;
  for (let r = 0; r * cols < positioned.length; r++) {
    const row = positioned.slice(r * cols, (r + 1) * cols);
    const rowH = Math.max(...row.map((n) => n.h ?? 0));
    let x = LAYOUT_MARGIN;
    row.forEach((n, i) => {
      out.set(n.id, { x, y, w: n.w ?? 0, h: n.h ?? 0 });
      x += colW[(r * cols + i) % cols]! + spacing;
    });
    y += rowH + spacing;
  }
  return out;
}

/** Posisi final node (auto-layout) + size kanvas = bbox + margin.
 *  w/h node yang absen di-default per tipe dulu (self-contained). */
export function computeAutoLayout(doc: DiagramDoc): { nodes: Map<string, Pos>; size: { w: number; h: number } } {
  const base = applyNodeDefaults(doc);
  const algo = base.layout?.algorithm ?? "manual";
  const spacing = base.layout?.spacing ?? 60;
  let nodes: Map<string, Pos>;
  if (algo === "flow-lr") nodes = layoutFlow(base, true, spacing);
  else if (algo === "flow-td") nodes = layoutFlow(base, false, spacing);
  else if (algo === "tree-lr") nodes = layoutTree(base, true, spacing);
  else if (algo === "tree-td") nodes = layoutTree(base, false, spacing);
  else if (algo === "grid") nodes = layoutGrid(base, spacing);
  else {
    nodes = positionsOf(base);
  }
  // normalisasi: geser bbox ke origin + margin, hitung size.
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of nodes.values()) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x + p.w);
    y1 = Math.max(y1, p.y + p.h);
  }
  if (x0 === Infinity) {
    return { nodes, size: { w: base.size.w, h: base.size.h } };
  }
  const dx = LAYOUT_MARGIN - x0;
  const dy = LAYOUT_MARGIN - y0;
  const shifted = new Map<string, Pos>();
  for (const [id, p] of nodes) shifted.set(id, { ...p, x: p.x + dx, y: p.y + dy });
  return {
    nodes: shifted,
    size: { w: x1 - x0 + LAYOUT_MARGIN * 2, h: y1 - y0 + LAYOUT_MARGIN * 2 },
  };
}

/** Pipeline pra-render (isomorphic; dipakai web renderer + tool lint):
 *  1. defaults w/h; 2. auto-layout bila doc.layout.algorithm != manual
 *  (x/y node diabaikan/diisi); 3. size = max(eksplisit, bbox+margin)
 *  + band judul/legend bila v2. Hasil = doc baru (immutable). */
export function prepareDiagramDoc(doc: DiagramDoc): DiagramDoc {
  let out = applyNodeDefaults(doc);
  const algo = out.layout?.algorithm;
  if (algo && algo !== "manual") {
    const { nodes, size } = computeAutoLayout(out);
    out = {
      ...out,
      nodes: out.nodes.map((n) => {
        if (!isPositionedNode(n)) return n;
        const p = nodes.get(n.id);
        return p ? { ...n, x: p.x, y: p.y, w: p.w, h: p.h } : n;
      }),
      size,
    };
  }
  // band dokumen (v2): subtitle butuh ruang ekstra di atas (judul sendiri
  // muat di gutter 40px); footer+legend di bawah.
  const topPad = out.version >= 2 && out.subtitle ? 24 : 0;
  let bottomPad = 0;
  if (out.version >= 2) {
    bottomPad += out.footer ? 26 : 0;
    if (out.legend) {
      const placement = out.legend.placement ?? "bottom";
      const rows = placement === "bottom" || placement === "top" ? Math.ceil(out.legend.items.length / 4) : 1;
      bottomPad += placement === "bottom" ? 18 + rows * 24 : 0;
    }
  }
  // geser semua node bila perlu ruang band (hanya v2; v1 = legacy pas).
  if (topPad > 0 || bottomPad > 0) {
    let needsShift = false;
    for (const n of out.nodes) {
      if (!isPositionedNode(n)) continue;
      if (topPad > 0 && (n.y ?? 0) < LAYOUT_MARGIN + topPad) needsShift = true;
    }
    if (needsShift) {
      out = {
        ...out,
        nodes: out.nodes.map((n) => (isPositionedNode(n) ? { ...n, y: (n.y ?? 0) + topPad } : n)),
      };
    }
    out = { ...out, size: { w: out.size.w, h: out.size.h + bottomPad } };
  }
  return out;
}

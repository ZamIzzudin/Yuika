// D243: view filter diagram — READ-ONLY view transform (drill-down /
// legend filtering / collapse group) yang TIDAK pernah menyentuh file:
// persona tetap sumber kebenaran; export (PNG/CSV/print) merender doc
// pristine (paritas prinsip D229: overlay seleksi tidak bocor ke file).
// Pure + isomorphic: dipakai tab Diagram web sebelum prepare/render.
import type { DiagramDoc, DiagramNode } from "./model.js";

export interface DiagramViewFilter {
  /** nama series chart yang disembunyikan (toggle legend per chart). */
  hiddenSeries: readonly string[];
  /** id node group yang di-collapse — anak-anaknya tidak dirender. */
  collapsedGroups: readonly string[];
}

export function isViewPristine(f: DiagramViewFilter): boolean {
  return f.hiddenSeries.length === 0 && f.collapsedGroups.length === 0;
}

/** Terapkan view filter → salinan doc utk RENDER saja.
 *  - group collapse: anak group (children id) dibuang + edge yang
 *    menyentuh node terbuang; group itu sendiri tetap terlihat.
 *  - series hidden: series bernama tsb dibuang dari chart; chart tanpa
 *    series tersisa tetap dirender sebagai frame kosong (renderer
 *    menjaga `series ?? []`) — jujur: "data disembunyikan", bukan
 *    node lenyap.
 *  Pristine → identitas (tanpa salinan). */
export function filterDiagramDoc(doc: DiagramDoc, f: DiagramViewFilter): DiagramDoc {
  if (isViewPristine(f)) return doc;

  const collapsed = new Set(f.collapsedGroups);
  const hiddenSeries = new Set(f.hiddenSeries);

  // node terbuang = anak dari group yang di-collapse.
  const dropped = new Set<string>();
  for (const n of doc.nodes) {
    if (n.type === "group" && collapsed.has(n.id)) {
      for (const c of n.children) dropped.add(c);
    }
  }

  const nodes: DiagramNode[] = [];
  for (const n of doc.nodes) {
    if (dropped.has(n.id)) continue;
    if (n.type === "chart" && n.series) {
      const series = n.series.filter((s) => !(s.name && hiddenSeries.has(s.name)));
      if (series.length !== n.series.length) {
        nodes.push({ ...n, series: series.length > 0 ? series : undefined });
        continue;
      }
    }
    nodes.push(n);
  }

  const edges = doc.edges.filter((e) => !dropped.has(e.from) && !dropped.has(e.to));

  return edges.length === doc.edges.length && nodes.length === doc.nodes.length
    ? { ...doc, nodes, edges: doc.edges }
    : { ...doc, nodes, edges };
}

/** Kandidat legend utk UI: daftar (nodeId, seriesName) dari semua chart
 *  multi/bernama series — sumber chip toggle di sheet data. */
export function chartLegendItems(doc: DiagramDoc): { nodeId: string; nodeTitle: string; series: string[] }[] {
  const out: { nodeId: string; nodeTitle: string; series: string[] }[] = [];
  for (const n of doc.nodes) {
    if (n.type !== "chart") continue;
    const names = (n.series ?? [])
      .map((s, i) => s.name ?? (n.series && n.series.length > 1 ? `series ${i + 1}` : null))
      .filter((x): x is string => x != null);
    if (names.length > 0) out.push({ nodeId: n.id, nodeTitle: n.title ?? n.id, series: names });
  }
  return out;
}

/** Daftar group (id, label, jumlah anak) — sumber tombol collapse. */
export function groupNodes(doc: DiagramDoc): { id: string; label: string; children: number }[] {
  return doc.nodes
    .filter((n): n is Extract<DiagramNode, { type: "group" }> => n.type === "group")
    .map((g) => ({ id: g.id, label: g.label ?? g.id, children: g.children.length }));
}

"use client";
// D229: attach node .diagram.json sebagai context chat (paritas konsep
// D93 design-component attach + D180 sculpt part attach). Node terpilih
// di viewer Diagram (click / Shift+click / Shift+drag marquee) di-attach
// ke composer chat sebagai chip; saat dikirim, blok JSON node VERBATIM
// ditanam ke pesan user (transparan, ter-persist di riwayat). Persona
// membaca definisi node langsung + bisa iterasi file via diagram_write
// (satu write utuh per revisi).

import type { DiagramDoc, DiagramNode } from "@yuika/core/diagram";

/** Maks file diagram berbeda per pesan (design ref = 3, sculpt = 2). */
export const MAX_DIAGRAM_REFS = 2;

/** Maks node per attach (JSON node bisa panjang; persona bisa baca file utuh). */
export const MAX_DIAGRAM_NODES_PER_REF = 12;

export interface DiagramRefPayload {
  /** path relatif project, mis. "reports/funnel.diagram.json". */
  relPath: string;
  /** nama file pendek utk label chip. */
  fileName: string;
  /** judul dokumen diagram. */
  title: string;
  /** jumlah node total dokumen (label "N of M"). */
  totalNodes: number;
  /** node terpilih (urut sesuai dokumen). */
  nodeIds: string[];
  /** ringkasan per node: "id (type [title])" utk label. */
  nodeSummaries: string[];
  /** JSON node verbatim per node terpilih (sejajar nodeIds). */
  nodeSources: string[];
}

function nodeSummary(n: DiagramNode): string {
  const label = "title" in n && n.title ? n.title : "label" in n && n.label ? n.label : "";
  const t = n.type === "chart" ? `chart ${n.chartKind}` : n.type;
  return `${n.id} (${t}${label ? ` "${label}"` : ""})`;
}

/** Payload dari node terpilih (kap; sisa via file). */
export function makeDiagramRefs(relPath: string, doc: DiagramDoc, selectedIds: string[]): DiagramRefPayload[] {
  if (selectedIds.length === 0) return [];
  const idSet = new Set(selectedIds);
  const picked = doc.nodes.filter((n) => idSet.has(n.id)).slice(0, MAX_DIAGRAM_NODES_PER_REF);
  if (picked.length === 0) return [];
  return [
    {
      relPath,
      fileName: relPath.split("/").pop() ?? relPath,
      title: doc.title,
      totalNodes: doc.nodes.length,
      nodeIds: picked.map((n) => n.id),
      nodeSummaries: picked.map(nodeSummary),
      nodeSources: picked.map((n) => JSON.stringify(n, null, 2)),
    },
  ];
}

/** Label chip composer (ringkas; ringkasan node dipangkas bila banyak). */
export function diagramRefLabel(r: DiagramRefPayload): string {
  const shown = r.nodeSummaries.slice(0, 2).join(", ");
  const more = r.nodeSummaries.length > 2 ? ` +${r.nodeSummaries.length - 2}` : "";
  const t = r.title ? ` "${r.title}"` : "";
  return `${r.fileName}${t} / ${shown}${more}`;
}

/** Marker blok attachment (di-persist di riwayat; di-parse balik bubble). */
export const DIAGRAM_ATTACH_MARKER = "[diagram nodes attached]";

/** Teks yang ditanam ke pesan user (dibaca persona). */
export function buildDiagramAttachmentText(refs: DiagramRefPayload[]): string {
  const lines = refs.map(
    (r) =>
      `- ${r.relPath}${r.title ? ` "${r.title}"` : ""} / nodes: ${r.nodeSummaries.join(", ")} (${r.nodeIds.length} of ${r.totalNodes})`,
  );
  return [
    DIAGRAM_ATTACH_MARKER,
    ...lines,
    "",
    "```json",
    refs.map((r) => r.nodeSources.join("\n\n")).join("\n\n"),
    "```",
    "(full document: read_file the diagram path; revise with diagram_write, one full write per revision)",
  ].join("\n");
}

export interface ParsedDiagramAttachment {
  /** teks pesan tanpa blok attachment. */
  text: string;
  /** label chip per file. */
  labels: string[];
  /** JSON node utk tampilan collapsed. */
  source: string;
}

/** Parse balik blok attachment dari konten riwayat (utk render chip). */
export function parseDiagramAttachment(content: string): ParsedDiagramAttachment | null {
  const at = content.indexOf(DIAGRAM_ATTACH_MARKER);
  if (at < 0) return null;
  const before = content.slice(0, at).replace(/\s+$/, "");
  const rest = content.slice(at + DIAGRAM_ATTACH_MARKER.length);
  const fence = rest.indexOf("```json");
  const head = fence >= 0 ? rest.slice(0, fence) : rest;
  const labels = head
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("- "))
    .map((l) => l.slice(2));
  let source = "";
  let tail = "";
  if (fence >= 0) {
    const after = rest.slice(fence + "```json".length);
    const end = after.indexOf("```");
    if (end >= 0) {
      source = after.slice(0, end).trim();
      tail = after.slice(end + 3).trim();
    } else source = after.trim();
  }
  const hint = "(full document: read_file the diagram path; revise with diagram_write, one full write per revision)";
  const text = [before, tail].filter((t) => t && t !== hint).join("\n").trim();
  if (labels.length === 0 && !source) return null;
  return { text, labels, source };
}

"use client";
// D180: attach part .sculpt sebagai context chat (paritas konsep D93
// design-component attach). Part terpilih di viewer 3D (click / Ctrl+click /
// Shift+drag marquee) di-attach ke composer chat sebagai chip; saat dikirim,
// blok source VERBATIM part ditanam ke pesan user (transparan, ter-persist
// di riwayat — pola lampiran dokumen D88 / design D93). Persona (Angelo)
// membaca definisi part langsung + bisa iterasi file via tools asset3d_*.
// Kernel = sumber kebenaran: blok source diambil dari file .sculpt yang
// sama dengan yang dievaluasi viewer (invariant preview = attach = export).

/** Maks file .sculpt berbeda per pesan (design ref = 3 komponen). */
export const MAX_SCULPT_REFS = 2;

/** Maks part per attach (blok source pendek; persona bisa baca file utuh). */
export const MAX_SCULPT_PARTS_PER_REF = 8;

export interface SculptRefPayload {
  /** path relatif project, mis. "assets/courier-bot.sculpt". */
  relPath: string;
  /** nama file pendek utk label chip. */
  fileName: string;
  /** judul scene (bisa kosong). */
  title: string;
  /** jumlah part total file (label "N of M"). */
  totalParts: number;
  /** part terpilih (urut sesuai pilihan user). */
  partNames: string[];
  /** blok source .sculpt verbatim per part (sejajar partNames). */
  blocks: string[];
}

/**
 * Ekstrak blok source per part: blok mulai dari baris "part <name> =" dan
 * berlanjut sampai direktif top-level berikutnya (part / scene / render)
 * atau akhir file. Baris lanjutan (mat, parent, pivot) ikut bloknya.
 */
export function extractPartBlocks(source: string): Map<string, string> {
  const lines = source.split(/\r?\n/);
  const map = new Map<string, string>();
  let cur: { name: string; start: number } | null = null;
  const flush = (end: number): void => {
    if (cur) map.set(cur.name, lines.slice(cur.start, end).join("\n").trimEnd());
  };
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i] ?? "";
    const m = /^part\s+([A-Za-z_][\w-]*)\s*=/.exec(ln);
    if (m) {
      flush(i);
      cur = { name: m[1] ?? "", start: i };
    } else if (/^(?:scene|render)\b/.test(ln)) {
      flush(i);
      cur = null;
    }
  }
  flush(lines.length);
  return map;
}

/** Bangun payload dari part terpilih (kap per ref; sisa via file). */
export function makeSculptRefs(
  relPath: string,
  source: string,
  title: string,
  totalParts: number,
  partNames: string[],
): SculptRefPayload[] {
  if (partNames.length === 0) return [];
  const blocks = extractPartBlocks(source);
  const names = partNames.slice(0, MAX_SCULPT_PARTS_PER_REF);
  return [
    {
      relPath,
      fileName: relPath.split("/").pop() ?? relPath,
      title,
      totalParts,
      partNames: names,
      blocks: names.map((n) => blocks.get(n) ?? `part ${n} = (source not found; read via asset3d_inspect)`),
    },
  ];
}

/** Label chip composer (ringkas; nama part dipangkas bila banyak). */
export function sculptRefLabel(r: SculptRefPayload): string {
  const shown = r.partNames.slice(0, 3).join(", ");
  const more = r.partNames.length > 3 ? ` +${r.partNames.length - 3}` : "";
  const t = r.title ? ` "${r.title}"` : "";
  return `${r.fileName}${t} / parts: ${shown}${more}`;
}

/** Marker blok attachment (di-persist di riwayat; di-parse balik bubble). */
export const SCULPT_ATTACH_MARKER = "[sculpt parts attached]";

/** Teks yang ditanam ke pesan user (dibaca persona). */
export function buildSculptAttachmentText(refs: SculptRefPayload[]): string {
  const lines = refs.map(
    (r) =>
      `- ${r.relPath}${r.title ? ` "${r.title}"` : ""} / parts: ${r.partNames.join(", ")} (${r.partNames.length} of ${r.totalParts})`,
  );
  return [
    SCULPT_ATTACH_MARKER,
    ...lines,
    "",
    "```sculpt",
    refs.map((r) => r.blocks.join("\n\n")).join("\n\n"),
    "```",
    "(live data: asset3d_inspect; iterate via chat and write the updated file with asset3d_eval)",
  ].join("\n");
}

export interface ParsedSculptAttachment {
  /** teks pesan tanpa blok attachment. */
  text: string;
  /** label chip per file. */
  labels: string[];
  /** source part utk tampilan collapsed. */
  source: string;
}

// ---- D201: attach VIEW (image) dari viewer ke chat ----

/** Jenis view yang di-capture user dari tab Sculpt (read-only). */
export type SculptViewKind = "model" | "rig" | "uv";

/** Satu view ter-attach: PNG hasil capture di-upload ke uploads/ sesi. */
export interface SculptViewAttach {
  kind: SculptViewKind;
  fileName: string;
  /** path relatif sesi, mis. "uploads/posebot-view-rig.png". */
  uploadPath: string;
}

/** Label chip composer utk view ter-attach. */
export function sculptViewLabel(v: SculptViewAttach): string {
  const kind = v.kind === "rig" ? "Rig view" : v.kind === "uv" ? "UV chart" : "Model view";
  return `${kind} ${v.fileName}`;
}

/** Teks yang ditanam ke pesan user (dibaca persona; ter-persist). */
export function buildSculptViewText(views: SculptViewAttach[]): string {
  const lines = views.map((v) => `- ${v.kind} view (user-captured from the Sculpt tab): ${v.uploadPath}`);
  return ["[sculpt views attached]", ...lines].join("\n");
}

/** Parse balik blok attachment dari konten riwayat (utk render chip). */
export function parseSculptAttachment(content: string): ParsedSculptAttachment | null {
  const at = content.indexOf(SCULPT_ATTACH_MARKER);
  if (at < 0) return null;
  const before = content.slice(0, at).replace(/\s+$/, "");
  const rest = content.slice(at + SCULPT_ATTACH_MARKER.length);
  const fence = rest.indexOf("```sculpt");
  const head = fence >= 0 ? rest.slice(0, fence) : rest;
  const labels = head
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("- "))
    .map((l) => l.slice(2));
  let source = "";
  let tail = "";
  if (fence >= 0) {
    const after = rest.slice(fence + "```sculpt".length);
    const end = after.indexOf("```");
    if (end >= 0) {
      source = after.slice(0, end).trim();
      tail = after.slice(end + 3).trim();
    } else source = after.trim();
  }
  const hint = "(live data: asset3d_inspect; iterate via chat and write the updated file with asset3d_eval)";
  const text = [before, tail].filter((t) => t && t !== hint).join("\n").trim();
  if (labels.length === 0 && !source) return null;
  return { text, labels, source };
}

"use client";
// D237: attach section (scene) .video.json sebagai context chat (paritas
// D229 diagram node attach / D180 sculpt part attach / D93 design component).
// Scene terpilih di tab Video (click / Shift+click pada strip scene) di-
// attach ke composer chat sebagai chip; saat dikirim, JSON scene VERBATIM
// ditanam ke pesan user. Dua arah review: payload menyertakan
// storyboardNodeId tiap scene → persona bisa read_file storyboard
// .diagram.json (node id = shared id) dan membandingkan board vs cut dalam
// SATU konteks; sebaliknya attach diagram (D229) sudah membawa node id ke
// konteks yang sama.

import type { VideoDoc, VideoScene } from "@yuika/core/video";

/** Maks file video berbeda per pesan (diagram = 2). */
export const MAX_VIDEO_REFS = 2;

/** Maks scene per attach (JSON scene bisa panjang; persona bisa baca file utuh). */
export const MAX_VIDEO_SCENES_PER_REF = 8;

export interface VideoRefPayload {
  /** path relatif project, mis. "videos/teaser.video.json". */
  relPath: string;
  /** nama file pendek utk label chip. */
  fileName: string;
  /** judul dokumen video. */
  title: string;
  /** jumlah scene total dokumen (label "N of M"). */
  totalScenes: number;
  /** durasi total (detik). */
  durationSec: number;
  /** scene terpilih (urut sesuai dokumen). */
  sceneIds: string[];
  /** ringkasan per scene: "id t0-t1s (visual kind [beat])" utk label. */
  sceneSummaries: string[];
  /** JSON scene verbatim per scene terpilih (sejajar sceneIds). */
  sceneSources: string[];
}

function sceneSummary(s: VideoScene): string {
  const beat = s.storyboardNodeId ? ` [${s.storyboardNodeId}]` : "";
  return `${s.id} ${s.t0}-${s.t1}s (${s.visual.kind}${beat})`;
}

/** Payload dari scene terpilih (kap; sisa via file). */
export function makeVideoRefs(relPath: string, doc: VideoDoc, selectedIds: string[]): VideoRefPayload[] {
  if (selectedIds.length === 0) return [];
  const idSet = new Set(selectedIds);
  const picked = doc.scenes.filter((s) => idSet.has(s.id)).slice(0, MAX_VIDEO_SCENES_PER_REF);
  if (picked.length === 0) return [];
  const durationSec = Math.max(...doc.scenes.map((x) => x.t1));
  return [
    {
      relPath,
      fileName: relPath.split("/").pop() ?? relPath,
      title: doc.title,
      totalScenes: doc.scenes.length,
      durationSec,
      sceneIds: picked.map((s) => s.id),
      sceneSummaries: picked.map(sceneSummary),
      sceneSources: picked.map((s) => JSON.stringify(s, null, 2)),
    },
  ];
}

/** Label chip composer (ringkas; ringkasan scene dipangkas bila banyak). */
export function videoRefLabel(r: VideoRefPayload): string {
  const shown = r.sceneSummaries.slice(0, 2).join(", ");
  const more = r.sceneSummaries.length > 2 ? ` +${r.sceneSummaries.length - 2}` : "";
  const t = r.title ? ` "${r.title}"` : "";
  return `${r.fileName}${t} / ${shown}${more}`;
}

/** Marker blok attachment (di-persist di riwayat; di-parse balik bubble). */
export const VIDEO_ATTACH_MARKER = "[video sections attached]";

/** Teks yang ditanam ke pesan user (dibaca persona). */
export function buildVideoAttachmentText(refs: VideoRefPayload[]): string {
  const lines = refs.map(
    (r) =>
      `- ${r.relPath}${r.title ? ` "${r.title}"` : ""} / scenes: ${r.sceneSummaries.join(", ")} (${r.sceneIds.length} of ${r.totalScenes}, total ${r.durationSec}s)`,
  );
  return [
    VIDEO_ATTACH_MARKER,
    ...lines,
    "",
    "```json",
    refs.map((r) => r.sceneSources.join("\n\n")).join("\n\n"),
    "```",
    "(full document: read_file the video path; scenes trace storyboard node ids - read the storyboard .diagram.json to compare board vs cut; revise with video_write, one full write per revision)",
  ].join("\n");
}

export interface ParsedVideoAttachment {
  /** teks pesan tanpa blok attachment. */
  text: string;
  /** label chip per file. */
  labels: string[];
  /** JSON scene utk tampilan collapsed. */
  source: string;
}

/** Parse balik blok attachment dari konten riwayat (utk render chip). */
export function parseVideoAttachment(content: string): ParsedVideoAttachment | null {
  const at = content.indexOf(VIDEO_ATTACH_MARKER);
  if (at < 0) return null;
  const before = content.slice(0, at).replace(/\s+$/, "");
  const rest = content.slice(at + VIDEO_ATTACH_MARKER.length);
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
  const hint = "(full document: read_file the video path; scenes trace storyboard node ids - read the storyboard .diagram.json to compare board vs cut; revise with video_write, one full write per revision)";
  const text = [before, tail].filter((t) => t && t !== hint).join("\n").trim();
  if (labels.length === 0 && !source) return null;
  return { text, labels, source };
}

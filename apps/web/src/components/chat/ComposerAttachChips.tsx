"use client";
// D180: chip lampiran composer (D93 design + D180 sculpt + D87 dokumen) —
// diekstrak dari ChatView.tsx supaya file itu kembali < 800 baris
// (rule boundary P2-QUA-1: daftar pengecualian ukuran harus menyusut).
// Murni presentasional: state + upload tetap di ChatView.
import { ChartPie, Cube, FilmSlate, FrameCorners, Paperclip, WarningCircle, X } from "@phosphor-icons/react";
import { designRefLabel, type DesignRefPayload } from "@/lib/designRef";
import { sculptRefLabel, type SculptRefPayload } from "@/lib/sculpt/ref";
import { diagramRefLabel, type DiagramRefPayload } from "@/lib/diagram/ref";
import { videoRefLabel, type VideoRefPayload } from "@/lib/video/ref";

export interface ComposerAttachChipsProps {
  /** D93: komponen desain dari canvas (klik kanan → Attach to chat). */
  designRefs?: DesignRefPayload[];
  onRemoveDesignRef?: (idx: number) => void;
  /** D180: part .sculpt dari viewer 3D (tombol Attach to chat). */
  sculptRefs?: SculptRefPayload[];
  onRemoveSculptRef?: (idx: number) => void;
  /** D229: node diagram terpilih dari viewer Diagram (tombol Attach to chat). */
  diagramRefs?: DiagramRefPayload[];
  onRemoveDiagramRef?: (idx: number) => void;
  /** D237: scene video terpilih dari tab Video (tombol Attach to chat). */
  videoRefs?: VideoRefPayload[];
  onRemoveVideoRef?: (idx: number) => void;
  /** D201: VIEW (PNG user-captured: model/rig/UV) dari tab Sculpt. */
  /** Lampiran dokumen (upload → uploads/ sesi). D183: progress = persen
   *  upload (0-100) saat busy — chip menampilkan bar progres. */
  attachments: Array<{ name: string; size: number; path?: string; error?: string; busy: boolean; progress?: number }>;
  onRemoveAttachment: (idx: number) => void;
}

export function ComposerAttachChips({
  designRefs,
  onRemoveDesignRef,
  sculptRefs,
  onRemoveSculptRef,
  diagramRefs,
  onRemoveDiagramRef,
  videoRefs,
  onRemoveVideoRef,
  attachments,
  onRemoveAttachment,
}: ComposerAttachChipsProps) {
  return (
    <>
      {/* D93: chip komponen desain (attach dari canvas via klik kanan) */}
      {(designRefs ?? []).length > 0 && (
        <div className="flex flex-col gap-1.5">
          {designRefs!.map((r, i) => (
            <div
              key={`${r.shapeId}-${i}`}
              className="flex items-center gap-2 rounded-md2 border border-accent/40 bg-accent/5 px-2.5 py-1.5 text-caption"
            >
              <FrameCorners size={12} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-primary" title={designRefLabel(r)}>
                {designRefLabel(r)}
              </span>
              <button
                type="button"
                className="cursor-pointer text-dim transition-colors hover:text-primary"
                aria-label={`Remove component ${r.shapeName}`}
                onClick={() => onRemoveDesignRef?.(i)}
              >
                <X size={12} weight="bold" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* D180: chip part .sculpt (attach dari viewer via tombol
          "Attach to chat"; paritas D93) */}
      {(sculptRefs ?? []).length > 0 && (
        <div className="flex flex-col gap-1.5">
          {sculptRefs!.map((r, i) => (
            <div
              key={`${r.relPath}-${i}`}
              className="flex items-center gap-2 rounded-md2 border border-accent/40 bg-accent/5 px-2.5 py-1.5 text-caption"
            >
              <Cube size={12} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-primary" title={sculptRefLabel(r)}>
                {sculptRefLabel(r)}
              </span>
              <button
                type="button"
                className="cursor-pointer text-dim transition-colors hover:text-primary"
                aria-label={`Remove sculpt parts ${r.fileName}`}
                onClick={() => onRemoveSculptRef?.(i)}
              >
                <X size={12} weight="bold" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* D229: chip node diagram (attach dari viewer Diagram via tombol
          "Attach to chat"; paritas D93/D180) */}
      {(diagramRefs ?? []).length > 0 && (
        <div className="flex flex-col gap-1.5">
          {diagramRefs!.map((r, i) => (
            <div
              key={`${r.relPath}-${i}`}
              className="flex items-center gap-2 rounded-md2 border border-accent/40 bg-accent/5 px-2.5 py-1.5 text-caption"
            >
              <ChartPie size={12} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-primary" title={diagramRefLabel(r)}>
                {diagramRefLabel(r)}
              </span>
              <button
                type="button"
                className="cursor-pointer text-dim transition-colors hover:text-primary"
                aria-label={`Remove diagram nodes ${r.fileName}`}
                onClick={() => onRemoveDiagramRef?.(i)}
              >
                <X size={12} weight="bold" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
      {/* D237: chip scene video (attach dari tab Video via tombol
          "Attach to chat"; paritas D93/D180/D229) */}
      {(videoRefs ?? []).length > 0 && (
        <div className="flex flex-col gap-1.5">
          {videoRefs!.map((r, i) => (
            <div
              key={`${r.relPath}-${i}`}
              className="flex items-center gap-2 rounded-md2 border border-accent/40 bg-accent/5 px-2.5 py-1.5 text-caption"
            >
              <FilmSlate size={12} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-primary" title={videoRefLabel(r)}>
                {videoRefLabel(r)}
              </span>
              <button
                type="button"
                className="cursor-pointer text-dim transition-colors hover:text-primary"
                aria-label={`Remove video scenes ${r.fileName}`}
                onClick={() => onRemoveVideoRef?.(i)}
              >
                <X size={12} weight="bold" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
      {/* Lampiran chat: chip dokumen terpilih (upload → uploads/ sesi).
          D183: busy = progress bar persen; error = pesan English pendek
          (lengkap di tooltip). */}
      {attachments.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {attachments.map((a, i) => (
            <div
              key={`${a.name}-${i}`}
              aria-label={a.busy ? `Uploading ${a.name}` : a.error ? `Upload failed ${a.name}` : `Attached ${a.name}`}
              className="flex items-center gap-2 rounded-md2 border border-line bg-inset px-2.5 py-1.5 text-caption"
            >
              {a.busy ? (
                <span className="size-3 shrink-0 animate-spin rounded-full border border-line-strong border-t-transparent" aria-hidden />
              ) : a.error ? (
                <WarningCircle
                  size={12}
                  className="shrink-0 text-danger"
                  aria-hidden
                />
              ) : (
                <Paperclip size={12} className="shrink-0 text-secondary" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate text-primary">
                {a.name}
                {a.busy && (
                  <span className="ml-1.5 text-dim">uploading {a.progress ?? 0}%</span>
                )}
                {a.error && (
                  <span className="ml-1.5 text-danger" title={a.error}>
                    upload failed
                  </span>
                )}
                {!a.busy && !a.error && (
                  <span className="ml-1.5 text-dim">
                    {(a.size / 1024).toFixed(0)} KB · {a.path}
                  </span>
                )}
              </span>
              <button
                type="button"
                className="cursor-pointer text-dim transition-colors hover:text-primary"
                aria-label={`Remove ${a.name}`}
                onClick={() => onRemoveAttachment(i)}
              >
                <X size={12} weight="bold" aria-hidden />
              </button>
              {a.busy && (
                <div
                  className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-line"
                  aria-hidden
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-150"
                    style={{ width: `${a.progress ?? 0}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

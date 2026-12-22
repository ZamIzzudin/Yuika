"use client";
// D201: indicator thinking live — pill mascot dekat composer (muncul saat
// busy) yang membuka modal progress. Diekstrak dari ChatView.tsx supaya
// file itu kembali < 800 baris (rule boundary P2-QUA-1, preseden D180
// ComposerAttachChips). Semua state (open/elapsed/ticker/auto-scroll)
// hidup di sini: ChatView cukup meneruskan busy + tail live.
// Modal sengaja tidak menyalin scroll chat: auto-scroll hanya di dalam
// modal (monitoring), reasoning stream tidak di-persist setelah selesai.
import { Brain, CaretUp, Wrench, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { PersonaFace } from "../PersonaPicker";

export interface ThinkingLiveProps {
  busy: boolean;
  personaId: string;
  personaName: string;
  /** item reasoning terakhir yang masih streaming (jika ada). */
  liveReasoning?: { text?: string };
  /** activity tool terakhir yang masih berjalan (jika ada). */
  liveTool?: { name?: string; detail?: string };
}

const fmtElapsed = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function ThinkingLive({
  busy,
  personaId,
  personaName,
  liveReasoning,
  liveTool,
}: ThinkingLiveProps) {
  const [thinkingOpen, setThinkingOpen] = useState(false);
  const [turnElapsedMs, setTurnElapsedMs] = useState(0);
  const thinkScrollRef = useRef<HTMLDivElement | null>(null);

  const liveTail =
    liveReasoning?.text?.slice(-90) ??
    (liveTool
      ? `${liveTool.name ?? "tool"}${liveTool.detail ? ": " + liveTool.detail.slice(-60) : ""}`
      : "");

  useEffect(() => {
    if (!busy) {
      setTurnElapsedMs(0);
      return;
    }
    const t0 = Date.now();
    setTurnElapsedMs(0);
    const t = setInterval(() => setTurnElapsedMs(Date.now() - t0), 500);
    return () => clearInterval(t);
  }, [busy]);

  // Modal terbuka → ikuti ekor feed (auto-scroll di dalam modal saja).
  useEffect(() => {
    if (!thinkingOpen) return;
    const el = thinkScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thinkingOpen, liveReasoning?.text, liveTool?.name, liveTool?.detail]);

  // Escape menutup modal thinking.
  useEffect(() => {
    if (!thinkingOpen) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setThinkingOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [thinkingOpen]);

  return (
    <>
      {/* pill thinking — mascot persona + feed live; KLIK buka modal
          progress (reasoning tidak di-persist, ini hanya live). */}
      {busy && (
        <button
          type="button"
          aria-label="Show thinking progress"
          title="Open the live thinking progress modal"
          className="flex w-full cursor-pointer items-center gap-2 rounded-md2 border border-accent/30 bg-accent-soft/40 px-2.5 py-1.5 text-caption text-secondary transition-colors hover:bg-accent-soft/70"
          onClick={() => setThinkingOpen(true)}
        >
          <PersonaFace personaId={personaId} size={18} />
          <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-accent" />
          <span className="shrink-0 font-medium">Thinking</span>
          <span className="shrink-0 text-dim">{fmtElapsed(turnElapsedMs)}</span>
          {liveTail ? (
            <span className="min-w-0 flex-1 truncate text-muted" aria-hidden>
              {liveTail}
            </span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-dim" aria-hidden>
              waiting for the model…
            </span>
          )}
          <CaretUp size={12} aria-hidden className="shrink-0 text-dim" />
        </button>
      )}

      {thinkingOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setThinkingOpen(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-label="Thinking progress"
            className="flex max-h-[70vh] w-full max-w-2xl flex-col rounded-lg2 border border-line bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-line px-4 py-2">
              <Brain size={14} className="text-accent" aria-hidden />
              <span className="text-body text-primary">{personaName} thinking</span>
              <span className="rounded-md2 bg-inset px-1.5 py-0.5 font-mono text-caption text-muted">
                {fmtElapsed(turnElapsedMs)}
              </span>
              <span
                aria-hidden
                className="ml-1 size-1.5 animate-pulse rounded-full bg-accent"
              />
              <button
                type="button"
                className="ml-auto cursor-pointer rounded-md2 p-1 text-dim transition-colors hover:bg-inset hover:text-primary"
                aria-label="Close thinking"
                onClick={() => setThinkingOpen(false)}
              >
                <X size={14} />
              </button>
            </div>
            <div
              ref={thinkScrollRef}
              className="min-h-0 flex-1 overflow-auto px-4 py-3"
            >
              {liveTool ? (
                <div className="mb-2 flex items-center gap-2 rounded-md2 border border-accent/30 bg-accent-soft/40 px-2 py-1 font-mono text-caption text-secondary">
                  <Wrench size={12} aria-hidden className="shrink-0 text-accent" />
                  <span className="truncate">
                    {liveTool.name ?? "tool"}
                    {liveTool.detail ? ": " + liveTool.detail.slice(-120) : ""}
                  </span>
                </div>
              ) : null}
              {liveReasoning?.text ? (
                <pre className="font-mono text-xs break-words whitespace-pre-wrap text-secondary">
                  {liveReasoning.text.length > 4000
                    ? `… ${liveReasoning.text.slice(-4000)}`
                    : liveReasoning.text}
                </pre>
              ) : (
                <p className="text-caption text-dim">Waiting for the model…</p>
              )}
            </div>
            <div className="border-t border-line px-4 py-2 text-caption text-dim">
              Live only, not saved to history. Auto-scrolls while the agent works.
            </div>
          </div>
        </div>
      )}
    </>
  );
}

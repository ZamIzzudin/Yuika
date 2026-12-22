"use client";
// D203: thinking UI = indikator + modal, TANPA accordion di area pesan
// dan TANPA pill biru dekat composer (keduanya dihapus total — tidak ada
// ruang kosong tersisa). ThinkingWidget (komposit ini) hidup di area
// pesan, tepat setelah ChatBubbles:
// - indikator: <button> avatar persona + tiga titik hijau (typing-dot),
//   area klik min 44x44, hover + focus ring + tooltip, Enter/Space ikut
//   jalan (native button), hanya tampil selama agent bekerja (show).
// - modal: terbuka HANYA saat indikator diklik (bukan otomatis); judul
//   "<nama> thinking", timer live, teks reasoning yang sudah diterima
//   SEBELUM modal dibuka tetap tampil; agent selesai → modal tetap
//   terbuka sampai ditutup (Escape/X → fokus kembali ke indikator).
// - auto-scroll pintar: ikuti ekor stream selama user di dasar; scroll
//   ke atas menghentikan follow, kembali ke bawah melanjutkannya.
// Riwayat waktu per iterasi (historical timing) direkam PAGE di level
// event (ThinkMark di useApplyEvent — tahan batching React): durasi tiap
// turn + jam mulai + ekor prompt user + jumlah karakter reasoning;
// daftar tampil di bawah body modal.
import { Brain, Wrench, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { PersonaFace } from "../PersonaPicker";

export interface ThinkTurnHistory {
  id: number;
  /** epoch ms saat turn mulai. */
  startedAt: number;
  /** durasi turn (ms) — thinking + tools + jawaban, wall-clock. */
  durationMs: number;
  /** ekor prompt user yang memicu turn (untuk identifikasi). */
  promptTail: string;
  /** total karakter reasoning yang diterima pada turn itu. */
  reasoningChars: number;
}

export interface ThinkingWidgetProps {
  /** indikator hanya tampil selama agent bekerja. */
  show: boolean;
  busy: boolean;
  personaId: string;
  personaName: string;
  /** label state persona utk aria-label indikator. */
  stateLabel: string;
  /** item reasoning terakhir yang masih streaming (jika ada). */
  liveReasoning?: { text?: string };
  /** activity tool terakhir yang masih berjalan (jika ada). */
  liveTool?: { name?: string; detail?: string };
  /** riwayat waktu per iterasi (direkam page, level event). */
  history: ThinkTurnHistory[];
}

const fmtElapsed = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const fmtClock = (at: number): string => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
};

export function ThinkingWidget({
  show,
  busy,
  personaId,
  personaName,
  stateLabel,
  liveReasoning,
  liveTool,
  history,
}: ThinkingWidgetProps) {
  const [open, setOpen] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef(true);
  const timerStartRef = useRef<number | null>(null);

  const close = (): void => {
    setOpen(false);
    // fokus kembali ke indikator (no-op bila sudah unmount/hidden).
    btnRef.current?.focus();
  };

  // Timer turn: jalan saat busy; saat selesai dibekukan di nilai final
  // (modal boleh masih terbuka — user membaca hasil).
  useEffect(() => {
    if (busy) {
      timerStartRef.current = Date.now();
      setElapsedMs(0);
      const t = setInterval(
        () => setElapsedMs(Date.now() - (timerStartRef.current ?? Date.now())),
        500,
      );
      return () => clearInterval(t);
    }
    if (timerStartRef.current != null) {
      setElapsedMs(Date.now() - timerStartRef.current);
      timerStartRef.current = null;
    }
  }, [busy]);

  // Auto-scroll pintar: hanya ikuti ekor kalau user ada di dasar.
  useEffect(() => {
    if (!open) {
      stickRef.current = true;
      return;
    }
    const el = bodyRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [open, liveReasoning?.text, liveTool?.name, liveTool?.detail]);

  // Escape menutup modal (fokus kembali ke indikator).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
  }, []);
  const reasoningText = liveReasoning?.text ?? "";

  return (
    <>
      {/* indikator: avatar + tiga titik hijau; klik/Enter/Space buka modal. */}
      {show ? (
        <button
          type="button"
          ref={btnRef}
          aria-label="Show thinking progress"
          title="Show thinking progress"
          className="my-1 flex min-h-[44px] min-w-[44px] w-fit cursor-pointer items-center gap-x-3 rounded-lg2 text-left transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onClick={() => setOpen(true)}
        >
          <span className="flex w-9 items-center justify-center">
            <PersonaFace personaId={personaId} size={28} />
          </span>
          <span
            className="flex gap-[3px] px-3"
            aria-label={`${personaName} sedang ${stateLabel}`}
          >
            <i className="typing-dot" />
            <i className="typing-dot [animation-delay:140ms]" />
            <i className="typing-dot [animation-delay:280ms]" />
          </span>
        </button>
      ) : null}

      {/* modal: fixed — posisi render bebas; tetap terbuka setelah busy. */}
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={close}
          role="presentation"
        >
          <div
            role="dialog"
            aria-label={`${personaName} thinking`}
            className="flex max-h-[70vh] w-full max-w-2xl flex-col rounded-lg2 border border-line bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-line px-4 py-2">
              <Brain size={14} className="text-accent" aria-hidden />
              <span className="text-body text-primary">
                {personaName} thinking
              </span>
              <span className="rounded-md2 bg-inset px-1.5 py-0.5 font-mono text-caption text-muted">
                {fmtElapsed(elapsedMs)}
              </span>
              {busy ? (
                <span
                  aria-hidden
                  className="ml-1 size-1.5 animate-pulse rounded-full bg-accent"
                />
              ) : null}
              <button
                type="button"
                className="ml-auto cursor-pointer rounded-md2 p-1 text-dim transition-colors hover:bg-inset hover:text-primary"
                aria-label="Close thinking"
                onClick={close}
              >
                <X size={14} />
              </button>
            </div>
            <div
              ref={bodyRef}
              onScroll={() => {
                const el = bodyRef.current;
                if (!el) return;
                stickRef.current =
                  el.scrollHeight - el.scrollTop - el.clientHeight < 24;
              }}
              className="min-h-0 flex-1 overflow-auto px-4 py-3"
            >
              {liveTool ? (
                <div className="mb-2 flex items-center gap-2 rounded-md2 border border-accent/30 bg-accent-soft/40 px-2 py-1 font-mono text-caption text-secondary">
                  <Wrench
                    size={12}
                    aria-hidden
                    className="shrink-0 text-accent"
                  />
                  <span className="truncate">
                    {liveTool.name ?? "tool"}
                    {liveTool.detail
                      ? ": " + liveTool.detail.slice(-120)
                      : ""}
                  </span>
                </div>
              ) : null}
              {reasoningText ? (
                <pre className="font-mono text-xs break-words whitespace-pre-wrap text-secondary">
                  {reasoningText.length > 4000
                    ? `… ${reasoningText.slice(-4000)}`
                    : reasoningText}
                </pre>
              ) : busy ? (
                <p className="text-caption text-dim">
                  Waiting for the model…
                </p>
              ) : (
                <p className="text-caption text-dim">
                  The agent finished this turn.
                </p>
              )}
            </div>
            {/* Riwayat waktu per iterasi (historical timing) — terbaru di atas. */}
            {history.length > 0 ? (
              <div className="border-t border-line px-4 py-2">
                <p className="mb-1 text-caption font-medium text-secondary">
                  Iteration timing (latest first)
                </p>
                <ul className="max-h-28 overflow-auto font-mono text-caption text-muted">
                  {history
                    .slice()
                    .reverse()
                    .map((h) => (
                      <li key={h.id} className="flex items-baseline gap-2">
                        <span className="shrink-0 text-dim">
                          {fmtClock(h.startedAt)}
                        </span>
                        <span className="shrink-0 text-secondary">
                          {fmtElapsed(h.durationMs)}
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          {h.promptTail || "(no prompt)"}
                        </span>
                        <span className="shrink-0 text-dim">
                          {h.reasoningChars.toLocaleString("en-GB")} ch
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}
            <div className="border-t border-line px-4 py-2 text-caption text-dim">
              Live stream, not saved to history. Auto-scrolls while you stay
              at the bottom.
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

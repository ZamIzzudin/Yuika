"use client";
// Chat bubble renderer (P2-QUA-1 split dari ChatView.tsx): satu item chat
// = satu cabang render (msg/reasoning/delegation/approval/vault/login/
// takeover/screen/emulator/artifact/noted/compressed/skill/error) +
// kartu fill kredensial + kontrol delegasi (steer/cancel/pause) +
// download artefak. State steer & dlPath lokal bubble (tidak dipakai
// composer). Composer/slash/lampiran/workflow tetap di ChatView.
import { useState } from "react";
import { apiUrl, authFetch } from "@/lib/api";
import { toastErr } from "../ui/toast";
import { parseDesignAttachment } from "@/lib/designRef";
import { parseSculptAttachment } from "@/lib/sculpt/ref";
import { parseDiagramAttachment } from "@/lib/diagram/ref";
import { parseVideoAttachment } from "@/lib/video/ref";
import {
  CaretDown,
  ChartPie,
  ChatTeardropText,
  Cube,
  DownloadSimple,
  FilmSlate,
  FrameCorners,
  ArrowsInLineVertical,
  PaperPlaneTilt,
  PauseCircle,
  PencilSimple,
  PlayCircle,
  Prohibit,
  Wrench,
  FileDoc,
  FileMd,
  FileZip,
} from "@phosphor-icons/react";
import { PersonaFace } from "../PersonaPicker";
import { Markdown } from "../Markdown";
import { Button, StateChip } from "../ui";
import type { ChatItem } from "../ChatView";
import { LoginFillCard, VaultFillCard } from "./FillCards";
import { useDelegationControls } from "./delegation";

/** Semua bubble pesan (ChatView memfilter item activity keluar). */
export function ChatBubbles({
  items,
  personaId,
  personaName,
  projectId,
  onApprove,
  onOpenScreen,
  onOpenEmulator,
  onOpenDelegation,
  onOpenVideo,
}: {
  items: ChatItem[];
  personaId: string;
  personaName: string;
  /** D125: scope utk download artefact (null = tombol disembunyikan). */
  projectId?: string;
  onApprove: (requestId: string, approved: boolean, remember?: boolean) => void;
  onOpenScreen?: (personaId: string) => void;
  onOpenEmulator?: () => void;
  onOpenDelegation?: (childSessionId: string) => void;
  /** D238: kartu artefak .video.json → buka tab Video (preview player). */
  onOpenVideo?: (path: string) => void;
}) {
  const { steerOpenFor, setSteerOpenFor, steerText, setSteerText, sendSteer, cancelDelegation, pauseDelegation } =
    useDelegationControls();

  const [dlPath, setDlPath] = useState<string | null>(null);
  async function downloadArtifact(path: string) {
    if (dlPath || !projectId) return;
    setDlPath(path);
    try {
      const r = await authFetch(
        apiUrl(`/api/projects/${projectId}/artifact?path=${encodeURIComponent(path)}`),
      );
      if (!r.ok) {
        toastErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "download failed");
        return;
      }
      const blob = await r.blob();
      const name = path.split("/").pop() ?? "artifact";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toastErr(e instanceof Error ? e.message : String(e));
    } finally {
      setDlPath(null);
    }
  }

  return (
    <>
      {items.map((it, i) => {
            if (it.kind === "msg" && it.role === "user") {
              return (
                <div key={`r${i}`} className="msg-in flex justify-end">
                  {/* D201: teks bubble user +2px (13 → 15px) atas permintaan
                      user; token lain tidak berubah. */}
                  <div className="max-w-[80%] rounded-bubble bg-[var(--yui-surface-light)] px-3.5 py-2 text-[15px] leading-relaxed text-onlight">
                    {(() => {
                      // D93: blok [design component attached] dirender sebagai chip
                      // + data collapsed — bukan JSON polos di bubble.
                      const att = parseDesignAttachment(it.text ?? "");
                      // D180: blok [sculpt parts attached] dirender sebagai chip
                      // + source collapsed (paritas design D93).
                      const satt = parseSculptAttachment(it.text ?? "");
                      // D229: blok [diagram nodes attached] dirender sebagai chip
                      // + JSON collapsed (paritas design/sculpt).
                      const datt = parseDiagramAttachment(it.text ?? "");
                      // D237: blok [video sections attached] dirender sebagai chip
                      // + JSON collapsed (paritas D229; dua arah via beat id).
                      const vatt = parseVideoAttachment(it.text ?? "");
                      return (
                        <>
                          {satt?.labels.map((l, k) => (
                            <span
                              key={`s${k}`}
                              className="mb-1 flex items-center gap-1.5 rounded-md2 bg-black/10 px-2 py-1 text-caption text-onlight"
                              title={l}
                            >
                              <Cube size={11} className="shrink-0" aria-hidden />
                              <span className="max-w-[280px] truncate">{l}</span>
                            </span>
                          ))}
                          {datt?.labels.map((l, k) => (
                            <span
                              key={`d${k}`}
                              className="mb-1 flex items-center gap-1.5 rounded-md2 bg-black/10 px-2 py-1 text-caption text-onlight"
                              title={l}
                            >
                              <ChartPie size={11} className="shrink-0" aria-hidden />
                              <span className="max-w-[280px] truncate">{l}</span>
                            </span>
                          ))}
                          {vatt?.labels.map((l, k) => (
                            <span
                              key={`v${k}`}
                              className="mb-1 flex items-center gap-1.5 rounded-md2 bg-black/10 px-2 py-1 text-caption text-onlight"
                              title={l}
                            >
                              <FilmSlate size={11} className="shrink-0" aria-hidden />
                              <span className="max-w-[280px] truncate">{l}</span>
                            </span>
                          ))}
                          {vatt?.source ? (
                            <details className="mb-1">
                              <summary className="cursor-pointer text-caption text-onlight/70">Scene data</summary>
                              <pre className="mt-1 max-h-48 overflow-auto rounded-md2 bg-black/10 p-2 text-caption whitespace-pre-wrap">{vatt.source}</pre>
                            </details>
                          ) : null}
                          {datt?.source ? (
                            <details className="mb-1">
                              <summary className="cursor-pointer text-caption text-onlight/70">Node data</summary>
                              <pre className="mt-1 max-h-48 overflow-auto rounded-md2 bg-black/10 p-2 text-caption whitespace-pre-wrap">{datt.source}</pre>
                            </details>
                          ) : null}
                          {satt?.source ? (
                            <details className="mb-1">
                              <summary className="cursor-pointer text-caption text-onlight/70">Part source</summary>
                              <pre className="mt-1 max-h-48 overflow-auto rounded-md2 bg-black/10 p-2 text-caption whitespace-pre-wrap">{satt.source}</pre>
                            </details>
                          ) : null}
                          {att?.labels.map((l, k) => (
                            <span
                              key={k}
                              className="mb-1 flex items-center gap-1.5 rounded-md2 bg-black/10 px-2 py-1 text-caption text-onlight"
                              title={l}
                            >
                              <FrameCorners size={11} className="shrink-0" aria-hidden />
                              <span className="max-w-[280px] truncate">{l}</span>
                            </span>
                          ))}
                          {att?.json ? (
                            <details className="mb-1">
                              <summary className="cursor-pointer text-caption text-onlight/70">Component data</summary>
                              <pre className="mt-1 max-h-48 overflow-auto rounded-md2 bg-black/10 p-2 text-caption whitespace-pre-wrap">{att.json}</pre>
                            </details>
                          ) : null}
                          {att ? (
                            att.text ? <span className="whitespace-pre-wrap break-words">{att.text}</span> : null
                          ) : (
                            satt ? (
                              satt.text ? <span className="whitespace-pre-wrap break-words">{satt.text}</span> : null
                            ) : (
                              <span className="whitespace-pre-wrap break-words">{it.text}</span>
                            )
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              );
            }
            if (it.kind === "msg") {
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <span className="col-start-1 self-end">
                    <PersonaFace personaId={personaId} size={28} />
                  </span>
                  <div className="col-start-2 px-3 text-caption text-muted">
                    {personaName}
                  </div>
                  {/* D201: teks bubble agent +2px (13 → 15px). */}
                  <div className="col-start-2 px-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words text-primary">
                    <Markdown text={it.text ?? ""} />
                    {it.streaming ? <span className="caret-blink" /> : null}
                  </div>
                </div>
              );
            }
            if (it.kind === "delegation") {
              const openChild =
                onOpenDelegation && it.childSessionId
                  ? () => onOpenDelegation(it.childSessionId!)
                  : undefined;
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <span className="col-start-1 pt-1">
                    <PersonaFace
                      personaId={it.personaId ?? "yui-scholar"}
                      size={28}
                    />
                  </span>
                  <div
                    className={`col-start-2 rounded-card border bg-surface px-4 py-3 ${
                      openChild
                        ? "cursor-pointer border-line transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:border-line-strong hover:shadow-card"
                        : "border-line"
                    }`}
                    onClick={openChild}
                    title={
                      openChild ? "Open this persona's session" : undefined
                    }
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="text-body font-semibold text-primary">
                        Delegation · {it.personaId?.replace("yui-", "")}
                      </b>
                      {it.childState ? (
                        <StateChip state={it.childState} />
                      ) : null}
                      {it.paused ? (
                        <span className="rounded-pill border border-line bg-hover px-2 py-px text-caption text-dim">
                          Paused
                        </span>
                      ) : null}
                      {/* : kontrol anak saat masih bekerja (belum ada ringkasan). */}
                      {!it.text && (
                        <span className="ml-auto flex items-center gap-1">
                          {steerOpenFor === it.childSessionId ? (
                            <span className="flex items-center gap-1">
                              <input
                                autoFocus
                                value={steerText}
                                onChange={(e) => setSteerText(e.target.value)}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === "Enter" && steerText.trim())
                                    void sendSteer(it.childSessionId!);
                                  if (e.key === "Escape") {
                                    setSteerOpenFor(null);
                                    setSteerText("");
                                  }
                                }}
                                placeholder="Mid-turn steer…"
                                aria-label="Mid-turn steer for the child"
                                className="h-7 w-56 rounded-md2 border border-line bg-surface px-2.5 text-caption text-primary outline-none placeholder:text-dim focus:border-accent"
                              />
                              <button
                                type="button"
                                title="Send steering note"
                                aria-label="Send steering note"
                                disabled={!steerText.trim()}
                                className="flex size-7 cursor-pointer items-center justify-center rounded-md2 border border-line bg-control text-secondary transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:border-line-strong hover:text-primary disabled:cursor-default disabled:opacity-40"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (steerText.trim())
                                    void sendSteer(it.childSessionId!);
                                }}
                              >
                                <PaperPlaneTilt size={12} aria-hidden />
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              title="Steer (mid-turn)"
                              aria-label="Steer child"
                              className="flex size-7 cursor-pointer items-center justify-center rounded-md2 text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSteerOpenFor(it.childSessionId ?? null);
                                setSteerText("");
                              }}
                            >
                              <ChatTeardropText size={14} aria-hidden />
                            </button>
                          )}
                          <button
                            type="button"
                            title={
                              it.paused
                                ? "Resume delegation"
                                : "Pause delegation (stops at next iteration boundary)"
                            }
                            aria-label={
                              it.paused
                                ? "Resume delegation"
                                : "Pause delegation"
                            }
                            className="flex size-7 cursor-pointer items-center justify-center rounded-md2 text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              void pauseDelegation(
                                it.childSessionId!,
                                !it.paused,
                              );
                            }}
                          >
                            {it.paused ? (
                              <PlayCircle size={14} aria-hidden />
                            ) : (
                              <PauseCircle size={14} aria-hidden />
                            )}
                          </button>
                          <button
                            type="button"
                            title="Cancel delegation"
                            aria-label="Cancel delegation"
                            className="flex size-7 cursor-pointer items-center justify-center rounded-md2 text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-danger-soft hover:text-danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              void cancelDelegation(it.childSessionId!);
                            }}
                          >
                            <Prohibit size={14} aria-hidden />
                          </button>
                        </span>
                      )}
                    </div>
                    {it.goal ? (
                      <p className="mt-0.5 text-body text-muted">{it.goal}</p>
                    ) : null}
                    {it.liveText && !it.text ? (
                      <div
                        className={`mt-2 flex items-start gap-2 rounded-md2 border border-accent/25 bg-accent-soft/60 px-2.5 py-1.5 ${it.liveKind === "reasoning" ? "opacity-85 italic" : ""}`}
                      >
                        <span
                          aria-hidden
                          className="mt-1.5 size-1.5 shrink-0 animate-pulse rounded-full bg-accent"
                        />
                        <span
                          className={`line-clamp-4 break-words text-caption leading-5 ${it.liveKind === "tool" ? "font-mono" : "text-secondary"}`}
                        >
                          {it.liveText}
                        </span>
                      </div>
                    ) : null}
                    {it.text ? (
                      <div className="mt-2 border-t border-line pt-2 text-body text-secondary">
                        <Markdown text={it.text} />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            }
            if (it.kind === "reasoning") {
              // D203: accordion thinking DIHAPUS TOTAL (header, jumlah
              // karakter, chevron, garis kiri, kotak teks ber-scroll,
              // state expand/collapse — semua). Item reasoning tetap
              // mengalir dari stream (logika streaming tidak berubah);
              // tempat menampilkan thinking kini HANYA modal via
              // indikator avatar + tiga titik di area pesan.
              return null;
            }
            if (it.kind === "approval") {
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <div className="col-start-2 rounded-card border border-line-strong border-l-2 border-l-warn bg-warn-soft px-4 py-3">
                    <b className="text-body font-medium text-primary">
                      Perlu persetujuan ·{" "}
                      <code className="font-mono text-caption">{it.name}</code>
                    </b>
                    <p className="mt-0.5 text-caption text-muted">
                      {it.reason}
                    </p>
                    {it.resolved ? (
                      <p className="mt-2 text-caption text-muted">
                        {it.resolved === "approved"
                          ? "Approved"
                          : it.resolved === "expired"
                            ? "Expired, the server restarted while waiting"
                            : "Rejected"}
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => onApprove(it.requestId!, true, true)}
                          title="Approve and allow this tool for the rest of the session (recommended)"
                        >
                          Approve &amp; remember
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => onApprove(it.requestId!, true)}
                        >
                          Approve once
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => onApprove(it.requestId!, false)}
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            }
            if (it.kind === "vault") {
 // kartu protected, nilai dikirim LANGSUNG ke REST
              // fill (bukan lewat chat/event); input di-clear DOM-side saat submit.
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <div className="col-start-2 rounded-card border border-line-strong border-l-2 border-l-accent bg-inset px-4 py-3">
                    <b className="text-body font-medium text-primary">
                      Credential needed ·{" "}
                      <code className="font-mono text-caption">{it.name}</code>
                    </b>
                    <p className="mt-0.5 text-caption text-muted">
                      {it.reason}
                    </p>
                    {it.originHint && (
                      <p className="mt-0.5 text-caption text-dim">
                        for {it.originHint}
                      </p>
                    )}
                    {it.vresolved ? (
                      <p className="mt-2 text-caption text-muted">
                        {it.vresolved === "filled"
                          ? it.saved
                            ? "Stored encrypted in the vault"
                            : "Used for this run only (deleted when the turn ends)"
                          : it.vresolved === "skipped"
                            ? "Skipped"
                            : "Expired, no value was provided"}
                      </p>
                    ) : (
                      <VaultFillCard requestId={it.requestId!} />
                    )}
                  </div>
                </div>
              );
            }
            if (it.kind === "login") {
 // kartu login, dua field; nilai LANGSUNG ke REST fill,
              // tidak pernah lewat state/event chat. resolved via SSE.
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <div className="col-start-2 rounded-card border border-line-strong border-l-2 border-l-accent bg-inset px-4 py-3">
                    <b className="text-body font-medium text-primary">
                      Login needed ·{" "}
                      <code className="font-mono text-caption">
                        {it.loginOrigin}
                      </code>
                    </b>
                    <p className="mt-0.5 text-caption text-muted">
                      {it.name} needs credentials to sign in, values go straight
                      into the browser form, never into the chat.
                    </p>
                    {it.lresolved ? (
                      <p className="mt-2 text-caption text-muted">
                        {it.lresolved === "filled"
                          ? it.lsaved
                            ? "Filled, saved encrypted in the vault"
                            : "Filled for this run only"
                          : it.lresolved === "skipped"
                            ? "Skipped"
                            : it.lresolved === "expired"
                              ? "Expired, no credentials were provided"
                              : "No password field found, navigate to the sign-in form and ask again"}
                      </p>
                    ) : (
                      <LoginFillCard
                        requestId={it.loginRequestId!}
                        origin={it.loginOrigin ?? ""}
                      />
                    )}
                  </div>
                </div>
              );
            }
            if (it.kind === "takeover") {
 // (SCR-4): kartu non-blocking, persona minta kontrol
              // shared screen. Turn TIDAK diblok UI; tombol memanggil REST
              // resolve; deadline auto-expired di backend.
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <div className="col-start-2 rounded-card border border-line-strong border-l-2 border-l-accent bg-inset px-4 py-3">
                    <b className="text-body font-medium text-primary">
                      {it.name} asks for screen control
                    </b>
                    <p className="mt-0.5 text-caption text-muted">
                      {it.reason}
                    </p>
                    {it.tresolved ? (
                      <p className="mt-2 text-caption text-muted">
                        {it.tresolved === "granted"
                          ? "Control handed over, the agent is driving now (watch it on the Browser tab, Live mode)"
                          : it.tresolved === "denied"
                            ? "Denied, the agent continues read-only"
                            : "Expired with no answer, the agent continues read-only"}
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {onOpenScreen && (
                          <Button
                            size="sm"
                            onClick={() => it.name && onOpenScreen(it.name)}
                            title="Watch this screen in a floating window while you chat"
                          >
                            Watch live
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            void authFetch(
                              apiUrl(
                                `/api/takeover/${encodeURIComponent(it.requestId!)}/resolve`,
                              ),
                              {
                                method: "POST",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ grant: true }),
                              },
                            );
                          }}
                        >
                          Hand over control
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            void authFetch(
                              apiUrl(
                                `/api/takeover/${encodeURIComponent(it.requestId!)}/resolve`,
                              ),
                              {
                                method: "POST",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ grant: false }),
                              },
                            );
                          }}
                        >
                          Keep control
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            }
            if (it.kind === "screen") {
 // ++: persona menjalankan browser_open → bubble dengan
              // tombol membuka floating window (satu bubble per persona).
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <div className="col-start-2 rounded-card border border-line bg-inset px-4 py-3">
                    <b className="text-body font-medium text-primary">
                      {it.name} is working in a browser
                    </b>
                    <p className="mt-0.5 truncate text-caption text-dim">
                      {it.screenUrl}
                    </p>
                    <div className="mt-3">
                      <Button
                        size="sm"
                        onClick={() => it.name && onOpenScreen?.(it.name)}
                        title="Open this screen in a floating window"
                      >
                        Open Browser
                      </Button>
                    </div>
                  </div>
                </div>
              );
            }
            if (it.kind === "emulator") {
              // D144: persona boot/mengemudikan emulator Android → bubble
              // "Open Emulator" membuka floating window (parity CDP).
              const label =
                it.emuAvd || it.emuDevice ? `${it.emuAvd ?? ""}${it.emuDevice ? ` (${it.emuDevice})` : ""}` : "";
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <div className="col-start-2 rounded-card border border-line bg-inset px-4 py-3">
                    <b className="text-body font-medium text-primary">
                      {it.name} is driving an Android emulator
                    </b>
                    <p className="mt-0.5 truncate text-caption text-dim">
                      {label || "starting the device…"}
                    </p>
                    <div className="mt-3">
                      <Button
                        size="sm"
                        onClick={() => onOpenEmulator?.()}
                        title="Open the Android emulator in a floating window"
                      >
                        Open Emulator
                      </Button>
                    </div>
                  </div>
                </div>
              );
            }
            if (it.kind === "artifact") {
              // D125: kartu artefak dok/report hasil write_file (ala artifact
              // ChatGPT/Claude) - nama file + path + tombol Download file
              // spesifik tersebut (endpoint artifact D122, tanpa cap preview).
              // D238: .video.json → ikon FilmSlate + tombol buka tab Video
              // (preview live player, paritas onOpen* bubbles lain).
              const path = it.artifactPath ?? "";
              const name = path.split("/").pop() ?? "artifact";
              const ext = name.toLowerCase().split(".").pop() ?? "";
              const isVideo = path.toLowerCase().endsWith(".video.json");
              const isArchive = ["apk", "aab", "ipa", "zip", "tar", "gz", "7z", "exe"].includes(ext);
              const Icon = isVideo ? FilmSlate : isArchive ? FileZip : ext === "md" || ext === "markdown" || ext === "mdx" ? FileMd : FileDoc;
              const bytes =
                typeof it.artifactBytes === "number" && it.artifactBytes > 0
                  ? it.artifactBytes < 1024
                    ? `${it.artifactBytes} B`
                    : it.artifactBytes < 1024 * 1024
                      ? `${(it.artifactBytes / 1024).toFixed(1)} KB`
                      : `${(it.artifactBytes / 1024 / 1024).toFixed(1)} MB`
                  : null;
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <div className="col-start-2 rounded-card border border-line bg-inset px-4 py-3">
                    <b className="block text-body font-medium text-primary">
                      {personaName} created an artifact
                    </b>
                    <div className="mt-2 flex items-center gap-3">
                      <Icon
                        size={22}
                        aria-hidden
                        className={isVideo ? "shrink-0 text-accent" : "shrink-0 text-[#7c5cff]"}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-[13px] font-medium text-primary">
                          {name}
                        </span>
                        <span className="block truncate text-caption text-dim">
                          {path}
                          {bytes ? ` · ${bytes}` : ""}
                          {(it.artifactRev ?? 1) > 1
                            ? ` · v${it.artifactRev}`
                            : ""}
                        </span>
                      </div>
                      {isVideo && onOpenVideo && (
                        <Button
                          size="sm"
                          onClick={() => onOpenVideo(path)}
                          title={`Preview ${path} in the Video tab`}
                        >
                          <FilmSlate size={12} aria-hidden />
                          Open in Video tab
                        </Button>
                      )}
                      {projectId && (
                        <Button
                          size="sm"
                          onClick={() => void downloadArtifact(path)}
                          disabled={dlPath !== null}
                          title={`Download ${path}`}
                        >
                          <DownloadSimple size={12} aria-hidden />
                          {dlPath === path ? "Downloading" : "Download"}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }
            if (it.kind === "noted") {
              // D130: kartu learn-nudge mengikuti struktur kartu artefak
              // (D125): lebar penuh kolom pesan, judul + baris ikon/scope/
              // isi note. Dulu chip dashed max-w-[560px] terpusat.
              return (
                <div
                  key={`r${i}`}
                  className="msg-in grid grid-cols-[36px_minmax(0,1fr)] gap-x-3"
                >
                  <div
                    className="col-start-2 rounded-card border border-line bg-inset px-4 py-3"
                    title="Learn nudge after a task, editable/removable on the Memory tab"
                  >
                    <b className="block text-body font-medium text-primary">
                      Yui noted
                    </b>
                    <div className="mt-2 flex items-start gap-3">
                      <PencilSimple
                        size={22}
                        aria-hidden
                        className="shrink-0 text-[#7c5cff]"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="block font-mono text-[13px] font-medium text-primary">
                          {it.scope === "project"
                            ? "project memory"
                            : "about you"}
                        </span>
                        <p className="mt-0.5 break-words text-caption text-secondary">
                          {it.text}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            }
            if (it.kind === "compressed" || it.kind === "skill") {
              // Chip sistem: kompresi konteks / usulan skill
              const Icon =
                it.kind === "compressed"
                  ? ArrowsInLineVertical
                  : Wrench;
              const title =
                it.kind === "compressed"
                  ? ": old history is summarized into a checkpoint so long sessions still fit the model window, the original history stays fully stored"
                  : "Skill proposed from experience, validate it on the Skill tab";
              return (
                <div
                  key={`r${i}`}
                  className="mx-auto flex max-w-[560px] items-start gap-2 rounded-xl border border-dashed border-line-strong bg-inset px-3 py-2 text-caption text-secondary"
                  title={title}
                >
                  <Icon
                    size={13}
                    aria-hidden
                    className="mt-0.5 shrink-0 text-accent"
                  />
                  <span>
                    {it.kind === "compressed" && (
                      <>
                        <b className="font-semibold text-primary">
                          Context compressed
                        </b>{" "}
                        , {it.n} old messages summarized (~{it.before} → ~
                        {it.after} tokens); the original history stays fully
                        stored.
                      </>
                    )}
                    {it.kind === "skill" && (
                      <>
                        <b className="font-semibold text-primary">
                          Yui proposed a skill
                        </b>
                        : {it.text}, validate it on the{" "}
                        <b className="font-semibold text-primary">Skill</b> tab
                      </>
                    )}
                  </span>
                </div>
              );
            }
            return (
              <div
                key={`r${i}`}
                className="msg-in rounded-card border border-line-strong border-l-2 border-l-danger bg-danger-soft px-4 py-3 text-body text-secondary"
              >
                {it.text}
              </div>
            );
      })}
    </>
  );
}

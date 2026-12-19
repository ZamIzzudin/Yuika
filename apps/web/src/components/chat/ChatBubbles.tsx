"use client";
// Chat bubble renderer (P2-QUA-1 split dari ChatView.tsx): satu item chat
// = satu cabang render (msg/reasoning/delegation/approval/vault/login/
// takeover/screen/emulator/artifact/noted/compressed/skill/error) +
// kartu fill kredensial + kontrol delegasi (steer/cancel/pause) +
// download artefak. State steer & dlPath lokal bubble (tidak dipakai
// composer). Composer/slash/lampiran/workflow tetap di ChatView.
import { useRef, useState } from "react";
import { apiUrl, authFetch } from "@/lib/api";
import { parseDesignAttachment } from "@/lib/designRef";
import {
  Brain,
  CaretDown,
  ChatTeardropText,
  DownloadSimple,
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
import { toastErr } from "../ui/toast";
import { Markdown } from "../Markdown";
import { Button, StateChip } from "../ui";
import type { ChatItem } from "../ChatView";

/** input nilai rahasia, uncontrolled (nilai hanya dibaca saat
 *  submit lalu input di-clear) + toggle "Save to Vault" (off = run-only).
 *  Nilai dikirim LANGSUNG ke POST /api/vault/fill/:id, tidak pernah masuk
 *  state React / event / chat. */
/** kartu login, dua field (username/password, uncontrolled; dibaca
 *  HANYA saat submit lalu di-clear DOM-side) + Save to Vault + Auto submit.
 *  Nilai dikirim LANGSUNG ke POST /api/login/:id/fill, tidak pernah masuk
 *  state React / event / chat. */
function LoginFillCard({
  requestId,
  origin,
}: {
  requestId: string;
  origin: string;
}) {
  const userRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const [save, setSave] = useState(true);
  const [submit, setSubmit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const clear = () => {
    if (userRef.current) userRef.current.value = "";
    if (passRef.current) passRef.current.value = "";
  };

  const fill = async () => {
    const u = userRef.current?.value ?? "";
    const p = passRef.current?.value ?? "";
    if (!u.trim() || !p || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await authFetch(
        apiUrl(`/api/login/${encodeURIComponent(requestId)}/fill`),
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ user: u, pass: p, save, submit }),
        },
      );
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(b.error ?? `HTTP ${res.status}`);
      }
      // resolved text datang via event login.resolved
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      clear(); // DOM-side clear, nilai tidak tinggal di UI
      setBusy(false);
    }
  };

  const skip = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await authFetch(
        apiUrl(`/api/login/${encodeURIComponent(requestId)}/skip`),
        { method: "POST" },
      );
    } catch {
      /* race dengan deadline, biarkan event resolved yang mengakhiri */
    } finally {
      clear();
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-2">
      <input
        ref={userRef}
        type="text"
        autoComplete="off"
        spellCheck={false}
        placeholder="Username or email"
        className="w-full rounded-md2 border border-line bg-surface px-2.5 py-1.5 text-caption text-primary placeholder:text-dim focus:border-accent focus:outline-none"
      />
      <input
        ref={passRef}
        type="password"
        autoComplete="new-password"
        spellCheck={false}
        placeholder={`Password for ${origin}`}
        className="w-full rounded-md2 border border-line bg-surface px-2.5 py-1.5 text-caption text-primary placeholder:text-dim focus:border-accent focus:outline-none"
        onKeyDown={(e) => {
          if (e.key === "Enter") void fill();
        }}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <label className="flex cursor-pointer items-center gap-1.5 text-caption text-secondary select-none">
          <input
            type="checkbox"
            checked={save}
            onChange={() => setSave(!save)}
            className="accent-current"
          />
          Save to Vault
        </label>
        <label className="flex cursor-pointer items-center gap-1.5 text-caption text-secondary select-none">
          <input
            type="checkbox"
            checked={submit}
            onChange={() => setSubmit(!submit)}
            className="accent-current"
          />
          Submit form
        </label>
      </div>
      {err && (
        <p role="alert" className="text-caption text-danger">
          {err}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => void fill()}>
          Fill login
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => void skip()}
        >
          Skip
        </Button>
      </div>
    </div>
  );
}

function VaultFillCard({ requestId }: { requestId: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [save, setSave] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    const v = ref.current?.value ?? "";
    if (!v.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await authFetch(
        apiUrl(`/api/vault/fill/${encodeURIComponent(requestId)}`),
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ value: v, save }),
        },
      );
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(b.error ?? `HTTP ${res.status}`);
      }
      // resolved text datang via event vault.resolved; clear input segera
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      if (ref.current) ref.current.value = ""; // DOM-side clear (pola rokazo)
      setBusy(false);
    }
  };

  const skip = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await authFetch(
        apiUrl(`/api/vault/fill/${encodeURIComponent(requestId)}/skip`),
        { method: "POST" },
      );
    } catch {
      /* race dengan deadline, biarkan event resolved yang mengakhiri */
    } finally {
      if (ref.current) ref.current.value = "";
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-2">
      <input
        ref={ref}
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder="Paste the secret value"
        className="w-full rounded-md2 border border-line bg-surface px-2.5 py-1.5 font-mono text-caption text-primary placeholder:text-dim focus:border-accent focus:outline-none"
        onKeyDown={(e) => {
          if (e.key === "Enter") void submit();
        }}
      />
      <label className="flex cursor-pointer items-center gap-2 text-caption text-muted select-none">
        <input
          type="checkbox"
          checked={save}
          onChange={(e) => setSave(e.target.checked)}
          className="accent-[var(--c-accent)]"
        />
        Save to Vault (uncheck = use once for this run, deleted when the turn
        ends)
      </label>
      {err && <p className="text-caption text-danger">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => void submit()}
          disabled={busy}
        >
          {busy ? "Sending…" : "Send securely"}
        </Button>
        <Button size="sm" onClick={() => void skip()} disabled={busy}>
          Skip
        </Button>
      </div>
      <p className="text-caption text-dim">
        The value is encrypted and never appears in this chat, the trace, or the
        model context.
      </p>
    </div>
  );
}

function Chevron({ size = 12 }: { size?: number }) {
  return (
    <CaretDown
      size={size}
      aria-hidden
      className="transition-transform ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)]"
    />
  );
}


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
}) {
  const [steerOpenFor, setSteerOpenFor] = useState<string | null>(null);
  const [steerText, setSteerText] = useState("");

  async function sendSteer(childSessionId: string) {
    let text = steerText.trim();
    if (!text) return;
    try {
      const r = await authFetch(apiUrl(`/api/delegations/${childSessionId}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "steer", text }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        toastErr(body.error ?? "could not send the steering note");
        return;
      }
      setSteerOpenFor(null);
      setSteerText("");
    } catch {
      toastErr("could not reach the server");
    }
  }
  async function cancelDelegation(childSessionId: string) {
    try {
      const r = await authFetch(apiUrl(`/api/delegations/${childSessionId}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        toastErr(body.error ?? "could not cancel");
      }
    } catch {
      toastErr("could not reach the server");
    }
  }
  async function pauseDelegation(childSessionId: string, pause: boolean) {
    try {
      const r = await authFetch(apiUrl(`/api/delegations/${childSessionId}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: pause ? "pause" : "resume" }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        toastErr(
          body.error ?? (pause ? "could not pause" : "could not resume"),
        );
      }
    } catch {
      toastErr("could not reach the server");
    }
  }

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
                  <div className="max-w-[80%] rounded-bubble bg-[var(--yui-surface-light)] px-3.5 py-2 leading-relaxed text-body text-onlight">
                    {(() => {
                      // D93: blok [design component attached] dirender sebagai chip
                      // + data collapsed — bukan JSON polos di bubble.
                      const att = parseDesignAttachment(it.text ?? "");
                      return (
                        <>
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
                            <span className="whitespace-pre-wrap break-words">{it.text}</span>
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
                  <div className="col-start-2 px-3 leading-relaxed whitespace-pre-wrap break-words text-body text-primary">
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
              // Fix dev-10: pikiran model streaming (reasoning_content GLM),
              // panggilan 2–9 menit kini "hidup". Kolaps-able; tampilkan ekor
              // (pikiran terbaru) supaya DOM ringan walau reasoning panjang.
              const full = it.text ?? "";
              const shown =
                full.length > 2000 ? `… ${full.slice(-2000)}` : full;
              return (
                <details
                  key={`r${i}`}
                  className="my-0.5 border-l-2 border-line-strong pl-2 text-caption text-muted [&[open]_summary_svg]:rotate-180"
                  open={it.streaming}
                >
                  <summary className="flex cursor-pointer list-none items-center gap-1 text-secondary select-none [&::-webkit-details-marker]:hidden">
                    <Chevron size={10} />
                    <Brain size={12} aria-hidden />
                    Thinking{it.streaming ? "…" : ""}{" "}
                    <span className="text-muted">
                      ({full.length.toLocaleString("en-GB")} chars)
                    </span>
                  </summary>
                  <pre className="mt-1 max-h-[300px] overflow-auto font-mono text-xs break-words whitespace-pre-wrap">
                    {shown}
                  </pre>
                </details>
              );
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
              const path = it.artifactPath ?? "";
              const name = path.split("/").pop() ?? "artifact";
              const ext = name.toLowerCase().split(".").pop() ?? "";
              const isArchive = ["apk", "aab", "ipa", "zip", "tar", "gz", "7z", "exe"].includes(ext);
              const Icon = isArchive ? FileZip : ext === "md" || ext === "markdown" || ext === "mdx" ? FileMd : FileDoc;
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
                        className="shrink-0 text-[#7c5cff]"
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

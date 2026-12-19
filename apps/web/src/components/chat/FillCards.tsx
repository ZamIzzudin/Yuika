"use client";
// Kartu input kredensial (P2-QUA-1 split dari ChatView.tsx via ChatBubbles):
// nilai rahasia UNCONTROLLED — dibaca HANYA saat submit lalu input di-clear,
// dikirim LANGSUNG ke REST fill, tidak pernah masuk state React/event/chat.
import { useRef, useState } from "react";
import { apiUrl, authFetch } from "@/lib/api";
import { CaretDown } from "@phosphor-icons/react";
import { Button } from "../ui";
import { toastErr } from "../ui/toast";

/** input nilai rahasia, uncontrolled (nilai hanya dibaca saat
 *  submit lalu input di-clear) + toggle "Save to Vault" (off = run-only).
 *  Nilai dikirim LANGSUNG ke POST /api/vault/fill/:id, tidak pernah masuk
 *  state React / event / chat. */
/** kartu login, dua field (username/password, uncontrolled; dibaca
 *  HANYA saat submit lalu di-clear DOM-side) + Save to Vault + Auto submit.
 *  Nilai dikirim LANGSUNG ke POST /api/login/:id/fill, tidak pernah masuk
 *  state React / event / chat. */
export function LoginFillCard({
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

export function VaultFillCard({ requestId }: { requestId: string }) {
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

export function Chevron({ size = 12 }: { size?: number }) {
  return (
    <CaretDown
      size={size}
      aria-hidden
      className="transition-transform ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)]"
    />
  );
}


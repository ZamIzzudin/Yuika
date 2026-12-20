"use client";
// AuthGate: the sign-in gate in front of the workspace. Portal-only:
// accounts and signup live in yuika-portal; Yuika has no credential form.
// While the server has no users yet (open mode) children render directly;
// the first user is created by the first portal sign-in, after which
// login is required. The token lives in localStorage (see authFetch).
import { useEffect, useState } from "react";
import { Globe, Key, SignIn } from "@phosphor-icons/react";
import type { AuthStatusT } from "@yuika/contracts";
import { apiUrl, authFetch, clearAuthToken } from "@/lib/api";
import { OrinPortrait } from "./OrinPortrait";
import { HomeSpace } from "./HomeSpace";
import { backToDesktopWelcome, isDesktopShell } from "@/lib/desktop";

/** Baris sign in/out portal, di FOOTER SIDEBAR (selalu terlihat di semua
 *  state workspace/studio; bukan fixed overlay: versi fixed menutupi
 *  tombol Send composer saat logged-out lalu tombol header saat dipindah
 * , FIX 2026-11-08). Selector e2e dipertahankan: aria-label "Sign in",
 *  title "Sign out" + teks email. compact = ikon saja (sidebar kolaps). */
export function AuthPill({ compact = false }: { compact?: boolean }) {
  const [status, setStatus] = useState<AuthStatusT | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const r = await authFetch(apiUrl("/api/auth/me"));
        const s = (await r.json()) as AuthStatusT;
        if (alive) setStatus(s);
      } catch {
        /* offline, pill disembunyikan */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function logout() {
    clearAuthToken();
    await authFetch(apiUrl("/api/auth/logout"), { method: "POST" }).catch(
      () => undefined,
    );
    // reload → AuthGate menilai ulang: ada user terdaftar → gerbang portal-only
    window.location.reload();
  }

  /** SSO: request the authorize URL and send the browser to the portal. */
  async function startPortal() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await authFetch(apiUrl("/api/auth/portal/start"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          redirectUri: `${window.location.origin}/auth/callback`,
        }),
      });
      const body = (await r.json().catch(() => ({}))) as {
        authorizeUrl?: string;
        error?: string;
      };
      if (!r.ok || !body.authorizeUrl)
        throw new Error(body.error ?? "portal sign-in unavailable");
      window.location.href = body.authorizeUrl;
    } catch (err) {
      const { toastErr } = await import("./ui/toast");
      toastErr(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  if (!status) return null;
  const user = status.user; // capture utk narrowing (signedIn flag tak mengecilkan tipe)
  const signedIn = !!user;
  const rowCls =
    "flex w-full cursor-pointer items-center gap-2 rounded-md2 border border-transparent px-2.5 py-2 text-left text-body text-dim transition-colors ease-[var(--ease-inout-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary";
  const iconCls =
    "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md2 border border-transparent text-dim transition-colors ease-[var(--ease-inout-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary";
  if (compact)
    return (
      <button
        onClick={() => (signedIn ? void logout() : void startPortal())}
        disabled={busy}
        aria-label={signedIn ? `Sign out (${user?.email})` : "Sign in"}
        title={signedIn ? "Sign out" : "Sign in via your Yuika Portal account"}
        className={iconCls}
      >
        {signedIn ? (
          <Key size={20} aria-hidden />
        ) : (
          <Globe size={20} aria-hidden />
        )}
      </button>
    );
  if (signedIn)
    return (
      <button
        onClick={() => void logout()}
        aria-label={`Sign out (${user?.email})`}
        title="Sign out"
        className={`${rowCls} truncate`}
      >
        <Key size={20} aria-hidden className="shrink-0" />
        <span className="truncate">{user?.email}</span>
      </button>
    );
  // Mode terbuka: bisa dipakai langsung tanpa login; portal sign-in opsional
  // (user pertama menutup mode terbuka untuk orang lain).
  return (
    <button
      onClick={() => void startPortal()}
      disabled={busy}
      aria-label="Sign in"
      title="Sign in via your Yuika Portal account"
      className={rowCls}
    >
      {busy ? (
        <SignIn size={20} aria-hidden />
      ) : (
        <Globe size={20} aria-hidden />
      )}{" "}
      Sign in
    </button>
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatusT | null>(null);
  const [busy, setBusy] = useState(false);
  // Inside the desktop shell: offer going back to the host/remote onboarding.
  const [desktop, setDesktop] = useState(false);
  useEffect(() => setDesktop(isDesktopShell()), []);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const r = await authFetch(apiUrl("/api/auth/me"));
        const s = (await r.json()) as AuthStatusT;
        if (alive) setStatus(s);
      } catch {
        if (alive)
          setStatus({
            user: null,
            authRequired: false,
            portalUrl: "http://localhost:3100",
          }); // API mati → biarkan app jalan (errornya muncul di data fetch)
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /** SSO: request the authorize URL and send the browser to the portal
   *  (the user just clicks Accept there; no token copying). */
  async function startPortal() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await authFetch(apiUrl("/api/auth/portal/start"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          redirectUri: `${window.location.origin}/auth/callback`,
        }),
      });
      const body = (await r.json().catch(() => ({}))) as {
        authorizeUrl?: string;
        error?: string;
      };
      if (!r.ok || !body.authorizeUrl)
        throw new Error(body.error ?? "portal sign-in unavailable");
      window.location.href = body.authorizeUrl;
    } catch (err) {
      const { toastErr } = await import("./ui/toast");
      toastErr(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  // Server belum menjawab → jangan kedip-kedip (render kosong dulu).
  if (status === null) return <div className="h-dvh w-full bg-canvas" />;

  const gate = status.authRequired && !status.user;

  // Mode terbuka (belum ada user) / sudah valid → lepas children.
  // (Pill sign in/out TIDAK lagi fixed overlay, versi fixed menutupi tombol
  // UI (Send composer / tombol header); kini AuthPill inline di baris tab.)
  if (!gate) return <>{children}</>;

  // Gerbang sign-in: portal-only.
  return (
    <main className="relative flex h-dvh w-full items-center justify-center overflow-hidden bg-canvas px-4">
      {/* oval berlapis ala CharacterStage (identitas visual konsisten) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 max-[1099px]:hidden"
      >
        <div className="absolute top-[44%] left-1/2 h-[560px] max-h-[92vh] w-[92vw] max-w-[1280px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-line/70" />
        <div className="absolute top-[44%] left-1/2 h-[640px] max-h-[96vh] w-[96vw] max-w-[1400px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-dashed border-line/50" />
        <div className="absolute top-[44%] left-1/2 h-[390px] w-[64vw] max-w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-line/80" />
        <div className="absolute top-[44%] left-1/2 h-[460px] w-[76vw] max-w-[1040px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-line/60" />
        <div className="absolute top-[44%] left-1/2 h-[270px] w-[44vw] max-w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-line" />
        <div className="absolute top-[44%] left-1/2 h-[320px] w-[54vw] max-w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-line/80" />
      </div>

      {/* Full-screen zero-g playground: floating mascots can be thrown
        IN FRONT of the oval, BEHIND the sign-in card. Static list: behind
        the gate the API requires a Bearer token (401), no roster fetch. */}
      <HomeSpace fit="viewport" personas={GATE_PERSONAS} />

      <section
        aria-label="Sign in to Yuika"
        className="relative z-10 flex w-full max-w-[360px] flex-col gap-4 rounded-lg2 border border-line bg-surface p-6 shadow-[0_30px_80px_-40px_rgb(0_0_0/.6)]"
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <OrinPortrait state="idle" size={150} personaId="yui-coder" />
          <h1 className="text-title font-semibold text-primary">Let's Start</h1>
          <p className="text-md text-muted">
            Welcome to your agentic persona studio
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void startPortal()}
          className="inline-flex h-9 cursor-pointer select-none items-center justify-center gap-1.5 rounded-md2 border border-accent bg-accent px-4 text-body font-medium text-white transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:border-accent-hover hover:bg-accent-hover disabled:pointer-events-none disabled:opacity-40"
        >
          <Globe size={13} aria-hidden />{" "}
          {busy ? "Redirecting…" : "Sign in with Yuika Portal"}
        </button>
        <p className="text-center text-caption text-faint">
          Don&rsquo;t have an account?{" "}
          <a
            href={status.portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-dim underline-offset-2 transition-colors hover:text-primary hover:underline"
          >
            Sign Up to Yuika Portal
          </a>
        </p>
        {desktop && (
          <button
            type="button"
            onClick={backToDesktopWelcome}
            className="mx-auto rounded-pill border border-line px-4 py-1.5 text-caption text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:border-line-strong hover:text-primary"
          >
            Switch desktop mode
          </button>
        )}
      </section>
    </main>
  );
}

/** Roster default untuk playground gerbang (dekorasi; id+nama display). */
const GATE_PERSONAS = [
  { id: "yui-conductor", name: "Maestro Yui" },
  { id: "yui-planner", name: "Rommel Yui" },
  { id: "yui-analyst", name: "Nighty Yui" },
  { id: "yui-scholar", name: "Pierre Yui" },
  { id: "yui-scribe", name: "Poe Yui" },
  { id: "yui-coder", name: "Hiro Yui" },
  { id: "yui-designer", name: "Picasso Yui" },
  { id: "yui-operator", name: "Neo Yui" },
  { id: "yui-sherlock", name: "Watson Yui" },
  { id: "yui-angelo", name: "Angelo Yui" },
];

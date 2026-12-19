"use client";
import { apiUrl, authFetch } from "@/lib/api";
// MCP panel: workspace trust gate + live connection status + audit tail +
// a curated server catalog (install -> mcp.json, uninstall). Fail-closed:
// installing does NOT connect; the user must Trust it first (toggle above).
// UI: ui/* components + Tailwind + Phosphor icons (docs/DESIGN-SYSTEM.md).
import { useCallback, useEffect, useState } from "react";
import type {
  McpAuditEntry,
  McpCatalogEntry,
  McpServerStatus,
} from "@yuika/contracts";
import {
  ArrowsClockwise,
  ArrowClockwise,
  Check,
  Warning,
  X,
} from "@phosphor-icons/react";
import { SkeletonRows } from "./Skeleton";
import {
  Button,
  Chip,
  ConfirmDialog,
  Dot,
  SectionTitle,
  TextInput,
} from "./ui";
import { toastErr, toastOk } from "./ui/toast";

const RISK_LABEL: Record<
  string,
  { label: string; tone: "ok" | "warn" | "danger" }
> = {
  rendah: { label: "safe", tone: "ok" },
  sedang: { label: "caution", tone: "warn" },
  tinggi: { label: "account access", tone: "danger" },
};

export function McpPanel({ onOpenEmulator }: { onOpenEmulator?: () => void } = {}) {
  const [servers, setServers] = useState<McpServerStatus[]>([]);
  const [audit, setAudit] = useState<McpAuditEntry[]>([]);
  const [catalog, setCatalog] = useState<McpCatalogEntry[]>([]);
  const [query, setQuery] = useState("");
  const [openForm, setOpenForm] = useState<string | null>(null); // id katalog dengan form env terbuka
  const [envVals, setEnvVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [uvx, setUvx] = useState<string | null | "loading">("loading");
  const [uvConfirm, setUvConfirm] = useState(false);
  // Popup konfirmasi uninstall server (dulu: langsung hapus dari mcp.json).
  const [confirmUn, setConfirmUn] = useState<McpCatalogEntry | null>(null);
  const [uvInstalling, setUvInstalling] = useState(false);
  const [uvLog, setUvLog] = useState<string | null>(null);

  // D144: add-on Android emulator — status lingkungan + job setup.
  interface EmuStep {
    id: string;
    label: string;
    status: "pending" | "running" | "ok" | "fail";
    detail?: string;
  }
  interface EmuStatus {
    java: boolean;
    javaVersion: string | null;
    adb: boolean;
    sdkInstalled: boolean;
    sdkRoot: string;
    avds: string[];
    ready: boolean;
    /** KVM tersedia (linux server — prasyarat boot emulator; win/mac true). */
    kvm?: boolean;
    /** Deployment hosted (web server/container) — copy disesuaikan, setup tetap ditawarkan bila KVM ada. */
    hosted?: boolean;
    /** D151: target remote Android container (redroid) host:port — null = lokal AVD. */
    remote?: string | null;
    /** Container remote ter-connect + online. */
    remoteOnline?: boolean;
  }
  interface EmuJob {
    running: boolean;
    steps: EmuStep[];
    logTail: string;
    error: string | null;
  }
  // D154: Flutter SDK — build chain server-side (flutter + JDK + build-tools).
  interface FlStatus {
    installed: boolean;
    path: string | null;
    version: string | null;
    hosted?: boolean;
    job?: FlJob | null;
  }
  interface FlJob {
    running: boolean;
    steps: EmuStep[];
    logTail: string;
    error: string | null;
  }
  const [emuStatus, setEmuStatus] = useState<EmuStatus | null>(null);
  const [emuJob, setEmuJob] = useState<EmuJob | null>(null);
  const [emuConfirm, setEmuConfirm] = useState(false);

  // D148: GitHub CLI (gh) — release build via GitHub Actions.
  interface GhStatus {
    installed: boolean;
    path: string | null;
    version: string | null;
    authenticated: boolean | null;
    /** PAT server MCP GitHub ter-deklarasi → tombol sign-in sinkron tersedia. */
    mcpToken?: boolean;
  }
  const [gh, setGh] = useState<GhStatus | null>(null);
  const [ghConfirm, setGhConfirm] = useState(false);
  const [ghInstalling, setGhInstalling] = useState(false);
  const [ghLog, setGhLog] = useState<string | null>(null);

  // D154: Flutter SDK (status + job + konfirmasi).
  const [fl, setFl] = useState<FlStatus | null>(null);
  const [flConfirm, setFlConfirm] = useState(false);

  // D168: Go + Rust toolchain (pola FlStatus — satu endpoint per toolchain).
  interface ToolStatus {
    installed: boolean;
    path: string | null;
    version: string | null;
    rustcVersion?: string | null;
    hosted?: boolean;
    job?: FlJob | null;
  }
  const [go, setGo] = useState<ToolStatus | null>(null);
  const [goConfirm, setGoConfirm] = useState(false);
  const [rust, setRust] = useState<ToolStatus | null>(null);
  const [rustConfirm, setRustConfirm] = useState(false);

  const refreshTool = useCallback(async (kind: "go" | "rust") => {
    try {
      const res = await authFetch(apiUrl(kind === "go" ? "/api/golang/sdk" : "/api/rust/sdk"));
      const st = (await res.json()) as ToolStatus;
      if (kind === "go") setGo(st);
      else setRust(st);
    } catch {
      /* card diam bila endpoint belum siap */
    }
  }, []);

  useEffect(() => {
    void refreshTool("go");
    void refreshTool("rust");
    const t = setInterval(() => {
      void refreshTool("go");
      void refreshTool("rust");
    }, 15_000);
    return () => clearInterval(t);
  }, [refreshTool]);

  // Poll cepat saat job setup berjalan (download besar).
  const goJobRunning = go?.job?.running === true;
  const rustJobRunning = rust?.job?.running === true;
  useEffect(() => {
    if (!goJobRunning && !rustJobRunning) return;
    const t = setInterval(() => {
      void refreshTool("go");
      void refreshTool("rust");
    }, 3_000);
    return () => clearInterval(t);
  }, [goJobRunning, rustJobRunning, refreshTool]);

  /** Mulai job setup toolchain (POST, konfirmasi UI dulu). */
  async function startToolSetup(kind: "go" | "rust") {
    if (kind === "go") setGoConfirm(false);
    else setRustConfirm(false);
    try {
      const res = await authFetch(apiUrl(kind === "go" ? "/api/golang/sdk" : "/api/rust/sdk"), { method: "POST" });
      if (!res.ok && res.status !== 409) {
        toastErr(kind === "go" ? "failed to start the Go setup job" : "failed to start the Rust setup job");
      }
      void refreshTool(kind);
    } catch {
      toastErr(kind === "go" ? "failed to start the Go setup job" : "failed to start the Rust setup job");
    }
  }

  const refreshFl = useCallback(async () => {
    try {
      const res = await authFetch(apiUrl("/api/flutter/sdk"));
      setFl((await res.json()) as FlStatus);
    } catch {
      /* card diam bila endpoint belum siap */
    }
  }, []);

  useEffect(() => {
    void refreshFl();
    const t = setInterval(() => void refreshFl(), 15_000);
    return () => clearInterval(t);
  }, [refreshFl]);

  // Poll cepat saat job setup berjalan (download besar).
  const flJobRunning = fl?.job?.running === true;
  useEffect(() => {
    if (!flJobRunning) return;
    const t = setInterval(() => void refreshFl(), 3_000);
    return () => clearInterval(t);
  }, [flJobRunning, refreshFl]);

  /** Mulai job setup flutter (POST, konfirmasi UI dulu). */
  async function startFlutterSetup() {
    setFlConfirm(false);
    try {
      const res = await authFetch(apiUrl("/api/flutter/sdk"), { method: "POST" });
      if (!res.ok && res.status !== 409) {
        toastErr("failed to start the Flutter setup job");
      }
      void refreshFl();
    } catch {
      toastErr("failed to start the Flutter setup job");
    }
  }

  const refreshGh = useCallback(async () => {
    try {
      const res = await authFetch(apiUrl("/api/github/cli"));
      setGh((await res.json()) as GhStatus);
    } catch {
      /* card diam bila endpoint belum siap */
    }
  }, []);

  const refreshEmu = useCallback(async () => {
    try {
      const res = await authFetch(apiUrl("/api/emulator/setup"));
      const j = (await res.json()) as { status: EmuStatus; job: EmuJob | null; hosted?: boolean };
      setEmuStatus({ ...j.status, hosted: j.hosted });
      setEmuJob(j.job);
    } catch {
      /* panel tetap hidup bila endpoint emulator belum siap */
    }
  }, []);

  useEffect(() => {
    void refreshEmu();
  }, [refreshEmu]);

  // D148: gh status — poll ringan (auth login dari terminal luar ikut terlihat).
  useEffect(() => {
    void refreshGh();
    const t = setInterval(() => void refreshGh(), 10_000);
    return () => clearInterval(t);
  }, [refreshGh]);

  // Saat job setup berjalan: poll cepat 2 dtk (progress + log step).
  const jobRunning = emuJob?.running === true;
  useEffect(() => {
    if (!jobRunning) return;
    const t = setInterval(() => void refreshEmu(), 2_000);
    return () => clearInterval(t);
  }, [jobRunning, refreshEmu]);

  /** Mulai setup emulator (POST) — UI konfirmasi eksplisit dulu. */
  async function startEmuSetup() {
    setEmuConfirm(false);
    try {
      const res = await authFetch(apiUrl("/api/emulator/setup"), { method: "POST" });
      if (!res.ok) {
        toastErr("setup already running");
        return;
      }
      toastOk("emulator setup started — downloads about 1.5 GB, this can take 5-15 minutes");
      void refreshEmu();
    } catch {
      toastErr("failed to start the setup");
    }
  }

  /** Install gh via winget/brew — konfirmasi eksplisit UI dulu. Install sukses
   *  → auto-sync PAT server MCP GitHub (bila ada) → gh langsung terpakai. */
  async function installGh() {
    setGhConfirm(false);
    setGhInstalling(true);
    setGhLog(null);
    try {
      const res = await authFetch(apiUrl("/api/github/cli"), { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; reason?: string | null; log?: string; synced?: boolean; status?: GhStatus };
      if (res.ok && j.ok) {
        if (j.synced) toastOk("GitHub CLI installed and signed in with the GitHub MCP token. Release builds are ready.");
        else toastOk("GitHub CLI installed. Run gh auth login in a terminal to sign in.");
        if (j.status) setGh(j.status);
      } else {
        toastErr("gh was not detected after the installer; see the card log");
        setGhLog(j.log ?? null);
      }
    } catch {
      toastErr("failed to run the installer");
    } finally {
      setGhInstalling(false);
      void refreshGh();
    }
  }

  /** Login gh pakai PAT server MCP GitHub (card, saat belum login). */
  async function syncGhAuth() {
    try {
      const res = await authFetch(apiUrl("/api/github/cli/auth"), { method: "POST" });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; log?: string; status?: GhStatus; reason?: string };
      if (res.ok && j.ok) {
        toastOk("gh signed in with the GitHub MCP token.");
        if (j.status) setGh(j.status);
      } else if (j.reason === "no-token") {
        toastErr("no GitHub MCP token found; run gh auth login in a terminal");
      } else {
        toastErr("gh login failed; see the card log");
        setGhLog(j.log ?? null);
      }
    } catch {
      toastErr("failed to sync gh auth");
    }
  }

  const refresh = useCallback(async () => {
    try {
      const [s, a, c, rt] = await Promise.all([
        authFetch(apiUrl("/api/mcp/servers")),
        authFetch(apiUrl("/api/mcp/audit?limit=5")),
        authFetch(apiUrl("/api/mcp/catalog")),
        authFetch(apiUrl("/api/mcp/runtime")),
      ]);
      if (s.ok)
        setServers(
          ((await s.json()) as { servers: McpServerStatus[] }).servers,
        );
      if (a.ok)
        setAudit(((await a.json()) as { entries: McpAuditEntry[] }).entries);
      if (c.ok)
        setCatalog(
          ((await c.json()) as { catalog: McpCatalogEntry[] }).catalog,
        );
      if (rt.ok)
        setUvx(
          ((await rt.json()) as { uvxPath: string | null }).uvxPath ?? null,
        );
    } catch {
      /* refresh berikutnya */
    }
  }, []);

  useEffect(() => {
    void refresh();
    // A server's tool list can change at any time (tools/list_changed
    // in core); a light poll keeps the panel fresh.
    const t = setInterval(() => void refresh(), 10_000);
    return () => clearInterval(t);
  }, [refresh]);

  /** One-click install uv (installer resmi astral.sh), konfirmasi eksplisit UI. */
  async function installUv() {
    setUvInstalling(true);
    setUvLog(null);
    try {
      const res = await authFetch(apiUrl("/api/mcp/runtime"), {
        method: "POST",
      });
      const j = (await res.json()) as {
        ok: boolean;
        uvxPath: string | null;
        log: string;
      };
      if (j.ok) {
        setUvx(j.uvxPath ?? "uvx");
        toastOk("uv installed, Python/uvx servers are ready to use.");
      } else {
        toastErr(
          "installer finished but uvx was not detected, try restarting the dev server",
        );
        setUvLog(j.log || null);
      }
      setUvConfirm(false);
    } catch {
      toastErr("failed to run the installer");
    } finally {
      setUvInstalling(false);
    }
  }

  async function toggle(s: McpServerStatus) {
    setBusy(s.name);
    try {
      const res = await authFetch(apiUrl("/api/mcp/servers"), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          server: s.name,
          trusted: !s.trusted,
          denyTools: s.denyTools,
        }),
      });
      if (!res.ok)
        toastErr(
          ((await res.json()) as { error?: string }).error ?? "request failed",
        );
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  /** Try to reconnect a parked/reconnecting server right now. */
  async function retry(name: string) {
    setBusy(name);
    try {
      const res = await authFetch(apiUrl("/api/mcp/servers"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ server: name }),
      });
      if (!res.ok)
        toastErr(
          ((await res.json()) as { error?: string }).error ??
            "reconnect failed",
        );
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  async function install(c: McpCatalogEntry) {
    setBusy(c.id);
    try {
      const res = await authFetch(apiUrl("/api/mcp/install"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ catalogId: c.id, env: envVals }),
      });
      if (!res.ok)
        toastErr(
          ((await res.json()) as { error?: string }).error ?? "request failed",
        );
      else {
        setOpenForm(null);
        setEnvVals({});
        toastOk(`${c.name} added to mcp.json, Trust it to connect.`);
      }
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  async function uninstall(c: McpCatalogEntry) {
    setBusy(c.id);
    try {
      const res = await authFetch(
        apiUrl(`/api/mcp/install?name=${encodeURIComponent(c.id)}`),
        { method: "DELETE" },
      );
      if (!res.ok)
        toastErr(
          ((await res.json()) as { error?: string }).error ?? "request failed",
        );
      else toastOk(`${c.name} removed from mcp.json.`);
      setConfirmUn(null);
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  const declared = new Set(
    servers.filter((s) => s.declared).map((s) => s.name),
  );
  const booting = servers.length === 0 && catalog.length === 0;
  const q = query.trim().toLowerCase();
  const shown = catalog
    .filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.includes(q),
    )
    // Installed servers always sort first.
    .sort((a, b) => Number(declared.has(b.id)) - Number(declared.has(a.id)));

  const rowBtn = "h-7 shrink-0 whitespace-nowrap px-2.5 text-caption";

  return (
    <section aria-label="MCP servers" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <SectionTitle>MCP</SectionTitle>
        <Button
          size="sm"
          onClick={() => void refresh()}
          aria-label="Refresh MCP"
          title="Reload MCP status"
        >
          <ArrowsClockwise size={12} aria-hidden />
        </Button>
      </div>
      {booting ? (
        <SkeletonRows rows={3} />
      ) : (
        <>
          {servers.length === 0 && (
            <p className="text-caption leading-5 text-dim">
              No MCP servers declared, install one from the catalog below.
            </p>
          )}
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {servers.map((s) => (
              <li
                key={s.name}
                className={`flex flex-col gap-2 rounded-lg2 border px-3 py-2.5 ${s.trusted ? "border-accent/30 bg-accent-soft/30" : "border-line bg-surface"}`}
              >
                <div className="flex items-center gap-2">
                  <Dot
                    tone={
                      s.trustStale
                        ? "danger"
                        : s.connected
                        ? "ok"
                        : s.state === "parked"
                          ? "danger"
                          : s.trusted
                            ? "accent"
                            : "muted"
                    }
                    pulse={
                      !s.connected && !s.trustStale && (s.state === "reconnecting" || s.trusted)
                    }
                  />
                  <b className="min-w-0 flex-1 truncate text-body font-semibold text-primary capitalize">
                    {s.name.replaceAll("-", " ")}
                  </b>
                  {(s.state === "parked" || s.state === "reconnecting") && (
                    <Button
                      size="sm"
                      className={rowBtn}
                      disabled={busy === s.name}
                      onClick={() => void retry(s.name)}
                      title="Try reconnecting now"
                    >
                      <ArrowClockwise size={12} aria-hidden />
                    </Button>
                  )}
                  <Button
                    size="sm"
                    className={rowBtn}
                    variant={s.trusted ? "secondary" : "primary"}
                    onClick={() => void toggle(s)}
                    disabled={busy === s.name || (s.trusted && !s.declared)}
                    title={
                      s.trusted
                        ? "Disconnect & revoke trust (fail-closed)"
                        : "Trust this server in the workspace"
                    }
                  >
                    {busy === s.name ? "…" : s.trusted ? "Untrust" : "Trust"}
                  </Button>
                </div>
                <small className="text-caption text-muted">
                  {s.trustStale ? (
                    <span className="text-danger">
                      server changed since trusted, re-trust required
                    </span>
                  ) : s.state === "reconnecting"
                    ? `reconnecting… ${s.nextRetryAt ? `(${Math.max(0, Math.round((s.nextRetryAt - Date.now()) / 1000))}s)` : ""}`
                    : s.state === "parked"
                      ? "parked, 5× failed"
                      : s.connected
                        ? `${s.toolCount} tools`
                        : s.trusted
                          ? "connecting…"
                          : s.declared
                            ? "untrusted"
                            : "not installed"}
                </small>
                {s.trustStale && (
                  <small className="flex items-start gap-1 text-caption leading-4 text-danger">
                    <Warning
                      size={11}
                      aria-hidden
                      className="mt-0.5 shrink-0"
                    />{" "}
                    declaration (command/args) no longer matches what you trusted
                  </small>
                )}
                {s.lastError && s.state !== "connected" && (
                  <small className="flex items-start gap-1 text-caption leading-4 text-danger">
                    <Warning
                      size={11}
                      aria-hidden
                      className="mt-0.5 shrink-0"
                    />{" "}
                    {s.lastError.slice(0, 64)}
                  </small>
                )}
              </li>
            ))}
          </ul>

          <div className="flex flex-col gap-2.5 border-t border-line pt-3">
            <SectionTitle>
              Catalog {booting ? "" : `(${catalog.length})`}
            </SectionTitle>
            {/* D144: add-on Android emulator — setup satu-klik (ala tapflow),
                status siap → tombol buka floating window. */}
            <SectionTitle>Add-ons</SectionTitle>
            <div className="flex flex-wrap items-center gap-2 rounded-md2 border border-line bg-inset px-3 py-2">
              <span className="text-caption font-medium text-secondary">
                Android emulator
              </span>
              {emuStatus === null ? (
                <small className="text-caption text-dim">checking…</small>
              ) : emuJob?.running ? (
                <div className="flex w-full flex-col gap-1.5">
                  {emuJob.steps.map((s) => (
                    <small key={s.id} className="flex items-center gap-1.5 text-caption text-secondary">
                      {s.status === "ok" ? (
                        <Check size={12} weight="bold" aria-hidden className="shrink-0 text-success" />
                      ) : s.status === "running" ? (
                        <Dot className="shrink-0 animate-pulse" />
                      ) : s.status === "fail" ? (
                        <X size={12} weight="bold" aria-hidden className="shrink-0 text-danger" />
                      ) : (
                        <span className="w-3 shrink-0" aria-hidden />
                      )}
                      <span className={s.status === "pending" ? "text-dim" : ""}>
                        {s.label}
                        {s.detail ? <span className="text-dim"> — {s.detail}</span> : null}
                      </span>
                    </small>
                  ))}
                  {emuJob.logTail && (
                    <small className="truncate font-mono text-[11px] text-dim">
                      {emuJob.logTail.split("\n").pop()}
                    </small>
                  )}
                  <Button size="sm" onClick={() => void authFetch(apiUrl("/api/emulator/setup/cancel"), { method: "POST" })}>
                    Cancel
                  </Button>
                </div>
              ) : emuStatus.ready ? (
                <>
                  <small className="flex items-center gap-1.5 text-caption text-secondary">
                    <Check size={12} weight="bold" aria-hidden className="text-success" />{" "}
                    {emuStatus.remote
                      ? `ready (remote container ${emuStatus.remote}, ${emuStatus.remoteOnline ? "online" : "offline"})`
                      : `ready, ${emuStatus.avds.length} AVD(s)
                    ${emuStatus.sdkInstalled ? ", one-click SDK" : ""}`}
                  </small>
                  {onOpenEmulator && (
                    <Button size="sm" onClick={onOpenEmulator}>
                      Open Emulator
                    </Button>
                  )}
                </>
              ) : emuJob?.error ? (
                <>
                  <small className="flex-1 truncate text-caption text-danger">
                    setup failed: {emuJob.error}
                  </small>
                  <Button size="sm" onClick={() => setEmuConfirm(true)}>
                    Try again
                  </Button>
                </>
              ) : emuConfirm ? (
                <>
                  <small className="flex-1 text-caption leading-5 text-secondary">
                    {emuStatus.remote ? (
                      <>
                        <b>Install adb for the remote container?</b> Downloads
                        platform-tools (~12 MB) into{" "}
                        <code className="font-mono">~/.yuika/android-sdk</code>. The
                        Android container <code className="font-mono">{emuStatus.remote}</code>{" "}
                        runs as its own service — no JDK, SDK or KVM needed.
                      </>
                    ) : (
                      <>
                        <b>Set up the Android emulator?</b> Installs JDK 17 (Temurin,
                        if missing), the Android SDK (platform-tools, emulator,
                        android-35 system image) into{" "}
                        <code className="font-mono">~/.yuika/android-sdk</code>{" "}
                        and creates the <code className="font-mono">yuika-phone</code>{" "}
                        AVD. About 2 GB of downloads, 5-15 minutes.
                      </>
                    )}
                  </small>
                  <Button size="sm" variant="primary" onClick={() => void startEmuSetup()}>
                    Yes, set up
                  </Button>
                  <Button size="sm" onClick={() => setEmuConfirm(false)}>
                    Cancel
                  </Button>
                </>
              ) : emuStatus.remote ? (
                !emuStatus.adb ? (
                  <>
                    <small className="flex-1 text-caption leading-5 text-dim">
                      Remote Android container <code className="font-mono">{emuStatus.remote}</code>
                      (redroid); this machine just needs adb. One-time setup
                      installs platform-tools (~12 MB), no JDK or SDK.
                    </small>
                    <Button size="sm" onClick={() => setEmuConfirm(true)}>
                      Set up
                    </Button>
                  </>
                ) : emuStatus.remoteOnline ? (
                  <small className="flex-1 text-caption text-success">
                    Remote Android container {emuStatus.remote} connected; use it from the Android tab.
                  </small>
                ) : (
                  <small className="flex-1 text-caption leading-5 text-dim">
                    adb ready; remote container {emuStatus.remote} offline; check the redroid service.
                  </small>
                )
              ) : emuStatus.hosted && emuStatus.kvm === false ? (
                <small className="flex-1 text-caption leading-5 text-secondary">
                  This server has no <code className="font-mono">/dev/kvm</code> —
                  the emulator cannot boot here. Mount it into the container
                  (docker: <code className="font-mono">devices: ["/dev/kvm"]</code>)
                  or run QA on your machine with local Studio.
                </small>
              ) : emuStatus.hosted ? (
                <>
                  <small className="flex-1 text-caption leading-5 text-dim">
                    Not set up. This server can host Android QA (KVM detected) —
                    one-time setup installs JDK + SDK here, about 2 GB.
                  </small>
                  <Button size="sm" onClick={() => setEmuConfirm(true)}>
                    Set up
                  </Button>
                </>
              ) : (
                <>
                  <small className="flex-1 text-caption leading-5 text-dim">
                    Not set up. Drive Android apps on this machine with Watson,
                    Neo or Hiro after a one-time setup.
                  </small>
                  <Button size="sm" onClick={() => setEmuConfirm(true)}>
                    Set up
                  </Button>
                </>
              )}
            </div>
            {/* D148: GitHub CLI — dependency mesin (loop build Actions), pasangan
                MCP server GitHub (issues/PR via PAT). */}
            <div className="flex flex-wrap items-center gap-2 rounded-md2 border border-line bg-inset px-3 py-2">
              <span className="text-caption font-medium text-secondary">
                GitHub CLI
              </span>
              {gh === null ? (
                <small className="text-caption text-dim">checking…</small>
              ) : gh.installed ? (
                <>
                  <small className="flex items-center gap-1.5 text-caption text-secondary">
                    {gh.authenticated === false ? (
                      <Warning size={12} aria-hidden className="shrink-0 text-warning" />
                    ) : (
                      <Check size={12} weight="bold" aria-hidden className="shrink-0 text-success" />
                    )}{" "}
                    {gh.authenticated === false
                      ? "installed, not signed in"
                      : gh.version
                        ? `${gh.version} signed in`
                        : "ready"}
                  </small>
                  {gh.authenticated === false && (
                    gh.mcpToken ? (
                      <Button size="sm" onClick={() => void syncGhAuth()}>
                        Sign in via MCP token
                      </Button>
                    ) : (
                      <small className="text-caption text-dim">
                        connect the GitHub MCP server above (PAT), or run
                        <code className="font-mono"> gh auth login</code> in a terminal
                      </small>
                    )
                  )}
                </>
              ) : ghInstalling ? (
                <small className="text-caption text-muted">
                  installing (winget/brew/tarball)… up to a few minutes
                </small>
              ) : ghConfirm ? (
                <>
                  <small className="flex-1 text-caption leading-5 text-secondary">
                    <b>Install GitHub CLI?</b> Installs <code className="font-mono">gh</code>
                    on this machine — winget (Windows), brew (macOS), or the
                    official tarball (Linux, root-free). Pairs with the
                    GitHub MCP server above: MCP tools drive issues/PRs from chat,
                    the CLI runs the Actions build loop with your own gh login.
                  </small>
                  <Button size="sm" variant="primary" onClick={() => void installGh()}>
                    Yes, install
                  </Button>
                  <Button size="sm" onClick={() => setGhConfirm(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <small className="flex-1 text-caption leading-5 text-dim">
                    Not installed. Needed for release builds via GitHub Actions
                    (push, watch runs, download artifacts).
                  </small>
                  <Button size="sm" onClick={() => setGhConfirm(true)}>
                    Install
                  </Button>
                </>
              )}
              {ghLog && (
                <small className="basis-full whitespace-pre-line text-caption leading-5 text-dim">
                  {ghLog}
                </small>
              )}
            </div>
            {/* D154: Flutter SDK — build chain server-side untuk QA Android di
                redroid (flutter build apk + adb install). */}
            <div className="flex flex-wrap items-center gap-2 rounded-md2 border border-line bg-inset px-3 py-2">
              <span className="text-caption font-medium text-secondary">
                Flutter SDK
              </span>
              {fl === null ? (
                <small className="text-caption text-dim">checking…</small>
              ) : fl.job?.running ? (
                <div className="flex w-full flex-col gap-1.5">
                  {fl.job.steps.map((s) => (
                    <small key={s.id} className="flex items-center gap-1.5 text-caption text-secondary">
                      {s.status === "ok" ? (
                        <Check size={12} weight="bold" aria-hidden className="shrink-0 text-success" />
                      ) : s.status === "running" ? (
                        <Dot className="shrink-0 animate-pulse" />
                      ) : s.status === "fail" ? (
                        <X size={12} weight="bold" aria-hidden className="shrink-0 text-danger" />
                      ) : (
                        <span className="w-3 shrink-0" aria-hidden />
                      )}
                      <span className={s.status === "pending" ? "text-dim" : ""}>
                        {s.label}
                        {s.detail ? <span className="text-dim"> — {s.detail}</span> : null}
                      </span>
                    </small>
                  ))}
                  {fl.job.logTail && (
                    <small className="truncate font-mono text-[11px] text-dim">
                      {fl.job.logTail.split("\n").pop()}
                    </small>
                  )}
                </div>
              ) : fl.installed ? (
                <small className="flex items-center gap-1.5 text-caption text-secondary">
                  <Check size={12} weight="bold" aria-hidden className="text-success" />{" "}
                  {fl.version ? `Flutter ${fl.version} ready for Android builds` : "ready for Android builds"}
                </small>
              ) : fl.job?.error ? (
                <>
                  <small className="flex-1 truncate text-caption text-danger">
                    setup failed: {fl.job.error}
                  </small>
                  <Button size="sm" onClick={() => setFlConfirm(true)}>
                    Try again
                  </Button>
                </>
              ) : fl.hosted ? (
                flConfirm ? (
                  <>
                    <small className="flex-1 text-caption leading-5 text-secondary">
                      <b>Set up the Flutter build chain?</b> Downloads Flutter SDK
                      (~700 MB), JDK 17, and Android build-tools (~1 GB) into
                      <code className="font-mono"> ~/.yuika</code> (root-free, persists
                      across redeploys). First run bootstraps the Dart SDK and can
                      take several minutes.
                    </small>
                    <Button size="sm" variant="primary" onClick={() => void startFlutterSetup()}>
                      Yes, set up
                    </Button>
                    <Button size="sm" onClick={() => setFlConfirm(false)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <small className="flex-1 text-caption leading-5 text-dim">
                      Not installed. Needed to build Android APKs on this server
                      and install them on the Android device for QA.
                    </small>
                    <Button size="sm" onClick={() => setFlConfirm(true)}>
                      Set up
                    </Button>
                  </>
                )
              ) : (
                <small className="flex-1 text-caption leading-5 text-dim">
                  Not detected. Install Flutter locally (flutter.dev) to build
                  Android APKs on this machine.
                </small>
              )}
            </div>
            {/* D168: Go toolchain — server-side CLI/backend/services. */}
            <div className="flex flex-wrap items-center gap-2 rounded-md2 border border-line bg-inset px-3 py-2">
              <span className="text-caption font-medium text-secondary">Go toolchain</span>
              {go === null ? (
                <small className="text-caption text-dim">checking…</small>
              ) : go.job?.running ? (
                <div className="flex w-full flex-col gap-1.5">
                  {go.job.steps.map((s) => (
                    <small key={s.id} className="flex items-center gap-1.5 text-caption text-secondary">
                      {s.status === "ok" ? (
                        <Check size={12} weight="bold" aria-hidden className="shrink-0 text-success" />
                      ) : s.status === "running" ? (
                        <Dot className="shrink-0 animate-pulse" />
                      ) : s.status === "fail" ? (
                        <X size={12} weight="bold" aria-hidden className="shrink-0 text-danger" />
                      ) : (
                        <span className="w-3 shrink-0" aria-hidden />
                      )}
                      <span className={s.status === "pending" ? "text-dim" : ""}>
                        {s.label}
                        {s.detail ? <span className="text-dim"> — {s.detail}</span> : null}
                      </span>
                    </small>
                  ))}
                  {go.job.logTail && (
                    <small className="truncate font-mono text-[11px] text-dim">
                      {go.job.logTail.split("\n").pop()}
                    </small>
                  )}
                </div>
              ) : go.installed ? (
                <small className="flex items-center gap-1.5 text-caption text-secondary">
                  <Check size={12} weight="bold" aria-hidden className="text-success" />{" "}
                  {go.version ? `Go ${go.version} ready for builds` : "ready for builds"}
                </small>
              ) : go.job?.error ? (
                <>
                  <small className="flex-1 truncate text-caption text-danger">setup failed: {go.job.error}</small>
                  <Button size="sm" onClick={() => setGoConfirm(true)}>
                    Try again
                  </Button>
                </>
              ) : go.hosted ? (
                goConfirm ? (
                  <>
                    <small className="flex-1 text-caption leading-5 text-secondary">
                      <b>Set up the Go toolchain?</b> Downloads the latest stable
                      Go archive (~70 MB) into
                      <code className="font-mono"> ~/.yuika</code> (root-free,
                      persists across redeploys).
                    </small>
                    <Button size="sm" variant="primary" onClick={() => void startToolSetup("go")}>
                      Yes, set up
                    </Button>
                    <Button size="sm" onClick={() => setGoConfirm(false)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <small className="flex-1 text-caption leading-5 text-dim">
                      Not installed. Needed to build Go services and CLIs on this
                      server.
                    </small>
                    <Button size="sm" onClick={() => setGoConfirm(true)}>
                      Set up
                    </Button>
                  </>
                )
              ) : (
                <small className="flex-1 text-caption leading-5 text-dim">
                  Not detected. Install Go locally (go.dev/dl) to build Go
                  projects on this machine.
                </small>
              )}
            </div>
            {/* D168: Rust toolchain — server-side CLI/services/wasm. */}
            <div className="flex flex-wrap items-center gap-2 rounded-md2 border border-line bg-inset px-3 py-2">
              <span className="text-caption font-medium text-secondary">Rust toolchain</span>
              {rust === null ? (
                <small className="text-caption text-dim">checking…</small>
              ) : rust.job?.running ? (
                <div className="flex w-full flex-col gap-1.5">
                  {rust.job.steps.map((s) => (
                    <small key={s.id} className="flex items-center gap-1.5 text-caption text-secondary">
                      {s.status === "ok" ? (
                        <Check size={12} weight="bold" aria-hidden className="shrink-0 text-success" />
                      ) : s.status === "running" ? (
                        <Dot className="shrink-0 animate-pulse" />
                      ) : s.status === "fail" ? (
                        <X size={12} weight="bold" aria-hidden className="shrink-0 text-danger" />
                      ) : (
                        <span className="w-3 shrink-0" aria-hidden />
                      )}
                      <span className={s.status === "pending" ? "text-dim" : ""}>
                        {s.label}
                        {s.detail ? <span className="text-dim"> — {s.detail}</span> : null}
                      </span>
                    </small>
                  ))}
                  {rust.job.logTail && (
                    <small className="truncate font-mono text-[11px] text-dim">
                      {rust.job.logTail.split("\n").pop()}
                    </small>
                  )}
                </div>
              ) : rust.installed ? (
                <small className="flex items-center gap-1.5 text-caption text-secondary">
                  <Check size={12} weight="bold" aria-hidden className="text-success" />{" "}
                  {rust.version
                    ? `Rust ${rust.rustcVersion ?? rust.version} ready for builds`
                    : "ready for builds"}
                </small>
              ) : rust.job?.error ? (
                <>
                  <small className="flex-1 truncate text-caption text-danger">setup failed: {rust.job.error}</small>
                  <Button size="sm" onClick={() => setRustConfirm(true)}>
                    Try again
                  </Button>
                </>
              ) : rust.hosted ? (
                rustConfirm ? (
                  <>
                    <small className="flex-1 text-caption leading-5 text-secondary">
                      <b>Set up the Rust toolchain?</b> Installs rustup with the
                      stable toolchain (~400 MB) into
                      <code className="font-mono"> ~/.yuika</code> (root-free,
                      persists across redeploys). First run can take several
                      minutes.
                    </small>
                    <Button size="sm" variant="primary" onClick={() => void startToolSetup("rust")}>
                      Yes, set up
                    </Button>
                    <Button size="sm" onClick={() => setRustConfirm(false)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <small className="flex-1 text-caption leading-5 text-dim">
                      Not installed. Needed to build Rust services, CLIs, and
                      WebAssembly modules on this server.
                    </small>
                    <Button size="sm" onClick={() => setRustConfirm(true)}>
                      Set up
                    </Button>
                  </>
                )
              ) : (
                <small className="flex-1 text-caption leading-5 text-dim">
                  Not detected. Install Rust locally (rustup.rs) to build Rust
                  projects on this machine.
                </small>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-md2 border border-line bg-inset px-3 py-2">
              {uvx === "loading" ? (
                <small className="text-caption text-dim">
                  checking Python runtime (uvx)…
                </small>
              ) : uvx ? (
                <small className="flex items-center gap-1.5 text-caption text-secondary">
                  <Check
                    size={12}
                    weight="bold"
                    aria-hidden
                    className="text-success"
                  />{" "}
                  Python/uvx ready,{" "}
                  <code className="font-mono text-dim">
                    {uvx === "uvx" ? "on PATH" : uvx}
                  </code>
                </small>
              ) : uvInstalling ? (
                <small className="text-caption text-muted">
                  running the official astral.sh installer… (±30–120s)
                </small>
              ) : uvConfirm ? (
                <>
                  <small className="flex-1 text-caption leading-5 text-secondary">
                    <b>Install uv?</b> This runs the official{" "}
                    <code className="font-mono">astral.sh/uv</code> installer on
                    this machine (~30 MB, user profile). Continue?
                  </small>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => void installUv()}
                  >
                    Yes, install
                  </Button>
                  <Button size="sm" onClick={() => setUvConfirm(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <small className="flex-1 text-caption leading-5 text-dim">
                    Python/uvx: not installed, the Git/Time servers need it (the
                    other 18 don't)
                  </small>
                  <Button size="sm" onClick={() => setUvConfirm(true)}>
                    Install uv
                  </Button>
                </>
              )}
            </div>
            {uvLog && (
              <small className="text-caption text-dim">
                installer log: {uvLog}
              </small>
            )}
            <TextInput
              placeholder="Search servers… (web, data, github…)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {booting ? (
              <SkeletonRows rows={5} />
            ) : (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {shown.map((c) => {
                  const isInstalled = declared.has(c.id);
                  const risk = RISK_LABEL[c.risk] ?? RISK_LABEL.rendah!;
                  return (
                    <li
                      key={c.id}
                      className={`flex flex-col gap-2 rounded-lg2 border px-3 py-2.5 ${isInstalled ? "border-accent/30 bg-accent-soft/20" : "border-line bg-surface"}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-body font-semibold text-primary">
                        <div className="flex flex-col">
                          <span>{c.name}</span>
                          {c.runtime === "python" && (
                            <span
                              title={
                                c.setupNote ??
                                "This server is Python-based (uvx)"
                              }
                              className="text-dim text-xs"
                            >
                              (Python/uvx)
                            </span>
                          )}
                        </div>
                        <Chip size="sm" tone={risk.tone}>
                          {risk.label}
                        </Chip>
                      </div>

                      <small className="text-caption leading-5 text-muted">
                        {c.description}
                      </small>
                      {c.runtime === "python" && c.setupNote && (
                        <small className="flex items-start gap-1 text-caption leading-4 text-warn">
                          <Warning
                            size={11}
                            aria-hidden
                            className="mt-0.5 shrink-0"
                          />{" "}
                          {c.setupNote}
                        </small>
                      )}
                      <div className="mt-auto flex items-center justify-end">
                        {isInstalled ? (
                          <Button
                            size="sm"
                            className={rowBtn}
                            onClick={() => setConfirmUn(c)}
                            disabled={busy === c.id}
                            title="Remove from mcp.json (disconnects)"
                          >
                            {busy === c.id ? "…" : "Remove"}
                          </Button>
                        ) : c.runtime === "python" && uvx === null ? (
                          <Button
                            size="sm"
                            className={rowBtn}
                            disabled
                            title={
                              c.setupNote ??
                              "Requires uv (Python), click Install uv above"
                            }
                          >
                            Needs uv
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            className={rowBtn}
                            onClick={() => {
                              setOpenForm(c.id);
                              setEnvVals({});
                            }}
                            disabled={busy === c.id}
                            title={
                              c.envKeys.length > 0
                                ? "Requires API key"
                                : "Install now"
                            }
                          >
                            {c.envKeys.length > 0 ? "Set up…" : "Install"}
                          </Button>
                        )}
                      </div>
                      {openForm === c.id && (
                        <div className="flex flex-col gap-2 border-t border-line pt-2">
                          {c.envKeys.map((k) => (
                            <TextInput
                              key={k.key}
                              type="password"
                              className="w-full"
                              placeholder={`${k.label}${k.required ? " *" : ""}`}
                              value={envVals[k.key] ?? ""}
                              onChange={(e) =>
                                setEnvVals({
                                  ...envVals,
                                  [k.key]: e.target.value,
                                })
                              }
                            />
                          ))}
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => void install(c)}
                              disabled={
                                busy === c.id ||
                                c.envKeys.some(
                                  (k) => k.required && !envVals[k.key]?.trim(),
                                )
                              }
                            >
                              Install
                            </Button>
                            <Button size="sm" onClick={() => setOpenForm(null)}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {/* Popup konfirmasi uninstall server dari mcp.json */}
      <ConfirmDialog
        open={confirmUn !== null}
        title="Remove MCP server"
        message={
          confirmUn && (
            <>
              Remove <b>“{confirmUn.name}”</b> from mcp.json? Active sessions
              using its tools will be disconnected. You can reinstall it from
              the catalog anytime.
            </>
          )
        }
        confirmLabel="Remove server"
        busy={confirmUn !== null && busy === confirmUn.id}
        busyLabel="Removing…"
        onConfirm={() => confirmUn && void uninstall(confirmUn)}
        onClose={() => setConfirmUn(null)}
      />
    </section>
  );
}

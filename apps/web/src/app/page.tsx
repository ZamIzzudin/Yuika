"use client";

import { apiUrl, authFetch, authTokenQuery } from "@/lib/api";
import { backToDesktopWelcome, isDesktopShell } from "@/lib/desktop";
/**
 * Yuika demo shell, orchestrator UI (DEMO-WEEK-1 §2):
 * persona picker → sesi → SSE event stream → render msg/activity/delegation/approval.
 * All types come from @yuika/contracts (no hand-written types).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { PersonaFace } from "@/components/PersonaPicker";
import {
  ArrowsLeftRight,
  CaretDown,
  Gear,
  Plus,
  SidebarSimple,
  SmileyBlank,
  Steps,
} from "@phosphor-icons/react";
import { PersonaStudioView } from "@/components/PersonaStudioView";
import { AuthGate } from "@/components/AuthGate";
import { setShapeOverrides } from "@/components/orinShapes";
import { LogsTab } from "@/components/LogsTab";
import { PersonaPortrait } from "@/components/PersonaPortrait";
import { useMenuAutoClose } from "@/components/ui/menu";
import { HomeView } from "@/components/HomeView";
import { TeamSetupView } from "@/components/TeamSetupView";
import {
  ChatView,
  type ChatItem,
  type WorkflowChatCtx,
} from "@/components/ChatView";
import { ProjectPanel } from "@/components/ProjectPanel";
import { SettingsModal } from "@/components/SettingsModal";
import { RemoteBadge } from "@/components/RemoteBadge";
import {
  ProjectTabs,
  type LiveDelegation,
  type WorkspaceTab,
} from "@/components/TaskDrawer";
import { MAX_DESIGN_REFS, type DesignRefPayload } from "@/lib/designRef";
import { ScreenPip } from "@/components/ScreenPip";
import { EmulatorPip } from "@/components/EmulatorPip";
import { DeviceMobile } from "@phosphor-icons/react";
import { Dot, StateChip, TabPills } from "@/components/ui";
import { toastErr, toastOk } from "@/components/ui/toast";
import { useWorkflowRun } from "@/components/useWorkflowRun";
import type {
  FileNode,
  PersonaInfo,
  PersonaState,
  ProjectInfo,
  ProjectSessionSummary,
  YuiEvent,
} from "@yuika/contracts";

/** D123 (fix): baris messages table → item bubble (user/assistant). Nudge
 *  internal ([sistem]) & konten kosong dibuang; steering user tetap tampil.
 *  D127: baris artefak (tools, hasil write_file {path, bytes}) disisipkan di
 *  posisi seq ASLINYA → kartu download persist setelah reload (dulu kartu
 *  hanya dibangun dari event ekor tail-80 → hilang). Dedupe per path: file
 *  ditulis ulang → update kartu (bytes + revisi), sama seperti path live. */
function messagesToBubbles(
  msgs: Array<{ seq: number; role: string; content: string }>,
  artifacts: Array<{ seq: number; path: string; bytes: number }> = [],
): ChatItem[] {
  type Row =
    | { seq: number; kind: "msg"; role: "user" | "assistant"; text: string }
    | { seq: number; kind: "artifact"; path: string; bytes: number };
  const rows: Row[] = [];
  for (const m of msgs) {
    if (
      (m.role === "user" || m.role === "assistant") &&
      m.content.trim().length > 0 &&
      !(m.role === "user" && m.content.startsWith("[sistem]"))
    ) {
      rows.push({ seq: m.seq, kind: "msg", role: m.role as "user" | "assistant", text: m.content });
    }
  }
  for (const a of artifacts) {
    if (isDocArtifact(a.path)) rows.push({ seq: a.seq, kind: "artifact", path: a.path, bytes: a.bytes });
  }
  rows.sort((a, b) => a.seq - b.seq);
  const out: ChatItem[] = [];
  const at: Record<string, number> = {}; // path → indeks kartu di out
  for (const r of rows) {
    if (r.kind === "msg") {
      out.push({ kind: "msg", role: r.role, text: r.text });
    } else {
      const i = at[r.path];
      if (i === undefined) {
        at[r.path] = out.length;
        out.push({ kind: "artifact", artifactPath: r.path, artifactBytes: r.bytes, artifactRev: 1 });
      } else {
        out[i] = {
          ...out[i]!,
          artifactBytes: r.bytes,
          artifactRev: (out[i]!.artifactRev ?? 1) + 1,
        };
      }
    }
  }
  return out;
}

/** D125: artefak yang tergolong dokumentasi/report → kartu download di chat.
 *  Markdown/teks di mana pun, atau file apa pun di bawah docs/ | reports/.
 *  (File kode dari reports/ sudah di-redirect ke code/ oleh write_file.) */
// D145: hasil build (APK/AAB/IPA/zip) + output build flutter juga artefak.
const DOC_ARTIFACT_EXTS = new Set(["md", "markdown", "mdx", "txt", "apk", "aab", "ipa", "zip", "tar", "gz", "7z", "exe"]);
function isDocArtifact(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, "/").toLowerCase();
  if (norm.startsWith("docs/") || norm.startsWith("reports/")) return true;
  if (norm.startsWith("build/app/outputs/") || norm.startsWith("build/ios/") || norm.startsWith("build/web/")) return true;
  return DOC_ARTIFACT_EXTS.has(norm.split(".").pop() ?? "");
}

/** Prompt saran per persona (pola ConversationPrompts OpenBot, klik = kirim). */
const SUGGESTIONS: Record<string, string[]> = {
  "yui-conductor": [
    "Riset 3 framework JS paling populer, bandingkan singkat, tulis laporan markdown ke reports/",
    "Susun rencana riset kompetitor aplikasi notes, lalu delegasikan",
  ],
  "yui-scholar": [
    "Riset tren AI agent 2025 dari web, tulis poin-poin dengan sumber",
    "Bandingkan SQLite vs Postgres untuk aplikasi lokal-first",
  ],
  "yui-scribe": [
    "Tulis draf laporan mingguan tim (markdown) ke reports/",
    "Ringkas hasil kerja sesi ini jadi memo satu halaman",
  ],
  "yui-coder": [
    "Review packages/core/src/loop.ts dan beri catatan perhatian",
    "Buat skrip kecil untuk memeriksa kontrak event lalu jelaskan",
  ],
};

export default function Home() {
  const [personas, setPersonas] = useState<PersonaInfo[]>([]);
  /** Menu Persona (2026-11, ex-Enhancer/Dungeon), character studio + misi latihan. */
  const [studioOpen, setStudioOpen] = useState(false);
  // Sidebar fold/unfold, persist di localStorage (yui.sidebar: "open" | "folded");
  // layar sempit (<768px) default lipat. Shortcut: Ctrl/Cmd+B.
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Inside the Tauri desktop shell: show the switch-mode button
  // (state set via effect: avoids hydration mismatch vs static prerender).
  const [desktop, setDesktop] = useState(false);
  useEffect(() => setDesktop(isDesktopShell()), []);
  const toggleSidebar = useCallback(() => {
    setSidebarOpen((v) => {
      try {
        localStorage.setItem("yui.sidebar", v ? "folded" : "open");
      } catch {}
      return !v;
    });
  }, []);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("yui.sidebar");
      if (saved === "folded") setSidebarOpen(false);
      else if (!saved && window.innerWidth < 768) setSidebarOpen(false);
    } catch {}
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);
  const [active, setActive] = useState<PersonaInfo | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [personaState, setPersonaState] = useState<PersonaState>("idle");
  const [busy, setBusy] = useState(false);
  const lastEventId = useRef(0);
  // D123 (fix): windowed hydration + "load earlier".
  // oldestSeq = seq pesan tertua yang sudah dimuat (cursor prepend);
  // hasEarlier = masih ada riwayat lebih tua di server.
  const oldestSeq = useRef<number | null>(null);
  const [hasEarlier, setHasEarlier] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  // Guard sinkron: state `loadingEarlier` baru terlihat pada render berikutnya,
  // sedangkan scroll memicu beberapa event per tick → cegah fetch ganda.
  const loadingEarlierRef = useRef(false);
  // D125: artefact card. tool.result TIDAK membawa nama tool (hanya callId)
  // → catat callId write_file dari tool.call, lalu saat result datang buat
  // kartu download bila artefaknya tergolong dokumentasi/report.
  const writeCalls = useRef<Map<string, string>>(new Map());
  // Halaman bubble (pesan) per load + jendela event ekor untuk kartu aksi.
  const HYDRATE_MSGS = 50;
  const HYDRATE_CARD_EVENTS = 80;

 // Project scope ( shell v0): sesi yang dibuat melekat ke project aktif,
 // file-ops & tasklist agent otomatis ter-scope .
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [taskRev, setTaskRev] = useState(0); // naik saat agent menyentuh todo_* → drawer refresh
  // D93: komponen desain di-attach dari canvas (klik kanan) → chip composer
  // chat. Dimiliki di level ini agar hidup lintas tab (Design → Chat).
  const [designRefs, setDesignRefs] = useState<DesignRefPayload[]>([]);

  /** D93: canvas "Attach to chat" → simpan chip, pindah ke tab Chat. */
  const attachDesignToChat = useCallback((refs: DesignRefPayload[]) => {
    setDesignRefs((prev) => [...prev, ...refs].slice(-MAX_DESIGN_REFS));
    setMainTab("chat");
    toastOk(
      refs.length === 1
        ? `Component "${refs[0]!.shapeName}" attached to chat`
        : `${refs.length} components attached to chat`,
    );
  }, []);
  const [mainTab, setMainTab] = useState<WorkspaceTab>("chat");
  // D172: tab Diagram muncul saat file .diagram.json ada di project (poll
  // tree ringan 4s; persona menulis file mid-sesion). diagramPath = file
  // yang diminta lewat klik di tab Files; diagramRev naik saat isi berubah.
  const [hasDiagrams, setHasDiagrams] = useState(false);
  const [diagramPath, setDiagramPath] = useState<string | null>(null);
  const [diagramRev, setDiagramRev] = useState(0);
  // Menu auto-close (fix test user #6): dropdown header persona + Sessions.
  const personaMenu = useMenuAutoClose<HTMLDetailsElement>();
  const sessionsMenu = useMenuAutoClose<HTMLDetailsElement>();
 // follow-up: floating shared screen, melayang di atas SEMUA tab.
  const [pip, setPip] = useState<{
    projectId: string;
    personaId: string;
  } | null>(null);
  // D143: floating window Emulator (bukan tab) — ala browser PIP.
  const [emuPip, setEmuPip] = useState(false);
  const [projSessions, setProjSessions] = useState<ProjectSessionSummary[]>([]);
  const [booted, setBooted] = useState(false); // skeleton hanya selama fetch awal
 // (Team Assembly): roster project aktif (siapa yang boleh dipakai).
  const [rosterIds, setRosterIds] = useState<string[]>([]);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const loadProjects = useCallback(async () => {
    try {
      const r = await authFetch(apiUrl("/api/projects"));
      if (!r.ok) return;
      const d = (await r.json()) as { projects: ProjectInfo[] };
      setProjects(d.projects);
      setActiveProjectId((cur) =>
        cur && d.projects.some((p) => p.id === cur) ? cur : null,
      );
    } catch {
      /* biarkan kosong */
    } finally {
      setBooted(true);
    }
  }, []);

  useEffect(() => {
 // TIDAK ada restore project terakhir, aplikasi selalu dibuka
    // di halaman HOME (typing + kartu project). Freespace dihapus.
    void loadProjects();
  }, [loadProjects]);

  const loadPersonas = useCallback(() => {
    return authFetch(apiUrl("/api/personas"))
      .then((r) => (r.ok ? r.json() : { personas: [] }))
      .then((d: { personas: PersonaInfo[] }) =>
        setPersonas(Array.isArray(d.personas) ? d.personas : []),
      )
      .catch(console.error);
  }, []);

  useEffect(() => {
    void loadPersonas();
  }, [loadPersonas]);

  // Override wujud persona (menu Persona): muat sekali, setShapeOverrides
  // membuat SEMUA PersonaFace/OrinPortrait reaktif (module-store + listener).
  useEffect(() => {
    authFetch(apiUrl("/api/personas/shapes"))
      .then((r) => (r.ok ? r.json() : { shapes: [] }))
      .then((d: { shapes: { personaId: string; shape: string }[] }) =>
        setShapeOverrides(
          Object.fromEntries(
            d.shapes.map((s) => [s.personaId, s.shape]),
          ) as Record<string, import("@/components/orinShapes").OrinShapeKey>,
        ),
      )
      .catch(() => undefined);
  }, []);

  // Assistant streaming: delta ditumpuk ke item terakhir; id item disimpan di sini.
  const openAssistant = useRef<number | null>(null);
  /** Teks user terakhir yang dikirim optimistik (bubble sudah dirender):
   * event user.message yang sama TIDAK menambah bubble kedua. */
  const pendingUser = useRef<string | null>(null);
  // Reasoning streaming (fix dev-10): item sendiri, kolaps-able.
  const openReasoning = useRef<number | null>(null);

  const applyEvent = useCallback((e: YuiEvent, opts?: { replay?: boolean }) => {
    // Dedupe: SSE replay+live bisa overlap saat reconnect (safety net, server
    // sudah dedupe by id; id monotonic per sesi). Replay (hydration) TIDAK
    // menyentuh kursor SSE - kursor di-set ke id ekor setelah replay.
    if (!opts?.replay) {
      if (e.id <= lastEventId.current) return;
      lastEventId.current = Math.max(lastEventId.current, e.id);
    }
    if (
      e.type !== "message.delta" &&
      e.type !== "reasoning.delta" &&
      e.type !== "delegation.delta"
    ) {
      setTraceTick((t) => t + 1); // delta streaming tak mengubah struktur trace
    }
    switch (e.type) {
      case "turn.started":
        setBusy(true);
        break;
      case "user.message": {
        // fix 2026-11 (bubble user hilang di riwayat): event ini kini ikut
        // replay; live-path sudah menampilkan bubble optimistik → dedupe.
        const p = pendingUser.current;
        if (p !== null && (e.text === p || e.text === `[arahan user, mid-turn] ${p}`)) {
          pendingUser.current = null;
          break;
        }
        setItems((prev) => [...prev, { kind: "msg", role: "user", text: e.text }]);
        break;
      }
      case "message.delta":
        setItems((prev) => {
          const idx = openAssistant.current;
          if (idx !== null && prev[idx]?.kind === "msg") {
            const next = [...prev];
            next[idx] = {
              ...next[idx]!,
              text: (next[idx]!.text ?? "") + e.delta,
            };
            return next;
          }
          openAssistant.current = prev.length;
          return [
            ...prev,
            { kind: "msg", role: "assistant", text: e.delta, streaming: true },
          ];
        });
        break;
      case "message.done":
        setItems((prev) => {
          const idx = openAssistant.current;
          openAssistant.current = null;
          // reasoning stream juga selesai saat jawaban final mulai
          const rIdx = openReasoning.current;
          openReasoning.current = null;
          let next = prev;
          if (
            rIdx !== null &&
            prev[rIdx]?.kind === "reasoning" &&
            prev[rIdx]?.streaming
          ) {
            next = [...prev];
            next[rIdx] = { ...next[rIdx]!, streaming: false };
          }
          if (idx !== null && prev[idx]?.kind === "msg") {
            if (next === prev) next = [...prev];
            next[idx] = { ...next[idx]!, streaming: false };
            return next;
          }
          return next;
        });
        break;
      case "reasoning.delta":
        setItems((prev) => {
          const idx = openReasoning.current;
          if (idx !== null && prev[idx]?.kind === "reasoning") {
            const next = [...prev];
            next[idx] = {
              ...next[idx]!,
              text: (next[idx]!.text ?? "") + e.delta,
            };
            return next;
          }
          openReasoning.current = prev.length;
          return [
            ...prev,
            { kind: "reasoning", text: e.delta, streaming: true },
          ];
        });
        break;
      case "tool.call":
        setItems((prev) => [
          ...prev,
          {
            kind: "activity",
            name: e.name,
            callId: e.callId,
            detail: short(JSON.stringify(e.args)),
            done: false,
          },
        ]);
        if (e.name.startsWith("todo_")) setTaskRev((r) => r + 1); // drawer tasklist refresh
        // D125/D127: catat write_file (result tak membawa nama tool) utk kartu
        // artefak. Hanya event LIVE - hydration membangun kartu dari tool rows
        // messages table (persist), replay ekor tidak (hindari kartu ganda).
        if (!opts?.replay && (e.name === "write_file" || e.name === "attach_artifact") && typeof e.args?.path === "string") {
          writeCalls.current.set(e.callId, e.args.path);
        }
        break;
      case "tool.result":
        setItems((prev) => {
          // tutup activity tool.call yang cocok (match via callId, ToolResultEvent tanpa name)
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (next[i]!.kind === "activity" && next[i]!.callId === e.callId) {
              next[i] = {
                ...next[i]!,
                detail: short(JSON.stringify(e.result)),
                isError: e.isError,
                done: true,
              };
              return next;
            }
          }
          return [
            ...prev,
            {
              kind: "activity",
              name: e.callId,
              detail: short(JSON.stringify(e.result)),
              isError: e.isError,
            },
          ];
        });
        // D125/D127: write_file sukses & artefak berkategori dok/report → kartu
        // download di chat (ala artifact ChatGPT/Claude). Dedupe per path: file
        // sama ditulis ulang → update kartu (bytes + revisi), tidak menumpuk.
        // D127: replay ekor TIDAK membuat kartu (sumber persist = tool rows
        // messages table via messagesToBubbles) supaya rev tidak terbump ganda.
        if (!opts?.replay && !e.isError && writeCalls.current.has(e.callId)) {
          writeCalls.current.delete(e.callId);
          const r = e.result as { path?: unknown; bytes?: unknown } | null;
          const p = r && typeof r === "object" && typeof r.path === "string" ? r.path : null;
          const bytes = r && typeof r === "object" && typeof r.bytes === "number" ? r.bytes : undefined;
          if (p && isDocArtifact(p)) {
            setItems((prev) => {
              for (let i = prev.length - 1; i >= 0; i--) {
                if (prev[i]!.kind === "artifact" && prev[i]!.artifactPath === p) {
                  const next = [...prev];
                  next[i] = {
                    ...next[i]!,
                    artifactBytes: bytes,
                    artifactRev: (prev[i]!.artifactRev ?? 1) + 1,
                  };
                  return next;
                }
              }
              return [
                ...prev,
                { kind: "artifact", artifactPath: p, artifactBytes: bytes, artifactRev: 1 },
              ];
            });
          }
        }
        break;
      case "delegation.delta":
        // Fix dev-10: feed live anak → streaming di kartu delegasi (bukan diam).
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (
              next[i]!.kind === "delegation" &&
              next[i]!.childSessionId === e.childSessionId &&
              !next[i]!.text
            ) {
              const buf =
                next[i]!.liveKind === e.kind ? (next[i]!.liveText ?? "") : "";
              let live = buf + e.delta;
              if (live.length > 600) live = live.slice(-600); // ekor saja, ringan
              next[i] = {
                ...next[i]!,
                liveText: live,
                liveKind: e.kind,
                childState: "working",
              };
              break;
            }
          }
          return next;
        });
        break;
      case "delegation.started":
        setItems((prev) => [
          ...prev,
          {
            kind: "delegation",
            personaId: e.personaId,
            childSessionId: e.childSessionId,
            goal: e.goal,
          },
        ]);
        break;
      case "delegation.progress":
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (
              next[i]!.kind === "delegation" &&
              next[i]!.childSessionId === e.childSessionId &&
              !next[i]!.text
            ) {
              next[i] = { ...next[i]!, childState: e.state };
              break;
            }
          }
          return next;
        });
        break;
 // pause/resume → tandai kartu (anak menunggu di batas iterasi).
      case "delegation.paused":
      case "delegation.resumed": {
        const pausedNow = e.type === "delegation.paused";
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (
              next[i]!.kind === "delegation" &&
              next[i]!.childSessionId === e.childSessionId
            ) {
              next[i] = { ...next[i]!, paused: pausedNow };
              break;
            }
          }
          return next;
        });
        break;
      }
      case "delegation.done":
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (
              next[i]!.kind === "delegation" &&
              next[i]!.personaId /* match last open */
            ) {
              if (next[i]!.text) continue; // sudah ada summary → cari yang belum
              next[i] = { ...next[i]!, text: e.summary, childState: "done" };
              break;
            }
          }
          return next;
        });
        break;
      case "persona.state":
        setPersonaState(e.state);
        if (
          e.state === "done" ||
          e.state === "celebrating" ||
          e.state === "error" ||
          e.state === "idle"
        ) {
          setBusy(false);
        }
        break;
      case "takeover.requested":
        setItems((prev) => [
          ...prev,
          {
            kind: "takeover" as const,
            requestId: e.requestId,
            name: e.personaId,
            reason: e.reason,
            tresolved: null,
          },
        ]);
        break;
      case "takeover.resolved":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "takeover" && it.requestId === e.requestId
              ? { ...it, tresolved: e.status }
              : it,
          ),
        );
        break;
      case "login.requested":
 // kartu kredensial, nilai TIDAK PERNAH di event (origin saja).
        setItems((prev) => [
          ...prev,
          {
            kind: "login" as const,
            name: e.personaId,
            loginRequestId: e.requestId,
            loginOrigin: e.origin,
            lresolved: null,
          },
        ]);
        break;
      case "login.resolved":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "login" && it.loginRequestId === e.requestId
              ? { ...it, lresolved: e.status, lsaved: e.saved }
              : it,
          ),
        );
        break;
      case "screen.state":
 // ++: persona membuka browser → bubble "Open Browser".
        // Satu bubble per persona yang DIPAKAI ULANG: sesi baru (mis. user
        // menutup floating window lalu persona buka lagi) memperbarui bubble
        // lama (URL baru), bukan ditumpuk, dan tidak hilang diam-diam.
        if (e.status === "running" || e.status === "starting") {
          setItems((prev) => {
            const i = prev.findIndex(
              (it) => it.kind === "screen" && it.name === e.personaId,
            );
            if (i === -1)
              return [
                ...prev,
                {
                  kind: "screen" as const,
                  name: e.personaId,
                  screenUrl: e.url,
                },
              ];
            const next = [...prev];
            next[i] = { ...next[i]!, screenUrl: e.url };
            return next;
          });
        }
        break;
      case "emulator.state":
        // D144: persona boot/mengemudikan emulator → bubble "Open Emulator"
        // (satu per persona, di-update, tidak menumpuk — pola screen.state).
        if (e.status === "booting" || e.status === "streaming") {
          setItems((prev) => {
            const i = prev.findIndex(
              (it) => it.kind === "emulator" && it.name === e.personaId,
            );
            if (i === -1)
              return [
                ...prev,
                {
                  kind: "emulator" as const,
                  name: e.personaId,
                  emuDevice: e.deviceId,
                  emuAvd: e.avd,
                },
              ];
            const next = [...prev];
            next[i] = { ...next[i]!, emuDevice: e.deviceId, emuAvd: e.avd };
            return next;
          });
        }
        break;
      case "vault.requested":
        setItems((prev) => [
          ...prev,
          {
            kind: "vault" as const,
            requestId: e.requestId,
            name: e.name,
            vkind: e.kind,
            reason: e.reason,
            ...(e.originHint ? { originHint: e.originHint } : {}),
            vresolved: null,
          },
        ]);
        break;
      case "vault.resolved":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "vault" && it.requestId === e.requestId
              ? { ...it, vresolved: e.status, saved: e.saved }
              : it,
          ),
        );
        if (e.status !== "filled") setBusy(false);
        break;
      case "vault.used":
        // transparansi audit: metadata saja (nama, kanal, target)
        setItems((prev) => [
          ...prev,
          {
            kind: "activity" as const,
            name: "vault",
            detail: `used ${e.name} via ${e.channel} → ${e.target}`,
            done: true,
          },
        ]);
        break;
      case "approval.requested":
        setItems((prev) => [
          ...prev,
          {
            kind: "approval",
            requestId: e.requestId,
            name: e.tool,
            reason: e.reason,
            resolved: null,
          },
        ]);
        break;
      case "approval.resolved":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "approval" && it.requestId === e.requestId
              ? {
                  ...it,
                  resolved: e.approved
                    ? ("approved" as const)
                    : ("denied" as const),
                }
              : it,
          ),
        );
        break;
      case "approval.expired":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "approval" && it.requestId === e.requestId
              ? { ...it, resolved: "expired" as const }
              : it,
          ),
        );
        break;
      case "memory.noted":
        setItems((prev) => [
          ...prev,
          { kind: "noted", text: e.note, scope: e.scope },
        ]);
        break;
      case "context.compressed":
 // transparansi, user tahu konteks lama diringkas (riwayat asli utuh).
        setItems((prev) => [
          ...prev,
          {
            kind: "compressed",
            n: e.messagesSummarized,
            before: e.estTokensBefore,
            after: e.estTokensAfter,
          },
        ]);
        break;
      case "skill.proposed":
        setItems((prev) => [
          ...prev,
          { kind: "skill", text: `${e.name}, ${e.description}` },
        ]);
        break;
      case "turn.cancelled":
        setItems((prev) => [
          ...prev,
          {
            kind: "noted",
            text: "turn cancelled, progress & partial output saved",
            scope: "project",
          },
        ]);
        setBusy(false);
        break;
      case "session.error":
        setItems((prev) => [...prev, { kind: "error", text: e.message }]);
        setBusy(false);
        break;
    }
  }, []);

  /** D123 (fix): hydration awal. Bubble user+assistant dari messages table
   *  (halaman ekor) + kartu aksi dari jendela event ekor (approval/delegasi/
   *  screen/...). Kursor SSE di-set ke id event ekor setelah replay supaya
   *  streaming hidup nyambung tanpa menarik seluruh riwayat. */
  const hydrateFromStore = useCallback(
    async (sid: string, isAlive?: () => boolean) => {
      openAssistant.current = null;
      openReasoning.current = null;
      pendingUser.current = null;
      // 1) jendela event ekor: seed kursor SSE + kartu aksi (bubble dilewati).
      let events: YuiEvent[] = [];
      let eventsOk = false;
      try {
        const er = await authFetch(
          apiUrl(`/api/sessions/${sid}/events?limit=${HYDRATE_CARD_EVENTS}`),
        );
        if (er.ok) {
          events = ((await er.json()) as { events: YuiEvent[] }).events;
          eventsOk = true;
        }
      } catch {
        /* fallback: event-sourced via SSE sejak 0 */
      }
      if (isAlive && !isAlive()) return;
      const tailId = events.reduce((m, e) => Math.max(m, e.id), 0);
      // 2) halaman bubble dari messages table (sumber bersih user/assistant).
      let bubbles: ChatItem[] = [];
      let oldest: number | null = null;
      let more = false;
      try {
        const mr = await authFetch(
          apiUrl(`/api/sessions/${sid}/messages?limit=${HYDRATE_MSGS}`),
        );
        if (mr.ok) {
          const md = (await mr.json()) as {
            messages: Array<{ seq: number; role: string; content: string }>;
            tools?: Array<{ seq: number; path: string; bytes: number }>;
            hasMore?: boolean;
            firstSeq?: number;
          };
          oldest = md.firstSeq ?? md.messages[0]?.seq ?? null;
          more = md.hasMore === true;
          bubbles = messagesToBubbles(md.messages, md.tools ?? []);
        }
      } catch {
        /* bubble kosong; SSE replay mengisi bila eventsOk=false */
      }
      if (isAlive && !isAlive()) return;
      oldestSeq.current = oldest;
      setHasEarlier(more);
      // events gagal → jangan set bubble (hindari ganda saat SSE replay sejak 0).
      setItems(eventsOk ? bubbles : []);
      // 3) replay event ekor: kartu aksi SELALU; konten (delta/done/reasoning)
      // hanya yang BELUM masuk messages table, yaitu sesudah message.done
      // terakhir (mis. turn yang masih berjalan saat sesi dibuka). Delta
      // sebelum itu sudah tercakup bubble messages table.
      let lastDone = -1;
      for (let i = 0; i < events.length; i++) {
        if (events[i]!.type === "message.done") lastDone = i;
      }
      for (let i = 0; i < events.length; i++) {
        const e = events[i]!;
        // user.message selalu ada di messages table → jangan gandakan bubble.
        if (e.type === "user.message") continue;
        if (
          (e.type === "message.delta" ||
            e.type === "message.done" ||
            e.type === "reasoning.delta") &&
          i <= lastDone
        ) {
          continue;
        }
        applyEvent(e, { replay: true });
      }
      lastEventId.current = tailId;
    },
    [applyEvent, HYDRATE_MSGS, HYDRATE_CARD_EVENTS],
  );

  /** D123 (fix): muat satu halaman pesan LEBIH TUA lalu prepend (tanpa reset
   *  state - tidak ada render transien kosong yang dulu memicu "blitz"). */
  const loadEarlierMessages = useCallback(async () => {
    if (!sessionId || loadingEarlierRef.current || !hasEarlier) return;
    const before = oldestSeq.current;
    if (before === null) return;
    loadingEarlierRef.current = true;
    setLoadingEarlier(true);
    try {
      const r = await authFetch(
        apiUrl(
          `/api/sessions/${sessionId}/messages?beforeSeq=${before}&limit=${HYDRATE_MSGS}`,
        ),
      );
      if (r.ok) {
        const d = (await r.json()) as {
          messages: Array<{ seq: number; role: string; content: string }>;
          tools?: Array<{ seq: number; path: string; bytes: number }>;
          hasMore: boolean;
          firstSeq?: number;
        };
        const older = messagesToBubbles(d.messages, d.tools ?? []);
        const first = d.firstSeq ?? d.messages[0]?.seq;
        if (typeof first === "number") oldestSeq.current = first;
        setHasEarlier(d.hasMore === true);
        if (older.length > 0) {
          // prepend menggeser indeks: jaga ref streaming tetap menunjuk item yang
          // sama agar delta turn yang sedang jalan tidak nyasar ke bubble lama.
          if (openAssistant.current !== null) openAssistant.current += older.length;
          if (openReasoning.current !== null) openReasoning.current += older.length;
          setItems((prev) => [...older, ...prev]);
        }
      }
    } catch {
      /* biarkan; user bisa klik lagi */
    } finally {
      loadingEarlierRef.current = false;
      setLoadingEarlier(false);
    }
  }, [sessionId, hasEarlier, HYDRATE_MSGS]);

  /** D123 (fix): reset cursor riwayat saat ganti/tutup sesi. */
  const resetHistory = useCallback(() => {
    oldestSeq.current = null;
    loadingEarlierRef.current = false;
    setHasEarlier(false);
    setLoadingEarlier(false);
  }, []);

  // SSE: buka saat sesi ada. DUA jalur pemulihan (bug "UI diam walau trace jalan"):
  //  (a) browser auto-reconnect (CONNECTING), aman, applyEvent dedupe by id;
  //  (b) FATAL (CLOSED, mis. route 500 sesaat / dev recompile), browser TIDAK
  //      reconnect; kita buat ulang EventSource dengan backoff (1s→15s),
  //      ?since=lastEventId → tanpa celah/duplikat.
  useEffect(() => {
    if (!sessionId) return;
    let es: EventSource | null = null;
    let dead = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const open = async () => {
      // D123 (fix): hydration berbasis PESAN (bubble) + event ekor (kartu).
      // Halaman event hanya berisi segelintir pesan karena message.delta
      // dipersist per-chunk; messages table = sumber bersih user/assistant.
      if (lastEventId.current === 0) {
        await hydrateFromStore(sessionId, () => !dead);
      }
      if (dead) return;
      es = new EventSource(
        apiUrl(
          `/api/sessions/${sessionId}/stream?since=${lastEventId.current}${authTokenQuery()}`,
        ),
      );
      es.onmessage = (m) => {
        attempt = 0;
        try {
          applyEvent(JSON.parse(m.data) as YuiEvent);
        } catch (err) {
          console.error("event parse gagal", err);
        }
      };
      es.onerror = () => {
        if (dead || !es) return;
        if (es.readyState === EventSource.CLOSED) {
          es.close();
          const delay = Math.min(1000 * 2 ** attempt++, 15_000);
          timer = setTimeout(open, delay);
        }
        // CONNECTING = auto-retry browser (replay ?since lama; dedupe by id)
      };
    };
    open();
    return () => {
      dead = true;
      if (timer) clearTimeout(timer);
      es?.close();
    };
  }, [sessionId, applyEvent, hydrateFromStore]);

  // Resync saat window kembali fokus: tarik snapshot event sejak lastEventId,
  // menutup celah apa pun yang terlewat (SSE mati saat tab di background, dll).
  useEffect(() => {
    const resync = async () => {
      if (!sessionId) return;
      try {
        const r = await authFetch(
          apiUrl(
            `/api/sessions/${sessionId}/stream?since=${lastEventId.current}&snapshot=1`,
          ),
        );
        if (!r.ok) return;
        const text = await r.text();
        for (const block of text.split("\n\n")) {
          const line = block.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          try {
            applyEvent(JSON.parse(line.slice(6)) as YuiEvent);
          } catch {
            /* blok tidak lengkap */
          }
        }
      } catch {
        /* offline, SSE watchdog akan ambil alih */
      }
    };
    window.addEventListener("focus", resync);
    return () => window.removeEventListener("focus", resync);
  }, [sessionId, applyEvent]);

  async function pick(p: PersonaInfo, projectIdOverride?: string | null) {
    setActive(p);
    setItems([]);
    setPersonaState("idle");
    openAssistant.current = null;
    lastEventId.current = 0;
    writeCalls.current.clear(); // D125: sesi baru → map callId kosong lagi
    resetHistory();
    const projectId =
      projectIdOverride !== undefined ? projectIdOverride : activeProjectId;
    const res = await authFetch(apiUrl("/api/sessions"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ personaId: p.id, projectId: projectId ?? null }),
    });
    const d = (await res.json()) as { sessionId: string };
    setSessionId(d.sessionId);
    if (projectId) void loadProjectSessions(projectId);
  }

 /** roster project aktif (person yang ter-assign, project.yaml). */
  const loadRoster = useCallback(async (pid: string) => {
    try {
      const r = await authFetch(apiUrl(`/api/projects/${pid}/roster`));
      if (!r.ok) return;
      const d = (await r.json()) as { roster: { personaId: string }[] };
      setRosterIds(d.roster.map((e) => e.personaId));
    } catch {
      /* roster opsional */
    }
  }, []);

  // Config → Roster bisa mengubah assignment mid-project → terminal tab gating
  // live (Hiro/Neo di-assign = tab Terminal muncul).
  useEffect(() => {
    const h = () => {
      if (activeProjectId) void loadRoster(activeProjectId);
    };
    window.addEventListener("yui:roster-changed", h);
    return () => window.removeEventListener("yui:roster-changed", h);
  }, [activeProjectId, loadRoster]);

  // D172: scan file tree project utk .diagram.json (tab Diagram gating).
  // Poll 4s ringan — file diagram baru hasil diagram_write persona
  // langsung menampilkan tab; rev naik → DiagramTab refresh isi.
  useEffect(() => {
    if (!activeProjectId) {
      setHasDiagrams(false);
      setDiagramPath(null);
      return;
    }
    let alive = true;
    const scan = async () => {
      try {
        const r = await authFetch(apiUrl(`/api/projects/${activeProjectId}/files`));
        if (!r.ok || !alive) return;
        const j = (await r.json()) as { tree: FileNode[] };
        let found = 0;
        const walk = (nodes: FileNode[] | undefined): void => {
          for (const n of nodes ?? []) {
            if (n.dir) walk(n.children);
            else if (n.relPath.toLowerCase().endsWith(".diagram.json")) found++;
          }
        };
        walk(j.tree);
        if (!alive) return;
        setHasDiagrams((prev) => {
          if (found > 0 && !prev) setDiagramRev((v) => v + 1); // file baru muncul
          return found > 0;
        });
      } catch {
        /* poll berikutnya */
      }
    };
    void scan();
    const t = setInterval(() => void scan(), 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [activeProjectId]);

  // Klien kedua (remote desktop / tab browser lain) mengubah data di host →
  // begitu window aktif lagi, tarik ulang daftar project, sesi project aktif,
  // dan roster. Sesi yang sedang terbuka sudah di-cover resync SSE (fokus).
  useEffect(() => {
    const refresh = () => {
      void loadProjects();
      if (!activeProjectId) return;
      void loadProjectSessions(activeProjectId);
      void loadRoster(activeProjectId);
    };
    const onVis = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [activeProjectId, loadProjects, loadProjectSessions, loadRoster]);

 /** Ganti scope project → : sesi ada → buka terbaru; BELUM ada sesi
   *  → layar Team Assembly (playground), TIDAK lagi auto-buka Conductor. */
  async function pickProject(id: string | null) {
    setActiveProjectId(id);
    setMainTab("chat");
    setStudioOpen(false); // pilih project = keluar dari halaman Persona
    if (!id) {
      resetSession(); // kembali ke halaman HOME
      setProjSessions([]);
      setRosterIds([]);
      return;
    }
    void loadRoster(id);
    const list = await loadProjectSessions(id);
    if (list.length > 0) {
      openSession(list[0]!);
    } else {
      resetSession(); // TeamSetupView (playground assign persona)
    }
  }

  async function loadProjectSessions(
    projectId: string,
  ): Promise<ProjectSessionSummary[]> {
    const res = await authFetch(apiUrl(`/api/sessions?projectId=${projectId}`));
    const d = (await res.json()) as { sessions: ProjectSessionSummary[] };
    setProjSessions(d.sessions);
    return d.sessions;
  }

  /** Buka kembali sesi lama: SSE replay sejak event 0 → percakapan penuh kembali,
   *  turn berikutnya melanjutkan context (history append-only di store). */
  function openSession(s: ProjectSessionSummary) {
    const p = personas.find((x) => x.id === s.personaId) ?? null;
    setActive(p);
    setItems([]);
    setPersonaState("idle");
    openAssistant.current = null;
    lastEventId.current = 0;
    writeCalls.current.clear(); // D125: sesi lain → map callId kosong lagi
    resetHistory();
    setSessionId(s.sessionId);
    setBusy(false);
  }

  /** Kartu delegasi di chat → lompat langsung ke sesi persona anak tersebut. */
  function jumpToSession(sid: string) {
    const s = projSessions.find((x) => x.sessionId === sid);
    if (s) {
      openSession(s);
      setMainTab("chat");
    }
  }

 /** Sesi baru di project aktif (Conductor lead). : Conductor harus
   *  ter-assign, kalau belum, assign dulu (merge roster) lalu buka sesi. */
  async function newProjectSession() {
    if (!activeProjectId) return;
    const lead = personas.find((p) => p.id === "yui-conductor") ?? personas[0];
    if (!lead) return;
    if (!rosterIds.includes(lead.id))
      await assignPersonas(activeProjectId, [lead.id]);
    await pick(lead, activeProjectId);
  }

  function resetSession() {
    setActive(null);
    setSessionId(null);
    setItems([]);
    setPersonaState("idle");
    lastEventId.current = 0;
    openAssistant.current = null;
    resetHistory();
  }

  /** Ganti persona di tengah project (mis. bicara langsung ke spesialis) → sesi baru. */
  async function switchPersona(p: PersonaInfo) {
    if (p.id === active?.id) return;
    await pick(p);
  }

 /** (Team Assembly): assign persona → merge roster (project.yaml).
   *  Dipakai TeamSetupView (playground) + dropdown Sessions. */
  async function assignPersonas(pid: string, personaIds: string[]) {
    const r0 = await authFetch(apiUrl(`/api/projects/${pid}/roster`));
    const d0 = (await r0.json()) as {
      roster: {
        personaId: string;
        role: string;
        phases?: string[];
        mcp?: unknown[];
      }[];
    };
    const known = new Map(personas.map((p) => [p.id, p]));
    const merged = [...d0.roster];
    for (const id of personaIds) {
      if (merged.some((e) => e.personaId === id)) continue;
      const p = known.get(id);
      merged.push({
        personaId: id,
        role: p?.expertise ?? "team",
        phases: [],
        mcp: [],
      });
    }
    const res = await authFetch(apiUrl(`/api/projects/${pid}/roster`), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ roster: merged }),
    });
    if (!res.ok)
      throw new Error(
        (await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`,
      );
    const d = (await res.json()) as { roster: { personaId: string }[] };
    setRosterIds(d.roster.map((e) => e.personaId));
    window.dispatchEvent(new Event("yui:roster-changed"));
  }

  async function unassignPersona(pid: string, personaId: string) {
    const r0 = await authFetch(apiUrl(`/api/projects/${pid}/roster`));
    const d0 = (await r0.json()) as { roster: { personaId: string }[] };
    const res = await authFetch(apiUrl(`/api/projects/${pid}/roster`), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        roster: d0.roster.filter((e) => e.personaId !== personaId),
      }),
    });
    if (!res.ok)
      throw new Error(
        (await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`,
      );
    const d = (await res.json()) as { roster: { personaId: string }[] };
    setRosterIds(d.roster.map((e) => e.personaId));
    window.dispatchEvent(new Event("yui:roster-changed"));
  }

 // tab Terminal hanya muncul bila Hiro/Neo ter-assign, tanpa itu
  // docker tak disiapkan (hemat resource), persis permintaan user.
  // D85: tab dedicated per persona AKTIF (persona yang sedang diajak chat,
  // bukan roster project) — selaras mental model user: Terminal milik Neo/Hiro,
  // Design milik Picasso, Task milik Rommel/Maestro, Team untuk semua
  // persona yang bisa assign (can_spawn non-kosong: Maestro/Rommel/Neo).
  const activeId = active?.id ?? "";
  const showTerminalTab = activeId === "yui-coder" || activeId === "yui-operator";
  const showDesignTab = activeId === "yui-designer";
  // D172: tab Diagram tidak terikat persona (SEMUA persona menulis diagram).
  const showDiagramTab = hasDiagrams;
  const showTaskTab = activeId === "yui-planner" || activeId === "yui-conductor";
  const showTeamTab =
    activeId === "yui-conductor" || activeId === "yui-planner" || activeId === "yui-operator";
  useEffect(() => {
    const gate: Partial<Record<WorkspaceTab, boolean>> = {
      terminal: showTerminalTab,
      design: showDesignTab,
      diagram: showDiagramTab,
      board: showTaskTab,
      team: showTeamTab,
    };
    if (mainTab in gate && !gate[mainTab as WorkspaceTab]) setMainTab("chat");
  }, [mainTab, showTerminalTab, showDesignTab, showDiagramTab, showTaskTab, showTeamTab]);

  async function send(text: string) {
    if (!sessionId) return;
    pendingUser.current = text;
    setItems((prev) => [...prev, { kind: "msg", role: "user", text }]);
    await authFetch(apiUrl(`/api/sessions/${sessionId}/message`), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
  }

 /** tombol Stop, abort turn aktif; progres & parsial tersimpan. */
  async function cancelTurn() {
    if (!sessionId) return;
    await authFetch(apiUrl(`/api/sessions/${sessionId}/cancel`), {
      method: "POST",
    });
  }

  const [settingsOpen, setSettingsOpen] = useState(false);
  // Lazy-config (D49): provider belum diisi di host ini -> buka Settings
  // (section Provider) sekali dengan toast. Poll 401 sampai login selesai.
  useEffect(() => {
    let alive = true;
    void (async () => {
      for (let i = 0; i < 40 && alive; i++) {
        try {
          const r = await authFetch(apiUrl("/api/settings/provider"));
          if (r.status === 401 || r.status === 403) {
            await new Promise((s) => setTimeout(s, 3000));
            continue;
          }
          if (r.ok) {
            const st = (await r.json()) as { baseUrl?: string; model?: string; hasApiKey?: boolean };
            if (alive && (!st.baseUrl || !st.model || !st.hasApiKey)) {
              setSettingsOpen(true);
              toastErr("Provider is not configured. Set base URL, API key and model to start.");
            }
            return;
          }
        } catch {
          /* belum login / api belum siap -> retry */
        }
        await new Promise((s) => setTimeout(s, 3000));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
 // badge compact (sidebar kolaps) memancarkan event → buka Settings.
  useEffect(() => {
    const open = () => setSettingsOpen(true);
    window.addEventListener("yui:open-settings", open);
    return () => window.removeEventListener("yui:open-settings", open);
  }, []);
  // Trace realtime (fix dev-10): naik tiap event SSE, TracePanel refetch
  // trace terstruktur saat itu (debounce), BUKAN polling 3 dtk buta.
  const [traceTick, setTraceTick] = useState(0);
  // Mode approval (fix dev-10): "auto" = write_file & run_command bebas-approval.
  const [approvalMode, setApprovalMode] = useState<"ask" | "auto">("ask");
  useEffect(() => {
    authFetch(apiUrl("/api/settings/approval"))
      .then((r) => r.json())
      .then((d: { mode: "ask" | "auto" }) => setApprovalMode(d.mode ?? "ask"))
      .catch(() => {});
  }, []);
  const toggleApprovalMode = useCallback(() => {
    const next = approvalMode === "auto" ? "ask" : "auto";
    setApprovalMode(next); // optimistic, server persist (survive restart)
    authFetch(apiUrl("/api/settings/approval"), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: next }),
    }).catch(() => setApprovalMode(approvalMode));
  }, [approvalMode]);

  // ── Workflow via composer (user 2026-11-08 tahap 2) ─────────────────────
  // Toggle Workflow Mode (sejajar Hardcore Mode, hanya conductor + project):
  // ON & tanpa run → pesan = brief run baru; run hidup → pesan = steer
  // (apa pun toggle); OFF & tanpa run → chat biasa. Persist di localStorage.
  const wfRun = useWorkflowRun(activeProject?.id ?? null);
  const [wfArmed, setWfArmed] = useState(false);
  useEffect(() => {
    try {
      setWfArmed(window.localStorage.getItem("yui.workflowArmed") === "1");
    } catch {
      /* private mode, default off */
    }
  }, []);
  const toggleWorkflowArmed = useCallback(() => {
    setWfArmed((v) => {
      const next = !v;
      try {
        window.localStorage.setItem("yui.workflowArmed", next ? "1" : "0");
      } catch {
        /* abaikan */
      }
      return next;
    });
  }, []);
  const wfAction = useCallback(
    async (path: string, body?: unknown) => {
      const ok = await wfRun.postAction(path, body);
      if (!ok) toastErr("Workflow action failed");
      return ok;
    },
    [wfRun],
  );
  const wfSend = useCallback(
    async (text: string, mode: "brief" | "steer") => {
      if (!activeProject) return;
      if (mode === "steer") {
        const ok = await wfRun.postAction("/steer", { instruction: text });
        if (!ok) {
          toastErr("Failed to steer the run");
          return;
        }
      } else {
        try {
          const r = await authFetch(
            apiUrl(`/api/projects/${activeProject.id}/workflows/runs`),
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                brief: text,
                ...(sessionId ? { leadSessionId: sessionId } : {}), // chat ini = lead
              }),
            },
          );
          const body = (await r.json()) as { runId?: string; error?: string };
          if (!r.ok || !body.runId)
            throw new Error(body.error ?? "failed to start run");
        } catch (e) {
          toastErr(e instanceof Error ? e.message : "Failed to start run");
          return;
        }
      }
      // pesan user tetap tercatat di thread (brief/steer masuk konteks lead)
      pendingUser.current = text;
      setItems((prev) => [...prev, { kind: "msg", role: "user", text }]);
      void wfRun.loadActive();
    },
    [activeProject, sessionId, wfRun],
  );
  /** Konteks workflow utk ChatView conductor di project (null = chat biasa). */
  const wfCtx: WorkflowChatCtx | null =
    active?.id === "yui-conductor" && activeProject
      ? {
          armed: wfArmed,
          activeRun: wfRun.activeRun,
          lastRun: wfRun.lastRun,
          run: wfRun.run,
          onToggleArmed: toggleWorkflowArmed,
          onAction: wfAction,
          onSendWorkflow: wfSend,
        }
      : null;

  async function approve(
    requestId: string,
    approved: boolean,
    remember = false,
  ) {
    try {
      const res = await authFetch(apiUrl(`/api/approvals/${requestId}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approved, remember }),
      });
      // Fix dev-10 (approval 404): kegagalan resolve TIDAK lagi diam-diam,
      // tampil sebagai item error di chat supaya bisa dilaporkan, bukan kartu
      // yang seolah diabaikan.
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setItems((prev) => [
          ...prev,
          {
            kind: "error",
            text: `Failed to send the approval decision (${res.status}): ${body.error ?? "unknown"}`,
          },
        ]);
      }
    } catch {
      setItems((prev) => [
        ...prev,
        {
          kind: "error",
          text: "Keputusan approval gagal terkirim (jaringan/server), coba lagi.",
        },
      ]);
    }
  }

  return (
    <AuthGate>
      <div className="flex h-screen bg-canvas text-body text-secondary">
        <aside
          className={`flex shrink-0 flex-col border-r border-line bg-sidebar py-3 transition-[width] ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] ${
            sidebarOpen
              ? "w-[272px] overflow-y-auto px-2"
              : "w-14 items-center overflow-hidden px-1"
          }`}
        >
          {sidebarOpen ? (
            <>
              <div className="flex items-center gap-2.5 px-2 pb-4">
                {/* Logo maskot Orin, : klik = kembali ke HOME. */}
                <button
                  type="button"
                  onClick={() => void pickProject(null)}
                  title="Home, all projects"
                  aria-label="Home, all projects"
                  className="flex min-w-0 cursor-pointer items-end gap-2.5 rounded-md2 border border-transparent px-1 py-0.5 text-left"
                >
                  <img
                    src="/android-chrome-192x192.png"
                    alt=""
                    aria-hidden
                    className="size-7 shrink-0 rounded-full"
                  />
                  <span className="flex min-w-0 flex-col">
                    <b className="text-body font-semibold tracking-wide text-primary">
                      Yuika
                    </b>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleSidebar}
                  title="Collapse sidebar (Ctrl+B)"
                  aria-label="Collapse sidebar"
                  className="ml-auto flex size-7 cursor-pointer items-center justify-center rounded-md2 text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary"
                >
                  <SidebarSimple size={16} aria-hidden />
                </button>
              </div>
              <ProjectPanel
                projects={projects.filter((p) => p.kind !== "dungeon")}
                booted={booted}
                activeId={activeProjectId}
                onPick={pickProject}
                onDeleted={(pid) => {
                  // Scope aktif terhapus → kembali ke HOME; selain itu refresh
                  // daftar project + sesi project aktif.
                  void loadProjects();
                  if (activeProjectId === pid) {
                    void pickProject(null);
                  } else if (activeProjectId) {
                    void loadProjectSessions(activeProjectId);
                  }
                }}
              />
              <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
                <button
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-md2 border border-transparent px-2.5 py-2 text-left text-body transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] ${
                    studioOpen
                      ? "bg-hover text-primary"
                      : "text-dim hover:bg-hover hover:text-primary"
                  }`}
                  aria-current={studioOpen ? "page" : undefined}
                  onClick={() => setStudioOpen((v) => !v)}
                >
                  <SmileyBlank size={20} aria-hidden /> Persona
                </button>
                <div className="px-2.5 pb-1">
                  <RemoteBadge />
                </div>
                <button
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md2 border border-transparent px-2.5 py-2 text-left text-body text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary"
                  onClick={() => setSettingsOpen(true)}
                >
                  <Gear size={20} /> Settings
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col items-center gap-1">
                <img
                  src="/android-chrome-192x192.png"
                  alt="Yuika"
                  className="size-7 rounded-full"
                />
                <button
                  type="button"
                  onClick={toggleSidebar}
                  title="Expand sidebar (Ctrl+B)"
                  aria-label="Expand sidebar"
                  className="flex size-9 cursor-pointer items-center justify-center rounded-md2 text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary"
                >
                  <SidebarSimple size={16} aria-hidden />
                </button>
              </div>
              <div className="mt-auto flex flex-col gap-1">
                <button
                  type="button"
                  title="Persona"
                  aria-label="Persona"
                  aria-current={studioOpen ? "page" : undefined}
                  onClick={() => setStudioOpen((v) => !v)}
                  className={`flex size-9 cursor-pointer items-center justify-center rounded-md2 border border-transparent transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] ${
                    studioOpen
                      ? "bg-hover text-primary"
                      : "text-dim hover:bg-hover hover:text-primary"
                  }`}
                >
                  <SmileyBlank size={20} aria-hidden />
                </button>
                {desktop && (
                  <button
                    type="button"
                    title="Switch desktop mode"
                    aria-label="Switch desktop mode"
                    onClick={backToDesktopWelcome}
                    className="flex size-9 cursor-pointer items-center justify-center rounded-md2 border border-transparent text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary"
                  >
                    <ArrowsLeftRight size={20} aria-hidden />
                  </button>
                )}
                <RemoteBadge compact />
                <button
                  type="button"
                  title="Settings"
                  aria-label="Settings"
                  onClick={() => setSettingsOpen(true)}
                  className="flex size-9 cursor-pointer items-center justify-center rounded-md2 border border-transparent text-dim transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:bg-hover hover:text-primary"
                >
                  <Gear size={20} aria-hidden />
                </button>
              </div>
            </>
          )}
        </aside>
        {settingsOpen && (
          <SettingsModal onClose={() => setSettingsOpen(false)} onOpenEmulator={() => setEmuPip(true)} />
        )}
        {/* badge compact sidebar kolaps → buka tab Portal */}
        <main className="flex min-w-0 flex-1 flex-col">
          {studioOpen ? (
            <PersonaStudioView
              personas={personas}
              onPersonaRenamed={() => void loadPersonas()}
              onPersonasChanged={() => void loadPersonas()}
              onBack={() => setStudioOpen(false)}
              onOpenProject={(pid) => {
                setActiveProjectId(pid); // buka ruangan latihan seperti project
                setStudioOpen(false);
              }}
            />
          ) : (
            <>
              {!active ? (
                activeProject ? (
                  <TeamSetupView
                    project={activeProject}
                    personas={personas}
                    assignedIds={rosterIds}
                    onAssign={(pid) => {
                      void assignPersonas(activeProject.id, [pid]).catch((e) =>
                        toastErr(e instanceof Error ? e.message : String(e)),
                      );
                    }}
                    onUnassign={(pid) => {
                      void unassignPersona(activeProject.id, pid).catch((e) =>
                        toastErr(e instanceof Error ? e.message : String(e)),
                      );
                    }}
                    onStart={(p) => void pick(p, activeProject.id)}
                  />
                ) : (
                  <HomeView
                    personas={personas}
                    projects={projects}
                    booted={booted}
                    onOpenProject={(id) => void pickProject(id)}
                    onCreated={(id) => {
                      void loadProjects();
                      void pickProject(id);
                    }}
                  />
                )
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  {/* pills terpusat ala page Persona, grid [1fr_auto_1fr]
                    (kolom tengah pills, kiri/kanan 1fr sama → center sejati). */}
                  <div className="grid flex-none grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 pt-3">
                    {activeId === "yui-operator" ||
                    activeId === "yui-coder" ||
                    activeId === "yui-sherlock" ? (
                      <button
                        type="button"
                        className="flex cursor-pointer items-center gap-1.5 rounded-md2 border border-line bg-control px-2.5 py-1.5 text-caption text-secondary select-none transition-colors hover:border-line-strong hover:text-primary"
                        onClick={() => setEmuPip(true)}
                        title="Open the Android emulator window (devices live on this machine)"
                        aria-label="Open the Android emulator window"
                      >
                        <DeviceMobile size={13} aria-hidden /> Emulator
                      </button>
                    ) : (
                      <span aria-hidden />
                    )}
                    <TabPills
                      ariaLabel="Workspace views"
                      value={mainTab}
                      onChange={(id) => setMainTab(id as WorkspaceTab)}
                      tabs={[
                        {
                          id: "chat",
                          label: (
                            <span className="flex items-center gap-1.5">
                              <PersonaFace personaId={active.id} size={16} />{" "}
                              Chat
                              {items.some(
                                (it) => it.kind === "approval" && !it.resolved,
                              ) && <Dot tone="warn" pulse />}
                              {busy && <Dot tone="accent" pulse />}
                            </span>
                          ),
                        },
                        ...(activeProject
                          ? ([
                              ...(showTeamTab
                                ? [
                                    {
                                      id: "team",
                                      label: (
                                        <span className="flex items-center gap-1.5">
                                          Team
                                          {items.some(
                                            (it) =>
                                              it.kind === "delegation" && !it.text,
                                          ) && <Dot pulse />}
                                        </span>
                                      ),
                                    },
                                  ]
                                : []),
                              { id: "files", label: "Files" },
                              ...(showDiagramTab ? [{ id: "diagram", label: "Diagram" }] : []),
                              ...(showTaskTab ? [{ id: "board", label: "Task" }] : []),
                              ...(showDesignTab ? [{ id: "design", label: "Design" }] : []),
                              ...(showTerminalTab
                                ? [{ id: "terminal", label: "Terminal" }]
                                : []),
                              { id: "config", label: "Config" },
                            ] as const)
                          : []),
                        {
                          id: "trace",
                          label: (
                            <span className="flex items-center gap-1.5">
                              Logs
                              {sessionId && busy && <Dot pulse />}
                            </span>
                          ),
                          title: sessionId
                            ? "Step-by-step trace per turn of this session (tool steps live here, kept out of chat)"
                            : "Start a session to see the trace",
                        },
                      ]}
                    />
                  </div>
                  {/* Satu tab = satu halaman (keputusan user 2026-11-08,
                    revisi ): saat tab lain aktif, chat TERTUTUP penuh dan
                    tab aktif mendapat lebar penuh. Kolom chat tetap ter-mount
                    (disembunyikan CSS, bukan unmount) supaya draft/scroll/
                    streaming tetap valid saat kembali. Penggabungan tab
                    (Board/Tools) menyusul. */}
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div
                      className={
                        mainTab === "chat"
                          ? "flex min-h-0 min-w-0 flex-1 flex-col"
                          : "hidden min-h-0 min-w-0 flex-1 flex-col"
                      }
                    >
                      <header className="relative flex flex-none items-center gap-3 px-4 py-2.5 sm:px-6">
                        <details
                          className="group relative"
                          ref={personaMenu.ref}
                        >
                          <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-pill pl-3 pr-6 py-3 select-none hover:bg-hover [&::-webkit-details-marker]:hidden">
                            <PersonaPortrait
                              name={active.name}
                              state={personaState}
                              personaId={active.id}
                              variant="compact"
                            />
                            <span className="flex min-w-0 flex-col text-left">
                              <b className="text-body font-semibold text-primary">
                                {active.name}
                              </b>
                              <span className="text-caption text-dim capitalize">
                                {active.expertise}
                              </span>
                            </span>
                          </summary>
                          <div className="glass-panel absolute top-full left-0 z-30 mt-1 flex w-64 flex-col gap-px rounded-lg2 p-1 shadow-pop">
                            {(activeProject
                              ? rosterIds.length
                                ? personas.filter((p) =>
                                    rosterIds.includes(p.id),
                                  )
                                : personas // project lama roster kosong: jangan kunci user keluar
                              : personas
                            ).map((p) => (
                              <button
                                key={p.id}
                                aria-current={
                                  p.id === active.id ? "true" : undefined
                                }
                                className={`flex cursor-pointer items-center gap-2 rounded-md2 border border-transparent px-2 py-1.5 text-left text-body transition-colors ${
                                  p.id === active.id
                                    ? "bg-hover text-primary"
                                    : "text-secondary hover:bg-hover"
                                }`}
                                onClick={() => {
                                  void switchPersona(p);
                                  personaMenu.close();
                                }}
                              >
                                <PersonaFace personaId={p.id} size={20} />
                                <span className="flex-1">{p.name}</span>
                                {activeProjectId && (
                                  <small className="text-caption text-dim">
                                    new session
                                  </small>
                                )}
                              </button>
                            ))}
                          </div>
                        </details>
                        {/* Status persona di TENGAH header (tab Sesi digabung ke sini) */}
                        <span className="pointer-events-none absolute left-1/2 -translate-x-1/2">
                          <StateChip state={personaState} />
                        </span>
                        {/* Kanan: dropdown daftar sesi + sesi baru (tab Sesi lama).
                            (Tombol pintu Workflow dihapus 2026-11, menumpuk dgn
                            status persona; tab Team sudah ada di tablist atas.) */}
                        {/* Kanan: dropdown daftar sesi + sesi baru (tab Sesi lama) */}
                        {activeProject && (
                          <details
                            className="group relative ml-auto"
                            ref={sessionsMenu.ref}
                          >
                            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md2 border border-line bg-control px-3 py-1.5 text-caption text-secondary select-none transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:border-line-strong hover:text-primary [&::-webkit-details-marker]:hidden">
                              <CaretDown size={12} aria-hidden /> Sessions
                            </summary>
                            <div className="glass-panel absolute top-full right-0 z-30 mt-1 flex w-[300px] flex-col gap-px rounded-lg2 p-1 shadow-pop">
                              <button
                                className="flex cursor-pointer items-center gap-2 rounded-md2 border border-transparent px-2 py-1.5 text-left text-body text-secondary transition-colors hover:bg-hover hover:text-primary"
                                onClick={() => {
                                  void newProjectSession();
                                  sessionsMenu.close();
                                }}
                              >
                                <Plus
                                  size={13}
                                  weight="bold"
                                  aria-hidden
                                  className="text-accent"
                                />
                                New session (Conductor)
                              </button>
                              {projSessions.length === 0 ? (
                                <small className="px-2 py-1.5 text-caption text-dim">
                                  No other sessions yet.
                                </small>
                              ) : (
                                projSessions.map((ps) => (
                                  <button
                                    key={ps.sessionId}
                                    aria-current={
                                      ps.sessionId === sessionId
                                        ? "true"
                                        : undefined
                                    }
                                    className={`flex cursor-pointer items-center gap-2.5 rounded-md2 border px-2 py-1.5 text-left transition-colors ${
                                      ps.sessionId === sessionId
                                        ? "border-line bg-hover"
                                        : "border-transparent hover:bg-hover"
                                    }`}
                                    onClick={() => {
                                      openSession(ps);
                                      sessionsMenu.close();
                                    }}
                                  >
                                    <PersonaFace
                                      personaId={ps.personaId}
                                      size={18}
                                    />
                                    <span className="flex-1 truncate text-body text-secondary">
                                      {ps.personaName}
                                    </span>
                                    {ps.sessionId === sessionId && (
                                      <Dot tone="accent" className="shrink-0" />
                                    )}
                                  </button>
                                ))
                              )}
                            </div>
                          </details>
                        )}
                      </header>
                      {items.length === 0 ? (
                        <ChatView
                          items={items}
                          sessionKey={sessionId ?? active.id}
                          personaState={personaState}
                          personaId={active.id}
                          personaName={active.name}
                          workflow={wfCtx}
                          projectId={activeProject?.id}
                          onOpenScreen={(pid) => {
                            if (activeProject)
                              setPip({
                                projectId: activeProject.id,
                                personaId: pid,
                              });
                          }}
                          onOpenEmulator={() => setEmuPip(true)}
                          designRefs={designRefs}
                          onRemoveDesignRef={(i) =>
                            setDesignRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearDesignRefs={() => setDesignRefs([])}
                          onSend={send}
                          onCancel={cancelTurn}
                          onApprove={approve}
                          onOpenDelegation={jumpToSession}
                          approvalMode={approvalMode}
                          onToggleApprovalMode={toggleApprovalMode}
                          busy={busy}
                          hasEarlier={hasEarlier}
                          loadingEarlier={loadingEarlier}
                          onLoadEarlier={() => void loadEarlierMessages()}
                          emptySlot={
                            <>
                              <div className="w-[220px]">
                                <PersonaPortrait
                                  name={active.name}
                                  state={personaState}
                                  personaId={active.id}
                                  variant="hero"
                                />
                              </div>
                              <h1 className="text-display font-semibold text-primary">
                                {activeProject
                                  ? `${active.name} leads ${activeProject.name}`
                                  : `${active.name} is ready`}
                              </h1>
                              <p className="max-w-[420px] text-body leading-6 text-muted">
                                {activeProject
                                  ? `Describe the task, ${active.name} will work on it or delegate to the right specialists. All files & tasks stay bound to this project.`
                                  : active.description}
                              </p>
                              {active.id === "yui-conductor" &&
                                activeProject && (
                                  <span className="flex items-center gap-1.5 rounded-lg2 border border-accent/40 bg-accent/5 px-4 py-2.5 text-caption text-muted">
                                    <Steps
                                      size={14}
                                      weight="bold"
                                      aria-hidden
                                      className="shrink-0 text-accent"
                                    />
                                    Need the full team pipeline? Toggle Workflow
                                    Mode beside Hardcore Mode, your next message
                                    starts a structured run. Watch progress in
                                    the Team tab.
                                  </span>
                                )}
                              <div className="mt-2 flex max-w-[560px] flex-wrap justify-center gap-2">
                                {(SUGGESTIONS[active.id] ?? []).map((s) => (
                                  <button
                                    key={s}
                                    className="cursor-pointer rounded-pill border border-line bg-surface px-3 py-1 text-caption text-secondary transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:border-line-strong hover:text-primary"
                                    onClick={() => send(s)}
                                  >
                                    {s}
                                  </button>
                                ))}
                              </div>
                            </>
                          }
                        />
                      ) : (
                        <ChatView
                          items={items}
                          sessionKey={sessionId ?? active.id}
                          personaState={personaState}
                          personaId={active.id}
                          personaName={active.name}
                          workflow={wfCtx}
                          projectId={activeProject?.id}
                          onOpenScreen={(pid) => {
                            if (activeProject)
                              setPip({
                                projectId: activeProject.id,
                                personaId: pid,
                              });
                          }}
                          onOpenEmulator={() => setEmuPip(true)}
                          designRefs={designRefs}
                          onRemoveDesignRef={(i) =>
                            setDesignRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearDesignRefs={() => setDesignRefs([])}
                          onSend={send}
                          onCancel={cancelTurn}
                          onApprove={approve}
                          onOpenDelegation={jumpToSession}
                          approvalMode={approvalMode}
                          onToggleApprovalMode={toggleApprovalMode}
                          busy={busy}
                          hasEarlier={hasEarlier}
                          loadingEarlier={loadingEarlier}
                          onLoadEarlier={() => void loadEarlierMessages()}
                        />
                      )}
                    </div>
                    {mainTab === "trace" && activeProject && (
                      <LogsTab
                        projectId={activeProject.id}
                        sessionId={sessionId}
                        live={traceTick}
                        onBack={() => setMainTab("chat")}
                      />
                    )}
                    {activeProject &&
                      mainTab !== "chat" &&
                      mainTab !== "trace" && (
                        <div className="flex min-h-0 flex-1 flex-col">
                          <ProjectTabs
                            project={activeProject}
                            activeSessionId={sessionId}
                            personas={personas}
                            activeTab={mainTab}
                            rev={taskRev}
                            onDesignAttach={attachDesignToChat}
                            diagramPath={diagramPath}
                            diagramRev={diagramRev}
                            onOpenDiagram={(path) => {
                              setDiagramPath(path);
                              setMainTab("diagram");
                            }}
                            onProjectUpdated={() => void loadProjects()}
                            onDeleted={(pid) => {
                              // Deleted from Config: refresh the list; if the active scope was
                              // deleted, fall back to HOME.
                              void loadProjects();
                              if (activeProjectId === pid)
                                void pickProject(null);
                            }}
                            live={{
                              parentPersonaId: active.id,
                              parentState: personaState,
                              delegations: items
                                .filter((it) => it.kind === "delegation")
                                .map(
                                  (it): LiveDelegation => ({
                                    personaId: it.personaId ?? "yui-scholar",
                                    childSessionId: it.childSessionId ?? "",
                                    goal: it.goal ?? "",
                                    childState: it.childState,
                                    summary: it.text,
                                  }),
                                ),
                            }}
                          />
                        </div>
                      )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
      {/*  follow-up: floating shared screen, di atas SEMUA tab,
          termasuk chat; nonton persona + take/hand over tanpa pindah tab. */}
      {pip && activeProject?.id === pip.projectId && (
        <ScreenPip
          projectId={pip.projectId}
          personaId={pip.personaId}
          personaName={
            personas.find((p) => p.id === pip.personaId)?.name ?? pip.personaId
          }
          onClose={() => setPip(null)}
        />
      )}
      {/* D143: floating window Emulator — Android device di mesin ini,
          fixed ukurannya ke rasio layar device. Persona Watson/Neo/Hiro
          mengemudikan device yang sama lewat tools emulator_*. */}
      {emuPip && <EmulatorPip onClose={() => setEmuPip(false)} />}
    </AuthGate>
  );
}

function short(s: string, n = 140): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}

"use client";

import { apiUrl, authFetch, authTokenQuery } from "@/lib/api";
import { artifactSizesChanged, collectArtifactSizes } from "@/lib/artifactWatch";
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
  type ThinkTurnHistory,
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
import { MAX_SCULPT_REFS, type SculptRefPayload } from "@/lib/sculpt/ref";
import { MAX_DIAGRAM_REFS, type DiagramRefPayload } from "@/lib/diagram/ref";
import { MAX_VIDEO_REFS, type VideoRefPayload } from "@/lib/video/ref";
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
import { SUGGESTIONS } from "@/home/messages";
import { useApplyEvent, type ThinkMark } from "@/home/useApplyEvent";
import { useChatHistory } from "@/home/useChatHistory";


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
  // D203: riwayat waktu per iterasi thinking (historical timing) — batas
  // turn direkam di LEVEL EVENT (useApplyEvent/ThinkMark; transisi busy
  // true→false turn cepat bisa di-batch React). Entri: durasi + jam mulai
  // + ekor prompt user + jumlah karakter reasoning; maks 20 terakhir.
  const [thinkHistory, setThinkHistory] = useState<ThinkTurnHistory[]>([]);
  const thinkHistId = useRef(0);
  const thinkMark = useRef<ThinkMark>({
    start: null,
    items: [],
    onEnd: () => {},
  });
  // mirror items per render (ref dibaca applyEvent saat event tiba —
  // state items pada closure state-setter bisa tertinggal satu batch).
  thinkMark.current.items = items;
  thinkMark.current.onEnd = (startedAt, its) => {
    let tail = "";
    let reasoningChars = 0;
    for (const it of its) {
      if (it.kind === "msg" && it.role === "user" && it.text) tail = it.text;
      if (it.kind === "reasoning") reasoningChars += it.text?.length ?? 0;
    }
    thinkHistId.current += 1;
    setThinkHistory((h) => [
      ...h.slice(-19),
      {
        id: thinkHistId.current,
        startedAt,
        durationMs: Date.now() - startedAt,
        promptTail: tail.slice(-48),
        reasoningChars,
      },
    ]);
  };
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
  // D180: part .sculpt terpilih di viewer → chip composer (paritas D93).
  const [sculptRefs, setSculptRefs] = useState<SculptRefPayload[]>([]);
  // D229: node diagram terpilih di viewer → chip composer (paritas D180).
  const [diagramRefs, setDiagramRefs] = useState<DiagramRefPayload[]>([]);
  // D237: scene video terpilih di tab Video → chip composer (paritas D229).
  const [videoRefs, setVideoRefs] = useState<VideoRefPayload[]>([]);
  const attachVideoToChat = useCallback((refs: VideoRefPayload[]) => {
    setVideoRefs((prev) => [...prev, ...refs].slice(-MAX_VIDEO_REFS));
    setMainTab("chat");
    const n = refs[0]?.sceneIds.length ?? 0;
    toastOk(n === 1 ? "1 scene attached to chat" : `${n} scenes attached to chat`);
  }, []);
  const attachDiagramToChat = useCallback((refs: DiagramRefPayload[]) => {
    setDiagramRefs((prev) => [...prev, ...refs].slice(-MAX_DIAGRAM_REFS));
    setMainTab("chat");
    const n = refs[0]?.nodeIds.length ?? 0;
    toastOk(n === 1 ? "1 node attached to chat" : `${n} nodes attached to chat`);
  }, []);
  const attachSculptToChat = useCallback((refs: SculptRefPayload[]) => {
    setSculptRefs((prev) => [...prev, ...refs].slice(-MAX_SCULPT_REFS));
    setMainTab("chat");
    const n = refs[0]?.partNames.length ?? 0;
    toastOk(n === 1 ? "1 part attached to chat" : `${n} parts attached to chat`);
  }, []);
  const [mainTab, setMainTab] = useState<WorkspaceTab>("chat");
  // D172: tab Diagram muncul saat file .diagram.json ada di project (poll
  // tree ringan 4s; persona menulis file mid-sesion). diagramPath = file
  // yang diminta lewat klik di tab Files; diagramRev naik saat isi berubah.
  const [hasDiagrams, setHasDiagrams] = useState(false);
  const [diagramPath, setDiagramPath] = useState<string | null>(null);
  const [diagramRev, setDiagramRev] = useState(0);
  // D174: tab Sculpt muncul saat file .sculpt ada di project (poll yang
  // sama dengan Diagram — satu request dua flag). sculptPath = aset yang
  // diminta lewat klik .sculpt/.glb di tab Files.
  const [hasSculpts, setHasSculpts] = useState(false);  const [hasVideos, setHasVideos] = useState(false);
  const [sculptPath, setSculptPath] = useState<string | null>(null);
  const [sculptRev, setSculptRev] = useState(0);  // D233: tab Video muncul saat file .video.json ada; rev naik saat isi berubah.
  const [videoRev, setVideoRev] = useState(0);
  const [videoPath, setVideoPath] = useState<string | null>(null);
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

  // Trace realtime (fix dev-10): naik tiap event SSE, TracePanel refetch
  // trace terstruktur saat itu (debounce), BUKAN polling 3 dtk buta.
  // (Dipindah ke atas: setTraceTick dipakai reducer event di home/.)
  const [traceTick, setTraceTick] = useState(0);

  // SSE event → state chat; seluruh dependensi stabil (setter + ref).
  const applyEvent = useApplyEvent(
    lastEventId,
    pendingUser,
    openAssistant,
    openReasoning,
    writeCalls,
    setItems,
    setBusy,
    setPersonaState,
    setTaskRev,
    setTraceTick,
    thinkMark,
  );

  // D123 (fix): hydration awal + windowed "load earlier" (home/useChatHistory).
  const { hydrateFromStore, loadEarlierMessages, resetHistory } =
    useChatHistory({
      sessionId,
      hasEarlier,
      applyEvent,
      refs: {
        lastEventId,
        pendingUser,
        openAssistant,
        openReasoning,
        oldestSeq,
        loadingEarlierRef,
      },
      setItems,
      setHasEarlier,
      setLoadingEarlier,
    });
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
      setHasSculpts(false);      setHasVideos(false);
      setSculptPath(null);      setVideoPath(null);
      return;
    }
    let alive = true;
    // D230: signature size per-kind — persona menulis ulang path sama
    // mid-turn (kerja bertahap) → rev naik → tab Sculpt/Diagram reload
    // isi + viewer me-render ulang (progres terlihat, bukan jebret akhir).
    let prevDiag = new Map<string, number>();
    let prevSculpt = new Map<string, number>();    let prevVideo = new Map<string, number>();
    const scan = async () => {
      try {
        const r = await authFetch(apiUrl(`/api/projects/${activeProjectId}/files`));
        if (!r.ok || !alive) return;
        const j = (await r.json()) as { tree: FileNode[] };
        const diag = collectArtifactSizes(j.tree, ".diagram.json");
        const sculpt = collectArtifactSizes(j.tree, ".sculpt");        const vids = collectArtifactSizes(j.tree, ".video.json");
        const found = diag.size;
        const foundSculpt = sculpt.size;
        if (!alive) return;
        setHasDiagrams((prev) => {
          if (found > 0 && !prev) setDiagramRev((v) => v + 1); // file baru muncul
          return found > 0;
        });
        setHasSculpts((prev) => {
          if (foundSculpt > 0 && !prev) setSculptRev((v) => v + 1); // aset baru muncul
          return foundSculpt > 0;
        });
        // D230: konten berubah di path yang sama (draft → tahap lanjut).
        if (artifactSizesChanged(prevDiag, diag)) {
          if (prevDiag.size > 0) setDiagramRev((v) => v + 1);
          prevDiag = diag;
        }
        if (artifactSizesChanged(prevSculpt, sculpt)) {
          if (prevSculpt.size > 0) setSculptRev((v) => v + 1);
          prevSculpt = sculpt;
        }        // D233: video (file baru muncul / re-write mid-turn).
        setHasVideos((prev) => {
          if (vids.size > 0 && !prev) setVideoRev((v) => v + 1);
          return vids.size > 0;
        });
        if (artifactSizesChanged(prevVideo, vids)) {
          if (prevVideo.size > 0) setVideoRev((v) => v + 1);
          prevVideo = vids;
        }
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
  // D174: tab Sculpt juga tidak terikat persona (aset hasil asset3d_eval).
  const showDiagramTab = hasDiagrams;
  const showSculptTab = hasSculpts;  const showVideoTab = hasVideos;
  const showTaskTab = activeId === "yui-planner" || activeId === "yui-conductor";
  const showTeamTab =
    activeId === "yui-conductor" || activeId === "yui-planner" || activeId === "yui-operator";
  useEffect(() => {
    // gate tab: fitur aktif ATAU INTENSI eksplisit (path di-set oleh
    // onOpen* dari kartu/Files) — tanpa syarat path, poll 4s belum
    // menemukan file baru → tab “video” langsung di-revert ke chat
    // (race D238: klik "Open in Video tab" saat file baru ditulis).
    const gate: Partial<Record<WorkspaceTab, boolean>> = {
      terminal: showTerminalTab,
      design: showDesignTab,
      diagram: showDiagramTab || diagramPath !== null,
      sculpt: showSculptTab || sculptPath !== null,
      video: showVideoTab || videoPath !== null,
      board: showTaskTab,
      team: showTeamTab,
    };
    if (mainTab in gate && !gate[mainTab as WorkspaceTab]) setMainTab("chat");
  }, [mainTab, showTerminalTab, showDesignTab, showDiagramTab, showSculptTab, showVideoTab, showTaskTab, showTeamTab, diagramPath, sculptPath, videoPath]);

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
              ? "w-[272px] px-2"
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
            !active ? (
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
                              ...(showSculptTab ? [{ id: "sculpt", label: "Sculpt" }] : []),...(showVideoTab ? [{ id: "video", label: "Video" }] : []),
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
                          tabActive={mainTab === "chat"}
                          personaState={personaState}
                          personaId={active.id}
                          personaName={active.name}
                          thinkHistory={thinkHistory}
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
                          onOpenVideo={(path) => {
                            setVideoPath(path);
                            setMainTab("video");
                          }}
                          designRefs={designRefs}
                          onRemoveDesignRef={(i) =>
                            setDesignRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearDesignRefs={() => setDesignRefs([])}
                          sculptRefs={sculptRefs}
                          onRemoveSculptRef={(i) =>
                            setSculptRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearSculptRefs={() => setSculptRefs([])}
                          diagramRefs={diagramRefs}
                          onRemoveDiagramRef={(i) =>
                            setDiagramRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearDiagramRefs={() => setDiagramRefs([])}
                          videoRefs={videoRefs}
                          onRemoveVideoRef={(i) =>
                            setVideoRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearVideoRefs={() => setVideoRefs([])}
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
                          tabActive={mainTab === "chat"}
                          personaState={personaState}
                          personaId={active.id}
                          personaName={active.name}
                          thinkHistory={thinkHistory}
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
                          onOpenVideo={(path) => {
                            setVideoPath(path);
                            setMainTab("video");
                          }}
                          designRefs={designRefs}
                          onRemoveDesignRef={(i) =>
                            setDesignRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearDesignRefs={() => setDesignRefs([])}
                          sculptRefs={sculptRefs}
                          onRemoveSculptRef={(i) =>
                            setSculptRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearSculptRefs={() => setSculptRefs([])}
                          diagramRefs={diagramRefs}
                          onRemoveDiagramRef={(i) =>
                            setDiagramRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearDiagramRefs={() => setDiagramRefs([])}
                          videoRefs={videoRefs}
                          onRemoveVideoRef={(i) =>
                            setVideoRefs((prev) => prev.filter((_, j) => j !== i))
                          }
                          onClearVideoRefs={() => setVideoRefs([])}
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
                            onSculptAttach={attachSculptToChat}
                            onDiagramAttach={attachDiagramToChat}
                            onVideoAttach={attachVideoToChat}
                            diagramPath={diagramPath}
                            diagramRev={diagramRev}
                            onOpenDiagram={(path) => {
                              setDiagramPath(path);
                              setMainTab("diagram");
                            }}
                            sculptPath={sculptPath}
                            sculptRev={sculptRev}
                            onOpenSculpt={(path) => {
                              setSculptPath(path);
                              setMainTab("sculpt");
                            }}                            onOpenVideo={(path) => {
                              setVideoPath(path);
                              setMainTab("video");
                            }}
                            videoPath={videoPath}
                            videoRev={videoRev}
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
              )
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

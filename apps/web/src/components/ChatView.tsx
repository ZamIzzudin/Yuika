"use client";
import { apiUrl, authFetch } from "@/lib/api";
import { uploadFile } from "@/lib/upload";
import { buildDesignAttachmentText, type DesignRefPayload } from "@/lib/designRef";
import { buildSculptAttachmentText, type SculptRefPayload } from "@/lib/sculpt/ref";
import { buildDiagramAttachmentText, type DiagramRefPayload } from "@/lib/diagram/ref";
import { buildVideoAttachmentText, type VideoRefPayload } from "@/lib/video/ref";
/**
 * ChatView, pola visual OpenBot (D:\projects\openbot):
 * pesan agent = teks polos + gutter wajah + nama muted; user = bubble terang rata kanan;
 * tool = langkah senyap yang bisa dilipat; delegasi = baris subagent; approval = kartu tenang.
 * Logika event tetap dari page.tsx (semua tipe @yuika/contracts).
 * Tailwind semantik + komponen ui/*, tanpa CSS kustom (docs/DESIGN-SYSTEM.md).
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PersonaState } from "@yuika/contracts";
import {
  Lightning,
  Paperclip,
  PaperPlaneTilt,
  CaretDown,
  Steps,
  Stop,
  ArrowsInLineVertical,
  FileDoc,
  FileMd,
  FileZip,
} from "@phosphor-icons/react";
import { PersonaFace } from "./PersonaPicker";
import { toastErr } from "./ui/toast";
import { Markdown } from "./Markdown";
import { ChatBubbles } from "./chat/ChatBubbles";
import { ComposerAttachChips } from "./chat/ComposerAttachChips";
import { ThinkingWidget, type ThinkTurnHistory } from "./chat/ThinkingLive";
import { Button, StateChip, STATE_LABEL } from "./ui";
import { WorkflowRunBar } from "./WorkflowRunBar";
import type { RunDetail, RunSummary } from "./useWorkflowRun";

/** D130: slug kebab-case → judul manusiawi baris suggestion
 * ("design-canvas-basics" → "Design Canvas Basics"). */
function titleCaseSlug(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Satu composer, makna menurut konteks (keputusan user 2026-11-08 tahap 2):
 *  run hidup → steer · toggle Workflow Mode nyala → brief · selain itu chat biasa. */
export interface WorkflowChatCtx {
  armed: boolean;
  activeRun: RunSummary | null;
  lastRun: RunSummary | null;
  run: RunDetail | null;
  onToggleArmed: () => void;
  onAction: (path: string, body?: unknown) => Promise<boolean>;
  /** Kirim pesan sbg brief run baru / instruksi steer run aktif. */
  onSendWorkflow: (text: string, mode: "brief" | "steer") => Promise<void>;
}

export interface ChatItem {
  kind:
    | "msg"
    | "activity"
    | "delegation"
    | "approval"
    | "vault"
    | "takeover"
    | "login"
    | "screen"
    | "emulator"
    | "error"
    | "noted"
    | "skill"
    | "compressed"
    | "reasoning"
    | "artifact";
  // msg
  role?: "user" | "assistant";
  text?: string;
  streaming?: boolean;
  // reasoning (D203: pikiran streaming — hanya tampil di modal thinking)
  // activity (tool)
  name?: string;
  callId?: string;
  detail?: string;
  isError?: boolean;
  done?: boolean;
  // delegation
  personaId?: string;
  childSessionId?: string;
  goal?: string;
  childState?: PersonaState;
  /** Feed live anak (delegation.delta), streaming saat delegasi berjalan. */
  liveText?: string;
  liveKind?: "text" | "reasoning" | "tool";
 /** anak di-pause, menunggu resume (chip + tombol jadi Resume). */
  paused?: boolean;
  // approval
  requestId?: string;
  reason?: string;
  resolved?: "approved" | "denied" | "expired" | null;
 // vault : kartu protected, nilai TIDAK pernah di item/event;
  // user mengisi via REST fill langsung dari kartu.
  vkind?: "api_key" | "command" | "login";
  originHint?: string;
  saved?: boolean;
  vresolved?: "filled" | "skipped" | "expired" | null;
 // takeover ( SCR-4): persona minta kontrol screen, non-blocking.
  tresolved?: "granted" | "denied" | "expired" | null;
 // login : kartu kredensial, nilai via REST fill saja, TIDAK di item.
  loginRequestId?: string;
  loginOrigin?: string;
  lresolved?: "filled" | "skipped" | "expired" | "failed" | null;
  lsaved?: boolean;
 // screen (++): bubble "persona membuka browser" → Open Browser.
  screenUrl?: string;
  screenOpen?: boolean | null;
 // emulator (D144): bubble "persona boot emulator Android" → Open Emulator.
  emuDevice?: string;
  emuAvd?: string | null;
 // artifact (D125): file dok/report hasil write_file persona → kartu download.
  artifactPath?: string;
  artifactBytes?: number;
  /** ke-n kali file yang sama ditulis ulang (v2, v3, ...) */
  artifactRev?: number;
 // noted (: hasil learn nudge)
  scope?: "user" | "project";
 // compressed (: chip transparansi kompresi konteks)
  n?: number;
  before?: number;
  after?: number;
}

export { STATE_LABEL };
// D203: re-export tipe riwayat waktu thinking (page mengimpor dari sini).
export type { ThinkTurnHistory };

export function ChatView({
  items,
  personaState,
  personaId,
  personaName,
  onSend,
  onCancel,
  onApprove,
  onOpenDelegation,
  busy,
  thinkHistory,
  emptySlot,
  approvalMode,
  onToggleApprovalMode,
  workflow,
  onOpenScreen,
  onOpenEmulator,
  onOpenVideo,
  sessionKey,
  tabActive = true,
  hasEarlier = false,
  loadingEarlier: loadingEarlierProp = false,
  onLoadEarlier,
  designRefs,
  onRemoveDesignRef,
  onClearDesignRefs,
  sculptRefs,
  onRemoveSculptRef,
  onClearSculptRefs,
  diagramRefs,
  onRemoveDiagramRef,
  onClearDiagramRefs,
  videoRefs,
  onRemoveVideoRef,
  onClearVideoRefs,
  projectId,
}: {
  items: ChatItem[];
  personaState: PersonaState;
  personaId: string;
  personaName: string;
  onSend: (text: string) => void;
 /** tombol Stop, batalkan turn aktif (progres tersimpan). */
  onCancel?: () => void;
  /** Konten state kosong (hero + saran), composer tetap tampil, user bisa langsung menulis. */
  emptySlot?: ReactNode;
  onApprove: (requestId: string, approved: boolean, remember?: boolean) => void;
  /** Klik kartu delegasi → buka sesi persona anak (fix 2026-11 user). */
  onOpenDelegation?: (childSessionId: string) => void;
  /** Fix dev-10: mode cepat, "auto" = write_file & run_command bebas-approval. */
  approvalMode?: "ask" | "auto";
  onToggleApprovalMode?: () => void;
  /** Konteks workflow utk composer conductor (null = chat biasa). */
  workflow?: WorkflowChatCtx | null;
  /** Buka floating live screen persona (bubble "Open Browser" + kartu takeover). */
  onOpenScreen?: (personaId: string) => void;
  /** D144: buka floating window Emulator (bubble "Open Emulator"). */
  onOpenEmulator?: () => void;
  /** D238: kartu artefak .video.json → buka tab Video. */
  onOpenVideo?: (path: string) => void;
  /** Identitas sesi utk reset window (ganti sesi → kembali ke 8 terakhir). */
  sessionKey: string;
  /** D178: tab Chat sedang aktif di workspace (kolom chat tetap mounted
   *  saat tab lain aktif). true → auto-scroll ke chat terbaru. */
  tabActive?: boolean;
  busy: boolean;
  /** D203: riwayat waktu per iterasi thinking — direkam page (level
   *  event, tahan batching React); ditampilkan di modal thinking. */
  thinkHistory?: ThinkTurnHistory[];
  /** D123: masih ada riwayat LEBIH TUA di server (windowed hydration).
   *  ChatView memanggil onLoadEarlier saat window lokal habis & user di atas. */
  hasEarlier?: boolean;
  loadingEarlier?: boolean;
  onLoadEarlier?: () => void;
  /** D93: komponen desain di-attach dari canvas → chip composer; saat kirim
   *  snapshot JSON ditanam ke teks pesan (bisa dirujuk persona). */
  designRefs?: DesignRefPayload[];
  onRemoveDesignRef?: (idx: number) => void;
  onClearDesignRefs?: () => void;
  /** D180: part .sculpt terpilih di viewer 3D → chip composer; saat kirim
   *  blok source verbatim part ditanam ke pesan user (persist, dirender
   *  ulang di riwayat via parseSculptAttachment). Paritas D93. */
  sculptRefs?: SculptRefPayload[];
  /** D229: node diagram terpilih → blok JSON ditanam ke pesan (paritas D180). */
  diagramRefs?: DiagramRefPayload[];
  onRemoveDiagramRef?: (idx: number) => void;
  onRemoveSculptRef?: (idx: number) => void;
  onClearSculptRefs?: () => void;
  onClearDiagramRefs?: () => void;
  /** D237: scene video terpilih → blok JSON ditanam ke pesan (paritas D229). */
  videoRefs?: VideoRefPayload[];
  onRemoveVideoRef?: (idx: number) => void;
  onClearVideoRefs?: () => void;
  /** D201: VIEW (PNG user-captured: model/rig/UV) dari tab Sculpt — path
   *  di-upload ke uploads/ sesi, ditanam ke pesan saat dikirim. */
  /** D125: project scope utk download artefact (kartu file dok/report).
   *  Tanpa ini kartu artifact tetap tampil, tombol download disembunyikan. */
  projectId?: string;
}) {
  const [input, setInput] = useState("");
  // ---- D130/D178: suggestion skill "/<slug>" di composer. Popup saat
  // token TERAKHIR diakhiri "/…" (di mana pun posisinya — awal, tengah,
  // atau setelah skill pertama → bisa menumpuk lebih dari satu skill per
  // prompt). "/" bisa juga karakter biasa — abaikan popup, kirim apa adanya;
  // runtime core mem-parse SEMUA token /<slug> yang dikenal & meng-inject
  // body tiap SKILL.md utk turn itu. Pilih (klik/Enter/Tab) → token jadi
  // "/<slug> " (hanya token itu yang diganti, teks lain tetap). Escape
  // menutup sampai token baru dimulai.
  const [slashSkills, setSlashSkills] = useState<Array<{ name: string; description: string }>>([]);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashIdx, setSlashIdx] = useState(0);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const r = await authFetch(apiUrl("/api/skills/bindings"));
        if (!r.ok) return;
        const data = (await r.json()) as {
          skills: Array<{ name: string; description: string; status: string; slug: string | null }>;
          personas: Array<{ id: string; effective: string[] }>;
        };
        const p = data.personas.find((x) => x.id === personaId);
        if (!p) return;
        const ready = new Set(
          data.skills.filter((s) => s.slug === null && s.status === "ready").map((s) => s.name),
        );
        const list = p.effective
          .filter((nm) => ready.has(nm))
          .map((nm) => data.skills.find((s) => s.name === nm))
          .filter((s): s is { name: string; description: string; status: string; slug: string | null } => Boolean(s))
          .map((s) => ({ name: s.name, description: s.description }));
        if (alive) setSlashSkills(list);
      } catch {
        /* offline → tanpa suggestion, chat tetap jalan */
      }
    })();
    return () => {
      alive = false;
    };
  }, [personaId]);
  // token "/…" yang SEDANG diketik = token terakhir input (diikuti kursor).
  const slashTail = input.match(/(?:^|\s)(\/[a-zA-Z0-9_-]*)$/);
  const slashQuery = slashTail ? slashTail[1]!.slice(1).toLowerCase() : null;
  const slashMatches =
    slashQuery === null
      ? []
      : slashSkills.filter((s) => s.name.toLowerCase().startsWith(slashQuery));
  const slashOpen = slashQuery !== null && !slashDismissed && slashMatches.length > 0;
  const applySlash = (name: string) => {
    // ganti HANYA token terakhir (bukan seluruh input) → skill pertama &
    // teks task tetap utuh → multi-skill dalam satu prompt.
    const m = input.match(/(?:^|\s)(\/[a-zA-Z0-9_-]*)$/);
    const base = m ? input.slice(0, input.length - m[1]!.length) : input;
    setInput(`${base}/${name} `);
    setSlashIdx(0);
    taRef.current?.focus();
  };
 // kontrol delegasi aktif, steer input per kartu + cancel.
  // ---- Lampiran chat (D87+): pilih dokumen → upload ke uploads/ sesi →
  //  chip di composer → path otomatis ditanam ke pesan (persona baca via
  //  doc_read / read_file). Sama dgn tombol Upload di tab Files, tapi tanpa
  //  pindah tab. D183: upload via XHR + progress per file (chip menampilkan
  //  persentase; file besar seperti .glb tidak lagi terasa "diam").
  const MAX_ATTACH = 5;
  const [attachments, setAttachments] = useState<
    Array<{ name: string; size: number; path?: string; error?: string; busy: boolean; progress?: number }>
  >([]);
  const fileRef = useRef<HTMLInputElement>(null);

  async function pickFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = MAX_ATTACH - attachments.length;
    if (room <= 0) return;
    const list = Array.from(files).slice(0, room);
    const start = attachments.length;
    setAttachments((prev) => [
      ...prev,
      ...list.map((f) => ({ name: f.name, size: f.size, busy: true, progress: 0 })),
    ]);
    for (let i = 0; i < list.length; i++) {
      const f = list[i]!;
      const idx = start + i;
      try {
        const d = await uploadFile({
          name: f.name,
          data: await f.arrayBuffer(),
          scope: { session: sessionKey },
          onProgress: (loaded, total) => {
            const pct = total > 0 ? Math.floor((loaded / total) * 100) : 0;
            setAttachments((prev) => prev.map((a, j) => (j === idx ? { ...a, progress: pct } : a)));
          },
        });
        setAttachments((prev) => prev.map((a, j) => (j === idx ? { ...a, busy: false, path: d.path } : a)));
      } catch (err) {
        setAttachments((prev) =>
          prev.map((a, j) =>
            j === idx ? { ...a, busy: false, error: err instanceof Error ? err.message : "upload failed" } : a,
          ),
        );
      }
    }
  }
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  // D203: tail live untuk modal thinking (ThinkingLive) — dipicu
  // indikator avatar + tiga titik di area pesan, bukan pill composer.
  const liveReasoning = [...items].reverse().find(
    (it) => it.kind === "reasoning" && it.streaming,
  );
  const liveTool = [...items].reverse().find(
    (it) => it.kind === "activity" && !it.done,
  );




  /** Lompat ke chat terbaru secara INSTAN. class scroll-smooth membuat
   *  assignment scrollTop dianimasikan browser; event scroll di posisi
   *  tengah animasi terbaca "jauh dari bawah" → auto-follow mati + tombol
   *  Scroll-to-bottom berkedip. Override scroll-behavior sejenak = jump
   *  deterministik (CI lambat sekalipun). */
  function jumpBottom() {
    const el = scrollRef.current;
    if (!el) return;
    const prev = el.style.scrollBehavior;
    el.style.scrollBehavior = "auto";
    el.scrollTop = el.scrollHeight;
    el.style.scrollBehavior = prev;
  }

  // D123 (fix blitz): render SEMUA bubble yang sudah dimuat (server membatasi
  // tiap halaman ke 50), riwayat lebih tua ditarik via onLoadEarlier. Window
  // lokal (visibleCount) dibuang: ia menyembunyikan item yang baru di-prepend
  // sehingga scroll terpaku di atas dan onScroll memicu fetch berulang ("blitz").
  const loadingEarlier = loadingEarlierProp;
  const prevMetrics = useRef<{ offset: number; height: number } | null>(null);
  // Deteksi prepend (bukan append streaming): hanya pulihkan scroll bila item
  // di DEPAN berubah DAN total bertambah. Streaming menambah di ekor (head tetap).
  const prevHead = useRef<ChatItem | undefined>(undefined);
  const prevLen = useRef(0);

  // Auto-scroll: MOUNT/switch sesi → selalu ke bawah; setelah itu hanya bila user
  // memang di dekat bawah (tidak mencuri scroll saat user membaca ke atas).
  const stickRef = useRef(true);
  useEffect(() => {
    if (stickRef.current) jumpBottom();
  }, [items, personaState]);

  // ganti sesi/persona → kembali nempel bawah
  useEffect(() => {
    stickRef.current = true;
    jumpBottom();
  }, [sessionKey]);

  // D178: tombol "Scroll to bottom" (chevron, ikon saja — compact) muncul
  // saat user tidak di dekat bawah; state ini juga memicu re-render tombol.
  const [atBottom, setAtBottom] = useState(true);

  // D178: tab Chat dibuka lagi (kolom chat tetap mounted saat tab lain
  // aktif) → selalu lompat ke chat terbaru, posisi scroll lama dibuang.
  // stickRef ikut di-nyalakan → streaming berikutnya mengikuti bawah.
  useEffect(() => {
    if (!tabActive) return;
    stickRef.current = true;
    setAtBottom(true);
    jumpBottom();
  }, [tabActive]);

  /** Pulihkan posisi scroll setelah item lama di-prepend (anti lompat).
   *  useLayoutEffect: dipulihkan SEBELUM paint (tak ada frame melompat).
   *  Hanya aktif bila prevMetrics terisi (prepend), jadi render streaming
   *  (tambah item di bawah) tidak terganggu. */
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const head = items[0];
    const prepended = items.length > prevLen.current && head !== prevHead.current;
    if (el && prevMetrics.current && prepended) {
      el.scrollTop = el.scrollHeight - prevMetrics.current.height + prevMetrics.current.offset;
      prevMetrics.current = null;
    }
    prevHead.current = head;
    prevLen.current = items.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  function loadEarlier() {
    if (loadingEarlier || !hasEarlier || !onLoadEarlier) return;
    const el = scrollRef.current;
    if (el) prevMetrics.current = { offset: el.scrollTop, height: el.scrollHeight };
    onLoadEarlier();
  }

  // D125: download artefact dari kartu chat (file tunggal via ?path=…).
  // Textarea auto-grow
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  }, [input]);

  // Tool steps TIDAK lagi dirender di chat (user 2026-11 #8), observability
  // langkah kerja ada di tab Logs (Session Trace, realtime). items activity
  // tetap terkumpul (dipakai indikator dot tab Chat/Team).
  const steps = items.filter((it) => it.kind === "activity");
  const rest = items.filter((it) => it.kind !== "activity");
  const showTyping = personaState === "thinking" || personaState === "working";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const uploading = attachments.some((a) => a.busy);
    if (uploading || busy) return;
    const attached = attachments.filter((a) => a.path).map((a) => a.path!);
    const base = input.trim();
    if (!base && attached.length === 0) return;
    // lampiran ditanam ke teks (transparan + ter-persist di riwayat);
    let text =
      attached.length > 0
        ? `${base}${base ? "\n\n" : ""}[files attached via chat]\n${attached.map((p) => `- ${p}`).join("\n")}`
        : base;
    // D93: snapshot komponen desain ditanam setelah teks user (riwayat bubble
    // merender ulang via parseDesignAttachment — JSON tak tampil polos).
    const drefs = designRefs ?? [];
    if (drefs.length > 0)
      text = `${text}${text ? "\n\n" : ""}${buildDesignAttachmentText(drefs)}`;
    // D180: blok source part .sculpt ditanam setelahnya (riwayat bubble
    // merender ulang via parseSculptAttachment).
    const srefs = sculptRefs ?? [];
    if (srefs.length > 0)
      text = `${text}${text ? "\n\n" : ""}${buildSculptAttachmentText(srefs)}`;
    // D229: JSON node diagram ditanam setelahnya (bubble chip via
    // parseDiagramAttachment).
    const dgrefs = diagramRefs ?? [];
    if (dgrefs.length > 0)
      text = `${text}${text ? "\n\n" : ""}${buildDiagramAttachmentText(dgrefs)}`;
    // D237: JSON scene video ditanam setelahnya (bubble chip via
    // parseVideoAttachment; storyboardNodeId = jembatan dua arah ke
    // attach diagram D229 di konteks yang sama).
    const vrefs = videoRefs ?? [];
    if (vrefs.length > 0)
      text = `${text}${text ? "\n\n" : ""}${buildVideoAttachmentText(vrefs)}`;
    // Workflow Mode nyala → brief; selain itu turn chat biasa.
    if (workflow) {
      if (workflow.activeRun) {
        void workflow.onSendWorkflow(text, "steer");
        setInput("");
        setAttachments([]);
        onClearDesignRefs?.();
        onClearSculptRefs?.();
        onClearDiagramRefs?.();
        return;
      }
      if (workflow.armed) {
        void workflow.onSendWorkflow(text, "brief");
        setInput("");
        setAttachments([]);
        onClearDesignRefs?.();
        onClearSculptRefs?.();
        onClearDiagramRefs?.();
        onClearVideoRefs?.();
        return;
      }
    }
    onSend(text);
    setInput("");
    setAttachments([]);
    onClearDesignRefs?.();
    onClearSculptRefs?.();
    onClearDiagramRefs?.();
    onClearVideoRefs?.();
  }

  return (
    <>
      {/* D178: wrapper relative — tombol Scroll to bottom (chevron) melayang
          di kanan bawah area pesan, hanya saat user tidak di dekat bawah. */}
      <div className="relative my-4 flex min-h-0 flex-1 flex-col sm:my-6">
        <div
          data-testid="chat-scroll"
          className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6"
          ref={scrollRef}
          onScroll={() => {
            const el = scrollRef.current;
            if (!el) return;
            const near =
              el.scrollHeight - el.scrollTop - el.clientHeight < 160;
            stickRef.current = near;
            // setState bernilai sama → React bail-out (tanpa re-render ekstra).
            setAtBottom(near);
            // dekat atas & masih ada history (lokal atau di server) → muat lagi
            if (el.scrollTop < 80 && !loadingEarlier && hasEarlier) loadEarlier();
          }}
        >
        <div className="mx-auto flex w-full flex-col gap-3">
          {hasEarlier || loadingEarlier ? (
            <div className="flex flex-col items-center gap-2 py-1">
              {loadingEarlier ? (
                <div className="flex w-full flex-col gap-3" aria-live="polite">
                  <div className="msg-out flex w-full justify-start">
                    <div className="h-10 w-2/5 animate-pulse rounded-bubble bg-inset" />
                  </div>
                  <div className="flex w-full justify-end">
                    <div className="h-10 w-1/3 animate-pulse rounded-bubble bg-inset" />
                  </div>
                </div>
              ) : (
                <button
                  className="cursor-pointer rounded-pill border border-line bg-surface px-3 py-1 text-caption text-secondary transition-colors hover:border-line-strong hover:text-primary"
                  onClick={loadEarlier}
                >
                  Load earlier messages
                </button>
              )}
            </div>
          ) : null}
          {items.length === 0 && emptySlot ? (
            <div className="flex min-h-full flex-col items-center justify-center gap-3 px-6 py-8 text-center">
              {emptySlot}
            </div>
          ) : null}
          <ChatBubbles
            items={rest}
            personaId={personaId}
            personaName={personaName}
            projectId={projectId}
            onApprove={onApprove}
            onOpenScreen={onOpenScreen}
            onOpenEmulator={onOpenEmulator}
            onOpenDelegation={onOpenDelegation}
            onOpenVideo={onOpenVideo}
          />

          {/* D203: thinking = indikator (avatar + tiga titik) + modal saja;
              accordion reasoning dan pill composer dihapus total — widget
              komposit ini memegang state open + fokus + riwayat waktu. */}
          <ThinkingWidget
            show={showTyping || busy}
            busy={busy}
            personaId={personaId}
            personaName={personaName}
            stateLabel={STATE_LABEL[personaState] ?? personaState}
            liveReasoning={liveReasoning}
            liveTool={liveTool}
            history={thinkHistory ?? []}
          />
        </div>
        </div>
        {!atBottom && (
          <button
            type="button"
            aria-label="Scroll to bottom"
            title="Scroll to bottom"
            className="absolute bottom-1 right-3 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-secondary shadow-pop transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-fast)] hover:border-line-strong hover:text-primary"
            style={{ animation: "pop-in 180ms var(--ease-out-yui) both" }}
            onClick={() => {
              stickRef.current = true;
              setAtBottom(true);
              jumpBottom();
            }}
          >
            <CaretDown size={15} weight="bold" aria-hidden />
          </button>
        )}
      </div>

      <div className="flex flex-none flex-col px-0 pb-4 sm:px-6">
        <div className="mx-auto flex w-full flex-col">
          <div className="mb-2 flex flex-wrap items-center gap-2 self-start">
            {onToggleApprovalMode ? (
              <button
                type="button"
                className={`flex items-center gap-2 rounded-md2 border px-3 py-1 text-caption transition-colors ease-[var(--ease-inout-yui)] duration-[var(--yui-dur-fast)] ${
                  approvalMode === "auto"
                    ? "border-accent bg-accent/12 text-accent"
                    : "border-line-strong text-muted hover:text-secondary"
                }`}
                onClick={onToggleApprovalMode}
                title="Fast mode: write_file & run_command are auto-approved (no approval cards). Click to switch."
              >
                <Lightning
                  size={12}
                  weight="fill"
                  aria-hidden
                  className={approvalMode === "auto" ? "text-accent" : ""}
                />
                {approvalMode === "auto" ? "Hardcore Mode" : "Safety Mode"}
              </button>
            ) : null}
            {/* Toggle Workflow Mode, sejajar Hardcore Mode (user 2026-11-08):
                nyala = pesan berikutnya jadi brief run; saat run hidup, pesan
                selalu steer apa pun toggle. Hanya utk conductor di project. */}
            {workflow && (
              <button
                type="button"
                className={`flex items-center gap-2 rounded-md2 border px-3 py-1 text-caption transition-colors ease-[var(--ease-inout-yui)] duration-[var(--yui-dur-fast)] ${
                  workflow.armed
                    ? "border-accent bg-accent/12 text-accent"
                    : "border-line-strong text-muted hover:text-secondary"
                }`}
                onClick={workflow.onToggleArmed}
                aria-pressed={workflow.armed}
                title="Workflow mode: your next message starts a structured run (7 phases, gate after each). While a run is active, messages steer it regardless of this toggle."
              >
                <Steps
                  size={12}
                  weight={workflow.armed ? "fill" : "regular"}
                  aria-hidden
                  className={workflow.armed ? "text-accent" : ""}
                />
                {workflow.armed ? "Workflow Mode" : "Ad-hoc Mode"}
              </button>
            )}
          </div>
          {/* Strip status workflow (chip/progres/gate/pause), input brief &
              steer kini SATU dengan composer. */}
          {workflow && (
            <WorkflowRunBar
              armed={workflow.armed}
              activeRun={workflow.activeRun}
              lastRun={workflow.lastRun}
              run={workflow.run}
              busy={busy}
              onAction={workflow.onAction}
            />
          )}
          {/* D203: modal thinking kini dirender ThinkingWidget di area
              pesan (fixed overlay) — tidak ada lagi elemen thinking di
              sini; composer langsung dilanjutkan chips lampiran. */}
          <ComposerAttachChips
            designRefs={designRefs}
            onRemoveDesignRef={onRemoveDesignRef}
            sculptRefs={sculptRefs}
            onRemoveSculptRef={onRemoveSculptRef}
            diagramRefs={diagramRefs}
            onRemoveDiagramRef={onRemoveDiagramRef}
            videoRefs={videoRefs}
            onRemoveVideoRef={onRemoveVideoRef}
            attachments={attachments}
            onRemoveAttachment={(i) =>
              setAttachments((prev) => prev.filter((_, j) => j !== i))
            }
          />
          <form
            className="flex items-center gap-2 rounded-lg2 border border-line bg-surface p-2 transition-colors ease-[var(--ease-out-yui)] duration-[var(--yui-dur-normal)] focus-within:border-line-strong"
            onSubmit={submit}
          >
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              accept=".pdf,.xlsx,.xls,.csv,.md,.txt,.json,.html,.htm,.xml,.yaml,.yml,.glb,.gltf,.sculpt,image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => {
                void pickFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="flex size-[34px] shrink-0 cursor-pointer items-center justify-center rounded-md2 text-secondary transition-colors hover:bg-inset hover:text-primary disabled:cursor-default disabled:text-dim"
              onClick={() => fileRef.current?.click()}
              disabled={attachments.length >= MAX_ATTACH}
              aria-label="Attach files"
              title="Attach files (pdf/xlsx/csv/md/glb/gltf/sculpt/…) → uploads/, read by the agent via doc_read"
            >
              <Paperclip size={15} aria-hidden />
            </button>
            <div className="relative min-w-0 flex-1">
              {slashOpen && (
                <div
                  role="listbox"
                  aria-label="Skill suggestions"
                  className="absolute bottom-full left-0 z-30 mb-1 max-h-64 w-full overflow-auto rounded-lg2 border border-line bg-surface p-1 shadow-2xl"
                >
                  {slashMatches.map((s, idx) => (
                    <button
                      key={s.name}
                      type="button"
                      role="option"
                      aria-selected={idx === slashIdx}
                      ref={
                        idx === slashIdx
                          ? (el) => el?.scrollIntoView({ block: "nearest" })
                          : undefined
                      }
                      className={`flex w-full cursor-pointer items-start gap-2 rounded-md2 px-2 py-1.5 text-left transition-colors ${idx === slashIdx ? "bg-inset" : ""}`}
                      onMouseEnter={() => setSlashIdx(idx)}
                      onClick={() => applySlash(s.name)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-caption font-medium text-primary">{titleCaseSlug(s.name)}</span>
                          <code className="shrink-0 rounded-md2 border border-line bg-inset px-1.5 py-px font-mono text-[11px] leading-4 text-accent">/{s.name}</code>
                        </span>
                        <span className="mt-0.5 block truncate text-caption text-dim">{s.description}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <textarea
                ref={taRef}
                rows={1}
                className="min-h-10 max-h-40 w-full resize-none border-0 bg-transparent px-2 py-2 leading-relaxed text-body text-primary outline-none placeholder:text-dim"
                value={input}
                placeholder={
                  busy
                    ? `${personaName} is working…`
                  : workflow?.activeRun
                      ? "Steer the running workflow, e.g. keep scope minimal"
                      : workflow?.armed
                        ? "Describe the goal, this message starts a workflow run"
                        : `Describe a task for ${personaName}… (type / to invoke a skill)`
                }
                onChange={(e) => {
                  setInput(e.target.value);
                  // Escape menutup popup; token "/…" BARU (input tidak lagi
                  // diakhiri token skill) membuka lagi — multi-skill friendly.
                  if (!/(?:^|\s)\/[a-zA-Z0-9_-]*$/.test(e.target.value)) setSlashDismissed(false);
                  setSlashIdx(0);
                }}
                onKeyDown={(e) => {
                  // D130: navigasi suggestion skill saat popup terbuka.
                  if (slashOpen) {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setSlashIdx((i) => (i + 1) % slashMatches.length);
                      return;
                    }
                    if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setSlashIdx((i) => (i - 1 + slashMatches.length) % slashMatches.length);
                      return;
                    }
                    if (e.key === "Enter" || e.key === "Tab") {
                      e.preventDefault();
                      applySlash(slashMatches[slashIdx]!.name);
                      return;
                    }
                    if (e.key === "Escape") {
                      setSlashDismissed(true);
                      return;
                    }
                  }
                  if (e.key === "Enter" && !e.shiftKey)
                    submit(e as unknown as React.FormEvent);
                }}
              />
            </div>
            <button
              className="flex size-[34px] shrink-0 cursor-pointer items-center justify-center rounded-md2 bg-accent text-white transition-colors ease-out duration-[var(--yui-dur-fast)] hover:bg-accent-hover disabled:cursor-default disabled:bg-control-active disabled:text-dim"
              type="submit"
              disabled={busy || (!input.trim() && attachments.every((a) => !a.path)) || attachments.some((a) => a.busy)}
              aria-label="Send"
            >
              <PaperPlaneTilt size={15} weight="bold" aria-hidden />
            </button>
            {busy && onCancel && (
              <button
                className="flex size-[34px] shrink-0 cursor-pointer items-center justify-center rounded-md2 bg-danger text-white transition-colors hover:opacity-90"
                type="button"
                onClick={onCancel}
                aria-label="Stop turn"
                title="Stop turn (progress is saved)"
              >
                <Stop size={13} weight="fill" aria-hidden />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* D201: modal thinking — feed live (reasoning + tool berjalan),
          auto-scroll di dalam modal; tutup via X / Escape / klik backdrop. */}
    </>
  );
}

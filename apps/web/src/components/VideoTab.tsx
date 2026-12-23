"use client";
// D233: tab Video — preview player utk file .video.json (hasil
// video_write persona Nolan). Read-only by design (persona = sumber
// kebenaran). Player: play/pause rAF + scrub manual; render =
// renderVideoFrame (function-of-t deterministik). Lint video tampil
// sebagai bar amber (pola Diagram).
// D237: seleksi section (scene = range t + komponen) utk attach ke chat
// (paritas D229): click chip scene = pilih satu, Shift+click = toggle,
// tombol Attach to chat → chip composer (payload verbatim + dua arah
// via storyboardNodeId).
// D238: player craft — frame-step (±1/fps), speed 0.5x/1x/2x, loop,
// chip scene AKTIF di-highlight + label scene di bar waktu.
// D240: voice-over TTS — audio per scene di-fetch saat play (route
// /api/projects/:id/tts, cache per project di server); scrub = senyap
// (hanya play natural yang bersuara); gagal/503 → turun muted jujur.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaretLeft, CaretRight, ChartPie, ChatCircleText, DownloadSimple, Pause, Play, Repeat, SpeakerHigh, SpeakerSlash, Warning } from "@phosphor-icons/react";
import type { FileNode } from "@yuika/contracts";
import type { VideoDoc } from "@yuika/core/video";
import { parseVideoDoc, videoDuration } from "@yuika/core/video";
import { videoLint } from "@yuika/core/video";
import { apiUrl, authFetch } from "@/lib/api";
import { Button, EmptyState, Select } from "./ui";
import { useAssetNotify } from "@/lib/designAssets";
import { formatTime, preloadVideoImages, renderVideoFrame } from "@/lib/video/preview";
import { createSculptLayer, type SculptLayer, type SculptLayerState } from "@/lib/video/sculptLayer";
import { makeVideoRefs, type VideoRefPayload } from "@/lib/video/ref";
import { exportVideoDoc, type ExportProgress } from "@/lib/video/export";
import { toastErr, toastOk } from "./ui/toast";
import { sceneAt } from "@yuika/core/video";

interface Row {
  relPath: string;
  name: string;
}

function walkVideos(nodes: FileNode[], out: Row[]): void {
  for (const n of nodes) {
    if (n.dir) {
      if (n.children) walkVideos(n.children, out);
    } else if (n.relPath.toLowerCase().endsWith(".video.json")) {
      out.push({ relPath: n.relPath, name: n.relPath.split("/").pop() ?? n.relPath });
    }
  }
}

export function VideoTab({
  projectId,
  initialPath,
  rev,
  onAttachToChat,
  onOpenStoryboard,
}: {
  projectId: string;
  /** dari klik file .video.json di tab Files. */
  initialPath?: string | null;
  /** naik saat tree berubah (page.tsx poll) → refresh daftar file. */
  rev?: number;
  /** D237: scene terpilih → chip composer chat (paritas D229). */
  onAttachToChat?: (refs: VideoRefPayload[]) => void;
  /** D237: doc.storyboard (persist dari gate video_write) → buka tab
   *  Diagram di file board-nya (dua arah review via shared scene id). */
  onOpenStoryboard?: (path: string) => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sel, setSel] = useState<string>("");
  const [doc, setDoc] = useState<VideoDoc | null>(null);
  const [parseError, setParseError] = useState<string[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  // D233: box player (fit aspect doc ke container, letterbox) — canvas
  // tanpa intrinsic size; ukur PARENT, bukan clientWidth canvas.
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const rafRef = useRef<number | null>(null);
  const tRef = useRef(0);
  const playStartRef = useRef<{ wall: number; t0: number } | null>(null);
  // D238: speed 0.5x/1x/2x + loop toggle (baris player craft).
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const speedRef = useRef(1);
  const loopRef = useRef(false);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);
  const assetTick = useAssetNotify();
  // D235: layer 3D passif (scene sculpt) — canvas WebGL DI BAWAH canvas
  // 2D (overlay tetap 2D; canvas 2D transparan saat scene sculpt).
  const glRef = useRef<HTMLCanvasElement | null>(null);
  const layerRef = useRef<SculptLayer | null>(null);
  const [sculptState, setSculptState] = useState<SculptLayerState>({ state: "idle" });
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  // D237: scene terpilih utk attach (click / Shift+click; pola D229 —
  // read-only viewer + seleksi sebagai context revisi).
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // D240: audio voice-over per scene (map id → entry; play natural saja,
  // scrub senyap — offset dihitung dari tRef saat play mulai).
  const voiceMapRef = useRef<Map<string, { status: "loading" | "ready" | "failed"; audio: HTMLAudioElement | null; url: string }>>(new Map());
  const [voiceState, setVoiceState] = useState<"none" | "ready" | "failed">("none");

  const duration = useMemo(() => (doc ? videoDuration(doc) : 0), [doc]);
  const issues = useMemo(() => (doc ? videoLint(doc) : []), [doc]);
  const activeScene = useMemo(() => (doc ? sceneAt(doc, t) : null), [doc, t]);
  const sculptActive = activeScene?.visual.kind === "sculpt" ? activeScene.visual : null;
  const sculptPath = sculptActive?.path ?? null;

  const refreshList = useCallback(async () => {
    try {
      const r = await authFetch(apiUrl(`/api/projects/${projectId}/files`));
      if (!r.ok) return;
      const j = (await r.json()) as { tree: FileNode[] };
      const out: Row[] = [];
      walkVideos(j.tree ?? [], out);
      out.sort((a, b) => a.name.localeCompare(b.name));
      setRows(out);
      setSel((cur) => {
        if (cur && out.some((o) => o.relPath === cur)) return cur;
        if (initialPath && out.some((o) => o.relPath === initialPath)) return initialPath;
        return out[0]?.relPath ?? "";
      });
    } catch {
      /* poll berikutnya */
    }
  }, [projectId, initialPath]);

  useEffect(() => {
    void refreshList();
    const id = setInterval(() => void refreshList(), 4000);
    return () => clearInterval(id);
  }, [refreshList, rev]);

  // baca file terpilih → parse (validasi tampilan, pola DiagramTab).
  useEffect(() => {
    if (!sel) {
      setDoc(null);
      setParseError(null);
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const r = await authFetch(
          apiUrl(`/api/projects/${projectId}/files?path=${encodeURIComponent(sel)}`),
        );
        if (!r.ok) {
          if (alive) setParseError([`failed to read file (HTTP ${r.status})`]);
          return;
        }
        const j = (await r.json()) as { content: string };
        if (!alive) return;
        const parsed = parseVideoDoc(j.content ?? "");
        if (!alive) return;
        if (parsed.ok) {
          preloadVideoImages(parsed.doc);
          setDoc(parsed.doc);
          setParseError(null);
          // dokumen berganti → player reset ke awal (jangan lanjut t lama).
          setPlaying(false);
          tRef.current = 0;
          setT(0);
        } else {
          setDoc(null);
          setParseError(parsed.errors);
        }
      } catch {
        if (alive) setParseError(["failed to read video file"]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [sel, projectId, rev]);

  // ukuran container player (resize observer → re-render canvas).
  // D235: wrapper dua canvas (WebGL di bawah, 2D overlay di atas) di-
  // ukur imperatif (style langsung — tanpa state ekstra, bebas loop).
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  // render frame saat t / doc / asset / box berubah (render murni
  // function-of-t). Buffer = css size × DPR; semua ukuran font/spacing
  // di renderVideoFrame proporsional buffer → DPR-aware otomatis.
  // D235: scene sculpt → canvas 2D transparan (overlays saja) + layer
  // WebGL di bawahnya merender 3D sinkron jam yang sama.
  useEffect(() => {
    const cv = cvRef.current;
    const wrap = wrapRef.current;
    if (!cv || !wrap || !doc || box.w < 40 || box.h < 40) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const aspect = doc.size.w / doc.size.h;
    let cssW = box.w;
    let cssH = box.w / aspect;
    if (cssH > box.h) {
      cssH = box.h;
      cssW = box.h * aspect;
    }
    cssW = Math.floor(cssW);
    cssH = Math.floor(cssH);
    wrap.style.width = `${cssW}px`;
    wrap.style.height = `${cssH}px`;
    cv.width = Math.max(1, Math.round(cssW * dpr));
    cv.height = Math.max(1, Math.round(cssH * dpr));
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const loading =
      sculptActive && (sculptState.state === "loading" || sculptState.state === "idle")
        ? "loading 3D scene..."
        : null;
    renderVideoFrame(ctx, doc, t, {
      sculptMode: sculptActive !== null,
      loadingText: loading,
      selectedSceneIds: selectedIds,
      voiceMuted: voiceState !== "ready",
    });
    // layer 3D: tampil hanya saat scene sculpt aktif + sudah siap.
    const gl = glRef.current;
    if (gl) gl.style.display = sculptActive && sculptState.state === "ready" ? "block" : "none";
    if (sculptActive && layerRef.current && sculptState.state === "ready") {
      layerRef.current.resize(cssW, cssH, dpr);
      layerRef.current.render(activeScene!, t);
    }
  }, [doc, t, assetTick, box.w, box.h, sculptActive, sculptState, activeScene, selectedIds, voiceState]);

  // D235: muat source .sculpt scene aktif (kernel browser — invariant
  // preview = export) → layer three.js passif. Reload saat rev naik
  // (file di-rewrite persona mid-turn, pola D230 progressive delivery).
  useEffect(() => {
    if (!sculptPath) {
      setSculptState({ state: "idle" });
      return;
    }
    let alive = true;
    void (async () => {
      try {
        setSculptState({ state: "loading", path: sculptPath });
        if (!layerRef.current && glRef.current) {
          layerRef.current = await createSculptLayer(glRef.current);
        }
        const r = await authFetch(
          apiUrl(`/api/projects/${projectId}/files?path=${encodeURIComponent(sculptPath)}`),
        );
        if (!r.ok) throw new Error(`failed to read file (HTTP ${r.status})`);
        const j = (await r.json()) as { content: string };
        const anims = await layerRef.current!.setSource(j.content ?? "");
        if (!alive) return;
        setSculptState({ state: "ready", path: sculptPath, anims });
      } catch (err) {
        if (!alive) return;
        setSculptState({
          state: "error",
          path: sculptPath,
          message: err instanceof Error ? err.message : "failed to load sculpt scene",
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [sculptPath, projectId, rev]);

  // buang layer saat unmount (WebGL context + geometri).
  useEffect(() => {
    return () => {
      layerRef.current?.dispose();
      layerRef.current = null;
    };
  }, []);

  // loop play: rAF + wall-clock (durasi detik riil). D238: kecepatan
  // 0.5x/1x/2x (multiplier wall→t; scrub saat play me-reset acuan) +
  // loop: di ujung → kembali ke 0 dan lanjut (bukan berhenti).
  useEffect(() => {
    if (!playing || !doc) return;
    playStartRef.current = { wall: performance.now(), t0: tRef.current };
    let speedNow = speedRef.current;
    const sync = () => {
      speedNow = speedRef.current;
      // kecepatan berganti mid-play: reset acuan dari posisi sekarang.
      playStartRef.current = { wall: performance.now(), t0: tRef.current };
    };
    const iv = setInterval(sync, 250);
    const step = () => {
      const st = playStartRef.current;
      if (st) {
        const nt = st.t0 + ((performance.now() - st.wall) / 1000) * speedNow;
        if (nt >= duration) {
          if (loopRef.current) {
            tRef.current = 0;
            setT(0);
            playStartRef.current = { wall: performance.now(), t0: 0 };
            rafRef.current = requestAnimationFrame(step);
            return;
          }
          tRef.current = 0;
          setT(0);
          setPlaying(false);
          return;
        }
        tRef.current = nt;
        setT(nt);
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      clearInterval(iv);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      playStartRef.current = null;
    };
  }, [playing, doc, duration]);

  // scrub manual: set t langsung (juga reset acuan play).
  const scrub = (nt: number): void => {
    tRef.current = nt;
    setT(nt);
    if (playing) playStartRef.current = { wall: performance.now(), t0: nt };
  };

  // D238: frame-step — maju/mundur SATU frame (1/fps, clamp 0..durasi);
  // per frame render deterministik function-of-t (scrub-safe).
  const stepFrame = (dir: 1 | -1): void => {
    if (!doc) return;
    const f = 1 / Math.max(8, doc.fps);
    const nt = Math.min(duration, Math.max(0, tRef.current + dir * f));
    tRef.current = nt;
    setT(nt);
    if (playing) playStartRef.current = { wall: performance.now(), t0: nt };
  };

  // D237: seleksi scene (pola D229): click = pilih satu; Shift+click =
  // toggle; dokumen berganti → seleksi direset (id lama tidak valid).
  useEffect(() => {
    setSelectedIds([]);
  }, [sel]);

  // D240: voice-over TTS — bila scene aktif punya voice SAAT play: fetch
  // (sekali per scene, map cache) → HTMLAudio mulai dari offset t-t0.
  // Scrub/pause/scene berganti → audio berhenti (senyap). Gagal fetch
  // (termasuk 503 belum-konfigurasi) → status failed, chip tetap muted,
  // tanpa spam retry (status disimpan per scene).
  useEffect(() => {
    const s = activeScene;
    if (!playing || !s?.voice) {
      for (const v of voiceMapRef.current.values()) v.audio?.pause();
      // pause/scene tanpa voice → “none” (bukan ready: ikon mengatakan
      // PLAYING — jujur saat berhenti bunyi, walau audio scene sudah siap).
      setVoiceState("none");
      return;
    }
    let alive = true;
    const entry = voiceMapRef.current.get(s.id);
    if (entry?.status === "ready" && entry.audio) {
      setVoiceState("ready");
      const audio = entry.audio;
      audio.currentTime = Math.max(0, Math.min(audio.duration || 1e9, tRef.current - s.t0));
      void audio.play().catch(() => setVoiceState("failed"));
      return () => {
        alive = false;
        audio.pause();
      };
    }
    if (entry && entry.status !== "loading") {
      // sudah pernah gagal → jangan spam retry.
      setVoiceState("failed");
      return;
    }
    voiceMapRef.current.set(s.id, { status: "loading", audio: null, url: "" });
    void (async () => {
      try {
        const r = await authFetch(apiUrl(`/api/projects/${projectId}/tts`), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: s.voice!.text, tone: s.voice!.tone }),
        });
        if (!r.ok) throw new Error(`tts unavailable (HTTP ${r.status})`);
        const blob = await r.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        voiceMapRef.current.set(s.id, { status: "ready", audio, url });
        if (!alive) return;
        setVoiceState("ready");
        audio.currentTime = Math.max(0, Math.min(audio.duration || 1e9, tRef.current - s.t0));
        void audio.play().catch(() => setVoiceState("failed"));
      } catch {
        voiceMapRef.current.set(s.id, { status: "failed", audio: null, url: "" });
        if (alive) setVoiceState("failed");
      }
    })();
    return () => {
      alive = false;
    };
  }, [activeScene, playing, projectId]);

  // D240: dokumen berganti → buang audio + objectURL lama.
  useEffect(() => {
    for (const v of voiceMapRef.current.values()) {
      if (v.url) URL.revokeObjectURL(v.url);
    }
    voiceMapRef.current.clear();
    setVoiceState("none");
  }, [sel]);
  const clickScene = (id: string, shift: boolean): void => {
    setSelectedIds((prev) => {
      if (!shift) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };
  const attach = (): void => {
    if (!doc || selectedIds.length === 0) return;
    onAttachToChat?.(makeVideoRefs(sel, doc, selectedIds));
  };

  // D239: export .webm client-side (MediaRecorder + captureStream,
  // realtime sepanjang durasi; voice-over masih tanpa audio — TTS batch
  // berikutnya). Progress di tombol; error → toast (jujur).
  const [exporting, setExporting] = useState<ExportProgress | null>(null);
  const doExport = async (): Promise<void> => {
    if (!doc || exporting) return;
    setExporting({ phase: "prepare", t: 0, duration });
    try {
      const { blob, name, hasAudio, voiceMissing } = await exportVideoDoc({
        doc,
        relPath: sel,
        fetchSculpt: async (p) => {
          const r = await authFetch(apiUrl(`/api/projects/${projectId}/files?path=${encodeURIComponent(p)}`));
          if (!r.ok) throw new Error(`failed to read sculpt file (HTTP ${r.status})`);
          return ((await r.json()) as { content: string }).content ?? "";
        },
        // D241: voice-over ikut di-export (route TTS + cache server).
        fetchVoice: async (text, tone) => {
          const r = await authFetch(apiUrl(`/api/projects/${projectId}/tts`), {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ text, tone }),
          });
          if (!r.ok) throw new Error(`tts unavailable (HTTP ${r.status})`);
          return r.blob();
        },
        onProgress: (p) => setExporting(p),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toastOk(
        hasAudio
          ? voiceMissing > 0
            ? `Exported ${name} (voice-over partial: ${voiceMissing} scene(s) silent)`
            : `Exported ${name} (voice-over included)`
          : `Exported ${name}`,
      );
    } catch (err) {
      toastErr(err instanceof Error ? err.message : "export failed");
    } finally {
      setExporting(null);
    }
  };

  if (rows && rows.length === 0) {
    return (
      <EmptyState
        icon={<Play />}
        title="No video documents"
        hint="Files ending in .video.json appear here (persona Nolan writes them with video_write)."
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="text-caption text-dim">Video</span>
        <Select
          value={sel}
          onChange={(e) => setSel(e.target.value)}
          className="max-w-[280px]"
          aria-label="Video file"
        >
          {(rows ?? []).map((r) => (
            <option key={r.relPath} value={r.relPath}>
              {r.name}
            </option>
          ))}
        </Select>
        {doc && (
          <span className="ml-auto text-caption text-dim">
            {doc.title} · {doc.scenes.length} scenes · {formatTime(duration)}
          </span>
        )}
        {doc?.storyboard && onOpenStoryboard && (
          <Button size="sm" variant="ghost" onClick={() => onOpenStoryboard(doc.storyboard!)} aria-label="Open storyboard">
            <ChartPie size={14} /> Storyboard
          </Button>
        )}
        {doc && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void doExport()}
            disabled={exporting !== null}
            aria-label="Export webm"
            title="Export this timeline as a .webm video file (client-side encode, runs in realtime)"
          >
            <DownloadSimple size={14} />
            {exporting
              ? exporting.phase === "done"
                ? "Done"
                : exporting.phase === "encode"
                  ? `Exporting ${Math.round((exporting.t / Math.max(0.1, exporting.duration)) * 100)}%`
                  : "Preparing"
              : "Export"}
          </Button>
        )}
      </div>

      {parseError ? (
        <div className="rounded-lg border border-warn-soft bg-warn-soft p-3 text-caption text-warn">
          <b className="font-semibold">Cannot render video document</b>
          <ul className="mt-1 list-disc pl-4">
            {parseError.slice(0, 6).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      ) : doc ? (
        <>
          <div
            ref={boxRef}
            className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-line bg-black/70"
          >
            {/* D235: dua canvas bertumpuk persis — WebGL 3D di bawah,
                2D overlay (caption/counter/progress) transparan di atas. */}
            <div ref={wrapRef} style={{ position: "relative" }}>
              <canvas
                ref={glRef}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "none" }}
                aria-label="3D scene"
              />
              <canvas
                ref={cvRef}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
                aria-label="Video preview"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause size={16} weight="fill" /> : <Play size={16} weight="fill" />}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => stepFrame(-1)}
              aria-label="Step back 1 frame"
              title="Step back 1 frame"
            >
              <CaretLeft size={16} weight="bold" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => stepFrame(1)}
              aria-label="Step forward 1 frame"
              title="Step forward 1 frame"
            >
              <CaretRight size={16} weight="bold" />
            </Button>
            <Button
              size="sm"
              variant={loop ? "primary" : "ghost"}
              onClick={() => setLoop((v) => !v)}
              aria-pressed={loop}
              aria-label="Loop playback"
              title="Loop playback"
            >
              <Repeat size={14} weight={loop ? "fill" : "regular"} />
            </Button>
            {activeScene?.voice && (
              <span
                className="flex items-center text-caption text-dim"
                aria-label={
                  voiceState === "ready"
                    ? "Voice-over audio playing"
                    : voiceState === "failed"
                      ? "Voice-over muted (TTS unavailable)"
                      : "Voice-over loading"
                }
                title={
                  voiceState === "ready"
                    ? "Voice-over audio playing during playback"
                    : voiceState === "failed"
                      ? "Voice-over muted (TTS unavailable)"
                      : "Loading voice-over audio"
                }
              >
                {voiceState === "ready" ? <SpeakerHigh size={14} /> : <SpeakerSlash size={14} />}
              </span>
            )}
            <input
              type="range"
              min={0}
              max={Math.max(0.1, duration)}
              step={0.05}
              value={t}
              onChange={(e) => scrub(Number(e.target.value))}
              className="h-1 flex-1 accent-[var(--accent)]"
              aria-label="Timeline"
            />
            <Select
              value={String(speed)}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-[74px]"
              aria-label="Playback speed"
            >
              <option value="0.5">0.5x</option>
              <option value="1">1x</option>
              <option value="2">2x</option>
            </Select>
            <span className="w-24 text-right text-caption font-medium tabular-nums text-dim">
              {formatTime(t)} / {formatTime(duration)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Scenes">
            {doc.scenes.map((sc) => {
              const on = selectedIds.includes(sc.id);
              // D238: scene AKTIF (jam player ada di dalamnya) di-highlight
              // tipis — indikasi posisi scrub di strip (terpisah dari
              // seleksi attach yang memakai accent).
              const act = activeScene?.id === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={`Select scene ${sc.id}`}
                  onClick={(e) => clickScene(sc.id, e.shiftKey)}
                  className={`rounded-md2 border px-2 py-1 text-caption transition-colors ${
                    on
                      ? "border-accent/60 bg-accent/10 text-primary"
                      : act
                        ? "border-primary/50 bg-inset text-primary"
                        : "border-line bg-inset text-dim hover:text-primary"
                  }`}
                >
                  {sc.id} · {sc.visual.kind} · {formatTime(sc.t0)}-{formatTime(sc.t1)}
                </button>
              );
            })}
          </div>
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-caption text-dim">
                {selectedIds.length} scene{selectedIds.length > 1 ? "s" : ""} selected
              </span>
              <Button size="sm" variant="primary" onClick={attach} aria-label="Attach to chat">
                <ChatCircleText size={14} /> Attach to chat
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                Clear
              </Button>
            </div>
          )}
          {issues.length > 0 && (
            <div className="rounded-lg border border-warn-soft bg-warn-soft p-2 text-caption text-warn">
              <b className="flex items-center gap-1 font-semibold">
                <Warning size={14} weight="fill" /> {issues.length} lint issue(s)
              </b>
              <ul className="mt-1 list-disc pl-4">
                {issues.slice(0, 8).map((it, i) => (
                  <li key={i}>
                    [{it.level}] {it.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {sculptState.state === "error" && (
            <div className="rounded-lg border border-warn-soft bg-warn-soft p-2 text-caption text-warn">
              <b className="font-semibold">3D scene failed to load</b> ({sculptState.path}): {sculptState.message}
            </div>
          )}
          <p className="text-caption text-dim">
            Voice-over plays during playback (scene text synthesized via TTS); scrubbing is silent. Export audio arrives in the next batch.
          </p>
        </>
      ) : (
        <EmptyState icon={<Play />} title="Loading video document..." />
      )}
    </div>
  );
}

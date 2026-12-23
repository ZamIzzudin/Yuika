"use client";
// D233: tab Video — preview player utk file .video.json (hasil
// video_write persona Nolan). Read-only by design (persona = sumber
// kebenaran; revisi via attach section = Batch C). Player: play/pause
// rAF + scrub manual; render = renderVideoFrame (function-of-t
// deterministik). Lint video tampil sebagai bar amber (pola Diagram).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Warning } from "@phosphor-icons/react";
import type { FileNode } from "@yuika/contracts";
import type { VideoDoc } from "@yuika/core/video";
import { parseVideoDoc, videoDuration } from "@yuika/core/video";
import { videoLint } from "@yuika/core/video";
import { apiUrl, authFetch } from "@/lib/api";
import { Button, EmptyState, Select } from "./ui";
import { useAssetNotify } from "@/lib/designAssets";
import { formatTime, preloadVideoImages, renderVideoFrame } from "@/lib/video/preview";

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
}: {
  projectId: string;
  /** dari klik file .video.json di tab Files. */
  initialPath?: string | null;
  /** naik saat tree berubah (page.tsx poll) → refresh daftar file. */
  rev?: number;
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
  const assetTick = useAssetNotify();

  const duration = useMemo(() => (doc ? videoDuration(doc) : 0), [doc]);
  const issues = useMemo(() => (doc ? videoLint(doc) : []), [doc]);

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
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || !doc || box.w < 40 || box.h < 40) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const aspect = doc.size.w / doc.size.h;
    let cssW = box.w;
    let cssH = box.w / aspect;
    if (cssH > box.h) {
      cssH = box.h;
      cssW = box.h * aspect;
    }
    cv.style.width = `${Math.floor(cssW)}px`;
    cv.style.height = `${Math.floor(cssH)}px`;
    cv.width = Math.max(1, Math.round(cssW * dpr));
    cv.height = Math.max(1, Math.round(cssH * dpr));
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    renderVideoFrame(ctx, doc, t);
  }, [doc, t, assetTick, box.w, box.h]);

  // loop play: rAF + wall-clock (durasi detik riil).
  useEffect(() => {
    if (!playing || !doc) return;
    playStartRef.current = { wall: performance.now(), t0: tRef.current };
    const step = () => {
      const st = playStartRef.current;
      if (st) {
        const nt = st.t0 + (performance.now() - st.wall) / 1000;
        if (nt >= duration) {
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
            <canvas ref={cvRef} className="max-h-full max-w-full" aria-label="Video preview" />
          </div>
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause size={16} weight="fill" /> : <Play size={16} weight="fill" />}
            </Button>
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
            <span className="w-20 text-right text-caption font-medium tabular-nums text-dim">
              {formatTime(t)} / {formatTime(duration)}
            </span>
          </div>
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
          <p className="text-caption text-dim">
            Preview is silent: voice-over text is stored for pacing (TTS is a later batch).
          </p>
        </>
      ) : (
        <EmptyState icon={<Play />} title="Loading video document..." />
      )}
    </div>
  );
}

"use client";
// D172: tab Diagram — viewer read-only utk file .diagram.json (hasil
// diagram_write persona SEMUA persona). Tab muncul saat file diagram ada
// di project (gating di page.tsx, poll tree). User: auto-fit, zoom/pan,
// export PNG + view/copy/download kode JSON sumber (D175); TIDAK ada
// editing by design (persona = sumber kebenaran).
// File dibaca via API project files biasa; image node memakai mesin
// asset design canvas (http URL + path workspace).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BracketsCurly,
  ChartPie,
  FileArrowDown,
  FilePng,
  FrameCorners,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  X,
} from "@phosphor-icons/react";
import type { FileNode } from "@yuika/contracts";
import type { DiagramDoc } from "@yuika/core/diagram";
import { parseDiagramDoc } from "@yuika/core/diagram";
import { apiUrl, authFetch } from "@/lib/api";
import { Button, EmptyState, Select } from "./ui";
import { toastErr, toastOk } from "./ui/toast";
import { drawDiagramDoc, diagramFit, exportDiagramPng } from "@/lib/diagram/render";
import { diagramLint, prepareDiagramDoc } from "@yuika/core/diagram";
import { useAssetNotify } from "@/lib/designAssets";

interface Row {
  relPath: string;
  name: string;
}

function walkDiagrams(nodes: FileNode[], out: Row[]): void {
  for (const n of nodes) {
    if (n.dir) {
      if (n.children) walkDiagrams(n.children, out);
    } else if (n.relPath.toLowerCase().endsWith(".diagram.json")) {
      out.push({ relPath: n.relPath, name: n.relPath.split("/").pop() ?? n.relPath });
    }
  }
}

interface View {
  scale: number;
  ox: number;
  oy: number;
}

export function DiagramTab({
  projectId,
  initialPath,
  rev,
}: {
  projectId: string;
  /** dari klik file .diagram.json di tab Files. */
  initialPath?: string | null;
  /** naik saat tree berubah (page.tsx poll) → refresh daftar file. */
  rev?: number;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sel, setSel] = useState<string>("");
  const [doc, setDoc] = useState<DiagramDoc | null>(null);
  // D175: raw disimpan utk panel source (pretty-print; fallback apa
  // adanya saat JSON invalid — membantu debug output persona).
  const [raw, setRaw] = useState<string | null>(null);
  const [showSrc, setShowSrc] = useState(false);
  const [parseError, setParseError] = useState<string[] | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const assetTick = useAssetNotify();
  // D174: prepare (auto-layout + band judul) + lint (masalah visual
  // dihasilkan persona; bar amber utk user, bukan error keras).
  const prepared = useMemo(() => (doc ? prepareDiagramDoc(doc) : null), [doc]);
  const issues = useMemo(() => (prepared ? diagramLint(prepared) : []), [prepared]);
  const prettySrc = useMemo(() => {
    if (!raw) return "";
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }, [raw]);

  const refreshList = useCallback(async () => {
    try {
      const r = await authFetch(apiUrl(`/api/projects/${projectId}/files`));
      if (!r.ok) return;
      const j = (await r.json()) as { tree: FileNode[] };
      const out: Row[] = [];
      walkDiagrams(j.tree ?? [], out);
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
    const t = setInterval(() => void refreshList(), 4000);
    return () => clearInterval(t);
  }, [refreshList, rev]);

  // baca file terpilih → parse (persona raw JSON divalidasi tampilan juga).
  useEffect(() => {
    if (!sel) {
      setDoc(null);
      setRaw(null);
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
        setRaw(j.content ?? "");
        const parsed = parseDiagramDoc(j.content ?? "");
        if (!alive) return;
        if (parsed.ok) {
          setDoc(parsed.doc);
          setParseError(null);
        } else {
          setDoc(null);
          setParseError(parsed.errors);
        }
      } catch {
        if (alive) setParseError(["failed to read diagram file"]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [sel, projectId, rev]);

  // ukuran container (resize) + auto-fit saat dokumen berganti.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [prepared]);

  useEffect(() => {
    if (!prepared || size.w < 40) return;
    setView(diagramFit(prepared, size.w, size.h));
  }, [prepared, size.w, size.h]);

  // render canvas (DPR-aware; image asset async → tick re-render).
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || !prepared || !view) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(size.w * dpr));
    cv.height = Math.max(1, Math.round(size.h * dpr));
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(0, 0, size.w, size.h);
    // dot grid halus (konsisten design canvas)
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    const gs = 32 * view.scale;
    if (gs > 14) {
      const off = {
        x: view.ox % gs,
        y: view.oy % gs,
      };
      for (let x = off.x; x < size.w; x += gs) {
        for (let y = off.y; y < size.h; y += gs) ctx.fillRect(x, y, 1.2, 1.2);
      }
    }
    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);
    drawDiagramDoc(ctx, prepared);
    ctx.restore();
  }, [prepared, view, size.w, size.h, assetTick]);

  // interaksi: wheel zoom ke kursor, drag pan, dblclick reset fit.
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => {
        if (!v || !prepared) return v;
        const rect = cv.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const factor = Math.exp(-e.deltaY * 0.0015);
        const scale = Math.min(4, Math.max(0.08, v.scale * factor));
        // zoom ke kursor: titik dunia di bawah kursor tetap.
        const wx = (mx - v.ox) / v.scale;
        const wy = (my - v.oy) / v.scale;
        return { scale, ox: mx - wx * scale, oy: my - wy * scale };
      });
    };
    const onDown = (e: MouseEvent) => {
      const rect = cv.getBoundingClientRect();
      dragRef.current = { x: e.clientX, y: e.clientY, ox: view?.ox ?? 0, oy: view?.oy ?? 0 };
      cv.style.cursor = "grabbing";
      void rect;
    };
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      setView((v) => (v ? { ...v, ox: d.ox + (e.clientX - d.x), oy: d.oy + (e.clientY - d.y) } : v));
    };
    const onUp = () => {
      dragRef.current = null;
      cv.style.cursor = "grab";
    };
    const onDbl = () => {
      if (prepared) setView(diagramFit(prepared, size.w, size.h));
    };
    cv.addEventListener("wheel", onWheel, { passive: false });
    cv.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    cv.addEventListener("dblclick", onDbl);
    return () => {
      cv.removeEventListener("wheel", onWheel);
      cv.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      cv.removeEventListener("dblclick", onDbl);
    };
  }, [prepared, view, size.w, size.h]);

  async function onExport(): Promise<void> {
    if (!prepared) return;
    try {
      const name = await exportDiagramPng(prepared);
      toastOk(`Exported ${name}`);
    } catch (e) {
      toastErr(e instanceof Error && /tainted|SecurityError/i.test(e.message) ? "Export blocked by image CORS, use local files" : "Export failed, try again");
    }
  }

  // D175: kode sumber = file mentah persona (bukan prepared/render),
  // supaya bisa dipakai ulang / dipindah / diaudit.
  async function onCopySource(): Promise<void> {
    try {
      await navigator.clipboard.writeText(prettySrc);
      toastOk("JSON source copied");
    } catch {
      toastErr("Copy failed, select the text in the panel");
    }
  }

  function onDownloadSource(): void {
    if (!raw) return;
    const name = current?.name ?? "diagram.json";
    try {
      const blob = new Blob([prettySrc], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      toastOk(`Downloaded ${name}`);
    } catch {
      toastErr("Download failed, try again");
    }
  }

  if (!rows) return <EmptyState icon={<ChartPie />} title="Loading diagram files…" />;

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<ChartPie />}
        title="No diagram files in this project yet"
        hint="Ask any persona to create a visual (flow, stats, report) - they write it with the diagram_write tool and it appears here. Read-only view with PNG and JSON source export."
      />
    );
  }

  const current = rows.find((r) => r.relPath === sel);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* bar alat: pemilih file + zoom + export (read-only by design) */}
      <div className="flex flex-none items-center gap-2 border-b border-line px-3 py-2">
        <ChartPie size={16} aria-hidden className="text-muted" />
        <div className="min-w-0">
          <Select
            aria-label="Diagram file"
            className="!max-w-72"
            value={sel}
            onChange={(e) => setSel(e.target.value)}
          >
            {rows.map((r) => (
              <option key={r.relPath} value={r.relPath}>
                {r.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-1 hidden text-caption text-dim sm:inline">Read only</span>
          <Button
            variant="ghost"
            size="sm" className="!w-8 !px-0"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() =>
              setView((v) => (v ? { ...v, scale: Math.max(0.08, v.scale / 1.25) } : v))
            }
          >
            <MagnifyingGlassMinus size={15} />
          </Button>
          <Button
            variant="ghost"
            size="sm" className="!w-8 !px-0"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() =>
              setView((v) => (v ? { ...v, scale: Math.min(4, v.scale * 1.25) } : v))
            }
          >
            <MagnifyingGlassPlus size={15} />
          </Button>
          <Button
            variant="ghost"
            size="sm" className="!w-8 !px-0"
            aria-label="Fit to view"
            title="Fit to view (double-click canvas)"
            onClick={() => prepared && setView(diagramFit(prepared, size.w, size.h))}
          >
            <FrameCorners size={15} />
          </Button>
          <Button
            variant={showSrc ? "primary" : "ghost"}
            size="sm"
            onClick={() => setShowSrc((v) => !v)}
            disabled={!raw}
            title="View the diagram JSON source (copy or download)"
          >
            <BracketsCurly size={14} /> JSON
          </Button>
          <Button variant="primary" size="sm" onClick={() => void onExport()} disabled={!prepared}>
            <FilePng size={14} /> Export PNG
          </Button>
        </div>
      </div>
      {parseError ? (
        <div className="border-b border-line bg-danger-soft px-4 py-2 text-caption text-secondary">
          {current ? `${current.name}: ` : ""}
          invalid diagram ({parseError.slice(0, 3).join("; ")})
        </div>
      ) : null}
      {issues.filter((i) => i.severity !== "info").length > 0 ? (
        <div
          className="border-b border-line bg-warn-soft px-4 py-2 text-caption text-secondary"
          title={`${issues.length} issue${issues.length === 1 ? "" : "s"} (incl. suggestions)`}
        >
          {issues
            .filter((i) => i.severity !== "info")
            .slice(0, 3)
            .map((i) => i.message)
            .join("; ")}
          {issues.filter((i) => i.severity !== "info").length > 3
            ? ` (+${issues.filter((i) => i.severity !== "info").length - 3} more)`
            : ""}
        </div>
      ) : null}
      {showSrc && raw ? (
        <div
          data-testid="diagram-source"
          className="flex min-h-0 flex-none flex-col border-t border-line bg-surface"
        >
          <div className="flex flex-none items-center gap-2 px-3 py-1.5">
            <BracketsCurly size={13} aria-hidden className="flex-none text-muted" />
            <span className="min-w-0 truncate font-mono text-caption text-dim" title={sel}>
              {sel}
            </span>
            <div className="ml-auto flex flex-none items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => void onCopySource()}>
                Copy
              </Button>
              <Button variant="ghost" size="sm" onClick={onDownloadSource}>
                <FileArrowDown size={14} /> Download
              </Button>
              <Button
                variant="ghost"
                size="sm" className="!w-8 !px-0"
                aria-label="Close source"
                title="Close source panel"
                onClick={() => setShowSrc(false)}
              >
                <X size={15} />
              </Button>
            </div>
          </div>
          <pre
            className="max-h-56 flex-1 overflow-auto px-3 pb-2 font-mono text-caption leading-relaxed text-secondary"
            aria-label="Diagram JSON source"
          >
            {prettySrc}
          </pre>
        </div>
      ) : null}
      <div ref={wrapRef} className="relative min-h-0 flex-1">
        <canvas
          ref={cvRef}
          className="absolute inset-0 h-full w-full cursor-grab"
          style={{ width: size.w || undefined, height: size.h || undefined }}
          aria-label="Diagram preview (read only)"
        />
      </div>
    </div>
  );
}

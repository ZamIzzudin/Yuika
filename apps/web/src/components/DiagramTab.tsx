"use client";
// D172/D229: tab Diagram — viewer read-only utk file .diagram.json (hasil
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
  ChatText,
  FileArrowDown,
  FileCsv,
  FilePng,
  Printer,
  Table,
  Eye,
  EyeSlash,
  FrameCorners,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  X,
} from "@phosphor-icons/react";
import type { FileNode } from "@yuika/contracts";
import type { DiagramAnnotation, DiagramDoc, DiagramNode } from "@yuika/core/diagram";
import { parseDiagramDoc } from "@yuika/core/diagram";
import { apiUrl, authFetch } from "@/lib/api";
import { Button, EmptyState, Select } from "./ui";
import { toastErr, toastOk } from "./ui/toast";
import { drawDiagramDoc, diagramFit, exportDiagramPng } from "@/lib/diagram/render";
import { chartLegendItems, csvRow, diagramCsv, filterDiagramDoc, groupNodes, isViewPristine, nodeCsvTable } from "@yuika/core/diagram";
import { printDiagram } from "@/lib/diagram/print";
import { diagramLint, isPositionedNode, prepareDiagramDoc } from "@yuika/core/diagram";
import { makeDiagramRefs, type DiagramRefPayload } from "@/lib/diagram/ref";
import { ANN_STYLE, annotationsByTarget } from "@/lib/diagram/edges";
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
  onAttachToChat,
}: {
  projectId: string;
  /** dari klik file .diagram.json di tab Files. */
  initialPath?: string | null;
  /** naik saat tree berubah (page.tsx poll) → refresh daftar file. */
  rev?: number;
  /** D229: node terpilih di-attach ke composer chat (paritas D180). */
  onAttachToChat?: (refs: DiagramRefPayload[]) => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sel, setSel] = useState<string>("");
  const [doc, setDoc] = useState<DiagramDoc | null>(null);
  // D175: raw disimpan utk panel source (pretty-print; fallback apa
  // adanya saat JSON invalid — membantu debug output persona).
  const [raw, setRaw] = useState<string | null>(null);
  const [showSrc, setShowSrc] = useState(false);
  // D176: annotation node target = hover tooltip (marker digambar di
  // canvas; pointer di atas node → daftar catatan muncul mengikuti kursor).
  const [tip, setTip] = useState<{ x: number; y: number; id: string } | null>(null);
  const [parseError, setParseError] = useState<string[] | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  // D229: seleksi node (click = single, Shift+click = toggle,
  // Shift+drag = marquee) utk attach ke chat. Overlay digambar di
  // canvas interaktif SETELAH render doc; export PNG merender doc
  // terpisah jadi seleksi tidak pernah bocor ke file.
  const [selIds, setSelIds] = useState<string[]>([]);
  const [marq, setMarq] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  // D243: view filter (read-only) — series/legend hidden + collapse
  // group. TIDAK menyentuh file; export merender doc pristine.
  const [hiddenSeries, setHiddenSeries] = useState<string[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const [showData, setShowData] = useState(false);
  const viewKey = hiddenSeries.join("\u0000") + ":" + collapsedGroups.join("\u0000");
  const marqRef = useRef<{ x0: number; y0: number; moved: boolean } | null>(null);

  // D229: seleksi di-reset saat file/dokumen berganti; D243: view
  // filter ikut di-reset (filter milik penjelajahan per dokumen).
  useEffect(() => {
    setSelIds([]);
    setMarq(null);
    setHiddenSeries([]);
    setCollapsedGroups([]);
    setShowData(false);
  }, [sel, doc]);
  const assetTick = useAssetNotify();
  // D174: prepare (auto-layout + band judul) + lint (masalah visual
  // dihasilkan persona; bar amber utk user, bukan error keras).
  // D243: DUA jalur prepare — VIEW (canvas: filter diterapkan) vs
  // PRISTINE (export PNG/CSV/print + lint: output persona apa adanya —
  // paritas prinsip D229: view state tidak pernah bocor ke file).
  const prepared = useMemo(
    () => (doc ? prepareDiagramDoc(filterDiagramDoc(doc, { hiddenSeries, collapsedGroups })) : null),
    // viewKey = derivat hiddenSeries/collapsedGroups (guard deps eksplisit).
    [doc, viewKey],
  );
  const preparedDoc = useMemo(() => (doc ? prepareDiagramDoc(doc) : null), [doc]);
  const issues = useMemo(() => (preparedDoc ? diagramLint(preparedDoc) : []), [preparedDoc]);
  const annByTarget = useMemo(() => (prepared ? annotationsByTarget(prepared) : new Map<string, DiagramAnnotation[]>()), [prepared]);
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
    // D229: overlay seleksi + marquee (interaktif saja, bukan export).
    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);
    const lw = 2 / view.scale;
    for (const n of prepared.nodes) {
      if (!selIds.includes(n.id)) continue;
      if (!isPositionedNode(n) || n.x === undefined || n.y === undefined) continue;
      ctx.fillStyle = "rgba(0,124,247,0.10)";
      ctx.strokeStyle = "rgba(0,124,247,0.9)";
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(n.x - 3, n.y - 3, (n.w ?? 0) + 6, (n.h ?? 0) + 6, 6);
      ctx.fill();
      ctx.stroke();
    }
    if (marq) {
      const mx = Math.min(marq.x0, marq.x1);
      const my = Math.min(marq.y0, marq.y1);
      const mw = Math.abs(marq.x1 - marq.x0);
      const mh = Math.abs(marq.y1 - marq.y0);
      ctx.fillStyle = "rgba(0,124,247,0.06)";
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = "rgba(0,124,247,0.8)";
      ctx.lineWidth = lw;
      ctx.setLineDash([6 / view.scale, 4 / view.scale]);
      ctx.strokeRect(mx, my, mw, mh);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }, [prepared, view, size.w, size.h, assetTick, selIds, marq]);

  // D176: hover tooltip annotation — hit-test node ber-annotation di world
  // coords (inverse transform view); tooltip React overlay (canvas tetap
  // satu jalur render, overlay tidak ikut export PNG — export memakai
  // notes strip).
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || !prepared || !view) return;
    const onHover = (e: MouseEvent) => {
      if (dragRef.current) {
        setTip(null);
        return;
      }
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const wx = (mx - view.ox) / view.scale;
      const wy = (my - view.oy) / view.scale;
      let hit: string | null = null;
      for (const n of prepared.nodes) {
        if (!annByTarget.has(n.id)) continue;
        const b = n.type === "group" ? null : n;
        if (!b || b.x === undefined || b.y === undefined) continue;
        const w = b.w ?? 0;
        const h = b.h ?? 0;
        if (wx >= b.x && wx <= b.x + w && wy >= b.y && wy <= b.y + h) {
          hit = n.id;
          break;
        }
      }
      cv.style.cursor = hit ? "help" : "grab";
      setTip(hit ? { x: mx, y: my, id: hit } : null);
    };
    const onLeave = () => setTip(null);
    cv.addEventListener("mousemove", onHover);
    cv.addEventListener("mouseleave", onLeave);
    return () => {
      cv.removeEventListener("mousemove", onHover);
      cv.removeEventListener("mouseleave", onLeave);
    };
  }, [prepared, view, annByTarget]);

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
    // D229: world coords + hit-test node (posisi resolved oleh prepare).
    const toWorld = (e: MouseEvent): { wx: number; wy: number } => {
      const rect = cv.getBoundingClientRect();
      return {
        wx: (e.clientX - rect.left - (view?.ox ?? 0)) / (view?.scale ?? 1),
        wy: (e.clientY - rect.top - (view?.oy ?? 0)) / (view?.scale ?? 1),
      };
    };
    const nodeAt = (wx: number, wy: number): string | null => {
      if (!prepared) return null;
      for (let i = prepared.nodes.length - 1; i >= 0; i--) {
        const n = prepared.nodes[i]!;
        if (!isPositionedNode(n) || n.x === undefined || n.y === undefined) continue;
        if (wx >= n.x && wx <= n.x + (n.w ?? 0) && wy >= n.y && wy <= n.y + (n.h ?? 0)) return n.id;
      }
      return null;
    };
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const { wx, wy } = toWorld(e);
      if (e.shiftKey) {
        const hit = nodeAt(wx, wy);
        if (hit) {
          // Shift+click = toggle satu node.
          setSelIds((cur) => (cur.includes(hit) ? cur.filter((i) => i !== hit) : [...cur, hit]));
          return;
        }
        // Shift+drag dari area kosong = marquee multi-select.
        marqRef.current = { x0: wx, y0: wy, moved: false };
        setMarq({ x0: wx, y0: wy, x1: wx, y1: wy });
        return;
      }
      const rect = cv.getBoundingClientRect();
      dragRef.current = { x: e.clientX, y: e.clientY, ox: view?.ox ?? 0, oy: view?.oy ?? 0 };
      cv.style.cursor = "grabbing";
      void rect;
    };
    const onMove = (e: MouseEvent) => {
      const m = marqRef.current;
      if (m) {
        const { wx, wy } = toWorld(e);
        if (Math.abs(wx - m.x0) + Math.abs(wy - m.y0) > 3) m.moved = true;
        setMarq((cur) => (cur ? { ...cur, x1: wx, y1: wy } : cur));
        return;
      }
      const d = dragRef.current;
      if (!d) return;
      setView((v) => (v ? { ...v, ox: d.ox + (e.clientX - d.x), oy: d.oy + (e.clientY - d.y) } : v));
    };
    const onUp = (e: MouseEvent) => {
      const m = marqRef.current;
      if (m) {
        marqRef.current = null;
        setMarq(null);
        if (m.moved && prepared) {
          const { wx, wy } = toWorld(e);
          const x0 = Math.min(m.x0, wx);
          const x1 = Math.max(m.x0, wx);
          const y0 = Math.min(m.y0, wy);
          const y1 = Math.max(m.y0, wy);
          const hits: string[] = [];
          for (const n of prepared.nodes) {
            if (!isPositionedNode(n) || n.x === undefined || n.y === undefined) continue;
            const nx1 = n.x + (n.w ?? 0);
            const ny1 = n.y + (n.h ?? 0);
            if (n.x <= x1 && nx1 >= x0 && n.y <= y1 && ny1 >= y0) hits.push(n.id);
          }
          setSelIds(hits);
        }
        return;
      }
      const d = dragRef.current;
      if (d) {
        const moved = Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) >= 4;
        if (!moved) {
          // click tanpa drag: pilih node (atau kosongkan).
          const { wx, wy } = toWorld(e);
          const hit = nodeAt(wx, wy);
          setSelIds(hit ? [hit] : []);
        }
      }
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

  // D229: node terpilih → chip composer (paritas D180 sculpt attach).
  function attachSelected(): void {
    if (!doc || selIds.length === 0 || !onAttachToChat) return;
    const refs = makeDiagramRefs(sel, doc, selIds);
    if (refs.length > 0) onAttachToChat(refs);
  }

  async function onExport(): Promise<void> {
    if (!preparedDoc) return;
    try {
      const name = await exportDiagramPng(preparedDoc);
      toastOk(`Exported ${name}`);
    } catch (e) {
      toastErr(e instanceof Error && /tainted|SecurityError/i.test(e.message) ? "Export blocked by image CORS, use local files" : "Export failed, try again");
    }
  }

  // D242: CSV data — hanya node ber-data (chart/table); node visual
  // murni bukan data (jujur, bukan bagian ekspor data).
  function onExportCsv(): void {
    if (!preparedDoc) return;
    const r = diagramCsv(preparedDoc);
    if (!r) {
      toastErr("No chart or table data to export");
      return;
    }
    const name = (current?.name ?? "diagram.json").replace(/.diagram.json$/i, "").replace(/.json$/i, "") + "-data.csv";
    try {
      const blob = new Blob([r.csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 8000);
      toastOk(`Exported ${name} (${r.sections} data node${r.sections > 1 ? "s" : ""})`);
    } catch {
      toastErr("Export failed, try again");
    }
  }

  // D242: print/PDF via dialog print browser (raster 2x, jalur render
  // yang sama dengan PNG — invariant utuh; SVG vektor ditunda: renderer
  // kedua = risiko divergensi).
  async function onPrint(): Promise<void> {
    if (!preparedDoc) return;
    try {
      await printDiagram(preparedDoc, preparedDoc.title);
    } catch {
      toastErr("Print failed (image CORS?), use Export PNG");
    }
  }

  // D243: node terpilih utk sheet DATA — dicari di doc ASLI (pristine),
  // bukan view: data yang diinspeksi = data persona, bukan hasil filter.
  const dataNode =
    doc && selIds.length === 1 ? (doc.nodes.find((n) => n.id === selIds[0]) ?? null) : null;
  const dataTbl = dataNode ? nodeCsvTable(dataNode) : null;
  const dataLegend = doc && dataNode ? (chartLegendItems(doc).find((l) => l.nodeId === dataNode.id) ?? null) : null;
  // D243: group dari node terpilih (drill-down: anak → collapse grupnya).
  const parentGroup =
    doc && selIds.length === 1
      ? (doc.nodes.find(
          (n): n is Extract<DiagramNode, { type: "group" }> => n.type === "group" && n.children.includes(selIds[0] ?? ""),
        ) ?? null)
      : null;

  function toggleSeries(name: string): void {
    setHiddenSeries((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  }
  function toggleCollapse(groupId: string): void {
    setCollapsedGroups((prev) => (prev.includes(groupId) ? prev.filter((x) => x !== groupId) : [...prev, groupId]));
  }
  function resetView(): void {
    setHiddenSeries([]);
    setCollapsedGroups([]);
  }
  function downloadNodeCsv(): void {
    if (!dataNode || !dataTbl) return;
    const slugN = ((dataNode.type === "group" ? dataNode.label : dataNode.title) ?? dataNode.id)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60);
    const name = `${slugN || "node"}-data.csv`;
    try {
      const csv = [csvRow(dataTbl.header), ...dataTbl.rows.map(csvRow)].join("\r\n") + "\r\n";
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 8000);
      toastOk(`Downloaded ${name}`);
    } catch {
      toastErr("Download failed, try again");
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
          {selIds.length > 0 ? (
            <span className="mr-1 hidden text-caption text-accent sm:inline" data-testid="diagram-sel-count">
              {selIds.length} selected
            </span>
          ) : (
            <span className="mr-1 hidden text-caption text-dim sm:inline">Read only</span>
          )}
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
          {selIds.length === 1 ? (
            <Button
              variant={showData ? "primary" : "ghost"}
              size="sm"
              onClick={() => setShowData((v) => !v)}
              title="Inspect the selected node data (drill-down, view-only)"
              data-testid="diagram-data-toggle"
            >
              <Table size={14} /> Data
            </Button>
          ) : null}
          {onAttachToChat && selIds.length > 0 ? (
            <Button variant="primary" size="sm" onClick={attachSelected} data-testid="diagram-attach">
              <ChatText size={14} /> Attach to chat{selIds.length > 1 ? ` (${selIds.length})` : ""}
            </Button>
          ) : null}
          {selIds.length > 0 ? (
            <Button
              variant="ghost"
              size="sm" className="!w-8 !px-0"
              aria-label="Clear selection"
              title="Clear node selection"
              onClick={() => setSelIds([])}
            >
              <X size={15} />
            </Button>
          ) : null}
          <Button variant="primary" size="sm" onClick={() => void onExport()} disabled={!prepared}>
            <FilePng size={14} /> Export PNG
          </Button>
          <Button variant="ghost" size="sm" onClick={onExportCsv} disabled={!prepared} title="Chart and table data as CSV">
            <FileCsv size={14} /> Export CSV
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void onPrint()} disabled={!prepared} title="Print dialog - choose Save as PDF" aria-label="Print or save as PDF">
            <Printer size={14} /> Print / PDF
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
      {!isViewPristine({ hiddenSeries, collapsedGroups }) ? (
        <div
          data-testid="diagram-view-filter"
          className="flex items-center gap-2 border-b border-line bg-surface px-4 py-1.5 text-caption text-secondary"
        >
          <EyeSlash size={13} aria-hidden className="flex-none text-muted" />
          <span>
            View filtered: {hiddenSeries.length} series hidden, {collapsedGroups.length} group
            {collapsedGroups.length === 1 ? "" : "s"} collapsed (export stays pristine)
          </span>
          {collapsedGroups.length > 0 ? (
            <span className="ml-2 flex items-center gap-1">
              {((doc ? doc.nodes.filter((n): n is Extract<DiagramNode, { type: "group" }> => n.type === "group" && collapsedGroups.includes(n.id)) : [])).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  aria-label={`Expand group ${g.label ?? g.id}`}
                  title="Expand this group"
                  className="flex items-center gap-1 rounded-full border border-accent px-2 py-0.5 text-[11px]"
                  onClick={() => toggleCollapse(g.id)}
                >
                  <Eye size={11} />
                  {g.label ?? g.id}
                </button>
              ))}
            </span>
          ) : null}
          <Button variant="ghost" size="sm" className="ml-auto" aria-label="Reset view filter" onClick={resetView}>
            Reset
          </Button>
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1">
        <div ref={wrapRef} className="relative min-h-0 flex-1">
          <canvas
            ref={cvRef}
            className="absolute inset-0 h-full w-full cursor-grab"
            style={{ width: size.w || undefined, height: size.h || undefined }}
            aria-label="Diagram preview (read only)"
            data-node-count={prepared?.nodes.length ?? 0}
          />
          {tip && annByTarget.get(tip.id) ? (
            <div
              data-testid="diagram-tooltip"
              className="pointer-events-none absolute z-10 max-w-[320px] rounded-lg border border-line bg-surface p-2.5 shadow-xl"
              style={{
                left: Math.min(tip.x + 16, Math.max(8, size.w - 336)),
                top: Math.max(8, tip.y - 60),
              }}
              role="tooltip"
            >
              {(annByTarget.get(tip.id) ?? []).map((a, i) => {
                const st = ANN_STYLE[a.kind ?? "note"]!;
                return (
                  <div key={i} className="flex items-start gap-2 py-0.5">
                    <span
                      className="mt-0.5 flex-none text-[9px] font-bold uppercase tracking-wide"
                      style={{ color: st.color }}
                    >
                      {st.tag}
                    </span>
                    <span className="min-w-0 text-[11px] leading-snug text-secondary">{a.text}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
        {/* D176: source JSON sebagai SIDE SHEET kanan (panjang ke bawah,
            scroll vertikal) — bukan panel bawah yang memakan tinggi. */}
        {showSrc && raw ? (
          <aside
            data-testid="diagram-source"
            aria-label="Diagram JSON source"
            className="diagram-sheet-in flex min-h-0 w-[38%] min-w-[300px] max-w-[560px] flex-none flex-col border-l border-line bg-surface"
          >
            <div className="flex flex-none items-center gap-2 border-b border-line px-3 py-1.5">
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
              className="min-h-0 flex-1 overflow-auto whitespace-pre px-3 py-2 font-mono text-caption leading-relaxed text-secondary"
            >
              {prettySrc}
            </pre>
          </aside>
        ) : null}
        {/* D243: sheet DATA node terpilih — drill-down read-only: data
            pristine + toggle series (legend filter) + collapse group +
            CSV per node. Tidak ada editing (persona = sumber). */}
        {showData ? (
          <aside
            data-testid="diagram-data"
            aria-label="Node data"
            className="diagram-sheet-in flex min-h-0 w-[38%] min-w-[300px] max-w-[560px] flex-none flex-col border-l border-line bg-surface"
          >
            <div className="flex flex-none items-center gap-2 border-b border-line px-3 py-1.5">
              <Table size={13} aria-hidden className="flex-none text-muted" />
              <span className="min-w-0 truncate font-mono text-caption text-dim" title={dataNode?.id ?? ""}>
                {dataNode
                  ? (dataNode.type === "group" ? (dataNode.label ?? dataNode.id) : (dataNode.title ?? dataNode.id))
                  : "no selection"}
              </span>
              <div className="ml-auto flex flex-none items-center gap-1">
                {dataTbl ? (
                  <Button variant="ghost" size="sm" onClick={downloadNodeCsv}>
                    <FileArrowDown size={14} /> CSV
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  className="!w-8 !px-0"
                  aria-label="Close data"
                  title="Close data panel"
                  onClick={() => setShowData(false)}
                >
                  <X size={15} />
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-3 py-2 text-caption text-secondary">
              {!dataNode ? (
                <p className="text-dim">Select a node in the canvas to inspect its data.</p>
              ) : dataLegend ? (
                <div className="mb-2">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted">Series visibility</p>
                  <div className="flex flex-wrap gap-1.5">
                    {dataLegend.series.map((nm) => {
                      const hidden = hiddenSeries.includes(nm);
                      return (
                        <button
                          key={nm}
                          type="button"
                          aria-pressed={!hidden}
                          title={hidden ? "Show this series" : "Hide this series (view only)"}
                          className={hidden ? "flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-dim" : "flex items-center gap-1 rounded-full border border-accent px-2 py-0.5 text-[11px] text-secondary"}
                          onClick={() => toggleSeries(nm)}
                        >
                          {hidden ? <EyeSlash size={12} /> : <Eye size={12} />}
                          {nm}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              {parentGroup ? (
                <div className="mb-2 flex items-center gap-2 rounded-lg border border-line px-2 py-1.5">
                  <span className="text-dim">In group</span>
                  <span className="truncate font-semibold">{parentGroup.label ?? parentGroup.id}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    aria-pressed={collapsedGroups.includes(parentGroup.id)}
                    title="Collapse hides this group children in the view (export stays pristine)"
                    onClick={() => toggleCollapse(parentGroup.id)}
                  >
                    {collapsedGroups.includes(parentGroup.id) ? "Expand" : "Collapse"}
                  </Button>
                </div>
              ) : null}
              {dataNode?.type === "group" ? (
                <div className="mb-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-pressed={collapsedGroups.includes(dataNode.id)}
                    onClick={() => toggleCollapse(dataNode.id)}
                  >
                    {collapsedGroups.includes(dataNode.id) ? "Expand children" : "Collapse children"}
                    ({dataNode.children.length})
                  </Button>
                </div>
              ) : null}
              {dataTbl ? (
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr>
                      {dataTbl.header.map((h, i) => (
                        <th key={i} className="border-b border-line px-1.5 py-1 text-left font-semibold text-dim">
                          {String(h === "" ? "" : h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dataTbl.rows.map((r, ri) => (
                      <tr key={ri}>
                        {r.map((c, ci) => (
                          <td key={ci} className="border-b border-line/50 px-1.5 py-1">
                            {c == null ? "" : String(c)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-dim">This node carries no chart or table data.</p>
              )}
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

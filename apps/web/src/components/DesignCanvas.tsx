"use client";
// P3-CANVAS: editor desain embedded — canvas 2D murni (zero-dep), model
// Penpot-inspired (pages → frame/rect/circle/text). Persona menggambar via
// tools design_*; user melihat & mengedit di sini (select/move/resize,
// toolbar create, props panel, zoom/pan, undo/redo, multi-page).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowsIn,
  Circle,
  FrameCorners,
  Image as ImageIcon,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  Rectangle,
  TextAa,
  Trash,
  ArrowCounterClockwise,
  ArrowClockwise,
  Plus,
  CopySimple,
  Stack,
  ArrowsOutSimple,
  ChatCircleDots,
  SidebarSimple,
  FilePng,
  FileZip,
} from "@phosphor-icons/react";
import type { DesignFile, DesignPage, DesignShape } from "@yuika/core/design";
import { apiUrl, authFetch } from "@/lib/api";
import { getAssetImage, loadAsset, useAssetNotify } from "@/lib/designAssets";
import {
  getIconImage,
  loadIcon,
  useIconNotify,
  iconUrl,
} from "@/lib/iconAssets";
import { collectFontFamilies, ensureFont } from "@/lib/fontLoader";
import { FONT_BANK, ICON_CATEGORIES } from "@yuika/core/design/client";
import { makeDesignRefs, type DesignRefPayload } from "@/lib/designRef";
import { exportFileZip, exportPagePng, exportShapePng } from "@/lib/designExport";
import { toastOk, toastErr } from "./ui/toast";
import { Button, Chip, Dropdown } from "@/components/ui";
import { DesignLayers } from "@/components/DesignLayers";
// P2-QUA-1 split: pure geometry + ops + renderer + ruler + props panel;
// DesignCanvas.tsx tetap jadi komposisi React (state, pointer, toolbar).
import {
  type Dir,
  type GuideLine,
  type Pt,
  type Tool,
  HANDLE_DIRS,
  R,
  canvasPos,
  computeSnap,
  findContainer,
  guideTargets,
  hasChildren,
  handlePoints,
  marqueeContextAt,
  pickMarquee,
  resizeRect,
} from "./design/geometry";
import {
  applyAutoReparent,
  applyCreateShape,
  applyDeleteSelection,
  applyGroup,
  applyPaste,
  applyReparent,
  applyUngroup,
  copySelection,
  getClip,
  groupPlan,
  pastePlan,
  setFrameBackground,
  ungroupPlan,
} from "./design/ops";
import { drawShape } from "./design/render";
import { Ruler } from "./design/Ruler";
import { ShapeProps } from "./design/ShapeProps";


interface Props {
  fileId: string;
  /** D92: dipakai upload image asset (scope uploads project). */
  projectId: string;
  /** D91: slot ujung kanan toolbar (pemilih file + Try it) — dipasang oleh
   *  DesignTab agar satu baris dengan tools & chip Saved. */
  headerRight?: React.ReactNode;
  /** D93: klik kanan shape → "Attach to chat" → chip di composer chat. */
  onAttachToChat?: (refs: DesignRefPayload[]) => void;
}

export function DesignCanvas(props: Props): React.ReactElement | null {
  const [file, setFile] = useState<DesignFile | null>(null);
  const [pageId, setPageId] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  /** D93: menu klik kanan (attach to chat; D171: + export PNG) — null =
   * tertutup. target = shape yang di-klik kanan (export); ids = seleksi
   * penuh (attach bisa multi). */
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    ids: string[];
    target: string;
  } | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [view, setView] = useState({ zoom: 0.5, ox: 60, oy: 40 });
  /** D96: garis bantu aktif saat drag (null = tidak ada). */
  const [guides, setGuides] = useState<GuideLine[] | null>(null);
  /** D96: posisi kursor world utk indikator ruler. */
  const [ptrWorld, setPtrWorld] = useState<Pt | null>(null);
  /** D96: layers panel foldable — canvas bisa lebih lebar (persist). */
  const [layersOpen, setLayersOpen] = useState(true);
  useEffect(() => {
    if (localStorage.getItem("yuika.design.layersOpen") === "0")
      setLayersOpen(false);
  }, []);
  const toggleLayers = () =>
    setLayersOpen((o) => {
      localStorage.setItem("yuika.design.layersOpen", o ? "0" : "1");
      return !o;
    });
  const [uploading, setUploading] = useState(false);
  /** D92: state terbaru utk handler asinkron (onUp auto-parent, paste, dll). */
  const liveRef = useRef<{
    file: DesignFile | null;
    page: DesignPage | null;
    sel: Set<string>;
  }>({
    file: null,
    page: null,
    sel: new Set(),
  });
  liveRef.current = {
    file,
    page: file?.pages.find((p) => p.id === pageId) ?? null,
    sel,
  };
  const assetTick = useAssetNotify();
  const iconTick = useIconNotify();
  const [fontTick, setFontTick] = useState(0);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  /** Zoom menjaga titik kanvas di bawah `at` (px relatif stage); null = tengah. */
  const zoomAt = useCallback(
    (at: { x: number; y: number } | null, factor: number) => {
      setView((v) => {
        const z = Math.min(4, Math.max(0.05, v.zoom * factor));
        if (z === v.zoom) return v;
        const rect = wrapRef.current?.getBoundingClientRect();
        const mx = at?.x ?? (rect ? rect.width / 2 : 0);
        const my = at?.y ?? (rect ? rect.height / 2 : 0);
        // screen = (world + o) * z → jaga world tetap di bawah kursor
        const wx = mx / v.zoom - v.ox;
        const wy = my / v.zoom - v.oy;
        return { zoom: z, ox: mx / z - wx, oy: my / z - wy };
      });
    },
    [],
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const undoStack = useRef<DesignFile[]>([]);
  const redoStack = useRef<DesignFile[]>([]);
  const drag = useRef<
    | {
        kind: "move";
        start: Pt;
        orig: Map<string, Pt>;
        moved: boolean;
        /** D96: bbox absolut seleksi saat mulai drag + kandidat snap. */
        bbox: { x0: number; y0: number; x1: number; y1: number };
        guides: ReturnType<typeof guideTargets>;
      }
    | {
        kind: "resize";
        handle: Dir;
        id: string;
        orig: { x: number; y: number; width: number; height: number };
        start: Pt;
      }
    | { kind: "create"; start: Pt; type: Tool }
    | { kind: "pan"; start: Pt; vo: { ox: number; oy: number } }
    | {
        kind: "frame-pending";
        start: Pt;
        startClient: Pt;
        id: string;
        /** Basis seleksi saat marquee additive (shift). */
        base: Set<string>;
      }
    | {
        kind: "marquee";
        start: Pt;
        /** Frame root konteks seleksi (start di dalamnya) — kandidat =
         * anak-anaknya; null = level kanvas (roots). Paritas mental model
         * Figma: marquee memilih objek pada level container tempat mulai. */
        context: string | null;
        /** Basis seleksi saat marquee additive (shift). */
        base: Set<string>;
      }
    | null
  >(null);
  // D139: space = pan sementara (Figma-like); marquee = multi-select via drag
  const [spaceDown, setSpaceDown] = useState(false);
  const [panning, setPanning] = useState(false);
  const [marquee, setMarquee] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await authFetch(apiUrl(`/api/design/files/${props.fileId}`));
      if (!r.ok) return;
      const j = (await r.json()) as { file: DesignFile };
      setFile((cur) => {
        // jangan timpa hasil edit lokal yang belum tersimpan
        if (cur && dirty) return cur;
        if (cur && j.file.revn < cur.revn) return cur;
        return j.file;
      });
      setPageId((p) =>
        j.file.pages.some((pg) => pg.id === p)
          ? p
          : (j.file.pages[0]?.id ?? ""),
      );
    } catch {
      /* offline */
    }
  }, [props.fileId, dirty]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 12_000); // persona juga bisa menggambar
    return () => clearInterval(t);
  }, [load]);

  const page: DesignPage | null = useMemo(
    () => file?.pages.find((p) => p.id === pageId) ?? null,
    [file, pageId],
  );

  /** D90: zoom + center ke satu shape (dipakai layers panel & filter). */
  const focusShape = useCallback(
    (id: string) => {
      if (!page) return;
      const s = page.shapes[id];
      const stage = wrapRef.current;
      if (!s || !stage) return;
      const pos = canvasPos(s, page);
      const bw = Math.max(40, s.width);
      const bh = Math.max(40, s.height);
      const pad = 140;
      const z = Math.min(
        2,
        Math.max(
          0.1,
          Math.min(
            (stage.clientWidth - pad) / bw,
            (stage.clientHeight - pad) / bh,
          ),
        ),
      );
      setView({
        zoom: z,
        ox: stage.clientWidth / 2 / z - (pos.x + s.width / 2),
        oy: stage.clientHeight / 2 / z - (pos.y + s.height / 2),
      });
    },
    [page],
  );

  /** Fit semua konten halaman ke viewport (padding 60px). */
  const fitView = useCallback(() => {
    const stage = wrapRef.current;
    if (!stage || !page) return;
    const shapes = Object.values(page.shapes);
    if (shapes.length === 0) {
      setView({ zoom: 0.5, ox: 60, oy: 40 });
      return;
    }
    let bx = Infinity,
      by = Infinity,
      bx2 = -Infinity,
      by2 = -Infinity;
    for (const s of shapes) {
      if (s.hidden) continue;
      const p = canvasPos(s, page);
      bx = Math.min(bx, p.x);
      by = Math.min(by, p.y);
      bx2 = Math.max(bx2, p.x + s.width);
      by2 = Math.max(by2, p.y + s.height);
    }
    const bw = Math.max(1, bx2 - bx),
      bh = Math.max(1, by2 - by);
    const pad = 60;
    const z = Math.min(
      4,
      Math.max(
        0.05,
        Math.min(
          (stage.clientWidth - pad * 2) / bw,
          (stage.clientHeight - pad * 2) / bh,
        ),
      ),
    );
    setView({
      zoom: z,
      ox: (stage.clientWidth - bw * z) / 2 - bx * z,
      oy: (stage.clientHeight - bh * z) / 2 - by * z,
    });
  }, [page]);

  // D127 (fix "konten tidak tampil di tab Design"): fit otomatis saat file /
  // halaman dimuat atau halaman diganti. Sebelumnya fitView HANYA tombol
  // toolbar - view awal statis (zoom 0.5, ox 60) membuat layar lebar terpotong
  // off-canvas, sementara mode "Try it" selalu fit → terlihat "lengkap" di
  // sana tapi "hilang" di canvas. Guard key mencegah re-fit saat poll revn.
  const fittedFor = useRef<string>("");
  useEffect(() => {
    if (!file || !page) return;
    const key = `${file.id}:${page.id}`;
    if (fittedFor.current === key) return;
    fittedFor.current = key;
    fitView();
  }, [file, page, fitView]);

  // D109: export PNG halaman aktif / ZIP semua halaman (2x scale).
  // D140: ZIP terstruktur — full canvas per halaman + tiap screen + tiap
  // komponen (frame non-root) sebagai PNG tersendiri.
  const [exporting, setExporting] = useState(false);
  const doExportPng = useCallback(async () => {
    if (!file || !page) return;
    setExporting(true);
    try {
      const name = await exportPagePng(file, page);
      toastOk(`Exported ${name}`);
    } catch {
      toastErr("Export failed, try again");
    } finally {
      setExporting(false);
    }
  }, [file, page]);
  const doExportZip = useCallback(async () => {
    if (!file) return;
    setExporting(true);
    try {
      const r = await exportFileZip(file);
      toastOk(`Exported ${r.name} (${r.pages} pages, ${r.screens} screens, ${r.components} components)`);
    } catch {
      toastErr("Export failed, try again");
    } finally {
      setExporting(false);
    }
  }, [file]);

  // ---- render loop ----
  useEffect(() => {
    const cv = canvasRef.current;
    const wrap = wrapRef.current;
    if (!cv || !wrap || !page) return;
    const dpr = window.devicePixelRatio || 1;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.width = `${w}px`;
    cv.style.height = `${h}px`;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0c0c10";
    ctx.fillRect(0, 0, w, h);
    // dots grid
    ctx.fillStyle = "#1c1c24";
    const step = 24 * view.zoom;
    if (step > 6) {
      for (let gx = (view.ox * view.zoom) % step; gx < w; gx += step)
        for (let gy = (view.oy * view.zoom) % step; gy < h; gy += step)
          ctx.fillRect(gx, gy, 1, 1);
    }
    // background halaman
    ctx.fillStyle = page.background;
    ctx.fillRect(
      (view.ox + 0) * view.zoom,
      (view.oy + 0) * view.zoom,
      20000 * view.zoom,
      20000 * view.zoom,
    );
    for (const id of page.roots) {
      const s = page.shapes[id];
      if (s) drawShape(ctx, s, page, sel, view, 0, sel.size === 1);
    }
  }, [file, page, sel, view, assetTick, iconTick, fontTick]);

  // D102: pastikan semua Google Fonts yang dipakai file ini termuat sebelum
  // render teks (CDN gagal/offline -> fallback system font, tanpa error).
  useEffect(() => {
    if (!file) return;
    let alive = true;
    void (async () => {
      const fams = collectFontFamilies(file);
      await Promise.all(fams.map((f) => ensureFont(f)));
      if (alive) setFontTick((t) => t + 1);
    })();
    return () => {
      alive = false;
    };
  }, [file]);

  // D92: wheel NON-PASSIVE — React onWheel bersifat passive sehingga
  // preventDefault tidak mencegah zoom browser (Ctrl+wheel). Dipasang
  // manual agar Ctrl/⌘+wheel = zoom kanvas (anchored ke kursor),
  // Shift+wheel = geser horizontal, wheel = pan.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent): void => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const f = Math.exp(-e.deltaY * 0.0016);
        zoomAt({ x: e.clientX - rect.left, y: e.clientY - rect.top }, f);
      } else if (e.shiftKey) {
        e.preventDefault();
        setView((v) => ({ ...v, ox: v.ox - e.deltaY / v.zoom }));
      } else {
        setView((v) => ({
          ...v,
          ox: v.ox - e.deltaX / v.zoom,
          oy: v.oy - e.deltaY / v.zoom,
        }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, file]); // file: wrap belum ada saat "Loading canvas…" → re-attach saat siap

  const mutate = useCallback((fn: (f: DesignFile) => void) => {
    setFile((cur) => {
      if (!cur) return cur;
      undoStack.current.push(JSON.parse(JSON.stringify(cur)));
      if (undoStack.current.length > 50) undoStack.current.shift();
      redoStack.current = [];
      const next = JSON.parse(JSON.stringify(cur)) as DesignFile;
      fn(next);
      next.revn = cur.revn + 1;
      next.updatedAt = Date.now();
      return next;
    });
    setDirty(true);
  }, []);

  // ---- hit test ----
  const hit = useCallback(
    (wx: number, wy: number): DesignShape | null => {
      if (!page) return null;
      const test = (id: string): DesignShape | null => {
        const s = page.shapes[id];
        if (!s || s.hidden || s.locked) return null;
        const pos = canvasPos(s, page);
        if (s.type === "frame") {
          for (let i = s.children.length - 1; i >= 0; i--) {
            const r = test(s.children[i]!);
            if (r) return r;
          }
        }
        if (
          wx >= pos.x &&
          wx <= pos.x + s.width &&
          wy >= pos.y &&
          wy <= pos.y + s.height
        )
          return s;
        return null;
      };
      for (let i = page.roots.length - 1; i >= 0; i--) {
        const r = test(page.roots[i]!);
        if (r) return r;
      }
      return null;
    },
    [page],
  );

  const toWorld = useCallback(
    (e: React.PointerEvent): Pt => {
      const r = canvasRef.current!.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / view.zoom - view.ox,
        y: (e.clientY - r.top) / view.zoom - view.oy,
      };
    },
    [view],
  );

  const onDown = (e: React.PointerEvent) => {
    setCtxMenu(null);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    // D139: space ditahan / middle-click = pan sementara (Figma-like),
    // tool apapun, kapanpun — lebih prioritas dari seleksi/resize.
    if (spaceDown || e.button === 1) {
      e.preventDefault();
      setPanning(true);
      drag.current = {
        kind: "pan",
        start: { x: e.clientX, y: e.clientY },
        vo: { ox: view.ox, oy: view.oy },
      };
      return;
    }
    const w = toWorld(e);
    if (tool === "select") {
      // D92: resize — cek kena handle (screen px) utk seleksi tunggal dulu
      if (page && sel.size === 1) {
        const one = page.shapes[[...sel][0]!];
        if (one && !one.locked) {
          const abs = canvasPos(one, page);
          const rect = canvasRef.current?.getBoundingClientRect();
          if (rect) {
            for (const d of HANDLE_DIRS) {
              const hp = handlePoints(abs, one.width, one.height)[d];
              const px = (hp.x + view.ox) * view.zoom;
              const py = (hp.y + view.oy) * view.zoom;
              if (
                Math.abs(e.clientX - rect.left - px) <= 8 &&
                Math.abs(e.clientY - rect.top - py) <= 8
              ) {
                drag.current = {
                  kind: "resize",
                  handle: d,
                  id: one.id,
                  orig: {
                    x: one.x,
                    y: one.y,
                    width: one.width,
                    height: one.height,
                  },
                  start: w,
                };
                return;
              }
            }
          }
        }
      }
      const s = hit(w.x, w.y);
      if (s) {
        // D139: klik pada shape yang sudah terpilih (atau yang punya
        // ancestor terpilih — mis. child dalam kartu hasil marquee) =
        // PERTAHANKAN seleksi supaya drag menggerakkan group, paritas
        // Figma; jangan reset ke shape terdalam. Reset hanya saat klik
        // objek yang belum terpilih.
        let inSel = sel.has(s.id);
        let anc = s.parentId;
        while (!inSel && anc && page) {
          if (sel.has(anc)) inSel = true;
          else anc = page.shapes[anc]?.parentId ?? null;
        }
        if (e.shiftKey) {
          setSel((cur) => {
            const n = new Set(cur);
            if (n.has(s.id)) n.delete(s.id);
            else n.add(s.id);
            return n;
          });
        } else if (!inSel) setSel(new Set([s.id]));
        // D139 (paritas Figma): pointer-down di BACKGROUND frame berisi anak
        // (area frame tak tertutup anak — mis. layar) yang BELUM terpilih →
        // tunggu: klik (tanpa gerak) = pilih frame; DRAG = marquee dengan
        // konteks frame itu (anak-anaknya kandidat). Frame yang sudah
        // terpilih tetap draggable (move).
        if (
          s.type === "frame" &&
          s.children.length > 0 &&
          !inSel &&
          !e.shiftKey
        ) {
          drag.current = {
            kind: "frame-pending",
            start: w,
            startClient: { x: e.clientX, y: e.clientY },
            id: s.id,
            base: new Set<string>(),
          };
          return;
        }
        const orig = new Map<string, Pt>();
        for (const id of sel) {
          const sh = page?.shapes[id];
          if (sh && !sh.locked) orig.set(id, { x: sh.x, y: sh.y });
        }
        const mv = orig.size ? orig : new Map([[s.id, { x: s.x, y: s.y }]]);
        // D96: bbox absolut seleksi + kandidat garis bantu (sekali per drag)
        let bx0 = Infinity;
        let by0 = Infinity;
        let bx1 = -Infinity;
        let by1 = -Infinity;
        for (const id of mv.keys()) {
          const sh = page?.shapes[id];
          if (!sh) continue;
          const abs = canvasPos(sh, page);
          bx0 = Math.min(bx0, abs.x);
          by0 = Math.min(by0, abs.y);
          bx1 = Math.max(bx1, abs.x + sh.width);
          by1 = Math.max(by1, abs.y + sh.height);
        }
        drag.current = {
          kind: "move",
          start: w,
          orig: mv,
          moved: false,
          bbox: { x0: bx0, y0: by0, x1: bx1, y1: by1 },
          guides: page
            ? guideTargets(page, new Set(mv.keys()))
            : { xs: [], ys: [] },
        };
      } else {
        // D139: drag di area kosong = marquee multi-select (sebelumnya pan).
        // Pan tetap tersedia: space+drag, middle-click, wheel/trackpad.
        // Konteks = frame root tempat start (kandidat = anak-anaknya);
        // start di luar semua frame → kandidat = roots (layar).
        if (!page) return;
        const context = marqueeContextAt(page, w);
        const base = e.shiftKey ? new Set(sel) : new Set<string>();
        if (!e.shiftKey) setSel(base);
        drag.current = { kind: "marquee", start: w, context, base };
        setMarquee({ x0: w.x, y0: w.y, x1: w.x, y1: w.y });
      }
    } else {
      drag.current = { kind: "create", start: w, type: tool };
    }
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const wHover = toWorld(e);
    setPtrWorld(wHover);
    if (!d || !page || !file) return;
    const w = toWorld(e);
    if (d.kind === "pan") {
      setView((v) => ({
        ...v,
        ox: d.vo.ox + (e.clientX - d.start.x) / v.zoom,
        oy: d.vo.oy + (e.clientY - d.start.y) / v.zoom,
      }));
    } else if (d.kind === "frame-pending") {
      // D139: threshold gerak 6px layar → konversi jadi marquee (konteks =
      // frame tempat down); di bawah threshold masih dianggap klik.
      const dist = Math.hypot(e.clientX - d.startClient.x, e.clientY - d.startClient.y);
      if (dist > 6) {
        drag.current = { kind: "marquee", start: d.start, context: d.id, base: d.base };
        setMarquee({ x0: d.start.x, y0: d.start.y, x1: w.x, y1: w.y });
      }
    } else if (d.kind === "marquee") {
      setMarquee({ x0: d.start.x, y0: d.start.y, x1: w.x, y1: w.y });
    } else if (d.kind === "move") {
      let dx = w.x - d.start.x;
      let dy = w.y - d.start.y;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) d.moved = true;
      // D96: smart guides — edge/tengah seleksi di-snap ke edge/tengah
      // shape lain dalam radius 6px layar (Alt = tanpa snap).
      const lines: GuideLine[] = [];
      if (!e.altKey) {
        const s = computeSnap(d.bbox, d.guides, dx, dy, 6 / view.zoom);
        dx = s.dx;
        dy = s.dy;
        lines.push(...s.lines);
      }
      setGuides(lines.length ? lines : null);
      mutate((f) => {
        const pg = f.pages.find((p) => p.id === page.id);
        if (!pg) return;
        for (const [id, o] of d.orig) {
          const s = pg.shapes[id];
          if (s) {
            s.x = R(o.x + dx);
            s.y = R(o.y + dy);
          }
        }
      });
    } else if (d.kind === "resize") {
      // D92: resize via handle — sudut & sisi, clamp minimal 2px
      const dx = w.x - d.start.x;
      const dy = w.y - d.start.y;
      const { x, y, width, height } = resizeRect(d.orig, d.handle, dx, dy);
      mutate((f) => {
        const pg = f.pages.find((p) => p.id === page.id);
        const s = pg?.shapes[d.id];
        if (s) {
          s.x = R(x);
          s.y = R(y);
          s.width = R(width);
          s.height = R(height);
        }
      });
    } else if (d.kind === "create") {
      // preview digambar saat pointer up; cukup kursor
    }
  };

  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setGuides(null); // D96
    setMarquee(null); // D139
    setPanning(false); // D139
    if (!d || !page || !file) return;
    const w = toWorld(e);
    if (d.kind === "frame-pending") return; // klik: seleksi sudah di-set saat down
    if (d.kind === "marquee") {
      // D139: finalisasi seleksi (pure: pickMarquee) — frame kandidat
      // terpilih SEBAGAI UNIT, paritas mental model "komponen = frame".
      setSel(
        pickMarquee(page, d.context, d.base, {
          x0: Math.min(d.start.x, w.x),
          y0: Math.min(d.start.y, w.y),
          x1: Math.max(d.start.x, w.x),
          y1: Math.max(d.start.y, w.y),
        }),
      );
      return;
    }
    if (d.kind === "create") {
      const x = Math.min(d.start.x, w.x);
      const y = Math.min(d.start.y, w.y);
      let width = Math.abs(w.x - d.start.x);
      let height = Math.abs(w.y - d.start.y);
      let text: string | undefined;
      if (d.type === "text") {
        text = "Text";
        width = Math.max(width, 120);
        height = Math.max(height, 24);
      } else if (width < 4 || height < 4) {
        width = Math.max(width, 100);
        height = Math.max(height, 100);
      }
      // D92 (#9): object baru dibuat DI DALAM frame → jadi anak frame itu
      // (pusat bbox menentukan), koordinat relatif frame (ops.applyCreateShape).
      // (d.type "select" tak mungkin di cabang create — onDown memasukkan
      // hanya tool non-select ke drag create.)
      mutate((f) =>
        applyCreateShape(
          f,
          page.id,
          d.type as Exclude<Tool, "select">,
          x,
          y,
          width,
          height,
          text,
        ));
      setTool("select");
    } else if (d.kind === "move" && d.moved) {
      // D92 (#4): auto-parent — drop shape di atas frame/group → masuk
      // hirarkinya (pusat bbox); keluar dari semua frame → naik ke root
      // page (ops.applyAutoReparent, plan+apply pada clone mutate).
      const live = liveRef.current;
      if (!live.page) return;
      const pgId = live.page.id;
      mutate((f) => applyAutoReparent(f, pgId, d.orig.keys()));
    }
  };

  const save = useCallback(async () => {
    if (!file || !dirty) return;
    setSaving(true);
    try {
      const r = await authFetch(apiUrl(`/api/design/files/${file.id}`), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ file }),
      });
      if (r.ok) {
        const j = (await r.json()) as { revn: number };
        setFile((c) => (c ? { ...c, revn: j.revn } : c));
        setDirty(false);
      }
    } finally {
      setSaving(false);
    }
  }, [file, dirty]);

  // autosave debounce
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => void save(), 1500);
    return () => clearTimeout(t);
  }, [dirty, file, save]);

  const addPage = async () => {
    if (!file) return;
    if (dirty) await save(); // flush edit lokal sebelum mutasi server
    const r = await authFetch(apiUrl(`/api/design/files/${file.id}/pages`), {
      method: "POST",
    });
    if (r.ok) {
      const j = (await r.json()) as { pageId: string };
      await load();
      setPageId(j.pageId); // langsung aktifkan halaman baru
    }
  };

  /** D91: hapus halaman via API (setelah flush edit lokal); bila halaman
   *  aktif dihapus, pindah ke halaman tersisa pertama. */
  const deletePage = async (pid: string) => {
    if (!file || file.pages.length <= 1) return;
    const pg = file.pages.find((p) => p.id === pid);
    if (!pg) return;
    if (
      !window.confirm(
        `Delete page "${pg.name}" and all its shapes? This cannot be undone.`,
      )
    )
      return;
    if (dirty) await save();
    const r = await authFetch(
      apiUrl(`/api/design/files/${file.id}/pages/${pid}`),
      { method: "DELETE" },
    );
    if (r.ok) {
      const rest = file.pages.filter((p) => p.id !== pid);
      await load();
      if (pid === pageId) setPageId(rest[0]?.id ?? "");
      setSel(new Set());
    }
  };

  // ── D92: copy / paste / duplicate / group / ungroup / reparent ──────────

  /** Salin subtree shape terpilih (top-level only) ke clipboard internal.
   *  Koordinat top-level disimpan ABSOLUT agar paste bisa ke parent mana pun. */
  const copySel = useCallback((): void => {
    const live = liveRef.current;
    if (live.page) copySelection(live.page, live.sel);
  }, []);

  const pasteSel = useCallback((): void => {
    const live = liveRef.current;
    if (!live.page) return;
    const plan = pastePlan();
    if (!plan) return;
    const pgId = live.page.id;
    mutate((f) => applyPaste(f, pgId, plan));
    setSel(new Set(plan.tops));
  }, [mutate]);

  const duplicateSel = useCallback((): void => {
    copySel();
    pasteSel();
  }, [copySel, pasteSel]);

  /** Ctrl+G: gabungkan seleksi (>=2) jadi satu group — anak boleh beda
   *  parent (semua dinaikkan/diturunkan ke parent anak terpilih pertama,
   *  koordinat dikonversi). Group = wadah tanpa visual. */
  const groupSel = useCallback((): void => {
    const live = liveRef.current;
    const plan = live.page ? groupPlan(live.page, live.sel) : null;
    if (!plan || !live.page) return;
    const pgId = live.page.id;
    mutate((f) => applyGroup(f, pgId, plan));
    setSel(new Set([plan.gid]));
  }, [mutate]);

  /** Ctrl+Shift+G: bongkar group — anak naik ke parent group (koordinat
   *  dikonversi), group dihapus. */
  const ungroupSel = useCallback((): void => {
    const live = liveRef.current;
    const plan = live.page ? ungroupPlan(live.page, live.sel) : null;
    if (!plan || !live.page) return;
    const pgId = live.page.id;
    mutate((f) => applyUngroup(f, pgId, plan));
    setSel(new Set(plan.kids));
  }, [mutate]);

  /** D92 (#3): reparent dari layers panel drag & drop. */
  const moveShapeTo = useCallback(
    (sid: string, parentId: string | null) => {
      const live = liveRef.current;
      if (!live.page) return;
      const pgId = live.page.id;
      mutate((f) => applyReparent(f, pgId, sid, parentId));
    },
    [mutate],
  );

  /** D92 (#11): upload image → uploads/ project → shape image di tengah
   *  viewport. #12: handler "jadikan background frame" (dipakai props panel). */
  const uploadImage = useCallback(
    async (f: File): Promise<void> => {
      const live = liveRef.current;
      if (!live.page || !live.file) return;
      setUploading(true);
      try {
        const r = await authFetch(
          apiUrl(
            `/api/uploads?name=${encodeURIComponent(f.name)}&project=${props.projectId}&kind=image`,
          ),
          { method: "POST", body: await f.arrayBuffer() },
        );
        if (!r.ok) {
          console.error("image upload failed", r.status);
          return;
        }
        const j = (await r.json()) as { path: string };
        // tunggu decode sebentar utk ukuran natural (clamp 480px sisi terpanjang)
        for (let i = 0; i < 40 && !getAssetImage(j.path); i++) {
          loadAsset(j.path);
          await new Promise((res) => setTimeout(res, 120));
        }
        let w = 320;
        let h = 200;
        const probe = getAssetImage(j.path);
        if (probe) {
          const sc = Math.min(
            1,
            480 / Math.max(probe.naturalWidth, probe.naturalHeight),
          );
          w = Math.max(24, Math.round(probe.naturalWidth * sc));
          h = Math.max(24, Math.round(probe.naturalHeight * sc));
        }
        const stage = wrapRef.current;
        const cz = view.zoom;
        const cwx = stage ? stage.clientWidth / 2 / cz - view.ox : 0;
        const cwy = stage ? stage.clientHeight / 2 / cz - view.oy : 0;
        const x = R(cwx - w / 2);
        const y = R(cwy - h / 2);
        const pgId = live.page.id;
        const fid = live.file.id;
        const newId = crypto.randomUUID();
        mutate((f2) => {
          const ff = f2.pages.find((p) => p.id === pgId);
          if (!ff || f2.id !== fid) return;
          ff.shapes[newId] = {
            id: newId,
            name: f.name.replace(/\.[^.]+$/, "").slice(0, 60) || "Image",
            type: "image",
            x,
            y,
            width: w,
            height: h,
            fills: [{ color: "#1c1c24", opacity: 1 }],
            parentId: null,
            src: j.path,
            fit: "cover",
          };
          ff.roots.push(newId);
        });
        setSel(new Set([newId]));
      } finally {
        setUploading(false);
      }
    },
    [mutate, props.projectId, view],
  );

  /** #12: jadikan src image sebagai background frame penaungnya. */
  const useAsBackground = useCallback((): void => {
    const live = liveRef.current;
    if (!live.page) return;
    const pg0 = live.page;
    const one = live.sel.size === 1 ? pg0.shapes[[...live.sel][0]!] : null;
    if (!one || one.type !== "image") return;
    let frameId = one.parentId;
    if (
      !frameId ||
      !pg0.shapes[frameId] ||
      !hasChildren(pg0.shapes[frameId]!)
    ) {
      // cari frame root yang mengandung pusat image
      const abs = canvasPos(one, pg0);
      const cont = findContainer(
        pg0,
        abs.x + one.width / 2,
        abs.y + one.height / 2,
        new Set([one.id]),
      );
      frameId = cont ? cont.id : null;
    }
    if (!frameId) return;
    const pgId = pg0.id;
    const src = one.src;
    const fid = frameId;
    mutate((f) => setFrameBackground(f, pgId, fid, src));
  }, [mutate]);

  // keyboard: delete, undo/redo, copy/paste/duplicate, group/ungroup (D92)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName?.match(/INPUT|TEXTAREA|SELECT/))
        return;
      if (e.key === "Delete" || e.key === "Backspace") {
        if (sel.size && page && file) {
          const pgId = page.id;
          mutate((f) => applyDeleteSelection(f, pgId, sel));
          setSel(new Set());
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          const nx = redoStack.current.pop();
          if (nx && file) {
            undoStack.current.push(JSON.parse(JSON.stringify(file)));
            setFile(nx);
            setDirty(true);
          }
        } else {
          const prev = undoStack.current.pop();
          if (prev && file) {
            redoStack.current.push(JSON.parse(JSON.stringify(file)));
            setFile(prev);
            setDirty(true);
          }
        }
      } else if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === "c" && sel.size > 0) {
          e.preventDefault();
          copySel();
        } else if (k === "v" && getClip()) {
          e.preventDefault();
          pasteSel();
        } else if (k === "d" && sel.size > 0) {
          e.preventDefault();
          duplicateSel();
        } else if (k === "g") {
          e.preventDefault();
          if (e.shiftKey) ungroupSel();
          else if (sel.size >= 2) groupSel();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    sel,
    page,
    file,
    mutate,
    copySel,
    pasteSel,
    duplicateSel,
    groupSel,
    ungroupSel,
  ]);

  // D139: space ditahan = mode pan sementara (Figma-like). Keyup/blur melepas.
  // Abaikan saat mengetik di input/textarea/contentEditable supaya spasi
  // teks (nama layer, Radius, dsb.) tidak memicu pan.
  useEffect(() => {
    const typing = (t: EventTarget | null): boolean => {
      const el = t as HTMLElement | null;
      return (
        !!el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      );
    };
    const kd = (e: KeyboardEvent): void => {
      if (e.code !== "Space" || typing(e.target) || e.repeat) return;
      e.preventDefault(); // cegah scroll halaman
      setSpaceDown(true);
    };
    const release = (): void => setSpaceDown(false);
    const ku = (e: KeyboardEvent): void => {
      if (e.code !== "Space") return;
      release();
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", release);
    };
  }, []);

  if (!file || !page)
    return (
      <div className="grid h-full place-items-center text-sm text-dim">
        Loading canvas…
      </div>
    );

  const selShape = sel.size === 1 ? page.shapes[[...sel][0]!] : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
        {/* D96: layers panel foldable — canvas bisa lebih lebar */}
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title={
            layersOpen
              ? "Hide layers panel (wider canvas)"
              : "Show layers panel"
          }
          aria-label="Toggle layers panel"
          onClick={toggleLayers}
        >
          <SidebarSimple size={15} />
        </Button>
        {(
          [
            ["select", <FrameCorners key="s" size={15} />, "Select / pan"],
            ["frame", <FrameCorners key="f" size={15} />, "Frame"],
            ["rect", <Rectangle key="r" size={15} />, "Rectangle"],
            ["circle", <Circle key="c" size={15} />, "Ellipse"],
            ["text", <TextAa key="t" size={15} />, "Text"],
          ] as Array<[Tool, React.ReactNode, string]>
        ).map(([t, icon, title]) => (
          <Button
            key={t}
            variant={tool === t ? "primary" : "ghost"}
            className="!px-2 !py-1"
            title={title}
            onClick={() => setTool(t)}
          >
            {icon}
          </Button>
        ))}
        {/* D92 (#11): upload image ke canvas */}
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Insert image (upload from your device)"
          disabled={uploading}
          onClick={() => imgInputRef.current?.click()}
        >
          <ImageIcon size={15} />
        </Button>
        <input
          ref={imgInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void uploadImage(f);
          }}
        />
        <span className="mx-1 h-4 w-px bg-line" />
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Undo (Ctrl+Z)"
          onClick={() => {
            const prev = undoStack.current.pop();
            if (prev && file) {
              redoStack.current.push(JSON.parse(JSON.stringify(file)));
              setFile(prev);
              setDirty(true);
            }
          }}
        >
          <ArrowCounterClockwise size={15} />
        </Button>
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Redo (Ctrl+Shift+Z)"
          onClick={() => {
            const nx = redoStack.current.pop();
            if (nx && file) {
              undoStack.current.push(JSON.parse(JSON.stringify(file)));
              setFile(nx);
              setDirty(true);
            }
          }}
        >
          <ArrowClockwise size={15} />
        </Button>
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Delete selection"
          onClick={() => {
            if (!sel.size || !page) return;
            const pgId = page.id;
            mutate((f) => applyDeleteSelection(f, pgId, sel));
            setSel(new Set());
          }}
        >
          <Trash size={15} />
        </Button>
        {/* D92 (#6/#5): duplicate + group/ungroup */}
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Duplicate selection (Ctrl+D)"
          disabled={sel.size === 0}
          onClick={duplicateSel}
        >
          <CopySimple size={15} />
        </Button>
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Group selection (Ctrl+G)"
          disabled={sel.size < 2}
          onClick={groupSel}
        >
          <Stack size={15} />
        </Button>
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Ungroup (Ctrl+Shift+G)"
          disabled={!(sel.size === 1 && selShape?.type === "group")}
          onClick={ungroupSel}
        >
          <ArrowsOutSimple size={15} />
        </Button>
        <span className="mx-1 h-4 w-px bg-line" />
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Zoom out"
          onClick={() => zoomAt(null, 1 / 1.25)}
        >
          <MagnifyingGlassMinus size={15} />
        </Button>
        <button
          className="rounded px-1 text-xs text-dim hover:bg-inset hover:text-fg"
          title="Reset zoom to 100%"
          onClick={() => zoomAt(null, 1 / view.zoom)}
        >
          {Math.round(view.zoom * 100)}%
        </button>
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Zoom in"
          onClick={() => zoomAt(null, 1.25)}
        >
          <MagnifyingGlassPlus size={15} />
        </Button>
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Fit to screen"
          onClick={() => void fitView()}
        >
          <ArrowsIn size={15} />
        </Button>
        <span className="mx-1 h-4 w-px bg-line" />
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Export this page as PNG (2x)"
          aria-label="Export this page as PNG"
          disabled={!file || !page || exporting}
          onClick={() => void doExportPng()}
        >
          <FilePng size={15} />
        </Button>
        <Button
          variant="ghost"
          className="!px-2 !py-1"
          title="Export ZIP: full canvas, every screen, and every component (2x PNGs)"
          aria-label="Export all pages as ZIP"
          disabled={!file || file.pages.length === 0 || exporting}
          onClick={() => void doExportZip()}
        >
          <FileZip size={15} />
        </Button>
        <span className="ml-auto flex items-center gap-2">
          {props.headerRight}
        </span>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* D90: layers tree ala Canva/Figma; D96: bisa di-fold utk canvas lebar */}
        {!layersOpen ? (
          <div className="hidden w-9 shrink-0 flex-col items-center border-r border-line py-2 md:flex">
            <Button
              variant="ghost"
              className="!px-1.5 !py-1"
              title="Show layers panel"
              aria-label="Show layers panel"
              onClick={toggleLayers}
            >
              <SidebarSimple size={15} />
            </Button>
          </div>
        ) : null}
        {layersOpen && file ? (
          <DesignLayers
            key={file.id}
            file={file}
            pageId={page.id}
            sel={sel}
            onPage={setPageId}
            onSelect={(id, additive) =>
              setSel((cur) => {
                if (!additive) return new Set([id]);
                const n = new Set(cur);
                if (n.has(id)) n.delete(id);
                else n.add(id);
                return n;
              })
            }
            onRename={(id, name) =>
              mutate((f) => {
                const pg = f.pages.find((p) => p.id === page.id);
                const s = pg?.shapes[id];
                if (s) s.name = name;
              })
            }
            onToggleHidden={(id, hidden) =>
              mutate((f) => {
                const pg = f.pages.find((p) => p.id === page.id);
                const s = pg?.shapes[id];
                if (s) s.hidden = hidden;
              })
            }
            onFocus={focusShape}
            onAddPage={() => void addPage()}
            onDeletePage={(pid) => void deletePage(pid)}
            onMoveShape={moveShapeTo}
          />
        ) : null}

        {/* canvas */}
        <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden">
          {/* D96: ruler atas & kiri — tick + label koordinat + indikator kursor */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-5 border-b border-line bg-surface/90">
            <Ruler view={view} dir="h" cursor={ptrWorld?.x ?? null} />
          </div>
          <div className="pointer-events-none absolute bottom-0 left-0 top-5 z-20 w-5 border-r border-line bg-surface/90">
            <Ruler view={view} dir="v" cursor={ptrWorld?.y ?? null} />
          </div>
          {/* D96: garis bantu alignment saat drag (smart guides) */}
          {guides?.map((g, i) =>
            g.axis === "x" ? (
              <div
                key={i}
                className="pointer-events-none absolute z-20 w-px bg-[#f24e1e]"
                style={{
                  left: (g.v + view.ox) * view.zoom,
                  top: (g.a0 + view.oy) * view.zoom,
                  height: Math.max(1, (g.a1 - g.a0) * view.zoom),
                }}
              />
            ) : (
              <div
                key={i}
                className="pointer-events-none absolute z-20 h-px bg-[#f24e1e]"
                style={{
                  top: (g.v + view.oy) * view.zoom,
                  left: (g.a0 + view.ox) * view.zoom,
                  width: Math.max(1, (g.a1 - g.a0) * view.zoom),
                }}
              />
            ),
          )}
          {/* D139: marquee multi-select — rect putus-putus biru (screen px) */}
          {marquee ? (
            <div
              className="pointer-events-none absolute z-20 border border-dashed border-[#38bdf8] bg-[#38bdf8]/10"
              style={{
                left: (Math.min(marquee.x0, marquee.x1) + view.ox) * view.zoom,
                top: (Math.min(marquee.y0, marquee.y1) + view.oy) * view.zoom,
                width: Math.max(
                  1,
                  Math.abs(marquee.x1 - marquee.x0) * view.zoom,
                ),
                height: Math.max(
                  1,
                  Math.abs(marquee.y1 - marquee.y0) * view.zoom,
                ),
              }}
            />
          ) : null}
          {/* D92 (#10): status save jadi floating chip pojok kanan atas kanvas */}
          <div className="pointer-events-none absolute right-2 top-8 z-10">
            {dirty ? (
              <Chip size="sm" tone="warn">
                {saving ? "Saving…" : "Unsaved"}
              </Chip>
            ) : (
              <Chip size="sm" tone="ok">
                Saved
              </Chip>
            )}
          </div>
          {/* D92 (#12): input hidden upload background frame (dipicu props panel) */}
          <input
            ref={bgInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              void (async () => {
                setUploading(true);
                try {
                  const r = await authFetch(
                    apiUrl(
                      `/api/uploads?name=${encodeURIComponent(f.name)}&project=${props.projectId}&kind=image`,
                    ),
                    { method: "POST", body: await f.arrayBuffer() },
                  );
                  if (!r.ok) return;
                  const j = (await r.json()) as { path: string };
                  loadAsset(j.path);
                  const one =
                    liveRef.current.sel.size === 1
                      ? liveRef.current.page?.shapes[
                          [...liveRef.current.sel][0]!
                        ]
                      : null;
                  if (one && hasChildren(one)) {
                    const id = one.id;
                    const pgId = liveRef.current.page?.id ?? "";
                    const src = j.path;
                    mutate((f2) => setFrameBackground(f2, pgId, id, src));
                  }
                } finally {
                  setUploading(false);
                }
              })();
            }}
          />
          <canvas
            ref={canvasRef}
            className={
              // D139: grab saat space (pan), grabbing saat pan aktif,
              // crosshair saat marquee aktif / tool create.
              panning
                ? "cursor-grabbing"
                : spaceDown
                  ? "cursor-grab"
                  : marquee
                    ? "cursor-crosshair"
                    : tool === "select"
                      ? "cursor-default"
                      : "cursor-crosshair"
            }
            style={{ touchAction: "none" }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onContextMenu={(e) => {
              e.preventDefault();
              const cv = canvasRef.current;
              if (!cv) return;
              const r = cv.getBoundingClientRect();
              const w = {
                x: (e.clientX - r.left) / view.zoom - view.ox,
                y: (e.clientY - r.top) / view.zoom - view.oy,
              };
              const target = hit(w.x, w.y);
              setCtxMenu(null);
              if (!target) return;
              const ids = sel.has(target.id) ? [...sel] : [target.id];
              if (!sel.has(target.id)) setSel(new Set(ids));
              setCtxMenu({ x: e.clientX, y: e.clientY, ids, target: target.id });
            }}
          />
          {/* D93: menu klik kanan — attach komponen ke chat. D171: + Export
              to PNG utk shape target (subtree: komponen/group/frame/
              screen); menu kini terbuka walau host tak menyediakan handler
              attach. */}
          {ctxMenu && (
            <div
              className="fixed z-50 flex flex-col overflow-hidden rounded-lg2 border border-line bg-surface py-1 shadow-lg"
              style={{
                left: Math.min(ctxMenu.x, window.innerWidth - 250),
                top: Math.min(ctxMenu.y, window.innerHeight - 110),
              }}
            >
              {props.onAttachToChat && (
                <button
                  className="flex cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-secondary hover:bg-surface-raised hover:text-primary"
                  onClick={() => {
                    const f = liveRef.current.file;
                    const pid = liveRef.current.page?.id;
                    if (f && pid) {
                      const refs = makeDesignRefs(f, pid, ctxMenu.ids);
                      if (refs.length > 0) props.onAttachToChat!(refs);
                    }
                    setCtxMenu(null);
                  }}
                >
                  <ChatCircleDots
                    size={14}
                    className="shrink-0 text-accent"
                    aria-hidden
                  />
                  {ctxMenu.ids.length > 1
                    ? `Attach ${ctxMenu.ids.length} components to chat`
                    : "Attach component to chat"}
                </button>
              )}
              <button
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-secondary hover:bg-surface-raised hover:text-primary"
                onClick={() => {
                  void (async () => {
                    const f = liveRef.current.file;
                    const pg = liveRef.current.page;
                    if (f && pg) {
                      try {
                        const name = await exportShapePng(f, pg, ctxMenu.target);
                        toastOk(`Exported ${name}`);
                      } catch {
                        toastErr("Export failed, try again");
                      }
                    }
                  })();
                  setCtxMenu(null);
                }}
              >
                <FilePng size={14} className="shrink-0 text-accent" aria-hidden />
                Export to PNG
              </button>
            </div>
          )}
        </div>

        {/* props panel */}
        <aside className="hidden w-72 shrink-0 flex-col gap-3 overflow-y-auto border-l border-line p-3 md:flex">
          {selShape ? (
            <ShapeProps
              shape={selShape}
              file={file}
              pageId={page.id}
              onUseAsBackground={useAsBackground}
              onPickBackground={() => bgInputRef.current?.click()}
              onChange={(patch) =>
                mutate((f) => {
                  const pg = f.pages.find((p) => p.id === page.id);
                  const s = pg?.shapes[selShape.id];
                  if (!s) return;
                  Object.assign(s, patch);
                  if (patch.interaction === null) delete s.interaction;
                })
              }
            />
          ) : (
            <div className="text-xs text-dim">
              Select a shape to edit its properties. Persona edits appear here
              automatically (12s refresh); drag empty canvas to pan, Ctrl+wheel
              to zoom.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

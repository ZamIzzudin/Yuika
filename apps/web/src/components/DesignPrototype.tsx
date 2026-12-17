"use client";
// P3-PROTO: prototype player — renderer kedua atas file desain yang sama
// (canvas editor = renderer pertama). Edit di canvas → autosave → poll revn
// → prototype ikut berubah (Figma-like). Wiring interaksi via shape.interaction.
// D141 (Figma-like): scroll container (frame.scroll), overlay open
// (sheet/modal/popover + backdrop click close), toggle visibility (dropdown),
// hover trigger, back, url, transisi navigasi + animasi reveal.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Play, X } from "@phosphor-icons/react";
import { apiUrl, authFetch } from "@/lib/api";
import { getAssetUrl, useAssetNotify } from "@/lib/designAssets";
import { iconUrl } from "@/lib/iconAssets";
import { collectFontFamilies, ensureFont } from "@/lib/fontLoader";
import type {
  DesignFile,
  DesignPage,
  DesignShape,
  ProtoInteraction,
  ProtoOverlayStyle,
  ProtoTransition,
} from "@yuika/core/design";
import { Button } from "./ui";

interface Props {
  fileId: string;
  onClose: () => void;
}

const hasChildren = (s: DesignShape): s is Extract<DesignShape, { children: string[] }> =>
  s.type === "frame" || s.type === "group";

function screenFrames(page: DesignPage): DesignShape[] {
  // hanya frame ROOT yang dinyatakan screen (default true, bisa di-uncheck di
  // panel props). Loose nodes (rect/text di level halaman) tidak pernah layar.
  const roots = page.roots.map((r) => page.shapes[r]).filter((s): s is DesignShape => Boolean(s) && !s!.hidden);
  return roots.filter((s) => s.type === "frame" && (s as { isScreen?: boolean }).isScreen !== false);
}

function absPos(s: DesignShape, page: DesignPage): { x: number; y: number } {
  let x = s.x;
  let y = s.y;
  let p = s.parentId ? page.shapes[s.parentId] : undefined;
  while (p) {
    x += p.x;
    y += p.y;
    p = p.parentId ? page.shapes[p.parentId] : undefined;
  }
  return { x, y };
}

function ShapeNode({
  shape,
  page,
  run,
  off,
  forceVisible = false,
}: {
  shape: DesignShape;
  page: DesignPage;
  run: (i: ProtoInteraction) => void;
  /** D141: override visibilitas runtime (toggle) — key = shape id. */
  off: Record<string, boolean>;
  /** Render meski shape.hidden (dipakai root overlay: hidden = bukan bagian flow normal). */
  forceVisible?: boolean;
}): React.ReactElement | null {
  // D141: toggle — hidden design-time XOR override runtime.
  const isOff = off[shape.id] !== undefined ? off[shape.id]! : Boolean(shape.hidden);
  if (isOff && !forceVisible) return null;
  const fill = shape.fills[0];
  const it = shape.interaction;
  const clickable = Boolean(it && it.event === "click");
  const hoverable = Boolean(it && it.event === "hover");
  const onAct = () => {
    if (it) run(it);
  };
  // D103: icon di prototype — <img> data URL pre-warna
  if (shape.type === "icon") {
    const u = iconUrl(shape.icon, fill?.color ?? "#a1a1aa");
    return (
      <div
        style={{
          position: "absolute",
          left: shape.x,
          top: shape.y,
          width: shape.width,
          height: shape.height,
          opacity: shape.opacity ?? 1,
          cursor: clickable ? "pointer" : hoverable ? "pointer" : undefined,
        }}
        className={clickable || hoverable ? "transition hover:brightness-125 active:brightness-90" : undefined}
        onClick={clickable ? onAct : undefined}
        onMouseEnter={hoverable ? onAct : undefined}
      >
        {u ? <img src={u} alt="" draggable={false} style={{ width: "100%", height: "100%", display: "block" }} /> : null}
      </div>
    );
  }
  // D92: image di prototype — render <img> (objectURL via authFetch cache)
  if (shape.type === "image") {
    const url = getAssetUrl(shape.src);
    const fit = shape.fit ?? "cover";
    return (
      <div
        style={{
          ...{
            position: "absolute",
            left: shape.x,
            top: shape.y,
            width: shape.width,
            height: shape.height,
            opacity: shape.opacity ?? 1,
            borderRadius: shape.radius ? shape.radius : undefined,
            background: fill?.color ?? "#1c1c24",
          },
          overflow: "hidden",
          cursor: clickable || hoverable ? "pointer" : undefined,
        }}
        className={clickable || hoverable ? "transition hover:brightness-110 active:brightness-90" : undefined}
        onClick={clickable ? (e) => { e.stopPropagation(); onAct(); } : undefined}
        onMouseEnter={hoverable ? onAct : undefined}
      >
        {url ? (
          <img
            src={url}
            alt={shape.name}
            draggable={false}
            style={{
              width: "100%",
              height: "100%",
              objectFit: fit === "stretch" ? "fill" : fit,
              display: "block",
            }}
          />
        ) : null}
      </div>
    );
  }
  const base: React.CSSProperties = {
    position: "absolute",
    left: shape.x,
    top: shape.y,
    width: shape.width,
    height: shape.height,
    background: shape.type === "text" || shape.type === "group" ? undefined : fill?.color,
    opacity: shape.opacity ?? 1,
    borderRadius: shape.type === "circle" ? "50%" : shape.radius ? shape.radius : undefined,
    border: shape.stroke && shape.stroke.width > 0 ? `${shape.stroke.width}px solid ${shape.stroke.color}` : undefined,
  };
  if (shape.type === "text") {
    return (
      <div
        style={{
          ...base,
          color: shape.color,
          fontSize: shape.fontSize,
          fontWeight: shape.fontWeight ?? 400,
          fontFamily: shape.fontFamily ? `"${shape.fontFamily}", ui-sans-serif, system-ui, sans-serif` : undefined,
          lineHeight: shape.lineHeight ?? 1.35,
          textAlign: shape.align ?? "left",
          whiteSpace: "pre-wrap",
          overflow: "hidden",
          // D129: center vertikal — paritas DesignCanvas (label button rapih,
          // dulu selalu menempel atas kotak).
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          cursor: clickable || hoverable ? "pointer" : undefined,
        }}
        className={clickable || hoverable ? "transition hover:brightness-125 active:brightness-90" : undefined}
        onClick={clickable ? onAct : undefined}
        onMouseEnter={hoverable ? onAct : undefined}
      >
        {shape.text}
      </div>
    );
  }
  const children = hasChildren(shape) ? shape.children : [];
  const bgUrl = shape.type === "frame" && fill?.image ? getAssetUrl(fill.image) : null;
  // D141: scroll container — frame.scroll "vertical" → konten melebihi tinggi
  // frame bisa discroll (wheel/touch) di prototype; editor tetap meng-clip.
  const scrollable = shape.type === "frame" && (shape as { scroll?: string }).scroll === "vertical";
  return (
    <div
      data-proto={scrollable ? "scroll" : undefined}
      style={{
        ...base,
        overflow: shape.type === "frame" ? (scrollable ? "visible" : "hidden") : undefined,
        overflowY: scrollable ? "auto" : undefined,
        WebkitOverflowScrolling: scrollable ? "touch" : undefined,
        cursor: clickable || hoverable ? "pointer" : undefined,
      }}
      className={clickable || hoverable ? "transition hover:brightness-110 active:brightness-90" : undefined}
      onClick={clickable ? (e) => { e.stopPropagation(); onAct(); } : undefined}
      onMouseEnter={hoverable ? onAct : undefined}
    >
      {bgUrl ? (
        <img
          src={bgUrl}
          alt=""
          draggable={false}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : null}
      {children.map((cid) => {
        const c = page.shapes[cid];
        return c ? <ShapeNode key={cid} shape={c} page={page} run={run} off={off} /> : null;
      })}
    </div>
  );
}

interface OverlayState {
  frameId: string;
  style: ProtoOverlayStyle;
  transition?: ProtoTransition;
  fromHover: boolean;
  closing?: boolean;
}

function overlayAnim(o: OverlayState): string {
  if (o.closing) return "proto-out";
  if (o.transition === "slide-up") return "proto-sheet-in";
  if (o.transition === "zoom") return "proto-modal-in";
  if (o.transition === "dissolve" || o.transition === undefined) {
    return o.style === "modal" ? "proto-modal-in" : o.style === "popover" ? "proto-pop-in" : "proto-sheet-in";
  }
  if (o.transition === "instant") return "";
  return o.style === "modal" ? "proto-modal-in" : o.style === "popover" ? "proto-pop-in" : "proto-sheet-in";
}

function screenAnimClass(t: ProtoTransition | undefined): string {
  switch (t) {
    case "instant": return "";
    case "dissolve": return "screen-in";
    case "slide-left": return "proto-slide-left-in";
    case "slide-right": return "proto-slide-right-in";
    case "slide-up": return "proto-slide-up-in";
    case "slide-down": return "proto-slide-down-in";
    case "zoom": return "proto-zoom-in";
    case "reveal": return "proto-reveal-in";
    default: return "screen-in";
  }
}

export function DesignPrototype({ fileId, onClose }: Props): React.ReactElement {
  const [file, setFile] = useState<DesignFile | null>(null);
  const [cur, setCur] = useState<{ pageId: string; frameId: string | null }>({ pageId: "", frameId: null });
  const [history, setHistory] = useState<Array<{ pageId: string; frameId: string | null }>>([]);
  const [scale, setScale] = useState(1);
  // D141: overlay stack (open action), toggle override, urutan navigasi
  const [overlays, setOverlays] = useState<OverlayState[]>([]);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [navSeq, setNavSeq] = useState(0);
  const [navTransition, setNavTransition] = useState<ProtoTransition | undefined>(undefined);
  useAssetNotify(); // D92: re-render saat aset image selesai dimuat
  const [, setFontTick] = useState(0);
  // D102: load Google Fonts yang dipakai file (prototype = DOM render)
  useEffect(() => {
    if (!file) return;
    void (async () => {
      await Promise.all(collectFontFamilies(file).map((f) => ensureFont(f)));
      setFontTick((t) => t + 1);
    })();
  }, [file]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  // load + poll revn (edit canvas/persona → prototype ikut, ~2.5 dtk)
  const load = useCallback(async () => {
    try {
      const r = await authFetch(apiUrl(`/api/design/files/${fileId}`));
      if (!r.ok) return;
      const j = (await r.json()) as { file: DesignFile };
      setFile((prev) => (prev && prev.revn === j.file.revn ? prev : j.file));
    } catch {
      /* host sibuk; coba lagi di tick berikutnya */
    }
  }, [fileId]);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 2500);
    return () => clearInterval(t);
  }, [load]);

  const page = file?.pages.find((p) => p.id === cur.pageId) ?? file?.pages[0];
  // layar: pilih halaman pertama YANG PUNYA screen; state kosong/referensi hilang → reset
  useEffect(() => {
    if (!file || file.pages.length === 0) return;
    const pagesWithScreens = file.pages.filter((p) => screenFrames(p).length > 0);
    const pg =
      pagesWithScreens.find((p) => p.id === cur.pageId) ?? pagesWithScreens[0] ?? file.pages[0]!;
    const frameStillOk = cur.frameId ? Boolean(pg.shapes[cur.frameId]) : false;
    const wanted = screenFrames(pg)[0]?.id ?? null;
    if (pg.id !== cur.pageId || (!frameStillOk && cur.frameId !== null && !pg.shapes[cur.frameId])) {
      setCur({ pageId: pg.id, frameId: frameStillOk ? cur.frameId : wanted });
    } else if (!cur.frameId && wanted) {
      setCur({ pageId: pg.id, frameId: wanted });
    }
  }, [file, cur.pageId, cur.frameId]);

  const frame = page && cur.frameId ? (page.shapes[cur.frameId] ?? undefined) : undefined;
  const screen = frame ?? (page ? screenFrames(page)[0] : undefined);

  // fit screen ke viewport (wrapper berukuran hasil scale; inner full-size di-
  // transform origin top-left — layout tidak pernah overflow/terpotong)
  useLayoutEffect(() => {
    const measure = () => {
      const vp = viewportRef.current;
      if (!vp || !screen) return;
      setScale(Math.min((vp.clientHeight - 20) / screen.height, (vp.clientWidth - 20) / screen.width, 1));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [screen?.width, screen?.height, screen, page?.id]);

  // D141: tutup overlay teratas (dengan animasi keluar singkat).
  const closeTop = useCallback(() => {
    setOverlays((ov) => {
      if (ov.length === 0) return ov;
      const top = ov[ov.length - 1]!;
      if (top.closing) return ov;
      const marked = ov.slice(0, -1);
      const out = [...marked, { ...top, closing: true }];
      setTimeout(() => {
        setOverlays((cur2) => cur2.filter((o) => o.frameId !== top.frameId || o.closing !== true));
      }, 150);
      return out;
    });
  }, []);

  // D141: dispatch interaksi (Figma-like).
  const run = useCallback(
    (i: ProtoInteraction) => {
      if (!file) return;
      const a = i;
      if (a.action === "navigate") {
        setHistory((h) => [...h, cur]);
        setOverlays([]);
        setOff({});
        setNavTransition(a.transition);
        setNavSeq((n) => n + 1);
        const pg = file.pages.find((p) => p.id === a.target);
        if (pg) {
          setCur({ pageId: pg.id, frameId: screenFrames(pg)[0]?.id ?? null });
          return;
        }
        // target = frame; cari di halaman aktif dulu, lalu halaman lain
        const inCurrent = page?.shapes[a.target];
        if (inCurrent && page) {
          setCur({ pageId: page.id, frameId: a.target });
          return;
        }
        for (const p of file.pages) {
          if (p.shapes[a.target]) {
            setCur({ pageId: p.id, frameId: a.target });
            return;
          }
        }
        return;
      }
      if (a.action === "open") {
        const o: OverlayState = {
          frameId: a.target,
          style: a.style ?? "sheet",
          transition: a.transition,
          fromHover: i.event === "hover",
        };
        setOverlays((ov) => [...ov, o]);
        return;
      }
      if (a.action === "toggle") {
        setOff((m) => {
          const cur2 = m[a.target] ?? Boolean(page?.shapes[a.target]?.hidden);
          return { ...m, [a.target]: !cur2 };
        });
        return;
      }
      if (a.action === "back") {
        if (overlays.length > 0) {
          closeTop();
          return;
        }
        setHistory((h) => {
          if (h.length === 0) return h;
          setCur(h[h.length - 1]!);
          return h.slice(0, -1);
        });
        return;
      }
      if (a.action === "url") {
        window.open(a.href, "_blank", "noopener");
      }
    },
    [file, cur, page, overlays.length, closeTop],
  );

  // hover-open overlay: tutup saat pointer meninggalkan area stage (natural
  // untuk popover/tooltip); click-open hanya via backdrop/back/Esc.
  const onStageLeave = useCallback(() => {
    setOverlays((ov) => {
      const top = ov[ov.length - 1];
      if (!top || !top.fromHover || top.closing) return ov;
      setTimeout(closeTop, 60);
      return ov;
    });
  }, [closeTop]);

  const back = () => {
    if (overlays.length > 0) {
      closeTop();
      return;
    }
    setHistory((h) => {
      if (h.length === 0) return h;
      setCur(h[h.length - 1]!);
      setNavSeq((n) => n + 1);
      return h.slice(0, -1);
    });
  };

  // Esc: tutup overlay dulu, baru player
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (overlays.length > 0) closeTop();
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, overlays.length, closeTop]);

  const screens = page ? screenFrames(page) : [];
  const screensOtherPages = file ? file.pages.filter((p) => p.id !== page?.id && screenFrames(p).length > 0) : [];

  // posisi overlay frame relatif layar (abs chain), render subtree-nya
  const renderOverlay = (o: OverlayState, idx: number): React.ReactElement | null => {
    if (!page || !screen) return null;
    const f = page.shapes[o.frameId];
    if (!f) return null;
    const rel = (() => {
      const fa = absPos(f, page);
      const sa = absPos(screen, page);
      return { x: fa.x - sa.x, y: fa.y - sa.y };
    })();
    const anim = overlayAnim(o);
    return (
      <div
        key={`${o.frameId}:${idx}`}
        data-proto-overlay={o.closing ? "closing" : "open"}
        data-proto-style={o.style}
        className="absolute inset-0 z-40"
        onClick={closeTop}
      >
        <div className={`absolute inset-0 bg-black/45 ${o.closing ? "proto-out" : "proto-backdrop-in"}`} />
        <div
          className={`absolute ${anim}`}
          style={{
            left: rel.x,
            top: rel.y,
            width: f.width,
            height: f.height,
            background: f.type === "group" ? undefined : f.fills[0]?.color,
            borderRadius: f.type === "circle" ? "50%" : f.radius ? f.radius : undefined,
            border: f.stroke && f.stroke.width > 0 ? `${f.stroke.width}px solid ${f.stroke.color}` : undefined,
            overflow: "hidden",
            boxShadow: "0 24px 64px rgba(0,0,0,0.5)",
            opacity: f.opacity ?? 1,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {f.type === "frame" && f.fills[0]?.image
            ? (() => {
                const u = getAssetUrl(f.fills[0]!.image!);
                return u ? (
                  <img
                    src={u}
                    alt=""
                    draggable={false}
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                ) : null;
              })()
            : null}
          {hasChildren(f)
            ? f.children.map((cid) => {
                const c = page.shapes[cid];
                return c ? <ShapeNode key={cid} shape={c} page={page} run={run} off={off} /> : null;
              })
            : null}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/80 backdrop-blur-sm">
      {/* top bar */}
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-xs text-white/80">
        <Play size={14} className="text-accent" weight="fill" />
        <span className="font-medium">{file?.name ?? "…"}</span>
        <span className="text-white/40">
          {page?.name} / {screen?.name ?? "empty"}
        </span>
        <span className="ml-auto text-white/40">revn {file?.revn ?? 0} · live sync 2.5s</span>
        <Button variant="ghost" className="!px-2 !py-1 !text-white/80" title="Back" onClick={back} disabled={history.length === 0 && overlays.length === 0}>
          <ArrowLeft size={15} />
        </Button>
        <Button variant="ghost" className="!px-2 !py-1 !text-white/80" title="Close (Esc)" onClick={onClose}>
          <X size={16} />
        </Button>
      </div>

      {/* stage */}
      <div ref={viewportRef} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden p-2" onMouseLeave={onStageLeave}>
        {page && screen ? (
          <div
            key={`${page.id}:${screen.id}:${navSeq}`}
            data-proto-screen="1"
            className={`relative ${navSeq === 0 ? "screen-in" : screenAnimClass(navTransition)}`}
            style={{ width: screen.width * scale, height: screen.height * scale }}
            onMouseLeave={onStageLeave}
          >
            <div
              ref={screenRef}
              className="relative overflow-hidden rounded-xl shadow-2xl"
              style={{
                width: screen.width,
                height: screen.height,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
                background: screen.fills[0]?.color ?? "#0d0d10",
              }}
            >
              {/* D92: background image layar (cover) */}
              {screen.fills[0]?.image
                ? (() => {
                    const u = getAssetUrl(screen.fills[0]!.image!);
                    return u ? (
                      <img
                        src={u}
                        alt=""
                        draggable={false}
                        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    ) : null;
                  })()
                : null}
              {/* anak-anak layar (koordinat relatif layar) */}
              {((screen as { children?: string[] }).children ?? []).map((cid) => {
                const c = page.shapes[cid];
                return c ? <ShapeNode key={cid} shape={c} page={page} run={run} off={off} /> : null;
              })}
              {/* D141: overlay stack (sheet/modal/popover) di atas layar */}
              {overlays.map((o, i) => renderOverlay(o, i))}
            </div>
          </div>
        ) : (
          <div className="max-w-md text-center text-sm text-white/60">
            No screens on this page. Screens are root frames with "Screen (prototype)" checked
            in the canvas properties panel (new artboards are screens by default). Loose shapes
            and pages without screens never appear here.
          </div>
        )}
      </div>

      {/* screen switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-t border-white/10 px-3 py-2">
        {screens.map((s) => (
          <button
            key={s.id}
            onClick={() => setCur({ pageId: page!.id, frameId: s.id })}
            className={`rounded-full px-3 py-1 text-xs transition ${
              s.id === screen?.id ? "bg-accent text-white" : "bg-white/10 text-white/70 hover:bg-white/20"
            }`}
          >
            {s.name || s.type}
          </button>
        ))}
        {screensOtherPages.map((p) => (
          <button
            key={p.id}
            onClick={() => setCur({ pageId: p.id, frameId: screenFrames(p)[0]?.id ?? null })}
            className={`rounded-full border border-white/15 px-3 py-1 text-xs text-white/50 hover:bg-white/10`}
            title={`Switch to page ${p.name}`}
          >
            {p.name}
          </button>
        ))}
      </div>
    </div>
  );
}

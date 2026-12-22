"use client";
// D174: tab Sculpt — viewer 3D read-only untuk file .sculpt (hasil
// asset3d_eval persona). Kernel @yuika/sculpt jalan DI BROWSER (subpath
// browser-safe "./web", manifold WASM) → invariant "preview = export":
// yang dilihat user = evaluasi kernel yang sama dengan tools server.
// three.js lazy (chunk terpisah) + OrbitControls; facts panel menampilkan
// angka deterministik kernel. TIDAK ada editing by design (persona =
// sumber kebenaran; iterasi lewat chat asset3d_render).
import { useCallback, useEffect, useRef, useState } from "react";
import { BracketsCurly, Camera, ChatText, Cube, DownloadSimple, Drone, FrameCorners, GridFour, TreeStructure, X } from "@phosphor-icons/react";
import type { FileNode } from "@yuika/contracts";
import type { SceneFacts } from "@yuika/sculpt/web";
import { apiUrl, authFetch } from "@/lib/api";
import { loadSculptKernel, previewSculpt, renderViewPng, type SculptPreviewOk } from "@/lib/sculpt/bridge";
import { makeSculptRefs, type SculptRefPayload, type SculptViewAttach, type SculptViewKind } from "@/lib/sculpt/ref";
import { uploadFile } from "@/lib/upload";
import { createSculptViewer, type SculptCameraMode, type SculptViewer } from "@/lib/sculpt/viewer";
import { Button, EmptyState, Select } from "./ui";

interface Row {
  relPath: string;
  name: string;
}

function walkSculpts(nodes: FileNode[], out: Row[]): void {
  for (const n of nodes) {
    if (n.dir) {
      if (n.children) walkSculpts(n.children, out);
    } else if (n.relPath.toLowerCase().endsWith(".sculpt")) {
      out.push({ relPath: n.relPath, name: n.relPath.split("/").pop() ?? n.relPath });
    }
  }
}

function fmtM(v: number): string {
  return `${v >= 0.01 ? v.toFixed(2) : v.toFixed(4)} m`;
}

// D201: chart UV 2D — ruang tekstur 0..1 (checker 8x8), wireframe
// triangle per part (palet rotasi), label nama part di centroid.
// glTF: origin v = ATAS → digambar terbalik supaya u kanan, v atas.
const UV_PALETTE = ["#e8b04b", "#59a7ff", "#9ee493", "#ff8f7a", "#d4a5ff", "#6bdbd4", "#f4d78a", "#8e959f"];

function drawUvChart(cv: HTMLCanvasElement, charts: { part: string; uvs: number[] }[]): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = cv.getBoundingClientRect();
  const W = Math.max(rect.width, 64);
  const H = Math.max(rect.height, 64);
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  const g = cv.getContext("2d");
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = "#16191d";
  g.fillRect(0, 0, W, H);
  const m = 28;
  const sx = W - 2 * m;
  const sy = H - 2 * m;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      g.fillStyle = (i + j) % 2 === 0 ? "#1b1f24" : "#171a1e";
      g.fillRect(m + (i / 8) * sx, m + (j / 8) * sy, sx / 8, sy / 8);
    }
  }
  g.strokeStyle = "#3a3f47";
  g.lineWidth = 1;
  g.strokeRect(m, m, sx, sy);
  const px = (u: number) => m + u * sx;
  const py = (v: number) => m + (1 - v) * sy;
  if (charts.length === 0) {
    g.fillStyle = "#8e959f";
    g.font = "12px ui-monospace, monospace";
    g.textAlign = "center";
    g.fillText("No UV data (TEXCOORD_0 missing)", W / 2, H / 2);
    return;
  }
  for (let ci = 0; ci < charts.length; ci++) {
    const c = charts[ci]!;
    const col = UV_PALETTE[ci % UV_PALETTE.length] ?? "#e8b04b";
    g.beginPath();
    let cx = 0;
    let cy = 0;
    let n = 0;
    for (let t = 0; t + 5 < c.uvs.length; t += 6) {
      const u0 = c.uvs[t] ?? 0;
      const v0 = c.uvs[t + 1] ?? 0;
      const u1 = c.uvs[t + 2] ?? 0;
      const v1 = c.uvs[t + 3] ?? 0;
      const u2 = c.uvs[t + 4] ?? 0;
      const v2 = c.uvs[t + 5] ?? 0;
      g.moveTo(px(u0), py(v0));
      g.lineTo(px(u1), py(v1));
      g.lineTo(px(u2), py(v2));
      g.closePath();
      cx += u0 + u1 + u2;
      cy += v0 + v1 + v2;
      n += 3;
    }
    g.globalAlpha = 0.12;
    g.fillStyle = col;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = col;
    g.lineWidth = 0.8;
    g.stroke();
    if (n > 0) {
      g.fillStyle = col;
      g.font = "10px ui-monospace, monospace";
      g.textAlign = "left";
      g.fillText(c.part, px(cx / n) + 4, py(cy / n));
    }
  }
  g.fillStyle = "#8e959f";
  g.font = "10px ui-monospace, monospace";
  g.textAlign = "left";
  g.fillText("u", W - m + 6, H - m + 4);
  g.textAlign = "right";
  g.fillText("v", m - 6, m - 8);
}

export function SculptTab({
  projectId,
  initialPath,
  rev,
  onAttachToChat,
  sessionKey,
  onAttachViewToChat,
}: {
  projectId: string;
  /** dari klik file .sculpt/.glb di tab Files. */
  initialPath?: string | null;
  /** naik saat tree berubah (poll page.tsx) → refresh daftar. */
  rev?: number;
  /** D180: part terpilih di-attach ke composer chat (chip; paritas D93). */
  onAttachToChat?: (refs: SculptRefPayload[]) => void;
  /** D201: sesi aktif — upload view ter-attach ke uploads/ sesi ini. */
  sessionKey?: string;
  /** D201: VIEW (PNG user-captured) → chip composer chat. */
  onAttachViewToChat?: (a: SculptViewAttach) => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sel, setSel] = useState<string>("");
  const [source, setSource] = useState<string | null>(null);
  const [facts, setFacts] = useState<SceneFacts | null>(null);
  const [issues, setIssues] = useState<{ line: number; message: string }[] | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [showSrc, setShowSrc] = useState(false);
  // D180: part terpilih di viewer (click / Ctrl+click / Shift+drag marquee).
  const [selParts, setSelParts] = useState<string[]>([]);
  // D200: nilai pose live per joint (slider) — reset saat facts berganti
  // (file/aset lain) ke nilai pose dari source.
  const [poseVals, setPoseVals] = useState<Record<string, number>>({});
  // D201: mode inspeksi — model (default) / rig (ghost + helper joint) /
  // uv (chart TEXCOORD_0 2D). Read-only; tidak mengubah aset.
  const [mode, setMode] = useState<SculptViewKind>("model");
  // D202: mode kamera viewer (orbit standar / drone free-fly).
  const [camMode, setCamMode] = useState<"orbit" | "drone">("orbit");
  // D201: durasi eval browser (ms) dari bridge + ticker saat busy.
  const [evalMs, setEvalMs] = useState<number | null>(null);
  const [busyElapsed, setBusyElapsed] = useState(0);
  // D201: capture/attach view (model/rig/uv) — upload ke chat.
  const [attachBusy, setAttachBusy] = useState(false);
  const [attachDone, setAttachDone] = useState<string | null>(null);
  const [attachErr, setAttachErr] = useState<string | null>(null);
  const uvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<SculptViewer | null>(null);
  // D204: preview kernel terakhir (renderParts + lightDefs) — bahan
  // rasterizer untuk export view = RENDER BENERAN (cahaya dihitung
  // ulang dari geometri + material, bukan screenshot kanvas WebGL).
  const previewRef = useRef<SculptPreviewOk | null>(null);
  // D177: canvas di-mount LAMBAT — render pertama masih "Loading…"
  // (EmptyState) sehingga <canvas> belum ada di DOM saat efek mount [];
  // efek lama batal permanen (cvRef.current null → return) dan viewer
  // TIDAK PERNAH dibuat → kanvas polos. Fix: callback ref + state, efek
  // pembuat viewer berjalan saat elemen canvas benar-benar lahir.
  const [canvasEl, setCanvasElState] = useState<HTMLCanvasElement | null>(null);
  // D201: simpan juga di ref (capture Export/Attach tanpa re-render).
  const setCanvasEl = (cv: HTMLCanvasElement | null) => {
    glCanvasRef.current = cv;
    setCanvasElState(cv);
  };
  const viewerPRef = useRef<Promise<SculptViewer> | null>(null);

  const current = rows?.find((r) => r.relPath === sel) ?? null;
  const baseName = current ? current.name.replace(/\.sculpt$/i, "") : "sculpt";

  const fmtMs = (ms: number): string => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`);

  /** D204: capture tampilan aktif — RENDER BENERAN lewat rasterizer
   *  kernel (mode model/rig): geometri posed (renderParts) + material
   *  + cahaya dihitung ulang (resolveLights relatif arah kamera),
   *  kamera = pose viewport user (orbit maupun drone). BUKAN screenshot
   *  kanvas WebGL. Mode UV tetap kanvas 2D (chart UV adalah artefak 2D).
   *  NOTE jujur: mode rig merender GEOMETRI saja (helper rig adalah
   *  overlay viewer, bukan bagian GLB). Logika render+encode hidup di
   *  bridge renderViewPng (file tetap di bawah batas 800 baris). */
  async function captureView(): Promise<Blob | null> {
    const cv = mode === "uv" ? uvCanvasRef.current : glCanvasRef.current;
    if (!cv) return null;
    if (mode === "uv") return await new Promise((res) => cv.toBlob(res, "image/png"));
    const prev = previewRef.current;
    const v = viewerRef.current;
    if (!prev || !v) return null;
    // resolusi: aspek kanvas user, tinggi 960 (biaya raster software
    // proporsional piksel — cukup tajam tanpa memboroskan waktu render).
    const h = 960;
    const w = Math.min(1600, Math.max(160, Math.round((h * cv.width) / Math.max(cv.height, 1))));
    return await renderViewPng(prev, v.getCameraPose(), w, h);
  }
  async function exportViewPng(): Promise<void> {
    const blob = await captureView();
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${baseName}-view-${mode}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }

  async function attachView(): Promise<void> {
    if (!sessionKey || attachBusy) return;
    setAttachBusy(true);
    setAttachErr(null);
    setAttachDone(null);
    try {
      const blob = await captureView();
      if (!blob) throw new Error("failed to capture the current view");
      const fileName = `${baseName}-view-${mode}.png`;
      const d = await uploadFile({
        name: fileName,
        data: await blob.arrayBuffer(),
        scope: { session: sessionKey },
      });
      setAttachDone(fileName);
      onAttachViewToChat?.({ kind: mode, fileName, uploadPath: d.path });
    } catch (err) {
      setAttachErr(err instanceof Error ? err.message : "upload failed");
    } finally {
      setAttachBusy(false);
    }
  }

  const refreshList = useCallback(async () => {
    try {
      const r = await authFetch(apiUrl(`/api/projects/${projectId}/files`));
      if (!r.ok) return;
      const j = (await r.json()) as { tree: FileNode[] };
      const out: Row[] = [];
      walkSculpts(j.tree ?? [], out);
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

  // mount viewer three.js saat canvas ADA (D177: callback ref; lazy three
  // + WASM kernel). Promise disimpan agar setGlb bisa await (race kernel
  // eval vs chunk three).
  useEffect(() => {
    if (!canvasEl) {
      viewerRef.current = null;
      viewerPRef.current = null;
      return;
    }
    let alive = true;
    const p = createSculptViewer(canvasEl, {
        onSelectionChange: setSelParts,
        // D202: Esc dari dalam viewer mengembalikan orbit — state ikut.
        onCameraModeChange: setCamMode,
      });
    viewerPRef.current = p;
    void p.then(
      (v) => {
        if (!alive) {
          v.dispose();
          return;
        }
        viewerRef.current = v;
      },
      () => {
        /* gagal dibuat → error muncul saat setGlb await promise ini */
      },
    );
    return () => {
      alive = false;
      viewerRef.current = null;
      viewerPRef.current = null;
      void p.then(
        (v) => v.dispose(),
        () => {},
      );
    };
  }, [canvasEl]);

  // D200: init slider pose dari facts.pose (nilai source).
  useEffect(() => {
    const init: Record<string, number> = {};
    for (const p of facts?.pose ?? []) init[p.joint] = p.deg;
    setPoseVals(init);
  }, [facts]);

  // D201: mode inspeksi — terapkan ke viewer saat berganti (rig = ghost
  // + helper joint; model = normal) + UV overlay digambar efek sendiri.
  useEffect(() => {
    void viewerRef.current?.setMode(mode === "rig" ? "rig" : "model");
    setAttachDone(null);
    setAttachErr(null);
  }, [mode]);

  // D202: mode kamera -> viewer (drone mematikan orbit; Esc sinkron balik).
  useEffect(() => {
    viewerRef.current?.setCameraMode(camMode);
  }, [camMode]);

  // D201: gambar chart UV dari TEXCOORD_0 viewer saat mode uv aktif
  // (canvas overlay ter-mount pada render yang sama dengan mode).
  useEffect(() => {
    if (mode !== "uv" || !facts || !viewerRef.current) return;
    const cv = uvCanvasRef.current;
    if (!cv) return;
    drawUvChart(cv, viewerRef.current.uvCharts());
  }, [mode, facts]);

  // D201: status attach di-reset saat aset berganti.
  useEffect(() => {
    setAttachDone(null);
    setAttachErr(null);
  }, [sel]);

  // D201: ticker jujur saat eval berjalan (berapa lama iterasi ini).
  useEffect(() => {
    if (!busy) {
      setBusyElapsed(0);
      return;
    }
    const t0 = Date.now();
    setBusyElapsed(0);
    const t = setInterval(() => setBusyElapsed(Date.now() - t0), 100);
    return () => clearInterval(t);
  }, [busy]);

  // baca file terpilih → evaluasi kernel browser → GLB ke viewer.
  useEffect(() => {
    if (!sel) {
      setSource(null);
      setFacts(null);
      setIssues(null);
      setWarnings([]);
      return;
    }
    let alive = true;
    void (async () => {
      setBusy(true);
      try {
        const r = await authFetch(
          apiUrl(`/api/projects/${projectId}/files?path=${encodeURIComponent(sel)}`),
        );
        if (!r.ok) {
          if (alive) setIssues([{ line: 0, message: `failed to read file (HTTP ${r.status})` }]);
          return;
        }
        const j = (await r.json()) as { content: string };
        if (!alive) return;
        setSource(j.content ?? "");
        const prev = await previewSculpt(j.content ?? "");
        if (!alive) return;
        previewRef.current = prev.ok ? prev : null;
        if (prev.ok) {
          setIssues(null);
          setWarnings(prev.warnings);
          setFacts(prev.facts);
          // D201: durasi eval browser (ms) — ditampilkan di facts.
          setEvalMs(prev.timingsMs.totalMs);
          // D177: await viewer via promise (viewer mungkin masih loading
          // chunk three saat kernel sudah selesai; tolak dengan error eksplisit).
          if (viewerPRef.current) {
            const v = await viewerPRef.current;
            if (!alive) return;
            await v.setGlb(prev.glb, prev.facts, prev.lights);
          }
        } else {
          setIssues(prev.issues);
          setFacts(null);
          setWarnings([]);
        }
      } catch (e) {
        if (alive) {
          setIssues([
            {
              line: 0,
              message: e instanceof Error ? `viewer error: ${e.message}` : "viewer error",
            },
          ]);
        }
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [projectId, sel, rev]);

  if (!rows) return <EmptyState icon={<Cube />} title="Loading sculpt assets…" />;

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<Cube />}
        title="No sculpt assets yet"
        hint="Ask the agent to build one: invoke the /sculpt-studio skill and describe the object. Assets land here as .sculpt files with .glb and .png exports."
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* bar alat: pemilih aset + recenter + source (read-only by design) */}
      <div className="flex flex-none items-center gap-2 border-b border-line px-3 py-2">
        <Cube size={16} aria-hidden className="text-muted" />
        <div className="min-w-0">
          <Select
            aria-label="Sculpt asset"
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
        {/* D180: chip part terpilih (multiselect viewer) */}
        {selParts.length > 0 && (
          <span
            aria-label="Selected parts"
            className="hidden max-w-64 items-center gap-1 truncate rounded-md2 border border-accent/40 bg-accent/5 px-2 py-0.5 text-caption text-primary sm:inline-flex"
            title={selParts.join(", ")}
          >
            {selParts.length} part{selParts.length > 1 ? "s" : ""}: {selParts.slice(0, 4).join(", ")}
            {selParts.length > 4 ? " +" + (selParts.length - 4) : ""}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-1 hidden text-caption text-dim sm:inline">
            {busy ? "Evaluating…" : "Read only"}
          </span>
          {selParts.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              aria-label="Clear selection"
              title="Clear part selection"
              onClick={() => {
                setSelParts([]);
                viewerRef.current?.setSelection([]);
              }}
            >
              <X size={14} />
            </Button>
          )}
          {/* D201: mode inspeksi (read-only) — model / rig / UV. */}
          <div
            role="group"
            aria-label="View mode"
            className="flex items-center gap-0.5 rounded-md2 border border-line bg-inset/60 p-0.5"
          >
            <Button
              variant={mode === "model" ? "primary" : "ghost"}
              size="sm"
              aria-label="Model view"
              title="Shaded model (default)"
              disabled={!facts}
              onClick={() => setMode("model")}
            >
              <Cube size={14} />
            </Button>
            <Button
              variant={mode === "rig" ? "primary" : "ghost"}
              size="sm"
              aria-label="Rig view"
              title="Ghosted model + joint pivots, rotation axes, rings"
              disabled={!facts || facts.joints.length === 0}
              onClick={() => setMode("rig")}
            >
              <TreeStructure size={14} />
            </Button>
            <Button
              variant={mode === "uv" ? "primary" : "ghost"}
              size="sm"
              aria-label="UV view"
              title="UV chart (TEXCOORD_0 layout)"
              disabled={!facts}
              onClick={() => setMode("uv")}
            >
              <GridFour size={14} />
            </Button>
          </div>
          {/* D202: kamera drone free-fly — WASD/QE + drag look + wheel
              dolly; Esc kembali ke orbit. Export PNG tetap WYSIWYG dari
              angle kamera manapun (orbit maupun drone). */}
          <Button
            variant={camMode === "drone" ? "primary" : "ghost"}
            size="sm"
            aria-label={camMode === "drone" ? "Orbit camera" : "Drone camera"}
            title="Toggle free-fly drone camera (W/A/S/D move, Q/E down/up, drag look, Esc to exit)"
            onClick={() =>
              setCamMode((m) => (m === "drone" ? "orbit" : "drone"))
            }
          >
            <Drone size={14} />
          </Button>
          {/* D201: export PNG dari ANGLE KAMERA USER (WYSIWYG viewer,
              bukan render deterministik Angelo). */}
          <Button
            variant="ghost"
            size="sm"
            aria-label="Export view to PNG"
            title="Export a real render (recomputed lighting) at your current camera angle"
            disabled={!facts}
            onClick={() => void exportViewPng()}
          >
            <DownloadSimple size={14} />
          </Button>
          {/* D201: attach view saat ini ke composer chat (upload PNG). */}
          {onAttachViewToChat && (
            <Button
              variant={attachDone ? "primary" : "ghost"}
              size="sm"
              aria-label="Attach view to chat"
              title="Upload the current view as PNG and attach it to the chat composer"
              disabled={!facts || !sessionKey || attachBusy}
              onClick={() => void attachView()}
            >
              <Camera size={14} />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label="Recenter view"
            title="Recenter and fit the asset"
            onClick={() => viewerRef.current?.resetView()}
            disabled={!facts}
          >
            <FrameCorners size={15} />
          </Button>
          <Button
            variant={showSrc ? "primary" : "ghost"}
            size="sm"
            onClick={() => setShowSrc((v) => !v)}
            disabled={!source}
            title="View the .sculpt source (read-only)"
          >
            <BracketsCurly size={14} /> Source
          </Button>
          {onAttachToChat && (
            <Button
              variant={selParts.length > 0 ? "primary" : "ghost"}
              size="sm"
              aria-label="Attach to chat"
              title="Attach selected parts to the chat composer"
              disabled={selParts.length === 0 || !source || !facts}
              onClick={() => {
                const refs = makeSculptRefs(
                  sel,
                  source ?? "",
                  facts?.title ?? "",
                  facts?.parts.length ?? 0,
                  selParts,
                );
                if (refs.length > 0) onAttachToChat(refs);
              }}
            >
              <ChatText size={14} /> Attach to chat
            </Button>
          )}
        </div>
      </div>

      {issues ? (
        <div className="border-b border-line bg-danger-soft px-4 py-2 text-caption text-secondary">
          {current ? `${current.name}: ` : ""}
          {issues
            .slice(0, 4)
            .map((i) => (i.line > 0 ? `line ${i.line}: ${i.message}` : i.message))
            .join("; ")}
        </div>
      ) : null}
      {warnings.length > 0 ? (
        <div className="border-b border-line bg-warn-soft px-4 py-2 text-caption text-secondary">
          {warnings.slice(0, 3).join("; ")}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {/* viewer three.js (drag = orbit, wheel = zoom; D180: click = pilih
            part, Ctrl+click = tambah/kurangi, Shift+drag = marquee area) */}
        <div className="relative min-w-0 flex-1 bg-canvas">
          <canvas
            ref={setCanvasEl}
            aria-label="Sculpt 3D preview"
            className="absolute inset-0 h-full w-full touch-none"
            style={{ visibility: mode === "uv" ? "hidden" : undefined }}
          />
          {/* D201: chart UV 2D (TEXCOORD_0) — overlay penuh saat mode uv. */}
          {mode === "uv" && (
            <canvas
              ref={uvCanvasRef}
              aria-label="Sculpt UV map"
              className="absolute inset-0 h-full w-full"
            />
          )}
          <div className="pointer-events-none absolute bottom-2 left-3 rounded-md2 bg-inset/90 px-2 py-1 text-caption text-dim">
            Click a part to select · Ctrl+click adds · Shift+drag box-selects
          </div>
          {/* D202: hint kontrol drone (hanya saat drone aktif + bukan UV). */}
          {camMode === "drone" && mode !== "uv" ? (
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-9 left-3 rounded-md2 border border-accent/30 bg-surface/95 px-2 py-1 font-mono text-caption text-secondary"
            >
              Drone camera: W A S D move · Q E down/up · drag look · wheel dolly · Esc exit
            </div>
          ) : null}
          {busy ? (
            <div className="absolute left-3 top-3 rounded-md2 bg-inset px-2 py-1 text-caption text-muted">
              Evaluating asset… {fmtMs(busyElapsed)}
            </div>
          ) : null}
          {attachDone ? (
            <div className="absolute bottom-10 left-3 rounded-md2 bg-inset px-2 py-1 text-caption text-muted">
              Attached {attachDone} to the chat composer
            </div>
          ) : null}
          {attachErr ? (
            <div className="absolute bottom-10 left-3 rounded-md2 bg-danger-soft px-2 py-1 text-caption text-secondary">
              {attachErr}
            </div>
          ) : null}
        </div>

        {/* facts deterministik kernel */}
        <aside
          aria-label="Sculpt facts"
          className="hidden w-72 flex-none flex-col overflow-y-auto border-l border-line md:flex"
        >
          <div className="border-b border-line px-3 py-2 text-caption uppercase tracking-wide text-dim">
            Facts
          </div>
          {facts ? (
            <div className="flex flex-col gap-3 p-3 text-caption">
              {facts.title ? (
                <div className="text-sm font-medium">{facts.title}</div>
              ) : null}
              <div className="grid grid-cols-2 gap-1.5">
                <span className="text-dim">Parts</span>
                <span>{facts.parts.length}</span>
                <span className="text-dim">Triangles</span>
                <span>{facts.totalTris.toLocaleString()}</span>
                <span className="text-dim">Height</span>
                <span>{facts.heightM !== null ? fmtM(facts.heightM) : "-"}</span>
                <span className="text-dim">Footprint</span>
                <span>{facts.footprintM !== null ? `${facts.footprintM.toFixed(2)} m²` : "-"}</span>
                <span className="text-dim">Lights</span>
                <span>{facts.lights?.length ? facts.lights.join(", ") : "studio default"}</span>
              </div>
              {evalMs !== null ? (
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-dim">Eval</span>
                  <span title="browser kernel wall-clock (parse + eval + glb)">{fmtMs(evalMs)}</span>
                </div>
              ) : null}
              {facts.joints.length > 0 ? (
                <div>
                  <div className="mb-1 text-dim">Pose (live preview)</div>
                  <div className="flex flex-col gap-2">
                    {facts.joints.map((j) => {
                      // konvensi kernel: limits [0,0] = bebas → slider penuh.
                      const free = j.limitsDeg[0] === 0 && j.limitsDeg[1] === 0;
                      const lo = free ? -180 : j.limitsDeg[0];
                      const hi = free ? 180 : j.limitsDeg[1];
                      const v = poseVals[j.id] ?? 0;
                      return (
                        <div key={j.id} className="flex flex-col gap-1">
                          <div className="flex items-baseline justify-between">
                            <span className="font-mono text-[11px]">{j.id}</span>
                            <span className="text-dim">
                              {v}&deg; {j.axis}
                            </span>
                          </div>
                          <input
                            aria-label={`Pose ${j.id}`}
                            type="range"
                            min={lo}
                            max={hi}
                            step={1}
                            value={v}
                            onChange={(e) => {
                              const deg = Number(e.target.value);
                              setPoseVals((prev) => ({ ...prev, [j.id]: deg }));
                              viewerRef.current?.setJointPose(j.id, deg);
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-1 text-dim/70">
                    Preview only. Ask the agent to write a pose line into
                    the .sculpt source to persist.
                  </p>
                </div>
              ) : null}
              <div>
                <div className="mb-1 text-dim">Parts</div>
                <table className="w-full">
                  <tbody>
                    {facts.parts.map((p) => (
                      <tr key={p.name} className="border-t border-line">
                        <td className="py-1 pr-1 font-mono text-[11px]">{p.name}</td>
                        <td className="py-1 text-right text-dim">
                          {p.tris.toLocaleString()} tris
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {facts.parts.some((p) => p.status && p.status !== "ok" && p.status !== "NoError") ? (
                <div className="text-warn">
                  {facts.parts
                    .filter((p) => p.status && p.status !== "ok" && p.status !== "NoError")
                    .map((p) => `${p.name}: ${p.status}`)
                    .join("; ")}
                </div>
              ) : null}
              <div className="text-dim">
                Bounds {facts.boundsMin?.join(", ")} → {facts.boundsMax?.join(", ")}
              </div>
            </div>
          ) : (
            <div className="p-3 text-caption text-dim">
              {issues ? "Fix source issues to see facts." : "Evaluating…"}
            </div>
          )}
        </aside>
      </div>

      {showSrc && source ? (
        <div className="flex max-h-56 flex-none flex-col border-t border-line">
          <div className="flex-none px-3 py-1.5 text-caption text-dim">
            {sel} (read-only — iterate via chat)
          </div>
          <pre className="min-h-0 flex-1 overflow-auto px-3 pb-2 font-mono text-[11px] leading-relaxed text-secondary">
            {source}
          </pre>
        </div>
      ) : null}
    </div>
  );
}

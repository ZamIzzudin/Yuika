"use client";
// D174: tab Sculpt — viewer 3D read-only untuk file .sculpt (hasil
// asset3d_eval persona). Kernel @yuika/sculpt jalan DI BROWSER (subpath
// browser-safe "./web", manifold WASM) → invariant "preview = export":
// yang dilihat user = evaluasi kernel yang sama dengan tools server.
// three.js lazy (chunk terpisah) + OrbitControls; facts panel menampilkan
// angka deterministik kernel. TIDAK ada editing by design (persona =
// sumber kebenaran; iterasi lewat chat asset3d_render).
import { useCallback, useEffect, useRef, useState } from "react";
import { BracketsCurly, ChatText, Cube, FrameCorners, X } from "@phosphor-icons/react";
import type { FileNode } from "@yuika/contracts";
import type { SceneFacts } from "@yuika/sculpt/web";
import { apiUrl, authFetch } from "@/lib/api";
import { previewSculpt } from "@/lib/sculpt/bridge";
import { makeSculptRefs, type SculptRefPayload } from "@/lib/sculpt/ref";
import { createSculptViewer, type SculptViewer } from "@/lib/sculpt/viewer";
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

export function SculptTab({
  projectId,
  initialPath,
  rev,
  onAttachToChat,
}: {
  projectId: string;
  /** dari klik file .sculpt/.glb di tab Files. */
  initialPath?: string | null;
  /** naik saat tree berubah (poll page.tsx) → refresh daftar. */
  rev?: number;
  /** D180: part terpilih di-attach ke composer chat (chip; paritas D93). */
  onAttachToChat?: (refs: SculptRefPayload[]) => void;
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
  const viewerRef = useRef<SculptViewer | null>(null);
  // D177: canvas di-mount LAMBAT — render pertama masih "Loading…"
  // (EmptyState) sehingga <canvas> belum ada di DOM saat efek mount [];
  // efek lama batal permanen (cvRef.current null → return) dan viewer
  // TIDAK PERNAH dibuat → kanvas polos. Fix: callback ref + state, efek
  // pembuat viewer berjalan saat elemen canvas benar-benar lahir.
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const viewerPRef = useRef<Promise<SculptViewer> | null>(null);

  const current = rows?.find((r) => r.relPath === sel) ?? null;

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
    const p = createSculptViewer(canvasEl, { onSelectionChange: setSelParts });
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
        if (prev.ok) {
          setIssues(null);
          setWarnings(prev.warnings);
          setFacts(prev.facts);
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
          />
          <div className="pointer-events-none absolute bottom-2 left-3 rounded-md2 bg-inset/90 px-2 py-1 text-caption text-dim">
            Click a part to select · Ctrl+click adds · Shift+drag box-selects
          </div>
          {busy ? (
            <div className="absolute left-3 top-3 rounded-md2 bg-inset px-2 py-1 text-caption text-muted">
              Evaluating asset…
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

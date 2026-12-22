// D174: bridge client-only ke kernel @yuika/sculpt lewat subpath
// browser-safe "./web" (parse + eval manifold WASM + GLB writer + facts).
// Kernel yang SAMA dengan tools asset3d_* server → invariant
// "preview = export": yang dilihat user di viewer = byte GLB yang sama
// dengan hasil asset3d_eval. Dynamic import: manifold WASM + kode kernel
// hanya dimuat saat tab Sculpt dipakai (bundle awal web tetap ramping).
import type { ResolvedLights, SceneFacts } from "@yuika/sculpt/web";

export interface SculptPreviewOk {
  ok: true;
  glb: Uint8Array;
  facts: SceneFacts;
  warnings: string[];
  /** D182: light ter-resolusi (null bila scene tanpa baris light). */
  lights: ResolvedLights | null;
}

export interface SculptPreviewErr {
  ok: false;
  /** Baris 0 = error evaluator (bukan parse). */
  issues: { line: number; message: string }[];
}

export type SculptPreview = SculptPreviewOk | SculptPreviewErr;

let modP: Promise<typeof import("@yuika/sculpt/web")> | null = null;

/** Muat kernel sekali per halaman (WASM ~840 KB, lazy saat tab dibuka). */
export function loadSculptKernel(): Promise<typeof import("@yuika/sculpt/web")> {
  modP ??= import("@yuika/sculpt/web");
  return modP;
}

/** Source .sculpt → GLB + facts (deterministik, di browser). */
export async function previewSculpt(source: string): Promise<SculptPreview> {
  const k = await loadSculptKernel();
  const parsed = k.parseSculpt(source);
  if (!parsed.doc) return { ok: false, issues: parsed.issues };
  try {
    const ev = await k.evalSculpt(parsed.doc);
        // D200: pose statis → node matrix di GLB (viewer membaca poseDeg).
    const glb = k.writeGlb(ev.parts, ev.title, ev.joints, ev.poses);
    // D182: resolusi light di sini (kamera default doc render) supaya
    // viewer dan PNG memakai arah/warna/int yang sama.
    const lights = ev.lights.length
      ? k.resolveLights(ev.lights, ev.render.az, ev.render.el)
      : null;
    return { ok: true, glb, facts: k.sceneFacts(ev), warnings: ev.warnings, lights };
  } catch (err) {
    if (err instanceof k.SculptError) {
      return { ok: false, issues: [{ line: 0, message: err.message }] };
    }
    throw err;
  }
}

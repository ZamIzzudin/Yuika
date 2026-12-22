// D174: bridge client-only ke kernel @yuika/sculpt lewat subpath
// browser-safe "./web" (parse + eval manifold WASM + GLB writer + facts).
// Kernel yang SAMA dengan tools asset3d_* server → invariant
// "preview = export": yang dilihat user di viewer = byte GLB yang sama
// dengan hasil asset3d_eval. Dynamic import: manifold WASM + kode kernel
// hanya dimuat saat tab Sculpt dipakai (bundle awal web tetap ramping).
import type { LightDef, PartResult, ResolvedLights, SceneFacts } from "@yuika/sculpt/web";

export interface SculptPreviewOk {
  ok: true;
  glb: Uint8Array;
  facts: SceneFacts;
  warnings: string[];
  /** D182: light ter-resolusi (null bila scene tanpa baris light). */
  lights: ResolvedLights | null;
  /** D201: durasi eval browser (ms) — parse/eval/glb/total. */
  timingsMs: { parseMs: number; evalMs: number; glbMs: number; totalMs: number };
  /** D204: part dengan pose DITERAPKAN — bahan rasterizer untuk export
   *  view ("render beneran": cahaya dihitung ulang, bukan screenshot WebGL). */
  renderParts: PartResult[];
  /** D204: baris light mentah dari source (diresolusi rasterizer relatif
   *  kamera user saat render). */
  lightDefs: LightDef[];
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
  const t0 = Date.now();
  const parsed = k.parseSculpt(source);
  const t1 = Date.now();
  if (!parsed.doc) return { ok: false, issues: parsed.issues };
  try {
    const ev = await k.evalSculpt(parsed.doc);
    const t2 = Date.now();
        // D200: pose statis → node matrix di GLB (viewer membaca poseDeg).
    const glb = k.writeGlb(ev.parts, ev.title, ev.joints, ev.poses, ev.anims);
    const t3 = Date.now();
    // D182: resolusi light di sini (kamera default doc render) supaya
    // viewer dan PNG memakai arah/warna/int yang sama.
    const lights = ev.lights.length
      ? k.resolveLights(ev.lights, ev.render.az, ev.render.el)
      : null;
    return {
      ok: true,
      glb,
      facts: k.sceneFacts(ev),
      warnings: ev.warnings,
      lights,
      renderParts: ev.renderParts,
      lightDefs: ev.lights,
      // D201: durasi wall-clock browser (tanpa render PNG — jalur node).
      timingsMs: { parseMs: t1 - t0, evalMs: t2 - t1, glbMs: t3 - t2, totalMs: t3 - t0 },
    };
  } catch (err) {
    if (err instanceof k.SculptError) {
      return { ok: false, issues: [{ line: 0, message: err.message }] };
    }
    throw err;
  }
}

/** Pose kamera viewer (orbit/drone) untuk rasterizer kernel (D204). */
export interface ViewCameraPose {
  eye: [number, number, number];
  target: [number, number, number];
  fovYDeg: number;
}

/** D204: RENDER BENERAN view user → PNG Blob. Rasterizer kernel
 *  (rasterizeScene — murni, tanpa node:zlib) menghitung ulang geometri
 *  posed + material + cahaya (resolveLights relatif arah kamera); PNG
 *  di-encode browser via canvas (RGB→RGBA + encoder native). BUKAN
 *  screenshot kanvas WebGL — hasil independen dari GPU/state GL. */
export async function renderViewPng(
  prev: SculptPreviewOk,
  pose: ViewCameraPose,
  w: number,
  h: number,
): Promise<Blob | null> {
  const k = await loadSculptKernel();
  const { rgb, w: rw, h: rh } = k.rasterizeScene(prev.renderParts, {
    w,
    h,
    camera: pose,
    lights: prev.lightDefs,
  });
  const cnv = document.createElement("canvas");
  cnv.width = rw;
  cnv.height = rh;
  const c2 = cnv.getContext("2d");
  if (!c2) return null;
  const rgba = new Uint8ClampedArray(rw * rh * 4);
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
    rgba[j] = rgb[i] ?? 0;
    rgba[j + 1] = rgb[i + 1] ?? 0;
    rgba[j + 2] = rgb[i + 2] ?? 0;
    rgba[j + 3] = 255;
  }
  c2.putImageData(new ImageData(rgba, rw, rh), 0, 0);
  return await new Promise((res) => cnv.toBlob(res, "image/png"));
}

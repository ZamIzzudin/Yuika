// @yuika/sculpt, D173: render studio stylized — rasterizer software
// (raster.ts) + encode PNG (png.ts, node:zlib — node-only). Zero-GPU,
// deterministik. D182: pencahayaan dari resolveLights (directif `light`;
// default studio). D204: raster MURNI dipisah ke raster.ts supaya jalur
// browser bisa render tanpa node:zlib; renderScene tetap API node
// (asset3d_eval/render PNG canonical) dan kini menerima opts.camera
// (eye/target/fovY — sudut user, diuji di sculpt.test.ts).
import { type PartResult } from "./eval.js";
import { rasterizeScene } from "./raster.js";
import type { RenderOpts } from "./model.js";

export interface RenderResult {
  png: Uint8Array;
  w: number;
  h: number;
}

/** Render seluruh scene → PNG (RGB 8-bit). Deterministik. */
export async function renderScene(
  parts: PartResult[],
  opts: RenderOpts & { bg?: string },
): Promise<RenderResult> {
  const { rgb, w, h } = rasterizeScene(parts, opts);
  const { writePng } = await import("./png.js");
  return { png: writePng(w, h, rgb), w, h };
}

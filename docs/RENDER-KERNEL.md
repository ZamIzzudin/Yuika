# Yuika Sculpt Render Kernel: Concept Reference

This document explains how the Yuika sculpt render kernel works today.
It is written for an external rendering expert to review. Goals:
(1) make the concept easy to audit, (2) expose known weaknesses with
honest reasoning, and (3) list concrete questions where expert advice
would change the design.

## D206 implementation status (expert review applied)

The external review proposed a priority ladder; this is what
landed in D206 (kernel render version 2):

| Stage | Item | Status |
| --- | --- | --- |
| 0 | Crease-angle normals (40 deg, cluster by face direction) | done; cube faces flat, spheres smooth |
| 0 | Determinism: Math.pow/sin/cos/tan/hypot replaced by dmath.ts (basic ops + fixed-iteration Newton/Taylor) | done; sRGB decode/encode via sqrt/cbrt chains |
| 0 | Backface behavior picked: cull + NO normal flip; debugBackfaces flag paints culled faces magenta | done |
| 1 | Key-light shadow map (ortho 256, PCF 3x3, normal offset + bias) | done |
| 2 | Screen-space AO (8 fixed samples, scene-relative radius, ambient only) | done |
| 3 | Supersampling 2x option (samples=2, linear average before gamma) | done (opt-in, ~4x cost) |
| 4 | Linear workflow + soft-clip above 0.8 in linear (not ACES) | done |
| 5 | Near-plane clipping (Sutherland-Hodgman in eye space) | done |
| 6 | GGX | deferred (no real material need yet) |

Review answers applied: shadows before PBR, soft-clip instead of
ACES so material colors stay judgeable, one shadowed light,
crease-angle + weld, SSAA as opt-in, kernel stays the reference
and the viewer only approximates it.

Room-scene support: `light ... space=world` locks a direction in
world space (requires explicit az/el); `mat shadowonly` parts are
skipped in the color pass, included in the shadow pass, and
exported with GLB alpha 0.

Agent support: asset3d_render gained clay mode and multi-view
renders; facts gained renderVersion and an approximate placement
report (floating / intersecting / outside parent).

Probe lifecycle (D209): agent iteration no longer dirties the project
workspace. asset3d_render accepts probe=true: render PNGs (single or
multi-view) go to a hidden _probes/ directory instead of next to the
asset, the engine keeps only the latest probe set (each new probe
purges the previous one), the Files tree and the project zip skip
_probes/ entirely, and saving the final asset via asset3d_eval purges
_probes/ plus stale multi-angle PNGs rendered from the old geometry.
Probe renders are approval-free (they touch no project files), so
agents can iterate views freely; non-probe multi-view renders remain
deliberate deliverables.

Validation (render2.test.ts): fixed scenes (cube, floor plus
resting box, white vs metal, room with window) assert per-face
flatness, contact shadow darkness, AO darkening near contact,
world-light invariance across cameras, shadowonly effect,
byte determinism plus a printed FNV hash, no clipped pure
white, clay neutrality, SSAA validity and timing, and
in-room camera safety.

## 1. Why a software rasterizer exists at all

The kernel renders `.sculpt` scenes to PNG on Node.js (API server,
canonical evaluation image) and now in the browser (the user-facing
"export view to PNG" is a real render, not a WebGL screenshot).
Reasons for writing our own rasterizer instead of using a GPU path:

- **Determinism.** The same scene source must always produce the
  same PNG bytes. This is a hard product invariant: agents iterate
  on `.sculpt` files and the evaluation loop diffs images. GPU
  rasterization, driver texture formats, and antialiasing modes vary
  across machines; a software rasterizer with fixed-order math does
  not.
- **Zero dependencies at the call site.** The kernel runs inside the
  API process and in the browser bundle. Node `zlib` (for PNG
  encoding) stays on the Node side; the pure rasterizer module has
  no Node-only imports so the browser can import it directly.
- **Small scenes.** Typical scenes are 2 to 20 primitive solids with
  a few thousand triangles. A software path is fast enough
  (milliseconds) and completely predictable.

## 2. Pipeline overview

```
.sculpt source
  → parse (parse.ts)         statements → doc {parts, mats, joints, poses, lights, render}
  → eval (eval.ts)           CSG per part → triangle soup + per-part material
                              + poses applied (renderParts = posed copy)
  → raster (raster.ts)       camera → transform → rasterize → z-buffer → shading → rgb
  → png (render.ts, node)    zlib encode → PNG bytes
  or browser (bridge)        RGB → RGBA → canvas.toBlob → PNG
```

The GLB export carries unposed vertices plus node-matrix poses. The
render path always shades the posed geometry (`renderParts`), so the
image matches what the web viewer shows at the same camera.

## 3. Camera model

Two modes, chosen by options:

1. **Auto-framing (default).** The caller gives azimuth/elevation
   angles. The camera orbits the scene bounding sphere: distance is
   derived from radius so the subject fills the frame at a fixed
   vertical FOV of 32 degrees; near/far planes are
   `distance +/- radius * 2.5`.
2. **Explicit camera (used by the web export).** The web viewer
   reports its live camera: eye position, look-at target, and
   vertical FOV. The renderer builds a look-at basis from
   `target - eye` (world up +Y, degenerate near the poles by
   falling back to +X), then converts the direction to azimuth and
   elevation only for light resolution (section 5). Near/far still
   derive from the scene bounds, which is safe because the scene is
   small and centered.

Projection is a hand-rolled perspective divide: per-vertex eye-space
coordinates are projected with `f = 1 / tan(fovY / 2)`, aspect
corrected, then mapped to pixel space with a Y flip. Triangles are
rasterized with barycentric interpolation, backface culling, and a
z-buffer (Float32, one depth test per covered pixel).

Known limitation: no clipping against the near plane (a triangle
crossing the camera can misbehave), no antialiasing.

## 4. Geometry and normals

Primitives are CSG-composed triangle meshes. The rasterizer computes
**smooth vertex normals** on the fly:

- Accumulate face normals (unnormalized cross products, so area
  weighting comes for free) per corner.
- Vertices at identical positions (5-decimal string key) are merged
  and averaged, so CSG seams with coincident positions shade
  continuously.
- The interpolated normal is flipped to face the camera if the
  back-face test failed, giving double-sided shading. This is
  important for thin CSG walls but also hides true orientation
  errors.

## 5. Lighting model

Three directional lights plus a hemispheric ambient, all resolved
from the scene's optional `light` directives (slots: key, fill, rim,
ambient) relative to the **camera azimuth/elevation**:

- Defaults: key (warm white, intensity 1.05) at camera azimuth + 40
  degrees, elevation + 32; fill (cool, 0.4) at azimuth - 60, low;
  rim (cool white, 0.55) behind the subject; ambient hemi top
  0.16-0.22 linear, bottom about 0.7 of top.
- Camera-relative defaults mean the subject always reads well
  regardless of view angle. Explicit directives fix angles in world
  space instead.

Shading is Blinn-Phong:

```
color = emissive
      + for each light: NdotL * intensity * (albedo * (1 - metal) + spec)
      + hemisphere ambient * albedo
spec    = max(0, N.H)^shininess, H = normalize(L + V)
shininess = max(4, 2 / rough^2 - 2)
ks      = 0.06 + metal * 0.7
spec tint = metal ? albedo : white
```

Metallic surfaces tint their specular by albedo, dielectrics use a
white specular. Ambient hemispheres blend by the world-Y component
of the normal. Output is gamma-corrected with `value^(1/2.2)` and
quantized to 8 bits.

**No shadowing, no occlusion term, no reflections, no image-based
lighting, no tone mapping.** Unlit areas fall to ambient only; facing
areas sum three lights, which can exceed 1.0 and clip at white
(especially `metal=1, rough=0` corners).

## 6. Why the web preview looked more "glaring" than the render

The WebGL viewer used three.js `MeshStandardMaterial` with:

- a full `RoomEnvironment` PMREM environment map (IBL),
- key + fill + rim directional lights mirroring the resolved kernel
  values,
- a hemisphere light,
- and **no tone mapping** (`NoToneMapping` default) with sRGB output.

That stack adds roughly a full diffuse irradiance from the IBL on
top of the three direct lights. With PBR energy terms and no tone
mapping, highlight regions clip to white: the preview looked
overexposed ("silau") while the kernel PNG stayed soft. The kernel
never had this problem because it has no IBL at all.

Fix applied (D205): `scene.environmentIntensity = 0.25` (IBL reduced
to a subtle reflection hint for metals), ACES filmic tone mapping
(rolloff in highlights instead of hard clipping), exposure 1.0. The
preview is now visually in the same family as the kernel render,
though the two paths are not numerically identical (open question
in section 8).

## 7. Determinism contract

- Fixed iteration order: parts in declaration order, triangles in
  buffer order, pixels rasterized in scan order.
- No floating-point platform variance tolerated: math is plain
  JavaScript doubles; PNG encoding is our own zlib wrapper with a
  fixed compression level. Byte-identical output across platforms
  is tested by rerendering and comparing buffers.
- Browser export note: the pixel data from `rasterizeScene` is
  deterministic, but the final PNG bytes are produced by the
  browser canvas encoder, so files may differ byte-wise across
  browsers while pixels stay identical. Node-side renders remain
  byte-deterministic.

## 8. Open questions for expert review

1. **Shading model.** Blinn-Phong with hand-tuned constants vs
   minimal PBR (Lambert diffuse + GGX specular + Fresnel). Our
   `metal`/`rough` inputs already map naturally to a microfacet
   model. Is a physically-plausible approximation worth the added
   math in a software path where we control every scene?
2. **Highlight clipping.** Direct light sum can exceed 1.0 with no
   tone mapping in the kernel. Should the kernel adopt a filmic
   curve (like the viewer now does) or proper energy conservation?
   What is the least surprising behavior for artists iterating on
   materials?
3. **Ambient occlusion.** Flat ambient makes crevices and part
   joints read poorly. Candidate: screen-space-ish per-pixel AO
   approximated by sampling the z-buffer, or a cheap per-vertex
   occlusion from bbox overlap. What gives the best
   quality-per-complexity for scenes of 2-20 solids?
4. **Shadows.** Directional shadows via a small shadow map (software
   rasterized into a depth buffer from the key light) are feasible
   at our scene sizes. Is one shadowed light enough, or is the
   scene lighting concept wrong without soft shadows (PCF)?
5. **Seam artifacts.** Normal merging by position (5 decimals) can
   produce faceted shading on curved surfaces when CSG welds
   vertices imperfectly. Better: angle-weighted normals, or weld
   during CSG with a tolerance and store normals in the mesh.
6. **Antialiasing.** Would supersampling 2x in the software
   rasterizer (4 fragments per pixel, averaged) be acceptable at
   our resolutions (up to 1600x960 for browser export, 320x240 for
   evaluation), or is there a smarter edge-coverage scheme?
7. **UV/baking path.** Product direction: scenes may need baked
   color+light into textures for unlit materials (GLB export with
   baked look). Our UV unwrapping exists. Is our Blinn-Phong
   lighting usable as a bake source, or does baking demand the
   shadow/AO answers first?
8. **Color management.** We assume sRGB-ish gamma (2.2 power)
   everywhere and treat material hex colors as linear after
   conversion. Should the kernel formalize sRGB in/out with proper
   linear workflow? The viewer already uses `LinearSRGBColorSpace`
   for light colors.
9. **Preview/render parity.** After D205 the viewer uses ACES + weak
   IBL while the kernel uses plain Blinn-Phong + gamma. Two options:
   (a) make the kernel the look target and keep the viewer
   approximate (current state), or (b) unify by moving the viewer to
   the same shading model. Which do real studios converge on?

## 9. Module map

| File | Role |
| --- | --- |
| `packages/sculpt/src/raster.ts` | pure rasterizer: camera, transform, z-buffer, Blinn-Phong, RGB out |
| `packages/sculpt/src/render.ts` | thin Node wrapper: raster + PNG encode (zlib) |
| `packages/sculpt/src/lights.ts` | `light` directive resolution, studio defaults |
| `packages/sculpt/src/eval.ts` | CSG + pose application, produces `renderParts` |
| `packages/sculpt/src/model.ts` | `RenderOpts` (w/h/bg/az/el/gap/lights/camera) |
| `apps/web/src/lib/sculpt/bridge.ts` | browser entry: kernel load, `renderViewPng` |
| `apps/web/src/lib/sculpt/viewer.ts` | three.js preview (approximate look, ACES + weak IBL) |

## 10. Honest limitations summary

- No shadows, no AO, no reflections; ambient is flat.
- Single-sample shading: specular aliasing on low-poly spheres.
- Near-plane clipping is not handled for crossing triangles.
- Rig-mode export renders geometry only (rig helpers are viewer
  overlays, not GLB data).
- The PNG background is a flat color; no alpha channel support yet.

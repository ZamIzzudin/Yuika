# Yuika Sculpt Render Kernel: Concept Reference

This document explains how the Yuika sculpt render kernel works today.
It is written for an external rendering expert to audit. Goals: (1) make
the concept easy to review, (2) expose known weaknesses with honest
reasoning, and (3) list concrete questions where expert advice would
change the design. A separate section records the honest bug history:
the D210 audit found legacy correctness bugs that earlier reviews missed.

## Kernel version history

| Version | Landed | Meaning |
| --- | --- | --- |
| 1 | D173 to D205 | Blinn-Phong, no shadows, gamma 2.2 power |
| 2 | D206 | crease normals, key-light shadow map + PCF, SSAO, SSAA option, linear soft-clip, sRGB encode, near-plane clip, clay, world lights, shadowonly parts |
| 3 | D210 | perspective-correct interpolation, pixel-center sampling, top-left fill convention, fixed backface-cull direction and two crease-cluster index bugs, optional GGX, diagnostic modes, shadowRes 256/512, AO 8/12/16, structured render report, camera strategy profiles |
| 4 | D212 | expert consult applied: slope-scaled shadow bias (acne gone to 60 deg, residual only 70+), SSAO plane reference (flat floors no longer darken falsely), alpha < 1 parts skipped (color and shadow passes), shadowRes default 512 |

`RENDER_VERSION = 4` is reported in scene facts. Any byte change to
the image bumps this number so agents can tell that an older reference
image is no longer the ground truth.

## 1. Why a software rasterizer exists at all

The kernel renders `.sculpt` scenes to PNG on Node.js (the canonical
evaluation image for agents) and in the browser (the user-facing
"export view to PNG" is a real render, not a WebGL screenshot).

- **Determinism.** The same scene source must always produce the same
  PNG bytes. Agents iterate on `.sculpt` files and the evaluation loop
  diffs images. GPU rasterization varies across machines; a software
  rasterizer with fixed-order math does not.
- **Zero dependencies at the call site.** The pure rasterizer module
  has no Node-only imports. Node `zlib` (PNG encode) stays on the Node
  side; the browser imports the same rasterizer directly.
- **Small scenes.** 2 to 20 primitive solids, a few thousand triangles.
  Software rendering costs milliseconds and is completely predictable.

## 2. Pipeline overview (v3, D212 quality pass)

```
.sculpt source
  -> parse (parse.ts)      statements -> doc {parts, mats, lights, render, joints, poses}
  -> eval (eval.ts)        CSG per part -> triangle soup + materials
                           + poses applied (renderParts = posed copy)
  -> strategy (D210)       optional camera profile -> az/el/gap/fovYDeg
  -> raster (raster.ts)    pass 0 shadow map, pass 1 G-buffer, pass 2 shading
  -> png (render.ts, node) zlib encode -> PNG bytes + render report
  or browser (bridge)      RGB -> canvas -> PNG
```

Three passes inside `rasterizeScene`:

- **Pass 0, shadow map.** Orthographic depth map from the key light,
  256 (PCF 3x3) or 512 (PCF 5x5) texels. Rasterized without facing
  cull (only exact-zero-area triangles are skipped) so edge-on casters
  still write depth; the map stores the surface closest to the light
  (in this parameterization depth grows toward the light, so the write
  rule is max). Sample at texel centers.
- **Pass 1, G-buffer.** Perspective projection, near-plane clip
  (Sutherland-Hodgman in eye space carrying original-triangle
  barycentric weights affinely), then scan conversion into eyeZ plus
  triangle reference (part, triangle base index, two barycentric
  weights). Sampling at pixel centers, top-left fill convention,
  backface culling, z-buffer per covered pixel.
- **Pass 2, shading.** Per pixel: reconstruct position and normal from
  the G-buffer (perspective-correct barycentric), then Blinn-Phong or
  optional GGX over key (x shadow factor), fill, rim, plus hemispheric
  ambient x SSAO. Output through the color pipeline below.

The GLB export carries unposed vertices plus node-matrix poses; the
render path shades the posed geometry, so the image matches the web
viewer at the same camera.

## 3. Projection and interpolation (D210, the important fix)

Projection is a per-vertex perspective divide with
`f = 1 / tan(fovY / 2)` and a Y flip into pixel space.

The D206 kernel interpolated triangle attributes affinely in screen
space. That is only correct for an orthographic camera: for a triangle
that spans depth (a floor seen at a grazing angle), the screen-affine
interpolated eye z and position are wrong, which distorts shading,
shadow lookups, and AO. Version 3 stores `iz = 1/ez` per clipped
vertex and reconstructs:

```
den = w0*iz0 + w1*iz1 + w2*iz2   (screen barycentric w, exact: 1/z is affine in screen space)
z   = 1 / den
W   = (w_i * attr_i * iz_i summed) / den   (perspective-correct attribute)
```

Barycentric weights of the original (pre-clip) triangle are
interpolated through clipping affinely in eye space, which is exact,
then perspective-corrected per pixel. Ground-truth validation: a
tilted quad rendered in debug depth mode matches the analytic
ray-plane intersection within 0.05 (mostly 8-bit quantization).

**Pixel centers and fill convention.** Samples sit at pixel centers
(x+0.5, y+0.5), and shared triangle edges are covered exactly once
with a top-left rule: a boundary pixel (edge function exactly zero) is
accepted only when the directed edge has dy < 0, or dy = 0 and dx > 0
(edges oriented with the interior on the w >= 0 side). Validation: the
two diagonal triangulations of a quad render byte-identical, and no
background pixel appears between the first and last covered pixel of
a scanline.

**Backface cull direction (legacy bug, fixed in v3).** Screen space is
Y-down, so the sign of the shoelace area is flipped relative to the
world Y-up convention: for standard (outward, CCW) manifold winding,
front faces have negative screen area. The D173 cull kept positive
area, which means the renderer had been drawing back faces since the
beginning; it looked acceptable because two crease-cluster bugs (below)
accidentally picked plausible normals. Version 3 culls
`area >= 0` (keeps front faces, degenerate area zero skipped).
`debugBackfaces` now marks genuinely flipped geometry (mirror ops).

## 4. Geometry and normals

Crease-angle vertex normals (D206, fixed indexing in D210):

- Flat face normals (normalized cross products) per triangle.
- Corners at identical positions (5-decimal key) share clusters; a
  corner joins the cluster when its face normal is within the crease
  angle (40 deg) of the cluster representative. Cluster reps are
  normal sums; position welding and normal smoothing are independent
  decisions (smoothing groups), per the standard rule.
- The mesh emits one vertex per (position, cluster) pair; normals are
  normalized per emission.

Two D206 index bugs fixed in D210: the cluster builder looked up flat
normals and corner rows with the loop base index (t = 0, 3, 6...) where
the arrays are indexed by triangle ordinal (0, 1, 2...), so every
triangle after the first used a fallback normal (0,1,0) when matching
clusters, and the emission picked cluster 0 unconditionally. The net
effect was that creases only worked for the first triangle of each
mesh. A third bug: pass 2 read vertex indices with `mesh.idx[t*3]`
instead of `mesh.idx[t]`, so every triangle but the first
reconstructed its shading position from vertex 0, corrupting shadow
lookups since D206.

Mirror operations flip winding; those faces are culled and painted
magenta in debugBackfaces mode (orientation audit), not silently
re-normalized.

## 5. Lighting and shading

Three directional lights plus hemispheric ambient, resolved from
`light` directives (slots key, fill, rim, ambient), camera-relative by
default, world-space with `space=world` (requires explicit az/el).

Defaults: key warm white 1.05 at camera az + 40, el + 32; fill cool
0.4 at az - 60 low; rim cool white behind; ambient hemi top around
0.16-0.22 linear, bottom 0.7 of top.

**Blinn-Phong (default, unchanged look family):**

```
color = emissive
      + sum lights: NdotL * intensity * shadowMul * (albedo*(1-metal) + spec)
      + hemi ambient * albedo * AO
spec      = max(0, N.H)^shininess
shininess = max(4, round(2/rough^2 - 2))
ks        = 0.06 + metal*0.7, spec tint = metal ? albedo : white
```

**GGX (opt-in via shading="ggx", D210):** D_GGX with a2 = rough^4,
Smith height-correlated visibility, Schlick Fresnel per channel with
F0 = mix(0.04, albedo, metal), roughness floor 0.05, diffuse scaled by
(1 - metal). The same light intensities feed both models (no energy
re-normalization between them). Highlights concentrate as roughness
drops (validated: 103 near-white pixels at rough 0.15, zero at 0.9)
and metallic highlights are tinted by albedo.

Shadow factor (key light only) multiplies the key term. Shadow lookup:
position plus a normal offset (radius * 0.004), containing texel via
floor, PCF taps clamped at the map border. Bias is slope-scaled
(D212, expert consult): `texel * (0.5 + (pcf+0.5)*slope) / (2*depthR)`
with `slope = tan(acos(NdotL))` clamped to 2 and texel = world size
of one shadow-map texel. The old constant 0.0022 left self-shadow
acne on surfaces lit at grazing angles; with the slope bias a bare
plane stays 100% lit up to a 60 degree normal-light angle and mostly
lit at 70+ (validated in render4.test.ts). Tradeoff: the minimum gap
between a blocker and the receiver for a full contact shadow grows
on steep slopes (0.084 units at 256/70 deg), which is why the
default resolution is now 512.

## 6. Ambient occlusion

Screen-space AO from the eyeZ buffer: fixed deterministic sample
patterns (8 by default, 12 or 16 opt-in; the extra samples are 22.5
degree offsets with exact double constants, no runtime trig), sample
radius scaled per pixel by 1/z, occlusion counted when a sample is
meaningfully closer than the reference and within a scene-relative
range. Intensity 0..1 (default 0.85) scales darkening; ambient only
(diffuse and specular unaffected).

D212 (expert consult) fixes the reference: each sample is compared
against the depth of the pixel's tangent plane (the view ray through
the sample pixel intersected with the plane through the shaded point,
normal n), not the depth of the center pixel. Flat floors under a
tilted camera no longer darken themselves (a bare floor used to read
AO 0.68 with no occluders at all; now exactly 1.0). Real corner
occlusion is preserved: samples that hit geometry closer than the
tangent plane still count.

## 7. Color pipeline

- Decode material hex: sRGB piecewise (0.04045 / 12.92 / 2.4 power).
- Encode output: the same sRGB piecewise curve via dmath
  (`dPowInv2_4`), quantized to 8 bits.
- Highlights: linear soft-clip above 0.8 (C1-continuous at 0.8,
  monotonic, saturating toward 1.0 but never reaching it, so pure
  white stays distinguishable). Deliberately not ACES: material colors
  must stay judgeable while iterating.
- Supersampling (samples=2): average linear color before gamma.
- Background color bypasses soft-clip (authored color, not light).
- Diagnostic modes output data values without soft-clip (see next
  section) but still sRGB-encoded, so tests decode with srgbToLinear.

## 8. Diagnostics (debug modes, D210)

`asset3d_render debug=<mode>` (and the render option `debug`)
visualizes one subsystem at a time; each answers a specific question
during artifact triage:

| Mode | Shows | Question answered |
| --- | --- | --- |
| albedo | material color, no lighting | is the material itself right? |
| normal | n * 0.5 + 0.5 (sRGB encoded) | is orientation/winding right? |
| depth | 1 - (z-near)/(far-near) grayscale | is geometry/interpolation right? |
| shadow | key shadow factor | is the shadow map right? |
| ao | ambient occlusion factor | is contact darkening right? |
| direct | direct lights only | is the light setup right? |
| ambient | hemi ambient x AO only | is the ambient term right? |
| wireframe | triangle edges bright, interior dark | is topology/triangulation right? |

Wireframe edges come from neighbor gTri differences, so silhouettes
and internal triangulation both show.

## 9. Render report (D210)

Every render returns a structured report (used by tests and available
to agents in tool results):

```
report: {
  camera: { mode: auto|explicit, az, el, dist, fovYDeg, near },
  lights: [{ slot, space, dir, intensity }],
  quality: { ssaa, shading, shadowRes, aoSamples, aoIntensity, debug },
}
```

## 10. Camera strategy (D210)

`strategy.ts` turns scene facts into camera parameters so agents do
not have to guess angles: profiles `iso` (standard studio framing),
`interior` (eye level, fov 55, tight gap), `closeup` (negative gap,
focus named after the largest-bbox-volume part), `auto` (shape
heuristic: flat scenes get higher elevation, tall scenes lower).
The strategy only produces explicit az/el/gap/fovYDeg; the kernel
itself always receives explicit parameters (decisions outside the
kernel, determinism inside). Explicit user az/el wins over profiles.
DSL: `render profile=interior`; tool: `asset3d_render profile=closeup`.

## 11. Probe lifecycle (D209)

Agent iteration no longer dirties the project workspace.
`asset3d_render probe=true` writes PNGs (single or multi-view) to a
hidden `_probes/` directory instead of next to the asset; the engine
keeps only the latest probe set; the Files tree and project zip skip
`_probes/` entirely; saving the final asset via `asset3d_eval` purges
`_probes/` plus stale multi-angle PNGs from old geometry. Probe
renders are approval-free. Non-probe multi-view renders remain
deliberate deliverables.

## 12. Determinism contract

- Allowed: basic arithmetic, comparisons, Math.sqrt (correctly rounded
  by IEEE 754), fixed double constants.
- Forbidden in the kernel: Math.sin/cos/tan/pow/hypot
  (implementation-approximated across engines). All such math goes
  through `dmath.ts`: range-reduced sin/cos, Taylor atan with half
  angle reduction, atan2 quadrant logic, asin via atan, fixed-iteration
  Newton cbrt and fifth root, x^2.4 and x^(1/2.4) via root chains,
  integer powers by square-and-multiply.
- Measured error bounds (dmath.test.ts): trig < 1e-8, inverse trig
  < 1e-6, roots and gamma powers < 1e-12, integer powers < 1e-12.
- Fixed iteration order: parts in declaration order, triangles in
  buffer order, pixels in scan order.
- Node PNG encoding uses our zlib wrapper at a fixed level; Node
  renders are byte-deterministic. Browser export: pixels are
  deterministic but canvas PNG encoding may differ byte-wise across
  browsers.

## 13. Validation

- `render2.test.ts` (D206+D210): fixed scenes (cube, floor plus
  resting box, white vs metal, room with window light) assert
  per-face flatness, grounded contact shadow (scan-based), AO contact
  darkening, world-light invariance, shadowonly ceiling effect,
  byte determinism, no clipped pure white, clay neutrality, SSAA
  validity, in-room camera safety, debugBackfaces audit.
- `render3.test.ts` (D210): analytic perspective ground truth (depth
  vs ray-plane, tolerance 0.05), no-crack scanlines, diagonal
  triangulation byte-invariance, all eight debug modes (validity,
  determinism, key values), GGX (roughness concentration, metal tint,
  determinism), shadowRes 512 and AO 16 differences, render report
  contents, RENDER_VERSION 4.
- `render4.test.ts` (D212, expert consult on the real code): flat
  floor AO exactly 1.0 under a 33 degree camera; bare planes 100%
  lit at 45/60/70 degree light angles at both resolutions (shadow
  acne regression); contact shadow of a touching box still fully
  dark at 512 and 256; alpha < 1 parts skipped (albedo equal to the
  scene without them, no shadow contribution, transparentSkipped
  in the report, determinism).
- `dmath.test.ts` (D210): error bounds against Math references plus
  soft-clip properties (identity, C1 continuity, monotonicity,
  saturation) and sRGB piecewise values.
- `strategy.test.ts` (D210): profile outputs, determinism, focus
  selection, kernel integration through the report.

## 14. Known limitations and deferred work (honest)

- One shadowed light (key). Fill and rim are unshadowed.
- SSAO is screen-space: it cannot see behind occluders and can miss
  thin contacts at low sample counts. (The false floor darkening is
  fixed in v4; what remains is inherent to screen-space.)
- Transparency is not rendered: parts with alpha < 1 are skipped
  entirely (color and shadow) and counted in the report. The GLB
  viewer still shows them as blended. Real refraction/frosted glass
  is out of scope for the CPU kernel. The bake skips them too
  (D215).
- Shadow acne is gone up to 60 degrees and mostly gone at 70+, but
  the slope-scaled bias widens the contact-shadow gap on steep
  slopes (see section 5).
- Soft-clip is a linear rational curve, not a filmic tone map. This
  is deliberate (judgeable colors) but clips differently than the
  viewer's ACES.
- GGX has no environment/IBL term; metals read darker than the
  three.js preview under ambient-only regions.
- SSAA is 2x only and linearly averaged.
- The bake (D214/D215, phase 6) stores diffuse + key shadow +
  ambient + AO + emissive, with NO specular: baked metal loses its
  highlight and reads matte. AO resolution is the 32x32 sample grid
  per region (smoothed by the engine's bilinear filtering). Box
  unwrap leaves seams at 45 degree zone borders on smooth surfaces.
  Baked GLB is rest-pose static (no rig, no pose) and is a separate
  artifact from the editable canonical GLB.
- Keyframe tracks (D219/D223) animate node TRS only (rigid parts,
  rot as Euler XYZ degrees in the DSL, quaternion in glTF; ease
  linear/step/in/out/inout - eased curves export as densified LINEAR
  subkeys, see section 15). The kernel PNG does not evaluate
  animation - ground truth renders stay at rest pose. No skeletal
  skinning or morph targets. Bitmap texture slots
  (map/normal/roughMap/uvScale) stay deferred; PROCEDURAL albedo
  patterns are live (D222, section 15). `blend` (D218) is
  seam-weighted Laplacian smoothing, not a signed-distance smooth
  union - documented as an approximation.
- Camera strategy is minimal: it picks framing parameters, not focal
  targets or per-part camera rigs.
- Rig-mode export renders geometry only (rig helpers are viewer
  overlays, not GLB data).
- The PNG background is a flat color; no alpha channel support yet.
- The three.js preview (ACES + weak IBL after D205) and the kernel
  are in the same visual family but not numerically identical.

## 15. Procedural textures and easing (D221-D223)

### 15.1 Texture slots (D222)

The `tex` statement gives a part a procedural albedo pattern:
`tex checker scale=4 color2=#204080` (one per part). Seven patterns
(checker, stripes, dots, grid, grain, noise, weave), each a pure
function m(u,v) in [0,1] PERIODIC over [0,1) - so the embedded tile
is seamless under sampler REPEAT. Noise is value-noise with lattice
index wrap plus an integer hash (Math.imul; no Math.random): fully
deterministic across engines.

Sampled albedo = lerp(baseColor, color2, m(u*scale, v*scale));
color2 defaults to base*0.72. The three consumers agree by
construction (the core contract of this phase):

- raster kernel: buildShadingMesh carries the canonical part UV per
  output corner (cluster split preserved; weld takes the first UV -
  deterministic, planar UV is a pure function of position); pass 2
  samples at perspective-correct barycentric UV. Clay ignores tex;
  debug=albedo shows the textured albedo.
- stylized bake: unwrapped vertices carry srcUvs (canonical part
  UVs), and each texel samples the pattern there - not the atlas
  UV, so box-mode parts bake correctly too.
- GLB: UV accessor values are written multiplied by scale; the tile
  (128px PNG, one period of m, sRGB-encoded, pixel centers; encoded
  with pnglite, a browser-safe pure-JS fixed-Huffman DEFLATE - glb.ts
  is part of the web client bundle and cannot import the node:zlib
  png.ts; byte output is a pure function of the input, and tiles
  compress well: a checker tile is ~0.7KB) is
  embedded as image/texture with sampler REPEAT 10497 and the
  material switches to white baseColorFactor + baseColorTexture
  (the tile carries the absolute lerp colors, consistent with the
  kernel). addBufferView aligns offsets to 4 for the PNG segments.

Files without `tex` remain byte-identical (verified by generating
the same no-tex scene from two code trees and comparing bytes).
Limits: patterns modulate albedo only (metal/rough/emissive are
untouched, metal F0 stays the base color); bake bakes the pattern
into lit albedo (AO unchanged); one texture per part.

### 15.2 UV modes (D221)

`uv planar` (default, D195) or `uv box` per part: box is soft
triplanar - the dominant axis per vertex from accumulated face
normals (cross product = 2x area), no vertex splitting, so the
canonical mesh stays whole and the 45-degree zones interpolate
softly instead of hard seams (hard seams remain in the bake atlas
unwrap, D214). UVs are computed ONCE in eval (part.uvs) - one
source for GLB TEXCOORD_0, the raster kernel, and the bake.

### 15.3 Eased keyframes (D223)

ease=in (quadratic t^2), out (1-(1-t)^2), inout (cubic smoothstep
3t^2-2t^3) per segment. Export strategy: densify-LINEAR - 8 subkeys
per segment with eased values, first key kept intact, subkey k=8
equals the segment end exactly, so times stay strictly increasing;
rotation densifies in Euler space before the quaternion conversion.
Chosen over CUBICSPLINE because the result is plain LINEAR data
every viewer interpolates identically. linear/step tracks are not
densified (byte-identical files).

## 16. Open questions for expert review


1. **GGX as default?** Blinn-Phong stays the default for continuity
   of the studio look. Should GGX become the default once materials
   start specifying roughness deliberately, or stay opt-in?
2. ~~Shadow map budget.~~ ANSWERED (D212 consult): 512 with 5x5 PCF
   is the default; 256 remains an opt-in for fast iteration.
3. ~~AO quality.~~ PARTIALLY ANSWERED (D212 consult): the plane
   reference removed the false darkening. Whether a horizon-based or
   bilateral-filtered variant is worth it at our scene sizes is
   still open.
4. ~~Baking.~~ ANSWERED (D214/D215): `asset3d_bake` writes a
   deterministic stylized bake (diffuse + key shadow + ambient +
   raycast AO + emissive, no specular) into `<stem>-baked.glb` —
   KHR_materials_unlit with one texture atlas, for unlit/mobile-AR
   consumption. Rest-pose static, separate from the editable GLB,
   with an invalidation hash per the spec. Deferred refinements:
   albedo-only/indirect bake modes, UV island packing denser than
   the box unwrap, and light-map style indirect GI.
5. **Preview parity.** The expert suggests capturing user-facing PNG
   from the same renderer (GL canvas, or headless Chromium with
   SwiftShader) instead of maintaining two engines. The CPU kernel
   stays as the deterministic agent-evaluation image; whether user
   exports should move to GL capture is an open product decision.

## 17. Module map

| File | Role |
| --- | --- |
| `packages/sculpt/src/raster.ts` | pure rasterizer: passes 0-2, color pipeline, report |
| `packages/sculpt/src/uv.ts` | D221: planar/box UV computation (canonical part.uvs) |
| `packages/sculpt/src/textures.ts` | D222: procedural patterns, sampling, tile RGB, resolveTex |
| `packages/sculpt/src/pnglite.ts` | D225: browser-safe PNG encoder (fixed-Huffman DEFLATE, no node:zlib) |
| `packages/sculpt/src/bake.ts` | D214: deterministic stylized bake (raycast AO, box unwrap, texel lighting) |
| `packages/sculpt/src/bake-glb.ts` | D215: baked GLB writer (KHR_materials_unlit + atlas texture) |
| glb.ts (writeGlb 5th param) | D219: glTF animations (channels/samplers, Euler-to-quaternion) |
| `packages/sculpt/src/dmath.ts` | deterministic math (trig, roots, gamma powers) |
| `packages/sculpt/src/strategy.ts` | camera profiles from scene facts (D210) |
| `packages/sculpt/src/render.ts` | Node wrapper: raster + PNG encode + report |
| `packages/sculpt/src/lights.ts` | `light` directive resolution, studio defaults |
| `packages/sculpt/src/eval.ts` | CSG + pose application, produces `renderParts` |
| `packages/sculpt/src/model.ts` | `RenderOpts` (camera, lights, quality, debug, profile), color decode |
| `packages/sculpt/src/png.ts` | PNG encode/decode (Node zlib) |
| `packages/sculpt/src/facts.ts` | scene facts incl. renderVersion |
| `apps/web/src/lib/sculpt/bridge.ts` | browser entry: kernel load, `renderViewPng` |
| `apps/web/src/lib/sculpt/viewer.ts` | three.js preview (approximate look, ACES + weak IBL) |

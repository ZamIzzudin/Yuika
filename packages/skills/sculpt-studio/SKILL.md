---
name: sculpt-studio
description: "Build 3D assets with the in-process Sculpt Studio kernel: write .sculpt DSL, evaluate to .glb + .png render + geometry facts. Stylized static assets for web, game and video projects (robots, mascots, props, product mockups). Y-up meters, bottom-anchored primitives, deterministic zero-GPU rendering."
version: 1.7.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-designer]
    tags: [3d, asset, glb, sculpt, prop, robot, maskot, mascot, figur, mockup, patung, render]
    when_to_use: "building any 3D asset, robot, mascot, figurine, prop, or product mockup with the sculpt DSL"
---

# Sculpt Studio (yui-sculpt v1)

Write a `.sculpt` file with `asset3d_eval`. It evaluates in-process
(deterministic, no GPU, no external engine) and produces three files:

- `assets/name.glb`: glTF 2.0 (Y-up, meters, PBR factors) ready for
  three.js / react-three-fiber / any game engine. Hand it to the coder.
- `assets/name.png`: studio render (3-point light, smooth shading) for
  previews and artifact cards.
- `assets/name.sculpt`: the source. Edit and re-evaluate to iterate.

The response returns geometry facts (volume, bbox, triangle count) and
warnings. Fix every warning before calling the asset done.

## Workspace hygiene (D198, updated D209)

Every save writes three files at once, so iterating by saving pollutes
the workspace fast. Two probe tools keep the workspace clean, and the
engine cleans up automatically:

- Geometry iteration: `asset3d_eval` `probe: true` - validates and
  evaluates the source and returns the same facts and warnings WITHOUT
  writing anything.
- Camera and angle review: `asset3d_render` `probe: true` (D209) -
  renders to a hidden `_probes/` directory. Probe renders never appear
  in the Files tree and the engine keeps only the latest probe set
  (keep-last), so repeated view checks cannot pile up.
- Saving the final asset (`asset3d_eval` with a path) automatically
  purges `_probes/` and deletes stale multi-angle PNGs rendered from
  the old geometry. You do not need to clean probes yourself.

Save IN STAGES at ONE stable path (e.g.
`assets/robot.sculpt`) - this is the progressive delivery rule. Every
save rewrites the three files in place and the Sculpt tab re-renders
automatically, so the user watches the asset grow stage by stage
instead of waiting for one silent final drop. Never create versioned
copies (`robot-v2.sculpt`, `probe-*.png`). If stale files from
earlier work exist, remove them with `delete_file` (old text content
is snapshotted to revisions, so it stays recoverable from the Files
tab). Multi-angle PNGs next to the asset (`robot-front.png`, ...) are
deliberate deliverables: render them without `probe` only when the
asset is final and the angles are part of the deliverable.

## When to use this

Stylized STATIC 3D assets: props, robots, mascots, product mockups,
environment set pieces, diagram-adjacent visuals. NOT for: editable
app designs (design canvas), 2D visuals (diagram maker), photoreal PBR
scenes, rigged/skeletal characters (transform-level parts and pivots
exist as the foundation; full rigging is future work).

## Core conventions (memorize these)

- **Y-up, meters.** A stylized prop is 0.2-3 m tall. A robot is ~1-2 m.
- **Bottom-anchored primitives.** `box(1, 0.5, 1)` stands on the floor:
  its bbox is y 0..0.5, centered on x/z. Stack with `.on(part, top)`.
- **Parts are the unit of material and hierarchy.** One color per part
  (`mat` line); different colors mean different parts. `parent` builds
  the node tree (foundation for future animation).
- **Evaluate top to bottom.** A part can only reference parts defined
  above it.

## Complexity triage (D213)

Classify the request before writing parts, and never raise the
tier for theoretical aesthetics if the prompt did not ask for it:

- Tier 1 hard static (shelf, book, crate, frame, table leg): write
  the parts directly, 1-2 lines each, zero planning. box/cyl plus a
  thin bevel only where the camera will actually see the edge.
- Tier 2 parametric soft (cushion, mattress, pot, lamp shade, mug,
  curtain): one line of plan. Pick the single parametric form
  (revolve for rotationally symmetric shapes, box plus bevel for
  cushions) and its material, then execute. Never stack dozens of
  spheres or cylinders to fake a curve.
- Tier 3 organic hero (mascot, creature, hero prop): plan the
  anatomy in 3-4 lines: mass silhouette first, then feature
  placement, then cuts. One refinement pass after overlap and
  contact validation, then stop.

For Tier 2 and 3 the build order follows 3d-geometry-planning; the
triage only decides how much planning happens. Budget guard: at
most one repair loop per asset. If facts report
floating or intersecting parts, fix placement once, re-evaluate,
and finish.

## Grammar

```
scene "Robot Buddy"

part body = cyl(r=0.35, h=1.2, seg=48)
  + torus(R=0.36, r=0.06, seg=48).move(0, 0.55, 0)
  - box(0.14, 0.14, 0.8).move(0, 0.62, 0.30)
  mat color=#cfd4da metal=0.7 rough=0.3
  pivot 0 0.6 0
  parent none

part head = sphere(r=0.3, seg=32).on(body, top, gap=0.02)
  - box(0.16, 0.1, 0.34).move(0, 0.42, 0.22)
  mat color=#e8eaee rough=0.4
  parent body

render w=960 h=720 bg=#f4f6f8 az=35 el=18
```

Lines starting with `+` `-` `*` continue the part's boolean expression
(`+` add, `-` cut, `*` intersect, evaluated left to right). `#` starts
a comment. Indentation is free.

**Primitives** (all bottom-anchored):

| form | notes |
|---|---|
| `box(w, h, d)` | centered on x/z, y 0..h |
| `cyl(r, h, r2, seg)` | r2 = optional top radius (taper) |
| `sphere(r, seg)` | y 0..2r |
| `torus(R, r, seg, tseg)` | ring lying flat around y; r < R |
| `revolve(pts, deg, seg)` | profile `[[x, y], ...]`, x >= 0, revolved around y |
| `extrude(pts, h, twist)` | footprint `[[x, z], ...]`, swept up h |
| `roundedBox(w, h, d, r, seg)` | D216: box with rounded edges/corners (hull of corner spheres); r=0 is a plain box; pillows, mattresses, furniture bodies |
| `lathe(pts, deg, seg)` | D216: alias of `revolve` (familiar name); pots, lamp shades, glasses |
| `tube(pts, r, seg, cap)` | D216: round tube along a 2D path `[[x, y], ...]` in the XY plane (orient with `.rot()`); sphere joints close the bends (cap=round default, cap=flat) - curtains, cables, folds |
| `sheet(w, d, t, nx=, nz=, amp=, freq=, seed=)` | D216: thin subdivided grid with a deterministic wave field (procedural cloth default, not a physics solver); amp=0 is flat; with amp>0 place it with `.move()` (may dip below y=0) |

**Postfix ops** (chain with `.`, applied in order):

| op | form |
|---|---|
| move | `.move(x, y, z)` or `.move(y=0.5)` |
| rot | `.rot(x=, y=, z=)` degrees, x then y then z |
| scale | `.scale(s)` uniform or `.scale(x=1, y=2, z=1)` |
| mirror | `.mirror(x=1)` exactly one axis, plane through origin |
| place | `.on(part, top, gap=0, dx=0, dz=0)` faces: top/bottom/left/right/front/back; centers over the target part |
| repeat | `.repeat(n=6, r=0.5, a0=0)` radial around y, or `.repeat(n=3, dy=0.2)` linear |

**Part attributes**: `mat color=#rrggbb metal=0..1 rough=0..1
emissive=#rrggbb alpha=0..1 name="steel"`, `pivot x y z` (rotation
origin, future animation), `parent otherPart`. The `bevel` statement
(D197) rounds silhouette edges: `bevel 0.02` (one per part, applied
after booleans; chamfers axis-aligned box/cyl edges; one width for
all edges). The `blend` statement (D218) melts boolean seams like
clay: `blend 0.05` after booleans (one per part; needs 2+ terms;
seam-weighted smoothing, honest approximation of smin - see Honest
limits). The `uv` statement (D221) picks the texture projection:
`uv planar` (default) or `uv box` (soft triplanar - each vertex takes
the projection of its dominant face normal, no vertex splitting).
The `tex` statement (D222) adds a procedural texture pattern:
`tex checker scale=4 color2=#204080` (one per part; scale = tile
repeats across the UV span, 0.25..64, default 4; color2 defaults to
a darkened base color). Patterns: checker, stripes, dots, grid,
grain, noise, weave - all deterministic, tile-seamless. The pattern
modulates albedo between the mat color and color2, consistently in
the PNG kernel, the stylized bake, and the GLB (embedded 128px tile
with sampler REPEAT; baseColorFactor becomes white).

**Material presets** (D217): start from a readable material instead
of hand-tuned numbers - `mat fabric color=#8a7c6a` (bareword first)
or `mat preset=wood`. Explicit values always win over the preset:
fabric (rough 0.92), concrete (0.85), wood (0.7), metal (metal=1,
rough=0.35), glass (alpha=0.35, rough=0.1 - skipped by the PNG
kernel like all alpha<1), matte_plastic (0.8).

**Keyframe tracks** (D219): after the parts, animate a part with
absolute keys - `anim spin part=lamp prop=rot` header plus indented
`key 0.0 (0, 0, 0)` / `key 2.0 (0, 360, 0)` lines (rot = Euler XYZ
degrees; pos/scale = meters/factors; ease per track = linear
(default), step, in, out, or inout - eased curves are exported as
densified LINEAR subkeys, 8 per segment). Exported as glTF
animations; the web viewer autoplays them looping.
Exported as glTF animations; the web viewer autoplays them looping.
The PNG render stays at rest pose (documented limit).

**Lighting** (D182): override the studio defaults with `light` lines,
 one per slot, before or between parts:

```
light key az=70 el=35 int=2.5 color=#ffd9a0
light fill int=0.2
light rim az=215 el=60 color=#aabbee
light ambient color=#1a1f2e int=1
```

| slot | default (camera-relative) | override |
|---|---|---|
| `key` | az+40/el+32, warm white, int 1.05 | any subset of az, el, int, color |
| `fill` | az-60/el+6, cool dim, int 0.4 | same |
| `rim` | az+180/el+55, blue-white, int 0.55 | same |
| `ambient` | hemisphere sky/ground | REPLACES ambient: top = color x int, bottom = color x int x 0.7 |

az/el are absolute degrees (0 az = from +Z); int 0..8; omit a field to
keep its default. The renderer resolves lights against the ACTIVE camera
(re-renders at new angles relight accordingly). Without `light` lines the
render is byte-identical to the classic studio look.

**Reusing parts**: reference an earlier part as a term:
`part hand_r = hand_l.mirror(x=1)`.

**Render options**: `render w= h= bg= az= el= gap= profile=` (profile:
auto / iso / closeup / interior, D210 camera strategy from scene facts;
explicit az/el wins over profiles). Iterate camera angles with
`asset3d_render` (no geometry change).

**Render upgrades (D210)**: `asset3d_render` also takes `shading=ggx`
(microfacet specular, roughness-aware; blinn-phong stays default),
`shadowRes=256` (faster; default is 512, D212), `aoSamples=8|12|16`, and
`debug=<mode>` diagnostics (albedo / normal / depth / shadow / ao /
direct / ambient / wireframe) that visualize one subsystem at a time.
Use debug modes to answer which subsystem causes an artifact before
changing anything: albedo for the material, normal for orientation,
shadow/ao for contact darkening, wireframe for topology. Every render
returns a structured report (camera, lights, quality) for auditing.

**Bake (D215, phase 6)**: `asset3d_bake path=<file.sculpt>` writes a
second, derived artifact `<stem>-baked.glb` next to the canonical GLB:
a KHR_materials_unlit glTF with the studio lighting baked into a texture
atlas (diffuse + key shadow + ambient + raycast AO + emissive, NO
specular). Use it when the asset must look right in engines without a
lighting pipeline (mobile AR, simple embeds). Options: `resolution`
(atlas side, default 512), `aoRays=8|16|24|32`, `padding`, `camAz`/
`camEl` (the canonical view that camera-space lights lock to). The bake
is deterministic: same source and options produce byte-identical files,
and the response carries an invalidation hash (geometry, materials,
lights, resolution, padding, rays) - if you change the model, bake
again. Honest limits: transparent parts (alpha < 1) are skipped, baked
metal reads matte-dark without its specular, the baked GLB is rest-pose
static (no rig, no pose), and it never replaces the editable
`.sculpt`/`.glb` pair - it is a render output, like the PNG.

## Craft guidance

- Start from the ground up: base part first, stack with `.on(top)`.
- Keep segments modest (32-64) while composing; raise only for final
  hero assets. 10k+ triangles total is heavy for web.
- Cuts are your detail tool: mouth slots, panel lines, vents.
- Check the facts in the response: volume and bbox catch scale errors
  (meters!), symmetry catches bad mirrors.
- Watertight is guaranteed by the kernel unless a warning says
  otherwise. Never ship an asset with warnings.
- Reserved statements that do NOT exist yet (planned, they error):
  `bone`, `skin`. Do not hallucinate them. Live statements now include
  `anim`/`key` (D219), `uv planar|box` (D221), and `tex` (D222) -
  see Part attributes above. The studio lighting is automatic and
  `light` lines tune it.

## Anatomy and contact rules (D213)

- One anatomy is one working volume: build the mass from a single
  base primitive plus booleans and a bevel. A pile of intersecting
  spheres and cylinders (primitive soup) shows seam artifacts and
  reads as plastic toy parts.
- Contact is explicit: stack with `.on(part, top)`. Surfaces that
  must sit flush keep an epsilon gap of 0.002 m to avoid z-fighting
  (carpets, glass panes and picture panels are never at distance 0
  from their backing).
- Cuts are the detail tool (mouth slots, panel lines, vents); bevel
  softens focus edges: 0.008-0.025 m for furniture and hard props,
  0.03-0.08 m for cushions and mattresses.
- Organic features (eyes, buttons, snouts) are projected onto the
  parent surface, not eyeballed: feature center = parent center plus
  surface normal times (parent radius minus 0.15-0.30 of the feature
  radius). Read the parent's facts (bbox, radius) and compute the
  coordinates.
- Real-world scale keeps props believable: desk 0.70-0.75 m, chair
  seat 0.42-0.46 m, door 2.0 m, mug 0.09-0.12 m, room wall thickness
  0.08-0.15 m, robot or mascot 1-2 m.

## Material recipes (D213)

Contrast between material families is what makes a scene read:

| family | metal | rough | notes |
| --- | --- | --- | --- |
| fabric, rubber, matte clay | 0 | 0.85-0.98 | no plastic shine |
| wood, varnished | 0 | 0.45-0.65 | shape carries the grain |
| concrete, plaster | 0 | 0.80-0.95 | |
| matte plastic, ceramic | 0 | 0.30-0.55 | |
| steel, brass | 0.85-1.0 | 0.15-0.40 | specular highlight carries form |
| glass, water | 0 | 0.02-0.10 | alpha 0.2-0.35 |

alpha is for genuinely transparent parts only (glass, water). The
PNG render skips alpha parts (D212; they are not shadow casters
either); the GLB viewer still shows them blended. Never let alpha
leak to solid children.

## Self-check before calling it done (D213)

- [ ] soft forms are one volume, not stacked balls
- [ ] flush surfaces use the 0.002 m epsilon; no z-fighting
- [ ] facts placement reports no floating or intersecting parts
- [ ] material families contrast (fabric rough >= 0.85, metal >= 0.85)
- [ ] alpha only on transparent parts; facts carry zero warnings

## Staged build (progressive delivery, D230)

Work like a sculptor, not a batch renderer. The default pipeline for
any asset above Tier 1:

1. **Blockout** - base masses and proportions only (a few primitives).
   Save immediately. Send a one-line status naming the stage.
2. **Structure** - contact stacking, pivots, parents, silhouette
   refinement. Save again at the same path.
3. **Components** - arms, panels, features, greebles. Save again after
each meaningful cluster (do not go silent for ten parts).
4. **Materials** - one `mat` pass over all parts. Save again.
5. **QC + final** - read the facts and warnings, fix once, re-save,
   then (only now) render multi-angle PNGs without `probe` if the
   angles are part of the deliverable.

Between every save send a short status line, e.g.
`Stage 2/4: structure, contact checked`. Probes
(`asset3d_eval` `probe: true`, `asset3d_render` `probe: true`)
are for quick grammar and angle checks BETWEEN stages, not a
replacement for saving: a probe writes nothing, so a user watching
the Sculpt tab sees no progress while you only probe. Budget guard:
still at most one repair loop per asset; staged saving does not
mean unlimited iterations.

## Where users see the result (D174)

Assets land in the project Files tree. The web UI shows a Sculpt tab
(appears as soon as a .sculpt file exists): a three.js viewer that
re-evaluates the SAME kernel in the browser (live preview = export),
plus a facts panel and the read-only source. Clicking a .sculpt or
.glb file in Files opens that tab. Iterate through chat - the tab is
a viewer, not an editor. Re-saving the same path mid-turn reloads
the viewer (D230), so the user can watch every stage land.
## Pose & variants (D200)

The `pose` statement sets a static joint angle in degrees:

```
joint neck parent=body child=head axis=y min=-30 max=40 x=0 y=1.2 z=0
pose neck=35
```

Multiple pairs go on one line (`pose neck=35 armL=-20`). A later
statement overrides an earlier one (last wins). Values outside the
joint limits are clamped and reported as an honest warning; limits
[0, 0] mean unrestricted.

SPACE-SAVING VARIANTS: geometry never changes. The GLB mesh buffers
stay unposed and byte-identical across variants; the pose lives in the
joint node matrix, and the PNG render shows the posed copy. To create
a variant of an approved reference, COPY the .sculpt source and edit
the pose line only - do not rebuild geometry, do not re-run repair
loops, keep quality gate and facts inherited from the base.

The web Sculpt tab shows a live pose slider per joint (preview only).
To persist a pose, write the pose line into the source via edit of
the copied file.

Honest limits: pose rotates joints only (rig data, no skinning). An
expression variant needs separate parts (brows, mouth) moved/scaled;
mesh deformation and blend shapes are NOT supported - do not claim
them.
## Inspect modes and view sharing (D201)

The web viewer has three inspect modes (user-controlled,
read-only):

- MODEL: the normal shaded mesh.
- RIG: ghost mesh plus joint helpers (pivot dot, axis tripod,
  rotation ring, pose marker at the current angle, hierarchy
  lines). Rig view never modifies the asset.
- UV: a 2D chart of TEXCOORD_0 per part (texture space 0..1,
  palette per part). If the scene has no UV data, the chart
  says so honestly.

EXPORT VIEWS: the web export is a REAL render by the kernel
software rasterizer at the user's chosen camera pose (orbit or
drone) with lighting recomputed - not a WebGL screenshot. Pixels
are deterministic from the rasterizer, but the canonical eval PNG
remains asset3d_eval. UV mode exports the 2D UV chart canvas.
There is no view-to-chat attach feature (removed in D205); users
download the PNG themselves or attach part sources instead.

CAMERA: the web viewer has two camera modes - the default orbit and
a free-fly drone camera (W/A/S/D, Q/E, drag to look, wheel to
dolly, Shift to boost, Esc to exit). The user controls this; you
cannot. Any exported view PNG reflects the user's
chosen angle (orbit or drone).

TIMING: asset3d_eval reports sections (parse/eval/glb/png/total,
milliseconds wall-clock) and asset3d_render reports renderMs.
Refine loops report durationMs per iteration. Use these numbers
to diagnose slow scenes; do not fabricate timing.
## Honest limits (v1)

- Keyframe tracks (D219) are rigid node animation only (rot/pos/scale
  on whole parts); no skeletal skinning or morph targets. The PNG
  kernel renders the rest pose - animation lives in the GLB and the
  web viewer.
- No texture images yet; materials are PBR factors (flat color plus
  metal/rough). Planar UVs are generated automatically (D195) and
  inspectable in the web viewer; texture maps are future work.
  Stylized low-poly look is the sweet spot.
- Bevels are chamfers on axis-aligned box/cyl terms only (D197, one
  per part, after booleans). `roundedBox` (D216) covers round
  furniture bodies. `blend` (D218) is seam smoothing, not a true
  signed-distance smooth union: it melts vertices near boolean seams
  (clay-like, topology unchanged) and extreme radii just shrink
  detail. For hero organic silhouettes, still prefer masses that
  already read well.
- Lighting is authorable via `light` lines (key/fill/rim/ambient;
  D206 adds `space=world` to lock a direction in world space for
  window/sun light) but NOT exported into the .glb scene graph
  (no glTF lights yet); the interactive viewer approximates them,
  the PNG render is ground truth.
- Render kernel v4 (D210 + D212): perspective-correct interpolation,
  top-left fill, optional GGX, diagnostic modes, slope-scaled shadow
  bias, plane-reference SSAO, alpha parts skipped, shadowRes default
  512. renderVersion in facts bumps whenever the reference image
  changes (currently 4).
- D206 agent outputs: asset3d_render accepts `clay: true` (neutral
  gray, judge form without color) and `views: "front,top"` (one
  PNG per angle); facts carry a `placement` report (floating /
  intersecting / outside parent) from approximate bbox heuristics
  plus `renderVersion`.
- D206: `mat shadowonly` marks a part that only casts shadow (for
  example an invisible ceiling for window light); it renders with
  alpha 0 in GLB and is skipped in the color pass.

## Handoff

After a clean eval, attach the `.png` for the user
(`attach_artifact`) and point the coder to the `.glb` path. Keep the
`.sculpt` file as the single source of truth; never edit the `.glb`.

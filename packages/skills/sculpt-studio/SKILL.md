---
name: sculpt-studio
description: "Build 3D assets with the in-process Sculpt Studio kernel: write .sculpt DSL, evaluate to .glb + .png render + geometry facts. Stylized static assets for web, game and video projects (robots, mascots, props, product mockups). Y-up meters, bottom-anchored primitives, deterministic zero-GPU rendering."
version: 1.2.0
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

Save exactly once per asset at ONE stable path (e.g.
`assets/robot.sculpt`) when the result is good: re-evaluating the
same path overwrites the three files in place. Never create versioned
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
origin, future animation), `parent otherPart`.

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

## Craft guidance

- Start from the ground up: base part first, stack with `.on(top)`.
- Keep segments modest (32-64) while composing; raise only for final
  hero assets. 10k+ triangles total is heavy for web.
- Cuts are your detail tool: mouth slots, panel lines, vents.
- Check the facts in the response: volume and bbox catch scale errors
  (meters!), symmetry catches bad mirrors.
- Watertight is guaranteed by the kernel unless a warning says
  otherwise. Never ship an asset with warnings.
- Reserved words that do NOT exist yet (planned, they error):
  `anim`, `tex`, `uv`, `bone`, `skin`. Do not hallucinate
  them; the studio lighting is automatic and `light` lines tune it.

## Where users see the result (D174)

Assets land in the project Files tree. The web UI shows a Sculpt tab
(appears as soon as a .sculpt file exists): a three.js viewer that
re-evaluates the SAME kernel in the browser (live preview = export),
plus a facts panel and the read-only source. Clicking a .sculpt or
.glb file in Files opens that tab. Iterate through chat - the tab is
a viewer, not an editor.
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

- No rigging/skeletal animation yet (pivots + hierarchy are the
  foundation; keyframes are future work).
- No textures; materials are PBR factors (flat color + metal/rough).
  Stylized low-poly look is the sweet spot.
- No fillets/bevels; approximate with cuts and stacked primitives.
- Lighting is authorable via `light` lines (key/fill/rim/ambient;
  D206 adds `space=world` to lock a direction in world space for
  window/sun light) but NOT exported into the .glb scene graph
  (no glTF lights yet); the interactive viewer approximates them,
  the PNG render is ground truth.
- Render kernel v2 (D206): crease-angle normals, key-light shadow
  (PCF), screen-space ambient occlusion, optional 2x supersampling
  (samples=2), linear workflow with soft-clip highlights,
  deterministic sRGB output, near-plane clipping. renderVersion in
  facts bumps whenever the reference image changes.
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

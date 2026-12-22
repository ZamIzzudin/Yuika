---
name: 3d-advanced-modeling
description: "Raise construction quality for complex assets using only supported Sculpt kernel operations: primitive composition, planned booleans, revolve and extrude profiles, repeated and mirrored assemblies, layered panel construction, mechanical detail at real scale, proportion discipline, and geometry simplification, with explicit unsupported-operation alternatives."
version: 1.0.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-angelo]
    tags: [3d, sculpt, craft, booleans, quality, revolve, extrude, panel, panels, bevel, lapisan, kompleksitas]
    when_to_use: "advanced 3D composition: layered panels, boolean planning, revolve and extrude profiles, repeat and mirror patterns, complexity budget"
---

# 3D Advanced Modeling

The kernel is small on purpose. Quality comes from composition
discipline, not from exotic features. These techniques raise the
ceiling of what box, cyl, sphere, torus, revolve, extrude, booleans,
and transforms can express.

## 1. Primitive composition

Most complex volumes are 2-4 primitives composed with intent: a
cylinder torso plus a sphere chest, a box chassis plus a wedge
extrude. Plan each composition as one part with a union chain; keep
the chain readable (one term per line). When a composition needs a
sharp transition, subtract (boolean -) a wedge instead of adding more
primitives.

## 2. Boolean planning

Union (+) fuses overlapping volumes into one solid; subtract (-)
carves sockets, slots, and chamfer-like cuts; intersect (*) clips a
shape to a region. Booleans are exact and deterministic: order
matters, left to right. Two rules: subtract AFTER fusing the shapes
you want to keep, and never subtract a volume equal to the target
(zero-thickness results). Degenerate or near-tangent booleans can
produce slivers; if evaluation reports artifacts, widen the cut or
move it off the tangent plane.

## 3. Revolve and extrude profiles

revolve turns a 2D profile (x >= 0, around the Y axis) into a lathe
solid: vases, domes, cups, hubcaps, lamp shades. Draft the profile as
[x, y] points, bottom to top, on paper first; a smooth silhouette
needs 6-12 points. extrude lifts a 2D footprint (x, z) to a prism:
wedges, panels, L-profiles, chamfered plates. Both are cheaper and
cleaner than stacked boolean approximations when the shape has a
natural profile.

## 4. Repeated geometry

One element plus .repeat beats hand-copied parts: radial (n, r, a0)
for spokes, fins, crowns; linear (n, dx, dy, dz) for railings, vents,
teeth. Repeated detail is also one refinement target: fix the master,
all copies follow. Keep n modest (256 cap, but visual saturation
often happens before 24).

## 5. Mirrored assemblies

Build one side, mirror for the other: `part arm_r =
arm_l.mirror(x=1)`, then correct with .move when the pair is off the
axis. Symmetry reads as intentional design; asymmetry by accident
reads as a mistake. Check mirrored parts against the reference: real
objects often have asymmetric greebles (antenna one side only).

## 6. Layered panel construction

Surface detail without textures: stack thin boxes and extrudes as
panels over a base volume (raised plates, vents, hatches). Keep panel
thickness at real-world scale (2-5 mm on a 0.4 m object reads right;
50 mm reads like toy blocks). Layered approximation is the official
answer to composite shapes the kernel cannot express directly.

## 7. Mechanical details

Real mechanical objects: bolt heads as small hexagonal cylinders
(6-segment cyl), cable runs as low-segment cylinders with .rot,
grip texture as linear repeated thin boxes, chamfers as subtracted
wedges. Place detail where the camera and reference actually show it;
uniform detail everywhere wastes budget.

## 8. Proportion discipline

Before adding detail, verify proportions against the plan or
reference: overall height/width/depth ratio, part relative sizes,
silhouette from the primary view. Detail amplifies proportions: it
makes good proportions look intentional and wrong proportions look
broken. Never detail your way out of a proportion problem; fix the
masses first.

## 9. Geometry simplification

Simplify when: evaluation slows, the source is hard to read, or parts
are smaller than a pixel at render distance. Merge decorative parts
into their carrier, replace hand-copies with .repeat, drop detail
invisible from planned render views. Simplification is a quality
skill, not a compromise.

## 10. Unsupported operations and safe alternatives

- bevel / chamfer: a part-block statement `bevel 0.05` (placed after
  the part's booleans, like mat) chamfers all twelve edges of an
  axis-aligned box at 45 degrees, or both rims of a round cylinder,
  with deterministic boolean wedges. Scope is honest and narrow: it
  applies only to a single box or cylinder term (move, scale, mirror,
  on keep it bevelable; rot and boolean composites do not) and the
  width must stay under half the smallest dimension. Anything else
  emits a warning and leaves the part unbeveled - read the warnings.
  Full round fillets remain unsupported: approximate them by stacking
  progressively smaller panels or subtracting wedge cuts.
- smooth shading / subdivision: more segments on cyl and sphere (up to
  256); revolve with more profile points.
- textures / UVs: every exported GLB now carries TEXCOORD_0 planar
  UVs (one projection per part along its dominant bounding-box axis,
  deterministic; facts report uv: planar), so external tools can paint
  the asset without unwrapping. The kernel itself still has NO bitmap
  textures: material stays flat PBR factors, and the tex/uv keywords
  stay reserved. For visible surface detail, layer panel geometry or
  hand off to a three.js scene outside the kernel.
- soft bodies / cloth: approximate silhouettes with revolve and
  extrude; do not fake it with booleans.
- animation / rigging: joint statements (D196) declare a rig as
  DATA: joint neck parent=body child=head axis=y min=-30 max=40
  x=0.5 y=1 z=0.5 exports a named node with pivot, axis, and limits
  metadata in the GLB (a consumer engine builds the actual rig).
  The kernel does NOT deform meshes: skinning keywords (anim, bone,
  skin) stay reserved. Say it honestly: joint structure export only.

Never invent syntax for these. If an operation is essential to the
result, report the gap honestly and pick the closest supported
approximation.

---
name: 3d-geometry-planning
description: "Plan part-based construction with the Sculpt DSL before writing source: read the modeling plan, prioritize critical parts, choose supported primitives and operations, define dimensions and transforms, place parts with .on() stacking, define pivots and parents, and estimate complexity with a deterministic build order."
version: 1.0.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-angelo]
    tags: [3d, sculpt, dsl, planning, construction, build-plan, susunan, urutan, rencana-bangun]
    when_to_use: "writing a 3D build plan: part order, primitives, pivots, parents, budget before composing the source"
---

# 3D Geometry Planning

Turn a modeling plan (or a mental model of the part structure) into a
concrete build order for `.sculpt` source. Planning here is cheap;
rework after a tangled source file is not.

## 1. Read the plan first

If a validated modeling plan exists (reference pipeline), read it:
part list with importance, geometry strategies, planned primitives
with bounds, materials, and refinement priorities. If you are planning
without a manifest, write the equivalent structure in your head or in
notes: parts, parents, priorities, materials. Never skip straight to
primitives without deciding part structure.

## 2. Prioritize critical parts

Build order: primary mass first, secondary forms next, detail last.
Critical parts (torso, chassis, main body) lock proportions for
everything else; build them first and validate them early. Micro
detail (greebles, bolts, trim) is added only after primary forms pass
evaluation, because detail on wrong proportions is wasted work.

## 3. Choose supported primitives and operations

Kernel vocabulary, complete list: primitives box, cyl, sphere, torus,
revolve, extrude; ops .move, .rot, .scale, .mirror, .on, .repeat;
boolean + (union), - (subtract), * (intersect); directives mat, pivot,
parent, light, render. Anything else (anim, tex, uv, bone, skin,
bevel, smooth, subdivide) does not exist in the kernel. Plan with what
exists; approximate the rest with layered construction.

## 4. Dimensions and units

Units are meters, Y-up, primitives bottom-anchored (a box sits on the
floor at its min-y). Decide the model height early (from the plan's
scale policy: measured, approximate, or normalized 1 m when unknown).
Derive other sizes from ratios, not from pixel guesses. State the
height assumption in a source comment so refinement does not drift.

## 5. Transforms and placement

Stack with .on(part, top|bottom|left|right|front|back, gap, dx, dz)
for natural assembly: it aligns faces without manual coordinates.
Use .move for absolute placement from planned bounds. .rot for wheel
axes and tilted parts (degrees). Prefer stacking over raw moves for
parented assemblies; prefer moves when mirroring planned bounds.

## 6. Symmetry and repetition

Mirror pairs: build the master (left), then `part right =
left.mirror(x=1)` and correct position with .move if the pair is not
centered on the axis. Radial repetition: .repeat(n, r, a0) for spokes
and crowns. Linear repetition: .repeat(n, dx, dy, dz) for rows and
columns. Repeated detail built once is cheaper to refine than detail
copied by hand.

## 7. Hierarchy: pivot and parent

Use `parent` to group parts that move or transform together (head on
torso, tool on arm). Parents must form a tree: no cycles, a part
cannot parent itself, and a part must exist before being referenced in
an expression. `pivot x y z` marks rotation centers for future
articulation; place pivots at anatomical joints (neck base, shoulder).

## 8. Materials

One mat line per part, after its expression: color=#rrggbb,
metal=0..1, rough=0..1 (strictly positive), alpha, name. Metal is a
factor, not a look: metal=1 with a dark color reads as dark metal.
Materials are flat PBR factors without textures; if the reference
needs texture detail, plan layered geometry instead.

## 9. Complexity budget

Estimate before writing: parts x primitives x repetition. If you
expect more than roughly 40 parts or heavy repetition, simplify the
plan first (merge decorative parts, defer micro detail, use repeat
instead of copies). Excessive part count slows evaluation and makes
refinement diffs noisy.

## 10. Build order output

Write the build order as comments at the top of the source, then emit
parts in that order. Determinism matters: the same plan should
produce the same source, so the next agent can diff refinements
instead of re-deriving them. The reference-to-source builder does
exactly this mechanically; when you hand-write, follow the same
discipline.

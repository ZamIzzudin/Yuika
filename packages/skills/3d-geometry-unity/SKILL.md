---
name: 3d-geometry-unity
description: "Plan unified vs separate geometry before writing .sculpt source: classify junctions (organic continuity, mechanical seams, embedded protrusions, thin membranes), group semantic parts into intended mesh groups, pick merge strategies the Sculpt kernel actually supports, and budget polygon density by silhouette contribution instead of adding detail everywhere."
version: 1.0.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-angelo]
    tags: [3d, topology, planning, anatomy, mesh-grouping, merge, union, separate, gabung, pisah, mesh]
    when_to_use: "deciding when to merge parts into one mesh vs keep them separate before building"
---

# 3D Geometry Unity

You can name many semantic parts of a subject. That does NOT mean the final
asset must contain that many meshes. Before writing any `.sculpt` line,
decide which regions form one continuous surface, which stay separate
objects, and which are only logically separate while sharing a surface.
This skill is the planning discipline behind that decision.

## 1. Semantic decomposition vs mesh decomposition

Three layers, kept separate in your plan:

- Layer A, semantic parts: torso, neck, skull, jaw, wing. For reasoning,
  selection, reporting, refinement targets.
- Layer B, construction volumes: blockout masses (ribcage, abdominal mass)
  that may overlap while forming one body region.
- Layer C, mesh groups: what is exported as one connected unit. Never
  derive Layer C by copying Layer A. A neck and torso can be two named
  semantic parts built into one continuous final surface.

Never equate "many named parts" with "many final meshes". Never equate
"one object" with "one connected component" (separate eyes, teeth, claws
are legitimate multiple components).

## 2. Organic anatomy and continuous body masses

Torso-to-neck, shoulder-to-upper-arm, thigh-to-hip are continuous anatomy.
When anatomical continuity AND surface continuity are both high, plan the
regions as one unified mass (`UNIFIED_CONTINUOUS`). Multiple blockout
volumes that form one tissue mass are `UNIFIED_REMESH_CANDIDATE`.

## 3. Mechanical assembly boundaries

A visible joint, seam, hinge, socket, or material boundary is a real
construction boundary: `ATTACHED_SEPARATE` (intentional contact) or
`INTERSECTING_SEPARATE` (deliberate overlap, layered armor, machine
assemblies). Do not fuse what the real object assembles.

## 4. Attached, embedded, and intersecting geometry

- Horns, teeth, claws: hard protrusions from a softer body. Keep them
  separate when that improves construction and refinement, with the base
  embedded or fused convincingly (`EMBEDDED`).
- Eyes inside sockets: distinct optical elements, `EMBEDDED`.
- Do NOT default every part to `ATTACHED_SEPARATE`.

## 5. Thin surfaces and membranes

Wing membranes and ear membranes are `FLEXIBLE_SURFACE`: thin, sheet-like.
Do not model them as thick primitives merely for convenience. Current
kernel approximates thin sheets with thin solids; report that as a
partial capability, not as a true open surface.

## 6. Boolean and merge strategy selection

| Strategy | Use when | Kernel status |
|---|---|---|
| Direct construction | one volume can be generated as one coherent primitive/revolve/extrude | SUPPORTED |
| Boolean union | overlapping volumes must fuse into one solid | SUPPORTED |
| Keep separate | real mechanical/material/functional boundary | SUPPORTED |
| Voxel remesh | organic masses must fuse into a uniform surface | UNSUPPORTED (capability gap) |
| Surface bridge | two open boundaries need a connecting surface | UNSUPPORTED (capability gap) |

When a strategy is unsupported, say so in the plan, use the closest
supported approximation, and record the limitation. Never write a fake
directive for it.

## 7. Junction inspection

After evaluation, inspect every junction you planned as unified:

- Visible seams at intended continuous boundaries.
- Pinched, collapsed, or unnaturally bulging surfaces.
- Abrupt cross-section changes and self-intersections.
- Thin or zero-thickness regions.
- Silhouette breaks.

A smooth-looking render is NOT proof of a continuous mesh. Report visual
continuity and topological connectivity as separate claims.

## 8. Topology claims and limits

Distinguish four claims and never mix them: looks connected (render),
geometrically fused (one surface), topologically connected mesh (shared
edges/vertices), watertight solid (closed volume). The current pipeline
validates geometry facts per part; connected-component and manifold
checks across parts are a future kernel diagnostic. Until then, mark
topology validation NOT AVAILABLE rather than guessing.

## 9. Polygon density allocation

Budget triangles by visual need, never uniformly:

- Primary tier: silhouette and mass (torso, skull, wings, tail).
- Secondary tier: anatomy and large forms (muscle masses, jaw, supports).
- Tertiary tier: recognizable surface features (spikes, creases, claws).
- Micro tier: close-up detail only, LAST.

Do not add tertiary detail before primary forms pass validation. Triangle
count is a resource, not a quality score; report it next to quality
metrics, never alone. If the model needs uniform subdivision to look
right, the proportions are wrong.

## 10. Worked micro-examples

Creature: torso + neck + skull = one unified chain; jaw = attached
separate; teeth = embedded; claws = attached separate; wing membrane =
flexible surface. Machine: chassis = primary mass; panels = attached
separate; overlapping armor = intersecting separate; display = embedded.
Furniture: seat slab + backrest unified via boolean union; legs attached
separate; cushion separate with its own material.

## Decision policy before writing source

1. What is the primary mass?
2. Which regions are continuous anatomy?
3. Which boundaries are real joints or seams?
4. Which elements are protrusions or embedded details?
5. Which surfaces are thin membranes or shells?
6. Which parts need independent selection or material assignment?
7. Which desired operations does the kernel actually support?
8. What topology claims can be validated after export?

If questions 2 to 4 are unclear from the reference, analyze more or mark
the junction UNCERTAIN. Never guess silently and never fall back to
primitive-per-part construction by default.

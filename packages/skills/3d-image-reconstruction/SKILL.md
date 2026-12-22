---
name: 3d-image-reconstruction
description: "Convert a validated reference manifest into a plausible, part-based modeling plan: resolve view correspondences, apply an honest scale policy, assign geometry strategies the Sculpt kernel actually supports, plan render views for comparison, and surface every assumption and unsupported requirement instead of promising exact recovery."
version: 1.0.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-angelo]
    tags: [3d, reconstruction, planning, modeling-plan, kernel, rekonstruksi, reconstruct, reference-image, gambar, foto]
    when_to_use: "reconstructing a 3D object from one or more reference photos or images with honest scale assumptions"
---

# 3D Image Reconstruction

Input: a validated reference manifest (from reference analysis).
Output: a modeling plan, not source code. This skill is the bridge
between what was observed and what the kernel can build, and it stays
honest about the gap between the two.

## 1. Resolve mode and correspondences

Single-image or multi-view, per the manifest. In multi-view, match the
same semantic part across views (same part id, consistent naming), and
cross-check symmetry claims. Surfaces unseen in every view stay
uncertain; propose conservative geometry for them, flagged as inferred.

## 2. Frame and scale policy

Coordinate system Y-up, units meters, anchor bottom. Scale, in order:
user-provided or known-reference dimensions are used as measured;
image-estimated scale is used as approximate with the manifest's
confidence; unknown scale means normalized proportions with a
convenient model height (about 1 m), explicitly recorded as NOT
measured. Never present unknown scale as real dimensions.

## 3. Part hierarchy and priority

Keep the manifest's parent structure. Assign refinement priority from
importance (critical first) adjusted by confidence. The build order is:
primary mass, then secondary forms, then detail. Micro detail is last,
after primary forms pass validation.

Joints (D196): when the reference clearly shows an articulated
connection (a hinge lid, a swivel head), declare it in the manifest
joints array (id, parent, child, axis, limitsDeg, pivot in relative
0..1 coordinates). The builder emits joint statements and the GLB
carries named joint nodes with the metadata. This is STRUCTURE
data only: the kernel never deforms meshes, so say "joint structure
exported, animation belongs to the consumer engine", and a jointed
child part must NOT also declare a parent (the parser rejects the
combination).

## 4. Geometry strategy per part

Choose the strategy the kernel can actually execute:

- primitive: one supported primitive covers the part.
- boolean_composite: two or more supported primitives fuse.
- revolve_profile / extruded_profile: profile-driven construction.
- mirrored_pair: left/right counterparts built once and mirrored.
- repeated_detail: repeated structures built once and instanced.
- layered_approximation: composite or unknown shape approximated by
  stacked supported primitives.

Shape hypothesis parameters are planning metadata. Do not paste them
into DSL source; a validated builder translates them (that is a later
step, not this one). When no supported hypothesis exists, plan a
conservative box blockout and say so.

Recipe reuse first (D193): the reference module ships 11 tested
deterministic recipes for the common C0/C1 shapes of the spec
(sphere with eyes / mouth / full face, cube with buttons, cylinder
with cap, stylized head, low-poly tree, table, chair, bottle,
container). Each carries metadata: parameters, primitives,
materials, coordinate convention, camera preset, complexity class,
geometry budget, validation rules, known limitations, and a recipe
version. When the reference matches one of these shapes, start from
the recipe and let reference evidence override its parameters
ever a rewrite. Recipes are starting points, never rigid outputs.

## 5. Materials

Map manifest materials to flat PBR factors the kernel supports:
color, metal, rough, alpha, name. State the limitation: kernel
materials are flat factors without textures, and image-derived values
are approximate. Emission and texture looks are approximations at
best; list them under unsupported requirements when they matter.

## 6. Plan render views

The FIRST render matches the reference view, not a hero angle: a
front-facing icon is rendered front. The plan's primaryCamera comes
from the primary view type (front az 0 el 10, three-quarter az 35 el
18, side az 90, rear az 180, top az 35 el 80). Fast path (C0/C1):
ONE render, matching the reference, and that is enough for comparison.
Structured and advanced routes add a three-quarter hero for
presentation and a coverage render of the least-seen side (typically
rear) so unseen geometry is exposed to review instead of hiding.

Fast-path surface placement (D191): when the manifest carries
imageRegion on small features over a sphere body, positions are
computed deterministically on the body surface facing the reference
camera, as flattened embedded ellipsoids, not free-floating or
sticking out of the top. Image-space height is never world-space
height. Trust the tool output here; do not hand-place eyes on the
Y axis because they look high in the photo.

## 7. Assumptions and unsupported requirements

Record every assumption (scale basis, profile choice, inferred parts,
view conflicts) in the plan. Record every requirement the kernel
cannot satisfy (composite shapes, texture-dependent looks, exact
recovery from a single image). Do not promise exact recovery from
ambiguous input; deliver a plausible reconstruction with its
uncertainties visible.

## 8. Complexity budget and routing

The plan classifies complexity C0-C4 from structural signals (part
count, materials, organic features, views) and routes accordingly:
fast (C0/C1: direct deterministic construction, at most 1-2
refinements), structured (C2: semantic decomposition, at most 3),
advanced (C3/C4: full planning plus multi-view checks, 4-6). Respect
the refinement budget: spend complexity only where the reference
requires it. A three-part mascot never needs the dragon treatment;
a winged creature never gets the fast path. If a critical check
fails when the budget is exhausted, report it: never ignore a
critical failure to stay inside budget. Early stopping is allowed
on pass; looping forever is not. Also estimate the legacy label
(low / medium / high / very_high) and propose simplification for
very_high before building. Excessive part count slows evaluation
and refinement; complexity is a budget, not a badge.

## 9. Output contract

The modeling plan carries: schemaVersion, referenceId, profile,
modelingUnits (meters), coordinateSystem (Y_UP), anchor (bottom),
parts (with geometryStrategy, primitivePlan, refinementPriority,
materialId, notes), materials (with supportedFields and limitations),
renderViews, primaryCamera (az/el matching the reference view),
findings (color-role and placement findings), complexityClass,
route (fast / structured / advanced) with routeReason, maxRefinements,
assumptions, unsupportedRequirements, and estimatedComplexity.
Determinism: the same validated manifest and planner version produce
the same plan. Stage timings appear only in tool output, never in
artifacts.

## 10. Executing the loop

The pipeline has a tool: submit the validated manifest JSON to
asset3d_reconstruct and get a deterministic blockout source plus
honest warnings, plus route info, findings, stage timings, and cache
info (the tool reuses a plan and source it already computed for the
same manifest content; validation still runs on every call, so the
contract is always enforced). Then: refine the source by hand
(planning and advanced-modeling discipline), run asset3d_inspect
BEFORE asset3d_eval to verify proportions and sizes, evaluate to
produce GLB and PNG, render additional angles for the views you
planned (asset3d_render or render lines in source), and treat the
report recommendation (pass / refine / manual_review) as the quality
gate: do not deliver on refine without one more iteration, and never
deliver on manual_review without human input.

Workspace hygiene during refinement (D198, updated D209): iterate with
`asset3d_eval` `probe: true` (full facts and warnings, nothing
written) while you tune the source, and review angles with
`asset3d_render` `probe: true` (hidden `_probes/` directory, engine
keeps only the latest set and purges it when the asset is saved).
Save exactly once at a single stable path (for example
`assets/robot.sculpt`) when the iteration is good - re-evaluating the
same path overwrites its three files in place, and saving also removes
stale multi-angle PNGs from the old geometry. Never leave versioned
probe copies behind; if any exist from earlier work, clean them up
with `delete_file`.

Camera-matched silhouette check (D192): after evaluating, render one
validation image from the reference camera (the plan primaryCamera)
with a CONTRAST background color (for example #ff00ff) and compare
the render silhouette against the projected mesh bounds and the
planned mirror symmetry. A blank render or a mis-framed render is a
camera/renderer problem, not a geometry problem: fix the camera
first. Do not compare raw pixels against the reference photo; photos
carry different lighting, projection, and antialiasing, and the
honest reference-side comparison stays at the annotated feature
level.

Targeted repair (D191): when something is wrong, change ONLY the
thing that is wrong. Wrong material color means a material swap,
not a regeneration. Wrong feature position means recomputing that
position from its image region, not rebuilding the body. Low
componentPlacement means fixing part positions; low proportions
means fixing the body scale. A full regeneration for a one-property
error wastes the budget and re-rolls dice on everything else that
was already correct.

Automatic targeted repair loop (D194): asset3d_reconstruct now runs
the repair loop itself. After the first build it parses, evaluates,
renders a contrast-background validation image, and compares; then,
while the state is not clean and the class budget (maxRefinements:
C0 one, C1 two, C2 three, higher classes more) is not spent, it
applies exactly ONE targeted repair per iteration: the dominant
color assigned to the largest part's material, a mirrored
counterpart re-mirrored from its master about the scene axis, or a
parent-linked part snapped to contact. A repair is kept ONLY when
its own target signal improves and no guard (kernel gate,
recommendation, color roles, junction gaps) gets worse; otherwise
it is rejected and the best-known-good source is kept. Read the
refinement block in the tool output: iterations (what changed and
whether it was kept), stoppedReason (gate-pass, budget-exhausted,
no-actionable-repair, no-improvement), and remainingIssues. A
budget-exhausted stop lists what is still failing: those failures
are real and must reach the user, never be buried. Continue the
hand refinement from the returned source; do not redo what the
loop already fixed.

## Must not

- Promise exact recovery from ambiguous input.
- Use unsupported kernel features or invent directives.
- Omit uncertainty annotations.
- Bypass the manifest and reconstruct from memory of the image alone.
- Regenerate a whole asset to fix one material, one position, or one
  transform.
- Exceed the refinement budget, or bury a critical failure that
  happened after the budget ran out.
- Claim pixel-level similarity to the reference photo, or trust a
  validation render whose background is too close to the object
  color.

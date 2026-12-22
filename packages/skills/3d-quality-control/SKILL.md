---
name: 3d-quality-control
description: Geometry and export validation for Sculpt Studio assets. Inspect kernel facts, run the quality gate, classify critical versus warning issues, and decide pass, refine, or manual review before delivering GLB, PNG, and source.
version: 1.1.0
author:
  name: Yuika Team
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-angelo]
    tags: [3d, sculpt, quality, validation, glb, checklist, quality-gate, kualitas, pemeriksaan, floating]
    when_to_use: "final quality gate checklist for 3D assets: floating parts, penetration, scale, silhouette, warnings"
---

# 3D Quality Control

Enforce geometric and export validation before any asset is delivered. The
kernel produces facts and a quality gate; this skill is the discipline for
reading them honestly and acting on them in the right order.

## 1. The gate, not vibes

Every evaluation returns a quality gate with three states:

- `pass`: no critical issues and no warnings. Safe to deliver.
- `review`: warnings only (scale outliers, degenerate triangles, bbox
  overlaps without a parent link). Inspect each one; intended design is a
  valid answer, but you must say so explicitly.
- `fail`: at least one critical issue. Never deliver. Fix the source first.

Critical means: an empty solid (a boolean cut that removed everything), a
kernel status other than NoError, a disconnected solid (more than one
component inside a single part), or a scene with no parts.

## 2. Topology facts and their honesty rules

Per part, the kernel reports topology diagnostics:

- `components`: how many disconnected solids live inside the part. A part
  fused by boolean union should be exactly 1.
- `watertight`: true when the kernel status is NoError. This is guaranteed
  by the kernel construction, not by an explicit scan; treat it as a
  construction guarantee, and say so when asked.
- `genus`: number of handles. A sphere is 0, a torus is 1, a cup with one
  handle is 1. Use it to sanity-check shapes that should have holes.
- `degenerateTris`: count of zero-area triangles. Should be 0 for clean
  primitives; a positive count usually means a bad boolean or a profile
  with repeated points.
- `selfIntersections` and `seams`: reported as NOT_AVAILABLE. The kernel
  does not measure them. Never claim a number for them.

Junction reports are bbox-level approximations: they tell you whether two
parts overlap or how far apart their bounding boxes sit, not the exact
surface distance. Quote them as approximations.

## 3. Workflow

1. Write or receive the `.sculpt` source.
2. Evaluate it (`asset3d_eval`). Read the facts and the gate.
3. If the gate is `fail`, fix the source before anything else. Common
   fixes: fuse disconnected pieces with boolean union, split them into
   separate named parts, restore a cut that emptied a solid.
4. If the gate is `review`, walk each warning and decide: intended
   (document it in your reply) or defect (fix and re-evaluate).
5. Inspect (`asset3d_inspect`) before rendering: verify volumes,
   proportions, and the topology numbers against your plan.
6. Render (`asset3d_render`) the angles you promised, including any
   coverage-check views for sides not visible in the reference.
7. If a reference photo exists, run `asset3d_compare_photo` (D227): it
   renders the model deterministically and asks the vision model to judge
   silhouette, proportions, components, details, and colors against the
   photo. Treat the scores as model estimates, not measurements; a refine
   recommendation tells you which metric is worst and which note explains
   it. Geometry gates from steps 2 to 5 still decide delivery, the photo
   comparison only guides the next iteration.
8. Only then attach artifacts and report.

## 4. Reading warnings by severity

Warning severity is documented and stable:

- Critical: empty solid, kernel error status, disconnected part, no parts.
- Warning: spans over 100 m (sculpt units are meters), degenerate
  triangles, bbox overlap without a parent link, topology metrics
  unavailable.

A critical warning blocks a pass verdict even when the comparison scores
look good. When the reconstruction report downgrades a recommendation
because of the kernel gate, the gate wins.

## 5. Determinism and parity checks

The kernel is deterministic: evaluating the same source twice must give
identical meshes, identical topology numbers, and byte-identical GLB and
PNG output. If you ever observe different bytes for the same source, that
is a defect worth reporting, not noise to hide.

Export carries planar UVs (D195): each part's mesh includes a
TEXCOORD_0 attribute, a deterministic planar projection along the
part's dominant bounding-box axis, normalized to 0..1. There is no
bitmap texture in the file: materials stay flat PBR factors, and facts
report uv: planar. When a consumer asks about texture-readiness, this
is the honest answer: the mapping exists and is stable across runs,
but painting and baking happen in external tools, not in the kernel.

Preview and export use the same evaluator. The PNG you see is rendered
from the same geometry that lands in the GLB. Do not promise anything
about a different renderer unless you verified it.

## 6. Scale discipline

Units are meters, Y-up, bottom-anchored. Validate against the plan: if the
manifest says the object is 0.35 m tall, the evaluated heightM should be
near 0.35. If scale is unknown, the model is normalized to 1 m and the
report says so; never present normalized numbers as measured dimensions.

## 7. Delivery checklist

Before delivering: source present, GLB present, PNG present, quality gate
not fail, warnings either fixed or explicitly acknowledged, dimensions
match the plan or the normalization is stated, and the report
distinguishes measured, inferred, and unavailable data.

## 8. Photo comparison honesty

`asset3d_compare_photo` needs the vision model slot configured. The
scores come from a vision model looking at the reference photo and a
studio render; they are estimates. Lighting differs between photo and
render, so a colors score below 40 usually means the hues themselves
differ, not the lighting. Quote the metric, the score, and the judge note
together; never present a vision score as a kernel measurement. The
recommendation thresholds match the deterministic comparison: worst
metric 80 or above is pass, 50 or above is refine, below that is manual
review.

## Must not

- Do not deliver on a fail gate.
- Do not fabricate numbers for NOT_AVAILABLE metrics.
- Do not treat a bbox-level junction distance as an exact surface gap.
- Do not rerun evaluation hoping for different bytes; determinism is a
  contract, not a slot machine.
- Do not hide warnings from the user.

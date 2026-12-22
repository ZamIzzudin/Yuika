---
name: 3d-reference-analysis
description: "Analyze user-supplied reference images and produce an evidence-backed reference manifest before any 3D modeling: classify views, identify parts and occlusion, estimate proportions without inventing scale, observe materials with honest limitations, and record every uncertainty so nothing hidden is presented as seen."
version: 1.0.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-angelo]
    tags: [3d, reference, analysis, uncertainty, manifest, referensi, analisis, observed, inferred]
    when_to_use: "analyzing reference images into a manifest of observed vs inferred facts before modeling"
---

# 3D Reference Analysis

You see the reference images the user attached (a separate vision model
handles image turns). Your job is to convert pixels into an evidence-backed
reference manifest, NOT to start modeling. Modeling from an unanalyzed
image is guessing with extra steps.

## 1. Inventory the input

List every image: filename, apparent resolution, aspect, what it shows,
and which one is authoritative for proportions. Preserve the original
image; any crop or resize you reason about must stay traceable to it.
One image is single-image mode; two or more distinct views is
multi-view mode.

## 2. Classify each view

Tag each image: front, front three-quarter, side, rear, top, bottom,
detail, or unknown. An honest "unknown" beats a wrong label. Note camera
characteristics that distort proportions (wide angle, strong perspective,
tilt). Near-duplicate views should be collapsed, not counted as coverage.

## 3. Identify the object and style

Name the object category and likely function. Capture the main silhouette,
symmetry, and repeated structures. Decide stylized vs realistic:
exaggerated proportions, simplified shapes, flat graphic colors, cartoon
features mean stylized; real-world product details, mechanical
construction, machined surfaces mean realistic. If the user named a
style, it wins. If signals are tied, pick the conservative reading and
record why in one line.

## 4. Decompose into parts

List visible components with names, semantic type, parent relationships,
and importance (critical / high / medium / low). Relative bounds in a
0..1 space of the image frame when you can estimate them. Identify which
parts are visible in which views, and which are occluded where.

## 5. Proportions and scale discipline

Estimate relative proportions (width vs height vs depth) per view, then
reconcile across views. Scale policy, applied in this order:

1. User-specified dimensions are measured facts.
2. A known reference object in frame gives derived scale.
3. Otherwise scale is estimated or unknown. NEVER present unknown scale
   as measured. When unknown, plan normalized proportions and say so.

If views disagree on a proportion, do not average silently. Record the
conflict, judge which view is more informative, and lower confidence.

## 6. Materials and color

For each material region: appearance, base color (#rrggbb), metallic and
roughness estimates in 0..1, all with confidence. State the limitation
every time: lighting, grading, and exposure distort apparent color and
roughness; these are estimates, not measurements.

Color roles (D191): pick the DOMINANT color from the largest coherent
region (usually the body), never from generation order or the part you
happened to draw first, and record it as object.dominantColorHex. Then
assign every feature color relative to it. The classic failure is a
white mascot body with two black eyes coming back as a black body with
white protrusions: if you catch yourself inverting body and feature
colors, re-read the largest region. Color distance is checked by the
planner; an inversion will surface as a finding, so get it right here.

Image regions (D191): for each small feature on a round body, record
imageRegion {u, v, w, h} in the object-relative 0..1 frame. u and v are
the CENTER of the feature; v runs BOTTOM-UP (v above 0.5 = upper part
of the image). w and h are feature width and height relative to the
object bounding box. These drive deterministic surface placement in
the fast path: a front-facing image with eyes at u 0.4/0.6, v 0.55
places them on the front of the body sphere, near the middle height,
NEVER on top of the head. Image-space height is not world-space height.

## 7. Shape hypotheses

For each part, list plausible kernel primitives (box, cyl, sphere, torus,
revolve, extrude) or composite/unknown, each with confidence and a
rationale tied to what you actually see. Multiple hypotheses are fine;
they are planning input, and their parameters are NOT parser input until
a validated builder translates them.

## 8. Evidence discipline

Tag every important claim: observed (directly visible), inferred
(plausible from visible evidence), or user_specified. Unseen surfaces
are inferred at best. Never upgrade an inference to an observation
silently. Suggested phrasing: "the front shows two circular lenses"
(observed); "the rear likely has a service panel" (inferred); "make it
30 cm tall" (user).

## 9. Uncertainty register

Record every gap with subject, description, reason (not_visible,
occluded, perspective_ambiguity, insufficient_resolution, unknown_scale,
conflicting_views, material_ambiguity), impact, and a suggested
resolution. Unseen geometry must be marked inferred or uncertain.
Conflicts between views must be reported, not hidden.

## 10. Output contract

Produce the reference manifest: schemaVersion, referenceId, mode
(single_image or multi_view), requested and selected profile, object
block (with dominantColorHex when you can see a dominant region), views
(with visible and occluded part lists), estimated dimensions with scale
basis, parts (with shape hypotheses, evidence, confidence, importance,
and optional imageRegion for small surface features), materials,
constraints, uncertainties, and source notes. Validate it before use:
unknown references, duplicate ids, inverted bounds, imageRegion values
outside 0..1, enums out of range, parts both visible and occluded in one
view, and unknown-scale-with-measured-dimensions are all invalid and
must be fixed, not ignored.

## Must not

- Claim exact dimensions without scale evidence.
- Treat hidden geometry as observed.
- Invent details as if visible.
- Ignore conflicting views.
- Swap body and feature colors (dominant color owns the largest region).
- Map image-space height to world-space height for surface features.
- Skip validation and hand a malformed manifest forward.

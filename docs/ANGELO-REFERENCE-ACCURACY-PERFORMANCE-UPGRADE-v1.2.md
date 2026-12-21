# ANGELO - REFERENCE UNDERSTANDING, MODELING ACCURACY & PERFORMANCE UPGRADE
## Implementation Specification v1.2

**Status:** Proposed implementation plan  
**Priority:** Critical  
**Scope:** Reference-to-3D pipeline, geometry planning, source generation, rendering, validation, and orchestration  
**Engine constraint:** Sculpt Kernel remains the production geometry engine. Do not introduce Blender or Three.js as replacement geometry engines.  
**Related specification:** `ANGELO-3D-ENHANCEMENT-PLAN-v1.1.md` - this document extends its RGI/GUIT direction and adds a dedicated performance program.

---

# 1. Executive Summary

Angelo currently has two independent but related failures:

1. **Reference fidelity failure:** it can misread obvious visual properties, such as interpreting a white spherical mascot with two black eyes as a black sphere with two white protrusions.
2. **Performance failure:** it spends an excessive amount of time producing a very simple model that should require only a small number of primitives, transforms, materials, and one or two validation renders.

These are not solved by increasing polygon count or blindly adding more reasoning steps. The required change is to make Angelo more accurate at the beginning of the pipeline and cheaper throughout the pipeline.

The target is a system that:

- Understands the reference before generating geometry.
- Separates object recognition from geometry construction.
- Determines the simplest representation that satisfies the reference.
- Uses a fast path for simple assets.
- Reserves advanced sculpting and expensive operations for assets that actually need them.
- Validates the rendered result against the reference.
- Stops when the result meets the required quality threshold.
- Reports time, tool calls, iterations, and failure causes.

**Core principle: spend complexity only where the reference requires it.**

A simple mascot must not enter the same expensive workflow as a detailed dragon. A complex dragon must not be reduced to a handful of primitives simply to make generation fast.

# 2. Current Failure Analysis

## 2.1 Reference interpretation failure

The mascot reference contains a small set of obvious features:

- One dominant white spherical body.
- Two dark, vertically elongated oval eyes.
- Both eyes sit on the visible front-facing surface.
- The eyes are slightly tilted.
- The body silhouette remains approximately circular.
- The body has a soft, lightly glossy appearance.
- The eyes are dark and visually integrated with the front surface.

The incorrect output reverses the body and eye colors, places the features near the top of the sphere, and makes them look like protruding ears.

This indicates that Angelo did not establish a reliable visual specification before writing `.sculpt` source.

## 2.2 Geometry planning failure

The model should be represented as:

- One main spherical body.
- Two small flattened spherical/ellipsoidal eye elements, if the current DSL supports scaled spheres.
- Two material assignments.
- One calibrated camera view.

The eye elements can remain separate geometry because they are distinct dark features. They do not need to be fused into the white body. However, they must be positioned close to or slightly embedded into the front surface so they read as facial markings rather than ears.

## 2.3 Orientation failure

Angelo appears to have confused image-space position with world-space position.

A 2D location near the upper portion of the image is not automatically a high world-space Y coordinate. Its 3D location depends on camera orientation, object orientation, and projection.

Angelo needs an explicit coordinate-frame and camera-mapping stage before placing visible features.

## 2.4 Performance failure

A slow result for a simple mascot can be caused by several different bottlenecks:

- Too many LLM reasoning/tool round trips.
- Repeated analysis of unchanged reference content.
- Repeated inspection of the same source.
- Unnecessary high-resolution geometry.
- Unnecessary render passes.
- Overly large prompts or context payloads.
- Unbounded refinement loops.
- Serial execution of independent checks.
- Rebuilding unchanged geometry or materials.
- No complexity-based routing.
- No time budget or early stopping rule.

Do not assume which bottleneck is responsible. Measure the pipeline first, then optimize the measured bottleneck.

# 3. Product Goals and Non-Goals

## 3.1 Goals

1. Improve reference interpretation accuracy.
2. Improve spatial placement and orientation of features.
3. Introduce complexity-aware task routing.
4. Reduce latency for simple assets.
5. Reduce unnecessary tool calls and render iterations.
6. Add deterministic modeling templates for common simple shapes.
7. Add visual validation with measurable comparison signals.
8. Preserve Sculpt Kernel as the source of geometry.
9. Preserve deterministic output for identical inputs and configuration.
10. Make performance and quality observable.

## 3.2 Non-goals

- Do not build a new general-purpose sculpting engine in this performance task.
- Do not require millions of polygons for every model.
- Do not run voxel remesh on simple primitive-based assets.
- Do not add unsupported `.sculpt` syntax.
- Do not use a fixed primitive count as a quality metric.
- Do not skip validation merely to claim faster generation.
- Do not introduce Blender or Three.js as the production geometry engine.
- Do not optimize by silently lowering the requested quality.

# 4. Target Architecture

```text
REFERENCE INPUT
      |
      v
[1] Reference Intake & Normalization
      |
      v
[2] Visual Feature Extraction
      |
      v
[3] Reference Specification / Evidence Map
      |
      v
[4] Complexity Classifier
      |
      +-------------------------------+
      |                               |
      v                               v
 SIMPLE / LOW COMPLEXITY          COMPLEX / ORGANIC
      |                               |
      v                               v
[5A] Fast Geometry Planner        [5B] Advanced Geometry Planner
      |                               |
      +---------------+---------------+
                      |
                      v
[6] Capability-Aware Source Builder
                      |
                      v
[7] Sculpt Kernel Evaluate / Inspect
                      |
                      v
[8] Render at Reference-Matched Camera
                      |
                      v
[9] Visual & Structural Validation
                      |
              +-------+-------+
              |               |
             PASS          FAIL / UNCERTAIN
              |               |
              v               v
          [10] Stop       [11] Targeted Repair
                              |
                              +----> Revalidate
                      |
                      v
[12] Deliver Source, Model, Render & Report
```

The simple and complex paths share the same reference specification, capability registry, source builder, and validation system. They differ in planning depth and expensive operations.

# 5. Reference-to-Geometry Intelligence (RGI)

## 5.1 Required stages

### Stage A - Visual feature extraction

Extract a concise inventory of visible evidence:

- Main object silhouette.
- Main mass count.
- Approximate body shape.
- Dominant and secondary colors.
- Feature count.
- Feature shape.
- Feature position in image coordinates.
- Feature orientation in image coordinates.
- Relative feature size.
- Visible overlap/occlusion.
- Material appearance.
- Camera/view direction.
- Uncertainty and occluded regions.

Do not infer unseen backside geometry as observed fact.

### Stage B - Semantic interpretation

Assign semantic labels to features, such as:

- `body`
- `eye_left`
- `eye_right`
- `mouth`
- `horn`
- `ear`
- `wing`
- `tail`

A feature label must be supported by its visual shape and context. If the image is ambiguous, keep alternative interpretations and lower confidence rather than confidently inventing anatomy.

### Stage C - Color-region interpretation

Determine which visible color belongs to which semantic region.

Rules:

1. Identify the dominant body color from the largest coherent region.
2. Identify secondary feature colors separately.
3. Do not assign colors based on object-generation order.
4. Preserve the reference's foreground/background distinction.
5. Use normalized color values and retain the original sample evidence when available.
6. If lighting affects observed color, distinguish likely base color from highlight and shadow.

### Stage D - Image-space geometry

For every feature, record normalized image coordinates:

- `u`: horizontal coordinate from 0 to 1.
- `v`: vertical coordinate from 0 to 1.
- `width`: normalized feature width.
- `height`: normalized feature height.
- `angle`: in-plane orientation.
- `confidence`: 0 to 1.

Coordinates must be measured relative to the object bounding box where possible, not the full image canvas. This makes the specification robust to different image sizes and margins.

### Stage E - 3D spatial mapping

Map image-space features to the 3D object surface using:

- The estimated object center and scale.
- The selected camera direction.
- The object's local coordinate frame.
- The surface normal at the target location.
- Feature orientation relative to the surface tangent.
- A controlled depth/embedding offset.

For a spherical body, the feature position should be determined by the sphere surface and camera-facing direction, not by guessing a high world-space coordinate.

If the camera convention is not known, run a tiny calibration fixture and verify which axis points toward the camera. Cache the verified convention.

## 5.2 Reference specification contract

Proposed TypeScript contract. Adapt names to repository conventions during reconnaissance.

```ts
type Vec2 = { x: number; y: number };
type Vec3 = { x: number; y: number; z: number };

type ReferenceFeature = {
  id: string;
  semanticLabel: string;
  imagePosition: Vec2;       // normalized object-relative coordinates
  imageSize: Vec2;           // normalized object-relative dimensions
  imageAngleDeg: number;
  color: string;
  shape:
    | "sphere"
    | "ellipsoid"
    | "capsule"
    | "rounded_rect"
    | "organic"
    | "unknown";
  confidence: number;
  visible: boolean;
  evidenceNotes: string[];
};

type ReferenceObjectSpec = {
  subjectType: string;
  dominantSilhouette: string;
  dominantColor: string;
  approximateSymmetry: "none" | "bilateral" | "radial" | "unknown";
  features: ReferenceFeature[];
  camera: {
    view: "front" | "side" | "rear" | "three_quarter" | "unknown";
    confidence: number;
  };
  uncertaintyNotes: string[];
};
```

Do not treat this contract as an existing runtime API until it has been integrated and tested.

# 6. Complexity-Aware Routing

## 6.1 Complexity classes

| Class | Description | Example | Pipeline |
|---|---|---|---|
| C0 | Single primitive | Sphere, cube, cylinder | Direct fast path |
| C1 | Simple composed object | Sphere mascot with two eyes | Fast path + one visual check |
| C2 | Moderate stylized object | Cartoon animal, simple chair | Structured part planning |
| C3 | Complex organic object | Dragon, Rathalos, creature | Advanced anatomy and surface planning |
| C4 | High-detail production asset | Detailed realistic creature or hero asset | Advanced pipeline, higher budgets |

Classification must be based on actual visible and structural requirements, not merely the user's wording.

## 6.2 Complexity signals

Consider:

- Number of semantic features.
- Number of independent materials.
- Number of distinct surface types.
- Organic versus hard-surface construction.
- Number of important junctions.
- Thin surfaces or membranes.
- Required articulation.
- Number of reference views.
- Surface-detail density.
- Required final use and camera distance.
- Kernel capabilities required.

Do not use triangle count alone to classify complexity.

## 6.3 Routing policy

- C0: use a direct deterministic primitive recipe.
- C1: use a small template or direct source builder; avoid advanced sculpt analysis.
- C2: use semantic decomposition and a moderate geometry plan.
- C3: use RGI + GUIT + advanced geometry planning and multi-view checks.
- C4: use the full quality pipeline with explicit resource budgets.

A C0/C1 asset must never be routed into expensive remesh, dense subdivision, or multi-view reconstruction unless the user explicitly requests it or the reference requires it.

# 7. Simple Asset Fast Path

## 7.1 Fast-path objective

For simple assets, reduce unnecessary orchestration and geometry work while preserving correctness.

The fast path should:

1. Normalize the input reference once.
2. Extract a compact feature specification.
3. Classify complexity.
4. Select a known pattern or minimal geometry plan.
5. Generate source in one deterministic pass.
6. Evaluate once.
7. Render one reference-matched view.
8. Run lightweight visual checks.
9. Stop if it passes.
10. Deliver with a compact report.

## 7.2 Mascot reference recipe

The supplied mascot reference should be used as the C1 regression case.

### Expected interpretation

| Feature | Expected specification |
|---|---|
| Main body | One white sphere |
| Body silhouette | Approximately circular |
| Eyes | Two dark oval/ellipsoid features |
| Eye count | Exactly two |
| Eye placement | Front-facing surface |
| Eye shape | Elongated rounded ovals |
| Eye orientation | Slight diagonal tilt |
| Eye material | Near-black, non-metallic |
| Body material | White/light neutral, non-metallic |
| Camera | Front or slightly elevated front view matching reference |
| Detail level | Low |
| Remesh | Not required |
| Subdivision | Not required unless source sphere resolution is visibly inadequate |
| Geometry grouping | One body mesh plus two eye features is acceptable |
| Expected output | `.sculpt`, `.glb`, reference-matched render, validation report |

### Important geometric rule

The eyes are separate visual features, but they should sit on the front surface. Their center positions must be computed from the selected camera-facing direction and the sphere's surface. Do not place them at the top of the body merely because their image-space coordinates are above the image center.

### Illustrative source pattern

The following is pseudocode to communicate the intended structure. Before using it, verify exact syntax and material scoping against the current Sculpt DSL parser and existing examples.

```sculpt
# Conceptual structure only - verify actual DSL syntax.
body:
  sphere
  material: white

eye_left:
  flattened_oval
  material: near_black
  place_on_front_surface
  rotate_in_surface_plane

eye_right:
  flattened_oval
  material: near_black
  place_on_front_surface
  rotate_in_surface_plane
```

If the current DSL does not provide a capsule primitive, use a supported sphere scaled into an ellipsoid, or another verified supported construction. Do not invent a `capsule` directive.

## 7.3 Pattern library

Create deterministic recipes for common C0/C1 structures:

- Sphere with eyes.
- Sphere with mouth.
- Sphere with eyes and mouth.
- Cube with buttons.
- Cylinder with cap.
- Simple stylized head.
- Simple low-poly tree.
- Basic table.
- Basic chair.
- Simple bottle.
- Simple container.

Each recipe must specify:

- Required parameters.
- Supported primitive types.
- Material assignments.
- Coordinate convention.
- Camera preset.
- Complexity class.
- Expected geometry budget.
- Validation rules.
- Known limitations.

Templates are starting points, not rigid outputs. Reference evidence must override template assumptions.

# 8. Performance Engineering

## 8.1 Instrument before optimizing

Add timing around every pipeline stage:

- Input normalization.
- Image/reference analysis.
- Feature specification.
- Complexity classification.
- Geometry planning.
- Source generation.
- Source parsing.
- Geometry evaluation.
- Export.
- Rendering.
- Visual comparison.
- Refinement.
- Final packaging.

Record:

```ts
type PipelineMetric = {
  runId: string;
  stage: string;
  durationMs: number;
  success: boolean;
  inputHash?: string;
  cacheHit?: boolean;
  toolCallCount?: number;
  retryCount?: number;
  errorCode?: string;
};
```

Do not log sensitive image contents or user data unnecessarily. Use hashes and compact metadata where possible.

## 8.2 Latency budget targets

These are initial engineering targets for a warm, local/typical development environment, not universal guarantees. Measure the baseline and adjust targets to the actual deployment environment.

| Stage | C1 target |
|---|---:|
| Input normalization | under 300 ms |
| Feature specification | under 2.5 s |
| Complexity classification | under 300 ms |
| Geometry planning | under 500 ms |
| Source generation | under 500 ms |
| Parse + evaluate | under 1.5 s |
| One preview render | under 2.5 s |
| Lightweight validation | under 1 s |
| **Total target** | **under 10 s** |

If image understanding depends on a remote model call, report that time separately. Do not conceal network or model latency inside geometry timing.

Track p50, p90, and p95 rather than reporting only the fastest run.

## 8.3 Fast-path orchestration

- Avoid multiple separate LLM calls when one structured response can produce the reference specification and complexity estimate reliably.
- Do not repeatedly ask the model to restate facts already present in the validated reference spec.
- Keep the C1 planning prompt compact.
- Reuse a validated geometry recipe when the feature configuration matches.
- Run independent checks in parallel only when they do not depend on one another and resource contention will not make performance worse.
- Avoid serial tool calls that only repeat the same inspection.
- Do not call high-cost tools for C0/C1 unless a concrete validation need exists.
- Cache deterministic outputs using stable input/configuration hashes.
- Invalidate caches when the source, kernel version, material settings, camera, or relevant configuration changes.

## 8.4 Geometry budget policy

For C1:

- Use the minimum number of geometry objects that correctly represents the design.
- Use modest primitive tessellation sufficient for the output size and camera distance.
- Do not add hidden geometry without a requirement.
- Do not run remesh or subdivision by default.
- Do not increase tessellation to compensate for incorrect silhouette or placement.
- Use material and lighting correctly before adding geometry detail.

## 8.5 Render budget policy

For C1:

- One primary render is the default.
- A second render is permitted only if the first reveals a meaningful ambiguity or a critical mismatch.
- Do not render many camera angles when the user supplied one front-facing icon and requested a matching result.
- Use a low-cost preview first if final render cost is high.
- Only generate a high-quality final render after structural checks pass.

## 8.6 Cache policy

Cache only deterministic, versioned results:

- Normalized reference metadata.
- Feature specification.
- Complexity classification.
- Geometry plan.
- Generated source.
- Kernel evaluation result.
- Preview render where inputs are unchanged.

Cache key must include all relevant inputs:

```text
hash(
  normalized_reference,
  reference_spec_version,
  planner_version,
  recipe_version,
  sculpt_kernel_version,
  source,
  render_settings
)
```

Do not reuse a cached result after any relevant input changes.

# 9. Adaptive Reasoning and Early Stopping

## 9.1 Do not overthink simple objects

Angelo should not run an elaborate anatomy or topology planning process for a sphere with two eyes.

For C1, the planning output should be short and structured:

- Main mass: sphere.
- Features: two eyes.
- Materials: white body, dark eyes.
- Placement: front surface.
- Geometry strategy: one body + two eye features.
- Validation: color, count, placement, silhouette.

## 9.2 Stop conditions

Stop refinement when all critical checks pass and the expected improvement from another iteration is low.

Suggested initial policy:

- C0: zero or one refinement.
- C1: maximum two refinement iterations.
- C2: maximum three refinement iterations.
- C3/C4: configurable budget based on quality target and user request.

A failed critical check must not be ignored merely because the iteration budget is exhausted. Return a failure or conditional result with the remaining issue clearly stated.

## 9.3 Targeted repair

When validation fails, modify only the relevant property:

| Failure | Targeted repair |
|---|---|
| Wrong body color | Fix body material assignment |
| Wrong eye color | Fix eye material assignment |
| Eyes too high | Recompute surface position |
| Eyes protrude too much | Adjust depth/embedding |
| Eyes too round | Change ellipsoid scale ratio |
| Eye angle wrong | Adjust in-plane rotation |
| Body silhouette not circular | Correct body scale or camera |
| Render too dark | Correct lighting/exposure/material, not geometry |
| Geometry too slow | Reduce unnecessary tessellation or operations |

Do not regenerate the entire model if only one material or transform is wrong.

# 10. Validation and Visual Quality Gates

## 10.1 Separate visual and structural validation

Visual similarity does not prove topology correctness. Likewise, a valid mesh does not prove it matches the reference.

Maintain separate checks:

### Visual checks

- Dominant body color.
- Feature color.
- Feature count.
- Feature location.
- Feature size.
- Feature orientation.
- Main silhouette.
- Camera match.
- Overall visual similarity.

### Structural checks

- Source parses.
- Evaluation succeeds.
- Export succeeds.
- Geometry is finite and non-degenerate where measurable.
- Intended object/mesh grouping is preserved.
- No unsupported operations are emitted.
- Render and export behavior are consistent.

## 10.2 C1 mascot acceptance thresholds

Initial measurable thresholds; calibrate them using actual reference/render comparison data.

| Check | Initial target |
|---|---|
| Main body color classification | Correct |
| Eye count | Exactly 2 |
| Eye color classification | Correct |
| Eye centers | Within 5% of object bounding-box dimensions from annotated targets |
| Eye size ratio | Within 10% of annotated reference estimate |
| Eye angle | Within 8 degrees of annotated reference estimate |
| Body silhouette circularity | Within configured tolerance |
| Unintended extra protrusions | 0 |
| Source parse/evaluate/export | PASS |
| Refinement iterations | 0-2 |

Do not pretend pixel-perfect comparison is reliable if the reference and render have different lighting, camera projection, or antialiasing. Normalize or align images before scoring.

## 10.3 Quality gate

- `PASS`: all critical visual and structural checks pass.
- `CONDITIONAL_PASS`: structure passes but a non-critical visual detail remains uncertain.
- `FAIL`: critical visual or structural requirements fail.
- `NOT_EVALUATED`: comparison could not be performed.

Never mark a model PASS merely because it rendered successfully.

# 11. Benchmark Suite

## 11.1 Benchmark A - Minimal sphere mascot

Purpose: verify fast-path accuracy and latency.

Input: supplied white sphere mascot with two black oval eyes.

Must detect:
- White spherical body.
- Exactly two black oval eyes.
- Front-facing placement.
- Slight eye tilt.
- No ears or horns.
- No unnecessary geometry.

Success:
- Correct appearance.
- Correct placement.
- Correct color mapping.
- Under the C1 latency target in the defined benchmark environment.
- No more than two refinement iterations.

## 11.2 Benchmark B - Rathalos

Purpose: verify complex organic modeling and Geometry Unity Intelligence.

Must detect:
- Continuous torso/neck/head masses where anatomically appropriate.
- Separate jaw/teeth/eyes/claws where appropriate.
- Wing support and membrane structures.
- Long tail silhouette.
- Dorsal spikes.
- Flight posture and proportions.

Success:
- Correct complexity route.
- No C1 fast-path simplification.
- Explicit mesh relationship plan.
- Kernel limitations reported honestly.
- Structural and visual checks reported separately.

## 11.3 Benchmark C - Simple mechanical object

Purpose: ensure the system does not fuse every part.

Use an object with a body, lid, hinge, and handle.

Success:
- Correct independent mechanical boundaries.
- No unnecessary remesh.
- Reasonable geometry grouping.
- Correct material regions.

## 11.4 Benchmark reporting

For every benchmark run, record:

- Quality result.
- Total latency.
- Per-stage latency.
- Tool/model call count.
- Geometry object count.
- Triangle count.
- Render count.
- Refinement count.
- Cache hit rate.
- Failure category.
- Kernel version.
- Planner version.

Compare before/after results using the same environment and settings.

# 12. Implementation Plan

## Batch 0 - Repository and baseline reconnaissance

- [ ] Inspect current agent orchestration and prompt structure.
- [ ] Inspect RGI/reference-analysis implementation, if present.
- [ ] Inspect geometry planner and source builder.
- [ ] Inspect Sculpt DSL grammar and supported primitives/transforms/materials.
- [ ] Inspect `asset3d_inspect`, `asset3d_eval`, and `asset3d_render`.
- [ ] Identify every model/tool call in one simple mascot run.
- [ ] Capture stage timing and total latency.
- [ ] Record current output source and render.
- [ ] Identify repeated or redundant calls.
- [ ] Confirm coordinate axes and camera convention with a calibration fixture.

**Acceptance:** baseline bottlenecks and supported kernel operations are documented. No performance claim is made without measurements.

## Batch 1 - Reference specification and color correctness

- [ ] Implement or improve visual feature extraction.
- [ ] Add dominant body color detection.
- [ ] Add per-feature color assignment.
- [ ] Add normalized object-relative feature coordinates.
- [ ] Add feature count and shape estimates.
- [ ] Add confidence and uncertainty fields.
- [ ] Add a reference-specification validator.
- [ ] Add unit tests for color-role inversion and feature labeling.

**Acceptance:** the mascot reference is interpreted as a white sphere with two dark eyes before source generation.

## Batch 2 - Camera and surface coordinate mapping

- [ ] Verify world-axis convention.
- [ ] Verify camera-forward direction.
- [ ] Build a camera calibration fixture.
- [ ] Implement image-space to camera-space mapping.
- [ ] Implement camera-space to object-local mapping.
- [ ] Add sphere surface placement helper.
- [ ] Add surface-normal alignment for eye features.
- [ ] Add depth/embedding control.
- [ ] Add tests for front, side, and three-quarter views.

**Acceptance:** features are placed on the visible front surface and do not drift to the top of the object due to coordinate confusion.

## Batch 3 - Complexity classifier and fast-path router

- [ ] Implement C0-C4 complexity classes.
- [ ] Add feature-count and structural-complexity signals.
- [ ] Add route selection.
- [ ] Add explicit reasons for route choice.
- [ ] Prevent C0/C1 from invoking advanced operations by default.
- [ ] Add regression tests for mascot, Rathalos, and mechanical assembly.

**Acceptance:** mascot routes to C1 fast path; Rathalos routes to advanced organic planning.

## Batch 4 - Deterministic simple-shape pattern library

- [ ] Create sphere-with-eyes recipe.
- [ ] Create sphere-with-mouth recipe.
- [ ] Create simple head recipe.
- [ ] Add parameterized body scale and feature layout.
- [ ] Add material presets.
- [ ] Add camera presets.
- [ ] Validate recipes against actual DSL parser.
- [ ] Add deterministic output tests.
- [ ] Add recipe versioning.

**Acceptance:** the mascot can be generated without inventing unsupported syntax or invoking an advanced sculpt pipeline.

## Batch 5 - Pipeline performance instrumentation

- [ ] Add per-stage timers.
- [ ] Add tool-call counters.
- [ ] Add render and refinement counters.
- [ ] Add structured run report.
- [ ] Add p50/p90/p95 benchmark aggregation.
- [ ] Separate remote model latency from kernel latency.
- [ ] Add optional debug trace for slow runs.

**Acceptance:** every benchmark identifies where time is spent.

## Batch 6 - Fast-path orchestration and caching

- [ ] Consolidate redundant reasoning calls.
- [ ] Reuse validated reference specs.
- [ ] Reuse deterministic recipes.
- [ ] Add stable cache keys.
- [ ] Add correct cache invalidation.
- [ ] Avoid duplicate inspect/evaluate/render calls.
- [ ] Parallelize independent checks where safe.
- [ ] Keep C1 prompts and payloads compact.

**Acceptance:** measured latency improves without reducing visual or structural quality.

## Batch 7 - Visual comparison and targeted repair

- [ ] Match camera framing to reference.
- [ ] Compare object masks/silhouette.
- [ ] Compare dominant and feature colors.
- [ ] Compare feature centers and relative sizes.
- [ ] Compare feature orientation.
- [ ] Produce targeted repair instructions.
- [ ] Add early stopping.
- [ ] Keep a best-known-good source checkpoint.

**Acceptance:** the system fixes the actual mismatch rather than regenerating the whole asset unnecessarily.

## Batch 8 - Benchmark and release gate

- [ ] Run mascot benchmark repeatedly.
- [ ] Run Rathalos benchmark.
- [ ] Run mechanical assembly benchmark.
- [ ] Compare baseline and optimized latency.
- [ ] Compare baseline and optimized visual quality.
- [ ] Verify determinism.
- [ ] Verify export integrity.
- [ ] Verify no unsupported DSL features were introduced.
- [ ] Document regressions and known limitations.

**Acceptance:** performance gains are measurable and quality does not regress.

# 13. Test Strategy

## 13.1 Unit tests

- Color role assignment.
- Feature count.
- Image coordinate normalization.
- Camera mapping.
- Sphere surface placement.
- Eye orientation.
- Complexity classification.
- Route selection.
- Cache key stability.
- Early stopping.
- Targeted repair selection.

## 13.2 Integration tests

- Reference image → specification.
- Specification → geometry plan.
- Geometry plan → `.sculpt` source.
- Source → inspect/evaluate.
- Evaluated geometry → render.
- Render → comparison.
- Comparison → repair or pass.
- Final output → report.

## 13.3 Performance tests

Run each benchmark at least 20 times in the same environment after warm-up. Report:

- p50 latency.
- p90 latency.
- p95 latency.
- Mean latency.
- Failure rate.
- Number of tool calls.
- Number of render passes.

Do not compare runs across materially different machines or kernel versions without recording those differences.

# 14. Operational Rules for Angelo

1. Understand the reference before writing geometry.
2. Never infer a feature's world-space height directly from its vertical image coordinate.
3. Never reverse body and feature colors due to source ordering.
4. Never add ears, horns, or other features not supported by the reference.
5. Never use high polygon count to compensate for incorrect interpretation.
6. Never run advanced sculpting operations on a simple asset without a reason.
7. Never run repeated render passes without a new question being tested.
8. Never regenerate the whole model when a local change is sufficient.
9. Never claim a performance improvement without benchmark evidence.
10. Never claim topology or kernel capabilities that have not been verified.
11. Always retain a known-good source before refinement.
12. Always report remaining uncertainty and unsupported requirements.

# 15. Definition of Done

The enhancement is complete when:

- The mascot is interpreted correctly as a white sphere with two dark oval eyes.
- The eyes are placed on the front surface with correct relative size and tilt.
- No unintended ear-like protrusions appear.
- The mascot uses the C1 fast path.
- No unnecessary remesh/subdivision or expensive geometry operation is invoked.
- The pipeline records stage-level latency and tool-call counts.
- The model passes visual and structural validation.
- The system stops after passing rather than continuing unnecessary refinement.
- The C1 latency target is met in the agreed benchmark environment, or the remaining bottleneck is explicitly documented.
- Rathalos still routes through the advanced organic modeling path.
- Mechanical assets retain legitimate separate geometry.
- Existing Sculpt Kernel behavior remains deterministic and backward-compatible.

# 16. Recommended First Sprint

Do not start by changing every subsystem.

The first sprint should deliver these five items:

1. **Baseline trace:** measure one mascot run from input to final output.
2. **Reference spec:** produce the correct structured interpretation of the mascot.
3. **Coordinate calibration:** prove which axis is camera-facing and place the eyes on the sphere surface.
4. **C1 fast path:** generate the mascot with a minimal deterministic recipe.
5. **Benchmark report:** compare latency, render count, tool-call count, and visual correctness against the baseline.

This sprint should answer two questions with evidence:

- Can Angelo understand this simple reference correctly before modeling?
- Can Angelo produce and validate it substantially faster without sacrificing correctness?

---

## Final engineering principle

**Angelo must not spend more computation than the asset requires, and it must not spend less reasoning than accuracy requires.**

Simple assets need fast, precise construction. Complex organic assets need deeper structural planning. Both need reference-aware validation.

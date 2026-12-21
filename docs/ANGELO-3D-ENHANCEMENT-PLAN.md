# ANGELO 3D ENHANCEMENT PLAN
## Detailed Architecture, Technical Specifications, Implementation Roadmap, and Acceptance Criteria

**Project:** Angelo (`yui-angelo`)  
**Architecture decision:** Sculpt Kernel only  
**Visual targets:** Stylized + Realistic  
**Reference input:** Single-image + Multi-view  
**Document status:** Implementation specification / proposed target architecture  
**Version:** 1.0  
**Date:** 21 December 2026

---

# 0. Executive Summary

This document defines an actionable enhancement plan for Angelo, the 3D modeling agent. The objective is to evolve Angelo from a procedural 3D asset maker into a reference-aware 3D modeling specialist that can:

1. Accept one or more reference images.
2. Analyze the visible object, its parts, proportions, silhouette, colors, and apparent materials.
3. Produce a structured reconstruction manifest with confidence and uncertainty annotations.
4. Convert that manifest into a part-based modeling plan.
5. Build the model using the existing Sculpt Kernel and its `.sculpt` DSL.
6. Inspect, evaluate, and render the generated asset.
7. Compare the render with the supplied reference from corresponding viewpoints.
8. Refine the source and repeat validation.
9. Deliver a reproducible `.sculpt` source, `.glb`, `.png` previews, geometry facts, and a reconstruction report.

The selected architecture is **Sculpt-only**. Blender, Three.js, and external modeling engines are not part of the production geometry path. The existing Sculpt Kernel remains the sole geometry engine.

The project supports two visual profiles:

- **Stylized:** intentionally simplified, exaggerated, rounded, graphic, or low-poly forms.
- **Realistic:** physically plausible proportions, construction, component placement, and material intent.

It supports two reconstruction modes:

- **Single-image reconstruction:** infer plausible unseen geometry from one image and explicitly record uncertainty.
- **Multi-view reconstruction:** reconcile front, side, rear, and other views to produce more constrained geometry.

Important limitation: the current kernel supports primitive geometry, Boolean operations, transforms, placement, repetition, flat PBR material parameters, hierarchy, and camera/render settings. It does not currently support native UVs, texture maps, configurable lights, bevel, bones, skinning, or animation. This plan treats those as future kernel capabilities, not as existing DSL features.

A successful first milestone does not require every advanced surface feature. It must establish a reliable image-to-model workflow with measurable geometry quality, multi-angle validation, and an honest quality gate.

---

# 1. Existing System Baseline

## 1.1 Angelo's current role

Angelo is the 3D sculptor persona in the Yui system. Its primary output is procedural source code in `.sculpt`, evaluated deterministically by the Sculpt Kernel into:

- `.glb` asset
- `.png` render
- Geometry facts

The existing operating principles are:

- Inspect before building.
- Make edits in the source DSL, not directly in generated output files.
- Use Y-up coordinates.
- Use meters as the unit.
- Anchor models from the bottom unless the object requires another explicit convention.
- Inspect after evaluation.
- Do not silently ignore warnings.
- Preserve deterministic evaluation and preview/export consistency.

## 1.2 Existing tools

The current persona toolset includes:

- `asset3d_inspect`
- `asset3d_eval`
- `asset3d_render`
- File tools: `read_file`, `write_file`, `search_files`, `doc_read`, `attach_artifact`
- Diagram and task tools
- Skills tools

The implementation must confirm the current tool schemas and actual runtime behavior before changing any contracts. Do not assume undocumented parameters or return fields.

## 1.3 Existing Sculpt DSL capabilities

The current DSL supports the following groups:

| Group | Existing capability |
|---|---|
| Primitives | `box`, `cyl` (including taper via `r2`), `sphere`, `torus`, `revolve`, `extrude` |
| Boolean | `+` add, `-` subtract, `*` intersect |
| Transform | `.move`, `.rot`, `.scale`, `.mirror` |
| Placement | `.on(part, face, gap, dx, dz)` |
| Repetition | `.repeat(n, r, a0)` radial and `.repeat(n, dy)` linear |
| Material | `mat color= metal= rough= emissive= alpha= name=` |
| Structure | `pivot`, `parent` |
| Reuse | Reuse named parts as terms |
| Rendering | `render w= h= bg= az= el= gap=` |

The Boolean evaluation order is left-to-right per part. The kernel's preview and export paths are intended to be identical and deterministic.

## 1.4 Unsupported DSL vocabulary

The following words are reserved or proposed but are not implemented in the current kernel. They must not be used as if they already work:

- `light`
- `anim`
- `tex`
- `uv`
- `bone`
- `skin`

The following additional directives proposed by this plan are also **not existing features** until implemented and tested:

- `bevel`
- `smooth`
- `subdivide`

Never write these directives into production `.sculpt` files before their parser, evaluator, exporter, and tests are complete.

## 1.5 Existing bundled craft skills

Current 3D-related knowledge includes:

- `3d-metal-material`
- `3d-wood-material`
- `3d-cloth-material`
- `3d-paper-material`
- `3d-high-resolution-textures`
- `control-camera-lenses`
- `light-a-threejs-workspace`
- `3d-sky-background`

Recommended skills include:

- `3d-modular-buildings`
- `model-retro-consoles`
- `3d-ultra-realistic-water`
- `rig-modular-characters`

Some bundled skills teach techniques that exceed current kernel capabilities, such as UV maps, normal maps, environment maps, anisotropy, and advanced Three.js materials. Those skills may inform design decisions, but Angelo must not claim those effects are rendered by the current Sculpt Kernel.

---

# 2. Product Goals and Non-Goals

## 2.1 Primary goals

### G1 - Reference-driven modeling
Given image references and a user request, Angelo can create a structured interpretation and a 3D model that preserves the most important visible characteristics.

### G2 - Part-based construction
Complex objects are decomposed into meaningful parts with stable identifiers, parent relationships, and independent refinement targets.

### G3 - Multi-view consistency
When multiple reference views are supplied, the generated model must be consistent across all supplied views, not merely match one camera.

### G4 - Two visual profiles
The modeling planner can use Stylized or Realistic construction strategies without changing the underlying engine.

### G5 - Measurable quality
The system records geometry validity, visual comparison results, confidence, assumptions, and unresolved issues.

### G6 - Reproducibility
The final `.sculpt` source can be evaluated again to reproduce the asset under the same kernel version and inputs.

## 2.2 Non-goals for the first release

The first release does not promise:

- Automatic recovery of exact hidden geometry from one image.
- Exact physical dimensions without a known scale reference.
- Photorealistic surface appearance while texture maps and advanced lighting are unavailable.
- Human-grade organic sculpting from arbitrary photographs using only the current primitive/Boolean DSL.
- Rigging, skinning, or animation.
- CAD-grade tolerances or manufacturing certification.
- Automatic generation of perfect topology for every downstream use.

## 2.3 Meaning of “Realistic” in this plan

Before texture and lighting upgrades, Realistic means:

- Plausible proportions.
- Convincing component construction.
- Correct large-scale silhouette.
- Sensible thickness and assembly.
- Appropriate material color and basic metalness/roughness values.
- Detailed geometry where the kernel can represent it.

It does **not** mean physically photorealistic rendering. The product UI and reports must distinguish “realistic geometry” from “photorealistic appearance.”

---

# 3. Architecture Overview

## 3.1 High-level pipeline

```mermaid
flowchart TD
    A["User request + reference images"] --> B["Reference Analyzer"]
    B --> C["Reference Manifest"]
    C --> D["Reconstruction Planner"]
    D --> E["Part-based Modeling Plan"]
    E --> F["Sculpt Source Builder"]
    F --> G["asset3d_inspect"]
    G --> H{"Geometry acceptable?"}
    H -->|No| I["Source correction"]
    I --> F
    H -->|Yes| J["asset3d_eval"]
    J --> K["Multi-angle rendering"]
    K --> L["Visual Comparator"]
    L --> M{"Quality gate passed?"}
    M -->|No| N["Refinement planner"]
    N --> F
    M -->|Yes| O["Export validation"]
    O --> P["Final package + report"]
```

## 3.2 Layer responsibilities

| Layer | Responsibility | Must not do |
|---|---|---|
| Input layer | Collect user prompt and image references | Guess missing images |
| Visual intelligence | Describe visible evidence and uncertainty | Claim unseen geometry is known |
| Manifest layer | Store normalized observations | Store untraceable assumptions as facts |
| Planning layer | Choose parts, geometry strategies, dimensions | Emit unsupported DSL |
| Builder | Generate valid `.sculpt` source | Modify generated GLB directly |
| Kernel tools | Inspect, evaluate, render | Hide errors or warnings |
| Comparator | Compare reference and render | Treat one metric as universal truth |
| Refinement | Prioritize source changes | Change unrelated parts unnecessarily |
| Quality gate | Decide pass, conditional pass, or fail | Pass critical defects silently |
| Delivery | Package outputs and report | Claim unsupported photorealism |

## 3.3 Recommended module structure

This is a proposed target structure. Adapt to the repository's existing conventions before creating directories.

```text
packages/
├── personas/
│   └── yui-angelo/
│       ├── PERSONA.md
│       ├── skills.yaml
│       └── toolsets.yaml
│
├── skills/
│   ├── sculpt-studio/
│   ├── 3d-reference-analysis/
│   ├── 3d-image-reconstruction/
│   ├── 3d-geometry-planning/
│   ├── 3d-advanced-modeling/
│   ├── 3d-material-engineering/
│   ├── 3d-quality-control/
│   ├── 3d-visual-comparison/
│   └── 3d-professional-rendering/
│
├── sculpt/
│   └── src/
│       ├── parse.ts
│       ├── eval.ts
│       ├── geometry/
│       ├── materials/
│       ├── textures/
│       ├── lighting/
│       └── diagnostics/
│
└── features/
    └── reference-reconstruction/
        ├── types.ts
        ├── analyzer.ts
        ├── manifest-validator.ts
        ├── planner.ts
        ├── geometry-strategy.ts
        ├── source-builder.ts
        ├── view-planner.ts
        ├── comparator.ts
        ├── refinement-planner.ts
        ├── quality-gate.ts
        └── report.ts
```

Do not create a parallel architecture if the repository already has an equivalent module. Prefer extending existing boundaries over duplicating functionality.

---

# 4. Core Data Contracts

All modules must exchange typed, validated data. The schemas below are proposed contracts and must be adapted to the repository's TypeScript and validation conventions.

## 4.1 Common identifiers

Use stable IDs for references, views, parts, materials, and issues. IDs must remain stable across refinement iterations whenever the logical component remains the same.

```ts
type ReferenceId = string;
type ViewId = string;
type PartId = string;
type MaterialId = string;
type IssueId = string;

type VisualProfile = "stylized" | "realistic";
type ReconstructionMode = "single_image" | "multi_view";
type ConfidenceLevel = "high" | "medium" | "low";
type EvidenceKind = "observed" | "inferred" | "user_specified";
```

## 4.2 Reference manifest

The manifest is the normalized description of the input images and observed object.

```ts
interface ReferenceManifest {
  schemaVersion: "1.0";
  referenceId: ReferenceId;
  mode: ReconstructionMode;
  requestedProfile: VisualProfile | "auto";
  selectedProfile: VisualProfile;
  object: {
    label: string;
    category: string;
    description: string;
    styleNotes: string[];
  };
  views: ReferenceView[];
  estimatedDimensions?: DimensionEstimate;
  parts: ReferencePart[];
  materials: ReferenceMaterial[];
  constraints: ReconstructionConstraint[];
  uncertainties: ReconstructionUncertainty[];
  sourceNotes: string[];
}
```

### Reference view

```ts
interface ReferenceView {
  id: ViewId;
  imageAssetId: string;
  viewType:
    | "front"
    | "front_three_quarter"
    | "side"
    | "rear"
    | "top"
    | "bottom"
    | "detail"
    | "unknown";
  cameraNotes?: string;
  visiblePartIds: PartId[];
  occludedPartIds: PartId[];
  confidence: ConfidenceLevel;
}
```

### Dimension estimate

```ts
interface DimensionEstimate {
  widthM?: number;
  heightM?: number;
  depthM?: number;
  scaleBasis:
    | "user_provided"
    | "known_reference_object"
    | "estimated_from_image"
    | "unknown";
  confidence: ConfidenceLevel;
  notes: string[];
}
```

All dimensions in the kernel use meters. If the real-world scale is unknown, the planner may use normalized proportions and choose a convenient model height, but it must mark the scale as estimated or unknown.

### Reference part

```ts
interface ReferencePart {
  id: PartId;
  name: string;
  parentId?: PartId;
  semanticType: string;
  visibleInViews: ViewId[];
  shapeHypotheses: ShapeHypothesis[];
  relativeBounds?: {
    min: [number, number, number];
    max: [number, number, number];
  };
  importance: "critical" | "high" | "medium" | "low";
  evidence: EvidenceKind;
  confidence: ConfidenceLevel;
  notes: string[];
}
```

### Shape hypothesis

```ts
interface ShapeHypothesis {
  primitive:
    | "box"
    | "cylinder"
    | "sphere"
    | "torus"
    | "revolve"
    | "extrude"
    | "composite"
    | "unknown";
  confidence: ConfidenceLevel;
  parameters?: Record<string, number | string | boolean>;
  rationale: string;
}
```

The `parameters` object is planning metadata. It is not passed directly to the Sculpt parser unless translated by a validated builder.

### Material observation

```ts
interface ReferenceMaterial {
  id: MaterialId;
  partIds: PartId[];
  appearance: string;
  baseColorHex?: string;
  metallicEstimate?: number;
  roughnessEstimate?: number;
  confidence: ConfidenceLevel;
  evidence: EvidenceKind;
  limitations: string[];
}
```

Material estimates from an image are approximate. Lighting, color grading, exposure, and camera processing can distort apparent base color and roughness.

### Uncertainty

```ts
interface ReconstructionUncertainty {
  id: string;
  subjectId: string;
  description: string;
  reason:
    | "not_visible"
    | "occluded"
    | "perspective_ambiguity"
    | "insufficient_resolution"
    | "unknown_scale"
    | "conflicting_views"
    | "material_ambiguity";
  impact: "high" | "medium" | "low";
  suggestedResolution?: string;
}
```

## 4.3 Modeling plan

```ts
interface ModelingPlan {
  schemaVersion: "1.0";
  referenceId: ReferenceId;
  profile: VisualProfile;
  modelingUnits: "meters";
  coordinateSystem: "Y_UP";
  anchor: "bottom";
  parts: PlannedPart[];
  materials: PlannedMaterial[];
  renderViews: PlannedRenderView[];
  assumptions: string[];
  unsupportedRequirements: string[];
  estimatedComplexity: "low" | "medium" | "high" | "very_high";
}
```

```ts
interface PlannedPart {
  id: PartId;
  name: string;
  parentId?: PartId;
  sourceReferencePartIds: PartId[];
  geometryStrategy:
    | "primitive"
    | "boolean_composite"
    | "revolve_profile"
    | "extruded_profile"
    | "repeated_detail"
    | "mirrored_pair"
    | "layered_approximation";
  primitivePlan: Array<{
    type: "box" | "cyl" | "sphere" | "torus" | "revolve" | "extrude";
    purpose: string;
    estimatedBounds?: {
      min: [number, number, number];
      max: [number, number, number];
    };
  }>;
  importance: "critical" | "high" | "medium" | "low";
  refinementPriority: number;
  materialId?: MaterialId;
  notes: string[];
}
```

## 4.4 Comparison report

```ts
interface ComparisonReport {
  schemaVersion: "1.0";
  referenceId: ReferenceId;
  iteration: number;
  profile: VisualProfile;
  views: ViewComparison[];
  aggregateScores: {
    silhouette: number;
    proportions: number;
    majorGeometry: number;
    componentPlacement: number;
    details: number;
    colorAndMaterial: number;
    overall: number;
  };
  confidence: number;
  issues: ComparisonIssue[];
  recommendation: "pass" | "refine" | "manual_review";
}
```

Scores use a normalized 0-100 scale. A score is only valid if the corresponding comparison was actually performed. Missing metrics must be represented as unavailable, not as zero or a fabricated value.

---

# 5. Reference Analysis System

## 5.1 Analyzer responsibilities

The Reference Analyzer converts visual input into evidence-backed observations.

It must identify:

1. Object category and likely function.
2. Main silhouette.
3. Major components.
4. Component boundaries.
5. Relative proportions.
6. Symmetry and repeated structures.
7. Visible surfaces and occlusion.
8. Color regions.
9. Apparent material categories.
10. Camera/view direction.
11. Ambiguous or unseen areas.

## 5.2 Evidence discipline

Every important observation must be classified as one of:

- **Observed:** directly visible in an input image.
- **Inferred:** plausible interpretation based on visible evidence.
- **User-specified:** explicitly provided by the user.

Examples:

| Statement | Evidence |
|---|---|
| “The front has two circular lenses.” | Observed |
| “The rear likely contains a service panel.” | Inferred |
| “Make the object 30 cm tall.” | User-specified |

Do not silently convert an inference into an observation.

## 5.3 Single-image mode

Single-image mode must:

1. Determine the visible view direction.
2. Detect perspective distortion where possible.
3. Estimate the main silhouette.
4. Estimate relative width and height.
5. Identify visible parts and occlusions.
6. Propose plausible depth.
7. Mark all unseen surfaces as uncertain.
8. Build a coherent 3D interpretation without claiming exact recovery.

Recommended modeling behavior:

- Prioritize visible silhouette and visible component placement.
- Use simple, plausible rear geometry when unseen.
- Avoid adding decorative or mechanical details without evidence unless required for structural plausibility.
- Keep hidden geometry conservative.
- Record assumptions in the final report.

## 5.4 Multi-view mode

Multi-view mode must:

1. Classify each image by view.
2. Detect duplicate or near-duplicate views.
3. Match the same semantic parts across views.
4. Reconcile conflicting proportions.
5. Estimate depth from side and three-quarter views.
6. Cross-check symmetry.
7. Build a common part coordinate system.
8. Identify surfaces still unseen in every view.

If views conflict, do not average blindly. Record the conflict, estimate which view is more informative for the disputed dimension, and lower confidence.

## 5.5 Image preparation

Before analysis, preserve the original image and create analysis copies if required.

Recommended preparation metadata:

- Original dimensions.
- Aspect ratio.
- Color mode.
- Alpha/transparency presence.
- Crop rectangle, if any.
- Image orientation.
- File identifier.

Do not discard the original image. Crops and resized images must retain a mapping to the original coordinate system so that observations can be traced back to the source.

## 5.6 Profile selection

Automatic selection should consider:

| Signal | Stylized tendency | Realistic tendency |
|---|---|---|
| Exaggerated proportions | Strong | Weak |
| Simplified shapes | Strong | Weak |
| Flat graphic colors | Strong | Variable |
| Real-world product details | Weak | Strong |
| Mechanical construction | Variable | Strong |
| Cartoon facial features | Strong | Weak |
| Low-poly visual language | Strong | Weak |

If confidence is low, choose the profile that best follows the user's explicit instruction. If there is no instruction, select the most conservative interpretation and record why.

---

# 6. Geometry Planning and Construction

## 6.1 Part decomposition

Every non-trivial object should be split into semantic parts.

Example: robot

```text
robot_root
├── head
│   ├── head_shell
│   ├── eye_left
│   ├── eye_right
│   └── antenna
├── torso
│   ├── torso_shell
│   ├── chest_panel
│   └── core
├── arm_left
│   ├── shoulder_left
│   ├── upper_arm_left
│   ├── forearm_left
│   └── hand_left
├── arm_right
│   └── mirrored or independently planned parts
└── legs
    ├── leg_left
    └── leg_right
```

Part IDs must be stable and descriptive. Avoid generic IDs such as `part1`, `part2`, and `shape7`.

## 6.2 Part importance

Use four levels:

- **Critical:** defines the object's identity or silhouette.
- **High:** strongly affects recognition or construction.
- **Medium:** visible secondary component.
- **Low:** small decorative detail.

The refinement planner must prioritize critical and high-importance parts.

## 6.3 Geometry strategy selection

| Visual requirement | Preferred existing strategy |
|---|---|
| Blocky body | `box` |
| Rounded mass | `sphere` or composed primitives |
| Pipe or shaft | `cyl` |
| Ring or rim | `torus` |
| Tapered shaft | `cyl` with `r2` |
| Rotationally symmetric profile | `revolve` |
| Custom planar footprint | `extrude` |
| Repeated holes or bolts | `.repeat` |
| Symmetrical counterpart | `.mirror` |
| Attached component | `.on` and/or hierarchy |
| Cutout or cavity | Boolean subtraction |
| Intersecting form | Boolean intersection |

Use the simplest strategy that achieves the intended silhouette and construction. More primitives do not automatically mean better quality.

## 6.4 Geometry pattern library

Create reusable, tested `.sculpt` source patterns for:

### Mechanical patterns
- Bolt head approximation
- Screw head approximation
- Circular fastener
- Hinge
- Joint
- Shaft collar
- Vent grille
- Panel recess
- Mechanical ring
- Pipe connector
- Handle
- Wheel assembly

### Product patterns
- Beveled-looking box approximation
- Control knob
- Button
- Display frame
- Enclosure seam
- Rubber foot
- Connector port
- Label plate

### Character patterns
- Eye assembly
- Ear
- Antenna
- Shoulder joint
- Hand/finger approximation
- Foot/boot
- Armor plate
- Mouth and facial panel

Each pattern must include:

- Pattern ID and version.
- Intended use.
- Parameters.
- Source snippet.
- Expected bounds.
- Material assumptions.
- Known limitations.
- A preview render.
- Regression test.

Patterns must use only currently supported DSL constructs.

## 6.5 Coordinate and scale conventions

Maintain the current conventions:

- Y-up.
- Meters.
- Bottom-anchored by default.
- Consistent local axes per part.
- Explicit pivot when a part needs a meaningful rotation origin.
- Explicit parent relationships for assemblies.

The planner must define a root coordinate frame and document the forward direction. Do not assume all reference images use the same front direction.

## 6.6 Modeling complexity budget

Before construction, estimate complexity:

| Level | Typical object | Strategy |
|---|---|---|
| Low | Simple cup, cube, basic prop | Few primitives |
| Medium | Chair, lamp, simple robot | Part-based assembly |
| High | Detailed machine, vehicle prop | Many parts, Boolean details |
| Very high | Dense organic character or intricate product | State limitations, prioritize silhouette, consider scope reduction |

The complexity budget should cap:

- Number of semantic parts.
- Number of primitives.
- Boolean operation count.
- Repeated detail count.
- Number of refinement iterations.

These are configurable limits, not universal constants. Establish initial defaults from profiling the current kernel and adjust based on runtime and quality tests.

---

# 7. Visual Profiles

## 7.1 Stylized profile

### Objectives
- Clear and recognizable silhouette.
- Intentional proportions.
- Controlled simplification.
- Clean shapes.
- Strong color separation.
- Details only where they improve recognition.

### Rules
1. Preserve distinctive reference features.
2. Exaggerate only when the reference or user requests it.
3. Use coherent shape language.
4. Avoid accidental complexity.
5. Prefer clean component transitions.
6. Keep repeated details aligned.
7. Use a limited, intentional material palette.

### Quality priorities
1. Silhouette.
2. Proportion and character.
3. Main component placement.
4. Color blocking.
5. Secondary details.

## 7.2 Realistic profile

### Objectives
- Plausible dimensions and thickness.
- Believable construction.
- Correct assembly relationships.
- Appropriate edge treatment.
- Material distinctions.
- Mechanically plausible details.

### Rules
1. Avoid paper-thin parts unless the object requires them.
2. Use consistent wall and component thickness.
3. Separate materials when the real object uses different materials.
4. Add seams and fasteners only when supported by the reference or necessary to explain assembly.
5. Avoid arbitrary decorative details.
6. Check the object from multiple angles.
7. Use geometry to communicate construction, not merely surface decoration.

### Current-kernel limitation
Until bevel, UV, texture, and advanced lighting are implemented, the Realistic profile can improve geometric realism but cannot guarantee photorealistic surface rendering.

---

# 8. Sculpt Kernel Engineering Roadmap

Kernel features must be implemented as engine work, not simulated by writing unsupported DSL syntax.

## 8.1 Kernel feature priority

| Priority | Feature | Purpose | Dependencies |
|---|---|---|---|
| P0 | Boolean robustness | Reliable complex assemblies | Existing evaluator |
| P0 | Geometry diagnostics | Detect invalid or suspicious geometry | Inspect/eval facts |
| P0 | Primitive tessellation controls | Better curved forms | Primitive generation |
| P1 | Bevel/fillet | Realistic edge treatment | Mesh representation |
| P1 | Smoothing/normals | Better surface shading | Mesh normals/export |
| P1 | Configurable lighting | Better render control | Renderer |
| P2 | UV projection | Texture coordinates | Mesh topology |
| P2 | Texture maps | Surface detail | UV + material/export |
| P2 | Subdivision | Smooth complex surfaces | Topology |
| P3 | Animation | Time-based motion | Transform hierarchy |
| P3 | Bones/skin | Deformation rigs | Mesh weights/export |

This priority order may be adjusted after inspecting the current kernel internals and performance characteristics.

## 8.2 Boolean robustness

Before adding more modeling features, test:

- Coplanar faces.
- Near-zero thickness.
- Tangential intersections.
- Very small and very large scale ratios.
- Nested subtraction.
- Repeated Boolean operations.
- Disconnected result components.
- Degenerate triangles.
- Non-manifold output.
- Determinism under repeated evaluation.

For each failure, preserve a minimal reproducible `.sculpt` fixture.

## 8.3 Bevel/fillet design

Proposed API concept only:

```text
# Illustrative proposal; not valid until implemented.
part panel = box w=... h=... d=...
  .bevel(width=0.02, segments=3)
```

Before implementing, decide:

- Is bevel a primitive-level modifier or mesh-level operation?
- Is width absolute or relative?
- How are corners and Boolean edges treated?
- What happens when width exceeds local feature size?
- How are normals generated?
- How does the feature behave during export?
- Does the renderer use the same resulting geometry as the exporter?

Acceptance criteria:

- No self-intersections introduced in supported cases.
- Deterministic output.
- Preview/export geometry parity.
- Explicit warnings for unsupported or clamped cases.
- Regression fixtures for convex, concave, and Boolean-generated edges.

## 8.4 Smoothing and normals

Proposed concepts:

- Flat shading.
- Smooth shading.
- Angle-based normal splitting.
- Explicit normal validation.

Do not confuse smooth shading with changing the underlying geometry. The API must clearly distinguish surface-normal treatment from geometric subdivision.

## 8.5 Lighting

The current renderer has a fixed three-point setup. The proposed lighting feature should first support deterministic scene-level key, fill, and rim parameters.

Design requirements:

- Stable defaults matching current output as closely as possible.
- Deterministic light placement and intensity.
- Explicit color and intensity units.
- Shadow behavior documented.
- Preview/export consistency.
- No hidden environment dependency.

HDRI and environment maps should be a later phase if the software renderer can support them reliably.

## 8.6 UV and texture architecture

Do not implement texture maps before deciding the mesh and UV data model.

Recommended sequence:

1. Define mesh vertex and face identity.
2. Define UV storage and indexing.
3. Define primitive projection rules.
4. Define UV behavior after Boolean operations.
5. Define texture asset references.
6. Define deterministic texture sampling.
7. Extend GLB export.
8. Add renderer support.
9. Add validation and regression tests.

Initial texture support should be narrow and reliable. Start with a small set of maps:

- Base color.
- Roughness.
- Metallic.
- Normal, only after tangent-space handling is correct.

Procedural texture generation must be deterministic and reproducible.

---

# 9. Reference Comparison System

## 9.1 Comparison stages

The comparison engine should use a staged approach.

### Stage A - Image alignment
- Match reference and render aspect ratio where appropriate.
- Align object bounding regions.
- Match view direction as closely as possible.
- Avoid comparing unrelated crops or camera perspectives.

### Stage B - Silhouette comparison
Possible methods:
- Binary silhouette intersection-over-union (IoU).
- Contour distance.
- Shape overlap after alignment.

Silhouette comparison should be used only when the object/background can be segmented reliably.

### Stage C - Proportion comparison
Compare:
- Width-to-height ratio.
- Depth-to-height ratio when multiple views exist.
- Major component ratios.
- Relative component positions.

### Stage D - Part placement comparison
Compare detected or annotated part centers and relative bounds.

### Stage E - Appearance comparison
Compare:
- Major color regions.
- Material category estimates.
- Detail density.
- Edge and surface appearance.

Do not over-trust pixel-level comparison when lighting and materials differ.

## 9.2 Initial weighted score

Use this as an initial generic profile, then tune per object category.

| Metric | Initial weight |
|---|---:|
| Silhouette | 25% |
| Proportions | 20% |
| Major geometry | 20% |
| Component placement | 15% |
| Details | 10% |
| Color/material | 10% |

Weighted score:

```text
overall =
  silhouette * 0.25 +
  proportions * 0.20 +
  major_geometry * 0.20 +
  component_placement * 0.15 +
  details * 0.10 +
  color_material * 0.10
```

If a metric is unavailable, do not silently assign zero or redistribute weights without documenting the policy. The report must identify which metrics were actually measured.

## 9.3 Profile-specific weights

Stylized assets should generally emphasize silhouette, proportion, and color blocking.

Realistic assets should generally emphasize proportion, major geometry, component placement, and material distinctions.

The weights must be configurable by category. Example categories:

- Character.
- Robot.
- Furniture.
- Consumer product.
- Vehicle.
- Architecture.
- Organic object.
- Mechanical prop.

## 9.4 Confidence is separate from similarity

A model may look similar from the front while its rear geometry is guessed. Therefore report at least:

- Visual similarity.
- Geometry validity.
- Reference confidence.
- Coverage of supplied views.
- Unresolved uncertainty count.

Never collapse these into one number.

---

# 10. Autonomous Refinement Loop

## 10.1 Loop

1. Analyze input.
2. Create manifest.
3. Validate manifest.
4. Generate modeling plan.
5. Generate `.sculpt` source.
6. Run `asset3d_inspect`.
7. Fix structural or syntax issues.
8. Run `asset3d_eval`.
9. Render planned views.
10. Compare renders with references.
11. Rank issues by importance and expected impact.
12. Modify only affected source parts where possible.
13. Re-run inspection, evaluation, and rendering.
14. Apply quality gate.
15. Package final outputs.

## 10.2 Refinement priority

Use this order:

1. Silhouette.
2. Overall proportions.
3. Major geometry.
4. Component placement.
5. Secondary geometry.
6. Small details.
7. Material/color.
8. Presentation/rendering.

Do not refine small bolts while the object's overall proportions are wrong.

## 10.3 Iteration budget

Initial configurable budget:

| Pass | Maximum |
|---|---:|
| Initial construction | 1 |
| Major geometry refinement | 3 |
| Detail refinement | 3 |
| Material refinement | 2 |
| Final validation | 1 |

If the budget is exhausted:

- Stop automatic refinement.
- Preserve the best valid iteration.
- Report remaining defects.
- Identify which defects require more reference information or future kernel features.

## 10.4 Source-diff policy

When refining an existing model:

- Preserve stable part IDs.
- Change only affected parts when possible.
- Produce a concise diff summary.
- Do not rewrite unrelated source sections.
- Re-run validation after every meaningful source change.
- Retain the previous known-good source until the new iteration passes validation.

---

# 11. Quality Gate

## 11.1 Gate outcomes

Use three outcomes:

- **PASS:** all mandatory checks pass and no critical issue remains.
- **CONDITIONAL PASS:** asset is valid and usable, but known non-critical limitations remain.
- **FAIL:** invalid geometry, failed export, missing required output, or critical mismatch remains.

## 11.2 Mandatory checks

### Source
- `.sculpt` parses successfully.
- No unsupported directives.
- Source is saved.
- Source is reproducible.

### Geometry
- `asset3d_inspect` completed.
- Geometry facts are available.
- No unacknowledged critical warning.
- Dimensions and orientation are plausible.
- Part hierarchy is coherent.

### Evaluation/export
- `asset3d_eval` completed.
- GLB exists and is readable by the available validation path.
- Render exists.
- Preview and export behavior are consistent.

### Reference fidelity
- Required reference views have corresponding renders.
- Comparison report exists.
- Critical mismatches are resolved or disclosed.
- Unseen geometry is identified as inferred.

### Delivery
- Final source is included.
- Final GLB is included.
- PNG preview(s) are included.
- Geometry facts are included.
- Reconstruction report is included.

## 11.3 Example quality report

```json
{
  "status": "conditional_pass",
  "visual_similarity": 86,
  "geometry_validity": 100,
  "reference_confidence": 72,
  "view_coverage": {
    "front": "compared",
    "side": "compared",
    "rear": "inferred"
  },
  "issues": [
    {
      "severity": "medium",
      "partId": "rear_panel",
      "description": "Rear panel was inferred because no rear reference was supplied."
    }
  ],
  "outputs": {
    "source": "robot.sculpt",
    "model": "robot.glb",
    "preview": "robot.png"
  }
}
```

This is an illustrative report. Real values must come from actual evaluation results.

---

# 12. Skill Specifications

Every new skill must contain:

- Name.
- Description.
- Category metadata.
- Persona assignment.
- Trigger conditions.
- Required inputs.
- Workflow.
- Output contract.
- Limitations.
- Quality checklist.
- Examples using only supported tools and DSL.
- Attribution and license information where applicable.

## 12.1 `3d-reference-analysis`

**Purpose:** Analyze user-supplied images and produce an evidence-backed reference manifest.

**Triggers:**
- User supplies one or more images and asks for a 3D model.
- User asks to reproduce, recreate, replicate, or model an object from a picture.

**Workflow:**
1. Inventory supplied images.
2. Classify each view.
3. Identify object category and visual style.
4. Identify visible components.
5. Estimate proportions.
6. Identify materials and color regions.
7. Record occlusion and unseen surfaces.
8. Assign evidence and confidence.
9. Produce validated manifest.

**Must not:**
- Claim exact dimensions without scale evidence.
- Treat hidden geometry as observed.
- Invent details as if visible.
- Ignore conflicting views.

## 12.2 `3d-image-reconstruction`

**Purpose:** Convert the manifest into a plausible 3D reconstruction plan.

**Workflow:**
1. Determine single-image or multi-view mode.
2. Resolve view correspondences.
3. Estimate object coordinate frame.
4. Establish scale policy.
5. Define part hierarchy.
6. Estimate bounds.
7. Assign geometry strategies.
8. Define assumptions and uncertainties.
9. Produce modeling plan.

**Must not:**
- Promise exact recovery from ambiguous input.
- Use unsupported kernel features.
- Omit uncertainty annotations.

## 12.3 `3d-geometry-planning`

**Purpose:** Plan part-based construction with the existing Sculpt DSL.

**Workflow:**
1. Read the manifest.
2. Prioritize critical parts.
3. Choose supported primitives and operations.
4. Define dimensions and transforms.
5. Define pivots and parent relationships.
6. Define symmetry and repetition.
7. Estimate complexity.
8. Produce a build order.

## 12.4 `3d-advanced-modeling`

**Purpose:** Improve construction quality for complex assets using supported kernel operations.

**Topics:**
- Primitive composition.
- Boolean planning.
- Revolve and extrude profiles.
- Repeated geometry.
- Mirrored assemblies.
- Layered panel construction.
- Mechanical details.
- Part separation.
- Proportion discipline.
- Geometry simplification.

The skill must explicitly list unsupported operations and provide safe alternatives.

## 12.5 `3d-quality-control`

**Purpose:** Enforce geometric and export validation.

**Workflow:**
1. Inspect source.
2. Run evaluator.
3. Collect facts and warnings.
4. Check dimensions and coordinate conventions.
5. Check part hierarchy.
6. Validate output artifacts.
7. Classify issues.
8. Return gate status.

## 12.6 `3d-visual-comparison`

**Purpose:** Compare reference views with generated renders.

**Workflow:**
1. Match camera/view.
2. Align crops and scale.
3. Compare silhouette.
4. Compare proportions.
5. Compare part placement.
6. Compare color/material appearance where valid.
7. Score available metrics.
8. Report uncertainty and defects.

## 12.7 `3d-material-engineering`

**Purpose:** Select material parameters supported by the current kernel and plan future texture requirements.

**Current supported output:**
- Base color.
- Metalness.
- Roughness.
- Emissive.
- Alpha.
- Material names.

**Future-only knowledge:**
- UV maps.
- Normal maps.
- Roughness maps.
- Metallic maps.
- Anisotropy.
- Environment reflections.

The skill must label future-only features and never put them into current `.sculpt` source.

## 12.8 `3d-professional-rendering`

**Purpose:** Create consistent and informative presentation renders using current camera/render controls.

**Current workflow:**
- Select azimuth and elevation.
- Select image dimensions.
- Select background.
- Render useful angles.
- Preserve reproducible settings.

**Future workflow after kernel upgrades:**
- Configurable lights.
- Environment maps.
- Advanced shadows.
- Texture-aware presentation.

---

# 13. Persona and Toolset Changes

## 13.1 PERSONA.md updates

Add the following behavioral rules:

1. Ask for clarification only when an essential modeling constraint is missing.
2. If images are supplied, analyze them before modeling.
3. Support both single-image and multi-view reconstruction.
4. Choose Stylized or Realistic profile based on user intent and reference evidence.
5. Explicitly record assumptions and uncertainty.
6. Use part-based source organization.
7. Use only supported `.sculpt` syntax.
8. Inspect before evaluation and validate after evaluation.
9. Compare output with reference when reference input exists.
10. Refine the highest-impact mismatch first.
11. Never claim photorealistic appearance when the kernel cannot support it.
12. Deliver source, model, preview, facts, and a concise report.

## 13.2 skills.yaml

Keep `diagram-maker` first if the existing repository convention requires it. Do not disturb the required popup ordering.

Suggested conceptual grouping:

```yaml
bundled:
  - diagram-maker
  - sculpt-studio
  - 3d-reference-analysis
  - 3d-image-reconstruction
  - 3d-geometry-planning
  - 3d-advanced-modeling
  - 3d-quality-control
  - 3d-visual-comparison
  - 3d-metal-material
  - 3d-wood-material
  - 3d-cloth-material
  - 3d-paper-material
  - control-camera-lenses

recommended:
  - 3d-material-engineering
  - 3d-professional-rendering
  - 3d-modular-buildings
  - model-retro-consoles
  - 3d-ultra-realistic-water
  - rig-modular-characters
```

This is a proposed arrangement. Verify actual YAML schema, skill names, token budget, and persona loading behavior before applying it. Do not duplicate existing skills under new names without a migration decision.

## 13.3 Toolset

The Sculpt-only decision means no Blender or Three.js modeling tool should be added to Angelo's production toolset.

Existing tools remain the primary execution interface:

- `asset3d_inspect`
- `asset3d_eval`
- `asset3d_render`
- File read/write/search tools
- Artifact attachment tool

If image analysis is provided by the agent's multimodal input capability, use that capability through the established conversation interface. If the runtime does not expose image pixels to Angelo, the implementation must add a supported image-ingestion/vision path. Do not assume that a filename alone gives the agent visual understanding.

---

# 14. Implementation Batches

The work is split into small, reviewable batches. Each batch must update its task tracking and documentation in the same change set.

## Batch 0 - Repository reconnaissance

**Goal:** Confirm actual repository structure and current contracts before changing code.

Tasks:
- [ ] Read `PERSONA.md`.
- [ ] Read `skills.yaml`.
- [ ] Read `toolsets.yaml`.
- [ ] Read `sculpt-studio/SKILL.md`.
- [ ] Inspect parser and evaluator implementation.
- [ ] Inspect `asset3d_inspect` schema and return type.
- [ ] Inspect `asset3d_eval` schema and return type.
- [ ] Inspect `asset3d_render` schema and return type.
- [ ] Locate existing geometry facts and warnings.
- [ ] Locate existing test fixtures.
- [ ] Run baseline typecheck, tests, lint, and boundary lint.
- [ ] Record current behavior and known defects.

**Deliverables:**
- Baseline report.
- Confirmed module map.
- Tool contract notes.
- Risk list.

**Acceptance criteria:**
- No implementation assumptions remain about undocumented tool fields.
- Baseline checks are recorded.
- No production code changed in this batch.

## Batch 1 - Modeling intelligence and geometry pattern library

**Goal:** Improve modeling quality without requiring major kernel changes.

Tasks:
- [ ] Add `3d-geometry-planning`.
- [ ] Add `3d-advanced-modeling`.
- [ ] Define part naming conventions.
- [ ] Define modeling complexity levels.
- [ ] Create reusable pattern library.
- [ ] Add fixtures for each pattern.
- [ ] Add preview renders for patterns.
- [ ] Add source validity tests.
- [ ] Add stylized and realistic modeling profiles.
- [ ] Update persona instructions.

**Acceptance criteria:**
- Every pattern uses current DSL syntax.
- Every pattern evaluates successfully.
- Pattern bounds and intended use are documented.
- No unsupported directives are emitted.
- At least one stylized and one realistic example are included.

## Batch 2 - Reference manifest and reconstruction planning

**Goal:** Convert images into structured, uncertainty-aware plans.

Tasks:
- [ ] Define TypeScript data contracts.
- [ ] Implement manifest validation.
- [ ] Implement view classification output.
- [ ] Implement evidence classification.
- [ ] Implement confidence and uncertainty fields.
- [ ] Implement single-image planning.
- [ ] Implement multi-view planning.
- [ ] Implement part correspondence records.
- [ ] Implement scale policy.
- [ ] Implement profile selection.
- [ ] Add manifest fixtures and tests.

**Acceptance criteria:**
- Single-image input produces a valid manifest.
- Multi-view input produces a valid manifest with view relationships.
- Unseen geometry is marked as inferred or uncertain.
- Unknown scale is never presented as measured.
- Conflicting views are reported.
- Invalid manifests fail validation with actionable errors.

## Batch 3 - Reference-to-source builder

**Goal:** Translate validated modeling plans into `.sculpt` source.

Tasks:
- [ ] Implement deterministic part ordering.
- [ ] Implement source generation for supported primitives.
- [ ] Implement transform generation.
- [ ] Implement Boolean construction generation.
- [ ] Implement repetition and mirror generation.
- [ ] Implement material generation using supported fields.
- [ ] Implement hierarchy and pivot generation.
- [ ] Add source formatting conventions.
- [ ] Add parser/evaluator integration tests.
- [ ] Add source diff support.

**Acceptance criteria:**
- Same plan and same builder version produce the same source.
- Generated source parses.
- Generated source evaluates.
- Part IDs remain stable across compatible refinements.
- No unsupported DSL terms are generated.
- Builder reports unsupported plan requirements instead of silently omitting them.

## Batch 4 - Geometry kernel reliability and quality

**Goal:** Improve confidence in the geometry produced by current kernel features.

Tasks:
- [ ] Add Boolean edge-case fixtures.
- [ ] Add scale-extreme fixtures.
- [ ] Add degenerate geometry checks.
- [ ] Add non-manifold/watertight diagnostics where supported.
- [ ] Add primitive tessellation tests.
- [ ] Add deterministic output tests.
- [ ] Add preview/export parity tests.
- [ ] Document warning severity.
- [ ] Add geometry quality report.

**Acceptance criteria:**
- Known geometry failure cases are covered by tests.
- Critical warnings block quality-gate pass.
- Repeated evaluation is deterministic under the documented conditions.
- Preview and export use equivalent geometry.

## Batch 5 - Multi-angle rendering and visual comparison

**Goal:** Establish objective reference comparison.

Tasks:
- [ ] Define standard camera/view presets.
- [ ] Implement reference view-to-render mapping.
- [ ] Implement render alignment.
- [ ] Implement silhouette comparison where segmentation is reliable.
- [ ] Implement proportion comparison.
- [ ] Implement part placement comparison.
- [ ] Implement optional color-region comparison.
- [ ] Implement weighted scores.
- [ ] Implement confidence reporting.
- [ ] Add comparison fixtures.

**Acceptance criteria:**
- Every supplied reference view is either compared or explicitly marked unsupported/unavailable.
- Scores are based on actual comparison outputs.
- Unavailable metrics are not fabricated.
- Comparison reports include issue locations and recommended fixes.
- Tests include both stylized and realistic objects.

## Batch 6 - Kernel surface and rendering upgrades

**Goal:** Improve visual quality while retaining Sculpt-only architecture.

Sub-batch 6A: bevel and normals
- [ ] Design bevel data model.
- [ ] Implement parser support.
- [ ] Implement evaluator support.
- [ ] Implement export support.
- [ ] Implement renderer support.
- [ ] Add regression fixtures.
- [ ] Document limitations.

Sub-batch 6B: configurable lighting
- [ ] Design deterministic light model.
- [ ] Implement scene light configuration.
- [ ] Preserve current defaults.
- [ ] Add shadow tests.
- [ ] Add render regression fixtures.

Sub-batch 6C: UV and textures
- [ ] Define mesh topology identity.
- [ ] Define UV data structures.
- [ ] Implement initial UV projection.
- [ ] Define texture asset format.
- [ ] Implement base color map.
- [ ] Implement roughness and metallic maps.
- [ ] Add GLB export support.
- [ ] Add renderer support.
- [ ] Add determinism tests.

Sub-batch 6D: subdivision and advanced geometry
- [ ] Design supported subdivision scheme.
- [ ] Define topology and performance constraints.
- [ ] Implement mesh validation.
- [ ] Add export/render consistency tests.

**Acceptance criteria:**
- Every new directive is parser-tested, evaluator-tested, exporter-tested, and renderer-tested.
- Unsupported combinations produce explicit errors or warnings.
- Existing `.sculpt` files remain backward-compatible unless a documented migration is required.

## Batch 7 - Autonomous refinement and delivery

**Goal:** Make the complete workflow reliable from user input to final package.

Tasks:
- [ ] Implement refinement issue ranking.
- [ ] Implement iteration budget.
- [ ] Implement part-targeted source updates.
- [ ] Preserve last known-good source.
- [ ] Implement quality gate.
- [ ] Implement final report generation.
- [ ] Validate GLB and PNG artifacts.
- [ ] Attach deliverables.
- [ ] Add end-to-end tests.

**Acceptance criteria:**
- The agent can complete a reference-to-model workflow.
- Failed refinements do not overwrite the last known-good asset.
- Iteration stops at configured limits.
- Final report distinguishes measured, inferred, and unavailable data.
- All mandatory artifacts are present for PASS.

---

# 15. End-to-End Test Scenarios

Create a small benchmark set with permission-cleared images or internally generated reference assets.

## Scenario A - Simple stylized object

Example: rounded desk lamp.

Checks:
- Main silhouette.
- Base, stem, and shade decomposition.
- Symmetry/alignment.
- Stylized profile.
- Basic material assignment.

## Scenario B - Stylized robot, single image

Checks:
- Single-view analysis.
- Uncertainty for rear geometry.
- Head/body/limb decomposition.
- Mirrored parts.
- Front and three-quarter comparison.
- Refinement prioritizes proportions.

## Scenario C - Robot, multi-view

Input:
- Front.
- Side.
- Rear.

Checks:
- Part correspondence.
- Depth consistency.
- Rear geometry based on evidence.
- Multi-view camera comparisons.
- Conflicting view reporting.

## Scenario D - Realistic mechanical prop

Example: small industrial enclosure.

Checks:
- Panel thickness.
- Recesses and protrusions.
- Boolean reliability.
- Fastener pattern.
- Component hierarchy.
- Geometry validity.

## Scenario E - Consumer product

Example: handheld device.

Checks:
- Overall proportions.
- Screen and body separation.
- Button placement.
- Edge treatment limitations.
- Material differentiation.
- Front/side/top consistency.

## Scenario F - Ambiguous single photograph

Checks:
- Perspective ambiguity.
- Unknown scale.
- Unseen surface annotations.
- Conservative reconstruction.
- No false claim of exact dimensions.

## Scenario G - Unsupported detail request

Example: complex fabric folds or photorealistic skin using the current kernel.

Checks:
- Angelo explains current limitations.
- It does not invent a texture directive.
- It provides the best supported geometric approximation.
- It labels the result as a limitation or conditional pass.

---

# 16. Metrics and Release Criteria

## 16.1 Functional metrics

Track:

- Percentage of valid manifests.
- Percentage of generated sources that parse.
- Percentage of generated sources that evaluate.
- Percentage of exports that validate.
- Percentage of tasks with all required artifacts.
- Average number of refinement passes.
- Rate of critical geometry warnings.
- Rate of unsupported directive generation (target: zero).

## 16.2 Quality metrics

Track separately:

- Silhouette score.
- Proportion score.
- Part placement score.
- Major geometry score.
- Detail score.
- Color/material score.
- Multi-view consistency.
- Reference confidence.

Do not set a universal release threshold until benchmark results establish a baseline. Define thresholds per asset category and profile.

## 16.3 Release gates

A release may proceed when:

1. All existing regression tests pass.
2. New tests pass.
3. No unsupported DSL output is generated.
4. Determinism is preserved.
5. Preview/export parity is preserved.
6. Quality gate behavior is verified.
7. Documentation and skill metadata are updated.
8. At least one single-image and one multi-view end-to-end scenario pass.
9. Known limitations are documented.

---

# 17. Operational Behavior and User Experience

## 17.1 When a user uploads one image

Angelo should:

1. Confirm what object is being modeled only if the image is ambiguous.
2. Analyze the image.
3. Choose a visual profile or honor the user's explicit profile.
4. State major assumptions briefly.
5. Build a model.
6. Render useful views.
7. Compare the primary view.
8. Refine.
9. Deliver assets and uncertainty report.

Do not force the user to provide multiple images. Single-image reconstruction is a supported mode.

## 17.2 When a user uploads multiple images

Angelo should:

1. Classify the views.
2. Ask for view labels only if classification confidence is low and the ambiguity materially affects geometry.
3. Reconcile proportions.
4. Build a shared model.
5. Compare each available view.
6. Report any views that could not be used.

## 17.3 When a user asks for a style

Explicit style instructions override automatic profile selection unless they conflict with a technical limitation.

Examples:
- “Make this photorealistic” selects Realistic profile and enables all currently available realism features.
- “Make this like a toy figure” selects Stylized profile.
- “Keep the exact proportions but use a cartoon material style” separates geometry fidelity from appearance style.

## 17.4 When the request exceeds the kernel

Angelo must:
- Identify the unsupported requirement.
- Explain its effect on the output.
- Offer the closest supported approximation.
- Avoid pretending the unsupported effect exists.
- Record the limitation in the final report.

---

# 18. Documentation and Repository Hygiene

For every implementation batch, update the relevant project documentation in the same batch.

At minimum, check whether these existing documents need updates:

- `TASKS.md`
- `BATCHES.md`
- `FEATURES.md`
- `docs/PLAN-DIAGRAM-3D.md` or the appropriate 3D planning document
- Skill documentation
- DSL reference documentation
- Test documentation

Keep source files reasonably modular. Follow the repository's existing file-size and boundary lint rules. The current project guidance includes:

```bash
npx turbo run typecheck test lint --force
node scripts/lint-boundaries.mjs
```

Also run the relevant focused tests, including the Sculpt and chat-slash end-to-end suites where applicable. Preserve the convention that `diagram-maker` remains first in the bundled skill popup if that invariant is still enforced by tests.

---

# 19. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Single image lacks depth information | Incorrect hidden geometry | Confidence and uncertainty fields |
| Conflicting multi-view images | Inconsistent model | View reconciliation and conflict report |
| Primitive-only modeling limits organic forms | Simplified result | Scope realistic expectations; improve kernel geometry |
| Boolean instability | Invalid meshes | Edge-case fixtures and diagnostics |
| Unsupported DSL hallucination | Build failure | Builder allowlist and parser validation |
| Visual score over-trusted | False quality claims | Separate similarity, validity, and confidence |
| Texture skill exceeds engine | Misleading output | Capability-aware skill instructions |
| Refinement damages good source | Lost working asset | Last-known-good snapshots |
| Excessive part count | Slow evaluation | Complexity budget |
| Determinism regression | Unreproducible asset | Repeat-evaluation tests |

---

# 20. Suggested First Sprint

Do not start by implementing UVs, textures, lighting, and animation together. First prove the image-to-model loop using existing kernel capabilities.

## Sprint objective

**Given a reference image of a simple stylized or mechanical object, Angelo can produce a valid part-based `.sculpt` source, evaluate it, render multiple views, compare the primary view, and deliver an honest quality report.**

### Sprint tasks

- [ ] Complete Batch 0 reconnaissance.
- [ ] Define manifest and modeling plan types.
- [ ] Write `3d-reference-analysis` skill.
- [ ] Write `3d-geometry-planning` skill.
- [ ] Write `3d-advanced-modeling` skill.
- [ ] Build 5-10 tested geometry patterns.
- [ ] Implement basic source builder.
- [ ] Implement a minimal silhouette/proportion comparison.
- [ ] Implement uncertainty-aware report.
- [ ] Add one stylized end-to-end fixture.
- [ ] Add one realistic mechanical end-to-end fixture.
- [ ] Run regression suite.

### Sprint exit criteria

- Both fixtures produce valid `.sculpt` source.
- Both fixtures evaluate successfully.
- Both fixtures produce GLB and PNG outputs.
- Geometry facts are captured.
- Reference comparison is generated.
- Unseen or estimated geometry is disclosed.
- No unsupported DSL directive is emitted.

---

# 21. Final Technical Decisions

| Area | Decision |
|---|---|
| Main engine | Sculpt Kernel only |
| External modeling engine | Not in scope |
| Source of truth | `.sculpt` source |
| Main export | `.glb` |
| Preview | `.png` |
| Coordinate system | Y-up |
| Units | Meters |
| Default anchor | Bottom |
| Modeling style | Stylized + Realistic |
| Reconstruction | Single image + Multi-view |
| Modeling structure | Part-based |
| Validation | Inspect + Eval + Render + Compare |
| Refinement | Iterative, budgeted, source-based |
| Quality gate | Pass / Conditional Pass / Fail |
| Photorealism | Dependent on future texture and lighting support |

---

# 22. Definition of Done - Angelo Reference-to-3D V1

Angelo Reference-to-3D V1 is complete when:

- [ ] A user can submit one reference image.
- [ ] A user can submit multiple reference images.
- [ ] Angelo can classify views or disclose uncertainty.
- [ ] Angelo can produce a reference manifest.
- [ ] The manifest distinguishes observed, inferred, and user-specified facts.
- [ ] Angelo can choose Stylized or Realistic profile.
- [ ] Angelo can produce a part-based modeling plan.
- [ ] The builder generates only supported `.sculpt` syntax.
- [ ] `asset3d_inspect` runs before evaluation.
- [ ] `asset3d_eval` produces the expected outputs.
- [ ] Multi-angle renders are generated.
- [ ] The system compares relevant renders with reference views.
- [ ] The system prioritizes and performs source-based refinement.
- [ ] A quality gate prevents critical defects from passing silently.
- [ ] The final package contains source, GLB, PNG, geometry facts, and report.
- [ ] All regression and end-to-end tests pass.
- [ ] Existing Sculpt behavior remains deterministic and backward-compatible.

**Final product promise:** Angelo can reconstruct a plausible, structured, reproducible 3D asset from visual references, measure the quality of its result, and clearly disclose what it could not infer. Accuracy improves with better references and with each verified kernel capability.

---

# Appendix A - Example user-to-output workflow

```text
USER:
"Create a 3D model from these three images. Keep the proportions.
Use a realistic style."

ANGELO:
1. Detects three views.
2. Classifies front, side, and rear.
3. Builds the reference manifest.
4. Marks dimensions as estimated unless scale is supplied.
5. Decomposes the object into semantic parts.
6. Selects Realistic profile.
7. Creates a modeling plan.
8. Generates .sculpt source.
9. Runs asset3d_inspect.
10. Fixes structural issues if needed.
11. Runs asset3d_eval.
12. Renders front, side, rear, and three-quarter views.
13. Compares each available view.
14. Refines the highest-impact mismatches.
15. Runs the quality gate.
16. Delivers the final package and report.
```

# Appendix B - Example final delivery report

```text
ANGELO - RECONSTRUCTION REPORT

Asset: Industrial Robot
Profile: Realistic
Input: 3 reference images
Reconstruction: Multi-view

OUTPUTS
- industrial_robot.sculpt
- industrial_robot.glb
- industrial_robot_front.png
- industrial_robot_side.png
- industrial_robot_rear.png
- reconstruction-report.json

VALIDATION
- Source parse: PASS
- Geometry inspection: PASS
- Evaluation: PASS
- GLB export: PASS
- Render generation: PASS
- Determinism check: PASS

REFERENCE COMPARISON
- Front view: compared
- Side view: compared
- Rear view: compared

KNOWN LIMITATIONS
- Small rear fasteners are approximate.
- Surface texture is not available in the current kernel.
- Physical scale is estimated because no scale reference was supplied.

QUALITY GATE
CONDITIONAL PASS

Reason:
The geometry and export are valid. Minor details remain approximate.
```

# Appendix C - Implementation rules that must never be violated

1. Do not use unsupported `.sculpt` directives.
2. Do not edit generated GLB files as the source of truth.
3. Do not claim hidden geometry is observed.
4. Do not claim exact scale without evidence.
5. Do not claim photorealism without the necessary rendering capabilities.
6. Do not pass critical geometry warnings silently.
7. Do not replace a known-good source with an unvalidated refinement.
8. Do not treat a visual similarity score as proof of geometric correctness.
9. Do not let a skill instruct the agent to use unavailable engine features.
10. Do not break determinism or preview/export parity without an explicit, tested architecture decision.


---

# 25. Geometry Unity Intelligence (GUIT) - Unified Geometry vs. Separate Geometry

**Addendum version:** 1.1  
**Priority:** Critical / foundational  
**Applies to:** Reference analysis, geometry planning, source generation, Sculpt Kernel, validation, and refinement

## 25.1 Purpose

Angelo must not treat every visually identifiable body part as an independent geometric object. It must reason about the physical and visual construction of the subject before selecting geometry boundaries.

The central question is not simply “How many parts can I identify?” but “Which regions should form one continuous surface, which regions should remain separate meshes, and which regions should only be logically separate while sharing a continuous final surface?”

This capability is named **Geometry Unity Intelligence (GUIT)**. GUIT is a planning and validation system. It does not mean every asset must become one mesh. It determines the appropriate geometric representation for each region and records why.

## 25.2 Important terminology

Angelo must distinguish:

1. **Semantic part** - a meaningful named region such as torso, neck, head, wing, eye, claw, or tail.
2. **Construction part** - a region used as a convenient intermediate modeling unit.
3. **Mesh object** - an independently stored/rendered geometry object.
4. **Connected component** - a topologically connected region of a mesh.
5. **Continuous surface** - a surface with no unintended visible or topological gap at a junction.
6. **Watertight solid** - a closed volume without boundary holes, where required by the intended asset.
7. **Material region** - an area that may have a different material while remaining part of the same mesh.
8. **Logical hierarchy node** - a named part used for organization, selection, or future articulation; it does not automatically imply a separate mesh.

These terms must not be used interchangeably. A creature can have many semantic parts, a small number of mesh objects, and one or more connected surface components.

## 25.3 Core geometry relationship classes

Every planned part must receive one primary relationship classification relative to its parent or neighboring parts.

| Relationship | Meaning | Typical examples | Default construction intent |
|---|---|---|---|
| `UNIFIED_CONTINUOUS` | Anatomically continuous surface | torso-to-neck, shoulder-to-upper-arm, thigh-to-hip | Build as a continuous volume/surface |
| `UNIFIED_REMESH_CANDIDATE` | Separate blockout volumes intended to fuse | overlapping muscle masses, neck and torso volumes | Fuse/remesh if supported |
| `ATTACHED_SEPARATE` | Distinct object attached to another | horn, tooth, claw, armor plate | Separate geometry, intentional contact |
| `INTERSECTING_SEPARATE` | Independent objects overlap by design | mechanical assemblies, layered armor | Keep separate; define overlap policy |
| `EMBEDDED` | Part is partly or fully embedded | eye socket insert, embedded spike base | Separate object with controlled intersection or fused base |
| `FLEXIBLE_SURFACE` | Thin sheet-like geometry | wing membrane, ear membrane | Dedicated surface strategy |
| `OPEN_OR_SHELL` | Surface intentionally not a closed solid | cloth sheet, thin membrane | Open surface permitted if supported |
| `INDEPENDENT` | No physical attachment | detached accessory, floating effect | Separate object |
| `UNCERTAIN` | Evidence is insufficient | ambiguous hidden junction | Record alternatives; do not guess silently |

The planner must not default every part to `ATTACHED_SEPARATE`.

## 25.4 Geometry Unity decision model

For each candidate junction between two regions, evaluate:

- **Anatomical continuity:** Would these regions normally be one continuous body mass?
- **Surface continuity:** Does the reference show uninterrupted skin, tissue, or material across the junction?
- **Material continuity:** Is the same material apparently continuing across the boundary?
- **Mechanical separability:** Is there a real joint, seam, hinge, connector, or assembly boundary?
- **Silhouette continuity:** Does the junction need a smooth transition to preserve the outer contour?
- **Functional separation:** Does the part need independent selection, movement, replacement, or material assignment?
- **Topology requirement:** Does downstream use require a single connected surface or watertight solid?
- **Kernel capability:** Can the current Sculpt Kernel represent the desired relationship reliably?

### Decision rules

1. If anatomical continuity and surface continuity are both high, prefer `UNIFIED_CONTINUOUS`.
2. If separate blockout volumes represent one continuous tissue mass, use `UNIFIED_REMESH_CANDIDATE`.
3. If there is a visible joint, seam, socket, hinge, or material boundary representing a real construction boundary, consider `ATTACHED_SEPARATE` or `INTERSECTING_SEPARATE`.
4. If the feature is a hard protrusion emerging from a soft body, such as a tooth or horn, keep the protrusion separate when that improves construction and refinement, but ensure its base is embedded or fused convincingly.
5. If a part is thin and sheet-like, do not model it as a thick primitive merely for convenience. Select `FLEXIBLE_SURFACE` and report if the current kernel cannot produce the required shape.
6. If evidence is insufficient, record `UNCERTAIN` and alternatives.
7. If a requested relationship cannot be represented by the current kernel, report a capability gap. Do not generate fake DSL directives.

## 25.5 Proposed data contracts

These are proposed TypeScript contracts, not existing runtime APIs. Validate names and repository conventions during Batch 0.

```ts
type GeometryRelationship =
  | "UNIFIED_CONTINUOUS"
  | "UNIFIED_REMESH_CANDIDATE"
  | "ATTACHED_SEPARATE"
  | "INTERSECTING_SEPARATE"
  | "EMBEDDED"
  | "FLEXIBLE_SURFACE"
  | "OPEN_OR_SHELL"
  | "INDEPENDENT"
  | "UNCERTAIN";

type GeometryRole =
  | "PRIMARY_MASS"
  | "SECONDARY_MASS"
  | "PROTRUSION"
  | "PLATE"
  | "MEMBRANE"
  | "JOINT"
  | "DETAIL"
  | "DECORATION";

type GeometryBoundaryEvidence = {
  anatomicalContinuity: number; // 0..1
  surfaceContinuity: number;    // 0..1
  materialContinuity: number;   // 0..1
  mechanicalSeamEvidence: number; // 0..1
  independentFunction: number;  // 0..1
  silhouetteSensitivity: number; // 0..1
  confidence: number;           // 0..1
  notes: string[];
};

type GeometryNode = {
  id: string;
  semanticName: string;
  role: GeometryRole;
  parentId?: string;
  relationship: GeometryRelationship;
  connectedTo: string[];
  materialRegionId?: string;
  evidence: GeometryBoundaryEvidence;
  constructionOrder: number;
  refinementPriority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  requiredCapabilities: string[];
  unsupportedRequirements: string[];
};

type GeometryUnityPlan = {
  subjectId: string;
  nodes: GeometryNode[];
  intendedMeshGroups: Array<{
    id: string;
    nodeIds: string[];
    intendedConnectivity:
      | "ONE_CONNECTED_SURFACE"
      | "MULTIPLE_CONNECTED_COMPONENTS"
      | "OPEN_SURFACE_ALLOWED"
      | "NOT_APPLICABLE";
    mergeStrategy:
      | "DIRECT_CONSTRUCTION"
      | "BOOLEAN_UNION"
      | "VOXEL_REMESH"
      | "SURFACE_BRIDGE"
      | "KEEP_SEPARATE"
      | "UNRESOLVED";
    reason: string;
    capabilityStatus: "SUPPORTED" | "PARTIAL" | "UNSUPPORTED";
  }>;
  unresolvedJunctions: Array<{
    nodeA: string;
    nodeB: string;
    reason: string;
    alternatives: string[];
  }>;
};
```

Do not make `VOXEL_REMESH`, `SURFACE_BRIDGE`, or any other proposed operation appear in production `.sculpt` source until the Sculpt Kernel implements and tests it.

## 25.6 Hierarchical modeling without geometric fragmentation

Angelo should plan models in three layers:

### Layer A - Semantic anatomy / structure

Contains meaningful named regions: torso, neck, skull, jaw, shoulder, upper arm, forearm, wing membrane, tail, etc. This layer exists for reasoning, selection, reporting, and refinement.

### Layer B - Construction volumes and surfaces

Contains temporary or final construction elements used to form the geometry. Multiple construction volumes may contribute to one final continuous body region.

For example, a torso may be planned from ribcage mass, abdominal mass, shoulder mass, and hip mass. These can be separate blockout volumes initially, but the final intended body surface should not show visible primitive intersections.

### Layer C - Final mesh groups

Defines which geometry is exported together and which remains separate. Grouping must follow topology, material, functional, and downstream requirements.

**Critical rule:** semantic separation does not automatically imply mesh separation. A `neck` and `torso` can remain separate named semantic nodes while being built into one continuous final surface.

## 25.7 Example: Rathalos geometry unity plan

The Rathalos reference should not be represented as 19 disconnected low-resolution primitives merely because 19 semantic parts can be named.

| Region | Semantic parts | Intended relationship | Rationale |
|---|---|---|---|
| Main body | torso, chest, abdomen, pelvis | Unified continuous | Continuous organic body mass |
| Neck transition | neck, throat, shoulder transition | Unified continuous | Smooth transition into torso and head |
| Head mass | skull, cheek, brow, muzzle base | Unified continuous | One coherent head silhouette |
| Jaw assembly | upper jaw, lower jaw | Separate articulated/attached | Mouth opening requires a distinct boundary |
| Teeth | individual teeth | Attached separate or embedded | Hard protrusions emerging from jaw |
| Eyes | eyeballs, iris/pupil details | Embedded | Distinct optical elements inside sockets |
| Crest and horns | crest, horns, spikes | Attached separate or fused-base | Hard protrusions with distinct silhouette |
| Main limbs | upper limb, forelimb, thigh, lower leg | Unified per anatomical chain where appropriate | Avoid pipe-like disconnected segments |
| Claws | claws | Attached separate / embedded | Distinct hard tips |
| Tail | tail base, middle, tip | Unified continuous | Long continuous tapering body form |
| Back spikes | dorsal spikes | Attached separate / embedded | Distinct overlapping protrusions |
| Wing skeleton | shoulder attachment, wing arms, digits | Separate structural elements with coherent attachment | Wing support structure |
| Wing membrane | membrane panels | Flexible surface | Thin concave sheet between supports |

This is a conceptual plan, not a claim that every listed element must be a separate exported mesh.

### Important correction about polygon counts

The reference image alone does not establish the exact polygon count of the reference model. Do not infer that it contains millions of polygons.

A high-quality creature may use a dense sculpt mesh for close-up detail, a lower-density production mesh with normal/detail maps, separate meshes for teeth, eyes, claws and other features, and multiple LODs.

For Angelo's first target, prioritize silhouette, anatomy, continuous transitions, and surface quality. Set polygon budgets based on object scale, curvature, screen-space detail, and kernel performance-not a universal “millions of polygons” target.

## 25.8 Organic junction quality

Every junction classified as unified or fused must be inspected for:

- Visible seams.
- Pinched or collapsed surfaces.
- Unnatural bulges.
- Abrupt cross-section changes.
- Self-intersections.
- Thin or zero-thickness regions.
- Non-manifold edges where a closed manifold is required.
- Normal discontinuities.
- Silhouette breaks.
- Unintended material discontinuities.

A visually smooth shading result is not proof of a continuous mesh. The system must distinguish shading continuity from geometric/topological continuity.

## 25.9 Merge strategy selection

| Strategy | Appropriate when | Risks / requirements |
|---|---|---|
| Direct continuous construction | Source geometry can be generated as one coherent surface | Requires suitable surface/mesh construction support |
| Boolean union | Volumes overlap and kernel can robustly union them | Boolean artifacts, thin features, non-manifold failures |
| Voxel remesh | Organic masses need to fuse into a uniform surface | Requires remesh implementation; can erase small details |
| Surface bridge | Two open boundaries need a connecting surface | Requires topology-aware bridge support |
| Keep separate | Parts have real mechanical/material/functional boundaries | Junction must still look intentional |
| Unresolved | Kernel or evidence is insufficient | Must block claims of completed unity |

The current baseline Sculpt DSL supports Boolean operations but does not establish that robust voxel remeshing, surface bridging, or sculpt brushes exist. These must be implemented and tested before being used.

## 25.10 Geometry Unity validation gates

Add these gates to the quality pipeline:

- **U1 - Relationship completeness:** every major semantic part has a relationship classification and evidence record.
- **U2 - Boundary intent:** every major junction is explicitly classified.
- **U3 - Capability feasibility:** every planned operation is supported or explicitly marked unsupported.
- **U4 - Junction inspection:** all critical unified junctions are inspected in renders and, where possible, topology diagnostics.
- **U5 - Export integrity:** exported geometry preserves intended mesh grouping and connectivity.
- **U6 - Honest reporting:** distinguish visually connected appearance, geometrically fused surface, topologically connected mesh, and watertight/manifold solid.

These are different claims and must not be conflated.

## 25.11 New quality metrics

| Metric | Meaning |
|---|---|
| `relationship_coverage` | Percentage of major parts with explicit relationship decisions |
| `junction_coverage` | Percentage of important junctions inspected |
| `unintended_seam_count` | Visible seams at intended continuous boundaries |
| `unintended_intersection_count` | Unplanned intersections |
| `connected_component_count` | Actual connected components, when measurable |
| `intended_component_count` | Expected connected components from the plan |
| `topology_validation_status` | PASS / PARTIAL / FAIL / NOT_AVAILABLE |
| `unity_confidence` | Confidence in the relationship plan, not a substitute for topology validation |

Do not score `connected_component_count` as “lower is always better.” A model with separate eyes, teeth, claws, and accessories may correctly contain multiple components.

## 25.12 Implementation tasks

### Batch 1A - Geometry relationship intelligence

- [ ] Add relationship classifications.
- [ ] Add evidence and confidence fields.
- [ ] Define semantic-part versus mesh-group distinction.
- [ ] Add relationship planning rules.
- [ ] Add uncertain-junction handling.
- [ ] Add unit tests for classification rules.
- [ ] Add examples for organic, mechanical, and hybrid assets.

**Acceptance:** every major part receives an explicit relationship decision; ambiguous decisions are surfaced rather than hidden.

### Batch 1B - Geometry unity planner

- [ ] Build a semantic part graph.
- [ ] Build a junction graph.
- [ ] Group nodes into intended mesh groups.
- [ ] Select feasible merge strategies.
- [ ] Check kernel capability compatibility.
- [ ] Produce a human-readable unity report.
- [ ] Add deterministic planning tests.

**Acceptance:** the same validated manifest and planner version produce the same geometry unity plan.

### Batch 4A - Topology and junction diagnostics

- [ ] Determine which topology diagnostics are available from current kernel outputs.
- [ ] Add connected-component reporting where supported.
- [ ] Add manifold/watertight checks where supported.
- [ ] Add seam and intersection diagnostics where measurable.
- [ ] Add junction-focused test fixtures.
- [ ] Distinguish unavailable metrics from passing metrics.

**Acceptance:** no topology metric is fabricated; unsupported diagnostics return `NOT_AVAILABLE`.

### Batch 6E - Organic surface operations

This is a kernel capability project, not an instruction-only change.

- [ ] Evaluate robust remeshing architecture.
- [ ] Design voxel remesh parameters and limits.
- [ ] Define preservation rules for thin structures.
- [ ] Evaluate smooth and relax operations.
- [ ] Evaluate surface bridge / skinning operations.
- [ ] Define mesh density and memory budgets.
- [ ] Add deterministic geometry tests.
- [ ] Add preview/export parity tests.
- [ ] Add failure diagnostics for degenerate and self-intersecting geometry.

**Acceptance:** organic fusion operations are only marked supported after parser/API, evaluator, exporter, renderer, and regression tests all pass.

## 25.13 New skill: `3d-geometry-unity`

**Purpose:** Teach Angelo to choose between unified and separate geometry correctly.

Required skill sections:
1. Semantic decomposition versus mesh decomposition.
2. Organic anatomy and continuous body masses.
3. Mechanical assembly boundaries.
4. Attached, embedded, and intersecting geometry.
5. Thin surfaces and membranes.
6. Boolean and remesh strategy selection.
7. Junction inspection.
8. Topology claims and limitations.
9. Polygon density allocation.
10. Worked examples: creature, humanoid, machine, furniture, and hard-surface prop.

Skill rules:
- Never equate “many named parts” with “many final meshes.”
- Never equate “one object” with “one connected component.”
- Never claim remeshing or sculpting tools exist unless runtime support is verified.
- Never use high polygon count as a substitute for good proportions or topology.
- Preserve separate geometry where it has a real functional or visual reason.
- Prioritize coherent silhouette and continuous organic transitions.

## 25.14 New persona decision policy

Before generating `.sculpt`, Angelo must answer internally and record in the plan:

1. What is the subject's primary mass?
2. Which regions are continuous anatomy?
3. Which boundaries are real joints or seams?
4. Which elements are protrusions or embedded details?
5. Which surfaces are thin membranes or shells?
6. Which parts need independent selection or material assignment?
7. Which desired operations does the current kernel actually support?
8. What topology claims can be validated after export?

If the answer to questions 2-4 is unclear, Angelo must perform additional reference analysis or mark the junction uncertain. It must not default to primitive-per-part construction.

## 25.15 Rathalos acceptance test

Create a dedicated regression fixture based on the supplied Rathalos reference pair.

Evaluate:
- Horizontal flight pose and overall line of action.
- Head-to-neck-to-torso continuity.
- Torso and hip mass proportions.
- Tail taper and curvature.
- Wing span, arm structure, and membrane shape.
- Limb anatomy and claw placement.
- Dorsal spike placement.
- Surface detail distribution.
- Intended unified and separate geometry relationships.
- Multi-view consistency where reference views permit it.

Compare the old primitive-assembly approach with the new geometry-unity plan. Do not require an exact polygon count copied from the reference image.

**Minimum acceptance criteria:**
- Major organic transitions are classified as unified.
- Torso, neck, and head are not automatically emitted as disconnected primitive-like pieces.
- Jaw, eyes, teeth, horns, claws, and membrane structures receive explicit relationship decisions.
- Unsupported remesh/surface operations are reported as capability gaps.
- The final report distinguishes visual continuity from actual topological connectivity.
- The model is not marked realistic solely because its triangle count increased.

---

# 26. Polygon Density and Detail Budgeting

## 26.1 Principle

Polygon count is a resource budget, not a quality score.

Angelo must allocate geometry according to silhouette contribution, curvature complexity, camera distance, feature size in screen space, deformation requirements, surface-detail requirements, and kernel performance.

## 26.2 Detail tiers

| Tier | Purpose | Typical regions |
|---|---|---|
| Primary | Defines silhouette and mass | torso, skull, wings, tail |
| Secondary | Defines anatomy and large forms | muscles, jaw, wing supports, armor masses |
| Tertiary | Defines recognizable surface features | scales, spikes, creases, claws |
| Micro | Close-up detail only | tiny scale edges, pores, scratches |

Do not add micro detail before primary and secondary forms pass validation.

## 26.3 Density policy

- Use lower density for broad, simple, low-curvature areas.
- Increase density where silhouette curvature or small features require it.
- Preserve thin structures such as wing membranes and spikes.
- Avoid uniform subdivision of the entire asset when only selected regions need additional detail.
- Record triangle count alongside quality metrics, never as a standalone quality verdict.
- If the kernel cannot support adaptive density, report the limitation and use the best supported deterministic tessellation strategy.

## 26.4 Performance safeguards

Add configurable project budgets for maximum source complexity, generated triangles, memory use where measurable, evaluation time, and refinement iterations.

When a budget is exceeded, Angelo must identify expensive regions and propose targeted simplification rather than blindly reducing the entire model's resolution.

---

# 27. Updated Implementation Priority

The new dependency order is:

1. **Batch 0:** repository reconnaissance and kernel capability verification.
2. **Batch 1A:** relationship vocabulary and evidence model.
3. **Batch 1B:** Geometry Unity Planner and semantic/junction graphs.
4. **Batch 2:** reference manifest integration with relationship evidence.
5. **Batch 3:** source builder that respects intended mesh groups and supported operations.
6. **Batch 4A:** topology and junction diagnostics.
7. **Batch 4:** general kernel reliability.
8. **Batch 5:** multi-view comparison including junction and silhouette checks.
9. **Batch 6E:** organic surface operations, only after technical design and feasibility review.
10. **Batch 6:** remaining surface/rendering upgrades.
11. **Batch 7:** autonomous refinement and delivery.

Do not implement remeshing before Batch 0 confirms the current mesh representation and kernel architecture. Do not let the planner emit unsupported operations while kernel work is pending.

## 27.1 First sprint recommendation

The first sprint should not attempt to implement a million-polygon sculpting engine.

Instead, deliver:
- A semantic part graph.
- A junction relationship classifier.
- A mesh-group planner.
- A capability-aware merge strategy selector.
- A Rathalos planning fixture.
- A report that exposes why each region is unified or separate.

This gives Angelo the reasoning foundation needed to use future geometry operations correctly.

## 27.2 Updated Definition of Done

Angelo Reference-to-3D V1 is not complete until it can:
- Interpret a reference as a coherent object rather than a list of primitives.
- Separate semantic parts from final mesh groups.
- Identify continuous organic regions.
- Identify legitimate independent geometry.
- Plan junctions and merge strategies explicitly.
- Respect actual Sculpt Kernel capabilities.
- Validate visible continuity and topology separately.
- Allocate geometry density according to visual need.
- Compare the model with references and refine the largest structural errors first.
- Explain remaining limitations honestly.

**Final principle:** Angelo must model the subject as a coherent three-dimensional structure. It must not merely assemble objects that happen to resemble the subject from one camera angle.

# Appendix D - Rekonsiliasi status repo (D185, 2026-12-23)

Dokumen ini versi 1.1 (v1.0 + addendum section 25-27). Bagian v1.0 yang
menyatakan kapabilitas masa depan kini sebagian sudah terlunasi di repo;
baca daftar ini sebelum menganggap sesuatu belum ada:

1. `light` (section 1.4 "unsupported" + roadmap P1 lighting): SUDAH
   jalan sejak D182 - direktif `light <slot> az= el= int= color=`
   (key/fill/rim/ambient top+bottom), deterministik, render-time only
   (tidak diekspor ke GLB). Section 8.5 "fixed three-point setup" sudah
   kedaluwarsa.
2. Input vision (section 13.3 "add a supported image-ingestion path"):
   SUDAH jalan sejak D184 - lampiran gambar chat menjadi blok image nyata
   sampai provider (image_url / image / inline_data), turn ber-gambar
   dirutekan ke model vision terpisah (provider config sendiri via env
   YUI_VISION_* + Settings UI). Angelo kini melihat piksel referensi.
3. Kurasi skill (section 1.5 skill yang melampaui kernel): D183 menghapus
   3d-high-resolution-textures, light-a-threejs-workspace,
   3d-sky-background, 3d-ultra-realistic-water, rig-modular-characters
   (rig-modular-characters kandidat re-add saat tangga anim jadi).
4. Upload referensi: D183 - 64 MB, format dokumen + gambar + 3D
   (glb/gltf/sculpt) first-class, progress UI Chat + Files.
5. GUIT (section 25): Batch 1A + 1B TERLUNASI di D185 - modul
   packages/core/src/unity/ (types + classifier relasi deterministik +
   planner mesh-group dengan tabel kapabilitas kernel: boolean
   union/direct/keep-separate SUPPORTED; voxel remesh / surface bridge
   UNSUPPORTED) + fixture perencanaan Rathalos (test) + skill
   `3d-geometry-unity` ter-bundle Angelo + kebijakan persona.
   Batch 4A (diagnostik topologi kernel) dan 6E (operasi permukaan
   organik) masih roadmap kernel.
6. Masih reserved/belum ada di kernel: `anim`, `tex`, `uv`, `bone`,
   `skin` (plus usulan `bevel`/`smooth`/`subdivide`). Tangga rig
   (keyframe anim) = rung F7 berikutnya; urutan prioritas diadopsi dari
   section 27 (0 -> 1A -> 1B -> 2 -> 3 -> 4A -> 4 -> 5 -> 6E -> 6 -> 7).
7. Model vision lokal (pengembangan): openai-compat endpoint user,
   model glm-5.3-flash - kredensial hanya di .env lokal, tidak
   di-commit.

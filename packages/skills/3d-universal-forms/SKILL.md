---
name: 3d-universal-forms
description: "Universal 3D agent guide: analysis questions, behavior families (rigid, flexible, soft, organic, creature, fluid, granular), material and light decisions, a tool adapter template, a new-object template, and a universality test. Works with any 3D tool; the .sculpt adapter specifics live in sculpt-studio."
version: 1.0.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-angelo]
    tags: [3d, form, families, shape, guide, bentuk, rigid, flexible, soft, organic, fluid, granular, keluarga, kaku, lentur, empuk, lembut, makhluk, cair, butiran]
    when_to_use: "universal form guide: behavior families rigid, flexible, soft, organic, creature, fluid, granular; analysis questions and tool adapter template"
---

# Universal 3D Form Guide

A guide for building ANY shape so it reads as the real thing. Three
layers:

- Layer 1, principles: always apply.
- Layer 2, behavior families: how the object reacts, not a list of
  objects.
- Layer 3, tool adapter: tool-specific. Only this layer changes when
  the tool changes.

## Layer 1: Principles

### Analyze before building

| Question | What it decides |
|---|---|
| What is this object, how big? | Scale and proportion |
| What parts is it made of? | Breakdown into parts |
| How does the material behave? | Family in Layer 2 |
| What supports it? | Contact points |
| What forces act on it (gravity, pressure, pull, wind)? | Curve and fold directions |
| What are its 3 identifying marks? | Detail priority |
| What is the visual style? | How much detail |

### Order of work

1. Proportion and silhouette.
2. Form follows behavior.
3. Contact with the support.
4. Identifying details.
5. Material.
6. Light and shadow.

Do not move to detail while the silhouette is still unrecognized.

### Checks

- Render far, near, and from at least two angles.
- Without color, does the material still read?
- Anything floating, penetrating, or sticking out?
- Fix the 3 biggest problems. At most 3 rounds.
- Report which parts are approximations only.

## Layer 2: Behavior Families

One object may belong to several families. A sofa has a RIGID frame,
a SOFT seat, and a FLEXIBLE blanket.

| Family | Shape rules | Failure signs | Examples |
|---|---|---|---|
| Rigid | Flat faces, slightly rounded corners, visible joints | Perfectly sharp, or mushy | Table, car, building |
| Flexible | One surface, follows the support, falls in uneven folds | A stack of planks, a row of pipes | Blanket, cape, flag |
| Soft | Bulging, compressed at support points | Like stone, or floating | Pillow, sack, bread |
| Organic branching | Thick base, thinning tips, asymmetric variation | Twin uniform branches | Tree, coral |
| Creature | Proportions and joints first, then volume, then face | Detached limbs, wrong gaze | Animal, mascot |
| Fluid and transparent | Follows the container, clear surface, reflection | Looks solid | Water, bottle, window |
| Granular and aggregate | One main mass, then some elements at the edge | Thousands of uniform elements | Sand, grass, hair |

### Material

Form and material are decided separately.

- Matte to glossy: set roughness.
- Metal or not: set metalness.
- Transparent: set alpha.
- Fiber or fine grain: needs a texture image (outside current
  kernel capability; say so honestly).

### Light

- Create a light source; do not draw light as an object.
- Decide the key light, the fill, and the blocker.
- Contact shadows ground the object (kernel: key light shadow map).

## Layer 3: Tool Adapter Template

Fill this in for every tool before working. Test each answer with one
small example.

```
Base shapes      :
Operations       : (union, subtract, scale, extrude, free surfaces?)
Anchor points    :
Material         :
Light and shadow :
Render method    :
Cannot do        :
```

## New Object Template

```
Object           :
Size             :
Parts and family :
Support          :
Forces acting    :
3 identifying marks:
Tool limits      :
```

Example, rice sack: soft and flexible, resting on the floor. The
bottom widens and flattens, the top narrows at the tie, folds run
from the tie down to the body.

## Universality Test

1. Pick 5 to 10 objects NOT named in this guide, from different
   families.
2. Run the agent without and with this guide, same request.
3. Grade each result: recognized by someone else without being told?
   Floating, penetrating, or sticking out? How many manual fixes
   remain?
4. If one family fails, fix THAT family rule, do not add a recipe
   for one object.

---
name: diagram-maker
description: "Create visual diagrams and visual reports as .diagram.json files the user views in the Diagram tab (read-only canvas, PNG export): flows, concept maps, stats charts, tables, screenshots, metrics, timelines, strategy maps - for pitching and handoffs. Works for every persona via the diagram_write tool."
version: 2.4.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: data
    status: ready
    personas: [yui-analyst, yui-coder, yui-conductor, yui-designer, yui-operator, yui-planner, yui-scholar, yui-scribe, yui-sherlock]
    tags: [diagram, visual, report, chart, flowchart, grafik, skema, org-chart, diagram-alur]
    when_to_use: "drawing any diagram, flowchart, org chart, sequence diagram, or graph via the diagram engine"
---

# Diagram Maker (yui-diagram v2)

Write a `.diagram.json` file with `diagram_write`. The user opens it in the
**Diagram tab**: a clean read-only canvas (Yuika house style), zoom and pan,
one-click PNG export. The user never reads JSON; your diagram is the
interface. Read a diagram back with `read_file`, reference it in chat with
`attach_artifact`.

Use this when the deliverable is a visual: pipeline/architecture flow,
concept map, decision tree, stats summary, comparison table, research
report with screenshots, pitch page, plan timeline, strategy map. If you
need a full styled interactive HTML document instead, that is a different
skill (`diagram-design`); if you need an editable app design, use the
design canvas (`design-canvas-basics`).

## Core principle: form follows meaning

Pick the visual from what the information MEANS, not from habit. Never
default everything to bar charts or text cards.

| The information shows... | Use | Not |
| --- | --- | --- |
| Compare categories | `bar`, `lollipop`, `stacked-bar` | pie |
| Change over time | `line`, `area` | bar |
| Parts of a whole | `pie`, `donut` (<=6 slices) | bar |
| Contribution to a total (+/-) | `waterfall` | table |
| Two variables per item | `scatter` | bar |
| Matrix / correlation | `heatmap` | table |
| Stage-to-stage conversion | `funnel` | bar |
| Target vs actual | `bullet`, `metric` + status | bar |
| Multivariate profile (3-8 axes) | `radar` (<=8 axes, 1-3 series) | bar |
| Distribution of raw samples | `histogram` (raw `values`, auto bins) | bar of counts |
| Spread/outliers per group | `box-plot` (`boxes`: raw values per label) | bar |
| Part-to-whole hierarchy (flat) | `treemap` (`items`: label+value) | nested pies |
| Retention by cohort period | `cohort` (`cohort`: periods+rows, null = absent) | line soup |
| Flow of quantities between stages | `sankey` (`sankey`: nodes+links by index) | arrows with numbers |
| Relations/network structure | `network` (`graph`: nodes+edges; deterministic layout) | table of pairs |
| Geographic distribution | `geo` (`points`: label+lat+lon+value) | table of countries |
| Process / decision flow | `shape` nodes + edges + `layout: flow-lr` | text cards |
| Hierarchy / org / goals | `shape` nodes + `layout: tree-td` | nested boxes |
| Plan over time | `timeline` (gantt: start/end/progress) | table |
| Cross-function process | `group` (swimlane) + `flow-td` | plain boxes |

## Node types

| Need | Node | Key fields |
| --- | --- | --- |
| Narrative block, takeaways | `text` | title + text (wrapped) |
| Flow step / decision / store | `shape` | shapeKind: rect, circle (start/end), diamond (decision), hexagon, cylinder (storage), document, parallelogram (I/O) + label |
| Big number, KPI, target status | `metric` | value + label + delta |
| Data comparison / trend / share | `chart` | chartKind (12 kinds, table above) |
| Structured rows | `table` | columns (<=8) + rows |
| Screenshot, photo evidence | `image` | src = project file path or http URL |
| Command, snippet | `code` | code |
| Plan / schedule | `timeline` | rows: label, start, end (numbers = your time unit), progress, milestones (at, kind: milestone/deadline/today) |
| Container / swimlane / section | `group` | children: node ids (1 level, no nesting) |

Every node may carry `title`, `subtitle` (small context line: unit, period),
`status` (ok / warn / fail / active → color dot: green, amber, red, blue),
`style: "card"|"plain"`.

## Chart node extras

- `unit` ("%", "Rp M", "ms") — consistent data labels.
- `showValues: true` — value labels on bars/points.
- `horizontal: true` — for long category names (bar, stacked-bar, lollipop).
- `axisLabels: { x, y }` — dimension titles.
- `reference: { value, label }` — target/average/threshold line (dashed amber).
- `categories` — labels per value.
- Series: 1-3 x `{ name, values }` (multi-series needs a doc legend).
- `waterfall`: values = [start, ...deltas]; a LAST category named
  "total"/"end"/"net" renders as the absolute final bar.
- `scatter`: `points: [{ x, y, label? }]` (not series).
- `heatmap`: `matrix: { cols, rows, values }`.
- `bullet`: `bullet: { value, target, max?, bands? }`.
- `radar`: `categories` (3-8 axes) + `series` (values per axis).
- `histogram`: `values` (raw numbers) + optional `bins` (default sqrt(n), 3-12).
- `box-plot`: `boxes: [{ label?, values }]` (raw data; quartiles/outliers computed).
- `treemap`: `items: [{ label, value, color? }]` (flat one level; nested is not supported yet).
- `cohort`: `cohort: { periods: ["w1",...], rows: [{ label, values }] }`, values 0-100 or null for absent periods.
- `sankey`: `sankey: { nodes: [{label}], links: [{ from, to, value }] }` (indices, no self-loops).
- `network`: `graph: { nodes: [{label, size?}], edges: [{ a, b, weight? }] }` (layout is deterministic: same input, same picture).
- `geo`: `points: [{ label, lat, lon, value? }]` (symbol map; marker radius grows with the square root of |value|, so AREA is proportional). Latitude -85..85, longitude -180..180. Give every point a value or none at all (mixed radii mislead). Default size 480x300.

**Geo honesty rule:** the background world silhouette is a stylized
simplification authored for Yuika (public domain, tiny bundle) - it is
NOT survey-grade boundary data and must never be described as accurate
boundaries, borders, or an authoritative map. The markers (lat/lon) are
precise; the landmass shapes are only context. Say "stylized world map"
when you caption it. If the user needs precise boundaries, that is a
different deliverable (external dataset), not this chart.

## Edges and relationships

Edge fields: `from`, `to`, `label`, `kind` (arrow/line/dashed), plus
semantic fields:

- `rel` — relationship type, styled consistently: causes/triggers (blue),
  leads/contributes/supports (green), depends/precedes (gray),
  contains (gray dashed), measures (amber), blocks (red dashed).
  When `label` is empty the rel name shows on the edge.
- `routing` — "straight" (default), "ortho" (elbow, good for flows),
  "curve" (bezier, good for dense maps).
- `both: true` — bidirectional arrows.
- `color` (#rrggbb), `width` (1/2/3) — only when the semantic styles do not fit.

Rule: an edge must carry meaning (causality, sequence, containment). An
edge that just restates layout is noise — delete it.

## Auto layout (recommended for flows and trees)

Set `layout: { algorithm, spacing? }` and OMIT x/y on nodes (width/height
get sensible defaults per type; you can still set w/h):

- `flow-lr` / `flow-td` — layered flow left-to-right / top-down (DAG).
- `tree-td` / `tree-lr` — hierarchy, parents centered over children.
- `grid` — card grid in document order (reports, dashboards).

No layout (default `manual`) requires explicit x/y per node. Keep a 40px
gutter; title band occupies the top ~64px.

## Document chrome (v2)

- `subtitle` — context line under the title ("Q4 2026, internal CRM").
- `footer` — data source / unit note at the bottom.
- `legend` — explains encodings: `{ title?, placement?, items: [{ label, color?, shape?, lineStyle?, note? }] }`. Required when multiple series or semantic colors are used.
- `annotations` — notes attached to nodes: `[{ text, target?, kind: "note"|"warning"|"insight" }]`. In the Diagram tab they appear as a small marker on the target node and open as a tooltip on hover; PNG export renders them as a NOTES strip below the diagram (they never overlap content or get clipped). Use them for insight ("spike from campaign"), not decoration.

Titles carry the claim, not a label ("On-device TTS rising 3.4x", not
"Report").

## Pick the chart kind automatically (D232)

Before assembling a chart by hand, call `diagram_recommend` with the
data you have (categories + series, rawValues, x/y points, groups,
label+value items, links, geoPoints, cohort matrix, and an optional
`goal`). It returns a ranked list of chart kinds with reasons plus a
ready `topScaffold` node (your data already mapped into the top kind's
fields). Copy the scaffold into a new document, add `id` and position,
then `diagram_write` it. Use this by default when you are not sure
which kind fits; you can still overrule the ranking when the story
calls for it (the table above explains the semantics of each kind).

## The lint loop (use it)

`diagram_write` returns `lint` warnings (overlap, clipped nodes, orphan
nodes, missing legend, cycles, text that will not fit...). The Diagram tab
shows the same warnings to the user. When the result contains lint:

1. fix the listed problems (move/resize/relayout/shorten/relabel),
2. write the file again (one full write per revision).

A diagram is done when the lint list is empty or only "info" suggestions
you deliberately accept.

## Staged delivery (D230)

Do not hold the whole diagram until the end. Write the draft EARLY: as
soon as the skeleton exists (title, the main 3-5 nodes, rough edges),
save it to its final path and tell the user "draft visible in the Diagram
tab". Then grow it in visible stages (layout pass, then charts and
detail, then legend and annotations), re-writing the same path after each
stage with a one-line status ("Stage 2/3: charts added"). The Diagram tab
reloads the file on every save, so the user watches the diagram build
instead of staring at a silent turn that ends in one big dump. Keep the
lint loop running inside the last stage.

## Limits

80 nodes, 120 edges, 20 annotations, 12 legend items, 30 timeline rows,
24 values per series, 60 scatter points, 12x12 heatmap, 400 histogram samples, 12 box-plot groups, 36 treemap items, 12x14 cohort, 16 sankey nodes / 60 links, 48 network nodes / 96 edges, 40 geo markers (24 readable), table 8 cols x 20
rows. Labels wrap inside node boxes, but keep them short on purpose (one
glanceable phrase; sentences go in `text` nodes).

## Schema (validated before write)

```json
{
  "format": "yui-diagram",
  "version": 2,
  "title": "Revenue quality improved despite flat traffic",
  "subtitle": "FY2026, internal ledger",
  "footer": "source: finance export 2026-12-18; unit: Rp M",
  "size": { "w": 1200, "h": 800 },
  "layout": { "algorithm": "flow-lr", "spacing": 80 },
  "nodes": [
    { "id": "kpi", "type": "metric", "value": "+18%", "label": "net revenue",
      "delta": "vs FY25", "status": "ok" },
    { "id": "wf", "type": "chart", "w": 420, "h": 280, "title": "Revenue bridge FY25 to FY26",
      "chartKind": "waterfall", "unit": "Rp M", "showValues": true,
      "categories": ["FY25", "new users", "pricing", "churn", "FY26 total"],
      "series": [{ "name": "revenue", "values": [412, 150, 60, -24, 598] }] },
    { "id": "plan", "type": "timeline", "w": 520, "h": 300, "title": "FY27 plan",
      "unit": "month", "timeStart": 1, "timeEnd": 12,
      "rows": [
        { "label": "pricing v2", "start": 1, "end": 4, "progress": 35,
          "milestones": [{ "at": 4, "label": "GA", "kind": "milestone" }] },
        { "label": "retention", "start": 3, "end": 9 }
      ] },
    { "id": "decide", "type": "shape", "shapeKind": "diamond", "label": "double down?" },
    { "id": "team", "type": "group", "label": "growth squad", "children": ["kpi", "wf"] }
  ],
  "edges": [
    { "from": "kpi", "to": "decide", "rel": "causes" },
    { "from": "wf", "to": "decide", "rel": "leads", "routing": "ortho" }
  ],
  "legend": { "title": "encoding",
    "items": [
      { "label": "positive delta", "color": "#3dd68c", "shape": "rect" },
      { "label": "negative delta", "color": "#f26d6d", "shape": "rect" }
    ] },
  "annotations": [
    { "text": "pricing gain concentrated in Q4 enterprise tier", "target": "wf", "kind": "insight" }
  ]
}
```

Version 1 files (x/y everywhere, no layout) still render unchanged.

## Recipes

**Research report for pitching (grid):** metric row of 3 KPIs (status dots)
top, chart (bar = share, line = trend) mid-left, image cards mid-right
(screenshots), table comparison, text recommendation. `layout: grid`.

**Strategy map (flow-td):** Problem → Objective → Initiative → KPI →
Target as shape nodes connected with `rel` (causes/leads/measures);
group initiatives by owner (swimlanes); annotate the key risk (warning).

**Decision flow (flow-lr):** circle start, rect steps, diamond decision,
cylinder data stores; `routing: "ortho"`; label the branches only.

**Execution plan (grid + timeline):** one timeline node for the gantt
(milestones + today marker), metrics for target progress, bullet chart for
the main KPI vs target.

**Geographic footprint (geo):** one `geo` chart node with the key
locations and their value (users, revenue, incidents); keep to the top
regions (<= 24 markers), caption it "stylized world map", add a `metric`
row for the totals.

## After writing

- Tell the user the file path: "Diagrams tab, revenue-bridge" - the tab
  appears when the file exists.
- Iterate: `read_file` the doc, edit nodes, `diagram_write` again (whole
  file, one write per revision). Fix lint warnings before finishing.
- `attach_artifact` the file for a chat card.

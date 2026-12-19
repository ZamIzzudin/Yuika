---
name: diagram-maker
description: "Create visual diagrams and visual reports as .diagram.json files the user views in the Diagram tab (read-only canvas, PNG export): flows, concept maps, stats charts, tables, screenshots, metrics - for pitching and handoffs. Works for every persona via the diagram_write tool."
version: 0.1.0
author: Yuika Team
license: MIT
metadata:
  yui:
    category: data
    status: ready
    personas: [yui-analyst, yui-coder, yui-conductor, yui-designer, yui-operator, yui-planner, yui-scholar, yui-scribe, yui-sherlock]
    tags: [diagram, visual, report, chart]
---

# Diagram Maker (yui-diagram)

Write a `.diagram.json` file with `diagram_write`. The user opens it in the
**Diagram tab**: a clean read-only canvas (Yuika house style), zoom and pan,
one-click PNG export. The user never reads JSON; your diagram is the
interface. Read a diagram back with `read_file`, reference it in chat with
`attach_artifact`.

Use this when the deliverable is a visual: pipeline/architecture flow,
concept map, decision tree, stats summary, comparison table, research
report with screenshots, pitch page. If you need a full styled interactive
HTML document instead, that is a different skill (`diagram-design`); if you
need an editable app design, use the design canvas (`design-canvas-basics`).

## When to use which node

| Need | Node | Notes |
| --- | --- | --- |
| Narrative block, takeaways | `text` | title + body; keep body < ~500 chars per card |
| Flow step, decision | `shape` | rect = step, diamond = decision, circle = start/end |
| Big number, KPI | `metric` | value + label + optional delta |
| Data comparison | `chart` | bar (compare), line (trend), pie (share, <=6 slices) |
| Structured rows | `table` | <=8 columns; short cells |
| Screenshot, photo evidence | `image` | src = project file path or http URL |
| Command, snippet, code | `code` | monospace block |

`style: "card"` (default) draws a surface panel; `style: "plain"` draws
content without a panel (labels on open canvas, chart on page background).

## Layout rules

- World coordinates start at 0,0 top-left. Keep a 40px gutter between nodes.
- Grid rows: think in lanes of ~120-160px height, aligned `y` per row.
- Left-to-right flow: arrows read better than spaghetti. Max ~12 nodes per
  diagram; above that split into two files.
- `size.w/h` is the page: make it snug around content (bbox + 40 margin).
- Edge labels only when the relationship is not obvious. An edge that just
  restates layout is noise - delete it.
- Titles on every card that carries a claim; the file `title` is the page
  headline.

## Schema (validated before write)

```json
{
  "format": "yui-diagram",
  "version": 1,
  "title": "TTS landscape 2026",
  "size": { "w": 1200, "h": 800 },
  "nodes": [
    { "id": "intro", "type": "text", "x": 40, "y": 40, "w": 400, "h": 120,
      "title": "Voice AI market", "text": "3.4x growth vs 2024, on-device rising" },
    { "id": "kpi", "type": "metric", "x": 480, "y": 40, "w": 220, "h": 120,
      "value": "3.4x", "label": "market growth", "delta": "+240%" },
    { "id": "bar", "type": "chart", "x": 40, "y": 200, "w": 360, "h": 260,
      "title": "Vendor share", "chartKind": "bar",
      "categories": ["A", "B", "C", "D"],
      "series": [{ "name": "share", "values": [12, 30, 8, 22] }] },
    { "id": "shot", "type": "image", "x": 760, "y": 200, "w": 400, "h": 260,
      "title": "Competitor home", "src": "reports/competitor.png" },
    { "id": "go", "type": "shape", "x": 480, "y": 300, "w": 140, "h": 80,
      "shapeKind": "diamond", "label": "build or buy" }
  ],
  "edges": [
    { "from": "intro", "to": "go", "label": "implies" },
    { "from": "kpi", "to": "go", "kind": "dashed" }
  ]
}
```

Node fields: `id` (unique, [a-z0-9._-]), `x y w h`, optional `style`
("card"|"plain") and `title`. Per type: text `text`; shape
`shapeKind` (rect|circle|diamond) + `label`; table `columns` (<=8) +
`rows` (<=20, every row must match column count); chart `chartKind`
(bar|line|pie) + `series` (1-3 x {name?, values 1-24}) + optional
`categories`; image `src`; metric `value` + `label` + `delta`;
code `code`. Edges: `from`, `to`, optional `label` and `kind`
(arrow|line|dashed, default arrow). Limits: 80 nodes, 120 edges.
Text length caps are generous (labels <=400 chars) because the canvas
wraps text inside each node box — but keep labels SHORT on purpose
(one glanceable phrase, not sentences); put sentences in `text` nodes.

## Recipe: research report for pitching

1. `metric` row of 3 KPIs across the top.
2. `chart` (bar = share, line = trend) mid-left.
3. `image` cards with screenshots mid-right (path from emulator/browser
   capture, e.g. `reports/home.png`).
4. `table` with vendor comparison below.
5. `text` card with the recommendation, arrows from evidence to it.
6. Title carries the claim, not a label ("Build now: 3 reasons", not
   "Report").

## After writing

- Tell the user the file path: "Diagrams tab, tts-landscape" - the tab
  appears when the file exists.
- Iterate: `read_file` the doc, edit nodes, `diagram_write` again (whole
  file, one write per revision).
- `attach_artifact` the file for a chat card.

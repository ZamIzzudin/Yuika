---
name: design-content
description: Fill designs with real, specific content instead of placeholder-feeling text - concrete claims, consistent numbers, non-generic copy. Detect and rewrite slop copy patterns and forbidden phrases (the lint rule "slop" flags these automatically). Use when writing headlines, body text, or labels for a screen, or when a design still looks like a template because of its words.
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-designer]
    tags: [design, writing, content, layout, hierarchy, hierarki, konten]
    when_to_use: "content-first design: hierarchy, layout, density, reading flow"
---

# Design Content: real words, not filler

Generic copy breaks a design faster than a wrong color. Every text layer
should read as if someone who works on THIS product wrote it.

## 1. Concrete, not generic

- Every sentence names this product's object, number, or outcome. If a
  sentence could sit on any other product's screen, rewrite it.
  - Weak: "Streamline your workflow" / "Manage everything in one place".
  - Strong: "Renders 12k-row boards in 180 ms" / "Same plan on web, desktop,
    and phone; edits sync in under 2 s".
- One claim per card or headline, with evidence baked in (a number, a
  limit, a named object). Superlatives without evidence are slop.
- Button labels: verb + object ("Create project", "Send invoice").
  "OK", "Yes", "Submit" alone are placeholder text.

## 2. Numbers that survive scrutiny

- Use non-round demo numbers (2,418 cafes, not 10,000+ cafes) and keep them
  consistent across the whole screen:
  - total = sum of the rows below it
  - badge/tab counts = items actually shown
  - percentages = part / total, and they add up to something sensible
  - dates match their weekday
  - the same value is written the same way everywhere
- Currency and units: "Rp 79.000", "Rp 48,2 jt", "12,4%" (Indonesian
  format when the request is Indonesian; otherwise the user's locale).
- Demo names and places: realistic and varied (Sinta Maharani, Ketut
  Arsana, Butet Simanjuntak; Medan, Makassar, Malang), one name at most
  twice per card, each with a role or trade.

## 3. Slop copy patterns to rewrite

These patterns read as AI-generated. The lint rule "slop" catches the
phrase list below automatically in design_add_shape /
design_update_shape responses and via design_lint; the patterns here
need judgment:

- "Not X, but Y" cadence ("Not a tool, but a companion") - at most once
  per product, and only if the contrast is the point.
- Virtue words with no referent: honest, calm, truly, simple, effortless.
- Punchy one-word fragments everywhere ("Built. Shipped. Loved.") - one
  is a style choice, a screen of them is noise.
- Round bombastic stats ("99% happier customers") without a source or a
  concrete referent.

## 4. Forbidden phrases (auto-flagged)

These exact phrases trigger a `[warn] slop` lint finding. Word-boundary,
case-insensitive; layers named "Input" or "Placeholder" are exempt
(sample input text):

- en: "learn more", "click here", "unlock", "seamless", "next-level",
  "game changer", "empower your"
- id: "solusi terbaik", "revolusioner", "tingkatkan produktivitas",
  "pelajari lebih lanjut", "klik di sini", "lorem ipsum", "judul fitur"

If a link must exist, write the destination ("See pricing", "Open the
project board"). If a feature needs a name, use the real one, not
"Feature title".

## 5. Workflow

1. Write the content BEFORE the layout: list the claims, numbers, and
   labels per section, then draw around them. Content invented after
   the boxes always ends up generic.
2. Keep terms consistent (the same object keeps the same name on every
   screen; settings is always Settings, never Preferences).
3. When the lint response flags slop or when you catch a pattern from
   section 3, rewrite immediately in the same turn: concrete claim,
   real number, named object.

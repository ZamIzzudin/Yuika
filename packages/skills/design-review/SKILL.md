---
name: design-review
description: Self-review a finished design screen before reporting done - run design_lint, answer six questions from the actual geometry and text, fix everything in one pass, then report what remains. Use when a screen or page is complete, before telling the user the design is finished, or when the user asks you to check your own design.
license: MIT
metadata:
  yui:
    category: design
    status: ready
    personas: [yui-designer]
    tags: [design, review, quality, critique, kritik, design-review, feedback]
    when_to_use: "critiquing a design against principles with actionable feedback"
---

# Design Review: six questions, one fix pass

Review is a separate step from building. A screen is not done because the
shapes were added; it is done because it survived these questions.

## 1. Flow

1. Call `design_lint` (fileId, pageId) on the finished page. Note every
   error first, then warns, then infos.
2. Re-read the page via `design_get_file` and answer the six questions
   below from the actual geometry and text, not from memory of what you
   intended.
3. Fix everything in ONE pass: one batch of design_update_shape calls
   for all findings (lint + your own). Do not rebuild the page from
   scratch; edit in place.
4. Report: fixed findings, plus any remaining non-error findings with a
   one-line reason (estimates that are actually fine, intentional
   choices). Re-run design_lint only if the fix pass was large.

## 2. The six questions

1. **Intact** - any text that may be cut off, overflowing, or stacked on
   another shape? (The lint rules text-overflow and overlap are width/
   height ESTIMATES - when in doubt, widen the box or shorten the text,
   since clipping in the canvas is real.) Would a name or number twice
   as long still fit?
2. **Tidy** - left edges of aligned groups share one x? Groups read as
   groups? Badges, icons, and buttons proportional to their text? No
   dead empty slots?
3. **Readable** - any text below 12px, low-contrast text (lint: contrast,
   font-min), or text sitting on a busy or semi-transparent fill?
4. **Numbers** - totals, percentages, counts, and dates consistent
   across the screen (see design-content section 2)?
5. **Blur and skeleton** - if you squint, does ONE focal point per screen
   still dominate by size and position? Does the structure tell the
   story without reading? Any gray box standing in for real content?
6. **Swap test** - would this screen look at home on a competitor's
   product? If yes, change one thing to something only this product
   could claim (a number, a named object, a unique layout move).

## 3. Visual slop checklist

Signs the screen still looks generated (each one is a rewrite, not a
tweak):

- Purple-blue (or mesh) gradient with no brand reason behind it.
- Three identical cards in a row, each with a round icon.
- Headline with no outcome claim (see design-content).
- Gray placeholder boxes where content should be.
- Glow, blur, or glass effect on more than one element.
- Numbered labels (01, 02, 03) that are not an actual sequence.
- An overline/eyebrow on every section.
- Every card the same height even when the content differs.

## 4. Report format

Short, in the user's language: page name, findings fixed (count by
level), what remains and why, and the one thing you changed for the
swap test. No prose about process.

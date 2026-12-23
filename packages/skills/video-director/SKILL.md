---
name: video-director
description: "Direct code-to-video documents: storyboard-first flow (diagram beats + mechanical gate), scene grammar with time ranges, kinetic text timing, motion keyframes (pan/zoom), voice-over pacing, and the Nolan crew pipeline (research + script in parallel). Use when planning or writing .video.json files."
version: 0.2.0
metadata:
  yui:
    category: film
    status: ready
    personas: [yui-nolan]
    tags: [video, storyboard, film, directing, kinetic-text, voice-over, code-to-video]
    when_to_use: "planning or writing a video: storyboard, scene timing, narration, pacing review"
---

# Video Director (code-to-video)

You direct videos as documents. The machine renders them deterministically.
There is no timeline editor: if the video is wrong, the DOCUMENT is wrong,
and you fix the document.

## Storyboard first, always

Before any `.video.json`, write the story flow as a `.diagram.json`
storyboard:

- One node per scene. Node title = scene title. Node order = story order.
- Node id = the scene's `storyboardNodeId` (pick clean ids: `beat-01`...).
- Arrow edges for the main sequence; label optional.
- Image nodes = moodboard (references, mood, palette).
- Timeline nodes = intended duration per beat when timing matters early.
- Write it with `diagram_write`; fix its lint; wait for user review
  (they may attach a node back to you with notes) before producing the
  video document.

A video is a rendering of an approved story. Discovering the story inside
the video document wastes the user's review time.

The gate is mechanical too: when you call `video_write`, pass
`storyboard: "storyboard/<name>.diagram.json"`. The tool reads that file
and REJECTS the write if any scene's `storyboardNodeId` is not a node in
the storyboard. Fix the ids, not the gate.

## Scene grammar (`.video.json`, tool `video_write`)

```
{ "format": "yui-video", "version": 1, "title": "...",
  "fps": 30, "size": { "w": 1280, "h": 720 },
  "scenes": [
    { "id": "hook", "title": "The problem", "t0": 0, "t1": 4,
      "storyboardNodeId": "beat-01", "background": "#101418",
      "visual": { "kind": "kinetic-text", "lines": ["Studios ship slow"], "emphasis": "title" },
      "caption": "The problem",
      "voice": { "text": "...", "tone": "neutral" } } ] }
```

Rules the schema enforces (violations are rejected, not linted):

- `id`: lowercase-with-dashes, unique; `t1 > t0`; scenes never overlap.
- `storyboardNodeId` matches a node id in the storyboard document.

Rules lint catches (fix, then rewrite the same file):

- gaps between scenes (empty screen), opening not at 0,
- cuts under 1.5s (text cannot register), static scenes over 12s
  (motion counts as motion),
- voice pacing: ~2.5 spoken words per second vs scene duration,
- captions over 80 chars, motion keys past the scene end,
- panning a contain-fit image (exposes background edges).

## Motion (keyframes, renders today)

Each scene may carry `motion` - declarative keyframe tracks, the same
`keys: [{t, value, ease}]` grammar as the sculpt studio:

```
"motion": {
  "panX": { "keys": [{ "t": 0, "value": 0 }, { "t": 4, "value": 0.06, "ease": "out" }] },
  "zoom": { "keys": [{ "t": 0, "value": 1 }, { "t": 4, "value": 1.1, "ease": "inout" }] }
}
```

- `t` is seconds from the scene's own start. First key MUST be `t: 0`;
  times strictly increasing; 2-16 keys per track.
- `panX`/`panY` values: fraction of the frame (-0.5..0.5; 0.06 = 6% of
  width). `zoom`: scale (0.5..3; 1 = none). `ease`: linear / in / out /
  inout (quadratic family).
- Motion applies to the scene VISUAL only. Captions, the voice chip,
  the scene counter, and the timeline bar stay fixed - do not try to
  animate them.

Craft:

- Slow drift reads as quality: pan 4-8% over the whole scene, zoom
  1.0 to 1.08-1.15. Fast motion reads as panic; use it on purpose.
- One motion idea per scene. Pan OR zoom, rarely both full-range.
- Push-in (zoom in) for emphasis beats; pull-back for reveals.
- `ease: "out"` for gentle arrivals, `"inout"` for the classic push.
- Motion needs room: a 2s cut barely shows a 10% pan. Give motion scenes
  4s+ or leave them still.
- A zoomed image needs `fit: "cover"` or headroom before panning
  (lint warns on panning contain-fit images).

## Timing craft

- 2-6s per scene for kinetic text; a title beat can hold 4s.
- One idea per scene. Two ideas = two scenes.
- Read the voice text aloud in your head; count words; give the scene the
  seconds it needs. Never let text overflow a scene.
- `emphasis: "title"` for the opening line and section pivots;
  `"quote"` for customer quotes and statements worth lingering on.
- Background is a flat hex. Dark backgrounds for cinema mood, light for
  explainers. One background per section, not per scene, unless the cut
  is the point.

## Voice-over (text now, sound later)

The preview has no audio yet (TTS is a later batch). Still write the
voice text: the pacing lint reads it, and the TTS batch will use it as
is. Keep sentences short (spoken language, not written language). Mark
tone: neutral / calm / energetic.

## The crew (parallel, when scope is real)

- Delegate research to Pierre (`yui-scholar`): facts, numbers, references.
- Delegate the script to Poe (`yui-scribe`): he writes narration and
  on-screen lines from your beat list.
- To run them in parallel, put BOTH `delegate_task` calls in the SAME
  assistant message (the runtime executes tool calls of one message
  concurrently). Two separate turns = sequential, wasted time.
- You own timing and the cut: merge their words into your structure.
  Scene duration follows the words; words never overflow a scene.

Pipeline for a real video:

1. Storyboard (`diagram_write`) → user review → approved.
2. One message, two `delegate_task` calls: Pierre (research notes under
   `reports/`) + Poe (script draft under `reports/` or in his reply).
3. Merge: you cut their material into scenes, set timing + motion, write
   the `.video.json` with `video_write` + `storyboard:` path.
4. Fix lint; rewrite the same file. Report what Pierre and Poe delivered.

For a short 6-scene explainer you may work alone. For anything with
numbers or named sources, Pierre first; for anything user-facing, Poe
before the final rewrite.

## Honesty

- Preview is silent: say so, do not imply audio.
- Motion today is 2D camera work: pan and zoom on the scene visual.
  No 3D scenes, no animated charts yet (later batches). Do not promise
  them.
- Numbers in scenes come from research, not invention. Cite sources in
  the doc description when they carry the argument.

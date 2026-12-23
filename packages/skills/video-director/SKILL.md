---
name: video-director
description: "Direct code-to-video documents: storyboard-first flow (diagram beats), scene grammar with time ranges, kinetic text timing, voice-over pacing, and the Nolan crew pipeline (research + script in parallel). Use when planning or writing .video.json files."
version: 0.1.0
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
- Arrow edges for the main sequence; label optional.
- Image nodes = moodboard (references, mood, palette).
- Timeline nodes = intended duration per beat when timing matters early.
- Write it with `diagram_write`; fix its lint; wait for user review
  (they may attach a node back to you with notes) before producing the
  video document.

A video is a rendering of an approved story. Discovering the story inside
the video document wastes the user's review time.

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
- cuts under 1.5s (text cannot register), static scenes over 12s,
- voice pacing: ~2.5 spoken words per second vs scene duration,
- captions over 80 chars.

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
- You own timing and the cut: merge their words into your structure.
  Scene duration follows the words; words never overflow a scene.

For a short 6-scene explainer you may work alone. For anything with
numbers or named sources, Pierre first; for anything user-facing, Poe
before the final rewrite.

## Honesty

- Preview is silent: say so, do not imply audio.
- Current visuals are kinetic text and still images only. No camera
  moves, no 3D, no animated charts yet (later batches). Do not promise
  them.
- Numbers in scenes come from research, not invention. Cite sources in
  the doc description when they carry the argument.

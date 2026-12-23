// D233: lint video — peringatan KUALITAS (bukan error skema; skema
// menolak overlap/duplikat saat parse). Bahasa ENGLISH (UI copy rule).
// Pola diagram lint: { level, rule, message, target? }.
import type { VideoDoc } from "./model.js";

export interface VideoLintIssue {
  level: "warn" | "info";
  rule: string;
  message: string;
  target?: string;
}

/** Heuristik timing & pacing; deterministik, urut scene lalu rule. */
export function videoLint(doc: VideoDoc): VideoLintIssue[] {
  const out: VideoLintIssue[] = [];
  const sorted = [...doc.scenes].sort((a, b) => a.t0 - b.t0);

  if (sorted[0] && sorted[0].t0 > 0) {
    out.push({
      level: "warn",
      rule: "video-opening-gap",
      message: `first scene starts at ${sorted[0].t0}s; viewers see an empty screen before it`,
      target: sorted[0].id,
    });
  }

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!;
    const cur = sorted[i]!;
    if (cur.t0 > prev.t1) {
      out.push({
        level: "warn",
        rule: "video-scene-gap",
        message: `gap ${cur.t0 - prev.t1}s between ${prev.id} and ${cur.id} renders as an empty screen`,
        target: cur.id,
      });
    }
  }

  for (const s of sorted) {
    const d = s.t1 - s.t0;
    if (d < 1.5) {
      out.push({
        level: "warn",
        rule: "video-rapid-cut",
        message: `scene ${s.id} lasts ${d}s; kinetic text needs at least 1.5s to register`,
        target: s.id,
      });
    } else if (d > 12) {
      out.push({
        level: "warn",
        rule: "video-static-scene",
        message: `scene ${s.id} lasts ${d}s with no motion; split it or add motion (Batch B)`,
        target: s.id,
      });
    }
    if (!s.storyboardNodeId) {
      out.push({
        level: "info",
        rule: "video-no-storyboard-ref",
        message: `scene ${s.id} has no storyboardNodeId; story flow review cannot trace it back`,
        target: s.id,
      });
    }
    if (s.voice) {
      // ~150 kata/menit bicara → ~2.5 kata/detik.
      const words = s.voice.text.split(/\s+/).filter(Boolean).length;
      const need = Math.round((words / 2.5) * 10) / 10;
      if (need > d) {
        out.push({
          level: "warn",
          rule: "voice-pace",
          message: `scene ${s.id}: ${words} words need about ${need}s at a natural pace (scene is ${d}s)`,
          target: s.id,
        });
      }
    }
    if (s.caption && s.caption.length > 80) {
      out.push({
        level: "info",
        rule: "caption-long",
        message: `scene ${s.id} caption is long; keep subtitles under 80 chars for one line`,
        target: s.id,
      });
    }
  }
  return out;
}

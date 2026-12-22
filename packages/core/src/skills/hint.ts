// @yuika/core, D207: matcher hint skill deterministik. Sebelum turn dikirim,
// teks user di-scan terhadap index skill persona (nama + tags + when_to_use);
// ada kecocokan → runtime meng-inject pengingat "WAJIB skill_view dulu".
// Tidak bergantung kebiasaan model: mekanisme di mesin, bukan imbauan.
import type { SkillIndexEntry } from "./loader.js";

/** Tag terlalu generik untuk jadi pemicu tunggal (butuh kecocokan kedua). */
const GENERIC = new Set([
  "design", "skill", "product", "project", "management", "planning", "code",
  "coding", "web", "data", "docs", "document", "writing", "research", "test",
  "quality", "basic", "basics", "craft", "taste", "tool", "tools", "agent",
  "ai", "3d", "asset", "workflow", "report", "review", "build", "guide",
  "conventions", "analysis", "visualization", "output", "style", "ui",
]);

const WORD = /[a-z0-9]{4,}/g;

function tokenize(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.toLowerCase().matchAll(WORD)) out.add(m[0]!);
  return out;
}

function nameTokens(name: string): string[] {
  return name.split(/[-_]/).filter((t) => t.length >= 4);
}

/**
 * Kembalikan skill yang relevan dengan teks user, urut skor menurun.
 * Kecocokan: (a) token nama skill (skor 2), (b) tag domain (skor 1; tag
 * generik hanya dihitung bila ada kecocokan lain), (c) kata domain dari
 * when_to_use (skor 1). Skill lolos bila skor >= 2, ATAU satu kecocokan
 * tag/kata non-generik. Batas 3 hasil supaya hint tidak banjir token.
 */
export function matchSkillsForHint(userText: string, skills: SkillIndexEntry[]): SkillIndexEntry[] {
  const words = tokenize(userText);
  if (words.size === 0) return [];
  const scored: { skill: SkillIndexEntry; score: number }[] = [];
  for (const sk of skills) {
    let score = 0;
    let specificHit = false;
    for (const t of nameTokens(sk.name)) {
      if (words.has(t)) {
        score += 2;
        specificHit = true;
      }
    }
    const whenWords = sk.whenToUse ? [...sk.whenToUse.toLowerCase().matchAll(WORD)].map((m) => m[0]!) : [];
    for (const tag of sk.tags) {
      if (tag.length < 4) continue;
      const hits = tag.split(/[-_\s]+/).every((p) => words.has(p));
      if (hits) {
        score += 1;
        if (!GENERIC.has(tag)) specificHit = true;
      }
    }
    for (const w of whenWords) {
      if (words.has(w) && !GENERIC.has(w)) {
        score += 1;
        specificHit = true;
      }
    }
    if (score >= 2 || (score >= 1 && specificHit)) scored.push({ skill: sk, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.skill.name.localeCompare(b.skill.name))
    .slice(0, 3)
    .map((x) => x.skill);
}

/**
 * Teks pengingat yang di-inject untuk turn itu (English, bukan UI copy).
 * D208: MULTI-SKILL: semua kecocokan wajib dimuat, bukan cuma teratas;
 * satu turn boleh (bahkan diharapkan) memakai beberapa skill: bagian
 * analisis/riset/rencana/eksekusi/evaluasi bisa masing-masing beda skill.
 */
export function buildSkillHintMessage(matches: SkillIndexEntry[]): string {
  const names = matches.map((m) => m.name).join(", ");
  return [
    `[skill hint] The user request matches these bundled skills: ${names}.`,
    `You MUST call skill_view on EACH skill listed above that covers any part`,
    `of this task (not only the first), and follow each one for the part it`,
    `covers. One turn may combine several skills: a request that spans`,
    `analysis, research, planning, execution, and evaluation may need one`,
    `skill per kind of work. Answering any part from memory when a matching`,
    `skill exists is a quality failure. If a skill turns out to be a poor fit`,
    `after reading it, say so and continue. This reminder applies to this turn only.`,
  ].join(" ");
}

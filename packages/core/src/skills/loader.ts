// @yuika/core, skills loader: format SKILL.md agentskills.io-compatible .
// Progressive disclosure: index hanya {name, description}; isi penuh via skill_view.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { moduleLogger } from "../logger.js";

export interface SkillFrontmatter {
  name: string;
  description: string;
  version?: string;
  author?: string;
  platforms?: string[];
  metadata?: {
    yui?: {
      tags?: string[];
      category?: string;
      personas?: string[];
      status?: string;
      /** D207: konteks kapan skill dibutuhkan (kalimat pendek English,
       *  kata-kata domain = pemicu matcher hint otomatis di loop). */
      when_to_use?: string;
    };
  };
  [k: string]: unknown;
}

export interface SkillIndexEntry {
  name: string;
  description: string;
  /** D207: tags domain (pemicu matcher hint skill otomatis di loop). */
  tags: string[];
  /** D207: konteks kapan skill dibutuhkan (metadata.yui.when_to_use). */
  whenToUse: string | null;
}

export interface Skill extends SkillIndexEntry {
  frontmatter: SkillFrontmatter;
  body: string;
  dir: string;
 /** lifecycle: draft (hasil sesi) → tested (direview) → ready (siap assign).
   *  Skill seed tanpa status eksplisit = ready. */
  status: "draft" | "tested" | "ready";
  /** Persona pemilik (metadata.yui.personas), inventory “apa yang persona bisa”. */
  personas: string[];
  /** Kategori utk pengelompokan UI (metadata.yui.category; D104). Draft tanpa
   *  kategori (hasil skill_propose) jatuh ke “general”. */
  category: string;
}

function parseSkillMd(text: string): { frontmatter: SkillFrontmatter; body: string } {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) throw new Error("SKILL.md tanpa frontmatter");
  const frontmatter = YAML.parse(m[1]!) as SkillFrontmatter;
  if (!frontmatter.name || !frontmatter.description) {
    throw new Error("SKILL.md frontmatter butuh name & description");
  }
  return { frontmatter, body: m[2]!.trim() };
}

export function loadSkill(dir: string): Skill {
  const raw = fs.readFileSync(path.join(dir, "SKILL.md"), "utf-8");
  const { frontmatter, body } = parseSkillMd(raw);
  const rawStatus = frontmatter.metadata?.yui?.status;
  const status = rawStatus === "draft" || rawStatus === "tested" ? rawStatus : "ready";
  return {
    name: frontmatter.name,
    description: frontmatter.description,
    tags: frontmatter.metadata?.yui?.tags ?? [],
    whenToUse: frontmatter.metadata?.yui?.when_to_use?.trim() || null,
    frontmatter,
    body,
    dir,
    status,
    personas: frontmatter.metadata?.yui?.personas ?? [],
    category: frontmatter.metadata?.yui?.category?.trim() || "general",
  };
}

export { matchSkillsForHint, buildSkillHintMessage } from "./hint.js";

export function listSkills(skillsDir: string): Skill[] {
  if (!fs.existsSync(skillsDir)) return [];
  return fs
    .readdirSync(skillsDir, { withFileTypes: true })
 // "drafts" = area antrean , bukan skill aktif.
    .filter((d) => d.isDirectory() && !d.name.startsWith(".") && d.name !== "drafts")
    .map((d) => path.join(skillsDir, d.name))
    // Robustness: SATU draf rusak (YAML frontmatter invalid, dsb.) TIDAK boleh
    // merobohkan seluruh loader, lewati dengan warning (kasus nyata 2026-11:
    // draf hasil latihan berisi description dengan koma tak terkutip).
    .flatMap((dir) => {
      try {
        return [loadSkill(dir)];
      } catch (e) {
        moduleLogger("skills").warn({ dir: path.basename(dir) }, `skill skipped: ${e instanceof Error ? e.message : e}`);
        return [];
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** D130: deteksi pemanggilan skill di awal teks user: "/<nama-skill> ...".
 * Cocokkan token (case-insensitive) dengan skill siap pakai; tidak cocok →
 * bukan pemanggilan ("/" bisa karakter biasa, mis. path/file).
 * D178: token bisa LEBIH DARI SATU dan di mana pun posisinya (awal,
 * tengah, akhir prompt — selama whitespace-delimited): "pake /a lalu /b"
 * meng-inject keduanya. Urutan = kemunculan pertama; duplikat diabaikan. */
export function parseSkillInvocation(
  text: string,
  skills: Skill[],
): { skills: Array<{ name: string; body: string }> } {
  const out: Array<{ name: string; body: string }> = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(/(^|\s)\/([a-zA-Z0-9][a-zA-Z0-9_-]*)(?=\s|$)/g)) {
    const slug = m[2]!.toLowerCase();
    const s = skills.find((x) => x.name.toLowerCase() === slug);
    if (s && !seen.has(s.name)) {
      seen.add(s.name);
      out.push({ name: s.name, body: s.body });
    }
  }
  return { skills: out };
}

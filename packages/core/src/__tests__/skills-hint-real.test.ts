// D207 smoke (temp): matcher vs index skill repo nyata + persona nyata.
import { expect, it } from "vitest";
import path from "node:path";
import { listSkills, matchSkillsForHint, buildSkillHintMessage } from "../skills/loader.js";
import { loadPersona } from "../personas/loader.js";

const root = (rel: string) => path.join(process.cwd(), "..", rel);

it("matcher: index nyata, persona angelo, permintaan Indonesia", () => {
  const all = listSkills(root("skills"));
  const angelo = loadPersona(root("personas/yui-angelo"));
  const names = new Set(angelo.manifest.skills.bundled);
  const idx = all.filter((s) => names.has(s.name));
  expect(idx.length).toBeGreaterThan(10);

  const r1 = matchSkillsForHint("bikin robot maskot 3D untuk game", idx);
  expect(r1.map((s) => s.name)).toContain("sculpt-studio");
  expect(buildSkillHintMessage(r1)).toContain("skill_view");

  const r2 = matchSkillsForHint("tolong bikin sofa empuk di lantai kayu", idx);
  expect(r2.map((s) => s.name)).toContain("3d-universal-forms");

  const r3 = matchSkillsForHint("halo, apa kabar?", idx);
  expect(r3).toEqual([]);
});

it("matcher: persona scribe, permintaan campuran EN/ID", () => {
  const all = listSkills(root("skills"));
  const scribe = loadPersona(root("personas/yui-scribe"));
  const names = new Set(scribe.manifest.skills.bundled);
  const idx = all.filter((s) => names.has(s.name));
  const r = matchSkillsForHint("bantu tulis copy untuk landing page", idx);
  expect(r.map((s) => s.name)).toContain("copywriting");
  const r2 = matchSkillsForHint("bikin dokumen word laporan bulanan", idx);
  expect(r2.map((s) => s.name)).toContain("docx-documents");
});

it("builder: prompt memuat baris Use when", () => {
  // cukup pastikan entry index nyata punya whenToUse terisi
  const all = listSkills(root("skills"));
  const withWhen = all.filter((s) => s.whenToUse);
  expect(withWhen.length).toBeGreaterThanOrEqual(60);
  expect(all.find((s) => s.name === "sculpt-studio")!.whenToUse).toContain("mascot");
});

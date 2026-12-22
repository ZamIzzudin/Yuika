// D207: matcher hint skill — unit cepat (deterministik, tanpa I/O).
import { describe, expect, it } from "vitest";
import { matchSkillsForHint, buildSkillHintMessage, type SkillIndexEntry } from "../skills/loader.js";

const sk = (name: string, tags: string[], whenToUse: string | null = null): SkillIndexEntry => ({
  name,
  description: "d",
  tags,
  whenToUse,
});

const INDEX = [
  sk("sculpt-studio", ["3d", "asset", "glb", "sculpt", "prop", "mascot", "robot"], "building a 3D asset, robot, mascot, prop, or product mockup"),
  sk("diagram-maker", ["diagram", "chart", "graph"], "drawing a diagram, chart, or flow graph"),
  sk("copywriting", ["copy", "copywriting", "landing"], "writing marketing or product copy"),
];

describe("matchSkillsForHint (D207)", () => {
  it("teks domain 3D → sculpt-studio (tag non-generik)", () => {
    expect(matchSkillsForHint("bikin robot maskot 3D untuk game", INDEX).map((s) => s.name)).toContain("sculpt-studio");
  });
  it("teks diagram → diagram-maker", () => {
    expect(matchSkillsForHint("tolong gambar diagram alur sistem", INDEX).map((s) => s.name)).toContain("diagram-maker");
  });
  it("teks copy → copywriting", () => {
    expect(matchSkillsForHint("bantu tulis copy landing page produk", INDEX).map((s) => s.name)).toContain("copywriting");
  });
  it("sapaan biasa → tanpa hint", () => {
    expect(matchSkillsForHint("halo apa kabar hari ini", INDEX)).toEqual([]);
  });
  it("maksimal 3 hasil, urut skor", () => {
    const out = matchSkillsForHint("bikin robot mascot diagram chart copy landing 3D", INDEX);
    expect(out.length).toBeLessThanOrEqual(3);
    expect(out[0]!.name).toBe("diagram-maker"); // skor terbanyak (name 2 + tag 2 + when 2)
    expect(out.map((s) => s.name)).toContain("sculpt-studio");
  });
  it("hint message menyebut skill_view wajib", () => {
    const msg = buildSkillHintMessage([INDEX[0]!]);
    expect(msg).toContain("[skill hint]");
    expect(msg).toContain("skill_view");
    expect(msg).toContain("sculpt-studio");
  });
  it("D208: hint message mewajibkan TIAP skill yang cocok (multi-skill)", () => {
    const msg = buildSkillHintMessage([INDEX[0]!, INDEX[1]!]);
    expect(msg).toContain("sculpt-studio");
    expect(msg).toContain("diagram-maker");
    expect(msg).toContain("EACH skill");
    expect(msg).toContain("not only the first");
    // pesan lama (bias tunggal) tidak boleh muncul lagi
    expect(msg).not.toMatch(/skill_view\("/);
  });
});

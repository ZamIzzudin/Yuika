// D180: unit test contract attach part .sculpt (lib/sculpt/ref.ts) —
// ekstraksi blok, kap, roundtrip build/parse, CRLF, label tanpa em dash.
import { describe, expect, it } from "vitest";
import {
  buildSculptAttachmentText,
  extractPartBlocks,
  makeSculptRefs,
  MAX_SCULPT_PARTS_PER_REF,
  MAX_SCULPT_REFS,
  parseSculptAttachment,
  sculptRefLabel,
} from "../ref";

const SRC = [
  'scene "Courier Bot"',
  "part foot_l = box(0.16, 0.10, 0.26).move(x=-0.10, z=-0.03)",
  "  mat color=#f6ad55 metal=0.1 rough=0.45 name=\"boot\"",
  "  parent none",
  "",
  "part foot_r = foot_l.mirror(x=1)",
  "  mat color=#f6ad55 metal=0.1 rough=0.45",
  "",
  "part body = sphere(r=0.20, seg=48) + cyl(r=0.20, h=0.46)",
  "  mat color=#2b6cb0 metal=0.3 rough=0.5",
  "  parent none",
  "",
  'render w=1024 h=768 bg=#eef1f5 az=32 el=16',
  "",
].join("\n");

describe("D180 extractPartBlocks", () => {
  it("blok part memuat baris lanjutan mat/parent sampai part/scene/render berikutnya", () => {
    const m = extractPartBlocks(SRC);
    expect([...m.keys()].sort()).toEqual(["body", "foot_l", "foot_r"]);
    expect(m.get("foot_l")).toContain("mat color=#f6ad55");
    expect(m.get("foot_l")).toContain("parent none");
    expect(m.get("foot_r")).toContain("foot_l.mirror(x=1)");
    // render = batas akhir blok body
    expect(m.get("body")).not.toContain("render");
  });

  it("sumber CRLF (file Windows) tidak merusak ekstraksi", () => {
    const m = extractPartBlocks(SRC.replace(/\n/g, "\r\n"));
    expect(m.get("foot_r")).toContain("mat color=#f6ad55");
    expect([...m.keys()]).toHaveLength(3);
  });
});

describe("D180 makeSculptRefs + label", () => {
  it("payload sejajar partNames/blocks dan mengkap jumlah part", () => {
    const refs = makeSculptRefs("assets/courier-bot.sculpt", SRC, "Courier Bot", 11, [
      "arm_l",
      "foot_r",
    ]);
    expect(refs).toHaveLength(1);
    const r = refs[0]!;
    expect(r.fileName).toBe("courier-bot.sculpt");
    expect(r.title).toBe("Courier Bot");
    expect(r.totalParts).toBe(11);
    expect(r.partNames).toEqual(["arm_l", "foot_r"]);
    // part tak ada di source → placeholder eksplisit (bukan blok kosong)
    expect(r.blocks[0]).toContain("source not found");
    expect(r.blocks[1]).toContain("foot_l.mirror");
  });

  it("kap MAX_SCULPT_PARTS_PER_REF dipatuhi", () => {
    const names = Array.from({ length: MAX_SCULPT_PARTS_PER_REF + 5 }, (_, i) => `p${i}`);
    const refs = makeSculptRefs("a.sculpt", SRC, "", 20, names);
    expect(refs[0]!.partNames).toHaveLength(MAX_SCULPT_PARTS_PER_REF);
    expect(MAX_SCULPT_PARTS_PER_REF).toBeLessThanOrEqual(8);
    expect(MAX_SCULPT_REFS).toBeLessThanOrEqual(3);
  });

  it("label chip ringkas: file + parts dipangkas + tanpa em dash", () => {
    const refs = makeSculptRefs("assets/cour.sculpt", SRC, "Cour", 11, [
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
    const l = sculptRefLabel(refs[0]!);
    expect(l).toBe('cour.sculpt "Cour" / parts: a, b, c +2');
    expect(l).not.toMatch(/[\u2014\u2013]/);
  });

  it("tanpa part terpilih → refs kosong", () => {
    expect(makeSculptRefs("a.sculpt", SRC, "", 3, [])).toEqual([]);
  });
});

describe("D180 roundtrip build → parse", () => {
  it("parse mengembalikan label, source, dan teks user bersih", () => {
    const refs = makeSculptRefs("assets/cour.sculpt", SRC, "Courier Bot", 11, [
      "foot_l",
      "foot_r",
    ]);
    const text = buildSculptAttachmentText(refs);
    const p = parseSculptAttachment(
      `make these parts thicker\n\n${text}`,
    );
    expect(p).not.toBeNull();
    expect(p!.labels).toHaveLength(1);
    expect(p!.labels[0]).toContain("assets/cour.sculpt");
    expect(p!.labels[0]).toContain("foot_l, foot_r (2 of 11)");
    expect(p!.source).toContain("part foot_r = foot_l.mirror(x=1)");
    expect(p!.source).toContain("part foot_l = box(");
    expect(p!.text).toBe("make these parts thicker");
    // hint live data tidak bocor ke teks bubble
    expect(p!.text).not.toContain("asset3d");
  });

  it("marker + fence utuh (tanpa em dash); parse pesan tanpa attachment = null", () => {
    const refs = makeSculptRefs("a.sculpt", SRC, "", 3, ["body"]);
    const text = buildSculptAttachmentText(refs);
    expect(text).toContain("[sculpt parts attached]");
    expect(text).toContain("```sculpt");
    expect(text).not.toMatch(/[\u2014\u2013]/);
    expect(parseSculptAttachment("pesan biasa tanpa lampiran")).toBeNull();
  });
});

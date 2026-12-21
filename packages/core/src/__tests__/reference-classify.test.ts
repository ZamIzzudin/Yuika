// D191: test classify (upgrade v1.2 section 6) - kompleksitas C0-C4,
// rute fast/structured/advanced, budget iterasi, pemeriksaan peran
// warna (mascot inversion) - deterministic, English error paths.
import { describe, expect, it } from "vitest";
import { classifyComplexity, colorRoleFindings, colorDistance, COLOR_ROLE_THRESHOLD } from "../reference/classify.js";
import type { ReferenceManifest } from "../reference/types.js";
import { lampManifest, robotManifest, mascotManifest } from "./fixtures/reference.js";

describe("classifyComplexity (D191)", () => {
  it("mascot 3 part / 2 material / single image -> C1 fast, budget 2", () => {
    const r = classifyComplexity(mascotManifest());
    expect(r.complexityClass).toBe("C1");
    expect(r.route).toBe("fast");
    expect(r.maxRefinements).toBe(2);
    expect(r.routeReason).toContain("class C1");
    expect(r.signals.some((s) => s.includes("3 part(s)"))).toBe(true);
  });

  it("lamp 3 part -> C1 fast; robot multi-view -> structured/advanced", () => {
    const lamp = classifyComplexity(lampManifest());
    expect(lamp.route).toBe("fast");
    const robot = classifyComplexity(robotManifest());
    // robot: multi-view + 5 part -> minimal C2 structured.
    expect(["structured", "advanced"]).toContain(robot.route);
    expect(robot.maxRefinements).toBeGreaterThan(lamp.maxRefinements);
  });

  it("1 part / 1 material / primitif didukung -> C0 budget 1", () => {
    const m = mascotManifest();
    m.parts = [m.parts[0]!];
    m.materials = [m.materials.find((x) => x.id === "mat_body")!];
    const r = classifyComplexity(m);
    expect(r.complexityClass).toBe("C0");
    expect(r.route).toBe("fast");
    expect(r.maxRefinements).toBe(1);
  });

  it("organic hints (tail/claw/wing) -> naik minimal C3 advanced", () => {
    const m = lampManifest();
    m.parts[0]!.semanticType = "tail";
    const r = classifyComplexity(m);
    expect(["C3", "C4"]).toContain(r.complexityClass);
    expect(r.route).toBe("advanced");
    expect(r.maxRefinements).toBeGreaterThanOrEqual(4);
  });

  it("21+ part -> C4", () => {
    const m = lampManifest();
    for (let i = 0; i < 20; i++) {
      m.parts.push({
        ...m.parts[0]!,
        id: `extra_${i}`,
        name: `extra_${i}`,
        relativeBounds: { min: [0.4, 0.4, 0.4], max: [0.45, 0.45, 0.45] },
      });
    }
    const r = classifyComplexity(m);
    expect(r.complexityClass).toBe("C4");
    expect(r.route).toBe("advanced");
    expect(r.maxRefinements).toBe(6);
  });

  it("deterministik: manifest sama = hasil sama", () => {
    expect(JSON.stringify(classifyComplexity(robotManifest()))).toBe(JSON.stringify(classifyComplexity(robotManifest())));
  });
});

describe("colorRoleFindings (D191 section 5.1 Stage C)", () => {
  it("mascot benar: badan putih = dominan putih -> TIDAK ada finding peran", () => {
    const f = colorRoleFindings(mascotManifest());
    expect(f.filter((x) => x.includes("largest part"))).toHaveLength(0);
  });

  it("inversi mascot: badan hitam + dominan putih -> finding jelas (English)", () => {
    const m = mascotManifest();
    m.materials.find((x) => x.id === "mat_body")!.baseColorHex = "#141414";
    const f = colorRoleFindings(m);
    expect(f.some((x) => x.includes("largest part \"body\"") && x.includes("verify the body and feature color roles"))).toBe(true);
  });

  it("dominantColorHex absen -> finding minta warna dominan", () => {
    const m = lampManifest();
    const f = colorRoleFindings(m);
    expect(f.some((x) => x.includes("dominantColorHex is absent"))).toBe(true);
  });

  it("dominan tak dimiliki material manapun -> finding", () => {
    const m = mascotManifest();
    m.object.dominantColorHex = "#ff8000";
    const f = colorRoleFindings(m);
    expect(f.some((x) => x.includes("no material matches the declared dominant color"))).toBe(true);
  });

  it("colorDistance: putih vs hitam ~1; warna sama 0", () => {
    expect(colorDistance("#ffffff", "#000000")).toBeGreaterThan(0.99);
    expect(colorDistance("#f5f5f0", "#f5f5f0")).toBe(0);
    expect(colorDistance("#f5f5f0", "#eeeeee")).toBeLessThan(COLOR_ROLE_THRESHOLD);
  });

  it("tanpa relativeBounds -> finding jujur, bukan error", () => {
    const m = mascotManifest() as ReferenceManifest;
    m.object.dominantColorHex = "#f5f5f0";
    for (const p of m.parts) p.relativeBounds = undefined;
    const f = colorRoleFindings(m);
    expect(f.some((x) => x.includes("no part carries relativeBounds"))).toBe(true);
  });
});

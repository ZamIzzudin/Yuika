// D230: helper deteksi perubahan konten artefak (progressive delivery).
import { describe, expect, it } from "vitest";
import type { FileNode } from "@yuika/contracts";
import { artifactSizesChanged, collectArtifactSizes } from "../artifactWatch";

const tree = (files: [string, number][]): FileNode[] => {
  const nodes: FileNode[] = [];
  let curDir: FileNode | null = null;
  for (const [relPath, size] of files) {
    const [dir, name] = relPath.includes("/")
      ? [relPath.slice(0, relPath.lastIndexOf("/")), relPath.slice(relPath.lastIndexOf("/") + 1)]
      : ["", relPath];
    if (!curDir || curDir.relPath !== dir) {
      curDir = { name: dir || ".", relPath: dir, dir: true, size: 0, children: [] };
      nodes.push(curDir);
    }
    curDir.children!.push({ name, relPath, dir: false, size });
  }
  return nodes;
};

describe("D230 collectArtifactSizes", () => {
  it("kumpulkan suffix kind (case-insensitive), abaikan file lain; mtime dipakai bila ada", () => {
    const t = tree([
      ["assets/robot.sculpt", 1200],
      ["assets/robot.png", 48000],
      ["reports/revenue.diagram.json", 900],
      ["README.md", 40],
    ]);
    const sculpt = collectArtifactSizes(t, ".sculpt");
    const diag = collectArtifactSizes(t, ".diagram.json");
    expect(sculpt.size).toBe(1);
    expect(sculpt.get("assets/robot.sculpt")).toBe(1200);
    expect(diag.size).toBe(1);
    expect(diag.get("reports/revenue.diagram.json")).toBe(900);
    // node dengan mtime → signature = mtime (re-write ukuran sama tetap kena)
    const t2 = tree([["a.sculpt", 100]]);
    t2[0]!.children![0]!.mtime = 1721710800123;
    expect(collectArtifactSizes(t2, ".sculpt").get("a.sculpt")).toBe(1721710800123);
  });

  it("nested folder di-walk rekursif; suffix besar-case tetap kena", () => {
    const t = tree([
      ["a/b/c/Deep.Sculpt", 5],
      ["a/other.txt", 1],
    ]);
    expect([...collectArtifactSizes(t, ".sculpt").keys()]).toEqual(["a/b/c/Deep.Sculpt"]);
  });
});

describe("D230 artifactSizesChanged", () => {
  it("size sama → false; size berubah (re-save path sama) → true; mtime berubah dengan size sama → true", () => {
    const a = new Map([["assets/robot.sculpt", 1200]]);
    expect(artifactSizesChanged(a, new Map([["assets/robot.sculpt", 1200]]))).toBe(false);
    expect(artifactSizesChanged(a, new Map([["assets/robot.sculpt", 2400]]))).toBe(true);
    expect(artifactSizesChanged(a, new Map([["assets/robot.sculpt", 1721710800123]]))).toBe(true);
  });

  it("file muncul/hilang (jumlah beda) → true", () => {
    const a = new Map([["x.diagram.json", 10]]);
    expect(artifactSizesChanged(a, new Map<string, number>())).toBe(true);
    expect(artifactSizesChanged(new Map<string, number>(), a)).toBe(true);
    expect(artifactSizesChanged(a, new Map([["x.diagram.json", 10], ["y.diagram.json", 5]]))).toBe(true);
  });
});

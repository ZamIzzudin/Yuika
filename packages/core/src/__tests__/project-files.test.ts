import { describe, expect, it, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildFileTree, buildFileTreeEx, readProjectFile, safeProjectPath } from "../project/files.js";

let root: string;

describe("project files ( v0)", () => {
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "yui-files-"));
  });

  it("tree: folder dulu (AZ), file dotfile & node_modules disembunyikan", () => {
    fs.mkdirSync(path.join(root, "code"));
    fs.mkdirSync(path.join(root, ".git"));
    fs.mkdirSync(path.join(root, "node_modules")); // berkas anggota tidak dibuat, cukup foldernya
    fs.writeFileSync(path.join(root, "code", "a.html"), "<p>x</p>");
    fs.writeFileSync(path.join(root, "z.md"), "# z");
    const t = buildFileTree(root);
    expect(t.map((n) => n.name)).toEqual(["code", "z.md"]); // folder dulu, dotfile/nm hilang
    expect(t[0]!.children).toHaveLength(1);
  });

  it("safeProjectPath: traversal ditolak, path dalam diterima", () => {
    expect(() => safeProjectPath(root, "../escape.txt")).toThrow(/di luar project/);
    expect(() => safeProjectPath(root, "code/../../escape")).toThrow(/di luar project/);
    expect(safeProjectPath(root, "reports/x.md")).toBe(path.resolve(root, "reports/x.md"));
  });

  it("readProjectFile: isi utuh; >256 KB → truncated tanpa baca", () => {
    fs.writeFileSync(path.join(root, "a.md"), "isi");
    expect(readProjectFile(root, "a.md")).toEqual({ content: "isi", size: 3, truncated: false });
    fs.writeFileSync(path.join(root, "big.txt"), "x".repeat(256 * 1024 + 1));
    const r = readProjectFile(root, "big.txt");
    expect(r.truncated).toBe(true);
    expect(r.content).toBe("");
  });

  it("readProjectFile: direktori & file hilang → error jelas", () => {
    fs.mkdirSync(path.join(root, "d"));
    expect(() => readProjectFile(root, "d")).toThrow(/direktori/);
    expect(() => readProjectFile(root, "hilang.txt")).toThrow();
  });


  it(
    "D125: tree besar -> truncated flag EKSPLISIT (batas entri), bukan senyap",
    { timeout: 30_000 },
    () => {
    // 2501 file melewati batas 2000 entri - pemotongan HARUS terdeteksi.
    // (2501 fs.writeFileSync di tmp Windows ~9 detik, timeout 30 detik.)
    const dir = path.join(root, "bulk");
    fs.mkdirSync(dir);
    for (let i = 0; i < 2501; i++) fs.writeFileSync(path.join(dir, `f${i}.md`), "x");
    const r = buildFileTreeEx(root);
    expect(r.truncated).toBe(true);
    expect(r.entries).toBeGreaterThanOrEqual(2000);
    const bulk = r.tree.find((n) => n.name === "bulk");
    expect(bulk!.children!.length).toBeGreaterThan(1900); // hampir semua termuat
    expect(bulk!.children!.length).toBeLessThan(2501); // tapi tidak semua
    },
  );

  it("D125: tree kecil -> truncated=false (perilaku normal tak berubah)", () => {
    fs.writeFileSync(path.join(root, "a.md"), "# a");
    fs.mkdirSync(path.join(root, "docs"));
    fs.writeFileSync(path.join(root, "docs", "b.md"), "# b");
    const r = buildFileTreeEx(root);
    expect(r.truncated).toBe(false);
    expect(r.entries).toBe(3);
    expect(buildFileTree(root)).toHaveLength(2); // kompatibilitas lama: tree saja
  });

  it("D125: kedalaman 10 termuat penuh (dulu terpotong di 6)", () => {
    // chain d1/d2/.../d9/file.md -> semua level tampil (MAX_DEPTH=10)
    let p = root;
    for (let i = 1; i <= 9; i++) {
      p = path.join(p, `d${i}`);
      fs.mkdirSync(p);
    }
    fs.writeFileSync(path.join(p, "deep.md"), "x");
    let node: ReturnType<typeof buildFileTree>[number] | undefined = buildFileTree(root)[0];
    let depth = 0;
    while (node?.children?.length) {
      node = node.children[0]!;
      depth++;
    }
    expect(node!.name).toBe("deep.md");
    expect(depth).toBe(9);
  });
});

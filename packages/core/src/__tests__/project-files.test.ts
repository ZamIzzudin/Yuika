import { describe, expect, it, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildFileTree, buildFileTreeEx, deleteProjectFile, readProjectFile, safeProjectPath } from "../project/files.js";

let root: string;

describe("project files ( v0)", () => {
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "yui-files-"));
  });

  it("D209: direktori _probes (probe render 3D) disembunyikan dari tree", () => {
    fs.mkdirSync(path.join(root, "_probes"));
    fs.writeFileSync(path.join(root, "_probes", "bot-front.png"), "x");
    fs.writeFileSync(path.join(root, "a.md"), "isi");
    const t = buildFileTree(root);
    expect(t.map((n) => n.name)).toEqual(["a.md"]); // _probes tidak muncul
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
    "D126: folder raksasa -> cap PER-DIREKTORI 500 + flag node, bukan senyap",
    { timeout: 30_000 },
    () => {
    // 600 file dalam SATU folder (bukan 2501): walker baru memotong per
    // direktori (MAX_CHILDREN=500) dan menandai node.truncated.
    // (600 fs.writeFileSync di tmp Windows ~3 detik.)
    const dir = path.join(root, "bulk");
    fs.mkdirSync(dir);
    for (let i = 0; i < 600; i++) fs.writeFileSync(path.join(dir, `f${i}.md`), "x");
    const r = buildFileTreeEx(root);
    expect(r.truncated).toBe(true);
    const bulk = r.tree.find((n) => n.name === "bulk");
    expect(bulk!.children).toHaveLength(500); // cap per-dir
    expect(bulk!.truncated).toBe(true); // node ditandai
    },
  );

  it(
    "D126: starvation TIDAK terjadi - subtree raksasa tidak menyembunyikan sibling root",
    { timeout: 30_000 },
    () => {
    // Repro bug user staging: walker LAMA depth-first menghabiskan budget
    // global 2000 di dalam code/ -> design/docs/reports TIDAK PERNAH tampil.
    // Subtree sengaja > 2000 entri (3 x 700 file) agar melewati cap lama.
    const code = path.join(root, "code");
    fs.mkdirSync(code);
    for (const sub of ["a", "b", "c"]) {
      fs.mkdirSync(path.join(code, sub));
      for (let i = 0; i < 700; i++) {
        fs.writeFileSync(path.join(code, sub, `f${i}.md`), "x");
      }
    }
    for (const d of ["design", "docs", "reports"]) {
      fs.mkdirSync(path.join(root, d));
      fs.writeFileSync(path.join(root, d, "keep.md"), "x");
    }
    const r = buildFileTreeEx(root);
    const names = r.tree.map((n) => n.name);
    expect(names).toEqual(["code", "design", "docs", "reports"]); // SEMUA root tampil
    // tiap subfolder terpotong cap per-direktori 500 (700 > 500)
    expect(r.truncated).toBe(true);
    const codeNode = r.tree[0]!;
    expect(codeNode.truncated).toBeUndefined(); // code/ sendiri hanya 3 anak
    for (const sub of codeNode.children!) {
      expect(sub.children).toHaveLength(500);
      expect(sub.truncated).toBe(true);
    }
    // sibling root tetap accessible (isi termuat penuh)
    for (const d of ["design", "docs", "reports"]) {
      const n = r.tree.find((x) => x.name === d)!;
      expect(n.truncated).toBeUndefined();
      expect(n.children![0]!.name).toBe("keep.md");
    }
    expect(r.entries).toBe(1 + 3 + 1500 + 3 + 3); // code+sub+file+dir+keep
    },
  );

  it("D126: urutan child dirs-dulu AZ dipertahankan saat cap", () => {
    const dir = path.join(root, "mix");
    fs.mkdirSync(dir);
    // 2 folder + 3 file; cap diuji lewat MAX_CHILDREN via folder lain:
    // cukup pastikan urutan folder sebelum file tetap konsisten.
    fs.mkdirSync(path.join(dir, "zdir"));
    fs.writeFileSync(path.join(dir, "afile.md"), "x");
    fs.mkdirSync(path.join(dir, "adir"));
    const r = buildFileTreeEx(root);
    const mix = r.tree.find((n) => n.name === "mix")!;
    expect(mix.children!.map((c) => c.name)).toEqual(["adir", "zdir", "afile.md"]);
  });

  it("D125: tree kecil -> truncated=false (perilaku normal tak berubah)", () => {
    fs.writeFileSync(path.join(root, "a.md"), "# a");
    fs.mkdirSync(path.join(root, "docs"));
    fs.writeFileSync(path.join(root, "docs", "b.md"), "# b");
    const r = buildFileTreeEx(root);
    expect(r.truncated).toBe(false);
    expect(r.entries).toBe(3);
    expect(buildFileTree(root)).toHaveLength(2); // kompatibilitas lama: tree saja
  });

  it("D125/D126: kedalaman 11 termuat penuh (dulu terpotong di 6, cap 10)", () => {
    // chain d1..d10/deep.md -> semua level tampil (MAX_DEPTH=12)
    let p = root;
    for (let i = 1; i <= 10; i++) {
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
    expect(depth).toBe(10);
  });
});

describe("deleteProjectFile (D199)", () => {
  it("hapus + snapshot teks ke revisi + rmdir direktori kosong", () => {
    fs.mkdirSync(path.join(root, "assets"));
    fs.writeFileSync(path.join(root, "assets", "robot.sculpt"), "scene v1");
    const saved: Array<[string, string]> = [];
    const fake = { saveRevision: (p: string, c: string) => void saved.push([p, c]) };
    const r = deleteProjectFile(root, "assets/robot.sculpt", fake);
    expect(r.deleted).toBe(true);
    expect(r.restored).toBe(true);
    expect(r.bytes).toBe(8);
    expect(saved).toHaveLength(1);
    expect(saved[0]![1]).toBe("scene v1");
    expect(fs.existsSync(path.join(root, "assets", "robot.sculpt"))).toBe(false);
    expect(fs.existsSync(path.join(root, "assets"))).toBe(false); // rmdir best-effort
  });

  it("biner (NUL) tanpa snapshot — restored false, file tetap terhapus", () => {
    fs.writeFileSync(path.join(root, "a.glb"), Buffer.from([0x67, 0x6c, 0x54, 0x46, 0x00, 0x02]));
    const saved: unknown[] = [];
    const r = deleteProjectFile(root, "a.glb", { saveRevision: () => void saved.push(1) });
    expect(r.restored).toBe(false);
    expect(saved).toHaveLength(0);
    expect(fs.existsSync(path.join(root, "a.glb"))).toBe(false);
  });

  it("file hilang → error English; traversal ditolak; tanpa store tetap jalan", () => {
    expect(() => deleteProjectFile(root, "nope.md")).toThrow(/file not found/);
    expect(() => deleteProjectFile(root, "../evil.txt")).toThrow(/di luar project/);
    fs.writeFileSync(path.join(root, "x.md"), "teks");
    expect(deleteProjectFile(root, "x.md")).toMatchObject({ deleted: true, restored: false });
  });
});

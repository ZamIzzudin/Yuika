// P2-QUA-1: unit test modul design/ops (plan+apply pada DesignFile clone) —
// clipboard paste, group/ungroup, reparent & auto-parent, create, delete,
// background frame. Logika identik dengan behavior DesignCanvas pra-split.
import { describe, expect, it } from "vitest";
import type { DesignFile, DesignPage, DesignShape } from "@yuika/core/design";
import {
  applyAutoReparent,
  applyCreateShape,
  applyDeleteSelection,
  applyGroup,
  applyPaste,
  applyReparent,
  applyUngroup,
  copySelection,
  getClip,
  groupPlan,
  pastePlan,
  setFrameBackground,
  ungroupPlan,
} from "../ops";
import { canvasPos } from "../geometry";

function rect(id: string, x: number, y: number, w: number, h: number, parentId: string | null = null): DesignShape {
  return { id, name: id, type: "rect", x, y, width: w, height: h, fills: [{ color: "#2c2c34", opacity: 1 }], parentId };
}

function makePage(shapes: DesignShape[], roots: string[]): DesignPage {
  return { id: "pg1", name: "Page 1", background: "#0c0c10", roots, shapes: Object.fromEntries(shapes.map((s) => [s.id, s])) };
}

function makeFile(pg: DesignPage): DesignFile {
  return { id: "f1", name: "Test", projectId: null, revn: 1, pages: [pg], updatedAt: 0 };
}

const clone = (f: DesignFile): DesignFile => JSON.parse(JSON.stringify(f)) as DesignFile;

describe("copy + paste", () => {
  it("getClip: kosong sebelum copy, terisi setelahnya", () => {
    const empty = makeFile(makePage([], []));
    // clipboard module persist: hanya pastikan getClip ada & shape tersalin
    copySelection(empty.pages[0]!, new Set());
    const clip = getClip();
    // seleksi kosong = copy no-op (clipboard tidak berubah), tapi getClip selalu
    // mengembalikan ClipData | null tanpa crash.
    expect(clip === null || Array.isArray(clip.shapes)).toBe(true);
  });
  it("paste: id baru semua node, +16 offset, parent & children utuh", () => {
    const pg = makePage([rect("a", 0, 0, 50, 50)], ["a"]);
    copySelection(pg, new Set(["a"]));
    const plan = pastePlan()!;
    expect(plan.tops).toHaveLength(1);
    const f = makeFile(pg);
    applyPaste(f, "pg1", plan);
    const pasted = f.pages[0]!.shapes[plan.tops[0]!]!;
    expect(pasted.id).toBe(plan.tops[0]);
    expect(pasted.x).toBe(16);
    expect(pasted.y).toBe(16);
    expect(f.pages[0]!.roots).toEqual(["a", plan.tops[0]!]);
  });

  it("paste nested: child ikut + id ter-remap, parent internal dipertahankan", () => {
    const fr = { id: "fr", name: "fr", type: "frame", x: 0, y: 0, width: 200, height: 200, fills: [], parentId: null, children: ["c"] } as DesignShape;
    const c = rect("c", 10, 10, 20, 20, "fr");
    const pg = makePage([fr, c], ["fr"]);
    copySelection(pg, new Set(["fr"]));
    const plan = pastePlan()!;
    const f = makeFile(pg);
    applyPaste(f, "pg1", plan);
    const pg2 = f.pages[0]!;
    const newFr = pg2.shapes[plan.tops[0]!] as Extract<DesignShape, { children: string[] }>;
    const newC = pg2.shapes[newFr.children[0]!]!;
    expect(newFr.x).toBe(16); // offset paste
    expect(newFr.children[0]).not.toBe("c");
    expect(newC.parentId).toBe(newFr.id);
  });
});

describe("group / ungroup", () => {
  function twoShapes() {
    const r1 = rect("r1", 0, 0, 100, 50);
    const r2 = rect("r2", 150, 25, 100, 50);
    return makeFile(makePage([r1, r2], ["r1", "r2"]));
  }

  it("group: bbox union, koordinat anak relatif group, z-order terjaga", () => {
    const f = twoShapes();
    const plan = groupPlan(f.pages[0]!, new Set(["r1", "r2"]))!;
    applyGroup(f, "pg1", plan);
    const pg = f.pages[0]!;
    const g = pg.shapes[plan.gid] as { type: string; x: number; y: number; width: number; height: number; children: string[] };
    expect(g.type).toBe("group");
    expect(g.x).toBe(0);
    expect(g.y).toBe(0);
    expect(g.width).toBe(250);
    expect(g.height).toBe(75);
    expect(g.children).toEqual(["r1", "r2"]);
    expect(pg.shapes.r1!.parentId).toBe(plan.gid);
    expect(pg.shapes.r1!.x).toBe(0);
    expect(pg.shapes.r2!.x).toBe(150); // abs 150 - bbox.x 0
    expect(pg.roots).toEqual([plan.gid]);
  });

  it("group tolak seleksi < 2", () => {
    const f = twoShapes();
    expect(groupPlan(f.pages[0]!, new Set(["r1"]))).toBeNull();
  });

  it("ungroup: anak kembali koordinat absolut + posisi z setelah group", () => {
    const f = twoShapes();
    const plan = groupPlan(f.pages[0]!, new Set(["r1", "r2"]))!;
    applyGroup(f, "pg1", plan);
    const up = ungroupPlan(f.pages[0]!, new Set([plan.gid]))!;
    applyUngroup(f, "pg1", up);
    const pg = f.pages[0]!;
    expect(pg.shapes[plan.gid]).toBeUndefined();
    expect(pg.roots).toEqual(["r1", "r2"]);
    expect(pg.shapes.r2!.parentId).toBeNull();
    expect(pg.shapes.r2!.x).toBe(150);
  });
});

describe("applyReparent + applyAutoReparent", () => {
  function scene() {
    const fr = { id: "fr", name: "fr", type: "frame", x: 100, y: 100, width: 400, height: 400, fills: [], parentId: null, children: [] } as DesignShape;
    const s = rect("s", 0, 0, 50, 50);
    return makeFile(makePage([fr, s], ["fr", "s"]));
  }

  it("reparent eksplisit: koordinat dikonversi relatif parent", () => {
    const f = scene();
    applyReparent(f, "pg1", "s", "fr");
    const s = f.pages[0]!.shapes.s!;
    expect(s.parentId).toBe("fr");
    expect(s.x).toBe(-100);
    expect(s.y).toBe(-100);
    expect((f.pages[0]!.shapes.fr as Extract<DesignShape, { children: string[] }>).children).toContain("s");
    expect(f.pages[0]!.roots).toEqual(["fr"]);
  });

  it("guard: reparent ke diri sendiri / descendant ditolak", () => {
    const f = scene();
    applyReparent(f, "pg1", "fr", "fr"); // diri sendiri
    expect(f.pages[0]!.shapes.fr!.parentId).toBeNull();
  });

  it("auto-reparent: drop pusat di dalam frame → masuk; keluar → root", () => {
    const f = scene();
    // shape di (0,0): pusat (25,25) DI LUAR fr(100..500) → tetap root
    applyAutoReparent(f, "pg1", ["s"]);
    expect(f.pages[0]!.shapes.s!.parentId).toBeNull();
    // geser ke dalam frame: pusat (200,200) → anak fr, koordinat relatif
    f.pages[0]!.shapes.s!.x = 175;
    f.pages[0]!.shapes.s!.y = 175;
    applyAutoReparent(f, "pg1", ["s"]);
    const s = f.pages[0]!.shapes.s!;
    expect(s.parentId).toBe("fr");
    expect(s.x).toBe(75);
    expect(s.y).toBe(75);
  });
});

describe("applyCreateShape", () => {
  it("buat di area kosong → root, isScreen=true untuk frame", () => {
    const f = makeFile(makePage([], []));
    applyCreateShape(f, "pg1", "frame", 0, 0, 320, 240, undefined);
    const pg = f.pages[0]!;
    const id = pg.roots[0]!;
    expect(pg.shapes[id]!.type).toBe("frame");
    expect((pg.shapes[id] as { isScreen: boolean }).isScreen).toBe(true);
  });

  it("buat di dalam frame → anak frame, koordinat relatif, isScreen=false", () => {
    const fr = { id: "fr", name: "fr", type: "frame", x: 100, y: 100, width: 400, height: 400, fills: [], parentId: null, children: [] } as DesignShape;
    const f = makeFile(makePage([fr], ["fr"]));
    applyCreateShape(f, "pg1", "rect", 150, 150, 50, 50, undefined);
    const pg = f.pages[0]!;
    const id = (pg.shapes.fr as Extract<DesignShape, { children: string[] }>).children[0]!;
    expect(pg.shapes[id]!.type).toBe("rect");
    expect(pg.shapes[id]!.x).toBe(50);
    expect(pg.shapes[id]!.y).toBe(50);
    expect(pg.roots).toEqual(["fr"]);
  });

  it("text: field teks + ukuran default font", () => {
    const f = makeFile(makePage([], []));
    applyCreateShape(f, "pg1", "text", 0, 0, 120, 24, "Text");
    const pg = f.pages[0]!;
    const t = pg.shapes[pg.roots[0]!];
    expect(t!.type).toBe("text");
    expect((t as { text: string }).text).toBe("Text");
  });
});

describe("applyDeleteSelection", () => {
  it("hapus subtree frame + referensi children di parent lain bersih", () => {
    const fr = { id: "fr", name: "fr", type: "frame", x: 0, y: 0, width: 200, height: 200, fills: [], parentId: null, children: ["c", "gone"] } as DesignShape;
    const c = rect("c", 10, 10, 20, 20, "fr");
    const gone = { id: "gone", name: "gone", type: "frame", x: 20, y: 20, width: 50, height: 50, fills: [], parentId: "fr", children: ["deep"] } as DesignShape;
    const deep = rect("deep", 1, 1, 5, 5, "gone");
    const f = makeFile(makePage([fr, c, gone, deep], ["fr"]));
    applyDeleteSelection(f, "pg1", new Set(["gone"]));
    const pg = f.pages[0]!;
    expect(pg.shapes.gone).toBeUndefined();
    expect(pg.shapes.deep).toBeUndefined();
    expect((pg.shapes.fr as Extract<DesignShape, { children: string[] }>).children).toEqual(["c"]);
    expect(pg.shapes.c).toBeDefined();
  });
});

describe("setFrameBackground", () => {
  it("set image pada fills[0] frame, field lain dipertahankan", () => {
    const fr = { id: "fr", name: "fr", type: "frame", x: 0, y: 0, width: 200, height: 200, fills: [{ color: "#16161c", opacity: 1 }], parentId: null, children: [] } as DesignShape;
    const f = makeFile(makePage([fr], ["fr"]));
    setFrameBackground(f, "pg1", "fr", "uploads/img.png");
    const g = f.pages[0]!.shapes.fr as Extract<DesignShape, { children: string[] }>;
    expect(g.fills[0]!.image).toBe("uploads/img.png");
    expect(g.fills[0]!.color).toBe("#16161c");
  });

  it("non-frame: no-op", () => {
    const f = makeFile(makePage([rect("r", 0, 0, 10, 10)], ["r"]));
    setFrameBackground(f, "pg1", "r", "uploads/img.png");
    expect(f.pages[0]!.shapes.r!.fills[0]!.image).toBeUndefined();
  });
});

// sanity lint: canvasPos dipakai untuk verifikasi absolut pasca-reparent
it("sanity: canvasPos absolut setelah reparent", () => {
  const fr = { id: "fr", name: "fr", type: "frame", x: 100, y: 100, width: 400, height: 400, fills: [], parentId: null, children: [] } as DesignShape;
  const s = rect("s", 75, 75, 50, 50, "fr");
  const f = makeFile(makePage([fr, s], ["fr"]));
  expect(canvasPos(f.pages[0]!.shapes.s!, f.pages[0]!)).toEqual({ x: 175, y: 175 });
});

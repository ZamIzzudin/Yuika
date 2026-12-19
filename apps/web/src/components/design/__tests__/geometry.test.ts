// P2-QUA-1: unit test modul design/geometry (pure, tanpa DOM) —
// matematika interaksi & traversal pohon shape hasil split DesignCanvas.
import { describe, expect, it } from "vitest";
import type { DesignPage, DesignShape } from "@yuika/core/design";
import {
  R,
  canvasPos,
  computeSnap,
  findContainer,
  handlePoints,
  isDescendantOf,
  marqueeContextAt,
  pickMarquee,
  resizeRect,
} from "../geometry";

function rect(id: string, x: number, y: number, w: number, h: number, parentId: string | null = null): DesignShape {
  return { id, name: id, type: "rect", x, y, width: w, height: h, fills: [{ color: "#2c2c34", opacity: 1 }], parentId };
}

function page(shapes: DesignShape[], roots: string[]): DesignPage {
  return { id: "pg1", name: "Page 1", background: "#0c0c10", roots, shapes: Object.fromEntries(shapes.map((s) => [s.id, s])) };
}

describe("canvasPos", () => {
  it("akumulasi rantai parent (nested frame)", () => {
    const f = rect("f", 100, 50, 400, 300);
    const c = rect("c", 10, 20, 50, 50, "f");
    const gc = rect("gc", 5, 5, 10, 10, "c");
    const pg = page([f, c, gc], ["f"]);
    expect(canvasPos(gc, pg)).toEqual({ x: 115, y: 75 });
    expect(canvasPos(c, pg)).toEqual({ x: 110, y: 70 });
  });
});

describe("findContainer", () => {
  it("frame paling depan yang memuat titik, exclude subtree bergerak", () => {
    const a = { id: "a", name: "a", type: "frame", x: 0, y: 0, width: 200, height: 200, fills: [], parentId: null, children: ["a1"] } as DesignShape;
    const b = { id: "b", name: "b", type: "frame", x: 100, y: 0, width: 200, height: 200, fills: [], parentId: null, children: [] } as DesignShape;
    const a1 = rect("a1", 10, 10, 20, 20, "a");
    const pg = page([a, b, a1], ["a", "b"]);
    // titik di overlap a & b → b lebih depan (index akhir = terdepan)
    expect(findContainer(pg, 150, 100, new Set())?.id).toBe("b");
    // titik hanya di a → a
    expect(findContainer(pg, 50, 100, new Set())?.id).toBe("a");
    // exclude b → a
    expect(findContainer(pg, 150, 100, new Set(["b"]))?.id).toBe("a");
    // titik di child rect (bukan container) → naik ke a
    expect(findContainer(pg, 30, 30, new Set())?.id).toBe("a");
    // di luar semua → null
    expect(findContainer(pg, 500, 500, new Set())).toBeNull();
  });
});

describe("isDescendantOf", () => {
  it("leluhur langsung & transitif; bukan leluhur diri sendiri", () => {
    const g = { id: "g", name: "g", type: "group", x: 0, y: 0, width: 10, height: 10, fills: [], parentId: null, children: ["c"] } as DesignShape;
    const c = rect("c", 1, 1, 5, 5, "g");
    const d = rect("d", 1, 1, 5, 5, "c");
    const pg = page([g, c, d], ["g"]);
    expect(isDescendantOf(pg, "g", "d")).toBe(true);
    expect(isDescendantOf(pg, "g", "g")).toBe(false);
    expect(isDescendantOf(pg, "d", "g")).toBe(false);
  });
});

describe("handlePoints (D92 resize 8-handle)", () => {
  it("posisi 8 handle untuk kotak 100x50", () => {
    const hp = handlePoints({ x: 10, y: 20 }, 100, 50);
    expect(hp.nw).toEqual({ x: 10, y: 20 });
    expect(hp.ne).toEqual({ x: 110, y: 20 });
    expect(hp.se).toEqual({ x: 110, y: 70 });
    expect(hp.s).toEqual({ x: 60, y: 70 });
    expect(hp.w).toEqual({ x: 10, y: 45 });
    expect(hp.e).toEqual({ x: 110, y: 45 });
  });
});

describe("resizeRect", () => {
  const o = { x: 100, y: 100, width: 80, height: 60 };
  it("handle se: tumbuh ke kanan-bawah", () => {
    const r = resizeRect(o, "se", 10, 5);
    expect(r).toEqual({ x: 100, y: 100, width: 90, height: 65 });
  });
  it("handle nw: geser + ukuran menyusut", () => {
    const r = resizeRect(o, "nw", 10, 5);
    expect(r).toEqual({ x: 110, y: 105, width: 70, height: 55 });
  });
  it("handle n saja: hanya tinggi berubah", () => {
    const r = resizeRect(o, "n", 10, 5);
    expect(r).toEqual({ x: 100, y: 105, width: 80, height: 55 });
  });
  it("clamp minimal 2px (drag melewati batas)", () => {
    const r = resizeRect(o, "w", 500, 0);
    expect(r.width).toBe(2);
    expect(r.x).toBe(100 + 80 - 2);
  });
});

describe("computeSnap (D96 smart guides)", () => {
  it("snap edge seleksi ke kandidat dalam threshold", () => {
    const bbox = { x0: 0, y0: 0, x1: 100, y1: 50 };
    const guides = {
      xs: [{ v: 103, y0: 0, y1: 100 }],
      ys: [{ v: 60, x0: 0, x1: 100 }],
    };
    // drag +5 → edge x1 di 105, kandidat 103, diff 2 ≤ thr 4 → snap dx=3
    const s = computeSnap(bbox, guides, 5, 0, 4);
    expect(s.dx).toBe(3);
    expect(s.lines[0]!.axis).toBe("x");
    expect(s.lines[0]!.v).toBe(103);
    expect(s.dy).toBe(0);
    expect(s.lines).toHaveLength(1);
  });
  it("di luar threshold: tanpa snap, tanpa garis", () => {
    const s = computeSnap({ x0: 0, y0: 0, x1: 10, y1: 10 }, { xs: [], ys: [] }, 5, 5, 4);
    expect(s).toEqual({ dx: 5, dy: 5, lines: [] });
  });
  it("snap center ke center kandidat (bukan edge saja)", () => {
    const bbox = { x0: 0, y0: 0, x1: 100, y1: 50 };
    const guides = { xs: [{ v: 60, y0: 0, y1: 50 }], ys: [] };
    // center = 50 + dx 10 → 60 tepat = kandidat → dx dikoreksi 10
    const s = computeSnap(bbox, guides, 10, 0, 4);
    expect(s.dx).toBe(10);
    expect(s.lines).toHaveLength(1);
  });
});

describe("pickMarquee (D139)", () => {
  it("AABB berpotongan = terpilih; hidden/locked di-skip; frame sbg unit", () => {
    const r1 = rect("r1", 0, 0, 50, 50);
    const r2 = rect("r2", 100, 100, 50, 50);
    const hid = { ...rect("hid", 200, 0, 50, 50), hidden: true };
    const lk = { ...rect("lk", 300, 0, 50, 50), locked: true };
    const pg = page([r1, r2, hid, lk], ["r1", "r2", "hid", "lk"]);
    const picked = pickMarquee(pg, null, new Set(), { x0: 25, y0: 25, x1: 125, y1: 125 });
    expect([...picked].sort()).toEqual(["r1", "r2"]);
    // base additive dipertahankan
    const add = pickMarquee(pg, null, new Set(["keep"]), { x0: 25, y0: 25, x1: 25, y1: 25 });
    expect(add.has("keep")).toBe(true);
  });
  it("konteks frame: kandidat = anak frame (roots diabaikan)", () => {
    const fr = { id: "fr", name: "fr", type: "frame", x: 0, y: 0, width: 400, height: 400, fills: [], parentId: null, children: ["in1"] } as DesignShape;
    const in1 = rect("in1", 10, 10, 30, 30, "fr");
    const out = rect("out", 500, 500, 30, 30);
    const pg = page([fr, in1, out], ["fr", "out"]);
    const picked = pickMarquee(pg, "fr", new Set(), { x0: 0, y0: 0, x1: 100, y1: 100 });
    expect([...picked]).toEqual(["in1"]);
  });
});

describe("marqueeContextAt", () => {
  it("frame root terdepan memuat titik; null di luar", () => {
    const a = { id: "a", name: "a", type: "frame", x: 0, y: 0, width: 100, height: 100, fills: [], parentId: null, children: [] } as DesignShape;
    const b = { id: "b", name: "b", type: "frame", x: 50, y: 0, width: 100, height: 100, fills: [], parentId: null, children: [] } as DesignShape;
    const pg = page([a, b], ["a", "b"]);
    expect(marqueeContextAt(pg, { x: 75, y: 50 })).toBe("b");
    expect(marqueeContextAt(pg, { x: 25, y: 50 })).toBe("a");
    expect(marqueeContextAt(pg, { x: 999, y: 999 })).toBeNull();
  });
});

describe("R", () => {
  it("pembulatan 2 desimal", () => {
    expect(R(10.555)).toBe(10.56);
    expect(R(10.554)).toBe(10.55);
  });
});

// @yuika/sculpt, D173: test kernel dengan geometri NYATA (manifold-3d di
// vitest/Node — tanpa fixture fake engine, itulah gunanya in-process kernel).
import { describe, expect, it } from "vitest";
import { buildSculpt, parseSculpt, sceneFacts, writeGlb } from "../index.js";
import { evalSculpt } from "../eval.js";
import { decodePngRgb } from "../png.js";
import { rasterizeScene } from "../raster.js";
import { renderScene } from "../render.js";

const BOT = `
# yui-sculpt v1 — sample
scene "Bot"

part base = box(0.8, 0.4, 0.8)
  mat color=#cfd4da metal=0.2 rough=0.4

part column = cyl(r=0.2, h=1.0, seg=32).on(base, top, gap=0.02)
  mat color=#8e959f metal=0.8 rough=0.3

part knob = sphere(r=0.25, seg=24).on(column, top)
  mat color=#e8eaee rough=0.5
  parent column

render w=320 h=240 bg=#f4f6f8 az=35 el=18
`;

describe("parse", () => {
  it("parses statements, continuation booleans, mat/pivot/parent", () => {
    const r = parseSculpt(`
part body = box(1, 2, 1)
  + cyl(r=0.3, h=0.5).move(0, 2, 0)
  - sphere(r=0.4).move(0, 0, 0)
  mat color=#cfd4da metal=0.7 rough=0.3 emissive=#010203 alpha=0.9 name="steel"
  pivot 0 1 0
  parent none

part lid = box(0.5, 0.2, 0.5).on(body, top, gap=0.05)
  parent body
`);
    expect(r.issues).toEqual([]);
    expect(r.doc?.parts).toHaveLength(2);
    const body = r.doc?.parts[0];
    expect(body?.expr.rest).toHaveLength(2);
    expect(body?.expr.rest[0]?.op).toBe("+");
    expect(body?.expr.rest[1]?.op).toBe("-");
    expect(body?.mat?.color).toBe("#cfd4da");
    expect(body?.mat?.metal).toBe(0.7);
    expect(body?.mat?.name).toBe("steel");
    expect(body?.pivot).toEqual([0, 1, 0]);
    expect(r.doc?.parts[1]?.parent).toBe("body");
    expect(r.doc?.parts[1]?.expr.first.ops[0]?.op).toBe("on");
  });
  it("D201: buildSculpt melaporkan durasi per section (wall-clock)", { timeout: 30000 }, async () => {
    const r = await buildSculpt(`part a = box(2, 3, 4)`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // total = jumlah section (tidak ada celah antar pengukuran).
    expect(r.timings.parseMs).toBeGreaterThanOrEqual(0);
    expect(r.timings.evalMs).toBeGreaterThanOrEqual(0);
    expect(
      r.timings.parseMs + r.timings.evalMs + r.timings.glbMs + r.timings.pngMs,
    ).toBe(r.timings.totalMs);
  });


  it("ignores comments and blank lines", () => {
    const r = parseSculpt(`
# a comment
   # indented comment

part a = box(1, 1, 1) # trailing comment
`);
    expect(r.issues).toEqual([]);
    expect(r.doc?.parts).toHaveLength(1);
  });

  it("reports unknown statement with line number (English)", () => {
    const r = parseSculpt(`part a = box(1, 1, 1)\nboom x=1\n`);
    expect(r.issues[0]?.line).toBe(2);
    expect(r.issues[0]?.message).toContain('unknown statement "boom"');
  });

  it("reserved keywords give a planned-not-available error", () => {
    // D182: `light` hidup; D219: `anim` hidup; D222: `tex` hidup — reserved test memakai `bone`.
    const r = parseSculpt(`part a = box(1, 1, 1)\npart b = bone(scale=2)\n`);
    expect(r.issues[0]?.message).toContain("planned for a future version");
    const r2 = parseSculpt(`part a = box(1, 1, 1).bone(scale=2)\n`);
    expect(r2.issues[0]?.message).toContain("planned for a future version");
  });

  it("rejects duplicate part names and forward references", () => {
    const dup = parseSculpt(`part a = box(1,1,1)\npart a = box(1,1,1)\n`);
    expect(dup.issues.some((i) => i.message.includes("duplicate part"))).toBe(true);
    const fwd = parseSculpt(`part a = box(1,1,1).on(later, top)\npart later = box(1,1,1)\n`);
    expect(fwd.issues.some((i) => i.message.includes("used before it is defined"))).toBe(true);
  });

  it("rejects parent cycles", () => {
    const r = parseSculpt(
      `part a = box(1,1,1)\n  parent b\npart b = box(1,1,1)\n  parent a\n`,
    );
    expect(r.issues.some((i) => i.message.includes("cycle"))).toBe(true);
  });

  it("rejects unknown operations and bad arg names reach eval", () => {
    const r = parseSculpt(`part a = box(1,1,1).fillet(0.1)\n`);
    expect(r.issues[0]?.message).toContain('unknown operation ".fillet"');
  });

  it("parses hex colors in #rgb and #rrggbb", () => {
    const r = parseSculpt(
      `part a = box(1,1,1)\n  mat color=#abc rough=0.2\npart b = box(1,1,1)\n  mat color=#a1b2c3\n`,
    );
    expect(r.issues).toEqual([]);
  });
});

describe("eval", () => {
  it("box: bottom-anchored, volume = w*h*d", async () => {
    const r = await buildSculpt(`part a = box(2, 3, 4)\n`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const a = r.eval.parts[0];
    expect(a?.volume).toBeCloseTo(24, 1);
    expect(a?.bboxMin[1]).toBeCloseTo(0, 4);
    expect(a?.bboxMax[1]).toBeCloseTo(3, 4);
    expect(a?.bboxMin[0]).toBeCloseTo(-1, 4);
    expect(a?.bboxMax[2]).toBeCloseTo(2, 4);
  });

  it("cyl: volume approx pi*r^2*h; taper supported", { timeout: 30000 }, async () => {
    const r = await buildSculpt(`part a = cyl(r=0.5, h=2, seg=64)\n`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.eval.parts[0]?.volume).toBeCloseTo(Math.PI * 0.25 * 2, 1);
    const t = await buildSculpt(`part t = cyl(r=0.5, r2=0.1, h=2, seg=64)\n`);
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.eval.parts[0]?.volume).toBeLessThan(Math.PI * 0.25 * 2);
  });

  it("boolean cut reduces volume", { timeout: 30000 }, async () => {
    const solid = await buildSculpt(`part a = box(2, 2, 2)\n`);
    const cut = await buildSculpt(`part a = box(2, 2, 2) - cyl(r=0.5, h=3, seg=32)\n`);
    expect(solid.ok && cut.ok).toBe(true);
    if (!solid.ok || !cut.ok) return;
    expect(cut.eval.parts[0]?.volume).toBeLessThan(solid.eval.parts[0]?.volume ?? 0);
    expect(cut.eval.warnings).toEqual([]);
  });

  it("on(top) stacks with gap and centers XZ", async () => {
    const r = await buildSculpt(
      `part base = box(1, 0.5, 1)\npart top = box(0.4, 0.3, 0.4).on(base, top, gap=0.1, dx=0.2)\n`,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const top = r.eval.parts[1];
    expect(top?.bboxMin[1]).toBeCloseTo(0.6, 3);
    // center XZ over base + dx 0.2: base x center 0 → top x center 0.2
    expect((top?.bboxMin[0] ?? 0) + (top?.bboxMax[0] ?? 0)).toBeCloseTo(0.4, 3);
  });

  it("repeat radial unions n copies around y", async () => {
    const r = await buildSculpt(
      `part ring = box(0.2, 0.1, 0.2).repeat(n=4, r=1)\n`,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.eval.parts[0];
    expect(p?.tris).toBe(12 * 4);
    expect(p?.bboxMin[0]).toBeCloseTo(-1.1, 2);
    expect(p?.bboxMax[0]).toBeCloseTo(1.1, 2);
  });

  it("repeat linear stacks along dy", async () => {
    const r = await buildSculpt(`part col = box(0.2, 0.1, 0.2).repeat(n=3, dy=0.2)\n`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.eval.parts[0]?.bboxMax[1]).toBeCloseTo(0.5, 3);
  });

  it("mirror flips bbox across plane", async () => {
    const r = await buildSculpt(`part m = box(0.5, 1, 1).move(1, 0, 0).mirror(x=1)\n`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.eval.parts[0];
    // move → x 0.75..1.25; mirror x → -1.25..-0.75
    expect(p?.bboxMin[0]).toBeCloseTo(-1.25, 3);
    expect(p?.bboxMax[0]).toBeCloseTo(-0.75, 3);
  });

  it("rot about y swaps x/z extents", async () => {
    const r = await buildSculpt(`part r = box(2, 1, 0.5).rot(y=90)\n`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.eval.parts[0];
    expect(p?.bboxMax[0]).toBeCloseTo(0.25, 2);
    expect(p?.bboxMax[2]).toBeCloseTo(1, 2);
  });

  it("torus requires r < R; unknown args rejected (English)", async () => {
    const bad = await buildSculpt(`part t = torus(R=0.1, r=0.2)\n`);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.issues[0]?.message).toContain("must be smaller");
    const unknown = await buildSculpt(`part c = cyl(rad=0.3)\n`);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.issues[0]?.message).toContain('unknown argument "rad"');
  });

  it("revolve + extrude from profiles", async () => {
    const r = await buildSculpt(
      `part cup = revolve(pts=[[0.3,0],[0.35,0],[0.35,0.8],[0.3,0.8]], seg=48) - cyl(r=0.28, h=1, seg=32)\npart plate = extrude(pts=[[0,0],[1,0],[1,1],[0.5,1.4],[0,1]], h=0.2)\n`,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.eval.parts[1]?.bboxMax[1]).toBeCloseTo(0.2, 3);
  });

  it("empty solid produces a warning, not an error", async () => {
    const r = await buildSculpt(`part a = box(1,1,1) - box(1,1,1)\n`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.eval.warnings.some((w) => w.includes("empty solid"))).toBe(true);
  });

  it("references reuse earlier parts", async () => {
    const r = await buildSculpt(
      `part leg = cyl(r=0.05, h=0.5, seg=16)\npart leg2 = leg.mirror(x=1)\n`,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.eval.parts).toHaveLength(2);
    const l1 = r.eval.parts[0];
    const l2 = r.eval.parts[1];
    expect(l2?.bboxMin[0]).toBeCloseTo(-(l1?.bboxMax[0] ?? 0), 4);
  });
});

describe("glb", () => {
  it("D195: BIN chunk membawa UV float32 valid (urutan segmen pos, uv, idx)", async () => {
    // box tunggal: verts = 8, uv segmen = 64 byte setelah positions.
    const r = await buildSculpt("part a = box(1, 1, 1)\n");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const glb = r.glb;
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    const jsonLen = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + jsonLen)));
    const nVerts = json.accessors[0].count;
    expect(nVerts).toBe(8);
    const uvAcc = json.accessors[2];
    const uvView = json.bufferViews[uvAcc.bufferView];
    // bin chunk mulai setelah header + JSON chunk (dipad spasi).
    const binStart = 20 + jsonLen + 8;
    // baca uv vertex pertama & cari (0,0) dan (1,1) di segmen UV.
    let saw00 = false;
    let saw11 = false;
    const f = new Float32Array(nVerts * 2);
    for (let i = 0; i < nVerts * 2; i++) {
      f[i] = dv.getFloat32(binStart + uvView.byteOffset + i * 4, true);
    }
    for (let i = 0; i < nVerts; i++) {
      if (f[i * 2] === 0 && f[i * 2 + 1] === 0) saw00 = true;
      if (f[i * 2] === 1 && f[i * 2 + 1] === 1) saw11 = true;
    }
    expect(saw00).toBe(true);
    expect(saw11).toBe(true);
    // urutan segmen: positions, indices, uvs (mengikuti urutan alokasi
    // bufferView) — byteOffset uv = verts*12 + idxCount*4.
    const idxCount = json.accessors[1].count;
    expect(uvView.byteOffset).toBe(nVerts * 12 + idxCount * 4);
  });

  it("writes a valid glTF 2.0 binary with one node/mesh/material per part", async () => {
    const r = await buildSculpt(BOT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const glb = r.glb;
    const magic = String.fromCharCode(glb[0] ?? 0, glb[1] ?? 0, glb[2] ?? 0, glb[3] ?? 0);
    expect(magic).toBe("glTF");
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    expect(dv.getUint32(4, true)).toBe(2);
    expect(dv.getUint32(8, true)).toBe(glb.length);
    const jsonLen = dv.getUint32(12, true);
    const jsonType = String.fromCharCode(
      dv.getUint8(16) ?? 0,
      dv.getUint8(17) ?? 0,
      dv.getUint8(18) ?? 0,
      dv.getUint8(19) ?? 0,
    );
    expect(jsonType).toBe("JSON");
    const json = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + jsonLen)));
    expect(json.asset.version).toBe("2.0");
    expect(json.nodes).toHaveLength(3);
    expect(json.meshes).toHaveLength(3);
    expect(json.materials).toHaveLength(3);
    expect(json.accessors).toHaveLength(9); // D195: 3 part x (POSITION, INDICES, TEXCOORD_0)
    expect(json.scenes[0].nodes).toHaveLength(2); // base + column (knob → child column)
    const pos = json.accessors[0];
    expect(pos.type).toBe("VEC3");
    expect(pos.min.length).toBe(3);
    expect(pos.max.length).toBe(3);
    // D195: tiap primitive membawa TEXCOORD_0 (UV planar per part).
    const uvAcc = json.accessors[2];
    expect(uvAcc.type).toBe("VEC2");
    expect(uvAcc.componentType).toBe(5126);
    expect(uvAcc.count).toBe(json.accessors[0].count);
    const prim = json.meshes[0].primitives[0];
    expect(prim.attributes.TEXCOORD_0).toBe(2);
    expect(prim.attributes.POSITION).toBe(0);
    const mat = json.materials[0];
    expect(mat.pbrMetallicRoughness.metallicFactor).toBe(0.2);
    expect(mat.pbrMetallicRoughness.baseColorFactor.length).toBe(4);
    // hierarki: knob jadi child dari column
    const columnNode = json.nodes.find((n: { name: string }) => n.name === "column");
    expect(columnNode.children).toContain(2);
  });

  it("is byte-deterministic", async () => {
    const a = await buildSculpt(BOT);
    const b = await buildSculpt(BOT);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(Buffer.from(b.glb).equals(Buffer.from(a.glb))).toBe(true);
    expect(Buffer.from(b.png).equals(Buffer.from(a.png))).toBe(true);
  });
});

describe("render", () => {
  it("D204: rasterizeScene dengan camera eksplisit (sudut user) — deterministik dan mengubah sudut", async () => {
    const r = await buildSculpt(BOT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const parts = r.eval.renderParts;
    // kamera eksplisit: eye di depan vs belakang, target pusat scene
    const front = rasterizeScene(parts, {
      w: 160,
      h: 120,
      camera: { eye: [0, 0.6, 3], target: [0, 0.6, 0], fovYDeg: 40 },
    });
    // BOT simetris rotasi (box persegi + cyl + sphere): depan vs
    // belakang identik byte-per-byte — bandingkan depan vs DARI ATAS.
    const top = rasterizeScene(parts, {
      w: 160,
      h: 120,
      camera: { eye: [0, 4, 0.5], target: [0, 0.6, 0], fovYDeg: 40 },
    });
    // deterministik: run ulang identik byte-per-byte
    const front2 = rasterizeScene(parts, {
      w: 160,
      h: 120,
      camera: { eye: [0, 0.6, 3], target: [0, 0.6, 0], fovYDeg: 40 },
    });
    expect(Buffer.from(front2.rgb).equals(Buffer.from(front.rgb))).toBe(true);
    // sudut berbeda → piksel berbeda
    expect(Buffer.from(front.rgb).equals(Buffer.from(top.rgb))).toBe(false);
    // subjek terlihat dari kamera depan (piksel non-background)
    const bg = [front.rgb[0] ?? 0, front.rgb[1] ?? 0, front.rgb[2] ?? 0];
    let nonBg = 0;
    for (let i = 0; i < front.rgb.length; i += 3) {
      if (
        (front.rgb[i] ?? 0) !== bg[0] ||
        (front.rgb[i + 1] ?? 0) !== bg[1] ||
        (front.rgb[i + 2] ?? 0) !== bg[2]
      )
        nonBg++;
    }
    expect(nonBg).toBeGreaterThan(50);
    // renderScene + camera → PNG valid (magic + dimensi)
    const rr = await renderScene(parts, {
      w: 160,
      h: 120,
      camera: { eye: [0, 0.6, 3], target: [0, 0.6, 0], fovYDeg: 40 },
    });
    expect(rr.png[0]).toBe(0x89);
    expect(rr.png[1]).toBe(0x50);
    expect(rr.png[2]).toBe(0x4e);
    expect(rr.png[3]).toBe(0x47);
    const dec = decodePngRgb(rr.png);
    expect(dec.w).toBe(160);
    expect(dec.h).toBe(120);
  });

  it("renders a non-background subject with shading variety", async () => {
    const r = await buildSculpt(BOT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { w, h, rgb } = decodePngRgb(r.png);
    expect(w).toBe(320);
    expect(h).toBe(240);
    let nonBg = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    const buckets = new Set<string>();
    const bg = [rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        const near =
          Math.abs((rgb[i] ?? 0) - (bg[0] ?? 0)) < 6 &&
          Math.abs((rgb[i + 1] ?? 0) - (bg[1] ?? 0)) < 6 &&
          Math.abs((rgb[i + 2] ?? 0) - (bg[2] ?? 0)) < 6;
        if (!near) {
          nonBg++;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          buckets.add(`${Math.round((rgb[i] ?? 0) / 16)}`);
        }
      }
    }
    // subjek ter-lihat (bukan kanvas kosong), ter-framing, bergradasi.
    expect(nonBg / (w * h)).toBeGreaterThan(0.02);
    expect(nonBg / (w * h)).toBeLessThan(0.9);
    expect(minX).toBeGreaterThan(10);
    expect(maxX).toBeLessThan(w - 10);
    expect(buckets.size).toBeGreaterThan(4);
  });
});

describe("facts", () => {
  it("sceneFacts aggregates bounds, height, tris", async () => {
    const r = await buildSculpt(BOT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const f = r.facts;
    expect(f.title).toBe("Bot");
    expect(f.parts).toHaveLength(3);
    expect(f.totalTris).toBeGreaterThan(0);
    expect(f.heightM).toBeGreaterThan(1);
    expect(f.heightM).toBeLessThan(2.5);
    expect(f.boundsMin?.[1]).toBeCloseTo(0, 4);
    // D195: kontrak mode UV eksplisit di facts.
    expect(f.uv).toBe("planar");
  });
});

describe("evalSculpt direct", () => {
  it("evaluates a parsed doc (used by asset3d_inspect)", async () => {
    const parsed = parseSculpt(BOT);
    expect(parsed.doc).toBeDefined();
    const ev = await evalSculpt(parsed.doc as NonNullable<typeof parsed.doc>);
    const f = sceneFacts(ev);
    expect(f.parts).toHaveLength(3);
  });

  it("writeGlb works standalone from parts", async () => {
    const parsed = parseSculpt(`part a = box(1, 1, 1)\n`);
    const ev = await evalSculpt(parsed.doc as NonNullable<typeof parsed.doc>);
    const glb = writeGlb(ev.parts, "solo");
    expect(glb.length).toBeGreaterThan(100);
    expect(glb[0]).toBe(0x67); // 'g'
  });
});

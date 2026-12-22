// D196 (TIER 2 Opsi A rig ladder): joint = data graph metadata.
// Parse (statement + validasi semantik), eval pass-through TANPA
// efek geometri, facts, export GLB (node bernama + extras; part child
// digantung di bawah node joint; semua node identitas).
import { describe, expect, it } from "vitest";
import { buildSculpt, evalSculpt, parseSculpt, sceneFacts, writeGlb } from "../index.js";

const SRC = `scene "R"
part base = box(1, 1, 1)
part head = box(0.5, 0.5, 0.5).move(0.25, 1, 0.25)
joint neck parent=base child=head axis=y min=-30 max=40 x=0.5 y=1 z=0.5
`;

describe("joint statement (D196)", () => {
  it("parse: metadata lengkap + default (axis y, limits 0, pivot origin)", () => {
    const r = parseSculpt(SRC);
    expect(r.issues).toEqual([]);
    const joints = r.doc?.joints ?? [];
    const j = joints[0]!;
    expect(j.id).toBe("neck");
    expect(j.parent).toBe("base");
    expect(j.child).toBe("head");
    expect(j.axis).toBe("y");
    expect(j.limitsDeg).toEqual([-30, 40]);
    expect(j.pivot).toEqual([0.5, 1, 0.5]);
    // tanpa arg opsional: default axis y, limits [0,0], pivot [0,0,0]
    const r2 = parseSculpt("part a = box(1,1,1)\npart b = box(1,1,1)\njoint h parent=a child=b\n");
    expect(r2.issues).toEqual([]);
    const j2 = (r2.doc?.joints ?? [])[0]!;
    expect(j2.axis).toBe("y");
    expect(j2.limitsDeg).toEqual([0, 0]);
    expect(j2.pivot).toEqual([0, 0, 0]);
  });

  it("parse: error actionable untuk referensi salah, duplikat, axis, limits, konflik parent", () => {
    const bad = [
      { src: "part a = box(1,1,1)\njoint j1 parent=a child=ghost\n", want: 'child part "ghost" is not defined' },
      { src: "part a = box(1,1,1)\njoint j1 parent=ghost child=a\n", want: 'parent part "ghost" is not defined' },
      { src: "part a = box(1,1,1)\njoint j1 parent=a child=a\n", want: "cannot connect a part to itself" },
      {
        src: "part a = box(1,1,1)\npart b = box(1,1,1)\njoint j1 parent=a child=b\njoint j1 parent=a child=b\n",
        want: 'duplicate joint id "j1"',
      },
      { src: "part a = box(1,1,1)\npart b = box(1,1,1)\njoint j1 parent=a child=b axis=q\n", want: "joint axis must be x, y, or z" },
      { src: "part a = box(1,1,1)\npart b = box(1,1,1)\njoint j1 parent=a child=b min=40 max=-30\n", want: "min (40) must be <= max (-30)" },
      {
        src: "part a = box(1,1,1)\npart b = box(1,1,1)\nparent a\njoint j1 parent=a child=b\n",
        want: 'declares parent "a" but is the child of joint "j1"',
      },
    ];
    for (const c of bad) {
      const r = parseSculpt(c.src);
      expect(r.issues.some((i) => i.message.includes(c.want)), `${c.src} -> ${c.want}`).toBe(true);
    }
  });

  it("eval: joints pass-through, GEOMETRI TIDAK BERUBAH (tanpa deformasi)", async () => {
    const withJ = await evalSculpt(parseSculpt(SRC).doc!);
    const withoutJ = await evalSculpt(parseSculpt(SRC.replace(/joint .*\n/, "")).doc!);
    expect(withJ.joints).toHaveLength(1);
    for (let i = 0; i < withJ.parts.length; i++) {
      expect(withJ.parts[i]!.volume).toBeCloseTo(withoutJ.parts[i]!.volume, 9);
      expect([...withJ.parts[i]!.positions]).toEqual([...withoutJ.parts[i]!.positions]);
    }
  });

  it("facts: joints dilaporkan (pivot dibulatkan r4)", async () => {
    const f = sceneFacts(await evalSculpt(parseSculpt(SRC).doc!));
    expect(f.joints).toHaveLength(1);
    expect(f.joints[0]).toMatchObject({ id: "neck", parent: "base", child: "head", axis: "y" });
    expect(f.joints[0]!.limitsDeg).toEqual([-30, 40]);
    expect(f.joints[0]!.pivot).toEqual([0.5, 1, 0.5]);
  });

  it("GLB: node joint bernama + extras; hierarki parent->joint->child; node identitas; deterministik", async () => {
    const ev = await evalSculpt(parseSculpt(SRC).doc!);
    const glb = writeGlb(ev.parts, ev.title, ev.joints);
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    const jsonLen = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + jsonLen)));
    const nodes = json.nodes as { name: string; mesh?: number; children?: number[]; extras?: Record<string, unknown>; translation?: number[]; rotation?: number[]; matrix?: number[] }[];
    // 2 part + 1 joint
    expect(nodes).toHaveLength(3);
    const jointNode = nodes.find((n) => n.name === "neck");
    expect(jointNode).toBeDefined();
    expect(jointNode?.mesh).toBeUndefined();
    // metadata rig di extras (pivot/axis/limits + relasi part)
    const meta = jointNode?.extras?.yuikaJoint as Record<string, unknown>;
    expect(meta).toMatchObject({ parent: "base", child: "head", axis: "y" });
    expect(meta.limitsDeg).toEqual([-30, 40]);
    expect(meta.pivot).toEqual([0.5, 1, 0.5]);
    // node identitas: TIDAK membawa transform (posisi baked di vertex)
    expect(jointNode?.translation).toBeUndefined();
    expect(jointNode?.rotation).toBeUndefined();
    expect(jointNode?.matrix).toBeUndefined();
    // hierarki: base -> neck -> head; head TIDAK lagi root scene
    const baseIdx = nodes.findIndex((n) => n.name === "base");
    const headIdx = nodes.findIndex((n) => n.name === "head");
    const neckIdx = nodes.findIndex((n) => n.name === "neck");
    expect(nodes[baseIdx]?.children).toContain(neckIdx);
    expect(nodes[neckIdx]?.children).toEqual([headIdx]);
    expect(json.scenes[0].nodes).toEqual([baseIdx]);
    // byte-deterministik
    const ev2 = await evalSculpt(parseSculpt(SRC).doc!);
    const glb2 = writeGlb(ev2.parts, ev2.title, ev2.joints);
    expect(Buffer.compare(Buffer.from(glb), Buffer.from(glb2))).toBe(0);
  });

  it("buildSculpt: source dengan joint dievaluasi penuh (GLB + PNG tetap jalan)", { timeout: 30000 }, async () => {
    const r = await buildSculpt(SRC);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.facts.joints).toHaveLength(1);
    expect(r.glb.length).toBeGreaterThan(100);
  });
});

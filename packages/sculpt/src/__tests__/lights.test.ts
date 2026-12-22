// D182: test direktif light — parse (slot/validasi), eval carry-over,
// resolusi kamera-relatif, backward-compat byte PNG, determinisme.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { evalSculpt } from "../eval.js";
import { resolveLights } from "../lights.js";
import { LIGHT_SLOTS, RESERVED_KEYWORDS, type LightDef } from "../model.js";
import { parseSculpt } from "../parse.js";
import { renderScene } from "../render.js";

const BASE = [
  'scene "Light Lab"',
  "part body = box(0.5, 0.8, 0.5)",
  "  mat color=#cfd4da metal=0.1 rough=0.4",
  "render w=128 h=96 bg=#101418",
].join("\n");

const hash = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");

describe("D182: light directive — parse", () => {
  it("semua slot + field opsional diterima", () => {
    const r = parseSculpt(
      [
        BASE,
        "light key az=45 el=30 int=1.2 color=#ffe9c4",
        "light fill int=0.5",
        "light rim color=#aabbee",
        "light ambient color=#223344 int=1",
      ].join("\n"),
    );
    expect(r.issues).toEqual([]);
    const lights = r.doc?.lights ?? [];
    expect(lights.map((l: LightDef) => l.slot)).toEqual(["key", "fill", "rim", "ambient"]);
    expect(lights[0]).toMatchObject({ az: 45, el: 30, int: 1.2, color: "#ffe9c4" });
    expect(lights[1]).toMatchObject({ int: 0.5 });
    expect(lights[2]).toMatchObject({ color: "#aabbee" });
    expect(lights[3]).toMatchObject({ color: "#223344", int: 1 });
  });

  it("slot tidak dikenal → issue berisi nama slot", () => {
    const r = parseSculpt([BASE, "light spot az=10"].join("\n"));
    expect(r.issues.some((i) => i.message.includes("spot"))).toBe(true);
  });

  it("slot duplikat ditolak", () => {
    const r = parseSculpt([BASE, "light key int=1", "light key int=2"].join("\n"));
    expect(r.issues.some((i) => i.message.includes('duplicate light "key"'))).toBe(true);
  });

  it("opsi tidak dikenal + tipe salah → issue", () => {
    const r = parseSculpt([BASE, "light key warm=true", "light fill az=red", "light rim color=green"].join("\n"));
    expect(r.issues.some((i) => i.message.includes('unknown light option "warm"'))).toBe(true);
    expect(r.issues.some((i) => i.message.includes('light "az" must be a number'))).toBe(true);
    expect(r.issues.some((i) => i.message.includes('light "color" must be'))).toBe(true);
  });

  it("rentang az/el/int divalidasi", () => {
    const r = parseSculpt([BASE, "light key el=120", "light fill az=-500", "light rim int=12"].join("\n"));
    expect(r.issues.some((i) => i.message.includes('light "el" must be -90..90'))).toBe(true);
    expect(r.issues.some((i) => i.message.includes('light "az" must be -360..360'))).toBe(true);
    expect(r.issues.some((i) => i.message.includes('light "int" must be 0..8'))).toBe(true);
  });

  it("`light` tidak lagi reserved; keyword lain tetap reserved", () => {
    expect(RESERVED_KEYWORDS).not.toContain("light");
    // D219: anim kini hidup (keyframe tracks) — keluar dari reserved.
    // D222: tex kini hidup (procedural texture slots) — keluar dari reserved.
    expect(RESERVED_KEYWORDS).not.toContain("tex");
    expect(RESERVED_KEYWORDS).toContain("bone");
    expect(RESERVED_KEYWORDS).toContain("skin");
    expect(LIGHT_SLOTS).toEqual(["key", "fill", "rim", "ambient"]);
  });
});

describe("D182: light directive — eval + resolve", () => {
  it("eval membawa defs mentah", async () => {
    const r = parseSculpt([BASE, "light key int=2", "light ambient color=#112233"].join("\n"));
    const ev = await evalSculpt(r.doc!);
    expect(ev.lights).toHaveLength(2);
    expect(ev.lights[0]).toMatchObject({ slot: "key", int: 2 });
  });

  it("resolveLights default = studio D173 (backward-compat persis)", () => {
    const L = resolveLights([], 35, 18);
    // key default = az 75 / el 50 (kamera-relatif +40/+32)
    const az = (75 * Math.PI) / 180;
    const el = (50 * Math.PI) / 180;
    expect(L.key.dir.x).toBeCloseTo(Math.cos(el) * Math.sin(az), 5);
    expect(L.key.dir.y).toBeCloseTo(Math.sin(el), 5);
    expect(L.key.col).toEqual({ r: 1.0, g: 0.98, b: 0.94 });
    expect(L.key.i).toBe(1.05);
    expect(L.fill.col).toEqual({ r: 0.55, g: 0.6, b: 0.72 });
    expect(L.rim.i).toBe(0.55);
    expect(L.ambient.top).toEqual({ r: 0.16, g: 0.18, b: 0.22 });
    expect(L.ambient.bottom).toEqual({ r: 0.13, g: 0.11, b: 0.09 });
  });

  it("az/el absolut menggantikan default kamera-relatif", () => {
    const L = resolveLights([{ slot: "key", line: 1, az: 0, el: 90 }], 35, 18);
    // el=90 → cahaya dari atas persis
    expect(L.key.dir.y).toBeCloseTo(1, 5);
    expect(Math.abs(L.key.dir.x)).toBeLessThan(1e-5);
  });

  it("ambient mengganti top/bottom (top = color*int, bottom = *0.7)", () => {
    const L = resolveLights([{ slot: "ambient", line: 1, color: "#ffffff", int: 1 }], 35, 18);
    expect(L.ambient.top).toEqual({ r: 1, g: 1, b: 1 });
    expect(L.ambient.bottom).toEqual({ r: 0.7, g: 0.7, b: 0.7 });
  });
});

describe("D182: light directive — render", () => {
  it("tanpa baris light: PNG byte identik lintas run (determinisme)", async () => {
    const ev = await evalSculpt(parseSculpt(BASE).doc!);
    const a = await renderScene(ev.parts, { ...ev.render, lights: ev.lights });
    const b = await renderScene(ev.parts, { ...ev.render, lights: ev.lights });
    expect(hash(a.png)).toBe(hash(b.png));
  });

  it("light mengubah output (int key)", async () => {
    const ev1 = await evalSculpt(parseSculpt(BASE).doc!);
    const ev2 = await evalSculpt(parseSculpt([BASE, "light key int=2"].join("\n")).doc!);
    const a = await renderScene(ev1.parts, { ...ev1.render, lights: ev1.lights });
    const b = await renderScene(ev2.parts, { ...ev2.render, lights: ev2.lights });
    expect(hash(a.png)).not.toBe(hash(b.png));
  });

  it("light mengubah output (az key)", async () => {
    const ev1 = await evalSculpt(parseSculpt([BASE, "light key az=45"].join("\n")).doc!);
    const ev2 = await evalSculpt(parseSculpt([BASE, "light key az=225"].join("\n")).doc!);
    const a = await renderScene(ev1.parts, { ...ev1.render, lights: ev1.lights });
    const b = await renderScene(ev2.parts, { ...ev2.render, lights: ev2.lights });
    expect(hash(a.png)).not.toBe(hash(b.png));
  });

  it("ambient mengubah output", async () => {
    const ev1 = await evalSculpt(parseSculpt(BASE).doc!);
    const ev2 = await evalSculpt(parseSculpt([BASE, "light ambient color=#ffffff int=1"].join("\n")).doc!);
    const a = await renderScene(ev1.parts, { ...ev1.render, lights: ev1.lights });
    const b = await renderScene(ev2.parts, { ...ev2.render, lights: ev2.lights });
    expect(hash(a.png)).not.toBe(hash(b.png));
  });

  it("kamera di-render time: light default ikut kamera (az beda → hash beda)", async () => {
    const ev = await evalSculpt(parseSculpt(BASE).doc!);
    // catatan: box persegi + semua light kamera-relatif = rotasi rigid;
    // az+180 akan identik byte — pakai sudut non-simetris.
    const a = await renderScene(ev.parts, { ...ev.render, az: 35, lights: ev.lights });
    const b = await renderScene(ev.parts, { ...ev.render, az: 57, lights: ev.lights });
    expect(hash(a.png)).not.toBe(hash(b.png));
  });
});

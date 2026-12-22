// D227: photo comparison via vision - parser, pemanggilan provider,
// dan tool asset3d_compare_photo (registry dispatch, kernel render
// NYATA + fake vision judge pola vision-routing.test.ts).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildPhotoComparisonPrompt,
  parsePhotoComparison,
  photoRecommendation,
  runPhotoComparison,
  PHOTO_METRICS,
} from "../reference/photo-compare.js";
import { registerReferenceTools } from "../tools/reference-tools.js";
import { registry, resetRegistryForTests } from "../registry.js";
import type { ChatRequest, ImageBlock, ProviderAdapter, ProviderChunk, ProviderDone } from "../provider/adapter.js";

// Foto tidak pernah di-decode tool (hanya di-base64 ke judge), jadi bytes
// fixture pola vision-routing.test.ts cukup. Render tetap PNG kernel NYATA.
const PHOTO_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

const GOOD = JSON.stringify({
  viewpoint: "three-quarter front, slightly above",
  scores: { silhouette: 82, proportions: 90, components: 74, details: 61, colors: 55 },
  notes: {
    silhouette: "head outline matches; torso slightly too wide",
    proportions: "head-to-body ratio close",
    components: "legs missing in render",
    details: "panel lines absent",
    colors: "hue matches, saturation too low",
  },
});

class FakeVision implements ProviderAdapter {
  readonly id = "fake-vision";
  public calls: ChatRequest[] = [];
  constructor(private out: string, private fail?: Error) {}
  async chatStream(req: ChatRequest, onChunk: (c: ProviderChunk) => void): Promise<ProviderDone> {
    this.calls.push(req);
    if (this.fail) throw this.fail;
    onChunk({ type: "text_delta", delta: this.out });
    return { type: "done", finishReason: "stop", text: this.out, toolCalls: [] };
  }
}

let ws = "";

const ctx = (signal?: AbortSignal) =>
  ({
    sessionId: "s1",
    turnId: "t1",
    workspacePath: ws,
    emit: () => {},
    requestApproval: async () => false,
    ...(signal ? { signal } : {}),
  }) as never;

const BOT = `scene "Bot"
part body = cyl(r=0.3, h=1.0, seg=32)
  mat color=#cfd4da metal=0.2 rough=0.4
part head = sphere(r=0.25, seg=24).on(body, top, gap=0.02)
  mat color=#e8eaee rough=0.5
`;

describe("D227 parsePhotoComparison", () => {
  it("parse JSON bersih dan fenced, skor clamp 0..100", () => {
    const r = parsePhotoComparison(GOOD);
    expect("error" in r).toBe(false);
    if (!("error" in r)) {
      expect(r.scores.silhouette).toBe(82);
      expect(r.viewpoint).toContain("three-quarter");
    }
    const fenced = "here you go:\n```json\n" + GOOD + "\n```\nthanks";
    const r2 = parsePhotoComparison(fenced);
    expect("error" in r2).toBe(false);
    const clamp = parsePhotoComparison(
      JSON.stringify({ viewpoint: "x", scores: { silhouette: 150, proportions: -5, components: 50, details: 50, colors: 50 }, notes: {} }),
    );
    expect("error" in clamp).toBe(false);
    if (!("error" in clamp)) {
      expect(clamp.scores.silhouette).toBe(100);
      expect(clamp.scores.proportions).toBe(0);
      expect(clamp.notes.proportions).toBe("");
    }
  });

  it("error jujur untuk non-JSON / skema salah", () => {
    expect("error" in parsePhotoComparison("no json here")).toBe(true);
    expect("error" in parsePhotoComparison("{not json")).toBe(true);
    expect(
      "error" in parsePhotoComparison(JSON.stringify({ viewpoint: "x", scores: { silhouette: 1 }, notes: {} })),
    ).toBe(true);
  });

  it("rekomendasi deterministik dari metrik terburuk", () => {
    const high = photoRecommendation({ silhouette: 90, proportions: 90, components: 90, details: 86, colors: 90 });
    expect(high.recommendation).toBe("pass");
    const mid = photoRecommendation({ silhouette: 90, proportions: 55, components: 90, details: 90, colors: 90 });
    expect(mid.recommendation).toBe("refine");
    expect(mid.worst).toBe("proportions");
    const low = photoRecommendation({ silhouette: 30, proportions: 90, components: 90, details: 90, colors: 90 });
    expect(low.recommendation).toBe("manual_review");
  });
});

describe("D227 runPhotoComparison", () => {
  const photo: ImageBlock = { type: "image", mimeType: "image/png", data: Buffer.from("photo-bytes").toString("base64") };
  const render: ImageBlock = { type: "image", mimeType: "image/png", data: Buffer.from("render-bytes").toString("base64") };
  const meta = { referencePhoto: "uploads/ref.png", sculptPath: "assets/bot.sculpt", az: 35, el: 18 };

  it("kirim [foto, render] ke slot vision; laporan ber assessedBy vision", async () => {
    const fake = new FakeVision(GOOD);
    const out = await runPhotoComparison({ provider: fake, model: "vision-m" }, { photo, render }, meta);
    expect(fake.calls.length).toBe(1);
    const req = fake.calls[0]!;
    expect(req.model).toBe("vision-m");
    expect(req.tools.length).toBe(0);
    expect(req.messages.length).toBe(2);
    expect(req.messages[0]!.role).toBe("system");
    const user = req.messages[1]!;
    expect(user.role).toBe("user");
    expect(user.images!.length).toBe(2);
    expect(user.images![0]!.data).toBe(photo.data);
    expect(user.images![1]!.data).toBe(render.data);
    expect(user.content).toContain("uploads/ref.png");
    expect(user.content).toContain("azimuth 35");
    expect("error" in out).toBe(false);
    if (!("error" in out)) {
      expect(out.assessedBy).toBe("vision");
      expect(out.model).toBe("vision-m");
      expect(PHOTO_METRICS.length).toBe(5);
      expect(out.worst).toBe("colors");
      expect(out.recommendation).toBe("refine");
      expect(out.renderView).toEqual({ az: 35, el: 18 });
    }
  });

  it("judge mengembalikan sampah / provider gagal -> error jujur", async () => {
    const bad = await runPhotoComparison({ provider: new FakeVision("i cannot"), model: "vision-m" }, { photo, render }, meta);
    expect("error" in bad).toBe(true);
    const boom = await runPhotoComparison(
      { provider: new FakeVision(GOOD, new Error("boom")), model: "vision-m" }, { photo, render }, meta,
    );
    expect("error" in boom).toBe(true);
    if ("error" in boom) expect(boom.error).toContain("vision judge call failed");
  });
});

describe("D227 tool asset3d_compare_photo (registry, kernel render nyata)", () => {
  let fake: FakeVision;

  beforeEach(() => {
    resetRegistryForTests();
    fake = new FakeVision(GOOD);
    registerReferenceTools({ visionFor: () => ({ provider: fake, model: "vision-m" }) });
    ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-photocmp-"));
  });
  afterEach(() => {
    fs.rmSync(ws, { recursive: true, force: true });
  });

  it("eval+render deterministik lalu judge vision; foto dulu, render kemudian; PNG valid", async () => {
    fs.mkdirSync(path.join(ws, "assets"), { recursive: true });
    fs.mkdirSync(path.join(ws, "uploads"), { recursive: true });
    fs.writeFileSync(path.join(ws, "assets/bot.sculpt"), BOT);
    const photo = PHOTO_BYTES;
    fs.writeFileSync(path.join(ws, "uploads/ref.png"), photo);
    const r = await registry.dispatch(
      "asset3d_compare_photo",
      { sculptPath: "assets/bot.sculpt", photoPath: "uploads/ref.png" },
      ctx(),
    );
    expect(r.isError).toBeFalsy();
    const rep = r.result as Record<string, unknown>;
    expect(rep.assessedBy).toBe("vision");
    expect(rep.model).toBe("vision-m");
    const scores = rep.scores as Record<string, number>;
    expect(scores.silhouette).toBe(82);
    expect(rep.worst).toBe("colors");
    expect(String(rep.honestNote)).toContain("vision model estimates");
    // permintaan vision: foto = bytes file, render = PNG kernel (signature PNG).
    expect(fake.calls.length).toBe(1);
    const imgs = fake.calls[0]!.messages[1]!.images!;
    expect(imgs.length).toBe(2);
    expect(imgs[0]!.data).toBe(Buffer.from(photo).toString("base64"));
    const renderBytes = Buffer.from(imgs[1]!.data, "base64");
    expect(renderBytes[0]).toBe(0x89);
    expect(renderBytes[1]).toBe(0x50);
    expect(renderBytes[2]).toBe(0x4e);
    expect(renderBytes[3]).toBe(0x47);
  });

  it("slot vision kosong -> tolak jujur (tidak memanggil provider)", async () => {
    resetRegistryForTests();
    registerReferenceTools({ visionFor: () => null });
    fs.mkdirSync(path.join(ws, "assets"), { recursive: true });
    fs.mkdirSync(path.join(ws, "uploads"), { recursive: true });
    fs.writeFileSync(path.join(ws, "assets/bot.sculpt"), BOT);
    fs.writeFileSync(path.join(ws, "uploads/ref.png"), PHOTO_BYTES);
    const r = await registry.dispatch(
      "asset3d_compare_photo",
      { sculptPath: "assets/bot.sculpt", photoPath: "uploads/ref.png" },
      ctx(),
    );
    expect(r.isError).toBe(true);
    expect(String((r.result as { error: string }).error)).toContain("vision provider not configured");
  });

  it("path traversal / bukan gambar / file hilang -> error actionable", async () => {
    fs.mkdirSync(path.join(ws, "assets"), { recursive: true });
    fs.writeFileSync(path.join(ws, "assets/bot.sculpt"), BOT);
    const t1 = await registry.dispatch(
      "asset3d_compare_photo",
      { sculptPath: "assets/bot.sculpt", photoPath: "../outside.png" },
      ctx(),
    );
    expect(t1.isError).toBe(true);
    const t2 = await registry.dispatch(
      "asset3d_compare_photo",
      { sculptPath: "assets/bot.sculpt", photoPath: "docs/notes.txt" },
      ctx(),
    );
    expect(t2.isError).toBe(true);
    const t3 = await registry.dispatch(
      "asset3d_compare_photo",
      { sculptPath: "assets/missing.sculpt", photoPath: "uploads/ref.png" },
      ctx(),
    );
    expect(t3.isError).toBe(true);
    expect(String((t3.result as { error: string }).error)).toContain("tidak ditemukan");
  });
});

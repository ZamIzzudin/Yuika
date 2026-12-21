// D184: routing vision di AgentLoop (harness pola loop.test.ts).
// Turn ber-marker + PNG nyata di workspace uploads → request membawa
// images + model/provider = vision slot; fallback perilaku lama tanpa slot.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ProviderAdapter, ChatRequest, ProviderChunk, ProviderDone } from "../provider/adapter.js";
import { AgentLoop } from "../loop.js";
import { SessionStore } from "../session/store.js";
import { ApprovalEngine } from "../approval/engine.js";
import { resetRegistryForTests } from "../registry.js";
import type { EventDraft, YuiEvent } from "@yuika/contracts";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

class FakeProvider implements ProviderAdapter {
  readonly id: string;
  public calls: ChatRequest[] = [];
  constructor(id: string, private out: string) {
    this.id = id;
  }
  async chatStream(req: ChatRequest, onChunk: (c: ProviderChunk) => void): Promise<ProviderDone> {
    this.calls.push(req);
    onChunk({ type: "text_delta", delta: this.out });
    return { type: "done", finishReason: "stop", text: this.out, toolCalls: [] };
  }
}

function makeHarness(provider: ProviderAdapter, visionFor: () => { provider: ProviderAdapter; model: string } | null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-vision-"));
  fs.mkdirSync(path.join(dir, "uploads"), { recursive: true });
  const store = new SessionStore(path.join(dir, "test.db"));
  const events: YuiEvent[] = [];
  const makeEmit = (sessionId: string) => (draft: EventDraft) => {
    events.push(store.appendEvent(sessionId, draft));
  };
  const sessionId = "s_vision1";
  store.createSession(sessionId, "yui-coder", "SYS PROMPT", []);
  const loop = new AgentLoop({
    store,
    provider,
    model: "main-model",
    workspacePath: dir,
    approvals: new ApprovalEngine(makeEmit(sessionId)),
    emit: makeEmit(sessionId),
    visionFor,
  });
  return { store, events, loop, sessionId, dir };
}

describe("D184 vision routing", () => {
  it("turn ber-PNG: model = vision model, provider = vision, images menempel", async () => {
    resetRegistryForTests();
    const main = new FakeProvider("main", "jawaban utama");
    const vision = new FakeProvider("vision", "jawaban vision");
    const { loop, sessionId, dir } = makeHarness(main, () => ({ provider: vision, model: "vision-model" }));
    fs.writeFileSync(path.join(dir, "uploads", "shot.png"), PNG);
    const userText = "apa di gambar ini?\n\n[files attached via chat]\n- uploads/shot.png";
    await loop.runTurn(sessionId, userText);
    expect(main.calls).toHaveLength(0);
    expect(vision.calls).toHaveLength(1);
    expect(vision.calls[0]!.model).toBe("vision-model");
    const lastUser = [...vision.calls[0]!.messages].reverse().find((m) => m.role === "user")!;
    expect(lastUser.images).toHaveLength(1);
    expect(lastUser.images![0]!.mimeType).toBe("image/png");
    expect(lastUser.content).toBe(userText);
  });

  it("tanpa vision config: model utama yang menerima gambar", async () => {
    resetRegistryForTests();
    const main = new FakeProvider("main", "jawaban utama");
    const { loop, sessionId, dir } = makeHarness(main, () => null);
    fs.writeFileSync(path.join(dir, "uploads", "shot.png"), PNG);
    await loop.runTurn(sessionId, "cek\n\n[files attached via chat]\n- uploads/shot.png");
    expect(main.calls).toHaveLength(1);
    expect(main.calls[0]!.model).toBe("main-model");
    const lastUser = [...main.calls[0]!.messages].reverse().find((m) => m.role === "user")!;
    expect(lastUser.images).toHaveLength(1);
  });

  it("turn tanpa lampiran: vision config diabaikan, model utama", async () => {
    resetRegistryForTests();
    const main = new FakeProvider("main", "jawaban utama");
    const vision = new FakeProvider("vision", "jawaban vision");
    const { loop, sessionId } = makeHarness(main, () => ({ provider: vision, model: "vision-model" }));
    await loop.runTurn(sessionId, "pertanyaan teks biasa");
    expect(main.calls).toHaveLength(1);
    expect(vision.calls).toHaveLength(0);
    expect(main.calls[0]!.messages.at(-1)!.images).toBeUndefined();
  });

  it("lampiran gambar hilang dari disk: turn tetap jalan (teks saja)", async () => {
    resetRegistryForTests();
    const main = new FakeProvider("main", "jawaban utama");
    const { loop, sessionId } = makeHarness(main, () => null);
    await loop.runTurn(sessionId, "cek\n\n[files attached via chat]\n- uploads/takada.png");
    expect(main.calls).toHaveLength(1);
    const lastUser = [...main.calls[0]!.messages].reverse().find((m) => m.role === "user")!;
    expect(lastUser.images).toBeUndefined();
  });
});

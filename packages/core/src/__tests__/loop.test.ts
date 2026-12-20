// W1-A3 : loop vs fake provider, stream, final, append-only, error path.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import type { ProviderAdapter, ChatRequest, ProviderChunk, ProviderDone } from "../provider/adapter.js";
import { env } from "../env.js";
import { AgentLoop } from "../loop.js";
import { SessionStore } from "../session/store.js";
import { ApprovalEngine } from "../approval/engine.js";
import { registry, resetRegistryForTests } from "../registry.js";
import type { EventDraft, YuiEvent } from "@yuika/contracts";

/** Provider skrip: tiap chatStream mengonsumsi satu langkah (deltas → done). */
class FakeProvider implements ProviderAdapter {
  readonly id = "fake";
  public calls: ChatRequest[] = [];
  constructor(private script: { deltas?: string[]; done: ProviderDone }[]) {}
  async chatStream(req: ChatRequest, onChunk: (c: ProviderChunk) => void): Promise<ProviderDone> {
    this.calls.push(req);
    const step = this.script.shift();
    if (!step) throw new Error("script habis");
    for (const d of step.deltas ?? []) onChunk({ type: "text_delta", delta: d });
    onChunk(step.done);
    return step.done;
  }
}

class FailingProvider implements ProviderAdapter {
  readonly id = "fail";
  async chatStream(): Promise<ProviderDone> {
    throw new Error("provider mati");
  }
}

function makeHarness(provider: ProviderAdapter) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-loop-"));
  const store = new SessionStore(path.join(dir, "test.db"));
  const events: YuiEvent[] = [];
  const makeEmit = (sessionId: string) => (draft: EventDraft) => {
    events.push(store.appendEvent(sessionId, draft));
  };
  const sessionId = "s_test1";
  store.createSession(sessionId, "yui-conductor", "SYS PROMPT", ["echo_test"]);
  const loop = new AgentLoop({
    store,
    provider,
    model: "fake-model",
    workspacePath: dir,
    approvals: new ApprovalEngine(makeEmit(sessionId)),
    emit: makeEmit(sessionId),
  });
  return { store, events, loop, sessionId, dir };
}

describe("AgentLoop (fake provider)", () => {
  it("happy path: stream delta → message.done → assistant persist + persona.state", async () => {
    resetRegistryForTests();
    const provider = new FakeProvider([
      { deltas: ["hal", "o", " dunia"], done: { type: "done", finishReason: "stop", text: "halo dunia", toolCalls: [] } },
    ]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    await loop.runTurn(sessionId, "tes");

    const types = events.map((e) => e.type);
    expect(types).toContain("turn.started");
    expect(types).toContain("message.done");
    expect(events.filter((e) => e.type === "message.delta")).toHaveLength(3);
    // persona.state: thinking → done
    const states = events.filter((e) => e.type === "persona.state").map((e) => e.state);
    expect(states).toEqual(["thinking", "done"]);

    const msgs = store.getMessages(sessionId);
    expect(msgs.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(msgs[1]!.content).toBe("halo dunia");
    store.close();
  });

  it("user.message event: bubble user ikut event stream (fix riwayat web)", async () => {
    resetRegistryForTests();
    const provider = new FakeProvider([
      { deltas: ["oke"], done: { type: "done", finishReason: "stop", text: "oke", toolCalls: [] } },
    ]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    await loop.runTurn(sessionId, "hai saya user");

    const um = events.find((e) => e.type === "user.message") as
      | { type: "user.message"; turnId: string; text: string }
      | undefined;
    expect(um).toBeDefined();
    expect(um!.text).toBe("hai saya user");
    // urutan: user.message SEBELUM turn.started (bubble user dulu di atas)
    expect(events.findIndex((e) => e.type === "user.message")).toBeLessThan(
      events.findIndex((e) => e.type === "turn.started"),
    );
    // ter-persist → replay history (getEvents) memuat bubble user
    const replay = store.getEvents(sessionId, 0);
    expect(replay.some((e) => e.type === "user.message" && e.text === "hai saya user")).toBe(true);
    store.close();
  });

  it("tool round: tool_calls → result → iterasi → final (append-only sequence)", async () => {
    resetRegistryForTests();
    registry.register({
      name: "echo_test",
      description: "test",
      parameters: z.object({ text: z.string() }),
      handler: async (args: { text: string }) => ({ result: { echoed: args.text } }),
    });
    const provider = new FakeProvider([
      {
        deltas: [],
        done: {
          type: "done",
          finishReason: "tool_calls",
          text: "",
          toolCalls: [{ id: "c1", name: "echo_test", args: { text: "hai" } }],
        },
      },
      {
        deltas: [],
        done: {
          type: "done",
          finishReason: "tool_calls",
          text: "",
          toolCalls: [{ id: "c2", name: "echo_test", args: { text: "lagi" } }],
        },
      },
      { deltas: ["selesai"], done: { type: "done", finishReason: "stop", text: "selesai", toolCalls: [] } },
    ]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    await loop.runTurn(sessionId, "panggil tool");

    const toolCalls = events.filter((e) => e.type === "tool.call");
    const toolResults = events.filter((e) => e.type === "tool.result");
    // 2 ROUND tool call berantai (W2-A4): call → result → iterasi → call → result → final
    expect(toolCalls).toHaveLength(2);
    expect(toolResults).toHaveLength(2);
    if (toolResults[1]!.type === "tool.result") expect(toolResults[1]!.isError).toBe(false);

    // INVARIANT append-only: urutan role persis user → assistant(toolCalls) → tool → assistant(toolCalls) → tool → assistant
    const roles = store.getMessages(sessionId).map((m) => m.role);
    expect(roles).toEqual(["user", "assistant", "tool", "assistant", "tool", "assistant"]);
    // persona.state: thinking → working → thinking → working → thinking → done
    const states = events.filter((e) => e.type === "persona.state").map((e) => e.state);
    expect(states).toEqual(["thinking", "working", "thinking", "working", "thinking", "done"]);
    // system prompt frozen tetap dikirim, tool schema dikirim
    expect(provider.calls[0]!.messages[0]!.content).toBe("SYS PROMPT");
    expect(provider.calls[0]!.tools.map((t) => t.name)).toContain("echo_test");
    store.close();
  });

  it("tool round dengan narasi antar tool: segmen teks baru dibuka dengan paragraf baru", async () => {
    // Fix 2026-11 (user): teks antar tool round menumpuk tanpa jeda;
    // delta "\n\n" wajib memisah segmen (round pertama TIDAK boleh
    // berawalan separator).
    resetRegistryForTests();
    registry.register({
      name: "echo_test",
      description: "test",
      parameters: z.object({ text: z.string() }),
      handler: async (args: { text: string }) => ({ result: { echoed: args.text } }),
    });
    const provider = new FakeProvider([
      {
        deltas: ["Saya cek dulu."],
        done: {
          type: "done",
          finishReason: "tool_calls",
          text: "Saya cek dulu.",
          toolCalls: [{ id: "c1", name: "echo_test", args: { text: "hai" } }],
        },
      },
      {
        deltas: ["Hasil OK, lanjut cari video."],
        done: {
          type: "done",
          finishReason: "stop",
          text: "Hasil OK, lanjut cari video.",
          toolCalls: [],
        },
      },
    ]);
    const { events, loop, sessionId, store } = makeHarness(provider);
    await loop.runTurn(sessionId, "tes separator");

    const deltas = events
      .filter((e): e is Extract<YuiEvent, { type: "message.delta" }> => e.type === "message.delta")
      .map((e) => e.delta);
    expect(deltas.join("")).toBe("Saya cek dulu.\n\nHasil OK, lanjut cari video.");
    store.close();
  });

  it("provider error → session.error (recoverable=false) + persona.state error, tanpa crash", async () => {
    resetRegistryForTests();
    const { store, events, loop, sessionId } = makeHarness(new FailingProvider());
    await expect(loop.runTurn(sessionId, "apa kabar")).resolves.toBeUndefined();
    const err = events.find((e) => e.type === "session.error");
    expect(err).toBeDefined();
    if (err?.type === "session.error") expect(err.recoverable).toBe(false);
    const states = events.filter((e) => e.type === "persona.state").map((e) => e.state);
    expect(states).toEqual(["thinking", "error"]);
    store.close();
  });

 // primary gagal (setelah retry internal) → fallback model SEKALI,
  // lalu iterasi berikutnya TETAP di fallback (jangan bolak-balik).
  it(": primary mati → fallback aktif otomatis + markUnhealthy dipanggil", async () => {
    resetRegistryForTests();
    class FlakyProvider implements ProviderAdapter {
      readonly id = "flaky";
      public calls: ChatRequest[] = [];
      constructor(private fallbackOk: string) {}
      async chatStream(req: ChatRequest, onChunk: (c: ProviderChunk) => void): Promise<ProviderDone> {
        this.calls.push(req);
        if (req.model !== this.fallbackOk) throw new Error(`model ${req.model} mati`);
        onChunk({ type: "text_delta", delta: "dari fallback" });
        const done = { type: "done" as const, finishReason: "stop" as const, text: "dari fallback", toolCalls: [] };
        onChunk(done);
        return done;
      }
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-fb-"));
    const store = new SessionStore(path.join(dir, "t.db"));
    const events: YuiEvent[] = [];
    const makeEmit = (sid: string) => (draft: EventDraft) => events.push(store.appendEvent(sid, draft));
    const sid = "s_fb";
    store.createSession(sid, "yui-coder", "SYS", []);
    const unhealthy: string[] = [];
    const provider = new FlakyProvider("glm/glm-5");
    const loop = new AgentLoop({
      store,
      provider,
      model: "glm/glm-5.1",
      routeModel: () => ({
        model: "glm/glm-5.1",
        fallback: "glm/glm-5",
        markUnhealthy: (m) => unhealthy.push(m),
      }),
      workspacePath: dir,
      approvals: new ApprovalEngine(makeEmit(sid)),
      emit: makeEmit(sid),
    });
    await loop.runTurn(sid, "kerjakan");
    // attempt 1 = primary (gagal), attempt 2 = fallback (sukses)
    expect(provider.calls.map((c) => c.model)).toEqual(["glm/glm-5.1", "glm/glm-5"]);
    expect(unhealthy).toEqual(["glm/glm-5.1"]);
    expect(events.some((e) => e.type === "session.error")).toBe(false);
    const msg = store.getMessages(sid).find((m) => m.role === "assistant");
    expect(msg?.content).toContain("dari fallback");
    store.close();
  });

 // loop memakai model dari routeModel(personaId), bukan deps.model.
  it(": routeModel per persona menentukan model sesi", async () => {
    resetRegistryForTests();
    const provider = new FakeProvider([
      { deltas: ["ok"], done: { type: "done", finishReason: "stop", text: "ok", toolCalls: [] } },
    ]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-pm-"));
    const store = new SessionStore(path.join(dir, "t.db"));
    const events: YuiEvent[] = [];
    const makeEmit = (sid: string) => (draft: EventDraft) => events.push(store.appendEvent(sid, draft));
    const sid = "s_pm";
    store.createSession(sid, "yui-scholar", "SYS", []);
    const loop = new AgentLoop({
      store,
      provider,
      model: "glm/glm-5.1",
      routeModel: () => ({ model: "glm/glm-5" }),
      workspacePath: dir,
      approvals: new ApprovalEngine(makeEmit(sid)),
      emit: makeEmit(sid),
    });
    await loop.runTurn(sid, "halo");
    expect(provider.calls[0]!.model).toBe("glm/glm-5");
    store.close();
  });
});

 // Stop ditekan saat provider streaming → abort → graceful cancel
  // (parsial tersimpan, turn.cancelled + persona.state idle, BUKAN error).
  it(": abort saat streaming → turn.cancelled graceful + parsial tersimpan", async () => {
    resetRegistryForTests();
    const ac = new AbortController();
    class HangingProvider implements ProviderAdapter {
      readonly id = "hang";
      async chatStream(req: ChatRequest, onChunk: (c: ProviderChunk) => void): Promise<ProviderDone> {
        onChunk({ type: "text_delta", delta: "sebagian " });
        await new Promise((_res, rej) => {
          req.signal?.addEventListener("abort", () => rej(new Error("aborted")));
          setTimeout(rej, 5_000, new Error("timeout tes"));
        });
        throw new Error("unreachable");
      }
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-ab-"));
    const store = new SessionStore(path.join(dir, "t.db"));
    const events: YuiEvent[] = [];
    const makeEmit = (sid: string) => (draft: EventDraft) => events.push(store.appendEvent(sid, draft));
    const sid = "s_abort";
    store.createSession(sid, "yui-coder", "SYS", []);
    const loop = new AgentLoop({
      store,
      provider: new HangingProvider(),
      model: "m",
      workspacePath: dir,
      approvals: new ApprovalEngine(makeEmit(sid)),
      emit: makeEmit(sid),
    });
    const p = loop.runTurn(sid, "kerjakan", { signal: ac.signal });
    setTimeout(() => ac.abort(), 50);
    await p;
    expect(events.some((e) => e.type === "turn.cancelled")).toBe(true);
    expect(events.some((e) => e.type === "session.error")).toBe(false);
    const last = [...store.getMessages(sid)].reverse().find((m) => m.role === "assistant");
    expect(last?.content).toContain("sebagian");
    expect(last?.content).toContain("dibatalkan");
    const states = events.filter((e) => e.type === "persona.state").map((e) => e.state);
    expect(states[states.length - 1]).toBe("idle");
    store.close();
  });

describe(" aux routing: kompresi pakai model murah", () => {
  it("summary call pergi ke auxModel (bukan model utama) + checkpoint merekam model aux", async () => {
    resetRegistryForTests();
    // ~50 pesan × 10k chars ≈ 125k token, melampaui ambang default 70%×128k.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-aux-"));
    const store = new SessionStore(path.join(dir, "t.db"));
    const sid = "s_aux1";
    store.createSession(sid, "yui-conductor", "SYS", []);
    for (let i = 0; i < 50; i++) {
      store.appendMessage(sid, { role: i % 2 === 0 ? "user" : "assistant", content: "x".repeat(10_000) });
    }
    const events: YuiEvent[] = [];
    const emit = (draft: EventDraft) => {
      events.push(store.appendEvent(sid, draft));
    };
    const provider = new FakeProvider([
      { done: { type: "done", finishReason: "stop", text: "RINGKASAN SESI", toolCalls: [] } }, // aux summary
      { done: { type: "done", finishReason: "stop", text: "lanjut bekerja", toolCalls: [] } }, // jawaban utama
    ]);
    const loop = new AgentLoop({
      store,
      provider,
      model: "fake-model",
      auxModel: () => "aux-cheap",
      workspacePath: dir,
      approvals: new ApprovalEngine(emit),
      emit,
    });
    await loop.runTurn(sid, "lanjutkan");
    // panggilan PERTAMA = ringkasan kompresi → wajib model aux murah
    expect(provider.calls[0]!.model).toBe("aux-cheap");
    expect(provider.calls[1]!.model).toBe("fake-model");
    // checkpoint audit: model yang dipakai tercatat
    const cp = store.latestContextCheckpoint(sid);
    expect(cp?.model).toBe("aux-cheap");
    expect(cp?.summary).toBe("RINGKASAN SESI");
    store.close();
  });

  it("tanpa auxModel → summary jatuh ke model utama sesi (aman default)", async () => {
    resetRegistryForTests();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-aux2-"));
    const store = new SessionStore(path.join(dir, "t.db"));
    const sid = "s_aux2";
    store.createSession(sid, "yui-conductor", "SYS", []);
    for (let i = 0; i < 50; i++) {
      store.appendMessage(sid, { role: i % 2 === 0 ? "user" : "assistant", content: "y".repeat(10_000) });
    }
    const provider = new FakeProvider([
      { done: { type: "done", finishReason: "stop", text: "R", toolCalls: [] } },
      { done: { type: "done", finishReason: "stop", text: "ok", toolCalls: [] } },
    ]);
    const loop = new AgentLoop({
      store,
      provider,
      model: "fake-model",
      workspacePath: dir,
      approvals: new ApprovalEngine(() => {}),
      emit: () => {},
    });
    await loop.runTurn(sid, "lanjutkan");
    expect(provider.calls[0]!.model).toBe("fake-model");
    store.close();
  });

  it("D130: pemanggilan skill '/<slug>' → body di-inject sebelum pesan user, tidak ter-persist", async () => {
    resetRegistryForTests();
    const provider = new FakeProvider([
      { deltas: ["oke"], done: { type: "done", finishReason: "stop", text: "oke", toolCalls: [] } },
    ]);
    const { store, loop, sessionId } = makeHarness(provider);
    await loop.runTurn(sessionId, "/design-canvas-basics buat tombol", {
      skills: [{ name: "design-canvas-basics", body: "# Skill body\nDraw shapes as JSON." }],
    });

    const msgs = provider.calls[0]!.messages;
    const last = msgs[msgs.length - 1]!;
    expect(last.role).toBe("user");
    expect(last.content).toBe("/design-canvas-basics buat tombol");
    const skillIdx = msgs.findIndex(
      (m) => m.role === "user" && m.content.includes("[skill design-canvas-basics loaded for this turn"),
    );
    expect(skillIdx).toBeGreaterThanOrEqual(0);
    expect(msgs[skillIdx]!.content).toContain("Draw shapes as JSON.");
    // injeksi tepat SEBELUM pesan user terakhir (model baca skill → task)
    expect(msgs[skillIdx + 1]).toBe(last);
    // satu turn saja: tidak masuk store/riwayat
    const persisted = store.getMessages(sessionId);
    expect(persisted.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(persisted.some((m) => m.content.includes("Skill body"))).toBe(false);
    store.close();
  });

  it("D178: multi-skill → dua body di-inject berurutan sebelum pesan user", async () => {
    resetRegistryForTests();
    const provider = new FakeProvider([
      { deltas: ["oke"], done: { type: "done", finishReason: "stop", text: "oke", toolCalls: [] } },
    ]);
    const { store, loop, sessionId } = makeHarness(provider);
    await loop.runTurn(sessionId, "/design-canvas-basics lalu /web-research", {
      skills: [
        { name: "design-canvas-basics", body: "# BODY-DCB" },
        { name: "web-research", body: "# BODY-WR" },
      ],
    });

    const msgs = provider.calls[0]!.messages;
    const last = msgs[msgs.length - 1]!;
    expect(last.role).toBe("user");
    expect(last.content).toBe("/design-canvas-basics lalu /web-research");
    const i1 = msgs.findIndex((m) => m.role === "user" && m.content.includes("[skill design-canvas-basics loaded"));
    const i2 = msgs.findIndex((m) => m.role === "user" && m.content.includes("[skill web-research loaded"));
    expect(i1).toBeGreaterThanOrEqual(0);
    expect(i2).toBe(i1 + 1); // berurutan sesuai pemanggilan
    expect(msgs[i1]!.content).toContain("# BODY-DCB");
    expect(msgs[i2]!.content).toContain("# BODY-WR");
    expect(msgs[i2 + 1]).toBe(last); // keduanya SEBELUM pesan user
    const persisted = store.getMessages(sessionId);
    expect(persisted.some((m) => m.content.includes("BODY-DCB"))).toBe(false);
    store.close();
  });

  it("D130: tanpa opts.skills → konteks provider bersih (tidak ada injeksi)", async () => {
    resetRegistryForTests();
    const provider = new FakeProvider([
      { deltas: ["oke"], done: { type: "done", finishReason: "stop", text: "oke", toolCalls: [] } },
    ]);
    const { store, loop, sessionId } = makeHarness(provider);
    await loop.runTurn(sessionId, "/bukan-skill teks biasa");
    const msgs = provider.calls[0]!.messages;
    expect(msgs).toHaveLength(2); // [system, user] saja
    store.close();
  });

});

// ── P0-QUA-2: args tool JSON-invalid dari provider ─────────────────────────
describe("P0-QUA-2: error surface args malformed (self-correction model)", () => {
  it("args bukan JSON valid → tool result error actionable (bukan dispatch) + retry sukses", async () => {
    resetRegistryForTests();
    registry.register({
      name: "echo_test",
      description: "echo",
      parameters: z.object({ text: z.string() }),
      handler: async (args: { text: string }) => ({ result: { echo: args.text } }),
    });
    // iterasi 1: model kirim arguments JSON rusak (rawArgs terisi adapter);
    // iterasi 2: model perbaiki (self-correct) → call valid; iterasi 3: final.
    const provider = new FakeProvider([
      { done: { type: "done", finishReason: "tool_calls", text: "", toolCalls: [{ id: "c1", name: "echo_test", args: {}, rawArgs: '{"text": "ha', argsParseError: "Unterminated string in JSON at position 12" }] } },
      { done: { type: "done", finishReason: "tool_calls", text: "", toolCalls: [{ id: "c2", name: "echo_test", args: { text: "fixed" } }] } },
      { deltas: ["beres"], done: { type: "done", finishReason: "stop", text: "beres", toolCalls: [] } },
    ]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    await loop.runTurn(sessionId, "tes args rusak");

    // tool result pertama = error yang BISA DIPERBAIKI model (alasan + args mentah)
    const toolResults = events.filter((e) => e.type === "tool.result");
    expect(toolResults).toHaveLength(2);
    const first = JSON.stringify(toolResults[0]);
    expect(first).toContain("bukan JSON valid");
    expect(first).toContain("Unterminated string");
    expect(first).toContain("escape");
    // retry sukses: call kedua jalan normal (bukan error generik)
    expect(JSON.stringify(toolResults[1])).toContain('"echo":"fixed"');
    // turn selesai normal (bukan session.error)
    expect(events.some((e) => e.type === "session.error")).toBe(false);
    expect(events.at(-1)?.type).toBe("persona.state");
    const msgs = store.getMessages(sessionId);
    expect(msgs.filter((m) => m.role === "tool")).toHaveLength(2);
    store.close();
  });
});

// ── P0-QUA-1: AbortSignal end-to-end di dalam eksekusi tool ────────────────
describe("P0-QUA-1: Stop user menghentikan tool yang sedang berjalan", () => {
  it("tool berat (menggantung) dibatalkan < 1.5 dtk + turn.cancelled + parsial", async () => {
    resetRegistryForTests();
    let started = 0;
    registry.register({
      name: "hang_test",
      description: "hang",
      parameters: z.object({}),
      handler: async (_args: Record<string, unknown>, ctx) => {
        started++;
        // tool yang MENGHORMATI signal: resolve saat abort (pola run_command/
        // sandbox/web_fetch) — membuktikan plumbing ctx.signal sampai tool.
        await new Promise<void>((resolve) => {
          if (ctx.signal?.aborted) return resolve();
          const t = setTimeout(resolve, 10_000);
          ctx.signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
        });
        return { result: { done: true, aborted: !!ctx.signal?.aborted } };
      },
    });
    const provider = new FakeProvider([
      { done: { type: "done", finishReason: "tool_calls", text: "", toolCalls: [{ id: "c1", name: "hang_test", args: {} }] } },
      { deltas: ["selesai"], done: { type: "done", finishReason: "stop", text: "selesai", toolCalls: [] } },
    ]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    const ac = new AbortController();
    const p = loop.runTurn(sessionId, "tes stop", { signal: ac.signal });
    // Stop ditekan 150ms setelah turn mulai (tool sedang berjalan).
    setTimeout(() => ac.abort(), 150);
    const t0 = Date.now();
    await p;
    const elapsed = Date.now() - t0;
    expect(started).toBe(1); // tool benar-benar dieksekusi, lalu dibatalkan
    expect(elapsed).toBeLessThan(1_500); // < 1.5 dtk (target P0-QUA-1)
    const types = events.map((e) => e.type);
    expect(types).toContain("turn.cancelled"); // graceful, bukan throw
    // tool message tetap tercatat (history koheren) + catatan pembatalan user
    const toolMsgs = store.getMessages(sessionId).filter((m) => m.role === "tool");
    expect(toolMsgs).toHaveLength(1);
    const lastAssistant = [...store.getMessages(sessionId)].reverse().find((m) => m.role === "assistant");
    expect(lastAssistant?.content).toContain("dibatalkan");
    store.close();
  });

  it("approval menunggu + Stop → pending expired (kartu mati rapi) + fail-closed", async () => {
    resetRegistryForTests();
    registry.register({
      name: "need_approval_test",
      description: "approval",
      parameters: z.object({}),
      approvalPolicy: () => "perlu persetujuan utk test",
      handler: async () => ({ result: { ok: true } }),
    });
    const provider = new FakeProvider([
      { done: { type: "done", finishReason: "tool_calls", text: "", toolCalls: [{ id: "c1", name: "need_approval_test", args: {} }] } },
      { deltas: ["lanjut"], done: { type: "done", finishReason: "stop", text: "lanjut", toolCalls: [] } },
    ]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    const ac = new AbortController();
    const p = loop.runTurn(sessionId, "tes stop approval", { signal: ac.signal });
    // tunggu kartu approval muncul, baru tekan Stop
    await new Promise<void>((res) => {
      const iv = setInterval(() => {
        if (events.some((e) => e.type === "approval.requested")) { clearInterval(iv); res(); }
      }, 10);
    });
    ac.abort();
    const t0 = Date.now();
    await p;
    expect(Date.now() - t0).toBeLessThan(1_500);
    // kartu approval EXPIRED (bukan menggantung sampai timeout 5 menit)
    expect(events.some((e) => e.type === "approval.expired")).toBe(true);
    expect(events.some((e) => e.type === "turn.cancelled")).toBe(true);
    // fail-closed: tool TIDAK dieksekusi (denied), tidak ada result ok:true
    expect(JSON.stringify(events)).not.toContain('"ok":true');
    store.close();
  });

  it("run_command lokal: proses anak dimatikan oleh signal (execFile signal)", async () => {
    resetRegistryForTests();
    const prevSb = process.env.YUI_SANDBOX;
    process.env.YUI_SANDBOX = "off";
    const { registerRunCommandTool } = await import("../tools/run-command.js");
    registerRunCommandTool();
    const ac = new AbortController();
    const ctx = {
      sessionId: "s", turnId: "t", workspacePath: process.cwd(),
      emit: () => {}, requestApproval: async () => true, signal: ac.signal,
    } as never;
    const t0 = Date.now();
    const p = registry.dispatch("run_command", { command: "node", args: ["-e", "setTimeout(()=>{}, 30000)"] }, ctx);
    setTimeout(() => ac.abort(), 150);
    const r = await p;
    // proses node 30 dtk harus mati cepat; err menyebut abort
    expect(Date.now() - t0).toBeLessThan(5_000);
    expect(r.isError).toBeFalsy(); // abort = hasil jujur, bukan crash tool
    expect(JSON.stringify(r.result)).toMatch(/abort/i);
    process.env.YUI_SANDBOX = prevSb;
  });
});

describe("D179: iteration-budget auto-continue (budget habis → lanjut otomatis)", () => {
  const toolStep = (id: string) => ({
    deltas: [],
    done: {
      type: "done" as const,
      finishReason: "tool_calls" as const,
      text: "",
      toolCalls: [{ id, name: "echo_test", args: { text: "t" } }],
    },
  });
  const finalStep = { deltas: ["selesai"], done: { type: "done" as const, finishReason: "stop" as const, text: "selesai", toolCalls: [] } };

  /** env numerik di-mutasi LIVE (loop membaca env.maxIter/env.budgetAutoCont
   *  saat run(), bukan const import-time) → kecilkan budget di test, restore setelahnya. */
  function withSmallBudget(maxIter: number, cont: number, fn: () => Promise<void>): Promise<void> {
    const prevIter = env.maxIter;
    const prevCont = env.budgetAutoCont;
    env.maxIter = maxIter;
    env.budgetAutoCont = cont;
    return fn().finally(() => {
      env.maxIter = prevIter;
      env.budgetAutoCont = prevCont;
    });
  }

  it("budget habis progresif → auto-continue TANPA session.error, transcript jujur", async () => {
    resetRegistryForTests();
    registry.register({
      name: "echo_test",
      description: "test",
      parameters: z.object({ text: z.string() }),
      handler: async (args: { text: string }) => ({ result: { echoed: args.text } }),
    });
    // maxIter=2: seg1 = 2 tool round → budget habis (progres ✓) → auto-continue;
    // seg2 = 2 tool round → habis lagi (progres ✓) → auto-continue #2;
    // seg3 = final answer.
    const provider = new FakeProvider([toolStep("a1"), toolStep("a2"), toolStep("b1"), toolStep("b2"), finalStep]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    await withSmallBudget(2, 2, () => loop.runTurn(sessionId, "kerja panjang"));

    // TIDAK ada error budget: turn tamat sendiri lewat final answer.
    const errors = events.filter((e) => e.type === "session.error");
    expect(errors).toHaveLength(0);
    // dua injeksi "lanjut otomatis" terlihat di event stream (bubble user)…
    const contEvents = events.filter((e) => e.type === "user.message" && e.text.includes("[lanjut otomatis]"));
    expect(contEvents).toHaveLength(2);
    // …dan ter-persist di history (role user, jujur untuk provider berikutnya).
    const stored = store.getMessages(sessionId);
    const storedCont = stored.filter((m) => m.role === "user" && m.content.includes("[lanjut otomatis]"));
    expect(storedCont).toHaveLength(2);
    // catatan transisi assistant juga ter-persist (bubble ditutup rapi).
    expect(stored.filter((m) => m.role === "assistant" && m.content.includes("Lanjutan otomatis diaktifkan"))).toHaveLength(2);
    // final answer tetap sampai + persona done (bukan stuck thinking).
    expect(stored[stored.length - 1]!.content).toBe("selesai");
    const states = events.filter((e) => e.type === "persona.state").map((e) => e.state);
    expect(states[states.length - 1]).toBe("done");
    // segmen lanjutan menerima konteks + instruksi lanjut di call provider berikutnya.
    const afterCont = provider.calls[2]!.messages;
    expect(afterCont[afterCont.length - 1]!.content).toContain("[lanjut otomatis]");
    store.close();
  });

  it("kuota auto-continue habis → graceful stop + session.error budget (tetap minta user)", async () => {
    resetRegistryForTests();
    registry.register({
      name: "echo_test",
      description: "test",
      parameters: z.object({ text: z.string() }),
      handler: async (args: { text: string }) => ({ result: { echoed: args.text } }),
    });
    // cont=1: seg1 (2 round) → auto-continue; seg2 (2 round) → kuota habis → stop.
    const provider = new FakeProvider([toolStep("a1"), toolStep("a2"), toolStep("b1"), toolStep("b2")]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    await withSmallBudget(2, 1, () => loop.runTurn(sessionId, "kerja panjang"));

    const err = events.find((e) => e.type === "session.error");
    expect(err).toBeTruthy();
    if (err?.type === "session.error") {
      expect(err.recoverable).toBe(true);
      expect(err.kind).toBe("budget");
    }
    expect(events.filter((e) => e.type === "user.message" && e.text.includes("[lanjut otomatis]"))).toHaveLength(1);
    // pesan akhir menyebut kuota terpakai + instruksi lanjut manual.
    const last = store.getMessages(sessionId).at(-1)!;
    expect(last.role).toBe("assistant");
    expect(last.content).toContain("ketik **lanjutkan**");
    store.close();
  });

  it("budgetAutoCont=0 → perilaku lama: langsung graceful, tanpa injeksi", async () => {
    resetRegistryForTests();
    registry.register({
      name: "echo_test",
      description: "test",
      parameters: z.object({ text: z.string() }),
      handler: async (args: { text: string }) => ({ result: { echoed: args.text } }),
    });
    const provider = new FakeProvider([toolStep("a1"), toolStep("a2")]);
    const { store, events, loop, sessionId } = makeHarness(provider);
    await withSmallBudget(2, 0, () => loop.runTurn(sessionId, "kerja panjang"));

    expect(events.some((e) => e.type === "session.error" && e.kind === "budget")).toBe(true);
    expect(events.some((e) => e.type === "user.message" && e.text.includes("[lanjut otomatis]"))).toBe(false);
    expect(store.getMessages(sessionId).at(-1)!.content).toContain("ketik **lanjutkan**");
    store.close();
  });
});

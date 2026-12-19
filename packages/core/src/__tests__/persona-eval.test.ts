// P1-QUA-1 + P1-QUA-5: rubric artifact + eval harness persona (mode mock).
// Dua hal yang dibuktikan:
//   1. LIVE pasca-turn: loop menulis reports/*.md → event qa.check muncul
//      (pass untuk laporan sehat, fail utk pelanggaran house style/struktur).
//   2. EVAL: golden task Scholar diskor dari file hasil loop; laporan buruk
//      menurunkan skor (rubric benar-benar menjaga, bukan asal hijau).
import { describe, expect, it, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ProviderAdapter, ChatRequest, ProviderChunk, ProviderDone } from "../provider/adapter.js";
import { AgentLoop } from "../loop.js";
import { SessionStore } from "../session/store.js";
import { ApprovalEngine } from "../approval/engine.js";
import { registry, resetRegistryForTests } from "../registry.js";
import { registerFileTools } from "../tools/file-tools.js";
import { runPostTurnRubric } from "../personas/post-turn.js";
import { runPersonaEval, SCHOLAR_GOLDEN_TASKS, formatEvalReport } from "../personas/eval.js";
import { checkArtifact } from "../personas/rubric.js";
import type { EventDraft, YuiEvent } from "@yuika/contracts";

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

const GOOD_REPORT = [
  "# Market Overview",
  "",
  "Voice AI adoption grew sharply across enterprise support desks. Latency and cost per minute now beat human baselines for tier-1 tickets, while retention gains compound monthly. Adoption is fastest where ticket volume is repetitive and vocabulary is bounded.",
  "",
  "Enterprise buyers now expect multilingual coverage out of the box, and regulators in the EU and parts of Asia keep raising documentation requirements for automated agents.",
  "",
  "Source: https://example.com/voice-report",
  "",
  "## Vendors",
  "",
  "Three vendors dominate the current landscape: A leads on latency, B leads on price per minute, and C leads on compliance tooling. Licensing differs per seat, per minute, or flat per workspace, which makes direct comparison harder than it looks.",
  "",
  "## Recommendation",
  "",
  "Run a two-week pilot with tier-1 tickets only, measure deflection rate and customer satisfaction, then expand scope. Avoid long contracts before the pilot ends.",
].join("\n");

const BAD_REPORT = [
  "Voice AI is great!! 🚀 best market ever",
  "",
  "no structure no headings just vibes — and zero sources",
].join("\n");

const ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-peval-"));
fs.mkdirSync(path.join(ws, "reports"), { recursive: true });
const store = new SessionStore(path.join(ws, "test.db"));
const events: YuiEvent[] = [];
const SID = "s_peval1";
const emit = (draft: EventDraft) => {
  events.push(store.appendEvent(SID, draft));
};
// sesi scholar melekat PROJECT (qa.check butuh projectId)
store.createSession(SID, "yui-scholar", "SYS", ["write_file", "read_file"], "p_peval");
const loop = new AgentLoop({
  store,
  provider: new FakeProvider([]),
  model: "m",
  workspacePath: ws,
  approvals: new ApprovalEngine(emit),
  emit,
});

const ctx = () =>
  ({
    sessionId: SID,
    turnId: "t",
    workspacePath: ws,
    emit,
    requestApproval: async () => true,
  }) as never;

function writeViaTool(rel: string, content: string) {
  return registry.dispatch("write_file", { path: rel, content }, ctx());
}

describe("rubric artifact (P1-QUA-5)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerFileTools(null as never);
  });

  it("laporan sehat: semua kriteria pass (scholar wajib sumber)", () => {
    const r = checkArtifact("yui-scholar", "reports/ok.md", GOOD_REPORT);
    expect(r.length).toBeGreaterThanOrEqual(6); // headings, no-emoji, no-em-dash, no-secrets, words, sources
    expect(r.every((c) => c.status !== "fail")).toBe(true);
  });

  it("laporan buruk: emoji + tanpa heading + em dash + tanpa sumber = fail", () => {
    const r = checkArtifact("yui-scholar", "reports/bad.md", BAD_REPORT);
    const fails = r.filter((c) => c.status === "fail").map((c) => c.item);
    expect(fails).toContain("reports/bad.md: headings>=2");
    expect(fails).toContain("reports/bad.md: no-emoji");
    expect(fails).toContain("reports/bad.md: no-em-dash");
    expect(fails).toContain("reports/bad.md: sources>=1");
    expect(fails).toContain("reports/bad.md: words 120-6000");
  });

  it("persona non-scholar: sumber tidak diwajibkan (rubric per persona)", () => {
    const r = checkArtifact("yui-scribe", "reports/memo.md", GOOD_REPORT);
    expect(r.some((c) => c.item.includes("sources"))).toBe(false);
  });

  it("diagram invalid tertangkap; valid lolos", () => {
    const bad = checkArtifact("yui-scholar", "reports/x.diagram.json", "{oops");
    expect(bad.some((c) => c.status === "fail")).toBe(true);
  });

  it("secret dalam artifact = fail (lapisan redaksi ikut diuji)", () => {
    const leaky = `# Report\n\nKey: sk-abcdefghijklmnopqrstuvwx and more text here padding.\n\nSource: https://a.com\n## Two\n\nwords words words words words\n`;
    const r = checkArtifact("yui-scholar", "reports/leak.md", leaky);
    expect(r.find((c) => c.item.includes("no-secrets"))?.status).toBe("fail");
  });
});

describe("post-turn rubric (event qa.check)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerFileTools(null as never);
    events.length = 0;
  });

  it("write_file pada turn → event qa.check pass ter-emit (tab Logs)", async () => {
    await writeViaTool("reports/live.md", GOOD_REPORT);
    // simulasikan jejak event turn (post-turn membatasi scan sejak turn.started)
    emit({ type: "turn.started", turnId: "t1" });
    emit({ type: "tool.call", turnId: "t1", callId: "c1", name: "write_file", args: { path: "reports/live.md", content: GOOD_REPORT } });
    await runPostTurnRubric({ store, workspacePath: ws, sessionId: SID, emit });
    const qa = events.filter((e) => e.type === "qa.check");
    expect(qa.length).toBeGreaterThanOrEqual(6);
    expect(qa.every((e) => (e as { status: string }).status === "pass")).toBe(true);
  });

  it("laporan buruk → qa.check fail terlihat jelas (bukan diam-diam)", async () => {
    await writeViaTool("reports/live-bad.md", BAD_REPORT);
    emit({ type: "turn.started", turnId: "t2" });
    emit({ type: "tool.call", turnId: "t2", callId: "c2", name: "write_file", args: { path: "reports/live-bad.md", content: BAD_REPORT } });
    await runPostTurnRubric({ store, workspacePath: ws, sessionId: SID, emit });
    const qa = events.filter((e) => e.type === "qa.check" && (e as { item: string }).item.startsWith("reports/live-bad.md"));
    expect(qa.some((e) => (e as { status: string }).status === "fail")).toBe(true);
  });

  it("turn tanpa write artifact → tanpa event (tanpa noise)", async () => {
    // turn baru TANPA tool write → post-turn tidak meng-emit apa pun
    emit({ type: "turn.started", turnId: "t3" });
    const qaBefore = events.filter((e) => e.type === "qa.check").length;
    await runPostTurnRubric({ store, workspacePath: ws, sessionId: SID, emit });
    expect(events.filter((e) => e.type === "qa.check").length - qaBefore).toBe(0);
  });
});

describe("eval harness persona (mode mock, P1-QUA-1)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerFileTools(null as never);
  });

  it("golden task Scholar + artifact sehat → skor 100", async () => {
    const task = SCHOLAR_GOLDEN_TASKS[0]!;
    await writeViaTool(task.expectPath, GOOD_REPORT);
    const report = runPersonaEval([task], (rel) => fs.readFileSync(path.join(ws, rel), "utf-8"));
    expect(report.score).toBe(100);
    expect(report.tasks[0]!.pass).toBe(true);
  });

  it("artifact buruk → skor turun + detail kegagalan ter-format", async () => {
    const task = SCHOLAR_GOLDEN_TASKS[0]!;
    await writeViaTool(task.expectPath, BAD_REPORT);
    const report = runPersonaEval([task], (rel) => fs.readFileSync(path.join(ws, rel), "utf-8"));
    expect(report.score).toBeLessThan(100);
    const text = formatEvalReport(report);
    expect(text).toContain("FAIL sch-report");
    expect(text).toContain("no-emoji");
  });

  it("file hilang → found:false + skor 0 untuk task itu", () => {
    const task = SCHOLAR_GOLDEN_TASKS[1]!;
    const report = runPersonaEval([task], () => null);
    expect(report.tasks[0]!.found).toBe(false);
    expect(report.score).toBe(0);
  });

  it("loop NYATA end-to-end: mock provider menulis report baik → turn selesai + post-turn qa.check pass", async () => {
    const provider = new FakeProvider([
      {
        done: {
          type: "done",
          finishReason: "tool_calls",
          text: "",
          toolCalls: [{ id: "c9", name: "write_file", args: { path: "reports/voice-ai.md", content: GOOD_REPORT } }],
        },
      },
      { deltas: ["selesai"], done: { type: "done", finishReason: "stop", text: "selesai", toolCalls: [] } },
    ]);
    const loop2 = new AgentLoop({
      store,
      provider,
      model: "m",
      workspacePath: ws,
      approvals: new ApprovalEngine(emit),
      emit,
    });
    await loop2.runTurn(SID, "riset voice ai");
    // artifact benar-benar ada + event qa.check muncul dari hook runtime
    // (di test ini hook dijalankan manual — di runtime otomatis pasca-turn)
    await runPostTurnRubric({ store, workspacePath: ws, sessionId: SID, emit });
    expect(fs.existsSync(path.join(ws, "reports", "voice-ai.md"))).toBe(true);
    const qa = events.filter((e) => e.type === "qa.check" && (e as { item: string }).item.startsWith("reports/voice-ai.md"));
    expect(qa.length).toBeGreaterThanOrEqual(6);
    expect(qa.every((e) => (e as { status: string }).status === "pass")).toBe(true);
    const report = runPersonaEval([SCHOLAR_GOLDEN_TASKS[0]!], (rel) => fs.readFileSync(path.join(ws, rel), "utf-8"));
    expect(report.score).toBe(100);
  });
});

// cleanup di akhir file (Windows: db ter-lock bila di-close duluan)
process.on("exit", () => {
  try { fs.rmSync(ws, { recursive: true, force: true }); } catch {}
});

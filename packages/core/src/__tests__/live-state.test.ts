// D226: livePersonaState — peta state persona live di runtime, diperbarui
// dari EventBus (semua emitter publish persona.state ke bus). Kontrak:
// transisi terakhir per sesi; sesi tak dikenal = null. Dipakai route
// /events untuk marker sintetis saat UI hydrate dari jendela ekor.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createYuiRuntime } from "../runtime.js";
import { EventBus } from "../bus.js";
import { resetRegistryForTests } from "../registry.js";

let dir: string;
let oldCwd: string;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-livestate-"));
  oldCwd = process.cwd();
});

afterAll(() => {
  process.chdir(oldCwd);
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* sqlite lock di Windows: biarkan OS bersihkan */
  }
});

function makeRuntime() {
  return createYuiRuntime({
    provider: { baseUrl: "", apiKey: "", model: "" },
    paths: { workspacePath: dir, dbPath: path.join(dir, "t.db"), mcpConfigPath: null },
  });
}

describe("D226 livePersonaState", () => {
  it("null untuk sesi tanpa transisi; transisi terakhir menang", async () => {
    const rt = makeRuntime();
    try {
      const s = rt.createSession("yui-angelo", null);
      expect(rt.livePersonaState(s.sessionId)).toBeNull();
      // publish manual ke bus (jalur yang sama dengan emit loop).
      EventBus.publish(s.sessionId, {
        id: 1,
        ts: Date.now(),
        sessionId: s.sessionId,
        type: "persona.state",
        personaId: "yui-angelo",
        state: "thinking",
      });
      expect(rt.livePersonaState(s.sessionId)).toEqual({ personaId: "yui-angelo", state: "thinking" });
      EventBus.publish(s.sessionId, {
        id: 2,
        ts: Date.now(),
        sessionId: s.sessionId,
        type: "persona.state",
        personaId: "yui-angelo",
        state: "working",
      });
      expect(rt.livePersonaState(s.sessionId)).toEqual({ personaId: "yui-angelo", state: "working" });
      // sesi lain tidak terpengaruh.
      expect(rt.livePersonaState("s_unknown")).toBeNull();
    } finally {
      await rt.dispose?.();
      resetRegistryForTests();
    }
  });
});

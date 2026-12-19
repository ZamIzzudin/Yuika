// D143: unit test sesi scrcpy (port protokol dari tapflow) terhadap
// fake adb + fake scrcpy server (fixtures/fake-adb.mjs).
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ScrcpySession } from "../emulator/scrcpy.js";
import { parseTapflowEnvelope } from "../emulator/envelope.js";

const FIXTURE = path.resolve(__dirname, "fixtures/fake-adb.mjs");
const SERIAL = "emulator-5554";

let logFile = "";
let sessions: ScrcpySession[] = [];

function readLog(): string {
  try {
    return fs.readFileSync(logFile, "utf8");
  } catch {
    return "";
  }
}

beforeAll(() => {
  logFile = path.join(os.tmpdir(), `fake-adb-scrcpy-${Date.now()}.log`);
  process.env.YUI_EMULATOR_ADB = FIXTURE;
  process.env.FAKE_ADB_LOG = logFile;
  process.env.FAKE_ADB_SERIAL = SERIAL;
  // P1-QUA-3: bind wait singkat (default 1.5 dtk menjaga cold start nyata)
  process.env.YUI_SCRCPY_BIND_WAIT_MS = "50";
});

afterEach(() => {
  for (const s of sessions) s.stop(SERIAL);
  sessions = [];
});

afterAll(() => {
  delete process.env.YUI_EMULATOR_ADB;
  delete process.env.FAKE_ADB_LOG;
  delete process.env.YUI_SCRCPY_BIND_WAIT_MS;
  try {
    fs.rmSync(logFile, { force: true });
  } catch {
    /* noop */
  }
});

describe("ScrcpySession (protokol scrcpy 3.3 via fake adb)", () => {
  it("start: push jar → forward → 2 socket berurutan → meta header 76 byte terbaca", async () => {
    const s = new ScrcpySession();
    sessions.push(s);
    const info = await s.start(SERIAL);
    expect(info.deviceName).toBe("Fake Pixel 8");
    expect(info.width).toBe(320);
    expect(info.height).toBe(480);
    // P1-QUA-3: log di-flush proses fixture — poll (bukan baca sekali) agar
    // tahan beban paralel penuh.
    await expect.poll(() => readLog(), { timeout: 15_000 }).toContain("adb -s emulator-5554 push");
    await expect.poll(() => readLog(), { timeout: 15_000 }).toContain("fake-scrcpy listening tcp:");
  }, 20_000);

  it("video: frame pertama = keyframe (CONFIG SPS/PPS merge ke IDR), P-frame menyusul", async () => {
    const s = new ScrcpySession();
    sessions.push(s);
    await s.start(SERIAL);
    const frames: { payload: Buffer; keyframe: boolean }[] = [];
    s.onVideo((f) => frames.push({ payload: Buffer.from(f.payload), keyframe: f.keyframe }));
    // P1-QUA-3: poll alih-alih sleep 1.5 dtk — fake server mengirim IDR
    // langsung + P-frame tiap 400ms; poll menunggu yang DIBUTUHKAN saja.
    await expect.poll(() => frames.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
    expect(frames.length).toBeGreaterThanOrEqual(2);
    const first = frames[0]!;
    // access unit pertama: SPS (0x67) + PPS (0x68) + IDR (0x65) — CONFIG
    // ditahan agent dan digabung ke keyframe berikutnya.
    expect(first.keyframe).toBe(true);
    expect(first.payload[0]).toBe(0x67);
    expect(first.payload[25]).toBe(0x68);
    expect(first.payload[30]).toBe(0x65);
    const p = frames[1]!;
    expect(p.keyframe).toBe(false);
  }, 20_000);

  it("control: touchDown menulis INJECT_TOUCH_EVENT 32 byte (x/y absolut + screen W/H)", async () => {
    const s = new ScrcpySession();
    sessions.push(s);
    await s.start(SERIAL);
    s.touchDown(7, 123, 456);
    await expect
      .poll(() => readLog().split("\n").filter((l) => l.startsWith("scrcpy-control")).pop(), { timeout: 15_000 })
      .toBeTruthy();
    const line = readLog().split("\n").filter((l) => l.startsWith("scrcpy-control")).pop();
    const hex = line!.split(" ")[1]!;
    const buf = Buffer.from(hex, "hex");
    expect(buf.length).toBe(32);
    expect(buf[0]).toBe(2); // TYPE_INJECT_TOUCH_EVENT
    expect(buf[1]).toBe(0); // ACTION_DOWN
    expect(buf.readBigInt64BE(2)).toBe(7n); // pointerId
    expect(buf.readInt32BE(10)).toBe(123); // x
    expect(buf.readInt32BE(14)).toBe(456); // y
    expect(buf.readUInt16BE(18)).toBe(320); // screen width
    expect(buf.readUInt16BE(20)).toBe(480); // screen height
    expect(buf.readUInt16BE(22)).toBe(0xffff); // pressure down
  }, 20_000);

  it("control: keyEvent menulis INJECT_KEYCODE 14 byte + resetVideo 1 byte", async () => {
    const s = new ScrcpySession();
    sessions.push(s);
    await s.start(SERIAL);
    const lineCountBefore = readLog().split("\n").length;
    s.keyEvent(66);
    s.resetVideo();
    await expect
      .poll(
        () => readLog().split("\n").slice(lineCountBefore).filter((l) => l.startsWith("scrcpy-control")).length,
        { timeout: 15_000 },
      )
      .toBeGreaterThanOrEqual(2);
    const lines = readLog()
      .split("\n")
      .slice(lineCountBefore)
      .filter((l) => l.startsWith("scrcpy-control"));
    const keyBuf = Buffer.from(lines[0]!.split(" ")[1]!, "hex");
    expect(keyBuf.length).toBe(14);
    expect(keyBuf[0]).toBe(0); // TYPE_INJECT_KEYCODE
    expect(keyBuf[1]).toBe(0); // ACTION_DOWN
    expect(keyBuf.readInt32BE(2)).toBe(66);
    const resetBuf = Buffer.from(lines[1]!.split(" ")[1]!, "hex");
    expect(resetBuf.length).toBe(1);
    expect(resetBuf[0]).toBe(17); // TYPE_RESET_VIDEO
  }, 20_000);

  it("envelope: frame scrcpy dibungkus TFFE codec H264 + flag keyframe terparse balik", async () => {
    const s = new ScrcpySession();
    sessions.push(s);
    await s.start(SERIAL);
    const frames: { payload: Buffer; keyframe: boolean }[] = [];
    s.onVideo((f) => frames.push({ payload: Buffer.from(f.payload), keyframe: f.keyframe }));
    await expect.poll(() => frames.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
    const first = frames[0]!;
    // bungkus seperti manager lakukan, parse seperti decoder web
    const { buildEnvelope } = await import("../emulator/envelope.js");
    const env = buildEnvelope(1, first.keyframe, first.payload);
    const parsed = parseTapflowEnvelope(env.buffer.slice(env.byteOffset, env.byteOffset + env.byteLength) as ArrayBuffer);
    expect(parsed).not.toBeNull();
    expect(parsed!.codec).toBe(1);
    expect(parsed!.keyframe).toBe(true);
    expect(parsed!.body.byteLength).toBe(first.payload.length);
  }, 20_000);
});

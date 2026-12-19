// D143: unit test EmulatorManager + tools emulator_* terhadap fake adb
// (JPEG fallback path: YUI_EMULATOR_NO_SCRCPY=1 — tanpa server scrcpy,
// stream = screencap polling; input tap = adb input tap).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ToolResult } from "../registry.js";
import { getEmulator, pngSize, jpegSize, imageSize } from "../emulator/manager.js";
import { registerEmulatorTools } from "../tools/emulator-tools.js";
import { resetRegistryForTests, registry, type ToolContext } from "../registry.js";
import { parseTapflowEnvelope } from "../emulator/envelope.js";

const FIXTURE = path.resolve(__dirname, "fixtures/fake-adb.mjs");
const SERIAL = "emulator-5554";

let logFile = "";

function readLog(): string {
  try {
    return fs.readFileSync(logFile, "utf8");
  } catch {
    return "";
  }
}

const mkCtx = (over: Record<string, unknown> = {}): ToolContext =>
  ({
    personaId: "yui-sherlock",
    projectId: "proj-1",
    workspacePath: fs.mkdtempSync(path.join(os.tmpdir(), "emu-ws-")),
    requestApproval: async () => false,
    emit: () => {},
    ...over,
  }) as unknown as ToolContext;

async function callTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  return await registry.dispatch(name, args, mkCtx());
}

beforeAll(() => {
  logFile = path.join(os.tmpdir(), `fake-adb-mgr-${Date.now()}.log`);
  process.env.YUI_EMULATOR_ADB = FIXTURE;
  process.env.YUI_EMULATOR_EMULATOR = path.resolve(__dirname, "fixtures/fake-emulator.mjs");
  process.env.FAKE_ADB_LOG = logFile;
  process.env.FAKE_ADB_SERIAL = SERIAL;
  process.env.YUI_EMULATOR_NO_SCRCPY = "1"; // paksa jalur JPEG
  process.env.YUI_EMULATOR_FPS = "20";
  // P1-QUA-3: periode loop dipercepat deterministik (prod membaca env saat
  // call; default 200/1200 menjaga perangkat nyata).
  process.env.YUI_EMULATOR_JPEG_MIN_MS = "10";
  process.env.YUI_EMU_STREAM_RETRY_MS = "30";
  resetRegistryForTests();
  registerEmulatorTools();
});

afterAll(() => {
  delete process.env.YUI_EMULATOR_ADB;
  delete process.env.YUI_EMULATOR_EMULATOR;
  delete process.env.FAKE_ADB_LOG;
  delete process.env.YUI_EMULATOR_NO_SCRCPY;
  delete process.env.YUI_EMULATOR_JPEG_MIN_MS;
  delete process.env.YUI_EMU_STREAM_RETRY_MS;
  try {
    fs.rmSync(logFile, { force: true });
  } catch {
    /* noop */
  }
});

describe("EmulatorManager (JPEG fallback, fake adb)", () => {
  it("devices: fake adb melist emulator-5554 (model → nama)", async () => {
    const devices = await getEmulator().devices();
    expect(devices.length).toBeGreaterThanOrEqual(1);
    const d = devices.find((x) => x.id === SERIAL);
    expect(d).toBeTruthy();
    expect(d!.name).toBe("Fake Pixel 8");
    expect(d!.state).toBe("device");
    expect(d!.platform).toBe("android");
  });

  it("subscribe: ready codec jpeg → frame envelope TFFE codec 0 berisi PNG screencap", async () => {
    const emu = getEmulator();
    await emu.devices();
    const frames: Buffer[] = [];
    const sub = {
      mode: "use" as const,
      onFrame: (buf: Buffer) => frames.push(buf),
      onJson: () => {},
      ready: () => true,
    };
    const info = await emu.subscribe(SERIAL, "use", sub);
    expect(info.codec).toBe("jpeg");
    // P1-QUA-3: poll alih-alih sleep 3 dtk — poll menunggu frame pertama
    // saja (base 10ms + spawn fake adb ~50ms).
    await expect.poll(() => frames.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
    emu.unsubscribe(SERIAL, sub);
    expect(frames.length).toBeGreaterThanOrEqual(1);
    const parsed = parseTapflowEnvelope(
      frames[0]!.buffer.slice(frames[0]!.byteOffset, frames[0]!.byteOffset + frames[0]!.byteLength) as ArrayBuffer,
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.codec).toBe(0); // label jalur polling tetap "jpeg"
    // D165: payload nyata = PNG (adb screencap -p); browser decode via sniff.
    expect(parsed!.body[0]).toBe(0x89);
    expect(parsed!.body[1]).toBe(0x50);
  }, 45_000); // P1-QUA-3: poll 15s di dalam — batas atas saja

  it("D166: polling JPEG anti-overlap + backoff layar diam (hitung screencap di log)", async () => {
    // Bukti dari laporan VPS: dua `screencap -p` jalan BERSAMAAN karena
    // setInterval tidak menunggu capture. Loop baru menjadwalkan poll
    // SETELAH capture selesai — frame identik (fixture selalu PNG sama)
    // juga memicu backoff.
    //
    // P1-QUA-3: jendela fixed (lama: hitung poll dalam 2.5s) diganti satu
    // invariant KECEPATAN-MESIN-INDEPENDEN — poll `jpegBackoff > 1` SELAGI
    // loop masih hidup. Backoff naik hanya setelah >= 2 capture SELESAI
    // dengan frame identik — sekaligus membuktikan (a) loop hidup,
    // (b) tidak tumpang-tindih (poll berikut dijadwalkan SETELAH capture
    // selesai; regresi setInterval lama: capture paralel), (c) backoff aktif.
    // (Bound hitungan lama punya margin tipis 12 vs ~12.5 dan gagal di
    // mesin lambat — bukan proteksi regresi yang sehat.)
    const sub = {
      mode: "use" as const,
      onFrame: () => {},
      onJson: () => {},
      ready: () => true,
    };
    await getEmulator().subscribe(SERIAL, "use", sub as never);
    // Poll selama loop masih HIDUP: backoff > 1 membuktikan tiga hal sekaligus —
    // (a) loop hidup (poll terjadi), (b) >= 2 capture selesai dengan frame
    // identik (perbandingan baru jalan setelah completion, bukan invokasi),
    // (c) backoff aktif. Kalau satu capture gagal (spawn error di bawah
    // beban), loop tetap mencoba lagi — poll tidak mati seperti cek pasca-unsubscribe.
    const backoff = (): number =>
      (getEmulator() as unknown as { states: Map<string, { jpegBackoff: number }> }).states.get(SERIAL)?.jpegBackoff ?? 1;
    try {
      await expect.poll(backoff, { timeout: 20_000 }).toBeGreaterThan(1);
    } finally {
      getEmulator().unsubscribe(SERIAL, sub as never);
    }
  }, 45_000); // P1-QUA-3: dua poll 15s di dalam — batas atas saja

  it("input: touchstart+end → adb input tap; holder berubah jadi pengirim", async () => {
    const emu = getEmulator();
    await emu.devices();
    const before = readLog().length;
    emu.input({ type: "input", deviceId: SERIAL, action: "touchstart", x: 10, y: 20 }, "user");
    emu.input({ type: "input", deviceId: SERIAL, action: "touchend", x: 10, y: 20 }, "user");
    await expect
      .poll(() => readLog().slice(before), { timeout: 15_000 })
      .toContain(`adb -s ${SERIAL} shell input tap 10 20`);
    expect(emu.holderOf(SERIAL)).toBe("user");
    emu.input({ type: "input", deviceId: SERIAL, action: "type", text: "hi" }, "yui-sherlock");
    await expect
      .poll(() => readLog().slice(before), { timeout: 15_000 })
      .toContain(`adb -s ${SERIAL} shell input text hi`);
    expect(emu.holderOf(SERIAL)).toBe("yui-sherlock");
  });

  it("input: key + button → keyevent (66 enter, 3 home, 4 back)", async () => {
    const emu = getEmulator();
    await emu.devices();
    const before = readLog().length;
    emu.input({ type: "input", deviceId: SERIAL, action: "key", code: "enter" }, "user");
    await expect
      .poll(() => readLog().slice(before), { timeout: 15_000 })
      .toContain(`adb -s ${SERIAL} shell input keyevent 66`);
    emu.input({ type: "input", deviceId: SERIAL, action: "button", name: "home" }, "user");
    await expect
      .poll(() => readLog().slice(before), { timeout: 15_000 })
      .toContain(`adb -s ${SERIAL} shell input keyevent 3`);
  });

  it("screenshot: PNG buffer dari exec-out screencap (fidelity adb asli)", async () => {
    const png = await getEmulator().screenshot(SERIAL);
    expect(png[0]).toBe(0x89);
    expect(png[1]).toBe(0x50); // 'P'
  });

  it("D165: imageSize — PNG IHDR O(1) + JPEG SOF; jpegSize menolak PNG (akar bug VPS)", async () => {
    const png = await getEmulator().screenshot(SERIAL);
    expect(pngSize(png)).toEqual({ width: 8, height: 14 });
    expect(imageSize(png)).toEqual({ width: 8, height: 14 });
    // regresi inti: parser lama JPEG-only tidak pernah membaca PNG →
    // "ready" tidak terkirim → dims null client (stretch + input mati).
    expect(jpegSize(png)).toBeNull();
  });

  it("D165: stream JPEG fallback mengirim ready dengan dims PNG nyata", async () => {
    const seen: Array<Record<string, unknown>> = [];
    const sub = {
      mode: "use" as const,
      onFrame: () => {},
      onJson: (m: Record<string, unknown>) => seen.push(m),
      ready: () => true,
    };
    await getEmulator().subscribe(SERIAL, "use", sub as never);
    await expect
      .poll(() => seen.find((m) => m.type === "ready"), { timeout: 15_000 })
      .toBeTruthy();
    const ready = seen.find((m) => m.type === "ready") as { width: number; height: number; codec: string };
    expect(ready.width).toBe(8);
    expect(ready.height).toBe(14);
    expect(ready.codec).toBe("jpeg");
    getEmulator().unsubscribe(SERIAL, sub as never);
  });

  it("uiTree: parse XML uiautomator → elemen ber-atribut", async () => {
    const els = await getEmulator().uiTree(SERIAL);
    expect(els.length).toBe(2);
    expect(els[0]!.text).toBe("Sign in");
    expect(els[0]!.clickable).toBe(true);
    expect(els[1]!.contentDesc).toBe("Password field");
  });
});

describe("tools emulator_* (registry, fake adb)", () => {
  it("emulator_list_devices: device + avds (listAvds kosong oke)", async () => {
    const r = (await callTool("emulator_list_devices", {})) as {
      result: { devices: { id: string; state: string }[]; avds: unknown[] };
    };
    expect(r.result.devices.some((d) => d.id === SERIAL && d.state === "device")).toBe(true);
  });

  it("emulator_tap: koordinat px → input tap tercatat; holder = persona", async () => {
    const before = readLog().length;
    const r = (await callTool("emulator_tap", { deviceId: SERIAL, x: 100, y: 200 })) as {
      result: { tapped: number[] };
    };
    expect(r.result.tapped).toEqual([100, 200]);
    await expect
      .poll(() => readLog().slice(before), { timeout: 15_000 })
      .toContain(`adb -s ${SERIAL} shell input tap 100 200`);
    expect(getEmulator().holderOf(SERIAL)).toBe("yui-sherlock");
  });

  it("emulator_type_text + emulator_press_key: teks dan keyevent terkirim", async () => {
    const before = readLog().length;
    await callTool("emulator_type_text", { deviceId: SERIAL, text: "hello" });
    await callTool("emulator_press_key", { deviceId: SERIAL, key: "back" });
    await expect
      .poll(() => readLog().slice(before), { timeout: 15_000 })
      .toContain(`adb -s ${SERIAL} shell input text hello`);
    await expect
      .poll(() => readLog().slice(before), { timeout: 15_000 })
      .toContain(`adb -s ${SERIAL} shell input keyevent 4`);
  });

  it("emulator_install_app + emulator_launch_app: fake adb sukses", async () => {
    const r1 = (await callTool("emulator_install_app", { deviceId: SERIAL, apkPath: "app/build/app.apk" })) as {
      result: { installed: string; output: string };
    };
    expect(r1.result.output).toContain("Success");
    expect(readLog()).toContain(`adb -s ${SERIAL} install -r -t app/build/app.apk`);
    const r2 = (await callTool("emulator_launch_app", { deviceId: SERIAL, packageName: "com.example.app" })) as {
      result: { launched: string };
    };
    expect(r2.result.launched).toBe("com.example.app");
    expect(readLog()).toContain(`adb -s ${SERIAL} shell monkey -p com.example.app`);
  });

  it("emulator_screenshot: file PNG (.png) ditulis di bawah reports/ workspace (D165)", async () => {
    const r = (await callTool("emulator_screenshot", { deviceId: SERIAL })) as {
      result: { saved: string; bytes: number; note: string };
    };
    expect(r.result.saved).toMatch(/^reports[\\/]emu-.*\.png$/);
    expect(r.result.bytes).toBeGreaterThan(60);
    expect(r.result.note).toContain("PNG");
  });

  it("emulator_ui_tree: elemen + total", async () => {
    const r = (await callTool("emulator_ui_tree", { deviceId: SERIAL })) as {
      result: { elements: { text: string }[]; total: number };
    };
    expect(r.result.total).toBe(2);
    expect(r.result.elements[0]!.text).toBe("Sign in");
  });

  it("D163: tool pengemudi device memancarkan emulator.state streaming (bubble Open Emulator)", async () => {
    const events: Array<Record<string, unknown>> = [];
    const ctx = mkCtx({ emit: (e: unknown) => events.push(e as Record<string, unknown>) });
    await registry.dispatch("emulator_screenshot", { deviceId: SERIAL }, ctx);
    const ev = events.find((e) => e.type === "emulator.state") as
      | { status: string; deviceId: string; holder: string; personaId: string }
      | undefined;
    expect(ev).toBeTruthy();
    expect(ev!.status).toBe("streaming");
    expect(ev!.deviceId).toBe(SERIAL);
    expect(ev!.holder).toBe("yui-sherlock");
    expect(ev!.personaId).toBe("yui-sherlock");
  });

  it("emulator_boot AVD tak dikenal → error jelas (bukan crash)", async () => {
    const r = (await callTool("emulator_boot", { avd: "Nope_AVD" })) as {
      isError?: boolean;
      result: { error: string };
    };
    expect(r.isError).toBe(true);
    expect(r.result.error).toMatch(/not found/i);
  });
});
describe("startStream scrcpy retry (D167)", () => {
  type DeviceStateLike = { id: string; streamKind: string | null; subs: Set<unknown> };
  const mgr = getEmulator() as unknown as {
    subscribe: (id: string, m: "use", sub: unknown) => Promise<{ codec: string }>;
    unsubscribe: (id: string, sub: unknown) => void;
    devices: () => Promise<unknown[]>;
    startScrcpy: (st: DeviceStateLike) => Promise<{ width: number; height: number }>;
    startJpeg: (st: DeviceStateLike) => { width: number; height: number };
  };

  const patch = (name: "startScrcpy" | "startJpeg", fn: unknown): void => {
    (mgr as unknown as Record<string, unknown>)[name] = fn;
  };

  it("gagal sekali -> retry -> h264 pulih, bukan JPEG permanen", async () => {
    const savedScrcpy = mgr.startScrcpy;
    const savedJpeg = mgr.startJpeg;
    const savedEnv = process.env.YUI_EMULATOR_NO_SCRCPY;
    delete process.env.YUI_EMULATOR_NO_SCRCPY;
    let calls = 0;
    let jpegUsed = false;
    try {
      patch("startScrcpy", async (st: DeviceStateLike) => {
        calls += 1;
        if (calls === 1) throw new Error("transient push failure");
        st.streamKind = "h264";
        return { width: 7, height: 9 };
      });
      patch("startJpeg", (st: DeviceStateLike) => {
        jpegUsed = true;
        st.streamKind = "jpeg";
        return { width: 0, height: 0 };
      });
      await mgr.devices();
      const sub = { mode: "use" as const, onFrame: () => {}, onJson: () => {}, ready: () => true };
      const info = await mgr.subscribe(SERIAL, "use", sub);
      expect(calls).toBe(2); // retry terjadi
      expect(info.codec).toBe("h264");
      expect(jpegUsed).toBe(false);
      mgr.unsubscribe(SERIAL, sub);
    } finally {
      patch("startScrcpy", savedScrcpy);
      patch("startJpeg", savedJpeg);
      if (savedEnv === undefined) delete process.env.YUI_EMULATOR_NO_SCRCPY;
      else process.env.YUI_EMULATOR_NO_SCRCPY = savedEnv;
    }
  });

  it("gagal dua kali -> JPEG fallback (seperti dulu, tanpa loop gantung)", async () => {
    const savedScrcpy = mgr.startScrcpy;
    const savedJpeg = mgr.startJpeg;
    const savedEnv = process.env.YUI_EMULATOR_NO_SCRCPY;
    delete process.env.YUI_EMULATOR_NO_SCRCPY;
    let calls = 0;
    try {
      patch("startScrcpy", async () => {
        calls += 1;
        throw new Error("worse than failure");
      });
      patch("startJpeg", (st: DeviceStateLike) => {
        st.streamKind = "jpeg";
        return { width: 1, height: 1 };
      });
      await mgr.devices();
      const sub = { mode: "use" as const, onFrame: () => {}, onJson: () => {}, ready: () => true };
      const info = await mgr.subscribe(SERIAL, "use", sub);
      expect(calls).toBe(2);
      expect(info.codec).toBe("jpeg");
      mgr.unsubscribe(SERIAL, sub);
    } finally {
      patch("startScrcpy", savedScrcpy);
      patch("startJpeg", savedJpeg);
      if (savedEnv === undefined) delete process.env.YUI_EMULATOR_NO_SCRCPY;
      else process.env.YUI_EMULATOR_NO_SCRCPY = savedEnv;
    }
  });
});

describe("startStream serialize (D169: dua subscriber = satu sesi)", () => {
  type DeviceStateLike = { id: string; streamKind: string | null; subs: Set<unknown> };
  const mgr = getEmulator() as unknown as {
    subscribe: (id: string, m: "use", sub: unknown) => Promise<{ codec: string }>;
    unsubscribe: (id: string, sub: unknown) => void;
    devices: () => Promise<unknown[]>;
    startScrcpy: (st: DeviceStateLike) => Promise<{ width: number; height: number }>;
    startJpeg: (st: DeviceStateLike) => { width: number; height: number };
  };
  const patch = (name: "startScrcpy" | "startJpeg", fn: unknown): void => {
    (mgr as unknown as Record<string, unknown>)[name] = fn;
  };

  it("dua subscribe hampir bersamaan -> SATU startScrcpy (race guard)", async () => {
    const savedScrcpy = mgr.startScrcpy;
    const savedJpeg = mgr.startJpeg;
    const savedEnv = process.env.YUI_EMULATOR_NO_SCRCPY;
    delete process.env.YUI_EMULATOR_NO_SCRCPY;
    let calls = 0;
    try {
      // startScrcpy lambat (60ms) — menirukan connect asli ~5 dtk: subscriber
      // kedua tiba saat start masih in-flight.
      patch("startScrcpy", async (st: DeviceStateLike) => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 60));
        st.streamKind = "h264";
        return { width: 7, height: 9 };
      });
      patch("startJpeg", (st: DeviceStateLike) => {
        st.streamKind = "jpeg";
        return { width: 1, height: 1 };
      });
      await mgr.devices();
      const sub1 = { mode: "use" as const, onFrame: () => {}, onJson: () => {}, ready: () => true };
      const sub2 = { mode: "use" as const, onFrame: () => {}, onJson: () => {}, ready: () => true };
      const [r1, r2] = await Promise.all([mgr.subscribe(SERIAL, "use", sub1), mgr.subscribe(SERIAL, "use", sub2)]);
      expect(calls).toBe(1); // sebelum D169: 2 (dua server scrcpy paralel di device yang sama)
      expect(r1.codec).toBe("h264");
      expect(r2.codec).toBe("h264");
      mgr.unsubscribe(SERIAL, sub1);
      mgr.unsubscribe(SERIAL, sub2);
    } finally {
      patch("startScrcpy", savedScrcpy);
      patch("startJpeg", savedJpeg);
      if (savedEnv === undefined) delete process.env.YUI_EMULATOR_NO_SCRCPY;
      else process.env.YUI_EMULATOR_NO_SCRCPY = savedEnv;
    }
  });
});

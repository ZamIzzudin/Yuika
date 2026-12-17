// D144: unit test one-click setup emulator — mesin step job (deps stub,
// tanpa download sungguhan) + status lingkungan lewat env fake.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const FAKE_ADB = path.resolve(__dirname, "fixtures/fake-adb.mjs");
const FAKE_EMU = path.resolve(__dirname, "fixtures/fake-emulator.mjs");

// Reset modul state antar test (job + cache status).
async function fresh() {
  vi.resetModules();
  return await import("../emulator/setup.js");
}

describe("emulator setup (D144)", () => {
  beforeEach(() => {
    process.env.YUI_EMULATOR_ADB = FAKE_ADB;
    process.env.YUI_EMULATOR_EMULATOR = FAKE_EMU;
    delete process.env.ANDROID_HOME;
    delete process.env.ANDROID_SDK_ROOT;
  });

  afterEach(() => {
    delete process.env.YUI_EMULATOR_ADB;
    delete process.env.YUI_EMULATOR_EMULATOR;
  });

  it("status: adb fake + AVD fake → ready; sdkInstalled false", async () => {
    const m = await fresh();
    const st = await m.emulatorEnvStatus();
    expect(st.adb).toBe(true);
    expect(st.avds).toEqual(["fake-pixel"]);
    expect(st.ready).toBe(true);
    // mesin dev yang sudah pernah setup akan true — assert konsisten dengan fs
    expect(st.sdkInstalled).toBe(fs.existsSync(path.join(os.homedir(), ".yuika", "android-sdk", "cmdline-tools")));
    expect(st.sdkRoot).toBe(path.join(os.homedir(), ".yuika", "android-sdk"));
  });

  it("status: adb tidak ada → not ready, tidak throw", async () => {
    process.env.YUI_EMULATOR_ADB = path.join(__dirname, "fixtures", "tidak-ada.bin");
    const m = await fresh();
    const st = await m.emulatorEnvStatus();
    expect(st.adb).toBe(false);
    expect(st.ready).toBe(false);
  });

  it("job: semua langkah sukses (deps stub) → steps ok, job selesai", async () => {
    const m = await fresh();
    const r = m.startEmulatorSetup({
      findJava: async () => ({ path: "java", version: 'openjdk version "17.0.12"' }),
      installCmdlineTools: async () => "cmdline-tools ready",
      runSdkmanager: async () => "100% installed",
      createAvd: async () => "AVD yuika-phone created",
    });
    expect(r.ok).toBe(true);
    // verify step memanggil emulatorEnvStatus (adb fake + avd fake).
    await vi.waitFor(() => expect(m.getEmulatorSetup()?.running).toBe(false));
    const job = m.getEmulatorSetup()!;
    expect(job.error).toBeNull();
    for (const s of job.steps) expect(s.status).toBe("ok");
    expect(job.finishedAt).toBeGreaterThan(0);
  });

  it("job: java hilang dan install gagal → step java fail + error jelas", async () => {
    const m = await fresh();
    m.startEmulatorSetup({
      findJava: async () => null,
      installJava: async () => {
        throw new Error("install JDK 17 manually, then run setup again");
      },
    });
    await vi.waitFor(() => expect(m.getEmulatorSetup()?.running).toBe(false));
    const job = m.getEmulatorSetup()!;
    expect(job.steps.find((s) => s.id === "java")?.status).toBe("fail");
    expect(job.error).toContain("JDK");
    expect(job.steps.find((s) => s.id === "cmdline")?.status).toBe("pending");
  });

  it("job: start kedua saat berjalan → ditolak (already)", async () => {
    const m = await fresh();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    m.startEmulatorSetup({
      findJava: async () => null,
      installJava: async () => {
        await gate;
        throw new Error("stop here"); // job berhenti setelah gate — tidak lanjut ke step nyata
      },
    });
    const r2 = m.startEmulatorSetup();
    expect(r2.ok).toBe(false);
    expect(r2.already).toBe(true);
    release();
    await vi.waitFor(() => expect(m.getEmulatorSetup()?.running).toBe(false));
  });

  it("job: cancel menghentikan job dengan error 'cancelled'", async () => {
    const m = await fresh();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    m.startEmulatorSetup({
      findJava: async () => null,
      installJava: async () => {
        await gate;
        throw new Error("stop here"); // tidak melanjutkan ke step nyata setelah cancel
      },
    });
    expect(m.cancelEmulatorSetup()).toBe(true);
    const job = m.getEmulatorSetup()!;
    expect(job.running).toBe(false);
    expect(job.error).toBe("cancelled by user");
    release();
  });

  it("sdkRoot fixed di ~/.yuika/android-sdk — adb.ts resolver sepakat lokasi", async () => {
    const adb = await import("../emulator/adb.js");
    const setup = await fresh();
    const st = await setup.emulatorEnvStatus();
    expect(st.sdkRoot).toBe(adb.sdkRoot());
  });
});

// pastikan fixture ada (fail cepat bila fixture terhapus)
describe("fixtures", () => {
  it("fake adb + emulator ada", () => {
    expect(fs.existsSync(FAKE_ADB)).toBe(true);
    expect(fs.existsSync(FAKE_EMU)).toBe(true);
  });
});

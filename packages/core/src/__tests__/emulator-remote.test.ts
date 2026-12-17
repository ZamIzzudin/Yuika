// D151: remote Android container (redroid) — adb connect, pola CDP chromium.
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import zlib from "node:zlib";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const FAKE_ADB = path.resolve(__dirname, "fixtures/fake-adb.mjs");

async function fresh() {
  const mod = await import("../emulator/adb.js");
  const setup = await import("../emulator/setup.js");
  const { vi } = await import("vitest");
  vi.resetModules();
  const adb2 = await import("../emulator/adb.js");
  const setup2 = await import("../emulator/setup.js");
  return { adb: adb2 as typeof mod, setup: setup2 as typeof setup };
}

describe("remote Android container (D151)", () => {
  const prev: Record<string, string | undefined> = {};
  const envKeys = ["YUI_EMULATOR_ADB", "YUI_EMULATOR_REMOTE", "FAKE_ADB_REMOTE", "FAKE_ADB_LOG", "FAKE_ADB_STATE"];
  beforeEach(() => {
    for (const k of envKeys) prev[k] = process.env[k];
    process.env.YUI_EMULATOR_ADB = FAKE_ADB;
    process.env.FAKE_ADB_LOG = "";
  });
  afterEach(() => {
    for (const k of envKeys) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  });

  it("remoteAndroid: env host → host:5555 default; host:port utuh; kosong → null", async () => {
    const { adb } = await fresh();
    delete process.env.YUI_EMULATOR_REMOTE;
    expect(adb.remoteAndroid()).toBeNull();
    process.env.YUI_EMULATOR_REMOTE = "redroid";
    expect(adb.remoteAndroid()).toBe("redroid:5555");
    process.env.YUI_EMULATOR_REMOTE = " 10.1.2.3:5556 ";
    expect(adb.remoteAndroid()).toBe("10.1.2.3:5556");
  });

  it("ensureRemoteDevice: adb connect via fake-adb → device remote muncul di daftar", async () => {
    const { adb } = await fresh();
    process.env.YUI_EMULATOR_REMOTE = "redroid:5555";
    process.env.FAKE_ADB_REMOTE = "redroid:5555";
    // tanpa connect dulu, fake menampilkan remote karena env → found langsung.
    const dev = await adb.ensureRemoteDevice();
    expect(dev?.id).toBe("redroid:5555");
    expect(dev?.state).toBe("device");
    expect(dev?.name).toContain("Redroid");
  });

  it("ensureRemoteDevice: connect lalu list (tanpa FAKE_ADB_REMOTE, state in-proses fake)", async () => {
    const { adb } = await fresh();
    process.env.YUI_EMULATOR_REMOTE = "127.0.0.1:5555";
    delete process.env.FAKE_ADB_REMOTE;
    const st = fs.mkdtempSync(path.join(os.tmpdir(), "adb-state-"));
    process.env.FAKE_ADB_STATE = path.join(st, "remote");
    try {
      const dev = await adb.ensureRemoteDevice();
      expect(dev?.id).toBe("127.0.0.1:5555");
    } finally {
      delete process.env.FAKE_ADB_STATE;
      fs.rmSync(st, { recursive: true, force: true });
    }
  });

  it("shutdown remote → adb disconnect (bukan emu kill, bukan throw)", async () => {
    const { adb } = await fresh();
    process.env.YUI_EMULATOR_REMOTE = "redroid:5555";
    await expect(adb.shutdown("redroid:5555")).resolves.toBeUndefined();
    // device fisik tetap menolak seperti sebelumnya
    await expect(adb.shutdown("ABC123")).rejects.toThrow(/not an emulator/);
  });

  it("emulatorEnvStatus: mode remote → remote/remoteOnline terisi, ready=true tanpa AVD", async () => {
    const { setup } = await fresh();
    process.env.YUI_EMULATOR_REMOTE = "redroid:5555";
    process.env.FAKE_ADB_REMOTE = "redroid:5555";
    process.env.YUI_EMULATOR_EMULATOR = path.resolve(__dirname, "fixtures/fake-emulator.mjs");
    const st = await setup.emulatorEnvStatus();
    expect(st.remote).toBe("redroid:5555");
    expect(st.remoteOnline).toBe(true);
    expect(st.ready).toBe(true);
  });

  it("startEmulatorSetup mode remote: langkah platform-tools + verify (injected, tanpa network)", async () => {
    const { setup } = await fresh();
    process.env.YUI_EMULATOR_REMOTE = "redroid:5555";
    process.env.FAKE_ADB_REMOTE = "redroid:5555";
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "emu-d151-"));
    const prevHome = process.env.YUI_EMULATOR_HOME;
    process.env.YUI_EMULATOR_HOME = home;
    try {
      const started = setup.startEmulatorSetup({
        installPlatformTools: async () => "platform-tools ready (fake)",
      });
      expect(started.ok).toBe(true);
      await expect.poll(() => setup.getEmulatorSetup()?.finishedAt ?? 0, { timeout: 10_000 }).toBeTruthy();
      const job = setup.getEmulatorSetup()!;
      expect(job.error).toBeNull();
      expect(job.steps.map((s) => s.id)).toEqual(["platform-tools", "verify"]);
      expect(job.steps.every((s) => s.status === "ok")).toBe(true);
    } finally {
      if (prevHome === undefined) delete process.env.YUI_EMULATOR_HOME;
      else process.env.YUI_EMULATOR_HOME = prevHome;
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
});

describe("unzipMini (D151)", () => {
  // Writer zip minimal (STORE + DEFLATE) — GNU tar di dev-machine windows tidak
  // bisa membuat zip, jadi test membangun arsip asli secara deterministik.
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (b: Buffer): number => {
    let c = 0xffffffff;
    for (const byte of b) c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const u16 = (v: number) => Buffer.from([v & 0xff, (v >> 8) & 0xff]);
  const u32 = (v: number) => Buffer.from([v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff]);
  const makeZip = (entries: { name: string; data: Buffer; deflate?: boolean; mode?: number }[]): Buffer => {
    const locals: Buffer[] = [];
    const centrals: Buffer[] = [];
    let offset = 0;
    for (const e of entries) {
      const name = Buffer.from(e.name, "utf8");
      let method = 0;
      let data = e.data;
      if (e.deflate) {
        method = 8;
        data = zlib.deflateRawSync(e.data);
      }
      const crc = crc32(e.data);
      // External attributes: 16 bit atas = unix mode (0o755 utk biner).
      const ext = (0o100000 | (e.mode ?? 0o644)) * 0x10000;
      const lh = Buffer.concat([u32(0x04034b50), u16(20), u16(0), u16(method), u16(0), u16(0), u32(crc), u32(data.length), u32(e.data.length), u16(name.length), u16(0)]);
      locals.push(Buffer.concat([lh, name, data]));
      const ch = Buffer.concat([u32(0x02014b50), u16(20), u16(20), u16(0), u16(method), u16(0), u16(0), u32(crc), u32(data.length), u32(e.data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(ext), u32(offset)]);
      centrals.push(Buffer.concat([ch, name]));
      offset += lh.length + name.length + data.length;
    }
    const cd = Buffer.concat(centrals);
    const eocd = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(cd.length), u32(offset), u16(0)]);
    return Buffer.concat([...locals, cd, eocd]);
  };

  it("ekstrak zip (deflate + store) → file + folder; non-zip ditolak", async () => {
    const setup = await import("../emulator/setup.js");
    const zip = makeZip([
      { name: "platform-tools/", data: Buffer.alloc(0) },
      { name: "platform-tools/adb", data: Buffer.from("#!/bin/sh\necho adb\n"), deflate: true },
      { name: "platform-tools/bin/fastboot", data: Buffer.from("fastboot-bin"), deflate: false },
    ]);
    const dest = fs.mkdtempSync(path.join(os.tmpdir(), "zip-d151-extract-"));
    try {
      setup.unzipMini(zip, dest);
      expect(fs.existsSync(path.join(dest, "platform-tools", "adb"))).toBe(true);
      expect(fs.readFileSync(path.join(dest, "platform-tools", "adb"), "utf8")).toContain("adb");
      expect(fs.readFileSync(path.join(dest, "platform-tools", "bin", "fastboot"), "utf8")).toBe("fastboot-bin");
      expect(() => setup.unzipMini(Buffer.from("not a zip at all"), dest)).toThrow(/EOCD/);
    } finally {
      fs.rmSync(dest, { recursive: true, force: true });
    }
  });

  it.skipIf(process.platform === "win32")("restore permission unix dari external attributes (adb 0o755)", async () => {
    // D152 follow-up: unzipMini dulu menulis 0644 — adb tidak executable →
    // "adb not detected after install" di container linux. Zip asli Google
    // menyimpan mode (adb 755, NOTICE.txt 644) di external attributes.
    // catatan: fs.chmodSync di Windows hanya mengubah read-only flag —
    // assertion bit exec hanya bermakna di linux/macOS (CI jalan ubuntu).
    const setup = await import("../emulator/setup.js");
    const zip = makeZip([
      { name: "platform-tools/", data: Buffer.alloc(0) },
      { name: "platform-tools/adb", data: Buffer.from("#!/bin/sh\necho adb\n"), deflate: true, mode: 0o755 },
      { name: "platform-tools/NOTICE.txt", data: Buffer.from("notice"), mode: 0o644 },
    ]);
    const dest = fs.mkdtempSync(path.join(os.tmpdir(), "zip-d152-mode-"));
    try {
      setup.unzipMini(zip, dest);
      const adbMode = fs.statSync(path.join(dest, "platform-tools", "adb")).mode & 0o777;
      const txtMode = fs.statSync(path.join(dest, "platform-tools", "NOTICE.txt")).mode & 0o777;
      expect(adbMode & 0o111).not.toBe(0); // executable bit ada
      expect(txtMode & 0o111).toBe(0); // file biasa tetap non-exec
    } finally {
      fs.rmSync(dest, { recursive: true, force: true });
    }
  });
});

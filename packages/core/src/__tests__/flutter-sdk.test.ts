// D154: Flutter SDK server-side — manifest parse, install root-free,
// dan job setup (deps ter-inject, tanpa network).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// P1-QUA-3: vi.waitFor default 1s timpang saat suite penuh berjalan paralel
// (beban mesin tinggi → 8 test flake). Helper: 5s + polling rapat.
const waitFor = (fn: () => void | Promise<void>, opts?: { timeout: number; interval?: number }) =>
  vi.waitFor(fn, opts ?? { timeout: 5_000, interval: 25 });
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const fakeManifest = JSON.stringify({
  base_url: "https://storage.googleapis.com/flutter_infra_release/releases/",
  current_release: { stable: "abc123" },
  releases: [
    { hash: "zzz", channel: "stable", version: "3.0.0", archive: "stable/linux/flutter_linux_3.0.0-stable.tar.xz" },
    { hash: "abc123", channel: "stable", version: "3.24.5", archive: "stable/linux/flutter_linux_3.24.5-stable.tar.xz" },
    { hash: "abc123", channel: "beta", version: "3.25.0-0.1.pre", archive: "beta/linux/flutter_linux_3.25.0-0.1.pre.tar.xz" },
  ],
});

function fakeExtract(file: string, cwd: string): Promise<void> {
  // Regression D155: tarball HARUS ada DI DALAM cwd extract (tar berjalan
  // dengan cwd=staging; file di luar = "Cannot open: No such file").
  if (!fs.existsSync(path.join(cwd, file))) {
    return Promise.reject(new Error(`regression D155: tarball ${file} tidak ada di dalam cwd ${cwd}`));
  }
  // Layout tarball resmi: <cwd>/flutter/bin/{flutter,dart}
  const bin = path.join(cwd, "flutter", "bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, "flutter"), "#!/bin/sh\necho flutter\n");
  fs.writeFileSync(path.join(bin, "dart"), "#!/bin/sh\necho dart\n");
  return Promise.resolve();
}

describe("flutter sdk (D154)", () => {
  let home: string;
  let prevHome: string | undefined;

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), "flutter-d154-"));
    prevHome = process.env.YUI_FLUTTER_HOME;
    process.env.YUI_FLUTTER_HOME = home;
  });

  afterEach(() => {
    if (prevHome === undefined) delete process.env.YUI_FLUTTER_HOME;
    else process.env.YUI_FLUTTER_HOME = prevHome;
    fs.rmSync(home, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it("parseFlutterManifest: stable terbaru via current_release.hash (bukan beta, bukan urutan)", async () => {
    const { parseFlutterManifest } = await import("../flutter/sdk.js");
    const r = parseFlutterManifest(fakeManifest);
    expect(r.version).toBe("3.24.5");
    expect(r.url).toContain("flutter_linux_3.24.5-stable.tar.xz");
    expect(() => parseFlutterManifest("{}")).toThrow(/no current stable/);
    expect(() =>
      parseFlutterManifest(JSON.stringify({ current_release: { stable: "nope" }, releases: [{ hash: "zzz", channel: "stable", version: "1", archive: "a" }] })),
    ).toThrow(/incomplete/);
  });

  it("toolchainEnv: gh managed (D150) ikut masuk PATH sesi terminal (D163)", async () => {
    const { toolchainEnv } = await import("../flutter/sdk.js");
    const gb = path.join(home, ".yuika", "gh", "2.74.0", "bin");
    // belum ada gh → PATH tidak memuat dir gh (mungkin ada SDK lain; itu bukan urusan tes ini)
    expect(toolchainEnv().PATH ?? "").not.toContain(gb);
    fs.mkdirSync(gb, { recursive: true });
    fs.writeFileSync(path.join(gb, "gh"), "#!/bin/sh\necho gh\n");
    expect(toolchainEnv().PATH ?? "").toContain(gb);
    // tanpa biner di dalam → tidak ditambah
    fs.rmSync(path.join(gb, "gh"));
    expect(toolchainEnv().PATH ?? "").not.toContain(gb);
  });

  it("flutterCandidates: managed root-free dulu, lalu PATH", async () => {
    const { flutterCandidates, flutterManagedRoot } = await import("../flutter/sdk.js");
    expect(flutterManagedRoot(home)).toBe(path.join(home, ".yuika", "flutter"));
    // Buat biner managed (nama per-OS) supaya kandidat managed terdeteksi.
    const binDir = path.join(home, ".yuika", "flutter", "bin");
    fs.mkdirSync(binDir, { recursive: true });
    fs.writeFileSync(path.join(binDir, process.platform === "win32" ? "flutter.bat" : "flutter"), "stub");
    const cands = flutterCandidates();
    expect(cands[0]).toBe(path.join(home, ".yuika", "flutter", "bin", process.platform === "win32" ? "flutter.bat" : "flutter"));
    expect(cands[cands.length - 1]).toBe("flutter");
  });

  it("installFlutterLinux: sudah terpasang (bin managed jalan) → skip download 700 MB", async () => {
    const mod = await import("../flutter/sdk.js");
    const out = await mod.installFlutterLinux({
      alreadyInstalled: async () => true,
      fetchManifest: async () => {
        throw new Error("manifest should not be fetched when already installed");
      },
      fetchTarball: async () => {
        throw new Error("should not download when already installed");
      },
      extract: fakeExtract,
      verify: async () => true,
    });
    expect(out).toContain("already installed");
  });

  it("installFlutterLinux: verify gagal → error menyertakan penyebab (D156: output asli tidak boleh tertelan)", async () => {
    const mod = await import("../flutter/sdk.js");
    await expect(
      mod.installFlutterLinux({
        alreadyInstalled: async () => false,
        fetchManifest: async () => fakeManifest,
        fetchTarball: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("fake")),
        extract: fakeExtract,
        verify: async () => false,
      }),
    ).rejects.toThrow(/installed but not detected.*\(/);
  });

  it("installFlutterLinux: ekstrak → ~/.yuika/flutter, bin executable-ish, tmp bersih", async () => {
    const mod = await import("../flutter/sdk.js");
    const out = await mod.installFlutterLinux({
      fetchManifest: async () => fakeManifest,
      fetchTarball: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("fake tar.xz bytes")),
      extract: fakeExtract,
      verify: async () => true,
    });
    expect(out).toContain("3.24.5");
    const bin = path.join(home, ".yuika", "flutter", "bin", "flutter");
    expect(fs.existsSync(bin)).toBe(true);
    expect(fs.existsSync(path.join(home, ".yuika", "flutter", "bin", "dart"))).toBe(true);
    // staging (termasuk tarball di dalamnya) dibersihkan.
    expect(fs.existsSync(path.join(home, ".yuika", "tmp", "flutter-sdk-extract"))).toBe(false);
  });

  it("installFlutterLinux: layout tak terduga → error jelas", async () => {
    const mod = await import("../flutter/sdk.js");
    await expect(
      mod.installFlutterLinux({
        fetchManifest: async () => fakeManifest,
        fetchTarball: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("x")),
        extract: async (f, cwd) => {
          fs.mkdirSync(cwd, { recursive: true });
        },
        verify: async () => true,
      }),
    ).rejects.toThrow(/layout unexpected/);
  });

  it("job setup: 4 langkah ok (deps stub, tanpa network); guard already", async () => {
    const mod = await import("../flutter/sdk.js");
    const start = mod.startFlutterSetup({
      fetchManifest: async () => fakeManifest,
      fetchTarball: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("fake")),
      extract: fakeExtract,
      verify: async () => true,
      findJava: async () => ({ path: "/fake/java", version: 'openjdk version "17.0.12"' }),
      installCmdline: async () => "cmdline-tools ready",
      runSdk: async () => "sdk packages installed",
      runVerify: async () => true,
    });
    expect(start.ok).toBe(true);
    // Job kedua saat berjalan → ditolak.
    expect(mod.startFlutterSetup()).toEqual({ ok: false, already: true });
    await waitFor(() => {
      expect(mod.getFlutterSetup()?.running).toBe(false);
    });
    const job = mod.getFlutterSetup()!;
    expect(job.error).toBeNull();
    expect(job.steps.map((s) => s.status)).toEqual(["ok", "ok", "ok", "ok"]);
    expect(job.steps.map((s) => s.id)).toEqual(["flutter", "java", "android", "verify"]);
    expect(job.steps[0]?.detail).toContain("3.24.5");
    expect(job.steps[1]?.detail).toContain("17.0.12");
  });

  it("job setup: step gagal → status fail + error jelas", async () => {
    const mod = await import("../flutter/sdk.js");
    // Modul punya satu job global — job sukses sebelumnya sudah selesai; mulai
    // job baru dengan android yang gagal.
    mod.startFlutterSetup({
      fetchManifest: async () => fakeManifest,
      fetchTarball: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("fake")),
      extract: fakeExtract,
      verify: async () => true,
      findJava: async () => ({ path: "/fake/java", version: "17" }),
      installCmdline: async () => {
        throw new Error("download failed: 404");
      },
      runVerify: async () => true,
    });
    await waitFor(() => {
      expect(mod.getFlutterSetup()?.error).toBeTruthy();
    });
    const job = mod.getFlutterSetup()!;
    expect(job.error).toContain("404");
    expect(job.steps.find((s) => s.id === "android")?.status).toBe("fail");
    expect(job.steps.find((s) => s.id === "flutter")?.status).toBe("ok");
  });
});

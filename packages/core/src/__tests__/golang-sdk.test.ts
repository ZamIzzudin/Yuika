// D168: Go toolchain server-side — parse manifest, install root-free,
// job setup (deps ter-inject, tanpa network), toolchainEnv parity.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// P1-QUA-3: vi.waitFor default 1s timpang saat suite penuh berjalan paralel
// (beban mesin tinggi → 8 test flake). Helper: 5s + polling rapat.
const waitFor = (fn: () => void | Promise<void>, opts?: { timeout: number; interval?: number }) =>
  vi.waitFor(fn, opts ?? { timeout: 5_000, interval: 25 });
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const fakeReleases = JSON.stringify([
  {
    version: "1.24.5",
    stable: true,
    files: [
      { filename: "go1.24.5.src.tar.gz", os: "source", arch: "all", kind: "source" },
      { filename: "go1.24.5.linux-amd64.tar.gz", os: "linux", arch: "amd64", kind: "archive" },
      { filename: "go1.24.5.linux-arm64.tar.gz", os: "linux", arch: "arm64", kind: "archive" },
      { filename: "go1.24.5.windows-amd64.zip", os: "windows", arch: "amd64", kind: "archive" },
      { filename: "go1.24.5.darwin-amd64.tar.gz", os: "darwin", arch: "amd64", kind: "archive" },
    ],
  },
  { version: "1.23.10", stable: false, files: [{ filename: "go1.23.10.linux-amd64.tar.gz", os: "linux", arch: "amd64", kind: "archive" }] },
]);

function fakeExtract(file: string, cwd: string): Promise<void> {
  if (!fs.existsSync(path.join(cwd, file))) {
    return Promise.reject(new Error(`regression D155: arsip ${file} tidak ada di dalam cwd ${cwd}`));
  }
  // Layout arsip resmi: <cwd>/go/bin/{go,gofmt}
  const bin = path.join(cwd, "go", "bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, "go"), "#!/bin/sh\necho 'go version go1.24.5 linux/amd64'\n");
  fs.writeFileSync(path.join(bin, "gofmt"), "#!/bin/sh\necho gofmt\n");
  return Promise.resolve();
}

describe("go sdk (D168)", () => {
  let home: string;
  let prevHome: string | undefined;

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), "go-d168-"));
    prevHome = process.env.YUI_GO_HOME;
    process.env.YUI_GO_HOME = home;
  });

  afterEach(() => {
    if (prevHome === undefined) delete process.env.YUI_GO_HOME;
    else process.env.YUI_GO_HOME = prevHome;
    fs.rmSync(home, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it("parseGoReleases: rilis pertama + arsip platform yang cocok (kind archive, bukan source)", async () => {
    const { parseGoReleases } = await import("../golang/sdk.js");
    const r = parseGoReleases(fakeReleases, "linux", "amd64");
    expect(r.version).toBe("1.24.5");
    expect(r.url).toContain("go1.24.5.linux-amd64.tar.gz");
    const w = parseGoReleases(fakeReleases, "win32", "amd64");
    expect(w.url).toContain("go1.24.5.windows-amd64.zip");
    const arm = parseGoReleases(fakeReleases, "linux", "arm64");
    expect(arm.url).toContain("linux-arm64");
    expect(() => parseGoReleases("[]", "linux", "amd64")).toThrow(/empty/);
    expect(() => parseGoReleases(JSON.stringify([{ version: "1" }]), "linux", "amd64")).toThrow(/no archive/);
  });

  it("cmpGoVersion + goVersionDirs: urutan numerik desc (1.9.0 < 1.24.5, bukan alfabetis)", async () => {
    const { cmpGoVersion, goVersionDirs, goManagedRoot } = await import("../golang/sdk.js");
    expect(cmpGoVersion("1.9.0", "1.24.5")).toBeGreaterThan(0); // desc → 1.24.5 lebih dulu
    expect(cmpGoVersion("1.24.5", "1.24.5")).toBe(0);
    expect(goManagedRoot(home)).toBe(path.join(home, ".yuika", "go"));
    const mk = (v: string): void => {
      const bin = path.join(home, ".yuika", "go", v, "bin");
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, "go"), "stub");
    };
    mk("1.9.0");
    mk("1.24.5");
    const dirs = goVersionDirs();
    expect(dirs[0]).toContain("1.24.5");
    expect(dirs[1]).toContain("1.9.0");
    // tanpa biner di dalam → tidak masuk daftar
    fs.rmSync(path.join(dirs[0]!, "bin", "go"));
    expect(goVersionDirs().length).toBe(1);
  });

  it("goCandidates: managed terbaru dulu, lalu PATH", async () => {
    const { goCandidates } = await import("../golang/sdk.js");
    const bin = path.join(home, ".yuika", "go", "1.24.5", "bin");
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(path.join(bin, process.platform === "win32" ? "go.exe" : "go"), "stub");
    const cands = goCandidates();
    expect(cands[0]).toBe(path.join(bin, process.platform === "win32" ? "go.exe" : "go"));
    expect(cands[cands.length - 1]).toBe("go");
  });

  it("installGoLinux: ekstrak → ~/.yuika/go/<versi>, staging bersih", async () => {
    const mod = await import("../golang/sdk.js");
    const out = await mod.installGoLinux({
      fetchReleases: async () => fakeReleases,
      fetchArchive: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("fake tar.gz bytes")),
      extract: fakeExtract,
      verify: async () => true,
    });
    expect(out).toContain("1.24.5");
    expect(fs.existsSync(path.join(home, ".yuika", "go", "1.24.5", "bin", "go"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".yuika", "go", "1.24.5", "bin", "gofmt"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".yuika", "tmp", "go-extract"))).toBe(false);
  });

  it("installGoLinux: sudah terpasang (bin managed jalan) → skip download", async () => {
    const mod = await import("../golang/sdk.js");
    const out = await mod.installGoLinux({
      alreadyInstalled: async () => true,
      fetchReleases: async () => {
        throw new Error("manifest should not be fetched when already installed");
      },
      fetchArchive: async () => {
        throw new Error("should not download when already installed");
      },
      extract: fakeExtract,
      verify: async () => true,
    });
    expect(out).toContain("already installed");
  });

  it("installGoLinux: verify gagal → error menyertakan penyebab (pola D156)", async () => {
    const mod = await import("../golang/sdk.js");
    await expect(
      mod.installGoLinux({
        fetchReleases: async () => fakeReleases,
        fetchArchive: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("x")),
        extract: fakeExtract,
        verify: async () => false,
      }),
    ).rejects.toThrow(/installed but not detected.*\(/);
  });

  it("installGoLinux: layout tak terduga → error jelas", async () => {
    const mod = await import("../golang/sdk.js");
    await expect(
      mod.installGoLinux({
        fetchReleases: async () => fakeReleases,
        fetchArchive: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("x")),
        extract: async (f, cwd) => {
          fs.mkdirSync(cwd, { recursive: true });
        },
        verify: async () => true,
      }),
    ).rejects.toThrow(/layout unexpected/);
  });

  it("job setup: 2 langkah ok (deps stub, tanpa network); guard already", async () => {
    const mod = await import("../golang/sdk.js");
    const first = mod.startGoSetup({
      fetchReleases: async () => fakeReleases,
      fetchArchive: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("x")),
      extract: fakeExtract,
      verify: async () => true,
    });
    expect(first.ok).toBe(true);
    // P1-QUA-3: ekor job memanggil goStatus() nyata (probe PATH) — di bawah
    // beban bisa lama; 20 dtk batas atas. Job "again" juga DITUNGGU: kalau
    // tidak, job berjalan bocor ke test berikutnya (guard already → TypeError).
    await waitFor(
      () => {
        const j = mod.getGoSetup();
        expect(j?.running).toBe(false);
        expect(j?.error).toBeNull();
      },
      { timeout: 20_000 },
    );
    const j = mod.getGoSetup();
    expect(j?.steps.map((s) => s.status)).toEqual(["ok", "ok"]);
    // guard: job berjalan → already (di sini sudah selesai, mulai lagi boleh)
    const again = mod.startGoSetup({ alreadyInstalled: async () => true, verify: async () => true });
    expect(again.ok).toBe(true);
    await waitFor(() => expect(mod.getGoSetup()?.running).toBe(false), { timeout: 20_000 });
  });

  it("job setup: step gagal → status fail + error jelas", async () => {
    const mod = await import("../golang/sdk.js");
    mod.startGoSetup({
      fetchReleases: async () => fakeReleases,
      fetchArchive: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("x")),
      extract: async () => {
        throw new Error("tar exploded");
      },
      verify: async () => true,
    });
    await waitFor(
      () => {
        const j = mod.getGoSetup();
        expect(j?.running).toBe(false);
        expect(j?.error).toMatch(/tar exploded/);
      },
      { timeout: 20_000 },
    );
    const j = mod.getGoSetup();
    expect(j?.steps?.[0]?.status).toBe("fail");
  });

  it("toolchainEnv: go managed ikut masuk PATH sesi terminal (pola D163/D164)", async () => {
    const { toolchainEnv } = await import("../flutter/sdk.js");
    const gb = path.join(home, ".yuika", "go", "1.24.5", "bin");
    expect(toolchainEnv().PATH ?? "").not.toContain(gb);
    fs.mkdirSync(gb, { recursive: true });
    fs.writeFileSync(path.join(gb, process.platform === "win32" ? "go.exe" : "go"), "#!/bin/sh\necho go\n");
    expect(toolchainEnv().PATH ?? "").toContain(gb);
    fs.rmSync(path.join(gb, process.platform === "win32" ? "go.exe" : "go"));
    expect(toolchainEnv().PATH ?? "").not.toContain(gb);
  });
});

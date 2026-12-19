// D168: Rust toolchain server-side — triple/URL rustup-init, install
// root-free (RUSTUP_HOME/CARGO_HOME managed), job setup (deps ter-inject,
// tanpa network), toolchainEnv parity.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// P1-QUA-3: vi.waitFor default 1s timpang saat suite penuh berjalan paralel
// (beban mesin tinggi → 8 test flake). Helper: 5s + polling rapat.
const waitFor = (fn: () => void | Promise<void>, opts?: { timeout: number; interval?: number }) =>
  vi.waitFor(fn, opts ?? { timeout: 5_000, interval: 25 });
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("rust sdk (D168)", () => {
  let home: string;
  let prevHome: string | undefined;
  let prevRustup: string | undefined;
  let prevCargo: string | undefined;

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), "rust-d168-"));
    prevHome = process.env.YUI_RUST_HOME;
    process.env.YUI_RUST_HOME = home;
    prevRustup = process.env.RUSTUP_HOME;
    prevCargo = process.env.CARGO_HOME;
    delete process.env.RUSTUP_HOME;
    delete process.env.CARGO_HOME;
  });

  afterEach(() => {
    if (prevHome === undefined) delete process.env.YUI_RUST_HOME;
    else process.env.YUI_RUST_HOME = prevHome;
    if (prevRustup === undefined) delete process.env.RUSTUP_HOME;
    else process.env.RUSTUP_HOME = prevRustup;
    if (prevCargo === undefined) delete process.env.CARGO_HOME;
    else process.env.CARGO_HOME = prevCargo;
    fs.rmSync(home, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it("rustTriple + rustupInitUrl: map platform/arch → dist resmi", async () => {
    const { rustTriple, rustupInitUrl } = await import("../rust/sdk.js");
    expect(rustTriple("linux", "x64")).toBe("x86_64-unknown-linux-gnu");
    expect(rustTriple("linux", "arm64")).toBe("aarch64-unknown-linux-gnu");
    expect(rustTriple("win32", "x64")).toBe("x86_64-pc-windows-msvc");
    expect(rustTriple("win32", "arm64")).toBe("aarch64-pc-windows-msvc");
    expect(rustTriple("darwin", "arm64")).toBe("aarch64-apple-darwin");
    expect(rustupInitUrl("linux", "x64")).toBe(
      "https://static.rust-lang.org/rustup/dist/x86_64-unknown-linux-gnu/rustup-init",
    );
    expect(rustupInitUrl("win32", "x64")).toBe(
      "https://static.rust-lang.org/rustup/dist/x86_64-pc-windows-msvc/rustup-init.exe",
    );
  });

  it("rustToolchainEnv: RUSTUP_HOME + CARGO_HOME managed (proxy rustup butuh ini); tidak menimpa env user", async () => {
    const { rustToolchainEnv } = await import("../rust/sdk.js");
    const env = rustToolchainEnv();
    expect(env.RUSTUP_HOME).toBe(path.join(home, ".yuika", "rust", "rustup"));
    expect(env.CARGO_HOME).toBe(path.join(home, ".yuika", "rust", "cargo"));
    // best-effort: env user yang sudah ada tidak ditimpa
    process.env.RUSTUP_HOME = "/custom/rustup";
    const env2 = rustToolchainEnv();
    expect(env2.RUSTUP_HOME).toBeUndefined();
    expect(env2.CARGO_HOME).toBe(path.join(home, ".yuika", "rust", "cargo"));
  });

  it("rustCandidates: managed dulu, lalu PATH", async () => {
    const { rustCandidates, cargoHome } = await import("../rust/sdk.js");
    expect(cargoHome(home)).toBe(path.join(home, ".yuika", "rust", "cargo"));
    const bin = path.join(cargoHome(), "bin");
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(path.join(bin, process.platform === "win32" ? "cargo.exe" : "cargo"), "stub");
    const cands = rustCandidates();
    expect(cands[0]).toBe(path.join(bin, process.platform === "win32" ? "cargo.exe" : "cargo"));
    expect(cands[cands.length - 1]).toBe("cargo");
  });

  it("installRustLinux: rustup-init jalan → proxy cargo muncul + staging bersih", async () => {
    const mod = await import("../rust/sdk.js");
    const out = await mod.installRustLinux({
      fetchInit: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("fake rustup-init")),
      runInit: async (initFile) => {
        // init HARUS dijalankan dari staging + output menyerupai rustup.
        if (!fs.existsSync(initFile)) return { code: 1, out: "init missing" };
        const bin = path.join(mod.cargoHome(), "bin");
        fs.mkdirSync(bin, { recursive: true });
        fs.writeFileSync(path.join(bin, "cargo"), "#!/bin/sh\necho 'cargo 1.83.0 (4ffbe0064 2024-10-29)'\n");
        fs.writeFileSync(path.join(bin, "rustc"), "#!/bin/sh\necho 'rustc 1.83.0 (4ffbe006 2024-10-29)'\n");
        return { code: 0, out: "info: downloading toolchain stable" };
      },
      verify: async () => true,
    });
    expect(out).toContain("Rust stable ready");
    expect(fs.existsSync(path.join(mod.cargoHome(), "bin", "cargo"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".yuika", "tmp", "rust-init"))).toBe(false);
  });

  it("installRustLinux: rustup-init gagal → error menyertakan tail output", async () => {
    const mod = await import("../rust/sdk.js");
    await expect(
      mod.installRustLinux({
        fetchInit: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("x")),
        runInit: async () => ({ code: 1, out: "info: profile minimal\nerror: network refused" }),
        verify: async () => true,
      }),
    ).rejects.toThrow(/rustup-init failed.*network refused/);
  });

  it("installRustLinux: sudah terpasang → skip download", async () => {
    const mod = await import("../rust/sdk.js");
    const out = await mod.installRustLinux({
      alreadyInstalled: async () => true,
      fetchInit: async () => {
        throw new Error("should not download when already installed");
      },
      runInit: async () => {
        throw new Error("should not run when already installed");
      },
      verify: async () => true,
    });
    expect(out).toContain("already installed");
  });

  it("job setup: 2 langkah ok; verify detail memuat cargo + rustc", async () => {
    const mod = await import("../rust/sdk.js");
    mod.startRustSetup({
      fetchInit: async (_url, dest) => fs.writeFileSync(dest, Buffer.from("x")),
      runInit: async () => {
        const bin = path.join(mod.cargoHome(), "bin");
        fs.mkdirSync(bin, { recursive: true });
        fs.writeFileSync(path.join(bin, "cargo"), "#!/bin/sh\necho 'cargo 1.83.0 x'\n");
        return { code: 0, out: "ok" };
      },
      verify: async () => true,
    });
    await waitFor(() => {
      const j = mod.getRustSetup();
      expect(j?.running).toBe(false);
      expect(j?.error).toBeNull();
    });
    const j = mod.getRustSetup();
    expect(j?.steps.map((s) => s.status)).toEqual(["ok", "ok"]);
  });

  it("toolchainEnv: cargo bin managed masuk PATH + RUSTUP_HOME/CARGO_HOME tersuntik (pola D163/D164)", async () => {
    const { toolchainEnv } = await import("../flutter/sdk.js");
    const { cargoHome } = await import("../rust/sdk.js");
    const cbin = path.join(cargoHome(), "bin");
    const binName = process.platform === "win32" ? "cargo.exe" : "cargo";
    expect(toolchainEnv().PATH ?? "").not.toContain(cbin);
    expect(toolchainEnv().RUSTUP_HOME ?? "").toBe("");
    fs.mkdirSync(cbin, { recursive: true });
    fs.writeFileSync(path.join(cbin, binName), "#!/bin/sh\necho cargo\n");
    const env = toolchainEnv();
    expect(env.PATH ?? "").toContain(cbin);
    expect(env.RUSTUP_HOME).toBe(path.join(home, ".yuika", "rust", "rustup"));
    expect(env.CARGO_HOME).toBe(path.join(home, ".yuika", "rust", "cargo"));
    // tanpa biner → env tidak disuntik
    fs.rmSync(path.join(cbin, binName));
    const env2 = toolchainEnv();
    expect(env2.PATH ?? "").not.toContain(cbin);
    expect(env2.RUSTUP_HOME ?? "").toBe("");
  });
});

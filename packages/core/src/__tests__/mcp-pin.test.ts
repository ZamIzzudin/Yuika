// P2-QUA-4 (runtime): server MCP yang deklarasinya BERUBAH setelah di-trust
// ditolak fail-closed saat connect (pin mismatch) — tanpa retry backoff sia-
// sia; status panel menandai trustStale; trust ulang (setMcpTrust) menulis
// pin baru dan mengizinkan koneksi kembali.
import { describe, expect, it, afterEach, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createYuiRuntime } from "../runtime.js";
import { resetRegistryForTests } from "../registry.js";
import { pinForServer } from "../mcp/trust.js";

let rt: ReturnType<typeof createYuiRuntime> | null = null;
beforeEach(() => resetRegistryForTests());
afterEach(async () => {
  await rt?.dispose();
  rt = null;
});

const SERVER = { command: "yui-missing-cmd-a", args: ["-y", "pkg-a"] };

function makeRuntime(dir: string, mcp: Record<string, unknown>, trust: unknown) {
  fs.writeFileSync(path.join(dir, "mcp.json"), JSON.stringify({ mcpServers: mcp }));
  fs.writeFileSync(path.join(dir, "mcp-trust.json"), JSON.stringify(trust));
  rt = createYuiRuntime({
    provider: { baseUrl: "http://localhost:1", apiKey: "dummy", model: "dummy" },
    paths: { workspacePath: dir, dbPath: path.join(dir, "t.db"), mcpConfigPath: path.join(dir, "mcp.json") },
  });
  return rt;
}

describe("MCP TOFU pin (P2-QUA-4)", () => {
  it("pin mismatch → fail-closed, state off (BUKAN reconnecting), trustStale true", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-mcppin-"));
    // trust ditulis saat command = A, sekarang deklarasi = B
    const runtime = makeRuntime(
      dir,
      { srv: { command: "yui-missing-cmd-b", args: ["-y", "pkg-b"] } },
      { servers: [{ server: "srv", trusted: true, denyTools: [], pinned: pinForServer(SERVER) }] },
    );
    // P1-QUA-3: poll alih-alih sleep tetap — startup-connect berjalan di
    // background; poll selesai begitu status siap (spawn ENOENT ~100ms).
    await expect
      .poll(() => runtime.mcpServerStatuses().find((s) => s.name === "srv")?.trustStale, { timeout: 15_000 })
      .toBe(true);
    const st = runtime.mcpServerStatuses().find((s) => s.name === "srv");
    expect(st?.state).toBe("off"); // tidak masuk loop retry (kondisi permanen)
    // connect manual juga menolak dengan pesan jelas
    await expect(runtime.mcpRetryConnect("srv")).rejects.toThrow(/BERUBAH sejak di-trust/);
  }, 10_000);

  it("trust ulang (setMcpTrust) → pin baru ditulis, koneksi dicoba lagi (perintah tetap ENOENT → error connect biasa)", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-mcppin2-"));
    const runtime = makeRuntime(
      dir,
      { srv: { command: "yui-missing-cmd-b", args: ["-y", "pkg-b"] } },
      { servers: [{ server: "srv", trusted: true, denyTools: [], pinned: pinForServer(SERVER) }] },
    );
    await expect
      .poll(() => runtime.mcpServerStatuses().find((s) => s.name === "srv")?.trustStale, { timeout: 15_000 })
      .toBe(true);
    // user trust ulang dari panel → pin baru = identitas SEKARANG.
    // (connect akan gagal ENOENT — ditangkap, trust file SUDAH tertulis dulu.)
    await runtime.setMcpTrust({ server: "srv", trusted: true, denyTools: [] }).catch(() => undefined);
    const st = runtime.mcpServerStatuses().find((s) => s.name === "srv");
    expect(st?.trustStale).toBe(false);
    // (connect ulang berjalan di background — ENOENT tertangkap backoff
    // retry seperti test "entri legacy"; tidak di-assert di sini.)
  }, 10_000);

  it("entri legacy tanpa pin → tetap connect (tidak dikunci keluar pasca-upgrade)", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-mcppin3-"));
    const runtime = makeRuntime(
      dir,
      { srv: { command: "yui-missing-cmd-legacy", args: [] } },
      { servers: [{ server: "srv", trusted: true, denyTools: [] }] },
    );
    await expect
      .poll(() => runtime.mcpServerStatuses().find((s) => s.name === "srv")?.state, { timeout: 15_000 })
      .toBe("reconnecting");
    const st = runtime.mcpServerStatuses().find((s) => s.name === "srv");
    expect(st?.trustStale).toBe(false);
  }, 10_000);
});

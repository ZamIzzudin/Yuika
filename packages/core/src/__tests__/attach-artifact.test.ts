// D145: tool attach_artifact — file hasil build jadi kartu artefak di chat.
// Merekam path+bytes (bentuk yang sama dengan write_file) untuk event card;
// read-only (stat), tanpa approval.
import { beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registry, resetRegistryForTests, type ToolContext } from "../registry.js";
import { registerFileTools } from "../tools/file-tools.js";

const ws = fs.mkdtempSync(path.join(os.tmpdir(), "yui-art-"));

const ctx: ToolContext = {
  sessionId: "s1",
  turnId: "t1",
  workspacePath: ws,
  emit: () => {},
  requestApproval: async () => false,
};

async function attach(args: Record<string, unknown>) {
  return await registry.dispatch("attach_artifact", args, ctx);
}

describe("attach_artifact (D145)", () => {
  beforeEach(() => {
    resetRegistryForTests();
    registerFileTools();
    // simulasi hasil flutter build
    fs.mkdirSync(path.join(ws, "build", "app", "outputs", "flutter-apk"), { recursive: true });
    fs.mkdirSync(path.join(ws, "reports"), { recursive: true });
    fs.writeFileSync(path.join(ws, "build", "app", "outputs", "flutter-apk", "app-debug.apk"), "PK-binary");
    fs.writeFileSync(path.join(ws, "reports", "laporan.md"), "isi");
  });

  it("APK hasil build → {path, bytes} (kartu artefak muncul di web)", async () => {
    const r = await attach({ path: "build/app/outputs/flutter-apk/app-debug.apk" });
    expect(r.isError).toBeFalsy();
    if (!r.isError) {
      const res = r.result as { path: string; bytes: number };
      expect(res.path).toBe("build/app/outputs/flutter-apk/app-debug.apk");
      expect(res.bytes).toBe(9);
    }
  });

  it("path backslash windows dinormalisasi tetap ditemukan", async () => {
    const r = await attach({ path: "build\\app\\outputs\\flutter-apk\\app-debug.apk" });
    expect(r.isError).toBeFalsy();
    if (!r.isError) expect((r.result as { path: string }).path).toBe("build/app/outputs/flutter-apk/app-debug.apk");
  });

  it("file tidak ada → error jelas", async () => {
    const r = await attach({ path: "build/app/outputs/flutter-apk/tidak-ada.apk" });
    expect(r.isError).toBe(true);
    if (r.isError) expect((r.result as { error: string }).error).toContain("tidak ditemukan");
  });

  it("path keluar workspace → ditolak (path safety)", async () => {
    const r = await attach({ path: "../evil.apk" });
    expect(r.isError).toBe(true);
  });

  it("note opsional diteruskan (mis. \"release build CI\")", async () => {
    const r = await attach({ path: "reports/laporan.md", note: "laporan QA" });
    expect(r.isError).toBeFalsy();
    if (!r.isError) expect((r.result as { note: string }).note).toBe("laporan QA");
  });
});

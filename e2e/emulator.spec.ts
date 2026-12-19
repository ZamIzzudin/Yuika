// D143: floating window Emulator (Yuika-native, tanpa MCP/relay tapflow).
// API e2e berjalan dengan fake adb (playwright.config webServer env:
// YUI_EMULATOR_ADB + YUI_EMULATOR_NO_SCRCPY=1 + FAKE_ADB_LOG) → jalur
// JPEG polling deterministik; input tercatat di e2e/.tmp/emu-input.log.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const EMU_LOG = path.resolve("e2e/.tmp/emu-input.log");

function readLog(): string {
  try {
    return fs.readFileSync(EMU_LOG, "utf8");
  } catch {
    return "";
  }
}

test("D143: Emulator window — device list, Use + JPEG stream, input tap/button, close", async ({ page }) => {
  test.setTimeout(120_000);
  fs.rmSync(EMU_LOG, { force: true });

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`Emu ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  // Persona operator (Neo Yui) — tombol Emulator di header workspace.
  await page.getByRole("button", { name: "Neo Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  // 1. Buka floating window (bukan tab).
  await page.getByRole("button", { name: "Open the Android emulator window" }).click();
  const win = page.getByTestId("emulator-pip");
  await expect(win).toBeVisible();
  await expect(page.getByText("Fake Pixel 8")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/emulator-5554/)).toBeVisible();
  // D151: device remote (redroid) ikut daftar — auto adb connect di poll.
  await expect(page.getByText(/redroid:5555/)).toBeVisible();

  // 2. Use → subscribe → stream JPEG (PNG nyata, D165) terdecode ke kanvas.
  // (fake-adb men-list emulator-5554 lebih dulu — device redroid kedua.)
  await page.getByRole("button", { name: "Use", exact: true }).first().click();
  const canvas = page.getByRole("img", { name: "Emulator screen Fake Pixel 8" });
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(async () => canvas.evaluate((c: HTMLCanvasElement) => c.width), { timeout: 15_000 })
    .toBe(8);
  // D165: rasio render = rasio frame (8:14) — TIDAK ter-stretch (bug VPS:
  // ready tidak pernah terkirim → dims null → CSS 300x380 memaksa 720x1600).
  const boxRatio = await canvas.evaluate((c: HTMLCanvasElement) => {
    const b = c.getBoundingClientRect();
    return b.width / b.height;
  });
  expect(boxRatio).toBeGreaterThan(8 / 14 - 0.03);
  expect(boxRatio).toBeLessThan(8 / 14 + 0.03);
  // D165 verifikasi visual: ukuran 1 (auto) — rasio kotak kanvas = rasio frame.
  await win.screenshot({ path: "e2e/.tmp/emu-pip-size1.png" });

  // 3. Input: klik kanvas (tap) + tombol Home → adb input tercatat.
  // (posisi 5,5 aman dari pojok window; layar 1x1 → dinormalisasi 0,0)
  await canvas.click({ position: { x: 5, y: 5 } });
  await expect
    .poll(() => readLog(), { timeout: 15_000 })
    .toContain("adb -s emulator-5554 shell input tap 0 0");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect
    .poll(() => readLog(), { timeout: 15_000 })
    .toContain("adb -s emulator-5554 shell input keyevent 3");

  // 3b. D165: resize handle — drag kanan → lebar naik, tinggi ikut RASIO
  // (terkunci: rasio kotak kanvas tetap 8:14 setelah resize).
  const handle = page.getByRole("separator", { name: "Resize emulator window" });
  const hb = await handle.boundingBox();
  const before = await canvas.evaluate((c: HTMLCanvasElement) => {
    const b = c.getBoundingClientRect();
    return { w: b.width, h: b.height };
  });
  await page.mouse.move(hb!.x + hb!.width / 2, hb!.y + hb!.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb!.x + hb!.width / 2 + 60, hb!.y + hb!.height / 2, { steps: 6 });
  await page.mouse.up();
  const after = await canvas.evaluate((c: HTMLCanvasElement) => {
    const b = c.getBoundingClientRect();
    return { w: b.width, h: b.height };
  });
  expect(after.w).toBeGreaterThan(before.w + 40);
  expect(after.w / after.h).toBeGreaterThan(8 / 14 - 0.03);
  expect(after.w / after.h).toBeLessThan(8 / 14 + 0.03);
  // D165 verifikasi visual: ukuran 2 (setelah resize +60px) — rasio tetap.
  await win.screenshot({ path: "e2e/.tmp/emu-pip-size2.png" });

  // 4. Kembali ke daftar device + tutup window.
  await page.getByRole("button", { name: "Back to device list" }).click();
  await expect(page.getByText("Fake Pixel 8")).toBeVisible();
  await page.getByRole("button", { name: "Close the Emulator window" }).click();
  await expect(win).not.toBeVisible();
});

test("D144: add-on card — Settings > MCP & Tools shows emulator ready + Open Emulator", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`EmuAddOn ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Neo Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  // Settings → MCP & Tools → card add-on Android emulator.
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "MCP & Tools" }).click();
  const card = page.getByText("Android emulator", { exact: true });
  await expect(card).toBeVisible();
  // Env e2e memasang fake adb + fake emulator (AVD fake-pixel) + remote
  // container D151 (YUI_EMULATOR_REMOTE) → card status mode remote.
  await expect(page.getByText(/ready \(remote container redroid:5555, online\)/)).toBeVisible({ timeout: 15_000 });
  // D148: card GitHub CLI (add-on, env fake gh) ter-install + signed in.
  await expect(page.getByText("GitHub CLI", { exact: true })).toBeVisible();
  await expect(page.getByText(/gh version 2.0.0-test \(fake\) signed in/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Open Emulator" }).click();
  await expect(page.getByTestId("emulator-pip")).toBeVisible();
  await page.getByRole("button", { name: "Close the Emulator window" }).click();
  await expect(page.getByTestId("emulator-pip")).not.toBeVisible();
  await page.keyboard.press("Escape");
});

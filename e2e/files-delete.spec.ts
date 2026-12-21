// E2E D199: aksi per-file di tree tab Files — download + delete.
// - Download (endpoint artifact) → toast "downloaded".
// - Delete file teks → ConfirmDialog (catatan revisions) → toast deleted,
//   baris hilang dari tree.
// - Delete file biner (png) → dialog memperingatkan tidak bisa di-restore.
// File dibuat langsung via fs ke workspace e2e (pola files-tree.spec).
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

test("D199: download + delete per-file di tab Files", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(`FileAct ${Date.now()}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const pid = await page.evaluate(async (prefix: string) => {
    const r = await fetch("http://127.0.0.1:3291/api/projects");
    const j = (await r.json()) as { projects: { id: string; name: string }[] };
    const p = j.projects.find((x) => x.name.startsWith(prefix));
    return p?.id ?? "";
  }, "FileAct");
  expect(pid).toBeTruthy();

  const dir = path.join(WS, "projects", pid, "assets");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "notes.md"), "# probe notes\nold content\n");
  // biner asli (NUL) — jalur "tidak bisa di-restore dari revisi".
  fs.writeFileSync(path.join(dir, "probe-old.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02, 0x03]));

  await page.getByRole("button", { name: "Maestro Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  await page.getByRole("tab", { name: "Files" }).click();
  const rowMd = page.getByRole("button", { name: "notes.md" });
  await expect(rowMd).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "probe-old.png" })).toBeVisible();

  // 1. Download file teks (endpoint artifact, blob → anchor click).
  await rowMd.hover();
  await page.getByRole("button", { name: "Download notes.md", exact: true }).click();
  await expect(page.getByText("notes.md downloaded")).toBeVisible({ timeout: 15_000 });

  // 2. Delete file biner → dialog memperingatkan restore tidak mungkin.
  await page.getByRole("button", { name: "probe-old.png" }).hover();
  await page.getByRole("button", { name: "Delete probe-old.png", exact: true }).click();
  await expect(page.getByText("Delete file")).toBeVisible();
  await expect(page.getByText("Binary files cannot be restored from revisions")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("probe-old.png deleted")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "probe-old.png" })).toHaveCount(0);

  // 3. Delete file teks → snapshot revisi disebut jujur di toast.
  await rowMd.hover();
  await page.getByRole("button", { name: "Delete notes.md", exact: true }).click();
  await expect(page.getByText("The previous text content is snapshotted to revisions")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("notes.md deleted (previous version kept in revisions)")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "notes.md" })).toHaveCount(0);
  // folder assets kosong ikut terbuang (rmdir best-effort) → tidak ada baris assets.
  await expect(page.getByRole("button", { name: "assets", exact: true })).toHaveCount(0);
});

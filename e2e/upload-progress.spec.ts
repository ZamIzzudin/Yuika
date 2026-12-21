// E2E D183: upload progress — file besar (kasus user: .glb 31 MB) kini
// menampilkan status eksplisit: baris/bar progres + persen di tab Files dan
// chip composer Chat; error validasi (format) tampil jelas, bukan "diam".
// Delay via page.route: progress UI muncul deterministik (pct 0 di-set
// saat mulai; XHR onprogress menaikkan nilai saat jaringan mengirim).
import { expect, test } from "@playwright/test";
import { openProjectWithLead } from "./lib";

const API = "http://127.0.0.1:3291";

test("D183: Files tab - upload .glb menampilkan progress lalu file di tree", async ({ page, request }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

  const name = `Upload Prog D183 ${Date.now()}`;
  const r = await request.post(`${API}/api/projects`, { data: { name, description: "upload progress" } });
  const { project } = (await r.json()) as { project: { id: string } };

  // Perlambat request upload 900 ms — progress row pasti terlihat.
  await page.route("**/api/uploads*", async (route) => {
    await page.waitForTimeout(900);
    await route.continue();
  });

  await openProjectWithLead(page, name);
  await page.getByRole("tab", { name: "Files" }).click();

  // upload .glb (3D asset — kini format yang didukung, D183).
  await page
    .locator('label[title^="Upload files"] input[type=file]')
    .setInputFiles({
      name: "bot.glb",
      mimeType: "model/gltf-binary",
      buffer: Buffer.from("glTF-binary-dummy-payload-d183"),
    });

  // progress row: nama + persen + bar (0% di-set segera saat mulai).
  const prog = page.getByLabel("Upload progress");
  await expect(prog).toBeVisible({ timeout: 10_000 });
  await expect(prog).toContainText("Uploading bot.glb");

  // selesai: toast sukses + file muncul di tree.
  await expect(page.getByText(/bot\.glb uploaded, ask Poe Yui/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("tree").getByText("bot.glb").first()).toBeVisible({ timeout: 15_000 });

  expect(errors, errors.join("\n")).toEqual([]);
});

test("D183: Chat attach - chip progress, path tertanam, error format eksplisit", async ({ page, request }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

  const name = `Chat Attach D183 ${Date.now()}`;
  const r = await request.post(`${API}/api/projects`, { data: { name, description: "chat attach progress" } });
  const { project } = (await r.json()) as { project: { id: string } };

  await page.route("**/api/uploads*", async (route) => {
    await page.waitForTimeout(700);
    await route.continue();
  });

  await openProjectWithLead(page, name);

  // script jawaban mock untuk pesan (bukan topik test — cukup fallback).
  const mr = await request.post("http://127.0.0.1:3299/__script", {
    data: [{ text: "Reading the attached spec now." }],
  });
  expect(mr.ok()).toBeTruthy();

  // 1) attach dokumen valid: chip "Uploading" + persen muncul, lalu path.
  await page.locator('form input[type=file]').setInputFiles({
    name: "spec.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Spec\n\nD183 attach progress."),
  });
  const chip = page.getByLabel("Uploading spec.md");
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await expect(chip).toContainText("uploading");
  await expect(page.getByLabel("Attached spec.md")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Attached spec.md")).toContainText("uploads/");

  // 2) kirim: path lampiran tertanam ke pesan (D87).
  const ta = page.getByPlaceholder(/Describe a task|Reply to/);
  await ta.fill("read the attached spec");
  await ta.press("Enter");
  await expect(page.getByText("read the attached spec")).toBeVisible({ timeout: 30_000 });

  // 3) error format: file tak didukung → chip "upload failed" (bukan diam).
  await page.locator('form input[type=file]').setInputFiles({
    name: "virus.exe",
    mimeType: "application/x-msdownload",
    buffer: Buffer.from("MZ-dummy"),
  });
  const errChip = page.getByLabel("Upload failed virus.exe");
  await expect(errChip).toBeVisible({ timeout: 20_000 });
  await expect(errChip).toContainText("upload failed");
  // tooltip span membawa pesan API lengkap (format tidak didukung).
  await expect(errChip.locator("span[title]")).toHaveAttribute(
    "title",
    /unsupported format/,
  );

  const fatal = errors.filter((e) => !/favicon|net::ERR/.test(e));
  expect(fatal, fatal.join("\n")).toEqual([]);
});

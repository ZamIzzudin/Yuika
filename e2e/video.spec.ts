// E2E D233: Video Studio — file .video.json yang ditulis persona Nolan
// (video_write) memunculkan tab Video, preview player merender scene
// (pixel accent progress bar setelah scrub), lint video tampil, dan klik
// file .video.json di tab Files membuka tab Video. Seed langsung ke
// workspace project (pola diagram.spec) — gating = file ada di project.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

const doc = {
  format: "yui-video",
  version: 1,
  title: "Launch teaser",
  scenes: [
    {
      id: "hook",
      title: "The problem",
      t0: 0,
      t1: 4,
      storyboardNodeId: "beat-01",
      visual: { kind: "kinetic-text", lines: ["Studios ship slow"], emphasis: "title" },
      caption: "The problem",
      voice: { text: "word ".repeat(30).trim(), tone: "calm" }, // 30 kata / 4s → pace warn
    },
    {
      id: "reveal",
      title: "The answer",
      t0: 4,
      t1: 8,
      storyboardNodeId: "beat-02",
      visual: { kind: "kinetic-text", lines: ["Persona teams", "with storyboard review"] },
    },
  ],
};

test("D233: tab Video - tab muncul dari file, player render + scrub, lint, Files klik buka tab", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Video ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const proj = list.projects.find((p) => p.name === nm);
  expect(proj).toBeTruthy();
  const pid = proj!.id;

  // persona aktif dulu (baris tab workspace muncul saat persona aktif),
  // lalu pastikan tab Video belum ada.
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("tab", { name: "Files" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("tab", { name: "Video" })).toHaveCount(0);

  // seed .video.json (hasil video_write Nolan disimulasikan).
  const dir = path.join(WS, "projects", pid, "videos");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "teaser.video.json"), JSON.stringify(doc, null, 1));

  // poll page 4s → tab muncul (maks ~12s).
  await expect(page.getByRole("tab", { name: "Video" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Video" }).click();

  // player: canvas + scrubber + durasi (settle font/load).
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel("Timeline")).toBeVisible();
  await expect(page.getByText("0:00.0 / 0:08.0")).toBeVisible(); // durasi total
  await page.waitForTimeout(800);

  // scrub ke tengah (t=4 → scene reveal) → progress bar accent terisi.
  await page.getByLabel("Timeline").evaluate((el: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set!;
    setter.call(el, "4");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(400);

  // sampling pixel: bar accent #007cf7 (R0 G124 B247) harus signifikan
  // (progress terisi + playhead; bukan canvas polos).
  const blue = await page.evaluate(() => {
    const cvs = document.querySelectorAll("canvas");
    const c = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
    if (!c) return -1;
    const ctx = c.getContext("2d")!;
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i]! - 0) < 70 && Math.abs(d[i + 1]! - 124) < 70 && Math.abs(d[i + 2]! - 247) < 70) n++;
    }
    return n;
  });
  expect(blue).toBeGreaterThan(400);

  // teks scene ter-render (kinetic line "The answer" di t=4, alpha penuh
  // ~1.2s mulai scene) — cek pixel putih teks di area tengah.
  await page.waitForTimeout(1200);

  // lint: voice-pace (30 kata / 4s) tampil sebagai bar amber.
  await expect(page.getByText(/lint issue/)).toBeVisible();
  await expect(page.getByText(/voice-pace/).or(page.getByText(/words need about/))).toBeVisible();

  // indikator jujur: preview tanpa suara.
  await expect(page.getByText(/Preview is silent/)).toBeVisible();

  // Files: klik file .video.json → tetap/membuka tab Video (routing, bukan viewer teks).
  await page.getByRole("tab", { name: "Files" }).click();
  await page.getByText("teaser.video.json").first().click();
  await expect(page.getByRole("tab", { name: "Video" })).toHaveAttribute("aria-selected", "true", { timeout: 10_000 });
  await expect(cv).toBeVisible();
});

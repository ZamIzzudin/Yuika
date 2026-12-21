// E2E D184: vision attach - lampiran gambar di chat jadi context nyata:
// blok gambar sampai ke provider dan turn dirutekan ke MODEL VISION
// terpisah (YUI_VISION_* di playwright.config, model mock-vision).
// Assert via mock provider /__last: request terakhir membawa model
// vision + 1 blok image_url data URL.
import { expect, test } from "@playwright/test";
import { openProjectWithLead } from "./lib";

const API = "http://127.0.0.1:3291";
const MOCK = "http://127.0.0.1:3299";

test("D184: Chat attach PNG - vision model menerima blok gambar", async ({ page, request }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

  const name = `Vision D184 ${Date.now()}`;
  const r = await request.post(`${API}/api/projects`, { data: { name, description: "vision attach" } });
  const { project } = (await r.json()) as { project: { id: string } };

  await openProjectWithLead(page, name);

  // PNG kecil valid (header + payload) - file picker menerima (accept D184).
  const png = Buffer.from(
    "89504e470d0a1a0a0000000d494844520000000100000001080600000" +
      "01f15c4890000000d49444154789c626001000000ffff030000060005",
    "hex",
  );
  await page.locator("form input[type=file]").setInputFiles({
    name: "shot.png",
    mimeType: "image/png",
    buffer: png,
  });
  const chip = page.getByLabel("Uploading shot.png");
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel("Attached shot.png")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Attached shot.png")).toContainText("uploads/");

  // script jawaban mock, kirim pesan ber-lampiran.
  const mr = await request.post(`${MOCK}/__script`, { data: [{ text: "I can see the screenshot." }] });
  expect(mr.ok()).toBeTruthy();
  const ta = page.getByPlaceholder(/Describe a task|Reply to/);
  await ta.fill("what is in this image");
  await ta.press("Enter");
  await expect(page.getByText("I can see the screenshot.")).toBeVisible({ timeout: 30_000 });

  // inti test: request terakhir ke mock = model VISION + 1 blok image.
  const last = (await (await request.get(`${MOCK}/__last`)).json()) as {
    model: string | null;
    images: number;
    imageMimes: string[];
  };
  expect(last.model).toBe("mock-vision");
  expect(last.images).toBe(1);
  expect(last.imageMimes[0]).toBe("image/png");

  const fatal = errors.filter((e) => !/favicon|net::ERR/.test(e));
  expect(fatal, fatal.join("\n")).toEqual([]);
});

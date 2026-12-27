// E2E D172: Diagram Maker — file .diagram.json yang ditulis persona
// (diagram_write) memunculkan tab Diagram, canvas read-only merender
// node (chart bar = pixel accent), export PNG mengunduh, dan klik file
// diagram di tab Files membuka tab Diagram (bukan viewer teks).
// Seed file langsung ke workspace project (pola files-tree) TANPA sesi —
// tab Diagram tidak terikat persona (gating = file ada di project).
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WS = "e2e/.tmp/ws";

const doc = {
  format: "yui-diagram",
  version: 1,
  title: "TTS landscape",
  size: { w: 1200, h: 700 },
  nodes: [
    { id: "kpi", type: "metric", x: 40, y: 40, w: 220, h: 120, value: "3.4x", label: "market growth", delta: "+240%" },
    { id: "bar", type: "chart", x: 300, y: 40, w: 420, h: 260, title: "Vendor share", chartKind: "bar", categories: ["A", "B", "C", "D"], series: [{ name: "share", values: [12, 30, 8, 22] }] },
    { id: "txt", type: "text", x: 40, y: 200, w: 220, h: 120, title: "Takeaway", text: "On-device TTS rising fast across vendors." },
    { id: "go", type: "shape", x: 800, y: 80, w: 160, h: 90, shapeKind: "diamond", label: "build or buy" },
  ],
  edges: [
    { from: "kpi", to: "go", label: "implies" },
    { from: "txt", to: "go", kind: "dashed" },
  ],
};

test("D172: tab Diagram - tab muncul dari file, canvas render, export PNG, Files klik buka tab", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `Diagram ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  // pid via API (pola files-tree.spec).
  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const proj = list.projects.find((p) => p.name === nm);
  expect(proj).toBeTruthy();
  const pid = proj!.id;

  // SEBELUM seed: aktifkan persona dulu (baris tab workspace hanya muncul
  // saat persona aktif), lalu pastikan tab Diagram belum ada.
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("tab", { name: "Files" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("tab", { name: "Diagram" })).toHaveCount(0);

  // seed .diagram.json (hasil diagram_write persona disimulasikan).
  const dir = path.join(WS, "projects", pid, "reports");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "research.diagram.json"), JSON.stringify(doc, null, 1));

  // poll page 4s → tab muncul (maks ~10s).
  await expect(page.getByRole("tab", { name: "Diagram" })).toBeVisible({ timeout: 12_000 });

  // buka tab → canvas merender (fit otomatis; font + settle).
  await page.getByRole("tab", { name: "Diagram" }).click();
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1200);

  // sampling: bar chart pakai accent #007cf7 (R0 G124 B247) — pastikan
  // pixel biru signifikan (bar ter-render, bukan canvas polos).
  const blue = await page.evaluate(() => {
    const cvs = document.querySelectorAll("canvas");
    const c = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
    if (!c) return -1;
    const ctx = c.getContext("2d")!;
    const W = c.width;
    const H = c.height;
    const d = ctx.getImageData(0, 0, W, H).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i]! - 0) < 70 && Math.abs(d[i + 1]! - 124) < 70 && Math.abs(d[i + 2]! - 247) < 70) n++;
    }
    return n;
  });
  expect(blue).toBeGreaterThan(400);

  // D177: metric stack — urutan label(gray)→value(white)→delta(blue)
  // + GAP value→delta cukup lega (delta tidak menempel value).
  const metric = await page.evaluate(() => {
    const cvs = document.querySelectorAll("canvas");
    const c = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
    if (!c) return { err: -1 };
    const ctx = c.getContext("2d")!;
    const vw = c.clientWidth;
    const vh = c.clientHeight;
    const s = Math.min((vw - 56) / 1200, (vh - 56) / 700, 1);
    const ox = (vw - 1200 * s) / 2;
    const oy = (vh - 700 * s) / 2;
    const sx = Math.round(ox + 40 * s);
    const sy = Math.round(oy + 40 * s);
    const sw = Math.round(220 * s);
    const sh = Math.round(120 * s);
    const d = ctx.getImageData(sx, sy, sw, sh).data;
    let firstGray = -1;
    let firstWhite = -1;
    let lastWhite = -1;
    let firstBlue = -1;
    for (let y = 0; y < sh; y++) {
      let gray = 0;
      let white = 0;
      let blue = 0;
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const r = d[i]!;
        const g = d[i + 1]!;
        const b = d[i + 2]!;
        if (r > 240 && g > 240 && b > 240) white++;
        else if (Math.abs(r - 106) < 30 && Math.abs(g - 106) < 30 && Math.abs(b - 106) < 30) gray++;
        else if (Math.abs(r - 91) < 70 && Math.abs(g - 164) < 90 && b > g && g > r) blue++;
      }
      if (gray >= 8 && firstGray < 0) firstGray = y;
      if (white >= 25) {
        if (firstWhite < 0) firstWhite = y;
        lastWhite = y;
      }
      if (blue >= 4 && firstBlue < 0) firstBlue = y;
    }
    return { firstGray, firstWhite, lastWhite, firstBlue, s };
  });
  expect(metric).toHaveProperty("firstWhite");
  const mt = metric as { firstGray: number; firstWhite: number; lastWhite: number; firstBlue: number };
  expect(mt.firstGray).toBeGreaterThan(0);
  expect(mt.firstGray).toBeLessThan(mt.firstWhite);
  expect(mt.firstBlue).toBeGreaterThan(mt.lastWhite);
  // gap lega: >= 8 baris (≈ 8 world px) antara bawah value dan atas delta.
  expect(mt.firstBlue - mt.lastWhite).toBeGreaterThanOrEqual(8);

  // Export PNG → unduhan + toast (nama = slug judul).
  const dlPromise = page.waitForEvent("download", { timeout: 20_000 });
  await page.getByRole("button", { name: "Export PNG" }).click();
  const dl = await dlPromise;
  expect(dl.suggestedFilename()).toBe("tts-landscape.png");
  await expect(page.getByText("Exported tts-landscape.png")).toBeVisible({ timeout: 10_000 });

  // Files: klik file .diagram.json → kembali ke tab Diagram (bukan teks).
  await page.getByRole("tab", { name: "Files" }).click();
  await expect(page.getByText("research.diagram.json").first()).toBeVisible({ timeout: 10_000 });
  await page.getByText("research.diagram.json").first().click();
  await expect(page.getByRole("button", { name: "Export PNG" })).toBeVisible({ timeout: 10_000 });
  await expect(cv).toBeVisible();
});

// E2E D172 (tool nyata): persona memanggil diagram_write melalui loop
// sesi (mock provider toolCalls) → file mendarat di PROJECT workspace
// (ctx.workspacePath, bukan root global) → tab Diagram muncul via poll
// + canvas merender + artifact file terlihat di tab Files.
test("D172: diagram_write via sesi → file di project + tab Diagram + canvas", async ({ page, request }) => {
  test.setTimeout(120_000);
  const MOCK = "http://127.0.0.1:3299";
  const doc2 = {
    format: "yui-diagram",
    version: 1,
    title: "Flow build",
    size: { w: 900, h: 520 },
    nodes: [
      { id: "a", type: "shape", x: 60, y: 60, w: 150, h: 80, shapeKind: "circle", label: "start" },
      { id: "b", type: "shape", x: 320, y: 60, w: 170, h: 90, shapeKind: "diamond", label: "gate" },
      { id: "m", type: "metric", x: 560, y: 50, w: 200, h: 110, value: "92%", label: "pass rate" },
      { id: "c", type: "chart", x: 60, y: 220, w: 300, h: 200, chartKind: "line", series: [{ values: [4, 9, 6, 14, 11] }] },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "b", to: "m", label: "approved" },
    ],
  };
  const r = await request.post(`${MOCK}/__script`, {
    data: [
      { toolCalls: [{ id: "call_d172", name: "diagram_write", args: { path: "reports/flow.diagram.json", doc: doc2 } }] },
      { text: "Diagram created: flow build." },
    ],
  });
  expect(r.ok()).toBeTruthy();

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `DiagramTool ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  // persona toolset menyertakan diagram_write → turn 1 = tool call.
  const ta = page.getByPlaceholder(/Describe a task/);
  await ta.click();
  await ta.fill("buat diagram alur build");
  await ta.press("Enter");
  await expect(page.getByText("Diagram created: flow build.")).toBeVisible({ timeout: 30_000 });

  // file mendarat di project (tab Diagram muncul via poll ≤ ~10s).
  await expect(page.getByRole("tab", { name: "Diagram" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Diagram" }).click();
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1200);

  // canvas merender: garis chart accent + teks label diamond.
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
  expect(blue).toBeGreaterThan(150);

  // artifact file terlihat di tab Files (bukti root = project).
  await page.getByRole("tab", { name: "Files" }).click();
  await expect(page.getByText("flow.diagram.json").first()).toBeVisible({ timeout: 10_000 });
});

// E2E D174: Diagram Maker v2 — auto-layout flow-lr (tanpa x/y), chart
// waterfall (delta hijau) + timeline (bar accent), legend + subtitle, dan
// LINT bar amber utk dokumen bermasalah (node overlap) — sesi tidak
// dibutuhkan (seed file langsung; gating = file ada).
test("D174: v2 flow-lr + waterfall/timeline/legend + lint bar overlap", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `DiagramV2 ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const pid = list.projects.find((p) => p.name === nm)!.id;

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  // file A: v2 bersih — layout flow-lr TANPA x/y + waterfall + timeline.
  const docA = {
    format: "yui-diagram",
    version: 2,
    title: "Revenue quality 2026",
    subtitle: "internal ledger, Rp M",
    footer: "source: finance export",
    size: { w: 1100, h: 780 },
    layout: { algorithm: "flow-lr", spacing: 70 },
    nodes: [
      { id: "start", type: "shape", shapeKind: "circle", label: "FY25" },
      { id: "bridge", type: "chart", w: 440, h: 300, title: "Revenue bridge", chartKind: "waterfall", unit: "Rp M", showValues: true, categories: ["FY25", "users", "pricing", "churn", "FY26 total"], series: [{ name: "revenue", values: [412, 150, 60, -24, 598] }] },
      { id: "plan", type: "timeline", w: 460, h: 300, title: "FY27 plan", unit: "month", rows: [{ label: "pricing v2", start: 1, end: 6, progress: 40, milestones: [{ at: 6, label: "GA", kind: "milestone" }] }] },
    ],
    edges: [
      { from: "start", to: "bridge", rel: "leads" },
      { from: "bridge", to: "plan", rel: "contributes", routing: "ortho" },
    ],
    legend: { items: [{ label: "positive", color: "#3dd68c" }, { label: "negative", color: "#f26d6d" }] },
    annotations: [{ text: "pricing gain in enterprise tier", target: "bridge", kind: "insight" }],
  };
  // file B: overlap dua node → lint bar amber.
  const docB = {
    format: "yui-diagram",
    version: 2,
    title: "Broken",
    size: { w: 900, h: 600 },
    nodes: [
      { id: "a", type: "text", x: 40, y: 80, w: 300, h: 120, text: "first" },
      { id: "b", type: "text", x: 80, y: 100, w: 300, h: 120, text: "second" },
    ],
    edges: [{ from: "a", to: "b", label: "jammed" }],
  };
  const dir = path.join(WS, "projects", pid, "reports");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "a-clean.diagram.json"), JSON.stringify(docA, null, 1));
  fs.writeFileSync(path.join(dir, "b-overlap.diagram.json"), JSON.stringify(docB, null, 1));

  await expect(page.getByRole("tab", { name: "Diagram" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Diagram" }).click();
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1400);

  // file default (a-*) terpilih: waterfall = delta hijau #3dd68c signifikan
  // + timeline/metric accent biru + TIDAK ada lint bar (doc bersih).
  const { green, blue } = await page.evaluate(() => {
    const cvs = document.querySelectorAll("canvas");
    const c = cvs[cvs.length - 1] as HTMLCanvasElement | undefined;
    if (!c) return { green: -1, blue: -1 };
    const ctx = c.getContext("2d")!;
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let g = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i]! - 61) < 60 && Math.abs(d[i + 1]! - 214) < 60 && Math.abs(d[i + 2]! - 140) < 60) g++;
      if (Math.abs(d[i]! - 0) < 70 && Math.abs(d[i + 1]! - 124) < 70 && Math.abs(d[i + 2]! - 247) < 70) b++;
    }
    return { green: g, blue: b };
  });
  expect(green).toBeGreaterThan(120); // waterfall delta up
  expect(blue).toBeGreaterThan(200); // timeline bars + start/total bars + edges
  await expect(page.getByText(/Nodes overlap/)).toHaveCount(0);

  // pindah ke file overlap → bar lint amber memunculkan pesan actionable.
  await page.getByRole("button", { name: "JSON" }).click();
  const srcPanel = page.getByTestId("diagram-source");
  await expect(srcPanel).toBeVisible();
  // D177: sheet punya kelas reveal (slide + fade), bukan muncul mendadak.
  await expect(srcPanel).toHaveClass(/diagram-sheet-in/);
  // pretty-printed: properti ter-indent, bukan JSON compact sebaris.
  await expect(srcPanel).toContainText('\n  "title": "Revenue quality 2026"'.trim());
  await expect(srcPanel).toContainText('"chartKind": "waterfall"');
  const dl = page.waitForEvent("download");
  await srcPanel.getByRole("button", { name: "Download" }).click();
  const d = await dl;
  expect(d.suggestedFilename()).toBe("a-clean.diagram.json");
  await srcPanel.getByRole("button", { name: "Close source" }).click();
  await expect(srcPanel).toHaveCount(0);

  // D176: annotation = hover TOOLTIP (bukan callout selalu-tampil yang
  // bisa menimpa/kepotong). Kursor di tengah canvas = node chart bridge
  // (fit memusatkan konten) → tooltip berisi teks annotation.
  const cbx = await cv.boundingBox();
  await page.mouse.move(cbx.x + cbx.width / 2, cbx.y + cbx.height / 2);
  const tip = page.getByTestId("diagram-tooltip");
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("INSIGHT");
  await expect(tip).toContainText("pricing gain in enterprise tier");
  // menjauh dari node ber-annotation → tooltip hilang.
  await page.mouse.move(cbx.x + 12, cbx.y + 12);
  await expect(tip).toHaveCount(0);

  await page.getByLabel("Diagram file").selectOption("reports/b-overlap.diagram.json");
  await expect(page.getByText(/Nodes overlap: a, b/)).toBeVisible({ timeout: 10_000 });
  // file invalid → tombol JSON tetap bisa (raw apa adanya, utk debug).
});
// E2E D229: seleksi node diagram (click single, Shift+click toggle,
// Shift+drag marquee multi) + Attach to chat → chip composer.
const doc229 = {
  format: "yui-diagram",
  version: 1,
  title: "Selection demo",
  size: { w: 1200, h: 700 },
  nodes: [
    { id: "kpi", type: "metric", x: 40, y: 40, w: 220, h: 120, value: "3.4x", label: "growth" },
    { id: "bar", type: "chart", x: 320, y: 40, w: 420, h: 260, title: "Share", chartKind: "bar", categories: ["A", "B", "C"], series: [{ values: [12, 30, 8] }] },
    { id: "txt", type: "text", x: 40, y: 220, w: 220, h: 120, title: "Take", text: "Rising fast." },
    { id: "go", type: "shape", x: 800, y: 80, w: 160, h: 90, shapeKind: "diamond", label: "decide" },
  ],
  edges: [],
};

test("D229: seleksi node (click/Shift+click/marquee) + attach ke chat", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");

  const nm = `Diagram Sel ${Date.now()}`;
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  // pid via API (pola D172).
  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const proj = list.projects.find((p) => p.name === nm);
  expect(proj).toBeTruthy();

  // persona aktif dulu (workspace tabs + composer chat butuh sesi).
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  // seed diagram (manual x/y supaya posisi node deterministik).
  const dir = path.join(WS, "projects", proj!.id, "reports");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "sel.diagram.json"), JSON.stringify(doc229, null, 1));

  await expect(page.getByRole("tab", { name: "Diagram" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Diagram" }).click();
  const cv = page.locator("canvas").last();
  await expect(cv).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1200);

  // world→screen: replikasi diagramFit (pad 28, cap scale 1).
  const box = await cv.boundingBox();
  expect(box).toBeTruthy();
  const pad = 28;
  const sc = Math.min((box!.width - pad * 2) / doc229.size.w, (box!.height - pad * 2) / doc229.size.h, 1);
  const ox = (box!.width - doc229.size.w * sc) / 2;
  const oy = (box!.height - doc229.size.h * sc) / 2;
  const nodeCenter = (id: string) => {
    const n = doc229.nodes.find((x) => x.id === id)!;
    return { x: box!.x + ox + (n.x + n.w / 2) * sc, y: box!.y + oy + (n.y + n.h / 2) * sc };
  };
  const world = (wx: number, wy: number) => ({ x: box!.x + ox + wx * sc, y: box!.y + oy + wy * sc });

  // click polos di node → single select.
  const sel = page.getByTestId("diagram-sel-count");
  const kpi = nodeCenter("kpi");
  await page.mouse.click(kpi.x, kpi.y);
  await expect(sel).toHaveText("1 selected");

  // click kosong → clear.
  const empty = world(8, 660);
  await page.mouse.click(empty.x, empty.y);
  await expect(sel).toHaveCount(0);

  // Shift+click dua node → toggle bertambah.
  await page.keyboard.down("Shift");
  await page.mouse.click(kpi.x, kpi.y);
  const bar = nodeCenter("bar");
  await page.mouse.click(bar.x, bar.y);
  await page.keyboard.up("Shift");
  await expect(sel).toHaveText("2 selected");

  // Shift+drag marquee mencakup semua node → 4 selected.
  const m0 = world(5, 5);
  const m1 = world(1150, 400);
  await page.keyboard.down("Shift");
  await page.mouse.move(m0.x, m0.y);
  await page.mouse.down();
  await page.mouse.move(m1.x, m1.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(sel).toHaveText("4 selected");

  // attach → pindah ke chat + chip + toast.
  const chip = page.getByText(/sel\.diagram\.json/);
  await expect(page.getByTestId("diagram-attach")).toBeVisible();
  await page.getByTestId("diagram-attach").click();
  await expect(page.getByText("4 nodes attached to chat")).toBeVisible({ timeout: 10_000 });
  // composer chat kembali (main tab) + chip attach tampil.
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 15_000 });
  await expect(chip.first()).toBeVisible({ timeout: 10_000 });

  // chip bisa dibuang (X per chip).
  await page.getByRole("button", { name: /Remove diagram nodes/ }).click();
  await expect(chip.first()).toHaveCount(0);
});
// E2E D230: progressive delivery — persona menulis diagram di path sama
// DUA KALI dalam satu turn (draft overlap → perbaikan); tab Diagram harus
// me-render ulang mid-turn (bukan jebret final di akhir). Jendela 12s
// (delayMs script ke-2) = waktu user memantau draft bertahap.
test("D230: re-write path sama mid-turn → tab Diagram reload bertahap", async ({ page, request }) => {
  test.setTimeout(150_000);
  const MOCK = "http://127.0.0.1:3299";
  const v1 = {
    format: "yui-diagram",
    version: 1,
    title: "Staged demo",
    size: { w: 800, h: 480 },
    nodes: [
      { id: "a", type: "shape", x: 100, y: 100, w: 150, h: 80, shapeKind: "rect", label: "draft a" },
      { id: "b", type: "shape", x: 130, y: 120, w: 150, h: 80, shapeKind: "rect", label: "draft b" },
    ],
    edges: [],
  };
  const v2 = {
    ...v1,
    nodes: [
      v1.nodes[0]!,
      { ...v1.nodes[1]!, x: 420, y: 100 },
    ],
  };
  const r = await request.post(`${MOCK}/__script`, {
    data: [
      {
        text: "Stage 1/2: draft skeleton (two nodes).",
        toolCalls: [
          { id: "call_d230a", name: "diagram_write", args: { path: "reports/staged.diagram.json", doc: v1 } },
        ],
      },
      // jendela pemantauan: 12s sebelum tahap 2 dikirim.
      {
        delayMs: 12_000,
        text: "Stage 2/2: layout fixed.",
        toolCalls: [
          { id: "call_d230b", name: "diagram_write", args: { path: "reports/staged.diagram.json", doc: v2 } },
        ],
      },
      { text: "Staged diagram complete: two visible saves." },
    ],
  });
  expect(r.ok()).toBeTruthy();

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `DiagramStaged ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  // MID-TURN: kirim lalu buka tab Diagram saat draft pertama muncul.
  const ta = page.getByPlaceholder(/Describe a task/);
  await ta.click();
  await ta.fill("buat diagram bertahap");
  await ta.press("Enter");
  await expect(page.getByText("Stage 1/2: draft skeleton (two nodes).")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("tab", { name: "Diagram" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Diagram" }).click();

  // draft v1 terlihat: bar lint overlap (bukti tahap 1 LIVE, bukan final).
  const lint = page.locator("div.bg-warn-soft");
  await expect(lint).toContainText(/Nodes overlap: a, b/, { timeout: 15_000 });

  // tahap 2 (setelah jendela 12s) → file di-rewrite → tab reload →
  // bar lint hilang + turn selesai. (Chat kolom tetap ter-mount tapi
  // tersembunyi saat tab Diagram aktif → assert attached, bukan visible.)
  const finalMsg = page.getByText("Staged diagram complete: two visible saves.");
  await expect(finalMsg).toBeAttached({ timeout: 40_000 });
  await expect(lint).toHaveCount(0, { timeout: 25_000 });
});

// E2E D242: Export CSV — doc dengan chart bar + table → download
// <file>-data.csv berisi header series; Print/PDF → iframe print
// ter-render (data-printed, dialog milik browser).
test("D242: Export CSV data + Print/PDF dari toolbar Diagram", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `CsvExp ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const pid = list.projects.find((p) => p.name === nm)!.id;

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  // seed: 1 chart (categories+series) + 1 table → CSV dua seksi.
  const dir = path.join(WS, "projects", pid, "reports");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "share.diagram.json"),
    JSON.stringify(
      {
        format: "yui-diagram",
        version: 1,
        title: "Share report",
        size: { w: 900, h: 500 },
        nodes: [
          {
            id: "bar",
            type: "chart",
            x: 40,
            y: 40,
            w: 420,
            h: 260,
            title: "Vendor share",
            chartKind: "bar",
            categories: ["Alpha", "Beta"],
            series: [{ name: "share", values: [12, 30] }],
          },
          {
            id: "tb",
            type: "table",
            x: 480,
            y: 40,
            w: 380,
            h: 160,
            title: "Notes",
            columns: ["vendor", "note"],
            rows: [["Alpha", "stable, fast"]],
          },
        ],
      },
      null,
      1,
    ),
  );

  await expect(page.getByRole("tab", { name: "Diagram" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Diagram" }).click();
  await expect(page.locator("canvas").last()).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(800);

  // Export CSV → download + isi dua seksi (chart + table).
  const dlPromise = page.waitForEvent("download", { timeout: 20_000 });
  await page.getByRole("button", { name: "Export CSV" }).click();
  const dl = await dlPromise;
  expect(dl.suggestedFilename()).toBe("share-data.csv");
  const file = await dl.path();
  const content = file ? fs.readFileSync(file, "utf8") : "";
  expect(content).toContain("category,share\r\nAlpha,12\r\nBeta,30");
  expect(content).toContain('# node "Notes"');
  expect(content).toContain('vendor,note\r\nAlpha,"stable, fast"');
  await expect(page.getByText(/Exported share-data\.csv \(2 data nodes\)/)).toBeVisible();

  // Print/PDF → iframe preview terpasang + print dipanggil (flag jujur).
  await page.getByRole("button", { name: "Print or save as PDF" }).click();
  await expect(page.locator('iframe[aria-label="Diagram print preview"]')).toHaveAttribute("data-printed", "1", {
    timeout: 10_000,
  });
});

// E2E D243: view filter read-only — drill-down sheet data node terpilih:
// anak group → baris "In group" + Collapse (anak lenyap dari hit-test,
// expand kembali), chart → chip series toggle (legend filter), banner
// "View filtered", dan INVARIANT export: CSV tetap membawa series yang
// disembunyikan di view (export = doc pristine, paritas D229).
test("D243: view filter - collapse group + series hide + export pristine", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const nm = `ViewF ${Date.now()}`;
  await page.getByPlaceholder("Project Name").fill(nm);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const API = "http://127.0.0.1:3291";
  const list = (await (await page.request.get(`${API}/api/projects`)).json()) as {
    projects: { id: string; name: string }[];
  };
  const pid = list.projects.find((p) => p.name === nm)!.id;

  await page.getByRole("button", { name: "Picasso Yui", exact: true }).click();
  await page.getByRole("button", { name: "Start Session" }).click();
  await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

  const d243 = {
    format: "yui-diagram",
    version: 1,
    title: "View filter doc",
    size: { w: 1100, h: 620 },
    nodes: [
      { id: "g1", type: "group", label: "Research", children: ["n1", "n2"] },
      { id: "n1", type: "text", x: 40, y: 60, w: 220, h: 110, title: "Sources", text: "five vendors scanned" },
      { id: "n2", type: "text", x: 300, y: 60, w: 220, h: 110, title: "Synthesis", text: "three lead" },
      { id: "n3", type: "text", x: 560, y: 60, w: 220, h: 110, title: "Outside", text: "control" },
      {
        id: "ch",
        type: "chart",
        x: 120,
        y: 260,
        w: 460,
        h: 280,
        title: "Vendor share",
        chartKind: "bar",
        categories: ["Alpha", "Beta"],
        series: [
          { name: "A", values: [12, 30] },
          { name: "B", values: [8, 22] },
        ],
      },
    ],
    edges: [{ from: "n1", to: "n2" }],
  };
  const dir = path.join(WS, "projects", pid, "reports");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "viewf.diagram.json"), JSON.stringify(d243, null, 1));

  await expect(page.getByRole("tab", { name: "Diagram" })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("tab", { name: "Diagram" }).click();
  const cv = page.locator('canvas[aria-label="Diagram preview (read only)"]');
  await expect(cv).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(900);

  // posisi klik (pola D229: fit otomatis → world→screen).
  const box = await cv.boundingBox();
  const sc = Math.min((box!.width - 56) / d243.size.w, (box!.height - 56) / d243.size.h, 1);
  const ox = (box!.width - d243.size.w * sc) / 2;
  const oy = (box!.height - d243.size.h * sc) / 2;
  const nodeCenter = (id: string) => {
    const n = d243.nodes.find((x) => x.id === id)!;
    return { x: box!.x + ox + (n.x + n.w / 2) * sc, y: box!.y + oy + (n.y + n.h / 2) * sc };
  };

  // pilih anak group → sheet data → baris "In group: Research".
  const n1 = nodeCenter("n1");
  await page.mouse.click(n1.x, n1.y);
  await expect(page.getByTestId("diagram-sel-count")).toHaveText("1 selected");
  await page.getByTestId("diagram-data-toggle").click();
  const sheet = page.getByTestId("diagram-data");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Sources")).toBeVisible();
  await expect(sheet.getByText("Research")).toBeVisible();

  // Collapse → banner + node anak hilang dari render (auto-fit ulang
  // membuat koordinat klik basi — bukti jujur: data-node-count canvas).
  await sheet.getByRole("button", { name: "Collapse", exact: true }).click();
  const banner = page.getByTestId("diagram-view-filter");
  await expect(banner).toBeVisible();
  await expect(banner.getByText(/1 group collapsed/)).toBeVisible();
  await expect(cv).toHaveAttribute("data-node-count", "3");

  // Expand via chip group di banner (anak tersembunyi tak bisa dipilih
  // lagi — jalan keluarnya ada di banner, bukan sheet).
  await page.getByRole("button", { name: "Expand group Research" }).click();
  await expect(banner).toHaveCount(0);
  await expect(cv).toHaveAttribute("data-node-count", "5");

  // Chart: sembunyikan series B (chip toggle) → banner 1 series hidden.
  // Canvas menyusut saat sheet terbuka → ukur ulang box + transform fit.
  await page.waitForTimeout(400);
  const box2 = await cv.boundingBox();
  const sc2 = Math.min((box2!.width - 56) / d243.size.w, (box2!.height - 56) / d243.size.h, 1);
  const ox2 = (box2!.width - d243.size.w * sc2) / 2;
  const oy2 = (box2!.height - d243.size.h * sc2) / 2;
  const chN = d243.nodes.find((x) => x.id === "ch")!;
  const ch = { x: box2!.x + ox2 + (chN.x + chN.w / 2) * sc2, y: box2!.y + oy2 + (chN.y + chN.h / 2) * sc2 };
  await page.mouse.click(ch.x, ch.y);
  await expect(page.getByTestId("diagram-sel-count")).toHaveText("1 selected");
  await expect(sheet.getByText("Series visibility")).toBeVisible();
  const chipB = sheet.getByRole("button", { name: "B" });
  await expect(chipB).toHaveAttribute("aria-pressed", "true");
  await chipB.click();
  await expect(chipB).toHaveAttribute("aria-pressed", "false");
  await expect(banner.getByText(/1 series hidden/)).toBeVisible();

  // INVARIANT: export CSV tetap pristine — series B masuk file walau
  // disembunyikan di view (view filter tidak pernah bocor ke export).
  const dlPromise = page.waitForEvent("download", { timeout: 20_000 });
  await page.getByRole("button", { name: "Export CSV" }).click();
  const dl = await dlPromise;
  expect(dl.suggestedFilename()).toBe("viewf-data.csv");
  const file = await dl.path();
  const content = file ? fs.readFileSync(file, "utf8") : "";
  expect(content).toContain("category,A,B");
  expect(content).toContain("Alpha,12,8");

  // Reset view → banner hilang, chip B kembali terlihat.
  await banner.getByRole("button", { name: "Reset" }).click();
  await expect(banner).toHaveCount(0);
  await expect(chipB).toHaveAttribute("aria-pressed", "true");
});

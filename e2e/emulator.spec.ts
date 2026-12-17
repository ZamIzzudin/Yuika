// D142: tab Emulator (konsep tapflow dijahit ke Yuika, tanpa dashboard
// tapflow). Mock relay tapflow (subset protokol: agents:listed, session
// lifecycle, stream JPEG ber-envelope TFFE, input) berjalan in-process;
// tab konek ke ws://localhost:3410 via localStorage override.
import { expect, test } from "@playwright/test";
import { WebSocketServer, type WebSocket } from "ws";

const PORT = 3410;

// JPEG 1x1 putih valid (untuk jalur stream JPEG viewer).
const JPEG_1x1 = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==",
  "base64",
);

function envelope(codecFlag: number, payload: Buffer): Buffer {
  const head = Buffer.alloc(22);
  head.write("TFFE", 0, "binary");
  head[4] = 1;
  head[5] = codecFlag;
  head.writeBigUInt64BE(BigInt(Date.now() - 5), 6);
  head.writeBigUInt64BE(BigInt(Date.now()), 14);
  return Buffer.concat([head, payload]);
}

interface MockState {
  inputs: string[];
  boots: number;
}

test("D142: tab Emulator — device list, boot + stream JPEG, input touch/button, watch read-only", async ({ page }) => {
  test.setTimeout(120_000);
  const state: MockState = { inputs: [], boots: 0 };

  const wss = new WebSocketServer({ port: PORT });
  const streams = new Map<WebSocket, NodeJS.Timeout>();
  wss.on("connection", (ws: WebSocket) => {
    ws.on("message", (raw: unknown) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }
      const sid = String(msg.sessionId ?? "s1");
      switch (msg.type) {
        case "agents:list":
          ws.send(
            JSON.stringify({
              type: "agents:listed",
              sessions: [
                {
                  agentName: "yuika-dev-mac",
                  platform: "darwin",
                  devices: [
                    {
                      id: "pixel-8",
                      name: "Pixel 8 API 34",
                      platform: "android",
                      status: "shutdown",
                      osVersion: "14",
                      sessionId: "sess-android",
                      busy: false,
                    },
                    {
                      id: "iphone-15",
                      name: "iPhone 15",
                      platform: "ios",
                      status: "booted",
                      osVersion: "18.2",
                      sessionId: "sess-ios",
                      busy: true,
                      holder: { kind: "mcp", label: "Neo Yui" },
                    },
                  ],
                },
              ],
            }),
          );
          break;
        case "session:start":
          ws.send(JSON.stringify({ type: "session:joined", sessionId: sid, capabilities: [] }));
          break;
        case "watch:start":
          ws.send(JSON.stringify({ type: "session:joined", sessionId: sid, capabilities: [] }));
          streams.set(
            ws,
            setInterval(() => {
              if (ws.readyState === ws.OPEN) ws.send(envelope(0x00, JPEG_1x1));
            }, 150),
          );
          break;
        case "device:boot": {
          state.boots++;
          ws.send(JSON.stringify({ type: "device:booting", sessionId: sid }));
          ws.send(JSON.stringify({ type: "device:ready", sessionId: sid, payload: { deviceId: "pixel-8", cold: true } }));
          streams.set(
            ws,
            setInterval(() => {
              if (ws.readyState === ws.OPEN) ws.send(envelope(0x00, JPEG_1x1));
            }, 150),
          );
          break;
        }
        case "device:shutdown":
          break;
        default:
          if (String(msg.type).startsWith("input:")) state.inputs.push(String(msg.type));
          break;
      }
    });
    ws.on("close", () => {
      const t = streams.get(ws);
      if (t) clearInterval(t);
      streams.delete(ws);
    });
  });

  try {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/");
    // Relay URL override SEBELUM app load (hook membaca localStorage saat mount).
    await page.evaluate((port: number) => localStorage.setItem("yuika.tapflowUrl", `ws://localhost:${port}`), PORT);
    await page.reload();

    await page.getByRole("button", { name: "New project" }).click();
    await page.getByPlaceholder("Project Name").fill(`Emulator ${Date.now()}`);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    // Tab Emulator digate persona operator/coder → pilih Neo Yui (operator).
    await page.getByRole("button", { name: "Neo Yui", exact: true }).click();
    await page.getByRole("button", { name: "Start Session" }).click();
    await expect(page.getByPlaceholder(/Describe a task/)).toBeVisible({ timeout: 30_000 });

    await page.getByRole("tab", { name: "Emulator" }).click();

    // 1. Daftar device dari mock relay (dua device, satu dipegang agent).
    await expect(page.getByText("Pixel 8 API 34")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("iPhone 15")).toBeVisible();
    await expect(page.getByText(/agent: Neo Yui/)).toBeVisible();

    // 2. Use → boot → ready → stream JPEG tergambar ke kanvas.
    await page.getByRole("button", { name: "Use" }).click();
    await expect(page.getByRole("status")).toContainText("Ready", { timeout: 15_000 });
    const canvas = page.getByRole("img", { name: "Emulator screen Pixel 8 API 34" });
    await expect(canvas).toBeVisible();
    // frame 1x1 JPEG didecode → canvas di-resize 1x1 (bukan default 300x150).
    await expect
      .poll(async () => canvas.evaluate((c: HTMLCanvasElement) => c.width), { timeout: 10_000 })
      .toBe(1);

    // 3. Input: klik kanvas (touch start/end) + tombol Home (input:button).
    await canvas.click({ position: { x: 0, y: 0 } });
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect
      .poll(() => state.inputs.join(","), { timeout: 10_000 })
      .toContain("input:touch:start");
    expect(state.inputs).toContain("input:touch:end");
    expect(state.inputs).toContain("input:button");

    // 4. Watch sesi agent (read-only).
    await page.getByRole("button", { name: "Devices" }).click();
    await expect(page.getByText("Pixel 8 API 34")).toBeVisible();
    await page.getByRole("button", { name: "Watch" }).click();
    await expect(page.getByText(/read-only \(agent driving\)/)).toBeVisible({ timeout: 15_000 });

    expect(state.boots).toBe(1);
  } finally {
    for (const [ws, t] of streams) {
      clearInterval(t);
      ws.close();
    }
    wss.close();
    await new Promise((r) => setTimeout(r, 300));
  }
});

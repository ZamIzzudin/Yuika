// @yuika/core, D143: emulator_* tools — kontrol device Android Yuika-native
// (embedded, konsep CDP browser_*). Persona QA (Watson) dan operator (Neo)
// menguji aplikasi mobile di emulator yang SAMA dengan yang user lihat di
// floating window Emulator. Tanpa MCP, tanpa proses eksternal.
//
// Catatan risiko: install/launch menulis ke device emulator lokal (sandbox
// device, bukan host); boot/shutdown emulator hanya AVD milik mesin lokal.
import { z } from "zod";
import { registry, type ToolContext, type ToolResult } from "../registry.js";
import { getEmulator } from "../emulator/manager.js";
import { listAvds, swipe } from "../emulator/adb.js";

const deviceId = z.string().min(1).describe("device id (adb serial) from emulator_list_devices");

export function registerEmulatorTools(): void {
  const emu = () => getEmulator();
  const actorOf = (ctx: ToolContext): string => ctx.personaId ?? "agent";

/** D163: tool yang MENGEMUDI device (tap/screenshot/install/launch/…)
 * memancarkan emulator.state "streaming" → bubble "Open Emulator" di chat
 * user (konsep yang sama dengan screen.state browser). Dulu hanya
 * emulator_boot yang memancarkan — QA persona via tool lain (laporan user:
 * "tidak ada card untuk melihat emulator dijalankan") → kartu tak pernah
 * muncul. Bubble web di-update di tempat, tidak menumpuk. */
function emitLive(ctx: ToolContext, deviceId: string): void {
  if (!ctx.projectId) return;
  ctx.emit({
    type: "emulator.state",
    projectId: ctx.projectId,
    personaId: actorOf(ctx),
    status: "streaming",
    deviceId,
    avd: null,
    holder: actorOf(ctx),
  });
}

  const ok = (result: unknown): ToolResult => ({ result });
  const fail = (e: unknown): ToolResult => ({
    isError: true,
    result: { error: e instanceof Error ? e.message : String(e) },
  });

  registry.register({
    name: "emulator_list_devices",
    description:
      "List Android devices (emulators) attached to this machine, their state, who is driving (holder), plus available AVDs that can be booted. Read-only. Call this first.",
    parameters: z.object({}),
    handler: async (): Promise<ToolResult> => {
      try {
        const [devices, avds] = await Promise.all([emu().devices(), emu().avds()]);
        return ok({
          devices: devices.map((d) => ({
            id: d.id,
            name: d.name,
            state: d.state,
            holder: d.holder,
            streaming: d.streaming,
          })),
          avds,
          hint: "boot an avd with emulator_boot, then drive it with emulator_tap / emulator_type_text; the user can watch everything in the Emulator window.",
        });
      } catch (e) {
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_boot",
    description:
      "Boot an Android AVD headless (no window on this machine; the screen streams to the Yuika Emulator window). Waits until the system is fully booted. AVD names come from emulator_list_devices.",
    parameters: z.object({ avd: z.string().min(1).max(80).describe("AVD name, e.g. Pixel_8_API_34") }),
    handler: async (args: { avd: string }, ctx): Promise<ToolResult> => {
      try {
        const names = await listAvds();
        if (!names.includes(args.avd)) {
          if (names.length === 0) {
            return fail(
              new Error(
                "no AVDs on this machine. If the Android SDK is not set up yet, tell the user to run the Emulator setup card (Settings > MCP & Tools) once, then retry",
              ),
            );
          }
          return fail(new Error(`AVD '${args.avd}' not found. Available: ${names.join(", ")}`));
        }
        if (ctx.projectId)
          ctx.emit({
            type: "emulator.state",
            projectId: ctx.projectId,
            personaId: actorOf(ctx),
            status: "booting",
            deviceId: "pending",
            avd: args.avd,
            holder: actorOf(ctx),
          });
        const serial = await emu().boot(args.avd);
        if (ctx.projectId)
          ctx.emit({
            type: "emulator.state",
            projectId: ctx.projectId,
            personaId: actorOf(ctx),
            status: "streaming",
            deviceId: serial,
            avd: args.avd,
            holder: actorOf(ctx),
          });
        return ok({ booted: args.avd, hint: "call emulator_list_devices to get the device id" });
      } catch (e) {
        if (ctx.projectId)
          ctx.emit({
            type: "emulator.state",
            projectId: ctx.projectId,
            personaId: actorOf(ctx),
            status: "failed",
            deviceId: "pending",
            avd: args.avd,
            holder: actorOf(ctx),
          });
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_shutdown",
    description: "Shut down an emulator device (stops the stream too). Physical devices are refused; unplug those instead.",
    parameters: z.object({ deviceId }),
    handler: async (args: { deviceId: string }, ctx): Promise<ToolResult> => {
      try {
        await emu().shutdown(args.deviceId);
        if (ctx.projectId)
          ctx.emit({
            type: "emulator.state",
            projectId: ctx.projectId,
            personaId: actorOf(ctx),
            status: "stopped",
            deviceId: args.deviceId,
            avd: null,
            holder: actorOf(ctx),
          });
        return ok({ shutDown: args.deviceId });
      } catch (e) {
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_install_app",
    description:
      "Install an APK on the device. Use the path of an APK downloaded into the project (e.g. a Codemagic build fetched via run_command). Installs with -r (replace, keep data).",
    parameters: z.object({
      deviceId,
      apkPath: z.string().min(1).max(400).describe("absolute or project-relative path to the .apk file"),
    }),
    handler: async (args: { deviceId: string; apkPath: string }, ctx): Promise<ToolResult> => {
      try {
        emitLive(ctx, args.deviceId);
        const out = await emu().install(args.deviceId, args.apkPath, actorOf(ctx));
        return ok({ installed: args.apkPath, output: out.slice(-400) });
      } catch (e) {
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_launch_app",
    description: "Launch an installed app by package name (resolves the launcher activity automatically, e.g. com.example.app).",
    parameters: z.object({
      deviceId,
      packageName: z.string().min(1).max(200),
    }),
    handler: async (args: { deviceId: string; packageName: string }, ctx): Promise<ToolResult> => {
      try {
        emitLive(ctx, args.deviceId);
        const out = await emu().launch(args.deviceId, args.packageName, actorOf(ctx));
        return ok({ launched: args.packageName, output: out.slice(-300) });
      } catch (e) {
        return fail(e);
      }
    },
  });

  const needDevice = async (id: string): Promise<void> => {
    const devices = await emu().devices();
    const d = devices.find((x) => x.id === id);
    if (!d) throw new Error(`device '${id}' not found; call emulator_list_devices`);
    if (d.state !== "device") throw new Error(`device '${id}' is ${d.state}, not ready`);
  };

  registry.register({
    name: "emulator_tap",
    description:
      "Tap the device screen at pixel coordinates (top-left origin). Get meaningful coordinates from emulator_ui_tree bounds or emulator_screenshot. The user sees the tap live in the Emulator window.",
    parameters: z.object({
      deviceId,
      x: z.number().int().min(0),
      y: z.number().int().min(0),
    }),
    handler: async (args: { deviceId: string; x: number; y: number }, ctx): Promise<ToolResult> => {
      try {
        await needDevice(args.deviceId);
        emitLive(ctx, args.deviceId);
        const dim = emu().dimensions(args.deviceId);
        emu().input(
          { type: "input", deviceId: args.deviceId, action: "touchstart", x: args.x, y: args.y },
          actorOf(ctx),
        );
        emu().input(
          { type: "input", deviceId: args.deviceId, action: "touchend", x: args.x, y: args.y },
          actorOf(ctx),
        );
        return ok({ tapped: [args.x, args.y], screen: dim });
      } catch (e) {
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_swipe",
    description: "Swipe from (x1,y1) to (x2,y2) over durationMs (default 300). Use for scrolling lists.",
    parameters: z.object({
      deviceId,
      x1: z.number().int().min(0),
      y1: z.number().int().min(0),
      x2: z.number().int().min(0),
      y2: z.number().int().min(0),
      durationMs: z.number().int().min(50).max(3000).optional(),
    }),
    handler: async (args: { deviceId: string; x1: number; y1: number; x2: number; y2: number; durationMs?: number }, ctx): Promise<ToolResult> => {
      try {
        await needDevice(args.deviceId);
        emitLive(ctx, args.deviceId);
        await swipe(args.deviceId, args.x1, args.y1, args.x2, args.y2, args.durationMs ?? 300);
        return ok({ swiped: [args.x1, args.y1, "to", args.x2, args.y2] });
      } catch (e) {
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_type_text",
    description: "Type text into the focused field (sends via device input). Focus a field with emulator_tap first.",
    parameters: z.object({
      deviceId,
      text: z.string().min(1).max(500),
    }),
    handler: async (args: { deviceId: string; text: string }, ctx): Promise<ToolResult> => {
      try {
        await needDevice(args.deviceId);
        emitLive(ctx, args.deviceId);
        emu().input({ type: "input", deviceId: args.deviceId, action: "type", text: args.text }, actorOf(ctx));
        return ok({ typed: args.text });
      } catch (e) {
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_press_key",
    description: "Press a key: enter, backspace, tab, escape, delete, arrowup, arrowdown, arrowleft, arrowright, home, back.",
    parameters: z.object({
      deviceId,
      key: z.enum(["enter", "backspace", "tab", "escape", "delete", "arrowup", "arrowdown", "arrowleft", "arrowright", "home", "back"]),
    }),
    handler: async (args: { deviceId: string; key: string }, ctx): Promise<ToolResult> => {
      try {
        await needDevice(args.deviceId);
        emitLive(ctx, args.deviceId);
        emu().input({ type: "input", deviceId: args.deviceId, action: "key", code: args.key }, actorOf(ctx));
        return ok({ pressed: args.key });
      } catch (e) {
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_screenshot",
    description:
      "Take a PNG screenshot of the device screen and save it into the project. Returns the file path. Use it to visually verify the app state after actions.",
    parameters: z.object({ deviceId }),
    handler: async (args: { deviceId: string }, ctx): Promise<ToolResult> => {
      try {
        await needDevice(args.deviceId);
        emitLive(ctx, args.deviceId);
        const png = await emu().screenshot(args.deviceId);
        if (!ctx.workspacePath) throw new Error("emulator_screenshot needs an active project");
        const fs = await import("node:fs");
        const path = await import("node:path");
        const dir = path.join(ctx.workspacePath, "reports");
        fs.mkdirSync(dir, { recursive: true });
        // D165: adb `screencap -p` = PNG — ekstensi & note jujur (dulu .jpg).
        const file = path.join(dir, `emu-${args.deviceId.replace(/[^a-z0-9-]/gi, "")}-${Date.now()}.png`);
        fs.writeFileSync(file, png);
        return ok({ saved: path.relative(ctx.workspacePath, file), bytes: png.length, note: "PNG screenshot written under reports/" });
      } catch (e) {
        return fail(e);
      }
    },
  });

  registry.register({
    name: "emulator_ui_tree",
    description:
      "Dump the device UI hierarchy (uiautomator): visible elements with text/description, bounds [left,top][right,bottom], clickable, resource-id. Use bounds to compute tap coordinates and to assert what is on screen.",
    parameters: z.object({ deviceId }),
    handler: async (args: { deviceId: string }, ctx): Promise<ToolResult> => {
      try {
        await needDevice(args.deviceId);
        emitLive(ctx, args.deviceId);
        const els = await emu().uiTree(args.deviceId);
        return ok({ elements: els.slice(0, 200), total: els.length });
      } catch (e) {
        return fail(e);
      }
    },
  });
}

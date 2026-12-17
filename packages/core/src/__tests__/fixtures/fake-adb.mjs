// Fake adb untuk test emulator Yuika (unit + e2e). Meniru subset perintah
// adb yang dipakai packages/core/src/emulator/adb.ts, TERMASUK server
// scrcpy palsu di belakang `adb forward` (header meta 76 byte + paket
// 12-byte-framed CONFIG/KEY_FRAME + socket kontrol perekam input).
// Env:
//   FAKE_ADB_LOG    — file log semua perintah + kontrol binary (assertions)
//   FAKE_ADB_SERIAL — serial device yang dilist (default emulator-5554)
//   FAKE_ADB_JPEG   — path file JPEG yang di-emit screencap (default 1x1)
import net from "node:net";
import { spawn } from "node:child_process";
import fs from "node:fs";

const LOG = process.env.FAKE_ADB_LOG;
const SERIAL = process.env.FAKE_ADB_SERIAL ?? "emulator-5554";
// State connect lintas spawn: file (pola fake-gh state) — setiap adb() call
// spawn proses fake baru, variabel in-process tidak bertahan.
const STATE = process.env.FAKE_ADB_STATE;
function readState() {
  if (!STATE) return null;
  try { return fs.readFileSync(STATE, "utf8").trim() || null; } catch { return null; }
}
function writeState(v) {
  if (!STATE) return;
  try { v ? fs.writeFileSync(STATE, v) : fs.rmSync(STATE, { force: true }); } catch { }
}

const JPEG_1x1 = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==",
  "base64",
);

function log(line) {
  if (!LOG) return;
  try {
    fs.appendFileSync(LOG, line + "\n");
  } catch {
    /* noop */
  }
}

function logBinary(tag, buf) {
  if (!LOG) return;
  try {
    fs.appendFileSync(LOG, `${tag} ${buf.toString("hex")}\n`);
  } catch {
    /* noop */
  }
}

/** stdout + exit aman (callback flush, process.exit tidak memotong write). */
function outThen(buf, code = 0) {
  process.stdout.write(buf, () => process.exit(code));
  // fallback bila callback tidak terpanggil (stream pipe)
  setTimeout(() => process.exit(code), 500).unref?.();
}

const servers = new Map(); // port → net.Server

function startFakeScrcpy(port, scid) {
  // return server utk error listener
  if (servers.has(port)) return;
  let videoSent = false;
  const server = net.createServer((socket) => {
    if (!videoSent) {
      videoSent = true;
      // ── socket VIDEO: header meta 76 byte + paket ber-frame ──
      const head = Buffer.alloc(76);
      Buffer.from("Fake Pixel 8").copy(head, 0);
      Buffer.from("h264").copy(head, 64);
      head.writeUInt32BE(320, 68);
      head.writeUInt32BE(480, 72);
      socket.write(head);
      const packet = (flagsHi, payload) => {
        const p = Buffer.alloc(12 + payload.length);
        p.writeUInt32BE(flagsHi, 0);
        p.writeUInt32BE(payload.length, 8);
        payload.copy(p, 12);
        socket.write(p);
      };
      // CONFIG (SPS+PPS palsu) → agent menahan sampai IDR berikutnya
      packet(0x80000000, Buffer.from([0x67, 0x64, 0x00, 0x1f, 0xac, 0xd9, 0x40, 0x50, 0x05, 0xbb, 0x01, 0x6c, 0x80, 0x00, 0x00, 0x03, 0x00, 0x80, 0x00, 0x00, 0x1e, 0x07, 0x8c, 0x18, 0xcb]));
      packet(0x80000000, Buffer.from([0x68, 0xeb, 0xec, 0xb2, 0x2c]));
      // IDR (KEY_FRAME) — access unit yang membawa parameter sets
      packet(0x40000000, Buffer.alloc(200, 0x65));
      // P-frame berkala supaya stream hidup
      const timer = setInterval(() => {
        if (!socket.destroyed) packet(0x00000000, Buffer.alloc(60, 0x41));
      }, 400);
      socket.on("close", () => clearInterval(timer));
    } else {
      // ── socket KONTROL: parse stream biner (TCP bisa menggabung record
      // dalam satu chunk — pecah per protokol seperti scrcpy server asli):
      // type 0 INJECT_KEYCODE (14 B), type 2 INJECT_TOUCH_EVENT (32 B),
      // type 17 RESET_VIDEO (1 B) — lainnya dipotong 1 B best-effort.
      let pending = Buffer.alloc(0);
      socket.on("data", (buf) => {
        log(`ctrl-chunk ${buf.length}b first=${buf[0]}`);
        pending = Buffer.concat([pending, buf]);
        for (;;) {
          if (pending.length === 0) break;
          const type = pending[0];
          const len = type === 0 ? 14 : type === 2 ? 32 : 1;
          if (pending.length < len) break;
          logBinary("scrcpy-control", pending.subarray(0, len));
          pending = pending.subarray(len);
        }
      });
    }
  });
  server.listen(port, "127.0.0.1");
  servers.set(port, server);
  log(`fake-scrcpy listening tcp:${port} scid=${scid}`);
  return server;
}

function jpegBody() {
  const p = process.env.FAKE_ADB_JPEG;
  if (p && fs.existsSync(p)) return fs.readFileSync(p);
  return JPEG_1x1;
}

const args = process.argv.slice(2);
log(`adb ${args.join(" ")}`);

process.on("SIGTERM", () => process.exit(0));

if (args[0] === "--serve") {
  const port = Number(args[1] ?? "0");
  const srv = startFakeScrcpy(port, args[2] ?? "0000");
  srv.on("error", (e) => { log(`serve error: ${e.message}`); process.exit(1); });
  setTimeout(() => process.exit(0), 25_000); // keep-alive + self-exit pendek (hindari stale)
} else if (args[0] === "devices") {
  // D151: remote serial (redroid-style host:port) ditampilkan bila di-set /
  // sudah pernah di-connect di process ini (state in-proses).
  const remote = process.env.FAKE_ADB_REMOTE ?? readState();
  const lines = [`${SERIAL}\tdevice usb:1-1 product:sdk_gphone64_x86_64 model:Fake_Pixel_8 device:emu64xa`];
  if (remote) lines.push(`${remote}\tdevice product:redroid_model model:Redroid_Container device:generic`);
  outThen(`List of devices attached\n${lines.join("\n")}\n\n`);
} else if (args[0] === "connect") {
  // D151: adb connect host:port — ok bila target sama dengan remote ekspresit
  // (FAKE_ADB_REMOTE / YUI_EMULATOR_REMOTE); selain itu refused.
  const target = args[1] ?? "";
  const want = process.env.FAKE_ADB_REMOTE ?? process.env.YUI_EMULATOR_REMOTE ?? "127.0.0.1:5555";
  if (target && (target === want || want.includes(target) || target.startsWith("127.0.0.1"))) {
    writeState(target);
    outThen(`connected to ${target}\n`);
  } else {
    outThen(`cannot connect to ${target}: Connection refused\n`, 1);
  }
} else if (args[0] === "disconnect") {
  writeState(null);
  outThen(`disconnected ${args[1] ?? ""}\n`);
} else if (args[0] === "-s") {
  const rest = args.slice(2);
  if (rest[0] === "shell") {
    const cmdline = rest.slice(1).join(" ");
    if (cmdline.startsWith("CLASSPATH=")) {
      // app_process scrcpy-server: hidup sampai di-kill parent (stop())
      const scidMatch = cmdline.match(/scid=([0-9a-f]+)/);
      log(`scrcpy-server started scid=${scidMatch ? scidMatch[1] : "0000"}`);
      setInterval(() => {}, 60_000); // keep-alive
    } else if (rest[1] === "getprop") {
      outThen(rest[2] === "sys.boot_completed" ? "1\n" : "\n");
    } else if (rest[1] === "wm" && rest[2] === "size") {
      outThen("Physical size: 320x480\n");
    } else if (rest[1] === "uiautomator") {
      outThen("UI hierchary dumped to: /sdcard/uidump.xml\n");
    } else if (rest[1] === "cat") {
      outThen(
        `<?xml version='1.0'?><hierarchy><node text="Sign in" content-desc="" bounds="[0,100][320,160]" clickable="true" resource-id="com.example:id/signin"/><node text="" content-desc="Password field" bounds="[0,200][320,260]" clickable="false" resource-id="com.example:id/pass"/></hierarchy>`,
      );
    } else if (rest[1] === "monkey") {
      outThen("Events injected: 1\n");
    } else {
      // input tap/swipe/text/keyevent, am start, dll → sukses diam
      process.exit(0);
    }
  } else if (rest[0] === "exec-out" && rest[1] === "screencap") {
    outThen(jpegBody());
  } else if (rest[0] === "forward") {
    if (rest[1] === "--remove") {
      const port = Number(String(rest[2]).replace("tcp:", ""));
      const s = servers.get(port);
      if (s) {
        s.close();
        servers.delete(port);
        log(`forward removed tcp:${port}`);
      }
      process.exit(0);
    }
    const port = Number(String(rest[1] ?? "").replace("tcp:", ""));
    const name = rest[2] ?? "";
    const scidMatch = String(name).match(/scrcpy_([0-9a-f]+)/);
    const scid = scidMatch ? scidMatch[1] : "0000";
    // daemon-lite: server TCP hidup di child detached (mirip adb server
    // yang memegang forward); child self-exit 120 dtk.
    spawn(process.execPath, [process.argv[1], "--serve", String(port), scid], {
      detached: true,
      stdio: "ignore",
      env: { ...process.env },
    }).unref();
    process.exit(0);
  } else if (rest[0] === "emu" && rest[1] === "kill") {
    log(`emu kill ${args[1]}`);
    process.exit(0);
  } else if (rest[0] === "install") {
    outThen("Success\n");
  } else {
    process.exit(0);
  }
} else {
  // perintah tak dikenal → sukses kosong
  process.exit(0);
}

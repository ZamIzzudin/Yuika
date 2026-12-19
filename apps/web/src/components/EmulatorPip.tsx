"use client";

// D143: floating window Emulator — konsep browser PIP (ScreenPip) tapi
// ukuran JATUH ke rasio layar device (fixed, tidak bisa di-resize bebas):
// window = device frame yang di-scale agar muat viewport. Device picker
// ada DI DALAM window (bukan tab): daftar device adb + AVD.
// Konek ke API Yuika sendiri (WS /api/emulator/stream), bukan relay luar.
// Persona (Watson/Neo/Hiro) mengemudikan device yang SAMA via tools
// emulator_* — yang mereka lakukan terlihat live di sini (holder badge).
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowsClockwise, ArrowLeft, HouseLine, Stop } from "@phosphor-icons/react";
import { API_BASE, authTokenQuery } from "@/lib/api";
import { EmulatorDecoder } from "./emulatorDecoder";
import type { EmuDeviceInfo, EmuAvd, EmuServerMsg } from "@yuika/core/emulator";

/** Skala maksimum window relatif viewport. */
const MAX_W = 420;
const MAX_H_SHARE = 0.68;

type Phase = "picker" | "device";

interface DeviceRow extends EmuDeviceInfo {
  avdRunning?: boolean;
}

export function EmulatorPip({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>("picker");
  const [connected, setConnected] = useState(false);
  const [rows, setRows] = useState<DeviceRow[]>([]);
  const [avds, setAvds] = useState<EmuAvd[]>([]);
  const [active, setActive] = useState<DeviceRow | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  // D165: dims dari FRAME (decoder onSize — h264 displayWidth / bitmap PNG/JPEG).
  // Sumber rasio utama; ready dims jadi fallback kedua → canvas tak pernah stretch.
  const [frameDims, setFrameDims] = useState<{ width: number; height: number } | null>(null);
  // D165: lebar window pilihan user (resize handle; rasio terkunci otomatis).
  const [pipW, setPipW] = useState<number | null>(null);
  const [codec, setCodec] = useState<"h264" | "jpeg" | null>(null);
  const [status, setStatus] = useState("");
  const [watchOnly, setWatchOnly] = useState(false);
  const [holder, setHolder] = useState<string | null>(null);
  const [fps, setFps] = useState(0);
  const [booting, setBooting] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [retry, setRetry] = useState(0);
  const [vpH, setVpH] = useState(0);

  useEffect(() => {
    const upd = (): void => setVpH(window.innerHeight);
    upd();
    window.addEventListener("resize", upd);
    return () => window.removeEventListener("resize", upd);
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoderRef = useRef<EmulatorDecoder | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const activeRef = useRef<DeviceRow | null>(null);
  const modeRef = useRef<"use" | "watch">("use");
  const seenKeyframe = useRef(false);
  // D163: auto-connect — saat bubble "Open Emulator" dibuka user dan hanya
  // ada SATU device hidup, langsung masuk stream (tidak paksa pilih manual).
  // Sekali saja per window: user yang sengaja back ke picker tidak di-auto lagi.
  const autoPicked = useRef(false);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    modeRef.current = watchOnly ? "watch" : "use";
  }, [watchOnly]);

  // Same-origin deploy (NEXT_PUBLIC_API_BASE="") → resolve ke origin
  // halaman; WebSocket butuh URL absolute ws(s)://.
  const wsBase = (API_BASE || (typeof window === "undefined" ? "" : window.location.origin)).replace(/^http/, "ws");
  const wsUrl = `${wsBase}/api/emulator/stream?1=1${authTokenQuery()}`;

  const send = useCallback((msg: Record<string, unknown>): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  // ── koneksi WS + lifecycle ───────────────────────────────────────────
  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ws = new WebSocket(wsUrl);
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setStatus("");
      const d = activeRef.current;
      if (d && phase === "device") {
        send({ type: "subscribe", deviceId: d.id, mode: modeRef.current });
      }
    };

    ws.onmessage = (ev: MessageEvent) => {
      if (typeof ev.data === "string") {
        let msg: EmuServerMsg;
        try {
          msg = JSON.parse(ev.data) as EmuServerMsg;
        } catch {
          return;
        }
        handleJson(msg);
        return;
      }
      handleBinary(ev.data as ArrayBuffer);
    };

    const handleBinary = (buf: ArrayBuffer): void => {
      const d = activeRef.current;
      if (!d || phase !== "device") return;
      const view = new DataView(buf);
      if (view.getUint8(5)! & 0x04) return; // audio (v1: skip)
      const isH264 = (view.getUint8(5)! & 0x01) !== 0;
      const isKey = (view.getUint8(5)! & 0x02) !== 0;
      // join mid-GOP: buang P-frame sebelum keyframe pertama
      if (isH264 && !seenKeyframe.current && !isKey) return;
      if (isKey) seenKeyframe.current = true;
      if (!decoderRef.current && canvasRef.current) {
        decoderRef.current = new EmulatorDecoder(canvasRef.current, (w, h) =>
          setFrameDims((prev) => (prev && prev.width === w && prev.height === h ? prev : { width: w, height: h })),
        );
      }
      decoderRef.current?.handleFrame({
        codec: isH264 ? 1 : 0,
        keyframe: isKey,
        capturedAt: 0,
        relayedAt: 0,
        body: new Uint8Array(buf, 22),
      });
    };

    const handleJson = (msg: EmuServerMsg): void => {
      switch (msg.type) {
        case "devices": {
          const list = msg.devices.map((d) => ({ ...d, platform: "android" as const }));
          setRows(list);
          setAvds(msg.avds);
          const cur = activeRef.current;
          if (cur) {
            const now = list.find((d) => d.id === cur.id);
            if (now) setHolder(now.holder);
          } else if (
            !autoPicked.current &&
            phase === "picker" &&
            list.filter((d) => d.state === "device").length === 1
          ) {
            autoPicked.current = true;
            connectDevice(list.find((d) => d.state === "device")!, "use");
          }
          break;
        }
        case "ready":
          setDims({ width: msg.width, height: msg.height });
          setCodec(msg.codec);
          setStatus("");
          break;
        case "stream-end":
          setStatus("Stream ended");
          break;
        case "boot-error":
          setBooting(null);
          setStatus(`Boot failed: ${msg.message}`);
          break;
        case "error":
          setStatus(msg.message);
          break;
        default:
          break;
      }
    };

    ws.onclose = () => {
      setConnected(false);
      if (!closed) timer = setTimeout(() => setRetry((k) => k + 1), 2000);
    };
    ws.onerror = () => {
      setStatus("Cannot reach the Yuika API");
    };

    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      try {
        ws.close();
      } catch {
        /* noop */
      }
      if (wsRef.current === ws) wsRef.current = null;
    };
  }, [wsUrl, retry, phase, send]);

  // fps meter
  useEffect(() => {
    const id = setInterval(() => setFps(decoderRef.current?.lastFps ?? 0), 1000);
    return () => {
      clearInterval(id);
      decoderRef.current?.close();
      decoderRef.current = null;
    };
  }, []);

  // ── aksi device ──────────────────────────────────────────────────────
  const connectDevice = (d: DeviceRow, mode: "use" | "watch"): void => {
    decoderRef.current?.close();
    decoderRef.current = null;
    seenKeyframe.current = false;
    setActive(d);
    setWatchOnly(mode === "watch");
    setPhase("device");
    setStatus(mode === "watch" ? "Watching (read-only)" : "Connecting...");
    send({ type: "subscribe", deviceId: d.id, mode });
  };

  const bootAvd = (avd: string): void => {
    setBooting(avd);
    setStatus(`Booting ${avd}...`);
    void fetch(`${API_BASE}/api/emulator/boot`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(authHeaders()) },
      body: JSON.stringify({ avd }),
    })
      .then((r) => {
        if (!r.ok) throw new Error(`boot failed (${r.status})`);
        setBooting(null);
        setStatus(`${avd} booted`);
      })
      .catch((e: unknown) => {
        setBooting(null);
        setStatus(e instanceof Error ? e.message : String(e));
      });
  };

  const stopDevice = (d: DeviceRow): void => {
    void fetch(`${API_BASE}/api/emulator/shutdown`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(authHeaders()) },
      body: JSON.stringify({ deviceId: d.id }),
    }).catch(() => {});
    if (activeRef.current?.id === d.id) backToPicker();
  };

  const backToPicker = (): void => {
    const d = activeRef.current;
    if (d) send({ type: "unsubscribe", deviceId: d.id });
    setActive(null);
    setPhase("picker");
    setDims(null);
    setCodec(null);
    setStatus("");
    decoderRef.current?.close();
    decoderRef.current = null;
  };

  // ── input (px koordinat, dinormalisasi dari canvas) ───────────────────
  const canInput = phase === "device" && !watchOnly;

  const pointOf = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const d = activeRef.current;
    if (!d) return null;
    // D165: dims FRAME dulu (persis apa yang tergambar di kanvas), lalu
    // dims "ready", lalu dims intrinsik kanvas — input tetap akurat walau
    // pesan ready terlambat/tidak sama sekali.
    const cw = (frameDims ?? dims)?.width || e.currentTarget.width || 0;
    const ch = (frameDims ?? dims)?.height || e.currentTarget.height || 0;
    if (cw <= 0 || ch <= 0) return null;
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - r.left) / r.width) * cw),
      y: Math.round(((e.clientY - r.top) / r.height) * ch),
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!canInput) return;
    const p = pointOf(e);
    if (!p) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    send({ type: "input", deviceId: active!.id, action: "touchstart", ...p });
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!canInput || e.buttons === 0) return;
    const p = pointOf(e);
    if (!p) return;
    send({ type: "input", deviceId: active!.id, action: "touchmove", ...p });
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!canInput) return;
    const p = pointOf(e);
    if (!p) return;
    send({ type: "input", deviceId: active!.id, action: "touchend", ...p });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    if (!canInput) return;
    const map: Record<string, string> = {
      Enter: "enter", Backspace: "backspace", Tab: "tab", Escape: "escape",
      ArrowUp: "arrowup", ArrowDown: "arrowdown", ArrowLeft: "arrowleft", ArrowRight: "arrowright",
    };
    const code = map[e.key];
    if (code) {
      e.preventDefault();
      send({ type: "input", deviceId: active!.id, action: "key", code });
    }
  };

  const typeText = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== "Enter") return;
    const v = e.currentTarget.value;
    if (!v || !active) return;
    send({ type: "input", deviceId: active.id, action: "type", text: v });
    e.currentTarget.value = "";
  };

  // ── ukuran window: rasio device, TIDAK PERNAH stretch ───────────────
  // D165: sumber rasio = frame ASLI (decoder) dulu, lalu dims "ready",
  // lalu rasio intrinsik kanvas (canvas.width/height = frame terakhir).
  // Akar bug stretch: JPEG fallback VPS tidak pernah mengirim "ready"
  // (screencap -p = PNG, parser lama JPEG-only) → dims null → CSS fallback
  // 300x380 memaksa konten 720x1600 → melebar + pointOf null = input mati.
  const view =
    frameDims ?? dims ?? { width: canvasRef.current?.width ?? 320, height: canvasRef.current?.height ?? 480 };
  const ratio = view.width > 0 ? view.width / view.height : 320 / 480;
  const maxW = Math.min(pipW ? 560 : MAX_W, pipW ?? MAX_W);
  const scaleAuto =
    view.width > 0 && vpH > 0
      ? Math.min(maxW / view.width, (vpH * MAX_H_SHARE) / view.height)
      : 0;
  const winW = pipW ?? (view.width > 0 ? Math.round(view.width * scaleAuto) : 300);
  // tinggi mengikuti rasio PERSIS (aspect-ratio CSS), bukan round terpisah.
  const winH = Math.round(winW / ratio);
  // clamp tinggi total window (header+toolbar) ke viewport bila user resize.
  const effW =
    pipW && vpH > 0 && winH > vpH * 0.92 ? Math.round(vpH * 0.92 * ratio) : winW;

  // ── drag window ──────────────────────────────────────────────────────
  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if ((e.target as HTMLElement).closest("button")) return;
    const root = rootRef.current;
    if (!root) return;
    const r = root.getBoundingClientRect();
    if (!pos) setPos({ x: r.left, y: r.top });
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!drag.current) return;
    const x = Math.min(Math.max(e.clientX - drag.current.dx, 8), window.innerWidth - 120);
    const y = Math.min(Math.max(e.clientY - drag.current.dy, 8), window.innerHeight - 60);
    setPos({ x, y });
  };
  const onHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    drag.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  // ── resize window (D165): drag pojok kanan-bawah → lebar berubah,
  // tinggi mengikuti rasio otomatis (winH = winW / ratio) — rasio terkunci. ──
  const resizeDrag = useRef<{ startX: number; startW: number } | null>(null);
  const onResizePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.stopPropagation();
    e.preventDefault();
    resizeDrag.current = { startX: e.clientX, startW: effW };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onResizePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const rd = resizeDrag.current;
    if (!rd) return;
    const w = Math.min(Math.max(rd.startW + (e.clientX - rd.startX), 220), 560);
    setPipW(w);
  };
  const onResizePointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    resizeDrag.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const holderLabel =
    holder === null || holder === "user" ? null : holder === "watching" ? null : `${holder} is driving`;

  return (
    <div
      ref={rootRef}
      className="fixed z-[70] flex flex-col overflow-hidden rounded-lg2 border border-line-strong bg-surface shadow-2xl shadow-black/40"
      style={
        pos
          ? { left: pos.x, top: pos.y, width: phase === "device" && !collapsed ? effW : 320 }
          : { right: "1rem", bottom: "1rem", width: phase === "device" && !collapsed ? effW : 320 }
      }
      data-testid="emulator-pip"
      role="complementary"
      aria-label="Android emulator"
    >
      {/* header = drag handle (background saja) */}
      <div
        className="flex flex-none cursor-grab touch-none select-none items-center gap-2 border-b border-line bg-inset px-2.5 py-1.5 active:cursor-grabbing"
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
      >
        <span className="min-w-0 flex-1 truncate text-caption font-medium text-primary">
          {phase === "device" && active ? active.name : "Emulator"}
        </span>
        <span
          className={`h-2 w-2 flex-none rounded-full ${connected ? "bg-ok" : "bg-danger"}`}
          title={connected ? "Connected" : "Reconnecting..."}
        />
        {phase === "device" && (
          <button
            type="button"
            className="rounded-pill px-1.5 text-caption text-muted hover:text-primary"
            title="Back to device list"
            aria-label="Back to device list"
            onClick={backToPicker}
          >
            <ArrowLeft size={12} aria-hidden />
          </button>
        )}
        <button
          type="button"
          className="rounded-pill px-1.5 text-caption text-muted hover:text-primary"
          title={collapsed ? "Expand window" : "Collapse"}
          aria-label={collapsed ? "Expand window" : "Collapse"}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? "▸" : "▾"}
        </button>
        <button
          type="button"
          className="rounded-pill px-1.5 text-caption text-muted hover:text-rose-400"
          title="Close the Emulator window"
          aria-label="Close the Emulator window"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      {!collapsed && phase === "picker" && (
        <div className="max-h-[60vh] w-[320px] overflow-y-auto p-2" aria-label="Android devices">
          {rows.length === 0 ? (
            <p className="p-2 text-caption leading-5 text-dim">
              No Android devices yet. Boot an AVD below, or run an emulator
              manually. Persona tools (emulator_list_devices) work on the
              same devices. Requires the Android SDK (ANDROID_HOME) with adb.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {rows.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center gap-2 rounded-card border border-line bg-inset px-2.5 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-caption font-medium text-primary">{d.name}</p>
                    <p className="truncate text-[11px] text-dim">
                      {d.id} - {d.state === "device" ? (d.holder ? `${d.holder} driving` : "ready") : d.state}
                    </p>
                  </div>
                  {d.holder && d.holder !== "user" ? (
                    <button
                      type="button"
                      className="rounded-md2 border border-line bg-control px-2 py-1 text-[11px] text-secondary hover:text-primary"
                      onClick={() => connectDevice(d, "watch")}
                      title="Watch this persona-driven device (read-only)"
                    >
                      Watch
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="rounded-md2 border border-accent/40 bg-accent/10 px-2 py-1 text-[11px] text-accent hover:bg-accent/20"
                      onClick={() => connectDevice(d, "use")}
                      disabled={d.state !== "device"}
                      title="Use this device (interactive)"
                    >
                      Use
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Shut down ${d.name}`}
                    title="Shut down device"
                    className="rounded-md2 px-1.5 py-1 text-[11px] text-muted hover:text-rose-400"
                    onClick={() => stopDevice(d)}
                  >
                    <Stop size={11} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {avds.length > 0 && (
            <div className="mt-2 border-t border-line pt-2">
              <p className="mb-1 px-0.5 text-[11px] font-medium text-dim">AVDs</p>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {avds.map((a) => (
                  <li key={a.name} className="flex items-center gap-2 px-0.5">
                    <span className="min-w-0 flex-1 truncate text-caption text-secondary">{a.name}</span>
                    {a.running ? (
                      <span className="text-[11px] text-dim">running</span>
                    ) : (
                      <button
                        type="button"
                        className="rounded-md2 border border-line bg-control px-2 py-1 text-[11px] text-secondary hover:text-primary disabled:opacity-40"
                        onClick={() => bootAvd(a.name)}
                        disabled={booting === a.name}
                        title="Boot this AVD headless"
                      >
                        {booting === a.name ? <ArrowsClockwise size={11} aria-hidden /> : "Boot"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {status && (
            <p className="mt-2 px-0.5 text-[11px] text-dim" role="status">
              {status}
            </p>
          )}
        </div>
      )}

      {!collapsed && phase === "device" && (
        <>
          <div className="flex min-h-0 items-center justify-center bg-black/85">
            <canvas
              ref={canvasRef}
              role="img"
              tabIndex={canInput ? 0 : -1}
              width={dims?.width ?? 320}
              height={dims?.height ?? 480}
              className="block touch-none outline-none focus-visible:outline-2 focus-visible:outline-accent"
              // D165: aspect-ratio PERSIS dari frame → tak pernah stretch;
              // tinggi auto (mengikuti rasio), letterbox tak dibutuhkan lagi.
              style={{
                width: effW,
                aspectRatio: `${view.width} / ${view.height}`,
                maxHeight: vpH > 0 ? Math.round(vpH * 0.92) : undefined,
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onKeyDown={onKeyDown}
              aria-label={`Emulator screen ${active?.name ?? ""}`}
            />
          </div>
          {!collapsed && (
            <div
              role="separator"
              aria-label="Resize emulator window"
              title="Drag to resize (aspect ratio locked)"
              className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-nwse-resize touch-none"
              onPointerDown={onResizePointerDown}
              onPointerMove={onResizePointerMove}
              onPointerUp={onResizePointerUp}
              onPointerCancel={onResizePointerUp}
            />
          )}
          <div className="flex flex-none items-center gap-1.5 border-t border-line px-2.5 py-1.5">
            {watchOnly ? (
              <span className="rounded-pill bg-accent/20 px-2 py-0.5 text-[11px] text-accent">
                read-only{holderLabel ? ` (${holderLabel})` : ""}
              </span>
            ) : (
              <>
                <button
                  type="button"
                  className="rounded-md2 px-1.5 py-1 text-[11px] text-secondary hover:text-primary"
                  title="Home"
                  aria-label="Home"
                  onClick={() => send({ type: "input", deviceId: active!.id, action: "button", name: "home" })}
                >
                  <HouseLine size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  className="rounded-md2 px-1.5 py-1 text-[11px] text-secondary hover:text-primary"
                  title="Back"
                  aria-label="Back"
                  onClick={() => send({ type: "input", deviceId: active!.id, action: "button", name: "back" })}
                >
                  <ArrowLeft size={12} aria-hidden />
                </button>
                <input
                  className="min-w-0 flex-1 rounded-md2 border border-line bg-control px-2 py-1 text-[11px] text-primary"
                  placeholder="Type text, Enter to send"
                  onKeyDown={typeText}
                  aria-label="Type text into the device"
                />
              </>
            )}
            {fps > 0 && <span className="text-[11px] text-dim">{fps}fps</span>}
            {codec && <span className="text-[11px] text-dim">{codec}</span>}
          </div>
          {status && (
            <p className="flex-none px-2.5 pb-1.5 text-[11px] text-dim" role="status">
              {status}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function authHeaders(): Record<string, string> {
  try {
    const t = localStorage.getItem("yuika.auth.token");
    return t ? { authorization: `Bearer ${t}` } : {};
  } catch {
    return {};
  }
}

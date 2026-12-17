"use client";

// D142: tab Emulator — konsep emulator tapflow dijahit ke Yuika Studio,
// TANPA dashboard tapflow. Browser konek langsung ke relay tapflow
// (ws://, default localhost:4000) memakai subset protokolnya:
// agents:list → session:start (clientKind dashboard) → device:boot →
// stream biner (H.264/JPEG) → input touch/key/button/type.
// Agent persona mengendalikan device lewat MCP tapflow (panel MCP);
// sesi yang dipegang agent bisa ditonton read-only (watch:start).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DeviceMobile,
  ArrowsClockwise,
  Stop,
  Eye,
  Play,
  HouseLine,
  ArrowLeft,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui";
import { EmulatorDecoder } from "./emulatorDecoder";
import {
  parseTapflowEnvelope,
  tapflowRequestId,
  type TapflowDeviceSummary,
  type TapflowInbound,
  type TapflowOutbound,
  type TapflowSessionInfo,
} from "@yuika/core/emulator";

const LS_KEY = "yuika.tapflowUrl";
const DEFAULT_URL = "ws://localhost:4000";

type Mode =
  | "off"
  | "joining"
  | "booting"
  | "ready"
  | "watching"
  | "ended";

interface DeviceRow extends TapflowDeviceSummary {
  agent: string;
}

export function EmulatorTab(): React.JSX.Element {
  const [urlInput, setUrlInput] = useState("");
  const [relayUrl, setRelayUrl] = useState("");
  /** Retry counter: onclose menaikkan ini setelah 2 dtk → effect WS re-run (reconnect). */
  const [tick, setTick] = useState(0);
  const [connected, setConnected] = useState(false);
  const [rows, setRows] = useState<DeviceRow[]>([]);
  const [mode, setMode] = useState<Mode>("off");
  const [status, setStatus] = useState("");
  const [active, setActive] = useState<DeviceRow | null>(null);
  const [holder, setHolder] = useState<string | null>(null);
  const [fps, setFps] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const decoderRef = useRef<EmulatorDecoder | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const activeRef = useRef<DeviceRow | null>(null);
  const modeRef = useRef<Mode>("off");
  const seenKeyframe = useRef(false);
  const inputSessionId = useRef<string | null>(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const send = useCallback((msg: TapflowOutbound): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  // --- koneksi WS ke relay + seluruh lifecycle ---
  useEffect(() => {
    if (!relayUrl) return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ws = new WebSocket(relayUrl);
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setStatus("");
      send({ type: "agents:list" });
      const d = activeRef.current;
      const m = modeRef.current;
      if (d && (m === "joining" || m === "booting" || m === "ready" || m === "ended")) {
        send({ type: "session:start", sessionId: d.sessionId, clientKind: "dashboard" });
      } else if (d && m === "watching") {
        send({ type: "watch:start", sessionId: d.sessionId });
      }
    };

    ws.onmessage = (ev: MessageEvent) => {
      if (typeof ev.data === "string") {
        let msg: TapflowInbound;
        try {
          msg = JSON.parse(ev.data) as TapflowInbound;
        } catch {
          return;
        }
        handleJson(msg);
        return;
      }
      handleBinary(ev.data as ArrayBuffer);
    };

    const handleBinary = (buf: ArrayBuffer): void => {
      const env = parseTapflowEnvelope(buf);
      if (!env) return;
      if (modeRef.current !== "ready" && modeRef.current !== "watching") return;
      // join mid-GOP: buang P-frame sebelum keyframe pertama
      if (env.codec === 1 && !seenKeyframe.current && !env.keyframe) return;
      if (env.keyframe) seenKeyframe.current = true;
      if (!decoderRef.current && canvasRef.current) {
        decoderRef.current = new EmulatorDecoder(canvasRef.current);
      }
      decoderRef.current?.handleFrame(env);
    };

    const handleJson = (msg: TapflowInbound): void => {
      switch (msg.type) {
        case "agents:listed": {
          const out: DeviceRow[] = [];
          for (const s of (msg.sessions ?? []) as TapflowSessionInfo[]) {
            for (const d of s.devices ?? []) out.push({ ...d, agent: s.agentName ?? "agent" });
          }
          setRows(out);
          // refresh holder device aktif
          const cur = activeRef.current;
          if (cur) {
            const now = out.find((d) => d.id === cur.id);
            setHolder(now?.holder?.label ?? now?.holder?.kind ?? null);
          }
          break;
        }
        case "session:joined": {
          const d = activeRef.current;
          if (d && modeRef.current !== "watching") {
            setMode("booting");
            setStatus("Booting...");
            send({
              type: "device:boot",
              sessionId: d.sessionId,
              requestId: tapflowRequestId(),
              payload: {
                deviceId: d.id,
                resetMode: "app-only",
                acceptH264: typeof VideoDecoder !== "undefined",
                secureContext: typeof window !== "undefined" && window.isSecureContext,
              },
            });
          } else if (d) {
            setMode("watching");
            setStatus("Watching (read-only)");
          }
          break;
        }
        case "device:booting":
          setStatus("Booting...");
          break;
        case "device:boot-waiting":
          setStatus("Waiting for another boot to settle...");
          break;
        case "device:boot-error":
          setMode("ended");
          setStatus(`Boot failed: ${msg.message ?? "unknown"}`);
          break;
        case "device:ready":
          setMode("ready");
          setStatus("Ready");
          inputSessionId.current = activeRef.current?.sessionId ?? null;
          break;
        case "session:terminated":
          setMode("ended");
          setStatus(`Session ended${msg.reason ? ` (${msg.reason})` : ""}`);
          decoderRef.current?.close();
          decoderRef.current = null;
          seenKeyframe.current = false;
          break;
        case "session:agent-away":
          setStatus("Agent reconnecting...");
          break;
        case "session:rebound":
          setStatus("Agent back");
          break;
        case "input:error":
          setStatus(`Input refused: ${msg.message ?? ""}`);
          break;
        case "error":
          setStatus(`Relay error: ${msg.message ?? ""}`);
          break;
        default:
          break;
      }
    };

    ws.onclose = () => {
      setConnected(false);
      if (!closed) {
        timer = setTimeout(() => setTick((t) => t + 1), 2000);
      }
    };
    ws.onerror = () => {
      setStatus(`Cannot reach relay at ${relayUrl}`);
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
  }, [relayUrl, tick, send]);

  // polling daftar device tiap 5 dtk selama konek
  useEffect(() => {
    if (!connected) return;
    const id = setInterval(() => send({ type: "agents:list" }), 5000);
    return () => clearInterval(id);
  }, [connected, send]);

  // fps meter + cleanup decoder saat unmount
  useEffect(() => {
    const id = setInterval(() => setFps(decoderRef.current?.lastFps ?? 0), 1000);
    return () => {
      clearInterval(id);
      decoderRef.current?.close();
      decoderRef.current = null;
    };
  }, []);

  const useDevice = useCallback(
    (d: DeviceRow): void => {
      decoderRef.current?.close();
      decoderRef.current = null;
      seenKeyframe.current = false;
      setActive(d);
      setMode("joining");
      setStatus("Joining...");
      setHolder(null);
      inputSessionId.current = d.sessionId;
      send({ type: "session:start", sessionId: d.sessionId, clientKind: "dashboard" });
    },
    [send],
  );

  const watchDevice = useCallback(
    (d: DeviceRow): void => {
      decoderRef.current?.close();
      decoderRef.current = null;
      seenKeyframe.current = false;
      setActive(d);
      setMode("watching");
      setStatus("Joining watch...");
      inputSessionId.current = null;
      send({ type: "watch:start", sessionId: d.sessionId });
    },
    [send],
  );

  const stopDevice = useCallback(
    (d: DeviceRow): void => {
      send({ type: "device:shutdown", sessionId: d.sessionId, payload: { deviceId: d.id } });
      if (activeRef.current?.id === d.id) {
        setActive(null);
        setMode("off");
        setStatus("");
        decoderRef.current?.close();
        decoderRef.current = null;
      }
      send({ type: "agents:list" });
    },
    [send],
  );

  const backToList = useCallback((): void => {
    const d = activeRef.current;
    if (d) send({ type: "device:shutdown", sessionId: d.sessionId, payload: { deviceId: d.id } });
    setActive(null);
    setMode("off");
    setStatus("");
    decoderRef.current?.close();
    decoderRef.current = null;
  }, [send]);

  // ---- input: pointer → touch, keyboard, tombol hardware ----
  const sess = (): string | null => {
    if (mode !== "ready") return null;
    return inputSessionId.current ?? active?.sessionId ?? null;
  };

  const pointOf = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const c = canvasRef.current;
    if (!c || c.clientWidth === 0 || c.clientHeight === 0) return null;
    const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const s = sess();
    const p = pointOf(e);
    if (!s || !p) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    send({ type: "input:touch:start", sessionId: s, payload: p });
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const s = sess();
    const p = pointOf(e);
    if (!s || !p || e.buttons === 0) return;
    send({ type: "input:touch:move", sessionId: s, payload: p });
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const s = sess();
    const p = pointOf(e);
    if (!s || !p) return;
    send({ type: "input:touch:end", sessionId: s, requestId: tapflowRequestId(), payload: p });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    const s = sess();
    if (!s) return;
    const control = ["Enter", "Backspace", "Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    if (!control.includes(e.key)) return;
    e.preventDefault();
    send({ type: "input:key", sessionId: s, requestId: tapflowRequestId(), payload: { code: e.key === "Enter" ? "Enter" : e.key } });
  };

  const pressButton = (name: "home" | "back"): void => {
    const s = sess();
    if (!s) return;
    send({ type: "input:button", sessionId: s, requestId: tapflowRequestId(), payload: { name } });
  };

  const typeText = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== "Enter") return;
    const s = sess();
    const v = e.currentTarget.value;
    if (!s || !v) return;
    send({ type: "input:type", sessionId: s, requestId: tapflowRequestId(), payload: { text: v } });
    e.currentTarget.value = "";
  };

  const applyUrl = (): void => {
    const v = urlInput.trim() || DEFAULT_URL;
    try {
      const u = new URL(v);
      if (u.protocol !== "ws:" && u.protocol !== "wss:") return;
    } catch {
      return;
    }
    localStorage.setItem(LS_KEY, v);
    setRelayUrl(v);
  };

  useEffect(() => {
    const saved = localStorage.getItem(LS_KEY) ?? DEFAULT_URL;
    setUrlInput(saved);
    setRelayUrl(saved);
  }, []);

  const grouped = useMemo(() => {
    const byAgent = new Map<string, DeviceRow[]>();
    for (const d of rows) {
      const k = d.agent;
      const arr = byAgent.get(k) ?? [];
      arr.push(d);
      byAgent.set(k, arr);
    }
    return Array.from(byAgent.entries());
  }, [rows]);

  const readOnly = mode === "watching";

  return (
    <section aria-label="Emulator" className="flex h-full min-h-0 flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2">
        <b className="text-body font-semibold text-primary">Emulator</b>
        <span
          className={`inline-block h-2 w-2 rounded-full ${connected ? "bg-ok" : "bg-danger"}`}
          title={connected ? "Relay connected" : "Relay disconnected"}
        />
        <input
          className="w-64 rounded-md2 border border-line bg-control px-2 py-1 text-caption text-primary"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && applyUrl()}
          placeholder="ws://localhost:4000"
          aria-label="Tapflow relay URL"
          title="Tapflow relay WebSocket URL (tapflow relay + agents run separately)"
        />
        <Button size="sm" onClick={applyUrl} title="Reconnect to this relay">
          <ArrowsClockwise size={12} aria-hidden /> Connect
        </Button>
        <span className="text-caption text-dim" role="status">
          {status}
        </span>
        {active && (
          <Button size="sm" variant="ghost" onClick={backToList} className="ml-auto">
            <ArrowLeft size={12} aria-hidden /> Devices
          </Button>
        )}
      </header>

      <div className="flex min-h-0 flex-1 gap-3">
        {!active ? (
          <div className="flex-1 overflow-y-auto" aria-label="Devices">
            {rows.length === 0 ? (
              <p className="max-w-md text-caption leading-5 text-dim">
                No devices listed. Run the tapflow relay and agents (self-hosted,
                default {DEFAULT_URL}) with at least one Android emulator or iOS
                simulator registered, then this list fills in. Install the
                Tapflow Emulator MCP server in the MCP panel so personas can
                drive devices too.
              </p>
            ) : (
              grouped.map(([agent, devs]) => (
                <div key={agent} className="mb-4">
                  <p className="mb-1 text-caption font-medium text-dim">{agent}</p>
                  <ul className="m-0 flex list-none flex-col gap-1 p-0">
                    {devs.map((d) => (
                      <li
                        key={d.id}
                        className="flex items-center gap-2 rounded-card border border-line bg-inset px-3 py-2"
                      >
                        <DeviceMobile size={16} aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body text-primary">{d.name}</p>
                          <p className="text-caption text-dim">
                            {d.platform} {d.osVersion ? d.osVersion : ""} -{" "}
                            {d.busy ? (d.holder ? `agent: ${d.holder.label ?? d.holder.kind ?? "mcp"}` : "busy") : d.status}
                          </p>
                        </div>
                        {d.holder ? (
                          <Button size="sm" variant="ghost" onClick={() => watchDevice(d)} title="Watch this agent-driven session (read-only stream)">
                            <Eye size={12} aria-hidden /> Watch
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => useDevice(d)} title="Boot this device and interact">
                            <Play size={12} aria-hidden /> Use
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Shut down ${d.name}`}
                          title="Shut down device"
                          onClick={() => stopDevice(d)}
                        >
                          <Stop size={12} aria-hidden />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="flex items-center gap-2">
              <b className="text-caption font-medium text-primary">{active.name}</b>
              {readOnly && (
                <span className="rounded-full bg-accent/20 px-2 py-0.5 text-caption text-accent">
                  read-only (agent driving)
                </span>
              )}
              {fps > 0 && <span className="text-caption text-dim">{fps} fps</span>}
              <span className="ml-auto flex items-center gap-1">
                <Button size="sm" variant="ghost" onClick={() => pressButton("home")} disabled={readOnly} title="Home">
                  <HouseLine size={12} aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => pressButton("back")} disabled={readOnly} title="Back">
                  <ArrowLeft size={12} aria-hidden />
                </Button>
                <input
                  className="w-44 rounded-md2 border border-line bg-control px-2 py-1 text-caption text-primary"
                  placeholder="Type text, Enter to send"
                  onKeyDown={typeText}
                  disabled={readOnly}
                  aria-label="Type text into the device"
                />
              </span>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-card border border-line bg-black/40">
              <canvas
                ref={canvasRef}
                role="img"
                tabIndex={0}
                className="max-h-full max-w-full touch-none outline-none focus-visible:outline-2 focus-visible:outline-accent"
                style={{ imageRendering: "auto" }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={onKeyDown}
                aria-label={`Emulator screen ${active.name}`}
              />
            </div>
            <p className="text-caption text-dim">
              Click and drag the screen to touch. Click the canvas first to send
              keys (Enter, Backspace, arrows). Home and Back buttons send
              hardware navigation.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

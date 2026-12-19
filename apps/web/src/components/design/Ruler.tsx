"use client";
// P2-QUA-1 (split dari DesignCanvas.tsx): ruler strip (atas & kiri) —
// tick + label koordinat world + indikator kursor; sinkron zoom/pan.
import { useEffect, useRef, useState } from "react";

/** D96: ruler strip (atas & kiri) — tick + label koordinat world +
 *  indikator posisi kursor; sinkron zoom/pan (view transform canvas). */
export function Ruler({
  view,
  dir,
  cursor,
}: {
  view: { zoom: number; ox: number; oy: number };
  dir: "h" | "v";
  cursor: number | null;
}): React.ReactElement {
  const THICK = 20;
  const ref = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [len, setLen] = useState(0);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setLen(dir === "h" ? el.clientWidth : el.clientHeight);
    });
    ro.observe(el);
    setLen(dir === "h" ? el.clientWidth : el.clientHeight);
    return () => ro.disconnect();
  }, [dir]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || len <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const w = dir === "h" ? len : THICK;
    const h = dir === "h" ? THICK : len;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = `${w}px`;
    cv.style.height = `${h}px`;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const off = dir === "h" ? view.ox : view.oy;
    const worldStart = -off;
    const worldEnd = worldStart + len / view.zoom;
    const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
    const step = steps.find((st) => st * view.zoom >= 56) ?? 5000;
    const start = Math.floor(worldStart / step) * step;
    ctx.font = "9px ui-monospace, monospace";
    ctx.fillStyle = "rgba(150,152,166,0.95)";
    ctx.strokeStyle = "rgba(150,152,166,0.6)";
    for (let w0 = start; w0 <= worldEnd + step; w0 += step) {
      const pos = (w0 + off) * view.zoom;
      if (dir === "h") {
        if (pos < -24 || pos > w + 24) continue;
        ctx.beginPath();
        ctx.moveTo(pos + 0.5, THICK - 5);
        ctx.lineTo(pos + 0.5, THICK);
        ctx.stroke();
        ctx.fillText(String(Math.round(w0)), pos + 3, THICK - 7);
      } else {
        if (pos < -24 || pos > h + 24) continue;
        ctx.beginPath();
        ctx.moveTo(THICK - 5, pos + 0.5);
        ctx.lineTo(THICK, pos + 0.5);
        ctx.stroke();
        ctx.save();
        ctx.translate(THICK - 7, pos + 3);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(String(Math.round(w0)), 0, 0);
        ctx.restore();
      }
    }
    if (cursor !== null) {
      const cp = (cursor + off) * view.zoom;
      if (cp >= 0 && cp <= len) {
        ctx.fillStyle = "#5b8cff";
        if (dir === "h") ctx.fillRect(cp, 0, 1, THICK);
        else ctx.fillRect(0, cp, THICK, 1);
      }
    }
  }, [view, dir, cursor, len]);
  return (
    <div
      ref={boxRef}
      className={dir === "h" ? "h-full w-full" : "h-full w-full"}
    >
      <canvas ref={ref} />
    </div>
  );
}


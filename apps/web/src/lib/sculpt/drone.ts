"use client";
// D202: kamera drone (free-fly) — modul terpisah supaya viewer.ts tetap
// < 800 baris (boundary P2-QUA-1; preseden D180 ComposerAttachChips /
// D201 ThinkingLive). Viewer memegang camera/controls/canvas dan memanggil
// modul ini; semua input drone hidup di sini:
// - keyboard window (W/A/S/D + arrow, Q/E turun-naik, Shift boost, Esc)
//   digate hover-canvas dan target bukan input teks (aman mengetik di chat)
// - wheel = dolly maju/mundur searah pandangan
// - pointerenter/leave + window blur menghentikan gerak
// Viewer yang menangani: look dari drag (look(dx,dy)), menyalakan/
// mematikan OrbitControls, target orbit saat keluar, sinkron UI.
import type * as THREE_NS from "three";
import type { PerspectiveCamera } from "three";

export interface DroneCamDeps {
  /** instance three (dynamic import di viewer) untuk alokasi vektor. */
  THREE: typeof THREE_NS;
  camera: PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** Esc dari DALAM modul: viewer mengembalikan orbit + sinkron UI. */
  onExit: () => void;
}

export interface DroneCam {
  active(): boolean;
  /** mulai mode drone (viewer mematikan OrbitControls). */
  enter(): void;
  /** berhenti tanpa side-effect lain (viewer menyalakan orbit kembali). */
  deactivate(): void;
  /** kecepatan meter/detik (diskalakan viewer ke diag model). */
  setSpeed(metersPerSec: number): void;
  /** yaw/pitch dari drag (delta piksel). */
  look(dx: number, dy: number): void;
  /** per frame: gerak + true bila drone aktif (viewer skip orbit update). */
  tick(): boolean;
  dispose(): void;
}

export function createDroneCam(deps: DroneCamDeps): DroneCam {
  const { THREE, camera, canvas, onExit } = deps;
  let active = false;
  let speed = 1; // meter/detik; viewer set dari diag model
  let hover = false;
  const keys = new Set<string>();
  let lastT = performance.now();
  const vFwd = new THREE.Vector3();
  const vRight = new THREE.Vector3();
  const lookEuler = new THREE.Euler(0, 0, 0, "YXZ");

  const keyOf = (code: string): string | null => {
    switch (code) {
      case "KeyW":
      case "ArrowUp":
        return "fwd";
      case "KeyS":
      case "ArrowDown":
        return "back";
      case "KeyA":
      case "ArrowLeft":
        return "left";
      case "KeyD":
      case "ArrowRight":
        return "right";
      case "KeyQ":
        return "down";
      case "KeyE":
        return "up";
      case "ShiftLeft":
      case "ShiftRight":
        return "fast";
      default:
        return null;
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (!active) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (e.key === "Escape") {
      onExit();
      return;
    }
    const k = keyOf(e.code);
    if (!k) return;
    keys.add(k);
    e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    const k = keyOf(e.code);
    if (k) keys.delete(k);
  };
  const onWheel = (e: WheelEvent): void => {
    if (!active) return;
    e.preventDefault();
    const step = (speed * Math.max(Math.abs(e.deltaY), 40)) / 360;
    camera.getWorldDirection(vFwd);
    camera.position.addScaledVector(vFwd, e.deltaY > 0 ? -step : step);
  };
  const onHoverEnter = (): void => {
    hover = true;
  };
  const onHoverLeave = (): void => {
    hover = false;
    keys.clear();
  };
  const onWinBlur = (): void => {
    keys.clear();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onWinBlur);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("pointerenter", onHoverEnter);
  canvas.addEventListener("pointerleave", onHoverLeave);

  return {
    active: () => active,
    enter() {
      active = true;
      keys.clear();
      lastT = performance.now();
    },
    deactivate() {
      active = false;
      keys.clear();
    },
    setSpeed(m) {
      speed = Math.max(m, 0.05);
    },
    look(dx, dy) {
      lookEuler.setFromQuaternion(camera.quaternion);
      lookEuler.y -= dx * 0.0045;
      lookEuler.x = Math.max(-1.55, Math.min(1.55, lookEuler.x - dy * 0.0045));
      camera.quaternion.setFromEuler(lookEuler);
    },
    tick() {
      if (!active) return false;
      const now = performance.now();
      const dt = Math.min((now - lastT) / 1000, 0.05);
      lastT = now;
      if (hover) {
        const sp = speed * (keys.has("fast") ? 2.6 : 1) * dt;
        camera.getWorldDirection(vFwd);
        vRight.crossVectors(vFwd, camera.up).normalize();
        if (keys.has("fwd")) camera.position.addScaledVector(vFwd, sp);
        if (keys.has("back")) camera.position.addScaledVector(vFwd, -sp);
        if (keys.has("right")) camera.position.addScaledVector(vRight, sp);
        if (keys.has("left")) camera.position.addScaledVector(vRight, -sp);
        if (keys.has("up")) camera.position.y += sp;
        if (keys.has("down")) camera.position.y -= sp;
      }
      return true;
    },
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWinBlur);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerenter", onHoverEnter);
      canvas.removeEventListener("pointerleave", onHoverLeave);
    },
  };
}

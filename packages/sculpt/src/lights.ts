// @yuika/sculpt, D182: resolusi direktif light (slot key/fill/rim/ambient)
// terhadap kamera aktif — dipakai renderer software (PNG) DAN viewer web
// (approx three.js). Modul murni tanpa dep Node supaya aman dipakai subpath
// browser "./web". LightDef/LightSlot didefinisikan di model.ts (arah
// import tunggal: lights.ts → model.ts).
// Invariant backward-compat: scene TANPA baris light → nilai default
// studio D173 dipertahankan persis (byte PNG identik).
import { parseHexColor, type LightDef, type LightSlot, type RgbLinear } from "./model.js";
import { dcos, dsin } from "./dmath.js";

/** Arah ter-resolusi (bentuk {x,y,z} — structural match dengan V3 render). */
export interface Dir3 {
  x: number;
  y: number;
  z: number;
}

export interface DirLight {
  /** Unit vector dari permukaan MENUJU sumber cahaya (dot(n, dir)). */
  dir: Dir3;
  col: RgbLinear;
  i: number;
}

export interface AmbientLight {
  top: RgbLinear;
  bottom: RgbLinear;
}

export interface ResolvedLights {
  key: DirLight;
  fill: DirLight;
  rim: DirLight;
  ambient: AmbientLight;
}

function dirFromAzEl(azDeg: number, elDeg: number): Dir3 {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  return { x: dcos(el) * dsin(az), y: dsin(el), z: dcos(el) * dcos(az) };
}

function norm(v: Dir3): Dir3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

/** Studio default D173 (harus tetap identik — determinisme byte PNG). */
export const STUDIO_DEFAULTS = {
  key: { col: { r: 1.0, g: 0.98, b: 0.94 } as RgbLinear, i: 1.05 },
  fill: { col: { r: 0.55, g: 0.6, b: 0.72 } as RgbLinear, i: 0.4 },
  rim: { col: { r: 0.9, g: 0.95, b: 1.0 } as RgbLinear, i: 0.55 },
  ambient: {
    top: { r: 0.16, g: 0.18, b: 0.22 } as RgbLinear,
    bottom: { r: 0.13, g: 0.11, b: 0.09 } as RgbLinear,
  },
} as const;

function colOr(hex: string | undefined, def: RgbLinear): RgbLinear {
  if (!hex) return def;
  const c = parseHexColor(hex);
  return "error" in c ? def : c;
}

/**
 * Resolusi baris `light` terhadap kamera aktif. Field yang tidak ditulis
 * memakai default: az/el kamera-relatif (key = az+40/el+32, fill =
 * az-60/el+6, rim = az+180/el+55), warna/int default studio.
 * `light ambient` MENGGANTI ambient seluruhnya: top = color x int,
 * bottom = color x int x 0.7 (default color #ffffff, int 1).
 */
export function resolveLights(defs: LightDef[], camAz: number, camEl: number): ResolvedLights {
  const bySlot = new Map<LightSlot, LightDef>();
  for (const d of defs) bySlot.set(d.slot, d);
  const dir = (slot: LightSlot, dAz: number, dEl: number): Dir3 => {
    const d = bySlot.get(slot);
    // D206: space=world → az/el DIKUNCI di world space (jendela/matahari
    // tidak ikut kamera; parse menjamin az+el eksplisit). Default tetap
    // kamera-relatif (D182, back-compat byte).
    if (d?.space === "world") return norm(dirFromAzEl(d.az ?? 0, d.el ?? 0));
    return norm(dirFromAzEl(d?.az ?? camAz + dAz, d?.el ?? camEl + dEl));
  };
  const key = bySlot.get("key");
  const fill = bySlot.get("fill");
  const rim = bySlot.get("rim");
  const amb = bySlot.get("ambient");
  return {
    key: { dir: dir("key", 40, 32), col: colOr(key?.color, STUDIO_DEFAULTS.key.col), i: key?.int ?? STUDIO_DEFAULTS.key.i },
    fill: { dir: dir("fill", -60, 6), col: colOr(fill?.color, STUDIO_DEFAULTS.fill.col), i: fill?.int ?? STUDIO_DEFAULTS.fill.i },
    rim: { dir: dir("rim", 180, 55), col: colOr(rim?.color, STUDIO_DEFAULTS.rim.col), i: rim?.int ?? STUDIO_DEFAULTS.rim.i },
    ambient: amb
      ? {
          top: (() => {
            const c = colOr(amb.color, { r: 1, g: 1, b: 1 });
            const i = amb.int ?? 1;
            return { r: c.r * i, g: c.g * i, b: c.b * i };
          })(),
          bottom: (() => {
            const c = colOr(amb.color, { r: 1, g: 1, b: 1 });
            const i = (amb.int ?? 1) * 0.7;
            return { r: c.r * i, g: c.g * i, b: c.b * i };
          })(),
        }
      : { top: STUDIO_DEFAULTS.ambient.top, bottom: STUDIO_DEFAULTS.ambient.bottom },
  };
}

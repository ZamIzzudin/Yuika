// @yuika/core, D191: kompleksitas-aware routing (upgrade v1.2 section 6).
// Klasifikasi C0-C4 dari SINYAL STRUKTURAL NYATA manifest (jumlah part,
// primitif didukung, material, pasangan mirror, kata organic di
// semanticType/notes) - bukan dari kata user semata (section 6.2:
// "jangan pakai triangle count / kata-kata user sendiri").
// Deterministik: manifest sama = kelas + alasan sama.

import type {
  ComplexityClass,
  ReferenceManifest,
  ReferencePart,
  RoutePolicy,
} from "./types.js";

export interface ComplexityResult {
  complexityClass: ComplexityClass;
  route: RoutePolicy;
  routeReason: string;
  maxRefinements: number;
  signals: string[];
}

/** Batas refinement per kelas (section 9.2). Kegagalan critical TETAP
 *  dilaporkan walau budget habis (tidak diabaikan). */
const MAX_REFINEMENTS: Record<ComplexityClass, number> = {
  C0: 1,
  C1: 2,
  C2: 3,
  C3: 4,
  C4: 6,
};

const ORGANIC_HINTS = [
  "wing",
  "tail",
  "claw",
  "horn",
  "spike",
  "jaw",
  "teeth",
  "tooth",
  "scale",
  "fin",
  "membrane",
  "organic",
  "creature",
  "anatomy",
  "muscle",
  "plume",
  "mane",
  "fur",
];

const PRIMITIVES_KERNEL = new Set(["box", "cylinder", "sphere", "torus", "revolve", "extrude"]);

function supportedHypothesisCount(part: ReferencePart): number {
  return part.shapeHypotheses.filter((h) => PRIMITIVES_KERNEL.has(h.primitive)).length;
}

function organicHintFor(part: ReferencePart): string | undefined {
  const hay = `${part.semanticType} ${part.notes.join(" ")}`.toLowerCase();
  return ORGANIC_HINTS.find((h) => hay.includes(h));
}

function boundsVolume(part: ReferencePart): number | undefined {
  const b = part.relativeBounds;
  if (b === undefined) return undefined;
  const w = b.max[0]! - b.min[0]!;
  const h = b.max[1]! - b.min[1]!;
  const d = b.max[2]! - b.min[2]!;
  return w * h * d;
}

/**
 * Klasifikasi kompleksitas. Ambang konservatif: ragu = naik kelas
 * (biaya salah routing: mascot masuk jalur advanced = lambat; naga
 * masuk jalur cepat = model jelek; keduanya nyata, jadi ambang
 * condong naik untuk organic, turun hanya bila bukti minim).
 */
export function classifyComplexity(m: ReferenceManifest): ComplexityResult {
  const parts = m.parts;
  const materials = m.materials.length;
  const signals: string[] = [];
  signals.push(`${parts.length} part(s)`);
  signals.push(`${materials} material(s)`);
  if (m.mode === "multi_view") signals.push(`multi-view (${m.views.length} views)`);

  const organicParts = parts.filter((p) => organicHintFor(p) !== undefined);
  if (organicParts.length > 0) {
    signals.push(`organic hints on ${organicParts.length} part(s)`);
  }

  const mirrorCount = parts.filter((p) => {
    const n = p.name.toLowerCase();
    return n.endsWith("_l") || n.endsWith("_r") || n.endsWith("_left") || n.endsWith("_right");
  }).length;
  if (mirrorCount > 0) signals.push(`${mirrorCount} mirrored-suffix part(s)`);

  const unsupported = parts.filter((p) => supportedHypothesisCount(p) === 0).length;
  if (unsupported > 0) signals.push(`${unsupported} part(s) without a kernel-primitive hypothesis`);

  let complexityClass: ComplexityClass;
  if (parts.length === 1 && materials <= 1 && supportedHypothesisCount(parts[0]!) > 0) {
    complexityClass = "C0";
    signals.push("single supported primitive part");
  } else if (parts.length <= 4 && materials <= 3 && organicParts.length === 0 && m.mode === "single_image") {
    complexityClass = "C1";
    signals.push("small composed object on a single view");
  } else if (parts.length <= 10 && materials <= 5 && organicParts.length === 0) {
    complexityClass = "C2";
    signals.push("moderate structured object");
  } else if (parts.length <= 20 || organicParts.length > 0) {
    complexityClass = "C3";
    signals.push("complex organic or multi-feature object");
  } else {
    complexityClass = "C4";
    signals.push("high-detail production-scale object");
  }

  const route: RoutePolicy = complexityClass === "C0" || complexityClass === "C1" ? "fast" : complexityClass === "C2" ? "structured" : "advanced";
  const routeReason =
    route === "fast"
      ? `class ${complexityClass}: direct deterministic construction; advanced sculpt operations are skipped unless explicitly requested`
      : route === "structured"
        ? `class ${complexityClass}: semantic decomposition with a moderate geometry plan`
        : `class ${complexityClass}: full reference analysis with anatomy and surface planning, multi-view checks`;

  return { complexityClass, route, routeReason, maxRefinements: MAX_REFINEMENTS[complexityClass], signals };
}

// ---- section 5.1 Stage C: pemeriksaan peran warna (color roles) ----

/** Jarak warna RGB ternormalisasi 0..1 (maks teoretis sqrt(3)). */
export function colorDistance(aHex: string, bHex: string): number {
  const parse = (h: string): [number, number, number] | undefined => {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(h);
    if (m === null) return undefined;
    const v = m[1]!;
    return [
      Number.parseInt(v.slice(0, 2), 16) / 255,
      Number.parseInt(v.slice(2, 4), 16) / 255,
      Number.parseInt(v.slice(4, 6), 16) / 255,
    ];
  };
  const a = parse(aHex);
  const b = parse(bHex);
  if (a === undefined || b === undefined) return 1;
  const dr = a[0]! - b[0]!;
  const dg = a[1]! - b[1]!;
  const db = a[2]! - b[2]!;
  return Math.sqrt(dr * dr + dg * dg + db * db) / Math.sqrt(3);
}

/** Ambang jarak warna "berbeda signifikan" (dikalibrasi pasangan
 *  putih/hitam ~1.0, abu terang/abu ~0.1-0.3; 0.55 = jelas beda). */
export const COLOR_ROLE_THRESHOLD = 0.55;

/**
 * Pemeriksaan peran warna (memicu failure mode "mascot terbalik"):
 * warna dominan yang dideklarasikan harus dimiliki part TERBESAR
 * (region koheren terbesar = badan), dan warna dominan harus dipakai
 * minimal satu material. Hasil = findings English; TIDAK memblokir
 * (false positive tidak boleh menahan pipeline; justru jadi perhatian).
 */
export function colorRoleFindings(m: ReferenceManifest): string[] {
  const findings: string[] = [];
  const dominant = m.object.dominantColorHex;
  if (dominant === undefined) {
    findings.push("color roles: object.dominantColorHex is absent; assign the dominant body color from the largest coherent region so color roles can be checked");
    return findings;
  }

  const withVolume = m.parts
    .map((p) => ({ part: p, volume: boundsVolume(p) }))
    .filter((x) => x.volume !== undefined && x.volume > 0);
  if (withVolume.length === 0) {
    findings.push("color roles: no part carries relativeBounds; the largest-region check cannot run (record bounds for the dominant part)");
    return findings;
  }
  withVolume.sort((a, b) => b.volume! - a.volume! || (a.part.id < b.part.id ? -1 : 1));
  const body = withVolume[0]!.part;

  const bodyMat = m.materials.find((x) => x.partIds.includes(body.id));
  if (bodyMat?.baseColorHex !== undefined) {
    const d = colorDistance(bodyMat.baseColorHex, dominant);
    if (d > COLOR_ROLE_THRESHOLD) {
      findings.push(
        `color roles: largest part "${body.id}" carries material "${bodyMat.id}" color ${bodyMat.baseColorHex}, but the declared dominant color is ${dominant} (distance ${d.toFixed(2)} > ${COLOR_ROLE_THRESHOLD}); verify the body and feature color roles before delivery - colors must come from the largest coherent region, never from generation order`,
      );
    }
  }

  const matched = m.materials.some((x) => x.baseColorHex !== undefined && colorDistance(x.baseColorHex, dominant) <= COLOR_ROLE_THRESHOLD);
  if (!matched) {
    findings.push(`color roles: no material matches the declared dominant color ${dominant}; at least one material (the body) should carry it`);
  }
  return findings;
}

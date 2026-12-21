// @yuika/core, D187: pola geometri teruji (plan v1.1 sprint section 20,
// "build 5-10 tested geometry patterns"). Tiap pola = template source
// deterministik yang dijamin parse + eval (dilock test). Angelo memakai
// pola ini sebagai batakan saat menulis/refine source manual.
// Semua angka literal (tidak ada Date/random) -> output stabil.

export interface PatternInfo {
  id: string;
  purpose: string;
  source: string;
}

/** 1. Stack vertikal: tumpukan bertumpuk via .on(prev, top). */
export function stackPattern(name = "tower"): string {
  return [
    `scene "Stack pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_base = box(1, 0.2, 1)`,
    ``,
    `part ${name}_mid = cyl(0.35, 0.5).on(${name}_base, top)`,
    `mat color=#c8ccd0 metal=0.1 rough=0.6 name="shell"`,
    ``,
    `part ${name}_cap = sphere(0.25).on(${name}_mid, top)`,
    `mat color=#e8b23a metal=0.3 rough=0.4 name="cap"`,
    ``,
  ].join("\n");
}

/** 2. Repeat radial: elemen mengelilingi sumbu (spoke/jari-jari). */
export function radialRepeatPattern(name = "hub"): string {
  return [
    `scene "Radial repeat pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_core = cyl(0.3, 0.3)`,
    ``,
    `part ${name}_spokes = box(0.12, 0.1, 0.5).move(0, 0.1, 0.3).repeat(6, 0.55, 0)`,
    `mat color=#9aa3ad metal=0.2 rough=0.5 name="spokes"`,
    ``,
    `part ${name}_ring = torus(0.55, 0.05).move(0, 0.15, 0)`,
    ``,
  ].join("\n");
}

/** 3. Repeat linear: baris elemen sejajar. */
export function linearRepeatPattern(name = "fence"): string {
  return [
    `scene "Linear repeat pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_rail = box(1.2, 0.08, 0.08).move(0, 0.5, 0)`,
    ``,
    `part ${name}_pickets = box(0.08, 0.6, 0.08).move(-0.45, 0, 0).repeat(4, 0, 0, 0, 0, 0.4)`,
    `mat color=#8a6d3b rough=0.8 name="wood"`,
    ``,
  ].join("\n");
}

/** 4. Mirrored pair: pasangan simetris sumbu X. */
export function mirroredPairPattern(name = "ears"): string {
  return [
    `scene "Mirrored pair pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_body = sphere(0.5)`,
    ``,
    `part ${name}_l = box(0.1, 0.35, 0.25).move(0.45, 0.45, 0)`,
    `mat color=#e8b23a name="accent"`,
    ``,
    `part ${name}_r = ${name}_l.mirror(x=1)`,
    `mat color=#e8b23a name="accent"`,
    ``,
  ].join("\n");
}

/** 5. Boolean fuse + subtract: badan menyatu dengan potongan. */
export function booleanFusePattern(name = "toy"): string {
  return [
    `scene "Boolean fuse pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_body = box(0.8, 0.5, 0.6).move(0, 0.1, 0) + cyl(0.25, 0.4).move(0, 0.35, 0)`,
    `  - box(0.3, 0.2, 0.2).move(0, 0.2, 0.5)`,
    `mat color=#c8ccd0 metal=0.2 rough=0.5 name="shell"`,
    ``,
  ].join("\n");
}

/** 6. Revolve profile: bentuk putar dari profil 2D (x >= 0). */
export function revolveProfilePattern(name = "vase"): string {
  return [
    `scene "Revolve profile pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name} = revolve([[0.02, 0], [0.18, 0.02], [0.22, 0.25], [0.12, 0.5], [0.16, 0.7], [0.2, 0.8], [0.14, 0.82]], 360)`,
    `mat color=#7f9bb3 rough=0.25 name="glaze"`,
    ``,
  ].join("\n");
}

/** 7. Extrude footprint: prisma dari poligon 2D (x, z). */
export function extrudePattern(name = "wedge"): string {
  return [
    `scene "Extrude pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name} = extrude([[-0.3, -0.2], [0.3, -0.2], [0.3, 0.2], [-0.1, 0.25]], 0.4)`,
    `mat color=#9aa3ad metal=0.1 rough=0.6 name="panel"`,
    ``,
  ].join("\n");
}

/** 8. Layered approximation: tumpukan primitif meniru bentuk majemuk. */
export function layeredApproxPattern(name = "hill"): string {
  return [
    `scene "Layered approximation pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name} = cyl(0.6, 0.25)`,
    `  + cyl(0.45, 0.2).move(0, 0.25, 0)`,
    `  + cyl(0.28, 0.18).move(0, 0.45, 0)`,
    `mat color=#6f8f5f rough=0.9 name="terrain"`,
    ``,
  ].join("\n");
}

/** Semua pola (id stabil untuk listing/testing). */
/** D191: pola mascot fast-path (upgrade v1.2 section 5.1 Stage E +
 *  section 10.2 Benchmark A) - badan sphere putih + dua mata gelap
 *  sebagai ELLIPSOID PIPIH ter-tanam di permukaan menghadap kamera
 *  (bukan tonjolan). Kontrak placement: sphere bottom-anchored (pusat
 *  y = min.y + R); fitur pada gambar depan ditempatkan di permukaan
 *  hemisphere kamera, TIDAK di puncak world-Y. Mata r = mirror mata l. */
export function mascotPattern(name = "mascot"): string {
  return [
    `scene "Mascot fast-path pattern"`,
    `render w=640 h=480 az=0 el=10`,
    ``,
    `part ${name}_body = sphere(0.5)`,
    `mat color=#f5f5f0 name="body"`,
    ``,
    `part ${name}_eye_l = sphere(0.14).scale(x=0.7, y=1, z=0.45).move(0.18, 0.55, 0.42)`,
    `mat color=#1a1a1a name="eyes"`,
    ``,
    `part ${name}_eye_r = ${name}_eye_l.mirror(x=1)`,
    `mat color=#1a1a1a name="eyes"`,
    ``,
  ].join("\n");
}

/** D191: pola C1 simple prop (upgrade v1.2 section 6.4 fast path) -
 *  botol stylized sederhana: badan cyl + tutup box, dua material. */
export function simplePropPattern(name = "bottle"): string {
  return [
    `scene "Simple prop pattern"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_body = cyl(0.35, 1.0)`,
    `mat color=#d9e2ea name="body"`,
    ``,
    `part ${name}_cap = box(0.4, 0.25, 0.4).on(${name}_body, top)`,
    `mat color=#f2b136 name="cap"`,
    ``,
  ].join("\n");
}

export const GEOMETRY_PATTERNS: PatternInfo[] = [
  { id: "stack", purpose: "vertical assembly stacked via .on(part, top)", source: stackPattern() },
  { id: "radial_repeat", purpose: "elements around an axis via .repeat(n, r, a0)", source: radialRepeatPattern() },
  { id: "linear_repeat", purpose: "row of elements via .repeat(n, dx, dy, dz)", source: linearRepeatPattern() },
  { id: "mirrored_pair", purpose: "symmetric counterpart via .mirror(x=1)", source: mirroredPairPattern() },
  { id: "boolean_fuse", purpose: "fused volumes with subtractive cut via + and -", source: booleanFusePattern() },
  { id: "revolve_profile", purpose: "lathe shape from a 2D profile via revolve(pts)", source: revolveProfilePattern() },
  { id: "extrude_footprint", purpose: "prism from a 2D footprint via extrude(pts, h)", source: extrudePattern() },
  { id: "layered_approx", purpose: "complex shape approximated by stacked primitives", source: layeredApproxPattern() },
  { id: "mascot_fast_path", purpose: "D191 mascot: flattened ellipsoid eyes embedded on the body sphere facing the camera", source: mascotPattern() },
  { id: "simple_prop", purpose: "D191 C1 fast path: two-part stylized prop with flat materials", source: simplePropPattern() },
];

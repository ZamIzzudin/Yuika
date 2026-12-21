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

/** D193: resep deterministik C0/C1 (upgrade v1.2 section 7.3 + Batch 4
 *  "pattern library" + Batch 6 "reuse deterministic recipes"). Tiap
 *  resep membawa metadata yang disyaratkan spec: parameter, primitif,
 *  material, konvensi koordinat, kamera, kelas kompleksitas, budget
 *  geometri, aturan validasi, limitasi, dan versi resep. Templates are
 *  starting points, not rigid outputs: bukti referensi (manifest)
 *  MENIMPA asumsi template - tidak sebaliknya. */
export interface RecipeSpec {
  id: string;
  purpose: string;
  source: string;
  recipeVersion: string;
  requiredParams: string[];
  primitiveTypes: string[];
  materialAssignments: string[];
  coordinateConvention: string;
  cameraPreset: string;
  complexityClass: "C0" | "C1";
  expectedBudget: { parts: number; minTris: number };
  validationRules: string[];
  knownLimitations: string[];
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

// D193: resep section 7.3 (sphere family) - fitur wajah TANAM di
// permukaan menghadap kamera (kontrak D191: sphere bottom-anchored,
// pusat y = R; fitur gambar depan di hemisphere kamera, bukan puncak
// world-Y). Fitur dipipihkan sumbu z agar tidak menonjol keluar.

/** 7.3: sphere with mouth. */
export function sphereWithMouthPattern(name = "smiley"): string {
  return [
    `scene "Sphere with mouth recipe"`,
    `render w=640 h=480 az=0 el=10`,
    ``,
    `part ${name}_body = sphere(0.5)`,
    `mat color=#f5f5f0 name="body"`,
    ``,
    `part ${name}_mouth = box(0.3, 0.08, 0.12).move(0, 0.35, 0.44)`,
    `mat color=#8a3b2f name="mouth"`,
    ``,
  ].join("\n");
}

/** 7.3: sphere with eyes and mouth (wajah lengkap). */
export function sphereWithFacePattern(name = "facey"): string {
  return [
    `scene "Sphere with eyes and mouth recipe"`,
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
    `part ${name}_mouth = box(0.3, 0.08, 0.12).move(0, 0.35, 0.44)`,
    `mat color=#8a3b2f name="mouth"`,
    ``,
  ].join("\n");
}

/** 7.3: cube with buttons (tombol = pasangan mirror dipipihkan
 *  menempel muka depan kotak). */
export function cubeWithButtonsPattern(name = "keypad"): string {
  return [
    `scene "Cube with buttons recipe"`,
    `render w=640 h=480 az=0 el=10`,
    ``,
    `part ${name}_body = box(0.8, 0.8, 0.8).move(0, 0.1, 0)`,
    `mat color=#2f3237 name="shell"`,
    ``,
    `part ${name}_btn_l = box(0.12, 0.12, 0.06).move(0.17, 0.55, 0.38)`,
    `mat color=#e8e4d8 name="buttons"`,
    ``,
    `part ${name}_btn_r = ${name}_btn_l.mirror(x=1)`,
    `mat color=#e8e4d8 name="buttons"`,
    ``,
  ].join("\n");
}

/** 7.3: simple stylized head (tengkorak + moncong + telinga mirror). */
export function stylizedHeadPattern(name = "head"): string {
  return [
    `scene "Simple stylized head recipe"`,
    `render w=640 h=480 az=0 el=10`,
    ``,
    `part ${name}_skull = sphere(0.45)`,
    `mat color=#d9c9a8 name="skin"`,
    ``,
    `part ${name}_snout = sphere(0.18).scale(x=1, y=0.8, z=0.9).move(0, 0.4, 0.38)`,
    `mat color=#c9b790 name="snout"`,
    ``,
    `part ${name}_ear_l = box(0.08, 0.3, 0.18).move(0.4, 0.66, 0)`,
    `mat color=#d9c9a8 name="skin"`,
    ``,
    `part ${name}_ear_r = ${name}_ear_l.mirror(x=1)`,
    `mat color=#d9c9a8 name="skin"`,
    ``,
  ].join("\n");
}

/** 7.3: simple low-poly tree (batang + tajuk berlapis, satu solid).
 *  cyl bottom-anchored (y 0..h) - tanpa move, batang berdiri di 0. */
export function lowPolyTreePattern(name = "tree"): string {
  return [
    `scene "Simple low-poly tree recipe"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_trunk = cyl(0.1, 0.45)`,
    `mat color=#7a5a3a rough=0.9 name="bark"`,
    ``,
    `part ${name}_foliage = cyl(0.42, 0.3).move(0, 0.45, 0)`,
    `  + cyl(0.3, 0.25).move(0, 0.75, 0)`,
    `  + cyl(0.16, 0.2).move(0, 1.0, 0)`,
    `mat color=#5f8f4f rough=0.85 name="leaf"`,
    ``,
  ].join("\n");
}

/** 7.3: basic table (4 kaki: repeat linear + mirror z; alas di atas).
 *  Hati-hati: .repeat(n, dx, dy, dz) LINEAR; arg kedua posisional
 *  justru r (radial). Pakai named arg agar eksplisit. */
export function tablePattern(name = "table"): string {
  return [
    `scene "Basic table recipe"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_legs_a = box(0.08, 0.72, 0.08).move(-0.52, 0, -0.36).repeat(n=2, dx=1.04)`,
    `mat color=#8a6d3b rough=0.8 name="wood"`,
    ``,
    `part ${name}_legs_b = ${name}_legs_a.mirror(z=1)`,
    `mat color=#8a6d3b rough=0.8 name="wood"`,
    ``,
    `part ${name}_top = box(1.2, 0.08, 0.8).move(0, 0.72, 0)`,
    `mat color=#a8823f rough=0.7 name="wood"`,
    ``,
  ].join("\n");
}

/** 7.3: basic chair (dudukan + 4 kaki + sandaran). */
export function chairPattern(name = "chair"): string {
  return [
    `scene "Basic chair recipe"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_legs_a = box(0.07, 0.42, 0.07).move(-0.21, 0, -0.19).repeat(n=2, dx=0.42)`,
    `mat color=#8a6d3b rough=0.8 name="wood"`,
    ``,
    `part ${name}_legs_b = ${name}_legs_a.mirror(z=1)`,
    `mat color=#8a6d3b rough=0.8 name="wood"`,
    ``,
    `part ${name}_seat = box(0.5, 0.06, 0.45).move(0, 0.45, 0)`,
    `mat color=#a8823f rough=0.7 name="wood"`,
    ``,
    `part ${name}_back = box(0.5, 0.55, 0.06).move(0, 0.51, -0.2)`,
    `mat color=#a8823f rough=0.7 name="wood"`,
    ``,
  ].join("\n");
}

/** 7.3: simple bottle (revolve profil leher + tutup terpisah).
 *  Profil revolve = poligon AUTO-CLOSED: harus simple (non-self-
 *  intersecting). Lip yang melebar (x naik di titik atas) membuat
 *  closing edge memotong edge leher -> loop atas lenyap (fill rule).
 *  Profil ini monotone mengecil di atasnya - teruji y 0..0.78. */
export function bottlePattern(name = "flask"): string {
  return [
    `scene "Simple bottle recipe"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_body = revolve([[0.02, 0], [0.16, 0.02], [0.17, 0.42], [0.08, 0.5], [0.07, 0.6], [0.05, 0.78]], 360)`,
    `mat color=#cfe0e8 name="glass"`,
    ``,
    `part ${name}_cap = cyl(0.105, 0.08).move(0, 0.78, 0)`,
    `mat color=#f2b136 metal=0.3 name="cap"`,
    ``,
  ].join("\n");
}

/** 7.3: simple container (kotak berdinding via subtract + tutup
 *  TERPISAH - batas mekanis sah, jangan difuse). */
export function containerPattern(name = "box"): string {
  return [
    `scene "Simple container recipe"`,
    `render w=640 h=480 az=35 el=18`,
    ``,
    `part ${name}_shell = box(0.8, 0.5, 0.6) - box(0.7, 0.42, 0.5).move(0, 0.08, 0)`,
    `mat color=#9aa3ad metal=0.2 rough=0.5 name="shell"`,
    ``,
    `part ${name}_lid = box(0.84, 0.06, 0.64).move(0, 0.5, 0)`,
    `mat color=#6b7480 metal=0.2 rough=0.4 name="lid"`,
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
  { id: "sphere_with_mouth", purpose: "D193 recipe 7.3: sphere body with embedded mouth plate facing the camera", source: sphereWithMouthPattern() },
  { id: "sphere_with_eyes_and_mouth", purpose: "D193 recipe 7.3: sphere body with mirrored eyes and mouth", source: sphereWithFacePattern() },
  { id: "cube_with_buttons", purpose: "D193 recipe 7.3: box body with mirrored embedded buttons on the front face", source: cubeWithButtonsPattern() },
  { id: "stylized_head", purpose: "D193 recipe 7.3: sphere skull with snout and mirrored ears", source: stylizedHeadPattern() },
  { id: "low_poly_tree", purpose: "D193 recipe 7.3: cylinder trunk with fused layered foliage", source: lowPolyTreePattern() },
  { id: "basic_table", purpose: "D193 recipe 7.3: four legs (repeat + mirror) with a table top", source: tablePattern() },
  { id: "basic_chair", purpose: "D193 recipe 7.3: seat, four legs, and backrest", source: chairPattern() },
  { id: "simple_bottle", purpose: "D193 recipe 7.3: revolve bottle profile with separate cap", source: bottlePattern() },
  { id: "simple_container", purpose: "D193 recipe 7.3: subtract-hollowed box with separate lid", source: containerPattern() },
];

const Y_UP_BOTTOM = "Y_UP, bottom-anchored on the origin plane, camera-facing features on the +Z hemisphere";
const FRONT_CAM = "front (az=0, el=10) - reference view, single render";
const HERO_CAM = "hero (az=35, el=18) - presentation view";

/** D193: 11 resep C0/C1 persis daftar spec section 7.3, lengkap
 *  dengan metadata + versi. Sumber kebenaran: manifest referensi
 *  menimpa parameter default resep. */
export const RECIPES: RecipeSpec[] = [
  {
    id: "sphere_with_eyes",
    purpose: "sphere body with two mirrored dark eyes embedded on the camera-facing surface",
    source: mascotPattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["sphere", "scale(x,y,z)", "move", "mirror(x=1)"],
    materialAssignments: ["body: light neutral (#f5f5f0)", "eyes: near-black (#1a1a1a)"],
    coordinateConvention: Y_UP_BOTTOM,
    cameraPreset: FRONT_CAM,
    complexityClass: "C1",
    expectedBudget: { parts: 3, minTris: 1500 },
    validationRules: ["eyes z > body z + 20% body radius", "eye top <= body top", "mirror pair equal to 4 decimals"],
    knownLimitations: ["flat colors only (no texture)", "eyes are flattened ellipsoids, not sculpted sockets"],
  },
  {
    id: "sphere_with_mouth",
    purpose: "sphere body with a mouth plate embedded below the eye line",
    source: sphereWithMouthPattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["sphere", "box", "move"],
    materialAssignments: ["body: light neutral", "mouth: dark warm (#8a3b2f)"],
    coordinateConvention: Y_UP_BOTTOM,
    cameraPreset: FRONT_CAM,
    complexityClass: "C0",
    expectedBudget: { parts: 2, minTris: 500 },
    validationRules: ["mouth below body center on the +Z hemisphere", "mouth stays inside the body silhouette"],
    knownLimitations: ["mouth is a flat box, not a curved arc"],
  },
  {
    id: "sphere_with_eyes_and_mouth",
    purpose: "sphere body with mirrored eyes and a mouth (full minimal face)",
    source: sphereWithFacePattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["sphere", "box", "scale(x,y,z)", "move", "mirror(x=1)"],
    materialAssignments: ["body: light neutral", "eyes: near-black", "mouth: dark warm"],
    coordinateConvention: Y_UP_BOTTOM,
    cameraPreset: FRONT_CAM,
    complexityClass: "C1",
    expectedBudget: { parts: 4, minTris: 1500 },
    validationRules: ["eyes above mouth", "mirror pair equal to 4 decimals", "features do not poke out of the silhouette"],
    knownLimitations: ["flat colors only", "no expression control (smile curvature)"],
  },
  {
    id: "cube_with_buttons",
    purpose: "box body with two mirrored buttons on the front face",
    source: cubeWithButtonsPattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["box", "move", "mirror(x=1)"],
    materialAssignments: ["shell: dark neutral (#2f3237)", "buttons: light warm (#e8e4d8)"],
    coordinateConvention: Y_UP_BOTTOM,
    cameraPreset: FRONT_CAM,
    complexityClass: "C1",
    expectedBudget: { parts: 3, minTris: 30 },
    validationRules: ["buttons embedded in the +Z face (not floating)", "mirror pair equal to 4 decimals"],
    knownLimitations: ["buttons are boxes, not cylinders (no rotation needed)", "no button labels"],
  },
  {
    id: "cylinder_with_cap",
    purpose: "cylinder body with a capped top (two-part stylized prop)",
    source: simplePropPattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["cyl", "box", "on(part, top)"],
    materialAssignments: ["body: light cool (#d9e2ea)", "cap: accent (#f2b136)"],
    coordinateConvention: "Y_UP, bottom-anchored via on(part, top)",
    cameraPreset: HERO_CAM,
    complexityClass: "C0",
    expectedBudget: { parts: 2, minTris: 100 },
    validationRules: ["cap sits on the body top with contact, no floating", "cap footprint >= body radius"],
    knownLimitations: ["cyl bottom-anchored (y 0..h): stacking uses on(top) or move()", "no label art"],
  },
  {
    id: "simple_stylized_head",
    purpose: "sphere skull with a snout and mirrored ears",
    source: stylizedHeadPattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["sphere", "box", "scale(x,y,z)", "move", "mirror(x=1)"],
    materialAssignments: ["skin: warm light (#d9c9a8)", "snout: warm mid (#c9b790)"],
    coordinateConvention: Y_UP_BOTTOM,
    cameraPreset: FRONT_CAM,
    complexityClass: "C1",
    expectedBudget: { parts: 4, minTris: 1000 },
    validationRules: ["snout on the +Z lower half", "ears above snout, mirrored", "snout protrudes slightly past the skull surface"],
    knownLimitations: ["no neck or jaw articulation", "ears are boxes (low-poly look by design)"],
  },
  {
    id: "simple_low_poly_tree",
    purpose: "cylinder trunk with fused layered foliage",
    source: lowPolyTreePattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["cyl", "+ (fuse)", "move"],
    materialAssignments: ["bark: brown rough", "leaf: green rough"],
    coordinateConvention: "Y_UP, trunk base at y=0, foliage fused into ONE solid",
    cameraPreset: HERO_CAM,
    complexityClass: "C0",
    expectedBudget: { parts: 2, minTris: 400 },
    validationRules: ["foliage bottom touches trunk top (no gap)", "layer radii decrease upward"],
    knownLimitations: ["cyl bottom-anchored (y 0..h): stacking via explicit move() or on(top)", "no organic noise or color variation"],
  },
  {
    id: "basic_table",
    purpose: "four legs via repeat plus mirror, with a table top",
    source: tablePattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["box", "move", "repeat(n=2, dx)", "mirror(z=1)"],
    materialAssignments: ["wood: single material family, rough 0.7-0.8"],
    coordinateConvention: "Y_UP, legs base at y=0, top above legs",
    cameraPreset: HERO_CAM,
    complexityClass: "C1",
    expectedBudget: { parts: 3, minTris: 30 },
    validationRules: ["exactly 4 legs (2 repeat + mirror)", "top overlaps all leg tops, no gap", "legs symmetric in x and z"],
    knownLimitations: ["no apron/stretchers between legs", "legs are square boxes"],
  },
  {
    id: "basic_chair",
    purpose: "seat, four legs, and a backrest",
    source: chairPattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["box", "move", "repeat(n=2, dx)", "mirror(z=1)"],
    materialAssignments: ["wood: single material family"],
    coordinateConvention: "Y_UP, legs base at y=0, backrest at -Z",
    cameraPreset: HERO_CAM,
    complexityClass: "C1",
    expectedBudget: { parts: 4, minTris: 30 },
    validationRules: ["backrest rises from the seat edge, not the floor", "exactly 4 legs", "backrest on the -Z side (viewer sees the seat front)"],
    knownLimitations: ["no armrests", "seat is flat, no contour"],
  },
  {
    id: "simple_bottle",
    purpose: "revolve bottle profile with a separate cap",
    source: bottlePattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["revolve(pts, deg)", "cyl", "move"],
    materialAssignments: ["glass: light cool, rough 0.1-0.3", "cap: accent metal 0.3"],
    coordinateConvention: "Y_UP, revolve profile from y=0, cap on the neck top",
    cameraPreset: HERO_CAM,
    complexityClass: "C0",
    expectedBudget: { parts: 2, minTris: 400 },
    validationRules: ["profile is a SIMPLE polygon (auto-closed): avoid a flared top lip or the closing edge self-intersects and the top loop vanishes", "cap radius slightly > neck radius", "cap touches the neck (no gap)"],
    knownLimitations: ["cyl bottom-anchored (y 0..h): move() places the cap on the neck", "no liquid or transparency"],
  },
  {
    id: "simple_container",
    purpose: "hollow box (outer minus inner) with a separate lid",
    source: containerPattern(),
    recipeVersion: "1.0",
    requiredParams: ["name"],
    primitiveTypes: ["box", "- (subtract)", "move"],
    materialAssignments: ["shell: neutral metal 0.2", "lid: darker neutral metal 0.2"],
    coordinateConvention: "Y_UP, shell base at y=0, lid sits on the shell rim",
    cameraPreset: HERO_CAM,
    complexityClass: "C1",
    expectedBudget: { parts: 2, minTris: 30 },
    validationRules: ["lid is a SEPARATE part (mechanical boundary, never fuse)", "inner subtract leaves floor + 4 walls", "lid footprint > shell footprint"],
    knownLimitations: ["open-top cavity only via boolean subtract", "no hinge or latch (see kettle Benchmark C for that)"],
  },
];

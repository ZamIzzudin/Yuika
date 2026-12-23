// @yuika/core, D231: geo map chartKind — symbol map (marker per lokasi,
// ukuran ∝ value) di atas silhouette dunia stylized.
//
// Keputusan data (menutup defer "geo map: data boundary + lisensi +
// bundle"): TIDAK membundel dataset boundary sungguhan (Natural Earth
// dsb.). Silhouette di bawah = simplifikasi stylized yang DIAUTORISASI
// sendiri (public domain by authorship, ±3KB) — cukup untuk makna
// "distribusi geografis" di laporan, BUKAN peta survei. Skill wajib
// jujur menyebut ini; koordinat marker sendiri tetap presisi.
//
// Semua fungsi MURNI + DETERMINISTIK (isomorphic, preview = export).
// Proyeksi tunggal: equirectangular (aspek 2:1) — dipilih karena linear
// (marker mapping eksak), tanpa distorsi sudut buruk untuk peta dunia
// kecil, dan mudah dijelaskan. Lat clamp ±85 di skema (kutub ekstrem
// tidak dipakai laporan bisnis).
//
// Sumber konsep: symbol map (MacEachren), sqrt scaling area marker.

/** Satu poligon silhouette: urutan [lon, lat] (derajat, lon timur
 *  positif). Ring tertutup implisit (last→first). Tidak ada ring yang
 *  melintasi ±180 (Chukotka dipangkas di 178 agar aman). */
export type GeoRing = ReadonlyArray<readonly [number, number]>;

// ── silhouette dunia stylized (hand-authored, public domain) ─────────────
// Skala: kontinen ±30-110 titik; pulau kecil 5-12 titik. Semua koordinat
// dibulatkan 0.5°-2°. Total ±340 titik.

const NORTH_AMERICA: GeoRing = [
  [-168, 66], [-166, 60], [-158, 57], [-152, 60], [-146, 60], [-136, 58],
  [-130, 54], [-125, 49], [-124, 43], [-121, 36], [-117, 33], [-113, 29],
  [-110, 24], [-106, 22], [-101, 18], [-96, 16], [-93, 15], [-87, 13],
  [-83, 10], [-78, 8], [-82, 10], [-83, 15], [-87, 21], [-90, 21],
  [-91, 19], [-94, 18], [-97, 21], [-97, 26], [-94, 29], [-89, 29],
  [-83, 28], [-81, 25], [-80, 32], [-76, 35], [-75, 38], [-70, 42],
  [-67, 45], [-64, 46], [-60, 47], [-64, 49], [-58, 50], [-60, 55],
  [-64, 60], [-68, 63], [-74, 66], [-80, 68], [-90, 69], [-100, 69],
  [-110, 68], [-120, 69], [-128, 70], [-135, 69], [-142, 70], [-148, 71],
  [-157, 71], [-163, 68],
];

const GREENLAND: GeoRing = [
  [-43, 60], [-50, 64], [-55, 69], [-60, 75], [-68, 78], [-66, 81],
  [-60, 82], [-50, 82], [-40, 80], [-30, 78], [-22, 73], [-25, 70],
  [-32, 68], [-38, 65], [-42, 62],
];

const SOUTH_AMERICA: GeoRing = [
  [-78, 8], [-72, 12], [-68, 11], [-62, 10], [-60, 8], [-55, 6],
  [-52, 5], [-50, 0], [-44, -3], [-38, -5], [-35, -8], [-39, -13],
  [-40, -20], [-45, -23], [-48, -25], [-53, -33], [-57, -38], [-62, -40],
  [-65, -45], [-68, -50], [-69, -53], [-72, -53], [-73, -46], [-73, -40],
  [-72, -33], [-70, -25], [-70, -18], [-76, -14], [-79, -8], [-81, -5],
  [-80, -1], [-78, 2],
];

const AFRICA: GeoRing = [
  [-6, 35], [0, 36], [10, 37], [15, 32], [20, 32], [25, 32], [30, 31],
  [32, 29], [35, 25], [37, 20], [40, 15], [43, 11], [48, 11], [51, 11],
  [46, 2], [43, 0], [40, -3], [40, -10], [35, -20], [33, -26], [28, -32],
  [27, -34], [20, -34], [17, -30], [15, -25], [12, -16], [13, -10],
  [9, -1], [9, 4], [3, 6], [0, 6], [-3, 5], [-8, 5], [-13, 9], [-17, 14],
  [-16, 20], [-12, 25], [-6, 32],
];

const EURASIA: GeoRing = [
  // Iberia + Med barat
  [-9, 43], [-9, 38], [-7, 37], [-4, 36], [0, 39], [1, 41], [3, 43],
  [5, 43], [8, 44],
  // Italia
  [10, 44], [12, 41], [15, 40], [16, 38], [17, 40], [15, 41], [13, 44],
  [14, 45],
  // Balkan + Yunani
  [17, 43], [19, 42], [21, 40], [22, 37], [24, 38], [26, 39],
  // Laut Hitam (notch)
  [28, 40], [30, 42], [33, 42], [37, 41], [41, 41], [39, 43], [37, 45],
  [34, 45], [32, 46], [29, 45], [27, 43], [26, 41],
  // Turki selatan + Levant + Arab barat
  [29, 36], [36, 36], [35, 33], [34, 31], [32, 30], [35, 28], [36, 25],
  [39, 21], [42, 15], [45, 12], [52, 15], [57, 19], [58, 21],
  // Teluk Persia (notch)
  [57, 24], [57, 27], [50, 29], [50, 26], [54, 24], [56, 23],
  // Makran + India
  [60, 25], [66, 25], [68, 23], [70, 20], [73, 19], [74, 15], [77, 8],
  [80, 13], [82, 16], [87, 21], [91, 22],
  // Burma + Semenanjung Malaya
  [95, 17], [97, 14], [98, 11], [100, 7], [103, 1], [103, 5], [102, 8],
  // Teluk Thailand (notch) + Vietnam
  [100, 13], [103, 11], [105, 10], [109, 12], [109, 15], [106, 19],
  [108, 21],
  // China
  [110, 21], [113, 22], [117, 24], [121, 29], [122, 32], [122, 37],
  [118, 39], [121, 40],
  // Korea
  [125, 39], [126, 37], [127, 35], [129, 36], [129, 38], [131, 42],
  // Laut Jepang + Okhotsk
  [136, 46], [138, 48], [140, 54], [142, 58], [147, 59],
  // Kamchatka
  [155, 56], [157, 51], [160, 54], [163, 58], [165, 61],
  // Chukotka (dipangkas di 178, tidak melintasi ±180)
  [170, 63], [176, 65], [178, 66],
  // Arktik barat
  [176, 68], [170, 70], [160, 70], [150, 72], [140, 73], [128, 72],
  [110, 74], [104, 77], [96, 75], [86, 74], [76, 72], [70, 71],
  [66, 69], [60, 69], [55, 68],
  // Laut Putih (notch) + Kola + Nordkapp
  [40, 65], [36, 67], [33, 69], [26, 71], [20, 70], [15, 68], [12, 65],
  [10, 64],
  // Norwegia barat + Skandinavia (notch Laut Baltik)
  [5, 60], [7, 58], [10, 59], [11, 58], [13, 55], [18, 59], [17, 61],
  [18, 63], [21, 65], [22, 63], [21, 61], [28, 60], [30, 60], [23, 59],
  [19, 57], [19, 55], [13, 54],
  // Denmark (notch kecil)
  [10, 54], [11, 56], [10, 58], [8, 56], [8, 54],
  // Laut Utara + Biscay + tutup di Iberia
  [5, 53], [1, 50], [0, 49], [-2, 49], [-1, 46], [-2, 43], [-8, 44],
];

const BRITAIN: GeoRing = [
  [-5, 50], [-3, 53], [-5, 56], [-3, 58], [-1, 57], [-2, 56], [0, 53],
  [1, 51],
];

const IRELAND: GeoRing = [[-6, 52], [-10, 52], [-10, 54], [-6, 55], [-5, 53]];

const JAPAN: GeoRing = [
  [131, 31], [132, 33], [135, 34], [137, 35], [140, 36], [141, 39],
  [141, 41], [142, 43], [145, 44], [144, 42], [141, 40], [139, 38],
  [136, 37], [133, 34], [131, 33],
];

const SUMATRA: GeoRing = [
  [95, 5], [98, 3], [100, 0], [103, -3], [106, -6], [104, -6],
  [103, -4], [100, -2], [97, 1], [95, 4],
];

const BORNEO: GeoRing = [
  [109, 2], [110, -1], [114, -3], [117, -4], [119, 0], [117, 4],
  [114, 5], [110, 4],
];

const JAVA: GeoRing = [[105, -6], [110, -7], [114, -8], [114, -9], [110, -8], [106, -7]];

const NEW_GUINEA: GeoRing = [
  [131, -1], [135, -2], [138, -4], [141, -5], [147, -6], [150, -9],
  [147, -9], [143, -8], [138, -7], [134, -4], [131, -2],
];

const PHILIPPINES: GeoRing = [
  [120, 18], [122, 14], [124, 11], [126, 9], [124, 10], [121, 14],
  [120, 16],
];

const MADAGASCAR: GeoRing = [[44, -12], [47, -15], [47, -25], [45, -25], [43, -20], [44, -16]];

const AUSTRALIA: GeoRing = [
  [113, -22], [113, -25], [115, -34], [118, -35], [125, -32], [131, -32],
  [136, -35], [138, -34], [141, -38], [144, -38], [147, -38], [150, -37],
  [152, -33], [153, -28], [153, -25], [146, -19], [145, -15], [143, -11],
  [142, -11], [140, -17], [136, -12], [135, -12], [131, -12], [129, -15],
  [126, -14], [122, -17], [114, -22],
];

const NZ_NORTH: GeoRing = [[173, -35], [176, -38], [178, -38], [177, -40], [175, -41], [173, -37]];

const NZ_SOUTH: GeoRing = [[173, -41], [172, -44], [170, -46], [168, -46], [167, -45], [170, -43], [172, -42]];

const CUBA: GeoRing = [[-84, 22], [-80, 23], [-77, 21], [-75, 20], [-78, 21], [-82, 22]];

const ANTARCTICA: GeoRing = [
  [-180, -71], [-160, -75], [-140, -73], [-120, -72], [-100, -72],
  [-80, -70], [-62, -64], [-58, -64], [-40, -72], [-20, -72], [0, -70],
  [20, -70], [40, -68], [60, -67], [80, -67], [100, -66], [120, -66],
  [140, -67], [160, -70], [180, -71], [180, -84], [-180, -84],
];

/** Silhouette dunia stylized (ring per daratan). Renderer web memakai
 *  ini utk latar; TIDAK untuk presisi batas. */
export const GEO_SILHOUETTE: readonly GeoRing[] = [
  NORTH_AMERICA,
  GREENLAND,
  SOUTH_AMERICA,
  AFRICA,
  EURASIA,
  BRITAIN,
  IRELAND,
  JAPAN,
  SUMATRA,
  BORNEO,
  JAVA,
  NEW_GUINEA,
  PHILIPPINES,
  MADAGASCAR,
  AUSTRALIA,
  NZ_NORTH,
  NZ_SOUTH,
  CUBA,
  ANTARCTICA,
];

// ── proyeksi + layout marker ─────────────────────────────────────────────

/** Rect equirectangular 2:1 yang fit di panel (letterbox). */
export function geoMapRect(w: number, h: number): { x: number; y: number; w: number; h: number } {
  const s = Math.min(w / 360, h / 180);
  const mw = 360 * s;
  const mh = 180 * s;
  return { x: (w - mw) / 2, y: (h - mh) / 2, w: mw, h: mh };
}

/** Proyeksi equirectangular → koordinat px dalam rect geoMapRect. */
export function geoProject(
  lat: number,
  lon: number,
  rect: { x: number; y: number; w: number; h: number },
): { x: number; y: number } {
  return {
    x: rect.x + ((lon + 180) / 360) * rect.w,
    y: rect.y + ((90 - lat) / 180) * rect.h,
  };
}

export interface GeoMarkerInput {
  label: string;
  lat: number;
  lon: number;
  value?: number;
}

export interface GeoMarker {
  label: string;
  x: number;
  y: number;
  r: number;
  value?: number;
  /** label digambar DI BAWAH marker (marker dekat tepi atas peta). */
  labelBelow: boolean;
}

export interface GeoLayout {
  rect: { x: number; y: number; w: number; h: number };
  markers: GeoMarker[];
  /** |value| maksimum (0 bila tanpa value). */
  maxAbs: number;
  hasValues: boolean;
}

/** Layout marker geo: proyeksi + radius sqrt-scaled (persepsi area) +
 *  penempatan label deterministik (flip di dekat tepi atas). Murni. */
export function geoLayout(points: readonly GeoMarkerInput[], w: number, h: number): GeoLayout {
  const rect = geoMapRect(w, h);
  const withVal = points.filter((p) => typeof p.value === "number");
  const hasValues = withVal.length === points.length && points.length > 0;
  let maxAbs = 0;
  if (hasValues) {
    for (const p of points) maxAbs = Math.max(maxAbs, Math.abs(p.value ?? 0));
  }
  const markers: GeoMarker[] = points.map((p) => {
    const pos = geoProject(p.lat, p.lon, rect);
    const r = hasValues
      ? 3 + Math.sqrt(Math.abs(p.value ?? 0) / (maxAbs || 1)) * 7
      : 4.5;
    return { label: p.label, x: pos.x, y: pos.y, r, value: p.value, labelBelow: pos.y < rect.y + 18 };
  });
  return { rect, markers, maxAbs, hasValues };
}

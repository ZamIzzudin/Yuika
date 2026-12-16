// P2 (D133): token desain bersama untuk lint desain. Tanpa IO.
// Diadaptasi selektif dari Lakar (github: local repo D:/projects/lakar,
// packages/schema/src/design-tokens.ts + contrast-rules.ts, MIT — lihat
// THIRD-PARTY-NOTICES.md). Model Yuika lebih sederhana: lineHeight adalah
// multiplier (bukan px), jadi token skala tipe hanya menyimpan ukuran;
// nilai lineHeight px Lakar dikonversi jadi multiplier untuk referensi.

/** Grid spacing (px): 2 dan 6 hanya untuk komponen kecil. Sumber: Lakar SPACING. */
export const SPACING_VALUES: readonly number[] = [0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128];

/** Koordinat/ukuran ideal kelipatan grid dasar (2px = "genap"); 4px lebih disarankan. */
export const GRID_BASE = 2;

/**
 * Skala tipe (px). Sumber: Lakar TYPE_SCALE (ukuran saja, tanpa kpi/display
 * tambahan). lineHeight multiplier = lineHeight-px Lakar / size (referensi).
 */
export const TYPE_SCALE: ReadonlyArray<{ size: number; lh: number }> = [
  { size: 12, lh: 16 / 12 },
  { size: 14, lh: 20 / 14 },
  { size: 16, lh: 24 / 16 },
  { size: 18, lh: 28 / 18 },
  { size: 20, lh: 28 / 20 },
  { size: 24, lh: 32 / 24 },
  { size: 28, lh: 36 / 28 },
  { size: 32, lh: 40 / 32 },
  { size: 40, lh: 48 / 40 },
  { size: 48, lh: 56 / 48 },
  { size: 64, lh: 72 / 64 },
];

/** Himpunan ukuran sah (untuk rule type-scale). */
export const TYPE_SCALE_SIZES: ReadonlySet<number> = new Set(TYPE_SCALE.map((t) => t.size));

/** Ukuran teks minimum (px). Sumber: Lakar MIN_TEXT_SIZE. */
export const MIN_TEXT_SIZE = 12;

/** Maksimum keluarga font per halaman. Sumber: Lakar MAX_FONT_FAMILIES. */
export const MAX_FONT_FAMILIES = 2;

/** Rasio kontras minimum WCAG 2 (AA). Sumber: Lakar CONTRAST_MIN. */
export const CONTRAST_MIN = { text: 4.5, large: 3 } as const;

/** Teks besar: >= size px, atau >= boldSize px dengan berat >= boldWeight (WCAG 18pt / 14pt tebal). */
export const LARGE_TEXT = { size: 24, boldSize: 18.66, boldWeight: 700 } as const;

/** Lebar rata-rata karakter sans (fraksi fontSize) untuk estimasi overflow tanpa pengukuran render. */
export const CHAR_WIDTH_FACTOR = 0.6;

/** Ambang luas tumpang-tindih (fraksi dari shape lebih kecil) untuk rule overlap. */
export const OVERLAP_AREA_RATIO = 0.25;

/** Maksimum temuan per respons tool (jaga respons kecil). */
export const MAX_FINDINGS = 8;

/** Nama layer default editor (opsional diikuti angka). Sumber: Lakar DEFAULT_LAYER_NAME. */
export const DEFAULT_LAYER_NAME = /^(rectangle|ellipse|path|group|board|image|svg|frame|rect|circle|text|icon|vector)\s*\d*$/i;

/**
 * Frasa terlarang "slop copy" per bahasa (kata utuh, tanpa beda huruf).
 * Sumber: Lakar content-rules (MIT) - daftar disalin substansial, atribusi di
 * THIRD-PARTY-NOTICES.md. Di-match oleh rule lint "slop" (lint.ts).
 */
export const FORBIDDEN_PHRASES: { id: readonly string[]; en: readonly string[] } = {
  id: [
    "solusi terbaik",
    "revolusioner",
    "tingkatkan produktivitas",
    "pelajari lebih lanjut",
    "klik di sini",
    "lorem ipsum",
    "judul fitur",
  ],
  en: ["learn more", "click here", "unlock", "seamless", "next-level", "game changer", "empower your"],
};

/** Nama layer yang isinya contoh/placeholder (tidak di-lint slop): Input / Placeholder. */
export const PLACEHOLDER_LAYER_NAME = /^(input|placeholder)\b/i;

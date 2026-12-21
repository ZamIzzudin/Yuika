// @yuika/core, D184: vision image blocks - pure helpers.
// Lampiran gambar chat ditanam ke pesan user sebagai field `images`
// (InternalMessage), BUKAN base64 di string content, supaya:
// (1) riwayat/store/emit tetap teks murni, (2) adapter provider memetakan
// blocks ke format masing-masing (image_url / image / inline_data),
// (3) jalur lama (log, trace, kompresi, delegation) tidak berubah sama sekali.
import type { ImageBlock } from "./adapter.js";

/** Marker yang ditanam composer ChatView saat ada lampiran. */
export const ATTACH_MARKER = "[files attached via chat]";

/** Ekstensi gambar yang diizinkan jadi blok vision (selaras D92 IMAGE_EXT). */
export const VISION_IMAGE_EXT = [".png", ".jpg", ".jpeg", ".webp", ".gif"] as const;

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

/** true bila path (relatif workspace) adalah kandidat blok vision. */
export function isImagePath(relPath: string): boolean {
  const lower = relPath.toLowerCase();
  return (VISION_IMAGE_EXT as readonly string[]).some((e) => lower.endsWith(e));
}

/** Ekstensi (lowercase, dengan titik) atau null. */
function extOf(p: string): string | null {
  const i = p.lastIndexOf(".");
  return i < 0 ? null : p.slice(i).toLowerCase();
}

/**
 * Ambil daftar path dari blok marker "[files attached via chat]".
 * Mengembalikan [] bila tidak ada marker (turn tanpa lampiran).
 */
export function parseAttachedPaths(userText: string): string[] {
  const idx = userText.indexOf(ATTACH_MARKER);
  if (idx < 0) return [];
  const rest = userText.slice(idx + ATTACH_MARKER.length);
  const paths: string[] = [];
  for (const line of rest.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    if (!t.startsWith("- ")) break; // blok marker berakhir (baris non-list)
    paths.push(t.slice(2).trim());
  }
  return paths;
}

/**
 * Tanam blok gambar ke pesan user TERAKHIR yang persis `userText`
 * (match by exact string; deterministik). No-op bila blocks kosong.
 */
export function applyImageBlocks(
  messages: { role: string; content: string; images?: ImageBlock[] }[],
  userText: string,
  blocks: ImageBlock[],
): void {
  if (blocks.length === 0) return;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.role !== "user") continue;
    if (m.content !== userText) continue;
    m.images = blocks;
    return;
  }
}

export interface LoadedImage {
  relPath: string;
  block: ImageBlock;
}

/**
 * Muat file gambar dari workspace jadi blok (base64). Path wajib relatif
 * dan aman (tanpa traversal, guard sama spirit readUpload D92). File tak
 * ada / bukan gambar / > 12 MB di-skip dengan alasan (caller memetakan ke
 * warning, bukan error fatal: turn tetap jalan dengan sisa lampiran).
 */
export async function loadImageBlocks(
  workspacePath: string,
  relPaths: string[],
  read: (abs: string) => Promise<Uint8Array>,
  wsRoot?: string,
): Promise<{ images: LoadedImage[]; skipped: string[] }> {
  const { default: path } = await import("node:path");
  const images: LoadedImage[] = [];
  const skipped: string[] = [];
  for (const rel of relPaths) {
    if (
      !isImagePath(rel) ||
      rel.includes("..") ||
      rel.startsWith("/") ||
      rel.startsWith("\\") ||
      rel.includes("\\") ||
      rel.includes("\0")
    ) {
      if (isImagePath(rel)) skipped.push(rel); // gambar tapi ditolak guard → laporkan
      continue;
    }
    // Lampiran chat ditanam sebagai path relatif WORKSPACE (writeUpload
    // mengembalikan relToWs), sedangkan workspacePath sesi ber-project =
    // PROJECT ROOT. Kandidat resolusi: wsRoot/rel (utama) lalu
    // workspacePath/rel (fallback embed relatif-sesi). Kandidat pertama
    // yang terbaca menang; semua tetap divalidasi guard di atas.
    const candidates: string[] = [];
    if (wsRoot) candidates.push(path.resolve(wsRoot, rel));
    candidates.push(path.resolve(workspacePath, rel));
    const unique = candidates.filter((c, i) => candidates.indexOf(c) === i);
    let readOk = false;
    for (const abs of unique) {
      try {
        const bytes = await read(abs);
        if (bytes.length === 0 || bytes.length > 12 * 1024 * 1024) {
          skipped.push(rel);
          readOk = true;
          break;
        }
        const ext = extOf(rel);
        const mimeType = ext ? MIME_BY_EXT[ext] : undefined;
        if (!mimeType) {
          skipped.push(rel);
          readOk = true;
          break;
        }
        images.push({ relPath: rel, block: { type: "image", mimeType, data: toBase64(bytes) } });
        readOk = true;
        break;
      } catch {
        // kandidat berikutnya
      }
    }
    if (!readOk) skipped.push(rel);
  }
  return { images, skipped };
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CH));
  }
  return btoa(bin);
}

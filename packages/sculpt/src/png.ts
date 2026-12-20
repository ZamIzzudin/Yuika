// @yuika/sculpt, D173: encoder PNG minimal (RGB 8-bit, filter 0) —
// deterministik (zlib level fix, tanpa timestamp). Dipakai renderer
// software studio. Node-only (node:zlib) — jalur browser D174 pakai canvas.
import { deflateSync, inflateSync } from "node:zlib";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ (bytes[i] ?? 0)) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(out: number[], type: string, data: Uint8Array): void {
  const typeBytes = new TextEncoder().encode(type);
  const len = data.length;
  out.push((len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff);
  for (const b of typeBytes) out.push(b);
  for (const b of data) out.push(b);
  const crcInput = new Uint8Array(typeBytes.length + data.length);
  crcInput.set(typeBytes, 0);
  crcInput.set(data, typeBytes.length);
  const crc = crc32(crcInput);
  out.push((crc >>> 24) & 0xff, (crc >>> 16) & 0xff, (crc >>> 8) & 0xff, crc & 0xff);
}

/** Tulis PNG dari buffer RGB (w*h*3). */
export function writePng(w: number, h: number, rgb: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (const b of [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) out.push(b);
  // IHDR: w, h, bit depth 8, color type 2 (RGB), deflate, filter 0, no interlace
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w, false);
  dv.setUint32(4, h, false);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  chunk(out, "IHDR", ihdr);
  // scanlines dengan filter byte 0
  const stride = w * 3;
  const raw = new Uint8Array((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < stride; x++) {
      raw[y * (stride + 1) + 1 + x] = rgb[y * stride + x] ?? 0;
    }
  }
  const idat = deflateSync(raw, { level: 6 });
  chunk(out, "IDAT", idat);
  chunk(out, "IEND", new Uint8Array(0));
  return new Uint8Array(out);
}

/** Decode PNG kita sendiri (RGB filter-0) untuk test/pixel-probe. */
export function decodePngRgb(bytes: Uint8Array): { w: number; h: number; rgb: Uint8Array } {
  let pos = 8;
  let w = 0;
  let h = 0;
  const inflateInput: number[] = [];
  while (pos < bytes.length) {
    const len = ((bytes[pos] ?? 0) << 24) | ((bytes[pos + 1] ?? 0) << 16) | ((bytes[pos + 2] ?? 0) << 8) | (bytes[pos + 3] ?? 0);
    const type = String.fromCharCode(bytes[pos + 4] ?? 0, bytes[pos + 5] ?? 0, bytes[pos + 6] ?? 0, bytes[pos + 7] ?? 0);
    const data = bytes.slice(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      w = (data[0] ?? 0) * 16777216 + (data[1] ?? 0) * 65536 + (data[2] ?? 0) * 256 + (data[3] ?? 0);
      h = (data[4] ?? 0) * 16777216 + (data[5] ?? 0) * 65536 + (data[6] ?? 0) * 256 + (data[7] ?? 0);
    } else if (type === "IDAT") {
      for (const b of data) inflateInput.push(b);
    }
    pos += 12 + len;
    if (type === "IEND") break;
  }
  const raw = new Uint8Array(
    inflateSync(new Uint8Array(inflateInput)),
  );
  const stride = w * 3;
  const rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < stride; x++) {
      rgb[y * stride + x] = raw[y * (stride + 1) + 1 + x] ?? 0;
    }
  }
  return { w, h, rgb };
}

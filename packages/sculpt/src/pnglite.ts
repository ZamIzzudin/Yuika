// @yuika/sculpt, D225: encoder PNG browser-safe untuk jalur GLB.
// png.ts pakai node:zlib (kontrak Node-only), sedangkan writeGlb ikut
// ter-bundle ke client web (web.ts -> bridge.ts) — D222 melanggar kontrak
// itu dan mematahkan next build. Modul ini encoder PNG murni JS: DEFLATE
// fixed-Huffman + LZ77 greedy, header zlib 0x78 0x01, tanpa dependensi.
// Bonus determinisme: byte output hanya fungsi input (tidak bergantung
// versi zlib mesin).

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

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + (bytes[i] ?? 0)) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

// DEFLATE: panjang match (code 257..285) dan jarak (code 0..29).
const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

const HASH_BITS = 15;
const HASH_SIZE = 1 << HASH_BITS;
const MAX_CHAIN = 128;
const WINDOW = 32768;
const MIN_MATCH = 3;
const MAX_MATCH = 258;

/** Stream bit DEFLATE: bit di-pack LSB-first; kode Huffman MSB-first. */
class BitWriter {
  private out: number[] = [];
  private cur = 0;
  private curBits = 0;

  pushBitsLsb(value: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.cur |= ((value >>> i) & 1) << this.curBits;
      this.curBits++;
      if (this.curBits === 8) {
        this.out.push(this.cur);
        this.cur = 0;
        this.curBits = 0;
      }
    }
  }

  pushCodeMsb(code: number, count: number): void {
    for (let i = count - 1; i >= 0; i--) {
      this.cur |= ((code >>> i) & 1) << this.curBits;
      this.curBits++;
      if (this.curBits === 8) {
        this.out.push(this.cur);
        this.cur = 0;
        this.curBits = 0;
      }
    }
  }

  finish(): Uint8Array {
    if (this.curBits > 0) {
      this.out.push(this.cur);
    }
    return new Uint8Array(this.out);
  }
}

/** Kode fixed-Huffman untuk simbol literal/panjang (RFC 1951 3.2.6). */
function writeSymbol(w: BitWriter, sym: number): void {
  if (sym <= 143) w.pushCodeMsb(0x30 + sym, 8);
  else if (sym <= 255) w.pushCodeMsb(0x190 + sym - 144, 9);
  else if (sym <= 279) w.pushCodeMsb(sym - 256, 7);
  else w.pushCodeMsb(0xc0 + sym - 280, 8);
}

function lengthCode(len: number): number {
  for (let i = LEN_BASE.length - 1; i >= 0; i--) {
    if (len >= (LEN_BASE[i] ?? 0)) return i;
  }
  return 0;
}

function distCode(dist: number): number {
  for (let i = DIST_BASE.length - 1; i >= 0; i--) {
    if (dist >= (DIST_BASE[i] ?? 0)) return i;
  }
  return 0;
}

/** DEFLATE fixed-Huffman, LZ77 greedy (hash chain, jendela 32k). */
function deflateFixed(data: Uint8Array): Uint8Array {
  const w = new BitWriter();
  // BFINAL=1 (satu blok), BTYPE=01 (fixed Huffman).
  w.pushBitsLsb(1, 1);
  w.pushBitsLsb(1, 2);
  if (data.length < MIN_MATCH) {
    for (let i = 0; i < data.length; i++) {
      writeSymbol(w, data[i] ?? 0);
    }
    writeSymbol(w, 256);
    return w.finish();
  }
  const head = new Int32Array(HASH_SIZE).fill(-1);
  const prev = new Int32Array(data.length).fill(-1);
  const hash = (i: number): number => {
    const v = ((data[i] ?? 0) * 65537 + (data[i + 1] ?? 0) * 257 + (data[i + 2] ?? 0)) & (HASH_SIZE - 1);
    return v >>> 0;
  };
  const insert = (i: number): void => {
    const h = hash(i);
    prev[i] = head[h]!;
    head[h] = i;
  };
  let i = 0;
  while (i < data.length) {
    let bestLen = 0;
    let bestDist = 0;
    if (i + MIN_MATCH <= data.length) {
      const h = hash(i);
      let j = head[h]!;
      let chain = 0;
      while (j >= 0 && chain < MAX_CHAIN && i - j <= WINDOW) {
        let len = 0;
        const maxLen = Math.min(MAX_MATCH, data.length - i);
        while (len < maxLen && (data[j + len] ?? 0) === (data[i + len] ?? 0)) {
          len++;
        }
        if (len > bestLen) {
          bestLen = len;
          bestDist = i - j;
          if (len >= maxLen) break;
        }
        j = prev[j]!;
        chain++;
      }
    }
    if (bestLen >= MIN_MATCH) {
      const lc = lengthCode(bestLen);
      writeSymbol(w, 257 + lc);
      w.pushBitsLsb(bestLen - (LEN_BASE[lc] ?? 0), LEN_EXTRA[lc] ?? 0);
      const dc = distCode(bestDist);
      w.pushCodeMsb(dc, 5);
      w.pushBitsLsb(bestDist - (DIST_BASE[dc] ?? 0), DIST_EXTRA[dc] ?? 0);
      for (let k = 0; k < bestLen; k++) {
        if (i + k + MIN_MATCH <= data.length) insert(i + k);
      }
      i += bestLen;
    } else {
      writeSymbol(w, data[i] ?? 0);
      if (i + MIN_MATCH <= data.length) insert(i);
      i++;
    }
  }
  writeSymbol(w, 256);
  return w.finish();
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

/** Tulis PNG RGB 8-bit filter-0 (kontainer sama dengan png.ts, zlib
 *  dari deflateFixed — browser-safe). Input rgb w*h*3. */
export function writePngLite(w: number, h: number, rgb: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (const b of [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) out.push(b);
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
  const stride = w * 3;
  const raw = new Uint8Array((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < stride; x++) {
      raw[y * (stride + 1) + 1 + x] = rgb[y * stride + x] ?? 0;
    }
  }
  // zlib: CMF 0x78, FLG 0x01 (30721 % 31 == 0), adler32 di akhir.
  const deflated = deflateFixed(raw);
  const idat = new Uint8Array(2 + deflated.length + 4);
  idat[0] = 0x78;
  idat[1] = 0x01;
  idat.set(deflated, 2);
  const ad = adler32(raw);
  idat[2 + deflated.length] = (ad >>> 24) & 0xff;
  idat[2 + deflated.length + 1] = (ad >>> 16) & 0xff;
  idat[2 + deflated.length + 2] = (ad >>> 8) & 0xff;
  idat[2 + deflated.length + 3] = ad & 0xff;
  chunk(out, "IDAT", idat);
  chunk(out, "IEND", new Uint8Array(0));
  return new Uint8Array(out);
}

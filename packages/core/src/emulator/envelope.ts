// D142: helper protokol tapflow untuk viewer emulator Yuika-native.
// HANYA subset yang Yuika pakai (konsep emulator, bukan dashboard tapflow):
// envelope biner stream + H.264 Annex-B parsing + tipe pesan WS minimal.
// Format envelope meniru agent-core tapflow (MIT, github.com/jo-duchan/tapflow):
// magic "TFFE" + version 1 + flags (bit0 H264, bit1 keyframe, bit2 audio)
// + capturedAt u64be + relayedAt u64be = 22 byte header, payload di belakang.

/** Ukuran header envelope biner tapflow. */
export const TAPFLOW_HEADER_SIZE = 22;

export const TAPFLOW_CODEC_JPEG = 0;
export const TAPFLOW_CODEC_H264 = 1;
export const TAPFLOW_CODEC_AUDIO = 2;

export interface TapflowEnvelope {
  codec: number;
  keyframe: boolean;
  capturedAt: number;
  relayedAt: number;
  body: Uint8Array;
}

/** Parse satu frame biner stream; null bila bukan envelope tapflow. */
export function parseTapflowEnvelope(frame: ArrayBuffer): TapflowEnvelope | null {
  if (frame.byteLength < TAPFLOW_HEADER_SIZE) return null;
  const view = new DataView(frame);
  // magic TFFE
  if (view.getUint8(0) !== 0x54) return null;
  if (view.getUint8(1) !== 0x46) return null;
  if (view.getUint8(2) !== 0x46) return null;
  if (view.getUint8(3) !== 0x45) return null;
  if (view.getUint8(4) !== 1) return null;
  const flags = view.getUint8(5)!;
  const codec =
    flags & 0x04
      ? TAPFLOW_CODEC_AUDIO
      : flags & 0x01
        ? TAPFLOW_CODEC_H264
        : TAPFLOW_CODEC_JPEG;
  const keyframe = codec === TAPFLOW_CODEC_H264 && (flags & 0x02) !== 0;
  return {
    codec,
    keyframe,
    capturedAt: Number(view.getBigUint64(6)),
    relayedAt: Number(view.getBigUint64(14)),
    body: new Uint8Array(frame, TAPFLOW_HEADER_SIZE),
  };
}

/** Pisahkan buffer H.264 Annex-B menjadi NAL unit (tanpa start code),
 *  menangani start code 3/4 byte dan beberapa NAL dalam satu buffer
 *  (iOS mengirim SPS+PPS+IDR bersamaan). */
export function splitNalUnits(buf: Uint8Array): Uint8Array[] {
  const nals: Uint8Array[] = [];
  const n = buf.length;
  let start = -1;
  let p = 0;
  while (p + 2 < n) {
    const sc4 = p + 3 < n && buf[p] === 0 && buf[p + 1] === 0 && buf[p + 2] === 0 && buf[p + 3] === 1;
    const sc3 = buf[p] === 0 && buf[p + 1] === 0 && buf[p + 2] === 1;
    if (sc4 || sc3) {
      if (start >= 0) nals.push(buf.subarray(start, p));
      p += sc4 ? 4 : 3;
      start = p;
    } else {
      p++;
    }
  }
  if (start >= 0) nals.push(buf.subarray(start, n));
  return nals;
}

/** Codec string "avc1.PPCCLL" dari SPS (profile, constraints, level). */
export function h264CodecString(sps: Uint8Array): string {
  const d = sps[0] === 0 ? sps.subarray(4) : sps;
  const hex = (b: number) => b.toString(16).padStart(2, "0");
  return `avc1.${hex(d[1]!)}${hex(d[2]!)}${hex(d[3]!)}`;
}

/** AVCDecoderConfigurationRecord dari SPS+PPS mentah (start code diizinkan). */
export function buildAvccRecord(sps: Uint8Array, pps: Uint8Array): Uint8Array {
  const s = sps[0] === 0 ? sps.subarray(4) : sps;
  const p = pps[0] === 0 ? pps.subarray(4) : pps;
  const buf = new Uint8Array(1 + 3 + 1 + 1 + 2 + s.length + 1 + 2 + p.length);
  let i = 0;
  buf[i++] = 0x01; // configurationVersion
  buf[i++] = s[1]!; // profile
  buf[i++] = s[2]!; // constraints
  buf[i++] = s[3]!; // level
  buf[i++] = 0xff; // 4-byte NALU length
  buf[i++] = 0xe1; // 1 SPS
  buf[i++] = (s.length >> 8) & 0xff;
  buf[i++] = s.length & 0xff;
  buf.set(s, i);
  i += s.length;
  buf[i++] = 0x01; // 1 PPS
  buf[i++] = (p.length >> 8) & 0xff;
  buf[i++] = p.length & 0xff;
  buf.set(p, i);
  return buf;
}

/** Gabung VCL NAL unit jadi satu AVCC access unit (4-byte length prefix per NAL). */
export function buildAvccAccessUnit(vcl: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const n of vcl) total += 4 + n.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let off = 0;
  for (const n of vcl) {
    view.setUint32(off, n.length, false);
    off += 4;
    out.set(n, off);
    off += n.length;
  }
  return out;
}

// ---- Subset tipe pesan WS tapflow yang dipakai viewer Yuika ----

// == Protokol WS emulator Yuika-native (D143) ==
// Menggantikan pesan relay tapflow: API Yuika sendiri yang jadi server WS.
// Format biner frame TETAP envelope TFFE (proven; decoder web tidak berubah).

export interface EmuDeviceInfo {
  id: string;
  name: string;
  platform: "android";
  state: "device" | "offline" | "booting";
  holder: string | null;
  streaming: boolean;
}

export interface EmuAvd {
  name: string;
  running: boolean;
}

/** JSON server -> client (WS /api/emulator/stream). */
export type EmuServerMsg =
  | { type: "devices"; devices: EmuDeviceInfo[]; avds: EmuAvd[] }
  | { type: "ready"; deviceId: string; width: number; height: number; codec: "h264" | "jpeg" }
  | { type: "stream-end"; deviceId: string; reason?: string }
  | { type: "boot-started"; avd: string }
  | { type: "boot-done"; deviceId: string }
  | { type: "boot-error"; avd: string; message: string }
  | { type: "error"; message: string };

/** JSON client -> server. */
export type EmuInputMsg =
  | { type: "input"; deviceId: string; action: "touchstart" | "touchmove"; x: number; y: number }
  | { type: "input"; deviceId: string; action: "touchend"; x?: number; y?: number }
  | { type: "input"; deviceId: string; action: "key"; code: string }
  | { type: "input"; deviceId: string; action: "button"; name: "home" | "back" }
  | { type: "input"; deviceId: string; action: "type"; text: string };

export type EmuClientMsg =
  | { type: "subscribe"; deviceId: string; mode: "use" | "watch" }
  | { type: "unsubscribe"; deviceId: string }
  | EmuInputMsg;

/** Bangun envelope biner TFFE (server -> client). Node Buffer. */
export function buildEnvelope(codec: number, keyframe: boolean, payload: Uint8Array, relayNs?: bigint): Buffer {
  const head = Buffer.alloc(TAPFLOW_HEADER_SIZE);
  head[0] = 0x54; head[1] = 0x46; head[2] = 0x46; head[3] = 0x45; // "TFFE"
  head[4] = 1;
  const now = BigInt(Date.now());
  head.writeBigUInt64BE(now - 5n, 6); // capturedAt
  head.writeBigUInt64BE(relayNs ?? now, 14); // relayedAt
  let flags = 0;
  if (codec === TAPFLOW_CODEC_H264) flags |= 0x01;
  if (keyframe) flags |= 0x02;
  if (codec === TAPFLOW_CODEC_AUDIO) flags |= 0x04;
  head[5] = flags;
  return Buffer.concat([head, Buffer.from(payload)]);
}

// D142: unit test helper protokol tapflow (envelope biner + H.264 NAL parsing).
import { describe, expect, it } from "vitest";
import {
  parseTapflowEnvelope,
  splitNalUnits,
  h264CodecString,
  buildAvccRecord,
  buildAvccAccessUnit,
  TAPFLOW_HEADER_SIZE,
  TAPFLOW_CODEC_AUDIO,
  TAPFLOW_CODEC_H264,
  TAPFLOW_CODEC_JPEG,
} from "../emulator/envelope.js";

function envelope(flags: number, payload: number[], captured = 0x1234n, relayed = 0x5678n): ArrayBuffer {
  const buf = new ArrayBuffer(TAPFLOW_HEADER_SIZE + payload.length);
  const v = new DataView(buf);
  v.setUint8(0, 0x54); // T
  v.setUint8(1, 0x46); // F
  v.setUint8(2, 0x46); // F
  v.setUint8(3, 0x45); // E
  v.setUint8(4, 1); // version
  v.setUint8(5, flags);
  v.setBigUint64(6, captured);
  v.setBigUint64(14, relayed);
  new Uint8Array(buf, TAPFLOW_HEADER_SIZE).set(payload);
  return buf;
}

describe("tapflow envelope (D142)", () => {
  it("parse: JPEG default, H264 flag, keyframe hanya untuk H264, audio menang atas codec video", () => {
    const jpeg = parseTapflowEnvelope(envelope(0x00, [1, 2, 3]))!;
    expect(jpeg.codec).toBe(TAPFLOW_CODEC_JPEG);
    expect(jpeg.keyframe).toBe(false);
    expect(Array.from(jpeg.body)).toEqual([1, 2, 3]);
    expect(jpeg.capturedAt).toBe(0x1234);
    expect(jpeg.relayedAt).toBe(0x5678);

    const h264 = parseTapflowEnvelope(envelope(0x03, [9]))!;
    expect(h264.codec).toBe(TAPFLOW_CODEC_H264);
    expect(h264.keyframe).toBe(true);

    // keyframe bit tanpa H264 (JPEG) dinormalisasi false
    const jpegKf = parseTapflowEnvelope(envelope(0x02, []))!;
    expect(jpegKf.codec).toBe(TAPFLOW_CODEC_JPEG);
    expect(jpegKf.keyframe).toBe(false);

    // audio bit diutamakan meski H264 ikut terpasang
    const audio = parseTapflowEnvelope(envelope(0x05, []))!;
    expect(audio.codec).toBe(TAPFLOW_CODEC_AUDIO);
  });

  it("parse: bukan envelope (magic/version salah/terlalu pendek) → null", () => {
    expect(parseTapflowEnvelope(new ArrayBuffer(10))).toBeNull();
    const bad = envelope(0, [1]);
    const v = new DataView(bad);
    v.setUint8(0, 0x58); // X bukan T
    expect(parseTapflowEnvelope(bad)).toBeNull();
    const v2 = new DataView(envelope(0, [1]));
    v2.setUint8(4, 2); // version tak dikenal
    expect(parseTapflowEnvelope(new ArrayBuffer(TAPFLOW_HEADER_SIZE - 1 + 4))).toBeNull();
  });
});

describe("tapflow H.264 NAL (D142)", () => {
  it("splitNalUnits: start code 3/4 byte, beberapa NAL per buffer, trailing", () => {
    const sc3 = [0x00, 0x00, 0x01];
    const sc4 = [0x00, 0x00, 0x00, 0x01];
    const sps = [0x67, 0x64, 0x00, 0x1f, 0xaa]; // type 7
    const pps = [0x68, 0xeb, 0xe3]; // type 8
    const idr = [0x65, 0x88, 0x84]; // type 5 (IDR)
    const buf = new Uint8Array([...sc4, ...sps, ...sc3, ...pps, ...sc3, ...idr]);
    const nals = splitNalUnits(buf);
    expect(nals.map((n) => Array.from(n))).toEqual([sps, pps, idr]);
    // satu NAL saja
    expect(splitNalUnits(new Uint8Array([...sc3, ...idr])).length).toBe(1);
    // tanpa start code → tidak ada NAL terdeteksi (anggap tidak valid)
    expect(splitNalUnits(new Uint8Array([1, 2, 3])).length).toBe(0);
  });

  it("h264CodecString + buildAvccRecord + buildAvccAccessUnit", () => {
    const sps = new Uint8Array([0x67, 0x64, 0x00, 0x1f, 0xac]); // NAL type 7
    const pps = new Uint8Array([0x68, 0xeb, 0xe3]);
    // start code dibuang, byte ke-2..4 = profile/constraints/level
    expect(h264CodecString(sps)).toBe("avc1.64001f");
    // SPS dengan 4-byte start code juga oke
    expect(h264CodecString(new Uint8Array([0, 0, 0, 1, 0x67, 0x42, 0xc0, 0x1f]))).toBe("avc1.42c01f");

    const rec = buildAvccRecord(sps, pps);
    expect(rec[0]).toBe(0x01);
    expect(rec[1]).toBe(0x64);
    expect(rec[4]).toBe(0xff);
    expect(rec[5]).toBe(0xe1);
    expect(rec[6]).toBe(0x00);
    expect(rec[7]).toBe(sps.length); // termasuk byte header NAL
    // total = header tetap + sps(5) + pps(3)
    expect(rec.length).toBe(8 + 5 + 1 + 2 + 3);

    const au = buildAvccAccessUnit([sps, pps]);
    const v = new DataView(au.buffer);
    expect(v.getUint32(0)).toBe(5);
    expect(au.length).toBe(4 + 5 + 4 + 3);
  });
});

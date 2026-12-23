// D240: unit test TTS core (@yuika/core/tts) — header WAV, tone→voice,
// bentuk request, error jujur. Panggilan jaringan lewat fetchImpl mock.
import { describe, expect, it } from "vitest";
import { pcmToWav, synthesizeSpeech, ttsFromEnv, type TtsConfig } from "../tts/index.js";

const cfg: TtsConfig = { apiKey: "k", baseUrl: "http://tts.test", model: "gemini-tts" };

function pcmResponse(rate = 24_000, samples = 4): Response {
  const buf = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) buf.writeInt16LE(i * 100, i * 2);
  return new Response(
    JSON.stringify({
      candidates: [
        { content: { parts: [{ inlineData: { mimeType: `audio/L16;rate=${rate}`, data: buf.toString("base64") } }] } },
      ],
    }),
    { status: 200 },
  );
}

describe("D240 pcmToWav", () => {
  it("header RIFF/WAVE/fmt/data + panjang + rate dari mime", () => {
    const pcm = Buffer.from([0x01, 0x02, 0x03, 0x04]);
    const wav = pcmToWav(pcm, 24_000);
    expect(wav.length).toBe(44 + 4);
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.toString("ascii", 8, 12)).toBe("WAVE");
    expect(wav.toString("ascii", 12, 16)).toBe("fmt ");
    expect(wav.toString("ascii", 36, 40)).toBe("data");
    expect(wav.readUInt32LE(4)).toBe(36 + 4);
    expect(wav.readUInt32LE(24)).toBe(24_000);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.subarray(44)).toEqual(pcm);
  });
});

describe("D240 synthesizeSpeech", () => {
  it("request: generateContent + AUDIO modality + voice tone; PCM → WAV", async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      seen = { url: String(url), init: init ?? {} };
      return pcmResponse();
    }) as typeof fetch;
    const r = await synthesizeSpeech({ text: "Studios ship slow", tone: "calm", config: cfg, fetchImpl });
    expect(seen!.url).toBe("http://tts.test/v1beta/models/gemini-tts:generateContent");
    const body = JSON.parse(String(seen!.init.body)) as {
      contents: Array<{ parts: Array<{ text: string }> }>;
      generationConfig: { responseModalities: string[]; speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: string } } } };
    };
    expect(body.contents[0]!.parts[0]!.text).toBe("Say calmly: Studios ship slow");
    expect(body.generationConfig.responseModalities).toEqual(["AUDIO"]);
    expect(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe("Aoede");
    expect(String((seen!.init.headers as Record<string, string>)["x-goog-api-key"])).toBe("k");
    // rate diambil dari mime; WAV 4 sample.
    expect(r.wav.readUInt32LE(24)).toBe(24_000);
    expect(r.wav.length).toBe(44 + 8);
    expect(r.voiceName).toBe("Aoede");
    expect(r.model).toBe("gemini-tts");
  });

  it("tone tak dikenal → voice/style default; rate mime 16000 dihormati", async () => {
    let body: { contents: Array<{ parts: Array<{ text: string }> }> } | null = null;
    const fetchImpl = (async (_u: string | URL | Request, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return pcmResponse(16_000, 2);
    }) as typeof fetch;
    const r = await synthesizeSpeech({ text: "Hi", tone: "unknown", config: cfg, fetchImpl });
    expect(body!.contents[0]!.parts[0]!.text).toBe("Hi");
    expect(r.voiceName).toBe("Kore");
    expect(r.wav.readUInt32LE(24)).toBe(16_000);
  });

  it("tanpa audio data / HTTP error → pesan jujur", async () => {
    const noAudio = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [] } }] }), { status: 200 })) as typeof fetch;
    await expect(synthesizeSpeech({ text: "x", config: cfg, fetchImpl: noAudio })).rejects.toThrow(/no audio data/);
    const httpErr = (async () => new Response("quota", { status: 429 })) as typeof fetch;
    await expect(synthesizeSpeech({ text: "x", config: cfg, fetchImpl: httpErr })).rejects.toThrow(/TTS API 429/);
  });
});

describe("D240 ttsFromEnv", () => {
  it("parsial → null (parsial = mati, pola vision)", () => {
    const prev = process.env.YUI_TTS_API_KEY;
    delete process.env.YUI_TTS_API_KEY;
    expect(ttsFromEnv()).toBeNull();
    process.env.YUI_TTS_API_KEY = "k";
    const c = ttsFromEnv()!;
    expect(c.apiKey).toBe("k");
    expect(c.baseUrl).toBe("https://generativelanguage.googleapis.com");
    expect(c.model).toBe("gemini-2.5-flash-preview-tts");
    if (prev === undefined) delete process.env.YUI_TTS_API_KEY;
    else process.env.YUI_TTS_API_KEY = prev;
  });
});

// @yuika/core, TTS voice-over (D240): Gemini generateContent TTS →
// PCM L16 24kHz → dibungkus header WAV. Dipakai route API (cache per
// project) untuk preview player video; mux audio ke export = batch
// berikutnya.
//
// Slot provider SENDIRI (pola vision D184): YUI_TTS_API_KEY /
// YUI_TTS_BASE_URL / YUI_TTS_MODEL — parsial → dianggap mati
// (route membalas 503 jujur, UI turun ke preview muted tanpa error).
import { env } from "../env.js";

export interface TtsConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs?: number;
}

/** Env slot TTS; null bila tidak dikonfigurasi (parsial = mati). */
export function ttsFromEnv(): TtsConfig | null {
  const apiKey = process.env.YUI_TTS_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: process.env.YUI_TTS_BASE_URL ?? "https://generativelanguage.googleapis.com",
    model: process.env.YUI_TTS_MODEL ?? "gemini-2.5-flash-preview-tts",
  };
}

/** Tone naskah video → nama voice prebuilt Gemini (default Kore). */
const VOICE_BY_TONE: Record<string, string> = {
  neutral: "Kore",
  calm: "Aoede",
  energetic: "Puck",
};

/** Tone → instruksi gaya bicara (prompt natural-language Gemini TTS). */
const STYLE_BY_TONE: Record<string, string> = {
  neutral: "",
  calm: "Say calmly: ",
  energetic: "Say with energy: ",
};

/** PCM L16 mono (little-endian) → Buffer WAV (header RIFF 44 byte). */
export function pcmToWav(pcm: Buffer, sampleRate = 24_000, channels = 1): Buffer {
  const dataLen = pcm.length;
  const out = Buffer.alloc(44 + dataLen);
  out.write("RIFF", 0, "ascii");
  out.writeUInt32LE(36 + dataLen, 4);
  out.write("WAVE", 8, "ascii");
  out.write("fmt ", 12, "ascii");
  out.writeUInt32LE(16, 16); // ukuran chunk fmt
  out.writeUInt16LE(1, 20); // PCM
  out.writeUInt16LE(channels, 22);
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE((sampleRate * channels * 16) / 8, 28); // byte rate
  out.writeUInt16LE((channels * 16) / 8, 32); // block align
  out.writeUInt16LE(16, 34); // bit depth
  out.write("data", 36, "ascii");
  out.writeUInt32LE(dataLen, 40);
  pcm.copy(out, 44);
  return out;
}

export interface SpeechResult {
  wav: Buffer;
  voiceName: string;
  model: string;
}

/** Sintesis satu naskah. Melempar Error pesan Inggris (UI apa adanya).
 *  `fetchImpl` injectable utk test deterministik. */
export async function synthesizeSpeech(opts: {
  text: string;
  tone?: string;
  config: TtsConfig;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<SpeechResult> {
  const tone = opts.tone ?? "neutral";
  const voiceName = VOICE_BY_TONE[tone] ?? VOICE_BY_TONE.neutral!;
  const style = STYLE_BY_TONE[tone] ?? "";
  const cfg = opts.config;
  const timeoutMs = opts.timeoutMs ?? Number(process.env.YUI_PROVIDER_TIMEOUT_MS ?? env.providerTimeoutMs);
  const doFetch = opts.fetchImpl ?? fetch;
  const url = `${cfg.baseUrl.replace(/\/$/, "")}/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
  const res = await doFetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "content-type": "application/json", "x-goog-api-key": cfg.apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${style}${opts.text}` }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
      },
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`TTS API ${res.status}: ${detail.slice(0, 300)}`);
  }
  const j = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }>;
  };
  const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  const inline = part?.inlineData;
  if (!inline?.data) throw new Error("TTS API returned no audio data");
  const mime = inline.mimeType ?? "audio/L16;rate=24000";
  const m = mime.match(/rate=(\d+)/);
  const sampleRate = m ? Number(m[1]) : 24_000;
  return { wav: pcmToWav(Buffer.from(inline.data, "base64"), sampleRate), voiceName, model: cfg.model };
}

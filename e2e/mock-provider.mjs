// mock provider OpenAI-compatible untuk E2E smoke.
// Deterministik & tanpa biaya: spec mengantri "script" jawaban via POST /__script,
// server menjawab POST /v1/chat/completions dengan SSE stream standar OpenAI.
// Panggilan tanpa script (mis. learn nudge) dijawab fallback "ok".
import http from "node:http";

const PORT = Number(process.env.E2E_MOCK_PORT ?? 3299);

/** FIFO script: { text?, reasoning?, toolCalls?: [{ id, name, args }] } */
const queue = [];
/** D184: rekaman request chat/completions terakhir (assert vision routing). */
const lastRequests = [];
/** D240: rekaman panggilan TTS (text + voice + model). */
const ttsRequests = [];
let n = 0;

function sse(res, obj) {
  res.write(`data: ${JSON.stringify(obj)}\n\n`);
}

function chunk(delta, finish = null) {
  return {
    id: `cmpl-mock-${++n}`,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model: "mock-model",
    choices: [{ index: 0, delta, finish_reason: finish }],
  };
}

/** Jawab satu completion sesuai script (atau fallback). */
function answer(res, script) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
  // reasoning_content (GLM-compat), streaming "thinking"
  if (script?.reasoning) for (const w of script.reasoning.split(" ")) sse(res, chunk({ reasoning_content: w + " " }));
  if (script?.text) for (const w of script.text.split(" ")) sse(res, chunk({ content: w + " " }));
  if (script?.toolCalls?.length) {
    // kirim seluruh args dalam satu delta per call (SDK openai meng-akumulasi per index)
    for (let i = 0; i < script.toolCalls.length; i++) {
      const c = script.toolCalls[i];
      sse(res, chunk({ tool_calls: [{ index: i, id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } }] }));
    }
    sse(res, chunk({}, "tool_calls"));
  } else {
    sse(res, chunk({}, "stop"));
  }
  res.write("data: [DONE]\n\n");
  res.end();
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  if (req.method === "GET" && url.pathname === "/__health") {
    res.writeHead(200).end("ok");
    return;
  }
  // D240: endpoint TTS Gemini-compat (generateContent + responseModalities
  // AUDIO) → PCM sine 440Hz 0.5s 24kHz L16 mono (deterministik, kecil).
  // Rekaman permintaan: GET /__tts (jumlah + teks terakhir).
  if (req.method === "POST" && /:generateContent$/.test(url.pathname)) {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      const isTts = (body.generationConfig?.responseModalities ?? []).includes("AUDIO");
      if (!isTts) {
        res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "not a TTS request" }));
        return;
      }
      const text = String(body.contents?.[0]?.parts?.[0]?.text ?? "");
      const voice = body.generationConfig?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName ?? null;
      ttsRequests.push({ text, voice, model: (url.pathname.split("/").pop() ?? "").split(":")[0] });
      if (ttsRequests.length > 40) ttsRequests.shift();
      // 0.5s sine 440Hz, L16 mono 24kHz = 12000 sample = 24000 byte.
      const samples = 12_000;
      const buf = Buffer.alloc(samples * 2);
      for (let i = 0; i < samples; i++) {
        const v = Math.round(Math.sin((2 * Math.PI * 440 * i) / 24_000) * 8000);
        buf.writeInt16LE(v, i * 2);
      }
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ inlineData: { mimeType: "audio/L16;rate=24000", data: buf.toString("base64") } }],
              },
            },
          ],
        }),
      );
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/__tts") {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ count: ttsRequests.length, last: ttsRequests[ttsRequests.length - 1] ?? null }));
    return;
  }
  if (req.method === "GET" && url.pathname === "/__queue") {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ pending: queue.length }));
    return;
  }
  if (req.method === "POST" && url.pathname === "/__script") {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      // menerima satu objek atau array
      const parsed = JSON.parse(body || "{}");
      if (Array.isArray(parsed)) queue.push(...parsed);
      else queue.push(parsed);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ pending: queue.length }));
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/__last") {
    const last = lastRequests[lastRequests.length - 1] ?? null;
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        count: lastRequests.length,
        model: last?.model ?? null,
        images: last?.images ?? 0,
        imageMimes: last?.imageMimes ?? [],
      }),
    );
    return;
  }
  if (req.method === "POST" && url.pathname.endsWith("/chat/completions")) {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => {
      // D184: rekam ringkasan (model + jumlah blok gambar di messages).
      try {
        const body = JSON.parse(raw || "{}");
        let images = 0;
        const imageMimes = [];
        for (const m of body.messages ?? []) {
          if (Array.isArray(m.content)) {
            for (const part of m.content) {
              if (part?.type === "image_url") {
                images++;
                imageMimes.push(String(part.image_url?.url ?? "").slice(5, 20).split(";")[0] ?? "?");
              }
            }
          }
        }
        lastRequests.push({ model: body.model, images, imageMimes });
        if (lastRequests.length > 20) lastRequests.shift();
      } catch {
        lastRequests.push({ model: null, images: 0, imageMimes: [] });
      }
      // konsumsi script FIFO; tanpa script → fallback netral
      const script = queue.shift() ?? { text: "ok" };
      // D203: delayMs opsional — tahan SSE sebelum streaming dimulai
      // (jendela busy utk test indikator/modal thinking).
      if (script?.delayMs) setTimeout(() => answer(res, script), script.delayMs);
      else answer(res, script);
    });
    return;
  }
  res.writeHead(404).end("not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-provider] http://127.0.0.1:${PORT} (openai-compat, queue=${queue.length})`);
});

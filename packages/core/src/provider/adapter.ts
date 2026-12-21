// @yuika/core, provider abstraction (OpenAI-compatible first; more adapters later).
// Invariant: ALL model access goes through this interface; loop.ts never imports a provider.

export interface ToolCallRequest {
  id: string;
  name: string;
  args: Record<string, unknown>;
  /** P0-QUA-2: args mentah saat provider mengirim arguments yang BUKAN JSON
   *  valid (adapter gagal parse). Loop tidak men-dispatch tool; error
   *  actionable dikirim sebagai tool result supaya model self-correct. */
  rawArgs?: string;
  /** Alasan parse gagal (pesan JSON.parse), utk pesan error. */
  argsParseError?: string;
}

/** Gambar ter-embed (base64, tanpa prefix data:) — menempel pada
 *  pesan user (field opsional `images`, D184). Riwayat/store menyimpan
 *  teks murni; blocks hanya hidup di request build (in-memory). */
export interface ImageBlock {
  type: "image";
  mimeType: string;
  data: string;
}

/** Format pesan internal, konvergen dari/ke format provider apa pun (pola Hermes §4.1). */
export interface InternalMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** D184: lampiran gambar untuk turn user (vision). Adapters memetakan ke
   *  image_url (OpenAI) / image source (Anthropic) / inline_data (Gemini). */
  images?: ImageBlock[];
  toolCalls?: ToolCallRequest[];
  toolCallId?: string;
}

export interface ToolSchema {
  name: string;
  description: string;
  /** JSON Schema object (bukan zod), bentuk yang dikirim ke provider. */
  parameters: Record<string, unknown>;
}

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export type ProviderChunk =
  | { type: "text_delta"; delta: string }
  | { type: "reasoning_delta"; delta: string }
  | {
      type: "done";
      finishReason: "stop" | "tool_calls" | "length" | "error";
      text: string;
      toolCalls: ToolCallRequest[];
      usage?: TokenUsage;
    };

export interface ChatRequest {
  model: string;
  messages: InternalMessage[];
  tools: ToolSchema[];
  signal?: AbortSignal;
}

export type ProviderDone = Extract<ProviderChunk, { type: "done" }>;

export interface ProviderAdapter {
  readonly id: string;
  chatStream(req: ChatRequest, onChunk: (c: ProviderChunk) => void): Promise<ProviderDone>;
}

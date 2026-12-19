// @yuika/core, tool registry (pola registry Hermes §4.2)
// register() → dispatch() dengan validasi zod + gerbang approval. Semua tool return JSON.
// Parameters may be a zod schema OR raw JSON Schema (from MCP servers);
// JSON Schema is validated via ajv (compiled once, cached).
import { z } from "zod";
import Ajv, { type ValidateFunction } from "ajv";
import type { EventDraft } from "@yuika/contracts";

export interface ToolContext {
  sessionId: string;
  turnId: string;
  workspacePath: string;
  /** Caller persona/project, used for vault scope visibility.
   *  Optional (legacy tools and tests may omit it). */
  personaId?: string;
  projectId?: string | null;
  emit: (draft: EventDraft) => void;
  requestApproval: (tool: string, args: Record<string, unknown>, reason: string) => Promise<boolean>;
  /** P0-QUA-1: sinyal Stop user. Tool yang berjalan lama (run_command,
   *  sandbox, web_fetch, workshop) wajib menghormatikan: hentikan proses/
   *  fetch dalam < 1 dtk setelah abort. Optional — tool lama/test boleh
   *  mengabaikan (loop tetap keluar graceful antar round). */
  signal?: AbortSignal;
}

export interface ToolResult {
  result: unknown;
  isError?: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  /** zod schema (internal tool) OR a JSON Schema object (MCP tool). */
  parameters: z.ZodTypeAny | Record<string, unknown>;
  handler: (args: any, ctx: ToolContext) => Promise<ToolResult>;
  /** Return alasan (string) bila panggilan ini butuh approval manusia; null = langsung jalan. */
  approvalPolicy?: (args: any) => string | null;
}

const tools = new Map<string, ToolDefinition>();
const isZod = (p: ToolDefinition["parameters"]): p is z.ZodTypeAny => typeof (p as z.ZodTypeAny).safeParse === "function";

/** Per-tool ajv validator (compiled once; hot dispatch never recompiles).
 *
 * FIX berulang "no schema with key or ref …draft/2020-12" yang memutus
 * iterasi: schema MCP (zod v4 / server modern) menyatakan $schema
 * 2020-12 sedangkan build ajv ini tidak mendaftarkan meta-schema itu;
 * sebaliknya draft-04 boolean exclusiveMinimum/Maximum ditolak kodenya.
 * Solusi: PERSIAPAN schema sebelum compile - (1) buang $schema (semantik
 * subset yang dipakai tool identik antar draft; ref meta tak dibutuhkan),
 * (2) konversi exclusiveMinimum/Maximum boolean → numeric (sama seperti
 * normalizeToolSchema sisi provider). Satu instance, semua varian aman. */
const ajv = new Ajv({ allErrors: true, strict: false });
const ajvCache = new Map<string, ValidateFunction>();
function prepareForAjv(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(prepareForAjv);
  if (!node || typeof node !== "object") return node;
  const src = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) {
    if (k === "$schema") continue; // sumber "no schema with key or ref"
    if ((k === "exclusiveMinimum" || k === "exclusiveMaximum") && typeof v === "boolean") {
      const bound = k === "exclusiveMinimum" ? src.minimum : src.maximum;
      if (v && typeof bound === "number") out[k] = bound; // true → angka batas
      continue; // false / tanpa batas → tidak bermakna, buang
    }
    out[k] = prepareForAjv(v);
  }
  return out;
}
function jsonSchemaValidator(name: string, schema: Record<string, unknown>): ValidateFunction {
  let fn = ajvCache.get(name);
  if (!fn) {
    try {
      fn = ajv.compile(prepareForAjv(schema) as Record<string, unknown>);
    } catch (e) {
      throw new Error(
        `tool ${name}: JSON Schema tidak bisa dikompilasi: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
    ajvCache.set(name, fn);
  }
  return fn;
}

/**
 * Normalisasi JSON Schema untuk kompatibilitas provider OpenAI-compatible.
 * zodToJsonSchema memancarkan `exclusiveMinimum/Maximum: true|false` (bentuk boolean
 * draft-04), sebagian provider (mis. GLM, kode error 1210) memvalidasi draft 2020-12
 * yang mensyaratkan bentuk angka. Konversi: boolean true → ambil nilai minimum/maximum,
 * lalu hapus field aslinya; false → hapus (tidak bermakna di draft baru).
 */
export function normalizeToolSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(normalizeToolSchema);
  if (!node || typeof node !== "object") return node;
  const n = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(n)) {
    if (k === "exclusiveMinimum") {
      if (v === true) out.exclusiveMinimum = n.minimum; // draft-04 boolean → angka
      else if (v !== false) out[k] = v; // bentuk angka (draft-7/2020-12, output zod v4), pertahankan
    } else if (k === "exclusiveMaximum") {
      if (v === true) out.exclusiveMaximum = n.maximum;
      else if (v !== false) out[k] = v;
    } else if (k === "minimum" && n.exclusiveMinimum === true) continue; // pindah ke exclusive
    else if (k === "maximum" && n.exclusiveMaximum === true) continue;
    else out[k] = normalizeToolSchema(v);
  }
  return out;
}

export const registry = {
  register(def: ToolDefinition): void {
    if (tools.has(def.name)) throw new Error(`tool duplikat: ${def.name}`);
    tools.set(def.name, def);
  },
  registerMany(defs: ToolDefinition[]): void {
    defs.forEach((d) => { registry.register(d); });
  },
  /** Unregister a tool (used by dynamic MCP disconnects). */
  unregister(name: string): boolean {
    return tools.delete(name);
  },
  has(name: string): boolean {
    return tools.has(name);
  },
  /** Filter toolset persona; dukung wildcard prefix `mcp__*`. */
  toolSchemas(filter?: string[]): { name: string; description: string; parameters: Record<string, unknown> }[] {
    const allow = (name: string) => {
      if (!filter?.length) return true;
      return filter.some((f) => (f.endsWith("*") ? name.startsWith(f.slice(0, -1)) : f === name));
    };
    return [...tools.values()]
      .filter((t) => allow(t.name))
      .map((t) => ({
        name: t.name,
        description: t.description,
        parameters: normalizeToolSchema(
          // zod v4: konversi native (drop dep zod-to-json-schema), target
          // draft-7: exclusiveMinimum angka (bukan boolean draft-04) langsung
          // ramah provider; normalizeToolSchema tetap jaring-pengaman utk JSON
          // Schema mentah dari server MCP (bisa draft-04).
          isZod(t.parameters) ? z.toJSONSchema(t.parameters as z.ZodType, { target: "draft-7" }) : t.parameters,
        ) as Record<string, unknown>,
      }));
  },
  async dispatch(name: string, rawArgs: unknown, ctx: ToolContext): Promise<ToolResult> {
    const def = tools.get(name);
    if (!def) return { result: { error: `unknown tool: ${name}` }, isError: true };

    // Two validation paths: zod (internal tools) or ajv (MCP JSON Schema).
    let args: Record<string, unknown>;
    if (isZod(def.parameters)) {
      const parsed = def.parameters.safeParse(rawArgs ?? {});
      if (!parsed.success) {
        return { result: { error: "invalid args", issues: parsed.error.issues }, isError: true };
      }
      args = parsed.data as Record<string, unknown>;
    } else {
      const validate = jsonSchemaValidator(name, def.parameters);
      const obj = (rawArgs ?? {}) as Record<string, unknown>;
      if (!validate(obj)) {
        return {
          result: {
            error: "invalid args (json schema)",
            issues: (validate.errors ?? []).map((e) => ({ path: e.instancePath || e.params?.missingProperty || "", message: e.message ?? "invalid" })),
          },
          isError: true,
        };
      }
      args = obj;
    }

    const reason = def.approvalPolicy?.(args) ?? null;
    if (reason) {
      const approved = await ctx.requestApproval(name, args, reason);
      if (!approved) return { result: { error: "denied by user" }, isError: true };
    }

    try {
      return await def.handler(args, ctx);
    } catch (err) {
      // Error handler TIDAK pernah dilempar ke loop, selalu JSON terstruktur.
      return { result: { error: err instanceof Error ? err.message : String(err) }, isError: true };
    }
  },
};

/** Reset untuk tests. */
export function resetRegistryForTests(): void {
  tools.clear();
  ajvCache.clear(); // compiled validators reset too (no stale schemas linger)
}

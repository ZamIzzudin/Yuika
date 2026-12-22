// @yuika/core, agent turn loop (pola fase Hermes §4.1, versi demo linear):
// assembly → api_call → tool_round → (iterate) → finalizer.
// P0-QUA-1: interrupt/AbortSignal END-TO-END — provider stream (fetch signal),
// batas iterasi, eksekusi tool (ctx.signal → run_command/sandbox/web_fetch),
// delegation (parent signal → anak abort graceful), approval (abortPending).
// compression v0 , celebrating detection. Fallback model // repetition guard, iteration budget proper, compression, celebrating detection. guard repetisi: DONE dev 9.
import { randomUUID } from "node:crypto";
import type { ProviderAdapter, InternalMessage, ToolCallRequest } from "./provider/adapter.js";
import type { ImageBlock } from "./provider/adapter.js";
import { applyImageBlocks, loadImageBlocks, parseAttachedPaths } from "./provider/blocks.js";
import { registry } from "./registry.js";
import { runLearnNudge } from "./memory/nudge.js";
import { personaDisplayName } from "./personas/names.js";
import type { ISessionStore } from "./session/store.js";
import { buildContextMessages } from "./session/compress.js";
import { env } from "./env.js";
import { getLogger } from "./logger.js";
import { classifyError, ErrorCodes, YuiError } from "./errors.js";
import type { Emit } from "./session/emit.js";
import type { ApprovalEngine } from "./approval/engine.js";
import type { UsageEvent } from "@yuika/contracts";

// Budget iterasi per turn: env override untuk use case panjang (multi-delegasi).
import { getApprovalMode } from "./approval/engine.js";

function trace(msg: string): void {
  if (env.trace) getLogger().child({ mod: "loop.trace" }).debug(msg);
}

/** terapkan binding MCP pada daftar tool sesi, tool `mcp__*`
 *  hanya lolos bila ada di allowlist (prefix `...__*` atau nama persis). null = blokir semua. */
export function applyMcpBinding<T extends { name: string }>(
  schemas: T[],
  allowlist: string[] | null,
): T[] {
  return schemas.filter(
    (t) =>
      !t.name.startsWith("mcp__") ||
      allowlist?.some((a) => (a.endsWith("*") ? t.name.startsWith(a.slice(0, -1)) : a === t.name)),
  );
}

export interface LoopDeps {
  store: ISessionStore;
  provider: ProviderAdapter;
  /** Model default sesi (env/Settings). Bisa dioverride per persona via `routeModel`. */
  model: string;
 /** resolusi model PER PERSONA (override Settings → persona.yaml → default).
 * Mengembalikan juga fallback model, : provider mati → fallback otomatis. */
  routeModel?: (personaId: string) => { model: string; fallback?: string; markUnhealthy?: (model: string) => void };
  workspacePath: string;
  /** Root workspace absolut (D184): lampiran chat ditanam sebagai path relatif
   *  WORKSPACE (bukan relatif project root), jadi blok vision perlu kandidat
   *  resolusi kedua saat sesi ber-project (workspacePath = project root). */
  wsRoot?: string;
  approvals: ApprovalEngine;
  emit: Emit;
 /** allowlist tool MCP untuk sesi ini (prefix `mcp__<srv>__*` / nama persis).
   *  null/undefined = sesi tanpa binding → SEMUA tool MCP disembunyikan (fail-closed). */
  mcpAllowlistFor?: (session: { id: string; personaId: string; projectId: string | null }) => string[] | null;
 /** catat pemakaian per panggilan model sukses (token dari provider,
   *  tanpa estimasi). Diisi runtime → ledger SQLite. */
  recordUsage?: (u: UsageEvent) => void;
 /** model aux murah untuk kompresi konteks (getter, swap panas via
   *  Settings). Kosong/null → fallback ke model utama sesi. */
  auxModel?: () => string;
 /** D184: provider+model VISION terpisah (baseUrl/apiKey/kind/model sendiri,
   *  diatur di Settings). Turn yang membawa lampiran gambar dirutekan ke sini;
   *  null/tidak dikonfigurasi → model utama menangani gambar apa adanya.
   *  Getter (bukan nilai) supaya swap panas berlaku tanpa rebuild loop. */
  visionFor?: () => { provider: ProviderAdapter; model: string } | null;
 /** antrean steering, arahan user mid-turn di-drain (dipop) di awal
   *  tiap iterasi loop, di-inject sebagai pesan user berlabel. Dipakai runner
   *  delegasi untuk arahkan anak tanpa membatalkannya. */
  steerFor?: (sessionId: string) => string[];
 /** gate pause per sesi (delegasi), dipanggil di awal TIAP iterasi.
   *  Resolve `true` = lanjut (tidak sedang pause); `false` = dibatalkan saat
   *  ter-pause → loop keluar graceful (progress & parsial tersimpan). */
  pauseGateFor?: (sessionId: string) => Promise<boolean>;
}

export class AgentLoop {
  constructor(private deps: LoopDeps) {}

  async runTurn(
    sessionId: string,
    userText: string,
    opts?: { signal?: AbortSignal; skills?: Array<{ name: string; body: string }>; skillHint?: string },
  ): Promise<void> {
    const t0 = Date.now();
    const signal = opts?.signal;
    const { store, provider, emit } = this.deps;
    const session = store.getSession(sessionId);
    if (!session) throw new Error(`session ${sessionId} tidak ditemukan`);
 // model sesi ini = route persona (override/persona.yaml) atau default.
    const route = this.deps.routeModel?.(session.personaId) ?? { model: this.deps.model };
    let model = route.model;

    const turnId = `t_${randomUUID()}`;
 // child logger per turn, traceId (=turnId) otomatis menempel di
    // SEMUA log turn ini; satu id = satu alur penuh di stdout.
    const log = getLogger().child({ mod: "loop", sessionId, turnId, persona: session.personaId });

    // 1) append user message (append-only) + announce
    store.appendMessage(sessionId, { role: "user", content: userText });
    emit({ type: "user.message", turnId, text: userText }); // bubble user ikut replay history
    emit({ type: "turn.started", turnId });
    log.info({ model, projectId: session.projectId }, "turn started");
    emit({ type: "persona.state", personaId: session.personaId, state: "thinking" });

    // D184: lampiran gambar menjadi blok vision. Marker ditanam composer;
    // file dibaca dari workspace (string store tetap murni). Skip dicatat
    // trace, bukan error: turn tetap jalan dengan sisa lampiran.
    const visionCfg = this.deps.visionFor?.() ?? null;
    let imageBlocks: ImageBlock[] = [];
    {
      const rels = parseAttachedPaths(userText);
      if (rels.length > 0) {
        const { images, skipped } = await loadImageBlocks(
          this.deps.workspacePath,
          rels,
          async (abs) => {
            const { default: fsp } = await import("node:fs/promises");
            return fsp.readFile(abs);
          },
          this.deps.wsRoot,
        );
        imageBlocks = images.map((x) => x.block);
        for (const s of skipped) trace("  lampiran " + s + " dilewati (bukan gambar/terlalu besar/tak ada)");
      }
    }
    const visionActive = imageBlocks.length > 0 && visionCfg !== null;

    // 2) assembly: system prompt FROZEN (dari sesi) + history, via view kompresi
 // bila estimasi token > ambang, history lama diringkas aux model
    // jadi CHECKPOINT (tabel messages tetap append-only; ini murni lapisan view).
    const tAsm = Date.now();
    const ctx = await buildContextMessages(
      store,
      provider,
      this.deps.auxModel?.() || model, // : ringkasan pakai model aux MURAH bila dikonfigurasi
      sessionId,
      {
        contextTokens: env.contextTokens,
        threshold: env.compressThresholdPct / 1000,
        keepRecent: env.compressKeepRecent,
        minMessages: env.compressMinMessages,
      },
 // aux kompresi ter-meter (hanya dari usage provider).
      (u) =>
        this.deps.recordUsage?.({
          sessionId,
          projectId: session.projectId,
          personaId: session.personaId,
          model,
          promptTokens: u.inputTokens,
          outputTokens: u.outputTokens,
          latencyMs: u.latencyMs,
          at: Date.now(),
        }),
    );
    if (ctx.compressed) {
      emit({
        type: "context.compressed",
        turnId,
        messagesSummarized: ctx.messagesSummarized,
        estTokensBefore: ctx.estTokensBefore,
        estTokensAfter: ctx.estTokensAfter,
      });
      trace(
        `turn=${turnId.slice(0, 10)} KOMPRESI KONTEKS: ${ctx.messagesSummarized} pesan → checkpoint (~${ctx.estTokensBefore} → ~${ctx.estTokensAfter} token) dalam ${Date.now() - tAsm}ms`,
      );
    }
    const messages: InternalMessage[] = [
      { role: "system", content: session.systemPrompt },
      ...ctx.messages,
    ];
 // D130/D178: pemanggilan skill "/<nama>" dari composer (suggestion; token
 // bisa > 1 & di mana pun) → isi SKILL.md tiap skill di-sisip SEBELUM
 // pesan user terakhir, role "user" berlabel (pola steering: kompatibel
 // semua provider). Hanya utk turn ini — tidak masuk store/riwayat, turn
 // berikutnya bersih lagi.
    if (opts?.skills && opts.skills.length > 0) {
      const skillMsgs: InternalMessage[] = opts.skills.map((s) => ({
        role: "user",
        content: `[skill ${s.name} loaded for this turn - apply it for the task below]\n\n${s.body}`,
      }));
      const last = messages[messages.length - 1];
      if (last?.role === "user") messages.splice(messages.length - 1, 0, ...skillMsgs);
      else messages.push(...skillMsgs);
    }
 // D207: hint skill deterministik (matcher skills/hint.ts di runtime):
 // teks user cocok skill bundled persona → pengingat WAJIB skill_view
 // di-inject untuk turn ini saja (pola D178: tidak masuk store/riwayat).
    if (opts?.skillHint) {
      const hintMsg: InternalMessage = { role: "user", content: opts.skillHint };
      const last = messages[messages.length - 1];
      if (last?.role === "user") messages.splice(messages.length - 1, 0, hintMsg);
      else messages.push(hintMsg);
    }
    // D184: blok gambar menempel ke turn user (persist lintas iterasi tool
    // loop dalam turn ini; riwayat turn berikutnya kembali teks murni).
    applyImageBlocks(messages, userText, imageBlocks);
 // tool MCP hanya muncul bila persona DI-BIND di roster project.
    const tools = applyMcpBinding(registry.toolSchemas(session.toolsets), this.deps.mcpAllowlistFor?.(session) ?? null);

 // teks parsial yang sudah mengalir ke UI, dipakai saat cancel
    // supaya history tetap koheren (pesan assistant tidak menggantung).
    let streamedText = "";
    const cancelledExit = (): void => {
      const note = "_(turn dibatalkan user)_";
      const content = streamedText.trim() ? `${streamedText.trim()}\n\n${note}` : note;
      store.appendMessage(sessionId, { role: "assistant", content });
      emit({ type: "message.delta", turnId, delta: streamedText.trim() ? `\n\n${note}` : note });
      emit({ type: "message.done", turnId });
      emit({ type: "turn.cancelled", turnId });
      emit({ type: "persona.state", personaId: session.personaId, state: "idle" });
      log.info({ ms: Date.now() - t0 }, "turn cancelled (user), partial saved");
      trace(`turn=${turnId.slice(0, 10)} DIBATALKAN user total=${Date.now() - t0}ms iter parsial tersimpan`);
      return;
    };
    // Repetition guard: tool round identik 3× berturut → injek nudge agar agent
    // keluar dari loop verifikasi tanpa progres (diamati di test: todo_list/read_file berulang).
    let lastRoundSig = "";
    let repeatRounds = 0;

    // Fix 2026-11 (user): mode auto ("Hardcore") = user tidak ingin diinterupsi,
    // iterasi lanjut sampai jawaban final, cap pengaman jauh lebih tinggi (64).
    // D179: env dibaca LIVE (bukan const import-time) supaya override
    // YUI_MAX_ITER / test berlaku tanpa re-import modul.
    const iterCap = getApprovalMode() === "auto" ? env.maxIterHardcore : env.maxIter;

    // D179 (user): iteration-budget AUTO-CONTINUE. Budget segmen turn habis
    // dengan progres (tool/delegation terpakai) → loop otomatis inject
    // "lanjutkan" dan lanjut dengan budget segar — user tidak perlu reprompt.
    // Guard burn: (1) kuota lanjutan per user-turn (env.budgetAutoCont,
    //   default 2; 0 = perilaku lama graceful), (2) tiap segmen lanjutan harus
    //   MENUNJUKKAN progres baru — agent berputar tanpa progres tetap diberhentikan,
    // (3) Stop/abort/pause/steer tetap dievaluasi per iterasi seperti biasa.
    let contLeft = env.budgetAutoCont;
    while (true) {
    // progres per SEG (D179): flag di-reset tiap segmen lanjutan supaya
    // auto-continue hanya jalan bila segmen itu benar-benar bergerak maju.
    let usedDelegation = false;
    let usedTools = false; // : turn yang melibatkan tool = kandidat nudge belajar
    for (let i = 0; i < iterCap; i++) {
      if (signal?.aborted) return cancelledExit(); // : Stop ditekan sebelum iterasi dimulai
 // steering, arahan user mid-turn di-drain tiap awal iterasi.
      // Pesan user berlabel (bukan system, kompatibel semua provider OpenAI-compat)
      // agar model memperlakukannya sebagai prioritas tertinggi berikutnya.
      const steers = this.deps.steerFor?.(sessionId) ?? [];
      for (const st of steers) {
        const steerMsg: InternalMessage = { role: "user", content: `[arahan user, mid-turn] ${st}` };
        messages.push(steerMsg);
        store.appendMessage(sessionId, steerMsg);
        emit({ type: "user.message", turnId, text: `[arahan user, mid-turn] ${st}` });
        trace(`  steer: ${st.slice(0, 80)}`);
      }
 // pause (delegasi), anak menunggu di sini TANPA memanggil
      // provider; resume/abort membangunkan gate. Abort saat pause → graceful.
      if (this.deps.pauseGateFor && !(await this.deps.pauseGateFor(sessionId))) {
        return cancelledExit();
      }
 // 3) api phase, rantai attempt: primary → fallback . Provider
      // sudah retry transien ×2 di dalam (maxRetries); sampai sini = model itu
      // benar-benar gagal → tandai unhealthy (cooldown) & coba fallback SEKALI.
      let done: Awaited<ReturnType<ProviderAdapter["chatStream"]>> | undefined;
      const tProvider = Date.now();
      // D184: turn ber-gambar + vision terkonfigurasi -> model vision duluan;
      // gagal -> jatuh ke rantai utama (model persona + fallback) seperti biasa.
      const attempts = (visionActive && visionCfg
        ? [visionCfg.model, model, route.fallback]
        : [model, route.fallback]
      ).filter((m, i, a): m is string => !!m && a.indexOf(m) === i);
      let lastErr: unknown;
      for (let ai = 0; ai < attempts.length; ai++) {
        try {
          const attemptModel = attempts[ai]!;
          // Fix 2026-11 (user): segmen teks antar tool round menumpuk jadi
          // satu blok tanpa jeda kalimat (sulit dibaca). Tiap segmen baru
          // (setelah round tool / attempt fallback) dibuka dengan paragraf
          // baru, jadi satu turn = paragraf-per-langkah; streaming & replay
          // SSE sama-sama kena (UI event-sourced).
          let segStarted = false;
          const attemptProvider = visionActive && visionCfg && ai === 0 ? visionCfg.provider : provider;
          done = await attemptProvider.chatStream({ model: attemptModel, messages, tools, signal }, (chunk) => {
            if (chunk.type === "text_delta") {
              if (!segStarted) {
                segStarted = true;
                if (streamedText.trim()) {
                  emit({ type: "message.delta", turnId, delta: "\n\n" });
                }
              }
              streamedText += chunk.delta; // : simpan parsial untuk jalur cancel
              emit({ type: "message.delta", turnId, delta: chunk.delta });
            }
            if (chunk.type === "reasoning_delta") {
              // Pikiran model streaming ke UI (kolaps-able), fix dev-10: panggilan
              // menit-lamanya kini hidup, bukan diam. Tidak masuk history (bukan
              // konteks, hemat token & jaga invariant view-only).
              emit({ type: "reasoning.delta", turnId, delta: chunk.delta, personaId: session.personaId });
            }
          });
 // metering, HANYA dari usage provider (tanpa estimasi).
          if (done.usage) {
            this.deps.recordUsage?.({
              sessionId,
              projectId: session.projectId,
              personaId: session.personaId,
              model: attemptModel,
              promptTokens: done.usage.inputTokens ?? 0,
              outputTokens: done.usage.outputTokens ?? 0,
              latencyMs: Date.now() - tProvider,
              at: Date.now(),
            });
          }
          if (ai > 0) {
            trace(`turn=${turnId.slice(0, 10)} FALLBACK AKTIF: ${attempts[0]} → ${attemptModel} (cooldown 5 mnt)`);
            model = attemptModel; // iterasi berikutnya tetap di fallback (jangan bolak-balik)
          }
          lastErr = undefined;
          break;
        } catch (err) {
 // abort oleh user BUKAN error provider, keluar graceful.
          if (signal?.aborted) return cancelledExit();
          const ye = classifyError(err, "provider"); // : kind/code/retryable
          lastErr = ye;
          if (ai < attempts.length - 1) {
            route.markUnhealthy?.(attempts[ai]!);
            log.warn(
              { model: attempts[ai], kind: ye.kind, code: ye.code },
              `provider gagal (${ye.message}) → fallback ${attempts[ai + 1]}`,
            );
          }
        }
      }
      if (lastErr || !done) {
 // error diklasifikasi (provider/abort/…) → event + log satu bahasa.
        const ye =
          lastErr !== undefined
            ? classifyError(lastErr, "provider")
            : new YuiError("provider", ErrorCodes.PROVIDER_NO_RESPONSE, "provider tanpa respons");
        log.error({ kind: ye.kind, code: ye.code, retryable: ye.retryable }, `turn gagal: ${ye.message}`);
        emit({
          type: "session.error",
          message: ye.message,
          recoverable: false,
          kind: ye.kind,
          code: ye.code,
        });
        emit({ type: "persona.state", personaId: session.personaId, state: "error" });
        return;
      }
      trace(`turn=${turnId.slice(0, 10)} sesi=${sessionId.slice(0, 10)} persona=${session.personaId} iter=${i} provider=${Date.now() - tProvider}ms (msgs=${messages.length}, tools=${tools.length}, finish=${done.finishReason})`);

      // 4) tool round
      if (done.finishReason === "tool_calls" && done.toolCalls.length) {
        usedTools = true;
        const assistantMsg: InternalMessage = {
          role: "assistant",
          content: done.text,
          toolCalls: done.toolCalls,
        };
        messages.push(assistantMsg);
        store.appendMessage(sessionId, assistantMsg);

        // Fix 2026-11 (user): tool calls dalam SATU round dieksekusi PARALEL.
        // Provider mengirim beberapa tool_calls sekaligus (mis. Maestro mendelegasikan
        // 3 riset "paralel"), dulu di-await satu-per-satu sehingga anak ke-2 baru
        // jalan setelah anak ke-1 selesai (sequential). Hasil tetap di-append
        // BERURUTAN sesuai urutan call (kontrak protocol tool_result).
        for (const call of done.toolCalls as ToolCallRequest[]) {
          emit({ type: "tool.call", turnId, callId: call.id, name: call.name, args: call.args });
        }
        emit({ type: "persona.state", personaId: session.personaId, state: "working" });
        if (done.toolCalls.some((c) => c.name === "delegate_task")) usedDelegation = true;

        const roundResults = await Promise.all(
          (done.toolCalls as ToolCallRequest[]).map((call) => {
            const tTool = Date.now();
            let tApproval = 0;
            // P0-QUA-2: args provider bukan JSON valid → JANGAN dispatch (args kosong
            // hanya membingungkan); kirim tool result error yang bisa dikoreksi model:
            // alasan parse + potongan args mentah + instruksi kirim ulang. Model
            // self-correct di iterasi berikutnya (bukan error generik).
            if (call.rawArgs !== undefined) {
              const res = {
                result: {
                  error: `arguments bukan JSON valid: ${call.argsParseError ?? "parse gagal"}. Kirim ulang tool call "${call.name}" dengan arguments JSON yang benar (escape kutip ganda di dalam string, tutup semua objek/array). Args mentah: ${JSON.stringify(call.rawArgs.slice(0, 300))}`,
                },
                isError: true as const,
              };
              log.warn({ tool: call.name, kind: "tool", code: ErrorCodes.TOOL_EXEC }, "tool call dengan args JSON invalid (rawArgs), error surface ke model");
              return Promise.resolve({ call, res });
            }
            return registry
              .dispatch(call.name, call.args, {
                sessionId,
                turnId,
                workspacePath: this.deps.workspacePath,
                personaId: session.personaId,
                projectId: session.projectId,
                // P0-QUA-1: Stop user harus menghentikan tool yang sedang berjalan,
                // bukan menunggu selesai lalu keluar. Tool berat (run_command,
                // sandbox, web_fetch, workshop) wajib menghormatinya.
                signal,
                emit,
                requestApproval: (tool, args, reason) => {
                  emit({ type: "persona.state", personaId: session.personaId, state: "awaiting_input" });
                  tApproval = Date.now();
                  const p = this.deps.approvals.request(tool, args, reason);
                  if (!signal) return p.then((v) => {
                    trace(`  approval ${tool}: ${Date.now() - tApproval}ms → ${v ? "disetujui" : "ditolak"}`);
                    return v;
                  });
                  // P0-QUA-1: Stop saat menunggu approval → expire pending
                  // (kartu mati rapi) + fail-closed, turn keluar < 1 dtk.
                  const abortRace = new Promise<boolean>((res) => {
                    signal.addEventListener(
                      "abort",
                      () => {
                        this.deps.approvals.abortPending();
                        res(false);
                      },
                      { once: true },
                    );
                  });
                  return Promise.race([p, abortRace]).then((v) => {
                    trace(`  approval ${tool}: ${Date.now() - tApproval}ms → ${v ? "disetujui" : "ditolak"}`);
                    return v;
                  });
                },
              })
              .then((res) => {
                trace(`  tool ${call.name}: total=${Date.now() - tTool}ms${tApproval ? ` (menunggu user ${Date.now() - tApproval}ms)` : ""}`);
                return { call, res };
              });
          }),
        );
        for (const { call, res } of roundResults) {
          if (res.isError) {
 // kegagalan tool ter-log terstruktur (event tool.result sudah jujur isError).
            log.warn({ tool: call.name, kind: "tool", code: ErrorCodes.TOOL_EXEC }, `tool ${call.name} returned error`);
          }
          emit({ type: "tool.result", turnId, callId: call.id, result: res.result, isError: !!res.isError });
          const toolMsg: InternalMessage = {
            role: "tool",
            toolCallId: call.id,
            content: JSON.stringify(res.result).slice(0, 20_000),
          };
          messages.push(toolMsg);
          store.appendMessage(sessionId, toolMsg);
        }
        if (signal?.aborted) return cancelledExit(); // : Stop antar tool round
        emit({ type: "persona.state", personaId: session.personaId, state: "thinking" });
        const sig = JSON.stringify(done.toolCalls.map((c) => [c.name, c.args]));
        if (sig === lastRoundSig) repeatRounds++;
        else {
          lastRoundSig = sig;
          repeatRounds = 0;
        }
        if (repeatRounds >= 2) {
          const nudge =
            "[sistem] Kamu memanggil tool yang sama berulang kali dengan argumen identik. Evaluasi hasil sebelumnya, lanjut dengan langkah BERBEDA atau berikan jawaban final sekarang.";
          messages.push({ role: "user", content: nudge });
          store.appendMessage(sessionId, { role: "user", content: nudge });
          repeatRounds = 0;
        }
        continue;
      }

      // 5) finalizer
      store.appendMessage(sessionId, { role: "assistant", content: done.text });
      emit({ type: "message.done", turnId });
      log.info({ ms: Date.now() - t0, iters: i + 1, model, usedTools, usedDelegation }, "turn finished");
      trace(`turn=${turnId.slice(0, 10)} SELESAI total=${Date.now() - t0}ms iter=${i + 1}`);
      // celebrating bila turn ini melibatkan delegation (P1: juga saat skill baru dibuat)
      emit({
        type: "persona.state",
        personaId: session.personaId,
        state: usedDelegation ? "celebrating" : "done",
      });
 // learn nudge, aux call ringan pasca-turn yang MELIBATKAN TOOL.
      // Fire-and-forget: tidak memblokir UI; hasil lewat event memory.noted + trace.
      if (usedTools) {
        const tLearn = Date.now();
        const personaName = personaDisplayName(session.personaId);
        void runLearnNudge({
          provider: this.deps.provider,
          model,
          personaId: session.personaId,
          personaName,
          transcript: messages,
          sessionId,
          turnId,
          workspacePath: this.deps.workspacePath,
          emit,
          recordUsage: this.deps.recordUsage, // : aux ter-meter
        })
          .then((r) =>
            trace(
              `nudge turn=${turnId.slice(0, 10)} ${Date.now() - tLearn}ms → ${
                r.note ? `tercatat (${r.scope}): ${r.note.slice(0, 80)}` : `skip: ${r.skipped}`
              }`,
            ),
          )
          .catch((e) => trace(`nudge turn=${turnId.slice(0, 10)} GAGAL ${e instanceof Error ? e.message : e}`));
      }
      return;
    }

    // Budget segmen habis. D179: bila masih ada kuota auto-continue DAN segmen
    // ini menunjukkan progres (tool/delegation terpakai) → inject "lanjutkan"
    // dan ulang segmen dengan budget iterasi segar — user tidak perlu reprompt.
    if (contLeft > 0 && (usedTools || usedDelegation)) {
      contLeft--;
      // tutup bubble assistant yang sedang mengalir dengan catatan transisi
      // (jujur di transcript + provider history, bukan hanya UI).
      const note =
        "Iterasi turn ini mencapai batas atas sebelum jawaban final. Lanjutan otomatis diaktifkan — aku melanjutkan dari titik terakhir.";
      messages.push({ role: "assistant", content: note });
      store.appendMessage(sessionId, { role: "assistant", content: note });
      emit({ type: "message.delta", turnId, delta: `\n\n${note}` });
      emit({ type: "message.done", turnId });
      const contMsg =
        "[lanjut otomatis] lanjutkan dari titik terakhir dan selesaikan task, lalu berikan jawaban final.";
      messages.push({ role: "user", content: contMsg });
      store.appendMessage(sessionId, { role: "user", content: contMsg });
      emit({ type: "user.message", turnId, text: contMsg });
      emit({ type: "persona.state", personaId: session.personaId, state: "thinking" });
      log.info(
        { ms: Date.now() - t0, left: contLeft, kind: "budget-continue" },
        "iteration budget exhausted, auto-continue",
      );
      trace(`turn=${turnId.slice(0, 10)} BUDGET-HABIS auto-continue sisa=${contLeft}`);
      continue;
    }

    // Kuota habis / tanpa progres → akhiri GRACEFUL (dulu: error mentah; agent
    // GLM kadang butuh iterasi tambahan pasca-coding untuk verifikasi artefak).
    // Progres & file tersimpan; user tinggal bilang "lanjutkan" untuk resume turn.
    const budgetMsg =
      "Iterasi untuk turn ini mencapai batas atas sebelum jawaban final, dan kuota lanjutan otomatis sudah terpakai. Semua progres & file sudah tersimpan, ketik **lanjutkan** dan aku lanjut dari titik ini.";
    messages.push({ role: "assistant", content: budgetMsg });
    store.appendMessage(sessionId, { role: "assistant", content: budgetMsg });
    emit({ type: "message.delta", turnId, delta: budgetMsg });
    emit({ type: "message.done", turnId });
    emit({ type: "session.error", message: "iteration budget reached, progress saved, ask the agent to continue", recoverable: true, kind: "budget", code: ErrorCodes.ITERATION_BUDGET_EXCEEDED });
    emit({ type: "persona.state", personaId: session.personaId, state: "done" });
    log.warn({ ms: Date.now() - t0, iters: iterCap, cont: env.budgetAutoCont, progressed: usedTools || usedDelegation, kind: "budget" }, "iteration budget exhausted, graceful exit");
    trace(`turn=${turnId.slice(0, 10)} BUDGET-HABIS (graceful) total=${Date.now() - t0}ms`);
    break; // keluar while — stop, tunggu "lanjutkan" dari user
    } // budget segment loop
    return;
  }
}

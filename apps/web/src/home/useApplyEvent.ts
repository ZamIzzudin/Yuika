"use client";
// SSE event → state chat (P2-QUA-1 split dari app/page.tsx; memuat fix
// D123 windowed hydration, D125/D127 kartu artefak, D139, D144, dev-10).
// Body = applyEvent asli 1:1; seluruh dependensi closure (setter useState
// + ref useRef) menjadi argumen hook. Semuanya stabil by contract
// → identitas callback tetap selama mount (effect SSE bergantung padanya).
import { useCallback } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { ChatItem } from "@/components/ChatView";
import type { PersonaState, YuiEvent } from "@yuika/contracts";
import { isDocArtifact, short } from "./messages";

/** D203: penanda batas turn utk riwayat waktu iterasi thinking — direkam
 *  di LEVEL EVENT (bukan render): transisi busy true→false pada turn
 *  cepat bisa di-batch React (widget tidak pernah melihat busy=true),
 *  sedangkan event SSE selalu sampai satu-per-satu. Page memegang ref
 *  ini; applyEvent menandai start (turn.started) dan menutup entri
 *  (persona.state selesai / turn.cancelled / session.error). */
export interface ThinkMark {
  /** epoch ms turn aktif; null = idle. */
  start: number | null;
  /** mirror items terbaru (untuk ekor prompt + jumlah karakter reasoning). */
  items: ChatItem[];
  /** dipanggil saat turn berakhir → page mencatat entri riwayat. */
  onEnd: (startedAt: number, items: ChatItem[]) => void;
}

/** Reducer event → item chat + flag turn (busy/state/trace/task rev). */
export function useApplyEvent(
  lastEventId: MutableRefObject<number>,
  pendingUser: MutableRefObject<string | null>,
  openAssistant: MutableRefObject<number | null>,
  openReasoning: MutableRefObject<number | null>,
  writeCalls: MutableRefObject<Map<string, string>>,
  setItems: Dispatch<SetStateAction<ChatItem[]>>,
  setBusy: Dispatch<SetStateAction<boolean>>,
  setPersonaState: Dispatch<SetStateAction<PersonaState>>,
  setTaskRev: Dispatch<SetStateAction<number>>,
  setTraceTick: Dispatch<SetStateAction<number>>,
  think: MutableRefObject<ThinkMark>,
) {
  return useCallback(
    (e: YuiEvent, opts?: { replay?: boolean }) => {
    // D203: tutup entri riwayat waktu iterasi (start != null → catat).
    const endThinkTurn = (): void => {
      const startedAt = think.current.start;
      if (startedAt == null) return;
      think.current.start = null;
      think.current.onEnd(startedAt, think.current.items);
    };
    // Dedupe: SSE replay+live bisa overlap saat reconnect (safety net, server
    // sudah dedupe by id; id monotonic per sesi). Replay (hydration) TIDAK
    // menyentuh kursor SSE - kursor di-set ke id ekor setelah replay.
    if (!opts?.replay) {
      if (e.id <= lastEventId.current) return;
      lastEventId.current = Math.max(lastEventId.current, e.id);
    }
    if (
      e.type !== "message.delta" &&
      e.type !== "reasoning.delta" &&
      e.type !== "delegation.delta"
    ) {
      setTraceTick((t) => t + 1); // delta streaming tak mengubah struktur trace
    }
    switch (e.type) {
      case "turn.started":
        think.current.start = Date.now();
        setBusy(true);
        break;
      case "user.message": {
        // fix 2026-11 (bubble user hilang di riwayat): event ini kini ikut
        // replay; live-path sudah menampilkan bubble optimistik → dedupe.
        const p = pendingUser.current;
        if (p !== null && (e.text === p || e.text === `[arahan user, mid-turn] ${p}`)) {
          pendingUser.current = null;
          break;
        }
        setItems((prev) => [...prev, { kind: "msg", role: "user", text: e.text }]);
        break;
      }
      case "message.delta":
        setItems((prev) => {
          const idx = openAssistant.current;
          if (idx !== null && prev[idx]?.kind === "msg") {
            const next = [...prev];
            next[idx] = {
              ...next[idx]!,
              text: (next[idx]!.text ?? "") + e.delta,
            };
            return next;
          }
          openAssistant.current = prev.length;
          return [
            ...prev,
            { kind: "msg", role: "assistant", text: e.delta, streaming: true },
          ];
        });
        break;
      case "message.done":
        setItems((prev) => {
          const idx = openAssistant.current;
          openAssistant.current = null;
          // reasoning stream juga selesai saat jawaban final mulai
          const rIdx = openReasoning.current;
          openReasoning.current = null;
          let next = prev;
          if (
            rIdx !== null &&
            prev[rIdx]?.kind === "reasoning" &&
            prev[rIdx]?.streaming
          ) {
            next = [...prev];
            next[rIdx] = { ...next[rIdx]!, streaming: false };
          }
          if (idx !== null && prev[idx]?.kind === "msg") {
            if (next === prev) next = [...prev];
            next[idx] = { ...next[idx]!, streaming: false };
            return next;
          }
          return next;
        });
        break;
      case "reasoning.delta":
        setItems((prev) => {
          const idx = openReasoning.current;
          if (idx !== null && prev[idx]?.kind === "reasoning") {
            const next = [...prev];
            next[idx] = {
              ...next[idx]!,
              text: (next[idx]!.text ?? "") + e.delta,
            };
            return next;
          }
          openReasoning.current = prev.length;
          return [
            ...prev,
            { kind: "reasoning", text: e.delta, streaming: true },
          ];
        });
        break;
      case "tool.call":
        setItems((prev) => [
          ...prev,
          {
            kind: "activity",
            name: e.name,
            callId: e.callId,
            detail: short(JSON.stringify(e.args)),
            done: false,
          },
        ]);
        if (e.name.startsWith("todo_")) setTaskRev((r) => r + 1); // drawer tasklist refresh
        // D125/D127: catat write_file (result tak membawa nama tool) utk kartu
        // artefak. Hanya event LIVE - hydration membangun kartu dari tool rows
        // messages table (persist), replay ekor tidak (hindari kartu ganda).
        // D238: + video_write (result membawa bytes sejak D238; kartu
        // .video.json punya tombol buka tab Video).
        if (
          !opts?.replay &&
          (e.name === "write_file" || e.name === "attach_artifact" || e.name === "video_write") &&
          typeof e.args?.path === "string"
        ) {
          writeCalls.current.set(e.callId, e.args.path);
        }
        break;
      case "tool.result":
        setItems((prev) => {
          // tutup activity tool.call yang cocok (match via callId, ToolResultEvent tanpa name)
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (next[i]!.kind === "activity" && next[i]!.callId === e.callId) {
              next[i] = {
                ...next[i]!,
                detail: short(JSON.stringify(e.result)),
                isError: e.isError,
                done: true,
              };
              return next;
            }
          }
          return [
            ...prev,
            {
              kind: "activity",
              name: e.callId,
              detail: short(JSON.stringify(e.result)),
              isError: e.isError,
            },
          ];
        });
        // D125/D127: write_file sukses & artefak berkategori dok/report → kartu
        // download di chat (ala artifact ChatGPT/Claude). Dedupe per path: file
        // sama ditulis ulang → update kartu (bytes + revisi), tidak menumpuk.
        // D127: replay ekor TIDAK membuat kartu (sumber persist = tool rows
        // messages table via messagesToBubbles) supaya rev tidak terbump ganda.
        if (!opts?.replay && !e.isError && writeCalls.current.has(e.callId)) {
          writeCalls.current.delete(e.callId);
          const r = e.result as { path?: unknown; bytes?: unknown } | null;
          const p = r && typeof r === "object" && typeof r.path === "string" ? r.path : null;
          const bytes = r && typeof r === "object" && typeof r.bytes === "number" ? r.bytes : undefined;
          if (p && isDocArtifact(p)) {
            setItems((prev) => {
              for (let i = prev.length - 1; i >= 0; i--) {
                if (prev[i]!.kind === "artifact" && prev[i]!.artifactPath === p) {
                  const next = [...prev];
                  next[i] = {
                    ...next[i]!,
                    artifactBytes: bytes,
                    artifactRev: (prev[i]!.artifactRev ?? 1) + 1,
                  };
                  return next;
                }
              }
              return [
                ...prev,
                { kind: "artifact", artifactPath: p, artifactBytes: bytes, artifactRev: 1 },
              ];
            });
          }
        }
        break;
      case "delegation.delta":
        // Fix dev-10: feed live anak → streaming di kartu delegasi (bukan diam).
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (
              next[i]!.kind === "delegation" &&
              next[i]!.childSessionId === e.childSessionId &&
              !next[i]!.text
            ) {
              const buf =
                next[i]!.liveKind === e.kind ? (next[i]!.liveText ?? "") : "";
              let live = buf + e.delta;
              if (live.length > 600) live = live.slice(-600); // ekor saja, ringan
              next[i] = {
                ...next[i]!,
                liveText: live,
                liveKind: e.kind,
                childState: "working",
              };
              break;
            }
          }
          return next;
        });
        break;
      case "delegation.started":
        setItems((prev) => [
          ...prev,
          {
            kind: "delegation",
            personaId: e.personaId,
            childSessionId: e.childSessionId,
            goal: e.goal,
          },
        ]);
        break;
      case "delegation.progress":
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (
              next[i]!.kind === "delegation" &&
              next[i]!.childSessionId === e.childSessionId &&
              !next[i]!.text
            ) {
              next[i] = { ...next[i]!, childState: e.state };
              break;
            }
          }
          return next;
        });
        break;
 // pause/resume → tandai kartu (anak menunggu di batas iterasi).
      case "delegation.paused":
      case "delegation.resumed": {
        const pausedNow = e.type === "delegation.paused";
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (
              next[i]!.kind === "delegation" &&
              next[i]!.childSessionId === e.childSessionId
            ) {
              next[i] = { ...next[i]!, paused: pausedNow };
              break;
            }
          }
          return next;
        });
        break;
      }
      case "delegation.done":
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            if (
              next[i]!.kind === "delegation" &&
              next[i]!.personaId /* match last open */
            ) {
              if (next[i]!.text) continue; // sudah ada summary → cari yang belum
              next[i] = { ...next[i]!, text: e.summary, childState: "done" };
              break;
            }
          }
          return next;
        });
        break;
      case "persona.state":
        setPersonaState(e.state);
        if (
          e.state === "done" ||
          e.state === "celebrating" ||
          e.state === "error" ||
          e.state === "idle"
        ) {
          setBusy(false);
          endThinkTurn();
        }
        break;
      case "takeover.requested":
        setItems((prev) => [
          ...prev,
          {
            kind: "takeover" as const,
            requestId: e.requestId,
            name: e.personaId,
            reason: e.reason,
            tresolved: null,
          },
        ]);
        break;
      case "takeover.resolved":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "takeover" && it.requestId === e.requestId
              ? { ...it, tresolved: e.status }
              : it,
          ),
        );
        break;
      case "login.requested":
 // kartu kredensial, nilai TIDAK PERNAH di event (origin saja).
        setItems((prev) => [
          ...prev,
          {
            kind: "login" as const,
            name: e.personaId,
            loginRequestId: e.requestId,
            loginOrigin: e.origin,
            lresolved: null,
          },
        ]);
        break;
      case "login.resolved":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "login" && it.loginRequestId === e.requestId
              ? { ...it, lresolved: e.status, lsaved: e.saved }
              : it,
          ),
        );
        break;
      case "screen.state":
 // ++: persona membuka browser → bubble "Open Browser".
        // Satu bubble per persona yang DIPAKAI ULANG: sesi baru (mis. user
        // menutup floating window lalu persona buka lagi) memperbarui bubble
        // lama (URL baru), bukan ditumpuk, dan tidak hilang diam-diam.
        if (e.status === "running" || e.status === "starting") {
          setItems((prev) => {
            const i = prev.findIndex(
              (it) => it.kind === "screen" && it.name === e.personaId,
            );
            if (i === -1)
              return [
                ...prev,
                {
                  kind: "screen" as const,
                  name: e.personaId,
                  screenUrl: e.url,
                },
              ];
            const next = [...prev];
            next[i] = { ...next[i]!, screenUrl: e.url };
            return next;
          });
        }
        break;
      case "emulator.state":
        // D144: persona boot/mengemudikan emulator → bubble "Open Emulator"
        // (satu per persona, di-update, tidak menumpuk — pola screen.state).
        if (e.status === "booting" || e.status === "streaming") {
          setItems((prev) => {
            const i = prev.findIndex(
              (it) => it.kind === "emulator" && it.name === e.personaId,
            );
            if (i === -1)
              return [
                ...prev,
                {
                  kind: "emulator" as const,
                  name: e.personaId,
                  emuDevice: e.deviceId,
                  emuAvd: e.avd,
                },
              ];
            const next = [...prev];
            next[i] = { ...next[i]!, emuDevice: e.deviceId, emuAvd: e.avd };
            return next;
          });
        }
        break;
      case "vault.requested":
        setItems((prev) => [
          ...prev,
          {
            kind: "vault" as const,
            requestId: e.requestId,
            name: e.name,
            vkind: e.kind,
            reason: e.reason,
            ...(e.originHint ? { originHint: e.originHint } : {}),
            vresolved: null,
          },
        ]);
        break;
      case "vault.resolved":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "vault" && it.requestId === e.requestId
              ? { ...it, vresolved: e.status, saved: e.saved }
              : it,
          ),
        );
        if (e.status !== "filled") setBusy(false);
        break;
      case "vault.used":
        // transparansi audit: metadata saja (nama, kanal, target)
        setItems((prev) => [
          ...prev,
          {
            kind: "activity" as const,
            name: "vault",
            detail: `used ${e.name} via ${e.channel} → ${e.target}`,
            done: true,
          },
        ]);
        break;
      case "approval.requested":
        setItems((prev) => [
          ...prev,
          {
            kind: "approval",
            requestId: e.requestId,
            name: e.tool,
            reason: e.reason,
            resolved: null,
          },
        ]);
        break;
      case "approval.resolved":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "approval" && it.requestId === e.requestId
              ? {
                  ...it,
                  resolved: e.approved
                    ? ("approved" as const)
                    : ("denied" as const),
                }
              : it,
          ),
        );
        break;
      case "approval.expired":
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "approval" && it.requestId === e.requestId
              ? { ...it, resolved: "expired" as const }
              : it,
          ),
        );
        break;
      case "memory.noted":
        setItems((prev) => [
          ...prev,
          { kind: "noted", text: e.note, scope: e.scope },
        ]);
        break;
      case "context.compressed":
 // transparansi, user tahu konteks lama diringkas (riwayat asli utuh).
        setItems((prev) => [
          ...prev,
          {
            kind: "compressed",
            n: e.messagesSummarized,
            before: e.estTokensBefore,
            after: e.estTokensAfter,
          },
        ]);
        break;
      case "skill.proposed":
        setItems((prev) => [
          ...prev,
          { kind: "skill", text: `${e.name}, ${e.description}` },
        ]);
        break;
      case "turn.cancelled":
        setItems((prev) => [
          ...prev,
          {
            kind: "noted",
            text: "turn cancelled, progress & partial output saved",
            scope: "project",
          },
        ]);
        setBusy(false);
        endThinkTurn();
        break;
      case "session.error":
        setItems((prev) => [...prev, { kind: "error", text: e.message }]);
        setBusy(false);
        endThinkTurn();
        break;
    }

    },
    [
      lastEventId,
      pendingUser,
      openAssistant,
      openReasoning,
      writeCalls,
      setItems,
      setBusy,
      setPersonaState,
      setTaskRev,
      setTraceTick,
      think,
    ],
  );
}

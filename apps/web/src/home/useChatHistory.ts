"use client";
// Hydration + windowing riwayat (P2-QUA-1 split dari app/page.tsx, D123
// fix): hydration awal = bubble messages table (halaman ekor) + kartu
// aksi dari jendela event ekor; "load earlier" prepend tanpa reset state.
import { useCallback } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { apiUrl, authFetch } from "@/lib/api";
import type { ChatItem } from "@/components/ChatView";
import type { YuiEvent } from "@yuika/contracts";
import { messagesToBubbles } from "./messages";

// Halaman bubble (pesan) per load + jendela event ekor untuk kartu aksi.
const HYDRATE_MSGS = 50;
const HYDRATE_CARD_EVENTS = 80;

export function useChatHistory(args: {
  sessionId: string | null;
  hasEarlier: boolean;
  applyEvent: (e: YuiEvent, opts?: { replay?: boolean }) => void;
  refs: {
    lastEventId: MutableRefObject<number>;
    pendingUser: MutableRefObject<string | null>;
    openAssistant: MutableRefObject<number | null>;
    openReasoning: MutableRefObject<number | null>;
    oldestSeq: MutableRefObject<number | null>;
    loadingEarlierRef: MutableRefObject<boolean>;
  };
  setItems: Dispatch<SetStateAction<ChatItem[]>>;
  setHasEarlier: Dispatch<SetStateAction<boolean>>;
  setLoadingEarlier: Dispatch<SetStateAction<boolean>>;
}) {
  const { sessionId, hasEarlier, applyEvent, setItems, setHasEarlier, setLoadingEarlier } =
    args;
  const { lastEventId, pendingUser, openAssistant, openReasoning, oldestSeq, loadingEarlierRef } =
    args.refs;

  /** D123 (fix): hydration awal. Bubble user+assistant dari messages table
   *  (halaman ekor) + kartu aksi dari jendela event ekor (approval/delegasi/
   *  screen/...). Kursor SSE di-set ke id event ekor setelah replay supaya
   *  streaming hidup nyambung tanpa menarik seluruh riwayat. */
  const hydrateFromStore = useCallback(
    async (sid: string, isAlive?: () => boolean) => {
      openAssistant.current = null;
      openReasoning.current = null;
      pendingUser.current = null;
      // 1) jendela event ekor: seed kursor SSE + kartu aksi (bubble dilewati).
      let events: YuiEvent[] = [];
      let eventsOk = false;
      try {
        const er = await authFetch(
          apiUrl(`/api/sessions/${sid}/events?limit=${HYDRATE_CARD_EVENTS}`),
        );
        if (er.ok) {
          events = ((await er.json()) as { events: YuiEvent[] }).events;
          eventsOk = true;
        }
      } catch {
        /* fallback: event-sourced via SSE sejak 0 */
      }
      if (isAlive && !isAlive()) return;
      const tailId = events.reduce((m, e) => Math.max(m, e.id), 0);
      // 2) halaman bubble dari messages table (sumber bersih user/assistant).
      let bubbles: ChatItem[] = [];
      let oldest: number | null = null;
      let more = false;
      try {
        const mr = await authFetch(
          apiUrl(`/api/sessions/${sid}/messages?limit=${HYDRATE_MSGS}`),
        );
        if (mr.ok) {
          const md = (await mr.json()) as {
            messages: Array<{ seq: number; role: string; content: string }>;
            tools?: Array<{ seq: number; path: string; bytes: number }>;
            hasMore?: boolean;
            firstSeq?: number;
          };
          oldest = md.firstSeq ?? md.messages[0]?.seq ?? null;
          more = md.hasMore === true;
          bubbles = messagesToBubbles(md.messages, md.tools ?? []);
        }
      } catch {
        /* bubble kosong; SSE replay mengisi bila eventsOk=false */
      }
      if (isAlive && !isAlive()) return;
      oldestSeq.current = oldest;
      setHasEarlier(more);
      // events gagal → jangan set bubble (hindari ganda saat SSE replay sejak 0).
      setItems(eventsOk ? bubbles : []);
      // 3) replay event ekor: kartu aksi SELALU; konten (delta/done/reasoning)
      // hanya yang BELUM masuk messages table, yaitu sesudah message.done
      // terakhir (mis. turn yang masih berjalan saat sesi dibuka). Delta
      // sebelum itu sudah tercakup bubble messages table.
      let lastDone = -1;
      for (let i = 0; i < events.length; i++) {
        if (events[i]!.type === "message.done") lastDone = i;
      }
      for (let i = 0; i < events.length; i++) {
        const e = events[i]!;
        // user.message selalu ada di messages table → jangan gandakan bubble.
        if (e.type === "user.message") continue;
        if (
          (e.type === "message.delta" ||
            e.type === "message.done" ||
            e.type === "reasoning.delta") &&
          i <= lastDone
        ) {
          continue;
        }
        applyEvent(e, { replay: true });
      }
      lastEventId.current = tailId;
    },
    [applyEvent, lastEventId, pendingUser, openAssistant, openReasoning, oldestSeq, setItems, setHasEarlier],
  );

  /** D123 (fix): muat satu halaman pesan LEBIH TUA lalu prepend (tanpa reset
   *  state - tidak ada render transien kosong yang dulu memicu "blitz"). */
  const loadEarlierMessages = useCallback(async () => {
    if (!sessionId || loadingEarlierRef.current || !hasEarlier) return;
    const before = oldestSeq.current;
    if (before === null) return;
    loadingEarlierRef.current = true;
    setLoadingEarlier(true);
    try {
      const r = await authFetch(
        apiUrl(
          `/api/sessions/${sessionId}/messages?beforeSeq=${before}&limit=${HYDRATE_MSGS}`,
        ),
      );
      if (r.ok) {
        const d = (await r.json()) as {
          messages: Array<{ seq: number; role: string; content: string }>;
          tools?: Array<{ seq: number; path: string; bytes: number }>;
          hasMore: boolean;
          firstSeq?: number;
        };
        const older = messagesToBubbles(d.messages, d.tools ?? []);
        const first = d.firstSeq ?? d.messages[0]?.seq;
        if (typeof first === "number") oldestSeq.current = first;
        setHasEarlier(d.hasMore === true);
        if (older.length > 0) {
          // prepend menggeser indeks: jaga ref streaming tetap menunjuk item yang
          // sama agar delta turn yang sedang jalan tidak nyasar ke bubble lama.
          if (openAssistant.current !== null) openAssistant.current += older.length;
          if (openReasoning.current !== null) openReasoning.current += older.length;
          setItems((prev) => [...older, ...prev]);
        }
      }
    } catch {
      /* biarkan; user bisa klik lagi */
    } finally {
      loadingEarlierRef.current = false;
      setLoadingEarlier(false);
    }
  }, [sessionId, hasEarlier, loadingEarlierRef, oldestSeq, openAssistant, openReasoning, setItems, setHasEarlier, setLoadingEarlier]);

  /** D123 (fix): reset cursor riwayat saat ganti/tutup sesi. */
  const resetHistory = useCallback(() => {
    oldestSeq.current = null;
    loadingEarlierRef.current = false;
    setHasEarlier(false);
    setLoadingEarlier(false);
  }, [oldestSeq, loadingEarlierRef, setHasEarlier, setLoadingEarlier]);

  return { hydrateFromStore, loadEarlierMessages, resetHistory };
}

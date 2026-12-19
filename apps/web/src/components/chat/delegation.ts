// Kontrol delegasi dari bubble chat (P2-QUA-1 split dari ChatView.tsx):
// steer/cancel/pause-resume anak via REST; teks steer + id kartu terbuka
// = state lokal bubble.
"use client";
import { useState } from "react";
import { apiUrl, authFetch } from "@/lib/api";
import { toastErr } from "../ui/toast";

export function useDelegationControls() {
  const [steerOpenFor, setSteerOpenFor] = useState<string | null>(null);
  const [steerText, setSteerText] = useState("");
  async function sendSteer(childSessionId: string) {
    let text = steerText.trim();
    if (!text) return;
    try {
      const r = await authFetch(apiUrl(`/api/delegations/${childSessionId}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "steer", text }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        toastErr(body.error ?? "could not send the steering note");
        return;
      }
      setSteerOpenFor(null);
      setSteerText("");
    } catch {
      toastErr("could not reach the server");
    }
  }
  async function cancelDelegation(childSessionId: string) {
    try {
      const r = await authFetch(apiUrl(`/api/delegations/${childSessionId}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        toastErr(body.error ?? "could not cancel");
      }
    } catch {
      toastErr("could not reach the server");
    }
  }
  async function pauseDelegation(childSessionId: string, pause: boolean) {
    try {
      const r = await authFetch(apiUrl(`/api/delegations/${childSessionId}`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: pause ? "pause" : "resume" }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        toastErr(
          body.error ?? (pause ? "could not pause" : "could not resume"),
        );
      }
    } catch {
      toastErr("could not reach the server");
    }
  }

  return { steerOpenFor, setSteerOpenFor, steerText, setSteerText, sendSteer, cancelDelegation, pauseDelegation };
}

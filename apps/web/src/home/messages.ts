// Pure chat-history helpers (P2-QUA-1 split dari app/page.tsx):
// bubble user/assistant + kartu artefak dari messages table,
// klasifikasi artefak dokumentasi/build, prompt saran per persona.
// Semua fungsi murni (tanpa React/DOM) → diuji di __tests__/messages.test.ts.
import type { ChatItem } from "@/components/ChatView";

/** D123 (fix): baris messages table → item bubble (user/assistant). Nudge
 *  internal ([sistem]) & konten kosong dibuang; steering user tetap tampil.
 *  D127: baris artefak (tools, hasil write_file {path, bytes}) disisipkan di
 *  posisi seq ASLINYA → kartu download persist setelah reload (dulu kartu
 *  hanya dibangun dari event ekor tail-80 → hilang). Dedupe per path: file
 *  ditulis ulang → update kartu (bytes + revisi), sama seperti path live. */
export function messagesToBubbles(
  msgs: Array<{ seq: number; role: string; content: string }>,
  artifacts: Array<{ seq: number; path: string; bytes: number }> = [],
): ChatItem[] {
  type Row =
    | { seq: number; kind: "msg"; role: "user" | "assistant"; text: string }
    | { seq: number; kind: "artifact"; path: string; bytes: number };
  const rows: Row[] = [];
  for (const m of msgs) {
    if (
      (m.role === "user" || m.role === "assistant") &&
      m.content.trim().length > 0 &&
      !(m.role === "user" && m.content.startsWith("[sistem]"))
    ) {
      rows.push({ seq: m.seq, kind: "msg", role: m.role as "user" | "assistant", text: m.content });
    }
  }
  for (const a of artifacts) {
    if (isDocArtifact(a.path)) rows.push({ seq: a.seq, kind: "artifact", path: a.path, bytes: a.bytes });
  }
  rows.sort((a, b) => a.seq - b.seq);
  const out: ChatItem[] = [];
  const at: Record<string, number> = {}; // path → indeks kartu di out
  for (const r of rows) {
    if (r.kind === "msg") {
      out.push({ kind: "msg", role: r.role, text: r.text });
    } else {
      const i = at[r.path];
      if (i === undefined) {
        at[r.path] = out.length;
        out.push({ kind: "artifact", artifactPath: r.path, artifactBytes: r.bytes, artifactRev: 1 });
      } else {
        out[i] = {
          ...out[i]!,
          artifactBytes: r.bytes,
          artifactRev: (out[i]!.artifactRev ?? 1) + 1,
        };
      }
    }
  }
  return out;
}

/** D125: artefak yang tergolong dokumentasi/report → kartu download di chat.
 *  Markdown/teks di mana pun, atau file apa pun di bawah docs/ | reports/.
 *  (File kode dari reports/ sudah di-redirect ke code/ oleh write_file.) */
// D145: hasil build (APK/AAB/IPA/zip) + output build flutter juga artefak.
export const DOC_ARTIFACT_EXTS = new Set(["md", "markdown", "mdx", "txt", "apk", "aab", "ipa", "zip", "tar", "gz", "7z", "exe"]);
export function isDocArtifact(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, "/").toLowerCase();
  if (norm.startsWith("docs/") || norm.startsWith("reports/")) return true;
  if (norm.startsWith("build/app/outputs/") || norm.startsWith("build/ios/") || norm.startsWith("build/web/")) return true;
  // D238: dokumen video = artefak (hasil video_write; kartu chat punya
  // tombol buka tab Video + download).
  if (norm.endsWith(".video.json")) return true;
  return DOC_ARTIFACT_EXTS.has(norm.split(".").pop() ?? "");
}

/** Prompt saran per persona (pola ConversationPrompts OpenBot, klik = kirim). */
export const SUGGESTIONS: Record<string, string[]> = {
  "yui-conductor": [
    "Riset 3 framework JS paling populer, bandingkan singkat, tulis laporan markdown ke reports/",
    "Susun rencana riset kompetitor aplikasi notes, lalu delegasikan",
  ],
  "yui-scholar": [
    "Riset tren AI agent 2025 dari web, tulis poin-poin dengan sumber",
    "Bandingkan SQLite vs Postgres untuk aplikasi lokal-first",
  ],
  "yui-scribe": [
    "Tulis draf laporan mingguan tim (markdown) ke reports/",
    "Ringkas hasil kerja sesi ini jadi memo satu halaman",
  ],
  "yui-coder": [
    "Review packages/core/src/loop.ts dan beri catatan perhatian",
    "Buat skrip kecil untuk memeriksa kontrak event lalu jelaskan",
  ],
};

export function short(s: string, n = 140): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}

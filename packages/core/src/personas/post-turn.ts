// @yuika/core, P1-QUA-5: post-turn artifact rubric check (observability).
// Setelah turn selesai: cari tool.call write_file/diagram_write pada TURN
// TERAKHIR (event store), baca file hasilnya di workspace, jalankan rubric
// deterministik (personas/rubric.ts), emit event `qa.check` per kriteria —
// NON-BLOCKING: tidak ada gate/kartu, murni sinyal kualitas di tab Logs.
import type { ISessionStore } from "../session/store.js";
import type { Emit } from "../session/emit.js";
import { readProjectFile } from "../project/files.js";
import { ARTIFACT_WRITE_TOOLS, checkArtifact } from "./rubric.js";
import { moduleLogger } from "../logger.js";

const log = moduleLogger("rubric");

/** Jalankan rubric untuk artifact yang ditulis turn terakhir sebuah sesi.
 *  Dipanggil runtime di .finally() runTurn (fire-and-forget). */
export async function runPostTurnRubric(opts: {
  store: ISessionStore;
  workspacePath: string;
  sessionId: string;
  emit: Emit;
}): Promise<void> {
  const { store, workspacePath, sessionId, emit } = opts;
  try {
    const session = store.getSession(sessionId);
    if (!session?.projectId) return; // qa.check butuh project (event kontrak)
    const events = store.getEvents(sessionId);
    // batas turn terakhir: event turn.started paling belakang
    let start = -1;
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i]!.type === "turn.started") {
        start = i;
        break;
      }
    }
    if (start < 0) return;
    const writes = new Map<string, string>(); // relPath → persona (penulis)
    for (let i = start; i < events.length; i++) {
      const e = events[i]!;
      if (e.type !== "tool.call") continue;
      if (!ARTIFACT_WRITE_TOOLS.has(e.name)) continue;
      const rel = typeof e.args?.path === "string" ? (e.args.path as string) : null;
      if (!rel) continue;
      writes.set(rel, session.personaId);
    }
    if (writes.size === 0) return;
    for (const [rel, personaId] of writes) {
      let content: string | null = null;
      try {
        content = readProjectFile(workspacePath, rel).content;
      } catch {
        continue; // file dihapus/dipindah setelah ditulis: skip jujur
      }
      const results = checkArtifact(personaId, rel, content);
      for (const r of results) {
        emit({
          type: "qa.check",
          projectId: session.projectId,
          personaId,
          item: r.item.slice(0, 120),
          status: r.status === "warn" ? "warn" : r.status,
          ...(r.note ? { note: r.note.slice(0, 500) } : {}),
        });
      }
    }
    log.info({ sessionId, artifacts: writes.size }, "post-turn rubric check selesai");
  } catch (e) {
    // observability TIDAK boleh mengganggu turn; gagal = diam-diam ter-log.
    log.warn({ err: String(e) }, "post-turn rubric check gagal (dilewati)");
  }
}

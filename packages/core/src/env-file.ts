// @yuika/core, .env updater (Settings): ganti/tambah KEY=VALUE dengan
// mempertahankan baris & komentar lain. Fail-safe: file hilang → buat baru.
import fs from "node:fs";
import path from "node:path";

/** D198: parse baris .env → pasangan [key, value] (komentar/skip baris
 *  kosong; quote tunggal/ganda dibuka). Dipakai updateEnvFile maupun
 *  loader boot persist-file. */
export function parseEnvLines(content: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const line of content.split(/\r?\n/)) {
    if (line.trim().startsWith("#") || line.trim() === "") continue;
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2]!.trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out.push([m[1]!, v]);
  }
  return out;
}

/** D198: muat file env ke process.env. override=true → nilai file MENANG
 *  atas env deployment (semantik: file ini tulisan UI Settings terbaru);
 *  override=false → isi hanya bila kosong (semantik .env dev). File tak
 *  ada → no-op. Dipanggil env-boot api SEBELUM @yuika/core dievaluasi. */
export function loadEnvOverride(file: string, opts: { override: boolean }): void {
  if (!file || !fs.existsSync(file)) return;
  for (const [k, v] of parseEnvLines(fs.readFileSync(file, "utf-8"))) {
    if (opts.override) process.env[k] = v;
    else if (process.env[k] === undefined) process.env[k] = v;
  }
}

/** Update .env: replace KEY=… bila ada (pertama), else append. Value NULL =
 *  HAPUS baris key itu (dipakai Settings saat field dikosongkan, tanpa ini
 *  nilai lama "hidup lagi" setelah restart). Return isi baru. */
export function updateEnvFile(file: string, values: Record<string, string | null>): string {
  // D198: file persist bisa hidup di volume data (YUI_ENV_PERSIST_FILE,
  // mis. /data/provider.env) - direktori belum tentu ada → buat dulu.
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf-8").split(/\r?\n/) : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (m && m[1]! in values) {
      const key = m[1]!;
      if (!seen.has(key)) {
        seen.add(key);
        const v = values[key]!;
        if (v !== null) out.push(`${key}=${v}`); // null → baris dihapus
      }
      // duplikat key lama di-skip (hanya yang pertama dipertahankan)
    } else {
      out.push(line);
    }
  }
  const trailing: string[] = [];
  while (out.length && out[out.length - 1]!.trim() === "") trailing.unshift(out.pop()!); // jaga baris kosong buntut
  for (const [k, v] of Object.entries(values)) {
    if (!seen.has(k) && v !== null) out.push(`${k}=${v}`);
  }
  out.push(...trailing);
  while (out.length && out[out.length - 1]!.trim() === "") out.pop(); // hapus buntut setelah key dihapus
  const content = out.join("\n").replace(/\n{3,}$/, "\n");
  fs.writeFileSync(file, content, "utf-8");
  return content;
}

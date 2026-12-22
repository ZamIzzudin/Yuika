import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadEnvOverride, parseEnvLines, updateEnvFile } from "../env-file.js";

function tmpEnv(initial?: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-env-"));
  const file = path.join(dir, ".env");
  if (initial) fs.writeFileSync(file, initial, "utf-8");
  return file;
}

describe("updateEnvFile (Settings)", () => {
  it("ganti nilai yang ada, pertahankan baris & komentar lain", () => {
    const file = tmpEnv("# komentar\nYUI_MODEL=glm/glm-5\nOTHER=1\n");
    const out = updateEnvFile(file, { YUI_MODEL: "glm/glm-5.1" });
    expect(out).toContain("# komentar");
    expect(out).toContain("YUI_MODEL=glm/glm-5.1");
    expect(out).toContain("OTHER=1");
    expect(out.match(/YUI_MODEL=/g)).toHaveLength(1);
  });

  it("tambah key baru bila belum ada; file hilang → dibuat", () => {
    const file = tmpEnv();
    const out = updateEnvFile(file, { YUI_API_KEY: "sk-test" });
    expect(out).toContain("YUI_API_KEY=sk-test");
  });

  it("duplikat key lama: hanya kemunculan pertama diganti, sisanya dibuang", () => {
    const file = tmpEnv("K=a\nK=b\nX=1\n");
    const out = updateEnvFile(file, { K: "c" });
    expect(out.match(/^K=/gm)).toHaveLength(1);
    expect(out).toContain("K=c");
    expect(out).toContain("X=1");
  });

  it("value NULL → key dihapus dari file (Settings: field dikosongkan tidak hidup lagi setelah restart)", () => {
    const file = tmpEnv("A=1\nYUI_MODEL_FALLBACK=glm/glm-5\nB=2\n");
    const out = updateEnvFile(file, { YUI_MODEL_FALLBACK: null, C: "3" });
    expect(out).toBe("A=1\nB=2\nC=3");
  });
});

describe("D198: loadEnvOverride + persist di subdirektori baru", () => {
  it("override=true: nilai file MENANG atas process.env (UI Settings terbaru)", () => {
    const file = tmpEnv("YUI_VISION_MODEL=glm-v\nYUI_VISION_API_KEY=\"sk-abc\"\n# komentar");
    const before = process.env.YUI_VISION_MODEL;
    process.env.YUI_VISION_MODEL = "lama";
    try {
      loadEnvOverride(file, { override: true });
      expect(process.env.YUI_VISION_MODEL).toBe("glm-v");
      expect(process.env.YUI_VISION_API_KEY).toBe("sk-abc"); // quote dibuka
    } finally {
      process.env.YUI_VISION_MODEL = before ?? "";
      delete process.env.YUI_VISION_API_KEY;
    }
  });

  it("override=false: hanya isi bila kosong (semantik .env dev)", () => {
    const file = tmpEnv("YUI_TEST_FILL=baru");
    process.env.YUI_TEST_FILL = "ada";
    try {
      loadEnvOverride(file, { override: false });
      expect(process.env.YUI_TEST_FILL).toBe("ada");
    } finally {
      delete process.env.YUI_TEST_FILL;
    }
  });

  it("file tidak ada → no-op senyap", () => {
    loadEnvOverride(path.join(os.tmpdir(), "yui-tidak-ada-xyz", ".env"), { override: true });
  });

  it("updateEnvFile membuat direktori induk (persist di /data volume)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yui-envdir-"));
    const file = path.join(dir, "sub", "provider.env");
    updateEnvFile(file, { YUI_VISION_MODEL: "glm-5.3-flash" });
    expect(fs.readFileSync(file, "utf-8")).toContain("YUI_VISION_MODEL=glm-5.3-flash");
  });

  it("parseEnvLines: skip komentar/kosong/invalid, buka quote", () => {
    const kv = parseEnvLines("# c\n\nA=1\nB=two\nbroken-line");
    expect(kv).toEqual([["A", "1"], ["B", "two"]]);
  });
});

describe('compose contract: YUI_ENV_PERSIST_FILE (regresi D198-traefik)', () => {
  // Bug nyata: stack Dokploy user memakai docker-compose.traefik.yml dan
  // file itu TERLEWAT saat D198 — kredensial vision dari modal Settings
  // ditulis ke layer container dan hilang tiap rebuild. Kontrak: SETIAP
  // compose yang mem-mount yui-data WAJIB mengarah persist file ke /data.
  const files = [
    'docker-compose.yml',
    'docker-compose.traefik.yml',
    'docker-compose.prod.yml',
    'deploy/docker-compose.ghcr.yml',
    'deploy/docker-compose.with-portal.yml',
  ];
  it('setiap compose api dengan volume yui-data punya YUI_ENV_PERSIST_FILE=/data/provider.env', () => {
    const root = path.resolve(__dirname, '../../../../');
    for (const f of files) {
      const p = path.join(root, f);
      if (!fs.existsSync(p)) continue;
      const y = fs.readFileSync(p, 'utf-8');
      if (!y.includes('yui-data:/data')) continue; // compose tanpa /data: skip
      expect(y, f + " ada volume yui-data tapi YUI_ENV_PERSIST_FILE hilang").toContain(
        'YUI_ENV_PERSIST_FILE: /data/provider.env',
      );
    }
  });
});

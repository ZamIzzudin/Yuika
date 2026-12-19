// redaction secrets, kunci/token di tool result (stdout run_command,
// isi read_file, baris search_files) disamarkan SEBELUM masuk konteks agent;
// teks normal tidak berubah; fail-closed (ragu → redact).
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { redactSecrets, REDACTED } from "../redact.js";

describe("redactSecrets ()", () => {
  it("token bentuk-baku vendor disamarkan", () => {
    const cases = [
      "sk-abcdefghijklmnopqrstuvwx",
      "ghp_" + "a".repeat(36),
      "AKIA" + "A".repeat(16), // prefix + 16 char pas
      "AIza" + "a".repeat(35),
      "glpat-" + "a".repeat(20),
      "eyJ" + "b".repeat(24) + "." + "c".repeat(16) + "." + "d".repeat(16),
    ];
    for (const c of cases) {
      expect(redactSecrets(`key = ${c} done`)).toBe(`key = ${REDACTED} done`);
    }
  });

  it("assignment bernama rahasia → nilai disamarkan (bentuk = dan JSON)", () => {
    expect(redactSecrets("API_KEY=supersecretvalue123")).toBe(`API_KEY=${REDACTED}`);
    expect(redactSecrets('"password": "rahasia-panjang-99"')).toBe(`"password": "${REDACTED}"`);
    expect(redactSecrets("client_secret: abcdefgh12345678")).toBe(`client_secret: ${REDACTED}`);
    expect(redactSecrets("Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456")).toBe(`Authorization: ${REDACTED}`); // kata "Bearer" ikut disamarkan, lebih aman
  });

  it("teks normal TIDAK berubah (no false positive)", () => {
    const benign = [
      "task ke-3: tulis skrip",
      "token usage: 1234 keluar",
      "harga = 25000, diskon = sk-kecil",
      "sk-kecil (terlalu pendek → bukan key)",
      "NODE_ENV=development",
      `progress: ${REDACTED} sudah idempotent`,
    ];
    for (const t of benign) {
      expect(redactSecrets(t)).toBe(t);
    }
  });

  it("blok private key PEM disamarkan utuh", () => {
    const pem = "-----BEGIN RSA PRIVATE KEY-----\nMIIEow...\nMIIEow...\n-----END RSA PRIVATE KEY-----";
    expect(redactSecrets(`file:\n${pem}\nselesai`)).toBe(`file:\n${REDACTED}\nselesai`);
  });
});

// P1-QUA-4: hardening — kasus terenkoder & bentuk bocor nyata. Semua varian
// ini HARUS merah (nilai asli bocor) kalau redaksi dimatikan: test menjaga.
import { registerActiveSecret, releaseActiveSecret, redactActive } from "../vault/redact.js";

describe("redactSecrets hardening (P1-QUA-4)", () => {
  it("nilai ber-quote dengan SPASI di-redact PENUH (dulu bocor kata sisa)", () => {
    const out = redactSecrets('"password": "my long secret 123"');
    expect(out).toBe('"password": "«redacted»"');
    expect(out).not.toContain("my long secret");
    // quote tunggal juga (YAML/config style)
    expect(redactSecrets("secret: 'another long secret here'")).toBe("secret: '«redacted»'");
  });

  it("stdout gaya .env multi-baris: tiap baris kunci di-redact", () => {
    const stdout = [
      "OPENAI_API_KEY=sk-abcdefghijklmnopqrstuvwx",
      "DB_PASSWORD=hunter2masterkey",
      "PORT=3000",
    ].join("\n");
    const out = redactSecrets(stdout);
    expect(out).not.toContain("sk-abcdefghijklmnopqrstuvwx");
    expect(out).not.toContain("hunter2masterkey");
    expect(out).toContain("PORT=3000"); // nilai normal utuh
  });

  it("JSON config file: nested + bentuk-baku token", () => {
    const cfg = '{"auth": {"api_key": "sk-zzzzzzzzzzzzzzzz", "password": "p@ssw0rd-l!te"}}';
    const out = redactSecrets(cfg);
    expect(out).not.toContain("sk-zz");
    expect(out).not.toContain("p@ssw0rd");
  });

  it("token bentuk-baku di tengah teks ter-escape JSON tetap tertangkap", () => {
    // JSON.stringify level dalam (args _raw / log ber-nesting):
    const nested = JSON.stringify({ msg: 'config read: "api_key": "sk-abcdefghijklmnopqrstu"' });
    const out = redactSecrets(nested);
    expect(out).not.toContain("sk-abcdefghijklmnopqrstu");
  });

  it("PEM private key multi-baris di tengah stdout file utuh disamarkan", () => {
    const pem = [
      "-----BEGIN OPENSSH PRIVATE KEY-----",
      "b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAAB",
      "-----END OPENSSH PRIVATE KEY-----",
    ].join("\n");
    const out = redactSecrets(`cat id_rsa:\n${pem}\ndone`);
    expect(out).not.toContain("b3BlbnNza");
    expect(out).toContain("«redacted»");
  });

  it("teks normal tetap tidak rusak (no false positive baru)", () => {
    for (const t of [
      'quote story: "the task is not done"',
      "password policy: minimum 8 characters", // "password policy" bukan assignment (tanpa = :)
      "api docs at https://api.example.com",
    ]) {
      expect(redactSecrets(t)).toBe(t);
    }
  });
});

describe("redactActive varian terenkoder (P1-QUA-4, nilai vault aktif)", () => {
  const SECRET = "vault-secret-value-99";
  beforeEach(() => registerActiveSecret(SECRET));
  afterEach(() => releaseActiveSecret(SECRET));

  it("plain + base64 + base64url + urlencode semua disamarkan", () => {
    const b64 = Buffer.from(SECRET, "utf8").toString("base64");
    const b64url = b64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
    const url = encodeURIComponent(SECRET);
    const text = [
      `plain: ${SECRET}`,
      `b64: ${b64}`,
      `b64url: ${b64url}`,
      `url: ${url}`,
    ].join("\n");
    const out = redactActive(redactSecrets(text));
    expect(out).not.toContain(SECRET);
    expect(out).not.toContain(b64);
    expect(out).not.toContain(b64url);
    expect(out).not.toContain(url);
  });

  it("nilai vault di stdout run_command (kombinasi dua lapis) tidak pernah bocor", () => {
    const stdout = `token=${SECRET} and legacy sk-abcdefghijklmnopqrstuvwx`;
    const out = redactActive(redactSecrets(stdout));
    expect(out).not.toContain(SECRET);
    expect(out).toContain("«redacted»");
  });
});

// Patch P1-QUA-4 redact.ts (regex backslash aman via file, bukan shell).
const fs = require("fs");
const file = "packages/core/src/redact.ts";
let s = fs.readFileSync(file, "utf8");
const lines = s.split("\r\n");
// 1) Buang blok komentar + regex rusak (baris "// Nilai bisa..." sampai baris regex /gi;)
const iStart = lines.findIndex((l) => l.startsWith("// Nilai bisa ber-quote"));
const iRe = lines.findIndex((l) => l.includes("const ASSIGN_RE"));
const iReEnd = iRe + 1; // baris regex (mungkin terpecah newline — cari baris yang diakhiri /gi;)
let end = iReEnd;
while (end < lines.length && !lines[end].endsWith("/gi;")) end++;
if (iStart < 0 || iRe < 0) { console.log("markers not found"); process.exit(1); }
const B = String.fromCharCode(92); // backslash
const regexLine =
  "  /" + B + "b(api[_-]?key|apikey|secret|client[_-]?secret|access[_-]?token|auth[_-]?token|refresh[_-]?token|password|passwd)" + B +
  "b([" + "'" + "]?" + B + "s*[=:]" + B + "s*[" + "'" + "]?)(?:\"([^\")" + "N".replace("N", B + "n") + "]{8,})\"|'([^'" + B + "n]{8,})'|([^" + B + "s\"'" + B + "n]{8,})) /gi;".replace(" ))", "))");
// NOTE: susun manual di bawah supaya jelas:
const re =
  "  /\\b(api[_-]?key|apikey|secret|client[_-]?secret|access[_-]?token|auth[_-]?token|refresh[_-]?token|password|passwd)\\b([\"']?\\s*[=:]\\s*[\"']?)(?:\"([^\"\\n]{8,})\"|'([^'\\n]{8,})'|([^\\s\"'\\n]{8,}))/gi;";
const comment = [
  "// Alternatif nilai: (a) ber-quote ganda \u2192 sampai quote penutup, BOLEH ber",
  "// spasi; (b) ber-quote tunggal; (c) telanjang \u2192 sampai whitespace/quote.",
  "// P1-QUA-4: dulu berhenti di spasi pertama \u2192 \"password\": \"my long secret 123\"",
  "// bocor kata sisanya. Quote pembuka/penutup dipertahankan (bentuk JSON valid).",
  "// Bentuk ter-escape (\\\"password\\\") hanya muncul pasca-JSON.stringify \u2014 redaksi",
  "// berjalan SEBELUM stringify di jalur tool result, dan token bentuk-baku tetap",
  "// tertangkap TOKEN_PATTERNS dalam bentuk apa pun.",
  "const ASSIGN_RE =",
  re,
];
lines.splice(iStart, end - iStart + 1, ...comment);
s = lines.join("\r\n");
// 2) Ganti body replace agar quote dipertahankan
const oldFn =
  "    (_m, name: string, sep: string, _bare: string | undefined, _quoted: string | undefined) =>\r\n      `${name}${sep}${REDACTED}`,";
const newFn = [
  "    (_m, name: string, sep: string, dq: string | undefined, sq: string | undefined, _bare: string | undefined) => {",
  "      const q = dq !== undefined ? '\"' : sq !== undefined ? \"'\" : \"\";",
  "      return `${name}${sep}${q}${REDACTED}${q}`;",
  "    },",
].join("\r\n");
if (!s.includes(oldFn)) { console.log("fn not found"); process.exit(1); }
s = s.replace(oldFn, newFn);
fs.writeFileSync(file, s);
console.log("patched");

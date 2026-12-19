# PLAN: Quality Pasca-Freeze Scope (usulan audit eksternal)

> **Status: RANCANGAN v1 (2026-12)** — disusun dari audit engineering menyeluruh
> (pembacaan lintas lapisan: loop/runtime/routes/store/provider/crypto/fetcher
> + menjalankan langsung typecheck, suite test core 640 test, dan analisis statis
> 7 package: 232 file sumber 50.087 baris + 151 file test + 48 file UI).
> **Diperbarui pasca-D172** (Diagram Maker v1 selesai, terpush `719706d`,
> regresi hijau penuh; suite core kini 649 test) — catatan yang merujuk D172
> sebagai WIP/test-merah sudah dibersihkan; temuan teknis lain tetap valid.
> Trigger: **keputusan user menutup scope fitur**
> — antrean fitur terakhir Diagram Maker v1 sudah terkirim; tinggal 3D Assets
> Studio yang tentative (lanjut/berhenti, keputusan user), setelah itu fokus
> berpindah dari *breadth* ke **depth**:
> menaikkan kualitas output fitur yang sudah ada.
>
> Dokumen ini = sumber kebenaran **USULAN**; belum mengubah TASKS.md/BATCHES.md/
> FEATURES.md. Saat disetujui, task Q-* dimigrasikan ke TASKS.md (definisi resmi
> di sana, jangan dobel di sini) dan progres dicatat seperti biasa.
>
> Prinsip dokumen ini: **setiap item harus melayani salah satu dari dua tuaran —
> (a) kualitas output persona/fitur makin terukur, atau (b) velocity jangka
> panjang dev solo (gerbang otomatis > kebiasaan manual).** Item yang hanya
> "rajin-rajin" tanpa tuaran dua-duanya tidak masuk.

---

## Daftar Isi

1. [Konteks & temuan audit](#1-konteks--temuan-audit)
2. [Backlog task Q-* (ringkas)](#2-backlog-task-q--ringkas)
3. [Detail per task + acceptance criteria](#3-detail-per-task--acceptance-criteria)
4. [Urutan eksekusi rekomendasi](#4-urutan-eksekusi-rekomendasi)
5. [Quality bar per fitur (definisi "jos")](#5-quality-bar-per-fitur-definisi-jos)
6. [Relasi dokumen](#6-relasi-dokumen)

---

## 1. Konteks & temuan audit

### 1.1 Kondisi sehat yang TIDAK perlu disentuh

Audit menemukan sejumlah hal yang sudah di atas standar — dicatat di sini supaya
tidak "diperbaiki" justru menjadi lebih buruk:

- **Validasi args tool dua jalur** (`registry.ts`): zod (tool internal) + ajv
  JSON Schema (MCP, dikompilasi sekali + cache). Sudah benar, jangan diganti.
- **Boundary isomorphic lewat package exports**: web hanya boleh import subpath
  murni (`@yuika/core/project/diff`), bukan root yang menarik `node:fs`.
  Sudah dijaga mekanis oleh `exports` map — cukup dipertahankan (+ lihat
  P0-QUA-3 untuk mencegah drift).
- **Kejujuran sistemik**: metering hanya angka provider, estimasi token
  ditandai heuristik (`chars/4`), truncation selalu diekspos ke UI. Ini budaya
  yang layak dipertahankan dan ditulis ulang sebagai invariant test bila perlu.
- **Hygiene**: secrets ter-ignore benar (`vault.key`, `auth.db`, `.env`),
  CI sudah punya gerbang `npm audit --omit=dev` 0 high + typecheck + test
  + turbo cache, TODO non-test di core+api hanya **3** (dua di antaranya P0,
  jadi backlog dokumen ini).

### 1.2 Temuan yang menjadi dasar backlog

| # | Temuan | Bukti | Task |
| --- | --- | --- | --- |
| 1 | Interrupt/AbortSignal belum end-to-end (P0) | `loop.ts:3` TODO(P0); cancel di level iterasi sudah ada (`loop.ts:188,203`, parsial tersimpan, `turn.cancelled`), jalur *di dalam* eksekusi tool belum diaudit | P0-QUA-1 |
| 2 | Args tool malformed dari provider jatuh ke `_raw` tanpa error yang bisa dikoreksi model (P0) | `openai-compat.ts:132` TODO(P0); jalur zod di registry sudah meng-attach `issues` (diperbaiki saat D172), yang tersisa: JSON parse gagal dibungkus `_raw` → sinyal untuk model membingungkan | P0-QUA-2 |
| 3 | Tidak ada linter sama sekali (5 package) | `"lint": "echo ... no lint yet"` di api/contracts/core/crypto/relay-client; slot `turbo run lint` di CI sudah ada tapi kosong | P0-QUA-3 |
| 4 | `main` bisa merah karena WIP | bukti saat audit: D172 masih WIP, 2 test `diagram-tools.test.ts` merah. Kini D172 terpush hijau (`719706d`) — risikonya pola kerja, bukan kejadian; rantai `update.sh` menarik release tag dari main | P0-QUA-4 |
| 5 | Kualitas output persona tidak terukur | eval harness ada tapi terbatas di design (`design-eval.test.ts`, `runDesignLintEval`, 6/6 task 100%); persona lain (Scholar/Coder/Scribe/…) tidak punya golden task → setiap ubah prompt/skill = tebak-tebakan | P1-QUA-1 |
| 6 | Load test ada tapi bukan ritual | `scripts/load-test.mjs` (target eksplisit p95 turn-start < 2 dtk @ 100 sesi, mock provider, zero-dep) tidak masuk siklus rilis | P1-QUA-2 |
| 7 | Test sensitif timing + suite lambat | workflow-engine.test.ts 19,7 dtk (1 test 6,4 dtk); suite core 29 dtk; di bawah beban profiler 8 test gagal (retry/backoff/dispose) → ada sleep nyata, bukan fake timers | P1-QUA-3 |
| 8 | Redaksi secret = trust boundary 20 baris | `redact.ts:14–16` (10 regex); belum ada test kasus terenkoder (base64, JSON-escape, terpotong, args `_raw`) | P1-QUA-4 |
| 9 | File monster | `DesignCanvas.tsx` 2948 · `page.tsx` 2041 · `runtime.ts` 1746 · `ChatView.tsx` 1700 · `CharacterStage` 1334 · `SettingsModal` 1321 · `McpPanel` 1254 | P2-QUA-1 |
| 10 | MCP trust gate fail-closed tapi tanpa pin | `mcp/client.ts:211` (TOFU + audit log; tidak mencatat identitas/hash server saat pertama dipercaya) | P2-QUA-4 |
| 11 | Node 24 tidak dipaksa | README bilang 24+, tapi tidak ada `engines`/`.nvmrc` di mana pun | P3-QUA-2 |
| 12 | Dep `xlsx` dari CDN di luar npm | `cdn.sheetjs.com` tarball (sudah ter-pin integrity di lockfile, tapi availability CDN di luar kendali) | P3-QUA-3 |
| 13 | `yuika-restore.mjs` belum pernah diuji sebagai ritual | janji "run, confirm, done" — jenis janji yang paling sering gagal justru saat dibutuhkan | P3-QUA-4 |

### 1.3 Yang sengaja TIDAK masuk backlog

- **Rewrite ke Rust / bahasa lain** — sudah dianalisis terpisah dengan pengukuran
  profil nyata: kode Yuika sendiri hanya ~5% dari waktu eksekusi workload
  (ceiling 1,05× < target 1,3×), 99/179 export core tidak bridgeable as-declared,
  core isomorphic dipakai browser, UI tetap TS. Keputusan: **stack dipertahankan**.
- Fitur baru apa pun (di luar Diagram Maker yang sudah disetujui).

---

## 2. Backlog task Q-* (ringkas)

Format ukuran & effort mengikuti konvensi TASKS.md (`_S_ ≤ 0,5d · _B_ 1–3d`).
Urutan = prioritas, bukan urutan pengerjaan mutlak (lihat §4).

| ID | Judul | Ukuran | Tuaran |
| --- | --- | --- | --- |
| P0-QUA-1 | AbortSignal end-to-end (audit + tutup jalur tool) | _B · 1–2d_ | (a)+(b) |
| P0-QUA-2 | Error surface args tool malformed (self-correction model) | _S · 0,5d_ | (a) |
| P0-QUA-3 | Linter beneran di CI (Biome) + rule boundary | _S · 0,5d_ | (b) |
| P0-QUA-4 | Disiplin `main` selalu hijau (WIP di `dev/**`) | _S · 0,1d_ (kebiasaan) | (b) |
| P1-QUA-1 | Eval harness per persona (mulai Scholar) | _B · bertahap_ | (a) — **terbesar** |
| P1-QUA-2 | Load test jadi gerbang rilis + log tren | _B · 1d_ | (a)+(b) |
| P1-QUA-3 | Test timing → fake timers; suite core < 10 dtk | _B · 1–2d_ | (b) |
| P1-QUA-4 | Hardening redaksi (kasus terenkoder) + test | _S · 0,5d_ | (a) |
| P1-QUA-5 | Rubric check artifact (laporan/PRD) masuk trace | _B · 1–2d_ | (a) |
| P2-QUA-1 | Pecah file monster (satu file per batch) | _B · per file_ | (b) |
| P2-QUA-2 | Kebijakan bahasa komentar (bertahap) | _S_ (kebijakan) | (b) |
| P2-QUA-3 | `ARCHITECTURE.md` (peta 1 halaman) | _B · 1d_ | (b) |
| P2-QUA-4 | Pin MCP server saat TOFU (hash → minta trust ulang) | _S · 0,5d_ | (b) |
| P3-QUA-1 | E2e subset per-PR + full nightly di CI | _B · 1–2d_ | (b) |
| P3-QUA-2 | `engines` + `.nvmrc` | _S · 0,1d_ | (b) |
| P3-QUA-3 | Vendor salinan `xlsx` (lepas dari CDN) | _S · 0,25d_ | (b) |
| P3-QUA-4 | Ritual uji restore backup per rilis mayor | _S · 0,25d_ | (b) |

---

## 3. Detail per task + acceptance criteria

### P0 — gerbang correctness (segera, semua murah)

- [x] **P0-QUA-1** ✅ Q1 — signal diteruskan ke tool (sandbox docker-kill + execFile signal + web race), delegasi anak ikut abort, approval abortPending; test < 1.5 dtk. AbortSignal end-to-end · _B · 1–2d_ → audit semua titik
  tempat turn bisa "terjebak" setelah Stop ditekan: (1) eksekusi tool
  (`run_command`/sandbox yang panjang, `web_fetch`, workshop) — apakah signal
  diteruskan dan dihormati; (2) delegasi — apakah anak ikut graceful (pause
  gate sudah ada, verifikasi jalur cancel); (3) provider mid-stream (sudah
  oke). **Selesai bila**: menekan Stop di tengah tool berat menghentikan
  tool itu dalam < 1 dtk, tanpa proses/container yatim, parsial tersimpan,
  event `turn.cancelled` tetap jujur. Test integrasi untuk tiap jalur.
- [x] **P0-QUA-2** ✅ Q1 — rawArgs + argsParseError di adapter (openai-compat + anthropic), loop kirim error actionable, test self-correction sukses. Error surface args malformed · _S · 0,5d_ → ganti fallback
  `_raw` (`openai-compat.ts:132`) dengan error terstruktur yang
  *actionable bagi model*: "args bukan JSON valid: <alasan singkat + posisi>".
  Model dapat self-correct di iterasi berikutnya. (Status D172: jalur zod
  registry sudah meng-attach `issues` — yang tersisa hanya jalur JSON-parse
  gagal di provider adapter.) **Selesai bila**: ada
  test yang menunjukkan turn dengan args rusak dari mock provider berakhir
  dengan retry sukses model (bukan error generik).
- [x] **P0-QUA-3** ✅ Q1 — Biome 2.6 lint 0 error + scripts/lint-boundaries.mjs (root import ban, node-free isomorphic export, file-size gate); CI step Lint = npm run lint. a11y group + formatter masih off (utang bertahap, lihat catatan P2). Linter di CI · _S · 0,5d_ → rekomendasi **Biome 2**
  (satu binary, lint+format sekali jalan, cepat — pas untuk dev solo; tanpa
  setup plugin typescript-eslint penuh). Rule wajib: no `any` eksplisit di
  kode baru, **import boundary** (web dilarang import root `@yuika/core`,
  hanya subpath exports; core isomorphic dilarang `node:fs` di file yang
  di-export ke browser), kompleksitas file (soft warn > 800 baris → daftar
  pengecualian eksplisit yang menyusut). Slot `turbo run lint` di CI sudah
  ada; isi dengan aslinya, hapus semua `echo ... no lint yet`.
- [x] **P0-QUA-4** ✅ Q1 (kebiasaan, bukan kode) — Q1 masuk main hijau penuh; pola: regresi lengkap sebelum tiap merge, WIP di dev/** bila panjang. Main selalu hijau · _S · kebiasaan_ → WIP dikerjakan di
  `dev/**` (CI sudah mendengarkan branch itu); merge ke `main`
  hanya saat hijau. (D172 pada akhirnya masuk main dalam kondisi hijau
  — jaga pola ini.) Alasan mekanis: `update.sh` + indikator versi in-app
  menarik dari main; main merah = rantai update pengguna ikut merah.

### P1 — kualitas output (fokus utama pasca-freeze)

- [x] **P1-QUA-1** Eval harness per persona · _B · bertahap, mulai Scholar_ →
  generalisasi pola yang sudah terbukti di design (`runDesignLintEval`):
  20–50 golden task per persona, tiap task punya input + kriteria penerimaan
  **deterministik** (tool yang benar dipilih, file hasil valid/ter-parse,
  house style: tanpa emoji tanpa em-dash, struktur laporan sesuai template
  skill, sumber ter-rujuk). Dua mode: (i) vs mock provider = deterministik,
  masuk suite CI; (ii) vs provider nyata = pra-rilis manual, hasil dicatat.
  **Selesai bila**: mengubah prompt/skill inti tanpa sengaja menurunkan skor
  persona membuat CI merah; skor per persona terlihat di satu file tren.
  Urutan persona: Scholar (output paling terukur) → Scribe → Coder → Analyst.
  ✅ HASIL (Q4): rubric.ts + eval.ts + persona-eval.test.ts (mode (i) 12 test
  deterministik CI) + scripts/persona-eval.mts (mode (ii) live provider nyata,
  pra-rilis manual, hasil di benchmarks/persona-eval-trend.md — validasi live
  1/1 skor 100). v1 = 6 golden task Scholar; Scribe/Coder menyusul bertahap
  (pola sudah generik di rubricForArtifact).
  Konductor/qa menyusul (butuh golden task multi-langkah).
- [x] **P1-QUA-2** ✅ Q3 — gate + trend log + runbook; baseline 2026-12-19 FAIL (p95 2.37s @ 100 sesi, dev) → item optimasi turn-start TERBUKA sebelum rilis berikut (gerbang bekerja). Load test sebagai gerbang rilis · _B · 1d_ → jalankan
  `scripts/load-test.mjs` (stack lokal + mock provider) sebelum tiap release
  tag; catat p50/p95/p99 turn-start + turn-total ke satu file log tren
  (`docs` atau `benchmarks/`). **Selesai bila**: ada angka historis per rilis
  dan target p95 turn-start < 2 dtk @ 100 sesi jadi gerbang eksplisit
  (gagal = rilis ditunda, sama seperti gerbang audit CI).
- [~] **P1-QUA-3** ⚙ Q3 parsial → Q11: flake TUNTAS total — suite unit dipecah dua lane (unit tanpa docker/browser via vitest.config exclude; docker+browser eksplisit `npm run test:integration`), fixed sleep → poll bermargin, testTimeout dinaikkan (batas atas), knob periode env di emulator manager/scrcpy + workflow engine (default = nilai lama), D166 rework invariant kecepatan-mesin-independent, golang job-leak di-await. Unit 55.4s → 14.5s lokal; simulasi beban 8 busy-worker 5x hijau + integration 1x hijau. SISA: <10 dtk di CI (est. ~25-35s @ 4 vCPU; sisa = worker startup/import 34% + kerja nyata spawn/dispatch) — opsi: runner besar, sharding vitest lintas job, `isolate:false` (ditolak: risiko bocor state module lintas file). Item lanjutan Q-late. Test timing → fake timers · _B · 1–2d_ → ganti sleep nyata
  di test retry/backoff/dispose (8 test gagal di bawah beban; workflow-engine
  19,7 dtk hampir pasti full sleep) dengan fake timers / clock injectable.
  **Selesai bila**: suite core < 10 dtk di CI dan 0 test gagal saat mesin
  lambat (simulasi: jalankan dengan load buatan).
- [x] **P1-QUA-4** ✅ Q2 — ASSIGN_RE quote-spasi + prefix; test matriks 8 kasus terenkoder; batas jujur terdokumentasi di redact.ts. Hardening redaksi · _S · 0,5d_ → tambah test kasus
  terenkoder untuk `redact.ts`: secret dalam base64, JSON-escape
  (`\"sk-…\"`), terpotong multi-baris, di dalam args tool `_raw`, di stdout
  tool. Regex sederhana bocor di kasus ini — lebih baik ketahuan di test
  daripada di audit. **Selesai bila**: semua varian di atas merah kalau
  redaksi dimatikan (test benar-benar menjaga).
- [x] **P1-QUA-5** Rubric check artifact · _B · 1–2d_ → untuk output yang tak
  bisa dinilai deterministik penuh (laporan riset, PRD): validator ringan
  pasca-turn (struktur heading, panjang min/max, rujukan sumber ada/tidak,
  house style) hasilnya masuk event trace tab Logs. Persona mendapat
  feedback implisit untuk iterasi; user mendapat angka kualitas per fitur.
  **Selesai bila**: satu jenis artifact (laporan Scholar) punya rubric
  ✅ HASIL (Q4): personas/post-turn.ts + wiring runtime.ts .finally() fire-and-
  forget — setiap turn dengan write_file/diagram_write di-scan, event qa.check
  per kriteria masuk store/trace (tab Logs). Probe stack mock: 5/5 pass. Turn
  tanpa artifact = tanpa event (tanpa noise); error rubric ditelan (tak pernah
  mengganggu turn).
  aktif + hasilnya terlihat di trace.

### P2 — maintainability (dikerjakan saat momentum fitur tenang)

- [x] **P2-QUA-1** Pecah file monster · _B · per file, jangan sekaligus_ → PROGRES: file #1 DesignCanvas.tsx 2948 → 1554 (Q7: modul design/{geometry,ops,render,Ruler,ShapeProps} + 31 unit test vitest web; bug paste-nested ditemukan & difix). file #2 page.tsx 2048→1395 (Q8: home/{messages,useApplyEvent,useChatHistory} + 13 test). file #3 core runtime.ts 1779→1419 (Q9: runtime/{mcp (lifecycle MCP),personas (F1/F2)} factory; suite mcp-*/persona-* existing sebagai gate). file #4 ChatView.tsx 1700→723 (Q10: chat/ChatBubbles.tsx; ChatView kini < 800). SEMUA file monster selesai →
  urutan berdasar rasa sakit: `DesignCanvas.tsx` (2948) → `page.tsx` (2041)
  → `runtime.ts` (1746) → `ChatView.tsx` (1700). Untuk canvas: pisahkan
  state machine/reducer, interaksi (resize 8-handle, reparent, smart
  guides), render — masing-masing modul teruji. `runtime.ts`: pecah per
  domain wiring (session/persona/tool/metering). **Aturan**: satu file per
  batch, test tetap hijau sebelum-sesudah, catat di BATCHES.md.
  Diagram Maker v1 (D172) ternyata TIDAK menyentuh DesignCanvas (renderer
  diagram = modul baru `diagramRender.ts` + `DiagramTab.tsx`, terpisah) —
  jadi pecah file boleh mulai kapan pun, bertahap.
- [x] **P2-QUA-2** ✅ Q5 — aturan mekanis di CONTRIBUTING.md (file baru EN; sentuh = terjemah; tanpa sweep). Kebijakan bahasa komentar · _S_ (kebijakan, pelan)_ →
  kalau Yuika tetap private: skip (boleh). Kalau ada niat open-source/
  kolaborasi: aturan mekanis "file baru = Inggris; blok lama diterjemah
  saat disentuh". Mulai dari `ARCHITECTURE.md` (P2-QUA-3) yang ditulis
  Inggris penuh. Jangan sweep massal (noise di git blame).
- [x] **P2-QUA-3** ✅ Q5 — docs/ARCHITECTURE.md terkirim (English penuh). `ARCHITECTURE.md` · _B · 1d_ → peta 1 halaman: alur event
  (SSE) web↔api, siklus hidup sesi/ledger + kompresi, batas isomorphic core
  (kenapa package exports, mana yang boleh ke browser), topologi
  portal/relay/mobile/desktop, dan di mana state hidup (tabel ala
  PLAN-RESET-DATA §1 sudah bagus — angkat & perbarui). Untuk "future you"
  6 bulan lagi dan calon kontributor.
- [x] **P2-QUA-4** ✅ Q2 — pin saat trust, mismatch = fail-closed + status trustStale + tanpa retry sia-sia; test pin deterministik & runtime. Pin MCP saat TOFU · _S · 0,5d_ → saat server pertama kali
  dipercaya (`mcp/client.ts` trust gate), catat juga identitas perintah/
  paket (command + hash versi). Kalau berubah → status kembali untrusted,
  minta trust ulang. Menutup celah "server diam-diam diganti" dengan biaya
  kecil. **Selesai bila**: ada test yang mengubah command server setelah
  trust → koneksi ditolak fail-closed.

### P3 — ops & kebersihan kecil (kapan saja)

- [ ] **P3-QUA-1** E2e di CI · _B · 1–2d_ → CI sekarang unit+typecheck saja.
  Playwright di ubuntu-latest murah dan stack e2e sudah self-contained:
  smoke subset per-PR (5–8 spec tercepat) + full suite nightly. Regression
  UI (kartu artefak, hydration chat panjang, prototype) tertangkap sebelum
  pengguna.
- [x] **P3-QUA-2** ✅ Q1 — engines >=24 + .nvmrc. `engines` + `.nvmrc` · _S · 0,1d_ → `"engines": {"node":
  ">=24"}` di root package.json + `.nvmrc` (24). Mencegah kesalahan
  lingkungan (pengguna Node 18/20) sebelum terjadi, murah sekali.
- [x] **P3-QUA-3** ✅ Q1 — vendor/xlsx-0.20.3.tgz (sha512 identik), file: dep, lepas CDN. Vendor `xlsx` · _S · 0,25d_ → simpan tarball sheetjs di
  repo (atau mirror internal); lockfile sudah mem-pin URL+integrity, ini
  hanya melepaskan dependensi availability CDN pihak ketiga.
- [x] **P3-QUA-4** ✅ Q3 — scripts/restore-verify.mjs (alur penuh, exit-code verdict) + benchmarks/restore-log.md; baseline PASS. Ritual uji restore · _S · 0,25d_ → script kecil: restore
  bundle contoh ke workspace kosong lalu boot + smoke (`docker-compose.
  smoke.yml` sudah ada, gunakan). Jalankan tiap rilis mayor, catat hasil.
  **Selesai bila**: restore terbukti jalan minimal sekali per rilis mayor
  dengan bukti tertulis.

---

## 4. Urutan eksekusi rekomendasi

```
Minggu 1–2   : P0-QUA-2, P0-QUA-3, P0-QUA-4 (semua S, gerbang murah)
               + mulai P0-QUA-1 (audit jalur, tutup bertahap)
Minggu 3–6   : P0-QUA-1 selesai · P1-QUA-1 dimulai dari Scholar
Berselang    : P1-QUA-2, P1-QUA-3, P1-QUA-4 sambil jalan (tiap rilis)
Bertahap    : P2-QUA-1 (mulai DesignCanvas — tak lagi terhalang;
               D172 tidak menyentuh canvas) · P1-QUA-5
Kapan saja   : P2-QUA-2/3/4, P3-QUA-*
```

Aturan ambil task: sama seperti TASKS.md — tanpa `dep` bebas diambil;
P2-QUA-1 (DesignCanvas) kini bebas diambil (Diagram Maker v1 stabil,
D172 tidak menyentuh canvas).

---

## 5. Quality bar per fitur (definisi "jos")

Supaya "kualitas output makin jos" bukan perasaan, tiap fitur yang dinyatakan
selesai 100% di FEATURES.md harus lolos **gerbang berikut** (checklist
berulang, bukan sekali):

1. **Eval hijau** — golden task fitur itu (P1-QUA-1) lulus vs mock provider
   di CI; skor tak turun vs rilis sebelumnya.
2. **E2e hijau** — alur pengguna utamanya ter-cover Playwright (baru atau
   yang lama tetap hijau).
3. **Load tak mundur** — p95 turn-start fitur terkait tak melewati target
   (P1-QUA-2) bila fitur menyentuh jalur turn/ledger.
4. **Honesty check** — batas fitur tertulis di README bila ada (pola
   "Honest limits" Android dipertahankan); tidak ada perilaku senyap.
5. **Docs sinkron** — README/FEATURES/TASKS/BATCHES dicentang di sesi yang
   sama, bukan menyusul "nanti".

Quality bar ini adalah amandemen kecil atas aturan keras FEATURES.md
("publish prep menunggu semua fitur 100%"): 100% kini berarti *terukur*,
bukan sekadar "sudah jalan di tangan saya".

---

## 6. Relasi dokumen

- **FEATURES.md** — papan fitur aktif; doc ini TIDAK menambah fitur, hanya
  quality pass untuk fitur yang sudah/bakal ada di sana.
- **TASKS.md** — saat Q-* disetujui, definisi resmi dipindah ke sana
  (jangan dobel); doc ini jadi rujukan "mengapa".
- **BATCHES.md** — log eksekusi Q-* dicatat seperti biasa per sesi.
- **PLAN.md** — visi tidak berubah; doc ini hanya memindahkan energi dari
  breadth ke depth sesuai keputusan freeze scope.
- **docs/PLAN-DIAGRAM-3D.md** — Diagram Maker v1 terkirim (D172, terpush);
  3D Assets Studio tentative — keputusan final tetap milik user, doc ini
  tidak mengunci (quality pass bisa jalan paralel bila 3D dilanjutkan).

> Legenda status task mengikuti TASKS.md: `[ ]` belum · `[x]` selesai ·
> `[~]` parsial (catat alasan).

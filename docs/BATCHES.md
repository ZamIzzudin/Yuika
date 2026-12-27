# BATCHES.md, Peta Batch Fitur (memori sesi)

> **Fungsi file ini:** pengelompokkan task TASKS.md menjadi **batch fitur utuh**
> (satu batch = satu pengalaman pengguna yang bisa didemokan), supaya sesi
> development baru langsung tahu pilihan jalur kerja tanpa harus menyusun ulang.
> TASKS.md tetap sumber kebenaran STATUS per task; file ini = sumber
> rencana batch + urutan eksekusi + acceptance per batch.
>
> **Aturan update:** batch dipilih → tandai status `IN-PROGRESS` + tanggal;
> selesai → `DONE` + commit. **Jangan hapus baris.** Est dalam hari-orang (d).
> Terakhir disusun: 2026-11 (setelah spec portal v1 dibekukan).

## Status batch

| #   | Batch                | Est  | Status                                                                                              | Bisa mulai                      |
| --- | -------------------- | ---- | --------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1   | Remote Control       | ~9d  | **DONE (2026-11-06)**, semua P1-PRT ✅; live cross-repo smoke 8/8 (`scripts/live-portal-smoke.mts`) | ✅ sekarang                     |
| 2   | Agent Developer      | ~8d  | **DONE (2026-11-07)**, P1-MCP-4 + P2-STU-2 ✅; e2e T1-T3 hijau                                      | ✅ sekarang                     |
| 3   | Agent 24/7           | ~8d  | TERSEDIA                                                                                            | ✅ sekarang                     |
| 4   | Otak Yuika           | ~8d  | TERSEDIA                                                                                            | ✅ sekarang                     |
| 5   | Workflow Engine      | ~14d | **DONE (2026-11-08)**                                                                               | ✅ sekarang                     |
| 6   | Workbench Studio     | ~7d  | **DONE (2026-11-08)**, STU-1 + STU-7 + STU-4 ✅ (security review lulus)                             | ✅ sekarang                     |
| 7   | Design→Code (Penpot) | ~9d  | TERSEDIA                                                                                            | ⚠️ setelah Batch 6 (STU-1)      |
| 8   | Mobile Remote MVP    | ~13d | TERSEDIA                                                                                            | ⛔ butuh Batch 1 + portal READY |
| 9   | Desktop App          | ~8d  | TERSEDIA                                                                                            | ⛔ butuh Batch 1                |
| 10  | Launch Prep          | ~5d  | TERSEDIA                                                                                            | ✅ sekarang                     |
| 11  | Monetisasi           | ~10d | DEFER (keputusan user: free tier)                                                                   | ,                               |

Rekomendasi urutan (saat file ini disusun): **1** (selaras sesi portal paralel)
→ **2** atau **5** → 3/4/6 → 7 → 8/9 → 10. Batch boleh dijalankan berbeda
urutan atas instruksi user.

---

## Batch 1 · Remote Control, kendalikan host dari perangkat lain

**Apa yang Anda dapat:** host Yuika (apps/api) dipasangkan ke akun portal via
pairing token (Settings → tab Portal), lalu dikendalikan dari perangkat lain:
kirim prompt, lihat streaming delta, approve/reject approval dari jauh,
semua E2E encrypted. Dibuktikan lewat `/dev/remote` (browser kedua) sebelum
mobile ada. Ini jalur kritis menuju Batch 8 (mobile) & 9 (desktop).

**Task & urutan eksekusi:**

1. [ ] **P1-PRT-1** `packages/relay-client` SDK (2d), connect + auth challenge,
       register_host/join (dhPub), list_hosts, seal/open, reconnect backoff +
       sticky host_back, typed API. **Implementasi terhadap `docs/portal/SPEC-PROTOCOL.md`
       (mirror FROZEN).** Acceptance: mock-ws unit test + **suite golden vectors
       `docs/portal/vectors/proto1.json` hijau di repo ini** (pola test:
       `yuika-portal/packages/crypto/__tests__/vectors.test.ts`).
2. [ ] **P1-PRT-2** Kontrak remote (1d), blok zod `RemoteAction`/`RemoteEvent`
       disalin VERBATIM dari `docs/portal/CONTRACTS-REMOTE.md` ke
       `packages/contracts/src/remote.ts` + barrel. Jangan ubah shape sepihak.
3. [ ] **P1-PRT-3** Host mode di `apps/api` (3d), device store gaya auth.db
       (kunci device di proses host, BUKAN browser), REST `/api/portal/pair|status|unlink`,
       UI Settings → tab Portal (paste token → claim → linked), relay host worker:
       RemoteAction → runtime (re-use handler route) + bus YuiEvent → envelope
       per-recipient (seq counter per sesi), badge "N remote connected" di web.
       PENTING: host online tanpa tab browser terbuka.
4. [ ] **P1-PRT-4** `/dev/remote` (1d), halaman remote uji (pair token, join,
       kirim prompt, stream delta, approve). Bisa pakai mock relay in-process.
5. [ ] **P1-PRT-5** Relay support (1d), **dikerjakan sesi portal** (T1 di
       SESSION-GUIDE portal); sesi Yuika cukup pantau `yuika-portal/docs/TASKS.md`.
6. [ ] **P1-PRT-6** Gerbang e2e (2d), host + 2 remote live sesi sama, approval
       dari remote, drop → resume snapshot; playwright (relay in-process).
       **Prasyarat: portal menandai "PORTAL READY FOR INTEGRATION".**, ✅ TERBIT
       (2026-11-07, portal `70f84ed` + `docs/INTEGRATION.md`) → uji portal nyata
       SELESAI: `scripts/portal-integration.mts` **45/45 PASS** vs web+relay
       produksi (INTEGRATION §5 penuh, tanpa patch dua repo) + flow manual user
       `docs/TEST-FLOW-PORTAL-INTEGRATION.md` (lihat TASKS P1-PRT-6).

**Acceptance batch:** skenario SPEC-PROTOCOL §11 butir 1–9 hijau via /dev/remote

- gerbang e2e; badge remote connected tampil; host tetap diremotable tanpa tab
  web terbuka.

**HASIL (2026-11-06): DONE.** Butir 1–7 = unit relay-client 12 test; butir 8 =
vectors 45 test dua backend; butir 9 = claim route (409 clash sudah teruji di
portal). Gerbang e2e G1–G6 hijau (2 test/37 dtk, SpecRelay double) + **live
smoke lintas repo 8/8** vs relay PRODUKSI yuika-portal (T1 done sesi paralel,
commit portal `0d0752d`). Commit: `4e58968` `ff50d39` `09b5d1d` `bfd4a72`
`a8a31d3` + gerbang. Sisa non-blokir: uji ulang penuh via portal web +
staging setelah portal T2+T4 (gerbang PORTAL READY, ✅ terbit 2026-11-07;
integrasi portal nyata IN-PROGRESS, hasil dicatat di TASKS P1-PRT-6).

**Paralelisme:** PRT-1..4 tidak butuh portal T1 selesai (spec sudah beku;
relay mock in-process). Hanya PRT-6 menunggu portal READY.

---

## Batch 2 · Agent Developer, agent bisa build project beneran

**Apa yang Anda dapat:** agent mengerjakan project nyata end-to-end: `npm
install` aman di sandbox (egress policy), menjalankan CLI/dev-server, dan Anda
melihat + ikut mengendalikan terminal yang sama di tab Terminal. Membuka
skenario "buat app React dari nol sampai jalan" yang selama ini terblokir.

**Task & urutan:**

1. [ ] **P1-MCP-4** MCP worker per-tenant di sandbox + egress policy (4d),
       MCP server stdio jalan di worker terisolasi (bukan bare stdio), egress
       allowlist per project (npm registry, host tertentu), batas resource.
       Dep: P0-SEC-1 ✅., ✅ (2026-11-07)
2. [ ] **P2-STU-2** Terminal tab (4d), `xterm.js` ↔ PTY (generalisasi
       `run_command`); sesi terminal shared user & agent; approval untuk
       perintah berisiko. Acceptance: agent menjalankan CLI & output muncul
       di tab yang user lihat; user bisa mengetik di sesi yang sama.
       , ✅ (2026-11-07)

**Acceptance batch:** e2e, agent diberi brief "buat Vite React app, install
deps, jalankan dev server": npm install lulus egress, perintah tampak di
tab Terminal, approval muncul untuk perintah berisiko, dev server jalan.

**HASIL (2026-11-07): DONE.** e2e `terminal.spec.ts` T1-T3 hijau (user mengetik

**Tindak lanjut CP-3 (2026-11-07): SSO login via portal**, P1-PRT-7 sisi Yuika

**Portal-only auth (2026-11-08): local account dihapus**, P1-PRT-8: register/login

**Auto-link browser (CP-4, 2026-11-08)**, P1-PRT-9 sisi Yuika: SSO login

**CP-5 unlink device (2026-11-08)**, P1-PRT-10: bye 4001 permanen
(SDK tak reconnect); host → pairing ulang (note "unlinked"); web device →
row dihapus + sesi dicabut (guard everAuthed utk relay asing). Hook
unlink() di relay double + unit & e2e hijau.otomatis meng-claim device web di portal (presence; tanpa token manual).
Token Web manual diusulkan dihapus (CP-4, portal), web = host/presence,
bukan remote.lokal hilang dari API (404), AuthGate tanpa form kredensial (portal-only +
mode terbuka), identitas = portal_account_id (anti-takeover via 409).
Akun & signup kini SATU tempat: yuika-portal.SELESAI (tombol "Sign in with Yuika Portal" + callback + sesi Yuika; api unit 6/6,
e2e penuh 8/8 via portal-double), endpoint portal nyata menunggu sesi portal
(lihat TASKS P1-PRT-7 + portal docs/CHANGE-PROPOSALS.md CP-3 accepted).di tab; agent `node -v` muncul di SESI SAMA tanpa approval; `npm publish` →
approval card → Approve once → jalan) + suite penuh 7/7. Unit: egress proxy 5,
terminal 7, mcp-worker 3, api terminal-routes 3; typecheck 6/6. CATATAN jujur:
(a) e2e jalan di fallback shell lokal (env dev tanpa Docker), jalur
container+proxy terkover unit/kontrak (argv flag, proxy allow/deny hermetic);
verifikasi live `npm install` dalam container menunggu Docker Desktop; (b) PTY
asli (node-pty) belum, v1 pipe murni + lokal-echo di xterm; (c) MCP worker
sandbox opt-in per server (mcp.json `sandbox`), bukan default paksa.

**Catatan:** jika diinginkan scope lebih kecil, P1-MCP-4 sendiri sudah fitur
(install deps aman); STU-2 menyusul.

---

## Batch 3 · Agent 24/7, kerja di background + bangunkan user

**Apa yang Anda dapat:** delegation/agent tetap jalan walau tab ditutup
(background jobs), notifikasi web push saat selesai, cron natural-language
("tiap pagi rangkum berita AI") dengan template blueprint, dan kanban review
gates, agent meminta review, Anda approve/request-changes dari board.

**Task & urutan:**

1. [ ] **P1-DEL-2** Background jobs + web push (2d), job delegasi selamat dari
       restart (persist), service worker push saat selesai/gagal.
2. [ ] **P2-AGT-1** Cron v1 (3d), natural-language schedule → blueprint;
       template cron; hasil dikirim via push/log sesi.
3. [ ] **P2-AGT-2** Kanban review gates (3d), tool `request_review/approve/
request_changes` + UI gate di board; agent berhenti menunggu review.

**Acceptance batch:** mulai delegation → tutup tab → restart server → job
lanjut; selesai → push notif; cron jalan sesuai jadwal; agent pause di
"Reviu" sampai user approve dari board.

---

## Batch 4 · Otak Yuika, knowledge base, vault, curator

**Apa yang Anda dapat:** Yuika mengingat dokumen Anda, upload PDF/doc →
ekstrak → index pgvector → agent menyit saat relevan; secrets per workspace
terenkripsi (API key tidak numpang di chat/.env); skill basi otomatis
diarsipkan curator.

**Task & urutan:**

1. [ ] **P2-AGT-5** Vault secrets per workspace (2d), envelope encryption;
       inject ke env tool run tanpa bocor ke konteks model.
2. [ ] **P2-AGT-4** Knowledge base (4d), upload → ekstrak → chunk → pgvector
       index → retrieval tool + pin konteks per project.
3. [ ] **P2-AGT-3** Curator v1 (2d), deteksi skill basi/tumpang tindih per
       persona → arsip, konsolidasi opt-in.

**Acceptance batch:** upload 3 dokumen → tanya hal yang jawabannya hanya ada
di dokumen → agent menyit dengan sitasi; secret terpakai di run tanpa muncul
di trace/chat; curator mengarsipkan skill duplikat.

---

## Batch 5 · Workflow Engine, jantung Multi-Project Agent OS

**Apa yang Anda dapat:** definisikan project besar sebagai `workflow.yaml`
7 fase; engine menjalankan DAG (fase sequential/paralel, steps per persona),
human gate antar fase, board live kolom fase dengan kartu agent berjalan,
resume pasca-restart; Planner menghasilkan task list 30+ task dengan
acceptance + validator coverage. Ini diferensiasi produk utama (PLAN §13 + D22).

**Task & urutan:**

1. [ ] **P2-FLOW-1** Format `workflow.yaml` + validator zod + template 7 fase (2d)
2. [ ] **P2-FLOW-2** Engine v0: DAG → job graph queue (4d)
3. [ ] **P2-FLOW-3** Human gate antar fase + resume via replay (2d)
4. [ ] **P2-FLOW-4** Event workflow.\* + replay `?since=` (1d)
5. [ ] **P2-FLOW-5** Monitoring board UI live (3d)
6. [ ] **P2-PM-3** Task list detail + validator coverage dari Planner (2d)

Lanjutan (batch berikutnya / lanjutan batch ini): FLOW-6 steering mid-run,
FLOW-7 TaskTree board penuh, PM-4 RACI, PM-5 dashboard, PM-6 iterasi berantai
(+11d), catat di sini saat batch dieksekusi.

**HASIL FLOW-1..4 (2026-11-08):** contracts workflow.ts (schema+lint+template 7 fase, test 7)
· engine v0 (sequential/parallel topo-wave, delegation reuse, persist workflow_runs, REST
runs/gate/stop/template) · gate + resume boot (gate re-ask, step tak diulang) · event
workflow.\* aditif di sesi lead (replay gratis). Bukti: turbo 5/5, engine 7/7, typecheck 6/6.
FLOW-5 ✅: tab Flow (board fase live + gate UI). FLOW-6 ✅: steer/pause/resume/reassign (engine+REST+UI; pause saat
gate = paused langsung; reassign persist tahan restart). PM-3 ✅: task detail
first-class (description/acceptance/dependsOn/estimate/phase di `TaskItem` +
event + store + todo tools) + validator `lintTaskList` (DAG, coverage 7 fase,
kelengkapan) + REST `/tasks/validate`; skenario brief besar: 35 task via
`todo_add` → validator hijau.

**Acceptance batch:** run template 7 fase di project demo E2E; kill server
mid-run → restart → lanjut dari fase terakhir; 2 persona paralel terlihat
di board; brief besar → Planner hasilkan ≥30 task validator-hijau.

---

## Batch 6 · Workbench Studio, satu layar untuk semua

**Apa yang Anda dapat:** workbench multi-tab penuh: tab shell (state per tab,
tidak kehilangan chat saat pindah), tab Docs (deliverable markdown + ringkasan
run), tab Browser read-only (agent riset URL → Anda melihat halamannya).

**Task & urutan:**

1. [ ] **P2-STU-1** Tab shell v0 (2d), state per tab, layout kolom desktop
2. [ ] **P2-STU-7** Docs tab (1d), viewer markdown deliverable + ringkasan run
3. [ ] **P2-STU-4** Browser tab read-only (4d), server-side proxy + render
       (screenshot/DOM), domain allowlist per project; **security review = gerbang**

**Acceptance batch:** pindah-pindah tab tanpa kehilangan state; laporan run
terbaca sebagai doc; agent membuka URL riset dan user melihat halaman sama;
**HASIL (2026-11-08):** STU-1 ✅ (diamendemen sesuai feedback user: satu
tab = satu halaman, chat tertutup penuh saat tab lain aktif, tab aktif
lebar penuh; chat disembunyikan CSS bukan unmount sehingga draft/streaming
selamat; penggabungan tab Board/Tools disepakati menyusul). STU-7 ✅ lalu **di-merge ke tab Files** (feedback user: satu konsep artefak, seksi Run reports + viewer markdown toggle Rendered/Source; tab Docs dihapus, 10→9 tab; + FIX bug 401 "authentication required" di FileTab: semua request kini authFetch). STU-4 ✅ tab Browser read-only via proxy core
(allowlist per project, SSRF guard IP+DNS, redirect re-validated, content-type
whitelist, cap 2MB, sanitizer) + iframe sandbox kosong + riwayat kunjungan
agent/user (browser_visits) + `docs/SECURITY-REVIEW-BROWSER.md` (gerbang
lulus). Bukti: e2e workbench 3/3, unit reader 7/7, api kontrak; total e2e
13/13, turbo 5/5, typecheck 6/6.

**Konsolidasi tab (keputusan user, mulai 2026-11-08):** (1) satu tab = satu halaman (STU-1 diamendemen, `0e7e2d1`); (2) Docs dihapus, diserap tab Files, seksi Run reports + viewer markdown Rendered/Source + FIX 401 auth (`192795e`); (3) Workflow = alat conductor: tombol pintu di header chat conductor + CTA empty state + branding board; Team dipertahankan; assign/Task-Board dibahas menyusul; (4) **tab Flow dihapus, workflow digabung ke tab Team dengan konsep/visual Team** (WorkflowTree: pohon run→fase→step + kontrol lengkap di atas canvas delegasi; pintu conductor → Team; tab 9→8; e2e FLOW-5/6 hijau di tab Team). (5) **Arsitektur final (hari yang sama): kendali workflow = WorkflowRunBar di chat conductor** (brief/steer/gate/pause; engine menerima leadSessionId = sesi chat), **Team = canvas murni** (run aktif jadi root delegasi, fase implisit; WorkflowTree dihapus), **reassign step = tab Task** (WorkflowStepsCard); e2e FLOW-5/6 rewrite full via chat+Team+Task. (6) **tahap 2: satu composer**, brief/steer digabung ke input chat (run hidup → steer; toggle Workflow Mode sejajar Hardcore → brief; selain itu chat biasa; bar = strip status murni; pill AuthGate pindah top-right → final: AuthPill inline footer sidebar). (7) fix tree kembar Team canvas: run dgn lead = sesi root digabung ke kartu root (satu tree); run lead sesi lain tetap root terpisah..
security review lulus (SSRF checklist).

---

## Batch 7 · Design→Code, pipeline Penpot ter-embed

**Apa yang Anda dapat:** persona Designer membuat/mengubah file Penpot
headless dari dalam turn; **tab Design** = canvas Penpot ter-embed live
(keputusan D18: wajib embed, bukan link); fase develop membaca shapes+tokens
→ generate komponen → diff di tab File; golden path E2E tanpa keluar platform.

**Task & urutan (dep: STU-1 dari Batch 6):**

1. [ ] **P2-DSN-2** Penpot connector RPC API + access token (2d)
2. [ ] **P2-DSN-3** Tab Design ter-embed (iframe share-link viewer v0) (2d)
3. [ ] **P2-DSN-4** Pipeline design→kode (fase develop generate komponen) (3d)
4. [ ] **P2-DSN-5** Persona Designer: skill Penpot via dungeon → ready (1d)
5. [ ] **P2-DSN-6** Golden path E2E (agent buat frame → user lihat live →
       generate komponen → diff), hijau 2× berturut (1d)

**Acceptance batch:** golden path DSN-6 hijau; artefak ter-link ke node
TaskTree.

---

## Batch 8 · Mobile Remote MVP, HP sebagai remote pertama

**Apa yang Anda dapat:** app Expo = remote: pair via QR portal, pilih host
dari `list_hosts`, chat streaming via relay, **push notification tap→approve**,
picker persona + portrait SVG Orin, mission control mini. Semua via
`@yuika/relay-client` + kontrak RemoteAction/RemoteEvent (action-based).

**Prasyarat:** Batch 1 selesai + portal "PORTAL READY FOR INTEGRATION".

**Task & urutan:**

1. [ ] **P2-MOB-1** Expo shell + generated client + pair/pilih host/join (3d)
2. [ ] **P2-MOB-2** Chat streaming + resume (envelope delta + snapshot) (3d)
3. [ ] **P2-MOB-3** Push notification tap→approve (3d)
4. [ ] **P2-MOB-4** Persona picker + portrait SVG (2d)
5. [ ] **P2-MOB-5** Mission Control mini (2d)

**Acceptance batch:** dari HP, kirim prompt ke host web/desktop, streaming
terlihat, approval masuk push dan di-approve, sesi resume setelah reconnect.

---

## Batch 9 · Desktop App, Tauri host/remote switch

**Apa yang Anda dapat:** aplikasi desktop (reuse UI web) dengan **switch mode
HOST/REMOTE**: host = develop lokal (runtime berjalan di shell), remote =
kirim action ke host lain termasuk web-host. Auto-update + packaging.

**Prasyarat:** Batch 1 (relay-client + host worker reuse).

**Task & urutan:**

1. [ ] **P2-DTL-1** Tauri shell + reuse UI web + mode switch onboarding (2d)
2. [ ] **P2-DTL-2** Host mode dalam Tauri (P1-PRT-3 worker berjalan lokal;
       approval ketat tetap prinsip) (4d)
3. [ ] **P2-DTL-3** Auto-update + packaging NSIS/MSI/DMG (2d)

**Acceptance batch:** installer jalan di Windows; mode remote mengendalikan
web-host di mesin lain; update otomatis teruji.

---

## Batch 10 · Launch Prep, siap ditunjuk ke luar

**Apa yang Anda dapat:** staging publik (domain+TLS), legalitas lisensi
rapi, artefak internal dibersihkan, CONTRIBUTING, plus checklist G-ALPHA
(10 pengguna internal 1 minggu tanpa data loss).

**Task:**

1. [ ] **P1-INF-5** Deploy staging (VPS/Fly) + domain + TLS (1d)
2. [ ] **PUB-1** THIRD-PARTY-NOTICES.md (0.5d)
3. [ ] **PUB-2** Keputusan lisensi final: proprietary / BSL 1.1 (0.5d, user)
4. [ ] **PUB-3** Bersih-bersih artefak internal (docs/Orin\*.html dst.) (1d)
5. [ ] **PUB-4** CONTRIBUTING.md + CLA/DCO (1d)
6. [ ] **P1-PER-5** Persona blind test (butuh penguji manusia) + G-ALPHA checklist

**Acceptance batch:** staging live + smoke e2e hijau di staging + runbook alpha.

---

## Batch 11 · Monetisasi, DEFER (keputusan user: free tier sampai launching)

Berisi: P1-CRED-5 (Stripe v1) · P1-CRED-6 (audit metering <2%) · P2-BIL-1
(billing v2 + entitlement lintas platform via `accounts.plan` portal) ·
P2-GROW-1/2 (skin/event/achievement + growth timeline). Hook entitlement
sudah disiapkan di portal (D23). **Jangan dikerjakan tanpa instruksi user.**

---

## Batch FIX · Remote Mobile v1.2 "Mission Control" (overhaul dari 15 catatan uji)

Sumber: sesi uji remote mobile user (15 catatan). Arah berubah: remote bukan
daftar sesi datar, tapi **mission control project-oriented**.

1. **Contracts v1.2 (aditif murni)** — `packages/contracts/src/remote.ts`:
   action `list_projects / project.detail|tasks|files|file.read|team|activity|
   sessions / personas.list / session.create / settings.get|usage|mcp|update /
   provider.update / model.route.update / mcp.retry / mcp.trust / reset.run /
   terminal.list|open|input|close / list_screens` + `send_prompt.projectId?`;
   event `projects.list / project.* / personas.list / settings.state|usage|mcp /
   reset.acked / terminal.list|state|output / screens.list`. Import dari modul
   saudara langsung (bukan barrel) — circular-import merusak ekspor.
2. **Host dispatch** — `apps/api/src/portal/service.ts`: semua case baru
   (reply ber-rid; error → ev error). Terminal = satu watch per remote,
   shared dengan web (close remote = unsubscribe saja, PTY tetap hidup);
   replay ekor 16 KB; file preview 64 KB. `reset.run` → ack dulu → host exit
   (reuse D70). `settings.state` = approvalMode+budget+provider+modelRoutes+
   resetPending. Cleanup watch saat remote putus/stop.
3. **Mobile rewrite** — `yuika-mobile`: `src/theme.ts` (palet studio),
   `src/personas.ts` (9 display name + warna + bentuk), `components/Mascot.tsx`
   (react-native-svg geometri Orin-lite), `components/Markdown.tsx` (tanpa dep
   baru: heading/list/code/bold/link/quote), `components/Skeleton.tsx` (pulse),
   `src/ui.tsx` (Card/Chip/Btn/Field/Sheet), `relay.ts` +`request()` RPC rid
   (timeout 12 dtk, cleanup saat close), `remote/RemoteProvider.tsx` (koneksi
   tunggal + stack nav + approvals overlay + bottom tab Projects/Screens/
   Settings), layar: ProjectsScreen (kartu misi + stats), ProjectScreen (7 tab
   Chat/Tasks/Files/Team/Activity/Terminal/Browser), SessionChat (markdown,
   role tool disembunyikan, auto-scroll near-bottom, Stop, header maskot),
   ScreenView (watch_screen ~1fps), ScreensScreen, FileViewer, SettingsScreen
   (modes/budget/provider/routes/usage/MCP/reset ketik RESET; TANPA sign-out
   host). Fix #4 stale: refresh sesi on `message.done` + pull-to-refresh +
   on-focus. Fix #3: skeleton semua fetch.
4. **Tes** — portal.test.ts 22 kasus hijau (dispatch v1.2 penuh, terminal
   mock via vi.mock @yuika/core, SpecRelay nyata); contracts 34 hijau;
   relay-client 15 hijau; `tsc` mobile bersih. Panduan manual:
   `docs/TEST-REMOTE-MOBILE.md` (19 test case MC-1..MC-19).
5. Catatan #13 (persona training di mobile) SENGAJA di-skip sesuai kesepakatan.

---

## Catatan lintas batch

- **Sinkron dengan sesi portal**: sebelum Batch 1 gerbang (PRT-6) dan Batch 8,
  cek `yuika-portal/docs/TASKS.md` baris "PORTAL READY FOR INTEGRATION".
  Kontrak beku = `docs/portal/` (hash vectors di README-nya).
- **Batch 2/3/4/5/6 mandiri**, aman dijalankan paralel dengan sesi portal
  tanpa konflik file.
- **BATCH FIX (2026-11): feedback test E2E manual user, 9 item**: FLOW-8 task↔fase binding + sweep + doing marker (engine), tombol Workflow header dihapus, policy browser allowAll per-project, merge Terminal→Browser (panel VS Code: hide/resize, Shell+Commands), run_command → Commands log (REST baru), Langkah kerja keluar dari chat (tinggal di Logs/Trace), dot tab center. Regresi: template fase id docs/deliverable → documentation/delivery. Bukti: typecheck 6/6 · turbo 5/5 · engine 15/15 · reader 9/9 · run-command 8/8 · e2e 15/15.
- **RESEARCH ENGINE, SELESAI (2026-11)** (perbaikan nomor: "Batch 7" resmi = Design→Code di atas; entri ini sebelumnya salah nomor): packages/core/src/research/ (router + 10 provider + robots + throttle + cache SQLite + budget) & tools web_search/web_fetch baru (SSRF guard menutup celah fetch-polos lama; Readability→markdown; hasil parsial + errors jujur). Disetujui + RS-1b news/market/social (riset bebas topik: berita, harga crypto live/saham delayed, sentimen publik Reddit/Bluesky). Bukti: core vitest 337+20 baru (research.test.ts 20/20 hermetic), typecheck 6/6, turbo 5/5, e2e 15/15.
- **LIVE BROWSER 8a-8c (rancangan)**, diserap **P2-SCR (Batch 14a, DISETUJUI)**; lihat entri Batch 14a + PLAN-WORKSHOP-LIVESCREEN-VAULT §2.
- **BATCH 12 · VAULT V0, DISETUJUI (2026-11, user: "A setuju")**: P2-VLT-1 store AES-256-GCM + REST metadata-only; VLT-2 kartu protected + tools vault_request/list/forget (+ switch "Save to Vault" run-only, adaptasi rokazo); VLT-3 secret_http origin-bound + command variables (nama reserved, redact); VLT-5 redaksi nilai aktif per-run + e2e negatif "nilai tidak muncul di trace/event/log/konteks model". VLT-4 fill_login MENYUSUL (butuh SCR-3 + related-origins utk SSO + scrub hidden field di semua run scope). Supersede P2-AGT-5. Threat model jujur: kunci+ciphertext di disk sama ≠ anti-attacker-filesystem; nilai utama = tak pernah lewat model.
- **BATCH 14a · LIVE SCREEN (SCHOLAR), DISETUJUI (2026-11, user: "B setuju")**: P2-SCR-1 screencast+input+Chromium manager; SCR-2 agent shared-session CDP + takeover user↔persona (lease pola fence + max-wait bound); SCR-3 profil persist per project×persona + selector screen + EKSKLUSI .yuika/browser/\* dari tab Files/artefak; SCR-4 request_takeover kartu non-blocking + deadline. MENYUSUL (C): SCR-5 DevTools, SCR-6 watch QA, SCR-7 remote watch, P1-PER-8 Sherlock, P2-DUN-x, VLT-4, Batch 13 Workshop (staging/VPS-first; Docker absen di mesin dev user).
- **URUTAN EKSEKUSI (disetujui user 2026-11)**: hygiene (selesai) → **Batch 12 Vault v0** (jalan) → Batch 14a Screen (mulai SCR-0 probe) → blok C.
- **BATCH 14a++ · NATURAL LANGUAGE BROWSER INTENT**: PERSONA.md Scholar (section "Live browser requests") + Coder (rule 6), jika user menyebut browser eksplisit ("using the browser", "di browser", "pakai browser", dsb.) WAJIB pakai browser\_\* live tools (boleh membangun URL search dari kalimat user, pengecualian dari aturan "jangan konstruksi URL") + narasi antar langkah; tanpa itu → jalur riset web_search/web_fetch tetap default.
- **BATCH 14a++ · RESTRUKTURISASI LIVE SCREEN + LOGS PROJECT-WIDE (feedback user 2026-11, hari kedua)**: (1) **Bug fix floating header**: pointer-capture drag menelan klik tombol → drag kini hanya mulai di background header (target button diabaikan). (2) **Resize via tepi**: tombol shrink/grow DIHAPUS, tarik tepi kanan/bawah/pojok kanan-bawah (clamp 280×180 s/d viewport). (3) **Close = STOP sesi screen** (DELETE /screens/:persona, persona buka lagi → sesi baru, tidak menumpuk); collapse tetap visual-only. (4) **Auto-shutdown persona**: YUI_SCREEN_TOOL_IDLE_MS (default 120s), tanpa viewer DAN tanpa aktivitas tool → browser ditutup sendiri (persona "selesai memakai"); YUI_SCREEN_IDLE_MS tetap hard cap 15m. (5) **Bubble chat "Open Browser"**: browser_open dengan sesi BARU → event screen.state → bubble di chat (dedupe per persona) → tombol membuka floating window; kartu takeover dapat tombol Watch live (prop onOpenScreen). (6) **Tab Browser DIBONGKAR → Terminal penuh**: reader + mode Live dihapus dari tab (BrowserTab/ScreenLive/BrowserToolsTab dihapus; TerminalFullTab = Shell|Commands full-height, persist yui.termView); WorkspaceTab browser→terminal. (7) **Policy browser pindah Config** → menu Browser (toggle Allow all public domains + daftar allowlist; SSRF guard tetap backend). (8) **Logs = project-wide activity feed**: GET /api/projects/:id/activity (buildProjectActivity: tool calls+gagal, screen.state, vault, delegasi, approval dari SEMUA sesi project) + browsing history digabung; LogsTab dua view (Project activity default | Session trace lama). Fix bug TaskStatusIcon rusak saat sisip BrowserPolicySection (ketemu typecheck).
- **BATCH 14a+ · FLOATING SCREEN (feedback user 2026-11, menyusul 1fd5f9f)**: ScreenPip, window live screen MELAYANG draggable di atas SEMUA tab (render page-level; BUKAN PiP browser-native): nonton persona bekerja sambil mengetik di chat + Take control/Release tanpa pindah tab. Logika stream diangkat ke hook bersama `useScreenStream` (SSE frame+state, relay input, lease), dipakai ScreenLive (tab Browser) & ScreenPip supaya dua permukaan tak berbeda perilaku. Entry: tombol **Float** di bar kontrol tab Browser (mode Live) + tombol **Watch live** di kartu takeover chat; kontrol window: drag header, collapse, grow/shrink (340/520), expand → tab Browser, close; guard projectId (pindah project = tutup). Bukti: typecheck web hijau, e2e 15/15.
- **BATCH 14a · LIVE SCREEN, SELESAI (2026-11)**: SCR-0 probe (Edge headless + raw CDP global WebSocket Node 24, NOL dependensi baru; frame jpeg q55 1280px, klik + DOM eval OK) → SCR-1 manager (detect YUI_BROWSER_EXEC→Chrome→Edge; spawn headless=new + remote-debugging-port=0 ephemeral 127.0.0.1; parse stderr; CDP client flat-protocol; screencast jpeg dgn FPS via tahan-ack YUI_SCREEN_FPS_IDLE/ACTIVE; SSE frame+state khusus /api/projects/:id/screens/:persona/stream; input navigate/click/type/press/scroll; idle auto-close; profil persist <data>/.yuika/browser/<project>/<persona>, DI LUAR workspace + guard test Files) → SCR-2 lease fence (port rokazo screen-lease: take hanya fence lebih tinggi, release hanya owner; agent tools browser_open/snapshot/click/type/press/scroll+screen_status; user input REST auto-take; 409 + pesan EN bila bukan owner) → SCR-3 tab Browser mode Reader|Live (selector sesi per persona + chip pengendali + Take control/Release + overlay input scale-aware) → SCR-4 request_takeover (tool + event takeover.requested/resolved + kartu non-blocking di chat + deadline YUI_TAKEOVER_TIMEOUT_MS auto-expired + REST resolve grant→lease pindah ke persona). Toolsets: scholar+coder. stopScreen kini MENUNGGU proses exit (Windows user-data-dir lock, fix race restart). Bukti: screen.test.ts 10/10 (5 dgn browser asli, regression probe) · typecheck 6/6 · turbo 5/5 · e2e 15/15.
- **BATCH 12 · VAULT V0, SELESAI (2026-11)**: VLT-1 store AES-256-GCM per record (AAD id|name|kind|scope|project|persona; master key YUI*VAULT_KEY → vault.key 0600 auto-gen + warning backup; vault.db terpisah; purge run-only saat turn baru/dispose) · VLT-2 kartu protected (event vault.requested/resolved metadata-only; deadline auto-skip; input di-clear DOM-side; toggle Save to Vault, off = run-only) + tools vault_request/vault_list/vault_forget + REST metadata-only (GET /api/vault, POST fill/:id(+skip), DELETE /:name) · VLT-3 secret_http (origin-bound: redirect DITOLAK + HTTPS wajib kecuali loopback; bearer/x-api-key/custom header disuntik backend; 30 dtk deadline; 1MB/20k cap; response redact ganda) + command variables run_command (env record, nilai WAJIB vault:<name>, nilai polos DITOLAK supaya rahasia tak pernah lewat model; nama reserved LD*_/GIT\__/NPM*CONFIG*_/YUI\__/PATH/NODE_OPTIONS/...; sandbox -e & local env; stdout/stderr redact) · VLT-5 redaksi nilai aktif proses-wide (plain+base64+base64url+urlencode, refcount release) + audit vault.used metadata-only + toolset scholar/coder/analyst (+conductor dgn vault_forget) + e2e negatif "nilai tak muncul di event/hasil tool/meta/ciphertext". Bukti: vault.test.ts 17/17 · typecheck 6/6 · turbo 5/5 · e2e 15/15. Bug ditemukan selagi test: redactActive variants all-or-nothing saat urlencode identik → fixed (dedup per varian).
- **FIX riset (2026-11-07, project p_861f2edc)**: turn Scholar menggantung selamanya, dns.lookup tanpa timeout (race 5 dtk), domainThrottle livelock self-requeue (reservasi sekali), ddg selalu dipanggil +10 dtk/search (kini hanya bila hasil site-router < 3, race 5 dtk), watchdog tool withTimeout 25/45 dtk, budget query 10→30/jam, pesan error EN. Test: research.test.ts 24/24.
- **BATCH VLT-4 · FILL_LOGIN v0, SELESAI (2026-11, ROADMAP #2)**: tool request_login (scholar+coder), vault kind "login" (scope persona, value JSON {user,pass}); auto-use diam-diam bila record ada (redaksi aktif reuse VLT-5); kartu LoginFillCard 2 field uncontrolled + Save to Vault + Submit form (nilai → POST /api/login/:id/fill → resolveLogin → screenFillLogin CDP: password field pertama + user field terdekat, requestSubmit; TANPA lease check, padanan user mengetik sendiri); event login.requested/resolved metadata-only (contracts +VAULT kind login); deadline YUI_LOGIN_TIMEOUT_MS. Test screen.test 15/15 (fill+submit marker title via screenEvalJson, vault auto-use tanpa kartu, deadline expired; bug test ketemu: getScreenState.title tak refresh saat JS ubah document.title). Typecheck 6/6 · turbo 5/5 · e2e 15/15.
- **BATCH 14b · SHERLOCK QA (ROADMAP #3), SELESAI (2026-11)**: persona ke-9 yui-sherlock (D26: alias "Sherlock" dilepas Analyst → Analyst = "Nighty Yui") + SCR-6 tools qa_watch (watcher keep-alive, ScreenState.watchers, idle-close skip saat ada watcher) / qa_snapshot (read-only target, mask password + redactActive) / qa_check → event qa.check non-blocking → Logs activity feed tone by status. Conductor can_spawn += sherlock (max_concurrent 3 DIPERTAHANKAN, sempat tertimpa, ketemu test delegation). Roster 9 persona + test QA browser asli 4 skenario. Turbo 5/5 · typecheck 6/6 · e2e 15/15.
- **SCR-7 REMOTE WATCH (ROADMAP #4) + AMANDEMEN QA, SELESAI (2026-11)**: (a) remote watch via relay, kontrak aditif v1.1 (watch_screen/unwatch_screen, screen.state/screen.frame 1fps, host.state.screens), PortalHostService watch registry (viewer keep-alive, pump YUI_REMOTE_SCREEN_MS + dedupe + cap 200KB, cleanup saat remote pergi), panel Live screens di /dev/remote, bridge mockable screen-bridge.ts; test portal 11/11 (SpecRelay nyata + frame sintetis) + kontrak remote v1.1. (b) Amandemen user pasca-test Nighty: qa_watch+qa_snapshot diberikan JUGA ke Analyst (watch = observasi umum; qa_check verdict tetap Sherlock) + PERSONA.md panduan "live-watch dulu, bukan rekonstruksi riwayat". (c) Analyst di-rename user: Nightingale → **Nighty** (USER.md memori historis tidak diubah). Turbo 5/5 · typecheck 6/6 · e2e 15/15.
- **14c QA WATCH HARDENING (dari test user kedua)**, SELESAI (2026-11): Sherlock gagal menonton Hiro padahal browser aktif, dua akar: (1) id teknis Hiro = yui-coder tapi tool menerima string bebas (Sherlock menebak yui-hiro), (2) key dibangun dari projectId pemanggil sehingga sesi target di project lain tak ketemu. Fix: resolveScreenTarget (id unik → resolve lintas project dgn flag crossProject; full key diterima; ambigu → kandidat; id salah → error + activeScreens berisi semua sesi hidup utk self-correct; on=false ke sesi mati idempoten); PERSONA.md Sherlock: target = persona id bukan nama tampilan, wajib pakai activeScreens sebelum melapor gagal. Test: qa 7/7 (id salah → daftar, cross-project resolve, stop idempoten). Typecheck 6/6 · turbo 5/5 · e2e 15/15.
- **BATCH 15, DASHBOARD P2-PM-4/5 (ROADMAP #5), SELESAI (2026-11-08)**: satu endpoint server-computed `GET /api/projects/:id/dashboard` (kontrak ProjectDashboard aditif; builder murni `core/project/dashboard.ts`): (a) P2-PM-4 RACI ringan, grid 7 fase, owner dari roster phases[], metrik live per fase (done/total, % acceptance utk planning, gate 3-state dari run terakhir, verdict QA di testing); (b) P2-PM-5, burndown task + health (reopened dari event transisi, approval hold, qa fail, delegation error) + ringkasan iterasi (run #N stepsDone/Total + delta vs sebelumnya). UI `ProjectDashboardView` di atas tab Task (read-only, auto-null bila belum ada task/run). Test: core dashboard 5/5, REST contract, e2e FLOW-6 +assertion. Typecheck 6/6 · turbo 5/5 · e2e 15/15.
- **BATCH 13, WORKSHOP PERSISTEN (ROADMAP #6), SELESAI (2026-11-08)**: Docker host tersedia (user menjalankan Docker Desktop) → full lokal. (1) WKS-1 manager+host (Docker CLI retry-probe; Local fallback warning); volume /home/node uid-1000 persist lintas sleep/wake; uptime + idle watchdog. (2) WKS-2 egress `.yuika/workshop.json` (default npm+GitHub) via proxy host reuse atau `--network none`; audit workshop.command persona-first. (3) WKS-3 terminal → `docker exec -i` saat workshop hidup. (4) WKS-4 tool `run_in_workshop` (SAFE-heads bebas approval; output redacted) di coder+operator. (5) WKS-6 UI panel Workshop (Config tab). REST lengkap. Test 7/7 workshop (docker asli: lifecycle+persist+proxy env) · 3/3 tool · roster · REST · turbo 5/5 · typecheck 6/6 · e2e 15/15.
- **BATCH 13b, WORKSHOP SATU-DUNIA-FILES (fix test user #3)**: express install Hiro sebelumnya mendarat di sandbox disposable + terminal workshop tanpa cwd + npm EACCES diam (HOME RO). Fix: bind workspace → /home/node/project (nested volume utk cache), cwd default exec+terminal di sana, tool terminal agent attach workshop, env HOME=/tmp di sandbox, PERSONA.md Hiro urutan tool. Docker-asli test baru: bindmark terbaca di host, reset menjaga file bind.
- **BATCH 13c, MIGRASI LAYOUT + HEAL DRIFT + LOG PERSIST**: terminal workshop “exited” karena container pra-13b dipakai terus (tanpa bind, exec -w mati), kini label layout v2 + auto-migrate (volume utuh); start() heal drift store-vs-docker; command log JSONL persist (restart API aman); cleanup anti-leak test docker.
- **BATCH 13d, FIX TERMINAL DOCKER + APPROVAL CARD**: startSandboxSession tanpa `-i` → sh EOF exit-0 instan (akar semua “terminal exited/tidak balas output” sejak P2-STU-2; kini -i wajib + regresi docker asli). run_in_workshop absent → kartu approval di chat (auto-start bila disetujui), tanpa pindah tab.
- **BATCH 13e, CLEANUP + UX MENU**: hapus project → workshop (container+volume+row) ikut hancur (kontrak deleted.workshop aditif); dropdown header auto-close (luar-klik/Escape/pilih-item) via hook useMenuAutoClose.
- **BATCH 16, HOME & TEAM ASSEMBLY**: freespace dihapus (boot=HOME typing page, create=modal, sidebar tanpa Workspace-row); team assembly playground (roster-first: klik kartu=assign, drag/throw/tap fisika Orin Playground, stacking, spawn-once); sesi project enforce roster (workflow=auto-assign semua, delegasi=merge anak); tab Terminal gating Hiro/Neo; Config→Project edit nama/deskripsi.
- **D27, RENAME PERSONA + playground tenang**: Watson/Pierre/Rommel Yui (display-only, ID sama); playground hop intensity turun (jeda 1.8-4.2s, greet 7-15s).
- **D28, Home "… Ago"**: relative time di kartu project (live 30s) + touchProject (sesi/roster/task) + fix flex overflow trap Home (justify-center → my-auto).
- **D29, Files rich**: tree minimalis-pro (indent guides + ikon tipe file + sort + badge), CodeBlock Shiki (highlight + line numbers + copy) utk kode, Markdown variant doc (heading skala + blockquote accent) + fenced code ikut highlight; UI string English; dep shiki@4.
- **D30, Terminal harmoni**: permukaan terminal bg-inset #101010 (= Files) + border-line + padding lega (p-3/p-4), xterm theme gelap + kursor/seleksi aksen; TerminalFullTab & CommandsView pindah ke token design system; Shiki → github-dark-default.
- **D31, Terminal polish + container leak**: switcher kanan sebaris pill status; Commands list gaya Logs (inset + flat rows); deleteProject kini killSessionsUnder(root) → container yui-ses-\* ikut mati (kontrak deleted.terminalSessions, aditif).
- **D32, Terminal backspace**: echo lokal  →   (parser xterm tolak DEL mentah → 'Parsing error'; kini karakter juga benar terhapus di layar).
- **D33, Config Project + sheet slide**: ProjectEditCard = meta (ID+copy/kind/workspace/dates) + form + danger zone (ConfirmDialog, onDeleted wiring); sheet Log Task slide kanan↔kiri 240ms (bukan pop), Escape close; buang justify-center trap.
- **D34 — Config trio**: Project = compact card + pencil modal; Roster = playground TeamSetupView (assign klik, roles inline, MCP binding dihapus); MCP = per-host trusted (semua persona); Memory = redesign (inset p-4, Unsaved chip, mono textarea, char count).
- **D35 — Config polish**: hapus Roles list (roster = playground murni); card Project & Memory pakai bg-surface ala Workshop.
- **D36 — Config finale**: Browser/Workshop fill width; Skills total redesign (drafts + library cards, English copy, blind eval UX).
- **D37 — Studio missions + Account**: Missions & Training history minimalis-informatif; logout hidup hanya di Settings → Account (nav bawah kiri).
- **D38 — Settings rapi + Usage dashboard**: anotasi P0/P1 dibuang; Usage = Stat tiles (Today/Total/Burn-rate + KPI) + bar chart token per persona + tabel model & atribusi biaya.
- **D39 — MCP compact**: servers & catalog grid 3-per-baris; kartu vertikal; installed-first di katalog.
- **D40 — Dropdown seirama + input lega**: ui/dropdown.tsx (details+autoclose, close saat pilih); fix useMenuAutoClose stale-ref (klik-luar tak menutup); MCP grid 2/baris; CONTROL px-3 tanpa h-8.
- **D41 — Usage rapi**: Recent jadi tabel; semua nama persona di Usage = nama display (nameOf ← /api/personas).
- **D42 — Chip sm**: varian chip mini (px-1.5 py-0.5 text-[10px]) utk card/baris compact (MCP catalog, Skills, Logs, Workshop, Trace, Board fase/run).
- **D43 — Training history grid**: 3 kartu per baris; status Done/Failed = Chip sm tanpa ikon.
- **D44 — Home space playground**: latar Home = maskot zero-g melayang (drift + wrap + tumble), drag/throw & collision dipertahankan, lompat dihapus; bintang + nebula.
- **D45 — Home space tuning**: tanpa latar antariksa (biasa), area main-only (ResizeObserver fit rect root), kartu New project solid bg-surface, maskot balik 44px.
- **D46 — Login gate space playground**: AuthGate pakai HomeSpace fit="viewport" full-screen, roster statis (gate = 401), maskot di depan oval & di belakang kartu.
- **D47 — Desktop Tauri dev slice**: apps/desktop (Tauri 2) — window reuse UI web; onboarding welcome.html (vanilla, public/) host/remote; host = spawn npm dev API + health poll 3211 + navigasi; remote = URL host; kill-on-exit tree; icons; e2e dbg-space welcome fallback; plan D48/D49 di docs/PLAN-DESKTOP.md.
- **D48 — Desktop round 2**: welcome.html REDESIGN (oval konsentris + maskot float + kartu mode berikon + spinner status); "Switch desktop mode" di login gate & footer sidebar (deteksi window.__TAURI__, lib/desktop.ts); FIX CharacterStage rapat/tumpuk (breakpoint 1100→1000, card 300px mid, chevron offset adaptif, narrow h-auto + dock statis); static export web JALAN (EPERM hilang; Suspense /auth/callback; NEXT_EXPORT=1; out/ 14MB; beforeBuildCommand wired); e2e welcome plain+shell + sso + smoke + persona-studio hijau.
- **D50 — Mini launch deploy**: dua jalur — portal terpusat via Dokploy (repo yuika-portal: Dockerfile 2 target, docker-compose.dokploy.yml, DEPLOY-DOKPLOY.md) + studio self-host manual untuk user lain (docker-compose.prod.yml studio-only + Caddy TLS + DEPLOY.md; varian with-portal untuk satu-VPS privat). Hardening: YUI_AUTH_REQUIRED, CORS env, healthcheck me, FIX auth.db/vault.key bocor ke image. Gambar diuji: api smoke 401+clean, web/portal/relay build hijau.- **D51 — Update self-host**: /api/meta (versi + GitHub release check server-side, cache 1j) + Settings footer indikator update + scripts/update.sh (tag release dulu, --main opsional, health-wait, rollback) + .gitattributes LF + bump v0.8.0; auth test disesuaikan (authRequired ikut YUI_AUTH_REQUIRED).- **D51b — SSO tanpa registrasi**: portal (repo yuika-portal, e725d21) default redirect policy OPEN - self-host mana pun https /auth/callback langsung sign-in; strict opsional. Sisi studio: DEPLOY.md langkah whitelist dihapus.- **D52 — Studio di belakang Traefik Dokploy**: varian compose docker-compose.traefik.yml (portal user sudah live di yuika.notu.dev) - tanpa caddy/host-port, label Traefik di dokploy-network, /api/* prio 100 ke api; DEPLOY.md + update.sh (YUI_COMPOSE_FILE) sinkron.- **D52b — README deploy dua opsi**: README Deployment ditulis ulang - Option A (plain Docker) + Option B (Dokploy UI tanpa SSH, pakai docker-compose.traefik.yml), verifikasi, update per opsi (update.sh vs Redeploy), backup, tabel troubleshooting. DEPLOY.md + header compose sinkron.- **D53 — Anotasi publik**: tag slice/batch (D/CP/P/Batch/PLAN/TASKS.md) dihapus dari source; file ramai-user diterjemahkan penuh, sisanya strip token; backup di yuika-dev-notes (luar repo). URL portal fix yuika.notu.dev / yuika-relay.notu.dev masuk README/env/DEPLOY/compose; README tabel pilih compose file.
- **D54 — Repo split**: desktop shell pindah ke Yuika-Desktop (thin client, YUIKA_STUDIO_DIR); mobile scaffold Yuika-Mobile (Expo 58); /api/meta kini per-desain hanya rilis server.
- **D55 — CI desktop**: workflow build installer NSIS pin studio_ref; script export auto npm ci; dasar Mode-3 packaging (D49 lanjut dari sini).
- **D56 — UX remote desktop**: fix .dockerignore logo; focus-refresh daftar project/sesi/roster (dua klien satu host); auto-resume mode shell via setup.json + welcome ?reset=1; ikon NSIS/exe dari maskot.
- **D57 — Persona stage density**: seluruh elemen CharacterStage (maskot, orbit, card kaca, tipografi) dikecilkan agar aman di zoom 100% / viewport 1280×800.
- **D58 — Naming dua "remote"**: copy semua titik kebingungan (welcome shell, Remote console, Portal settings); antrian: pindahkan console dari /dev agar tersedia di build prod Docker.
- **D59 — Pairing final**: /dev/remote + seksi pairing manual dihapus; owner-lock 403 account beda; unlink live terverifikasi; multi-host slots + mobile menyusul.
- **D60 — MCP deployment**: mkdir {workspace}/reports saat boot; git ditambahkan ke image api.
- **D61 — Live browser deployment**: sidecar Chromium CDP (chromedp/headless-shell) + YUI_SCREEN_CDP_URL; context per key; recovery restart; test fake CDP.
- **D62 — Pairing fase B**: host service jalan otomatis via SSO (web device = host penuh, presence service dihapus), unlink unified + guard first-auth, MAX_WEB_DEVICES 5; fix flag sidecar chromium yang bertabrakan dengan socat entrypoint.
- **D63 — Deployment hardening**: paragraf narasi streaming, CDP hostname→IP (proteksi Host Chrome), workspace git-init utk MCP git, overlay MCP user persist di volume (token selamat redeploy), overlay modal digelapkan.
- **D64 — B6+B7**: Devices page portal auto-link only; OAuth client yuika-mobile + relay discovery (/api/relay-info, PORTAL_RELAY_URL); app mobile login → claim kind mobile → list_hosts live (crypto noble interop @yuika/crypto). B8 = remote control.
- **D65 — Desktop packaged engine (P2-DTL-3 core)**: repo Yuika-Desktop ad66228 — apps/api di-esbuild jadi engine (node.exe + better-sqlite3 ABI-dinamis 127/137) sbg resources Tauri; fix verbatim `\\?\` resource_dir; passthrough yuika.env; health timeout = ekor api.log. Terverifikasi lokal listen+runtime OK. Sisa D49: auto-update + first-run tanpa env file (lazy-config).
- **D66 — Rebrand logo + UX picker desktop + B8 mobile**: logo-white.png jadi sumber tunggal ikon semua produk (gen-logo-assets.cjs; favicon/ico/PWA portal, tauri icon set, app icon+adaptive+monochrome mobile, wordmark mobile → image). Picker desktop TIDAK PERNAH auto-skip lagi (welcome.html hanya highlight "Last used"; pick_remote mematikan engine host; setup.json user dibersihkan). B8 remote control mobile (Yuika-Mobile 2c9a534): seal/open noble verified 2 arah, RemoteSession e2e fake-relay 13/13, UI remote + transcript + approvals. CI desktop 42575676948 sukses.
- Est = perkiraan; ubah hanya via kesepakatan sinkron (aturan TASKS.md).
- **DOCS · ROADMAP-NEXT AMANDEMEN PLATFORM (2026-11, disetujui user)**: sisip #7 Desktop Tauri (P2-DTL-1+3, ~4d, pasca-Workshop, boleh swap maju bila test relay mendesak) + Mobile Expo naik jadi #12 (P2-MOB-1..5 + push, ~13d, dep portal live + SCR-7). Catatan: relay multi-platform bisa diuji HARI INI via halaman dev /dev/remote (kontrak sama dengan platform native nanti).
- **DOCS · ROADMAP-NEXT + REKONSILIASI (2026-11)**: dokumen baru `docs/ROADMAP-NEXT.md` = antrian prioritas tunggal sisa pekerjaan (#1 reconciliation … #12 pra-publik) + keputusan desain VLT-4 fill_login v0. Rekonsiliasi: P2-FLOW-2..7 TASKS dicoret sesuai realitas (engine/gate/event/board/steering teruji e2e; FLOW-1 [~] yaml deklaratif tidak diadopsi, chat-driven), P2-SCR-1..4 di PLAN-WORKSHOP ditandai ✅ Batch 14a.
- **D67 · First-run env wizard (Yuika-Desktop)**: lib.rs env_status (parse yuika.env, API key masked char-safe) + write_env (merge preserve komentar); welcome host flow: complete → startHost, else modal 4 field → write_env → boot. Menutup jalur error boot tanpa env.
- **D68 · Welcome redesign**: welcome.html rewrite per brief minimalis (kolom 840px, kartu flex dua mode CTA solid/outline, scrim dialogs, last-used subtle border, no auto-resume, plain fallback); screenshot Playwright 4 state; tweak note redundan menyusul.
- **D69 · Codemagic CI/CD integration**: MCP mcp-servers/codemagic (7 tool, x-auth-token; status via GET /builds karena GET /builds/:id tidak ada; workflowId = nama yaml) — dipasang via KATALOG saja (form CM_API_TOKEN), bukan base mcp.json; skill codemagic-builds (loop persona); docs/CODEMAGIC.md agent-executable (checklist project baru + failure playbook); Yuika-Mobile codemagic.yaml android-release + gradle retry loop GH; fix signing plugin var gradle (yuikaPropsFile) → CI mobile APK sukses. Fix mobile sign-in: kirim `client` (bukan client_id) sesuai contract portal — sumber kegagalan "Unknown client"; portal fixed (tanpa input URL), splash #1a1a1a (Yuika-Mobile 9eadb0a).
- **D70 · Host data reset (KONSEP)**: docs/PLAN-RESET-DATA.md — peta data diverifikasi (demo.db, vault.db+key, workspace/ incl. mcp.user.json, budget.json, profil CDP, yuika.env, setup.json), scope work vs factory, prosedur quiesce→close→delete→exit(87)→supervisor restart, API + UX Danger Zone, edge case (file terkunci, relay linked portal, single-flight), test plan, 3 open questions.
- **D70 · Host data reset (SELESAI)**: packages/core reset.ts — dua scope (work/factory), boot-time finisher executePendingWipe SEBELUM store dibuka (aman Windows file-handle; api.log & flag update selalu selamat; reset.log survivor). API POST /api/settings/reset (confirm RESET, 409 pending, 202 → deferred quiesce→marker→exit 87). UI Settings section Reset (radio scope + copy survivor + type-to-confirm + poll meta → reload). Desktop lib.rs: ApiProcess→PID + monitor thread respawn exit-87 (factory → hapus setup.json → welcome.html?reset=1). Test core + api kontrak hijau.
- **D71 · Update satu-klik dari studio**: POST /api/settings/update-run env-gated (YUI_UPDATE_SSH_TARGET; ssh BatchMode detached → nohup update.sh di host; flag update-in-progress). /api/meta + canRunUpdate/updateRunning (flag auto-clear saat versi terbaru). Settings footer tombol "Update now" + poll 4s + reload otomatis. Compose ×3 + .env.example + DEPLOY.md setup key.
- **FIX CI studio merah (4 test, pre-existing sejak sebelum D70)**: (1) workshop container `--user 1000:1000` → ROOT tanpa capability: bind workspace dimiliki uid host (root di deploy, 1001 di runner CI) → uid 1000 EACCES menulis file project; bug produksi nyata (exec workshop tak bisa tulis file project di VPS), bukan sekadar test. Threat model tetap: cap-drop ALL + no-new-privileges + network none, sama dengan sandbox run-command. (2) sandbox mountPath: path absolut Windows (drive letter) kini dikenali lintas-OS tanpa path.resolve (resolve di Linux merusaknya jadi relative). (3) session-trace test flaky: fake clock deterministik (event di ms sama di CI cepat membuat window join turn ambigu).
- **FIX CI studio merah babak 2 (akar sebenarnya)**: `--cap-drop ALL` ikut membuang CAP_DAC_OVERRIDE → root container tak bisa menulis dir 0700 milik uid runner (mkdtemp) — EACCES diam-diam lalu host ENOENT. Fix: cap-add DAC_OVERRIDE + FOWNER (workshop DAN sandbox run-command; FOWNER untuk npm/tar set mtime file non-milik), test dir chmod 0755 (fidelity workspace produksi). Verifikasi lokal pertama dengan Docker asli (9/9). Catatan forensik: nested bind volume+bind OK di Docker Desktop 29.9.2 (9p); teori uid pertama salah, akar = capability. **User-verified: D69 Codemagic MCP + D70 reset data dilaporkan lancar.**
- **D71 bootstrap otomatis**: update.sh sekarang meng-setup update runner sendiri saat update pertama (idempoten): generate update_key, append .pub ke authorized_keys, tulis YUI_UPDATE_SSH_* ke .env SEBELUM compose up (aktif di run yang sama). Compose 3 varian dapat extra_hosts host-gateway → TARGET=$(id -un)@host.docker.internal (nama stabil, tak tergantung subnet compose). DEPLOY.md: setup manual jadi fallback. Jawab pertanyaan user "env bisa diset saat deploy?": ya, via update.sh; kunci & authorized_keys tetap harus dari host (hanya bisa lewat SSH), studio/container tidak bisa.
- **Klarifikasi deployment**: studio staging user ternyata lewat Dokploy (compose traefik variant), bukan checkout manual /opt/Yuika — update.sh + tombol update SSH (D71) tidak berlaku untuk jalur itu; update = Redeploy Dokploy; reset (D70) tetap jalan. DEPLOY.md seksi Dokploy diperjelas (tidak ada /opt/Yuika di host untuk jalur ini). Ide backlog: update provider via API Dokploy supaya tombol tetap muncul.
- **FIX desktop crash-loop engine (env belum lengkap)**: tiga lubang — (1) var shell kosong (sisa dev) memblokir nilai yuika.env (is_err saja yang dicek; kini nilai kosong = unset); (2) pick_host spawn tanpa cek env — kini gerbang natif ENGINE_ENV_INCOMPLETE + welcome membuka wizard env otomatis (juga dari __hostError/log tail); (3) exit non-87 memakai ?reset=1 yang menghapus setup tersimpan (kini ?crashed=1 status saja) + respawn pasca-factory tanpa env langsung ke welcome wizard. Yuika-Desktop 90b1c01 + welcome studio 471539b. D49 lazy-config penuh tetap item papan.
- **FIX portal "Unknown client yuika-mobile"**: halaman consent /authorize menyimpan peta nama client sendiri (display-only) yang tertinggal dari B7 — hanya yuika-web; backend sudah menerima mobile. Tambah Yuika Mobile + custom scheme ditampilkan utuh (bukan host palsu "auth"). Yuika-Portal 19acfa6; aktif setelah Redeploy Dokploy (user sudah menjalankan & login mobile sukses).
- **FIX host offline setelah redeploy (socket zombie/half-open)**: restart relay di belakang proxy bisa memutus koneksi host tanpa close event → RelayClient stuck "authed" selamanya, mobile lihat "no hosts online" sampai relogin manual (dialami user). Watchdog keepalive di RelayClient (ping tiap 25 dtk, 3 interval hening → putus paksa + reconnect + register_host ulang; hanya socket Node); nodeSocket jadi adapter eksplisit (ping/pong/terminate) + guard identitas socket basi. Test regresi simulasi silent cut → re-auth otomatis; 15/15 relay-client + 86/86 api+contracts hijau.
- **D73 · Mockup redesign → implementasi RN mobile**: mockup disetujui user → port penuh ke React Native (yuika-mobile). Fondasi: safe-area-context + expo-font + Nunito 4 weight (Txt auto weight→file font; RN 0.88 Text = function component sehingga patch global tak memungkinkan), Icon.tsx 28 symbol Lucide digenerate dari sprite mockup (currentColor), ToastProvider floating menggantikan ErrorBox/Alert error (auto-hide 3.4s). Mascot rewrite Orin v8 persis studio (15 shape + gradient mixHex + breathe/blink). FabNav reusable (overlay + navcard stagger + FAB cluster action/menu grid↔X) untuk ProjectScreen 7 tab & Settings 4 menu; tabchips dihapus. RemoteProvider tabbar icon (folder/monitor/gear) + back chev-l + SafeArea (stack screen dapat bottom padding). App login/hosts redesign (icon host, error→toast). Detail: files typed icons, activity kind icons, terminal Live chip + Run→send icon, chat send paper-plane + "No Messages Yet", projects stat row + Last update + ProjectSkeleton, Settings landing menu→sub-screen back chevron + FAB nav 4 item. tsc bersih; menunggu build APK (Codemagic) + verifikasi user.
- **D74 · Sign-out symmetry (device self-unlink)**: studio/mobile sign-out kini melepas device di portal secara best-effort. Endpoint portal baru `POST /api/devices/unlink-self` — otorisasi signature Ed25519(deviceId|nonce) vs sign_pub tersimpan (identik auth relay §3, tanpa cookie akun), idempotent + event `unlinked` + rate limit claim (test 6). Studio: helper self-unlink dipanggil `/api/auth/logout` (web+host device → stop host service) & `/api/portal/unlink`; kunci lokal DIPERTAHANKAN agar login berikutnya re-claim deviceId stabil (test logout symmetry hijau, fix EPERM rmSync WAL di auth.test). Mobile: `unlinkSelf()` di signOut (timeout 6s). Portal down = perilaku lama (unlink manual), tidak memblokir sign-out.
- **D75 · Operator delegation + mobile post-redesign fixes**: delegate_task tak lagi eksklusif Conductor — yui-operator (Neo Yui) kini bisa mendelegasikan (toolsets + delegation.yaml cap 2 + PERSONA.md §7; can_spawn coder/analyst/scholar/sherlock/scribe; test persona-roster dikunci; planner tetap consult-only by design). Mobile: hosts row full-width (double padding), project card whole-card pressable (tombol "Open mission control" dihapus), Settings tanpa FAB nav (menu+back cukup), chat windowing 8 bubble + load-earlier +16 offset-preserving + skeleton bubbles + filter bubble kosong.
- **D76 · F1 mobile completion push**: tab Missions lintas project + live delegation.update (MOB-5); push pipeline FCM v1 end-to-end env-gated portal+host+mobile (MOB-3 parsial — menunggu Firebase project + uji device); replay approval pending ke remote baru join; MOB-4 & multi-host pick dicatat selesai. FEATURES F1: 60% → 85%.
- **D77 · P1-PER-5 blind test infra**: core blindtest (5 prompt, run paralel sesi fresh, anon mapping server-side, skor + gate 80%) + runtime/routes contracts + tab Blind test di Persona Studio (chip persona, polling, tebakan, reveal) + test 7/7. FEATURES F4: 65% → 75% (gerbang numerik menunggu penguji manusia + provider live).
- **D78 · Scribe docx v1**: doc_read baca .docx zero-dep (ZIP reader + document.xml → Markdown: heading, tabel pipe, entity, tab/br) + paging offset/nextOffset semua format + PERSONA.md scribe update + test 11/11; mobile codemagic materialize google-services.json. FEATURES F4: 75% → 83% (7.5/9; sisa dua gerbang live: blind test penguji ≥80% + misi riset nyata).
- **D79+D80 · Penpot connector + stack + tab Design**: RPC client zero-dep (Token auth, create/update-file+revn cache, share-link, viewerUrl) + 5 tools designer + deploy/penpot (compose 2.18.5 lite + override X-Frame-Options) + skill penpot-designer-basics + misi dungeon penpot-design + tab Design iframe live (runtime penpotFiles + GET /api/penpot/files + EmptyState guide); test 7/7. FEATURES F3: 15% → 50% (4/7: DSN-1 riset, DSN-2 connector, DSN-3 tab, DSN-5 seed arena; sisanya verifikasi instance live + pipeline develop golden path).

## Batch D81 — P3-CANVAS embedded design canvas

- model+store+7 tools design_* (core), canvas editor 2D murni di tab Design
  (select/move/resize/create/props/zoom/undo/multi-page/autosave), route CRUD
  design, rewiring Picasso Yui (persona/skill/misi), hapus total jalur Penpot
  (client RPC, tools, route, stack deploy, skill lama).
- Test 5/5 suites hijau; typecheck 6/6.

## Batch D82 — P2-DSN-4 wiring (Hiro reads canvas design)

- design_get_file summary enriched (fill/radius/stroke/text styles, grouped per frame);
  coder toolset read-only design pair; skill design-to-code-handoff v0.2 dual-persona;
  persona docs updated (canvas = single source of truth, mockup HTML on request only).
- Tests 6/6; typecheck 6/6.

## Batch D83 — P3-PROTO prototype mode

- interaction model + validasi + auto-cleanup; design_update_shape wiring;
  DesignPrototype player (Try it) dengan live sync 2.5s, navigasi on-click,
  back history, switcher; panel props wiring dropdown; skill updated.
- Tests 7/7; typecheck 6/6.

## Batch D84 — prototype polish (screens + lightbox + zoom)

- isScreen flag (root frames default screen), player strict screens + page filter,
  lightbox scaling fix (wrapper+origin top-left), canvas zoom anchored ke kursor
  + Fit beneran + shift-wheel pan + reset 100%.
- Core 431 passed; typecheck 6/6.

## Batch D85 — tab dedicated per persona

- Design=Picasso, Task=Rommel+Maestro, Team=delegator (Maestro/Rommel/Neo),
  Terminal=Neo/Hiro; gate berbasis persona aktif sesi, reset otomatis ke chat.

## Batch D86 — F3 tuntas (run nyata + golden path)

- Picasso draw loop live (design_* tools via LLM nyata), user edit PUT guard
  revn dua arah, Hiro generate + regenerate dengan diff minimal 3+/3-,
  golden path otomatis hijau 2x. F3 = 100%.

## Batch D87 — fix bubble user riwayat + windowing chat

- Event user.message (emit + persist + steer), merge legacy via endpoint
  messages baru, windowing 8/+16 + skeleton + offset stabil di ChatView.

## Batch D88 — upload dokumen sebagai context chat

- POST /api/sessions/:id/uploads (scope proyek/global, path relatif workspace),
  runtime writeSessionUpload, composer paperclip + chips + blok lampiran di
  teks pesan, doc_read utk semua persona.

## Batch D89 — endpoint upload tunggal + relay session.upload

- POST /api/uploads (scope session/project/workspace), runtime writeUpload,
  amandemen v1.3 CONTRACTS-REMOTE (act session.upload fragmen base64,
  assembler host, ev progress/uploaded), docs mirror portal.
- Mobile yuika-mobile: uploadSessionFile (fragmen 240k) + UI paperclip
  SessionChat (picker expo-file-system, chips, [files attached via chat]).
- Test e2e relay: portal.test.ts +2 (fragmen + reject). api 72, typecheck 6/6.

## Batch D90 — layers panel Tab Design

- DesignLayers.tsx: tree Pages → Screen → komponen (badge Monitor,
  z-order Figma-style), rename inline double-click, eye toggle, filter
  nama + breadcrumb, crosshair zoom-ke-shape, select sinkron canvas.
- Dropdown Pages dihapus dari panel kanan. FEATURES.md F3 catatan polish.

## Batch D91 — design per-project + UX tab Design

- DesignFile.projectId + filter per project (legacy tampil di semua),
  deleteDesignPage + tool design_delete_page, PUT claim-guard.
- UI: select+New+Try it pindah ke ujung kanan toolbar (sebelah Saved),
  props panel label-di-atas font 13px tanpa overflow, layers font besar
  + cursor pointer + tombol hapus halaman.

## Batch D92 — canvas interactions proper

- Wheel non-passive (ctrl+wheel zoom kanvas), 8 resize handles,
  auto-parent drop/create, group/ungroup, copy/paste/duplicate,
  DnD reparent layers, FileMenu custom + modal nama desain,
  chip Saved floating, upload image + serving GET, background image
  frame (canvas + prototype). Model: type group/image, Fill.image.

## Batch D93 + D94 — design-to-chat attach & delete-project cleanup

- D93: klik kanan shape → attach ke chat (chip + snapshot JSON + bubble
  render ringkas); threading page.tsx → ProjectTabs → DesignTab → Canvas.

- D94: delete project kini membersihkan design files per-project,
  browser_visits, workflow_runs, orphan delegation_jobs &
  context_checkpoints (SQLite + PG paritas); kontrak +report field; test

  extend; verifikasi live 0 sampah.


## Batch D95 + D96 + D97 — delete design file, canvas guides & rules persona

- D95: DELETE /api/design/files/:id + tool design_delete_file + trash di
  file menu + ConfirmDialog (menutup backlog D94).
- D96: ruler atas/kiri + smart guides snap saat drag + Dropdown custom di
  props panel + layers panel foldable (persist).
- D97: core prompt rules anti-emoji & anti em-dash (semua persona); skill
  typography-basics + design-language-basics di-bundle ke Picasso.


## Batch D98 — pretrain persona & pembagian Figma

- 12 skill baru dari bahan docs/skills-design; 9 bundled ke Picasso,
  3 ke Hiro (+1 shared ui-polish-craft).
- docs/skills-figma/README.md: kontrak dua arah Figma (authoring vs
  to-code) + tabel pembagian + mapping bahan asli.
- Test designer-wiring.test.ts D98 (bundling penuh + garis figma).


## Batch D99 — pretrain docs/skills ke semua persona

- 22 skill baru terbagi ke 7 persona (planner 8, conductor 2, scribe 4,
  analyst 3, scholar 3, coder 1, sherlock 1).
- docs/skills/README.md: tabel mapping + catatan adaptasi.
- Test pretrain-roster.test.ts.


## Batch D100 — budget lega + padding Picasso

- Default YUI_MAX_ITER 16 -> 32; .env user 48.
- ui-polish-craft: padding/density rules; Picasso wajib buka skill itu
  sebelum kerja layout.


## Batch D101 — panduan prompt Picasso

- docs/PICASSO-PROMPT.md (template copy-paste + pola revisi).


## Batch D102-D103 — font bank + icon bank Design tab

- FONT_BANK Google Fonts (kategori+weights+vibe), substitusi brand font,
  loading CDN runtime, dropdown props, export ./design/client.
- 221 ikon Phosphor via generator; shape type icon; render canvas +
  prototype; validasi nama; katalog di skill design-canvas-basics.
- Test: design-fonts-icons + design-tools-fonticon (core 449 -> 456).


## Batch D104 — persona skill card + library modal kategori

- Card skill page Persona: hanya skill terpasang + tombol tambah.
- Modal library: Equipped chips di awal, grup per kategori, drafts bawah.
- Core: Skill.category + payload bindings; backfill 48 SKILL.md.
- Test: skills-category (core 452 passed).


## Batch D105 — modal library tanpa seksi Equipped

+ Hapus seksi Equipped dari SkillLibraryModal; hanya grup kategori + drafts.


## Batch D106 — MCP cloudflared quick tunnel

+ Wrapper cf_quick_start/status/stop (quick tunnel anonim, URL berubah per start).
+ Katalog MCP entry + test stdio; smoke nyata 200 dari edge.


## Batch D107 — Picasso ritme rolling

+ PERSONA.md yui-designer: ritme rolling default (satu layar tuntas, lapor satu baris, lanjut otomatis).
+ PICASSO-PROMPT.md: pilihan ritme ROLLING vs CHECKPOINT + revisi mid-run.


## Batch D108 — Poe copy editor canvas

+ Scribe toolsets: design_list/get_file/update_shape (partial patch only).
+ Scribe skills + ux-microcopy; PERSONA.md: aturan edit copy tanpa sentuh layout.


## Batch D109/D110 — Export design + grouping komponen

+ lib designExport (PNG 2x per halaman, ZIP store zero-dep) + tombol toolbar.

+ Skill/persona: grouping komponen wajib; contoh login ditulis ulang dengan
  Card/Button sebagai frame beranak.


## Batch D111 — design_get_file staged reads

+ Params pageId/yMin/yMax/shapeId + frame index utk file besar (READ_LIMIT 18k).
+ Skill handoff: baca bertahap utk desain panjang.


## Batch D112 — F1 persona rename
+ Override nama tampilan persona per-install (workspace/persona-names.json), id internal tetap.
+ API renames + modal Rename di Character Studio.


## Batch D113 — GHCR publish
+ Workflow docker.yml (api+web ke ghcr.io/zamizzudin/yuika-*), compose pull-only, panduan docs/TRY-YUIKA.md.


## Batch D114 — Workshop orphan sweep
+ listArtifacts/removeVolume di host docker; sweepOrphans saat boot membersihkan container/volume/row yatim milik project terhapus.


## Batch F2 - Persona Forge (custom persona clone-template)
+ workspace/personas/custom-*/ dengan struktur file sama seperti built-in; tools + delegation terkunci dari basis; user membentuk nama, deskripsi, prompt, skill, maskot.
+ API forge-kit + CRUD custom; UI wizard ForgePersonaModal di Character Studio (Hammer = forge/reforge, Trash = delete custom saja).


## Batch D115-F2v2-D116 — Persona closure + Backup host
+ Blind test dihapus total (core, route, UI, kontrak).
+ Persona Forge v2: persona baru mandiri + pilih native functions (8 kategori, tanpa delegation) + share import/export antar-install.
+ Backup host: bundle JSON + restore script .mjs self-contained (Settings > Backup); portal menyimpan file per akun (repo yuika-portal).


## Batch D117-D118 — Desktop lazy-config + auto-update
- API boot tanpa provider (stub adapter + guard runTurn/sessions + banner Settings); bug persist var-name provider ditambal (YUI_OPENAI_*).
- Updater Tauri aktif (plugin updater/process, endpoint latest.json GitHub releases, CI signing + stable artifacts); welcome 'Install & restart'.


## Batch D119 — dokumentasi fitur lengkap
- README feature reference 17 area + portal docs page 9 seksi baru + Host backups; semua fitur terpetakan (no hidden features).


## Batch D120 — backup host-only
- Portal backups feature dibongkar total (routes/page/nav/table/test); studio backup copy + README host-only; docs page seksi backups dihapus.

## Batch D121 — publish prep wave 1 (F5 20% -> 60%)
- Smoke staging: e2e/staging.spec.ts + playwright.staging.config.ts (SSO portal
  login+consent nyata; owner-lock 403 akun lain terdokumentasi; skip tanpa
  STAGING_EMAIL/PASSWORD); testIgnore staging di config lokal.
- Sandbox no-escape: sandbox-escape.test.ts (gated YUI_SANDBOX_IT: path escape,
  host surface socket/su, network, fork bomb pids-limit) + docs/SANDBOX-CHECKLIST.md
  (matrix vektor -> kontrol -> bukti unit/nyata).
- Runbook alpha: docs/RUNBOOK-ALPHA.md (health sweep, metering, prosedur update/
  reset/smoke/load, known issues, cara lapor, definisi alpha hijau).
- Metering: scripts/usage-report.mjs (rollup per model + price book + --expect
  akurasi vs tagihan <2% PASS/FAIL; teruji db sintetis 0.99% PASS).
- Load: scripts/load-test.mjs (N sesi paralel, SSE time-to-first-event p50/p95/
  p99; terukur 100/100 OK p95 0.83s wall 32.6s, stack lokal tsx + mock provider).
- PUB-1: scripts/gen-notices.mjs + THIRD-PARTY-NOTICES.md (268 paket prod,
  @yuika/* dikecualikan, special notices sharp/libvips LGPL + caniuse-lite CC-BY).
- PUB-3: docs/PUB-AUDIT.md - scan secret 343 commit (5 match semuanya fixture
  test), Orin Playground.md/html dihapus, keputusan tersisa (URL notu.dev).
- PUB-4: CONTRIBUTING.md (DCO tanpa CLA, trademark Yuika/Orin, konvensi
  docs-driven + UI English + no emoji).
- npm audit dev-deps TERTUTUP: vitest 2.1.9 -> 5.1.0 semua workspace, total
  0 vulnerabilities (prod & dev); fake runtime api.test.ts +providerConfigured;
  semua suite hijau (core 474+skip, api 73, contracts 36, crypto 45, relay 15).

## Batch D122 — fix ajv 2020-12 (iterasi putus) + download artefact
- FIX registry: error berulang "no schema with key or ref …draft/2020-12"
  memutus iterasi agent (tool MCP schema zod v4). Persiapan schema sebelum
  compile: buang $schema + konversi exclusiveMinimum/Maximum boolean ->
  numeric (satu instance ajv, semua varian draft aman). Regresi test 3 kasus
  (2020-12 eksplisit, draft-07 boolean, hybrid tanpa $schema).
- FITUR download artefact: GET /api/projects/:id/artifact (zip seluruh
  project via writer DEFLATE zero-dep baru packages/core/src/project/zip.ts;
  ?path=... = file tunggal mentah, anti-traversal, cap 100 MB) + tombol
  Download (zip) & per-file di FileTab. Verifikasi live: unzip utuh,
  content-disposition benar. Test: artifact-zip 3 + api contract 1.

## Batch D123 — load history chat sesi panjang (windowed hydration + keyset)
- MASALAH: buka sesi lama menarik SELURUH event dari awal (?since=0&snapshot=1)
  - payload multi-MB, parse + render ribuan bubble sekaligus (host). Remote
  (mobile) hanya dapat 50 pesan terakhir: getMessages() memuat seluruh tabel
  lalu slice di JS, dan riwayat > 50 pesan TAK PERNAH bisa dimuat.
- SOLUSI pihak-1 (host web): hydration hanya HALAMAN EKOR (?limit) + tombol
  "Load earlier messages" (cursor before) yang menyusun ulang transcript.
- SOLUSI pihak-2 (remote/mobile): snapshot ekor ber-seq + action load_older
  (beforeSeq) untuk prepend halaman lebih tua.
- CORE: ISessionStore.getMessagesWindow(sessionId,{beforeSeq,limit}) +
  getEventsWindow(sessionId,{beforeId,limit}) -> {.., hasMore}; keyset
  (seq/id < cursor), ambil limit+1 DESC -> hasMore, balik urut NAIK; gabung
  events + events_archive (retensi tetap terlihat). Paritas SQLite + PG
  (pg-session async, terdaftar di pg-bridge METHODS). clampWindowLimit
  (default 100, maks 1000). Runtime mengekspos keduanya.
- API: GET /api/sessions/:id/events?before=&limit= -> {events,hasMore};
  GET /api/sessions/:id/messages?beforeSeq=&limit= -> {messages,hasMore}
  (filter user/assistant); tanpa param = perilaku lama (since/semua).
- WEB: page.tsx hydrate ekor (HYDRATE_LIMIT 100) via eventsRef + oldestEventId
  + hasEarlier; loadEarlierMessages() prepend halaman lama lalu rehydrate
  (setItems([]) + replay sinkron = satu render). ChatView: window lokal
  (WINDOW_FIRST 8 / STEP 16) kini memanggil onLoadEarlier saat window lokal
  habis & server masih punya riwayat; metrik scroll disimpan sebelum prepend
  & dipulihkan sesudah (anti lompat); reset window saat ganti sesi.
- KONTRAK remote: action load_older{sessionId,beforeSeq,limit?}; entri
  session.snapshot dapat seq opsional + hasOlder + older (balasan load_older
  tak menimpa transcript di bus). Portal sendSnapshot pakai getMessagesWindow
  (tak lagi memuat seluruh tabel); load_older -> snapshot{rid, older, hasOlder}.
- MOBILE (repo yuika-mobile): RelaySession.loadOlder(); SessionChat prepend
  halaman lama + pertahankan posisi baca, scroll atas saat window lokal habis
  -> tarik dari host; hint "older" di header.
- Test: history-window (store, 5), remote contract (3), api route window (2),
  portal load_older (1). Suite hijau: core 485+skip, api 77, contracts 38,
  crypto 45, relay 15; typecheck 6/6; web build hijau.

## Batch D124 — fix regresi D123: bubble user hilang + "blitz" load earlier
- REGRESI (dilaporkan user pasca-D123):
  1. Tiap klik "Load earlier" hanya memuat SEGELINTIR pesan.
  2. Setelah 3x klik, scroll hanya "blitz" (kedip) tanpa memuat lagi.
  3. Bubble chat USER tidak ditampilkan sama sekali.
- AKAR MASALAH:
  1. Hydration D123 memaginasi per-EVENT, padahal makeEmitter mempersist
     SETIAP message.delta per-chunk -> satu halaman 100 event = 1-2 pesan nyata.
  2. ChatView punya window lokal (visibleCount 8/16) yang MENYEMBUNYIKAN item
     yang baru di-prepend -> scroll terpaku di atas -> onScroll memicu
     loadEarlier berulang; diperparah rehydrate() setItems([]) transien +
     efek restore scroll dengan key `items` mengonsumsi metrik saat kosong.
  3. Bubble user hanya di-merge saat open() awal (heuristik sawUserEvent);
     rehydrate() berikutnya membangun items dari event saja -> bubble user hilang.
- SOLUSI (web hydration jadi BERBASIS PESAN, sejajar desain mobile/relay):
  - page.tsx: hydrateFromStore(sid) = Promise.all GET /messages?limit=50
    (bubble user+assistant, sumber bersih) + GET /events?limit=80 (seed kursor
    SSE + kartu aksi). Bubble dirender dari messages; kartu (approval/delegasi/
    screen/login/vault/...) di-replay dari event, bubble konten dilewati.
    Trailing delta setelah message.done terakhir ikut direplay (turn yang
    masih berjalan saat sesi dibuka). Kursor SSE = id event ekor.
  - loadEarlierMessages(): GET /messages?beforeSeq=&limit=50 -> prepend (TANPA
    reset state, tak ada render kosong transien). Guard in-flight ref sinkron
    (loadingEarlierRef) cegah fetch ganda dari scroll cepat.
  - API messages route: kembalikan firstSeq (batas ATAS halaman MENTAH sebelum
    filter user/assistant) -> kursor prepend tak macet bila halaman penuh tool row.
  - ChatView: buang window lokal (visibleCount/WINDOW_FIRST/STEP); render SEMUA
    bubble yang dimuat (server sudah batasi 50/halaman). Efek restore scroll
    jadi useLayoutEffect keyed `items` (dipulihkan sebelum paint, hanya bila
    metrik prepend terisi). Tombol "Load earlier messages" tanpa hitungan lokal.
- Test: api messages window +firstSeq (api 77 hijau). typecheck 6/6. web build hijau.

## Batch D125 — Files tree besar + kartu artefak di chat

User (dua permintaan): (1) panel tree di tab Files terpotong saat file
banyak; (2) kartu artefak ala ChatGPT/Claude untuk file dokumen/report yang
dibuat persona, dengan tombol download file spesifik.

+ AKAR (1): buildFileTree memotong SENYAP di MAX_ENTRIES=600/MAX_DEPTH=6
  (mid-list, tanpa flag); layout FileTab memakai h-[85dvh] tetap sehingga
  drawer + pane membentuk nested double-scroll.
+ FIX (1) core: MAX_ENTRIES 600->2000, MAX_DEPTH 6->10, refactor walkTree +
  buildFileTreeEx {tree, truncated, entries}; buildFileTree tetap kompat
  (portal + contracts remote tak tersentuh). runtime listProjectFilesEx.
  API GET /api/projects/:id/files kini {tree, truncated, entries}. FileTab:
  layout fill drawer (flex-1 + min-h-0, tanpa tinggi tetap) sehingga kedua
  pane scroll internal penuh; notice truncation EKSPLISIT di atas daftar
  ("List capped at the first 2000 entries. Use Download for the complete
  archive.").
+ FIX (2): ChatItem kind "artifact" (path/bytes/rev). page.tsx melacak
  tool.call write_file per callId (tool.result tak membawa nama tool), lalu
  tool.result sukses + path tergolong dokumen (md/markdown/mdx/txt ATAU
  prefix docs/|reports/) → kartu di chat; dedupe per path (tulis ulang =
  update bytes + v2, v3). Map di-reset saat ganti/buka sesi. ChatView
  merender kartu (nama + path + ukuran + revisi + tombol Download via
  endpoint artifact D122, blob + a.click). Replay hydration otomatis dari
  window event ekor (tool.call/tool.result) → kartu tampil juga setelah
  reload.
+ TEST: core project-files +3 (truncation eksplisit 2501 file, tree kecil
  truncated=false, depth 9 termuat) = 488 hijau; api +1 (route files shape)
  = 78 hijau; e2e baru artifact-card.spec.ts (kartu muncul + download file
  tunggal via waitForEvent download) + files-tree.spec.ts (2100 file: scroll
  internal penuh + notice). typecheck 6/6. web build hijau. Full suite e2e
  16/18; 2 gagal = workflow.spec pre-existing (spec era D53 memanggil route
  upload pra-D89 yang sudah dihapus).
+ INFRA e2e: reducedMotion "reduce" di playwright.config (animasi
  motion-safe:float-yui + screencast trace membuat actionability check
  Playwright flaky: click kartu persona kadang hang sampai timeout);
  workbench.spec dikeraskan (getByLabel exact + upload pakai endpoint
  tunggal D89); DB e2e yang terpolusi project debug dibersihkan.

## D126 — file tree walker BFS + cap per-direktori (fix starvation)

Bug user di staging (project `p_4ce99609`, upload repo Laravel di `code/`):
respons `/api/projects/:id/files` menampilkan SATU root (`code`) dengan
`truncated: true, entries: 2005` — sibling root bawaan workspace
(`design/`, `docs/`, `reports/`) TIDAK PERNAH tampil karena walker lama
depth-first menghabiskan seluruh budget global 2000 entri di dalam subtree
`code/` sebelum sempat menyentuh sibling root → semuanya di bawahnya tidak
accessible.

Fix (`packages/core/src/project/files.ts`):
+ Walker baru BFS (`walkBfs`): antrian direktori diproses LEVEL DEMI LEVEL
  → level atas (root + shallow) selalu lengkap; potongan global kini jatuh
  di level terdalam, bukan menyembunyikan folder.
+ Cap PER-DIREKTORI `MAX_CHILDREN=500` (dirs dulu, AZ — folder tidak
  terpotong duluan) + flag `node.truncated` pada folder yang dipotong.
+ Global `MAX_ENTRIES=5000` (dari 2000) hanya sebagai safety; `MAX_DEPTH`
  10 → 12.
+ `FileNode.truncated?` (optional) ditambahkan ke contracts project.ts
  (zod object non-strict → mobile/portal parse tetap aman, additive).
+ UI (FileTab.tsx TreeRow): folder terpotong menampilkan baris indikator
  `role="note"` "Showing the first N entries..." di dalam daftarnya;
  notice global di atas daftar diperbarui ("Some large folders are
  capped...").

Test:
+ core project-files: folder raksasa 600 file → cap 500 + `node.truncated`;
  starvation repro 3×700 file (melewati cap global lama 2000) → SEMUA root
  sibling tampil & accessible, per-subdir capped 500; urutan dirs-dulu AZ;
  kedalaman 10 penuh. 488 → 490 passed.
+ e2e files-tree.spec diperbarui: 2100 file → rowCount 400-600 (cap
  per-dir), notice global + indikator per-folder, scroll internal sampai
  baris terakhir terlihat.
+ Full: core 490, api 78, typecheck 6/6, web build hijau, e2e 16/18
  (2 gagal = workflow.spec pre-existing, bukan regresi D126).

## D127 — design canvas auto-fit + alpha label (fix konten tak tampil) & kartu artefak persist

Dua laporan user:

1. Tab Design: banyak konten (khususnya label) tidak tampil, padahal di
   mode prototype / "Try it" lengkap. Diagnosis eksperimen (seed design +
   sampling pixel canvas vs DOM prototype): DUA akar masalah.
   - `fitView()` TIDAK PERNAH dipanggil otomatis — hanya tombol toolbar;
     view awal statis (zoom 0.5, ox/oy 60/40) → layar lebar (mis. 2400px)
     terpotong off-canvas → konten "hilang", sementara prototype selalu
     auto-fit → terlihat "lengkap". Fix: useEffect auto-fit saat
     file/halaman dimuat / halaman diganti (guard key fileId:pageId agar
     poll revn 12 dtk tidak re-fit dan mengganggu pan/zoom user).
   - `drawShape` text: `globalAlpha = (opacity ?? 1) * (fills[0]?.opacity ??
     1)` — persona yang mengirim `fillOpacity: 0` (natural untuk teks karena
     warna teks = `color`) → alpha 0 → label TIDAK TERGAMBAR di canvas;
     prototype hanya memakai `shape.opacity` → tampil normal. Fix: cabang
     text set `globalAlpha = shape.opacity ?? 1` (paritas prototype).
   - e2e baru `design-canvas.spec.ts`: seed 8 varian label (control,
     fillOpacity 0, Google font, align center, rotation, dalam group, dalam
     frame bersarang, opacity 0.6) → sampling pixel canvas (bbox frame
     exact-run + kluster pixel terang) assert 8/8 label tergambar + layar
     fit >= 80% lebar + paritas DOM "Try it". (Pelajaran metodologi: deteksi
     warna tolerance menangkap dot-grid antialiasing; wajib run-based/
     exact match.)

2. Kartu artefak chat (D125) TIDAK persist: reload / ganti tab browser →
   history chat termuat ulang tapi kartu hilang. Akar: kartu dibangun dari
   replay event EKOR (tail 80) saja; tool result write_file yang lebih tua
   dari jendela ekor tidak pernah direplay. Padahal messages table sudah
   menyimpan row `role: "tool"` dengan konten JSON hasil write_file
   ({path, bytes}) — sumber persist yang lengkap.
   - API `GET /api/sessions/:id/messages` (windowed & full) kini mengembalikan
     `tools: [{seq, path, bytes}]` — baris tool yang bentuknya hasil
     penulisan file (filter bentuk, tanpa migrasi kolom; sesi lama pun
     tertangkap). Additive — zod remote non-strict mengabaikannya.
   - Web `messagesToBubbles(msgs, tools)`: baris artefak disisipkan pada
     posisi seq ASLINYA (urutan timeline sama dengan live), dedupe per path
     (rev naik saat file ditulis ulang). load-earlier juga melewati `tools`
     → halaman lampau ikut membawa kartu.
   - applyEvent tool.result: pembuatan kartu kini hanya event LIVE (bukan
     replay) supaya rev tidak terbump ganda dengan kartu hasil hydration.

Test: api +1 (tools route, fake tool row JSON write_file) = 79; e2e
artifact-card.spec +tahap reload → buka ulang project → kartu tetap ada +
download jalan; e2e design-canvas.spec (baru). Full: typecheck 6/6, core
494, api 79, web build hijau, e2e 18/19 (1 gagal = workflow FLOW-5
pre-existing; FLOW-6 flaky-pre-existing lulus kali ini; smoke §2 sekali
flake toast-overlay force-click, lulus saat rerun).

## D128 — nama frame on-canvas hanya saat terpilih (fix label nama menumpuk)

Laporan user: setiap komponen (frame) menampilkan NAMA komponennya di canvas
(mis. "Input Username") - pada komponen bersarang nama-nama itu menumpuk
dengan komponen lain dan membingungkan: tulisan itu komponen teks sungguhan
atau sekadar label nama? Sebelumnya drawShape menggambar shape.name untuk
SEMUA frame (abu #71717a, 11*zoom px, di atas border).

Fix gaya Figma: nama frame hanya digambar saat frame TERPILIH, dengan warna
aksen seleksi #38bdf8 (menempel secara visual dengan outline seleksi = jelas
UI chrome, bukan konten). Kanvas jadi bersih dari tumpukan nama; identifikasi
nama tetap tersedia via layers tree + panel properties + saat terpilih.

Test: e2e design-canvas.spec +tahap D128 - tanpa seleksi, pixel exact abu
#71717a = 0 (label nama hilang); klik area kosong frame bersarang → biru
seleksi muncul + label nama terdeteksi di band atas border (deteksi
"kebiruan" karena label 11*zoom px ter-antialias, exact match tidak)
tembus). typecheck 6/6, web build hijau.

## D129 — teks di-center vertikal di kotaknya (canvas + export + prototype)

Laporan user: komponen text di canvas selalu menempel ke ATAS kotaknya -
dipakai sebagai label button (tinggi disamakan button) teks tidak pernah di
tengah secara vertikal (leading).

Akar: drawShape memakai textBaseline="top" dan menggambar baris pertama di
y + 0 — tidak ada offset vertikal sama sekali; prototype juga div biasa
(top-aligned). Export PNG/ZIP (designExport) salinan kode yang sama.

Fix di TIGA renderer sekaligus (paritas penuh):
- DesignCanvas: voff = max(0, (h - nBaris*lh)/2); baris pertama di y+voff.
- designExport (PNG/ZIP 2x): formula sama.
- DesignPrototype: div teks jadi flex column + justifyContent center.
Teks lebih tinggi dari kotak tetap mulai dari atas (paritas clip). Kotak
regang tetap terlihat sama seperti dulu hanya jika tinggi ≈ lineHeight*n.

Test: e2e design-canvas.spec +shape t8 (kotak h80 vs teks 1 baris) - pixel
terang band atas kotak = 0, band tengah > 30 (kode lama menggambar di band
atas → gagal). Full: typecheck 6/6, web build hijau, e2e 17/19 (2 workflow
FLOW-5/6 pre-existing).
## D130 — kartu "Yui noted" ala kartu artefak + slash-suggestion skill di composer chat

Dua permintaan user untuk tab Chat (pra-implementasi enhancement desain
berbasis studi Lakar).

1) Kartu "Yui noted" (event memory.noted, hasil learn nudge) tadinya
chip kecil dashed terpusat max-w-[560px]. Struktur diubah mengikuti
kartu artefak D125: grid kolom pesan penuh (msg-in + rounded-card
bg-inset), judul "Yui noted", baris ikon pensil + scope mono (project
memory / about you) + isi note (wrap). Chip dashed tetap untuk event
sistem lain (context compressed, skill proposal).

2) Composer chat: ketik "/" di awal teks → popup suggestion skill yang
dimiliki persona (GET /api/skills/bindings: effective persona ∩ status
ready). Tiap baris: slug "/<name>" (mono accent) + nama manusiawi (title
case) + deskripsi singkat. Filter prefix saat mengetik; navigasi
ArrowUp/Down, pilih Enter/Tab/klik (token jadi "/<slug> "), Escape
menutup sampai token baru. "/" tanpa match = karakter biasa, dikirim
apa adanya.

Sisi core: parseSkillInvocation (skills/loader) mendeteksi "/<nama>" di
awal teks (case-insensitive, token [a-z0-9_-]); runtime runTurnInternal
meneruskan {name, body} ke loop; loop menyisipkan body SKILL.md sebagai
pesan user berlabel TEPAT sebelum pesan user terakhir (pola steering,
kompatibel semua provider) - hanya untuk turn itu, tidak ter-persist ke
store/riwayat. Skill tak dikenal → teks diteruskan apa adanya. Placeholder
composer kini menyebut "(type / to invoke a skill)".

Test: core loop.test +2 (posisi injeksi sebelum pesan user + tidak
persist; tanpa skill = konteks bersih 2 pesan), skills-manager.test +2
(parser: match, case-insensitive, passthrough path/mid-string/kosong),
e2e chat-slash.spec (popup 14 skill Picasso, filter design-canvas → 1,
Enter memilih, bubble user "/design-canvas-basics buat tombol primary",
turn mock selesai, "/zzz" tanpa popup). Kartu noted diverifikasi probe
e2e sementara (YUI_LEARN=1 + script JSON aux learn): lebar kartu noted ==
kartu artefak (919.5px), lalu probe dihapus dan config dikembalikan.
Full e2e 19/20 (FLOW-5 pre-existing; FLOW-6 lulus di run ini). typecheck
6/6, web build hijau, core 494.
## D131 — layout row suggestion skill + test paritas label button full-height

## D132 — teks canvas center vertikal: paritas DOM penuh (half-leading + clip)

## D133 — Lakar P1+P2: check engine desain subset + design tokens

## D134 — Lakar P3: konten desain — rule slop + skill content/review

## D135 — Lakar P4: design_analyze — analisis read-only desain

## D136 — Lakar P5: eval harness lint + command demo design:demo

Batch penutup adopsi Lakar (D133 P1+P2, D134 P3, D135 P4, ini P5).

1) Eval harness (packages/core/src/design/eval.ts, deterministik):
golden task set + runner. Struktur task: shapes (spec + parent by
name), expect [{rule, shape}] = recall, reject [{rule, shape?}] =
precision. Runner: createDesignFile per task (eval-<id>), addDesignShape
berurutan (parent diselesaikan by name; NAMA ikut diteruskan - bug
pertama harness: nama tidak diteruskan → semua layer dapat nama default
→ task clean bocor default-name; ketahuan lewat debug run), lintPage,
matching = rule + (shapeName atau shapeIds memuat id shape), skor per
task = nol miss + nol false positive. 6 task: contrast (abu mid 4.02 <
4.5 terdeteksi; putah & teks besar 24px lolos), typography (fs11
error; 17 off-scale nearest 16; 16 bersih), slop (en "unlock your
potential" + id "klik di sini" terdeteksi; "start free trial" dan
layer Input lolos), overlap (74% overlap terdeteksi; rect terpisah
bersih), hygiene (whitespace/emoji/nama default/overflow 4/4), clean
(regresi: layar bersih, reject 10 rule, nol temuan). LLM-judge/runner
Lakar tidak diadopsi - deterministik, ekspektasi golden = juri.

2) Test design-eval.test.ts (3): score 100 + detail kegagalan per task
(toEqual objek misses/falsePositives kosong), task clean punya reject
>= 10 rule dan pass, nama file eval unik antar task.

3) Command demo (scripts/design-demo.mts, npm run design:demo, tsx
dari devDep api ter-hoist): skenario nyata lewat registry.dispatch
dengan ctx seperti sesi persona: (a) frame bersih → respons TANPA
field lint; (b) teks fs11 #777777 → lint [error] font-min + [warn]
contrast muncul otomatis di respons add_shape; (c) "Unlock your team's
potential" → [warn] slop; (d) rect overlap → [warn] overlap 74%; (e)
design_lint counts 1 error/4 warn + daftar; (f) SATU pass
design_update_shape × 3 → semua bersih; design_lint counts 0/0/0; (g)
3 kartu identik → design_analyze: summary {screens 1, shapes 11,
textLayers 5, mostUsedColor #FFFFFF, likelyAccent #2DD4BF}, colors x
uses, typography grup, cluster komponen x3; (h) eval harness 6/6 PASS
score 100. Workspace sementara dihapus di akhir.

Verifikasi: core 518/518 PASS (515 → 518), typecheck 6/6 OK, web build
hijau, npm run design:demo exit 0.

Adaptasi modul analyze Lakar (packages/daemon/src/analyze.ts, MIT) ke
Yuika. Lakar punya 3 route (colors/typography/clusters + sisi token
bound/literal); Yuika satu tool design_analyze(fileId, pageId?,
minCluster?) tanpa sisi token (model Yuika literal semua), plus
tambahan Yuika: inventaris layar + kandidat warna aksen.

1) analyze.ts (pure, read-only): colors = frekuensi #RRGGBB dari
fills[0] (non-image, non-text), stroke.color, text color; uppercase,
sorted count desc lalu value; uses {shapeId, shapeName, prop} cap 8 +
truncated; hidden/opacity <= 0.05 tidak dihitung. typography = grup
(family ?? "(system)", size, weight ?? 400, lineHeight ?? 1.4), count
+ shapeIds cap 8, offScale + suggestedSize (nearest dari
TYPE_SCALE_SIZES tokens), teks kosong di-skip. clusters = kandidat
komponen: signature shape = type + prop primitif terurut + fills[0]
(diserialisasi; deviasi sadar dari Lakar yang hanya memakai keberadaan
key fills) + signature anak rekursif; diabaikan: id/name/x/y/width/
height/children/text/parentId/interaction; hanya frame ber-anak
non-root visible; grup >= minCluster (default 3) sorted count desc,
cap 6, example = entri pertama. pages = inventaris layar: root frame
dengan isScreen !== false (paritas filter DesignPrototype).

2) summary: pages, screens, shapes, textLayers, mostUsedColor (warna
teratas), likelyAccent = warna dengan HSL s >= 0.25, 0.15 < l < 0.9,
skor tertinggi s * log2(count+1) (tie: skor).

3) Tool design_analyze di design-tools.ts (validasi pageId → isError
kalau tidak ada). Deskripsi: gunakan untuk MEMBACA dulu desain yang
sudah ada (buatan user/sesi sebelumnya) sebelum menambah/mengubah,
menjawab "analisa desain saya", atau menyelaraskan gaya layar baru.

4) Skill design-canvas-basics: langkah alur baru no. 7 (design_analyze
sebelum menyentuh file existing; samakan warna/font/ukuran yang sudah
dipakai) + poin disiplin kualitas pertama: field lint di respons
add/update shape, design_lint untuk re-check, design_analyze untuk
ringkasan gaya.

Test: design-analyze.test.ts 6 test (colors freq + hidden + stroke/text
prop; summary mostUsed/accent; typography grup + offScale 17 → 16 +
teks kosong; cluster 4 kartu identik isi beda = 1 + minCluster 5 = 0;
inventaris layar loose shape bukan layar + filter pageId; integrasi
registry + pageId salah isError). Core 515/515 PASS (494 → 509 → 515),
typecheck 6/6 OK, web build hijau.

 Lanjutan adopsi Lakar (D133 = P1+P2). P3 = sisi konten: deteksi frasa
"slop copy" di engine lint + dua skill baru untuk persona Designer.

1) Rule "slop" (warn) di lint.ts, data di tokens.ts: FORBIDDEN_PHRASES
en (learn more, click here, unlock, seamless, next-level, game changer,
empower your) + id (solusi terbaik, revolusioner, tingkatkan
produktivitas, pelajari lebih lanjut, klik di sini, lorem ipsum, judul
fitur) - daftar Lakar content-rules disalin substansial (MIT, atribusi
di THIRD-PARTY-NOTICES.md). Matching ala Lakar: kata utuh (lookaround
\p{L}\p{N}_), case-insensitive, spasi frasa = 1+ whitespace, hyphen =
ASCII/U+2010/U+2011. Eksemsi: nama layer Input/Placeholder (isian
contoh). Temuan: '"X": slop copy "unlock" (en) - rewrite with a
concrete claim' - otomatis di respons design_add_shape /
design_update_shape (field lint) + design_lint. Deskripsi tool
di-update menyebut slop copy.

2) Skill design-content (packages/skills/design-content/SKILL.md,
bundled yui-designer): konten ditulis SEBELUM layout; tiap kalimat
menyebut objek/angka/hasil produk ini (kalimat yang cocok untuk produk
lain = generik, tulis ulang); satu klaim konkret per kartu/headline;
angka demo non-bulat dan konsisten lintas elemen (total = jumlah baris,
badge/tab = butir tampil, persen = bagian / total, tanggal cocok
hari, nilai sama ditulis sama); format Rp 79.000 / 48,2 jt / 12,4%;
nama demo beragam (Sinta Maharani, Ketut Arsana; Medan, Makassar);
label tombol verba+objek; pola slop yang butuh judgment ("not X but
Y", kata kebajikan, fragmen punchy, statistik bulat bombastis);
daftar frasa terlarang sinkron dengan lint + eksemsi placeholder.

3) Skill design-review (design-review/SKILL.md, bundled): review
adalah langkah terpisah - alur: design_lint → jawab enam pertanyaan
dari geometri/teks aktual via design_get_file (utuh: potong/luber/
tumpuk + nama 2x lebih panjang; rapi: tepi sejajar, grup, proporsi;
terbaca: < 12px, kontras, fill ramai; angka: konsisten; blur: satu
fokus + struktur bercerita; tukar: terlihat seperti template?) → satu
pass perbaikan design_update_shape (bukan rebuild) → laporan singkat
(fixed / sisa + alasan / satu perubahan swap test). Checklist slop
visual: gradien ungu/mesh tanpa alasan brand, tiga kartu kempan
berikon bulat, headline tanpa klaim hasil, statistik bulat bombastis,
kotak abu pengganti konten, glow/blur/kaca di mana-mana, label
01/02/03 bukan urutan, overline tiap seksi, semua kartu sama tinggi.

Tidak diadopsi dari P3: arketipe Jernih/Malam/Padat - sudah terwakili
skill design-style-library Yuika (67 packs + pemetaan jenis produk →
pack). Test: +2 di design-lint.test.ts (slop en+id, word-boundary,
eksemsi placeholder; integrasi respons add_shape); skills-manager +
skill-bindings tetap hijau. Core 509/509 PASS, typecheck 6/6, web
build hijau.

Adopsi selektif dua rekomendasi pertama dari analisis repo Lakar
(D:/projects/lakar, MIT). Yang TIDAK diadopsi (sesuai keputusan lama):
model flex/DOM Lakar, MCP eksternal, sidecar daemon.

1) P2 tokens (packages/core/src/design/tokens.ts): grid spacing (2/4/6
sampai 128), skala tipe 12/14/16/18/20/24/28/32/40/48/64 (+lineHeight
multiplier referensi), MIN_TEXT_SIZE 12, MAX_FONT_FAMILIES 2, CONTRAST
4.5/3 + LARGE_TEXT (24px, atau 18.66px bold 700), CHAR_WIDTH_FACTOR
0.6 (estimasi lebar tanpa render), OVERLAP_AREA_RATIO 0.25,
MAX_FINDINGS 8, pola nama layer default. Angka disalin substansial dari
Lakar schema (design-tokens.ts + contrast-rules.ts) → atribusi
ditambahkan ke THIRD-PARTY-NOTICES.md.

2) P1 lint (packages/core/src/design/lint.ts): lintPage(page) pure,
tanpa IO, tanpa pengukuran render. Rule: contrast (rumus rasio WCAG 2
Lakar; latar efektif = rantai fill leluhur di-composit urutan lukis
luar-ke-dalam TANPA berhenti di fill opak, plus fallback satu sibling
di belakang teks yang memuat penuh kotaknya untuk pola label di atas
rect; fill image → tak tentu → skip), font-min (error), type-scale
(info, nearest token), fonts > 2 (warn, page-level), default-name
(info, regex Lakar), text-overflow (warn, estimasi: wrap per kata
CHAR_WIDTH_FACTOR, lebar baris terpanjang vs width, jumlah baris x lh
vs height), overlap (warn, shape solid se-parent, koordinat absolut,
> 25% luas shape lebih kecil, temuan diatribusi ke kedua shape), grid
ganjil (info, non-text), whitespace (info), emoji (warn,
\p{Extended_Pictographic}).

3) Integrasi: design_add_shape / design_update_shape menjalankan
lintPage setelah mutasi lalu menyertakan temuan relevan (shapeIds
match + page-level, maks 8) sebagai field "lint" di respons tool
(string "[level] rule: message"). Tool baru design_lint(fileId,
pageId?) mengembalikan counts {error,warn,info} + findings untuk re-
check setelah edit user / layar selesai. Deskripsi tool di-update agar
persona tahu lint otomatis ada di respons.

Test: design-lint.test.ts (13): rasio kontras angka, kontras
normal/large/backdrop-ancestor/sibling-fallback, font-min +
type-scale, fonts 3 vs 2, default-name + whitespace + emoji,
text-overflow lebar + tinggi, overlap + atribusi dua shape, grid,
integrasi respons add/update + tool design_lint. Core 507/507 PASS,
typecheck 6/6 OK, web build hijau.

Brief user: teks layer Text menempel atas bounding box (Wordmark W140 H28
"lumina", atas ±3px bawah ±19px); harus center vertikal tanpa menggeser
Y/H layer, tanpa offset hardcoded, center di semua font dan ukuran,
tetap center saat H diubah, tanpa lompatan saat edit.

1) Akar masalah (2 divergensi canvas vs prototype DOM): (a) textBaseline
"top" (D129) meng-anchor em box, bukan baseline DOM. DOM (flex center +
line-height) menempatkan baseline tiap baris di top + half-leading +
ascent, dengan half-leading = (lh - (asc+desc))/2 (distribusi leading
CSS), jadi ink canvas selalu ~half-leading lebih tinggi daripada "Try
it". (b) voff = Math.max(0,...) menempel-atas saat block teks lebih
tinggi dari kotak dan tanpa clip meluber ke bawah; DOM flex-center tetap
center dan ter-clip simetris (overflow hidden).

2) Fix DesignCanvas + designExport (formula identik): baseline_i = y +
blockTop + i*lh + half + asc; blockTop = (h - n*lh)/2 TANPA clamp
(semantik flex-center, teks lebih tinggi dari kotak tetap center);
ctx.clip ke rect kotak shape sebelum fillText (paritas overflow hidden).
Metrik via measureText("Mg").fontBoundingBoxAscent/Descent (fallback
fs*0.8/0.2 untuk browser tanpa API). textBaseline "alphabetic".
Word-wrap, align, dan alpha teks D127 tidak berubah.

3) Koreksi diagnosis D131: kesimpulan "staging masih build D127" TIDAK
VALID. Chunk 7595-* bukan kode design (komponen design ada di page chunk
yang terbukti berisi kode D129+), jadi laporan user adalah bug nyata dari
divergensi half-leading + clamp di atas. Kasus D131 (delta 2.5px) lolos
toleransi 4px, kasus Wordmark user terlihat jelas.

Test: design-canvas.spec +D132 (Wordmark fs16/14/10, H60, para 2 baris,
overflow fs40 h28): delta ink terhadap center box <= 1px semua varian,
overflow ter-clip dalam box; run penuh 3/3 PASS (D127 + D131 + D132).
typecheck 6/6 OK, web build hijau.

Feedback user pasca-D130.

1) Row suggestion skill: dulu slug mono di kolom kiri, nama+deskripsi
menumpuk di kanan. Diubah: baris atas = nama skill (title case, primary)
sejajar dengan pill kecil berisi slug "/<name>" (mono accent, border
bg-inset rounded-md2); baris bawah = deskripsi singkat (truncate).
Keyboard nav, filter, dan pemanggilan tidak berubah.

2) "Teks belum center vertikal di canvas": dibuat reproduksi persis
kasus user - frame button 294x48 fill #2c2c34 berisi label text dengan
kotak disamakan PENUH dengan button (x0 y0 294x48, fontSize 16, align
center). Diukur di build lokal terbaru: pita teks canvas center-nya
delta 2.5px dari center button; "Try it" (Range DOM) delta 0.8px -
keduanya center, fix D129 bekerja. Kesimpulan: staging masih build D127
(chunk 7595-e3c233e3e503fe68.js sejak D127, redeploy belum dilakukan) -
user melihat build lama (D127: teks menempel atas + label nama komponen
selalu tampil; D128+D129 adalah fix-nya). Test e2e paritas permanen
ditambahkan ke design-canvas.spec: label full-height harus center di
canvas (pixel run #2c2c34 + band teks) DAN di prototype (Range rect),
delta < 4px, jadi regresi user-scenario ini terkunci.

Test: design-canvas.spec +D131 (canvas delta 2.5, proto 0.8, PASS),
chat-slash.spec PASS dengan layout baru (screenshot manual verifikasi).
typecheck web OK, web build hijau. Cleanup probe dbg-vc2/dbg-row.

## Batch D137 — fix radius canvas zoom-out + clip children frame (paritas Try it)

Laporan user: mengubah border radius lewat toolbar tidak mengubah visual canvas saat zoom-out jauh (kotak), normal saat zoom-in; prototype (Try it) selalu benar.

Investigasi: e2e reproduksi + probe runtime (console.log drawShape, monkey-patch roundRect, dump piksel sudut, grid RGB). Akar dua masalah berbeda:

1. Clamp campur unit: `Math.min(shape.radius ?? 0, w/2, h/2) * view.zoom` di DesignCanvas dengan `w = shape.width * zoom` (unit screen) — clamp membandingkan radius (world) vs sisi screen, hasil dikali zoom LAGI. Saat zoom-out: r ~ zoom^2 -> subpixel -> kotak; zoom-in: clamp tak terpicu -> normal. Export aman (w = shape.width world).
2. Paritas clipping: prototype frame = `overflow:hidden` + `borderRadius` (children ter-clip ke bentuk rounded); canvas & export menggambar children TANPA clip. Ubah radius frame dengan child full-bleed: sudut child tetap kotak di canvas, rounded di Try it.

Fix (DesignCanvas.tsx + designExport.ts):
- Radius: `Math.min(shape.radius ?? 0, shape.width/2, shape.height/2) * view.zoom` (clamp world, kali zoom sekali) — 3 situs di canvas; export sudah world, tidak berubah.
- Children frame: `ctx.save(); ctx.beginPath(); ctx.roundRect(...radius...); ctx.clip(); <draw children>; ctx.restore()` — hanya type frame (paritas prototype: hanya frame yang overflow:hidden).

e2e baru `e2e/design-radius.spec.ts` (3 test): (1) radius rect terlihat di canvas; (2) radius bertahan saat canvas di-zoom-out via Ctrl+wheel — anchor zoom di tengah shape supaya shape tetap on-canvas, ukur 4 sudut bbox warna (kotak 3x3, mayoritas bukan warna = terpotong); (3) radius frame dengan child full-bleed terlihat (paritas Try it).

Verifikasi: e2e design-radius 3/3, design-canvas + dbg-design regresi 3/3, typecheck 6/6, web build hijau. Catatan metode: pengukuran piksel harus menunggu render settle (350ms/wheel + 900ms) — ukur terlalu cepat menangkap frame transisi.

## Batch D138 - Konsistensi iterasi desain in-session

Masalah user: iterasi lanjut di session yang sama menghasilkan gaya berbeda (warna/radius/tipografi baru), user harus minta disamakan manual.

Diagnosis: konvensi desain tersimpan di file JSON tapi hanya terlihat kalau model proaktif memanggil design_analyze; saat menambah shape model bebas mencipta nilai baru. Radius juga tidak dianalisis sama sekali.

Solusi - deterministik dulu, prompt kedua:

1. analyze.ts: conventionsFrom (palet/radii/textSizes/textFamilies/weights yang dipakai >= 2x), styleDigestFrom (ringkasan satu baris), styleDeviations (hint deviasi satu shape vs sisa halaman, shape dikecualikan supaya cocok untuk add dan update; toleransi nearHex total channel <= 36 supaya shade serupa tidak dianggap warna baru; gate >= 8 shape lain). radiusStats: frekuensi radius rect/frame/image.
2. design-tools.ts: design_add_shape + design_update_shape menyertakan consistency: string[] (English, max 3) di respons kalau ada deviasi; deskripsi tool menyebut iterasi harus daur ulang nilai. design_analyze kini return radii + summary.styleDigest.
3. skill design-canvas-basics: seksi 'Konsistensi iterasi (WAJIB)' - ikuti consistency hint di giliran yang sama, part baru pakai nilai yang sudah dipakai, part serupa ikut dimensi part serupa; disiplin kualitas ditambah baris konsistensi. PERSONA.md yui-designer: poin 1 diperluas.

Verifikasi: unit design-analyze 9/9 (radii+styleDigest; deviasi fill/radius/fontSize/family; konsisten tanpa hint; halaman < 8 bebas; update_shape dapat hint), suite core 521 passed / 19 skipped, typecheck 6/6, web build hijau.

## Batch D139 - Interaksi kanvas ala Figma (marquee + space-pan)

Request user: multi-select komponen via cursor hold-drag; pan kanvas dengan Space dulu baru drag.

Diagnosis behavior lama: drag di area kosong = PAN (tidak ada marquee sama sekali); klik shape selalu reset seleksi ke single (multi-drag via layers panel rusak juga); tidak ada space-pan.

Implementasi DesignCanvas.tsx:

1. Space/middle-click = pan sementara: keydown/keyup/blur window listener + guard input (spasi saat mengetik nama layer/Radius aman); kursor grab saat space, grabbing saat pan aktif.
2. Drag area kosong = marquee: state marquee (world) + overlay DOM dashed biru; finalisasi up: kandidat = anak frame konteks start (klik background layar) atau roots (start di kanvas kosong); AABB intersect; frame = unit (anak tidak dibuka); shift additive; gate hidden/locked.
3. Klik-vs-drag di background frame (paritas Figma): down di frame berisi anak yang belum terpilih = frame-pending; gerak > 6px = konversi marquee konteks frame itu; tanpa gerak = klik pilih frame. Frame terpilih tetap draggable.
4. Klik objek dalam seleksi (atau child yang ancestornya terpilih) mempertahankan seleksi - drag menggerakkan SEMUA terpilih (memperbaiki multi-drag layers panel juga).

e2e design-marquee.spec.ts (2 test, file seed 3 kartu dalam layar): marquee pilih 2 komponen + multi-move (verifikasi via state file JSON autosave: delta card1 == card2, card3 tak tersentuh - lebih deterministik daripada piksel karena bbox warna terdistorsi overlap z-order; catatan: drag jauh memicu auto-parent D92 menest kartu ke kartu lain bila pusatnya masuk bounds - behavior lama yang benar) + klik tak me-reset seleksi; Space+drag pan + cursor-grab + drag kosong tanpa space tidak mem-pan.

Regresi: design-canvas + dbg-design + design-radius 6/6; typecheck 6/6; web build hijau.

## Batch D140 - Export ZIP terstruktur (full canvas + screens + komponen)

Request user: export zip buat full canvas dan per frame/screen; per komponen juga.

Struktur ZIP baru (sebelumnya flat PNG per halaman):

  <nama-file>.zip
  NN-<halaman>/full.png                      full canvas halaman (bg halaman)
  NN-<halaman>/screens/NN-<nama>.png         tiap root (layar), crop bbox subtree, transparan di luar
  NN-<halaman>/components/NN-<layar>--<nama>.png  tiap frame non-root (DFS, termasuk nested), prefix nama layar pemilik

Detail:

1. designExport.ts: boxOfRoots(page, roots) generic (pageBox = boxOfRoots(roots)); renderShapeCanvas = renderer subtree crop bbox dengan alpha transparan (aset siap pakai); canvasPng encode helper; dedup nama unik; hidden shape dilewati; exportFileZip return { name, pages, screens, components }.
2. DesignCanvas.tsx: toast hitung item (pages, screens, components); title button di-update (EN).
3. e2e/design-export.spec.ts: seed 1 layar + 3 kartu komponen; verifikasi download via event; ZIP store di-parse manual (EOCD/central/local) di Node; assert struktur nama, magic PNG, dimensi IHDR (2x scale); regression tombol PNG halaman.

Verifikasi: design-export 1/1; regresi design-canvas + dbg-design + design-radius + design-marquee 8/8; typecheck 6/6; web build hijau.

## Batch D141 - Prototype player Figma-like (scroll, overlay, toggle, hover, transisi)

Request user: prototype lebih rich ala Figma - scroll container, popup sheet sebagai action, hover, action umum, animasi reveal.

Model (packages/core/src/design/model.ts):
- ProtoInteraction union FLAT (backward-compat): {event: click|hover, action: navigate|open|toggle|back|url, target/href, style?: sheet|modal|popover, transition?: instant|dissolve|slide-left|slide-right|slide-up|slide-down|zoom|reveal}.
- DesignFrameShape.scroll: "vertical".
- store.ts: validasi per action (navigate = root frame/page; open/toggle = shape halaman sama; url harus http), transisi invalid di-drop, scroll hanya frame, cleanup wiring flat saat shape/halaman dihapus.

Player (apps/web/src/components/DesignPrototype.tsx):
- ShapeNode: run(i) handler click + onMouseEnter hover; off map (toggle: hidden design-time = state awal).
- Scroll container: overflowY auto + data-proto=scroll.
- Overlay stack di atas layar: frame target di posisi desain (abs-chain relatif layar; hidden design-time tetap dirender overlay), backdrop klik = close, anim proto-sheet-in/modal/pop + proto-out; back/Esc menutup overlay dulu.
- Navigasi: kelas anim di wrapper luar scale (slide/zoom/reveal keyframes globals.css); hover-open auto-close keluar stage.

UI editor (DesignCanvas.tsx): panel Prototype interaction (dropdown event+action, target relevan per action, style, transition, URL) + checkbox Scrollable (prototype) per frame.

Tool design_update_shape: zod union interaction + scroll + deskripsi pola (open = frame hidden di posisi final; toggle = dropdown hidden).

Skill design-canvas-basics: seksi Prototyping di-rewrite dengan pola-pola.

Verifikasi: unit proto-interaction 5/5; e2e design-proto-rich 1/1 (scroll wheel, sheet open/backdrop-close, toggle 2x, hover popover auto-close, navigate slide-left + kelas anim); regresi design suite 9/9; core vitest 526 passed | 19 skipped; typecheck 6/6; web build hijau.

## Batch D142 - Emulator mobile dijahit ke Studio (tapflow, selective adoption)

Request user: lengkapi mobile dev env dengan emulator; pakai tapflow (clone lokal) tapi TIDAK dashboard-nya - hanya konsep emulator yang dijahit; relay tetap boleh container/proses terpisah.

Arsitektur (selektif):
- Tapflow relay + agent (adb/scrcpy/simulator) = infra terpisah self-hosted, ws://localhost:4000. Tidak digabung ke image Yuika.
- packages/core/src/emulator/envelope.ts: subset protokol tapflow - envelope biner stream (magic TFFE v1, flags H264/keyframe/audio, u64 timestamps), splitNalUnits Annex-B, codec string avc1.PPCCLL, AVCDecoderConfigurationRecord, access unit AVCC, tipe pesan WS (agents:list/session:start/device:boot/shutdown/input:*/watch:start + inbound subset). Export path @yuika/core/emulator.
- apps/web/src/components/emulatorDecoder.ts: EmulatorDecoder - H.264 (WebCodecs, configure lazy saat IDR pertama, rebuild saat SPS berganti) + JPEG (createImageBitmap) ke kanvas 2D; audio di-skip.
- apps/web/src/components/EmulatorTab.tsx: tab Emulator - hook WS (reconnect 2 dtk, binaryType arraybuffer, gate keyframe mid-GOP), daftar device per agent (Use/Watch/Shutdown), lifecycle join-boot-ready-terminated, input pointer -> touch (koordinat ternormalisasi), key control, tombol Home/Back, field Type text (input:type), watch read-only (chip), fps meter, URL relay override via localStorage.
- Tab placement: WorkspaceTab emulator di TaskDrawer; gate persona operator/coder di page.tsx (tab list + fallback chat).
- MCP katalog: entri tapflow (npx -y @tapflowio/mcp-server; env TAPFLOW_RELAY_URL/TAPFLOW_TOKEN opsional; kategori mobile; risk tinggi) + pengetahuan persona yui-operator + test install mcp-install.test.ts.
- Yang TIDAK diambil dari tapflow: dashboard UI, auth/team, runs/app-center, capture/comment, audio/clipboard/posture/pinch, decoder WASM fallback.

Verifikasi: unit emulator-envelope 4/4; core vitest 531 passed; mcp-install 5/5; e2e emulator 1/1 (mock relay in-process port 3410: daftar device, boot+ready, stream JPEG envelope TFFE terdecode ke kanvas 1x1, input touch/button terkirim, watch read-only); turbo typecheck 6/6; web build hijau.

## Batch D143 - Emulator Android embedded (bongkar MCP tapflow)

Request user: Watson (QA) harus bisa menguji aplikasi mobile juga; konsep MCP ditolak, ingin embedded seperti CDP/canvas (dulu Penpot diremake native). Clone tapflow = referensi saja. Android dulu, iOS ditunda. Hiro ikut.

Perubahan arsitektur dari D142:
- DIHAPUS: entri katalog MCP tapflow + test install; EmulatorTab (tab + relay URL localhost:4000); docs/TAPFLOW.md.
- core/src/emulator/: adb.ts (wrapper adb + launcher AVD headless + cmdOf utk fake .mjs di test), scrcpy.ts (port protokol scrcpy-server 3.3 dari tapflow: 2 socket berurutan, meta 76B + packet 12B, CONFIG merge IDR, kontrol biner 32/14/1B, retry connect, frameQueue), manager.ts (boot/shutdown lifecycle, stream H.264 + fallback JPEG polling dengan jpegSize byte-scan, fan-out + keyframe-aware dropper, input normalized→px + fallback adb input tap, holder, uiautomator parse), envelope.ts (tambah buildEnvelope + tipe pesan WS Yuika Emu* menggantikan pesan relay tapflow).
- bin/scrcpy-server.jar vendored (Apache-2.0) + README atribusi.
- tools/emulator-tools.ts: 12 tools emulator_* (registry core), toolsets yui-sherlock + yui-operator + yui-coder.
- apps/api: routes/emulator.ts (REST + WS /api/emulator/stream; upgrade manual auth bearer/auth_token + open-mode; dep ws + @types/ws), register di app.ts + runtime.
- apps/web: EmulatorPip.tsx (floating window ala ScreenPip; ukuran FIXED rasio layar device, tidak bisa di-resize; picker device + AVD boot di dalam window; Watch read-only utk sesi persona; Home/Back/Type text; fps+codec indikator), tombol launcher slot kiri baris tab (gate Neo/Hiro/Watson). WorkspaceTab emulator + render tab dibongkar.
- Personas: operator item 5 ditulis ulang (tools native, bukan MCP) + perbaikan penomoran ganda (6/7/8); Watson + Hiro seksi QA mobile / smoke test baru.
- docs/EMULATOR.md (arsitektur, prasyarat SDK, env, batasan v1).

Verifikasi: core vitest 18+13+5 emulator tests + 526 lainnya; turbo typecheck; web build; e2e emulator 1/1 (fake adb via env di playwright.config webServer).

## Batch D144 - Emulator add-on (setup satu-klik + bubble chat ala CDP)

Request: setup otomatis ala tapflow; card Emulator di MCP & Tools; pemakaian seperti CDP browser.

- core/src/emulator/setup.ts: job background 5 langkah (java → cmdline-tools → sdk → avd → verify), sdk fixed ~/.yuika/android-sdk, cancel/retry, status pollable; deps injectable untuk unit test.
- adb.ts: sdkRoot() + kandidat path D144 + androidHomeEnv() di spawn; manager.boot resolve serial.
- contracts: EmulatorStateEvent (emulator.state); emulator-tools emit booting/streaming/stopped/failed; boot tanpa AVD → arahkan ke card setup.
- API: GET/POST /api/emulator/setup, POST /setup/cancel.
- Web: card Add-ons di McpPanel (ready → Open Emulator; setup → confirm + progress + cancel; fail → retry), prop onOpenEmulator page→SettingsModal→McpPanel; bubble chat 'driving an Android emulator' + tombol Open Emulator (parity screen.state CDP).
- fixture fake-emulator.mjs (list-avds) + env e2e; Watson PERSONA hint setup; docs/EMULATOR.md section setup satu-klik.

Verifikasi: core vitest 557 (setup 8 baru), turbo typecheck, web build, e2e emulator 2/2 (D143 window + D144 card).

## Batch D145 - Flutter build loop (artefak hasil build)

Request: bagaimana konsep terbaik build APK project Flutter (local vs server vs external CI) dan hasilnya jadi artefak.

- Jawaban arsitektur: dev loop lokal + QA emulator; release signed via CI; web host serving saja.
- Tool attach_artifact: file hasil build jadi kartu artefak download (read-only, tanpa approval, 9 toolset persona).
- Web: tracker event attach_artifact; isDocArtifact ext apk/aab/ipa/zip + output build flutter; ikon FileZip.
- Skill flutter-build (Hiro): loop dev, prasyarat license, release via CI (codemagic), aturan signing.

Verifikasi: core 562 (5 baru), e2e artifact 3/3 + smoke + emulator, typecheck, web build.

## Batch D146 - CI GitHub Actions + flutter run live loop

Request: arahkan build ke GitHub Actions dengan hasil jadi artefak workspace; dan live view flutter run di emulator (parity localhost browser).

- Skill github-actions-build (Hiro): workflow yml contoh, loop push → watch → download → attach_artifact, prasyarat gh CLI + auth, expiry artifact 90 hari.
- Skill flutter-build + live dev loop: flutter run -d <serial> di terminal PTY, floating window mirror device penuh (bukan app tertentu), hot reload r/R.
- Live view sudah berfungsi sejak D143 (mirror display-level) - batch ini hanya pengetahuan persona.

Verifikasi: skills tests 16/16. Tanpa perubahan runtime.

## Batch D147 - GitHub Actions = default CI

Keputusan: GitHub default untuk release build (user Studio pasti punya GitHub); Codemagic fallback bila MCP-nya ter-set.

- flutter-build skill: release section → GitHub Actions default, codemagic alternatif kondisional.
- github-actions-build skill: dinyatakan sebagai DEFAULT release path.

Verifikasi: skills tests 16/16. Tanpa perubahan runtime.

## Batch D148 - GitHub CLI add-on + sync PAT MCP

Request: install gh + card GitHub di MCP & Tools; terpisah dari MCP server tapi tersinkron (install gh langsung terpakai bila MCP GitHub terhubung).

- core mcp/gh.ts: ghStatus/installGh/findGithubMcpToken/ghLoginWithToken (stdin, token bukan argumen)/syncGhFromMcp (idempoten).
- API: GET+POST /api/github/cli (install → auto-sync), POST /api/github/cli/auth; token tidak pernah keluar API.
- Card Add-ons "GitHub CLI" di McpPanel: status/auth/version, konfirmasi install, tombol "Sign in via MCP token" saat belum login + token ada, poll 10 dtk.
- gh 2.108.0 ter-install nyata di mesin user via winget.

Verifikasi: core 571 (9 baru), e2e emulator 2/2 (+assert card gh), typecheck, web build.

## Batch D148-fix - gate card machine-local di web host

Laporan user dari web host: install gh gagal toast generik + setup emulator gagal JDK. Kedua card Add-ons = fitur mesin-lokal; hosting menawarkannya itu salah UX, bukan error yang harus diperbaiki jalannya.

- core hosted.ts: isHostedDeployment() (YUI_HOSTED=1 / /.dockerenv), export index.
- API: GET /api/emulator/setup + /api/github/cli balas hosted; POST gh meneruskan reason; installGh linux → manual-hosted tanpa spawn.
- McpPanel: emu + gh card hosted → info mesin-lokal, tanpa tombol aksi; log manual multi-baris.
- docker-compose.prod.yml: YUI_HOSTED=1.

Verifikasi: core 12 (hosted 3 + gh 9), typecheck turbo, e2e 5/5 (emulator+artifact+smoke).

## Batch D149 - Android QA self-hosted ala tapflow

Arahan user: tapflow self-hosted menjalankan emulator di mesin yang di-host — Yuika pakai konsep yang sama, bukan gate hosted.

- installJava linux: tarball Temurin 17 → ~/.yuika/java (root-free, container-friendly), javaCandidates baca managed dir.
- kvmAvailable() (/dev/kvm + override test); buildEmulatorArgs linux -gpu swiftshader_indirect.
- manager boot: fail-fast tanpa KVM + pesan docker devices /dev/kvm.
- Status +kvm; card hosted: KVM ada → Set Up di server; tanpa KVM → pesan mount.

Verifikasi: core 577 (3 baru), typecheck, web build, e2e emulator 2/2.

## Batch D150 - gh CLI self-hosted tarball

Card gh masih gate-hosted padahal workspace server = repo ada di server; loop CI bisa jalan server-side + login via sync PAT MCP.

- installGhLinux: GitHub API latest tag → tarball resmi → ~/.yuika/gh (root-free); deps injectable.
- ghCandidates managed scan + YUI_GH_HOME override; isNodeScript deteksi shebang.
- Card: un-gate hosted; konfirmasi winget/brew/tarball; fallback login arahkan MCP PAT.
- Compose referensi: HOME=/data + devices /dev/kvm (commented); EMULATOR.md self-hosted section.

Verifikasi: gh-install 11/11, core 579, typecheck, web build, e2e emulator 2/2.

## Batch D151 - redroid: remote Android container

VPS tanpa KVM tidak bisa QEMU; redroid = Android asli di container (binder kernel, bukan KVM) — pola CDP chromium.

- adb: remoteAndroid()/adbConnect/ensureRemoteDevice; shutdown remote = disconnect.
- manager: auto adb connect di poll devices → redroid muncul & usable (stack QA tak berubah).
- setup remote: platform-tools saja (12 MB, root-free); ekstraktor unzipMini pure-Node fallback.
- Card: branch remote (Set Up ringan / connected / offline); compose referensi + EMULATOR.md.

Verifikasi: emulator-remote 7/7, core 586, typecheck, web build, e2e emulator 2/2.

## Batch D151-b - parity traefik compose

- traefik.yml: HOME + YUI_EMULATOR_REMOTE + redroid service/volume (commented) — parity D149-D151.
- Fix: devices: comment-only = null → invalid compose; prod.yml juga. Kedua file tervalidasi.


## Batch D151-d - redroid aktif semua compose

Keputusan user: redroid default AKTIF (bukan commented) di traefik/prod/ghcr/with-portal; dev = profile android (binder).
Host tanpa binder: redroid restart-loop, api tetap jalan (no depends_on) - catatan di komentar.


## Batch D152 - fix self-hosted setup (user VPS bug report)

- setup.ts: verifikasi ekstraksi via isi staging (bug resolve-as-success run() + tar GNU) di platform-tools + cmdline-tools; unzipMini fallback terakhir.
- Dockerfile api: + ca-certificates (gh/Go x509 TLS di node slim).
- test: CRC_TABLE indexed fix.


## Batch D153 - unzipMini exec bit

- unzipMini: restore unix mode dari external attributes (adb 755).
- chmodTree 0o755 di platform-tools + cmdline-tools pasca-rename.
- makeZip test: external attrs + test mode skipIf win32.


## Batch D154 - Flutter server-side + redroid 16

- flutter/sdk.ts: install root-free + job 4 langkah (flutter/java/android/verify).
- API /api/flutter/sdk GET+POST; McpPanel card; skill flutter-build section server.
- Dockerfile + xz-utils unzip zip; compose semua: redroid 16.0.0-latest (Android 16).


## Batch D155 - scrcpy nyata + flutter tar

- scrcpy: scid, connect order (video+control dulu), c2.android.avc.encoder, jar v3.3.4 (Android 16 binder fix), retry+cleanup+stderr capture.
- flutter: tarball dalam staging + download streaming; regression test path.


## Batch D156 - flutter ownership + redroid 15

- flutter: tar --no-same-owner, git safe.directory, skip-download bila managed bin jalan, diagnostik error verify.
- redroid: 16.0.0-latest -> 15.0.0-250627 (pin) semua compose + EMULATOR.md; wipe volume saat ganti major wajib.


## Batch D157 - redroid off default

- redroid gated profile compose semua file; YUI_EMULATOR_REMOTE dikomentari; EMULATOR.md prasyarat cgroup v2 memory + binder; docs deploy note (docker rm -f orphan).


## Batch D158 - redroid cgroup host

- redroid: cgroup: host + cpus 2 + mem_limit 4g semua compose; YUI_EMULATOR_REMOTE parameterized (Dokploy env: COMPOSE_PROFILES=redroid + YUI_EMULATOR_REMOTE=redroid:5555); EMULATOR.md prasyarat+aktivasi baru.


## Batch D159 - redroid 16 + 20:9

- image 16.0.0-250627 (pin) + height 1600 semua compose; EMULATOR.md catatan rasio; wipe volume wajib (major bump).


## Batch D160 - redroid rollback 15

- image 15.0.0-250627 kembali semua compose (16 SF broken, dokumen di EMULATOR.md); 720x1600 tetap; wipe volume dua arah saat ganti major.


## Batch D161 - input instrumentation

- manager: log fallback adb path + warn tap/key/type failures; scrcpy: socket close warn; live full-chain lokal terverifikasi (tap+swipe berubah screencap); 594 tests.


## Batch D162 - QA-driven fixes + binary preview

- Laporan QA Hiro VPS: input hidup (pixel diff), ui_tree mati (uiautomator vs layar mati), flutter tidak di PATH.
- uiDump wake+retry; toolchainEnv di spawn terminal local; skill flutter-build arahkan ke tool terminal.
- Files tab: preview gambar/SVG/HTML/PDF inline (blob MIME asli, iframe sandbox, toggle source utk HTML).
- Test flake hardening (JPEG 3s, setup waitFor 5s). 594 tests; typecheck; web build.


## Batch D163 - emulator card konsep browser

- emitLive: emulator.state streaming dari tap/swipe/type/key/screenshot/ui_tree/install/launch.
- EmulatorPip auto-connect device tunggal (sekali per window).
- Tes emit baru; 108 files; typecheck; web build.


## Batch D164 - gh di PATH terminal

- toolchainEnv: tambah ~/.yuika/gh/<v>/bin (gh.exe/gh).
- Tes flutter-sdk baru; full suite 108 files hijau.


## Batch D165 - PNG dims + no-stretch + input akurat

- imageSize (PNG IHDR + JPEG SOF); ready per-frame sync + warm restart.
- Decoder onSize; canvas aspect-ratio frame; pointOf multi-fallback.
- Resize handle rasio terkunci; fixture PNG 8x14.
- e2e 2 ukuran rasio 8:14 persis; core 108 files; typecheck; web build.


## Batch D166 - JPEG polling CPU burn

- Recursive setTimeout anti-overlap; periode adaptif capture-aware.
- Idle backoff layar diam (cap 5x base).
- Test laju screencap via log fixture; regresi penuh hijau.


## Batch D167 - scrcpy retry sebelum JPEG fallback

- startStream 2 attempt (jeda 1.2s) - transien pulih ke h264.
- Test patch startScrcpy/startJpeg: retry & fallback tepat 2 attempt.
- Regresi penuh hijau.


## Batch D168 - toolchain Go + Rust

- golang/sdk.ts + rust/sdk.ts root-free managed; job 2 langkah.
- toolchainEnv: go PATH + rust PATH/RUSTUP_HOME/CARGO_HOME.
- Routes /api/golang/sdk + /api/rust/sdk; kartu McpPanel x2.
- 17 test baru; regresi penuh hijau.


## Batch D169 - h264 di redroid (encoder + stderr + race)

- Buang video_encoder + video_codec_options (OMX configure gagal).
- stderr server masuk ring buffer log.
- subscribe race guard (st.starting).
- Test race D169; verifikasi manual h264 720x1600 di VPS user.


## Batch D170 - docs produk lengkap (README + portal)

- README: 3 section baru (emulator, toolchain, build/CI) + CDP
  dipertajam + angka Forge 43 + item prototype di quick start.
- Portal: README rewrite + docs page + landing copy.
- Repo portal terpisah terpush (d962bd8).


## Batch D171 - export PNG per-shape (klik kanan)

- exportShapePng + menu klik kanan 'Export to PNG'.
- e2e D171; 4/4 design-canvas specs.


## Batch D172 - Diagram Maker v1 + skill Unsplash

- Format .diagram.json + skema zod + tool diagram_write (semua 9 persona)
  + skill diagram-maker & unsplash-asset-images.
- DiagramTab: renderer canvas read-only (auto-fit, zoom/pan, export PNG
  2x), tab muncul saat file ada, klik file Files -> tab Diagram.
- designAssets: crossOrigin anonymous-first (export PNG tak tainted).
- e2e 2 test (file seed + tool nyata via sesi); core 629 test; typecheck
  6/6; web build OK.


## Batch Q1 - gerbang murah quality (P0-QUA-1/2/3/4 + P3-QUA-2/3)

- AbortSignal end-to-end (tool/sandbox/web/delegasi/approval) + error
  surface args JSON-invalid (rawArgs) - dua P0 ditutup.
- Biome lint nyata di 6 package + boundary checker repo + CI lint
  step; bug rules-of-hooks asli diperbaiki (CharacterStage).
- engines >=24 + .nvmrc; xlsx vendor tarball (lepas CDN).
- Fix diagram label <=120 (user hit) - limit toleran + skill guidance.
- Angka: core 639 test (101→111 file), e2e 3/3, web build OK.


## Batch Q2 - redaksi terenkoder + pin TOFU MCP

- ASSIGN_RE: quoted-spaced penuh + prefix DB_/OPENAI_ (dua lubang nyata).
- 8 test matriks (env/json/escaped/PEM/vault-aktif base64-varian).
- TOFU pin: trust menyimpan identitas server; berubah = fail-closed tanpa
  retry; panel menandai trustStale; legacy tanpa pin aman.
- core 655 test; typecheck 6/6; web build OK.


## Batch Q3 - load gate + restore ritual + flake fix

- Load gate: trend log + runbook + baseline DIJALANKAN (p95 2.37s FAIL
  di dev - temuan nyata, item optimasi terbuka).
- restore-verify.mjs: alur restore penuh terbukti PASS (baseline
  tercatat).
- vi.waitFor 5s di 6 file: full-suite parallel 655/655 hijau.

### Q4 - persona eval + rubric ke trace + docker/audit green (2026-12-19)

Input: PLAN-QUALITY P1-QUA-1/P1-QUA-5 + laporan user docker build gagal (`/app/vendor/xlsx-0.20.3.tgz` ENOENT).
Output: rubric.ts + eval.ts (6 golden Scholar) + post-turn.ts wiring runtime; scripts/persona-eval.mts live (1/1 skor 100, trend log); Dockerfile vendor COPY + retry + user-agent pin; audit 0 vuln (overrides postcss).
Verifikasi: core 671 hijau; typecheck 6/6; web build; docker api+web target no-cache; e2e smoke; probe qa-wire 5/5.

### Q5 - ARCHITECTURE.md + kebijakan bahasa komentar (2026-12-19)

Input: PLAN-QUALITY P2-QUA-3 + P2-QUA-2.
Output: docs/ARCHITECTURE.md baru (English, 9 section) + bullet komentar di CONTRIBUTING.md.
Verifikasi: docs-only batch (tanpa dampak build); fakta diverifikasi manual ke kode (api.ts API_BASE, loop.ts turn flow, lint-boundaries rules, store tabel).

### Q7 - DesignCanvas split (P2-QUA-1 file #1) (2026-12-19)

Input: PLAN-QUALITY P2-QUA-1 (urutan #1: DesignCanvas 2948 baris).
Output: components/design/{geometry,ops,render,Ruler,ShapeProps} + DesignCanvas 1554 baris (komposisi); vitest web baru 31 test (geometry 15 + ops 16); bug fix paste-nested-children (pre-existing, tertangkap test).
Verifikasi: tsc, web build fresh, lint+boundaries, e2e design 13/13 (canvas+marquee+radius+export+proto+diagram), core 671.

### Q8 - page.tsx split (P2-QUA-1 file #2) (2026-12-19)

Input: PLAN-QUALITY P2-QUA-1 (urutan #2: app/page.tsx 2041 baris).
Output: home/{messages (pure),useApplyEvent (SSE reducer, closure→arg),useChatHistory (hydrate+load earlier)} + 13 unit test messages; page.tsx 1395 (state+effect+JSX shell).
Verifikasi: tsc, vitest web 44, web build fresh, lint+boundaries, e2e smoke/chat-slash/workbench 6/6, core 671.

### Q9 - core runtime.ts split (P2-QUA-1 file #3) (2026-12-19)

Input: PLAN-QUALITY P2-QUA-1 (urutan #3: packages/core/src/runtime.ts 1779 baris).
Output: runtime/mcp.ts (createMcpRuntime - lifecycle MCP penuh) + runtime/personas.ts (createPersonaRuntime - F1/F2 API); runtime.ts 1419 (wiring + API surface).
Verifikasi: tsc, core vitest 671 (docker suite hijau setelah Docker Desktop dinyalakan), web vitest 44, lint+boundaries, turbo typecheck 6/6, e2e smoke trio 6/6.

### Q10 - ChatView split, P2-QUA-1 tuntas (2026-12-19)

Input: PLAN-QUALITY P2-QUA-1 (urutan #4 terakhir: ChatView.tsx 1700 baris).
Output: chat/ChatBubbles.tsx (1037: renderer bubble + kartu fill + kontrol delegasi + download artefak); ChatView 723 (composer/slash/lampiran/workflow/scroll).
Verifikasi: tsc, biome, web vitest 44, web build fresh, e2e 14/14 (smoke, chat-slash, workbench, design x2, workflow).

### Q10b - fix CI boundary setelah Q10 (2026-12-19)

Input: CI lint-boundaries merah di 7a5325e (ChatBubbles 1037 > 800 + entri ChatView usang).
Output: chat/{FillCards (kartu kredensial uncontrolled), delegation (hook steer/cancel/pause)}; ChatBubbles 751; SIZE_EXCEPTIONS 9 file.
Verifikasi: tsc, biome, boundary, web vitest 44, web build, e2e smoke+chat-slash+workflow 4/4.

### Q11 - core test dua lane + anti-flake (2026-12-20)

Input: PLAN-QUALITY P1-QUA-3 sisa (real-sleep suite emulator/screen, target <10s + 0 flake di bawah beban).
Output: vitest unit/integration split (docker+browser eksplisit), knob periode env di manager/scrcpy/engine, poll bermargin menggantikan sleep tetap, D166 rework invariant, golang job-leak fix.
Verifikasi: unit 627/627 14.5s (dari 55.4s), integration 44/44 20.8s, load-sim 8 worker x5 hijau, turbo typecheck 6/6, web+crypto+contracts+relay vitest, e2e smoke+workflow+chat-slash+emulator 6/6.

### Batch D174 - Diagram Maker v2 (2026-12-20)

Input: spec product enhancement diagram-maker (download user) — P0+P1+P2-ringan.
Output: model v2 (12 chart, timeline/group node, rel edge, legend/annotation,
layout otomatis, x/y opsional), layout engine + lint core (murni + tool loop),
renderer web dipecah 5 file, SKILL v2, e2e baru.
Verifikasi: core 663, web 44, build, boundary, e2e diagram 3/3 (D174 baru).

### Batch D175 - Diagram export source JSON (2026-12-21)

Output: tombol JSON di tab Diagram → panel kode sumber (pretty-print,
fallback raw utk file invalid) + Copy + Download (nama file sama).
Verifikasi: web 44 + build; turbo 12/12; boundary; lint full; e2e D174+.

### Batch D176 - Diagram polish dari output nyata (2026-12-21)

Input: nusatech-review-2026.diagram.json (output persona) + 6 catatan
user. Output: annotation→hover tooltip+marker+notes strip export, metric
stack label→value→delta, text node center+judul besar, footer center,
edge routing anchor-sisi+obstacle-aware, JSON side sheet kanan, 21 pesan
schema → English.
Verifikasi: pixel-probe file user (order/centroid), e2e D174+tooltip,
core 663, web 44, build, turbo 12/12, boundary, lint full.

### Batch D177 - Metric gap + sheet reveal (2026-12-21)

Metric: baseline spacing proporsional (visual gap ~14px, tidak lagi
menempel) + fsBudget baru; e2e pixel-probe gap >= 8 baris. Sheet JSON:
keyframes diagram-sheet-in slide+fade 220ms (class di aside; assert
e2e). e2e diagram 3/3; build; turbo; boundary; lint root EXIT=0.

### Batch D178 - Chat multi-skill + scroll UX (2026-12-21)

parseSkillInvocation multi-token (posisi bebas, dedupe) + loop inject
semua SKILL.md; composer popup token-terakhir + applySlash beda-token;
tabActive auto-scroll bottom; FAB chevron Scroll-to-bottom saat tidak
dekat bawah. e2e chat-slash 2/2 + smoke/diagram; core+web regresi full.

Fix CI flake: scroll-smooth memanimasikan scrollTop assignment →
event scroll tengah-animasi mematikan auto-follow. jumpBottom instant
+ hapus class; 3x lokal + full regresi hijau.

### Batch D179 - Iteration-budget auto-continue (2026-12-21)

User: error "iteration budget reached..." (dari core loop.ts, bukan
gateway) jangan paksa reprompt — auto-continue hanya untuk kasus budget.
Loop: while segment-loop; budget habis progresif → inject "[lanjut
otomatis]" (persist + bubble) + budget segar; guard env.budgetAutoCont
default 2 (0 = lama), syarat progres per segmen; graceful stop tetap
jadi fallback (pesan menyebut kuota terpakai). iterCap env live.
env.ts +YUI_BUDGET_AUTO_CONT; .env.example di-update. Test loop +3
(sukses/kuota-habis/opt-out) 20/20; core 653 unit + 44 integration;
e2e smoke+chat-slash 3/3; turbo 12/12; boundary 9; lint root EXIT=0.

### Batch D173 - Sculpt Studio v1 (rewrite clean-room in-process) (2026-12-20)

User menolak pendekatan engine eksternal (GPL + beban arsitektur +
roadmap Sculta) dan minta fitur di luar Sculta (rigging/texture/
lighting): rewrite penuh ala preseden Design Studio. Package baru
@yuika/sculpt: DSL .sculpt (grammar Yuika sendiri) → eval manifold-
3d (Apache-2.0, in-process, deterministik) → GLB + PNG studio +
facts. Tools asset3d_eval/inspect/render (tanpa spawn; zero-GPU;
jalan di sandbox/CI). Skill sculpt-studio + wiring designer.
Test kernel nyata: 26 package + 10 core; e2e chat-slash fix order
(diagram-maker tetap bundled pertama). Rencana lama npx-sculta di
PLAN-DIAGRAM-3D.md di-rewrite (lisensi permissive, tangga TIER).
### Batch D177 - FIX Sculpt viewer putih (docs debt; commit 18feca4)

Viewer three.js tidak pernah dibuat sejak D174 (efek mount batal saat
canvas belum lahir; probe e2e salah canvas). Fix callback ref +
promise viewer + bg gelap --color-canvas. Entri TASKS/BATCHS terlewat
saat commit (guard marker duplikat D177 diagram) — dilunasi di D180.
### Batch D180 - Sculpt multi-select part + Attach to chat (2026-12-21)

Paritas konsep D93/D139 di viewer 3D: click / Ctrl+click / Shift+drag
marquee (proyeksi layar bbox part), highlight emissive, chip "N parts",
tombol Attach to chat → chip composer → blok source part ditanam ke
pesan (persist, persona iterasi). ChatView dipecah (ComposerAttachChips)
agar tetap < 800 baris. Trap: Playwright mouse.down modifiers tidak
kirim shiftKey ke pointerdown.
### Batch D181 - Docs: peta kemampuan 3D Angelo (2026-12-21)

docs/ANGELO-3D-SKILLS.md baru (inventaris skill + menu enhance 3
jalur: port bank 52, kernel TIER 2, integrasi). Tanpa perubahan
kode; ritual verifikasi tetap dijalankan (turbo hijau, e2e
chat-slash + sculpt).
### Batch D182 - Sculpt: direktif light (2026-12-22)

TIER 2 rung 1: `light key/fill/rim/ambient` di source; field opsional
(default kamera-relatif + studio D173, byte PNG backward-compat);
resolve render-time di lights.ts murni; facts row Lights; viewer
approx via setGlb(glb, facts, lights). Kernel test 15 + e2e D182.
### Batch D183 - Upload progress + kurasi skill Angelo + plan reference-3D (2026-12-22)

API limit 64 MB + format glb/gltf/sculpt; XHR progress (lib/upload.ts)
→ chip composer + baris progres Files; error eksplisit (413/400
mapped English). 5 skill di luar jangkauan kernel dihapus dari repo
+ binding Angelo (bundled 12→9, recommended 4→2). Plan user
diimpor: docs/ANGELO-3D-ENHANCEMENT-PLAN.md + Appendix D
rekonsiliasi. Trap cb: edit parsial (verifikasi cat pasca-edit).
### Batch D184 - Vision attach + model vision terpisah (2026-12-21)

Scope: lampiran gambar chat jadi blok vision nyata sampai provider
(core blocks.ts + 3 adapter), routing turn ber-gambar ke model vision
dengan konfigurasi provider SENDIRI (env YUI_VISION_* + Settings >
Provider bagian Vision model, swap panas), upload mode "any" (gambar
first-class di lampiran chat), e2e mock /__last + spec vision-attach.
File set: core blocks.ts BARU + loop.ts + runtime.ts + adapter x3;
contracts settings.ts; api upload-util.ts + routes/uploads.ts +
runtime.ts; web ChatView.tsx + SettingsModal.tsx; e2e mock-provider.mjs
+ playwright.config.ts + vision-attach.spec.ts BARU; .env.example.
Test BARU: vision-blocks 9, vision-routing 4, upload-any 5, e2e
vision-attach 1. Regression: turbo --force 7/7, e2e 45/45, build 44s,
biome exit 0, boundary web=91 core=7. Trap: resolusi path upload
relatif-workspace vs project root (kandidat wsRoot + fallback); flake
tsx hot-reload mid-run.
### Batch D185 - Angelo GUIT Batch 1A+1B + plan v1.1 (2026-12-21)

Scope: import plan v1.1 (GUIT section 25-27) + implementasi Batch 1A
(vocabulary relasi + classifier bukti deterministik) dan 1B (planner
mesh-group + tabel kapabilitas kernel) + skill 3d-geometry-unity +
wiring persona Angelo + fixture perencanaan Rathalos. File set: core
src/unity/{types,classify,planner,index}.ts BARU; skill
packages/skills/3d-geometry-unity/SKILL.md BARU; personas/yui-angelo/
{skills.yaml, PERSONA.md}; core pretrain-roster.test; docs
ANGELO-3D-ENHANCEMENT-PLAN.md (v1.1 87 KB + Appendix D baru),
ANGELO-3D-SKILLS.md, LICENSE-AUDIT.md, PLAN-DIAGRAM-3D.md, TASKS,
BATCHES, FEATURES. Test BARU: unity-classify 9 + unity-planner 9
(fixture Rathalos + determinisme). Regression: turbo --force,
biome, boundary (export core=7 tetap, unity internal), e2e chat-slash
(popup diagram-maker pertama) + smoke + sculpt.
### Batch D186 - Angelo Batch 2: reference manifest (2026-12-21)

Scope: plan v1.1 Batch 2 - modul reference core (kontrak manifest +
validator error-able + planner deterministik profil/skala/strategi),
2 skill self-authored (3d-reference-analysis, 3d-image-reconstruction),
wiring Angelo (bundled 12), fixture single-image (desk lamp) +
multi-view (inspection robot: mirrored wheels, part inferred
low-confidence, konflik view, skala estimated). File set: core
src/reference/{types,validate,planner,index}.ts BARU; skill
packages/skills/3d-reference-analysis + 3d-image-reconstruction BARU;
personas/yui-angelo/{skills.yaml, PERSONA.md}; core
pretrain-roster.test; docs ANGELO-3D-SKILLS, LICENSE-AUDIT,
PLAN-DIAGRAM-3D, TASKS, BATCHES, FEATURES. Test BARU:
reference-validate 9 + reference-planner 9. Regression: turbo
--force, biome, boundary (export core=7 tetap), e2e chat-slash +
smoke + sculpt.
### Batch D187 - Angelo Batch 3: reference-to-source builder (2026-12-21)

Scope: plan v1.1 Batch 3 + item sprint section 20. Modul reference
bertambah builder (plan -> .sculpt deterministik, sanitasi nama, order
topologis, mirror pair ber-koreksi, fallback konservatif + warning
jujur, material flat-PBR dari estimasi manifest), patterns (8 pola
geometri parse+eval teruji), compare lite (proportions +
componentPlacement saja; metrik lain unavailable, tidak difabrikasi),
report ber-uncertainty. PlannedMaterial kini membawa color/metal/
rough/alpha. Test BARU 14 (builder 11 + e2e 3: stylized lamp +
mechanical robot, GLB magic + PNG signature + determinisme
byte-identical). Skill BARU: 3d-geometry-planning + 3d-advanced-
modeling (bundled Angelo 14). File set: core src/reference/{builder,
patterns, compare, report, types, planner, index}.ts; skills 2 baru;
personas wiring; core pretrain-roster; fixtures shared; docs 4 + ini.
Regression: turbo --force, biome, boundary (core=7), e2e web.
### Batch D188 - Tool asset3d_reconstruct: pipeline eksekusi (2026-12-21)

Scope: jembatan eksekusi pipeline reference-to-3D. Tool core
asset3d_reconstruct (manifest JSON validasi -> plan -> builder blockout
-> tulis .sculpt opsional; error actionable; deterministik), wiring
Angelo toolset, skill 3d-image-reconstruction section eksekusi loop
(inspect->eval->multi-angle->gate), test 6 (dispatch API, penulisan
file identik, approval prefix). DoD section 22 kini terpenuhi untuk
seluruh jalur non-kernel; sisa = Batch 4/5 (kernel reliability +
comparison visual penuh). File set: core tools/reference-tools.ts BARU
+ runtime.ts register; personas toolsets.yaml; skill 3d-image-
reconstruction; core persona-roster.test + reference-tools.test BARU;
docs ANGELO-3D-SKILLS, LICENSE-AUDIT, PLAN-DIAGRAM-3D, TASKS, BATCHES,
FEATURES.
### Batch D190 - Batch 4A + 4: topology diagnostics + quality gate + kernel revolve fix (2026-12-21)

Scope: Batch 4A (components/genus/watertight/degenerateTris per part,
NOT_AVAILABLE discipline, junction bbox-level) + Batch 4 (severity
model pass/review/fail, critical blokir PASS via reference report,
fixture boolean section 8.2, determinisme mesh+GLB). BONUS: bug kernel
revolve/torus ditemukan + difix (arg quality vs degrees tertukar; torus
hanya tersapu seg derajat). Skill 3d-quality-control (bundled 15). File
set: sculpt eval.ts (fix + components/genus), facts.ts (topology +
countDegenerateTris), quality.ts BARU, index.ts export; core sculpt-
tools.ts (quality field), reference/report.ts (kernelGate + blokir
PASS); skills 3d-quality-control BARU; personas skills.yaml + PERSONA;
test quality.test.ts BARU + reference-e2e + sculpt-tools + pretrain-
roster; docs ANGELO-3D-SKILLS, LICENSE-AUDIT, PLAN-DIAGRAM-3D, TASKS,
BATCHES, FEATURES.

### Batch D191 - Upgrade v1.2: reference accuracy + performance (klasifikasi C0-C4 + jalur cepat + placement permukaan + kamera referensi) (2026-12-21)

Scope: jawab dua failure spesifikasi v1.2 (mascot putih/hitam terbalik
+ performa aset sederhana). File set: core reference types.ts (opsional
imageRegion/dominantColorHex/flattenScale/plan baru), classify.ts BARU
(C0-C4 + colorRoleFindings), placement.ts BARU (preset kamera +
placeOnSphere + surfaceFeatureGeom), planner.ts (routing + placement +
render 1 view di fast), builder.ts (render kamera primer + .scale
ellipsoid), report.ts (route/budget/timings/reparasi terarah),
validate.ts (region 0..1), tools reference-tools.ts (timings + field),
patterns.ts (mascot + simpleProp); skills 3d-reference-analysis +
3d-image-reconstruction; fixture mascotManifest; test classify 12 +
placement 12 + e2e Benchmark A + planner + tools; docs spec v1.2
diimpor + TASKS/BATCHES/FEATURES/PLAN-DIAGRAM-3D/ANGELO-3D-SKILLS.

Hasil: (1) peran warna terverifikasi (dominantColorHex vs part
terbesar, jarak > 0.55 -> finding - inversi mascot TERDETEKSI);
(2) mata mascot diposisikan di PERMUKAAN depan via imageRegion
(u,v object-relative, v bottom-up) + kamera referensi - bukan
puncak kepala, bukan tonjolan (ellipsoid pipih .scale); (3) kelas
kompleksitas C0-C4 + rute fast/structured/advanced + budget iterasi
(C1=2); (4) render pertama MENCOCOKKAN referensi (front az=0);
jalur cepat = 1 render (lamp: 3 -> 1); (5) timings per-stage di
tool output (terpisah dari artefak deterministik); (6) saran
reparasi terarah (ubah hanya yang salah, material swap tanpa
regenerasi). Benchmark A e2e: mata z > body z+20%, top mata <=
top body, mirror simetris, pipih, genus 0, warna benar, az=0,
budget 2, deterministik.

### Batch D192 - Upgrade v1.2 lanjutan: siluet camera-matched + cache + benchmark + Benchmark C + design review TIER 2 (2026-12-21)

Scope: 4 item urutan rekomendasi. File set: core reference cache.ts
BARU (LRU keyed hash konten manifest kanonik), compare.ts (siluet
piksel + proyeksi ekspektasi + simetri), report.ts (reparasi
siluet/simetri), tools reference-tools.ts (cache), sculpt index
(export decodePngRgb), fixture kettleManifest (Benchmark C), test
cache 8 + siluet 7 + tools +1 + e2e +2; scripts/reference-
benchmark.mts BARU + npm run ref:bench; skills 3d-image-
reconstruction; docs DESIGN-KERNEL-TIER2 BARU + TASKS/BATCHES/
FEATURES/PLAN-DIAGRAM-3D/ANGELO-3D-SKILLS.

Hasil terukur (20 run, warmup 2, dev machine, PROVISIONAL):
mascot C1 cold p95 0.79 ms / warm 0.31 ms / cache hit 95.5% /
siluet 100/100 / determinisme PASS; kettle C2 cold p95 0.35 ms /
siluet 100/100 / 5 part mekanis tetap terpisah. Siluet check =
regression net kelas bug kanvas polos (D177). Keputusan segmentasi
dibukukan: piksel pada render (bg kontras), referensi tetap level
fitur. Inti deterministik sub-milidetik; bottleneck nyata =
panggilan model vision (dilaporkan terpisah).

### Batch D193 - Library resep deterministik 7.3 (11 resep + metadata + versi) + kalibrasi anchoring (2026-12-21)

Scope: recipe library C0/C1 spec 7.3 penuh. patterns.ts +RecipeSpec
(metadata 8 field spec + recipeVersion) + 9 fungsi resep baru +
RECIPES 11 (urutan = daftar spec); test reference-recipes 19
(budget terukur + kontrak per resep + determinisme); skill 3d-
image-reconstruction reuse-first; docs TASKS/BATCHES/FEATURES/
PLAN-DIAGRAM-3D/ANGELO-3D-SKILLS. Kalibrasi berbasis probe:
cyl bottom-anchored, .repeat named args (trap radial), profil
revolve wajib simple polygon (lip melebar = loop atas lenyap
senyap), telinga kepala keluar dari permukaan sphere.

### Batch D194 - Loop reparasi terarah otomatis: early stopping + best-known-good (2026-12-21)

Scope: dua ceklis terakhir Batch 7 spec v1.2. refine.ts baru (3
reparasi deterministik: warna dominan, mirror pair, snap kontak;
acceptance sinyal-target + guard; budget per kelas; checkpoint
best-known-good; remainingIssues jujur termasuk catch-all). Tool
asset3d_reconstruct menjalankan loop + output refinement; cache
menyimpan hasil terbaik post-loop. Test 9 baru (7 unit + 2 tool).
Skill 3d-image-reconstruction += perilaku loop. Kalibrasi:
acceptance minScore menolak reparasi benar (metrik
self-referential) - redesign ke target-signal + guard.

### Batch D195 - TIER 2 fase 1: UV planar + TEXCOORD_0 (2026-12-21)

Keputusan design review TIER 2: ketiga item disetujui product
owner, urutan UV -> joint graph -> chamfer. D195: planarUvs murni
deterministik per part (proyeksi sumbu dominan, normalisasi bbox,
degenerate guard 0.5); GLB primitive + TEXCOORD_0; facts uv:
planar; tanpa bitmap (tex/uv grammar tetap reserved). Test 5 unit
+ assertion GLB lama diperbarui (accessor 9). Trap: urutan
bufferView vs BIN harus identik (UV salah region = float denormal
senyap).

### Batch D196 - TIER 2 item 2: joint graph metadata (2026-12-22)

Opsi A rig ladder: rig = data graph. Statement joint di kernel
(metadata: pivot/axis/limits; TANPA efek geometri), validasi
manifest joints (pivot relatif 0..1), builder mengonversi pivot ke
meter + emisi statement, GLB mengekspor node joint bernama + extras
dengan hierarki parent->joint->child (semua node identitas).
Test 11 baru (6 sculpt + 5 core). Skinning (anim/bone/skin) tetap
reserved - "joint structure export only".

### Batch D197 - TIER 2 item 3: chamfer terbatas bevel (2026-12-22)

Statement blok part `bevel w` (setelah boolean): box = 12 wedge
prisma subtract (penampang wajik 45°, bidang chamfer eksak offset w);
cyl = 2 cincin revolve segitiga di rim. Eligibilitas dari struktur
ekspresi (term tunggal box/cyl; move/scale/mirror/on saja). Warning
jujur saat tidak eligibel. Trap: winding ring CCW (CW = subtract
senyap no-op). TIER 2 LENGKAP: UV + joint + bevel semua hidup.### Batch D198 - settings persist volume + probe hygiene (2026-12-22)Bug user: vision settings hilang tiap rebuild container (root cause:.env ditulis di layer image, bukan volume /data). Fix: YUI_ENV_PERSIST_FILE+ boot override (semua compose). Plus: asset3d_eval probe=true (iterasitanpa menulis file) + delete_file (dengan snapshot revisi teks) +guidance skill + toolset 10 persona. CI lint fix 91755a4 (biomeper-package mencakup __tests__).

### Batch D199 - 3D test prompts + Files per-file actions (2026-12-22)

Seksi H di TEST-ANGELO-PROMPTS (bevel/joint/UV/probe/cleanup/siluet/
aksi manual). Tab Files: tombol Download + Delete per baris file (hover),
ConfirmDialog dengan catatan restore revisi (teks) vs peringatan biner;
DELETE /api/projects/:id/files dengan semantik snapshot identik tool
delete_file D198. Error D198 di-English-kan. Core 828 test.

### Batch D200 - pose statis + variant hemat-space (2026-12-22)

Rig ladder rung 2: statement `pose` (joint=deg, last-wins, clamp
limits + warning jujur). GLB joint node membawa matrix T(P)·R·T(-P)
+ extras poseDeg - BIN buffer unposed, BYTE-IDENTIK antar variant
(invariant space diuji). PNG render posed (renderParts). Web viewer:
slider pose live per joint (preview-only). Skill sculpt-studio +
prompts H9/H10 (variant copy-pose-line). Sculpt 82 test.

### Batch D201 - inspect modes + view sharing + timing + thinking modal (2026-12-22)

Lima permintaan user + dua fix: Rig view (ghost mesh + helper
pivot/tripod/ring/pose-marker/hierarki, read-only), UV view
(chart TEXCOORD_0 2D canvas overlay), Export view to PNG
(WYSIWYG angle user, bukan PNG canonical kernel), Attach view to
chat (upload session + chip Camera + embed path), timing
per-section (BuildTimings kernel + sections tool result +
durationMs iterasi refine), reasoning tertutup default + pill
mascot + modal thinking live (ThinkingLive.tsx diekstrak,
boundary), fix WorkshopPanel empty-json (Fastify 400), bubble
chat +2px. e2e sculpt-inspect 1/1 baru.

### Batch D202 - kamera drone free-fly (2026-12-22)

Viewer Sculpt: mode kamera drone (W/A/S/D + Q/E, drag = look, wheel
= dolly, Shift = boost, Esc = orbit kembali) di modul baru drone.ts
supaya viewer.ts tetap di bawah 800 baris. Kecepatan proporsional
ukuran model. Klik-seleksi dan marquee tetap hidup di mode drone.
Export view to PNG tetap WYSIWYG dari angle manapun (termasuk
drone). e2e sculpt-drone 1/1 baru.

### Batch D203 - thinking: indikator + modal + riwayat waktu (2026-12-22)

Accordion thinking di percakapan dan pill biru dekat composer
dihapus total; thinking kini hanya: indikator avatar + tiga titik
hijau (button 44x44, tooltip, focus ring) yang membuka modal
(teks live + judul + timer + tutup; auto-scroll pintar; tetap
terbuka setelah agent selesai; fokus balik ke indikator). Modal
juga menampilkan riwayat waktu per iterasi (jam mulai, durasi,
ekor prompt, jumlah karakter reasoning) — direkam di level event
(useApplyEvent/ThinkMark) supaya tahan batching React. e2e
chat-thinking 1/1 baru (mock provider kini mendukung delayMs).

### Batch D204 - export PNG = real render via kernel rasterizer (2026-12-22)

Export/attach view (mode model/rig) kini dirender ulang oleh
rasterizer software kernel (raster.ts murni-browser) pada pose
kamera user (orbit/drone, fov viewer) dengan pencahayaan dihitung
ulang resolveLights - bukan screenshot kanvas WebGL. Geometri
memakai renderParts (pose D200 diterapkan); UV mode tetap kanvas
2D. renderScene node tidak berubah byte (regresi penuh hijau);
test raster kamera baru + e2e membaca byte PNG unduhan.

### Batch D205 - attach-view removed, preview tone mapping, render kernel doc (2026-12-22)

The D201 "attach view to chat" feature (upload PNG + composer chip)
is removed end to end; part-attach (D180) and export PNG (D204) stay.
The 3D preview no longer glares: the viewer was stacking a full IBL
environment plus three lights with no tone mapping, so highlights
clipped to white; it now uses a dim environment (0.25) and ACES filmic
tone mapping, matching the kernel render family. New
docs/RENDER-KERNEL.md documents the software render concept and nine
open questions for expert consultation.
### Batch D206 - render kernel v2, universal 3D forms skill (2026-12-22)

Expert review applied to the software render kernel (render version
2): deterministic math module dmath (no Math.sin/cos/pow/hypot),
crease-angle normals with a 40 degree threshold and position weld,
key-light shadow map with PCF, screen-space ambient occlusion,
opt-in 2x supersampling, linear workflow with soft-clip highlights,
near-plane clipping, and a backface debug mode. Room scenes gain
world-space lights and shadow-only parts. The agent render tool
gains clay mode and multi-angle renders in one command; facts gain
renderVersion and an approximate placement report. The universal
3D form guide (three layers: principles, behavior families, tool
adapter) becomes the 3d-universal-forms skill bundled to Angelo.
Eleven fixed-scene tests lock the visual contract.

### Batch D207 - deterministic skill hints, rich skill metadata (2026-12-22)

Skill discipline is now enforced by the engine, not just advised:
before each turn the user text is matched against the persona skill
index (name tokens, domain tags, when-to-use keywords); on a match
a binding [skill hint] note is injected for that turn ordering the
model to call skill_view before answering. The core prompt rule is
now mandatory. All 65 bundled skills gained a when_to_use context
line and bilingual (English plus Indonesian) trigger tags, and the
prompt skill index shows the use-when line. Real-index tests lock
the matcher behavior.

### Batch D212 - kernel v4 from expert consult (2026-12-22)

Expert review applied to the render kernel (version 4):
slope-scaled shadow bias (shadow acne gone up to 60 degrees,
mostly gone at 70+), plane-reference SSAO (a flat floor now reads
AO 255, the false darkening is fixed), alpha < 1 parts skipped
entirely in color and shadow passes (counted in the report),
shadowRes default raised to 512 with 5x5 PCF. Fourteen new golden
tests (render4.test) lock flat-floor AO, acne angles, contact
shadow, alpha skip and determinism; render3 re-baselined.

### Batch D213 - sculpt-studio craft rules (2026-12-22)

The skill guide consultation lands as SKILL.md 1.3.0: complexity
triage (Tier 1 hard static / Tier 2 parametric soft / Tier 3
organic hero with budget guard), anti-primitive-soup anatomy rules
(contact epsilon 0.002 m, bevel radii 0.008-0.025 furniture),
material recipes as a PBR family table, a 5-second self-check,
and stale claims removed (bevels exist since D197, kernel is v4).

### Batch D214/D215 - phase 6 baking (2026-12-22)

The baking phase of the render kernel spec: bakeScene computes a
deterministic stylized bake (geometric raycast AO at vertices plus
area-proportional interior samples, box unwrap into a 3x2 region
atlas, per-texel lighting with the exact kernel formula, dilation
padding, FNV-1a invalidation hashes per spec 12.3). writeBakedGlb
packs it as a KHR_materials_unlit glTF with one embedded atlas
texture and CLAMP_TO_EDGE samplers. The asset3d_bake tool bakes an
existing .sculpt file to <stem>-baked.glb with a full report
(contributions, invalidation, coverage, timing). Honest limits:
no specular (view-dependent), transparent parts skipped, rest-pose
static, derived artifact separate from the canonical GLB.

### Batch D216-D219 - enhancement arc from the consultations (2026-12-22)

The remaining enhancement items from the skill guide and expert
docs: parametric operators (roundedBox via corner-sphere hull,
lathe alias, tube on 2D paths with sphere joints, sheet with a
deterministic wave field whose column-preserving volume is the
test oracle), material presets (fabric/concrete/wood/metal/glass/
matte_plastic with explicit-over-preset precedence), smin-style
blend (seam-weighted Jacobi Laplacian over boolean seams, honest
mesh-space approximation), and keyframe tracks (anim/key DSL,
glTF animations with Euler-to-quaternion, viewer autoplay, kernel
PNG stays at rest pose). `anim` leaves the reserved words.

### Batch D221 - soft triplanar UV (uv box) per part (2026-12-22)

The second enhancement arc opens with texture groundwork: the
`uv planar|box` statement per part. Box is soft
triplanar - dominant axis per vertex from area-weighted
accumulated face normals, WITHOUT vertex splitting: the canonical
mesh stays whole, so TEXCOORD_0 stays one row per vertex and
planar-mode files stay byte-identical. UVs are computed once in
eval (part.uvs) so the GLB writer, the raster kernel, and the
bake share one source. Cube face-span tests guard against UV
stretch. `uv` leaves the reserved words.

### Batch D221b - compose traefik persist fix (vision creds) (2026-12-22)

User report: vision-model credentials added via the Settings modal
kept vanishing on the deployed instance. Root cause verified live
on the Dokploy host: the deployed stack builds from
docker-compose.traefik.yml, which was missed when D198 added
YUI_ENV_PERSIST_FILE to the other four compose files - modal saves
wrote /app/.env in the container layer, discarded on every
redeploy. Fix: env var added to the traefik compose, plus a
regression contract test (any compose mounting yui-data:/data
must set the persist file). Host remediated live: vision keys
recovered into the yui-data volume as /data/provider.env (0600,
copied host-side only), compose patched, api recreated and healthy.

### Batch D222 - procedural texture slots (2026-12-22)

`tex <pattern> scale=4 color2=#hex` per part with seven
deterministic tile-periodic patterns (checker, stripes, dots,
grid, grain, noise, weave; value-noise lattice wrap + integer
hash, no Math.random). Albedo = lerp(base, color2, m(u*scale,
v*scale)), color2 default base*0.72. Three-path consistency
contract: raster kernel samples at perspective-correct barycentric
UV (canonical UVs now carried per shading-mesh corner), the bake
samples per texel via srcUvs (canonical part UVs, not atlas UVs),
and the GLB embeds a 128px one-period tile PNG with sampler REPEAT
10497, UV written * scale, white baseColorFactor +
baseColorTexture. No-tex files stay byte-identical - verified by
generating the same scene GLB from two code trees (git worktree)
and comparing bytes (16936, equal). 24 new tests. `tex` leaves
the reserved words.

### Batch D223 - eased keyframes (2026-12-22)

ease=in (quadratic), out (inverse), inout (cubic smoothstep) join
linear/step on key statements. Export uses densify-LINEAR: 8
subkeys per segment with eased values (first key intact, k=8 exact
segment end, strictly increasing times; rotation densifies in
Euler space before the quaternion conversion) - plain LINEAR data
every viewer interpolates identically, chosen over CUBICSPLINE.
linear/step tracks untouched (byte-identical). 5 new tests incl.
exact subkey float values read back from the BIN chunk.

### Batch D224 - arc two docs (2026-12-22)

SKILL.md 1.6.0 (uv box, tex patterns + scale/color2, ease
in/out/inout, reserved list now bone/skin only), RENDER-KERNEL.md
section 15 (texture slots three-path contract, UV modes, easing
strategy) + module map rows, FEATURES.md F7 entries D221-D223
(layer-2 texture item closed), this file. Verification: 236/236
sculpt, core 848 passed + 16 skipped, web 58/58, tsc and biome
clean. Remaining honest defers: photo comparison vs reference
images (needs the vision host), skeletal skinning, morph targets.

### Batch D225 - web build fix: browser-safe tile PNG encoder (2026-12-22)

Dokploy image build failed: next build (web) died on
UnhandledSchemeError node:zlib, pulled into the client bundle via
glb.ts -> png.ts (D222 embedded tile PNGs). png.ts is Node-only by
contract (the browser path uses canvas), and writeGlb is exported
to the browser through web.ts/bridge.ts - so the GLB tile encoder
must not import node builtins. Fix: new pnglite.ts, a pure-JS PNG
encoder (zlib wrapper + fixed-Huffman DEFLATE, greedy LZ77 hash
chain, window 32k) used by glb.ts instead of png.ts. Determinism
improves too: tile bytes are now a pure function of the input
independent of the host zlib version (checker 128px tile ~0.7KB).
Local type-check and node-env vitest could not catch this (no
client bundling step); the fix is verified by running the exact
Docker command, npx turbo run build --filter=@yuika/web - green.
5 new tests (roundtrip via the node zlib decoder as cross-check,
worst-case noise, cross-scanline matches, byte determinism,
tiny sizes). 241/241 in package; tsc and biome clean.

### Batch D226 - session pill fix: live-state marker on hydration (2026-12-22)

User report: open a session mid-iteration (switch projects, work in
another session, come back) and the persona looks idle with the
Waiting pill even though the turn is still running server-side. Root
cause: hydration rebuilds the view from a TAIL WINDOW of events (80)
plus the messages table, then the SSE cursor jumps to the window
tail - events older than the window are never re-sent. A long
streaming phase (reasoning deltas, tool output) pushes the last
persona.state transition out of the window, so the client never
learns the session is thinking/working; the pill stays at the
openSession default (idle). The SSE replay path itself is sound, the
gap is only the windowed rebuild.

Fix: the runtime now keeps an in-memory map of the last persona.state
per session, updated from the EventBus (every emitter - loop, heal,
delegation runner - publishes there). The /api/sessions/:id/events
window endpoint appends SYNTHETIC markers at the tail when the live
state is active (thinking/working/awaiting_input): a turn.started
marker (busy + composer lock + thinking widget, consistent with
reality) and a persona.state marker (the pill). Marker ids equal the
window tail id, so the client cursor does not skip future live
events and dedupe stays safe. Terminal states and the since-replay
branch are untouched.

Tests: core live-state.test.ts (bus transition updates the map,
unknown session null, last transition wins); api.test.ts +3 contract
tests (markers present with correct shape for working, absent for
done/null, since-branch untouched). 849 passed + 16 skipped core,
88 api, 58 web, tsc and biome clean.

### Batch D227 - photo comparison via vision, F7 closed (2026-12-22)

The last open F7 item: comparing the rendered model against the REAL
reference photo. D187 marked colorAndMaterial/majorGeometry/details as
unavailable because real photos cannot be judged pixel-deterministically
(different lighting, projection, antialiasing; spec 10.1 forbids
pretending pixel-perfect). Now the vision slot is live on the host
(D221b), so the gap closes.

New module reference/photo-compare.ts (pure logic): strict English judge
system prompt (form first, colors approximate with a lighting floor at
40; no guessing), deterministic user prompt, brace-matched JSON parser
with 0..100 clamping, and a deterministic recommendation from the worst
metric (thresholds aligned with compare.ts: 80 pass, 50 refine, else
manual review). New tool asset3d_compare_photo: validates paths with the
loadImageBlocks guards, evaluates and renders the .sculpt with the real
kernel (iso 35/18 by default, 640px, neutral background), then sends
[photo, render] to the vision slot and returns scores/notes/viewpoint
with an honest label (assessedBy vision, model reported, not a
measurement). Approval-free (read-only plus a provider call). Honest
limits: judge calls are not usage-metered; the tool refuses cleanly when
the vision slot is not configured.

Tests: photo-compare.test.ts 8 cases (parser clean/fenced/clamped/
invalid, worst-metric recommendation, provider request shape with image
order [photo, render] plus model/tools assertions, judge garbage and
provider failure, registry dispatch with real kernel render bytes and
base64 roundtrip, vision slot absent, traversal/non-image/missing-file
guards).

### Batch D228 - chart kinds wave: 7 kind baru (2026-12-22)

Point 1 dari roadmap F6 dieksekusi: katalog chart 12 -> 19 kind.
radar (axes = categories 3-8, 1-3 series polygon), histogram (raw
values + bins default sqrt(n) clamp 3-12), box-plot (boxes per
kategori, kuartil interpolasi linear, whisker fence 1.5*IQR, outlier
titik), treemap (squarified Bruls, item flat 1-level, color opsional),
cohort (periods + rows, nilai 0-100, null = periode absent), sankey
(nodes + links by indeks; kolom = layer jalur-terpanjang, tinggi band
proporsional magnitudo dengan skala global, offset link berurutan
tanpa tumpang tindih, siklus ditoleransi), network (nodes + edges;
force-directed deterministik: PRNG mulberry32 ber-seed hash konten
graph, 240 iterasi pendingin, clamp margin).

Keputusan arsitektur: statistik (histogramBins, boxStats) dan layout
(squarifyTreemap, sankeyLayout, networkLayout, hashSeed) ditaruh di
packages/core/src/diagram/advanced.ts — murni, isomorphic,
unit-testable; renderer web memanggil layout itu (bukan menghitung
sendiri) sehingga invariant preview = export tetap satu jalur
kebenaran. Renderer dipecah charts-stats.ts + charts-flow.ts supaya
charts.ts tetap < 800 baris (boundary P2-QUA-1). Model zod +
superRefine per kind (data wajib, indeks terjangkau, tanpa self-loop,
cohort values sejajar periods, radar maks 8 axes). Default size per
kind di layout.ts (sankey 520x340, network 460x320, dst). Lint
readability: histogram tipis (info), treemap/network/sankey padat
(warn). Skill diagram-maker 2.1.0: tabel semantik + fields + batas +
catatan geo belum tersedia.

Tests: diagram-advanced.test.ts 30 kasus (model happy path 7 kind +
error kontrak, histogram bins/box kuartil/outlier, squarify area +
bounds + non-overlap + deterministik, sankey kolom/tinggi/offset/
siklus, network determinisme + bounds + node tunggal, hashSeed,
prepareDiagramDoc + lint kind baru + default size). Full suite: core
887 passed + 16 skipped, web 58, tsc + biome bersih.

### Batch D229 - node selection + attach to chat (2026-12-22)

User request: pick diagram components (drag cursor for multi,
Shift+click for toggle) then attach them to chat for revision.
The Diagram tab stays read-only (persona = source of truth), but
nodes can now be SELECTED and sent as context.

Interaction (DiagramTab): plain click = select single (click on
empty = clear), Shift+click = toggle one node, Shift+drag from an
empty area = marquee rect multi-select (bbox hit-test in world
coords; plain drag stays pan). The selection overlay and marquee
are drawn AFTER the doc render on the interactive canvas only;
PNG export renders the doc separately so a selection never leaks
into the file. Toolbar: "N selected" label, Attach to chat button,
clear button.

Attach (parity with D93 design / D180 sculpt): new module
lib/diagram/ref.ts - payload per file (relPath, title, totalNodes,
nodeIds, summaries "id (type title)", verbatim node JSON; capped 2
files x 12 nodes), chip label, [diagram nodes attached] marker,
build text (fenced json + read_file/diagram_write hint), parse
back for bubbles (chip + collapsed JSON). Wiring: TaskDrawer
onDiagramAttach -> page state + toast -> ChatView embeds the text
after the design/sculpt blocks, cleared on all three send paths
(chat, workflow brief, steer); new ComposerAttachChips chip;
ChatBubbles renders chip + Node data collapsed.

Tests: lib/diagram/__tests__/ref.test.ts 5 cases (payload in doc
order + summary + verbatim JSON, node cap + unknown id + empty,
truncated label, build/parse roundtrip + hint stripped, no marker
-> null). E2E diagram.spec D229 (single click -> clear ->
Shift+click 2 -> marquee 4 -> attach -> toast + composer chip ->
remove chip). Bug caught by the e2e: onRemoveDiagramRef was not
wired in page.tsx (chip X was a no-op) - now wired at both
ChatView sites.

Verification: web 63/63 (6 files), tsc web, biome clean, e2e D229
green (44.8s).

### Batch D230 - progressive delivery (staged output, watchable) (2026-12-22)

User request: personas should not accumulate a whole deliverable and
dump it at the end. Picasso should create the design file first then
grow it; Angelo should build the basic blockout first, then polish,
then analyze. The user wants to monitor output as it builds.

Three layers landed:

1. Universal rule in CORE_SYSTEM_PROMPT (prompt/builder.ts):
   progressive delivery - split work into visible stages, create the
   file early at its final path, save again after every meaningful
   increment (same path, never versioned copies), one-line status
   between stages ("Stage 2/4: ..."). A long silent stretch followed
   by one final drop is a quality failure. Applies to every persona
   (new sessions; the prompt is frozen per session by design).
   Covered by prompt-stack.test assertions.
2. Studio skills: sculpt-studio 1.7.0 replaces "save exactly once" with
   a staged build pipeline (blockout / structure / components /
   materials / QC, save + status line each stage; probes are for
   between-stage checks, not a replacement for saving). diagram-maker
   2.2.0 adds staged delivery: write the draft early, grow it in
   visible stages, lint loop inside the last stage. The asset3d_eval
   tool description now pushes staged saves instead of one final save.
3. Live reload of rewritten files: the page scan now tracks a per-file
   signature (mtime, fallback size) for .sculpt and .diagram.json, so
   re-writing the SAME path mid-turn bumps the tab rev and SculptTab /
   DiagramTab reload their content while the turn is still running.
   FileNode (core + contracts) carries an optional mtime; same-size
   rewrites are caught via mtime (found by the e2e: a moved node kept
   the exact byte size). The sculpt viewer keeps the user's camera on
   same-file reloads (keepCamera opt in setGlb) so the asset visibly
   grows from the same angle; switching files still auto-frames.

The design canvas already live-polls (12s revn), so Picasso stages were
already watchable; the core rule now makes the behavior explicit for
every persona.

Tests: artifactWatch.test.ts 4 cases (suffix collection case-
insensitive + nested, mtime preferred over size, same-size rewrite
detected, appear/disappear). prompt-stack assertions. E2E diagram.spec
D230: mock provider scripts write the same path twice in one turn
(draft with overlap, then fixed layout) with a 12s monitoring window -
asserts the lint bar appears mid-turn and disappears after the second
write (tab really reloads). Fixed a pre-existing D228 tsc error in
diagram-advanced.test.ts (node narrowing) found by the full core tsc
run.

Verification: core 887+16 skip (135 files), contracts 38, web 67, api
88, tsc core/web/api, biome, e2e diagram.spec 5/5 (1.7m).

### Batch D231 - geo symbol map chartKind (2026-12-22)

Closes the deferred F6 geo item. The defer note was about data
boundary licensing and bundle size, so the decision here is to NOT
bundle any real boundary dataset: the background is a hand-authored
stylized world silhouette (public domain by authorship, ~340 points,
~3KB) shipped in core diagram/geo.ts, while marker coordinates stay
precise. Skill 2.3.0 carries an honesty rule: caption it as a
stylized world map, never as accurate boundaries.

- core geo.ts (new, pure + deterministic): GEO_SILHOUETTE rings,
  geoMapRect (equirectangular 2:1 letterbox), geoProject, geoLayout
  (marker radius = 3 + sqrt(|value|/maxAbs) * 7 so AREA is
  proportional; label flips below markers near the top edge).
- model: chartKind geo + geo.points zod (1..40, lat -85..85, lon
  -180..180, optional value) + superRefine requires geo.
- layout default 480x300; lint: geo-dense (>24 markers, warn) +
  geo-mixed-values (mixed radii mislead, info).
- web renderer drawGeo (charts-stats.ts): graticule every 30 deg,
  soft silhouette fill + stroke, accent markers with label chips,
  optional value labels via showValues. Same core projection =
  preview equals export.
- Visual sanity: silhouette rasterized to PNG (scanline fill via
  pnglite) and eyeballed before commit; all continents recognizable.
  Antarctica intentionally spans the full width (one dateline wrap
  pair, covered by test).

Tests: diagram-geo.test.ts 15 cases (parse valid/invalid incl.
range + count + empty label, projection corners, letterbox, sqrt
scaling, no-value uniform radii, label flip, determinism, abs()
values, ring sanity, default size, geo-dense, geo-mixed-values).

Verification: core geo 15/15, full core tsc, web tsc, biome 9 files,
e2e diagram.spec 5/5 (1.8m).

### Batch D232 - auto chart kind recommendation (2026-12-22)

Closes the F6 item 'Rekomendasi otomatis pilihan chart dari struktur
data'. The manual guidance table in the skill stays as the semantic
reference; the new engine is its executable counterpart.

- core diagram/recommend.ts (new, pure + deterministic):
  RecommendInputSchema (zod data profile: categories+series,
  rawValues, points, groups, items, links, geoPoints, cohort, goal)
  + recommendChartKinds (scored heuristics: temporal label detection
  (years/months/ISO dates/quarters/weeks, >=60% of categories,
  >=3) -> line/area; part-to-whole: <=6 positive -> pie, more ->
  treemap, negatives -> waterfall; raw samples -> histogram (>=8) /
  lollipop hint; raw-per-group -> box-plot; x/y -> scatter; links
  with values -> sankey, plain relations -> network; lat/lon ->
  geo; retention matrix -> cohort; goal adds +12 to semantically
  matching kinds) + buildChartScaffold (maps the profile into the
  chosen kind's fields; sankey/network derive the unique node list
  in order of appearance and index the links).
- tool diagram_recommend (read-only, no approval): returns the
  ranked kinds with English reasons plus topScaffold (title/unit
  passthrough) and a note to copy it into a new document and
  diagram_write it. Wired into all 10 persona toolsets.
- skill diagram-maker 2.4.0: new section 'Pick the chart kind
  automatically' - call it by default when unsure, overrule when
  the story calls for it.

Tests: diagram-recommend.test.ts 15 cases (temporal line, non-
temporal bar, pie/treemap/waterfall splits by item count and sign,
histogram thresholds, box-plot/scatter/geo/cohort tops, sankey vs
network by weighted share, goal boost raises the score, cap 5 +
dedupe + ordering, determinism, empty profile -> [], scaffold
mappings incl. sankey node derivation and null for missing data)
+ diagram-tools.test.ts 2 dispatch cases (ranking + scaffold +
title/unit passthrough; honest error when nothing matches).

Verification: core 919 passed + 16 skipped (137 files, +32), api 88,
tsc core/api, biome. F6 88% -> 92%.

### Batch D233 - Video Studio Batch A: video doc + Nolan + preview tab (2026-12-22)

First slice of the code-to-video concept (user conversation: Nolan
directs, Pierre researches, Poe writes, storyboard gate before
production, section review later). Decisions: storyboard stays a
separate .diagram.json (Diagram tab, lint, D229 attach work for
free); scenes reference storyboardNodeId; preview is silent and
honest about it.

- core video/ (new): model.ts (VideoDoc zod - scene id unique +
  t1>t0 + NO overlap enforced, kinetic-text 240 budget, image
  path+fit+credit, voice text+tone, fps/size defaults 30/1280x720),
  lint.ts (opening gap, scene gaps, rapid cut <1.5s, static >12s,
  voice-pace ~2.5 words/sec, caption >80, missing storyboardNodeId
  info), index.ts; package export ./video.
- tool video_write (registerVideoTools, wired in runtime.ts):
  validates, writes .video.json, returns duration/scenes/lint;
  approval free in code|docs|reports|videos.
- persona yui-nolan (11th): manifest (director), PERSONA.md
  (storyboard-first, code-to-video, crew Pierre/Poe, honesty),
  toolsets (video_write + diagram tools + delegate), skills
  (video-director first), delegation.yaml (crew scholar/scribe/
  designer/analyst, max 3). Conductor can_spawn += yui-nolan.
- skill video-director 0.1.0 (category film, new vocab): scene
  grammar, storyboard conventions, timing craft, honesty rules.
- web: VideoTab (file select, canvas player - play/pause rAF +
  scrub, scene counter, voice-over muted indicator, lint bar,
  silent-preview note; canvas sized from parent box via
  ResizeObserver, DPR-aware buffer), renderer lib video/preview.ts
  (deterministic function-of-t: staggered kinetic text fade+rise,
  image scenes via design asset engine, caption bar, progress bar
  with per-scene segments), page.tsx scan .video.json (mtime
  signature pattern D230) + tab gating + FileTab routing.

Tests: video-model.test.ts 12 (schema overlap/dup/budget/gap-valid,
parse structured errors, duration, sceneAt half-open range,
sceneProgress clamp, lint rules) + video-tools.test.ts 5 (write
summary, extension/traversal guards, structured invalid error,
lint in result, approval) + persona-roster nolan block +
skills-category film vocab. E2E video.spec.ts 1 (tab appears from
seeded file, player renders, scrub via native setter moves
playhead - accent pixel check, lint bar visible, Files click
routes to Video tab).

Verification: core 937 passed + 16 skipped (139 files), web 67,
api 88, tsc core/web, biome 14 files, e2e video 1/1 + diagram 5/5
+ smoke 1/1. F8 opens at 15% (Batch A).

### Batch D234 - Video Studio B1: motion keyframes + storyboard gate + crew pipeline (2026-12-22)

Batch B split: B1 (this) ships motion + gate + pipeline conventions
in the 2D compositor; B2 brings sculpt 3D scenes into the video
timeline (three.js compositor + per-scene camera). Motion grammar is
the sculpt grammar (keys[{t,value,ease}], D219/D223) so directors and
sculptors share one mental model.

- core video/model.ts: `motion` optional per scene — panX/panY (value
  = fraction of frame, -0.5..0.5) + zoom (0.5..3), 2-16 keys, first
  key must be t:0, times strictly increasing; `evalKeyTrack` (ease
  linear/in/out/inout quadratic family) + `sceneMotion(s, t)` pure
  helpers exported for the web player.
- core video/lint.ts: static-scene rule now respects motion
  amplitude (moving scene = not static); new rules
  video-motion-keys-overflow (tail key past scene end, info) and
  video-motion-contain-pan (panning contain-fit image exposes
  background edges, warn).
- tool video_write: new optional arg `storyboard` (.diagram.json
  path) — the tool reads it, parses with parseDiagramDoc, and
  REJECTS the write when any scene.storyboardNodeId is not a node
  id there (storyboard-first enforced mechanically; unreadable or
  invalid storyboard = honest error). Result carries
  {path,nodes,matched,missing}; a tip note appears when scenes
  reference beats but the arg was omitted.
- web lib/video/preview.ts: motion transform (translate + scale
  around frame center) wraps ONLY the scene visual; caption, voice
  chip, scene counter, progress bar stay fixed.
- skill video-director 0.2.0: motion grammar + craft (slow drift
  reads as quality; 4-8% pan, zoom 1.0->1.08-1.15; one motion idea
  per scene; motion needs 4s+), mechanical storyboard gate section,
  crew pipeline with the PARALLEL rule (both delegate_task calls in
  the same message - the loop runs a message's tool calls via
  Promise.all), 4-step pipeline (storyboard -> parallel crew ->
  merge -> video_write with storyboard).
- PERSONA.md yui-nolan: step 4 gains the storyboard arg + rejection
  semantics; crew section gains the same-message parallel rule; new
  Motion section; honesty updated (2D pan/zoom today, no 3D promise).

Tests: video-model +10 (evalKeyTrack linear/clamp/multi-key/ease
curvature, sceneMotion global-t vs local keys, motion schema
violations, lint motion rules) + video-tools +4 (storyboard match
summary, mismatch rejected + file not written, unreadable/extension
errors, tip note). E2E video.spec.ts +1 (motion: scrub two points ->
pixel sum AND white-count differ, scene counter overlay stays put).

Verification: core 948 passed + 16 skipped (139 files), web 67,
tsc core/web, biome, e2e video 2/2. F8 25%.

### Batch D235 - Video Studio B2: sculpt 3D scenes in the timeline (2026-12-22)

Batch B complete: B1 (D234) shipped motion + the mechanical
storyboard gate + crew conventions; B2 (this) brings 3D scenes into
the video timeline. The compositor reuses the sculpt kernel browser
bridge (GLB bytes - invariant "preview = export") and the anim
keyframe tracks D219/D223, played in sync with the VIDEO CLOCK
instead of a wall-clock autoplay loop.

- core video/model.ts: visual kind `sculpt` - { path (workspace
  .sculpt), anim (optional track name; rest pose without), camera
  { az, el, dist } optional, az -360..360 / el -89..89 / dist
  0.2..8 }. Discriminated union extended; no cross-file knowledge in
  the schema (that is the tool gate's job, pattern D234).
- core video/lint.ts: motionAmplitude treats a sculpt scene WITH an
  anim track as moving (not static over 12s); without anim it is
  still static. contain-pan note updated (sculpt uses motion as
  camera).
- tool video_write: sculpt gate, pattern storyboard - for every
  sculpt scene the tool reads the referenced .sculpt file, parses it
  with parseSculpt (core already depends on @yuika/sculpt), and
  REJECTS the write when the file is unreadable, invalid, the path
  does not end .sculpt, or the referenced anim name is not a track
  in the file (the error lists the available tracks). Result adds
  `sculpts: [{path, anims}]` when sculpt scenes exist.
- web lib/video/sculptLayer.ts (NEW): passive three.js layer for the
  video player - no orbit/selection/marquee (the video preview is
  read-only; interaction belongs to the Sculpt tab). All three
  modules dynamically imported (chunk discipline, pattern viewer
  D174). GLB from previewSculpt (kernel browser),
  computeVertexNormals + DoubleSide (pattern setGlb), PMREM
  RoomEnvironment + hemi/key/fill + ACES (viewer D205 look),
  preserveDrawingBuffer for pixel probes. Anim: clipAction per clip
  (loop repeat), ONLY the referenced track plays,
  mixer.setTime(tLocal) per frame - deterministic function-of-t,
  scrub backwards is safe. Camera: az/el/dist from the scene spec +
  motion tracks (zoom = distance multiplier, panX/panY = target
  shift by bounds radius) - framing is a pure function of t.
- web lib/video/preview.ts: renderVideoFrame opts { sculptMode,
  loadingText } - in sculpt mode the 2D canvas goes TRANSPARENT
  (clearRect, no background fill, no visual content): the WebGL
  canvas below shows the scene, overlays (caption, voice chip,
  counter, progress) stay 2D. Loading state drawn centered.
- web components/VideoTab.tsx: two stacked canvases in a sized
  wrapper (WebGL under, 2D over), sculpt source loading per active
  scene path (files API + previewSculpt, reload on rev -
  progressive delivery D230), GL canvas shown only while a sculpt
  scene is active and the layer is ready, honest error strip on
  failure, dispose on unmount.
- persona yui-nolan: crew + Angelo (yui-angelo in can_spawn) - 3D
  assets are delegated, Nolan never hand-writes geometry; PERSONA
  gains a 3D scenes section; honesty updated (sculpt scenes are
  real today; charts/audio still not). Skill video-director 0.3.0:
  sculpt grammar section incl. THE QUATERNION TRAP: a two-key rot
  track 0->360 degrees is a NO-OP (full turn = identity quaternion;
  slerp never leaves the start pose) - end at 300 or break into
  multi keys. Crew pipeline step 2 now includes Angelo.

The quaternion trap was found live in the e2e: identical pixel sums
across scrub points; the anim was rotating a symmetric sphere, then
a full-turn box - both visually static. Tests now pin the real
behavior (different pixel sums across non-symmetric angles).

Tests: video-model +3 (sculpt schema valid/reject camera ranges/
lint static semantics) + video-tools +4 (gate: match summary,
anim mismatch rejected + file not written, unreadable/extension,
static lint for anim-less sculpt) + roster can_spawn. E2E
video.spec.ts +1 (D235): sculpt scene renders (WebGL pixel probes,
model visible, anim differs across scrub 37.5 vs 225 deg), 2D
overlay accent intact, GL canvas hidden again for kinetic scene.

Verification: core 955 passed + 16 skipped (139 files), web 67,
tsc core/web, biome, e2e video 3/3. F8 35%.

### Batch D236 - Video Studio B2 wrap: crew e2e nyata (2026-12-22)

Closes Batch B: the crew pipeline (D234 conventions, D235 gates)
is now proven END-TO-END in e2e, not just unit mechanics.

- e2e video.spec.ts +1 (D236): mock provider scripts the whole
  crew - Nolan turn 1 is ONE message with THREE tool calls
  (diagram_write storyboard + delegate_task Pierre + delegate_task
  Poe). The loop runs a message's tool calls concurrently, so both
  children start together; they write research.md / script.md into
  the SHARED project workspace (delegation overrides workspacePath
  to project root), each finishing with a text turn. Nolan then
  merges with video_write + storyboard gate - the beat ids must
  match the diagram HE JUST WROTE (real cross-file verification),
  and the Video tab renders the merged doc (player + progress
  accent after scrub).
- Mock FIFO is nondeterministic ACROSS the two parallel children:
  handled race-safe - final child texts are identical, and file
  assertions check existence (attribution of which child consumed
  which script is a mock artifact, not a product property).
- Assertion detail learned: the progress bar accent has zero
  width at t=0; the test scrubs to t=4 before sampling pixels
  (pattern D233).

Verification: e2e video 4/4 (D233, D234, D235, D236). F8 40%.

### Batch D237 - Video Studio C: section attach + storyboard dua arah (2026-12-22)

User request (F8 plan Batch C): select a video section (time range
+ components) and attach it to chat for revision, with the
storyboard link working both ways (shared scene id).

- Selection = SCENE (the document's atomic unit: a time range plus
  its components - visual kind, caption, voice, storyboardNodeId).
  VideoTab gets a scene strip: click = select one, Shift+click =
  toggle. Selected scenes draw an accent outline around their
  progress-bar segments (opts.selectedSceneIds in renderVideoFrame,
  player-only display; the doc never changes - video stays
  read-only by design, persona = source of truth).
- lib/video/ref.ts (NEW, parity D229 diagram ref): makeVideoRefs
  (cap 2 files x 8 scenes), scene summaries "id t0-t1s (kind
  [beat])", verbatim scene JSON, chip label, marker [video
  sections attached], build text (fenced json + two-way hint),
  parse back for bubbles.
- Wiring parity: TaskDrawer onVideoAttach -> page state + toast ->
  ChatView embeds the block on ALL send paths (chat, workflow
  brief, steer) -> ComposerAttachChips chip (FilmSlate) ->
  ChatBubbles renders chip + collapsed "Scene data".
- Revisi partial = SCOPE, not a sparse-write tool: the user
  attaches only the scenes they want changed; the persona revises
  that context and rewrites the full file - the same one-full-write
  convention as design (D93) / sculpt (D180) / diagram (D229). No
  new write semantics invented.
- Dua arah (payload): attached scenes carry storyboardNodeId; the
  hint tells the persona to read the storyboard .diagram.json and
  compare board vs cut. Combined with D229 (diagram nodes carry
  the same ids), both sides meet in ONE chat context.
- Dua arah (UI): video_write now PERSISTS the storyboard arg into
  the doc (optional field, min 1 - schema-level only; the
  cross-file gate stays in the tool). VideoTab shows an "Open
  storyboard" button when doc.storyboard exists -> jumps to the
  Diagram tab at that file (existing onOpenDiagram plumbing).
  Before this, the doc did not record which board it was cut
  against - later readers could not find it.
- Skill video-director 0.4.0: "Receiving attached sections" -
  the block is the revision scope; storyboardNodeId questions
  answered by reading the board. PERSONA Nolan step 5 updated.

Tests: web lib/video/ref 5 (payload order/summary/verbatim, cap +
unknown + empty, truncated label, build/parse roundtrip split
multi-scene source, no marker -> null); core video-model +1
(storyboard field), video-tools +2 (persisted when arg given;
absent without). E2E video.spec +1 (D237): select 1 -> Shift+2 ->
accent outline pixels at t=0 WITHOUT scrub (progress accent width
is 0 at t=0, so any accent = selection outline) -> attach -> chip
+ toast -> REMOVE chip works (the D229 bug class) -> re-attach ->
send -> user.message event persists [video sections attached] +
beat-01 summary + fenced json -> bubble chip -> Open storyboard
button opens the Diagram tab.

Verification: core 957 + 16 skipped, web 72, tsc core/web, biome,
e2e video 5/5. F8 50%.

### Batch D238 - Video Studio D1: player craft + artifact card (2026-12-22)

User request (F8 plan, item kecil): frame-step/speed/loop player,
scrubber scene label, video doc artifact card di chat.

- Player craft (VideoTab): frame-step back/forward ±1 frame (1/fps,
  clamp 0..duration - render stays function-of-t so scrub-safe);
  speed 0.5x/1x/2x (wall-clock multiplier; sync loop resets the
  anchor when speed changes mid-play); loop toggle (Repeat icon,
  aria-pressed; end → restart instead of stop).
- Scene strip: the ACTIVE scene chip (player clock inside its range)
  gets a subtle highlight (border-primary) - scrub position made
  visible in the strip, separate from selection (accent).
- Artifact card (parity write_file D125): video_write result now
  includes bytes; useApplyEvent registers video_write in the live
  write-calls map; isDocArtifact accepts .video.json (hydration via
  tool rows {path, bytes}). ChatBubbles: FilmSlate icon (accent),
  "Open in Video tab" button (onOpenVideo -> page setVideoPath +
  mainTab video - the existing plumbing from Files). Cards dedupe
  per path with rev bump, same as doc artifacts.

Tests: web messages +1 (.video.json artifact classification); core
video-tools assert bytes in result (size match). E2E video.spec +1
(D238): mock turn = video_write (no storyboard) -> artifact card
(file + path + bytes + rev) -> Open in Video tab from the bubble ->
canvas player -> frame-step x3 (label rounds to 0.1s, 3 frames =
0.1s) -> speed select 2x -> loop toggle aria-pressed.

Verification: core 957 + 16 skipped, web 73, tsc core/web, biome,
e2e video 6/6. F8 60%.

### Batch D239 - Video Studio D2: export webm client-side (2026-12-22)

User request (F8 Batch D): encode the timeline into a real video
file, client-side, no server.

- lib/video/export.ts (NEW): exportVideoDoc - export canvas at
  DOCUMENT resolution (not the player box), captureStream(doc.fps)
  + MediaRecorder (VP9 -> VP8 -> webm fallback via pickRecorderMime)
  at 4 Mbps, realtime rAF render loop t 0..duration, blob ->
  download <basename>.webm. Progress callback (prepare/encode/done)
  drives the button label (Exporting N%).
- ONE render path with the preview: renderVideoFrame gains
  opts.overlay (default true; export passes false) - player chrome
  (voice chip, scene counter, progress bar, D237 selection outline,
  gap diagnostic text) is SKIPPED; scene content (kinetic text,
  image, credit, caption) stays. No duplicate renderer - the
  preview-is-export invariant holds per frame.
- Sculpt scenes: a separate export WebGL canvas at doc size
  (dpr=1), same previewSculpt kernel, composited UNDER the 2D
  overlay (the player's stacking pattern, flattened). Sculpt file
  changes mid-timeline swap the layer source on the fly (the canvas
  holds the last frame during the brief load).
- Image scenes: warmup waits for asset cache (15s cap) so the
  encode never starts on a 'loading image...' frame.
- Honest limits, documented in the module header (not hidden):
  REALTIME encode (MediaRecorder timestamps frames from the wall
  clock - 8s video = 8s export; faster offline encode is a future
  WebCodecs batch) and NO AUDIO (voice-over is still text; TTS +
  muxing is batch D3).
- apps/web/vitest.config.ts (NEW): resolve alias @ -> src. Modules
  importing via alias (designAssets -> @/lib/api) can now be pulled
  into unit tests; existing tests unaffected.

Tests: web export +3 (name derivation incl. backslash/uppercase/,
mime preference VP9->VP8->webm->null). E2E video.spec +1 (D239):
seed 4s doc -> Video tab -> Export -> Playwright download event with
suggestedFilename short.webm + toast 'Exported short.webm'.

Verification: core 957 + 16 skipped, web 75, tsc core/web, biome,
e2e video 7/7. F8 75%.

### Batch D240 - Video Studio D3a: TTS voice-over preview (2026-12-22)

User request (F8 Batch D): voice-over for video scenes.

- core @yuika/core/tts (NEW): synthesizeSpeech - Gemini
  generateContent with responseModalities AUDIO -> inlineData PCM
  L16 (rate parsed from mime) -> WAV via pcmToWav (RIFF header).
  Scene tone maps to prebuilt voice (neutral Kore, calm Aoede,
  energetic Puck) + natural-language style prefix. Env slot
  YUI_TTS_API_KEY / YUI_TTS_BASE_URL / YUI_TTS_MODEL - partial
  config = OFF (the vision-slot pattern). fetchImpl injectable for
  deterministic tests.
- API POST /api/projects/:id/tts {text, tone} -> audio/wav. Cache
  per project at .yui/tts/<sha1(model+tone+text)>.wav - identical
  scripts are never synthesized twice. 503 with an honest error
  when TTS is not configured; 400 for empty/oversized text.
- VideoTab playback: when PLAY is pressed and the active scene has
  voice, the audio is fetched once per scene (map cache), played
  from offset t-t0. Scrubbing, pausing, or scene changes stop the
  audio (silent scrub - honest simplicity). Failure (incl. 503)
  marks the scene failed - no retry spam - and the canvas chip
  stays "voice-over (muted)"; a SpeakerSlash/ SpeakerHigh icon in
  the control row carries the state. renderVideoFrame gains
  opts.voiceMuted (chip label "voice-over" while audible).
- e2e mock-provider: POST *:generateContent with AUDIO modality ->
  deterministic 440Hz sine PCM (24kHz L16), requests recorded,
  GET /__tts. playwright env wires YUI_TTS_* to the mock.
- FIX (race, bug class of D238): the tab gate effect reverted
  mainTab "video" back to "chat" when the 4s file poll had not
  yet discovered a just-written video file - clicking "Open in
  Video tab" from an artifact card right after video_write could
  bounce. Gate now also passes when the path was set explicitly
  (diagram/sculpt/video) - intent beats discovery timing.
- .env.example: YUI_TTS_* documented (local .env reuses the vision
  Gemini key; never committed).

Tests: core tts 5 (WAV header fields; request shape + style/voice
mapping; unknown tone defaults; mime rate honored; honest errors;
env partial -> null). E2E video.spec +1 (D240): play a voiced
doc -> speaker icon "Voice-over audio playing" + mock received
the script text with voice Kore -> pause -> icon gone. D233 note
assertion updated (preview is no longer silent).

Verification: core 962 + 16 skipped, web 75, tsc core/api/web,
biome, e2e video 8/8. F8 85%.

### Batch D241 - Video Studio D3b: mux audio to export (2026-12-22)

User request (F8 Batch D, final): exported file carries the voice-over.

- exportVideoDoc: optional fetchVoice(text, tone). Voiced scenes are
  synthesized during the prepare phase (server route reuses its
  sha1 cache; dedup per tone+script), decoded to AudioBuffer, and
  scheduled t0..t1 (cut at scene end) on an AudioContext feeding a
  MediaStreamAudioDestinationNode. The audio track joins the canvas
  capture stream in ONE MediaRecorder - a single .webm with vp9,opus
  (fallback vp8,opus, then plain webm).
- Sync: audio is scheduled with a 0.15s LEAD on the AudioContext
  clock; the video loop offsets t by the same LEAD - both hit their
  scene moments at the same wall-clock time, so the recorded tracks
  line up.
- Honesty: a scene whose voice fetch fails is silent for that scene
  (voiceMissing reported - toast says "voice-over partial: N
  scene(s) silent"); no voice at all = video-only export exactly as
  D239. AudioContext closes in finally; scrub-less deterministic
  realtime wall-clock remains (8s video = 8s export).

Tests: web export.test +1 (pickRecorderMime audio variants). E2E
video.spec +1 (D241): export a 2-scene voiced doc -> download
event "voiced-export.webm", toast "Exported ... (voice-over
included)", mock /__tts count >= 2.

Verification: e2e video 9/9, web 76, tsc web, biome. F8 100% CLOSED.

### Batch D242 - Diagram Maker: export CSV data + Print/PDF (2026-12-22)

User request (F6 roadmap): data portability + print output.

- core diagram/csv.ts (NEW): csvCell (RFC 4180-lite escaping),
  nodeCsvTable - every chartKind's raw data plus table nodes
  (series/categories, scatter, heatmap matrix, histogram values,
  box-plot long format, treemap, cohort, sankey/network via label
  indices, geo, bullet); diagramCsv - one file, sections per data
  node (blank line + `# node "title"` comment) when >1. Pure data,
  isomorphic, honest: purely visual nodes are not data and are not
  exported.
- DiagramTab toolbar: Export CSV (FileCsv) - `<file>-data.csv`,
  toast reports the data-node count; Print / PDF (Printer) -
  printDiagram opens a hidden iframe with @page landscape + the
  2x raster from THE SAME render path as PNG export (invariant
  preview=print=export intact); data-printed attribute is honest
  state that print() was invoked. Blob URL revoke deferred 8s
  (immediate revoke cancels the browser download - found by e2e).
- DECISION: vector SVG export deferred - it needs a second renderer
  (divergence risk against the preview=export invariant);
  print-to-PDF + PNG 2x + CSV cover the real needs.

Tests: core diagram-csv 15 (escaping; every kind's table shape;
multi-node sections; no-data -> null; runtime guard for bare
chart). E2E diagram.spec +1 (D242): download share-data.csv with
both sections' content asserted + toast + print iframe
data-printed.

Verification: core 977 + 16 skipped, web 76, tsc core/web, biome,
e2e diagram 6/6. F6 95%.

### Batch D243 - Diagram Maker: view filter read-only, F6 CLOSED (2026-12-22)

User request (F6 roadmap): read-only view interactions - drill-down,
expand/collapse, legend filtering. Tab stays read-only: editing belongs
to the persona; view state never touches the document.

- core diagram/view.ts (NEW): filterDiagramDoc(doc, {hiddenSeries,
  collapsedGroups}) - collapse drops group children plus touching
  edges (group frame stays); hidden named series removed; all hidden
  -> series field removed (renderer guards empty frame). Plus
  chartLegendItems, groupNodes, isViewPristine. Original doc never
  mutated (pure functions).
- DiagramTab: prepared = filtered view (deps [doc, viewKey]) for
  canvas/fit/annotations; preparedDoc = pristine for lint AND exports
  (PNG/CSV/Print invariant: view filter never leaks into files,
  parity with D229). Toolbar Data button (single selection) opens a
  drill-down sheet: node data table + per-node CSV, series chips
  (aria-pressed legend filter), In-group row with Collapse/Expand.
  Banner View filtered + Reset + expand chips (hidden children stay
  reachable). canvas data-node-count = honest render state for e2e
  (refit on prepared change makes click coordinates stale).
- LESSON (D242 retrofit): string-replace patches using 
 silently
  no-op on CRLF files - a false green. All DiagramTab/TaskList patches
  now use CRLF-aware node scripts with must() guards that hard-fail
  when the anchor text is missing.

Tests: core diagram-view 8 (filter shape, collapse edges, all-hidden
series, legend items, pristine checks). E2E diagram.spec +1 (D243):
group child -> sheet -> In group Research -> Collapse -> banner +
data-node-count 3 -> Expand chip -> 5; chart -> hide series B chip ->
banner 1 series hidden; INVARIANT: Export CSV still contains series B
(pristine); Reset view restores.

Verification: core 985 + 16 skipped, web 76, tsc core/web, biome,
e2e diagram 7/7. F6 100% CLOSED.

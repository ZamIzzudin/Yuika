# TASKS.md, Checklist Delegasi & Roadmap Development (awal → siap testing)

> **REBRAND 2026-11: "Your-Yui" → "Yuika"** (yui = mimpi/唯華 + ka = unggul/香,
> "mimpi yang unggul"). Nama pendek **Yui** dipertahankan (persona maestro, prefix
> `YUI_`, scope `@yuika/*`). Semua kemunculan brand di sumber/docs di-update.

> **Update sesi kernel 2026-11 (agent, branch `dev/p0-kernel`):** **P1-DEL-3 pause/resume
> anak delegasi** (⏸ kartu delegasi; gate di batas iterasi; cancel saat pause tetap
> graceful) · **P1-DEL-1 cap per plan** (`delegation.max_concurrent`; min() dengan cap
> budget; conductor 3, planner 2) · **P0-INF-1 split apps/api** (Fastify :3211 pemilik
> runtime; web pure frontend; 36 route dipindah 1:1; SSE + upload raw ikut) ·
> zod **v3 → v4.6.7**
> (kontrak + core + web + override global; menutup GHSA ReDoS zod, audit prod kini
> **0 vulnerabilities**) · **openai SDK 4.104 → 7.51** (menutup advisory high openai
> 4.55–5.23; adapter streaming API tak berubah) · `zod-to-json-schema` pensiun →
> `z.toJSONSchema(draft-7)` native · `normalizeToolSchema` kini mempertahankan bentuk
> ANGKA exclusiveMin/Max (v4 memancarkannya langsung) · P0-INF-3 pino + traceId per
> turn · P0-INF-4 error taxonomy (`YuiError{kind,code,retryable}` + `SessionErrorEvent`
> bermakna) · P0-CORE-5 contract invariants ✅ (sudah ada di suite CI).
>
> Pasangan `PLAN.md` (mengapa) dan `DEMO-WEEK-1.md` (eksekusi minggu demo).
> **Dokumen ini = sumber kebenaran progres tim.** Update tiap sinkron pagi (15 menit).
> Papan fitur aktif + progres %: `docs/FEATURES.md` (menggantikan ROADMAP-NEXT).
>
> **Cara pakai:**
>
> - Format task: `- [ ] **ID**, deskripsi · *Owner · est · dep*` → Acceptance singkat.
> - Owner: **A** (Dev A / core), **B** (Dev B / web+api), **C** (Dev C / persona+skill+MCP), **S** (semua/bersama).
> - Status: kosong = belum · `[x]` selesai · `~` in-progress · `!` blocked (tulis blocker di bawah task).
> - **Jangan hapus baris.** Est dalam hari-orang (d). Ubah est hanya lewat sinkron pagi.
> - Aturan urutan: task tanpa `dep` boleh diambil bebas; task bertanda `dep: X` menunggu X selesai.
>
> **Update sesi dev (agent):** migrasi pnpm→npm selesai · suite test core 21 test green (loop,
> file-tools, store, delegation, run-command, registry) · fix: SSE dedupe, forwarding approval
> delegation, path-escape prefix bug, bug skillsDir runner, EventDraft distributive, extensionAlias
> webpack, zod v3 API. Yang belum: verifikasi model ASLI (W1-A1/A2 butuh API key) & dry run W4-S1.
>
> **Update sesi dev 2 (branch `dev/w5-polish`):** Orin SVG animasi jadi portrait (W3-B2/C1/B3),
> USER.md stub (W5-C2), test prompt stack frozen (W2-C2), total 24+3 test green.
>
> **Update sesi dev 3:** UI overhaul penuh ala OpenBot (design token netral + aksen tunggal,
> chat tanpa-bubble agent / bubble terang user, steps lipat, empty state per-persona, tab-ready) ·
> fix provider GLM 400/1210 (normalisasi `exclusiveMinimum` boolean di tool schema) ·
> **PLAN v0.4: pilar Studio Proyek** (§13, D14–D17) → task baru di **P1-PRJ**, **P2-FLOW**,
> **P2-STU**. Referensi: `D:\projects\openbot`; pen.dev menyusul di-clone (P2-STU-6).
>
> **Update sesi dev 4:** **pen.dev → Penpot** (pen.dev tidak open source; repo
> `D:\projects\penpot` sedang di-clone, eksplorasi menyusul P2-DSN-1) · **PLAN v0.5**
> (D18–D21): TaskTree & TaskList monitoring (P1-PRJ-7, P2-FLOW-7) · **Dungeon** arena
> latihan persona → skill lifecycle `draft→tested→ready` → assign gating (P1-DUN) ·
> **pipeline desain→kode Penpot** (P2-DSN) · **multi-model per persona** (P1-MDL).
> Detail konsep: PLAN §13.7–13.10.
>
> **Update sesi dev 5 (putusan user):** **Yui Designer masuk roster** (D9 = 7, PLAN §7.4,
> task P1-PER-7) · **Penpot wajib ter-embed di platform** (bukan app terpisah), scope v0
> **ramping tapi flow utuh**: agent buat (fase design) → user lihat live di tab Design →
> develop baca → kode, tanpa keluar platform (tangga embed PLAN §13.9; D18 diperinci).
>
> **Update sesi dev 6 (P2-DSN-1 selesai):** eksplorasi Penpot (`docs/refs/penpot.md`),
> **embed wajib self-host** (CSP `frame-ancestors`, cloud tak bisa di-iframe; §12.15
> terjawab) · v0 = agent via **RPC API** (`update-file` headless) + **iframe share-link
> viewer** (update live) · v1 = **MCP server resmi** (plugin hidup di sesi embedded,
> konstrain “tab aktif” terpenuhi otomatis) · render headless via exporter WASM ·
> OpenAPI spec bawaan (`/api/main/doc`) → client digenerate.
>
> **P1-PRJ-1+2+3+4+5+6+7 & P1-MCP-3 selesai (sesi dev 7):** project first-class (store/REST/roster tasklist/UI drawer), TaskTree dari replay event, **MCP trust gate fail-closed** (`mcp-trust.json` + deny per-tool + audit + connect/disconnect dinamis + panel sidebar) dan **binding MCP project×persona (D17)**, agent Conductor ter-bind memanggil tool filesystem live (audit terisi). 65 test green. Skenario test mandiri: `docs/TEST-SCENARIO-STUDIO-P1.md`.
>
> **DS-1 Design System + fix mapping draf (feedback user: "style makin berantakan & tidak konsisten; kurang suka pure CSS, pakai Tailwind"; + "skill hasil latihan tidak bisa di-mapping, hanya bawaan"; + "tak ada tempat menerima draf"):**
> (1) **Tailwind v4 aktif** (`@tailwindcss/postcss`; theme alias token `--yui-*` → utility semantik `bg-surface/text-muted/border-line/rounded-card/…`, visual paritas; `@import "tailwindcss" source(none)` + `@source` eksplisit karena auto-detection Windows kena EPERM junction AppData → utility hilang diam-diam; cache `.next` lama ikut menipu, nuke saat ganti config). (2) **Bundle komponen global `apps/web/src/components/ui/`**: Button (primary/secondary/ghost/danger + sm/md + active), Chip/ChipToggle/Dot (6 tone), Card/CardHead (surface/raised/inset), Modal (glass, ESC+overlay), Field/TextInput/TextArea/Select, TabList, EmptyState/MetaRow/SectionTitle, barrel `ui/index.ts`. (3) **docs/DESIGN-SYSTEM.md**: prinsip, tabel token→utility, inventaris komponen + contoh, pola layout, do/don't, checklist fitur baru, peta migrasi file. **DungeonView = layar referensi** (Tailwind murni, CSS legacy dungeon dihapus dari globals.css 110k→88k). (4) **Fix draf skill**: `getSkillBindings` kini menyertakan draf (slug+status); tab Mapping Skill punya tombol **"Terima & pasang"** (POST /api/skills accept → attach), self-sufficient, tidak lagi tergantung tab Skill yang hanya muncul saat project aktif (akar keluhan user). Migrasi bertahap file lain tercatat di §7 DS doc (batch 2–4).
>
> **DS-1 lanjutan, migrasi penuh batch 2–4 + Phosphor Icons (feedback user: "migrasikan batch 2 fokus ke UI dulu", "lanjutkan ke batch 3", "selesaikan batch 4", + pakai Phosphor untuk semua ikon):** (1) **batch 2**, ChatView (timeline bubble/gutter, kartu approval/delegasi/reasoning, composer), SettingsModal (ui Modal/Field + tabel metering Tailwind), shell `page.tsx` (sidebar, TabList workspace dengan dot status pulse, dropdown persona glass, StateChip, empty state). (2) **batch 3**, SkillsTab, ProjectPanel (konfirmasi hapus 2-langkah), PersonaPicker (+ galeri bentuk ke ui Modal; kelas `settings-*` pensiun). (3) **batch 4**, TaskDrawer (sesi/roster/papan kanban drag&drop/memori/pohon/Tim+bench), FileTab (tree+viewer+diff berwarna), McpPanel (trust gate+katalog+audit), TeamTree (kanvas pan/zoom tetap; garis penghubung via varian `before:`/`after:` Tailwind), TracePanel (ikon per kind), Markdown (self-contained Tailwind, kelas `.md` dihapus). (4) **`@phosphor-icons/react` = satu-satunya set ikon**, emoji ikon & SVG inline buangan (portret tetap); peta ikon + aturan ukuran di DESIGN-SYSTEM.md §5b. (5) **FIX diam-diam**: token `--radius-pill:999px` ditambahkan, `rounded-pill` dipakai sejak batch 2 tapi utility-nya tak pernah ada (chip/dot/budget-bar tampil kotak). (6) **globals.css 1100+ → 441 baris**, hanya token `@theme`, keyframes animasi, 4 `@utility` (glass-panel/msg-in/caret-blink/typing-dot), `.chat-empty` (PersonaPortrait) & scrollbar yang tersisa; **nol kelas komponen legacy**. 227 core hijau tiap batch; verifikasi dev fresh `.next` (utility ter-generate, page 200). Batch 2=`db7b07e` · 3=`f6cb5c0` · 4=`a761d6e`. **PersonaOrbit (feedback user: kartu persona floating sederhana, maskot+nama saja, deskripsi tampil di pusat saat hover): `PersonaGrid` → orbit elips dengan animasi `@utility float-yui`; pusat = maskot 92px + nama + deskripsi + badge level; klik kartu tetap memulai sesi.** **Retrofit (feedback user): maskot pusat = `OrinPortrait` INTERAKTIF (mata ikut kursor + klik), maskot statis tersendiri dihapus, halaman utama = konstelasi saja.** **Dekorasi orbit (feedback user "terlalu sepi, floating tak terlihat"): elips putus-putus tepat di jalur kartu + ring dalam + glow aksen di belakang maskot; float diperkuat (±5px) dengan bayangan yang ikut bernapas di keyframes `yui-float`, kartu settle `shadow-card`→`shadow-pop` saat hover.** **Retrofit radius (feedback user "kurang suka pill button, jadikan kotak radius tumpul"): semua TOMBOL (ui Button, ChipToggle, toggle approval/skill/material) → `rounded-md2` 8px; badge/bar progress/dot pasif tetap kapsul.**
>
> **Alias persona legendaris (keputusan user 2026-11):** nama tampilan 8 persona diganti konsep "tokoh + Yui", Conductor→**Maestro**, Planner→**Liebert**, Analyst→**Sherlock**, Scholar→**Einstein**, Scribe→**Poe**, Coder→**Hiro**, Designer→**Picasso**, Operator→**Neo**. Sumber nama resmi tetap `persona.yaml`; ID teknis `yui-*` TIDAK berubah (binding/roster/sesi lama aman). Baru: `packages/core/src/personas/names.ts` (`PERSONA_ALIAS` + `personaDisplayName`) menggantikan derivasi `Yui ${short}` di loop.ts & memory-tools.ts; web PERSONA_NAME map + label bench/Dungeon kini strip sufiks " Yui". Fixture 5 file test core ikut diganti. Docs aktif (PLAN/TEST-PLAN/TEST-GRAND-TOUR) di-update; TASKS historis tidak disentuh. 227 hijau.
>
> **Toast global react-hot-toast (feedback user: feedback success/error harus popup rapi & profesional):** baru `ui/toast.tsx` (`YuiToaster` top-center bertema token yui + Phosphor Check/Warning; helper `toastOk`/`toastErr`) di-mount di layout; **barrel ui/index.ts kini "use client"** (insiden: server layout menyeret surface.tsx bermasalah useEffect). Konversi banner err/flash inline → toast di SettingsModal (simpan provider), ProjectPanel (create/delete), FileTab (upload/load), McpPanel (trust/retry/install/uninstall/uv + toast sukses), SkillsTab (eval/save/accept/reject), DungeonView (skill ops + misi + run + upload + delete), TaskDrawer (memori simpan). Nol banner err inline tersisa.
>
> **Polish dev-10 #3 (feedback user: approval mengganggu + scope dungeon + form modal):** (1) **mode approval "auto"**, chip ⚡ di atas composer (persist `approval-mode.json`, survive restart; global lintas sesi & delegasi): `write_file` & `run_command` disetujui otomatis dengan event `approval.resolved` jujur (traceable, tanpa kartu menggantung), menghapus titik nyeri "approval kedaluwarsa → proses terasa stuck"; tool lain (MCP/dst.) tetap minta kartu; REST `GET/PUT /api/settings/approval`. (2) **hint aktivasi skill** di tab Skill: skill baru langsung tersimpan & bisa dijalankan via `skills_list`/`skill_view` di sesi berjalan, tapi diperkenalkan di prompt hanya pada **sesi baru** (prompt sesi beku by design, invariant P0-CORE-5). (3) **ruangan dungeon keluar dari daftar card project** (scope berbeda), riwayat sesi latihan kini tab **"Riwayat"** di menu Dungeon (semua run semua misi + tombol "Buka sesi" → buka ruangan sebagai workspace). (4) **form buat latihan baru → popup modal** (daftar misi tetap terlihat). +2 test (mode auto). 223 core hijau.
>
> **Fix performa dev-10 (laporan user "task sederhana 30 menit, jauh lebih lambat dari harness lain")**, diagnosis data `p_1b7017c5` (Hiori Florist): 41.5 menit wall, **39.1 menit (94%) = waktu provider**, BUKAN orkestrasi delegasi/UI/DB (semua tool call < 1 dtk). Tiga akar + fix: (1) **`reasoning_content` GLM dibuang adapter**, 42k token pikiran per call tak terlihat → UI seperti mati menit-lamanya → kini di-stream sebagai `reasoning.delta` (UI: blok 💭 kolaps-able); (2) **prompt membengkak 4.7k→3 0k token** karena isi file terkirim ulang penuh tiap iterasi → `slimHistory` diet prompt view-only (payload tool lama diarsipkan, pesan terbaru utuh); (3) **kartu delegasi statis** selama anak bekerja → `delegation.delta` feed live (teks/pikiran/tool anak streaming di kartu parent); plus **Trace tab polling 3 dtk → realtime** (refetch debounce saat event SSE, tanpa polling). +5 test. Catatan: sisa latensi = karakter model (output reasoning besar di glm-5), opsi reasoning effort/config model menyusul bersama multi-model P1-MDL.
>
> **Polish sesi dev 8 (feedback user):** resume percakapan project (klik project = buka sesi terbaru via replay SSE, riwayat sesi + tombol sesi baru), UX project lead (PersonaPicker keluar dari sidebar; Conductor lead otomatis, persona via kartu tengah/dropdown header, composer aktif di state kosong), **panel proyek = bagian utama shell** (pola IDE: sidebar | chat | panel 520px, toggle layar penuh) dengan **tab Tasklist | Tim (org-chart struktur delegasi live: lead + anak delegasi + bench roster) | Pohon (TaskTree nested) | Roster | Sesi**, **tracing performa `[yui:trace]`** (durasi provider per iterasi / tool / menunggu approval / delegasi, diagnosis "landing page 15 menit"; `YUI_TRACE=0` untuk matikan), approval **"Setujui & ingat"** per sesi (loop di-cache per sesi) + file policy `code|docs|reports` bebas-approval (kode produk mendarat di `code/`, bukan `reports/`). Lanjut: analisis hasil tracing → optimasi loop (P0-CORE-3/4), P1-MCP-1, P2-FLOW-7.
>
> **Sesi dev 9 (Studio OS shell + kanban + katalog MCP + memory loop):** shell final = **satu area konten dengan tab bar** (`Chat | Tim | Papan | Pohon | Roster | Sesi | Memori`), chat jadi tab pertama, bukan split dua panel; dot live di tab (agent bekerja / delegasi berjalan). **P2-FLOW-7 v0**: tab Papan = kanban 4 kolom drag&drop HTML5 (tanpa lib) → PATCH status, kartu subtask+assignee+artefak, auto-refresh saat `todo_*`. **P1-MCP-1**: katalog 20 server kurasi (`packages/core/src/mcp/catalog.ts`) + UI install/uninstall di panel MCP (form env untuk API key, badge risiko, pencarian; `POST/DELETE /api/mcp/install`, `GET /api/mcp/catalog`), install hanya menulis deklarasi ke `mcp.json`, **tetap fail-closed**: harus Trust dulu sebelum terhubung. **P1-MEM-1**: USER.md/MEMORY.md manager + tool `memory_append` + tab Memori (editor); catatan di-inject ke system prompt sesi baru (USER.md yang dulu ditulis-tak-dibaca kini dibaca). **P1-MEM-2**: learn nudge pasca-task, aux call ringan pasca-turn ber-tool → 0/1 catatan via memory_append + event `memory.noted` (chip di chat). Sesi delegasi anak kini mewarisi projectId parent. **Fix katalog (feedback test user)**: 4 command server salah-diverifikasi registry (fetch→`@kazuph/mcp-fetch`, git→uvx, sqlite→`mcp-server-sqlite-npx`, time tetap uvx); field `runtime`+`setupNote` (badge "Python/uvx" + hint). **Dukungan uv end-to-end**: deteksi otomatis (`mcp/uv.ts`, PATH + fallback path absolut `%USERPROFILE%\.local\bin`, cache 30 dtk), tombol **Install uv** satu-klik (installer resmi astral.sh, konfirmasi eksplisit UI, REST `GET/POST /api/mcp/runtime`), connect `uvx` otomatis pakai path absolut → **tanpa restart dev server**; baris server Python disable "Butuh uv" bila belum ada. +2 test uv. **Konsistensi desain (feedback user "seirama dengan chat")**: FIX BUG token `--yui-space-5` tak terdefinisi (semua padding pane & modal jadi 0 → konten terpinggir), **form kit global** (semua input/select/textarea satu DNA composer, hapus 5 styling duplikat), **glass ala macOS** untuk modal Pengaturan + dropdown persona (disetujui user). **Robustness (trace user)**: routing artefak kode (`.html` dll di `reports/` → `code/`, fix "landing page mendarat di reports"), provider timeout+retry, budget graceful, guard repetisi. +22 test total sesi. **Polish (feedback user): menu ⚙ Pengaturan** (modal: nav seksi + lebar), panel MCP pindah dari dasar sidebar (sesak) ke seksi "MCP & Tools"; seksi baru **"Provider & Model"**: base URL / API key (password, kosong=keep, tak pernah dikirim balik, hanya 4 digit terakhir) / model utama / fallback, **swap panas** (provider baru in-memory + `.env` diperbarui via `updateEnvFile` + loopCache dikosongkan; delegateDeps di-mutasi via getter), REST `GET/PUT /api/settings/provider`; +3 test env-file. Catatan: fitur core butuh **restart dev server**.
>
> **Update sesi dev 7 (maskot v4):** `OrinPortrait` rewrite ke **Orin v4** (docs/Orin v4,
> Pilih Maskot): satu rig mata untuk semua bentuk, identitas persona = bentuk,
> conductor=bola #F2620F, scholar=awan #F5A00A, scribe=tetes #2B8CF0, coder=kotak #12D1A0,
> designer=segitiga #F0278E (`orinShapes.tsx` dipakai portrait + PersonaFace mini) ·
> mapping state baru: working→speaking (halo), awaiting_input→listening (mata besar) ·
> typecheck 3/3, 28 test green, build ✓. Siap Rive: satu .riv, input `shape` 0–4.

## Peta Fase & Gerbang

| Fase      | Isi                                                                                                  | Durai (3 dev) | Gerbang keluar                                |
| --------- | ---------------------------------------------------------------------------------------------------- | ------------- | --------------------------------------------- |
| **W0–W7** | Demo internal (vertical slice)                                                                       | 1 minggu      | **G-DEMO**, demo 8 menit lulus                |
| **P0**    | Kernel penuh, bayar utang demo                                                                       | ±3 minggu     | **G-P0**, kernel production-grade             |
| **P1**    | MCP penuh · memory loop · delegation penuh · persona v1 · credits v1 · **portal link (P1-PRT, D23)** | ±9 minggu     | **G-ALPHA, SIAP TESTING #1 (internal alpha)** |
| **P2**    | Mobile (remote via relay) · desktop host/remote · curator · cron · kanban · KB · vault · billing v2  | ±10 minggu    | **G-BETA, SIAP TESTING #2 (closed beta)**     |
| **P3**    | Marketplace · teams · voice · self-host                                                              | ±3–4 bulan    | G-P3                                          |
| **P4**    | Workflow builder · eval · enterprise                                                                 | berkelanjutan | ,                                             |

> **Peta BATCH fitur utuh** (pengelompokkan task → fitur bisa didemokan; urutan eksekusi + acceptance per batch): lihat **docs/BATCHES.md**, sumber rencana batch; file ini tetap sumber status per task.
>
> **Track Studio (v0.4–v0.5, PLAN §13):** P1-PRJ + P1-DUN + P1-MDL numpang di P1;
> P2-FLOW + P2-STU + P2-DSN numpang di P2. Gerbang tambahan masuk G-BETA. UI hasil
> sesi dev 3 sudah tab-ready.

---

## W0, Pra-Demo (Hari 0, sebelum Senin)

- [ ] **W0-1** Pilih & uji model tool-calling (2–3 kandidat, prompt dengan 2 tool call berantai) · _S · 0.5d_ → keputusan model + catat latency; kunci di `.env` `YUI_MODEL`
- [ ] **W0-2** Siapkan 2 API key provider (utama + cadangan) & budget demo · _A · 0.25d_ → `.env` lokal tiap dev valid
- [ ] **W0-3** Review scaffold ini bersama: struktur, kontrak, pembagian A/B/C · _S · 0.5d_ → tiap dev paham jalur kodenya; catat pertanyaan
- [ ] **W0-4** `npm install && npm run dev` jalan di 3 mesin (Windows/mac/linux) · _S · 0.25d_ → chat streaming dummy muncul di `localhost:3000`
- [ ] **W0-5** Bagi peran final & blok kalender fokus (2× 3 jam/hari tanpa meeting) · _S · 0.1d_

## W1 (Senin), Fondasi & walking skeleton

_Exit: chat web streaming balasan LLM + persona picker tampil 4 persona._

- [ ] **W1-A1** Finalisasi `ProviderAdapter` + `OpenAICompatProvider` streaming (scaffold → uji dgn model asli) · _A · 0.5d_ → stream 200 token tampil tanpa error
- [ ] **W1-A2** `AgentLoop` v1 tanpa tools: user → stream → assistant → persist · _A · 1d · dep W1-A1_ → turn tunggal hijau end-to-end
- [x] **W1-A3** Vitest loop vs fake provider (stream, final, append-only) · _A · 0.5d · dep W1-A2_ → `npm test` green, _verif: `loop.test.ts` (happy path, 2-round tool, error provider)_
- [ ] **W1-B1** Bekukan penamaan kontrak (review `packages/contracts`, tambah field bila kurang, SEKALI) · _B · 0.25d_ → tidak ada rename event setelah hari ini
- [ ] **W1-B2** Route `POST /api/sessions` + `GET /api/personas` tersambung runtime · _B · 0.5d · dep W0-4_ → Postman/insomnia OK
- [ ] **W1-B3** Chat shell + SSE route live (tanpa replay dulu) · _B · 1d · dep W1-B2_ → delta teks streaming di UI
- [ ] **W1-C1** Persona loader + 4 persona seed final (teks) · _C · 0.5d_ → `GET /api/personas` 4 entri tervalidasi
- [x] **W1-C2** Skill loader + 5 skill seed (lint manual: desc ≤60 char) · _C · 0.5d_ → semua SKILL.md parse tanpa error, _verif: 5/5 parse via delegation test (loader melempar bila rusak)_
- [ ] **W1-C3** PersonaPicker UI (kartu + pilih → buat sesi) · _C · 0.5d · dep W1-B2_ → klik persona → sessionId

## W2 (Selasa), Registry & tools

_Exit: agent baca/tulis file & fetch URL; memilih & membaca skill sesuai tugas._

- [x] **W2-A1** Registry dispatch + validasi zod + approval gate (sudah di scaffold, uji + polish) · _A · 0.5d_ → `registry.test.ts` green
- [x] **W2-A2** File tools (read/write/list) + path safety test (path escape ditolak) · _A · 0.5d · dep W2-A1_ → unit test escape case green, _verif: `file-tools.test.ts`; fix prefix-escape (`ws` vs `ws-evil`) + regression test_
- [ ] **W2-A3** `web_fetch` + truncation + timeout · _A · 0.5d_ → URL nyata → teks bersih
- [x] **W2-A4** Multi-round tool calls di loop (tool*calls → results → iterasi) · \_A · 1d · dep W2-A1* → scenario "list lalu baca file" 2 round sukses, _verif: `loop.test.ts` 2-round chained (fake provider)_
- [ ] **W2-B1** Tool activity feed UI (tool.call/result inline) · _B · 0.5d · dep W1-B3_ → tiap call terlihat real-time
- [x] **W2-B2** Session store append-only + replay `?since=` + events route · _B · 1d_ → refresh → feed ter-replay, _verif: `store.test.ts` (id monotonic, since eksklusif, frozen prompt); SSE route kini dedupe by id_
- [ ] **W2-C1** `skills_list`/`skill_view` tools · _C · 0.5d_ → agent bisa memuat skill web-research
- [x] **W2-C2** Prompt stack frozen per sesi ([core][persona][skills index]) · _C · 0.5d · dep W1-C1_ → system*prompt tersimpan di sessions; test: prompt tidak berubah saat config berubah, \_verif: `prompt-stack.test.ts` (frozen + sesi baru baca config baru)*

## W3 (Rabu), Approval + ekspresi + persona UX

_Exit: ekspresi reaktif 7 state; approval inline end-to-end; persona → sesi baru._

- [x] **W3-A1** Approval engine wiring loop (pause/resume turn) + approvalPolicy file tools · _A · 1d_ → write di luar reports/ mem-pause turn sampai user jawab, _verif: `delegation.test.ts` (approve → file jadi; deny → dibatalkan)_
- [x] **W3-A2** `run_command` allowlist + selalu approval · _A · 0.5d_ → `node -v` jalan setelah approve; tolak = tool error, _verif: `run-command.test.ts`_
- [ ] **W3-B1** ApprovalCard UI (setujui/tolak → POST) · _B · 0.5d · dep W3-A1_ → klik setujui melanjutkan turn
- [x] **W3-B2** `PersonaPortrait` mapping `persona.state` (fallback CSS scaffold) · _B · 0.5d_ → 7 state visual berbeda & reaktif, _verif: Orin SVG animasi (rig dari docs/Orin v2); tint per persona; Rive menyusul P1-PER-2_
- [x] **W3-B3** Persona picker → sesi baru bersih (reset state client) · _B · 0.25d_, _verif: `pick()` reset items/personaState/lastEventId/openAssistant_
- [x] **W3-C1** Integrasi Rive placeholder (file komunitas / blob), **timebox 3 jam** · _C · 0.5d_ → `.riv` termuat via `@rive-app/react-canvas` ATAU fallback CSS tetap (keputusan tercatat), _keputusan: fallback = Orin SVG animasi (rig & keyframe final dari `docs/Orin v2`); .riv dibangun di P1-PER-2 dengan hirarki bone identik_
- [ ] **W3-C2** Persona.yaml final 4 persona + deskripsi UX (≤60 char) · _C · 0.25d_

## W4 (Kamis), Delegation & MCP

_Exit: skenario penuh §2 jalan kasar end-to-end._

- [x] **W4-A1** `delegate_task` + child runner (persona anak, toolset anak minus delegate*task) · \_A · 1.5d · dep W2-A4* → Conductor → Scholar jalan, ringkasan kembali, _verif fake provider; fix bug skillsDir (dulu crash saat spawn anak); real-model E2E menyusul W4-S1_
- [x] **W4-A2** Events delegation.* (started/progress/done) ke stream parent + sesi anak tersimpan · *A · 0.5d · dep W4-A1*, *verif: `delegation.test.ts`; + forwarding approval anak → parent (blocker skenario §2 langkah 6)\*
- [ ] **W4-B1** DelegationCard UI (kartu persona anak + progress + summary) · _B · 1d · dep W4-A2_ → progres anak live di parent
- [ ] **W4-B2** Resume/replay stabil (refresh saat turn jalan; reconnect SSE) · _B · 0.5d · dep W2-B2_
- [ ] **W4-C1** MCP client stdio + register prefix `mcp__` (scaffold → uji `server-fetch`) · _C · 1d_ → tool `mcp__fetch__fetch` terpanggil agent
- [ ] **W4-C2** `server-filesystem` scoped `workspace/reports` + config `mcp.json` · _C · 0.5d · dep W4-C1_
- [ ] **W4-S1** Dry run kasar skenario penuh + daftar bug P0 · _S · 0.5d_

## W5 (Jumat), Integrasi, tuning, polish

_Exit: skenario lulus 2× berturut tanpa intervensi manual._

- [ ] **W5-S1** Triage bug P0/P1 (papan kasar di file/note) · _S · 0.25d_
- [ ] **W5-A1** Fix P0 core (race SSE→store, error provider → session.error bersih) · _A · 1d_
- [ ] **W5-B1** Polish UI (dark theme konsisten, empty/error state, layout) · _B · 1d_
- [ ] **W5-C1** **Prompt iteration Conductor** (3 varian, uji blind 5 prompt beda) · _C · 1d_ → dekomposisi+delegasi konsisten ≥4/5
- [x] **W5-C2** USER.md stub (append 1 catatan preferensi per sesi, label preview) · _C · 0.25d_, _verif: `prompt-stack.test.ts` + smoke API; loop belajar sungguhan = P1-MEM_

## W6 (Sabtu), Dry run & rekam

- [ ] **W6-S1** Dry run penuh 2× + rekam video backup (layar+audio) · _S · 1d_
- [ ] **W6-S2** Freeze scope 12.00, setelah itu hanya P0/P1 · _S_
- [ ] **W6-S3** Tulis `docs/demo-runbook.md` (klik-by-klik + fallback) · _S · 0.25d_

## W7 (Minggu), Rehearsal & buffer

- [ ] **W7-S1** Rehearsal di perangkat & jaringan demo sebenarnya · _S · 0.5d_
- [ ] **W7-S2** Siapkan: key cadangan aktif, `YUI_MODEL_FALLBACK`, DB fresh, `workspace/reports` bersih, laptop+video cadangan · _S · 0.25d_
- [ ] **W7-S3** BUFFER 100% (tanpa fitur baru) · _S · sisa hari_

## G-DEMO, Gerbang Demo (definisi selesai W)

- [ ] Chat streaming dari provider OpenAI-compatible
- [ ] Persona picker → sesi baru; 4 persona tampil
- [ ] Ekspresi bereaksi ≥5 state nyata
- [ ] Agent memuat skill via `skills_list`→`skill_view` dan mengikutinya
- [ ] ≥1 tool MCP dipanggil sukses
- [ ] Conductor mendekomposisi & mendelegasikan ke ≥2 persona; progress+ringkasan tampil
- [ ] Approval inline; approve lanjut, deny dihormati
- [ ] Refresh → resume via replay; pertanyaan lanjutan dijawab dari konteks
- [ ] Semua tipe UI dari `@yuika/contracts` (grep tipe tangan = 0)
- [ ] Video backup tersimpan

---

## P0, Kernel penuh: bayar utang demo (±3 minggu)

> **AUDIT STATUS dev-10** (menjawab "kenapa P0/P1 belum semua ✅"), item dicheck HANYA
> bila scope penuhnya selesai; belum ✅ = salah satu dari ini, SEMUA masih relevan
> (tidak ada yang usang):
> **(a) butuh resource eksternal**, P1-CRED-5 (Stripe) · P1-CRED-6 (tagihan provider
> nyata) · P1-INF-5 (VPS/domain) · P1-DEL-2 (web push) · P1-PER-1/2/3 (aset Rive
> artist) · P1-PER-5 (penguji manusia, bisa Anda) · P0-INF-5/6 (infra docker/CI).
> **(b) menunggu fondasi**, P0-SEC-1 sandbox container → membuka P1-MCP-4 + sisa
> P0-SEC-3 · P0-DATA-1 Postgres
> (dep P0-INF-5) → P0-DATA-2 retention · P1-MCP-2 OAuth (menyusul server OAuth-capable:
> Penpot/Figma di P2-DSN) · P1-INF-1 auth (desain tenant, pasca-demo).
> P0-DEL-2 steering ✅ SELESAI 2026-11 (cancel/steer/cascade + UI kartu delegasi).
> **(c) di antrean, bisa dikerjakan kapan saja**, P0-INF-3/4 ·
> P0-QA-1/2 · P1-MCP-5 · P1-DEL-1 (parsial: cap paralel
> dinamis via budget CRED-3 + consult paralel sudah jalan; sisa config per-plan).
>
> Tujuan: kernel production-grade. Grep `DEMO-SHORTCUT` di repo = daftar utang.

### P0-INF (infra & arsitektur)

- [x] **P0-INF-1** Split `apps/api` (service terpisah Fastify), core keluar dari proses Next.js · _A · 2d_, ✅ 2026-11: workspace `apps/api` (fastify 5, MIT) memegang `YuiRuntime` (singleton globalThis + env-boot .env root, port `YUI_API_PORT` default 3211); SEMUA 36 route Next dipindah 1:1 (path `/api/…` tak berubah) termasuk SSE stream (`reply.hijack` + Last-Event-Id) & upload raw (catch-all buffer parser); zod error → 400 `{error}`; CORS reflect origin; graceful shutdown (dispose runtime → MCP stdio tidak zombie); web = pure frontend, `lib/api.ts` (`NEXT_PUBLIC_API_BASE`) membungkus SEMUA fetch/EventSource, `app/api/**` + `lib/runtime.ts` DIHAPUS, sisa satu subpath pure `@yuika/core/project/diff` (diff viewer, tanpa runtime); turbo `dev` menjalankan web+api paralel; +7 REST contract test (`fastify.inject` + fake runtime). Mengapa split: (1) HMR Next dulu me-clone runtime tiap recompile ( QUIRK dev-10, zombie MCP, spam reconnect; komentar lib/runtime.ts lama), (2) jalur P0-INF-5 Docker/P0-DATA-1 Postgres/P1-INF-1 auth butuh proses yang bisa di-scale & di-deploy terpisah dari renderer SSR, (3) pintu SDK/OpenAPI + P0-QA-1 E2E.
- [x] **P0-INF-2** Konfigurasi terpusat (env module + validasi zod + fail-fast) · _A · 0.5d_, ✅ v0 dev-10: `core/env.ts`, satu modul env tervalidasi zod (fail-fast saat modul dimuat: nilai rusak → error jelas, bukan NaN diam-diam); dipakai loop/provider/approval/compress; +`YUI_MAX_ITER_HARDCORE` (hardcore cap 64) & `YUI_PROVIDER_TIMEOUT_MS` default 5 mnt (fix 2026-11)
- [x] **P0-INF-3** Logging terstruktur (pino) + `traceId` per turn ter-propagasi ke semua event/log · _B · 1d_, ✅ v0 2026-11: `core/logger.ts`, SATU pino root di-cache globalThis (HMR/vitest-safe), JSON-lines stdout; level via `YUI_LOG_LEVEL` (default: debug saat YUI_TRACE aktif, info selain itu, warn di bawah vitest); **child logger per turn** di `loop.runTurn`, traceId(=turnId)+sessionId+persona menempel otomatis di semua log turn; milestone terstruktur: turn started/finished (ms,iters,model,tools), cancelled, fallback aktif, budget, tool error, kompresi; semua `console.log/warn` core (runtime heal/MCP, delegation, skills loader, `[yui:trace]` loop) dimigrasi ke pino; baris trace lama jadi `logger.debug` bermakna (YUI_TRACE=0 tetap mematikan). +`YUI_LOG_LEVEL`/`YUI_TRACE` di .env.example
- [x] **P0-INF-4** Error taxonomy konsisten (provider/tool/internal + kode) · _A · 1d_, ✅ v0 2026-11: `core/errors.ts`, `YuiError{kind,code,retryable}` + `classifyError(err, fallbackKind)`: errno jaringan/undici→`PROVIDER_NETWORK`(retryable), HTTP 408/429/5xx→`PROVIDER_TIMEOUT/RATE_LIMIT/HTTP`(retryable), 401/403→`PROVIDER_AUTH`, AbortError→kind `abort` (bukan error), fallback tool→`TOOL_EXEC/TOOL_NOT_FOUND`, mcp→`MCP_DISCONNECTED`, unknown→`INTERNAL`; idempoten terhadap YuiError. `SessionErrorEvent` (contracts) membawa `kind`+`code` opsional (backward-compat); loop provider-catch & budget-path mengisi taxonomy; sisa penerapan menyusul bersama P0-INF-1 (REST handler)
- [x] **P0-INF-5** Docker compose dev (web+api+db) + README update · _B · 1d_, ✅ v0 2026-11: `Dockerfile` multi-stage dua target, `web` = Next.js **standalone** (`NEXT_OUTPUT_STANDALONE=1`, bundle minimal; `NEXT_PUBLIC_API_BASE` bake-time dari sudut browser) & `api` = Fastify + @yuika/core via **tsx** (exports core menunjuk src/\*.ts); base `node:24-bookworm-slim` (glibc, prebuilt better-sqlite3); uv (binary tunggal) untuk MCP server uvx; data user di **volume /data** (`YUI_DB_PATH`/`YUI_WORKSPACE_DIR`, sqlite + workspace persist antar rebuild, tanpa bake secrets: .env via `env_file` compose); `YUI_API_HOST=0.0.0.0` di container; healthcheck `node -e fetch` → web `depends_on: service_healthy`; `docker-compose.yml` + `docker-compose.smoke.yml` (port terisolasi utk verifikasi). Terverifikasi: build 2 image, up, API 200 + PAGE 200 + SSE 200 + `NEXT_PUBLIC_API_BASE` ter-bake di chunk + `/data/demo.db` terbentuk di volume + MCP trust gate aktif (tidak spawn sebelum trust). Sisa v1: prune prod-deps per target (image api kini bawa deps web ~gemuk), multi-arch (arm64), compose profile postgres saat P0-DATA-1.
- [x] **P0-INF-6** CI: lint+typecheck+test di PR (GitHub Actions), turbo cache · _B · 1d_, ✅ v0 dev-10: `.github/workflows/ci.yml`, push (main/dev/\*\*) + PR, Node 24 + npm cache, turbo typecheck+test+lint dengan cache `.turbo` antar-run (actions/cache) + concurrency cancel; verifikasi penuh menunggu repo di-push ke GitHub (remote belum di-set), jadi bagian gerbang G-P0 saat itu

### P0-SEC (sandbox & keamanan)

- [x] **P0-SEC-1** Sandbox container untuk `run_command` (Docker exec, resource cap, timeout, network default-deny) · _A · 3d · dep P0-INF-5_ → perintah berjalan di container sekali-pakai; egress diblokir default, ✅ 2026-11: `tools/sandbox.ts` `runInSandbox()`, docker `--rm --network none --memory 512m --cpus 1 --pids-limit 128 --cap-drop ALL --security-opt no-new-privileges --read-only --tmpfs /tmp:rw,noexec -v <ws>:/workspace:rw`; timeout → `docker kill`; `YUI_SANDBOX=auto|docker|off` (auto fallback lokal + note "TANPA isolasi", docker fail-closed); approval tetap wajib (defense-in-depth); +13 unit test + 5 integrasi nyata (`YUI_SANDBOX_IT=1`, egress blocked, EROFS rootfs, timeout kill) hijau di image node:24-bookworm-slim
- [x] **P0-SEC-2** Redaction secrets dari log & tool result (pola `redact` Hermes) · _B · 1d_ → test: key menyamar di semua jalur output, ✅ v0 dev-10: `core/redact.ts`, modul tunggal `redactSecrets()` (pola token vendor: sk-/ghp\_/xox/AKIA/AIza/glpat/JWT/PEM/Bearer + assignment eksplisit `KEY=…`/`"secret": …`, fail-closed, idempotent); dipasang di 3 vektor bocor menuju konteks agent: stdout/stderr/err `run_command`, `read_file` content, baris hasil `search_files`; +4 test (vendor token, assignment, no-false-positive teks normal, PEM utuh); INPUT write_file TIDAK di-redact (isi memang dimaksudkan)
- [x] **P0-SEC-3** Path policy ketat + workspace isolation test suite · _A · 1d_, ✅ v0 dev-10 (terserap P1-PRJ-2): `safeProjectPath` anti-traversal jadi SATU gerbang semua akses file project (`code/../../escape` → throw, `../../etc/passwd` → ditolak; test `project-files.test.ts` + `file-tools.test.ts`); scope file tools & run_command dibatasi root project via `projectRoot()`. Sisa scope task ini (isolasi prosus-level/network) pindah ke P0-SEC-1 sandbox container
- [x] **P0-SEC-4** Approval timeout + auto-deny policy (ganti shortcut no-deadline) · _A · 0.5d_, ✅ v0 dev-10: `ApprovalEngine.expire()`, deadline `YUI_APPROVAL_TIMEOUT_MS` (default 5 mnt, 0=off utk test; timer `unref`), lewat deadline → settle DB "expired" + event `approval.expired` (bentuk sama dgn boot-heal restart) + resolve FALSE (fail-closed, turn lanjut, tool ditolak, tidak menggantung); jawab tepat waktu → `clearTimeout` (tanpa expiry ganda); +3 test (auto-deny, resolve-tepat-waktu, off)

### P0-DATA (persistence)

- [x] **P0-DATA-1** Migrasi SQLite → Postgres (Drizzle): sessions/messages/events/jobs + migration script · _B · 2d · dep P0-INF-5_, ✅ 2026-11: driver **swappable** `YUI_DB_DRIVER=sqlite|postgres` (sqlite default, zero-config desktop/dev). Ekstrak **`ISessionStore`** (27 metode sinkron, kontrak tunggal; `SessionStore` better-sqlite3 implements-nya; 12 call site ganti type). PG = `session/pg-session.ts` (postgres.js, DDL idempotent auto-migrate: 8 tabel + 4 sequence, id/ts float8, bigint → string dicegah, ILIKE/`= ANY`/`ON CONFLICT` pengganti dialek SQLite, `sql.begin` utk arsip+delete) + `pg-worker.ts`/`pg-bridge.ts` (**sync-bridge worker-thread**: main blokir `Atomics.wait` pada growable SharedArrayBuffer 1MB→128MB, paritas semantik better-sqlite3, NOL perubahan call site & test; paket `postgres` hidup hanya di worker, bundle web bersih; execArgv diwarisi → tsx loader jalan). Factory `createSessionStore()`; env `DATABASE_URL` (superRefine fail-fast saat postgres). **Deviasi Drizzle**: postgres.js + SQL hand-written (~40 query UNION arsip/EXCEPT heal sudah hand-tuned; Drizzle menambah abstraksi tanpa fitur baru, dicatat sbg keputusan). `scripts/migrate-sqlite-to-pg.mjs`: salin 8 tabel `ON CONFLICT DO NOTHING` (idempoten, id tak berubah → replay SSE aman) + `setval` sequences; teruji dgn data smoke nyata (2 sesi/46 events/1 job; run ulang = 0 baris). Compose profile `postgres` (db :5545 + api-pg :3213 + web-pg :3003). Fix bonus: SQLite `deleteProjectSessions` kini bersihkan `events_archive` (paritas PG). Verifikasi: 19 asersi async driver + sync-bridge + api full-stack live (create session REST → events → heal) di PG 17 container. **Follow-up**: store project/memory/skills masih SQLite (split-brain v1, konsolidasi menyusul); pgvector (P2); batch COPY utk data sangat besar; async-native store (hapus bridge) saat P2.
- [x] **P0-DATA-2** Retention & housekeeping (events > N hari → arsip) · _B · 1d · dep P0-DATA-1_ → ✅ 2026-11: `events_archive` (SQLite), `store.archiveOldEvents(retentionDays)` pindahkan events sesi **dingin** (MAX(ts) < cutoff) ke arsip dalam SATU transaksi (idempoten: `INSERT OR IGNORE` + delete); semua bacaan (getEvents replay, growth `personaDoneTurnCounts`, `listProjectSessions` lastEventId/ts) di-**UNION** dengan arsip → identitas & urutan id tak berubah (SSE replay/reconnect aman); sesi **turn gantung** di-skip (logika = `findInterruptedTurns`, milik boot-heal); trigger: boot (setelah heal) + interval 24 jam (unref) + `POST /api/settings/housekeeping`; `YUI_EVENTS_RETENTION_DAYS` (default 30, `0` = mati, fail-fast zod env.ts); +6 test (`packages/core/src/__tests__/housekeeping.test.ts`, arsip lengkap/union, sesi aktif tak disentuh, 0=no-op, gantung di-skip, growth tetap benar, lastEventId tetap benar)
- [x] **P0-DATA-3** Approval pending persist (survive restart, ganti Map in-process) · _A · 1d_ → ✅ dev-10: tabel `approvals` + `approval_memory` (SQLite), request pending tercatat; restart → sweep `expirePendingApprovals()` menandai **expired** + event `approval.expired` (kartu UI “Kedaluwarsa, server direstart”, bukan 404); **“Setujui & ingat” lintas restart** (dimuat ulang per engine); live promise tetap in-process (turn mati bersama proses, resume turn = pekerjaan P1)

### P0-CORE (loop robustness)

- [x] **P0-CORE-1** AbortSignal end-to-end: cancel turn dari UI (interrupt & redirect) · _A · 2d_ → tombol stop bekerja < 500ms, ✅ v0 sesi dev 10 (`f429e8d`): AbortController per sesi di runtime → signal ke provider (OpenAI SDK abort HTTP in-flight, tak menunggu timeout 120 dtk) + loop checks (awal iterasi / catch provider = abort bukan error / antar tool round); keluar **graceful**, parsial tersimpan + catatan "turn dibatalkan user" + event `turn.cancelled` + persona idle; REST `/api/sessions/:id/cancel`; tombol ■ di composer. ~~Sisa: propagasi ke sesi anak delegasi~~ ✅ LUNAS via P0-DEL-2 (2026-11): cancelTurn parent kini CASCADE ke semua anak delegasi turn itu
- [x] **P0-CORE-2** Provider retry + fallback model (`YUI_MODEL_FALLBACK`) + cooldown · _A · 1.5d_ → provider mati → fallback jalan otomatis, ✦ parsial sesi dev 9 (timeout 120 dtk + retry transien ×2); ✅ **penuh sesi dev 10** (`43387b5`): loop attempt-chain primary → fallback SEKALI (fallback sukses → iterasi lanjut di fallback, jangan bolak-balik), `markUnhealthy` → cooldown 5 mnt (resolve berikutnya langsung fallback, tak buang 2 retry lagi ke model sekarat); fallback bisa dari `YUI_MODEL_FALLBACK`, persona.yaml, atau override Settings; +2 test loop (fallback aktif, both-fail tetap session.error bersih)
- [x] **P0-CORE-3** Repetition guard + iteration budget proper (pola Hermes) · _A · 1d_, ✅ sesi dev 9 + audit dev 10: guard tool-round identik 3× berturut → injek nudge sistem (agent keluar loop verifikasi tanpa progres, teramati nyata); budget iterasi 16 default + override `YUI_MAX_ITER` + **budget-habis graceful** (pesan "ketik lanjutkan" + state done, bukan error mentah)
- [x] **P0-CORE-4** Compression v0: summarize aux model saat context > 70% (checkpoint + arsip, satu-satunya mutasi history yang sah) · _A · 3d_ → sesi 100+ turn tetap sehat; test invariant append-only kecuali checkpoint, ✅ v0 (dev-10 + 2026-11 tuntas): engine `session/compress.ts` ter-wire loop, diet prompt view-only (payload tool lama diarsip, fix prompt 30k token) + CHECKPOINT aux-model saat est >70% jendela (128k, env `YUI_COMPRESS_*`); **2026-11: aux routing**, summary kini pergi ke model MURAH `YUI_AUX_MODEL` (swap panas via Settings; fallback model utama bila kosong; checkpoint merekam modelnya utk audit); fail-soft (aux gagal → turn jalan tanpa kompresi); metering aux jujur dari usage provider. Test: `context-compress` (5) + `slim-history` + aux-routing loop (2), invariant append-only dijaga (tabel messages tak pernah diubah)
- [x] **P0-CORE-5** Contract tests CI: (a) history append-only (b) toolset+prompt frozen per sesi · _S · 1d_ → gate PR gagal bila invariant dilanggar, ✅ v0: `contract-invariants.test.ts` (batch Kernel Lestari `678c2eb`), (a) prefix-snapshot test: messages s0⊂s1⊂s2… walau kompresi checkpoint aktif + seq strictly-increasing; (b) wire test: registry bertambah tool pasca-createSession TIDAK pernah bocor ke request sesi berjalan (system prompt & toolset frozen, dicek di SEMUA request provider). Jalan di suite CI (P0-INF-6) → PR yang melanggar invariant otomatis merah.

### P0-DEL & P0-MCP

- [x] **P0-DEL-1** Delegation job persist (queue di DB, survive restart, status) · _A · 2d_, ✅ v0 dev-10 (branch dev/p0-kernel): tabel `delegation_jobs` (running→done/error/interrupted), job row dibuat SEBELUM loop anak jalan, best-effort (gagal tulis ≠ batal delegasi); loop menelan error provider → runner kini deteksi `session.error` non-recoverable anak → job error + kartu delegasi parent ditutup jujur (tak zombie); boot-heal menutup job running pasca-restart → interrupted + alasan; REST `/api/projects/[id]/delegations` + `jobs`; +6 test. (queue/retry background menyusul P1-DEL-2)
- [x] **P0-DEL-2** Cancel/steer anak dasar dari parent · _A · 1d · dep P0-DEL-1_, ✅ v0 2026-11: **steer**, `delegation.steered` (contracts) + antrean steer per anak di-drain loop tiap awal iterasi sebagai pesan user berlabel `[arahan user, mid-turn]` (tercatat di history anak, terlihat provider); **cancel**, AbortController per anak (`cancelDelegation`) → job **interrupted** (bukan error) + kartu delegasi ditutup "_(anak dibatalkan, progres tersimpan, lanjutkan dari sana)_"; **cascade**, `cancelTurn(parent)` kini ikut membatalkan semua anak turn itu (utang P0-CORE-1 "anak lanjut di background" LUNAS); REST `POST /api/delegations/:childId {action:cancel|steer}`; UI: tombol 🚫/💬 di kartu delegasi saat anak bekerja (input inline steer, Esc batal). +3 test (`delegation-steer.test.ts`)
- [x] **P0-MCP-1** MCP lifecycle: health check + reconnect backoff + park · _C · 2d_ → server mati → reconnect otomatis tanpa crash turn, ✅ dev-10: `transport.onclose/onerror → onDown` (penutupan disengaja difilter flag) → lepas tools + **reconnect backoff 2s/5s/15s/60s/5mnt**; gagal 5× → **PARKED** (badge + tombol ↻ `POST /api/mcp/servers` bypass backoff); **health check ping 30 dtk** (deteksi hang tanpa crash); status `state/lastError/nextRetryAt` di panel MCP
- [x] **P0-MCP-2** Schema nyata MCP (`t.inputSchema`) menggantikan passthrough · _C · 1d_, ✅ v0 dev-10: registry terima zod ATAU JSON Schema mentah; validasi dispatch via ajv (compile-cache, reset ikut tests); `toolSchemas` meneruskan schema asli ke provider (provider tahu parameter tool MCP → tool-call lebih akurat); fallback passthrough bila server tak menyertakan inputSchema; +3 test

### P0-QA & G-P0

- [x] **P0-QA-1** E2E smoke Playwright: skenario demo §2 otomatis · _B · 2d · dep P0-INF-1_ → ✅ 2026-11: `playwright.config.ts` (root) mengelola 3 server terisolasi, mock provider openai-compat (`e2e/mock-provider.mjs` :3299, script FIFO via `POST /__script`, SSE standar + reasoning_content + tool_calls, fallback "ok" utk panggilan tak terduga), `apps/api` :3291 (DB/workspace `e2e/.tmp`, MCP+learn dimatikan → turn deterministik), `apps/web` :3990 (`NEXT_PUBLIC_API_BASE`/`NEXT_DIST_DIR=.next-e2e`, tak bentrok dev user); spec `e2e/smoke.spec.ts` = pilih Maestro Yui → prompt riset → assert kartu **Delegation · scholar** (SSE delegation.started) → jawaban final Conductor → replay REST events (persist). **Bonus fix nyata**: SSE `reply.hijack()` melewati pipeline `@fastify/cors` → ACAO hilang → browser blokir EventSource cross-origin (web:3000 → api:3211 juga kena!), kini origin direfleksikan manual di `raw.writeHead` + test kontrak api. `npm run e2e` (≈15 dtk, chromium via mirror).
- [x] **P0-QA-2** Load ringan: 10 sesi paralel × 5 turn tanpa deadlock/leak · _A+B · 1d_, ✅ v0 dev-10: `load-light.test.ts`, 10 sesi PARALEL × 5 turn provider jitter: semua selesai, history 10 pesan/sesi urutan user→assistant konsisten, provider tepat 50 panggilan (tanpa retry liar), tanpa kontaminasi antar-sesi
- [x] **G-P0** Gerbang: smoke E2E green di CI · contract invariant tests green · sandbox escape test lulus · pino trace per turn terlihat · fallback model terbukti · **retro tim: pelajaran demo → backlog**, ✅ 2026-11: semua kriteria terverifikasi ulang saat penutupan, e2e **2 passed** (smoke + orin v8); turbo test 3/3 (265 core + 9 contracts + 8 api); sandbox integrasi docker nyata **5/5** (egress blocked · EROFS · timeout kill, timeout test docker dinaikkan 30s utk cold-start Windows); trace per turn via `YUI_TRACE` + panel Trace; fallback model-router hijau. CI workflow siap tapi eksekusi tertunda, **remote GitHub belum di-set** (retro #4 → backlog PUB). **Retro lengkap: `docs/RETRO-G-P0.md`** (8 pelajaran → backlog: perluas e2e, CI matrix win+linux, konsolidasi store, async-native store P2, export trace UI, blind test persona). **EPIC P0 = 25/25 (100%)** 🎉

---

## P1, Tiga prioritas penuh + persona v1 + credits v1 (±9 minggu)

### P1-MCP (prioritas #1, lifecycle & UX penuh)

- [x] **P1-MCP-1** Katalog internal 20 server + UI manajemen (install/uninstall, status) · _C+B · 3d_, ✅ sesi dev 9: katalog kurasi 20 entri (files/web/data/dev/komunikasi/memori; `McpCatalogEntry` kontrak zod + risk rendah|sedang|tinggi + env keys berlabel), install = tulis deklarasi `mcp.json` via `installFromCatalog` (env kosong tidak ditulis, required divalidasi), **tanpa auto-connect** (fail-closed MCP-3: Trust manual dulu), uninstall = disconnect + hapus; runtime `installMcpServer/uninstallMcpServer` reload config in-memory (`reloadMcpConfig` + substitusi `{workspace}`); REST `GET /api/mcp/catalog`, `POST/DELETE /api/mcp/install`; UI panel MCP: daftar terpasang (badge) + katalog dengan pencarian + form API key (input password) + tombol Lepas; +4 test (env required, timpa, uninstall, entri lama utuh)
- [ ] **P1-MCP-2** OAuth flow MCP di web (Authorization Code + PKCE; token di vault) · _C · 3d_
- [x] **P1-MCP-3** Trust gate per-workspace + izin granular per tool + audit log panggilan · _C+A · 3d_, ✅ sesi dev 7: `workspace/mcp-trust.json` deklaratif **fail-closed** (tanpa trust = server TIDAK dihubungkan; file rusak → tetap tertutup), deny list per tool dievaluasi di handler + REST PUT memicu connect/disconnect dinamis + re-register, setiap panggilan tool MCP ter-audit (server/tool/sesi/hasil/durasi), REST `/api/mcp/servers` + `/api/mcp/audit`, panel MCP di sidebar (toggle trust, status live, audit tail); +8 test; smoke live: untrust→putus, trust→14 tools, deny→ditolak, audit terisi. (Katalog install UI = P1-MCP-1; OAuth = P1-MCP-2)
- [x] **P1-MCP-4** MCP worker per-tenant di sandbox (bukan stdio bare) + egress policy · _A · 4d · dep P0-SEC-1_, ✅ Batch 2: (1) egress policy, proxy allowlist host-side (`tools/egress.ts`: CONNECT tunnel, suffix-dot, port 80/443, deny 403; allowlist per-project `.yuika/egress.json` > env YUI_EGRESS_ALLOW > default registry npm/yarn/pnpm+nodejs.org); sandbox egress = network ON hanya via proxy (fail-closed); run_command kini dukung `npm install|ci|run|test…` + `npx` (subperintah di-whitelist, publish dsb. ditolak validasi); (2) MCP worker, per-server `sandbox: true|"auto"` + `egress:[...]` di mcp.json → server stdio dibungkus `docker run -i` (mount ro, caps-drop, resource cap) alih-alih stdio bare; tanpa Docker: true=fail-closed, auto=fallback+peringatan
- [ ] **P1-MCP-5** Sampling & elicitation MCP → server*requests ke klien (pola Hermes) · \_C+B · 3d*
- [x] **P1-MCP-6** Tool list changed → refresh registry next-session + notif UI · _C · 1d_, ✅ v0 dev-10: `mcp/client.ts` `syncTools()`, handler SDK `ToolListChangedNotificationSchema` → re-list + re-register baru + `unregister` tool hilang, LANGSUNG (bukan next-session, persona bisa pakai tool baru di turn berikutnya tanpa restart app); runtime perbarui snapshot status (McpPanel poll 10 dtk menampilkan daftar terbaru + log perubahan `+n -n`)

### P1-MEM (prioritas #2, learning loop)

- [x] **P1-MEM-1** `USER.md`/`MEMORY.md` manager (append dengan curasi, editable user, halaman "What Yui knows") · _C+B · 3d_, ✅ sesi dev 9: `memory/manager.ts` (read/save penuh dari editor + **appendCurated** dedupe inti catatan + guard + header transparan; USER.md workspace global, MEMORY.md per project), **tool `memory_append`** (scope user|project, tanpa approval, catatan additive milik user; scope project hanya sesi project) di 4 toolset persona, **inject ke system prompt saat sesi dibuat** (frozen, cache discipline, `memoryPromptSection` di runtime & delegasi anak; anak kini mewarisi projectId parent → binding roster anak jalan), REST `GET/PUT /api/memory`, UI **tab "Memori"** (editor dua dokumen + tombol Simpan + flash tersimpan); USER.md yang dulu ditulis-tak-dibaca kini benar-benar dibaca agent; +10 test (manager 6 + tool 4)
- [x] **P1-MEM-2** Nudge pasca-task (prompt learn ringan, aux model) → usul skill/catatan · _C · 2d_, ✅ sesi dev 9: `memory/nudge.ts`, aux call ringan pasca-turn yang melibatkan tool (fire-and-forget, tak memblokir UI): prompt kecil dengan bar tinggi "ragu → none" → verdict JSON {note, scope} → masuk lewat **tool memory_append** (kurasi+dedupe sama) → event baru **`memory.noted`** (chip "✎ Yui mencatat" di chat, kontrak + UI + test). Parse toleran code-fence; provider gagal/JSON rusak → skip aman. Config: `YUI_LEARN_MODEL` (default model utama), `YUI_LEARN=0` matikan. Trace `[yui:trace] nudge …ms → tercatat/skip`. +6 test nudge +2 test kontrak event
- [x] **P1-MEM-3** Skill-create-from-experience: flow penuh (draft → validasi lint → simpan ke domain persona) · _C+A · 3d_, ✅ sesi dev 9 (v0, scope global dulu): `skills/manager.ts` (propose → draf `skills/drafts/<slug>/SKILL.md` status draft; **Terima** = lint parse frontmatter + pindah aktif + buang status; **Tolak** = hapus; duplikat nama ditolak), tool **`skill_propose`** (bar tinggi: pola terbukti & reusable, bukan preferensi → itu memory_append; tanpa approval, validasi user eksplisit di UI) + event `skill.proposed` (chip "🛠 Yui mengusulkan skill" di chat), tab **Skill** (draf: lihat/edit inline → Terima/Tolak; siap pakai: daftar aktif), REST `/api/skills` GET/PUT/POST/DELETE, `skill_propose` di 4 toolsets + hint Learning di PERSONA.md conductor. Fix: `YAML.stringify({})` → "{}" (truthy trap), `listSkills` exclude folder drafts/. "Domain persona" (skill milik persona tertentu, P1-DUN-2) menyusul. +7 test
- [x] **P1-MEM-4** Usage tracking per skill (use/view/patch; `.usage.json` per home) · _C · 1d_, ✅ sesi dev 10 (`75a1ad5`): `.usage.json` per folder skill (views ← `skill_view`, patches ← edit draft & accept, ikut pindah folder saat aktif; used menyusul dihubungkan dungeon/P1-DUN-2), tampil di tab Skill (👁 n · ✎ n · ⚑ n), +1 test
- [x] **P1-MEM-5** `session_search` tool (FTS), agent menelusuri riwayatnya sendiri · _A · 2d_, ✅ v0 sesi dev 10: `SessionStore.searchMessages` (LIKE, recency, snippet ±60 char, hanya user/assistant, tool result dikecualikan) + tool `session_search` (scope project default / all lintas proyek, hint kapan dipakai) di 5 toolsets persona; FTS5 menyusul bila volume riwayat membesar; +1 test
- [x] **P1-MEM-6** Memory per-domain persona + blok recall di prompt (frozen per sesi!) · _A · 2d_, ✅ v0 dev-10: scope "domain" di manager (`workspace/memory/domains/<domain>.md`, slug aman; milik persona & lintas project, TIDAK ikut terhapus saat hapus project, konsisten kebijakan skill) + `memoryPromptSection` bagian "Memori bidang kamu" di-inject saat sesi DIBUAT (frozen, juga untuk sesi delegasi anak via manifest domain persona anak); tool `memory_append` scope domain menulis ke file domain persona PEMANGGIL (resolver dari manifest); +4 test

### P1-DEL (prioritas #3, delegation penuh)

- [x] **P1-DEL-1** Batch paralel (cap per plan) + `delegation.max_concurrent` config · _A · 2d_, ✅ v0 2026-11: cap paralel berlapis = `min(cap budget workspace (CRED-3, Settings→Metering), max_concurrent plan pendelegasi di delegation.yaml)`; contracts `DelegationRules.max_concurrent` (1–16, opsional); resep: conductor 3 (Maestro 3 front), planner 2 (consult P2-PM-2 paralel by design, dipelajari: consult memakai runner yang sama); pesan error menyebut sumber cap (plan vs budget); +test `delegation.test.ts`. Sisa v1: antrian (spawn di atas cap menunggu, bukan langsung tolak) & prioritas front.
- [ ] **P1-DEL-2** Background jobs + notifikasi selesai (web push) · _A+B · 2d_
- [x] **P1-DEL-3** Steering UI (arahkan/pause anak dari web) · _B · 2d · dep P0-DEL-2_, ✅ v0 2026-11 (dua tahap): **steer+cancel** (P0-DEL-2), kartu delegasi parent: tombol 💬 steer (input inline, pesan user berlabel `[arahan user, mid-turn]` di-drain tiap awal iterasi) + 🚫 cancel (graceful, job interrupted); **pause/resume** (P1-DEL-3), ⏸ di kartu delegasi: anak berhenti di BATAS ITERASI (provider tak dipanggil, progres tersimpan; parent turn ikut menunggu, jujur, bukan background), ▶ resume lanjut dari titik pause; event `delegation.paused/resumed` (audit trail + chip "paused, waiting for resume" di kartu); cancel saat pause tetap graceful (gate dibangunkan abort → interrupted); steer saat pause ter-antre & ter-drain pasca-resume; REST `POST /api/delegations/:id {action:pause|resume}`; +3 test `delegation-pause.test.ts`. Sisa v1: pause dari panel Tim/TaskTree (bukan hanya kartu chat) & auto-pause saat budget warn.
- [x] **P1-DEL-4** Isolasi & redaksi konteks anak (anak tidak melihat tool call parent), audit + test · _A · 1d_, ✅ v0 dev-10: `delegation-isolation.test.ts`, anak = sesi FRESH (bukan asumsi): diverifikasi 3 lapis, messages anak tanpa jejak history parent, systemPrompt anak tanpa konten parent, dan WIRE request ke provider (req yang benar-benar terkirim) bersih dari rahasia parent

### P1-PER (persona v1 penuh, pilar produk)

- [x] **P1-PER-1** Art direction doc + pipeline Rive (spec: dimensi, state machine, input, penamaan) · _S+artist · 3d_, ✅ 2026-11: **`docs/ART-DIRECTION.md`**, spec tunggal dari Orin v8 (sumber kebenaran: `orin_v8_larger_star.html` + rig SVG `OrinPortrait.tsx`): prinsip karakter (satu rig mata, identitas = bentuk+warna); artboard 400×400 1-file `orin.riv` dengan input `shape` 0–14; hirarki bone Root›Body(1.18 utk bintang)›Face›EyeL/R(+Glint)›FX, penamaan = kontrak by-name; tabel 15 bentuk (warna/fy/gs/es/gr/bodyScale) + pemetaan persona; state machine `Mascot` lengkap (mood/audioLevel/lookX/lookY/shape/sleep + trigger blink·nod·giggle·hum·look·tilt·yawn·hiccup·wake); keyframe 6 mood + aturan squash (bola seragam); pipeline 2-batch (Conductor+Scholar+Scribe dulu) dengan fallback SVG permanen; acceptance criteria 8 poin (≤300 KB, tajam 22–180 px). Siap langsung untuk P1-PER-2 (aset) & P1-PER-3 (runtime @rive-app/react-canvas)
- [x] **P1-PER-2** Aset Rive 6 persona × 7 state (batch: Conductor+Scholar+Scribe dulu) · _artist · berjalan paralel_, ❌ CANCELLED 2026-11: keputusan tidak memproduksi aset Rive; rig SVG OrinPortrait = portrait final (tidak akan pernah ada `orin.riv`)
  - ✎ dev-10: **Scribe berevolusi jadi persona dokumen**, upload (pdf/xlsx/csv) via tab File → `uploads/`, tool `doc_read` (unpdf + SheetJS), PERSONA.md: baca-dulu-baru-tulis. Menyusul: docx, offset paging doc_read, tabel hasil ekstraksi di UI.
- [x] **P1-PER-3** Ganti PersonaPortrait fallback → Rive runtime + pre-load · _B · 2d · dep P1-PER-2_, ❌ CANCELLED 2026-11: runtime sempat dibangun lengkap (2416cdb: RiveStage + /dev/rive + sample.riv + e2e), lalu sesuai keputusan Rive dibatalkan **dicabut bersih** (dep `@rive-app/react-canvas` di-uninstall, komponen/route/aset/e2e dihapus); PersonaPortrait & CharacterStage kembali langsung ke OrinPortrait SVG, nol perubahan perilaku
- [x] **P1-PER-4** Growth tracking (usage → level → varian gratis unlock) + timeline UI · _C+B · 3d_, ✅ v0 dev-10 (growth v0 tanpa unlock-varian, menyusul CRED-5): `personas/growth.ts`, level dikurasi dari KERJA NYATA (turn done via events persona.state, sesi, task done per assignee; kurva Baru→Berkembang 15→Mahir 50→Ahli 150 turn, tanpa jalur inflate); REST `GET /api/personas/growth` (kontrak `PersonaGrowth`); badge level + progress bar + tooltip di kartu PersonaGrid & baris PersonaPicker (poll 15 dtk); +5 test
- [ ] **P1-PER-5** Persona acceptance test blind (perilaku beda nyata antar persona, anti "hanya kosmetik") · _S · 2d_ → ≥80% penguji menebak persona benar dari output
- [x] **P1-PER-6** 2 persona tambahan (Analyst, Operator) sesuai roster D9 · _C · 1d_, ✅ v0 dev-10: **Yui Analyst** (expertise data: doc_read + run_command script reproducible, PERSONA.md inspeksi→bersih→hitung→lapor) + **Yui Operator** (otomasi/devops: run_command + mcp\_\_\* binding Tailscale, disiplin approval & verifikasi post-aksi); skill seed **data-analysis-basics** (category data, persona analyst) + kategori `data` masuk gating fase research; conductor can_spawn diperbaiki (typo `yui_designer` → hyphen) + 2 persona baru; bentuk Orin: Analyst=diamond, Operator=hex; +3 test roster D9 (manifest valid, delegation koheren, toolset benar)
- [x] **P1-PER-8** persona **Sherlock Yui** (roster ke-9, D26) ✅ Batch 14b (2026-11): `packages/personas/yui-sherlock/` (expertise quality-assurance; toolset qa_watch/qa_snapshot/qa_check + read files + run_command utk reproduce; TANPA tool eksekusi browser, watcher bukan driver; leaf: spawnable_by user+conductor, conductor can_spawn += sherlock). PERSONA.md disiplin reproduce→isolate→verify + evidence-based verdict. **Rantai nama D26**: alias "Sherlock" dilepas dari Analyst → persona QA; Analyst kini **"Nighty Yui"** (persona.yaml + PERSONA_ALIAS + 2 map web + fixture), DIPASTIKAN USER 2026-11: Nighty final
- [x] **P1-PER-7** **Persona Yui Designer** (roster ke-7, putusan user v0.5, §7.4): manifest + PERSONA.md + skill seed (design-system basics, design→code handoff, Penpot operation) + potret/tint · _C · 1d_ → GET /api/personas menampilkan Designer; delegasi dari Conductor jalan, ✅ sesi dev 10: persona.yaml (spawnable_by conductor) + PERSONA.md (fase design, handoff = HTML satu-file ke `code/` + memo keputusan ke `reports/`) + toolsets + 2 skill seed aktif (`design-system-basics`, `design-to-code-handoff`, format SKILL.md, tags personas yui-designer); shape "tri" Orin sudah tersedia sejak rig v4. Skill Penpot operation menyusul P2-DSN-2

### P1-CRED (SaaS credits v1, wajib sebelum alpha)

- [x] **P1-CRED-1** Skema ledger + usage events (per turn: token in/out/cache, sandbox detik) · _A · 2d_, ✅ v0 dev-10: kontrak `UsageEvent`/`UsageFilter`/`UsageSummary`/`UsageRollup`; `core/usage/ledger.ts` (tabel SQLite `usage_events` append-only + index at/project/persona; rollup byPersona/byModel + filter projectId/sessionId/personaId/since + feed recent); hook `LoopDeps.recordUsage` di AgentLoop (loop utama) + delegasi anak (persona/model anak ter-meter); **tanpa estimasi**, hanya dari `usage` chunk done provider (GLM/openai-compat sudah parse); runtime `getUsageSummary`/`getUsageRecent`; REST `GET /api/usage`; UI Settings → **Metering** (rentang semua/24j/1j, tabel per persona & model, feed terbaru, refresh 5 dtk); sandbox-detik = derivabel dari DungeonRun runs.json (noted); +6 test (rollup, filter, kosong, usage→event, tanpa-usage→tanpa-event, multi-iterasi tool round). CRED-2 hold/settle & CRED-3 rate-limit menyusul; akurasi <2% vs tagihan = CRED-6 saat billing nyata
- [x] **P1-CRED-2** Admission control hold→settle + saldo cache · _A · 2d · dep P1-CRED-1_, ✅ v0 dev-10: kontrak `BudgetConfig`/`UpdateBudgetRequest`/`BudgetStatus` (mode warn|block, dailyLimit/totalLimit unit = mata uang price book, maxTurnsPerMinute, maxDelegationConcurrency); `core/budget.ts` `AdmissionControl`, gas-station: pre-auth HOLD kasar (rata² biaya/panggilan 24j × 4, clamp 0.02–2) → settle saat turn selesai (hold dilepas; actual usage sudah di ledger CRED-1); **saldo cache** TTL 10 dtk + invalidate per usage event; angka belanja = ledger jujur × price book, model tanpa harga → coverage partial/none (batas bawah, bukan 0); deny = `session.error` recoverable sebelum turn jalan (warn = ⚠ tapi tetap jalan); file `data/budget.json`; runtime `getBudgetStatus`/`updateBudget`; +10 test
- [x] **P1-CRED-3** Rate limit per workspace (turn/menit, delegation concurrency) · _A · 1d_, ✅ v0 dev-10: sliding window 60 dtk di `AdmissionControl.admitTurn` (maxTurnsPerMinute, deny = pesan rate limit); cap delegasi paralel dinamis `DelegationDeps.maxChildren()` (default 2 tetap; dari budget.json → Settings → Metering); +1 test runner (spawn di atas cap ditolak)
- [x] **P1-CRED-4** UI saldo + burn-rate + attribution per persona/job · _B · 2d · dep P1-CRED-1_, ✅ v0 dev-10: Settings → Metering → panel **Saldo & Batas** (bar belanja hari ini/total vs limit, burn-rate 24j, hold aktif, badge limit-hit merah saat block, editor limit + mode + rate-limit + cap delegasi, blur = simpan PUT `/api/settings/budget`); **attribution matrix persona×model** + est. biaya (`GET /api/usage?matrix=1`, `ledger.matrix()` GROUP BY persona×model + `usageMatrixWithCost` × price book; tanpa harga = "—"); +1 test matrix
- [ ] **P1-CRED-5** Billing v1: plan sederhana + top-up (Stripe) + webhook · _B · 3d_
- [ ] **P1-CRED-6** Uji akurasi metering: selisih vs tagihan provider < 2% · _A · 1d_

### P1-INF

- [ ] **P1-INF-1** Auth (email+password → magic link) + workspace + tenant scope middleware · _B · 3d_, **DIARAHKAN ULANG 2026-11 (D23)**: bagian 1 password auth ✅ (lihat catatan sesi bawah); bagian workspace multi-user per server **DIGANTI** model akun-portal + linked device (`D:\projects\yuika-portal`, ARCH-PORTAL.md), identitas lintas platform = akun portal, self-host tetap mode-lokal ala Gitea → lanjutan task = **P1-PRT** di bawah; magic link & tenant middleware defer sampai ada kebutuhan nyata
- [x] **P1-INF-2** Adapter Anthropic + Gemini + router kualitas/biaya · _A · 2d_, ✅ v0 dev-10: `provider/anthropic.ts` (Messages API SSE via fetch: system terpisah, tool_use/tool_result block, input_json_delta terakumulasi, stop_reason & usage terpetakan) + `provider/gemini.ts` (streamGenerateContent alt=sse: functionCall TANPA id → id sintetis, tool result → functionResponse role user via mapping id→nama, usageMetadata), keduanya tanpa SDK baru (fetch + parser SSE generik `parseSse`); factory `makeProvider` satu titik di runtime; kind provider jadi kontrak (`ProviderSettings.kind` + `UpdateProviderSettingsRequest.kind`, env `YUI_PROVIDER_KIND`, persist .env, swap panas + smoke ulang); UI Settings → Provider: dropdown jenis provider + placeholder base URL per kind; +6 test (konversi pesan kedua format, stream tool-call, usage/finishReason, HTTP error, tool-result non-JSON Gemini). Router kualitas/biaya penuh menyusul bersama multi-key (butuh ≥2 provider aktif, catatan CRED/billing)
- [x] **P1-INF-3** Aux routing (title/compression/skill-extract → model murah) · _A · 1d_, ✅ v0 dev-10: knob tunggal **model aux** `YUI_AUX_MODEL` (alias lama YUI_LEARN_MODEL di-hormati & dibersihkan saat disimpan), dipakai learn nudge (aux call ringan pasca-turn); **aux kini ter-meter** (recordUsage di nudge, sebelumnya token nudge TAK tercatat, jujur untuk CRED-6); Settings → Provider: field "Model aux" (kosong = model utama, persist .env); updateEnvFile kini mendukung hapus key (null), perbaiki bug lama: fallback dikosongkan tidak "hidup lagi" setelah restart; +3 test (preferensi model aux, aux ter-meter, env delete). Compression v0 = truncasi lokal (tanpa model); title generation belum ada di produk; skill-extract dungeon tetap model persona (kualitas draf), aux routing tinggal pakai knob yang sama saat fitur itu lahir
- [x] **P1-INF-4** Observability: trace view per turn (pino + tabel DB) · _B · 2d_, ✅ v0 dev-10: **tanpa tabel baru**, agregasi dari sumber yang sudah jujur: event store append-only (tool call/result dengan nama via callId-map, delegasi, approval, error, memory/skill) + usage ledger (latensi & token per panggilan model, join via window waktu turn); `core/session/trace.ts` `buildTrace` → kontrak `SessionTrace`/`TraceTurn`/`TraceStep` (status done/running/cancelled/error); runtime `getTrace(sessionId)`; REST `GET /api/sessions/[id]/trace`; UI **panel Trace** (tombol sidebar, poll 3 dtk, turn terbaru di atas & auto-expand saat running, ikon per jenis langkah, durasi model call, rollup token per turn); +3 test (grup turn + join ledger, turn error terisolasi, sesi kosong). pino + tabel log terpisah menyusul bersama deploy (INF-5)
- [ ] **P1-INF-5** Deploy staging (VPS/Fly) + domain + TLS · _B · 1d_

### P1-PRT, Portal & remote integration (baru 2026-11, D23; pondasi server sudah jalan di repo `yuika-portal`, crypto 9 test + relay 5 test + web portal v0)

> **Keputusan kunci implementasi (D23):** device keys + koneksi relay host dipegang **apps/api** (proses host), BUKAN browser, host tetap online tanpa tab terbuka, dan kode yang sama dipakai ulang desktop-host nanti. Klien SDK (`packages/relay-client`) hidup di repo INI karena semua konsumennya di sini (studio host, mobile, desktop); protokol wire = spec `ARCH-PORTAL.md §3` dengan field `proto: 1` supaya server (repo portal) dan klien tak silently drift.
>
> **KONTRAK DIBEKUKAN (kerja paralel dua repo):** implementasi mengikuti **`docs/portal/`** (mirror identik dari `yuika-portal`): `SPEC-PROTOCOL.md` (wire v1 field-level, pesan, kode error, envelope, limit, REST claim), `CONTRACTS-REMOTE.md` (zod RemoteAction/RemoteEvent, salin verbatim ke `packages/contracts/src/remote.ts`), `vectors/proto1.json` (golden vectors, suite Yuika WAJIB hijau terhadap file ini, sama seperti portal; hash tercatat di `docs/portal/README.md`). Sebelum P1-PRT-6 cek portal memancang "PORTAL READY FOR INTEGRATION" di TASKS-nya. Usulan perubahan spec → lewat user (portal memegang dokumennya).

- [x] **P1-PRT-1** `packages/relay-client` SDK, connect + auth challenge (Ed25519), register*host/join (dhPub), list_hosts, seal/open envelope, reconnect backoff + sticky host_back, typed API · \_A · 2d* (mock ws; implementasi terhadap `docs/portal/SPEC-PROTOCOL.md`; acceptance termasuk suite golden vectors `docs/portal/vectors/proto1.json` hijau di repo ini), ✅ `4e58968` (crypto vectors 45 test dua backend node+web) + `09b5d1d` (SDK core/host/remote + SpecRelay double, 12 test skenario SPEC §11.1–7)
- [x] **P1-PRT-2** Kontrak remote: blok zod `RemoteAction`/`RemoteEvent` disalin VERBATIM dari `docs/portal/CONTRACTS-REMOTE.md` ke `packages/contracts/src/remote.ts` + barrel; payload tetap OPAQUE bagi relay · _A · 1d_, ✅ `ff50d39` (+8 test)
- [x] **P1-PRT-3** Host mode di `apps/api`: device store (kunci device host tersimpan di server lokal, gaya auth.db), REST `/api/portal/pair|status|unlink` + UI Settings → tab Portal (paste pairing token → claim → linked), relay host worker: RemoteAction → runtime (re-use handler route) + bus YuiEvent → envelope per-recipient; badge "N remote connected" di web · _A · 3d · dep P1-PRT-1,2_, ✅ backend `bfd4a72` (portal-device.db, PortalHostService: dispatch 9 action + proyeksi event seq/ring resume 500 + broadcast per-pelanggan, auto-online saat boot; core +EventBus.subscribeAll +listRecentSessions) + UI `a8a31d3` (tab Portal, RemoteBadge, +7 test)
- [x] **P1-PRT-4** Halaman `/dev/remote`, remote uji di browser kedua (pair token, join, kirim prompt, stream delta, approve), bukti E2E TANPA mobile · _B · 1d · dep P1-PRT-3_, ✅ `a8a31d3`: kunci WebCrypto DI BROWSER (Ed25519+X25519 via @yuika/crypto/web), claim via proxy `/api/remote-dev/claim` (portal tak melihat private), pilih host, list sesi + New session (persona), streaming delta, approval Approve/Reject, resume subscribe{sinceSeq} pasca reload
- [x] **P1-PRT-5** Relay support (repo portal): `list_hosts` (host online per akun) + update `devices.last_seen` saat auth + re-join otomatis remote pasca-drop · _B · 1d_, ✅ DISELESAIKAN SESI PORTAL (T1, commit portal `0d0752d` + `d43c397`): relay produksi kini SPEC-PROTOCOL v1 penuh (hello.proto, join dhPub, list_hosts, remote_joined batch, sticky, err, limit, device_events), diverifikasi dari sisi Yuika via `scripts/live-portal-smoke.mts` (8 langkah hijau melawan relay produksi + claim nyata)
- [x] **P1-PRT-6** Gerbang e2e: host + 2 remote live sesi sama, approval dari remote, drop koneksi → resume snapshot; playwright (relay in-process) · _A · 2d · dep P1-PRT-4,5_ → HP mengendalikan host terbukti end-to-end (via /dev/remote sebelum mobile), ✅ `e2e/remote.spec.ts` G1–G6 HIJAU (2 test, 37 dtk): host pair REST, remote browser pair+join, delta streaming E2E, approval write_file di-approve dari remote, reload → resume snapshot, 2 remote live (status = 2). Relay in-process = SpecRelay double sesuai definisi task; **LIVE lintas repo** dibuktikan `scripts/live-portal-smoke.mts` (auth/register/join/data dua arah/sticky vs relay PRODUKSI portal 8/8). Live penuh (claim via portal web + staging) menyusul gerbang PORTAL READY (T2+T4 portal); **prasyarat: portal menandai PORTAL READY FOR INTEGRATION (docs/portal/README.md)**, ✅ PORTAL READY terbit (portal commit `70f84ed`, `docs/INTEGRATION.md`) → ✅ **INTEGRASI PORTAL NYATA SELESAI (2026-11-07): `scripts/portal-integration.mts` 45/45 PASS** melawan web+relay PRODUKSI portal (checklist `INTEGRATION.md` §5 penuh: bad-sig 4003, cross-account join 4003/CP-1, join+dhPub dua arah, action E2E send_prompt→message.delta, broadcast 2 remote box per-pemilik, list_hosts urut deviceId, sticky host_offline/err 4104/host_back/remote_joined, limit bye 4105+4201, golden vectors identik, claim 201/409-used/409-clash/410-expired/429 Retry-After, bonus audit device_events), TANPA PATCH di kedua repo; regresi live-smoke 8/8; flow manual utk user: `docs/TEST-FLOW-PORTAL-INTEGRATION.md` (F1 pairing UI, F2 remote via relay produksi, F3 terminal shared, F4 egress+MCP sandbox Docker-gated). CP-1=4003 & CP-2=4102 diterima portal (`1ef50cb`), sisi Yuika nol perubahan (SDK memang match-by-code)
- [x] **P1-PRT-7** SSO login via portal (CP-3 accepted 2026-11-07): tombol "Sign in with Yuika Portal" → portal /authorize (Accept) → callback → sesi Yuika; portal = satu-satunya identity provider (signup hanya di portal), login lokal tetap fallback offline/dev · _A · 2d_, ✅ SISI YUIKA SELESAI (2026-11-07): contracts SSO (`PortalSsoStart/Complete`), auth store +kolom `portal_account_id` (migrasi idempoten + find-or-create: link by email bila ada, user baru password acak), routes `/api/auth/portal/start|complete` (PKCE S256, state="attemptId.random" tanpa cookie → aman lintas port dev, attempt in-memory 5 mnt sekali pakai, exchange server-to-server `POST portal /api/oauth/token` timeout 10 dtk), AuthGate tombol portal (jalur utama) + form lokal jadi fallback, halaman `/auth/callback`. Test: api unit 6/6 (URL authorize lengkap, happy path me=email portal, state salah 400, replay 400, verifier mismatch 401, mapping id-stabil + email-link), e2e `sso.spec.ts` browser PENUH vs portal-double (gate → tombol → auto-accept → callback → workspace + badge email portal, 8/8 suite). Portal-double :3110 kini punya `GET /authorize` (auto-accept test) + `POST /api/oauth/token` (PKCE+single-use). **Menunggu sesi portal**: implement endpoint nyata (`/authorize` UI Accept, `/api/oauth/*`, tabel oauth_codes, SPEC §REST SSO) → setelah itu swap live test (ganti double) + `YUI_AUTH_MODE=portal` untuk menyembunyikan form lokal.
- [x] **P1-PRT-8** Hapus local account, portal-only auth · _A · 1d_, ✅ SELESAI (2026-11-08): API `POST /api/auth/register|login` DIHAPUS (404; kontrak zod AuthCredentials/Register/Login dihapus), store tanpa scrypt (`createUser`/`verifyUser`/`AuthError` hilang; kolom password_hash jadi sentinel `!portal-only`), identitas user = `portal_account_id` (email sama dari akun portal BEDA → 409 `PortalLinkConflictError` anti-takeover; user legacy pra-portal NULL → di-link sekali sebagai migrasi), AuthGate tanpa form email/password (gerbang = kartu portal-only + hint; mode terbuka menampilkan pill "Sign in" langsung ke portal), mode terbuka kini: user pertama lahir dari portal sign-in pertama. Test: auth unit 5/5 (404 kontrak, tenant scope via SSO user, me/logout, identitas), auth-sso unit 7/7 (+409 takeover, +register/login 404), e2e auth.spec = kontrak mode terbuka + 404, sso.spec = pill → portal → callback → badge → sign out → gerbang portal-only. Suite e2e 8/8, turbo 5/5, typecheck 6/6.
- [x] **P1-PRT-9** Auto-link browser saat SSO (CP-4 proposed): login portal = browser otomatis jadi linked device · _A · 1d_, ✅ SISI YUIKA SELESAI (2026-11-08): `/api/auth/portal/complete` membaca `deviceToken` (field opsional dari exchange `/api/oauth/token`, kontrak CP-4) → claim slot **web** via `/api/devices/claim` (keys di proses api, tabel `web_device` terpisah dari host manual di portal-device.db) → presence `webDevice` di `/api/portal/status` + baris "Web session" di Settings→Portal. Aturan: claim SEKALI per account (SSO ulang skip), tanpa deviceToken → tanpa claim (backward compat), gagal claim ≠ gagal login. Test: unit auth-sso 9/9, e2e sso.spec assert status webDevice (suite 8/8), typecheck 6/6. **Menunggu sesi portal (CP-4 proposed di yuika-portal/docs/CHANGE-PROPOSALS.md)**: field `deviceToken` di token response, claim web idempotent by signPub + slot web multi (max 3), HAPUS kartu Web dari generator token manual (web = host/presence bukan remote, keputusan user).
- [x] **P1-PRT-10** CP-5 unlink device: bye 4001 permanen + reaksi host/web (adjustment auto-unlink) · _A · 1d_, ✅ (2026-11-08): (1) SDK core.ts, `UNKNOWN_DEVICE` (4001) masuk daftar bye permanen (4200/4000/4201/**4001** → tidak reconnect; doc comment di-update). (2) Host worker, `onHostBye(4001)` → stop worker + hapus row `host_device` + status `note:"unlinked"` (UI Settings→Portal tampil "Device was unlinked from the portal, generate a new pairing token", bukan error jaringan; note hidup 5 mnt). (3) Web presence worker BARU (`portal/web-presence.ts`), koneksi relay ringan dgn identitas web device (presence online di halaman Devices portal + kanal 4001); start saat auto-link SSO + saat boot API. (4) `signOutPortalAccount` (auth/store), saat web device di-unlink: SEMUA sesi portal-account itu dicabut (login berikutnya auto-link ulang via deviceToken CP-4). (5) **Guard everAuthed**: 4001 di auth PERTAMA = relay tak mengenal device (env mismatch, ketemu saat e2e: relay nyata :3101 jalan saat suite double) → stop diam TANPA mencabut sesi; 4001 setelah pernah authed = unlink sungguhan. (6) testing.ts: hook `unlink(deviceId)`, hapus device dari registry + putus semua conn dgn bye 4001 (meniru klik Unlink di portal). Test: SDK 4001 → closed & tidak reconnect (backoff 100–200ms dilewati); API host 4001 → row terhapus + note unlinked; web 4001 → row terhapus + token invalid; guard → row & sesi utuh. Bukti: unit api+relay-client 49/49, e2e 8/8, typecheck 6/6. Live vs portal nyata: INTEGRATION.md §5 item 13 (portal-side, sudah ditambah sesi portal).
- [x] **P2-FLOW-1** Format `workflow.yaml` deklaratif + validator zod + template 7 fase · _C+A · 2d_, ✅ (2026-11-08): `packages/contracts/src/workflow.ts`, schema `WorkflowDef/WorkflowPhaseDef/WorkflowStepDef` (mode sequential/parallel, depends_on intra-fase, gate default ON, max_concurrent parallel-only), `normalizeWorkflowDef` (step id `s<N>`, gate, depends_on), `lintWorkflow` (phase/step id unik, depends_on valid, deteksi siklus DFS, roster persona opsional, warning max_concurrent-di-sequential & gate fase terakhir), `loadWorkflowYaml` (dep `yaml` ditambahkan ke contracts), template `SEVEN_PHASE_TEMPLATE_YAML` (planning→research→design→develop→testing→docs→deliverable; 12 step, persona sesuai fase). Test 7/9: template parse+lint hijau (cek roster penuh). Catatan: tipe rename `WorkflowPhaseDef` (bentrok `WorkflowPhase` union project.ts).
- [x] **P2-FLOW-2** Engine v0: run = DAG → job graph · _A · 4d_, ✅ (2026-11-08): `packages/core/src/workflow/engine.ts` `WorkflowEngine`, fase berurutan; sequential step-per-step (output fase = konteks fase berikut, ringkasan dipotong 800c/konteks 4k), parallel topo-wave by depends_on + cap `maxChildren` (retry backoff saat cap delegation tercapai); step = `runChildPersona` reuse penuh (cap/cap-plan, kontrol abort/steer/pause, metering, event delegation.\* ke sesi LEAD Conductor yang dibuat per run). Persist `workflow_runs` di ProjectStore (status queued/running/awaiting_gate/done/failed/stopped + phase_states JSON per step). Acceptance terbukti: template 7 fase jalan E2E unit (12 delegation, 7 phase.done, run done) + paralel overlap nyata (2 step.started sebelum step.done) + depends_on dihormati + step gagal → run failed (workflow.done ok:false). REST: `routes/workflows.ts` (POST /api/projects/:id/workflows/runs {brief, workflow? object|YAML|template}, GET runs + detail, POST gate {decision}, POST stop, GET /api/workflows/template); runtime wiring: engine deps pakai GETTER (provider/model hot-swap tetap), `rt.workflowEngine` + list/getWorkflowRun.
- [x] **P2-FLOW-3** Human gate antar fase + resume pasca-restart · _A · 2d_, ✅ (2026-11-08): gate ON (default) → status `awaiting_gate` + event `workflow.gate.await` → keputusan via `approveGate(runId, approved|rejected)` (rejected → run stopped; approved → `gatePassed` persist). RESUME: `resumeRuns()` dipanggil saat boot runtime, fase done dilewati, step done TIDAK diulang, dan gate yang belum diputuskan DITANYA ULANG (keputusan human tak boleh hilang pasca-restart, `gatePassed` flag di phase_states). Unit: kill engine → engine baru resume → fase A tak diulang (step.started total 2), gate.await muncul 2×, lanjut sampai done.
- [x] **P2-FLOW-4** Event `workflow.*` + replay `?since=` · _A · 1d_, ✅ (2026-11-08, by construction): 8 event aditif ke YuiEvent union (workflow.started/phase.entered/phase.done/step.started/step.done/workflow.gate.await/workflow.gate.passed/workflow.done), semua di-emit ke sesi LEAD via makeEmitter (append store + bus publish) → stream SSE sesi + replay `?since=` yang SUDAH ADA langsung meng-cover run utuh; board FLOW-5 tinggal konsumsi. Remote-host projection aman (tipe baru di-skip default).
- [x] **P2-FLOW-5** Board monitoring: kolom fase, kartu agent live, gate UI · _C+A · 3d_, ✅ (2026-11-08): `apps/web/src/components/WorkflowTab.tsx`, tab `Flow` (pill Workspace, project-aktif): start run (brief opsional → template 7 fase), stop, chip status run + progres fase, banner gerbang (Approve/Reject saat `awaiting_gate`), kolom fase scroll horizontal (seq/par chip, gate badge) dengan kartu step (PersonaFace + status pending/running/done/failed + ringkasan line-clamp). Live: SSE sesi LEAD run (event `workflow.*` → refetch detail throttle 300ms). Bug ditemukan e2e: POST run mengembalikan `{runId, leadSessionId}` (bukan `{id}`), board kini baca `runId`. Bukti: e2e `workflow.spec` 9/9 (start → board → approve ×6 → done, 4.7s) · typecheck 6/6 · turbo 5/5.
- [x] **P2-FLOW-6** Steering mid-run: pause/resume, suntik instruksi, reassign step · _B · 2d_, ✅ (2026-11-08): engine, `steerRun` (instruksi → pesan user di sesi lead + event `workflow.steer` + masuk konteks fase BERIKUTNYA), `pauseRun/resumeRun` (checkpoint antar step/phase; pause saat awaiting_gate = status `paused` LANGSUNG + gate tetap bisa diputuskan, berlaku pasca-resume; resume pulihkan status awaiting_gate/running), `reassignStep` (step pending → persona lain; def+state di-persist via patch `workflow` store → tahan restart; done/berjalan ditolak; event `workflow.step.reassigned` from/to). Status `paused` baru di union + 4 event aditif (steer/paused/resumed/reassigned). REST: POST /runs/:id/steer|pause|resume|steps/reassign. Board: tombol Pause/Resume/Stop, input Steer, select reassign di kartu pending, banner gate tampil juga saat paused. Bug e2e ketemu & fix: (1) kartu fase pending tak render (st.steps=[] bukan undefined → fallback), (2) POST kosong + content-type json → 400 (header hanya saat ada body), (3) getByRole name = substring, pakai exact untuk tombol. Bukti: engine unit 11/11 (steer masuk konteks fase-2 via capture provider, pause menahan fase berikut, stop saat paused, reassign persist+event+persona baru), e2e 10/10 (spec FLOW-6: steer→reassign→pause→approve-saat-paused→resume→done)., **KEPUTUSAN KONSEP (user, 2026-11-08): Workflow = alat kerja persona orchestrator (conductor)**, pintu masuknya dari chat conductor (tombol "Workflow" di header chat HANYA saat persona aktif conductor + kartu CTA di empty state), header board Flow menyebut "runs led by Conductor Yui", PERSONA.md conductor mengarahkan pekerjaan besar terstruktur ke Flow (chat persona lain = pekerjaan serabutan). Backend sudah sesuai sejak awal (engine membuat lead session conductor). **Tab Team DIPERTAHANKAN** (disukai user); pembahasan assign/Task-Board menyusul. Bukti: e2e workbench "FLOW gate" (tombol → board → branding)., **MERGE LANJUTAN (user, 2026-11-08): TAB FLOW DIHAPUS, informasi workflow pindah ke TAB TEAM** dengan bahasa visual Team (kartu hierarkis run → fase → step + connector garis, panel kontrol: gate banner/steer/pause/resume/stop/start/reassign/run selector; di atas canvas delegasi). Komponen baru `WorkflowTree.tsx` (logika WorkflowTab diporting, selector e2e dipertahankan: aria-label Workflow board, data-phase/data-step, tombol nama sama); WorkflowTab.tsx dihapus; pintu chat conductor → tab Team. Tab 9 → 8., **ARSITEKTUR FINAL (user, 2026-11-08, hari yang sama): KENDALI = CHAT, OBSERVASI = TEAM CANVAS, ASSIGN = TASK.** (a) WorkflowRunBar baru di ChatView (hanya conductor + project): brief/Start run, chip status live (SSE lead + poll), banner gate Approve/Reject di bar, Steer, Pause/Resume/Stop; umpan balik run selesai (chip status terakhir sebelum reset ke form start). (b) Engine: startRun menerima leadSessionId opsional = sesi chat conductor (konteks [workflow lead] di-inject sbg pesan; sesi lintas-project ditolak; unit test baru). (c) TeamTree canvas: run aktif = ROOT kedua (conductor, subtitle Workflow · nama · status) + cabang step, fase implisit; WorkflowTree.tsx dihapus. (d) WorkflowStepsCard di tab Task: step pending per fase + dropdown Reassign. (e) Bug fix: ChatView cabang items>0 sempat projectId=null (bar hilang setelah pesan pertama). Bukti: engine 12/12, e2e 14/14 (FLOW-5/6 kini full via chat+Task+Team)., **TAHAP 2 (user, 2026-11-08): SATU COMPOSER.** Input Run brief & Steer instruction DIHAPUS dari bar; makna pesan menurut konteks: run hidup → STEER (apa pun toggle), toggle Workflow Mode nyala → BRIEF (start run), selain itu chat biasa. Toggle baru sejajar tombol Hardcore Mode (ikon Steps, label Ad-hoc Mode/Workflow Mode, aria-pressed, persist localStorage yui.workflowArmed, hanya conductor+project). Hook baru useWorkflowRun.ts (poll+SSE diangkat ke page); WorkflowRunBar jadi strip status murni (chip/progres/gate/Pause-Resume-Stop + hint "messages steer the run"; tanpa run & toggle mati → bar tak dirender). Placeholder composer kontekstual (brief/steer); pesan brief/steer tercatat sbg bubble user. FIX UI nyata: pill Sign in/out AuthGate pindah bottom-right → top-right (menutupi tombol Send saat logged-out). , **FIX NaN translate OrinPortrait (laporan user 2026-11):** spam console "<g> attribute transform: translate(NaN …)" tiap frame. Akar: sejak satu-tab-satu-halaman, kolom chat disembunyikan CSS → portret di dalamnya punya getBoundingClientRect() nol; pointermove dgn clientX=0 → mx = 0/0 = NaN → menempel permanen di smx (lerp) → gx NaN tiap frame (gy selamat: clientY≠0 → ±∞ di-clamp ±1). Fix 2 lapis: (1) onPointer abaikan rect degenerate (w/h ≤1px); (2) sanitasi fin() di semua setAttribute transform + lerp smx/smy, NaN tak pernah keluar/menempel. Regression test e2e orin.spec (pointer sintetis clientX=0 di atas portret tersembunyi → console harus bersih)., **FIX tree kembar di Team canvas (user 2026-11-08):** lead run = sesi chat → root run & root chat sama-sama merender Branch utk sesi yang sama → DUA tree identik. Solusi: run yang lead-nya = sesi root DIGABUNG ke kartu root (subtitle "Workflow · nama · status", state working; run ganda ditandai +N); hanya run dgn lead sesi LAIN jadi root terpisah. **FIX pill auth:** overlay fixed bottom-right menutupi tombol Send (logged-out) → pindah top-right malah menutupi tombol header Workflow → pill jadi baris footer SIDEBAR (AuthPill, varian compact utk sidebar kolaps; logout → reload → gerbang portal-only)., **BATCH FIX LAPORAN TEST E2E USER (2026-11, 9 item):** (1+#3) **FLOW-8 task↔fase binding + sweep**: engine menandai semua task fase (TaskItem.phase, alias id lama docs→documentation / deliverable→delivery) "doing" saat fase berjalan (board live, "tiba-tiba done" hilang), konteks tiap step kini menyertakan daftar task fase-nya + aturan abaikan task fase lain (QA tak lagi bingung oleh task logo), dan **sweep step** (≤2 putaran, pseudo-step sweep-N tercatat di fase + event) mengerjakan sisa task sebelum fase boleh done, task yang butuh keputusan owner ditandai review (bukan dipaksa done); bila masih tersisa → run done melampirkan laporan eksplisit ke sesi lead ("[workflow] Run selesai…"). Template 7 fase: id docs/deliverable → documentation/delivery (alignment enum TaskItem.phase). (2) Tombol header "Workflow" DIHAPUS (menumpuk status persona; tab Team di tablist = pintu yang sama). (4+#6) **Policy browser per-project**: toggle "Allow all domains" (checkbox di bar URL tab Browser + tombol cepat saat host_denied; persist .yuika/browser.json via GET/PUT /api/projects/:id/browser/policy; SSRF guard IP-private TETAP jalan). (5) **Tab Terminal digabung ke Browser** ala VS Code: BrowserToolsTab, browser = tampilan utama, terminal = panel bawah (toggle hide/open, drag-resize 120–560px, persist localStorage yui.termPanel) dgn 2 view: Shell (xterm, sesi shared agent) & Commands. Tab 8 → 7 (Chat · Team · Files · Task · Browser · Config · Logs). (7) **Commands log**: run_command (node/npm/npx) dicerminkan ke log per-project (terminal/manager logCommand, ring 200 entri; output sudah ter-redact) → GET /api/projects/:id/terminal/commands; view Commands menampilkan perintah/exit code/output live (poll 2.5s). (8) Blok "Langkah kerja" DIHAPUS dari ChatView, observability langkah kerja penuh di tab Logs (Session Trace realtime). (9) Dot indikator tab: label jadi inline-flex items-center gap-1.5 (dot center vertikal konsisten, tak lagi naik-turun mengikuti baseline). Bukti: typecheck 6/6, turbo 5/5, engine unit 15/15 (+3 FLOW-8), reader 9/9 (+2 policy), run-command 8/8 (+2 command log), e2e 15/15 (terminal spec di-rewrite via panel; STU-4 + alur toggle allowAll; FLOW gate via tab Team).

### PUB, Gerbang Go-Public (repo privat → publik; sumber: docs/LICENSE-AUDIT.md §6–7)

> Kondisi hari ini: repo **proprietary** (LICENSE "All rights reserved" + `license: UNLICENSED"
> di 4 package.json, keputusan D11/2026-11, jalur komersial). Semua item di bawah
> **wajib sebelum push publik pertama**, jangan MIT/Apache-kan repo utama tanpa
> putuskan ulang model bisnis (one-way door).

- [x] **PUB-1** THIRD-PARTY-NOTICES.md, regenerasi dari skrip audit (sharp/libvips LGPL,
      caniuse-lite CC-BY-4.0, lightningcss MPL-2.0, expand-template MIT, dsb) · _B · 0.5d_, ✅ D121: `scripts/gen-notices.mjs` (zero-dep, `npm ls --omit=dev --parseable`) + `THIRD-PARTY-NOTICES.md` 268 paket + special notices sharp/libvips & caniuse-lite; regenerate tiap perubahan dep produksi (lihat docs/PUB-AUDIT.md)
- [ ] **PUB-2** Keputusan lisensi publik final: tetap proprietary / BSL 1.1 (Additional
      Use Grant + Change Date) / PolyForm (Noncommercial/Small Business) / open-core
      (core engine permissive + apps proprietary) · _A · keputusan_, bikin teks LICENSE
      edisi publik + `LicenseRef-*` SPDX bila non-OSI
- [x] **PUB-3** Bersih-bersih pra-publik: hapus artefak internal (docs/Orin*.html berisi
      prompt kerja), audit secrets/history git, .gitignore data workspace · *B · 0.5d\*, ✅ D121: scan 343 commit pola secret (5 match semuanya fixture test, aman), artefak Orin Playground dihapus, temuan + keputusan tersisa di docs/PUB-AUDIT.md
- [x] **PUB-4** CONTRIBUTING.md + CLA/DCO (syarat agar bisa relicense/dual-license
      di masa depan) + cek trademark "Yuika"/"Orin" (PDKI kelas 9 & 42) · _B · 1d_, ✅ D121: CONTRIBUTING.md (DCO sign-off, TANPA CLA, trademark note Yuika/Orin maintainer); pendaftaran trademark PDKI = tindakan hukum di luar repo
- [x] **PUB-5** CI: gerbang `npm audit --omit=dev --audit-level=high` (saat ini 2 high =
      zod; hilang setelah upgrade zod v4) + regenerasi laporan lisensi berkala · _C · 0.5d_, ✅ 2026-11: step **Security audit gate (prod deps)** di ci.yml setelah `npm ci` (audit prod = 0 vulnerabilities pasca zod v4 + openai 7.51); waiver hanya lewat keputusan eksplisit + catatan di LICENSE-AUDIT §4. Regenerasi laporan lisensi berkala = manual (skrip audit lokal, §LICENSE-AUDIT), dijalankan tiap tambah dep signifikan.

### P1-PRJ, Project entity v0 (Studio §13.2; D14)

- [x] **P1-PRJ-1** Kontrak `Project*` di `@yuika/contracts` (ProjectInfo, TaskItem, roster, binding) + tabel DB + CRUD REST `/api/projects` · _A+B · 2d_ → create/list/get project; semua tipe dari contracts, ✅ sesi dev 7: `contracts/project.ts` (ProjectInfo/TaskItem/RosterEntry/McpToolBinding + WORKFLOW_PHASES), `core/project/store.ts` (tabel projects+project_tasks), runtime `createProject` (mkdir `workspace/projects/<id>/{code,docs,reports}`), REST GET/POST `/api/projects` + GET/PATCH `/api/projects/[id]`; +5 test contracts, +3 test core; smoke live: create→201, list, patch archive, 404
- [x] **P1-PRJ-2** Isolasi root per project `workspace/projects/<id>/{code,docs,reports}`, file tools & path policy menghormati scope project · _A · 1d · dep P1-PRJ-1_ → test: project A tidak bisa baca path project B, ✅ sesi dev 7: kolom `sessions.project_id` (migrasi idempotent db lama) + `CreateSessionRequest.projectId`; loop dibuat dengan workspace efektif per sesi (`effectiveWorkspace`) → semua file-ops + delegation anak otomatis scoped; smoke live: agent tulis `reports/halo.md` → mendarat di root project, workspace global kosong
- [x] **P1-PRJ-3** Roster agent per project (`project.yaml`: persona + peran + fase), loader + validasi + tampil di UI · _C · 2d · dep P1-PRJ-1_ → assign 3 persona ke project demo; roster ter-replay, ✅ sesi dev 7: kontrak `ProjectManifest`+`RosterEntry`, `core/project/roster.ts` (load/save YAML deklaratif), runtime `getProjectRoster/saveProjectRoster` (validasi persona ada + anti-duplikat), REST GET/PUT `/api/projects/[id]/roster`, UI roster di drawer proyek (assign/hapus + fase chips); smoke live: 3 persona assigned, project.yaml ter-replay, unknown persona → 400; +4 test
- [x] **P1-PRJ-4** Tasklist per project (CRUD + status todo/doing/review/done + assignee persona) + tool `todo` agent melihat/menambah task · _C · 1d · dep P1-PRJ-1_ → agent menandai task selesai dari turn, ✅ sesi dev 7: ProjectStore CRUD task lengkap (update parsial, refs append bebas duplikat), tools `todo_list/todo_add/todo_update` (scoped sesi project; sesi global → error informatif; cross-project ditolak), REST GET/POST `/api/projects/[id]/tasks` + PATCH `/[taskId]`; toolset persona diperbarui (Conductor full, worker list+update); smoke live: Conductor add→done dari turn; +5 test
- [x] **P1-PRJ-5** Binding MCP project×persona (D17): koneksi server di level project, tool `mcp__<srv>__*` hanya muncul di toolset persona yang di-bind · _C · 2d · dep P1-MCP-3_ → test: persona tanpa binding tidak melihat tool MCP, ✅ sesi dev 7: binding dari `project.yaml` (roster entry `mcp:[{server,tools}]`), `applyMcpBinding` di loop, sesi tanpa project/persona tanpa binding → SEMUA `mcp__*` disembunyikan (fail-closed); binding penuh (`tools:[]`) = prefix `mcp__<srv>__*`, tool spesifik = nama persis; delegation anak mengikuti roster persona anak; UI: pilihan "Bind MCP" saat assign roster + chips binding; smoke live GLM: Conductor ter-bind memanggil `mcp__filesystem__list_allowed_directories` → audit terisi; +3 test filter
- [x] **P1-PRJ-6** UI: project picker + project home (shell v0: chat + roster sidebar), sesi melekat ke project · _B · 2d · dep P1-PRJ-3_ → buka project → sesi persona di scope project, ✅ sesi dev 7: `ProjectPanel` (sidebar: buat/pilih project, persist localStorage), sesi dibuat dengan `projectId`, badge project di chat-header, panel drawer kanan = roster (assign/hapus persona) + tasklist (tambah manual, cycle status, auto-refresh saat agent panggil `todo_*`); **UX sesi dev 7 (usulan user):** PersonaPicker dihapus dari sidebar (sisa: Proyek + MCP), klik project = sesi PROJECT LEAD otomatis (Conductor; persona spesialis dijangkau via delegasi, bukan pilihan manual), scope Workspace memilih persona lewat kartu di tengah layar, ganti persona = dropdown wajah di chat-header; composer kini juga tampil di state kosong (dulu hanya tag saran); **resume percakapan:** klik project yang sudah punya sesi = sesi TERBARU dibuka ulang via replay SSE (`?since=0`, context berlanjut, smoke live: agent mengulang jawaban turn sebelumnya), bagian “Sesi” di drawer = riwayat + tombol “+ Sesi baru (Conductor)”, REST `GET /api/sessions?projectId=` + `listProjectSessions` (terbaru-dulu dari last event)
- [x] **P1-PRJ-7** TaskTree model (D19): TaskNode hierarki `{id,parent,title,status,assignee,refs(job/step),artefak}` + event `task.node.*`; TaskList = proyeksi flat dari tree · _A · 1.5d · dep P1-PRJ-1_ → refresh → pohon utuh dari replay (tanpa state kedua), ✅ sesi dev 7: kontrak `TaskNode`+`ProjectEvent` (discriminated union `task.node.created/updated`), tabel `project_events` (append-only), ProjectStore menulis event DI TRANSAKSI yang sama dengan mutasi task (REST & tool `todo_*` semua lewat sini → tak bisa drift), proyektor murni `taskTreeFromEvents` + `flattenTree`, REST GET `/api/projects/[id]/tree`, `parentId` di CreateTaskRequest + `addArtefak` di UpdateTaskRequest; smoke live: pohon nested + artefak ter-replay; +4 test (total 49)

- [x] **P1-PRJ-8** **Hapus project + bersihkan SEMUA artefak** (request user): sesi & event-nya, task & project*events, file workspace (MEMORY.md project, uploads, reports), revisi file, audit MCP, ruangan+run dungeon (bila kind dungeon), **skill persona & metering DIPERTAHANKAN** (skill = milik persona; usage = akuntansi jujur) · \_A · 1d* → hapus project demo → semua artefak lenyap, project lain utuh, ✅ v0 dev-10: `runtime.deleteProject(id)` (turn in-flight sesi project di-abort dulu, loopCache dibuang), store method baru `deleteProjectSessions` (transaksi: sessions+events+messages+approvals+approval_memory), `deleteProjectData` (tasks+project_events+projects), `deleteRevisionsUnder` (prefix LIKE di-escape, folder sibling mirip nama tak ikut), `McpAuditStore.deleteForSessions`; REST `DELETE /api/projects/:id` → `DeleteProjectResult` (jumlah item dibersihkan); UI: tombol ✕ per project (muncul saat hover) → konfirmasi merah 2 langkah dengan penjelasan apa yang dihapus vs dipertahankan + ringkasan hasil; +2 test (urutan persis runtime 4-store 1-DB, isolation prefix sibling)

### P1-DUN, Dungeon: arena latihan persona (Studio §13.8; D20)

- [x] **P1-DUN-1** Tipe ruang `dungeon` (bukan project produksi) + format misi `mission.yaml` (goal, sumber belajar, acceptance, skill target) + runner sesi sandbox terisolasi · _C · 1d_ → misi contoh "riset dokumentasi Phaser" parse & jalan, ✅ v0 dev-10: kolom `projects.kind` (migration ringan); misi di `workspace/dungeons/<slug>/mission.yaml` (zod `Mission`, seed **phaser-research**); runner = ruangan project kind `dungeon` (session otomatis sandbox ke folder misi via machinery P1-PRJ-2), prompt misi WAJIB ditutup `skill_propose`; run async + persist `runs.json` (restart → sweep failed; 1 run aktif/misi); REST `/api/dungeons`; UI v0 di tab Skill. Arena penuh = P1-DUN-4
- [x] **P1-DUN-2** Skill inventory per persona: registry skill milik + lifecycle `draft→tested→ready` (sambungan flow P1-MEM-3) + UI daftar "apa yang persona ini bisa" · _C+B · 2d_ → persona menampilkan skill + statusnya, ✅ v0 dev-10: loader parse `metadata.yui.status` + `personas` (default seed = ready); **accept draft = `tested`** (review manusia; blind-eval DUN-3 yang naikkan `ready`); `setSkillStatus` untuk DUN-3; tab Skill tampil chip status (`◐ diuji manusia`/`✓ siap`) + persona pemilik; dungeon run menghasilkan draft milik persona
- [x] **P1-DUN-3** Eval acceptance skill: misi verifikasi buta otomatis (hanya lulus bila skill benar) + threshold `tested→ready` (§12.17) · _S · 2d · dep P1-DUN-1_ → skill lulus eval berubah jadi `ready`, ✅ v0 dev-10: evaluator buta = **sesi hakim fresh** persona misi di ruangan dungeon yang sama (anti-bias: nilai hanya dari kriteria acceptance + bukti folder + `skill_view`); verdict `VERDICT: LULUS/GAGAL` baris terakhir (parser ambil TERAKHIR, anti draft di tengah); lulus → `setSkillStatus` ready; hasil persist `.eval.json` per skill (pending/pass/fail + alasan + judgeSessionId); trigger manual tombol **Eval buta** di tab Skill (REST `POST /api/skills/eval`, async, polling field `eval` GET /api/skills); hanya skill `tested` dengan misi target cocok yang bisa dieval
- [x] **P1-DUN-4** Dungeon UI (arena): pilih persona → jalankan misi → progress live → skill dihasilkan · _B · 2d · dep P1-DUN-1..3_ → 1 persona selesai misi research nyata & skill-nya `ready`, ✅ v0 dev-10 (revisi arah user): **halaman terpisah** (tombol ⚔ Dungeon di sidebar, bukan section di tab Skill); **buat latihan custom**: pilih persona + nama skill target + mode, `riset mandiri` (persona cari sendiri / URL awal) ATAU `bahan ajar file` (⬃ upload pdf/xlsx/csv/md → `materials/` auto-jadi sumber misi); kriteria lulus editable (default per mode, dipakai eval buta); misi user vs bawaan dipisah + hapus; progress run polling 5 dtk; prompt misi kini dukung sumber URL & file (read_file/doc_read); REST `POST /api/dungeons/mission`, `POST /api/dungeons/[slug]/materials`, `DELETE /api/dungeons/[slug]`; kontrak `Mission.origin` + `CreateMissionRequest`; +4 test
- [x] **P1-DUN-5** Assign gating: roster project menampilkan skill readiness persona; persona tanpa skill fase ditandai “belum siap” · _C · 1d · dep P1-DUN-2 + P1-PRJ-3_ → roster menandai siap/belum per fase, ✅ v0 dev-10: peta fase→kategori skill (`readiness.ts`: research/design/develop/testing/documentation; planning & delivery = inti tanpa gating); readiness = skill milik persona (tested/ready, draft tidak) kategori fase; REST roster GET + field `readiness`; UI roster chip per fase `research ✓ / ✕` (tooltip skill siap / hint latih di Dungeon)

### P1-MDL, Multi-model per persona (Studio §13.10; D21)

- [x] **P1-MDL-1** Kontrak & runtime: `model` + `model_fallback` per persona di persona.yaml; parent & tiap delegation anak resolve model persona masing-masing · _A · 1d_ → Conductor & Scholar jalan di model berbeda dalam 1 run, ✅ sesi dev 10 (`43387b5`): `model-router.ts` (urutan resolusi: **override file Settings** `data/model-overrides.json` → **persona.yaml** `model.primary.name/.fallback` → default env getter hot-swap); `LoopDeps.routeModel(personaId)`, loop & delegasi anak resolve per persona; UI Settings tabel "Model per persona" (blur = simpan, kosong = default) + REST `/api/settings/models`; kontrak `ModelRoutes`/persona `ModelRoute.name/fallback`; +11 test router. P1-MDL-2 (router kualitas/biaya) & MDL-3 (indikator biaya) menyusul
- [x] **P1-MDL-2** Router model: map peran→model + smoke test kecil per model (tool-call 2 langkah; quirk dinetralkan `normalizeToolSchema`, pelajaran GLM 1210) · _A · 1.5d · dep P1-MDL-1_ → model gagal smoke → fallback otomatis, ✅ v0 dev-10: `provider/smoke.ts`, tes minimal tool-call 2 langkah (`ping_check` WAJIB dipanggil, bukan balas teks), schema dinetralkan normalizeToolSchema, race timeout ganda (provider hang pun tetap gagal rapi ≤45 dtk); router +`markHealthy` (lulus smoke = cooldown dibersihkan); runtime `runModelSmoke()` kumpul semua model aktif (default+fallback+route tiap persona) → gagal = markUnhealthy → route jatuh ke fallback otomatis; auto setelah ganti provider (Settings), manual REST `POST /api/settings/provider/smoke`; UI Settings panel "Uji semua model" (✓/✕ + latensi + "fallback otomatis aktif"); +4 test
- [x] **P1-MDL-3** UI settings: model picker per persona + indikator biaya + metering per persona tetap akurat (sambung P1-CRED-4) · _B · 1d · dep P1-MDL-1_ → ganti model persona tanpa restart, ✅ v0 dev-10: picker per persona sudah dari MDL-1 (hot-swap tanpa restart); **indikator biaya** = kolom "Est. biaya" di Settings → Metering (total + per model) dihitung dari token metering P1-CRED-1 × price book; **price book** `data/model-prices.json` (kontrak `ModelPrice`/`PriceBook`; `core/model-prices.ts` load/upsert + `costOf`); REST `GET/PUT /api/settings/models/prices`; editor harga inline di panel Metering (per 1 jt token in/out + mata uang USD/IDR, blur=simpan, baris = model terlihat di metering + yang sudah berharga); model TANPA harga = biaya tak dihitung (tampil "—", bukan 0, jujur); token per persona tetap akurat (ledger CRED-1); attribution biaya matrix persona×model penuh menyusul di CRED-4; +2 test

### G-ALPHA, SIAP TESTING #1 (internal alpha)

- [ ] Smoke E2E (P0-QA-1) + skenario persona blind test green di staging
- [ ] Metering akurat (<2%) & saldo tidak pernah minus
- [ ] Sandbox: no-escape checklist lulus (path, network, resource, fork bomb)
- [ ] 10 pengguna internal aktif 1 minggu tanpa data loss (session resume 100%)
- [ ] Trace + error dashboard bisa dipakai debugging harian
- [ ] Runbook alpha (known issues + cara lapor)

---

## P2, Multi-platform & UX penuh (±10 minggu)

### P2-MOB (mobile)

> **D23 (2026-11): mobile = REMOTE SAJA via portal relay** (switch host, action-based, bukan mirroring; matrix ARCH-PORTAL §4). Seluruh MOB memakai `@yuika/relay-client` + kontrak RemoteAction/RemoteEvent (P1-PRT-1/2), streaming & approve LEBIH DULU lewat envelope relay, REST langsung hanya bootstrap. Urutan setelah P1-PRT selesai.

- [ ] **P2-MOB-1** Expo app: shell + generated client dari kontrak · _B · 3d_, **+ D23: pair via portal (login/token), pilih host dari `list_hosts`, join relay**
- [ ] **P2-MOB-2** Chat streaming + resume di mobile · _B · 3d_, **+ D23: via envelope relay (message.delta), resume = session.snapshot**
- [ ] **P2-MOB-3** Push notification (Expo Notifications + FCM/APNs) + tap→approve · _B · 3d_, **+ D23: trigger approval.request dari host via relay; tap → RemoteAction approve**
- [ ] **P2-MOB-4** Persona picker + portrait (portrait = rig SVG OrinPortrait; Rive RN dibatalkan 2026-11) · _B · 2d_
- [ ] **P2-MOB-5** Mission Control mini (delegation/cron monitor) · _B · 2d_, **+ D23: delegation.update via relay**

### P2-DTL (desktop)

> **D23 (2026-11): desktop = HOST atau REMOTE (switch mode)**, host = develop lokal (runtime di shell); remote = kirim action ke host lain (termasuk web-host). Konsep lama "device relay worker ambil job eksekusi lokal" MELEBUR ke relay-client + mode host (P1-PRT); task lama dianotasi, tidak dihapus.

- [~] **P2-DTL-1** Tauri shell + reuse UI web · _B · 2d_, **+ D23: mode switch host/remote di onboarding** ✅ D47 dev slice: apps/desktop (Tauri 2, window→UI web, welcome.html onboarding host/remote, host spawn+health-poll API 3211, kill-on-exit; prod export statis+sidecar menyusul D48, lihat docs/PLAN-DESKTOP.md)
- [ ] **P2-DTL-2** Device relay worker (ambil job eksekusi lokal, report hasil; approval ketat) · _A · 4d_, **+ D23: tercapai via relay-client (host worker = P1-PRT-3 berjalan dalam Tauri; approval ketat tetap prinsip)**
- [ ] **P2-DTL-3** Auto-update + packaging (NSIS/MSI/DMG) · _B · 2d_ — config NSIS+icons scaffolded D47; aktif di D49 (docs/PLAN-DESKTOP.md)

### P2-AGT (autonomy & knowledge)

- [ ] **P2-AGT-1** Cron v1 natural-language + blueprint templates + push delivery · _A · 3d_
- [ ] **P2-AGT-2** Kanban review gates (request*review/approve/request_changes) + UI · \_C+A · 3d*
- [ ] **P2-AGT-3** Curator v1 (archive skill basi per persona; konsolidasi opt-in) · _C · 2d_
- [ ] **P2-AGT-4** Knowledge base: upload → ekstrak → index (pgvector) → pin di context · _C+A · 4d_
- [ ] **P2-AGT-5** Vault secrets per workspace (envelope encryption) · _A · 2d_
  - ⚠️ AMANDEMEN (2026-11): scope diperluas & DIGANTIKAN **P2-VLT-1..5** (Batch 12 · DISETUJUI, keputusan D27), vault sharing lintas persona (workspace/project/persona), nilai tak pernah masuk konteks model. Lihat section "Batch 12 & 14a" di bawah.

### P2-BIL & P2-GROW

- [ ] **P2-BIL-1** Billing v2: langganan premium (D11 entitlement lintas platform), invoice, dunning · _B · 3d_
- [ ] **P2-GROW-1** Desain skin/event/achievement (D10), spec + mockup, tanpa implement · _S · 2d_
- [ ] **P2-GROW-2** Growth timeline UI penuh (level, varian unlock, riwayat skill) · _C+B · 3d_

### P2-FLOW, Workflow engine & monitoring (Studio §13.3; D15)

- [~] **P2-FLOW-1** Format `workflow.yaml` deklaratif (fase, mode sequential/parallel, steps {persona,task,depends*on}, gate default ON) + validator zod di contracts + template 7 fase (planning→riset→desain→develop→testing→dokumentasi→deliverable) · \_C+A · 2d · dep P1-PRJ-3* → template valid parse & lint, **REKONSILIASI 2026-11 (ROADMAP-NEXT #1)**: TIDAK diadopsi bentuk file yaml, engine jalan via template + brief chat-driven (keputusan UX user 2026-11: kendali run hidup di tab Chat); validator tasklist (lintTaskList) jalan di `/api/projects/:id/tasks/validate`. Sisa: file yaml eksternal bila ada kebutuhan reuse template lintas project.
- [x] **P2-FLOW-2** Engine v0: run = DAG → job graph di queue; fase sequential satu-per-satu, fase parallel N delegation anak (cap per project) · _A · 4d · dep P0-DEL-1_ → run template di project demo jalan E2E, ✅ `workflow/engine.ts` + workflow-engine.test; e2e workflow.spec hijau
- [x] **P2-FLOW-3** Human gate antar fase (reuse approval engine: "fase X selesai, lanjut?") + resume run pasca-restart via replay event · _A · 2d · dep P2-FLOW-2_ → kill server mid-run → restart → run lanjut dari fase terakhir, ✅ event `workflow.gate.await/passed` + e2e FLOW-5 (gate approve ×6); resume via replay store
- [x] **P2-FLOW-4** Event `workflow.started/phase.entered/phase.done/step.started/step.done/workflow.done` (aditif ke YuiEvent) + replay `?since=` · _A · 1d · dep P2-FLOW-2_ → board di-refresh → state run utuh, ✅ contracts events.ts lengkap (+steer/paused/resumed/step.reassigned)
- [x] **P2-FLOW-5** Monitoring board UI: kolom fase, kartu agent jalan (sequential satu kolom / paralel berdampingan), progress persona, hasil per langkah, live via SSE · _B · 3d · dep P2-FLOW-4_ → 2 persona paralel terlihat jalan bersamaan + hasil terkumpul, ✅ WorkflowRunBar + WorkflowStepsCard + WorkflowTree; live via SSE tick
- [x] **P2-FLOW-6** Steering mid-run: pause/stop step, reassign ke persona lain, suntik instruksi (pola OpenBot Stop/Resume/Reassign) · _B · 2d · dep P2-FLOW-5_ → reassign mid-run tercatat di event & audit, ✅ e2e FLOW-6 (steer/reassign/pause/resume mid-run via chat)
- [x] **P2-FLOW-7** TaskTree board UI (D19): pohon task→subtask→step dengan kartu agent & status live; sequential/paralel terbaca dari struktur; klik node → sesi agent + steering · _B · 2d · dep P1-PRJ-7 + P2-FLOW-4_ → pohon delegasi live; refresh → utuh via replay, ✅ v0: TreeNode di drawer + board kanban 4 kolom (drag&drop → PATCH status, auto-refresh agent `todo_*`); papan TaskTree agent-live penuh tetap target G-BETA

### P2-PM, Persona Project Manager & planning flow skala besar (request user v0.6; D22)

> Kebutuhan user: project skala **besar**, iterasi **berkali-kali**, task **bukan 1–2 digit**.
> Division of labor (D22): **Yui Planner** merencanakan (brainstorm → dokumen perencanaan →
> task list detail), **Yui Conductor** mengeksekusi (delegasi sequential/paralel sesuai
> depends_on). Tiap fase flow (brainstorm → perencanaan → task list → design → eksekusi →
> testing → deploy) punya penanggung jawab + metrik keluaran yang terukur & termonitor.

- [x] **P2-PM-1** Persona **Yui Planner** (roster ke-8): manifest (spawnable*by user; bukan spawnable, Planner dipanggil langsung/user assign) + PERSONA.md (kepribadian PM: menuntut scope jelas, toleransi ambigu rendah, wajib rencana sebelum eksekusi, obsesi acceptance criteria) + toolset (todo\*\*, task_tree write, doc_write, consult) + skill seed `project-planning-basics` · *C · 2d · dep P1-PER-7\* → menerima brief besar → menghasilkan dokumen perencanaan + kerangka TaskTree, ✅ v0 dev-10: `packages/personas/yui-planner/` (persona.yaml expertise planning, toolsets, delegation can_spawn=[scholar,analyst,scribe], konsultasi saja, TANPA delegate_task: eksekusi ranah Conductor; spawnable_by=[user,yui-conductor] utk fase planning workflow nanti) + PERSONA.md (5 langkah wajib: pahami brief → consult → dokumen perencanaan docs/PLAN.md → task list acceptance+depends_on+assignee → minta persetujuan; aturan DAG & iterasi delta) + skill seed `project-planning-basics` (category planning, personas yui-planner); Conductor can_spawn + yui-planner; bentuk Orin **star**; roster test diperluas 8 persona + 1 test baru Planner
- [x] **P2-PM-2** Langkah **brainstorm multi-persona**: tool `consult`, Planner meminta pendapat scholar+analyst+scribe (paralel, pertanyaan terstruktur) → sintesis jadi SATU dokumen keputusan `docs/PLAN.md` project (bukan chat bebas: prompt planning, output terstruktur) · _A · 3d · dep P2-PM-1 + P0-DEL-1_ → brainstorm 3 persona → 1 dokumen sintesis, semua sesi terkutip di event/audit, ✅ v0 dev-10: `tools/consult-tool.ts`, 1–3 persona paralel via delegation runner yang sama (metering, cap maxChildren, event delegation.\*, audit berlaku); prompt anak FORMAT TETAP (PENDAPAT/RISIKO/SARAN/ASUMSI, ≤250 kata) agar bisa dikutip; return jawaban berlabel persona + instruksi sintesis (perbedaan pendapat = keputusan terbuka utk user); +3 test (2 persona paralel + prompt berformat, dedupe duplikat, persona asing isError rapi)
- [x] **P2-PM-3** **Task list detail** first-class: Planner generate TaskTree penuh dari planning doc, tiap task: deskripsi, acceptance criteria, depends*on, assignee persona, estimate; **validator coverage** (setiap acceptance fase ter-cover ≥1 task; DAG tanpa cycle) · \_A · 2d · dep P2-PM-2 + P1-PRJ-7* → brief besar → ≥30 task terstruktur, validator hijau, ✅ (2026-11-08): (1) Contracts, `TaskItem`/`TaskNode`/event `task.node.created|updated` += field detail aditif-optional (description, acceptance[], dependsOn[], estimate, phase, replace-semantik di update; Create/UpdateTaskRequest REST ikut); (2) Store, kolom description/acceptance/depends_on/estimate/phase (migrasi PRAGMA idempotent) di createTask/updateTask/taskFromRow; TaskTree projector propagasi detail → replay pohon utuh; (3) Validator `lintTaskList` (contracts, browser-safe): dependsOn dikenal + anti-siklus DFS warna, coverage fase (default 7 WORKFLOW_PHASES; custom requiredPhases), warning kelengkapan (acceptance/assignee/estimate), stats (total/with\*/phaseCoverage); (4) `todo_add`/`todo_update` menerima field detail (Planner menulis lewat tool) + REST GET `/api/projects/:id/tasks/validate`; (5) PERSONA.md planner + skill `project-planning-basics` mewajibkan detail & cek validator. Bukti: skenario brief besar → 35 task via `todo_add` nyata → lint OK tanpa error/warning; lint 5 test; REST validate kontrak; typecheck 6/6, turbo 5/5, e2e 10/10.
- [x] **P2-PM-4** **Matriks tanggung jawab fase** (RACI ringan): tiap fase workflow punya owner persona + metrik keluaran (brainstorm: dokumen disetujui user; planning: % task punya acceptance; design: gate review; eksekusi: task done/test hijau; testing: laporan QA; deploy: checklist rilis), render di monitoring board · _B · 1d · dep P2-FLOW-5 + P2-PM-3_ → tiap kolom fase menampilkan owner + metrik live
  - ✅ (2026-11-08): kontrak `DashboardPhase`/`DashboardRun`/`ProjectDashboard` (contracts/project.ts, aditif); builder murni `core/src/project/dashboard.ts` (`buildProjectDashboard` + `scanProjectSignals` QA/approval-hold + `countReopened` dari event transisi); owner = roster `phases[]`; metrik live per fase = task done/total (TaskItem.phase), % acceptance (planning), gate mapping dari run terakhir (`passed`/`pending awaiting_gate`/`none`), verdict QA project-wide di kartu testing; REST `GET /api/projects/:id/dashboard` (rt.getProjectDashboard); UI `ProjectDashboardView` di atas tab Task (grid 7 fase: owner chip + bar + gate badge + qa chip)
- [x] **P2-PM-5** **Dashboard progres terukur**: burndown task (Belum/Kerja/Reviu/Selesai), health per fase (blocker aktif, task revisi, hold approval menunggu), ringkasan iterasi (run ke-N: selesai/total, delta vs run sebelumnya) · _B · 3d · dep P2-FLOW-5 + P2-PM-3_ → project 100+ task: progres & blocker terbaca sekali lihat tanpa scroll-cek satu-satu
  - ✅ (2026-11-08): burndown (todo/doing/review/done + % acceptance + unassigned) + health chips (reopened = transisi done→bukan-done dari project_events, pendingApprovals = requested tanpa resolved/expired, qaFail, delegationErrors) + ringkasan iterasi (run #N: stepsDone/Total + delta vs run sebelumnya, status chip), semua server-computed satu endpoint; test core `dashboard.test.ts` 5/5 (reopened, signals, RACI+qa mapping, gate 3-state, delta iterasi) + REST contract test + e2e FLOW-6 assertion (dashboard tampil saat run hidup)
- [ ] **P2-PM-6** **Iterasi berantai**: hasil acceptance fase testing/deploy → Planner susun run BERIKUTNYA (hanya task delta + regresi blocker, bukan restart dari nol); workflow.run*id berantai + link dokumen retrospektif singkat · \_A · 2d · dep P2-FLOW-3 + P2-PM-3* → iterasi #2 berisi task delta; riwayat run ke-1..N utuh

### P2-STU, Workbench multi-tab & surface (Studio §13.5; D16)

- [x] **P2-STU-1** Tab shell v0: tab chat/file/board/monitor dalam project home (state per tab; layout kolom desktop) · _B · 2d · dep P1-PRJ-6_ → pindah tab tanpa kehilangan state chat, ✅ Batch 6 (2026-11-08), **diamendemen sesuai feedback user (hari yang sama): satu tab = satu halaman**, saat tab lain aktif chat TERTUTUP penuh (bukan lagi layout kolom `lg:flex-row`; kolom dianggap sesak) dan tab aktif mendapat lebar penuh. Chat tetap ter-mount (disembunyikan CSS, bukan unmount) sehingga draft composer, scroll, dan streaming tetap valid saat kembali. Penggabungan tab (Board/Tools, Docs→Files, Config & Logs jadi drawer) disepakati dikerjakan BATCH BERIKUT. Bukti: e2e workbench STU-1 versi baru (chat hidden saat Files aktif; draft selamat setelah kembali).
- [x] **P2-STU-2** Terminal tab: `xterm.js` ↔ PTY di sandbox (generalisasi `run_command`); user & agent share sesi terminal; approval untuk perintah berisiko · _A+B · 4d · dep P0-SEC-1_, ✅ Batch 2: TerminalManager core (satu sesi per project, backend docker-sandbox dgn egress / fallback shell lokal pipes; ring 400KB; dispose ikut runtime) + tool `terminal` agent (output tail 4k, quiet-detect; SAFE: node/npm install|ci|run|test/git read+commit/ls-cat-echo, npm publish, git push, curl, rm → approval card) + REST/SSE api (sessions, stream replay+live, input, buffer, DELETE) + tab Terminal web (xterm lazy no-SSR, lokal-echo, SSE), e2e T1-T3 hijau → agent menjalankan CLI & output muncul di tab yang user lihat
- [x] **P2-STU-3** File tab: tree + viewer + diff hasil edit agent (di atas file tools) · _B · 2d · dep P1-PRJ-2_ → diff write_file agent terlihat, ✅ v0 sesi dev 10 (`75a1ad5`) + diff penuh (`4136722`): tab **File** (tree + viewer ≤256 KB, `safeProjectPath` anti-traversal) & **`FileRevisionStore`**, write_file merekam snapshot isi LAMA pra-timpan (cap 20/file, no-op & >256 KB skip) → dropdown "revisi…" di viewer → `diffLines` (LCS, subpath `@yuika/core/project/diff`) → diff ±N baris berwarna; +11 test, **FIX bug user (2026-11-08)**: buka file/upload/diff sempat 401 "authentication required" karena `pick/showDiff/upload/poll-sync` pakai `fetch` polos tanpa token → semua diganti `authFetch`
  - ✎ fix test-user: tree kini via `projectRoot()` absolut (dulu readdir relatif cwd Next → selalu `[]`); auto-refresh 5 dtk + tombol ↻ + ⬆ Upload dokumen.
  - ✎ fix test-user #2: **file tak bisa dibuka**, effect reset di FileTab bergantung identitas `loadTree` (dep `sel`) → tiap klik file sel ter-reset null; kini reset hanya saat ganti project (latest-ref).
  - ✎ **Tim = infinite canvas** (request user): hold-drag = pan (Pointer Events + capture), scroll = geser, Ctrl+scroll/tombol ± = zoom (35–250%), ⌂ reset; grid dot ikut bergeser; tanpa dependency baru.
- [x] **P2-STU-4** Browser tab v0 read-only: _(amandemen 2026-11: mode Live = P2-SCR-3 Batch 14a, reader Static tetap fallback)_ server-side proxy + render (screenshot/DOM), domain allowlist per project, **security review = gerbang** (risiko §11) · _A · 4d · dep P0-SEC-1_ → agent membuka URL riset & user melihat halaman yang sama, ✅ Batch 6 (2026-11-08): tab Browser read-only, `packages/core/src/browser/reader.ts` (allowlist per-project `.yuika/browser.json` → env `YUI_BROWSER_ALLOW` → default example.com; SSRF guard IP-private/loopback/link-local/CGNAT/metadata + DNS resolve, pengecualian eksplisit `YUI_BROWSER_ALLOW_PRIVATE=1` dev/test; redirect manual max-4-hop tiap hop divalidasi ulang; content-type whitelist html/plain; cap 2 MB; timeout 15s; sanitizer script/iframe/object/embed/form/template + on\* + javascript:/vbscript:/data: + URL relatif→absolut) + iframe `sandbox=""` klien (tanpa allow-scripts/same-origin) + REST `GET /api/projects/:id/browser/fetch|visits` + riwayat `browser_visits` (agent `web_fetch` tercatat byRole=agent → user buka ulang halaman sama) + SECURITY-REVIEW-BROWSER.md (checklist 10 risiko + known limitations: DNS-rebinding race, sanitizer regex → mitigasi iframe sandbox). Bukti: unit reader 7/7 + api kontrak + e2e STU-4 (server loopback di-spec, script distrip, host luar allowlist 403).
- [ ] **P2-STU-5** MCP Figma connector (OAuth P1-MCP-2; bind ke persona design, D17) · _C · 2d · dep P1-PRJ-5_ → persona design membaca frame Figma di fase desain
- [ ] **P2-STU-6** ~~Eksplorasi pen.dev~~ → **digantikan Penpot** (pen.dev tidak open source, keputusan D18): pindah ke **P2-DSN-1** (eksplorasi repo `D:\projects\penpot`; deliverable sama: laporan referensi)
- [x] **P2-STU-7** Docs tab: viewer/editor markdown deliverable + ringkasan run · _B · 1d · dep P1-PRJ-6_ → laporan run terbuka sebagai doc, ✅ Batch 6 (2026-11-08): tab Docs, kiri daftar Run reports (GET runs, klik → sintesis markdown per fase/step/gate di klien) + Documents (semua file .md project via files API); kanan render komponen Markdown. Bukti: e2e STU-7 (upload deliverable-note.md → terbaca sebagai doc ber-heading)., **MERGE (feedback user 2026-11-08): tab Docs dihapus, fungsinya diserap tab Files** (satu konsep artefak project): seksi **Run reports** di atas tree file (dot status, klik → sintesis markdown), file `.md` default ter-render dengan toggle **Rendered/Source**, revisi & diff tetap hanya utk file asli; tab pill turun dari 10 → 9. Bukti: e2e STU-7 versi baru lewat tab Files (heading ter-render + toggle source + seksi Run reports).

### P2-DSN, Pipeline desain→kode via Penpot (Studio §13.9; D18)

- [x] **P2-DSN-1** Eksplorasi Penpot (repo `D:\projects\penpot`, tunggu clone selesai): API publik, plugin system, export/tokens, kemampuan render, **+ opsi mekanisme embed** (iframe scoped / komponen frontend / plugin, rekomendasi untuk tab Design) → laporan `docs/refs/penpot.md` + keputusan cloud vs self-host (§12.15) · _C · 1d_ → peta kemampuan API vs kebutuhan studio + rekomendasi mekanisme embed, _verif: `docs/refs/penpot.md`, keputusan: self-host (CSP) + RPC API v0 + iframe share-link viewer + MCP resmi v1 + exporter WASM untuk artefak; checklist verifikasi runtime disiapkan_
- [ ] **P2-DSN-2** Penpot connector, **mekanisme diputuskan (DSN-1)**: jalur utama v0 = **RPC API + access token** (create/update file headless via `update-file`, share-link per halaman, snapshot); MCP server resmi = jalur v1 (Streamable HTTP `/mcp`, plugin di sesi embedded); binding ke persona Designer (D17) · _C · 2d · dep P2-DSN-1 + P1-PRJ-5_ → persona Designer membuat/mengubah file Penpot dari dalam turn (headless)
- [ ] **P2-DSN-3** Tab Design = canvas Penpot **TER-EMBED di platform** (bukan link/app terpisah, D18): scope v0 ramping, lihat, navigasi halaman/frame, zoom, artefak ter-link ke node TaskTree; mekanisme embed sesuai DSN-1 · _B · 2d · dep P2-DSN-2 + P2-STU-1_ → desain fase `design` terlihat live di tab tanpa keluar app
- [ ] **P2-DSN-4** Pipeline design→kode: fase `develop` membaca file Penpot (shapes + tokens via API) → generate komponen kode → diff di tab File → acceptance di human gate · _A+C · 3d · dep P2-DSN-2 + P2-FLOW-2_ → frame sederhana → komponen kode + diff (ekspektasi v0: komponen+tokens, bukan pixel-perfect, D18)
- [ ] **P2-DSN-5** Persona Designer final (roster ke-7, sudah diputuskan, lihat P1-PER-7): skill seed Penpot dilatih lewat dungeon + misi acceptance · _C · 1d · dep P2-DSN-2 + P1-PER-7_ → Designer lulus misi dungeon Penpot → skill `ready`
- [ ] **P2-DSN-6** **Golden path flow ramping** (garansi flow utuh walau fitur lean): E2E test alur, agent Designer buat frame (fase `design`) → user lihat live di tab ter-embed → fase `develop` baca → generate komponen → diff, semua tanpa keluar platform · _S · 1d · dep P2-DSN-3 + P2-DSN-4_ → skrip golden path hijau 2× berturut

### G-BETA, SIAP TESTING #2 (closed beta)

- [ ] Mobile TestFlight/Play internal track terdistribusi ke 20 tester
- [ ] Push E2E (approval dari lock screen < 10 detik)
- [ ] Relay desktop: security review (scope tool, approval path) lulus
- [ ] Credits: audit akurasi bulan pertama + refund flow
- [ ] Support channel + feedback widget + triage SLA internal
- [ ] Analytics dasar (activation, retention, cost per workspace)
- [ ] Load: 100 sesi paralel, p95 turn-start < 2 dtk
- [ ] **(Studio)** Run workflow 7-fase template E2E di project demo (≥2 fase paralel), monitoring board live, resume mid-run lulus
- [ ] **(Studio)** Terminal & browser tab: security review lulus (path, egress, SSRF, allowlist) · binding MCP Figma bekerja di satu persona saja
- [ ] **(Studio v0.5)** TaskTree board live: pohon delegasi utuh via replay; steering per node jalan
- [ ] **(Studio v0.5)** Pipeline Penpot E2E minimal **ter-embed**: canvas hidup di tab Design (user tidak keluar platform); persona Designer produksi file di fase `design` → dikonversi komponen kode di fase `develop`; golden path (P2-DSN-6) hijau
- [ ] **(Dungeon)** ≥1 persona dilatih lewat misi research nyata (mis. Phaser) → skill `ready` → di-assign ke project; gating terlihat di roster
- [ ] **(Multi-model)** ≥2 model berbeda aktif untuk persona berbeda dalam satu run; fallback per persona terbukti; metering per persona akurat

---

## P3, Ekosistem (coarse; rinci saat masuk fase)

- [ ] Marketplace: persona (fork/remix) + skill + MCP, review otomatis (lint/scan/sandbox smoke) + moderasi + rev-share
- [ ] Teams: multi-user workspace, pool credits, role & permission
- [ ] Voice per persona (STT/TTS streaming)
- [ ] Self-host edition (docker-compose + license server D11 + grace offline)
- [ ] Curator konsolidasi LLM opt-in + backup/rollback

## P4, Skala (coarse)

- [ ] Visual workflow builder (node graph)
- [ ] Eval harness perilaku persona (regression suite, pola batch_runner Hermes)
- [ ] Sandbox microVM (Firecracker/gVisor) plan enterprise
- [ ] Enterprise: SSO, audit export, BYO-KMS, SLA

---

## Watchlist Risiko (ringkas, detail PLAN §11)

| Risiko minggu demo                 | Mitigasi sekarang                                                                                                          |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Model ogah mendelegasikan          | W0-1 pilih model kuat; W5-C1 3 varian prompt; fallback skenario tanpa Conductor                                            |
| Rive makan waktu                   | Timebox 3 jam (W3-C1) → fallback CSS sudah final ABI-nya                                                                   |
| Scope creep                        | OUT list DEMO-WEEK-1 §3.2; reviewer tolak PR di luar scope                                                                 |
| SSE race / resume                  | W4-B2 + W5-A1; replay `?since=` adalah kontrak, bukan bonus                                                                |
| Utang demo menumpuk                | P0 = fase membayar `DEMO-SHORTCUT`; grep rutin; G-P0 tidak boleh dilewati                                                  |
| Workflow engine scope creep        | D15: DAG deklaratif template dulu; builder visual = P4; gate antar fase default ON; state hanya lewat event                |
| Browser embed = permukaan serangan | D16: proxy server-side default-deny, allowlist per project; review = gerbang P2-STU-4                                      |
| Paralel = biaya & race             | Cap concurrency per project; metering per step; replay untuk debug race (event = sumber kebenaran tunggal)                 |
| Studio menggeser kernel            | Urutan P1-PRJ → P2-FLOW → P2-STU; kernel tidak boleh tahu UI (contract-first)                                              |
| Dungeon skill basah                | Eval acceptance wajib (blind test P1-PER-5) + curator (P2-AGT-3); misi hanya di sandbox; tanpa lulus = tetap `draft` (D20) |
| Multi-model quirk & biaya          | Normalisasi schema terpusat (GLM 1210) + smoke test per model + fallback per persona + metering/budget per persona (D21)   |
| Penpot ops & API berubah           | Mulai token API (cloud/self-host ringan); adapter tipis + pin versi; self-host penuh bareng D11 (D18)                      |

## Konvensi Task Baru

1. Task baru masuk fase aktif dengan ID berikutnya, jangan sisipkan di tengah.
2. Task tanpa owner = belum siap dikerjakan.
3. Task > 2d harus dipecah saat planning.
4. Setiap bugfix P0/P1 menambah 1 test invariant bila relevan (pola Hermes: 1–2 invariant test per fix).

## Batch fix 2026-11 (feedback user pasca-rest)

> **MCP tidak lagi spam reconnect:** singleton runtime kini di-tag HASH SOURCE
> `createYuiRuntime` (dulu per module-instance → tiap route API baru di-compile
> dev = runtime dibuang-dibuat ulang = SEMUA server MCP reconnect menumpuk);
> health ping 30→60 dtk.
> **Delegasi PARALEL beneran:** tool calls dalam satu round kini `Promise.all`
> (dulu di-await berurutan → "paralel" Maestro ternyata sequential); hasil tetap
> di-append berurutan. Cap delegasi default 2→3 (budget + runner + teks Settings).
> **"child gagal: Socket timeout":** timeout provider default 120 dtk→5 mnt via
> env (`YUI_PROVIDER_TIMEOUT_MS`), model reasoning + konteks MCP besar bisa
>
> > 120 dtk sampai token pertama; berlaku openai-compat/anthropic/gemini.
> > **Hardcore Mode tuntas:** approval mode "auto" → cap iterasi 64
> > (`YUI_MAX_ITER_HARDCORE`) bukan 16, selesaikan sampai jawaban final tanpa
> > minta "lanjutkan".
> > **Chat tanpa timelapse:** buka sesi lama = snapshot di-hydrate SATU fetch →
> > satu render (dulu delta di-replay satu-satu = efek streaming ulang).
> > **Kartu delegasi klikable** → langsung buka sesi persona anak.
> > **Restrukturisasi tab (10→6):** Chat · Tim · Task (Papan+Pohon via drawer
> > "Log Task") · File · Trace · Konfigurasi (menu Roster/Memori/Skill ala
> > Settings non-modal). Tab Sesi → header Chat: status persona di tengah +
> > dropdown sesi + tombol sesi baru di kanan.
> > **Scrollbar compact** 7px bertoken (default Windows terlalu tebal).
> > **MCP cold-start tak lagi -32001 & mati permanen:** timeout handshake naik
> > 60 dtk→150 dtk (`connectTimeoutMs`) + kegagalan connect STARTUP kini masuk
> > reconnect backoff 2s..300s (dulu: satu warn lalu mati sampai restart walau
> > cache `uvx`/`npx` sudah terisi) + handshake gagal → proses anak dimatikan.
> > **Menu Enhancer → Persona (character studio ala game, permintaan user):**
> > `PersonaStudioView`, tab **Characters**: roster persona (level/XP growth
> > nyata) + preview maskot hidup `OrinPortrait` dengan emote (7 state) + **ganti
> > wujud geometri** (15 bentuk, persist `workspace/persona-shapes.json` via
> > REST `/api/personas/shapes`; reaktif di SEMUA UI via module-store +
> > `useSyncExternalStore`) + **skill loadout** (attach/detach chip, accept draft
> > latihan langsung); tab **Missions** + **Training history** (warisan Dungeon,
> > polling run live). Kontrak `OrinShapeKey`/`PersonaShapeOverride` (contracts).
> > **Orin v8 “Larger Star” + geometri organik v6 penuh** (lihat commit a433824):
> > 15 bentuk path filled membulat (v4 stroke-based dihapus), bintang 1.18×
> > HANYA siluet, gradient radial + soft shadow + kilau mata ganda, rig v8
> > (blink halus, gaze smoothing, squash seragam bola, look smoothstep).
> > Spec Rive: `docs/ART-DIRECTION.md` (P1-PER-1).
> > **Konsep Runner masuk PLAN §13.5** (port registry + preview iframe + jembatan
> > Penpot), belum dikerjakan, menunggu fase.

### 2026-11 · Housekeeping penutup fase (post-P0, pasca character-select)

- [x] **Bersih-bersih fase** (commit menyusul): PersonaPicker, hapus komponen
      `PersonaPicker` (nav sidebar lama), `usePersonaGrowth` + `GrowthBadge`
      (0 pemakai; level bar sudah di card Persona), re-export & import mati;
      orinShapes, hapus `personaShape()` (pemanggil = usePersonaShape),
      `personaShapeKey` jadi internal; ui, hapus `CardHead` (0 pemakai) +
      ekspor index tak terpakai (buttonClass, TabItem, ButtonProps, ChipTone,
      CardVariant); web deps, hapus `zod` (0 import) & `@rive-app/react-canvas`
      (dipasang ulang saat P1-PER-2 runtime Rive); hapus artefak
      `docs/favicon_io/` (duplikat public/), log tmp, `e2e/.tmp/*`;
      SettingsModal, ModelRoutesEditor pindah penuh ke page Persona
      (`PersonaModelModal`, tombol gear card identitas, "Check Connection").
- [x] **Rename scope package `@yui/*` → `@yuika/*`** (semua: contracts, core,
      web, api, personas, skills): package.json + import path di source/test,
      turbo.json `with`-graph, Dockerfile `--filter`, docs, lockfile regenerate;
      env `YUI_*` & konfigurasi lain tidak berubah (hanya nama package).
- [x] **Push pertama ke GitHub** (`ZamIzzudin/Yuika`): audit sensitif bersih
      (`.env`/DB/workspace tak pernah masuk history, dua string `sk-…` hanyalah
      fixture dummy test; `demo.db-shm/-wal` dikeluarkan dari tracking), merge
      `dev/p0-kernel` → `main` (epic P0 25/25 + housekeeping + rebrand @yuika/\*),
      seluruh 138 commit ditulis-ulang author atas nama pemilik repo, branch
      `main` + `dev/p0-kernel` ter-push → CI (.github/workflows/ci.yml) kini
      dapat berjalan.

### 2026-11 · P1-INF-1 auth gate (bagian 1)

- [x] **P1-INF-1 (password auth + gerbang tenant)**, ✅ 2026-11: kontrak
      `AuthCredentials/AuthUser/AuthSession/AuthStatus` (contracts/auth.ts);
      auth store SQLite terpisah (`YUI_AUTH_DB`, default auth.db), password
      scrypt+salt (timingSafeEqual), token sesi 32B random disimpan HANYA sebagai
      SHA-256 hash (TTL 30 hari, purge expired); REST `/api/auth/register|login|
logout|me`; middleware preHandler Fastify: mode lokal selama 0 user
      (backward-compat, smoke/latihan tetap jalan), setelah user pertama semua
      route non-/api/auth wajib Bearer (header, atau `?auth_token=` untuk SSE
      EventSource); web: `authFetch` (Bearer otomatis via localStorage) mengganti
      semua fetch API + `AuthGate` (form sign in/create account + badge sign out,
      oval latar ala CharacterStage); fix latent bug: fetch `/api/personas` tanpa
      guard `r.ok` → `setPersonas(undefined)` crash saat 401. +5 test API (mode
      lokal, register/duplikat, 401→token→200, logout, validasi zod) · e2e
      `auth.spec.ts` (mode lokal → gate → login salah/benar → persist reload →
      sign out; afterAll hapus users agar spec lain tetap mode lokal). Magic link
      (butuh infra email) & workspace multi-tenant per user menyusul (bagian 2).

### 2026-11 · P1-PER-3 runtime Rive (+ QA handoff artist)

- [x] **P1-PER-3** Ganti PersonaPortrait fallback → Rive runtime + pre-load · _B · 2d_, ✅ 2026-11: dep `@rive-app/react-canvas` dipasang lagi. **`components/rive/`**: `riveMap.ts` (kontrak by-name: PersonaState→mood 0–5, OrinShapeKey→shape 0–14 via SHAPE_ORDER, daftar input number+trigger, spec ART-DIRECTION §5 jadi kode) & `RiveStage.tsx` (probe HEAD aset → 404 = fallback OrinPortrait SVG **tanpa mengubah perilaku hari ini**; prefers-reduced-motion → fallback; ErrorBoundary + onLoadError → fallback; `warmRive()` pre-load idle sekali per src; aksi trigger via prop `{name,nonce}`; `stateMachine` param baru non-deprecated; aset non-kontrak: play animasi pertama). Dipakai di PersonaPortrait (hero 220 + compact 40) & CharacterStage hero 200, **grid persona tetap SVG** (1 canvas = 1 WebGL context). **`/dev/rive`** halaman QA handoff artist: status load, artboard+daftar animasi, checklist input vs kontrak (Contract missing ✓/✗), 7 PersonaState → mood, 9 tombol trigger, toggle SM off untuk aset non-kontrak; `sample.riv` (contoh publik Rive, Truck/idle-curves-bounce) untuk menguji canvas hidup. e2e `rive.spec.ts` ×3 (fallback missing → SVG, sample → canvas+laporan kontrak, halaman utama tetap SVG). P1-PER-2 tinggal drop `orin.riv` ke `apps/web/public/rive/` → semua portrait otomatis menyala. Bonus housekeeping: `auth.db`/`-shm`/`-wal` (runtime, terbawa `git add -A` kemarin) di-untrack + .gitignore.

### 2026-11 · Rive dicabut total (keputusan produk)

- [x] **Cancel jalur Rive**, ❌ CANCELLED 2026-11: user memutuskan Yuika tidak
      memakai aset Rive. Semua runtime P1-PER-3 (commit 2416cdb: `components/rive/`,
      `/dev/rive`, `public/rive/sample.riv`, `e2e/rive.spec.ts`, CSS `.rive-wrap`,
      integrasi PersonaPortrait/CharacterStage) **dihapus bersih**; dep
      `@rive-app/react-canvas` di-uninstall. Rig SVG `OrinPortrait` v8 = portrait
      final (fallback-selamanya menjadi satu-satunya jalur). `docs/ART-DIRECTION.md`
      ditandai arsip (nilai hidupnya: prinsip karakter & tabel 15 bentuk yang
      memang sudah implement di SVG). P1-PER-2 & P1-PER-3 dicancel; P2-MOB-4
      ganti catatan (SVG). Verifikasi pasca-cabut: tsc web bersih · e2e 4 spec
      passed (auth/smoke/persona-studio/orin).
  - Fix UX (menyusul commit 9bb3d1b): tombol **"Set up account"** di pojok
    kanan-bawah saat mode lokal, sebelumnya user pertama tidak punya jalan
    masuk via UI (gerbang hanya aktif setelah ada user); form bisa dibatalkan
    ("keep this server open"). e2e auth+smoke tetap hijau.

### 2026-11 · Keputusan arsitektur multi-platform: Yuika Portal (repo terpisah)

- [x] **ARAH PRODUK, portal akun + linked device + relay**, ✅ 2026-11: repo
      baru `D:\projects\yuika-portal` (fondasi v0 terimplementasi & teruji; lihat
      `docs/ARCH-PORTAL.md` di sana, dokumen keputusan tunggal). Ringkas:
  - **Akun pribadi** dibuat di portal (bukan di host), portal = pusat identitas;
    host memegang kunci sesi lokal (offline-friendly), portal dihubungi hanya
    saat pairing/unlink. **Implikasi: P1-INF-1 bagian "workspace multi-user per
    server" DITUNDakan/diganti**, self-host Yuika tetap mode-lokal ala Gitea,
    identitas user bermigrasi ke portal (auth.db lokal = solusi final utk
    single-owner, bukan interim).
  - **Linked device ala WhatsApp**: 3 slot (desktop/mobile/web) ×1 per jenis,
    pairing via QR/copy-token sekali pakai (TTL 120 dtk, sha256 di DB),
    pengganti WAJIB menunggu unlink manual dari portal.
  - **Relay** = satu endpoint publik, multiplexer BUTA (payload E2E: X25519
    ECDH + HKDF + AES-256-GCM, AAD from|to); host & remote connect keluar;
    join hanya sesama akun yang sama; dua remote live bersamaan sesi sama.
  - **Matriks platform (final)**: Web = HOST saja · Desktop = HOST/REMOTE
    (switch mode) · Mobile = REMOTE saja (switch host) · semua host bisa
    diremote (host wajib online, konsekuensi sadar).
  - **Remote = action-based** (intent terstruktur + event delta), BUKAN screen
    mirroring, natural bagi Yuika karena YuiEvent + REST sudah ada.
  - **Plan/billing defer**: launching free-tier; hook `accounts.plan` disiapkan.
  - v0 portal: crypto (9 test) + relay ws integrasi (5 test) + web Next
    (register/login, device manager QR/unlink, claim API, slot clash 409) +
    demo alur penuh `npm run demo:relay`.
  - Task lanjutan menyesuaikan: P2-MOB-2/3/4/5 (mobile remote via relay),
    P2-DTL-1/2 (desktop host/remote switch + device relay worker), detail
    roadmap §7 ARCH-PORTAL. Rive RN di P2-MOB-4 sudah dicancel sebelumnya.

## Batch 7 · Research Engine + Batch 8 · Live Browser (adaptasi brief "Remote Browser & Research Tool")

> **Batch 7 SELESAI (2026-11)**, disetujui user termasuk RS-1b (news/market/social) setelah diskusi use case riset bebas topik & posisi Camoufox (opsional terakhir). Batch 8 tetap rancangan.
> Dokumen lengkap: docs/PLAN-RESEARCH-LIVE-BROWSER.md. Akar pain user: (a) websearch Yui Scholar sering kena block, sistem bahkan belum punya tool web_search (hanya web_fetch fetch-polos, UA non-browser, tanpa SSRF guard); (b) tab Browser reader read-only kurang cocok untuk mencoba hasil build agent. Embed mapping + keputusan terbuka di dokumen. Menunggu persetujuan scope & est.

- [x] **RS-1a** Provider layer search + fallback chain hasil parsial · _M_, ✅ (2026-11): packages/core/src/research/, router researchSearch: cache → site-router intent-aware (news → market → social → docsites → wikipedia → github → stackex → hn, heuristic matches()) → engine umum (searxng bila YUI_SEARXNG_URL; ddg lite→html fallback nonofficial, YUI_RESEARCH_DDG=0 utk matikan). Merge prioritas provider + dedupe host/path + cap; provider gagal → errors[] jujur (agent ganti query, bukan menabrak ulang). Parser ddg & news RSS diekspor utk test.
- [x] **RS-2** Upgrade web*fetch · \_S*, ✅: pipeline researchFetch = assertBrowserUrlAllowed (BrowserReadError→ResearchError wrap) → robots.txt (parse group _, wildcard _ + anchor $, cache 1 jam; 404/hang = diizinkan → dev server aman) → domainThrottle (jeda per host) → fetch redirect-manual (tiap hop divalidasi ulang, max 4) → cap 2MB → Readability(linkedom)+turndown → markdown (fallback plain strip). Policy riset: .yuika/browser.json ada → dipakai (share dgn tab Browser); tanpa file = web terbuka; SSRF IP-private JALAN TERUS (celah lama web_fetch fetch-polos tertutup).
- [x] **RS-3** Tool web*search + persona · \_S*, ✅: registry web_search(query, limit 1–10 default 5), deskripsi arahkan "search first, never guess URLs"; web_fetch deskripsi baru (markdown, robots-aware); pesan error EN friendly (host_denied/private_blocked/robots_denied/budget). Toolset yui-scholar & yui-conductor + web_search. PERSONA scholar "How you work" di-rewrite (search first; timestamp utk angka; budget-aware); SKILL web-research prosedur baru + pitfall "guessing URLs" & "stooq ≠ realtime".
- [x] **RS-4** Cache + budget · _S_, ✅: research.db (terpisah dari db sesi, WAL, housekeeping 7 hari), table research_cache; TTL search 12 jam / halaman 72 jam; in-memory fallback. Budget ResearchBudget sliding window 1 jam per sesi: 10 query / 20 halaman default (env YUI_RESEARCH_MAX_QUERIES/MAX_PAGES); cache HIT tidak dihitung; habis → hasil kosong + error jujur.
- [x] **RS-5** Config · _S_, ✅: researchConfig(), YUI_RESEARCH_OFF (kill-switch total), YUI_SEARXNG_URL, YUI_RESEARCH_DDG, MAX_QUERIES/MAX_PAGES/DOMAIN_DELAY_MS; budget singleton tahan HMR (globalThis). Runtime: cache riset di-path.dirname(dbPath)/research.db, disuntik ke registerWebTools.
- [x] **RS-1b** Providers news/market/social (permintaan user: riset tak terbatas topik, pasar/berita/harga/sentimen) · _M_, ✅: news = Google News RSS (hl/id locale; parseNewsRss CDATA-safe) trigger kata berita/jadwal/konser/terbaru/…; market = CoinGecko simple-price (crypto live, symbol map 16 coin) + Stooq CSV (saham $TICKER & kurs USDIDR, DELAYED, ditandai jelas) → hasil baris harga sintetis + URL verifikasi; social = Reddit RSS search (top/bulan) + Bluesky searchPosts publik, proksi sentimen TANPA login (X/TikTok/IG tertutup → jalur resminya authenticated preview LB-2, bukan scraping; Camoufox TETAP opsional terakhir per brief).
- [ ] **LB-1** Process manager (spawn dev server + deteksi port) + Chromium headless CDP + screencast WS + input relay; tab Browser mode Live/Static · _M · ±3d_
- [ ] **LB-2** Agent shared-session via connectOverCDP + tools browser\_* + takeover indicator · *M · ±2d\*
- [ ] **LB-3** DevTools embedded (artefak pinned + WS proxy auth) · _M · ±2d_

> **Urutan eksekusi sisa pekerjaan → docs/ROADMAP-NEXT.md** (dibuat 2026-11: antrian prioritas tunggal + catatan rekonsiliasi docs + keputusan desain VLT-4).

## Batch 12 · Vault v0 + Batch 14a · Live Screen (DISETUJUI 2026-11, keputusan D24–D27)

> **Batch 12 SELESAI (2026-11)**, detail di BATCHES.md.
> **Batch 14a SELESAI (2026-11)**, SCR-0..4 + follow-up floating screen (ScreenPip + useScreenStream; tombol Float & Watch live). Detail di BATCHES.md. RESTRUKTURISASI lanjutan (hari kedua): bug header PiP fix, resize tepi, close=stop sesi, auto-shutdown YUI*SCREEN_TOOL_IDLE_MS, bubble chat Open Browser (event screen.state), tab Browser→Terminal penuh (reader dihapus; policy→Config), Logs=project-wide activity feed (/api/projects/:id/activity). Natural-language browser intent: PERSONA Scholar+Coder, sebut "browser" di prompt user → persona pakai browser*\* (bukan web_fetch).
> Sumber: docs/PLAN-WORKSHOP-LIVESCREEN-VAULT.md (benchmark `rokazo`, dipangkas).
> User: **A (Vault) & B (Screen) setuju eksekusi; C menyusul; D tolak semua.**
> Urutan eksekusi: Batch 12 duluan (independen), menyusul 14a.

### Batch 12 · Vault v0 (P2-VLT, supersede P2-AGT-5)

- [x] **P2-VLT-1** Store terenkripsi + kontrak vault: AES-256-GCM per record (AAD id+name+scope, nonce per tulis; primitif reuse packages/crypto), master key `YUI_VAULT_KEY`/`<data>/vault.key` (0600, warning backup), tabel `vault_secrets`, REST metadata-only (nilai tak pernah keluar API) · _A · 2d_
- [x] **P2-VLT-2** Kartu protected + tools `vault_request`/`vault_list`/`vault_forget`: varian kartu approval (nilai dibersihkan DOM-side saat submit; event hanya `hasValue`), scope workspace/project/persona + grant, switch "Save to Vault" (off = run-only, dihapus saat run berakhir, adaptasi rokazo) · _A+B · 2d_
- [x] **P2-VLT-3** Jalur pakai backend-injected: `secret_http` (origin persis+port, redirect ditolak, HTTPS wajib, 30 dtk deadline, 1MB/20k char, response di-redact) + command variables (env export `UPPER_SNAKE`, nama reserved `LD_*|GIT_*|NPM_CONFIG_*|YUI_*|PATH`, redact plain/base64/urlencode dari semua output) · _A · 2d_
- [x] **P2-VLT-5** Redaksi nilai aktif per-run (perluasan redact.ts) + audit `vault.used` (metadata saja) + **e2e negatif wajib**: nilai menyamar TIDAK pernah muncul di trace/SSE/listCommandLog/konteks model · _A · 1.5d_
- [x] ~~P2-VLT-4~~ **fill_login, SELESAI v0 (blok C, 2026-11)**: tool `request_login {origin, submit?}` (scholar+coder), vault auto-use record `login:<origin>` (kind login, scope persona, value JSON {user,pass}, resolveForUse+redaksi aktif VLT-5) TANPA kartu; bila belum ada → event `login.requested` (metadata-only: origin+deadline YUI_LOGIN_TIMEOUT_MS default 120s) → kartu chat 2 field (LoginFillCard: username/password uncontrolled, dibaca DOM-side saat submit lalu di-clear; toggle Save to Vault default ON + Submit form default ON) → REST POST /api/login/:requestId/fill|skip → `resolveLogin` → `screenFillLogin` CDP (input[type=password] pertama + input text/email terdekat sebelumnya; native setter + event input/change; requestSubmit), nilai TIDAK PERNAH di event/state chat/model. Helper `screenEvalJson`. Related-origins v0 = origin persis (SSO chain lintas domain menyusul, catatan lanjutan)

### Batch 14a · Live Screen Scholar (P2-SCR, menyerap LB-1..3)

- [x] **P2-SCR-1** (=LB-1) Screen manager core: playwright-core Chromium headless CDP 127.0.0.1 (binary `YUI_BROWSER_EXEC` → cache playwright → Chrome/Edge), Page.startScreencast JPEG (idle ≤2fps `YUI_SCREEN_FPS_IDLE`, aktif ≤15fps), input relay mouse/key/scroll + setDeviceMetricsOverride, lazy start + idle-kill, WS screencast/input (auth pola terminal; projectId binding) · _A · 3d_
- [x] **P2-SCR-2** (=LB-2 inti) Agent shared-session: `browser_*` tools via connectOverCDP sesi yang sama dengan yang di-stream; **takeover lease tunggal pola fence** (adaptasi rokazo screen-lease.ts), user takeover → tool persona yield ber-bound (max-wait + auto-release); chip "KAMU mengendalikan" · _A · 2d_
- [x] **P2-SCR-3** Profil browser persist per (project, persona) `.yuika/browser/<persona>/` + selector screen tab Browser (Preview | Scholar) + **EKSKLUSI `.yuika/browser/*` & `preview-profile/` dari tab Files/tree/artefak** · _B · 1.5d_
- [x] **P2-SCR-4** `request_takeover` persona: tool + kartu non-blocking "Needs you" (reason wajib sebut origin) + tombol Ambil alih/Lewati + deadline auto-skip + lease release · _A · 1.5d_
- [x] **P2-SCR-6** watch QA ✅ Batch 14b (2026-11): persona QA menonton live screen persona LAIN read-only, tools `qa_watch {target,on?}` (watcher keep-alive sesi target + transparansi `watchers` di ScreenState; idle close skip selama ada watcher), `qa_snapshot {target}` (snapshot sesi target tanpa lease; masking password di sumber + redactActive), `qa_check {item,status,note?,target?}` → event `qa.check` (kontrak; NON-BLOCKING, tanpa gate/kartu) → activity feed tab Logs (Chip tone ok/danger by status). File `tools/qa-tools.ts`, manager `qaWatch()` + kondisi idle `watchers.size === 0`. **Amandemen 14c (temuan test user via Sherlock)**: resolusi target qa_watch/qa_snapshot kini pintar, persona id polos dicari di SEMUA sesi aktif (cross-project otomatis utk id unik, flag `crossProject`), full key `project/personaId` diterima langsung, id ambigu → daftar kandidat, id salah/tidak ada → error menyertakan `activeScreens` (key+url+title+status semua sesi hidup) supaya persona self-correct turn berikutnya; `on:false` ke sesi mati → idempoten (bukan error). **Amandemen user 2026-11**: `qa_watch`+`qa_snapshot` DIBERIKAN JUGA ke Analyst (permintaan "perhatikan apa yang dibuka Hiro" harus jalan dari persona data, bukan rekonstruksi riwayat); `qa_check` (verdict) tetap eksklusif Sherlock
- [x] **P2-SCR-7** remote watch via relay ✅ (2026-11): kontrak remote aditif v1.1 (+act `watch_screen`/`unwatch_screen`, +ev `screen.state`/`screen.frame` ~1fps JPEG base64, +field `host.state.screens`; remote lama buang ev tak dikenal, aman). Host: `PortalHostService` watch registry (1 watch/remote v0), `subscribeScreen` viewer++ (keep-alive sesi), pump interval `YUI_REMOTE_SCREEN_MS` default 1000ms + dedupe frame identik + cap 200KB; remote pergi/unwatch → unsubscribe otomatis. Web: panel "Live screens" di /dev/remote (list screens + Watch/Stop + render frame). Bridge `apps/api/src/portal/screen-bridge.ts` (mockable utk test)
- [x] **BATCH 13, WORKSHOP PERSISTEN** (P2-WKS-1..6, D24) ✅ (2026-11-08, Docker host tersedia, staging-first dilewati): kontrak `contracts/workshop.ts` (WorkshopState absent/starting/running/asleep/stopped/error, WorkshopInfo, log item, `.yuika/workshop.json`, default egress npm+GitHub) + event aditif `workshop.state`/`workshop.command`; core `workshop/manager.ts` (WorkshopHost tipis: DockerWorkshopHost CLI + LocalWorkshopHost fallback TANPA isolasi w/ warning; lifecycle start/sleep(idle|user)/recover(volume dipertahankan)/reset(volume dibersihkan)/destroy + exec auto-wake + audit by persona + ring log + uptime + idle watchdog `YUI_WORKSHOP_IDLE_MS`) + `workshop/store.ts` (SQLite lokal sendiri, host-local, aman mode PG session); volume `/home/node` uid 1000 (persist terbukti lintas sleep/wake, test Docker ASLI); egress reuse proxy host P1-MCP-4 (`HTTP(S)_PROXY` → host.docker.internal; allowlist kosong → `--network none`); cap memory/cpus/pids + cap-drop ALL + no-new-privileges; tool `run_in_workshop` (absent → minta user buka panel; SAFE-heads bebas approval; output redacted) di coder+operator; WKS-3 terminal: workshop hidup → `docker exec -i` (home persist), else jalur lama; REST `/api/projects/:id/workshop{,/log}` + `/start|sleep|recover|reset|destroy|exec`; UI panel Workshop (Config tab): status/lifecycle/egress/run/log + konfirmasi destruktif. Test: workshop 7/7 (5 fake + 2 docker asli) · tool 3/3 · roster +REST · turbo 5/5 · typecheck 6/6 · e2e 15/15
- [x] **BATCH 13b, WORKSHOP: SATU DUNIA FILES** (follow-up test user #3: “install express”) ✅ (2026-11-08): temuan, Hiro install express jatuh ke sandbox disposable (install hilang saat container mati) + terminal workshop `docker exec` tanpa cwd (npm init menulis ke volume, bukan workspace project) + npm gagal diam-diam di sandbox (HOME=/root read-only). Fix: (1) container workshop sekarang BIND workspace project di `/home/node/project` (nested di atas volume; volume tetap utk cache npm hangat) + cwd default exec/terminal = `/home/node/project` → file = satu dunia dengan tab Files/write_file/run_command sandbox; reset membersihkan VOLUME saja (file project utuh, diuji docker asli). (2) tool `terminal` agent kini attach ke container workshop bila hidup (deps workshop+projectRoot dari runtime), sesi = sesi yang user lihat. (3) sandbox run_command/terminal: env `HOME=/tmp` + `npm_config_cache=/tmp/.npm` + `npm_config_update_notifier=false` (npm tak lagi gagal EACCES diam-diam; persona tak perlu workaround cache manual). (4) PERSONA.md Hiro §5 “Where to run commands”: urutan run_in_workshop (install/build, persist) → terminal (dev-server live) → run_command (verifikasi sekali-pakai); desc tool diperjelas. Test: workshop 7/7 + bind-mark & reset-keep-bindmark · sandbox/terminal/run-command 38 total · turbo 5/5 · e2e 15/15
- [x] **BATCH 13c, WORKSHOP MIGRASI + HEAL + COMMAND LOG PERSIST** (fix test user #4: terminal “● exited” + Commands kosong) ✅ (2026-11-08): akar, (a) container workshop dibuat pra-13b (volume /home/yui, TANPA bind /home/node/project) dipakai terus: `docker exec -w /home/node/project` langsung mati; (b) store bilang running tapi container hilang (docker rm/prune) tanpa jalur pemulihan; (c) command log terminal = Map in-memory → kosong setiap restart API; (d) test integrasi docker bocorkan container saat assertion gagal (ditemukan `yuika-ws-p_it_*` di docker user). Fix: label `yuika.workshop.layout=2` di container, ensureRunning mendeteksi container pra-label → rm -f (VOLUME utuh) → recreate layout baru (bind workspace); heal drift di start() (store=running + docker≠running → jatuh ke ensureRunning, bukan early-return); command log persist JSONL per workspace (`YUI_TERMINAL_LOG_DIR`, default tmp; lazy dir; load-from-file saat memori kosong, restart API tak lagi menghapus view Commands); afterEach docker-test membersihkan container test (filter pid test). Test: workshop 9/9 (fake: heal drift; docker asli: migrasi label → pwd=/home/node/project + marker di host) · terminal +persist · turbo 5/5 · typecheck 6/6 · e2e 15/15.
- [x] **BATCH 13d, TERMINAL DOCKER `-i` + APPROVAL CARD WORKSHOP** (fix test user #5: terminal “exited” terus + Hiro menolak dirinya sendiri) ✅ (2026-11-08): reproduksi via kode asli (tsx + path project user) menemukan akar SEJATI, `startSandboxSession` tidak pernah pass `interactive: true` → argv `docker run` TANPA `-i` → `sh` EOF → exit 0 instan tanpa output. Bug bawaan P2-STU-2 (jalur docker tak pernah diuji integrasi; test hanya fixture lokal). Fix: `-i` selalu untuk sesi interaktif + test regresi docker ASLI (pwd → /workspace). Sekalian UX WKS-2 sesuai spec asli: workshop absent → run_in_workshop memunculkan KARTU APPROVAL di chat (egress allowlist dicantumkan; approved → auto-start + exec; declined → error jelas), user tak lagi disuruh pindah tab ke panel; PERSONA.md Hiro + tool desc di-update ("ask naturally, retry after approval"). Test: workshop-tool 4/4 (approve→start+exec, decline→no-exec) · terminal +docker asli · turbo 5/5 · typecheck 6/6 · e2e 15/15.
- [x] **BATCH 13e, CLEANUP PROJECT + MENU AUTO-CLOSE** (fix test user #6) ✅ (2026-11-08): (1) `deleteProject` kini AWAIT `workshopManager.destroy(id)`, container+volume+row workshop ikut terhapus saat project dihapus (tanpa ini container `yuika-ws-*` menumpuk di docker host); kontrak `DeleteProjectResult.deleted` + `workshop: boolean` (aditif). (2) Dropdown header (persona picker + Sessions) auto-close: hook `useMenuAutoClose` (ui/menu.ts), klik di luar, Escape, dan pemilihan item menutup menu; hack `blur()` lama dibuang. Accordion (Thinking/Trace/Settings) sengaja tak diubah (bukan menu). Test: delete-project +workshop field · turbo 5/5 · typecheck 6/6 · e2e 15/15.
- [x] **BATCH 16, HOME & TEAM ASSEMBLY** (permintaan user 2026-11-08: hapus freespace, home page + typing, project modal, playground assign ala docs/Orin Playground) ✅:
      (1) FREESPACE DIHAPUS, semua sesi hidup di project; boot SELALU ke HOME (restore localStorage project dihapus; tombol Home = logo sidebar).
      (2) HOME: typing "Hello, Let's Build Something!" → hapus → "Hello, Wanna Build Something?" (reduced-motion → final langsung) + kartu project; kartu New project pertama → FORM MODAL (create dari sidebar dihapus).
      (3) TEAM ASSEMBLY: project tanpa sesi → layar "Build your own team", ring kartu float ala orbit lama (dekorasi 3 elips + float-yui) + PLAYGROUND fisika di tengah: klik kartu = ASSIGN (maskot OrinPortrait ANIMASI spawn jatuh, SEKALI: objek fisika by personaId di ref-map, tak pernah re-create; hover tak menyentuhnya; maskot z-20 DI ATAS overlay detail), klik lagi = UNASSIGN. Fisika ala referensi: gravitasi + collision impuls + STACKING (saling timpa), idle hidup (think scheduler: rangkaian hop / hop senang / dengung sway / jeda; crouch antisipasi), DRAG & THROW (pointer capture, kecepatan sampel 110ms, clamp), TAP = sapa (hop kecil), squash-spring + lean; TANPA label nama di playground. Detail hover = radial overlay transparan→canvas + fade/scale in-out (OrinPortrait 170 + nama + deskripsi). Start Session = dropdown gaya header Chat (details+glass-panel+auto-close) + tombol (≥1 assign).
      (4) ASSIGNMENT = ROSTER (project.yaml): runtime.createSession ENFORCE persona ∈ roster (dungeon dikecualikan; error English); assignProjectPersonas / ensureFullProjectRoster (merge, role=expertise); workflow run → SEMUA persona auto-assign; delegasi Maestro → onChildSpawn merge-assign anak.
      (5) TAB TERMINAL hidden kecuali Hiro/Neo ter-assign (gating live via event yui:roster-changed dari Config Roster & assign/unassign playground).
      (6) Config → menu PROJECT: edit nama+deskripsi (PATCH) + toast + refresh sidebar/header.
      Tests: roster-assign 2/2 (ensureFullRoster dipanggil startRun; onChildSpawn dg projectId) · turbo 5/5 · typecheck 6/6 · e2e 15/15 (helper openProjectWithLead; smoke/terminal/workbench/workflow/orin ke alur baru; timeout 240s orin-NaN & FLOW-gate anti-flake paralel).
- [x] **D27, RENAME PERSONA + playground tenang** ✅: display name persona diganti (ID teknis yui-\* TIDAK berubah): Sherlock Yui→**Watson Yui** · Einstein Yui→**Pierre Yui** · Liebert Yui→**Rommel Yui** (names.ts alias + persona.yaml + PERSONA.md + map web TaskDrawer/TeamTree + literal test + sebutan proses QA). Playground: intensitas lompat dikurangi (jeda think 1.8-4.2s, hop-chain p=0.34 max 2 lompat, hop senang p=0.12, greet tiap 7-15s), tetap hidup tapi tidak hiperaktif. Turbo 5/5 · typecheck 6/6 · e2e 15/15.
- [x] **D28, Kartu Home "… Ago" + flex overflow trap fix** ✅: kartu project di HOME menampilkan jarak update terakhir (English: "Just Now" / "N Minutes/Hours/Days/Months/Years Ago", `<time>` semantic, live tick 30s). `projects.updated_at` kini di-bumptouch saat aktivitas nyata: sesi baru (createSession), assign/merge roster (playground/delegasi/workflow), save roster Config, task create/update (store). FIX KRITIS UI: Home pakai `justify-center` di scroll container → begitu daftar project melebihi viewport, kartu teratas (New project) terdorong ke luar jangkauan scroll (flex overflow trap) → mustahil diklik (e2e smoke terjebak "element is outside of the viewport"). Centering dipindah ke `my-auto` wrapper: pas → center, lebih tinggi → top-aligned & scrollable. Tests: project-store +1 (touchProject & task-update bump) · turbo 5/5 · typecheck 6/6 · e2e 15/15.
- [x] **D30, Files tab: tree profesional + preview rich (Shiki)** ✅: HARMONISASI TERMINAL + TEMA SHIKI. (1) TerminalTab: holder bg-[#0b0f14] border-slate-800 p-2 → bg-inset (#101010, PERSIS pane Files) border-line rounded-lg2 p-3; wrapper p-3 gap-2 → p-4 gap-2.5; xterm theme {background #101010, foreground #dcdcdc, cursor aksen #42a0ff, selectionBackground rgba(0,124,247,.30)}; status line slate/emerald/rose/amber → token text-dim/text-success/text-danger/text-warning. (2) TerminalFullTab (shell sebenarnya): hapus bg-[#0d1117] (transparan ikut canvas), header switcher → token (active bg-hover text-primary, rounded-md2), Commands list slate-800/900 → border-line bg-raised + pill success-soft/warning-soft/danger-soft + stderr text-danger + padding p-3. (3) CodeBlock: tema shiki github-light-default → github-dark-default (app dark #101010, token light low-contrast; fix kontras kode). Tests: typecheck ok · e2e terminal 1/1 · workbench 4/4.
- [x] **D29, Files tab: tree profesional + preview rich (Shiki)** ✅: (1) TREE minimalis-profesional: indent guides (garis vertikal per kedalaman), ikon per tipe file berwarna muted (FileTs/FileJs/FileMd/FilePy/FileCss/FileHtml/FileSql/FileImage/BracketsCurly), folder open/close accent, sort folder-dulu alfabetis, ukuran file muncul saat hover, header seksi Run reports/Files + badge jumlah, selected = accent-soft. (2) CODE PREVIEW: komponen CodeBlock, syntax highlighting Shiki (github-light-default, lazy singleton via dynamic import; fallback <pre> polos bila gagal), gutter nomor baris, header chip bahasa + tombol Copy; ext→lang map (ts/tsx/js/jsx/json/yaml/html/css/py/sh/sql/xml/toml/ini/diff). (3) MARKDOWN: Markdown.tsx dapat variant "doc" (heading skala dokumen h1 1.75rem + h2 bergaris, leading lega, blockquote accent-soft) + prop renderCode → fenced code di Files di-highlight via CodeBlock; chat tetap kompak polos (streaming murah). File .md: rendered default (rich) / source (CodeBlock lineNumbers). Semua string UI Files → English. Dep baru: shiki@4 (apps/web). Tests: turbo 5/5 · typecheck 6/6 · e2e workbench 4/4 (STU-7 render md + toggle source/rendered tetap hijau).
- [ ] **MENYUSUL (C)**: SCR-5 DevTools embed · P2-DUN-x dungeon QA

### Fix riset 2026-11-07 (laporan user project p_861f2edc, turn Scholar menggantung)

- [x] Chat Markdown: tabel GFM (delimiter + alignment :---: + escaped | + kolom mismatch aman + overflow-x) + task list - [ ]/- [x] (checkbox SVG), riset Scholar kini tampil sbg tabel, bukan pipe mentah · [x] Delete project "authentication required": ProjectPanel.remove() pakai fetch polos tanpa Bearer (kelas bug FileTab) → authFetch; sekalian 4 fetch polos lain: SSE snapshot resync x2 (page.tsx), dungeon materials upload + mission remove (PersonaStudioView), semua route non-/api/auth digating P1-INF-1
- [x] dns.lookup tanpa timeout di hostnameIsPrivate → race 5 dtk (unref) · throttle domainThrottle livelock self-requeue → reservasi slot sekali · ddg selalu dipanggil (+10 dtk/search) → hanya bila hasil site-router < 3, race 5 dtk · watchdog withTimeout 25s/45s di web_search/web_fetch · budget query 10→30/jam · pesan error tool EN, research.test.ts 24/24














### D50 — Mini launch: deploy VPS (SELESAI sesi D50)
- [x] Portal (operator, Dokploy): Dockerfile web+relay, compose dokploy, docs/DEPLOY-DOKPLOY.md (di repo yuika-portal)
- [x] Studio (self-host manual user lain): docker-compose.prod.yml studio-only (caddy+web+api, api tak dipublish, same-origin /api), deploy/Caddyfile, docs/DEPLOY.md (spek min, DNS, langkah, backup, troubleshooting)
- [x] Varian privat satu-VPS: deploy/docker-compose.with-portal.yml + Caddyfile.with-portal
- [x] Hardening: YUI_AUTH_REQUIRED=1 (gerbang tertutup sejak boot; me/authRequired ikut flag), CORS YUI_CORS_ORIGIN, healthcheck /api/auth/me, FIX LEAK auth.db/vault.key/*.db ter-bake ke image (.dockerignore)
- [x] Verifikasi: build image api+web+portal+relay OK, smoke api (401 gate, 0 user baked), compose config x3 OK, api auth tests 6/6


### D51 — Versi & mekanisme update self-host (SELESAI sesi D51)
- [x] GET /api/meta (exempt gerbang): version dari package.json root + latest dari GitHub Releases (server-side, cache 1 jam, tahan offline; YUI_UPDATE_CHECK=0 untuk off)
- [x] Settings footer AboutFooter: versi + link update bila release lebih baru
- [x] scripts/update.sh: release-tag-first (--main opsional), rebuild, tunggu healthcheck, panduan rollback; .gitattributes jaga LF script/Dockerfile/compose
- [x] Version bump 0.1.0 → 0.8.0 (selaras PLAN v0.8); DEPLOY.md section Updates ditulis ulang


### D52 — Varian deploy shared-VPS dengan Dokploy (SELESAI)
- [x] docker-compose.traefik.yml: tanpa caddy, tanpa host port; web+api join jaringan eksternal dokploy-network + label Traefik (router studio-web prio 10 / studio-api prio 100 /api/*, websecure + letsencrypt). DEPLOY.md section baru Sharing the VPS with Dokploy; update.sh via YUI_COMPOSE_FILE.


### D53 — Pembersihan anotasi development untuk repo publik (SELESAI)
- [x] Backup: d:/projects/yuika-dev-notes/annotations-backup.md (57 file + konteks) + salinan TASKS/BATCHES; sumber utama = git history
- [x] Pass 1-3 (terjemah penuh ke English, makna teknis dipertahankan): apps/api + apps/web + contracts + core + e2e + scripts + relay-client (367+ pasangan)
- [x] Pass 4 (strip mekanis token tag sisa, komentar saja): ~765 baris; uji coba pertama merusak sintaks (regex makan koma string) → restore + replay pass aman; tsc api+web hijau, api 49 + core 400 test hijau
- [x] URL portal fix masuk README/.env.example/DEPLOY.md/compose comments: https://yuika.notu.dev + wss://yuika-relay.notu.dev (domain studio user tetap placeholder example)
- [x] README: tabel "Which compose file to use"


### D54 — Split repo desktop & scaffold mobile (SELESAI)
- [x] ZamIzzudin/Yuika-Desktop: apps/desktop + PLAN-DESKTOP.md + build-desktop-web.mjs keluar monorepo; coupling 3 titik dipatch (tauri.conf frontendDist→dist/web repo desktop, beforeDevCommand→scripts/dev-web.mjs, lib.rs repo_root→YUIKA_STUDIO_DIR/sibling). Alasan: clone self-hoster bersih + feed Release server (dibaca /api/meta) tidak tercampur installer desktop.
- [x] ZamIzzudin/Yuika-Mobile: scaffold Expo SDK 58 blank-TS, identitas dark Yuika, placeholder pairing; LICENSE template Expo dihapus (keputusan lisensi menunggu user).
- [x] Studio repo: apps/desktop & script dihapus, README link repo desktop + penjelasan split release; api 49 test & web tsc hijau.


### D55 — CI installer desktop (pin studio ref) (SELESAI)
- [x] Yuika-Desktop: workflow_dispatch input studio_ref (tag/branch) + release_tag opsional; windows-2022 runner, sibling clone ZamIzzudin/Yuika@ref (STUDIO_TOKEN utk repo private, fallback anonim saat publik), rust-cache, artifact NSIS + draft release via softprops.
- [x] build-desktop-web.mjs self-sufficient: npm ci otomatis bila studio node_modules belum ada (CI & kontributor baru); package-lock.json desktop repo dibuat.


### D56 — Logo, live-refresh multi-klien, persistensi mode desktop (SELESAI)
- [x] Logo sidebar 404 di live: .dockerignore mengecualikan apps/web/public/android-chrome-*.png dari image → baris dihapus; redeploy studio memperbaiki web & desktop-remote sekaligus.
- [x] Data tidak ter-update antar klien: page.tsx refresh (focus + visibilitychange) → loadProjects + sesi project aktif + roster; sesi aktif sudah ter-cover resync SSE.
- [x] Desktop reset ke onboarding tiap launch: pick_host/pick_remote kini persist setup.json (app_config_dir); welcome.html auto-resume; ?reset=1 (Switch mode) menghapus setup. Perlu build installer baru.
- [x] Ikon installer/app pakai maskot Yuika: tauri icon dari android-chrome-512 → icon.ico + set png (repo desktop, commit terpisah).


### D57 — Density Tab Persona di zoom 100% (SELESAI)
- [x] User selalu browsing 90% zoom; di 100% stage persona terlalu padat/overlap. CharacterStage dikecilkan ~15%: maskot 200→168, cincin orbit 560/390/270→460/320/220, card kaca 300/320→272/288 (p-5→p-4, gap-3→2.5, tinggi max 520→440), chevron 44→40px makin dekat pusat, tipografi card turun 1 tingkat (h2 2xl→lg, body 13→12, tag 12→11), pill emote 12→11.


### D58 — Pisahkan konsep Connect-to-host vs Remote-control (SELESAI, tahap copy)
- [x] welcome.html: kartu remote kini "Open the full web app of a Yuika host in this window" + catatan eksplisit bahwa koneksi host = direct link tanpa Portal; remote control dari HP/browser kedua dipair di Portal.
- [x] /dev/remote di-rename "Remote (dev)" → "Remote console" + subjudul menjelaskan Web token & relay blind.
- [x] PortalSettings: langkah pairing memperjelas Desktop token = host yang DIKENDALIKAN; Web token = remote controller di /dev/remote.
- [x] ~~TAHAP BERIKUT: promosikan Remote console keluar /dev~~ DIBATALKAN D59: remote console dihapus seluruhnya (remote-control pindah ke mobile, desktop = webview host).


### D59 — Konsep pairing final: auto-link SSO + owner-lock, remote console dihapus (SELESAI)
- [x] Keputusan desain: pairing = auto-link SSO saja (web host sudah otomatis; desktop host sama karena jalur login identik); token/QR manual tidak dipakai lagi; remote-control murni = mobile (mendatang); remote desktop = webview host.
- [x] /dev/remote (Remote console) + e2e remote.spec.ts + proxy /api/remote-dev/claim dihapus; seksi Portal di SettingsModal dihapus (PortalSettings.tsx dihapus); route /api/portal/pair & unlink tetap ada (API, untuk keperluan lain/testing).
- [x] Owner-lock: SSO complete menolak (403) account portal berbeda begitu instance punya user portal → desktop remote yang menunjuk studio milik orang lain ditolak. store.ownedByOtherPortalAccount + test diubah (akun sama antar test karena db shared).
- [x] Verifikasi unlink live: portal Devices → relay sweep bye 4001 → sesi studio dicabut (butuh redeploy image studio agar aktif).
- [ ] Antrian: host relay service auto-start saat SSO + slot multi-host di portal (kind desktop 1-slot belum cukup untuk web host + desktop host bersamaan) + portal Devices page sederhanakan (token issuing dihapus) + mobile login → daftar host → interaksi relay.


### D60 — Fix MCP di deployment (SELESAI)
- [x] MCP filesystem gagal di deployment baru: katalog menunjuk {workspace}/reports tapi tidak ada kode yang membuat dir level-atas itu (yang dibuat hanya per-project/dungeon). Fix: mkdir reports di boot runtime (Docker + desktop sama).
- [x] MCP git gagal: image node:24-bookworm-slim tidak memuat binary git; mcp-server-git (GitPython) butuh git sistem. Fix: apt-get install git di stage api (bersama python3/make/g++/uv).


### D61 — Live browser di deployment: sidecar Chromium + CDP (SELESAI)
- [x] Mode sidecar: YUI_SCREEN_CDP_URL (http://host:9222 atau ws://...) → koneksi CDP shared browser-level (flat protocol multiplex); kosong = mode lokal (spawn per key, profil persist) tidak berubah → desktop host inline.
- [x] Isolasi per project×persona = CDP browser context (disposeOnDetach); stop key = closeTarget + disposeBrowserContext, browser & koneksi shared tetap hidup; sidecar restart → sesi remote ditandai failed, buka ulang = reconnect otomatis (login state hilang, context in-memory).
- [x] resolveCdpEndpoint: http:// → fetch /json/version → webSocketDebuggerUrl (UUID berubah tiap boot sidecar); ws:// lolos langsung.
- [x] Compose: service chromium (chromedp/headless-shell, --no-sandbox, --disable-dev-shm-usage) jaringan internal saja, tanpa port publik/Traefik; api env YUI_SCREEN_CDP_URL; .env.example + DEPLOY.md diupdate (catatan keamanan CDP).
- [x] Test baru (16 total screen): resolver, context per key, dispose saat stop satu key, recovery sidecar restart — via fake CDP ws server + http /json/version. Core 401 passed, tsc clean.


### D62 — Pairing fase B: host service otomatis via SSO + slot multi-host (SELESAI)
- [x] Device web (SSO auto-link) kini menjalankan HOST SERVICE penuh (bukan presence-only): setiap instance (studio deployment / desktop host) remote-controllable via relay sejak login; list_hosts mobile akan melihat semuanya. WebPresenceService dihapus (satu koneksi relay per instance, tidak ada duplikat).
- [x] Boot: host = hostDevice (pairing manual lama) ?? webDevice (SSO). auth-sso complete: start host service bila tidak ada host manual. Instance dengan host manual lama tidak tersentuh (kompatibel).
- [x] Unlink unified di PortalHostService: bye 4001 + guard everAuthed (4001 di auth pertama = relay tak kenal device, stop diam tanpa mencabut). Kind web → clearWebDevice + signOutPortalAccount (sesi dicabut); kind desktop/mobile → clearHostDevice + note unlinked. Test portal-unlink dirework ke jalur host.
- [x] Portal: MAX_WEB_DEVICES 3 → 5 (satu akun: studio + beberapa desktop host); test claim multi-slot diupdate.
- [x] Fix sidecar chromium live: entrypoint chromedp/headless-shell menjalankan browser di 127.0.0.1:9223 + socat 0.0.0.0:9222 → flag remote-debugging di command bertabrakan dengan socat (bind in-use). Command kini hanya flag perilaku browser.


### D63 — Hardening deployment & UX (SELESAI)
- [x] Narasi agent antar tool kini paragraf terpisah: delta teks segmen baru dibuka dgn "

" (loop.ts), streaming & replay SSE sama-sama kena; bubble jadi paragraf-per-langkah.
- [x] CDP resolver: Chrome 66+ menolak Host non-IP (HTTP 500, DNS rebinding protection) — hostname (chromium:9222) di-resolve ke IP dulu utk probe; webSocketDebuggerUrl balasan berisi IP tsb.
- [x] MCP git: boot meng-init workspace sbg repo (idempoten) — mcp-server-git menuntut path repository valid, /data/workspace tadinya cuma folder.
- [x] MCP instalasi user persist: tulis ke workspace/mcp.user.json (volume) bukan mcp.json (layer image); config efektif = base ∪ overlay, tombstone utk uninstall server base; token github selamat lintas redeploy.
- [x] UI: overlay modal digelapkan (bg-black/70 + blur tipis; drawer 60%) supaya konten di belakang tak bertabrakan.


### D64 — Pairing fase B lanjutan: B6+B7 (SELESAI)
- [x] B6: portal Devices page disederhanakan — UI issue-token/QR dihapus, satu daftar device auto-link + activity + unlink (endpoint pairing tetap sbg escape hatch testing).
- [x] B7 portal: OAuth client yuika-mobile (redirect custom scheme yuika://auth/callback, exact-match; web client tetap kebijakan D51b), token endpoint menurunkan deviceToken kind per client (mobile → kind mobile), endpoint discovery GET /api/relay-info (env PORTAL_RELAY_URL). Test oauth 30/30.
- [x] B7 mobile: login portal (PKCE via WebBrowser) → kunci device dibuat lokal @noble/curves (byte-format PKCS8/SPKI identik @yuika/crypto, interop diverifikasi dua arah) → claim device kind mobile (kunci stabil = idempotent; slot 1, 409 = minta unlink di portal) → SecureStore → relay: auth challenge Ed25519 + list_hosts live. UI dark teme Yuika (login → daftar host → sign out). Repo Yuika-Mobile pushed.
- [x] B8 mobile (SELESAI): remote control — RemoteSession (join sticky + retry, kanal data E2E seal X25519+HKDF+AES-GCM di crypto.ts noble, keepalive ping_host, antrian saat offline, bye 4001 → logged-out) + UI remote (status live, approval queue approve/reject + risk chip, daftar sesi, transcript streaming + composer + cancel). Interop seal dua arah vs @yuika/crypto verified; e2e headless fake relay 13/13. Live test menyusul dengan dev build Android (butuh host online: studio deployed / desktop host).
- [ ] B8 (next): live verification dengan dev build; screen watch (v1.1 watch_screen) + delegation.update UI menyusul bila perlu.

### D65 — Desktop packaged engine (P2-DTL-3) (SELESAI)
- [x] Host mode packaged build: esbuild apps/api → yuika-api.cjs + node.exe + tree better-sqlite3 di-bundle sbg resources Tauri (repo Yuika-Desktop commit ad66228). Verifikasi lokal: engine listen 3211, runtime init OK dengan provider key dari `app_data_dir/yuika.env` (passthrough env dari Rust).
- [x] Pitfall: strip prefix verbatim `\\?\` dari resource_dir (node EISDIR 'C:' sbg entry); versi node bundle dinamis dari ABI prebuilt better-sqlite3 terpasang (dev=137/node24, CI=127/node22); health timeout menampilkan ekor api.log (boot_failure_reason).
- [x] Menyusul: first-run UX tanpa file env (runtime lazy-config) + auto-update — SELESAI D117-D118 (lihat batch terakhir).


### D67 — First-run env wizard desktop (SELESAI; repo Yuika-Desktop 8613d18)
- [x] commands Tauri `env_status` (parse yuika.env → complete/baseUrl/model/providerKind/hasApiKey/apiKeyMasked char-safe) + `write_env` (merge KEY=VALUE preserve komentar) + helper env_file.
- [x] welcome.html host flow: cek env_status dulu — complete → startHost langsung; incomplete → modal wizard 4 field (Base URL, API key, Model, Provider kind optional) → write_env → startHost. Required trio: YUI_OPENAI_BASE_URL / YUI_OPENAI_API_KEY / YUI_MODEL (+ optional YUI_PROVIDER_KIND, dari runtime.ts).
- [x] Tanpa yuika.env engine gagal boot — wizard menutup jalur error itu di first-run.

### D68 — Welcome redesign (SELESAI; supersede visual D47/D56 shell)
- [x] apps/web/public/welcome.html full rewrite per brief: kolom centered 840px, token warna (#121212/#181818/#2563eb/#7db0ff), h1 28px, dua kartu flex:1 desc bottom-aligned + CTA (solid "Start local engine" vs outline "Enter host URL"), footer divider + info icon, dialog via scrim (urlScrim/envScrim, Escape/backdrop/data-close), last-used highlight subtle border rgba(125,176,255,.35), no auto-resume, plain fallback non-Tauri.
- [x] Verifikasi JS + screenshot Playwright (plain/shell/env-dialog/narrow). Tweak user lanjutan: hapus note redundan (9275b58).

### D69 — Codemagic CI/CD integration: MCP + skill + docs (SELESAI; user-verified: MCP terpasang & aman dipakai)
- [x] mcp-servers/codemagic/index.mjs — REST client x-auth-token (auth merge default SDK env): cm_apps, cm_app, cm_start_build (workflowId = NAMA workflow di codemagic.yaml), cm_builds (status via list; GET /builds/:id TIDAK ADA), cm_wait_build (poll 20s), cm_cancel_build, cm_artifact_url (public URL sementara). Smoke: tools/list 7, 401 dummy token, pesan token jelas.
- [x] Keputusan: HANYA catalog entry (build/tinggi, form CM_API_TOKEN) — TIDAK di base mcp.json (server butuh token, auto-register = entri mati); uninstall tombstone otomatis dibersihkan installFromCatalog saat re-install.
- [x] packages/skills/codemagic-builds/SKILL.md (loop operasional persona) + docs/CODEMAGIC.md (referensi agent-executable: konsep, endpoint + contoh, checklist project baru, playbook kegagalan; diverifikasi vs docs resmi + probe live route).
- [x] Yuika-Mobile: codemagic.yaml (android-release: linux, node22/java17, versionCode=CM_BUILD_NUMBER, prebuild+assembleRelease signed keys/, artifact APK; trigger push main).

### D70 — Host data reset (SELESAI; user-verified; konsep docs/PLAN-RESET-DATA.md)
- [x] packages/core/src/reset.ts — dua scope (work = semua data kerja; factory = + yuika.env; desktop shell ikut hapus setup.json → welcome lagi). Boot-time finisher: engine quiesce (relay bye + dispose) → tulis reset.pending → exit(87) → supervisor restart → createYuiRuntime jalankan executePendingWipe SEBELUM store dibuka (aman Windows: semua handle mati). Artefak: db±wal/shm, vault.db±wal/shm, vault.key, budget.json, model-prices.json, .yuika/ (profil browser), workspace/; api.log & update flag SELALU selamat. reset.log = satu-satunya survivor log.
- [x] API POST /api/settings/reset {scope, confirm:"RESET"} → 400 salah phrase, 409 pending, 202 → deferred quiesce+exit (deps injectable untuk test). UI Settings section "Reset": radio work/factory + copy survivor + input type-to-confirm → state resetting → poll /api/meta → reload otomatis.
- [x] Desktop lib.rs: ApiProcess simpan PID; monitor thread own Child — exit 87 → baca reset.pending (factory → remove setup.json) → respawn engine → webview reload (factory: welcome.html?reset=1); exit lain → kembali ke welcome. kill_api via PID (taskkill /T /F, kill -9).
- [x] Test: core reset.test.ts (artefak per scope, wipe tmp-dir, marker korup → work, idempoten, api.log/yuika.env selamat sesuai scope) + api.test.ts kontrak reset (400/409/202 stub) — 23 hijau; cargo check bersih.

### D71 — Update satu-klik dari studio (SELESAI)
- [x] POST /api/settings/update-run (env-gated YUI_UPDATE_SSH_TARGET; tanpa env = 400 dengan pesan arah DEPLOY.md): spawn ssh detached (BatchMode, key /run/yuika-update-key ro, port opsional) → host `cd $YUI_UPDATE_DIR && nohup ./scripts/update.sh`; flag data dir update-in-progress.
- [x] GET /api/meta + canRunUpdate + updateRunning (flag cleared otomatis saat versi = terbaru). AboutFooter Settings: tombol "Update now → vX.Y.Z" saat tersedia & configured; saat berjalan: poll meta 4s → reload otomatis begitu versi baru aktif.
- [x] Compose ×3 varian + .env.example: YUI_UPDATE_SSH_TARGET/_PORT/_DIR/_KEY_FILE (mount /dev/null default); DEPLOY.md section setup key (ssh-keygen, authorized_keys, host-gateway).

### D72 — Remote Mobile v1.2 "Mission Control" (SELESAI; menunggu build APK + deploy studio oleh user)
- [x] Contracts v1.2 aditif (remote.ts) + docs/portal/CONTRACTS-REMOTE.md amandemen A.1-A.3. Lihat Batch FIX terbaru di BATCHES.md untuk rincian.
- [x] Host dispatch mission-control (apps/api/src/portal/service.ts): projects/tasks/files/team/activity/sessions, personas, session.create (roster merge host), settings penuh (modes/budget/provider/routes/usage/MCP), reset.run (D70 reuse), terminal shared (watch per remote, detach-only), list_screens. 22 test hijau (portal.test.ts).
- [x] Mobile rewrite project-oriented: bottom tab Projects/Screens/Settings → project 7 tab (Chat/Tasks/Files/Team/Activity/Terminal/Browser); markdown bubble + filter role tool; skeleton; auto-scroll near-bottom; maskot 9 persona (react-native-svg); display name resmi; request() RPC rid; stale-fix refresh on message.done; Settings penuh tanpa sign-out host; reset ketik RESET. tsc bersih.
- [x] docs/TEST-REMOTE-MOBILE.md — 19 test case manual (MC-1..MC-19) + tabel 15 catatan → fitur.
- [ ] Verifikasi user: deploy studio v1.2 → build APK baru → jalankan TEST-REMOTE-MOBILE.md.

### D73 — Mockup redesign 2025-11 → implementasi RN mobile (SELESAI; menunggu build APK + verifikasi user)
- [x] Mockup single-source `yuika-mobile/design/mockup-current.html` iteratif screen-by-screen (commits a9624c2..04da1d3): Orin v8, Nunito, icon SVG Lucide + toast, projects card stat row, mission-control FAB nav (grid/X + overlay + navcard spring/stagger), sheet di atas FAB, files typed icons, terminal Live chip + send icon, chat send icon + "No Messages Yet", FAB clearance input bar, Settings menu 4 row + FAB nav 4 item, Run → paper plane, catatan SafeArea. User menyatakan puas → implementasi.
- [x] Fondasi: react-native-safe-area-context (5.11.1) + expo-font; Nunito 4 weight (assets/fonts, Google Fonts ttf); `Txt` auto weight→fontFamily (RN 0.88 Text function component — patch global tak mungkin); Icon.tsx 28 symbol digenerate dari sprite mockup (stroke currentColor, 20px default); ToastProvider + useToast floating (auto-hide 3.4s, anim slide-up) menggantikan ErrorBox di semua screen.
- [x] Mascot rewrite Orin v8: 15 shape persis studio (geometri 400x400 + fy/gs/es/bodyScale), gradient radial mixHex, mata kapsul + highlight, breathe 5.3s + blink 5.6s (listener re-render); override persona-shapes aktif (sherlock=trap usulan).
- [x] FabNav reusable: overlay 0.55 + navcard 228px (item 44px, active accent-soft, stagger 32ms) + FAB cluster (action accent 48px optional + menu grid↔X), bottom = inset+84 (FAB) / +146 (navcard) — clearance di atas input bar sesuai mockup.
- [x] RemoteProvider: tabbar icon+label (folder/monitor/gear 21px, active accent bold), back header chev-l, SafeArea top/bottom (stack screens dapat bottom padding agar input bar tak tertutup gesture bar).
- [x] App: SafeAreaProvider + ToastProvider root; login Nunito + copy mockup; hosts row icon monitor/globe + "Open"; error → toast (bukan errorBox/alert).
- [x] ProjectScreen: tabchips dihapus → FabNav 7 item; new-chat FAB plus hanya tab Chat (sheet persona); files typed icons (file-code/file-text/file + chevron folder warn); activity ikon kind (wrench/check/arrow-r/alert/x danger); terminal chip Live/Exited center + Run → send icon; error toast; PullList paddingBottom 140 (FAB clearance).
- [x] SettingsScreen: landing menu card 4 row (icon+title+desc+chev-r) → sub-screen back chevron + konten lama terdistribusi (Budget+Usage / Provider+Routes / MCP / Modes+Danger) + FabNav 4 item active per sub.
- [x] SessionChat send → paper plane 38x38; empty state "No Messages Yet". ProjectsScreen: stat row Doing/Review/Todo/Done + "Last update X ago" + header "N Projects with N Tasks" + ProjectSkeleton. FileViewer/ScreenView/ScreensScreen/Markdown → Txt + toast.
- [x] tsc bersih; catatan: hosts kind mobile pakai icon monitor (sprite tak ada smartphone; host kind langka).

### D74 — Sign-out symmetry: device melepas dirinya di portal (SELESAI; menunggu redeploy + APK)
- [x] Bug user: sign-out di studio / sign-out di mobile TIDAK otomatis unlink device di portal (arah portal→device saja yang ada: sweep bye 4001). Akibat: device tetap terdaftar di halaman Devices; slot mobile 1-per-akun tetap terisi → device mobile lain ditolak 409 sampai unlink manual.
- [x] Portal (yuika-portal) endpoint baru `POST /api/devices/unlink-self {deviceId, nonce≥16, sig}` — otorisasi signature Ed25519(deviceId|nonce) vs sign_pub tersimpan (identik auth relay §3), tanpa cookie akun; idempotent + event audit `unlinked` + rate limit claim; test 6 hijau.
- [x] Studio `apps/api/src/portal/self-unlink.ts` (best-effort 5s, kunci DIPERTAHANKAN utk re-claim idempotent): dipanggil `POST /api/auth/logout` (web SSO + host pairing manual, lalu stop host service) dan `DELETE /api/portal/unlink` (host device sebelum clear row).
- [x] Test `portal-unlink.test.ts` suite baru: logout → unlink-self valid utk KEDUA device + service stop + rows tetap; auth.test.ts isolasi portal-device db tmp (fix EPERM rmSync WAL).
- [x] Mobile `unlinkSelf()` (src/portal.ts, nonce b64 + sig, timeout 6s via AbortController) dipanggil di App.signOut sebelum clearSession (best-effort; portal down tidak menggantung).

### D75 — Operator delegation + mobile post-redesign fixes (SELESAI)
- [x] Delegation kini bukan monopoli Conductor: yui-operator (Neo Yui) dapat `delegate_task` (cap max_concurrent 2 vs conductor 3; depth tetap 1 — child tools minus delegate_task). Kasus user: clone repo → minta Hiro membaca kode → sebelumnya operator menolak assign. PERSONA.md operator + instruksi kapan mendelegasikan (coder/analyst/scholar/sherlock/scribe); planner TETAP konsultasi-saja (test eksplisit tidak diubah). Test persona-roster dikunci (operator toContain delegate_task, cap 2, can_spawn coder).
- [x] Mobile fixes pasca-redesign: (1) hosts row full-width (double padding root+list dihapus); (2) tombol "Open mission control" dihapus — whole project card pressable; (3) FAB nav dihapus dari Settings (menu list + back chevron cukup, padding bawah 32); (4) chat transcript windowing: render 8 bubble terakhir dulu, scroll ke atas memuat +16 dengan offset dipertahankan (transcript panjang tidak merender ratusan Markdown); (5) skeleton bubbles pengganti label "Loading transcript"; (6) bubble kosong difilter (role user/assistant + text non-empty).

### D76 — F1 mobile: Missions mini + push pipeline + pending replay (SELESAI)
- [x] **MOB-5 Missions mini** (mobile `MissionsScreen` + tab Missions): delegasi lintas project (list_projects → project.team per project, max 10), section Running now / Recently finished, live patch via event `delegation.update` (tipe ditambah ke union relay mobile), tap → open live session. Cron menyusul cron v1 host (backlog).
- [x] **MOB-3 push pipeline** (3 repo, env-gated): portal kolom devices.push_token/provider/updated_at (ALTER idempoten) + `POST /api/devices/push-token` (sig auth §3) + `POST /api/push/notify` (sig auth host linked; target semua device lain akun dengan token; sender dikecualikan) + `lib/fcm.ts` FCM HTTP v1 tanpa deps baru (JWT RS256 mint + cache access token); studio host `pushApprovalAtPortal` best-effort 6s saat approval.request (throttle 60s/approvalId) + replay approval PENDING ke remote yang baru join (`listPendingApprovals()` core: pending map simpan tool+reason, helper+sessionId); mobile `expo-notifications` register token best-effort (tanpa Firebase config → diam) + tap deep-link data {hostId} → buka host (cold-start via getLastNotificationResponseAsync, pendingTap utk sesudah login). Test portal 42/42 (push-token valid/401/400, notify skipped-no-env, mock fetch 2 target, 401).
- [x] **MOB-4 persona picker + portrait**: sudah terpenuhi D73 (sheet new-chat personas.list + Mascot portrait + model label) — dicatat di FEATURES F1.
- [x] Multi-host pick: hosts screen (D59/v1.2); D76 tap push langsung buka host terkait.

### D77 — P1-PER-5 blind test persona: infrastruktur + UI (SELESAI, gerbang menunggu penguji)
- [x] Core `personas/blindtest.ts`: 5 prompt uji lintas ranah (plan/debug/review/research/qa, netral namun memancing karakter khas); run = 2-6 persona × 1 prompt, sesi FRESH paralel (projectId null), mapping huruf A-F → persona DISIMPAN server-side (`workspace/blindtests/<id>.json`), view UI dianonimkan (personaId/sessionId dicabut s.d. submit → reveal); skor + gate ≥80%; submit idempotent; satu run aktif global; entry gagal provider = failed, tebakan hanya atas entry done.
- [x] Runtime: `blindTest` (start/get/list/submit) + `blindPrompts`; contracts `StartBlindTestRequest`/`SubmitBlindGuessesRequest`; routes `/api/personas/blindtest` (GET list+prompts, POST start, GET :id, POST :id/guesses).
- [x] UI `BlindTestPanel` (tab "Blind test" di Persona Studio): chip pilih persona + prompt, polling 2.5s saat running, kartu jawaban per huruf (warna huruf), dropdown tebakan, submit → skor + correct/wrong reveal + nama asli; riwayat run.
- [x] Test `blindtest.test.ts` 7/7 (anon tidak bocor, reveal setelah submit, gate 60% fail vs 100% pass, run aktif unik, validasi, partial failure).
- [~] **Gerbang ≥80% penguji menunggu run nyata** (butuh provider live + penguji manusia): jalankan dari Persona Studio → Blind test; bila <80% iterasi PERSONA.md (voice/proses/format) lalu run ulang.

### D78 — Scribe dokumen v1: docx + paging offset + tabel (SELESAI)
- [x] `doc_read` dukung Word `.docx` ZERO-DEP: pembaca ZIP sendiri (EOCD → central directory → local header; method 0 stored & 8 deflate via node:zlib), `word/document.xml` → Markdown: paragraf, heading (`Heading1-6`, `Title` → `#`), `w:tab`/`w:br`, entity decode (`&amp;` dsb, numeric), tabel `w:tbl` → pipe table Markdown (baris pertama header, pipe dalam sel di-escape, sel multi-paragraf digabung).
- [x] Paging semua format: param `offset` (default 0) + hasil `offset`/`nextOffset`/`note` ("panggil lagi dengan offset=N"); offset melebihi panjang → pesan jelas; PERSONA.md Poe Yui diperbarui (pahami docx, lanjutkan nextOffset sampai null).
- [x] Test 11/11 doc-tools (fixture docx dibangun via ZIP writer mini in-test: deflate + stored; tabel, entity, paging 4 halaman, docx rusak, offset overflow) — suite doc 18/18 dengan blindtest.
- [x] Mobile: `codemagic.yaml` step "Materialize google-services.json" (env `GOOGLE_SERVICES_JSON` raw/base64; tanpa env build tetap jalan push off) + PUSH-SETUP.md diperbarui — APK CI kini bisa membawa FCM.

### D79 — Penpot P2-DSN-2 connector + deploy stack + seed arena (SELESAI, verifikasi instance live menyusul)
- [x] Core `penpot/client.ts` (P2-DSN-2): RPC client zero-dep — endpoint `POST /api/main/methods/<m>`, header `Authorization: Token <jwt>` (verifikasi dari source penpot), unwrap `{status:"success",data}`; method: get-profile/get-teams/get-projects/create-project/create-file/get-file/update-file (id/sessionId/revn/changes, tangkap revn baru)/create-share-link; `viewerUrl(shareId,pageId)` = `/?share-id=..&index=0[&page-id=..]`; fetch injectable utk test.
- [x] Tools designer (`penpot-tools.ts`): `penpot_status` (whoami+daftar file+viewerUrl), `penpot_setup_project` (team pertama + cari/buat project default), `penpot_create_file` (+share-link halaman pertama, simpan state), `penpot_update_file` (revn dari cache `.yuika/penpot.json`, auto-update), `penpot_get_file` (ringkasan objek utk fase develop); tanpa env → pesan konfigurasi jelas. Env: `YUI_PENPOT_URL` + `YUI_PENPOT_TOKEN`.
- [x] Deploy stack `deploy/penpot/` (turunan compose 2.18.5, MPL-2.0): frontend/backend/exporter/admin-console/postgres15/valkey; tanpa mailpit (registrasi tanpa verifikasi email); override `nginx-security-headers.conf` melepas `X-Frame-Options SAMEORIGIN` hardcoded (kunci embed); README lengkap (run, token, embed).
- [x] Skill `penpot-designer-basics` (format changes add-obj/mod-obj/del-obj/mov-objects + shape minimal + disiplin batch) + misi dungeon `penpot-design` (yui-designer, target skill penpot-designer-basics) + PERSONA.md Picasso Yui: Penpot jalur utama, HTML/CSS fallback.
- [x] Test `penpot.test.ts` 7/7 (header+unwrap, error RPC, viewerUrl, setup→create→update revn cache→get, changes invalid, belum-konfigurasi).

### D80 — Penpot P2-DSN-3 tab Design (SELESAI, live verify menyusul)
- [x] Runtime `penpotFiles()` (configured + baseUrl + file list + viewerUrl dari state); API `GET /api/penpot/files`.
- [x] Tab "Design" workspace: dropdown file (dgn revn), iframe viewer share-link full-height, reload/open-in-Penpot; EmptyState terstruktur utk belum-konfigurasi / belum-ada-file (hint tool yang tepat); polling 15 dtk (file baru dari persona muncul sendiri).

### D79b — Penpot: verifikasi LIVE terhadap instance lokal 2.18.5 (SELESAI)
- [x] Instance self-host BERJALAN di mesin dev (deploy/penpot up; 6 service healthy; frontend :9001). Perbaikan compose: flags WAJIB prefix `enable-`/`disable-` (`enable-access-tokens`, bukan `access-tokens`) — tanpa itu PAT ditolak diam-diam (profile anonymous).
- [x] Kontrak terverifikasi live: (1) RPC menerima `content-type: application/json` tapi BALAS transit kecuali header `accept: application/json` → client kirim accept; (2) `update-file` WAJIB `vern` (2.18; conflict-check) + hasil `{revn, lagged:[{revn}]}` — revn baru di lagged terakhir; (3) `get-file` param `id` (bukan fileId); (4) file data format fdata: `pages` = [page-id], detail nama+objek di `pagesIndex[pageId]`; (5) akses token dibuat via RPC `create-access-token` dengan cookie `auth-token` hasil login (login-with-password tanpa body-token).
- [x] Shape minimal add-obj terverifikasi (validasi malli ketat): selrect {x,y,w,h,x1,y1,x2,y2} + points[4] + transform/transformInverse {a..f} + parentId/frameId + frame wajib `shapes:[]`; fills TANPA field style.
- [x] Tool auto-heal: mod-obj/del-obj/mov-objects tanpa pageId = no-op server → tool inject pageId cache otomatis.
- [x] E2E TOOL LAYER LIVE HIJAU: status → setup_project → create_file (share-link + viewerUrl 200) → update_file (frame 390x844 + Card + Button; revn 0→1) → get_file (4 objek) → mod-obj rename (revn 2, nama berubah). Override nginx terverifikasi: response TANPA X-Frame-Options → iframe embed jalan.
- [x] Skill diperbarui dengan template shape live; unit test mock disinkronkan format fdata + vern (7/7).

### D79c — Fix wiring designer: skill penpot tidak muncul (laporan user, SELESAI)
User test: "Picasso Yui bilang tidak ada skill penpot". Tiga lapis penyebab,
semuanya diperbaiki:
- [x] `SKILL.md` penpot-designer-basics TANPA frontmatter → loader skip
      diam-diam (robustness). Frontmatter valid ditambahkan (name/description/
      metadata.yui personas+status ready).
- [x] `yui-designer/skills.yaml` TIDAK ADA, sementara loader HANYA membaca
      skills.yaml (`skills:` di persona.yaml adalah dead field yang tertimpa
      {} → bundled kosong). Dibuat skills.yaml bundling
      [design-system-basics, design-to-code-handoff, penpot-designer-basics];
      blok dead di persona.yaml dihapus.
- [x] `yui-designer/toolsets.yaml` tanpa `penpot_*` → 5 tool tak terlihat
      persona walau terdaftar global. Ditambahkan ke whitelist designer.
- [x] Test baru designer-wiring.test.ts (skill ter-load + bundled + toolset)
      2/2; skills-manager + skill-bindings tetap hijau (12/12).

### D81 — P3-CANVAS: embedded design canvas (menggantikan jalur Penpot RPC) (SELESAI-KODE)
Arahan user: konsep integrasi Penpot self-host DITOLAK — berat (stack
eksternal + token per user + schema ketat) dan pada dasarnya hanya MCP dengan
server sendiri. Yang diminta: leburkan Penpot jadi komponen Yuika (repo clone
= referensi, bukan runtime).
- [x] Keputusan: kode Penpot (ClojureScript + WASM renderer) tidak bisa
      di-port; yang diadopsi = data model shapes (pages → frame/rect/circle/
      text, parentId + z-order, fills/stroke/radius) + konsep editor.
      Implementasi TS murni zero-dep di dalam studio.
- [x] `packages/core/src/design/` (model.ts + store.ts + index barrel;
      export `@yuika/core/design`): file JSON di workspace/design/, revn naik
      per mutasi; validasi English; delete frame = hapus subtree.
- [x] 7 tools `design_*` untuk persona (list/create_file/add_page/add_shape/
      update_shape/delete_shape/get_file) — add_shape menerima parentId frame
      (koordinat anak relatif frame) + ringkasan get_file persona-friendly.
- [x] `apps/web/src/components/DesignCanvas.tsx` (canvas 2D murni):
      render + grid, select/move/resize corner handles, toolbar create
      (frame/rect/circle/text), props panel, zoom (ctrl+wheel) + pan, undo/redo
      (snapshot 50), multi-page, autosave 1.5 dtk; DesignTab rewrite (dropdown
      file + tombol New; EmptyState guide).
- [x] Route `apps/api/src/routes/design.ts` (GET list/detail, POST create +
      add page, PUT save dengan guard stale revn 409) menggantikan route
      penpot; runtime `designFiles()` menggantikan `penpotFiles()`.
- [x] Rewiring Picasso Yui: PERSONA.md (canvas studio jalur utama),
      toolsets.yaml design_*, skills.yaml bundled design-canvas-basics; skill
      baru `design-canvas-basics` (contoh kartu login, disiplin kontras/
      spacing/penamaan); misi dungeon `design-mockup` menggantikan
      penpot-design.
- [x] Cleanup jalur lama: hapus packages/core/src/penpot/, tools/penpot-tools,
      test penpot, route penpot, skill penpot-designer-basics, deploy/penpot
      (stack docker tak lagi dibutuhkan; instance lokal boleh dimatikan).
- [x] Test: design.test.ts 3/3 + designer-wiring.test.ts 2/2 (skill ter-load,
      bundled, toolset) + dungeon tests tetap hijau; typecheck 6/6; test 5/5.

### D82 — P2-DSN-4 wiring: Hiro baca file desain (SELESAI-KODE)
Jawab kebutuhan user: Picasso cukup menggambar di canvas (tab Design); Hiro
membaca file yang sama saat eksekusi — mockup HTML bukan lagi handoff default.
- [x] design_get_file ringkasan diperkaya: fill/fillOpacity/radius/stroke/
      hidden + fontWeight/color/align teks; shapes flat ter-grup per frame,
      anak urut y-lalu-x (koordinat anak tetap relatif parent).
- [x] toolset Hiro: +design_list +design_get_file (read-only pair; tanpa tool
      menggambar — dikunci regression test).
- [x] Skill design-to-code-handoff v0.2 (persona designer+coder): file canvas
      = single source of truth; coder map frame→section, name shape = nama
      komponen, derive tokens dari warna berulang + snap spacing 4/8, layout
      dari geometri (bukan absolute px mentah); mockup HTML hanya on request.
- [x] PERSONA.md Hiro langkah 1: task yang menyebut desain → baca file dulu;
      PERSONA.md Picasso: mockup HTML hanya eksplisit.
- [x] Test wiring coder + ringkasan kaya (6/6); typecheck 6/6.

### D83 — P3-PROTO: prototype mode ala Figma (SELESAI-KODE)
User: "tab design punya button mencoba prototype desain Picasso; kalau saya
ubah komponen (label/warna/ukuran) via canvas, prototype ikut berubah".
- [x] Model: DesignShapeCommon.interaction {event click, action navigate,
      target = frame ROOT halaman sama | id halaman}; store validasi target
      (English error), null = hapus wiring; deleteDesignShape membersihkan
      wiring yang mengarah ke shape terhapus (semua halaman).
- [x] Tools: design_update_shape patch.interaction (schema + deskripsi);
      ringkasan design_get_file menyertakan onClick: navigate:<target>.
- [x] Web DesignPrototype.tsx: player full-screen — frame root = layar,
      render rekursif (frame/rect/circle/text + fill/stroke/radius/opacity),
      klik shape ter-wire → navigasi (transisi fade + back history),
      switcher layar/halaman, fit-to-viewport scale, Esc close; poll revn
      2.5 dtk → edit canvas/persona langsung terlihat di player.
- [x] DesignTab: tombol "Try it"; DesignCanvas panel props: dropdown
      "Prototype: on click" (→ frame root / halaman / none).
- [x] Skill design-canvas-basics: seksi Prototyping (contoh wiring, aturan
      target, saran wire semua tombol penting).
- [x] Test: prototyping wiring + validasi + cleanup (design.test.ts 4/4);
      typecheck 6/6.

### D84 — P3-PROTO polish: screens eksplisit + fix lightbox + zoom canvas (SELESAI-KODE)
Feedback user: (1) prototype hanya menampilkan yang dinyatakan screen,
bukan semua nodes/page; (2) player terpotong karena layout overflow;
(3) zoom canvas pakai ctrl+scroll yang nyaman (anchored, ala Figma/Team tab).
- [x] isScreen: DesignFrameShape.isScreen (default true untuk frame ROOT baru,
  via store + toolbar canvas; nested frame/loose node tidak pernah layar);
  validasi English (non-frame / non-root ditolak); update patch.isScreen;
  ringkasan design_get_file menampilkan isScreen per frame root; panel props
  checkbox "Screen (prototype)".
- [x] DesignPrototype: hanya frame root isScreen !== false; switcher hanya
  halaman yang punya screen; initial page = halaman pertama ber-screen;
  empty state menjelaskan cara menandai screen.
- [x] Fix lightbox terpotong: wrapper berukuran width*scale/height*scale +
  inner transform-origin top-left (layout tidak pernah overflow); animasi
  transisi jadi opacity-only (tidak bentrok scale); padding measure 20px.
- [x] Zoom canvas: ctrl/cmd+wheel = anchored zoom menuju kursor (faktor
  eksponensial halus; pinch trackpad tertangkap otomatis karena browser
  mengirim ctrlKey); shift+wheel = geser horizontal; tombol zoom in/out,
  persen klik = reset 100%, Fit betulan (bounding box semua shape, center,
  padding 60).
- [x] Test isScreen (default/nested/loose/uncheck/validasi/ringkasan) —
  design.test.ts 5/5; core 431 passed; typecheck 6/6.

### D85 — Tab dedicated per persona (SELESAI-KODE)
Arahan user: Design tab dedicated Picasso; Task tab fully dedicated
Rommel (planner) + Maestro (conductor); Team tab untuk semua persona yang
bisa assign (can_spawn non-kosong); Terminal tetap milik Neo/Hiro — kini
semuanya digate per PERSONA AKTIF (yang sedang diajak chat), bukan roster
project (sebelumnya terminal pakai roster).
- [x] page.tsx: showTerminalTab (yui-coder|yui-operator), showDesignTab
      (yui-designer), showTaskTab (yui-planner|yui-conductor), showTeamTab
      (yui-conductor|yui-planner|yui-operator — delegator via delegation.yaml
      can_spawn;Neo dapat spawn sejak D75); tab tersembunyi dihapus dari
      tab bar; efek reset ke chat bila tab aktif menjadi tersembunyi saat
      persona berganti.
- [x] Files/Config/Logs tetap untuk semua persona. Typecheck 6/6.

### D86 — F3 SELESAI: draw loop live + P2-DSN-4 run nyata + P2-DSN-6 golden path
Eksekusi penuh lewat API engine lokal (token sesi dev di auth.db, akun
lokal); model nyata glm-5.1.
- [x] Draw loop Picasso LIVE: sesi baru yui-designer → skill_view
design-canvas-basics → design_create_file "Login Mobile" + 4x design_add_shape
(frame LoginScreen isScreen=true, Title, Button Sign in, Button Label).
- [x] User edit dua arah: PUT /api/design/files (guard revn 409) ubah warna
tombol fills[0].color #007cf7 → #5865f2 (catatan: field warna = fills[]
bukan fill; edit pertama salah field terdeteksi dari output Hiro).
- [x] P2-DSN-4 run nyata: sesi yui-coder → design_list → design_get_file →
write_file code/demo/LoginScreen.tsx (mapping nama shape → elemen di header,
token --ls-accent dari fills, layout dari geometri); turn-2 regenerate
setelah user edit: diff 3+/3- persis perubahan token warna.
- [x] P2-DSN-6: design-golden-path.test.ts (2 test: loop penuh v1→edit→v2→
diff; persistence lintas registry/sesi baru) hijau 2x berturut.
- [x] FEATURES.md F3 65% → 100%; urutan saran kini F1 → F2 → F4 → F5.

### D87 — Fix riwayat chat: bubble user hilang + windowing 8/+16 + skeleton (SELESAI-KODE)
Bug user: riwayat chat web menampilkan SEMUA bubble sebagai persona; bubble
user tidak ada. Akar: pesan user tersimpan di messages table (role=user)
TAPI tidak pernah di-emit ke event stream — web membangun riwayat dari
replay event SSE (message.delta hanya membawa konten assistant), sementara
mobile dapat session.snapshot dari messages table (makanya benar di sana).
- [x] Event baru user.message (contracts + loop): di-emit SEBELUM
      turn.started saat turn mulai + utk steer mid-turn; ter-persist →
      replay history memuat bubble user (urutan benar, tanpa duplikasi:
      live-path optimistik di-dedupe via pendingUser ref, steer dikenali
      label [arahan user, mid-turn]).
- [x] Sesi LAMA (event tanpa user.message): GET /api/sessions/:id/messages
      baru (getMessagesWithSeq, nudge [sistem] dikecualikan) → web merge
      interleave bubble user sebelum tiap bubble assistant saat snapshot
      awal (fallback best-effort).
- [x] Windowing ala mobile di ChatView: render 8 item terakhir; scroll
      dekat atas (<80px) ATAU klik chip “Load earlier messages” → muat
      +16 dengan skeleton bubble sesaat; posisi scroll dipertahankan
      (metrik prevHeight/offset dipulihkan pasca render); ganti sesi →
      reset window + auto ke bawah.
- [x] Test: loop.test.ts user.message (emit, urutan, persist, replay);
      core 434 hijau; contracts 34; typecheck 6/6; endpoint /messages
      diverifikasi live di engine lokal (sesi Picasso lama terbaca).

### D88 — Upload dokumen sebagai context chat (paperclip di composer) (SELESAI-KODE)
Request user: “pindahkan fitur upload file ke chat juga” — upload dokumen
(pdf/xlsx/csv/md/txt/json/html/yaml, cap 10 MB, max 5 lampiran) langsung dari
composer chat sebagai bahan context, tanpa pindah ke tab Files.
- [x] Endpoint baru POST /api/sessions/:id/uploads?name=…: sesi proyek →
      <root proyek>/uploads/, sesi global → workspace/uploads/; balas path
      RELATIF workspace (persona baca via doc_read, ctx.workspacePath).
      Sanitizer upload diekstrak ke upload-util.ts (error kini English).
- [x] Runtime writeSessionUpload (scope per session.projectId; guard
      traversal filename).
- [x] ChatView: tombol paperclip + input file tersembunyi; upload langsung
      saat pilih → chip nama/ukuran/path + spinner; error per-file; kirim
      tertahan selama upload berjalan; path ditanam ke teks pesan sebagai
      block “[files attached via chat]” (transparan, ter-persist, cocok
      dgn bubble-user fix D87 — dedupe tetap konsisten); workflow
      brief/steer juga bisa bawa lampiran.
- [x] doc_read ditambahkan ke toolsets conductor/coder/designer/operator/
      scholar (sebelumnya hanya analyst/planner/sherlock/scribe) sehingga
      lampiran terbaca di chat persona mana pun. CATATAN: toolset dibekukan
      saat createSession → sesi LAMA tidak melihat doc_read; mulai sesi
      baru.
- [x] Verifikasi live (engine lokal): sesi global → uploads/ctx-test.md;
      sesi proyek → projects/p_080cefe6/uploads/ctx-test.md (file ada di
      disk); traversal ../../evil.txt ditolak. Core 434, api 64, typecheck
      6/6, build web sukses.

### D89 — Endpoint upload TUNGGAL + lampiran chat via relay (mobile) (SELESAI)
Request user: satukan upload jadi satu endpoint; terapkan juga di mobile
remote karena file mungkin diupload dari HP.
- [x] SATU endpoint: POST /api/uploads?name=… dengan scope opsional
      ?session=<sid> (ikut scope sesi) / ?project=<pid> / tanpa keduanya
      (workspace/uploads). Route lama projects/:id/uploads +
      sessions/:id/uploads DIHAPUS; runtime writeProjectUpload +
      writeSessionUpload diganti writeUpload(target, filename, data)
      tunggal. FileTab (?project=) dan ChatView (?session=) beralih.
      upload-util.ts dipindah ke level app (dipakai routes + portal).
- [x] Relay (mobile) — amandemen aditif v1.3 CONTRACTS-REMOTE:
      act session.upload (fragmen base64, relay MAX_FRAME 256KB → remote
      split string base64 utuh di kelipatan 4; host assembler upload-acc.ts
      gabung → decode sekali), ev session.upload.progress (ack per
      fragmen) + session.uploaded (path relatif workspace + bytes).
      Guard: part<parts, parts≤5000, total ≤10MB, sanitasi nama, idempoten
      retry, entri basi >10 menit dibuang, konflik fragmen → reset.
- [x] Docs: CONTRACTS-REMOTE.md v1.3 (your-yui + mirror yuika-portal).
- [x] Test: upload-acc.test.ts 6 (assembler), remote.test.ts +2 (schema
      v1.3 + refine part<parts), api.test.ts diarahkan ke endpoint tunggal
      (+case scope sesi). api 70, contracts 36, core 434, typecheck 6/6.
- [x] Mobile UI (repo yuika-mobile): paperclip SessionChat via picker bawaan
      expo-file-system (File.pickFileAsync {multipleFiles}) + File.base64();
      uploadSessionFile di relay.ts (fragmen 240.000 char, fragmen final via
      request() 120s, progress chip n/N); chips lampiran (busy/ok/error, X hapus);
      komposisi kirim sama persis web ([files attached via chat]). Whitelist
      ekstensi + cap 10MB + max 5 chip di sisi client. Dep baru:
      expo-file-system ~58.0.13 (expo-document-picker TIDAK dipakai — picker
      sudah built-in). Perlu build APK/native baru.
- [x] Test relay e2e: portal.test.ts +2 (2 fragmen → progress + uploaded scope
      projects/p_demo/uploads/, evil.exe → upload_rejected ber-rid). api 72.

### D90 — Polish Tab Design: layers panel ala Canva/Figma (SELESAI)
Request user: bagian yang masih pakai dropdown (mis. dropdown Pages di
panel kanan) diganti tree component ala Canva yang menampilkan tiap
komponen di dalam screen-nya dan bisa diberi nama.
- [x] DesignLayers.tsx BARU (panel kiri w-60): tree Pages → Screen
      (frame root, badge Monitor) → komponen nested; z-order depan→
      belakang (reverse children/roots ala Figma); count shape per page;
      collapse per page/frame (auto-expand leluhur shape terpilih).
- [x] Rename inline: double-click label → input (Enter/blur commit, Esc
      batal) → mutate → autosave. Nama = kontrak komponen design-to-code.
- [x] Eye toggle: hover → Hide; shape hidden menampilkan EyeSlash SELALU
      (bukan hanya hover) agar status terlihat.
- [x] Filter nama: input di atas tree; hasil flat lintas halaman dengan
      breadcrumb Page / Frame; klik = pilih page+shape, double-click =
      zoom ke shape.
- [x] Crosshair (hover row) = zoom canvas ke shape (focusShape: fit +
      center, zoom clamp 0.1–2).
- [x] Klik row = select sinkron canvas (shift/ctrl = multi). Dropdown
      Pages DIHAPUS dari panel kanan (props panel murni properti).
- [x] Verifikasi live (Playwright headless, file Login Mobile + Santap
      Flow): tree & badge tampil, filter login OK, rename persist
      (Button Sign in → Primary CTA), hide/show, focus zoom 229%.
      Typecheck 6/6, web build OK.

### D91 — Design diikat per-project + UX Tab Design (SELESAI)
Request user: (1) dropdown design menampilkan file project lain — ikat
per-project; (2) gabungkan dropdown+Try it sebaris toolbar ujung kanan
sebelah status Saved; (3) fitur delete page; (4) tombol add page cursor
pointer; (5) font layers panel diperbesar; (6) panel kanan: teks lebih
besar, tanpa overflow, label di ATAS input.
- [x] Model: DesignFile.projectId (null = legacy, tampil di semua
      project agar file lama tidak hilang; PUT menjaga ikatan tersimpan
      agar UI dgn salinan lama tidak melepasnya).
- [x] Store: createDesignFile(ws,name,projectId?); listDesignFiles(ws,
      projectId?) filter; deleteDesignPage BARU (guard halaman terakhir,
      bersihkan wiring navigate ke halaman terhapus).
- [x] API: GET /api/design/files?project=; POST body projectId; DELETE
      /api/design/files/:id/pages/:pageId; PUT claim-guard.
- [x] Tools persona: design_create_file auto-ikat ctx.projectId;
      design_list filter ctx.projectId (param opsional override); tool
      BARU design_delete_page. Tool index lama (sesi pra-D91) tetap jalan
      — dispatch signature tak berubah.
- [x] UI: DesignTab terima projectId (TaskDrawer pass project.id);
      header row DIHAPUS — select file + New + Try it jadi headerRight
      DesignCanvas di ujung kanan toolbar sebelum chip Saved; label file
      legacy diberi suffix (no project).
- [x] DesignCanvas: addPage mem-flush dirty lalu aktifkan page baru;
      deletePage (confirm English, pindah page aktif bila terhapus);
      ShapeProps di-rewrite — label DI ATAS input, font 13px, color
      picker full-width h-8, grid 2 kolom, panel w-64→w-72, opacity
      menampilkan persen; tanpa overflow.
- [x] DesignLayers: font text-xs→13px (filter/count 11px), semua tombol
      cursor-pointer, tombol TrashSimple per page (hover; hidden bila
      halaman tersisa satu).
- [x] Test: design.test.ts +3 (binding+filter+legacy, tool ctx.projectId,
      delete page + wiring cleanup + last-page guard). Core 437, api 72,
      typecheck 6/6, web build OK.
- [x] Verifikasi live: filter ?project= benar (file bound tak muncul di
      project lain), toolbar merged, props label-atas, delete page +
      dialog konfirmasi bekerja. (Catatan: engine lama zombie sempat
      melayani kode lama — EADDRINUSE; sudah dibersihkan.)
### D92 — interaksi kanvas ala tool desain proper (12 catatan user) (SELESAI)
1. Ctrl+wheel kini ZOOM KANVAS (listener wheel non-passive di wrap —
   React onWheel passive membuat preventDefault tidak mencegah zoom
   browser; re-attach saat file siap). Shift+wheel horizontal, wheel pan.
2. RESIZE via 8 handle (sudut+sisi) untuk seleksi tunggal; clamp min 2px.
3. DRAG & DROP di panel Layers: tarik node → jatuhkan pada frame/group =
   jadi anak terdepan; jatuhkan pada leaf = sibling; drop zone "page
   root" = naik ke root. Validasi anti-drop ke descendant sendiri.
4. AUTO-PARENT: drop shape di canvas — pusat bbox masuk frame/group →
   masuk hirarkinya (koordinat dikonversi relatif parent); keluar semua
   frame → naik ke root page (perilaku Canva/Figma, dua arah).
5. GROUP/UNGROUP: type baru "group" (wadah tanpa visual). Ctrl+G /
   Ctrl+Shift+G + tombol toolbar. Anak beda parent dinaikkan ke parent
   anak pertama; ungroup mengembalikan anak + posisi ke parent group.
6. COPY/PASTE/DUPLICATE: Ctrl+C/V/D + tombol toolbar. Clipboard internal
   lintas file (koordinat top-level disimpan ABSOLUT; paste mempertahankan
   parent asal bila masih ada, offset +16).
7. Dropdown file LAMA (<select>) DIGANTI FileMenu custom (popover list +
   jumlah page + badge legacy + entri "New design…").
8. window.prompt DIGANTI modal proper (input nama + Enter/Esc + error).
9. CREATE DI DALAM SCREEN: shape baru digambar di dalam frame → otomatis
   jadi anak frame itu (frame dalam frame → isScreen false).
10. Chip "Saved · revn N" jadi FLOATING component pojok kanan atas kanvas
    (pointer-events-none), keluar dari toolbar.
11. UPLOAD IMAGE ke canvas: tombol Image → picker → POST /api/uploads
    (kind=image, whitelist png/jpg/webp/gif/svg) → shape "image" (src =
    path relatif workspace, fit cover/contain/stretch). Serving via GET
    /api/uploads?path= (hanya folder uploads + ekstensi gambar); klien
    fetch via authFetch → objectURL (token tidak bocor ke <img>).
12. BACKGROUND IMAGE: fill.image pada frame (cover, di-clip radius). Dua
    jalur: tombol "Use as frame background" pada shape image (frame
    penaung), atau "Upload background…" di props frame. Prototype ikut
    merender (img object-cover) + screen root.
Infra: model += group/image + Fill.image; store validasi (validateAssetSrc,
whitelist type, parentId frame ATAU group, delete walk group); runtime
readUpload; uploads GET serving; design-tools persona menerima type baru
(src/fit/fillImage) + summarize (src/backgroundImage/children).
Verifikasi live (Playwright, file user "test (2)"): 12/12 fitur OK —
ctrl+wheel 50→81%, create child frame, auto-parent root→frame, resize
77→107, group 2 anak + ungroup, duplicate child +16, upload+serve 200
image/png, bg applied ke frame, FileMenu, modal create, chip floating,
DnD dispatch. File pulihkan ke kondisi awal setelah verifikasi.
PENTING verifikasi: cek API harus menunggu autosave debounce 1.5s.
### D93 — attach komponen desain sebagai context chat (SELESAI)
Alur: klik kanan shape di canvas (tab Design) → "Attach component to chat"
→ shape berpindah ke composer chat sebagai chip (maks 3) → tulis komentar/
pertanyaan → kirim. Snapshot JSON subtree shape (dgn anaknya, cap 40 node /
6000 char) ditanam ke pesan user sebagai blok [design component attached] +
fenced json — persona membaca data komponen langsung dan bisa merujuk/
mengubahnya (design_get_file / design_update_shape). Riwayat bubble user
merender ulang blok itu sebagai chip + "Component data" collapsed (JSON tak
tampil polos; expand utk lihat).
Implementasi: lib/designRef.ts (makeDesignRefs/build/parse); DesignCanvas
context menu (fixed popover, klik kanan = pilih + menu; multi-select ikut
semua); props threading DesignTab→ProjectTabs→page.tsx (state designRefs,
auto pindah tab Chat + toast); ChatView chips composer + submit (3 jalur:
chat/steer/brief) + bubble parser. Verifikasi live Playwright 8/8 OK.

### D94 — audit sampah delete project (SELESAI)
Eksperimen (project dummy + artifact + delete) menemukan 5 bocor:
1. workspace/design/*.json terikat projectId TERTINGGAL (dilaporkan user).
2. Tabel browser_visits (project_id) tidak dihapus.
3. Tabel workflow_runs (project_id) tidak dihapus.
4. delegation_jobs jadi orphan (parent/child session dihapus).
5. context_checkpoints jadi orphan (session dihapus).
Yang sudah bersih (diverifikasi): sessions+events+archive+messages+
approvals+approval_memory, tasks, project_events, projects, workspace dir
project (uploads/MEMORY/file), revisi, audit MCP, workshop, terminal,
dungeon (root dungeons/<slug> = rootPath project), uploads ?project= &
?session=project. Usage ledger & skill persona memang DIPERTAHANKAN.
Fix: deleteDesignFilesForProject (design store); deleteProjectData +
browser_visits + workflow_runs dalam satu transaksi; deleteProjectSessions +
delegation_jobs + context_checkpoints (SQLite & PG paritas); kontrak
DeleteProjectResult.deleted += 5 field. Bonus temuan: TIDAK ada endpoint
DELETE design file (file tak bisa dihapus via API/UI) — dicatat backlog.
Test: delete-project.test.ts extend (angka 5 bocor + idempoten + project
lain & file legacy selamat). Verifikasi live: ulang eksperimen → 0 sampah.

### D95 — hapus file desain (endpoint + UI) (SELESAI)
Backlog D94: tidak ada cara menghapus file desain (file probe verifikasi
menumpuk di workspace/design). Kini: core deleteDesignFile (throw bila file
tidak ada; id di-regex → path traversal diblok); route DELETE
/api/design/files/:id (404 bila tak ada); tool persona design_delete_file
(dgn peringatan konfirmasi utk file yang masih dipakai); UI: ikon trash
per baris di file menu (muncul saat hover, span role=button supaya HTML
valid dalam row) + ConfirmDialog danger; setelah hapus daftar refresh dan
seleksi jatuh ke file berikutnya (empty state bila habis). File project
lain & legacy tidak tersentuh. Verifikasi live: buat + hapus via API/UI.

### D96 — canvas: ruler + smart guides + dropdown + layers fold (SELESAI)
1. Ruler strip atas & kiri (canvas 2D, DPR-aware): tick + label koordinat
   world mengikuti zoom/pan + garis indikator posisi kursor (accent).
2. Smart guides ala Figma: saat drag move, edge/tengah bbox seleksi
   di-snap ke edge/tengah shape lain (radius 6px layar, Alt menonaktifkan);
   garis bantu merah (#f24e1e) digambar overlay; kandidat dihitung sekali
   per drag (shape lain diam). Resize belum ikut snap (backlog).
3. Props panel: <select> native diganti Dropdown custom (komponen sama
   dgn Settings) utk Fit / Align / Prototype on-click (0 <option> tersisa).
4. Layers panel foldable: tombol toggle di toolbar (aria Toggle layers
   panel) + rail expand saat collapsed; state persist localStorage
   (yuika.design.layersOpen) — canvas jadi lebih lebar.
Verifikasi live Playwright: ruler 3 canvas; fold 3→2 aside + rail + restore;
dropdown custom 3 item & 0 native option; drag Rect A → guide terlihat &
snap presisi ke right-edge Rect B (x=560 eksak); zero page error.

### D97 — rules global output + enhance skill Picasso (SELESAI)
User: output persona dilarang emoji & em dash (terlihat AI slop) di semua
media; Picasso perlu skill font + icon + style. Implementasi:
1. CORE_SYSTEM_PROMPT +2 rules berlaku SEMUA persona (chat, dokumen,
   kode, desain): never emojis (icon pack SVG sbg pengganti simbol) &
   never em/en dash (U+2014/U+2013) — pakai koma/titik/kurung/hyphen.
   Prompt inti sendiri bebas karakter em dash (dicek test).
2. Skill baru typography-basics: pairing font per mood proyek
   (clean/editorial/tech/playful/luxury/data/handmade), kontras pairing,
   type scale, lisensi & fallback stack, angka tabular, canvas-safe text.
3. Skill baru design-language-basics: 7 arah gaya (clean, creative,
   corporate, playful, luxury, tech-dark, brutalist) + cara memilih
   (audiens/kepadatan/tone) + penerjemahan ke tokens; iconography: satu
   pack per produk (Phosphor/Lucide/FontAwesome/Material/Heroicons),
   sizing ikut type scale, referensi pack/nama-ikon, representasi di
   canvas (image SVG / placeholder icon: pack/nama), emoji dilarang mutlak.
4. Picasso (yui-designer): kedua skill di-bundle (skills.yaml) + bagian
   baru di PERSONA.md (arah gaya 1 kalimat, font sesuai konteks, ikon
   bukan emoji).
Test: prompt-stack.test.ts assert kedua rules + prompt bebas karakter
em dash; full core 440 passed; typecheck bersih.

### D98 — pretrain bawaan Picasso + pembagian Figma Picasso/Hiro (SELESAI)
Bahan user di docs/skills-design (67 style pack typeui.sh + ~20 skill
standalone) dikonversi jadi skill BAWAAN persona (bundled di skills.yaml,
user tidak perlu melatih manual):
- Picasso +9: design-style-library (katalog 67 gaya: vibe+palette+fonts+
  radius+spacing, aturan 1 pack per produk), design-taste (anti-slop:
  brief inference, design read 1 baris, pre-flight), ui-polish-craft
  (grouping/spacing rhythm/states/motion restraint; shared dgn Hiro),
  color-systems (OKLCH + token semantik + dark mode), apple-hig-design,
  android-material-design (Material 3), mobile-adaptation (desktop ke 390
  native feel), ux-microcopy, figma-authoring.
- Hiro +3: figma-to-code, web-interface-craft, prototype-flow (+shared
  ui-polish-craft).
Pembagian Figma dua arah (docs/skills-figma/README.md): Picasso = sisi
AUTHORING (membuat desain ke Figma via MCP, skill figma-authoring);
Hiro = sisi KONSUMSI (file Figma tim lain dibaca via MCP/export lalu
dieksekusi jadi kode, skill figma-to-code: token extraction, mapping
komponen 1:1, fidelity QA loop). Test designer-wiring D98 menjaga garis
ini (Picasso tak punya figma-to-code, Hiro tak punya figma-authoring).
PERSONA.md keduanya di-update (bagian pretrain bawaan). Semua SKILL.md
baru bebas emoji & em dash (dicek script sanity). Core 441 passed.

### D99 — pretrain docs/skills ke seluruh persona (SELESAI)
Bahan docs/skills (23 file: copy-writing, data, project-manager, research)
dibagikan ke persona paling cocok sbg skill BAWAAN (bundled; 22 skill baru,
1 duplikat dilewati):
- Rommel/planner +8: product-manager-toolkit, prd-writing, issue-breakdown,
  triage, customer-journey-map, wayfinder-planning, workflow-grilling,
  ai-product-strategy.
- Maestro/conductor +2: agent-handoff, review-loop.
- Poe/scribe +4: copywriting, doc-coauthoring, docx-documents, pdf-documents.
- Nighty/analyst +3: xlsx-spreadsheets, data-visualization, diagram-design.
- Pierre/scholar +3: source-research, user-research, web-scraping.
- Hiro/coder +1: llm-product-engineering.
- Watson/sherlock +1: eval-audit.
17 skill disalin utuh dgn normalisasi (em/en dash -> hyphen, emoji simbol
-> teks OK/WRONG/Warning, frontmatter Yuika); 5 ditulis ulang utk konteks
Yuika (prd-writing, issue-breakdown, wayfinder-planning, workflow-grilling,
web-scraping - tool eksternal jadi opsi). PERSONA.md 7 persona di-update
(bagian pretrain bawaan). Pembagian + alasan adaptasi didokumentasikan di
docs/skills/README.md. Test baru pretrain-roster.test.ts (load valid,
binding benar, tanpa em dash). ux-writing dilewati (duplikat ux-microcopy).

### D100 — iterasi budget lega + disiplin padding Picasso (SELESAI)
Keluhan user: (1) sering kena "iteration budget reached"; (2) Picasso masih
lemah layout (padding rapat); (3) bagaimana cara memanggil skill.
- env.ts: default maxIter 16 -> 32 (ronde tool per turn; GLM butuh banyak
  ronde baca konteks). .env.example di-update; .env user diset 48.
  Mode Hardcore tetap 64 (YUI_MAX_ITER_HARDCORE).
- ui-polish-craft: bagian baru "Padding and density (anti-cramped rules)"
  (margin layar >=16/24, sibling padding sama, dua gap per kontainer,
  jarak teks, min height kontrol, checklist anti-rapat).
- PERSONA Picasso: ui-polish-craft jadi WAJIB dibuka via skill_view
  sebelum menyusun layout/memperbaiki spacing; bisa dipicu eksplisit user.

### D101 — panduan prompt Picasso (SELESAI)
Keluhan: hasil desain Picasso masih jelek walau skill sudah dibundel; akar
masalah umum = brief kosong + semua layar sekaligus + revisi tanpa angka.
docs/PICASSO-PROMPT.md: kapan buat project baru, template prompt lengkap
(konteks produk + kontrak proses buka 3 skill + aturan angka keras +
satu layar per turn + berhenti untuk review), pola revisi spesifik angka,
tahap QA mandiri / handoff Hiro / ekspor Figma.

### D102 — font bank Google Fonts di Design tab (SELESAI)
Permintaan user: Picasso tidak hanya pakai font default. Text shape kini
punya field fontFamily; bank kurasi Google Fonts (design/fonts.ts:
sans/serif/mono/display/handwriting + weights + vibe) menutup SEMUA font
yang dirujuk design-style-library (test menjaga; brand font non-Google
auto-substitusi: Anthropic Sans/Google Sans -> Inter, Cossette Texte ->
Libre Franklin). Web me-load via Google Fonts CDN runtime (link css2 +
document.fonts) di canvas & prototype; offline -> fallback system font.
Props panel: dropdown font per kategori. Export baru @yuika/core
"./design/client" (barrel tanpa store/node:fs) supaya bundel web tetap
bersih. Skill design-canvas-basics + katalog font + contoh.

### D103 — icon bank SVG utk Picasso (SELESAI)
Shape baru type "icon" (Phosphor regular, 221 ikon, 9 kategori:
navigation/actions/media/objects/people/status/text/nature/misc).
Generator scripts/gen-design-assets.cjs mengekstrak SVG dari
@phosphor-icons/react (sudah dep web) -> apps/web/src/lib/iconBank.ts
(markup) + core design/icons.ts (nama utk validasi). Warna ikon = fill
shape (data URL pre-warna; offline, tanpa fetch). Render: canvas
drawImage + prototype <img>; layers glyph Sticker; props panel dropdown
nama + preview. Tools design_add_shape/update menerima type icon +
field icon (nama divalidasi, pesan ENGLISH). Skill design-canvas-basics
+ katalog lengkap nama ikon + panduan pasang ikon+label gap 8.
Test: design-fonts-icons.test.ts (coverage style-library, validasi,
substitusi, patch) + design-tools-fonticon.test.ts (probe dispatch
persis jalur Picasso). Bonus: normalisasi 3 em-dash tersisa di skill
design-canvas-basics.

### D104 — skill card per-persona + modal library per kategori (SELESAI)
Permintaan user: card skill di page Persona (tab Persona) susah dipilih;
konsep baru: card hanya menampilkan skill TERPASANG persona aktif, tile
tambah di akhir grid membuka modal library berisi SEMUA skill, dikelompok-
kan per kategori, seksi awal Equipped (n) berisi chip skill terpasang
(klik chip = lepas). Implementasi:
- Backfill metadata.yui.category ke 48 SKILL.md (kosakata domain persona
  + qa: design 17, planning 10, documents 5, data 4, research 4,
  software-development 4, orchestration 2, qa 2; normalisasi kategori
  lama productivity/build; ponytail CRLF trap: sisipan duplikat metadata
  diperbaiki manual, semua frontmatter tervalidasi parse YAML).
- Loader: Skill.category (fallback general utk draft hasil skill_propose).
- runtime.getSkillBindings payload + category (skills + drafts).
- CharacterStage: grid = effective only + tile Plus (dashed); modal
  SkillLibraryModal (primitive Modal wide): seksi Equipped chips, lalu
  grup kategori (2 kolom, glyph+nama+deskripsi, Check bila terpasang,
  Plus bila belum; klik = toggle attach/detach, draft = accept+attach),
  seksi Drafts terakhir. Tooltip tile card tetap.
Test: skills-category.test.ts (48 skill berkategori valid + fallback
draft). Typecheck 4/4, web build hijau.

### D105 — modal library: hapus seksi Equipped (SELESAI)
Feedback user: seksi Equipped di SkillLibraryModal dihapus; status
terpasang cukup ditandai (border aksen + centang) di dalam grup
kategorinya. Import icon X tidak terpakai ikut dibersihkan.

### D106 — MCP Cloudflare Quick Tunnel (SELESAI)
Feedback diskusi preview: localhost relatif mesin tempat browser bersama
jalan; solusi tanpa kredensial = cloudflared quick tunnel. Wrapper baru
mcp-servers/cloudflared/index.mjs (stdio JSON-RPC minimal, pola tailscale):
- cf_quick_start(port): spawn `cloudflared tunnel --url http://127.0.0.1:<port>
  --no-autoupdate`, parse URL trycloudflare.com dari stdout/stderr (poll
  300ms, maks 30 dtk). Port sama = reuse; port beda = restart otomatis.
  Tanpa binary = isError EN + hint instalasi (winget/brew/apt). Tanpa
  login/akun Cloudflare sama sekali.
- cf_quick_status / cf_quick_stop; cleanup child process saat MCP server
  mati (tidak ada tunnel yatim).
- Katalog MCP: entri cloudflared (dev, risiko tinggi - URL publik siapa
  pun yang tahu bisa buka; URL berubah tiap start, by design: persona
  tinggal browser_open URL terbaru).
Smoke nyata: tunnel ke port 3000, URL ter-parse 5.6 dtk, GET publik 200
dari edge Cloudflare, stop bersih. Test mcp-cloudflared.test.ts (handshake,
tools/list, status stopped, port invalid isError EN).

### D107 — Picasso ritme rolling: satu layar per bagian, tanpa big-bang dump (SELESAI)
Feedback user: tanpa instruksi ritme eksplisit, Picasso merencanakan SEMUA
layar mendetail dulu lalu menumpahkan desain sekaligus di akhir (big-bang
dump) dan user menunggu lama tanpa melihat apa pun; ingin melihat hasil
per bagian namun tetap berjalan terus (tidak berhenti tiap layar).
+ PERSONA.md designer: poin baru 'Ritme rolling (default)' setelah poin
  canvas - (a) buka run dengan daftar layar ringkas per layar, bukan rencana
  detail; (b) eksekusi satu layar sampai tuntas di canvas; (c) lapor SATU
  baris + langsung lanjut layar berikutnya tanpa menunggu review; (d) rangkum
  setelah semua selesai. DILARANG menumpuk/melapor semua di pesan terakhir;
  setiap layar harus tergambar di canvas SEBELUM merencanakan layar berikutnya.
  Berhenti hanya bila ambigu fatal, budget habis, atau user pilih checkpoint.
  Penomoran poin setelahnya dirapikan (6 handoff, 7 dokumentasi).
+ PICASSO-PROMPT.md: dua ritme eksplisit (ROLLING vs CHECKPOINT) dipilih di
  template item 4 + penjelasan kapan pakai yang mana + pola revisi mid-run
  (steering lewat chat tanpa membatalkan sisa daftar layar).

### D108 — Poe copy editor canvas: polish copy desain tanpa monopoli Picasso (SELESAI)
Feedback user: desain jadi tapi copywriting kurang srek; ingin persona lain
(yang capable) memperbaiki copy LANGSUNG di desain, polish bukan milik
Picaso saja. Fakta: skill bisa dipinjam (D104 library), tapi tools tulis
design_* hanya milik designer (coder read-only).
+ yui-scribe (Poe) jadi copy editor canvas:
  - toolsets + design_list / design_get_file / design_update_shape (patch
    partial; TANPA add/delete/create file - dia mengedit copy, bukan
    merombak struktur).
  - skills.yaml bundled + ux-microcopy (label, tombol, empty/error state,
    tone); copywriting marketing sudah ada sebelumnya.
  - PERSONA.md Poe seksi 'Copy editor for finished designs': muat
    ux-microcopy dulu, audit semua text shape per layar, patch HANYA field
    text (+width/height bila copy lebih panjang), jangan sentuh x/y/fills/
    font/struktur; kalau copy tidak muat tanpa ubah layout, berhenti dan
    laporkan; laporan before -> after per layar, user review live di tab
    Design.
+ Test designer-wiring: scribe memuat 3 design tools, TIDAK memuat
  add/delete/create; bundled ux-microcopy. Core 456 passed.

### D109 — Export design: PNG per halaman + ZIP semua halaman (SELESAI)
Fitur baru di toolbar tab Design (di sebelah zoom): tombol PNG (halaman
aktif) dan ZIP (semua halaman file). Implementasi:
+ apps/web/src/lib/designExport.ts: renderer export mandiri (duplikat
  perilaku drawShape canvas minus chrome editor: seleksi/handle/label
  frame). renderPageCanvas(file, page, scale=2): bounding box semua shape
  terlihat, transform -bbox*scale, background halaman, walk roots+children.
+ Prerender aset sebelum menggambar: Google Fonts (collectFontFamilies +
  ensureFont), icon bank (loadIcon + poll getIconImage), image/frame-bg
  (loadAsset + poll getAssetImage; maks 5 dtk) supaya PNG tidak polos.
+ ZIP = store tanpa kompresi, zero-dep: CRC32 table + local header +
  central directory + EOCD, nama file ASCII slug (NN-nama-halaman.png),
  dedup nama. Download via objectURL + a[download].
+ UI: 2 tombol ghost (FilePng/FileZip) disabled saat exporting; toast
  sukses menyebut nama file; error toast EN.
Smoke: zipStore diekstrak + dibuat zip 2 entri via eval murni, divalidasi
bsdtar (tar -tf/-xOf) isi utuh. Typecheck 6/6, web build hijau.

### D110 — Disiplin grouping komponen untuk Picasso (SELESAI)
Feedback user: Picasso tidak memanfaatkan fitur Group tab Design; card
seharusnya jadi satu group agar mudah dipilih/digeser/di-center, dan
attach ke chat lebih mudah. Akar masalah: contoh di skill
design-canvas-basics justru anti-pola (Heading/Button = anak artboard,
bukan anak Card).
+ SKILL.md design-canvas-basics: seksi baru 'Grouping: komponen = frame'
  (struktur pohon contoh, alasan: geser 1 panggilan via patch x/y frame,
  centering dari bbox komponen, panel layers terstruktur, handoff 1 frame
  = 1 komponen; aturan: nama = komponen kode, Button selalu frame + label,
  nested maks 3 level, group type hanya untuk user Ctrl+G).
+ Contoh kartu login ditulis ulang: Card Login (frame) berisi Heading +
  Button Sign in (frame nested berisi label, koordinat relatif); ditutup
  demo patch y utk center Card 1 panggilan. Alur standar langkah baru
  'Grouping komponen (WAJIB)' + bullet di Disiplin kualitas.
+ PERSONA.md Picasso poin 4: instruksi grouping komponen WAJIB ringkas.
+ Test designer-wiring: skill memuat seksi Grouping + nama komponen
  contoh (Card Login, Button Sign in).

### D111 — design_get_file bertahap: perbaiki desain tinggi terpotong (SELESAI)
Bug nyata user: Hiro implement desain KodeKraf (frame 2704px, 131 shape,
JSON summarize ~32k chars) via design-to-code-handoff; output tool terpotong
di ~y1168 SETIAP KALI (loop memotong tool output 20k chars) dan guard lama
(>60k) tetap mengirim seluruh struktur + note menyesatkan, tanpa cara meminta
bagian berikutnya.
+ design_get_file params baru: pageId, yMin/yMax (region Y absolut), shapeId
  (subtree satu komponen + ancestorChain).
+ Tanpa filter & > READ_LIMIT (18k, aman di bawah potongan 20k loop): dijawab
  FRAME INDEX - tiap page: root frames + frame level-2 (seksi) dengan bbox
  ABSOLUT (absX/absY/w/h) + jumlah subtree + note instruksi EN cara baca
  bertahap.
+ Region: unit = root shape; root frame panjang yang overlap parsial difilter
  ke anak level-2 yang overlap (root tetap disertakan sebagai konteks).
  Hasil menyertakan unitFrames (bbox absolut) + note koordinat relatif.
  Slice masih > 18k = error EN minta perkecil jendela.
+ Skill design-to-code-handoff: instruksi baru 'Reading LARGE designs in
  stages' (indeks dulu, jendela Y 600-800px dari absY index, jangan menabrak
  dua seksi, shapeId utk komponen tergrup, jangan asumsi desain berakhir di
  akhir respons) + item 'Flat long designs' (laporkan balik utk diregroup,
  sementara jendela 400-600px).
+ Test design-get-region.test.ts (4): index tooLarge + bbox level-2, region
  seksi bawah tanpa konten atas, shapeId subtree + chain + invalid isError
  EN, region seluruh halaman = error narrow.
+ Probe nyata file KodeKraf: index 512 chars; region y1200-2704 = 17.674
  chars utuh (dulu terpotong). Bonus temuan: KodeKraf flat 131 anak langsung
  root - kasus yang D110 cegah ke depan.

### D112 — F1 persona rename: nama tampilan custom per-install (SELESAI)
Fase pertama fitur 'Create Your Own Persona': user bisa mengganti nama +
deskripsi persona (misal 'Picasso Yui' jadi 'Rafa'). Id internal TIDAK
berubah - roster, growth, delegation, riwayat sesi, dan prompt id tetap
stabil; hanya tampilan.
+ packages/core/personas/rename.ts: store workspace/persona-names.json
  (pola persona-shapes.json): loadPersonaRenames (fail-closed: korup = {}),
  savePersonaRename (validasi persona terdaftar, name 1-40, desc ≤ 120,
  desc null/empty = default manifest), clearPersonaRename (idempoten).
+ listPersonas(dir, workspacePath?) - apply rename ke manifest.name/
  description SETELAH load, SEBELUM semua konsumen: system prompt builder,
  listPersonaInfos (GET /api/personas), growth, roster assign, workflow
  engine, delegation runner. Tanpa workspacePath = perilaku lama.
+ Contract: PersonaRename + PersonaRenamesResponse (item + defaultName utk
  label 'Default: X' di UI).
+ API: GET/PUT /api/personas/renames, DELETE /api/personas/renames/:id
  (reset ke default manifest).
+ UI: CharacterStage - tombol pencil (pojok kanan kartu identitas, mirror
  gear model) membuka modal Rename (name, description opsional, label
  default, Reset, Save; busy state, toast EN); setelah save/reset page.tsx
  refetch /api/personas sehingga nama baru tampil di picker, TeamTree,
  blind test, dan semua UI lain.
+ Test persona-rename.test.ts (5): default tanpa file, apply name+desc id
  tetap, clear idempoten + desc default, validasi throw, korup fail-closed.

### D113 — Publish image ke GHCR + quick start tanpa clone (SELESAI)
Permintaan user: teman mau nyoba Yuika, minta image Docker di GitHub Packages
supaya tinggal docker pull.
+ .github/workflows/docker.yml: matrix build target api/web dari Dockerfile
  yang ada, push ghcr.io/zamizzudin/yuika-{api,web} (owner dilowercase, GHCR
  tolak huruf besar). Tag: latest (main) + semver (v*) + sha. Cache GHA
  (cache-from/to type=gha). linux/amd64 v1 (Apple Silicon via Rosetta; arm64
  native menunggu kebutuhan, build QEMU dua arsitektur bisa >30 mnt).
  Step akhir best-effort PATCH visibility public via API (repo public,
  teman pull tanpa PAT); merah = set manual sekali, continue-on-error.
+ deploy/docker-compose.ghcr.yml: stack pull-only (api 3211 + web 3000,
  bind 127.0.0.1, volume yuika-data, healthcheck, depends_on healthy). Tanpa
  env wajib - API key model diisi via Settings UI.
+ docs/TRY-YUIKA.md: panduan Bahasa Indonesia utk teman (prasyarat, 3
  perintah jalan, register akun lokal + Settings Provider, update pull,
  hapus total, batasan mode: mesin-sama saja (NEXT_PUBLIC_API_BASE build-
  time 127.0.0.1:3211), live browser perlu sidecar, listrik penuh VPS =
  docs/DEPLOY.md).
+ README: baris GHCR quick start + tabel compose entry baru.

### D114 — Sapuan artefak workshop yatim saat boot (SELESAI, lokal)
Latar: VPS user penuh oleh image/cache Dokploy (bukan Yuika - Yuika tidak
pernah docker build; image sandbox/workshop = node:24 pull bersama). Audit:
deleteProject SUDAH membersihkan container+volume workshop (destroy) dan
sesi terminal (killSessionsUnder, --rm); MCP worker global --rm. Celah yang
ditambal: YATIM - project terhapus saat docker mati / pra-cleanup versi
lama meninggalkan container yuika-ws-* + volume yuika-ws-vol-* + row
registry tua yang menumpuk tanpa pernah dibersihkan.
+ WorkshopHost.listArtifacts() (docker ps -a + volume ls filter prefix,
  double-guard startsWith JS) + removeVolume(); LocalWorkshopHost =
  kosong/noop.
+ WorkshopManager.sweepOrphans(validProjectIds): baca artefak DULU lalu
  daftar valid (project baru saat sweep jalan tidak pernah dianggap yatim),
  hapus container/volume berpola Yuika milik projectId yang tak ada + row
  registry yatim (rings/lastActivity ikut). Best-effort per item (gagal =
  warn, lanjut), log ring hasil.
+ Runtime boot: sweep fire-and-forget setelah idle watchdog (docker
  lambat/tak ada tidak menahan boot api).
+ Test sweepOrphans (3): yatim dihapus + project hidup utuh + row ghost;
  idempoten 0/0/0; nama mirip tanpa projectId dibiarkan.

### F2 Persona Forge - persona custom clone-template (SELESAI, lokal)
Roadmap persona custom tahap 2 (setelah F1 rename). Persona custom =
direktori file DI DALAM workspace (workspace/personas/custom-*/), struktur
SAMA seperti built-in (persona.yaml + PERSONA.md + toolsets.yaml +
skills.yaml + delegation.yaml) jadi loader/prompt/delegation polos tanpa
jalur khusus; id SELALU custom-* (guard delete built-in).
+ Plafon kekuatan by-construction: tools = salinan PERSIS toolsets.yaml
  basis saat forge (jalur update TIDAK menyentuhnya); delegation dikunci
  (can_spawn [] = bukan orchestrator, spawnable_by [user] = hanya user
  yang bisa memilih, Maestro tidak). Yang dibentuk user: nama, deskripsi,
  lapisan prompt (PERSONA.md), skill dari bank (valid id, dedup, max 16),
  bentuk maskot (via shapes.json yang sudah ada).
+ PersonaManifest + PersonaInfo: field custom + base; description
  PersonaInfo diselaraskan ke 120 (satu sumber kebenaran dgn manifest).
+ Core personas/custom.ts: create/update/delete + slugify (custom-<slug>,
  konflik -2, -3..); listPersonas merge custom (satu custom korup = skip
  warn, built-in tetap fail-closed); rename overlay F1 berlaku juga utk
  custom (satu jalur loader).
+ API: GET /api/personas/forge-kit (persona lengkap + bank skill),
  POST/PUT/DELETE /api/personas/custom(/:id).
+ UI: ForgePersonaModal (wizard 2 langkah: pilih basis -> form nama/desc/
  prompt/skills/shape; mode edit = prefill dari kit, basis terkunci);
  CharacterStage tombol Hammer (built-in = forge baru, custom = reforge) +
  Trash (custom saja, ConfirmDialog); badge & wire onPersonasChanged ke
  page loadPersonas.
+ Test personas-custom.test.ts (6): forge file+manifest+tools=dasar+
  delegation kunci; merge+rename overlay; validasi basis/skill/duplikat
  suffix; update tak menyentuh toolsets.yaml; delete + bersihkan override
  shape/rename + built-in ditolak + idempoten; custom korup tak merobohkan
  roster.
Catatan sesi: user kerja paralel (mission.ts seed phaser dihapus +
model-prices.json di-delete di working tree, belum di-commit) - dungeon
test merah karena itu, bukan F2; TIDAK disentuh.

### D115+F2v2+D116 — Persona ditutup: hapus blind test, Forge v2 (persona
mandiri + native functions + share), backup host + restore script (LOKAL)
Keputusan user 2026-11-14: konsep blind test DIHAPUS TOTAL; custom persona
yang dimaksud = persona BARU di luar 9 built-in (Mary jadi ke-10), BUKAN
clone; forge = pilih native functions sendiri (di luar workflow); share
persona antar-orang via file import; backup data host via portal dengan
file yang bisa di-run untuk restore. Mobile dianggap CLEAR (F1 100%).

+ HAPUS BLIND TEST: core personas/blindtest.ts, BlindTestPanel.tsx, tab
  blind di Studio, 4 route /api/personas/blindtest*, kontrak
  Start/SubmitBlindGuesses, test blindtest.test.ts. F4 gerbang blind-test
  live dihapus dari papan.
+ FORGE V2 (custom.ts rewrite): TANPA basis - persona berdiri sendiri;
  tools = pilihan user dari TOOL_CATEGORIES (8 kategori: files, terminal,
  browser, design, web, skills/memory/todo, vault, QA; delegate_task/
  consult/mcp__* SENGAJA di luar = pelaksana, bukan orchestrator);
  delegation.yaml tetap dikunci (can_spawn [], spawnable_by [user]);
  template prompt ringan NEW_PERSONA_MD_TEMPLATE (prefill UI).
+ SHARE: exportPersona (custom -> PersonaShareFile JSON, format
  yuika-persona v1) + importPersona (validasi PENUH ulang - file curang
  (tool ilegal diselundupkan) ditolak). Route GET .../custom/:id/export +
  POST .../custom/import. UI: tombol Import from file di modal (prefill),
  tombol DownloadSimple (share) di kartu custom.
+ ForgePersonaModal v2: tanpa step basis; chips native functions per
  kategori (tooltip dari registry via forgeKit.nativeTools); edit mode
  prefill termasuk tools.
+ BACKUP HOST (D116): core backup/bundle.ts - buildBackupBundle (walk
  workspace: custom personas + override + dungeons + design + projects +
  uploads; file >8MB skip, total >256MB tolak; snapshot db via
  better-sqlite3 backup API) + restoreScriptText (.mjs self-contained,
  data ter-embed, konfirmasi y/N, cari repo root via turbo.json). Route
  GET /api/backup (bundle JSON) + /api/backup/script (download .mjs).
  Settings section Backup. API TIDAK PERNAH mengeksekusi restore - user
  menjalankan file itu sendiri di host tujuan.
+ PORTAL (repo yuika-portal, commit terpisah): table backups (account-
  scoped, kuota 10), /api/backups GET/POST/GET:id/DELETE + halaman
  /account/backups (upload/download/delete) + nav Backups. Alur: unduh
  restore script dari host -> upload ke portal -> unduh di mana saja ->
  node file.mjs di repo Yuika host tujuan.
+ Test: personas-custom.test.ts rewrite (7), backup-bundle.test.ts (3 -
  termasuk MENJALANKAN restore script node sungguhan: file+db kembali
  identik; jawaban n = abort tanpa menulis), portal backups.test.ts (2).
  Core 474 passed (dungeon.test 1 failed = perubahan lokal user, bukan
  batch ini), typecheck 6/6, web+api build hijau, portal 44 passed.

## Batch D117-D118 — Desktop selesai: lazy-config + auto-update (F2 100%)
Keputusan user: desktop tinggal lazy config + auto update, lalu Publish.

+ LAZY-CONFIG (D117, studio+shell): API BOLEH boot tanpa provider — apps/api
  runtime tidak lagi throw; core makeProvider trio-kosong -> stub ProviderAdapter
  (chatStream throw pesan jelas; SDK OpenAI menolak konstruk apiKey kosong).
  providerConfigured() + guard runTurn (event session.error 'Provider is not
  configured…') + guard POST /api/sessions (400 English). Web page.tsx poll
  /api/settings/provider (tahan 401 sampai login) -> buka Settings + toast.
  Welcome wizard dapat tombol 'Skip - set up in the app'. Desktop lib.rs:
  gerbang engine_env_complete DIHAPUS (pick_host + monitor respawn factory).
+ BUG LATEN DITAMBAL: updateProviderSettings persist ke YUI_BASE_URL/
  YUI_API_KEY padahal boot baca YUI_OPENAI_* — swap provider hilang setelah
  restart. Sekarang persist YUI_OPENAI_* (nama var boot) + bersihkan legacy;
  hasApiKey/keyPreview dari state runtime (bukan process.env lama).
+ AUTO-UPDATE (D118, repo Yuika-Desktop): tauri-plugin-updater + -process;
  endpoint GitHub releases latest.json (draft release tak terlihat endpoint
  latest — publish dulu); pubkey di tauri.conf (key di luar repo: D:/projects/
  .yuika-desktop-updater.key — user HARUS set secret TAURI_SIGNING_PRIVATE_KEY
  + optional PASSWORD di repo desktop). createUpdaterArtifacts: true; CI
  menandatangani + rename stabil (yuika-setup-x64.exe/.sig) + tulis
  latest.json + attach ke draft release. Welcome.html: cek update saat buka
  (skip dev localhost), bar 'Install & restart' (passive NSIS) + 'Check for
  updates' manual. capabilities: updater:default + process:allow-restart.
+ Test: lazy-config.test.ts (3: boot kosong; runTurn error jelas; persist
  YUI_OPENAI_* + tidak menulis legacy). cargo check desktop bersih.
  Core 476 passed (1 failed dungeon = perubahan lokal user), typecheck 6/6,
  web build hijau. F2 Desktop -> 100%; berikutnya: F5 Publish.

## Batch D119 — Dokumentasi fitur lengkap (no hidden features)
Arahan user: dokumentasikan SEMUA fitur dengan konsep + fungsionalitas, di
README.md dan portal (page Documentation). Tidak ada hidden feature lagi.

+ README.md: seksi 'Feature reference' baru (17 area): workspace/project,
  personas (tabel 9 + model route + rename + growth + pretrain), Persona
  Forge (47 tools/8 kategori, delegation locked, export/import), chat
  (steer/compress/heal/search/trace/attach-design), delegation isolation,
  workflow, approvals (persist + remote + request_login/takeover), sandbox
  (no-net/cap/ro/timeout) + egress allowlist proxy + terminal + workshop
  persist + orphan sweep, research stack (10 provider) + browser 6 tool +
  screen lease/QA watch, design studio (canvas + font/icon bank +
  prototype + export + staged get_file + to-code + Poe copy), dungeon +
  skill lifecycle + library, vault + memory + metering/budget/model route
  + provider 3 kind + smoke, auth/portal/mobile/desktop, backup (bundle
  8MB/256MB + restore .mjs + kuota portal 10x300MB) + ops (update/reset/
  GHCR). Tool list diverifikasi dari registry (50 native).
+ Portal (repo yuika-portal): page Documentation diperluas 9 seksi baru
  (studio tour, personas+forge, trust/sandbox/tools, research/browser/
  screens, design, dungeons+skills, vault/memory/metering, mobile+desktop)
  + seksi 'Host backups' (fitur backups portal akhirnya terdokumentasi:
  kuota + restore + plaintext privacy note). Sidebar 16 seksi.
+ Verifikasi: portal typecheck hijau, vitest 44/44, next build hijau 2x
  (kegagalan awal = flaky env Defender vs .next; terbukti tanpa edit pun
  bisa gagal lalu hijau dengan edit 2x berturut).

## Batch D120 — Backup jadi host-only (keputusan user, konsep dibalik)
User: backup & restore cukup di masing-masing host, TIDAK lewat portal.

+ Studio (this repo): API backup tetap (GET /api/backup, GET /api/backup/
  script - generate bundle + restore script .mjs di host). BackupPanel:
  copy dibersihkan dari sebutan portal (backup file = simpan sendiri,
  privat). README: paragraf backup host-only.
+ Portal (repo yuika-portal) DI BONGKAR: routes /api/backups (list/upload/
  download/delete), page /account/backups, tombol nav Backups, table
  backups di lib/db.ts, test backups.test.ts. Table backups lama di DB
  deploy dibiarkan (tidak dipakai lagi; DROP manual bila mau).
+ Docs page portal: seksi 'Host backups' dihapus (backup bukan fitur portal).
## Batch D123 — Load history chat sesi panjang (windowed hydration + keyset)
Masalah user: buka sesi lama lambat/tak bisa memuat riwayat (host memuat
seluruh event sejak 0; remote mobile hanya dapat 50 pesan terakhir).

+ CORE: ISessionStore.getMessagesWindow/getEventsWindow (keyset cursor
  beforeSeq/beforeId, limit+1 untuk hasMore, urut NAIK, gabung events +
  events_archive). Paritas SQLite + PG (+ pg-bridge METHODS), clamp limit
  (default 100 maks 1000), runtime ekspos.
+ API: GET /api/sessions/:id/events?before=&limit= + /messages?beforeSeq=&
  limit= -> {.., hasMore}; tanpa param perilaku lama tetap.
+ WEB: hydration ekor (limit 100) + tombol "Load earlier messages" (prepend
  halaman lama, rehydrate sinkron, posisi scroll dipertahankan).
+ REMOTE: action load_older{sessionId,beforeSeq,limit?}; snapshot +seq/
  hasOlder/older; portal sendSnapshot pakai getMessagesWindow (tak lagi
  memuat seluruh tabel); mobile prepend halaman lama (scroll-up).
+ TEST: history-window 5, remote contract 3, api window 2, portal 1.
  Suite: core 485+skip, api 77, contracts 38, crypto 45, relay 15; typecheck
  6/6; web build hijau.
## Batch D124 — Fix regresi D123 (bubble user hilang + "blitz" load earlier)
User (pasca-D123): tiap "Load earlier" hanya memuat sedikit pesan; setelah 3x
scroll hanya berkedip tanpa memuat; bubble user TIDAK tampil.

+ AKAR: hydration D123 memaginasi per-EVENT (message.delta dipersist
  per-chunk = 1 halaman 100 event -> 1-2 pesan). ChatView masih punya window
  lokal visibleCount yang menyembunyikan item prepend -> scroll terpaku atas
  -> loadEarlier berulang ("blitz"). Bubble user hanya di-merge saat open()
  awal; rehydrate() berikutnya membangun dari event saja -> hilang.
+ FIX web hydration jadi BERBASIS PESAN: hydrateFromStore = messages (bubble
  user+assistant) + events ekor (kartu aksi + kursor SSE). loadEarlierMessages
  prepend via /messages?beforeSeq (tanpa reset state) + guard in-flight ref.
  API messages kembalikan firstSeq (batas mentah halaman) supaya kursor tak
  macet. ChatView buang window lokal; render semua bubble dimuat; restore
  scroll jadi useLayoutEffect.
+ TEST: api 77 hijau (+firstSeq), typecheck 6/6, web build hijau.

## Batch D125 — Files tree besar + kartu artefak di chat
User: (1) tree tab Files terpotong saat file banyak; (2) kartu artefak
dok/report di chat + tombol download file spesifik (ala ChatGPT/Claude).

+ TREE: buildFileTree dulu memotong senyap (MAX_ENTRIES 600, depth 6). Kini
  2000/10 + flag truncated via buildFileTreeEx (core) → runtime
  listProjectFilesEx → API /files {tree,truncated,entries} → FileTab fill
  drawer (flex-1 + min-h-0) + kedua pane scroll internal + notice
  truncation eksplisit di ATAS daftar. Signature listProjectFiles tak
  berubah (portal + contracts remote aman).
+ ARTEFAK: page.tsx lacak write_file (callId → path) di tool.call (result
  tak bawa nama tool), tool.result sukses + file dok (md/markdown/mdx/txt
  ATAU docs/ | reports/) → ChatItem kind artifact, dedupe per path (rev++).
  ChatView render kartu (nama/path/ukuran/revisi) + tombol Download via
  endpoint artifact D122. Kartu ikut replay hydration (window event ekor).
+ TEST: core 488 (project-files +3: truncation eksplisit, kecil false,
  depth 9), api 78 (+1 route files), e2e baru artifact-card.spec.ts +
  files-tree.spec.ts; full e2e 16/18 (2 workflow gagal = pre-existing,
  spec era D53 pakai route upload pra-D89). typecheck 6/6, web build hijau.
+ INFRA e2e: reducedMotion reduce di playwright.config (flake animasi
  float-yui vs actionability click), workbench.spec kerasifikasi (getByLabel
  exact + endpoint upload tunggal), DB e2e dibersihkan dari project debug.
## D126 - tree BFS + cap per-direktori (fix starvation sibling root)

Bug staging: walker depth-first + budget global 2000 membuat subtree raksasa
(repo upload di code/) menghabiskan budget sebelum sibling root (design/,
docs/, reports/) tersentuh → folder-folder itu tidak pernah tampil di tab
Files. Fix: walker BFS level-demi-level (level atas selalu utuh) + cap
per-direktori 500 anak + flag node.truncated (indikator per-folder di UI) +
global safety 5000. FileNode.truncated optional di contracts (additive,
zod strip). Test: core 490 (starvation repro 3x700 file; cap 500; urutan
dirs-dulu), e2e files-tree diperbarui (rowCount 400-600 + indikator +
scroll penuh), api 78, typecheck 6/6, web build hijau, e2e 16/18 (2
workflow gagal pre-existing).
## D127 - design canvas auto-fit + alpha label & kartu artefak persist

Laporan user: (1) tab Design banyak konten/label tidak tampil tapi Try it
lengkap - akar: fitView tidak pernah otomatis (view awal zoom 0.5 statis,
layar lebar terpotong off-canvas) + alpha text mengalikan fills[0].opacity
(fillOpacity 0 dari persona = alpha 0). Fix: auto-fit useEffect (guard key
fileId:pageId anti re-fit poll) + cabang text globalAlpha = shape.opacity
saja (paritas prototype). (2) Kartu artefak chat hilang setelah reload -
akar: kartu hanya dibangun dari replay event ekor tail-80. Fix: messages
route mengembalikan tools [{seq,path,bytes}] (row role tool berbentuk
hasil write_file, tanpa migrasi), messagesToBubbles menyisipkan kartu di
posisi seq asli + dedupe rev, applyEvent buat kartu hanya untuk event
live. Test: api 79 (+1 tools), e2e artifact-card reload persistence, e2e
design-canvas.spec baru (8 varian label, sampling pixel exact-run +
kluster), full e2e 18/19 (FLOW-5 pre-existing).
## D128 - nama frame on-canvas hanya saat terpilih

Laporan user: nama komponen (mis. "Input Username") ditampilkan di canvas
untuk semua frame dan menumpuk dengan komponen lain - membingungkan mana
teks konten vs label nama. Fix: drawShape menggambar shape.name hanya saat
selIds punya shape.id, warna aksen seleksi #38bdf8 (gaya Figma: label nama =
UI chrome yang menempel seleksi). Identifikasi nama: layers tree, panel
properties, dan label saat terpilih. e2e design-canvas.spec: exact abu
#71717a = 0 tanpa seleksi; klik frame bersarang → label biru di band atas
border (deteksi kebiruan utk teks antialias 11*zoom px).
## D129 - teks center vertikal di kotaknya (canvas + export + prototype)

Laporan user: text selalu menempel atas kotak - label button tidak pernah
center vertikal. Akar: textBaseline top tanpa offset (prototype juga
top-aligned; export PNG salinan sama). Fix tiga renderer: DesignCanvas
voff = max(0, (h - nBaris*lh)/2), designExport formula sama, prototype flex
column + justifyContent center. e2e: t8 kotak h80 → band atas kosong + band
tengah berisi teks. e2e full 17/19 (FLOW-5/6 pre-existing).
## D130 - kartu noted ala artefak + slash-suggestion skill di composer

Dua fix chat UX (permintaan user): (1) kartu "Yui noted" mengikuti
struktur kartu artefak D125 - lebar penuh kolom pesan (dulu chip dashed
max-w-560 terpusat): judul + ikon + scope mono + isi note; chip sistem
lama tetap untuk compressed/skill. (2) Composer: ketik "/" di awal →
popup suggestion skill persona (slug mono + nama + deskripsi, filter
prefix, arrow/enter/tab/escape). Pilih → token "/<slug> ". Pesan
berawalan "/<slug>" di-parse core (parseSkillInvocation): skill dikenal
→ body SKILL.md di-inject loop sebelum pesan user utk turn itu saja
(role user berlabel, pola steering; tidak ter-persist); tak dikenal →
diteruskan apa adanya. Test: core loop.test + skills-manager.test + e2e
chat-slash.spec; full e2e 19/20 (FLOW-5 pre-existing).
## D131 - layout row suggestion skill + test paritas label button

## D132 - fix center vertikal teks canvas: paritas penuh DOM (half-leading + clip)

## D133 - P1+P2 Lakar: lint desain (subset LC) + token desain di core

## D134 - P3 Lakar: konten (slop copy lint + skill design-content / design-review)

## D135 - P4 Lakar: tool design_analyze (analisis read-only file desain)

## D136 - P5 Lakar: eval harness lint desain + command demo (npm run design:demo)

Penutup adopsi Lakar. (1) Eval harness deterministik
packages/core/src/design/eval.ts: DESIGN_LINT_TASKS = 6 golden task
(contrast, typography, slop, overlap, hygiene, clean) - tiap task =
daftar shape + ekspektasi temuan (recall: rule HARUS terpicu pada shape
tertentu) + larangan (precision: rule TIDAK BOLEH terpicu); task clean
= layar bersih nol temuan (jebakan false-positive, reject 10 rule).
runDesignLintEval(dir) membangun file per task via store NYATA
(addDesignShape, nama ikut diteruskan), lintPage, lalu skor: pass =
nol miss + nol false-positive; report {tasks, passed, total, score}.
Sisi LLM-judge/runner Claude Lakar TIDAK diadopsi (butuh infra
eksternal; engine Yuika deterministik jadi jurinya ekspektasi golden).
Test design-eval.test.ts (3) mengunci: score 100, task clean nol
temuan, file unik antar task. (2) scripts/design-demo.mts +
"npm run design:demo": menjalankan TOOL NYATA lewat registry (jalur
persis persona) di workspace sementara - design_create_file, add frame
bersih (respons tanpa lint), add teks bermasalah (font-min + contrast
muncul di respons), add slop copy, add rect overlap, design_lint
counts+findings, satu pass design_update_shape perbaikan semua,
design_lint bersih, 3 kartu identik, design_analyze (summary
mostUsedColor/likelyAccent + colors + typography + cluster x3), dan
eval harness 6/6 score 100. Output tercetak rapi di terminal.

Adaptasi modul analyze Lakar (daemon analyze.ts; MIT, lihat
THIRD-PARTY-NOTICES.md) sebagai tool read-only packages/core/src/design/
analyze.ts + design_analyze di design-tools.ts. Pure function
analyzeDesign(file, pageId?, minCluster=3): (a) inventaris layar per
halaman (root frame isScreen !== false, paritas DesignPrototype - loose
shape bukan layar); (b) frekuensi warna fill/stroke/teks (uppercase,
sorted count desc, uses shapeId+name+prop, cap 12 + 8 uses) + summary
mostUsedColor + likelyAccent (HSL saturation, netral/terlalu gelap/terang
dibuang, skor s * log2(count+1)); (c) gaya teks per grup
family/size/weight/lineHeight (cap 12) + offScale + suggestedSize dari
TYPE_SCALE_SIZES; (d) struktur berulang = kandidat komponen: signature
type + prop primitif (id/name/x/y/w/h/children/text/parentId/interaction
diabaikan; DEVIASI KECIL dari Lakar: nilai fills[0] IKUT di signature
supaya kartu gelap vs terang tidak dianggap struktur sama) + signature
anak rekursif; hanya frame container non-root visible ber-anak; cluster
>= minCluster (default 3), cap 6. Sisi token Lakar (bound/literal/
candidate token) tidak diadopsi - Yuika tanpa sistem token. Skill
design-canvas-basics di-update: langkah alur "design_analyze dulu
sebelum menyentuh file yang sudah ada" + seksi disiplin menyebut field
lint di respons add/update + design_lint/design_analyze. Test
design-analyze.test.ts (6): frekuensi warna (fill/stroke/text, hidden
tidak dihitung), mostUsedColor + likelyAccent, grup tipografi + offScale
+ teks kosong skip, klaster struktur (4 kartu identik isi beda = 1
klaster; min 5 = 0), inventaris layar + filter pageId, integrasi tool +
pageId salah = isError. Core 515/515 PASS, typecheck 6/6, web build
hijau.

Sisi konten dari adopsi Lakar. (1) Rule lint baru "slop" (warn): frasa
terlarang en+id dari Lakar content-rules (daftar disalin substansial,
MIT, atribusi di THIRD-PARTY-NOTICES.md) - kata utuh tanpa beda huruf,
spasi frasa = 1+ whitespace, hyphen = ASCII/U+2010/U+2011; nama layer
Input/Placeholder dikecualikan (isian contoh); muncul otomatis di
respons design_add_shape/design_update_shape + design_lint. (2) Skill
baru design-content (packages/skills/design-content/SKILL.md, bundled
ke yui-designer): konten nyata (kalimat menyebut objek/angka/hasil
produk ini), angka non-bulat konsisten lintas elemen (total = jumlah
baris, badge = butir tampil, persen = bagian/total, tanggal cocok
hari), format Rp lokal, nama demo beragam, pola slop copy yang perlu
ditulis ulang ("not X but Y", kata kebajikan, fragmen satu kata,
superlatif tanpa bukti) + daftar frasa terlarang sinkron dengan lint.
(3) Skill baru design-review (design-review/SKILL.md, bundled): alur
review layar selesai - design_lint dulu, jawab enam pertanyaan dari
geometri/teks aktual (utuh/rapi/terbaca/angka/blur/tukar), satu pass
perbaikan via design_update_shape, laporan singkat; plus checklist
slop visual (gradien ungu tanpa brand, tiga kartu kembar berikon
bulat, kotak abu pengganti konten, label 01/02/03 bukan urutan, dll).
Sisi arketipe Lakar (Jernih/Malam/Padat) sengaja TIDAK diadopsi - sudah
terwakili design-style-library (67 packs + pemetaan jenis produk).
Test: slop di design-lint.test.ts (+2: deteksi en/id + word-boundary +
eksemsi placeholder; integrasi respons add_shape). Core 509/509 PASS,
typecheck 6/6, web build hijau.

Implementasi adopsi selektif hasil analisis repo Lakar (P1 check engine
+ P2 design tokens). P2: packages/core/src/design/tokens.ts - grid
spacing, skala tipe (12..64), MIN_TEXT_SIZE 12, MAX_FONT_FAMILIES 2,
ambang kontras WCAG (4.5/3, large text 24px atau 18.66 bold), ambang
overlap dan estimasi lebar karakter; rule mengimpor angka dari sini,
tidak menyalin. P1: packages/core/src/design/lint.ts - lintPage(page)
pure function tanpa IO: kontras WCAG (latar efektif = fill leluhur
di-composit urutan lukis + fallback sibling di belakang teks; image
fill = tak tentu, rule dilewati), font < 12 (error), off type scale
(info), > 2 keluarga font per halaman (warn), nama layer default
(info), overflow teks estimasi lebar+tinggi (warn), tumpang-tindih
shape solid se-parent > 25% shape kecil (warn, atribusi ke kedua
shape), grid genap koordinat/ukuran non-text (info), whitespace (info),
emoji (warn). Temuan di-inject ke respons design_add_shape /
design_update_shape (hanya temuan milik shape tersentuh + page-level,
maks 8, field "lint" string array) + tool baru design_lint (counts +
findings per halaman). Atribusi Lakar (MIT) ditambah ke
THIRD-PARTY-NOTICES.md. Test: design-lint.test.ts 13 test (unit rule +
integrasi respons tool) - core 507/507 PASS, typecheck 6/6, web build
hijau.

Bug nyata (brief user): teks layer Text di canvas tidak center vertikal,
menempel atas dengan ruang kosong menumpuk di bawah (kasus Wordmark W140
H28 "lumina"). Akar: D129 meng-anchor baris dengan textBaseline "top"
(em box), sedangkan prototype DOM menempatkan baseline di top +
half-leading + ascent, sehingga ink canvas selalu ~half-leading lebih
tinggi daripada "Try it"; clamp Math.max(0,...) membuat teks menempel
atas saat teks lebih tinggi dari kotak (DOM flex-center + overflow hidden
tetap center, ter-clip simetris). Fix: baseline per baris = y + blockTop
+ i*lh + half + asc (half = (lh - (asc+desc))/2, metrik font via
measureText fontBoundingBox, fallback 0.8/0.2), blockTop tanpa clamp,
fillText di-clip ke kotak shape (ctx.save/rect/clip). Formula sama
diterapkan di designExport. Koreksi diagnosis D131: "staging masih D127"
SALAH (chunk 7595 bukan kode design; kode design ada di page chunk yang
berisi D129), laporan user adalah bug nyata, kini ter-fix. Test
design-canvas.spec +D132: 6 varian (Wordmark fs16/14/10, H60, paragraf
2 baris, overflow fs40) semua delta ink-vs-box <= 1px; overflow ter-clip
simetris. Tanpa offset hardcoded (metrik font per font), center tetap
saat H berubah, tidak ada inline edit di canvas (edit via panel
properti) jadi teks tidak melompat saat edit.

Feedback user dua hal. (1) Row suggestion skill diubah: nama skill + pill
kecil slug (mono, border bg-inset) sejajar di baris atas, deskripsi
singkat di baris bawah (dulu slug di kiri, nama+deskripsi di kanan).
(2) Laporan "teks belum center vertikal di canvas": diverifikasi dengan
reproduksi persis kasus user (label text box disamakan penuh dengan
button 294x48) di kode lokal - canvas delta 2.5px, Try it delta 0.8px
dari center (keduanya rapih); akar keluhan = staging masih D127 (chunk
7595-e3c233e3e503fe68, fix D129 belum pernah live). Test paritas
permanen ditambahkan ke design-canvas.spec (canvas + Try it, delta <4px).
## D137 - Fix radius canvas: clamp world-unit (kotak saat zoom-out) + clip children frame paritas Try it

Laporan user: ubah border radius lewat toolbar tidak mengubah visual canvas saat zoom-out jauh (kotak), normal saat zoom-in; prototype (Try it) benar. Akar: DesignCanvas clamp radius campur unit — Math.min(shape.radius, w/2, h/2) * zoom dengan w/h SUDAH x zoom, lalu dikali zoom lagi -> radius ~zoom^2 -> subpixel -> kotak. Fix: clamp di unit world (shape.width/2, shape.height/2) baru x zoom sekali (3 situs di DesignCanvas: image r0, rect/frame r, clip children). Bonus paritas: children frame di-clip ke bentuk rounded (canvas + designExport) — paritas prototype overflow:hidden + borderRadius; ubah radius frame dengan child full-bleed kini terlihat di canvas. e2e design-radius.spec.ts 3 test (rect, zoom-out survival, frame child full-bleed); regresi design-canvas + dbg-design 3/3; typecheck 6/6; web build hijau.

## D138 - Konsistensi iterasi desain in-session (consistency hints + styleDigest)

Laporan user: iterasi pertama dengan skill desain hasil oke; iterasi berikutnya di session yang sama menghasilkan gaya cukup berbeda, harus minta disamakan manual. Akar: konvensi halaman (palet/radius/tipografi) tersimpan di file tapi model tidak membacanya ulang tiap mutasi - design_analyze sudah ada tapi opsional dan radius/spacing tidak tercakup. Fix tiga lapis: (1) deterministik - design_add_shape/design_update_shape kini menyertakan field consistency (hint English) saat shape menyimpang dari konvensi sisa halaman: warna di luar palet terpakai >= 2x (toleransi channel), radius di luar set radius, fontSize/fontFamily di luar tipografi; shape target dikecualikan dari konvensi sehingga cocok untuk add maupun update; gate >= 8 shape lain supaya halaman awal bebas berkarya. (2) design_analyze: field radii (frekuensi) + summary.styleDigest (konvensi satu baris: palette/radii/text/weights). (3) Instruksi model: skill design-canvas-basics seksi baru Konsistensi iterasi (WAJIB) + PERSONA.md yui-designer + deskripsi tool. Unit test 9/9 (design-analyze: radii+digest, deviasi warna/radius/fontSize/family, konsisten tanpa hint, gate halaman kecil, update_shape). Suite core 521 passed. Typecheck + web build hijau.

## D139 - Interaksi kanvas ala Figma: marquee multi-select + pan via Space

Request user: multi-select komponen via hold-drag (marquee) di tab Design; pan kanvas dengan menahan Space dulu baru drag (behavior Figma). Implementasi di DesignCanvas.tsx: (1) Space ditahan (atau middle-click) = mode pan sementara di atas tool apapun - window keydown/keyup/blur dengan guard input/textarea/contentEditable (spasi mengetik tidak memicu pan), kursor grab/grabbing. (2) Drag di area kosong = marquee multi-select (sebelumnya pan): rect dashed biru (overlay DOM paritas guides); finalisasi saat up - kandidat = anak frame konteks tempat drag mulai (atau roots bila mulai di kanvas kosong), terpilih bila bbox absolut berpotongan AABB; frame kandidat terpilih SEBAGAI UNIT (anak tidak dibuka) - paritas mental model komponen=frame; shift = additive. (3) Paritas klik-vs-drag Figma untuk background frame berisi anak yang belum terpilih: klik = pilih frame, drag > 6px = marquee konteks frame itu (frame-pending); frame yang sudah terpilih tetap draggable. (4) Klik shape yang sudah terpilih (termasuk child dalam seleksi hasil marquee/layers) TIDAK me-reset seleksi - drag menggerakkan group; reset hanya saat klik objek belum terpilih. Pan tetap tersedia: Space+drag, middle-click, wheel/trackpad. e2e design-marquee.spec.ts 2 test: marquee memilih 2 komponen (rows bg-accent/25), multi-move sinkron via state file (delta sama, kartu luar seleksi tak tersentuh), klik tak me-reset; Space+drag pan (bbox geser > 100px, cursor-grab), drag kosong tanpa space tidak mem-pan. Regresi design-canvas + dbg-design + design-radius 6/6. Typecheck + web build hijau.

## D140 - Export ZIP terstruktur: full canvas + per screen + per komponen

Request user: fitur export ZIP berisi full canvas dan per frame/screen; diperjelas: per screen BAHKAN per komponen. Sebelumnya ZIP = flat PNG per halaman. Sekarang per halaman ada folder NN-<nama>/ berisi: full.png (render full canvas halaman, background halaman), screens/NN-<nama>.png (tiap root/layar sebagai PNG tersendiri, crop bbox subtree, transparan di luar), components/NN-<layar>--<komponen>.png (semua frame non-root hasil DFS termasuk frame bersarang, diawali nama layar pemilik supaya tergrup saat diekstrak; item hidden dilewati; nama dedup -2/-3). Implementasi: designExport.ts - boxOfRoots(page, roots) refactor dari pageBox; renderShapeCanvas(file, page, shapeId, scale) renderer subtree transparan; canvasPng helper; exportFileZip kini return { name, pages, screens, components }; exportPagePng refactor pakai helper. DesignCanvas.tsx: toast Exported name (N pages, M screens, K components) + title button Export ZIP: full canvas, every screen, and every component (2x PNGs). e2e design-export.spec.ts: download event Playwright, ZIP di-parse manual di Node (EOCD → central directory → local header, store no-compression), assert nama entry persis struktur, magic PNG + dimensi IHDR (full & screen 780x1688, komponen 200x240 = 2x scale), plus regression tombol PNG halaman tunggal (exportdemo-page-1.png). 1/1 passed; regresi design-canvas + dbg-design + design-radius + design-marquee 8/8; typecheck + web build hijau.

## D141 - Prototype Figma-like: scroll container, overlay action, toggle, hover, transisi animasi

Request user: buat design prototype lebih rich - konsep scroll container; pop up sheet sering kali menjadi sebuah action; hover bisa diimplement atau action umum lain; animasi reveal - prototype yang sebenarnya, Figma alike. Implementasi:

(1) MODEL: interaction kini union flat backward-compatible (file lama {event:click,action:navigate,target} tetap valid): navigate (+transition), open overlay (+style sheet/modal/popover +transition), toggle visibility, back, url; event click|hover. Frame baru field scroll: vertical. Cleanup wiring otomatis saat target shape/halaman dihapus.

(2) PLAYER (DesignPrototype.tsx): ShapeNode dengan handler per event (click / hover onMouseEnter) + override visibilitas runtime utk toggle (state awal = hidden design-time). Scroll container = frame.scroll vertical -> overflowY auto (wheel/touch; editor tetap clip). Overlay stack: frame target di-render DI ATAS layar pada posisi desainnya (abs chain relatif layar, WYSIWYG - biasanya frame disembunyikan di canvas), backdrop gelap klik = tutup, animasi masuk per style (sheet slide-up, modal zoom, popover fade) + proto-out saat tutup (150ms), tombol dalam overlay bisa di-wire (back menutup overlay teratas). Navigasi dengan transisi: instant/dissolve/slide-left/slide-right/slide-up/slide-down/zoom/reveal (keyframes di globals.css, dipasang di wrapper luar elemen ter-scale sehingga aman). Hover-open auto-close saat pointer keluar stage. Esc menutup overlay dulu baru player.

(3) TOOLS: design_update_shape zod interaction union (navigate/open/toggle/back/url + event/transition/style) + scroll field + deskripsi EN lengkap dengan pola pemakaian.

(4) PANEL PROPS canvas: editor interaksi lengkap (dropdown event:action 10 kombinasi, target per action - layar/halaman utk navigate, semua shape utk open/toggle, style overlay, transition, input URL) + checkbox Scrollable (prototype) utk frame. Konstanta lokal it supaya narrowing union bertahan di closure.

(5) SKILL design-canvas-basics: seksi Prototyping di-rewrite - pola open overlay (desain frame di posisi final lalu hidden), toggle dropdown (hidden + trigger), hover, scroll container, back, url, transisi.

Test: unit proto-interaction.test.ts 5/5 (validasi union, transisi invalid di-drop, open target missing error, url non-http error, scroll rect error, cleanup wiring saat shape terhapus). e2e design-proto-rich.spec.ts: seed layar Home + Detail, feed scroll 1200px konten dalam frame 500px, sheet hidden + Cancel back, dropdown hidden + toggle, tooltip hover popover, navigate slide-left. 1/1 passed: wheel di feed -> scrollTop > 300; klik Open Sheet -> overlay + kelas proto-sheet-in + judul terlihat, klik backdrop -> hilang; toggle Menu 2x; hover Tooltip content muncul lalu auto-close keluar stage; Detail -> layar baru + proto-slide-left-in. Regresi: design-canvas/dbg-design/design-radius/design-marquee/design-export 9/9; core vitest 526 passed; turbo typecheck 6/6; web build hijau.

## D142 - Mobile dev env: emulator tapflow dijahit ke Yuika Studio

Request user: lengkapi lingkungan pengembangan mobile dengan emulator; clone tapflow ada di D:\projects\tapflow; jangan ambil dashboard tapflow - hanya konsep emulatornya yang dijahit ke Yuika, dan relay boleh tetap container/proses terpisah.

Keputusan desain: infra emulator (relay + ios/android agent: adb, scrcpy, simulator) TETAP proses terpisah self-hosted (default ws://localhost:4000). Yang dijahit: (a) subset protokol WS tapflow di packages/core/src/emulator/envelope.ts (envelope biner TFFE + NAL H.264 parsing + tipe pesan minimal), (b) viewer native tab Emulator (EmulatorTab.tsx + emulatorDecoder.ts: WebCodecs H.264 ke kanvas 2D, jalur JPEG iOS, input touch/key/button/type, watch read-only sesi agent, reconnect 2 dtk, daftar device agents:list tiap 5 dtk), (c) kontrol persona via katalog MCP tapflow (npx @tapflowio/mcp-server, env TAPFLOW_RELAY_URL/TAPFLOW_TOKEN opsional) - dashboard/auth/team/runs tapflow TIDAK dipakai.

Placement: tab Emulator digate persona operator/coder (Neo/Hiro) di workbench, sejajar Terminal; URL relay bisa dioverride di header tab (localStorage).

Test: unit emulator-envelope.test.ts 4/4 (envelope: JPEG default/H264 flag/audio menang/keyframe hanya H264/magic-version salah null; NAL split 3-4 byte start code multi-NAL; codec string + AVCC record + access unit). e2e emulator.spec.ts dengan mock relay tapflow in-process (ws port 3410): daftar device (free + holder agent), Use -> session:joined -> device:boot -> ready, stream JPEG ber-envelope TFFE 1x1 terdecode (canvas resize 1x1), klik kanvas -> input:touch:start/end, Home/Back -> input:button, Watch -> chip read-only (agent driving). 1/1 passed. Regresi: core vitest 531 passed; turbo typecheck; web build hijau. docs/TAPFLOW.md (setup + pola pemakaian + batasan v1); katalog MCP + persona operator + skill docs menyertai.

## D143 - Emulator Android Yuika-native (embedded, bongkar konsep MCP tapflow)

Request user: Watson Yui (QA) harus bisa menguji project mobile, bukan hanya web. Konsep MCP ditolak (terlalu terpisah); emulator harus EMBEDDED seperti CDP browser / canvas design (yang dulu diremake dari Penpot jadi native demi fleksibilitas). Clone tapflow D:\projects\tapflow hanya REFERENSI, bukan instance yang dijalankan. iOS ditunda - fokus Android dulu. Hiro (coder) juga ikut bisa.

Yang dibongkar dari D142: entri katalog MCP tapflow + test-nya dihapus; EmulatorTab (tab workspace + koneksi relay tapflow) diganti EmulatorPip floating window; docs/TAPFLOW.md diganti docs/EMULATOR.md.

Arsitektur D143: (1) packages/core/src/emulator/adb.ts - wrapper adb (list devices -l, boot AVD headless -no-window -no-snapshot, waitForBoot via sys.boot_completed, screencap exec-out, input tap/swipe/text/keyevent, install -r, monkey launch, emu kill, uiautomator dump; env YUI_EMULATOR_ADB utk fake test); (2) scrcpy.ts - port inti tapflow: push scrcpy-server.jar vendored (Apache-2.0, bin/) → app_process tunnel_forward → DUA koneksi TCP berurutan (video lalu kontrol) → header meta 76 byte + packet meta 12 byte (CONFIG/KEY_FRAME merge SPS/PPS ke IDR, frameQueue flush saat onVideo dipasang) + kontrol biner INJECT_TOUCH_EVENT 32 byte / INJECT_KEYCODE 14 byte / RESET_VIDEO 1 byte + retry connect; (3) manager.ts - EmulatorManager singleton: lifecycle boot/shutdown, stream scrcpy (H.264) dengan fallback JPEG polling (dedupe + ukur dims via jpegSize byte-scan tervalidasi), fan-out subscriber per-keyframe-dropper, input ternormalisasi→px (fallback adb input tap), holder user/persona, screenshot/uiTree/install/launch; (4) tools emulator_* (12 tools: list/boot/shutdown/install/launch/tap/swipe/type/press_key/screenshot/ui_tree) ke toolsets Watson+Neo+Hiro; (5) apps/api routes/emulator.ts: REST devices/boot/shutdown + WS /api/emulator/stream (upgrade manual + auth bearer/auth_token + open-mode mirror, devices push 3 dtk, frame TFFE biner, input JSON) + dep ws; (6) apps/web EmulatorPip.tsx: floating window ala ScreenPip TAPI ukuran fixed rasio layar device (scale min 420px/vp 68%), device picker di dalam window (Use/Watch/Stop/Boot AVD), decoder TFFE H.264/JPEG reuse D142, input pointer→touch px, tombol launcher di slot kiri baris tab (gate persona operator/coder/sherlock).

Test: unit emulator-scrcpy.test.ts 5/5 (meta header, CONFIG merge ke IDR keyframe, kontrol 32/14/1 byte via fake adb + server scrcpy palsu di fixture fake-adb.mjs yang juga mem-parse stream kontrol per-protokol, envelope round-trip); emulator-manager.test.ts 13/13 (devices, subscribe JPEG + envelope codec 0, input tap/keyevent/type + holder, screenshot, uiTree parse, semua tools via registry.dispatch, boot AVD tak dikenal error jelas); mcp-install test tapflow di-update (katalog harus menolak tapflow). e2e emulator.spec.ts 1/1 (5.8s): tombol Emulator → window → daftar device fake → Use → stream JPEG decode canvas 1x1 → klik kanvas → input tap tercatat → Home → keyevent 3 → back → close; API e2e pakai env YUI_EMULATOR_ADB fixture + NO_SCRCPY (jalur JPEG deterministik).

Trap yang ketemu: spawn .mjs sebagai adb → EFTYPE (solusi cmdOf: spawn via process.execPath); fixture forward exit membunuh TCP server → daemon-lite anak detached --serve; TCP menggabung record kontrol dalam satu chunk → fixture mem-parse stream per protokol; jpegSize walk-by-length gagal di JPEG minimal (segment length bohong) → byte-scan tervalidasi; window parent mencegat klik pojok piksel (0,0) → posisi klik (5,5).

## D144 - Emulator jadi add-on: setup satu-klik + parity CDP

Request user: tapflow otomatis install environment (JDK, SDK, AVD). Yuika harus punya hal serupa + emulator jadi add-on di panel MCP & Tools: card Emulator, klik → setup dibantu sampai emulator bisa dipakai, penggunaan seperti CDP browser (deteksi dari prompt, keluar card jalankan emulator).

Implementasi: (1) packages/core/src/emulator/setup.ts - job background setup ala tapflow TAPI dengan konfirmasi eksplisit (standar Yuika): deteksi java (PATH + Adoptium/sdkman glob) → install Temurin 17 (win: winget, mac: brew, linux: instruksi manual) bila tidak ada; download cmdline-tools resmi dl.google.com → ekstrak ~/.yuika/android-sdk/cmdline-tools/latest; sdkmanager install platform-tools + emulator + system image android-35 (license otomatis via feeder y); avdmanager create avd yuika-phone (pixel_8, fallback default hw); verify adb + AVD. Lokasi SDK FIXED ~/.yuika/android-sdk → adbPath()/emulatorPath() (adb.ts) menemukannya tanpa PATH/shell rc, ANDROID_HOME di-inject ke spawn env. Job state pollable + cancel + retry. (2) API routes: GET/POST /api/emulator/setup + /cancel. (3) Card Add-ons di McpPanel (Settings > MCP & Tools): status ready (adb + AVD) → tombol Open Emulator; not set up → konfirmasi (±2 GB, 5-15 menit) → progress step per baris + log tail + Cancel; failed → error + Try again. Prop onOpenEmulator diturunkan page → SettingsModal → McpPanel. (4) Paritas CDP: event contracts emulator.state (booting/streaming/stopped/failed) di-emit emulator_boot/shutdown → page.tsx bubble chat '{name} is driving an Android emulator' + tombol Open Emulator (pola screen.state di reuse, dedupe per persona) → ChatView onOpenEmulator → setEmuPip. (5) manager.boot resolve serial (untuk deviceId event); emulator_boot tanpa AVD → error mengarah user ke card setup; Watson PERSONA.md hint setup.

Test: emulator-setup.test.ts 8/8 (status env fake adb+emulator, job machine dengan deps stub: sukses semua step, java gagal → step fail, start ganda ditolak, cancel); emulator-manager.test update env fake-emulator (boot AVD tak dikenal). e2e D144 add-on card 1/1: Settings → MCP & Tools → card 'Android emulator' ready 1 AVD → Open Emulator → floating window → close (fake emulator fixture mjs + env YUI_EMULATOR_EMULATOR di playwright.config). Regresi: core 557, turbo typecheck, web build, smoke e2e.
## D144 fix - Auto-detect SDK Android Studio + JBR java (tanpa env var)

Laporan user: machine dengan Flutter + Android Studio tidak terdeteksi (java/adb 'tidak ada'). Penyebab: Android Studio tidak set ANDROID_HOME dan adb/java tidak di PATH; SDK aslinya di lokasi standar %LOCALAPPDATA%\Android\Sdk (win) / ~/Library/Android/sdk (mac) / ~/Android/Sdk (linux). flutter doctor konfirmasi: SDK 36.1 ada, AVD Medium_Phone ada, JBR java ada.

Fix: (1) adb.ts sdkCandidateRoots() — kandidat root SDK urut env ANDROID_HOME > ~/.yuika/android-sdk (managed) > lokasi standar Android Studio; adbPath()/emulatorPath() loop kandidat (binary harus benar ada); detectSdkRoot() = kandidat pertama dengan platform-tools; androidHomeEnv() pakai root terdeteksi. (2) setup.ts javaCandidates tambah JBR Android Studio (win %ProgramFiles%\Android\Android Studio\jbr\bin\java.exe, linux /opt/android-studio, mac /Applications/Android Studio.app). (3) status.sdkRoot = root terdeteksi (fallback ~/.yuika) — card 'ready' di mesin yang sudah punya SDK, tanpa setup 2 GB.

Test: emulator-setup.test.ts +1 (resolver ANDROID_HOME: platform-tools + binary dummy di tmp dir → adbPath/emulatorPath/detectSdkRoot/androidHomeEnv konsisten), assert sdkRoot machine-agnostic. Verifikasi mesin nyata: detectSdkRoot → C:\Users\swula\AppData\Local\Android\Sdk, emulator -list-avds → [Medium_Phone_API_36.1]. Regresi: core 557, turbo typecheck.
## D145 - Flutter build loop: attach_artifact + skill flutter-build

Pertanyaan user: develop project Flutter di web host? build APK konsep terbaik (external vs server)? hasil build jadi artefak? Jawaban arsitektur: dev loop build di lokal (QA emulator langsung), release build signed via CI (Codemagic sudah ter-wire: skill codemagic-builds + mcp-servers/codemagic), web host = serving bukan build farm. Gap yang ditemukan: hasil `flutter build apk` (build/app/outputs/) tidak pernah jadi kartu artefak karena isDocArtifact hanya docs/reports/md/txt dan hanya write_file yang di-track.

Implementasi: (1) tool `attach_artifact` (file-tools.ts) - menandai file hasil build/terminal sebagai artefak (stat read-only, tanpa approval, path backslash dinormalisasi, path safety workspace); return {path, bytes, note?} bentuk sama write_file. Dipasang di 9 toolset persona. (2) web page.tsx - event tracker kartu artefak kini juga attach_artifact; isDocArtifact: ext baru apk/aab/ipa/zip/tar/gz/7z/exe + prefix build/app/outputs/ + build/ios/ + build/web/. (3) ChatView: ikon FileZip untuk artefak arsip/apk. (4) skill packages/skills/flutter-build (bundled Hiro yui-coder): tabel lokasi build (dev lokal vs release CI vs web), loop dev (build debug → attach_artifact → emulator_install QA), prasyarat flutter doctor --android-licenses, larangan signing lokal tanpa instruksi eksplisit.

Test: attach-artifact.test.ts 5/5 (APK ok, backslash, missing, path escape, note); e2e artifact-card +1 (D145: write APK → attach_artifact → kartu + download app-debug.apk) 3/3 file; kategori skill fix engineering→software-development (kosakata skills-category). Regresi: core 562, turbo typecheck, web build, e2e smoke+emulator+artifact.
## D146 - CI GitHub Actions + live dev loop flutter run

Pertanyaan user: (1) build diarahkan ke GitHub (Actions) lalu hasilnya jadi artefak di workspace; (2) apakah flutter run bisa dilihat live di Emulator selama Hiro develop (seperti browser menampilkan localhost), bukan hanya APK hasil build.

Jawaban: (1) GitHub Actions = external CI yang pas: push workspace repo → workflow flutter build → download artifact balik ke workspace (gh run download) → attach_artifact → kartu. Artifact Actions expire 90 hari; permanen via Release tag. gh CLI belum terpasang di mesin user (winget install GitHub.cli + gh auth login). (2) SUDAH BISA sejak D143 tanpa kode baru: EmulatorPip men-mirror seluruh layar device (display-level scrcpy), jadi flutter run -d emulator-5554 di terminal PTY persisten Yuika → app ter-install debug + auto-launch → floating window menampilkan live, hot reload r/R dari terminal — parity penuh dengan preview localhost browser.

Implementasi (pengetahuan persona, tanpa perubahan runtime): (1) skill baru packages/skills/github-actions-build (bundled Hiro): prasyarat (git repo + gh auth, larangan commit secret), contoh workflow build.yml (subosito/flutter-action + upload-artifact), loop push → gh run watch → gh run download → attach_artifact, catatan expiry 90 hari + alternatif codemagic. (2) skill flutter-build +section "Live dev loop": boot emulator → flutter devices → flutter run -d emulator-5554 DI TERMINAL TAB (bukan one-shot) → floating window live → hot reload r/R → q stop; user bisa menonton + ambil alih input.

Test: skills-category/skill-bindings/skills-manager 16/16 (skill baru lolos kategori + resolusi). Tanpa perubahan TS — typecheck/e2e tidak terdampak.
## D147 - GitHub Actions jadi default release-build CI

Keputusan user: pakai GitHub saja untuk build CI — user Studio pasti sudah punya GitHub; Codemagic hanya fallback bila user sudah menyetel MCP-nya.

Perubahan (pengetahuan persona): skill flutter-build — release build default = GitHub Actions (push + watch + download artifact + attach_artifact), Codemagic hanya alternatif bila MCP codemagic terkonfigurasi; tabel lokasi build + description ikut diubah. Skill github-actions-build — dinyatakan eksplisit sebagai DEFAULT release path (tanpa layanan tambahan), codemagic alternatif kondisional.

Test: skills-category/skill-bindings/skills-manager 16/16. Tanpa perubahan runtime.
## D148 - GitHub CLI add-on card + sinkronisasi PAT MCP

Request user: install gh CLI sekaligus + card GitHub di panel MCP & Tools; card terpisah dari MCP server GitHub tapi TERSINKRON — bila user sudah menghubungkan server MCP GitHub (PAT ter-deklarasi), install gh langsung terpakai tanpa gh auth login manual.

Desain: dua layer dipisah (MCP server = tools persona via PAT, lifecycle mcp.json; gh CLI = dependency mesin untuk loop build Actions, lifecycle lokal) TAPI tersambung lewat token: card Add-ons "GitHub CLI" di McpPanel dengan copy yang menjelaskan pasangannya.

Implementasi: (1) core packages/core/src/mcp/gh.ts — ghStatus (deteksi PATH/override + kandidat absolut winget Program Files/brew, auth status exit-code seam, cache 30 dtk), installGh (winget GitHub.cli silent / brew / linux hint), findGithubMcpToken (base mcp.json ∪ overlay mcp.user.json, server github atau command server-github), ghLoginWithToken (gh auth login --with-token via stdin — token tidak pernah jadi argumen), syncGhFromMcp (idempoten: gh ada + token ada + belum login → login). (2) runtime: ghCheck/ghInstall/ghSyncFromMcp/ghMcpTokenPresent. (3) API mcp.ts: GET /api/github/cli (+mcpToken presence, token tidak keluar), POST /api/github/cli (install LALU auto-sync → response synced), POST /api/github/cli/auth (manual sync dari card). (4) McpPanel card Add-ons: checking → not installed (Install → konfirmasi winget/brew + penjelasan pasangan MCP) → installing → installed signed in (version) / not signed in + (mcpToken ? tombol "Sign in via MCP token" : hint gh auth login); toast install menyebut hasil sync. Poll 10 dtk (login dari terminal luar ikut terlihat).

Eksekusi nyata: gh 2.108.0 ter-install di mesin user via winget (log .tmp-gh-install.log) — card akan menampilkan installed via fallback path absolut tanpa restart dev server.

Test: gh-install.test.ts 9/9 (deteksi+version+auth ok/no, cache 30 dtk, gh tidak ada, kandidat OS, ghLoginWithToken stdin state-file, findGithubMcpToken overlay/tanpa-server, syncGhFromMcp synced/no-token/gh-not-installed); fixture fake-gh.mjs (--version, auth status via FAKE_GH_AUTH atau state file FAKE_GH_STATE, login --with-token stdin). e2e D144 test diperluas: card "GitHub CLI" + "gh version 2.0.0-test (fake) signed in" (env YUI_GH + FAKE_GH_AUTH di playwright.config). Regresi: core 571, turbo typecheck, web build, e2e emulator 2/2.
## D148-fix - card add-on machine-local di-gate hosted deployment

Dua laporan user dari web host: (1) toast "gh was not detected after the installer" setelah klik Install gh; (2) "setup failed: install JDK 17 manually" dari card emulator. Akar sama: card Add-ons (gh CLI install, setup SDK Android) adalah fitur MESIN-LOKAL — loop build Actions dan QA emulator jalan di mesin user (tempat repo + Studio lokal), bukan di web host; install JDK/SDK/gh di container tidak berguna dan ephemeral.

Fix: (1) core packages/core/src/hosted.ts — isHostedDeployment() = env YUI_HOSTED=1 ATAU /.dockerenv ada (container linux, docker dev/prod); di-export dari index. (2) API: GET /api/emulator/setup + GET /api/github/cli mengembalikan hosted; POST /api/github/cli meneruskan reason. (3) installGh linux: TIDAK spawn sh exit-1 lagi — return ok:false reason "manual-hosted" + langkah manual (loop build jalan di mesin user, bukan server); win/mac failure → reason not-detected. (4) McpPanel: emu card hosted & belum ada SDK → teks "Android setup runs on your machine, not here" TANPA tombol Set Up; gh card hosted & belum ter-install → teks "Actions build loop runs on your machine" TANPA tombol Install; reason manual-hosted → toast khusus + langkah manual multi-baris di card (whitespace-pre-line). (5) docker-compose.prod.yml api env + YUI_HOSTED=1 (eksplisit, self-documenting; heuristic dockerenv menutup container lain).

Studio lokal native (node di mesin user) tidak terpengaruh: tombol Set Up/Install tetap tampil seperti sediakala.

Test: hosted.test.ts 3/3 (env flag seam, non-hosted); gh-install.test tetap 9/9; typecheck web+turbo; e2e emulator+artifact+smoke 5/5.
## D149 - Android QA self-hosted ala tapflow (JDK tarball + KVM)

Laporan user: "tapflow itu self hosted, gunakan konsep yang sama" — tapflow self-hosted menjalankan emulator DI MESIN yang di-host (setup memasang JDK+SDK sendiri di sana; browser cuma layar). Yuika D148-fix salah arah dengan meng-gate card machine-local di hosted; yang benar adalah kapabilitas: self-hosted Yuika BOLEH memasang JDK+SDK+emulator di server itu, tanpa root.

Implementasi: (1) setup.ts installJava linux — download tarball Temurin 17 (Adoptium API, x64/aarch64) ke ~/.yuika/java, ekstrak tar, root-free (mengganti hint "sudo apt-get openjdk"); javaCandidates() membaca ~/.yuika/java/*/bin/java (managed, param home untuk test) → findJava + javaHomeEnv otomatis menemukannya. (2) adb.ts — kvmAvailable() (linux: /dev/kvm; override test YUI_EMULATOR_FAKE_KVM; non-linux true) + buildEmulatorArgs linux memakai -gpu swiftshader_indirect (software rendering, aman di container tanpa GPU host; KVM tetap untuk akselerasi CPU). (3) manager.ts boot(): guard fail-fast bila linux tanpa KVM — pesan mount /dev/kvm (docker devices) atau QA di Studio lokal. (4) EmuEnvStatus + kvm; card McpPanel hosted: kvm ada → tawarkan Set Up ("This server can host Android QA (KVM detected), about 2 GB"); tanpa KVM → pesan mount /dev/kvm, tanpa tombol. gh card tetap di-gate (loop build jalan di mesin repo).

Test: emulator-setup.test +3 (kvm override, args headless+gpu mode, status kvm); full core 577; turbo typecheck; web build; e2e emulator 2/2.
## D150 - gh CLI self-hosted (tarball root-free) — card un-gate

Lanjutan arah "tapflow self hosted, gunakan konsep yang sama": card gh CLI di web host masih menampilkan "Actions build loop runs on your machine". Padahal dengan workspace di server (/data/workspace), repo project user ada DI SERVER — loop CI Actions (gh run watch/download) di-terminal persona jalan server-side, dan login gh bisa via sync PAT server MCP (tanpa gh auth login interaktif). Jadi install gh di container itu justru berguna.

Implementasi: (1) mcp/gh.ts — installGhLinux: resolve tag rilis terbaru via GitHub API → download tarball resmi gh_<tag>_linux_<arch>.tar.gz → ekstrak ke ~/.yuika/gh/<dir> (root-free, ±20 MB, konsep sama JDK Temurin D149); deps injectable {latestTag, fetchTarball} untuk test tanpa network; ekstrak pakai nama relatif + cwd (GNU tar windows membaca "C:" sebagai remote host). (2) ghCandidates: scan managed ~/.yuika/gh/<versi>/bin (gh.exe + gh di win; gh di unix) + ghHome() override env YUI_GH_HOME (namespace node:os beku, monkeypatch tidak bisa). (3) isNodeScript: juga deteksi shebang "#!" (fixture test di-copy tanpa ekstensi tetap di-spawn via node). (4) installGh linux memanggil installGhLinux (reason manual-hosting dihapus); card McpPanel: gate hosted + branch manual-hosted dibuang — state sama di mana pun (Install → confirm winget/brew/tarball → installing → installed); fallback belum-login tanpa token MCP kini menyarankan connect GitHub MCP server (PAT) ATAU gh auth login terminal. (5) docker-compose.prod.yml referensi: api env HOME=/data (~/.yuika ikut volume, selamat lintas redeploy) + devices /dev/kvm commented (uncomment di host KVM); EMULATOR.md section self-hosted.

Test: gh-install.test 11/11 — +2 D150: tarball fixture asli (tar -czf, layout rilis resmi gh_2.0.0_linux_amd64/bin/gh) → installGhLinux deps injected → ekstrak + ghStatus deteksi managed + kandidat; fetch gagal → throw. Regresi: core 579, turbo typecheck, web build, e2e emulator 2/2.
## D151 - remote Android container: redroid (pola CDP chromium) — QA Android di server tanpa KVM

VPS user (Tencent, 0 flag vmx/svm, tanpa /dev/kvm) tidak bisa menjalankan emulator QEMU — batasan fisik. User mengusulkan redroid (remote-android): Android ASLI jalan sebagai container docker sendiri (share kernel host, hanya butuh module binder — terbukti ter-load di VPS user via linux-modules-extra + modprobe). Persis pola chromium CDP yang sudah dipakai user: service sibling di compose, api terhubung via network.

Implementasi: (1) adb.ts — remoteAndroid() (env YUI_EMULATOR_REMOTE host[:port], default 5555), adbConnect (idempoten), ensureRemoteDevice() (list → connect → list, toleran container masih boot), shutdown: serial = target remote → adb disconnect (container tetap jalan, dikelola compose; device fisik tetap menolak). (2) manager.ts — poll devices() memanggil ensureRemoteDevice sebelum listing → device redroid otomatis muncul + usable (mirror scrcpy/input/QA tak berubah, semua lewat adb). (3) setup.ts — EmuEnvStatus + remote/remoteOnline; ready = adb && (remote ATAU avd); mode remote job = 2 langkah: platform-tools (±12 MB, root-free, tanpa JDK/SDK/KVM) + verify; installPlatformTools download zip resmi dl.google.com → ekstrak unzip/tar/…/unzipMini (ekstraktor ZIP pure-Node STORE+DEFLATE, guard traversal — fallback container slim tanpa unzip); deps injectable {fetchZip} ala D150. (4) McpPanel card — branch remote: tanpa adb → Set Up (copy ringan), adb + online → connected, adb + offline → cek service redroid; confirm copy mode-aware; tanpa em dash. (5) index.ts export remoteAndroid/adbConnect/ensureRemoteDevice/platformToolsUrl/unzipMini. (6) compose referensi: env YUI_EMULATOR_REMOTE + service redroid (commented default); EMULATOR.md section redroid (prasyarat binder + snippet).

Test: emulator-remote.test 7/7 (parse env, ensureRemoteDevice via fake-adb state file FAKE_ADB_STATE lintas spawn, shutdown disconnect, EmuEnvStatus remote, job remote deps stub, unzipMini: zip builder STORE+DEFLATE cross-platform karena GNU tar dev-windows tidak bisa buat zip). fake-adb.mjs: subcommand connect/disconnect + FAKE_ADB_REMOTE/FAKE_ADB_STATE. e2e: config env remote → device redroid:5555 tampil di picker (assert baru) + card "ready (remote container redroid:5555, online)"; klik Use di-scope .first() (dua device sekarang). Regresi: core 586 (rerun flaky subscribe-codec lama), typecheck, web build, e2e emulator 2/2.
## D151-b - parity docker-compose.traefik.yml (file deployment user) + fix devices null

Deployment user ternyata pakai docker-compose.traefik.yml (Dokploy + Traefik labels), bukan prod.yml — samakan D149/D150/D151: api env HOME=/data + YUI_EMULATOR_REMOTE (commented) + catatan devices /dev/kvm; service redroid + volume redroid-data (commented, butuh binder host). Bug ketemu saat validasi `docker compose config`: kunci `devices:` dengan isi comment-only = null → "must be a array" — kena juga di prod.yml (belum pernah divalidasi dengan env wajib). Fix: hapus kunci devices, sisakan komentar; kedua file kini lolos `docker compose config --quiet` (env wajib di-set dummy).
## D151-d - redroid aktif di SEMUA compose (keputusan user: jangan pilih-pilih)

User menolak default-commented ("masih anda comment tolol, terapkan di semua compose") — redroid kini service AKTIF di semua compose self-hosted: docker-compose.traefik.yml, docker-compose.prod.yml, deploy/docker-compose.ghcr.yml, deploy/docker-compose.with-portal.yml (env YUI_EMULATOR_REMOTE + HOME /data + volume redroid-data). docker-compose.yml (dev): sama tapi service di-profile `android` (mesin dev win/mac tidak punya binder linux — COMPOSE_PROFILES=android untuk mengaktifkan); docker-compose.smoke.yml = file override, mewarisi base. Konsekuensi jujur: host TANPA binder → container redroid restart-loop (tidak mem-block api, tidak ada depends_on) — catat di komentar compose + EMULATOR.md; hentikan/hapus bila server tidak dipakai untuk QA Android. Semua file lolos `docker compose config --quiet`.
## D152 - fix setup self-hosted: ekstraksi zip + gh TLS (bug report user VPS)

Dua bug nyata dari deployment user (Dokploy + traefik compose + redroid):

1) "setup failed: platform-tools archive layout unexpected (no platform-tools/ folder)" — run() di setup.ts MEM-RESOLVE command exit != 0 yang punya output (hack untuk langkah sdkmanager `--list`). Di container slim: `unzip` tidak ada (ENOENT → reject, ok), tapi `tar` GNU GAGAL membaca zip DENGAN output stderr ("This does not look like a tar archive") → resolve-as-success → unzipMini tidak pernah dipanggil → staging kosong → layout error. Fix: keberhasilan ekstraksi diverifikasi dari ISI staging (existsSync folder inner) setelah tiap metode; unzipMini jadi fallback terakhir di kedua jalur (win + unix). Diterapkan ke installPlatformTools DAN installCmdlineTools (pola sama). unzipMini sendiri tervalidasi terhadap zip platform-tools ASLI Google (12 entri, adb ELF 11 MB utuh).

2) "error validating token: Get https://api.github.com/: tls ... x509: certificate signed by unknown authority" (gh auth login --with-token di card gh) — gh = binary Go memakai CA store SISTEM; image node:24-bookworm-slim tidak memasang ca-certificates (Node bundling CA Mozilla sendiri → download platform-tools/gh tarball jalan normal, hanya binary Go yang gagal). Fix: Dockerfile target api menambah `ca-certificates` eksplisit di apt install (butuh rebuild image).

3) Fix kecil: emulator-remote.test.ts crc32 — CRC_TABLE[...] possibly undefined (noUncheckedIndexedAccess) → ?? 0.

Regresi: vitest core 586 passed | 19 skipped; typecheck turbo FRESH (--force) hijau; web build hijau.
## D153 - fix D152 lanjutan: adb 0644 pasca-unzipMini (exec bit hilang)

Bug report user berikutnya: "setup failed: adb not detected after install; run setup again". D152 memperbaiki ekstraksi (staging terisi), tapi unzipMini menulis file dengan mode default 0644 — bit executable hilang → spawn adb EACCES → probeAdb gagal. Zip asli Google menyimpan mode unix di central directory external attributes (terverifikasi: adb 0o755, NOTICE.txt 0o644, mke2fs.conf 0o644). Fix:

1) unzipMini: baca external attributes (offset p+38) → chmod unix mode (mode 0 = zip dibuat windows → default). Terapkan setelah writeFileSync.
2) installPlatformTools: chmodTree(dest, 0o755) belt-and-braces (zip tanpa unix attrs / rename lintas device).
3) installCmdlineTools: chmodTree sama (sdkmanager/avdmanager butuh +x).
4) Test: makeZip kini menulis external attrs (mode per entry); test baru restore-permission (skipIf win32 — chmodSync di windows cuma read-only flag, CI ubuntu yang menjalankan); fix header central makeZip yang kehilangan field internal-attrs (44 byte, ext nyasar ke offset 42).

Regresi: vitest core 586 passed | 20 skipped (1 skip baru = test mode linux-only); typecheck fresh; web build hijau.
## D154 - Flutter build chain server-side (flutter run di redroid) + redroid Android 16

User: "saya mau flutter run server side untuk emulator android" (koreksi dari web). Rantai build server-side = pola installer root-free D149/D150/D151:

1) packages/core/src/flutter/sdk.ts: flutterHome (YUI_FLUTTER_HOME utk test), flutterCandidates (managed ~/.yuika/flutter/bin + PATH), flutterStatus (cache 30 dtk, --version), parseFlutterManifest (releases_linux.json → stable via current_release.hash), installFlutterLinux (manifest → tar.xz → tar -xJf cwd-relative → ~/.yuika/flutter → chmod 0755 bin — pelajaran D153), job setup 4 langkah [flutter, java (reuse D149 installJava, skip bila ada), android (cmdline-tools + sdkmanager platform-tools+build-tools/platforms 35+36 — API 36 match redroid Android 16), verify (--version + flutter config --android-sdk)]. Deps ter-inject penuh utk test.

2) setup.ts: installJava/installCmdlineTools/runSdkmanager kini di-export (reuse lintas modul).

3) API: routes/flutter.ts GET/POST /api/flutter/sdk (status+job; POST start job, 409 bila running); runtime.ts wiring flutterCheck/flutterSetupStart/flutterJob; app.ts register.

4) McpPanel: card "Flutter SDK" (checking/installed+version/job steps+log/error+Try again/hosted Set Up konfirmasi ~700MB+JDK+1GB/local hint flutter.dev), poll 15 dtk + 3 dtk saat job.

5) Skill flutter-build: section server-side (card check → build apk --debug → emulator_install ke redroid → QA screenshot/uiautomator; flutter run interaktif = desktop lokal; release tetap Actions).

6) Dockerfile api: + xz-utils unzip zip (prasyarat resmi Flutter linux tar.xz).

7) redroid di SEMUA compose + EMULATOR.md: 14.0.0-latest → 16.0.0-latest (Android 16, snapshot 250627 — verifikasi tag Docker Hub; API 36 match SDK build chain).

Test: flutter-sdk.test.ts 6/6 (manifest parse, candidates, install layout+cleanup, job ok+guard already, job fail). Regresi: core 592 passed | 20 skipped; typecheck fresh; web build hijau.
## D155 - scrcpy server-side jalan beneran (3 bug tersembunyi + inkompat Android 16) + fix tar flutter

Trigger: log VPS user "scrcpy server exited immediately (1) / meta header timeout; falling back to JPEG polling" setelah redroid 16. Investigasi ground-truth vs AVD lokal API 36.1 (Android 16):

1) scrcpy TIDAK PERNAH jalan sejak D143 — JPEG polling menutupi (di Android 14 user lihat "aman"). Tiga bug port:
   a. `scid=` tidak dikirim ke server → server bind socket "scrcpy" polos (default scid=-1), forward kita ke scrcpy_<hex> tidak pernah nyambung (tapflow mengirim scid; port kita menjatuhkannya).
   b. urutan connect TERBALIK: kita connect video → tunggu meta → connect control; padahal DesktopConnection.open() v3.3 blocking sampai SEMUA socket (video+control) ter-accept, meta baru dikirim SETELAH control connect → deadlock. Fix: connect keduanya dulu, baru baca meta.
   c. `OMX.google.h264.encoder` sudah dihapus di Android modern → server exit(1) di redroid 16. Fix: c2.android.avc.encoder (Codec2 software, ada di semua Android 12+).

2) scrcpy-server.jar v3.3 INKOMPATIBEL Android 16: binder IDisplayWindowListener dapat method baru onDisplayAnimationsDisabledChanged; stub v3.3 tidak implementasi → ART SIGABRT (JNI FatalError) saat DisplaySizeMonitor kena callback. Fix: upgrade jar ke v3.3.4 + SCRCPY_SERVER_VERSION 3.3.4. Terverifikasi AVD Android 16: meta h264 1080x2400, keyevent APP_SWITCH frames 12→36, touch tap +26 frame, control socket writable 12 detik, proc hidup.

3) Hardening: retry loop connect+meta (cold start > 1.5 dtk, adb terima TCP lalu tutup diam-diam), deteksi early-close socket video, capture stderr adb-shell (ekor 300 char disertakan di error), cleanup total saat start gagal (proc+socket+forward — matikan spam retry "falling back to JPEG").

4) Fix flutter (laporan VPS: "tar failed: Cannot open flutter-sdk.tar.xz"): tarball ditulis di tmp/ tapi tar jalan cwd=staging → file tidak ketemu. Fix: tarball ditulis DI DALAM staging; download kini STREAMING ke disk (700 MB di RAM bisa OOM container). fetchTarball signature (url, destFile). Regression test: extract menolak bila tarball tidak ada di dalam cwd.

Test: emulator-scrcpy 5/5 (fake adb kompatibel urutan baru), flutter-sdk 6/6. Regresi: core 592 passed | 20 skipped; typecheck fresh; web build hijau.
## D156 - root-cause flutter VPS (git dubious ownership) + redroid 16→15

Laporan VPS dua masalah, keduanya ketemu akarnya:

1) Flutter "installed but not detected": tarball flutter berisi .git dengan uid pemilik arsip; `tar -xJf` as root MEMPERTAHANKAN uid itu → file /data/.yuika/flutter bukan milik uid api → git menolak "dubious ownership" → `flutter --version` fatal. Fix: (a) `tar --no-same-owner` (semua file jadi milik uid extractor — akar masalah); (b) belt-and-braces `git config --global --add safe.directory` pasca-install (best-effort, persist di /data/.gitconfig); (c) "Set Up" ulang sekarang deteksi sudah-terpasang dulu via bin managed + --version exit 0 (khusus managed, bukan PATH — Flutter lokal developer tidak boleh membuat server skip) → tidak download 700 MB lagi; (d) pesan error verify kini menyertakan diagnostik asli (D156: output --version sebelumnya tertelan).

2) Redroid Android 16 di VPS user: window streaming hitam (redroid 14 sebelumnya menampilkan home). Android 16 image hanya punya satu snapshot (250627, sama deng yang dipakai). Keputusan user: turun ke Android 15 → `redroid/redroid:15.0.0-250627` (pin snapshot, bukan latest) di semua compose + EMULATOR.md. Catatan: ganti major version = WAJIB wipe volume redroid-data (data Android lama bikin boot/migrasi hang).

Catatan tarball ownership juga relevan untuk ekstraksi JDK/gh sebelumnya (zip tidak preserve uid — aman; tar JDK Temurin? D149 pakai unzip → aman).

Test: flutter-sdk 8/8 (skip-download + verify-diag baru). Regresi: core 594 passed | 20 skipped; typecheck fresh; web build hijau.
## D157 - redroid default OFF (profile compose) — host VPS tanpa cgroup v2 memory

Laporan VPS: setelah ganti redroid 15, host DOWN. Log device:
- "process 'zygote' exited 4 times before boot completed"
- "process 'surfaceflinger' exited 4 times before boot completed"
- "Activation of cgroup controller +memory failed ... No such file or directory"
- "failed to set task profiles" (akibat cgroup)
- "Could not find 'aidl/activity'" (system_server mati karena zygote mati)

Kesimpulan: host kernel tidak mengekspos cgroup v2 memory controller (VPS
terkontainerisasi konfigurasi cgroup tidak lengkap) — Android modern tidak bisa
boot tanpa itu, zygote crash-loop + restart policy membebani CPU sampai host
tidak responsif. Kemungkinan besar ini JUGA akar layar hitam Android 16 kemarin
(zygote/surfaceflinger mati = tak ada yang digambar).

Keputusan user: matikan redroid default. Semua compose: service redroid kini
gated `profiles: [redroid]` (dev compose juga mempertahankan profile `android`
yang sudah ada), env `YUI_EMULATOR_REMOTE` dikomentari. Aktifkan kembali di
host yang benar: `docker compose --profile redroid up -d` + buka komentar env
+ prasyarat: binder_linux DAN `grep memory /sys/fs/cgroup/cgroup.controllers`.
EMULATOR.md diupdate (opt-in + prasyarat cgroup).

Catatan deploy: container redroid LAMA tidak otomatis hilang saat redeploy
(orphan tanpa --remove-orphans) — user diminta `docker rm -f` manual + volume
redroid-data boleh dihapus untuk reclaim space. Efek samping: tab Android di
deployment user kembali ke mode "no devices" (normal; QA Android pindah ke
GitHub Actions/mobile lokal sampai host yang layak tersedia).

YAML 5 compose tervalidasi. Tanpa perubahan kode TypeScript (compose + docs saja).
## D158 - redroid cgroupns fix (cgroup: host + caps) + env opt-in via Dokploy

Diagnosis lanjutan host VPS user (semua read-only): cgroup2fs (v2 unified),
virt kvm (VM asli), memory controller ADA di root host, CONFIG_MEMCG=y — host
sehat. Akar masalah ada DI DALAM container: docker default cgroup namespace
PRIVATE sejak v20.10 (host v2) → /sys/fs/cgroup di dalam container = cgroup
container sendiri sebagai "root"; controller memory hanya muncul kalau parent
(runc/docker) meng-enable-nya di subtree_control — tanpa limit di compose,
runc tidak enable memory → init Android 15/16 gagal aktivasi "+memory"
(ENOENT) → zygote/surfaceflinger crash-loop → beban host sampai down.
(Android 14 kemarin toleran init tanpa memory controller — makanya sempat
boot; layar hitam Android 16 = zygote/surfaceflinger mati, pola sama.)

Fix (redroid service, semua compose):
- `cgroup: host` — container melihat root cgroup HOST yang asli (memory
  tersedia, sudah dibuktikan output host user).
- `cpus: 2` + `mem_limit: 4g` — guard: crash-loop Android apapun terkurung,
  host tidak bisa dimakan lagi.
- env `YUI_EMULATOR_REMOTE` kini parameterized `${YUI_EMULATOR_REMOTE:-}`:
  aktifasi tanpa edit file — cukup set di environment deployment Dokploy
  `COMPOSE_PROFILES=redroid` + `YUI_EMULATOR_REMOTE=redroid:5555` (empty =
  off, remoteAndroid() trim → null). EMULATOR.md diupdate.

Android 16: kemungkinan besar juga bisa dengan fix ini (akar masalah sama);
keputusan tetap 15.0.0-250627 dulu untuk konfirmasi mekanisme, 16.0.0-250627
tinggal satu baris image setelahnya.

YAML 5 compose tervalidasi (js-yaml). Tanpa perubahan kode TypeScript.
## D159 - redroid naik Android 16 + rasio 20:9

Konfirmasi user: D158 bekerja — redroid 15 boot mulus dengan cgroup: host
(diagnosis cgroupns benar). Kedua perubahan:

- Image 15.0.0-250627 → 16.0.0-250627 (tetap pinned, bukan latest; Android 16
  = API 36 — flutter job D154 sudah install platforms/build-tools 36, dan
  scrcpy 3.3.4 (D155) memang diuji di AVD API 36.1). Ganti MAJOR = wajib
  wipe volume redroid-data (aturan D156).
- Resolusi 720x1280 (9:16, terlihat cebol) → 720x1600 (20:9, rasio ponsel
  modern; scrcpy baca ukuran device dinamis, window web tetap scale).

YAML 5 compose tervalidasi. Tanpa perubahan kode TypeScript.
## D160 - rollback redroid ke 15.0.0-250627 (16 broken), keep 20:9

Percobaan Android 16 di VPS user: surfaceflinger crash-loop — "Could not
find 'aidl/SurfaceFlingerAIDL'" berulang, SF tidak pernah ambil alih
framebuffer (window streaming hanya menampilkan console text kernel:
"press any key to wake"). Berbeda dari insiden cgroup (D157): zygote kini
sehat (fix cgroup: host terbukti lewat boot mulus 15) — yang mati khusus
surfaceflinger. 16.0.0 hanya punya satu build (250627), tanpa varian
alternatif → rollback ke 15.0.0-250627 (terbukti). Rasio 720x1600 (20:9,
D159) DIPERTAHANKAN — resolusi tidak terkait versi image.

Downgrade major juga wajib wipe volume redroid-data (aturan D156, dua arah).
YAML 5 compose tervalidasi. Tanpa perubahan kode TypeScript.
## D161 - instrumentasi input emulator (tap mati senyap) + verifikasi live penuh

Laporan user VPS: window Android tampil tapi tap tidak berefek. Audit
rantai web→WS→route→manager→scrcpy: format INJECT_TOUCH_EVENT 32 byte
identik dengan referensi tapflow (proven); jalur kode sehat.

Masalah observability: SEMUA jalur kegagalan input senyap —
- manager.tap() menelan error adb (catch kosong)
- keyEvent/inputType button .catch(() => {})
- control socket scrcpy mati mid-stream tanpa event log
→ tidak ada cara mendiagnosis remote.

Fix D161 (packages/core/src/emulator/manager.ts + scrcpy.ts):
- touchstart jatuh ke fallback adb → log.info path+codec+control
- tap/key/button/type gagal → log.warn dengan error asli
- scrcpy: socket control/video 'close' → log.warn (kecuali stop disengaja)

Verifikasi live lokal AVD API 36.1 (rantai PENUH via EmulatorManager,
bukan session langsung): subscribe h264 1080x2400 → tap → screencap
BERUBAH + 13 frame; swipe up → screencap BERUBAH + 33 frame total —
input injection + broadcast + fallback semua sehat lokal. Jadi kegagalan
di VPS pasti salah satu dari: (a) scrcpy gagal start → JPEG fallback +
adb input tap gagal, (b) control socket mati mid-stream, (c) redroid
menolak injeksi — log baru akan membedakan ketiganya.

Catatan: ditemukan juga flake — subscribe SEGERA setelah boot bisa kena
scrcpy start gagal → JPEG fallback permanen sampai stream-end (run 1 dari
3 live test). Log "scrcpy failed; falling back" akan menunjukkan bila ini
yang terjadi di VPS.

Regresi: core 594 passed | 20 skipped; typecheck fresh; emulator tests 29.
## D162 - QA fixes dari laporan Hiro (ui_tree redroid, PATH flutter) + preview binary di Files

Laporan QA Hiro (Bagian A) membuktikan input injection HIDUP di VPS
(tap membangunkan layar, home, swipe buka keyguard — pixel diff).
Dua bug nyata + satu permintaan fitur:

1. emulator_ui_tree mati di redroid: uiautomator dump exit 0 TANPA file
   saat layar mati ("could not get idle state") → cat gagal.
   Fix adb.ts uiDump: deteksi output "dumped to", gagal → KEYCODE_WAKEUP
   + retry 1x, error akhir menyertakan output dump asli.
2. flutter: not found di terminal project VPS — SDK ter-manage ada di
   /data/.yuika/flutter tapi tidak pernah di PATH sesi shell.
   Fix: toolchainEnv() (flutter/sdk.ts) → flutter bin + JAVA_HOME +
   ANDROID_HOME dari ~/.yuika/*, dipasang di spawn shell terminal
   local (terminal/manager.ts). Skill flutter-build: flutter via tool
   `terminal` (bukan run_command: enum tak punya flutter + sandbox
   network-deny membunuh pub/gradle first build).
3. Files tab preview binary: gambar (png/jpg/gif/webp/bmp/avif/ico),
   SVG, HTML (iframe sandbox allow-scripts, toggle rendered/source),
   PDF (iframe built-in viewer). Byte mentah via endpoint artifact
   lalu Blob + MIME asli (octet-stream tidak merender di iframe PDF).
   Object URL di-replace/unmount; poll 5 dtk skip binary (tidak   re-fetch blob besar); tombol open-in-new-tab + download.

Test hardening (flake timing di run full 111 worker): manager JPEG
900ms→3s; setup job vi.waitFor timeout 5s. Terverifikasi 3x full run
hijau (bukan regresi — stash run pun pernah flake sebelum perubahan).

Regresi: core 108 files 594 tests passed | 20 skipped; typecheck 6/6;
web build rm -rf .next hijau.
## D163 - bubble "Open Emulator" dari tool pengemudi + auto-connect window

Laporan user setelah QA Hiro sukses: "belum ada card agar saya bisa melihat
emulatornya dijalankan dan saya pencet-pencet" — konsep yang diminta sama
dengan "coba buka di browser" (screen.state → bubble → live view).

Akar: event emulator.state (pemicu bubble D144) hanya dipancarkan tool
emulator_boot/shutdown. QA persona via tap/screenshot/install/launch tidak
pernah memancarkan → bubble tidak pernah muncul.

Fix (packages/core/src/tools/emulator-tools.ts):
- emitLive(ctx, deviceId): pancarkan emulator.state "streaming" dari SEMUA
  tool pengemudi device: tap, swipe, type_text, press_key, screenshot,
  ui_tree, install_app, launch_app (setelah validasi device).
- Bubble chat di-update di tempat (pola screen.state), tidak menumpuk.

Fix web (apps/web/src/components/EmulatorPip.tsx):
- auto-connect: window dibuka + hanya SATU device state "device" →
  langsung masuk stream (sekali per window; user back ke picker tidak
  di-auto ulang).

Tes: emulator-manager baru "D163: tool pengemudi memancarkan emulator.state
streaming" (emit collector di ctx). Regresi: core 108 files hijau;
typecheck 6/6; web build hijau.

Catatan jawaban user (build mode): build mode = perintah shell Hiro, bukan
hardcode. Default skill = debug (dev loop); "build release" eksplisit →
flutter build apk --release (scaffold default sign debug keystore, tetap
installable); skill prefer GitHub Actions utk release + keystore user.
APK 150MB = fat APK semua ABI (--split-per-abi / target-platform arm64
bisa ~50MB).
## D164 - gh (managed) masuk PATH sesi terminal

Persiapan loop build via GitHub Actions (Bagian C QA): skill
github-actions-build memakai `gh` di tool terminal, tapi toolchainEnv (D162)
hanya memuat flutter/JDK/Android — gh hasil Install card (managed D150,
~/.yuika/gh/<versi>/bin) harus dipanggil dengan path absolut.

Fix (packages/core/src/flutter/sdk.ts): toolchainEnv() kini juga menambah
dir bin gh managed ke PATH (paritas ghCandidates: gh.exe + gh di win32).
Setelah Install card, `gh` langsung jalan di sesi terminal project.

Tes: flutter-sdk "toolchainEnv: gh managed ikut masuk PATH" (ada/tidak ada
biner; tahan terhadap SDK lain di mesin). Regresi: core 108 files hijau;
typecheck 6/6; web build rm -rf .next hijau.
## D165 - akar bug stretch + input mati di JPEG fallback: screencap = PNG

Laporan user: window emulator tampil, tap mati total + layar ter-stretch
horizontal (teks melebar, ikon nav oval).

AKAR (satu bug, dua gejala): `adb exec-out screencap -p` menghasilkan PNG,
parser dims lama jpegSize() cek magic JPEG (FF D8) → null → pesan "ready"
(dims 720x1600) TIDAK PERNAH terkirim di mode JPEG fallback. Client dims
null → (1) canvas CSS fallback 300x380 memaksa konten 720x1600 = STRETCH;
(2) pointOf() null untuk semua pointer = INPUT MATI. Mode JPEG inilah yang
dipakai VPS user (subscribe dingin → scrcpy gagal → JPEG permanen, D161).
Tes tidak menangkapnya: fixture fake-adb mengeluarkan JPEG asli (SOF
terbaca) — fidelity fixture berbohong vs adb nyata.

Fix core (packages/core/src/emulator/manager.ts):
- pngSize() (IHDR, O(1)) + imageSize() = PNG dulu lalu JPEG SOF.
- startJpeg: dims di-sync dari SETIAP frame (rotasi/resolusi berganti →
  ready re-broadcast) + warm re-subscribe (dims sudah ada) → ready langsung.
- emulator-tools screenshot: simpan .png + note "PNG" (dulu bytes PNG
  dengan ekstensi .jpg — misleading sejak awal).

Fix web (EmulatorPip + emulatorDecoder):
- decoder onSize(w,h): dims dari FRAME ASLI (h264 displayWidth / bitmap)
  → frameDims state = sumber rasio utama (ready jadi fallback).
- canvas: aspect-ratio CSS persis dari frame (height auto) → tidak pernah
  stretch; window: lebar → tinggi layar = lebar/rasio; header+toolbar tetap.
- pointOf: dims frame dulu → dims ready → dims intrinsik kanvas = input
  tetap akurat walau ready terlambat/hilang.
- resize handle pojok kanan-bawah: drag ubah lebar, tinggi ikut rasio
  (terkunci otomatis), clamp 220-560px + tinggi max 92% viewport.

Fix fixture: fake-adb screencap kini PNG 8x14 valid (IHDR terbaca,
createImageBitmap jalan) — jalur produksi PNG tertutup tes.

Verifikasi: e2e browser 2 ukuran (350/612 dan 410/717.5 — keduanya rasio
8:14 persis) + tap + Home + drag resize; core 108 files hijau; typecheck
6/6; web build hijau. Screenshot: e2e/.tmp/emu-pip-size{1,2}.png.

## D166 - polling JPEG anti-overlap + backoff layar diam

Laporan VPS user (ps): DUA `screencap -p` jalan bersamaan, adbd 13% +
surfaceflinger 8% - CPU tinggi. AKAR: startJpeg pakai setInterval +
capture async tanpa busy-guard - capture >250ms (device lambat) membuat
tick menumpuk = capture paralel + adbd/surfaceflinger ikut panas. Jalan
terus selama window emulator masih subscribe (tab background pun).

Fix (packages/core/src/emulator/manager.ts):
- loop kini recursive setTimeout - poll berikutnya dijadwalkan SETELAH
  capture selesai (overlap mustahil).
- periode adaptif: max(base FPS, durasi capture + 80ms, base x backoff).
- idle backoff: frame identik (layar diam) - periode x1.5, cap 5x
  (layar diam di-poll ~1x/detik); frame berubah - reset ke base.
- stopStream: clearTimeout + jpegBackoff reset saat start ulang.

Test baru: hitung panggilan `exec-out screencap` di log fake-adb
selama 2.5s subscribe - loop hidup (>=2) + backoff menahan laju (<=12;
setInterval lama ~50). Regresi: core 108 files; typecheck 6/6; web
build; e2e emulator 2 specs (stream, resize, input tetap hijau).

## D167 - scrcpy retry sekali sebelum JPEG fallback

VPS user jatuh ke mode JPEG permanen karena startScrcpy gagal SEKALI
saat subscribe dingin (push / server exit / port forward transien) -
sebelumnya: gagal 1x = JPEG polling untuk seluruh sesi (video 4 fps,
input adb). Dengan D165+D166 JPEG sudah layak, tapi h264 (60 fps + input
native scrcpy control) tetap jauh lebih baik.

Fix (packages/core/src/emulator/manager.ts startStream):
- loop 2 attempt: gagal attempt-1 - jeda 1.2s - retry; gagal lagi - baru
  startJpeg. Log berbeda: "retrying once" vs "failed twice".
- restartStream (scrcpy mati mid-stream) lewat jalur yang sama -
  pemulihan h264 otomatis, tanpa retry-loop tambahan.
- scrcpy.ts tidak diubah (punya retry-bind internal 12s sendiri, D155).

Test: patch startScrcpy/startJpeg di instance manager - (1) gagal
transien sekali - codec h264, retry terjadi, JPEG tidak dipakai;
(2) gagal dua kali - fallback jpeg, tepat 2 attempt (tanpa loop gantung).
Regresi: core 108 files; typecheck 6/6; e2e emulator 2 specs; web build.

## D168 - toolchain Go + Rust: kartu setup ala Flutter SDK

Permintaan user: konsep yang sama seperti Flutter setup card untuk Go dan
Rust - project berbasis Go/Rust bisa dikerjakan persona server-side
(CLI, service, backend; Rust + wasm bisa diverifikasi di tab browser).

Core baru (pola D154 flutter/sdk.ts + D150 gh):
- packages/core/src/golang/sdk.ts - arsip resmi go.dev (~70 MB) ke
  ~/.yuika/go/<versi>; kandidat managed (urut versi numerik desc) lalu PATH;
  job 2 langkah (go, verify); parseGoReleases murni (?mode=json, kind
  archive, bukan source).
- packages/core/src/rust/sdk.ts - rustup-init resmi dengan RUSTUP_HOME/
  CARGO_HOME di ~/.yuika/rust (~400 MB, profile minimal, --no-modify-path);
  PENTING: biner cargo = proxy rustup - SEMUA pemanggilan menyuntik env
  managed; job 2 langkah (rustup, verify).
- toolchainEnv (flutter/sdk.ts): Go bin semua versi managed masuk PATH
  + Rust <cargo>/bin + RUSTUP_HOME/CARGO_HOME (best-effort, tidak menimpa
  env user) - `go`/`cargo` jalan natural di sesi terminal (pola D164).

API: GET/POST /api/golang/sdk + /api/rust/sdk (pola flutter.ts: status +
job poll, POST konfirmasi UI, 409 saat job berjalan). Runtime: goCheck/
goSetupStart/goJob + rustCheck/rustSetupStart/rustJob.

Web: McpPanel dua kartu baru (Go toolchain + Rust toolchain) - state
checking/job-steps/installed/error/confirm/local; poll 15s + 3s saat job.

Test: golang-sdk.test.ts (9) + rust-sdk.test.ts (8) - parse murni, kandidat,
install deps-stub (staging bersih, layout guard, error diag), job ok/fail,
toolchainEnv parity per-tool (YUI_GO_HOME/YUI_RUST_HOME override).
Regresi: core 110 files (1 flake input-key = stale-cache, isolasi + 3x
rerun + full rerun hijau - preseden D163); typecheck 6/6; web build; e2e
emulator 2 specs.

## D169 - emulator h264: encoder redroid + stderr server + race subscriber

Laporan VPS user: emulator selalu JPEG fallback (hanya tap, video 4 fps).
Diagnosis via SSH langsung ke VPS (43.156.229.60):

Akar #1 - video_encoder=c2.android.avc.encoder HARDCODED tidak ada di image
redroid 15.0.0-250627 (satu-satunya h264 = OMX.google.h264.encoder, hybrid);
server exit 'Video encoder not found' tiap kali -> D167 retry 2x -> JPEG
selamanya. Komen lama 'c2 ada di SEMUA Android 12+' salah untuk image ini.
FIX: buang video_encoder (scrcpy auto-select encoder yang tersedia).

Akar #2 - video_codec_options=profile:int=1,i-frame-interval:int=1 bikin
OMX CodecException di configure() (i-frame-interval resminya key Float).
FIX: buang codec options; IDR on-demand tetap ada via RESET_VIDEO.

Akar #3 - spawn server membuang stderr ('ignore') - scrcpy menulis ERROR
ke stderr sehingga 'encoder not found' tak pernah terlihat di log API
(diagnosis buta selama ini). FIX: pipe + ring buffer stdout+stderr digabung.

Akar #4 - subscribe() race: dua subscriber hampir bersamaan (connect scrcpy
~5 dtk) memicu DUA startStream paralel = dua server scrcpy + dua CleanUp +
dua push jar di device sama (log VPS: dua 'attempt=1' gagal berdampingan).
FIX: guard st.starting (promise in-flight) - subscriber kedua menunggu
promise yang sama.

Temuan samping: com.genymobile.scrcpy.CleanUp (prores bawaan scrcpy) menghapus
/data/local/tmp/scrcpy-server.jar setiap sesi berakhir - normal; startStream
kita selalu push ulang jadi aman.

Verifikasi langsung di redroid user (manual): tanpa encoder+options, server
auto-select OMX, meta header 720x1600 + stream h264 mengalir (CONFIG
SPS/PPS + IDR keyframe 20 KB, format persis parser kita).

File: packages/core/src/emulator/scrcpy.ts (args + stderr),
packages/core/src/emulator/manager.ts (starting guard),
emulator-manager.test.ts (test race D169).
Regresi: core 110 files, typecheck 6/6, web build, e2e emulator 2 specs.

## D170 - dokumentasi produk lengkap & jujur (README + portal)

Permintaan user: update dokumentasi fitur yang benar-benar lengkap dan
jujur, fokus ke kelebihan, di README utama maupun portal Yuika.

README (your-yui):
- 3 section baru: 'Mobile projects: the Android emulator' (streaming
  h264/WebCodecs, setup satu-klik JDK+SDK+AVD, redroid tanpa KVM, tools
  emulator_*, batasan jujur: Android-only, tanpa audio, tanpa pinch),
  'Development environments' (Node/Dart/JDK/Android SDK/Go/Rust/gh
  root-free di ~/.yuika, PATH inject, auto-detect), 'Build, CI and
  GitHub' (artifact card, GitHub Actions default + codemagic fallback,
  skill flutter-build/github-actions-build, ship loop end-to-end).
- Browser CDP dipertajam: profil persist per project x persona, live
  screencast jendela floating, lease + takeover + request_login.
- Forge 47 -> 43 native functions (hitung aktual TOOL_CATEGORIES).
- 'Try these first' + item sketch & prototype (canvas -> Try it).

Portal (yuika-portal, commit d962bd8):
- README ditulis ulang: fitur penuh (account, device manager, relay
  SPEC v1, push FCM env-gated + jujur 'bring your own Firebase', SSO
  PKCE, docs/news) + section 'What it deliberately does not do'
  (tidak baca traffic, tidak simpan backup - dihapus 2a2aa23, tidak
  jalankan model).
- Halaman /docs: 2 section baru (Android emulator, Toolchains and
  builds), bagian research ditulis ulang (CDP live browser), angka
  tool diperbaiki (43 forge / 59 native).
- Landing: copy 'building next' -> 'live today' (loop sudah ada),
  2 em dash lama dibersihkan.

Verifikasi: typecheck portal hijau, tanpa em dash/emoji di copy baru.

## D171 - design canvas: Export to PNG dari menu klik kanan

Permintaan user: action kedua di menu klik kanan komponen/frame/screen
(samping 'Attach to chat') bernama 'Export to PNG' - per shape sesuai
kebutuhan.

Implementasi:
- exportShapePng(file, page, shapeId) di designExport.ts - reuse mesin
  D140 renderShapeCanvas (render subtree 2x, crop bbox, PNG alpha),
  nama file <slug(file)>-<slug(shape)>.png, download via anchor blob.
- DesignCanvas: state ctxMenu kini simpan 'target' (shape yang di-klik
  kanan; ids tetap utk attach multi); menu terbuka WALAU host tak
  menyediakan onAttachToChat (guard menu lama = butuh attach); tombol
  'Export to PNG' (ikon FilePng) selalu tampil, toast Exported/failed.
- e2e baru D171: klik kanan tengah canvas -> menu 2 tombol -> download
  canvaslabels-screen.png + toast; WS/design di-wipe per test biar file
  auto-open deterministik (file lama lintas run menumpuk).

Verifikasi: typecheck 6/6, web build rm -rf .next, e2e design-canvas
4/4 (54s -> 1m).

## D172 - Diagram Maker v1 (semua persona) + skill Unsplash

Plan: docs/PLAN-DIAGRAM-3D.md (disanksi user). Format file diagram = JSON
deklaratif Yuika '.diagram.json' (file project biasa) - dipilih vs mermaid
karena node kaya (table/chart/metric/image) tak ter-cover mermaid; paritas
model design (persona sudah biasa tulis JSON tervalidasi).

Core:
- packages/core/src/diagram/model.ts: skema zod DiagramDoc (node: text/
  shape rect-circle-diamond/table/chart bar-line-pie/image/metric/code;
  edges arrow-line-dashed + label; limit 80 node/120 edge; edge endpoint
  divalidasi; table rows sejajar kolom) + parseDiagramDoc + diagramBounds.
- tool diagram_write (registry; description mengajar agent): validasi
  sebelum tulis, ekstensi .diagram.json dijaga, root = ctx.workspacePath
  (project root sesi; pola write_file - FIX penting: awalnya root statis,
  salah root, tertangkap saat review), approval policy = write_file.
  diagram_read sengaja tidak ada (read_file sudah baca JSON; tanpa
  duplikasi surface tool).
- export package @yuika/core/diagram; registerDiagramTools() di runtime.
- 9 persona: diagram_write di toolsets.yaml + skill diagram-maker di
  skills.yaml semua persona.
- test hermetic 9 kasus (valid/ekstensi/traversal/doc invalid/table/
  approval/json-schema/parse/format).

Skill:
- packages/skills/diagram-maker: panduan schema + layout + resep laporan
  riset pitching (metric row + chart + screenshot + table + rekomendasi).
- packages/skills/unsplash-asset-images (user minta, dari bank Meng To,
  MIT adapted): kurasi 25 foto per use case + resep embed design canvas
  via URL download unsplash.com/photos/<ID>/download?w=<w> (redirect ke
  CDN ACAO:* - terverifikasi curl 200; CORS-clean).
- designAssets.ts: image http dimuat crossOrigin=anonymous dulu (canvas
  tidak tainted -> export PNG jalan utk CDN ramah-CORS), fallback no-CORS
  bila server tanpa ACAO (display tetap jalan).

Web:
- lib/diagramRender.ts: renderer canvas 2D (satu jalur utk preview +
  export; preview = export) - node card/table/chart pie-line-bar/image
  cover/shape/metric/code, edge panah di-clip batas node + label pill,
  auto-fit, token warna Yuika (surface #212121, accent #007cf7).
- components/DiagramTab.tsx: read-only by design; pemilih file, zoom
  (wheel ke kursor) + pan (drag) + fit (dblclick), export PNG 2x,
  poll daftar file 4s, error parse tampil jelas.
- Wiring: WorkspaceTab 'diagram'; page.tsx poll tree 4s -> pill tab
  muncul saat file .diagram.json ada di project (gating file, bukan
  persona); klik file .diagram.json di tab Files -> buka tab Diagram
  (bukan viewer teks).

E2e (diagram.spec.ts 2 test): (1) tab muncul dari file + canvas render
(sampling pixel accent) + export PNG download + Files klik buka tab;
(2) tool NYATA via sesi: mock provider toolCalls -> diagram_write ->
file mendarat di PROJECT workspace + tab + canvas + artifact di Files.
chat-slash D170 assertion update (skill pertama kini diagram-maker).

Regresi: core vitest 111 file/629 test (golang flake timing paralel =
pre-existing, hijau pool=forks), typecheck 6/6, web build rm -rf .next,
e2e 7/7 (diagram + design-canvas + chat-slash).

## Q1 - P0-QUA-1..4 + P3-QUA-2/3 (gerbang murah) + fix limit diagram

Batch pertama eksekusi docs/PLAN-QUALITY.md (disanksi user; D173 3D
ditunda sampai quality tuntas).

P0-QUA-2 (error surface args malformed):
- ToolCallRequest.rawArgs + argsParseError (adapter openai-compat AND
  anthropic; JSON.parse gagal → args {} + raw string + alasan, BUKAN
  bungkus _raw yang membingungkan model).
- Loop: rawArgs terisi → tool TIDAK di-dispatch; tool result = error
  actionable (alasan parse + potongan args + instruksi kirim ulang) →
  model self-correct iterasi berikutnya. Test: args rusak → retry sukses.

P0-QUA-1 (AbortSignal end-to-end) - TODO(P0) loop.ts dihapus:
- registry ToolContext.signal; loop meneruskan signal turn.
- run_command: execFile { signal } (lokal) + sandbox opts.signal →
  docker kill CONTAINER + CLI child (tanpa container yatim) →
  result.aborted jujur.
- web_fetch/web_search: race abort (watchdog tetap mengikat pipeline).
- delegation: parent signal → anak abort graceful (job interrupted,
  parsial tersimpan). Approval menunggu + Stop → abortPending() (kartu
  approval expired rapi, fail-closed).
- Test: tool menggantung dibatalkan < 1.5 dtk; approval aborted; proses
  anak node dimatikan; anak mid-stream abort.

P0-QUA-3 (linter):
- Biome 2.6 (devDep root) + biome.json (lint saja; formatter/assist
  off - format enforcement menyusul; a11y off dulu = utang tercatat).
  Hasil: 0 error, 26 warning (useOptionalChain = perbaikan style
  bertahap).
- Bug NYATA ketemu & diperbaiki: CharacterStage useMemo SETELAH
  early-return (rules-of-hooks violation, latent crash); EmulatorPip
  'useDevice' = fungki biasa bernama use* (rename connectDevice);
  komponen didefinisikan di dalam komponen (SkillRow, UsageTable
  diekstrak ke module scope); flag write-only emulator manager
  dihapus.
- scripts/lint-boundaries.mjs (repo gate): web dilarang import root
  @yuika/core + VALUE import dari export node-bound (./design barrel,
  ./project/files; import type OK - dihapus kompilasi); export
  isomorphic wajib node-free (graf di-walk, resolusi .js→.ts); file
  > 800 baris hanya lewat daftar pengecualian yang harus menyusut.
- 6 package lint script = biome check src (semua 'echo no lint yet'
  dihapus); root lint = turbo + boundary; CI step Lint = npm run lint.

P0-QUA-4 (main hijau): Q1 masuk main setelah typecheck 6/6 + web build
+ core vitest 639 + e2e hijau (pola ini dijaga tiap batch).

P3-QUA-2: engines node >=24 di root package.json + .nvmrc (24).
P3-QUA-3: xlsx di-vendor ke vendor/xlsx-0.20.3.tgz (sha512 identik
  lockfile; file: dep dari packages/core) - lepas dari availability
  CDN sheetjs; vendor/README.md mencatat prosedur upgrade.

Fix user (diagram): 'nodes.8.label: Too big <=120' - label deskriptif
panjang = perilaku model normal, renderer wrap text; limit dinaikkan
toleran (label/table cell <=400, title <=300, metric label <=300,
value <=32, edge label <=200, chart cat/name <=200); cap keras tetap
jaga payload absurd; SKILL.md kini mengajar 'label pendek on purpose,
kalimat panjang taruh di text node'.

Regresi: typecheck 6/6; core vitest 639 passed (111 file); web build
rm -rf .next OK; e2e persona-studio + smoke + chat-slash 3/3; biome 0
error; boundary checker hijau.

## Q2 - P1-QUA-4 (redaksi) + P2-QUA-4 (TOFU pin MCP)

P1-QUA-4 (hardening redaksi):
- ASSIGN_RE diperbaiki dua lubang nyata: (1) nilai ber-quote dengan SPASI
  berhenti di spasi pertama ("password": "my long secret 123" bocor kata
  sisanya) - kini ditangkap penuh, quote dipertahankan (JSON tetap valid);
  (2) nama kunci ber-PREFIX (DB_PASSWORD, OPENAI_API_KEY) tak cocok karena
   vs underscore - kini prefix [A-Za-z0-9]+[_-] opsional.
- Matriks test 8 kasus baru: .env multi-baris, JSON nested, token dalam
  teks ter-escape JSON.stringify, PEM multi-baris, kombinasi dua lapis
  (redactSecrets + redactActive base64/base64url/urlencode nilai vault
  aktif), no-false-positive teks normal.
- Batas jujur terdokumentasi di redact.ts: secret tak-diketahui yang
  base64 TANPA nama-kunci, dan token terpotong multi-baris, tak tertangkap
  pola (butuh konteks) - pertahanan berikutnya vault + approval.

P2-QUA-4 (pin TOFU MCP):
- McpTrustEntry.pinned { command, hash } (sha256 kanonik command+args+
  sandbox, PRE-substitusi {workspace} supaya stabil lintas mesin; env
  tidak ikut - ganti token vault bukan ganti biner).
- setMcpTrust menulis pin saat trust; connectMcp memverifikasi - beda =
  McpTrustStaleError fail-closed (koneksi ditolak, TANPA retry backoff
  sia-sia karena kondisi permanen sampai trust ulang).
- runtime menyimpan mcpRawConfig (pre-substitusi) khusus pin.
- Panel MCP: dot merah + 'server changed since trusted, re-trust
  required' (status.trustStale); entri legacy tanpa pin tetap connect
  (tidak dikunci keluar pasca-upgrade).
- Test: pin deterministik/stabil, mismatch ditolak + state off +
  retryConnect reject, trust ulang menulis pin baru, legacy aman.

Regresi: typecheck 6/6; core vitest 655 test (112 file, +16); web
build rm -rf .next OK.

## Q3 - P1-QUA-2 (load gate) + P3-QUA-4 (restore ritual) + P1-QUA-3 (parsial)

P1-QUA-2 (load test jadi gerbang rilis):
- benchmarks/load-trend.md: log tren per rilis (p50/p95/p99/wall +
  mesin) + resep lengkap stack mock provider.
- RUNBOOK-ALPHA: seksi 'Load gate rilis' - exit 2 = rilis DITUNDA.
- Baseline pertama DIJALANKAN (bukan asumsi): 100 sesi paralel dev
  Windows = p95 2.37s → GERBANG FAIL. Temuan jujur: optimasi jalur
  turn-start (session create + SSE + appendMessage) jadi item terbuka
  sebelum rilis berikut - persis fungsi gerbang.

P3-QUA-4 (ritual uji restore):
- scripts/restore-verify.mjs: alur PENUH (boot api sumber → seed marker
  → unduh bundle + script restore → restore ke repo target kosong →
  boot api hasil restore → smoke marker) - exit code = verdict.
- benchmarks/restore-log.md: baris per rilis mayor; baseline PASS.
- Catatan desain: bundle F2 = workspace + db project, TIDAK akun
  (auth fresh pasca-restore; user portal sign-in ulang) - terdokumentasi.

P1-QUA-3 (parsial, [~]):
- Flake di bawah beban paralel penuh TUNTAS: vi.waitFor default 1s →
  helper 5s + interval rapat di 6 file (screen/emulator-setup/golang/
  flutter/terminal/rust); full suite default-parallel kini 655/655 hijau
  (dulu 8 test flake).
- Sisa jujur: suite emulator/screen (39.5 dtk total) pakai real sleep
  yang mengukur cadence poll produksi (3-4 dtk per test, deterministik
  tapi lambat) - butuh clock injeksi di produksi (YUI_EMU_POLL_MS dsb.)
  sebelum bisa dipalsukan; target '< 10 dtk' belum tercapai (93 dtk
  total kerja, wall ~47 dtk @ 2 worker). DiCatat sebagai item lanjutan
  Q-late, bukan penghalang rilis.

## Q4 (PLAN-QUALITY): P1-QUA-1 + P1-QUA-5 + docker/audit hotfix

- [x] **P1-QUA-1 Persona eval harness (Scholar first)**: `packages/core/src/personas/rubric.ts` (kriteria deterministik: headings/emoji/em-dash/panjang/secrets/sumber scholar/diagram JSON) + `eval.ts` (6 golden task Scholar, `runPersonaEval` + laporan) + `scripts/persona-eval.mts` (mode live provider nyata, pra-rilis manual, append `benchmarks/persona-eval-trend.md`). Mode mock deterministik: 12 test `persona-eval.test.ts`. Validasi live: 1/1 lulus skor 100 (glm real, tercatat di trend log).
- [x] **P1-QUA-5 Rubric artifact ke trace**: `personas/post-turn.ts` + wiring `runtime.ts` `.finally()` fire-and-forget (observability tak pernah mengganggu turn). Setiap turn dengan write_file/diagram_write di-scan; event `qa.check` per kriteria muncul di Logs/trace. Probe e2e stack mock: turn done + 5/5 event pass.
- [x] **Docker hotfix (regresi Q1)**: `COPY vendor/ vendor/` di stage build+api (dep file: xlsx membuat `npm ci` gagal ENOENT — docker workflow GHCR merah sejak a4b61ed, kini hijau; verifikasi lokal api+web target). Hardening: retry npm ci x2 (flake fetch optional platform dep terlihat lokal: 391 vs 395 paket, @next/swc hilang) + `npm_config_user_agent=npm/11` (getPkgManager next mem-probe yarn tanpa lockfile di cwd; yarn 1.22.22 tolak projectManager npm@ via corepack).
- [x] **Audit gate hotfix (pre-existing)**: CI step "Security audit gate (prod deps)" merah sejak 719706d (advisory cross-spawn critical / ws high / postcss via next). Fix: `npm audit fix` (cross-spawn/css-what/ws) + npm `overrides` next>postcss 8.5.32 (nested 8.4.31 rentan; fix next 16 = breaking, ditunda). `npm audit --omit=dev` = 0 vulnerabilities.
- Regresi: core 671 test hijau, typecheck 6/6, web build (postcss 8.5.32 di bawah next) + docker api & web target no-cache hijau, e2e smoke hijau.

## Q5 (PLAN-QUALITY): P2-QUA-3 + P2-QUA-2

- [x] **P2-QUA-3 ARCHITECTURE.md**: docs/ARCHITECTURE.md (English penuh): proses & repo, alur event SSE (spine), lifecycle sesi/ledger/kompresi, batas isomorphic (lint-boundaries), tabel where-state-live (diangkat dari PLAN-RESET-DATA S1), topologi deploy/portal/relay/mobile/desktop, surface ekstensi persona/skill/MCP/model-router, reading order kontributor. 1 halaman padat, fakta diverifikasi ke kode.
- [x] **P2-QUA-2 Kebijakan bahasa komentar**: aturan mekanis di CONTRIBUTING.md Conventions: file baru = English; blok lama diterjemah saat disentuh (PR yang sama); TANPA sweep massal (git blame). Rationale dicatat (codebase campur, konvergensi file-per-file).

## Q7 (PLAN-QUALITY): P2-QUA-1 file #1 — DesignCanvas.tsx 2948 → 1554

- [x] **Split DesignCanvas (satu file per batch, aturan P2-QUA-1)**: modul baru `apps/web/src/components/design/`: `geometry.ts` (posisi absolut/handle/smart-guide/marquee PURE), `ops.ts` (clipboard paste, group/ungroup, reparent + auto-parent, create, delete, background frame — pola PLAN (sync, dipakai caller sebelum mutate React deferred) + APPLY (mutasi clone)), `render.ts` (drawShape canvas 2D), `Ruler.tsx`, `ShapeProps.tsx`. DesignCanvas.tsx = komposisi React (state + pointer handler + toolbar + JSX).
- [x] **Vitest pertama di apps/web** (`npm run test`, ikut turbo CI): 31 unit test geometry + ops.
- [x] **Bug fix ditemukan unit test**: paste frame/group bersarang TIDAK me-remap array children (frame hasil paste menunjuk id anak lama; anak baru yatik) — fixed di ops.applyCreateShape... (applyPaste) dengan remap `plan.idMap`, komentar + test mengunci.
- Regresi: tsc web bersih; web build fresh hijau; lint+boundary hijau; e2e design-canvas+marquee+radius+export+proto-rich+diagram 13/13 hijau; core 671 tetap.
- Sisa P2-QUA-1 (batch berikutnya, satu file per batch): page.tsx (2041), runtime.ts (1746), ChatView.tsx (1700).

## Q8 (PLAN-QUALITY): P2-QUA-1 file #2 — page.tsx 2041 → 1395

- [x] **Split app/page.tsx**: modul baru `apps/web/src/home/`: `messages.ts` (PURE: messagesToBubbles D123 + isDocArtifact D125/D145 + SUGGESTIONS + short), `useApplyEvent.ts` (reducer SSE event → state chat 1:1; seluruh closure setter/ref jadi argumen hook — identitas callback stabil, effect SSE tidak re-subscribe), `useChatHistory.ts` (hydration awal + load-earlier + reset cursor D123; const HYDRATE_* jadi module-level). page.tsx tetap = state + effect + JSX shell. traceTick state dipindah ke atas (dipakai useApplyEvent).
- [x] **Unit test 13** (`home/__tests__/messages.test.ts`): bubble filter/dedupe-rev kartu artefak posisi seq, klasifikasi artefak (docs/reports/build output/ekstensi), short. Web vitest total 44.
- Regresi: tsc web; web build fresh; lint+boundary (web=74 file); e2e smoke+chat-slash+workbench 6/6; core 671.
- Sisa P2-QUA-1: runtime.ts (1746), ChatView.tsx (1700) — satu file per batch.

## Q9 (PLAN-QUALITY): P2-QUA-1 file #3 — core runtime.ts 1779 → 1419

- [x] **Split packages/core/src/runtime.ts** (per domain, sesuai rencana P2-QUA-1): `runtime/mcp.ts` (createMcpRuntime: config overlay base+user, TOFU trust + pin P2-QUA-4, reconnect backoff→parked, health ping 60s, startup-connect, dispose; state koneksi hidup HANYA di factory) + `runtime/personas.ts` (createPersonaRuntime: F1 list/growth/shapes/renames + F2 Forge/share/backup; di-spread ke return object). runtime.ts tetap = wiring + return API surface.
- Potongan 1:1 (behavior-identical); dependensi closure jadi argumen factory. Cleanup import mati lama (connectMcpFromConfig, connectMcpServer, loadTrust, pinMatches di runtime).
- Regresi: tsc core 0 error; core vitest FULL 671/671 (2 fail awal = Docker Desktop tidur, bukan kode — rerun 22/22 hijau); web vitest 44; lint+boundary; turbo typecheck 6/6; e2e smoke+chat-slash+workbench 6/6.
- Catatan jujur: unit test baru TIDAK ditulis untuk dua factory ini — jalurnya sudah tercakup penuh suite existing yang mengeksekusi runtime API (mcp-install/trust/coldstart/ondown/startup-retry/tailsale, persona-*/personas-custom).
- Sisa P2-QUA-1: ChatView.tsx (1700) — satu file per batch.

## Q10 (PLAN-QUALITY): P2-QUA-1 file #4 — ChatView.tsx 1700 → 723 (SELESAI)

- [x] **Split ChatView.tsx**: `chat/ChatBubbles.tsx` (renderer bubble per item: 15 kind if-chain 1:1 + LoginFillCard/VaultFillCard/Chevron + kontrol delegasi steer/cancel/pause + downloadArtifact; state steer & dlPath lokal bubble). ChatView tetap = composer, slash-command, lampiran upload, workflow strip, auto-scroll, typing indicator.
- ChatView kini 723 baris (di bawah ambang 800 — keluar dari daftar pengecualian).
- Regresi: tsc web; biome 2 file bersih; web vitest 44; web build fresh; e2e smoke+chat-slash+workbench+design-canvas+design-marquee 12/12 + workflow (approval/delegasi via chat) 2/2.
- [x] **Q10b (fix CI lint-boundaries)**: ChatBubbles.tsx 1037 masih > 800 (gate boundary merah di CI, tertangkap lokal setelah push — boundary lokal tidak jalan di pre-commit). Dipecah lagi: `chat/FillCards.tsx` (LoginFillCard/VaultFillCard/Chevron, nilai uncontrolled) + `chat/delegation.ts` (hook useDelegationControls: steer/cancel/pause) → ChatBubbles 751. Entri usang ChatView dihapus dari SIZE_EXCEPTIONS (daftar kini 9 file). Regresi: tsc, biome, boundary 9 file, web vitest 44, web build, e2e smoke+chat-slash+workflow 4/4 (FLOW-6 steer/pause/resume = jalur kontrol delegasi yang pindah).
- [x] **P2-QUA-1 LENGKAP**: DesignCanvas 2948→1554 (Q7), page.tsx 2041→1395 (Q8), core runtime.ts 1779→1419 (Q9), ChatView 1700→723 (Q10). File >800 tersisa di daftar pengecualian hanya yang disengaja.

## Q11 (PLAN-QUALITY): P1-QUA-3 lanjutan — dua lane + anti-flake timing

- [x] **Dua lane vitest core**: `vitest.config.ts` (unit — TANPA docker/browser; default `npm test`) + `vitest.integration.config.ts` (docker: workshop/terminal; browser asli: screen/qa → `npm run test:integration`). Docker Desktop tidak lagi prasyarat `npm test` (trap lama mati). CI: step `turbo run test` + step baru `turbo run test:integration`.
- [x] **Knob periode produksi (env, dibaca saat call)**: `YUI_SCRCPY_BIND_WAIT_MS` (1500), `YUI_EMU_DUP_WAIT_MS` (500), `YUI_EMU_BOOT_POLL_MS` (3000), `YUI_EMU_STREAM_RETRY_MS` (1200), `YUI_EMULATOR_JPEG_MIN_MS` (200), `YUI_WORKFLOW_RETRY_BASE_MS` (150). Default = nilai lama (perangkat nyata aman).
- [x] **Anti-flake**: fixed sleep di test diganti `expect.poll` bermargin (mcp-pin/ondown/startup-retry, scrcpy, manager); testTimeout file/global dinaikkan (20s unit, 45s integration, 30s gh-install/workflow-engine — hanya batas atas); test D166 di-rework jadi invariant kecepatan-mesin-independent (poll `jpegBackoff > 1` selagi loop hidup; bound hitungan lama marginnya tipis 12 vs 12.5 dan timing-fragile); golang-sdk: job `again` kini di-await (bocor ke test berikutnya) + timeout 20s (ekor job memanggil goStatus() nyata).
- Hasil: suite unit core 55.4s → **14.5s** lokal (109 file + 3 skip; docker/browser keluar). Simulasi mesin lambat (8 busy-worker CPU): **5x run berturut-turut hijau** (unit) + 1x integration hijau — sebelumnya flake bermunculan tiap 2-3 run.
- [~] **Target < 10 dtk di CI belum tercapai**: estimasi CI (4 vCPU) ~25-35s — sisa waktu = worker startup/import (34% profil lokal) + kerja nyata (spawn fixture, dispatch design 8.5s, project-files 10.7s). Opsi lanjutan: runner lebih besar, vitest sharding lintas job CI, atau `isolate:false` (DITOLAK sekarang: registry state + env lintas file berisiko bocor). Flake-proof-nya SUDAH tuntas.

## D174 - Diagram Maker v2: visualization foundation + diagram diversity

Plan input: D:/download/diagram-maker-product-enhancement-specification.md (spec
produk: bentuk visual mengikuti makna informasi; P0 komponen standar +
overflow/collision/lint, P1 keragaman chart/node, P2 relationship semantik).
Diambil P0+P1+P2-ringan dalam SATU batch karena schema/renderer/lint/lengkapi
saling tergantung (version 2 dokumen); P3 (sankey/network/force, geo, cohort,
progressive detail) tetap roadmap.

Core (packages/core/src/diagram/):
- model.ts v2 (v1 tetap valid): chartKind 3 → 12 (donut/area/stacked-bar/
  waterfall/lollipop/scatter/heatmap/funnel/bullet) + unit/showValues/
  horizontal/axisLabels/reference; shapeKind + hexagon/cylinder/document/
  parallelogram; node timeline (rows start/end/progress/milestones, sumbu
  numerik) + group (kontainer semantik, bbox dari children, 1 level); node
  status (ok/warn/fail/active) + subtitle; edge rel semantik (10: causes/
  depends/leads/contributes/contains/triggers/blocks/measures/supports/
  precedes) + routing straight/ortho/curve + both/color/width; doc subtitle/
  footer/legend/annotations (note/warning/insight, anchored); layout
  (flow-lr/flow-td/tree-td/tree-lr/grid). x/y node jadi OPSIONAL (wajib hanya
  bila manual) = pemisahan data vs rendering (spec 2.2).
- layout.ts (baru): applyNodeDefaults (auto-size per tipe), computeAutoLayout
  (layered DAG longest-path utk flow; tree: parent dipusatkan di atas anak,
  axis per depth PRECOMPUTE supaya sibling konsisten; grid sqrt(n)),
  prepareDiagramDoc (defaults → layout → band subtitle/legend pada size).
  Bebas tabrakan by construction (ukuran aktual node, spec 5.1).
- lint.ts (baru): diagramLint → issue actionable EN (node-overlap,
  canvas-clip, title-overlap, edge-label-overlap, orphan-node, layout-cycle,
  duplicate-edge, pie-slices, legend-missing, text-overflow/table-overflow
  heuristik). diagramLintToolReport (warn/error saja) → loop self-correct
  persona: tool diagram_write mengembalikan lint + instruksi perbaiki.
- tools/diagram-tools.ts: hasil tulis + lint; description baru.
- Test: diagram-v2.test.ts (20: model v2/v1-compat/superRefine per kind/
  group rules; layout layering/stack/tree-centering/grid/cycle-safe/band;
  lint tiap rule + tool report) + diagram-tools.test (lint di result).

Web (apps/web/src/lib/diagram/, pecah dari diagramRender.ts 542 → 5 file):
- shared.ts: token C/CHART_COLORS/SANS/wrapLines/fmtValue/nodeBox (daun
  graf — anti siklus TDZ render↔edges).
- render.ts: orchestrator (group → edge → node → annotation → chrome:
  title/subtitle/footer/legend 4 penempatan) + export auto-expand bounds
  (canvas bukan pemotong tak terlihat, spec 5.4) + PNG 2x.
- charts.ts: 12 chartKind (waterfall: nilai awal absolut + delta +/-hijau/
  merah + kategori total/end/net absolut + konektor dashed; bullet: band
  kualitatif + tick target putih; heatmap: skala biru + nilai sel; funnel:
  trapesium + konversi%; scatter: crosshair kuadran; dsb) + reference line
  dashed amber + unit konsisten.
- shapes.ts: 7 shapeKind + timeline (label kolom + bar progress overlay +
  milestone diamond deadline merah/today putih + sumbu 4 tick) + group
  (kotak dashed + chip judul).
- edges.ts: routing straight/ortho (elbow membulat arcTo)/curve (bezier),
  rel → warna/dash/label default (blue=causes/triggers, green=leads/
  contributes/supports, gray=depends/precedes, gray-dashed=contains,
  amber=measures, red-dashed=blocks), arrowhead dua arah, label pill
  anti-overlap node (offset tegak lurus), annotations callout + leader
  line anchor ke node (kandidat sisi + fallback).
- DiagramTab.tsx: prepare+lint memo; bar amber lint (warn/error, first 3;
  info = title hint) sejajar error parse; render/export pakai prepared.

Skill: packages/skills/diagram-maker/SKILL.md v2 — tabel semantik (informasi
→ bentuk), tabel node + fields chart/edge/layout/legend, konvensi waterfall
(kategori total/end/net), loop lint (tulis → perbaiki warning → tulis ulang),
4 resep (pitching grid, strategy map flow-td swimlane, decision flow, plan
timeline+bullet).

Verifikasi: core vitest 663/663 (2 file diagram baru); web vitest 44; web
build rm .next; boundary 9 exception (file baru semua < 800, terbesar
charts.ts 638); e2e diagram 3/3 (test baru D174: flow-lr tanpa x/y +
waterfall hijau + timeline biru + pindah file overlap → lint bar).

## D175 - Diagram Maker: export kode sumber JSON

Permintaan user: export CODE diagram = JSON sumbernya (bukan hanya PNG).
DiagramTab: state `raw` (teks file mentah, disimpan saat fetch sebelum
parse) + tombol JSON (BracketsCurly; toggle, disabled tanpa raw) → panel
source di bawah toolbar: path file + pretty-print (JSON.stringify 2;
fallback raw apa adanya bila JSON invalid — membantu user debug output
persona) + Copy (clipboard + toast) + Download (blob, nama file sama)
 + close. Yang diekspor = source persona (bukan prepared/render): bisa
dipakai ulang, dipindah project, atau diaudit.

e2e: D174 diperpanjang — panel tampil (pretty-print title + chartKind
waterfall ter-indent), download event + suggestedFilename, tutup panel.

Verifikasi: web tsc/vitest 44/build rm .next; turbo typecheck+test 12/12;
boundary 9 exception; npm run lint full root; e2e diagram hijau.

## D176 - Diagram Maker v2: polish dari output nyata (nusatech-review-2026)

Input: file output persona nyata user + 6 catatan. Semua fixed:
1. ANNOTATION = TOOLTIP (bukan callout selalu-tampil): marker kecil
   (jumlah catatan, warna kind) di pojok kanan-atas node target;
   hover node di tab Diagram → tooltip overlay React (tag NOTE/WARNING/
   INSIGHT berwarna + teks; cursor help; hilang saat drag/leave);
   export PNG → NOTES STRIP di bawah diagram (bounds diperluas, tag +
   teks + judul target di-wrap) — PNG statis tidak punya hover, catatan
   tidak lagi kepotong/menimpa konten. drawAnnotations callout + leader
   line DIHAPUS.
2. METRIC: stack vertikal LABEL → VALUE → DELTA (semua center, delta
   tidak lagi menempel di samping value → overflow samping hilang);
   fs auto-shrink bila kartu pendek; default node 220x120 → 240x132.
   Terverifikasi pixel-probe file user: band gray(8) < white(18) <
   blue(32).
3. TEXT: konten dipusatkan VERTIKAL (dari menempel atas); judul 14 →
   15px; gap judul→teks 4 → 12px. Probe: mid-band ≈ pusat kartu.
4. FOOTER: text-align center (centroid 642.6 vs 643 pada file user).
5. EDGE: anchor di MIDPOINT SISI node yang saling menghadap (bukan
   iris center-line) + ortho 3-segmen dua elbow membulat + pemilihan
   titik jog obstacle-aware (skor node yang dilintasi; group kontainer
   boleh dilintasi) + label di midpoint panjang busur — tidak menekuk
   banyak dan tidak tertelan node perantara.
6. JSON source: panel bawah → SIDE SHEET kanan (full height, scroll
   vertikal panjang ke bawah, width 38% clamp 300-560px).

Bonus konsistensi konvensi: 21 pesan validasi zod model.ts di-
translate ke ENGLISH (tampil di parseError bar UI + tool result —
error UI wajib English); assertion test di-update. Lint rule
annotation-target DITOLAK (schema zod sudah validasi target —
redundant, test membuktikan).

Verifikasi: probe e2e lokal file user (metric order + footer centroid
+ text center + render penuh); e2e D174 + hover tooltip (INSIGHT tag +
teks + hilang saat menjauh); core vitest 663; web vitest 44; build rm
.next; turbo typecheck+test 12/12; boundary 9 exception; lint full root.

## D177 - Diagram Maker: metric gap lega + sheet JSON animasi reveal

Dua permintaan lanjutan user setelah D176:

1. METRIC gap value→delta: baseline spacing lama (fs+6 lalu +12) membuat
   glyph delta NYARIS MENEMPEL bawah value (visual gap ~0px pada fs 40).
   Baru: baseline-to-baseline = round(fs*0.21)+23 → visual gap ~14px
   stabil di semua ukuran font; pad vertikal 14→10 supaya fs tetap
   besar; fs cap 40→38 + fsBudget memperhitungkan gap; konten tetap
   dipusatkan. Regresi e2e baru (D172 test): pixel-probe kartu kpi
   docA — urutan gray < white < blue DAN gap baris bawah-value →
   atas-delta >= 8 (assert lock).
2. SHEET JSON animasi reveal: keyframes diagram-sheet-in (translateX 28px
   + fade, 220ms ease-out) di globals.css + class .diagram-sheet-in pada
   aside source — tidak lagi muncul mendadak. Playwright actionability
   (stability check) otomatis menunggu animasi selesai sebelum klik,
   jadi e2e Copy/Download aman tanpa sleep. Assert e2e baru: panel
   punya class diagram-sheet-in.

Verifikasi: e2e diagram 3/3 (probe gap baru + class sheet); web build
rm .next; turbo typecheck+test (4 fresh + cached); boundary 9 exception;
npm run lint full root EXIT=0.

## D178 - Chat: multi-skill per prompt + auto-scroll bottom + FAB

Permintaan user (sesi chat):

1. MULTI-SKILL PER PROMPT: dulu hanya token "/<slug>" PERTAMA yang
   diparse (parseSkillInvocation regex ^/...; popup composer hanya saat
   seluruh input = satu token). Sekarang: parser mengambil SEMUA token
   "/<slug>" whitespace-delimited di posisi mana pun (urut kemunculan,
   dedupe; token menempel non-spasi tetap dianggap path — passthrough);
   loop.runTurn opts skills:[] → SEMUA body SKILL.md di-inject berurutan
   sebelum pesan user terakhir (tidak ter-persist, tetap per-turn).
   Composer: popup muncul saat TOKEN TERAKHIR diakhiri "/…" (awal,
   tengah, atau setelah skill pertama) → applySlash mengganti HANYA token
   itu (teks task & skill sebelumnya utuh) → menumpuk skill jadi mungkin.
   Escape re-arm saat input tidak lagi diakhiri token skill.
2. AUTO-SCROLL BOTTOM: kolom chat tetap mounted saat tab lain aktif —
   posisi scroll lama tersimpan. Sekarang tabActive=true (buka/kembali
   tab Chat) → stickRef nyala + scrollTop=scrollHeight (chat terbaru);
   prop tabActive dari page.tsx (mainTab === "chat").
3. FAB SCROLL-TO-BOTTOM: wrapper relative + tombol chevron (CaretDown
   15px bold, aria-label "Scroll to bottom", pop-in 180ms) melayang
   kanan-bawah area pesan, muncul hanya saat tidak dekat bawah (<160px)
   — state atBottom disinkron di onScroll (setState same-value bail-out),
   klik → smooth scroll (scroll-smooth) + stickRef nyala. data-testid
   "chat-scroll" untuk e2e.

Verifikasi: core vitest (skills-manager + loop: multi-skill urutan +
dedupe + posisi injeksi + passthrough) 28 file tests; e2e chat-slash 2/2
(D130 regression + D178 baru: popup mid-text dua skill, FAB muncul/
klik/sembunyi, tab Files→Chat kembali di bawah); smoke + diagram 6/6;
build rm .next; turbo typecheck+test; boundary 9; lint root EXIT=0.

FIX D178 (CI flake e2e): kontainer chat memakai class scroll-smooth →
assignment scrollTop = scrollHeight DIANIMASIKAN browser; event scroll di
posisi tengah animasi terbaca "jauh dari bawah" → stickRef mati → pesan
baru tidak diikuti → nearBottom false (runner CI lambat kena; lokal lolos
karena animasi selesai cepat). E2E D178 pertama kali meng-assert posisi
scroll → flaky lama tersingkap. Fix: jumpBottom() instant (override
scroll-behavior:auto sejenak) untuk auto-follow mount/sesi/tab + klik FAB;
class scroll-smooth dihapus (tak ada lagi scroll programmatic beranimasi).
D178 test 3x beruntun lokal; regresi full 6/6.

## D179 - Loop: iteration-budget auto-continue (budget habis = lanjut sendiri)

Permintaan user (sesi chat): pesan error "iteration budget reached,
progress saved, ask the agent to continue" berasal dari CORE Yuika
(packages/core/src/loop.ts), bukan AI Gateway. User ingin untuk KASUS
INI SAJA agent otomatis "Lanjutkan" tanpa reprompt.

Perilaku baru:

- Budget iterasi segmen turn habis DAN segmen itu progresif (tool /
  delegation terpakai) → loop otomatis inject pesan user "[lanjut
  otomatis] lanjutkan ..." + catatan transisi assistant (keduanya
  ter-persist & muncul di transcript, jujur ke provider history) lalu
  melanjutkan dengan budget iterasi SEGAR. Turn berakhir sendiri lewat
  final answer — session.error budget tidak lagi terpicu.
- Guard anti-burn-kuota: (1) env.budgetAutoCont (YUI_BUDGET_AUTO_CONT,
  default 2, 0 = perilaku lama graceful) membatasi berapa kali lanjutan
  otomatis per user-turn; (2) tiap segmen lanjutan harus menunjukkan
  progres BARU (usedTools/usedDelegation di-reset per segmen) — agent
  berputar tanpa progres tetap diberhentikan; (3) Stop/abort/pause/steer
  tetap dievaluasi per iterasi — auto-continue tidak mencuri kontrol.
- Kuota habis / tanpa progres → perilaku lama: graceful stop + pesan
  "ketik lanjutkan" (kini menyebut kuota otomatis sudah terpakai).
- Refactor pendukung: iterCap membaca env LIVE (const MAX_ITERATIONS
  import-time dihapus) — override YUI_MAX_ITER/test berlaku tanpa
  re-import; label segment-loop while(true) + for bersarang.

Verifikasi: loop.test.ts +3 (auto-continue sukses & transcript jujur;
kuota habis → graceful + session.error; budgetAutoCont=0 → perilaku
lama) — 20/20; core unit 653/16-skip; integration 44; e2e smoke+
chat-slash 3/3; turbo typecheck+test 12/12 (--force); boundary 9;
lint root EXIT=0.

## D173 — Sculpt Studio v1 (kernel in-process rewrite)

Keputusan user: 3D assets studio ditulis ulang clean-room ala preseden
design studio/Penpot — serap konsep Sculta (pipe DSL agent-first,
headless eval deterministic, craftsmanship facts), bangun native.
Rencana lama (spawn npx sculta-3d, GPL workaround, fixture fake-
engine) DIHAPUS; lihat PLAN-DIAGRAM-3D.md Bagian 2 (rewrite).

- [x] Package `@yuika/sculpt`: parser DSL `.sculpt` (line-statement
      grammar sendiri: part = term boolean + postfix ops; mat/pivot/
      parent bare-args; error English per baris; reserved keywords
      light/anim/tex/uv/bone/skin informatif) → IR → evaluator
      (manifold-3d 4.0.0 Apache-2.0, in-process, deterministik) →
      GLB writer sendiri (glTF 2.0 Y-up, node-tree parent, PBR
      factors) + PNG encoder sendiri (zlib, filter 0) + rasterizer
      software studio 3-point light (smooth normals merge-posisi,
      Blinn-Phong metallic approx, sRGB out; zero-GPU). Konvensi:
      Y-UP, meter, primitif bottom-anchored; on(face) placement;
      repeat radial/linear; mirror; ref part reuse.
- [x] Facts deterministik per part (volume/area/bbox/tris/status)
      + warning (empty solid, non-watertight, scale sanity >100m).
- [x] Tools core `asset3d_eval` (tulis .sculpt/.glb/.png + facts +
      warning English, approval prefix assets|code|docs|reports),
      `asset3d_inspect` (facts tanpa tulis), `asset3d_render`
      (iterasi kamera az/el/w/h/bg; GLB identik byte). Register di
      runtime; toolset yui-designer +3 tools.
- [x] Skill `sculpt-studio` v1.0.0 (kategori design, ready): grammar
      lengkap, craft guidance, honest limits, reserved-words warning
      anti-halusinasi. Bundled ke yui-designer (diagram-maker tetap
      pertama — konvensi D172, e2e D130 menjaga).
- [x] Test: package 26 (parser/eval/GLB valid glTF/PNG pixel-probe
      via decoder sendiri/facts/determinisme byte) + core 10 (tools
      menulis, inspect, render, traversal, approval, error English).
      Kernel NYATA di vitest — tanpa fixture fake engine.
- [x] LICENSE-AUDIT: +manifold-3d Apache-2.0 (satu-satunya dep
      geometri; WASM di dalam paket npm).

Verifikasi: turbo typecheck+test+lint 21/21; core 663 unit (+10) 16
skip; sculpt 26; boundary 9 file; web build rm .next OK; e2e smoke +
chat-slash 3/3 (fix order skill bundled designer: diagram-maker
tetap pertama).## D177 - FIX Sculpt viewer putih (docs debt: terlewat saat commit 18feca4)

Guard docs lama `t.includes("## D177")` mencocok entry D177 Diagram Maker
historis → insert TASKS/BATCHES ter-skip senyap. Entri ini melunasi:
akar bug = efek mount SculptTab (deps []) berjalan saat render pertama
rows=null (EmptyState tanpa canvas) → cvRef null → viewer batal PERMANEN
→ kanvas polos padahal facts terisi; e2e D174 probe querySelector("canvas")
menotret canvas pertama DOM (bukan canvas Sculpt) → asersi visual palsu
sejak rilis. Fix: callback ref canvasEl + viewerPRef (Promise) + error
eksplisit; background viewer gelap --color-canvas senada design/diagram;
e2e probe canvas yang benar + regresi scene Courier Bot user; bersih
duplikat "planning" VOCAB (regresi kecil D176).
## D180 - Sculpt: multi-select part + Attach to chat (paritas D93/D139)

Permintaan user: "attach component to chat — misal ada perubahan saya
bisa attach ke chat" + "multi select (ctrl+click atau drag area)".
Design canvas sudah punya keduanya (D93 klik kanan Attach + D139 marquee
shift-drag); konsep yang sama dibawa ke Sculpt viewer 3D:

1. Pemilihan part di viewer (viewer.ts): click = raycast pilih 1 part;
   Ctrl/Meta+click = tambah/kurangi; Shift+drag = MARQUEE area (8 sudut
   bbox + pusat tiap part diproyeksikan ke layar; satu masuk rect =
   terpilih; Shift+Ctrl+drag = aditif). Saat marquee aktif OrbitControls
   dimatikan sementara (drag biasa tetap orbit). Highlight = emissive
   #007cf7 (asli disimpan/dipulihkan per mesh). API baru getSelection /
   setSelection + onSelectionChange (chip toolbar "N parts" + Clear).
   Seleksi bertahan saat file sama di-eval ulang (rev poll); berganti
   file → otomatis kosong.
2. Attach to chat (lib/sculpt/ref.ts): payload part (file, judul, total
   part, nama, BLOK SOURCE VERBATIM — ekstraksi baris: blok dari
   "part name =" sampai direktif top-level berikutnya). Chip di
   composer (Cube icon, paritas D93), kap 2 file × 8 part. Saat kirim:
   blok [sculpt parts attached] + fence ```sculpt ditanam ke pesan user
   (persist di riwayat; persona Angelo baca definisi part langsung,
   iterasi via asset3d_eval). Riwayat bubble me-render chip + Part
   source collapsed (parseSculptAttachment; paritas parseDesignAttachment).
3. Pemecahan modul: chip lampiran composer (design D93 + sculpt D180 +
   dokumen D87) diekstrak ke chat/ComposerAttachChips.tsx — ChatView
   832 → 755 baris (rule boundary 800: daftar pengecualian harus
   MENYUSUT, P2-QUA-1; tidak menambah entry).

Test: unit ref.test 8/8 (ekstraksi blok, kap, roundtrip build/parse,
CRLF, label tanpa em dash); e2e D180 sculpt.spec test-4: click pilih 1
part → Shift+drag marquee ≥2 part → Attach to chat → chip composer →
kirim → bubble riwayat chip + Part source + jawaban mock. Trap baru:
mouse.down({modifiers:["Shift"]}) TIDAK menghasilkan shiftKey pada
pointerdown (Chromium/Playwright) — tekan Shift via keyboard.down.
Verifikasi: turbo --force 21/21 (web 52 test termasuk ref 8); e2e 18/18
(sculpt 4, chat-slash, smoke, diagram, files-tree, artifact-card,
persona-studio, design-canvas); web build rm .next; lint root +
boundary (ChatView kembali < 800).

## D181 - Dokumen peta kemampuan 3D Angelo (inventaris skill + menu enhance)

Permintaan user: file MD berisi pengetahuan/skill 3D yang ter-embed di
Angelo sebagai 3D maker, untuk dasar enhance. Deliverable baru:
docs/ANGELO-3D-SKILLS.md - inventaris lengkap (kernel grammar + kata
cadang; 8 skill craft bundled + 4 recommended; 2 jalur pengetahuan
kernel vs handoff; kesenjangan terukur) + menu enhance 3 jalur:
(A) port skill dari bank 52 item (12 terpasang; 5 kandidat kuat
belum dijawab user), (B) kernel TIER 2 (light, tex/uv, rig ladder,
fillet), (C) integrasi workflow (diff part di chat, viewer isolate/
wireframe/ukur). Dokumen murni - tanpa perubahan kode; verifikasi
klaim via file sumber yang dicantumkan.

## D182 - Sculpt: direktif light (kernel TIER 2 rung 1)

Sisa fitur studio F7 per FEATURES.md: lighting authoring (slot light),
rig ladder, texture/uv. Batch ini rung PERTAMA tangga: pencahayaan
scene bisa diatur dari source .sculpt, deterministik, mempengaruhi PNG
kernel (ground truth) + viewer (approx three.js).

1. Grammar `light <slot> az= el= int= color=` (slot key/fill/rim/
   ambient, satu baris per slot, opsional per field). Field yang tak
   ditulis = default studio D173: az/el KAMERA-RELATIF (key az+40/
   el+32, fill az-60/el+6, rim az+180/el+55), warna/int default.
   `light ambient` MENGGANTI ambient (top = color x int, bottom x 0.7).
   Validasi: slot dikenal, duplikat slot ditolak, az -360..360,
   el -90..90, int 0..8, color #rgb/#rrggbb. `light` dihapus dari
   RESERVED_KEYWORDS (anim/tex/uv/bone/skin tetap reserved).
2. Modul baru packages/sculpt/src/lights.ts: resolveLights(defs, camAz,
   camEl) murni browser-safe; STUDIO_DEFAULTS diekspor. Resolusi
   terjadi RENDER TIME (kamera bisa di-override per asset3d_render) -
   EvalResult.lights membawa defs mentah. LightDef/LightSlot/LIGHT_
   SLOTS di model.ts (arah import tunggal, tanpa siklus).
3. render.ts: hardcoded 3-point diganti resolveLights; invariant
   backward-compat: scene TANPA baris light = byte PNG identik D173
   (default dipertahankan persis - test determinisme + formula).
4. facts: SceneFacts.lights = slot yang dioverride; panel facts
   menampilkan baris Lights (default: "studio default").
5. Viewer (approx, bukan ground truth): setGlb(glb, facts, lights?) -
   applyLights memetakan dir light (posisi = dir x 8, warna linear
   setRGB LinearSRGB, int diskalakan relatif default studio) + rim
   dibuat saat scene mendefinisikan light + hemi dari ambient.
   bridge previewSculpt resolve ev.lights vs kamera default doc;
   null bila scene tanpa light (tampilan studio viewer dipertahankan).
6. Docs skill: sculpt-studio v1.2.0 (grammar light + tabel slot +
   limits: light TIDAK diekspor ke glb; viewer approx, PNG ground
   truth); PERSONA Angelo limits di-update.

Test: kernel lights.test 15 (parse/validasi/resolve default persis
formula kamera-relatif/ambient/determinisme hash/light mengubah
output/az non-simetris); sculpt.test lama: reserved test ganti
`anim` (light kini hidup). e2e D182 baru: scene light-lab (key
hangat int=2.5 + ambient biru) - facts slot tampil + viewer render
(probe). Trap test: box persegi + semua light kamera-relatif =
rotasi rigid - az+180 identik byte; pakai sudut non-simetris. Trap
e2e: getByText judul scene bentrok nama project (strict mode) -
prefix nama project dibedakan.

Verifikasi: turbo --force 21/21 (sculpt 41 + web 52 + core 664);
web build rm .next; Biome 18 file clean; boundary web=89; e2e 14/14
(sculpt 5 termasuk D182 baru, chat-slash, smoke, design-canvas,
artifact-card).

## D183 - Upload progress (Chat + Files) + kurasi skill Angelo + import plan reference-3D

Permintaan user: (1) pahami D:\download\ANGELO-3D-ENHANCEMENT-PLAN.md
untuk enhance Angelo; (2) fitur progress upload file di tab Chat +
Files (kasus: .glb 31 MB - upload terasa "diam", attach chat tak
bisa dikirim tanpa tahu penyebabnya); (3) kurasi skill Angelo -
yang tidak align dengan kebutuhan dihapus.

1. ROOT CAUSE upload: MAX_UPLOAD 10 MB + bodyLimit Fastify 12 MB →
   file 31 MB ditolak 413 SEBELUM handler (tanpa pesan ramah);
   .glb/.gltf/.sculpt tidak ada di OK_EXT → attach chat 400
   "unsupported format" (chip error lama: pesan panjang ditekan di
   chip, send terblok diam-diam saat input kosong).
2. API: MAX_UPLOAD 64 MB; bodyLimit = MAX_UPLOAD + 4 MB; OK_EXT +=
   .glb/.gltf/.sculpt (aset 3D first-class: viewer Sculpt membuka
   .glb, .sculpt = source kernel); pesan error menyertakan daftar
   baru; error size dinamis dari MAX_UPLOAD.
3. Web lib baru apps/web/src/lib/upload.ts: uploadFile XHR
   (upload.onprogress - fetch tidak punya event progress upload) +
   buildUploadQuery + mapUploadError (413 → "file too large (max
   64 MB)" English; 400 → error route; fallback generik).
4. ChatView: pickFiles pakai uploadFile + progress per lampiran
   (progress 0-100); chip ComposerAttachChips busy = spinner +
   "uploading N%" + mini bar; error = ikon warning + "upload failed"
   (pesan lengkap di tooltip title, bukan teks panjang menumpuk).
   Accept + title composer mencantumkan glb/gltf/sculpt.
5. FileTab: upload pakai uploadFile + state progres; baris
   "Upload progress" (aria-label) di atas tree: spinner + nama +
   persen + bar; toast sukses/error tetap; accept + 3D ext.
6. Kurasi skill (rule plan Appendix C.9: jangan biarkan skill
   menyuruh agent pakai fitur engine yang tak ada): HAPUS dari
   repo + binding Angelo: 3d-high-resolution-textures (UV/normal/
   mipmap), light-a-threejs-workspace (three.js; superseded direktif
   light D182), 3d-sky-background (atmosfer/panorama vs bg= flat),
   3d-ultra-realistic-water (shader), rig-modular-characters
   (Blender rig + anim; re-add saat tangga rig jadi). skills.yaml:
   bundled 12 → 9 (diagram-maker PERTAMA tetap), recommended 4 → 2.
   pretrain-roster.test + LICENSE-AUDIT disesuaikan.
7. Plan user diimpor → docs/ANGELO-3D-ENHANCEMENT-PLAN.md (63,5 KB;
   em dash dinormalisasi 33x; Appendix D rekonsiliasi: light DONE
   D182, kurasi skill, Batch 0 terlunasi). ANGELO-3D-SKILLS.md
   di-update (5 craft + 2 recommended + status menu bank).

Trap D183 (cb): edit tool menyatakan sukses tapi OK_EXT/MAX_UPLOAD
TIDAK tersimpan (hanya pesan error string yang ter-apply) → e2e
gagal "unsupported format .glb" padahal pesan allowed mencantumkan
glb - kontradiksi = tanda edit parsial; WAJIB cat file setelah edit.
e2e: route.continue() meneruskan body POST dengan benar (kecurigaan
awal salah); delay via page.route cukup untuk UI progress deterministik
(pct 0 di-set saat mulai).

Verifikasi: tsc web+api clean; unit upload 6/6; e2e upload-progress
2/2 (Files: progress row + toast + tree; Chat: chip progress + path
tertanam + chip error format); turbo + regression + boundary lihat
BATCHES.

## D184 - Vision attach + routing model vision terpisah

Permintaan user: lampiran gambar di chat jadi context NYATA (model
vision), ditangani model vision terpisah dengan konfigurasi provider
sendiri (base URL, API key, kind, nama model) - terpisah dari provider
utama, bisa di-swap panas via Settings.

1. Core blocks baru packages/core/src/provider/blocks.ts:
   ATTACH_MARKER + parseAttachedPaths (ambil path dari blok
   "[files attached via chat]" yang ditanam composer D87),
   isImagePath (png/jpg/jpeg/webp/gif; svg = vector, di-skip),
   applyImageBlocks (tempel blok ke pesan user TERAKHIR yang cocok
   persis - string content tidak berubah), loadImageBlocks (baca file,
   guard traversal/backslash/null, max 12 MB, base64 btoa; skip
   dilaporkan, bukan error fatal). InternalMessage += images?
   (field opsional - store/emit/trace/kompresi tetap teks murni).
2. Adapter: openai-compat content jadi array part
   {image_url:{url:"data:<mime>;base64,..."}}; anthropic
   {image, source:{base64}}; gemini inline_data. String tetap string
   saat tanpa gambar (jalur lama byte-identik).
3. loop.ts: blok dimuat SETIAP ada marker (config vision hanya
   mengatur ROUTING, bukan gate); ditempel setelah skills injection
   (blok persist antar iterasi tool-loop). Routing: attempts =
   visionActive ? [visionModel, model, fallback] : [model, fallback];
   attempt pertama dirutekan ke provider vision (openai-compat/
   anthropic/gemini per kind vision). visionFor? getter = swap panas.
4. runtime.ts: makeProviderFor(kind, baseUrl, apiKey) digeneralisasi;
   state vision (YUI_VISION_PROVIDER_KIND/BASE_URL/API_KEY/MODEL);
   getVisionFor() null sampai lengkap; GET/PUT settings provider +=
   blok vision (persist ke .env, null = hapus var, apiKey kosong =
   pertahankan). LoopDeps += wsRoot (root workspace absolut).
5. Uploads: sanitizeUploadName mode "any" (lampiran chat = dokumen
   ATAU gambar ATAU 3D; kind=image canvas D92 tetap khusus gambar;
   pesan allowed menyertakan format gambar). apps/api runtime boot
   membaca YUI_VISION_*.
6. Web: ChatView accept += image/png,jpeg,webp,gif; SettingsModal
   bagian "Vision model (image attachments)" (base URL, API key,
   model; kind ikut select provider utama) - PUT provider settings
   membawa blok vision.
7. E2E: mock-provider /__last (rekam 20 request terakhir: model,
   jumlah blok gambar, mime); playwright.config API env
   YUI_VISION_BASE_URL=model mock (mock-vision). Spec
   e2e/vision-attach.spec.ts: attach PNG -> kirim -> assert request
   terakhir ke mock = model mock-vision + 1 blok image/png.

Trap D184: embed lampiran = path relatif WORKSPACE
(projects/p_x/uploads/shot.png) tapi workspacePath sesi ber-project =
PROJECT ROOT -> loadImageBlocks lama double-prefix -> file dianggap
tak ada -> vision tidak aktif. Fix: kandidat resolusi ganda
(wsRoot/rel utama, workspacePath/rel fallback), LoopDeps.wsRoot
di-wire runtime. Trap sekunder: e2e gagal flaky saat file core
berubah mid-run (tsx webServer hot-reload) - rerun hijau; log output
bash kadang mangled - slice via node ke file lalu read.

Verifikasi: tsc core/api/web/contracts clean; turbo --force
7/7 (core 680|16 skip, api 84 incl upload-any 5 BARU, web 58,
sculpt 41, contracts 38, crypto 45); e2e 45/45 (8.2m) incl
vision-attach; build web fresh 44s; biome exit 0 (warning
heuristic baseline); boundary 9 besar, web=91, core=7.
## D185 - Angelo GUIT: Batch 1A+1B (plan v1.1) + import plan v1.1

Permintaan user: fokus mengembangkan kemampuan Angelo; plan v1.1
(D:\download\ANGELO-3D-ENHANCEMENT-PLAN-v1.1.md) = enhancement resmi.
v1.1 = v1.0 + section 25 (GUIT - Geometry Unity Intelligence), 26
(polygon density budgeting), 27 (urutan prioritas baru 0 -> 1A -> 1B ->
2 -> 3 -> 4A -> 4 -> 5 -> 6E -> 6 -> 7).

1. Import plan v1.1 ke docs/ANGELO-3D-ENHANCEMENT-PLAN.md (87 KB,
   em/en dash dinormalisasi 54+3, Appendix D ditulis ulang versi D185:
   light DONE D182, input vision DONE D184, kurasi skill DONE D183,
   upload 64 MB DONE D183, GUIT 1A+1B DONE batch ini, reserved anim/
   tex/uv/bone/skin tetap; model vision lokal glm-5.3-flash openai-compat,
   kredensial hanya .env lokal).
2. Core BARU packages/core/src/unity/ (internal, belum masuk package
   exports supaya bundel web tak berubah; boundary export core=7 tetap):
   - types.ts: GeometryRelationship (9 kelas plan 25.3), GeometryRole,
     GeometryBoundaryEvidence (7 sinyal 0..1 + confidence), GeometryNode,
     MeshGroup, GeometryUnityPlan, metrik (relationshipCoverage,
     intendedComponentCount, topologyValidationStatus NOT_AVAILABLE).
   - classify.ts: classifyJunction(evidence, hints) deterministik
     (aturan plan 25.4 berurutan; hint struktural menang: thinSheet/
     intentionallyOpen/detached/overlapByDesign; confidence < 0.35 ->
     UNCERTAIN dengan ALTERNATIF TERCATAT - ambigu ditampilkan, bukan
     disembunyikan; normalizeEvidence clamp 0..1, NaN -> 0).
   - planner.ts: planGeometryUnity(subjectId, nodes) - union-find node
     UNIFIED_* terhubung -> satu grup mesh (BOOLEAN_UNION multi-node /
     DIRECT_CONSTRUCTION tunggal; relasi lain KEEP_SEPARATE sendiri);
     KERNEL_MERGE_CAPABILITIES: boolean union/direct/keep-separate
     SUPPORTED, voxel remesh/surface bridge UNSUPPORTED (capability gap
     jujur); FLEXIBLE_SURFACE/OPEN_OR_SHELL PARTIAL; referensi tak
     dikenal -> unresolved junction (bukan crash); id duplikat -> error;
     laporan English memisahkan kontinuitas VISUAL vs konektivitas
     TOPOLOGIS + topology NOT_AVAILABLE.
3. Test BARU 18: unity-classify 9 (organik/mechanis/overlap/protrusi/
   hint/bukti kurang/fallback/independent/clamp) + unity-planner 9
   (fixture perencanaan RATHALOS plan 25.7: rantai organik torso-chest-
   abdomen-pelvis-neck-skull-lengan-ekor SATU grup BOOLEAN_UNION, jaw/
   teeth/eye/crest/claw/spike/wing KEEP_SEPARATE, membrane PARTIAL
   OPEN_SURFACE_ALLOWED, laporan jujur; remesh -> UNSUPPORTED; UNCERTAIN
   -> UNRESOLVED + unresolved junction; determinisme JSON identik untuk
   input acak).
4. Skill BARU packages/skills/3d-geometry-unity/SKILL.md v1.0.0
   (self-authored, MIT, 10 section plan 25.13: semantic vs mesh
   decomposition, organik, batas mekanis, embedded, membrane, tabel
   strategi merge + status kernel, inspeksi junction, klaim topologi
   4 lapis, anggaran densitas 4 tier, micro-example; kebijakan 8
   pertanyaan sebelum menulis source).
5. Wiring Angelo: skills.yaml bundled 9 -> 10 (diagram-maker tetap
   PERTAMA, 3d-geometry-unity setelah sculpt-studio); pretrain-roster
   BIND angelo += 3d-geometry-unity; PERSONA.md +2 section (Reading
   image references: vision turn, klasifikasi view, disiplin bukti
   observed/inferred/user-specified, profil stylized/realistic;
   Geometry unity before primitives: larangan default primitive-per-
   part, fusi/attach/embed/membrane, anggaran triangle by siluet).
   ANGELO-3D-SKILLS.md section 5 + baris; LICENSE-AUDIT catatan
   self-authored D185.

Trap D185: backtick di template literal .cjs (PERSONA text memuat
'3d-geometry-unity') - SyntaxError; tulis tanpa backtick/ganti string
concat. Trap lama aktif: heredoc nested quotes, CRLF join \r\n,
vitest reporter default.

Verifikasi: unity 18/18; pretrain-roster 2/2 (bundled 10 termasuk
skill baru, no em dash test lolos); turbo/biome/boundary/e2e lihat
BATCHES.
## D186 - Angelo Batch 2: manifest referensi + rencana rekonstruksi

Batch 2 plan v1.1 section 14 (urutan section 27): gambar -> rencana
terstruktur ber-uncertainty. Fondasi D184 (vision attach) + D185 (GUIT)
jadi jalurnya.

1. Core BARU packages/core/src/reference/ (internal, boundary export
   core=7 tetap):
   - types.ts: kontrak section 4 penuh - ReferenceManifest (schema 1.0,
     mode single_image/multi_view, requested/selected profile),
     ReferenceView (8 viewType, visible/occluded part lists),
     DimensionEstimate (scaleBasis user/known/estimated/unknown),
     ReferencePart (shapeHypotheses 8 primitive + relativeBounds +
     importance + evidence + confidence), ReferenceMaterial (hex,
     metal/rough 0..1, limitations), ReconstructionUncertainty (7
     reason), ReconstructionConstraint (adapted), ModelingPlan +
     PlannedPart (7 geometryStrategy, primitivePlan kernel primitive
     + purpose + estimatedBounds, refinementPriority) +
     PlannedMaterial (supportedFields flat PBR) + PlannedRenderView
     (reference_comparison/coverage_check/presentation).
   - validate.ts: manifest validator - error actionable ber-path
     (English), id duplikat, enum, hex #rrggbb, metal/rough 0..1,
     dimensi positif, bounds terbalik, cycle parent chain, referensi
     tak dikenal (parent/material/uncertainty/view<->part dua arah),
     part visible+occluded di satu view DITOLAK, skala unknown +
     dimensi konkret DITOLAK ("never presented as measured"), mode vs
     jumlah view konsisten.
   - planner.ts: planModeling deterministik - selectProfile (instruksi
     user menang; sinyal stylized/realistic styleNotes; seri ->
     heuristik bukti multi-view, default stylized konservatif dicatat
     sebagai asumsi); resolveScalePolicy (user/known terukur,
     estimated approximate, unknown -> ternormalisasi 1 m + "NOT
     measured"); strategyFor (mirrored_pair dari pasangan nama _l/_r
     atau _left/_right, boolean_composite 2+ primitif, revolve/extrude
     profile, composite/unknown -> layered_approximation + fallback
     blockout box, repeated_detail); primitivePlanFor (hipotesis
     kernel di-rank confidence; parameter hipotesis TIDAK diteruskan -
     planning metadata, builder Batch 3); refinementPriority =
     importance rank + step confidence; renderViews (per view
     referensi + hero 3/4 + coverage sisi paling tak terlihat);
     asumsi (skala, profil, uncertainty, rekonsiliasi view tanpa
     conflicting_views); unsupportedRequirements (primitif non-kernel,
     material tanpa warna dasar, limitasi material); estimated
     complexity 4 tingkat dari bobot importance x jumlah primitif.
2. Test BARU 18: reference-validate 9 (fixture valid, mode vs view,
   skala unknown, konsistensi dua arah, visible+occluded, cycle,
   referensi unknown, enum/hex/range, bounds+duplikat) +
   reference-planner 9 (profil, skala, single-image plan, multi-view
   mirrored + inferred + konflik, material jujur, fallback blockout,
   parameter tidak bocor ke parser, determinisme JSON).
3. Skill BARU 2 (self-authored, MIT, plan section 12.1/12.2):
   - 3d-reference-analysis: analisis gambar -> manifest ber-bukti
     (inventaris, klasifikasi view, dekomposisi part, disiplin skala,
     material ber-limitasi, hipotesis bentuk, evidence observed/
     inferred/user_specified, register uncertainty, kontrak output +
     validasi).
   - 3d-image-reconstruction: manifest tervalidasi -> modeling plan
     (korrespondensi view, frame Y-up/meter/anchor bottom, strategi
     per part, material flat PBR, render views, asumsi + unsupported,
     budget kompleksitas, determinisme).
4. Wiring: skills.yaml bundled 10 -> 12 (diagram-maker tetap PERTAMA);
   pretrain-roster BIND angelo += 2; PERSONA reference-reading
   diperkuat alur manifest -> plan; ANGELO-3D-SKILLS 2 baris;
   LICENSE-AUDIT catatan; PLAN-DIAGRAM-3D D186 row.

Trap D186: (co) assert head lamp fixture salah file (test bug) +
fallback primitivePlan kosong saat composite tanpa bounds -> planner
selalu emit blockout box konservatif; (cp) escape quote ganda dalam
string test -> PARSE_ERROR vitest (pakai includes tanpa escape);
trap ci (mangle output test-failure) tetap: baca file log via read.

Verifikasi: reference 18/18 + roster 2/2 (bundled 12); turbo/biome/
boundary/e2e lihat BATCHES.
## D187 - Angelo Batch 3: builder source + pola + comparison lite + report

Batch 3 plan v1.1 section 14 (reference-to-source builder) + item
sprint section 20 (pola geometri teruji, comparison minimal, report
ber-uncertainty, 2 fixture end-to-end). Pipeline lengkap Angelo kini:
gambar (D184 vision) -> manifest (D186) -> plan (D186) -> SOURCE
(D187) -> eval/GLB/PNG -> comparison -> report.

1. Core packages/core/src/reference/ bertambah (boundary core=7 tetap):
   - builder.ts: buildSculptSource(plan, {scale}) -> { source,
     warnings, partNames }. Deterministik (plan sama = source identik,
     test mengunci; format angka fixed-4 tanpa eksponen, tanpa
     Date/random). Konvensi bounds relative 0..1: x kiri->kanan,
     y BAWAH->ATAS, z depan->belakang; faktor skala dari
     resolveScalePolicy (fx=w/h, fz=d/h; lateral unknown -> warning
     jujur). Sanitasi nama part deterministik (non-ident -> _,
     digit-awal -> prefix p_, tabrakan keyword/primitif/reserved ->
     suffix _2, _3...; peta partNames dikembalikan). Urutan emisi
     topologis: parent sebelum child, counterpart mirror SETELAH
     master. Emisi per strategi: bounds -> primitif kernel dengan
     penempatan absolut; multi-primitif -> boolean union ber-baris;
     revolve/extrude tanpa profil -> fallback konservatif cyl/box +
     WARNING (tidak mengarang profil); tanpa bounds/primitivePlan ->
     blockout box bertumpuk (.on(prev, top)); mirrored_pair ->
     master normal + counterpart "master.mirror(x=1).move(dx,0,0)"
     dengan koreksi pusat bounds sendiri; repeated_detail -> instance
     tunggal + warning (jumlah repetisi tidak ada di plan). Material:
     mat color= metal= rough= alpha= name= dari estimasi manifest
     (via PlannedMaterial yang kini membawa color/metal/rough/alpha);
     tanpa warna -> warning, bukan warna karangan. Header komentar:
     generated-by, asumsi skala, daftar assumptions +
     unsupportedRequirements (artifact jujur).
   - patterns.ts: 8 pola geometri teruji (stack, radial repeat,
     linear repeat, mirrored pair, boolean fuse+subtract, revolve
     profile, extrude footprint, layered approximation) - semua
     parse+eval dilock test, angka literal, Angelo pakai sebagai
     batakan refine manual.
   - compare.ts: compareAgainstPlan (section 4.4 LITE) - skor
     proportions (rasio extents scene vs bounds rencana) dan
     componentPlacement (pusat relatif part vs rencana), skala
     0..100; silhouette/majorGeometry/details/colorAndMaterial
     DITANDAI unavailable, TIDAK difabrikasi jadi nol; rekomendasi
     pass/refine/manual_review dari skor terburuk.
   - report.ts: buildReport(plan, build, evaluation, comparison) ->
     laporan English ber-uncertainty (statistik evaluasi, skor NYATA,
     unavailable eksplisit, asumsi, warning builder, kebutuhan
     unsupported, next action).
   - types.ts: PlannedMaterial += color/metal/rough/alpha (data flow
     estimasi flat-PBR dari manifest ke builder); planner mengisinya.
2. Test BARU 14: reference-builder 11 (determinisme source, parse
   bersih + eval mesh nyata (tinggi scene 0.35 m lamp; mirror pair
   robot simetris pusat scene 0.6 m; head boolean union multi-baris;
   sanitasi nama; parent sebelum child; warning revolve fallback +
   rasio lateral unknown; plan kosong -> error) + 8 pola parse+eval)
   + reference-e2e 3 (fixture stylized lamp + realistic robot:
   manifest -> validate -> plan -> build -> parse -> eval -> GLB
   (magic glTF) + PNG (signature) -> comparison -> report; pipeline
   deterministik end-to-end: source + PNG + GLB byte-identical).
   Fixture bersama __tests__/fixtures/reference.ts (lamp + robot,
   kini dengan relativeBounds).
3. Skill BARU 2 (self-authored, MIT, plan section 12.3/12.4):
   - 3d-geometry-planning: plan -> urutan build (critical-first,
     vocabulary kernel, dimensi dari skala, .on vs .move, mirror/
     repeat, pivot/parent, mat, budget kompleksitas, determinisme).
   - 3d-advanced-modeling: craft lanjutan (komposisi, boolean
     terencana, profil revolve/extrude 6-12 titik, repeat/mirror
     sadar-desain, panel berlapis skala nyata, detail mekanis,
     disiplin proporsi, simplifikasi, tabel operasi unsupported +
     alternatif aman: bevel -> wedge cut dsb.).
4. Wiring: skills.yaml bundled 12 -> 14 (diagram-maker PERTAMA);
   pretrain-roster BIND += 2; PERSONA: alur plan -> builder
   deterministik + refine manual dengan disiplin planning/advanced;
   ANGELO-3D-SKILLS 2 baris; LICENSE-AUDIT; PLAN-DIAGRAM-3D D187.

Trap D187: (cq) self-reference .on(nama_sendiri) di pola layered
(parser: part belum terevaluasi) -> pola layered pakai .move absolut;
(cr) asersi simetri mirror salah pusat (koreksi dx menempatkan di
bounds sendiri, simetri terhadap PUSAT SCENE bukan origin); (cs)
grep nama dengan pemenggalan baris (PERSONA wrap) -> verifikasi via
sed konteks, bukan grep kata.

Verifikasi: builder 11/11 + e2e 3/3 + roster 2/2 (bundled 14);
turbo/biome/boundary/e2e web lihat BATCHES.
## D188 - Angelo pipeline tuntas: tool asset3d_reconstruct + skill DoD loop

Jembatan eksekusi terakhir pipeline reference-to-3D (section 22 DoD):
modul reference D186-D187 kini BISA DIPANGGIL persona, bukan hanya
library internal.

1. Tool BARU packages/core/src/tools/reference-tools.ts:
   asset3d_reconstruct (registerReferenceTools; dipasang runtime.ts
   setelah registerSculptTools). Input: manifest JSON (skill
   3d-reference-analysis) + path .sculpt opsional. Proses: JSON parse
   (error ramah) -> validateManifest (invalid -> isError + maks 12
   error path-scoped English, TIDAK lanjut setengah jalan) ->
   planModeling -> resolveScalePolicy -> buildSculptSource -> tulis
   file via safeProjectPath (prefix assets/code/docs/reports dijaga
   approvalPolicy, ekstensi .sculpt dijaga). Output: referenceId,
   profile, complexity, parts, primitives, scale (heightM, normalized,
   assumption), assumptions, warnings, partNames, source, savedPath,
   note alur lanjutan (refine -> inspect -> eval).
2. Wiring: Angelo toolsets.yaml += asset3d_reconstruct; persona-roster
   test D175 diperluas (toolset + registry). Skill 3d-image-
   reconstruction += section "Executing the loop": submit manifest ke
   tool, refine manual, asset3d_inspect SEBELUM asset3d_eval, render
   multi-angle, rekomendasi report (pass/refine/manual_review) =
   quality gate (jangan deliver pada refine tanpa iterasi; manual_review
   butuh input manusia).
3. Test BARU 6 (reference-tools.test.ts): manifest valid -> source +
   summary; invalid -> daftar error actionable; bukan-JSON -> error
   jelas; path valid -> file tertulis identik (mirror pair di dalam);
   path non-.sculpt ditolak; determinisme output tool.
4. Status DoD section 22 pasca-D188: submit gambar 1/banyak DONE
   (D184), klasifikasi view + uncertainty DONE (skill), manifest DONE
   (D186), evidence 3 jenis DONE, profil DONE, plan part-based DONE,
   builder hanya sintaks kernel DONE (D187), inspect-sebelum-eval +
   eval outputs + render multi-angle DONE (skill loop + tools D173),
   comparison lite DONE (proporsi/placement; pixel silhouette =
   Batch 5, TIDAK difabrikasi), refinement prioritas DONE (report),
   quality gate lite DONE (rekomendasi), paket akhir (source+GLB+PNG+
   facts+report) DONE via tools. Sisa gap = kerja kernel Batch 4
   (fixture keandalan + warning severity) dan Batch 5 (comparison
   visual penuh) - bukan kebutuhan pipeline Angelo hari ini.

Trap D188: (ct) API test tool = registry.dispatch + ctx() helper +
resetRegistryForTests (bukan tool.invoke; pattern sculpt-tools.test).

Verifikasi: reference-tools 6/6 + persona-roster 8/8; turbo/biome/
boundary/e2e lihat BATCHES.
## D189 - Composer baseline lurus + expertise Angelo artists

1. Fix UI (laporan user): di tab Chat, baseline textarea tidak lurus
   dengan tombol attach/send kiri-kanan. Akar: form flex items-end +
   textarea min-h-10 (40px) vs tombol size-[34px] (34px) - ikon
   turun ~4px di bawah baseline teks. Fix: form jadi items-center
   (pola composer ala Slack: tombol tetap center saat textarea
   multi-baris). Verifikasi dbg spec (dihapus setelah dipakai):
   center teks 654 vs tombol 657/657 (delta 3px dari autosize
   scroll, single-row presisi).
2. Persona Angelo (ubah user): expertise 3d-assets -> artists. Field
   free-form (tanpa enum), kini konsisten dengan memory.domain
   artists yang sudah ada. 24 test persona (roster/rename/custom/
   growth) hijau. Reformat baris expressions oleh editor = YAML
   ekuivalen.

Trap D189: (cv) dbg spec e2e: project harus dibuat via API POST dulu
(nama unik), nama tombol persona = nama display "Angelo Yui" (bukan
"Angelo"), proyek playwright default tanpa nama project filter
(jangan --project=chromium).
## D190 - Batch 4A + 4 (plan v1.1): diagnostik topologi + quality gate + FIX kernel revolve/torus

Batch 4A + Batch 4 sesuai urutan section 27 (setelah Batch 3 D187).
BONUS BESAR: Batch 4A menemukan BUG KERNEL NYATA (revolve).

1. FIX KERNEL (BUG NYATA, ditemukan fixture genus torus): manifold-3d v4
   signature revolve(polygons, quality, revolveDegrees) - arg 2 =
   CircularQuality (number = jumlah segmen), arg 3 = derajat sweep.
   Kernel lama memanggil revolve(prof, 360, seg): quality=360, sweep=seg
   derajat. AKIBAT: torus(R, r) hanya tersapu `seg` derajat (bukan
   torus penuh; wedge dengan cap datar, genus 0, volume jauh salah),
   revolve(pts, deg, seg) menyapu `seg` derajat (bukan `deg`). Fix:
   torus -> revolve(prof, seg, 360); revolve -> revolve(cs, seg, deg).
   Torus kini genus 1, volume 2*pi^2*R*r^2 benar. Semua source torus/
   revolve lama kini menghasilkan geometri BENAR sesuai kontrak DSL
   (output lama salah - output berubah, ini bug fix; determinisme
   dipertahankan).
2. Batch 4A (topologi): eval.ts PartResult += components (decompose),
   genus (manifold), guarded untuk part kosong/error (null = tidak
   dihitung, BUKAN 0). facts.ts per part += topology {components,
   watertight (by-construction saat status NoError, diungkap jujur),
   genus, degenerateTris (countDegenerateTris murni: area nol/NaN),
   selfIntersections: NOT_AVAILABLE, seams: NOT_AVAILABLE} - inspect
   tool otomatis dapat diagnostik ini.
3. Batch 4 (severity + gate): quality.ts BARU - qualityReport(res):
   gate pass/review/fail. CRITICAL (blokir PASS): part kosong, status
   error, components > 1 (terputus), scene tanpa part. WARNING: span
   > 100 m, degenerate tris, bbox overlap tanpa parent link, metrik
   topologi tak tersedia. Junction bbox-level: overlap / gap <= 0.25 m
   (deterministik, diurut nama; gap = approx bbox, BUKAN jarak
   permukaan - dinyatakan di notes). notes kejujuran eksplisit.
4. Integrasi: asset3d_eval += quality/criticalIssues/junctions + note
   FAIL; report.ts (reference) += kernel quality gate: comparison pass
   + kernel fail -> manual_review (BLOKIR, plan section 11), review ->
   refine; ReconstructionReport += kernelGate. Skill BARU 3d-quality-
   control (section 12.5, bundled 15, self-authored MIT). pretrain
   roster BIND +=. PERSONA.md += section gate.
5. Test: quality.test.ts BARU 14 (Batch 4A: primitif genus/ watertight,
   union fuse vs terputus, nested cavity, part kosong; section 8.2:
   coplanar, near-zero thickness, tangential, scale 1000:1, repeated
   boolean, determinisme mesh+topologi+GLB byte-identical; junction
   gap/overlap/parent-link; countDegenerateTris murni; parse error
   English). reference-e2e += 2 (gate blokir PASS; pass tetap pass bila
   gate pass). sculpt-tools += 2 (quality FAIL terputus; bersih =
   pass). Normalisasi em dash di string runtime lama+baru (warning
   eval, note eval; komentar kode dibiarkan sesuai konvensi repo).

Trap D190: (cw) vitest assert string em dash - string runtime kernel
memakai em dash sejak D173 (lolos karena test tak pernah assert persis;
roster hanya cek SKILL.md); (cx) edit multi-lokasi di test file yang
menutup test di tengah - selalu tampilkan section pasca-edit; (cy)
grep unicode via bash ter-mangle (0 palsu) - pakai node -e untuk cek
em dash; (cz) manfaat: assert deterministik TIDAK sama dengan assert
benar - fixture genus adalah yang membuka bug revolve 48 derajat.

Verifikasi: sculpt 42+15 (quality + sculpt/lights); reference-e2e 5;
sculpt-tools 12; pretrain roster 2; turbo/biome/boundary/build/e2e
lihat BATCHES.
## D191 - Upgrade v1.2: reference accuracy + performance (klasifikasi C0-C4, jalur cepat, placement permukaan, kamera referensi)

Spec: docs/ANGELO-REFERENCE-ACCURACY-PERFORMANCE-UPGRADE-v1.2.md (diimpor
sanitized dari D:/download, 0 em dash). Dua failure yang dijawab: (1) mascot
putih + mata hitam terbalik jadi badan hitam + tonjolan putih di atas kepala;
(2) aset sederhana memakan waktu/tool call berlebih. Prinsip inti: spend
complexity only where the reference requires it.

1. types.ts: manifest += opsional parts[].imageRegion {u,v,w,h,angleDeg?}
   (u,v = pusat; RELATIF bbox objek, v BAWAH->ATAS menyamai kernel Y-up;
   tahan crop/margin) + object.dominantColorHex; ModelingPlan +=
   primaryCamera {az,el,basis} + findings[] + complexityClass C0-C4 +
   route fast/structured/advanced + routeReason + maxRefinements;
   PlannedPrimitive += flattenScale {x,y,z}. Semua opsional (backward
   kompatibel; schemaVersion tetap 1.0).
2. classify.ts BARU: classifyComplexity dari SINYAL STRUKTURAL (jumlah
   part/material, pasangan mirror, multi-view, kata organic di
   semanticType/notes - BUKAN kata user semata; organic = minimal C3).
   Budget refinement: C0=1 C1=2 C2=3 C3=4 C4=6. colorRoleFindings:
   warna part TERBESAR (volume bounds) vs dominantColorHex, jarak RGB
   ternormalisasi > 0.55 -> finding (failure mascot terbalik kini
   TERDETEKSI, bukan lolos senyap); dominantColorHex absen -> finding
   minta diisi. Finding TIDAK memblokir (anti false positive), muncul
   di plan + report + tool output.
3. placement.ts BARU (kalibrasi Batch 2): viewTypeCamera (front az=0
   el=10; 3q 35/18; side 90/10; rear 180/10; top 35/80) - render PERTAMA
   mencocokkan view referensi, bukan hero default. cameraDirection +
   placeOnSphere: fitur imageRegion diposisikan DI PERMUKAAN sphere
   menghadap kamera (embed <= 18% R), image-space height TIDAK
   ditafsir world-Y; hemisphere kamera dijaga (fitur tidak pernah
   melesat ke puncak). surfaceFeatureGeom: bounds + flattenScale
   KONSISTEN (scale_i = boundsSize_i/max; ellipsoid pipih di sumbu
   arah kamera). BUG teratasi saat menulis: up = fwd x right (bukan
   right x fwd - hasil terbalik ke bawah). Kontrak bottom-anchor
   sphere terdokumentasi: pusat y = min.y + R.
4. planner.ts: classify + applySurfacePlacement (jalur fast saja;
   fitur volume <= 30% body + imageRegion + body sphere terbesar ->
   bounds/flattenScale di-OVERRIDE dengan math placement + note
   English); renderViewsFor(route): fast = SATU render (presentation/
   coverage hanya structured/advanced - render budget section 8.5);
   plan baru membawa complexityClass/route/routeReason/maxRefinements/
   findings/primaryCamera.
5. builder.ts: render pakai plan.primaryCamera (fixture lamp kini
   az=0 el=10); sphere dengan flattenScale -> sphere(r).scale(x=,y=,z=)
   (extent 2r*scale mengisi bounds tepat; y-scale=1 jaga anchoring).
6. report.ts: baris route/class/budget + primaryCamera; StageTimings
   opsional (validateMs/planMs/buildMs/writeMs/modelLatencyMs - hanya
   tool output, TIDAK pernah masuk artefak deterministik); saran
   reparasi TERARAH (section 9.3: perbaiki HANYA properti yang salah,
   material swap tanpa regenerasi; kernel fail dulu sebelum visual).
7. reference-tools.ts: timings per-stage di output (performance.now);
   += complexityClass/route/routeReason/maxRefinements/findings/
   primaryCamera. Determinisme TOOL diuji dengan timingsMs dikecualikan.
8. patterns.ts: + mascotPattern (mata ellipsoid pipih di muka depan;
   Benchmark A) + simplePropPattern (C1 botol); GEOMETRY_PATTERNS kini
   10 (>= 5 tetap). Fixture mascotManifest BARU (Benchmark A lengkap:
   dominantColorHex putih, imageRegion mata, bounds, material putih/
   hitam benar).
9. Skills: 3d-reference-analysis += Stage C dominant color rules +
   imageRegion (v bottom-up) + must-not swap body/feature color &
   image-height ke world-Y; 3d-image-reconstruction += routing C0-C4 +
   render view pertama = kamera referensi + budget iterasi + targeted
   repair (must-not: regenerasi aset utk satu material/transform;
   bury critical failure setelah budget habis).
10. validate.ts: imageRegion 0..1 + angleDeg finite + dominantColorHex
    #rrggbb (path-based English).

Test: reference-classify.test.ts BARU 12 (C0/C1/C2/C3/C4, organic naik
kelas, multi-view, budget, determinisme, colorRole 4 kasus +
colorDistance) + reference-placement.test.ts BARU 12 (preset kamera,
arah +Z front, mata di muka depan BUKAN puncak, simetri mirror,
kamera side pindah sumbu, embed menempel, kontrak bounds+scale,
sumbu pipih ikut kamera) + reference-e2e.test.ts += Benchmark A
end-to-end (mata z > body z + 20%, eye top <= body top, mirror
simetris 4 desimal, mata pipih depth < width*0.75, kamera az=0, 1
render view, genus 0, warna linear benar, route fast C1 budget 2,
tanpa finding peran warna, deterministik) + planner (lamp fast =
tanpa presentation; primaryCamera front) + tools determinisme
strip timings. Core 122 file / 765 test hijau; sculpt 57 hijau;
turbo typecheck 7/7; biome 0; boundary export core=7.

Trap D191: (da) up vector cross product fwd x right, bukan right x
fwd (v=0.8 malah turun ke bawah - gejala: test v tinggi gagal,
kamera side nyaris benar karena up ikut tertukar tanda); (db) warna
ResolvedMat LINEAR (sRGB^2.2: #f5f5f0 -> 0.913, bukan 0.961) -
assert pakai nilai linear atau ambang relasi; (dc) warna gelap
dekat SEMUA warna jenuh dalam jarak RGB 0.55 (hitam 0.1 vs biru
murni = 0.526) - fixture 'dominan tak cocok' harus warna terang
berjarak jauh dari dua-duanya (#ff8000); (dd) PartResult pakai
volume (bukan volumeM3 - itu bentuk serialisasi facts.json); (de)
tambahkan field WAJIB ke interface = semua fixture plan minimal
test builder harus ikut diberi field itu (TS2740 massal; fixture
minimal + primaryCamera/findings/dsb).

Status lintas batch: Batch 0 recon + Batch 1 (spec referensi + warna)
+ Batch 2 (kalibrasi kamera + placement) + Batch 3 (classifier +
router) + sebagian Batch 4 (2 resep pattern; library resep penuh
menyusul sesuai kebutuhan) + Batch 5 (timings stage di tool; p50/
p90/p95 agregat benchmark menyusul) + sebagian Batch 7 (saran
reparasi terarah + early stopping budget di plan; comparison pixel
penuh masih menyusul - keputusan segmentasi). Jalur cepat mengurangi
render: lamp 3 render -> 1.

Verifikasi penuh: core 765 PASS, sculpt 57 PASS, turbo 7/7, biome 0,
boundary 7. e2e browser tidak disentuh (pipeline headless; sculpt
spec 5/5 dari D182 tetap).
## D192 - Upgrade v1.2 lanjutan: siluet camera-matched + cache rekonstruksi + benchmark agregat + Benchmark C + design review TIER 2

Eksekusi 4 item urutan rekomendasi pasca-D191 (sanction user: eksekusi,
commit lokal). Keputusan segmentasi pixel DIBUKUKAN: analisis piksel
dilakukan pada RENDER model dengan background kontras (pemanggil
mengendalikan background; render validasi wajib warna kontras seperti
#ff00ff); pembanding sisi referensi tetap level fitur ter-annotasi
manifest. Alasan: foto nyata membawa lighting/proyeksi/antialiasing
beda (spec 10.1 melarang pura-pura pixel-perfect) - pipeline tidak
menyimpan citra referensi, hanya manifest. Ekspektasi siluet =
proyeksi PERSPEKTIF vertex mesh dengan matematika kamera IDENTIK
renderScene (auto-framing bbox, fovY 32 deg, gap 0.1) lalu di-clamp
ke frame (rasterizer memotong segitiga di tepi; sudut kubus bisa
keluar fov walau bounding-sphere masuk). Ini regression net rantai
visual (kelas bug kanvas polos D177, framing salah, kamera tak
cocok) + validasi simetri visual pasangan mirror.

1. cache.ts BARU (Batch 6): key = sha256 JSON KANONIK manifest
   (kunci terurut rekursif, field undefined dibuang; urutan properti
   JSON beda = key sama; satu field beda = key beda = invalidasi by
   content). LRU sederhana (default 64) + statistik hits/misses/
   evictions. Menyimpan plan + skala + hasil build; validasi kontrak
   TETAP dijalankan tiap panggilan (manifest invalid ditolak walau
   manifest valid pernah di-cache). Per-proses, tidak pernah ke disk.
2. reference-tools.ts: cache dipasang di tool (hit = plan+source
   reuse; output += cache {hit, hits, misses, evictions, entries} +
   cacheNote English). Test determinisme kini strip timingsMs +
   cache + cacheNote (stat kumulatif memang non-deterministik
   terhadap urutan panggilan; artefak tetap diuji byte-per-byte).
   Test baru: panggilan kedua = HIT (hits=1 misses=1), manifest
   invalid tetap DITOLAK, satu field beda = MISS, urutan properti
   dibalik = HIT.
3. compare.ts (Batch 7): analyzeSilhouette(png, backgroundColorHex)
   - decode PNG (export BARU decodePngRgb dari @yuika/sculpt;
   jalur ./web tetap bebas zlib), mask = selisih jumlah kanal > 60,
   metrik coverage/aspect/bbox/center/mirrorSymmetry (IoU terhadap
   axis tengah bbox). projectedSilhouetteBBox(parts, az, el, w, h)
   = proyeksi vertex + clamp frame. compareAgainstPlan += param
   opsional render {png, backgroundColor, camera} -> metrik
   "silhouette" (skor aspek log-space, toleransi 1.6x) + metrik
   "symmetry" bila ada pasangan mirror (< 0.9 -> issue). Kanvas
   polos = skor 0 + issue (bukan unavailable). Tanpa render ->
   unavailable jujur.
4. report.ts: saran reparasi siluet (render ulang kamera referensi
   background kontras; kanvas polos = masalah kamera/renderer BUKAN
   geometri) + simetri (fix offset pasangan mirror saja).
5. Fixture kettleManifest BARU (Benchmark C spec 11.3: ketel mekanis,
   5 part body/lid/hinge/handle/spout, 4 material, tanpa organic
   hint - hati-hati substring: hindari kata scale/fin/finish di
   semanticType/notes) -> C2 structured, budget 3, constraint
   c_separate jangan fuse.
6. e2e: test Benchmark A + siluet (skor >= 80, simetri >= 90, az=0,
   unavailable tanpa silhouette, PNG kontras byte-identical) + test
   Benchmark C (C2 structured, 5 part terpisah di mesh + source
   per-statement, material region benar per part, tanpa finding
   peran warna, renderViews >= 3 dengan presentation, siluet >= 60,
   deterministik).
7. scripts/reference-benchmark.mts BARU + npm run ref:bench (Batch 5,
   section 13.3): 2 skenario x N run (default 20, warmup 2), jalur
   DINGIN (komputasi penuh) vs HANGAT (cache hit), agregat p50/p90/
   p95/mean per stage, hit rate, determinisme, 1 pass kualitas
   (eval + render kontras + siluet + gate). Gerbang opsional
   --target-warm-p95 (default off = informational; target PROVISIONAL,
   mesin berbeda tidak dibandingkan).
8. docs/DESIGN-KERNEL-TIER2.md BARU: design review bevel (Opsi B
   chamfer terbatas via shell boolean, box/cyl axis-aligned dulu),
   UV/texture (fase 1 UV planar + TEXCOORD_0 di GLB, fase 2 tekstur
   prosedural), rig ladder (Opsi A joint graph metadata + ekspor
   node GLB; skinning kernel DITUNDA). Daftar keputusan eksplisit
   untuk product owner. TIER 3 tetap ditolak.
9. Skill 3d-image-reconstruction: loop += cache info + langkah
   silhouette check (render kamera referensi background kontras;
   kanvas polos = masalah kamera dulu; JANGAN banding piksel mentah
   ke foto) + must-not claim pixel-level similarity ke foto.

Bukti benchmark (mesin dev, node v24.13.0, 20 run, 2 warmup,
PROVISIONAL):
- Benchmark A mascot (C1 fast): cold p95 TOTAL 0.79 ms (validate
  0.19 / plan 0.46 / build 0.16); warm p95 TOTAL 0.31 ms; cache hit
  rate 95.5%; determinisme PASS; siluet 100/100; gate pass.
- Benchmark C kettle (C2 structured): cold p95 TOTAL 0.35 ms; warm
  p95 0.65 ms; siluet 100/100; gate pass; 5 part terpisah.
- Kesimpulan jujur: inti deterministik pipeline SUB-MILIDETIK;
  latensi nyata end-to-end didominasi panggilan model vision
  (Stage A-D, dilaporkan terpisah sebagai modelLatencyMs) - angka
  ini menempatkan optimasi lanjutan pada jalur model, bukan kernel.

Trap D192: (df) stat cache kumulatif membuat determinisme tool
gagal bila tidak di-strip (hits naik antar panggilan) - strip
cache + cacheNote + resetSharedReferenceCache di beforeEach;
(dg) reconstructionConstraint butuh id/description/appliesToPartIds/
source (string polos ditolak validator); (dh) proyeksi ekspektasi
HARUS di-clamp ke frame (sudut kubus keluar fov walau bounding-
sphere masuk; rasterizer memotong di tepi); (di) auto-framing
menaruh mata di luar jangkauan 'vertex di belakang kamera' - kasus
itu jalur defensif, jangan dipaksakan di test; (dj) fixture
dominan-tidak-cocok perlu warna TERANG berjarak jauh dari bg DAN
objek (bg magenta #ff00ff: putih & gelap dua-duanya kontras; jangan
pakai bg dekat warna objek).

Ritual: core 124 file / 772 test hijau; sculpt 57 hijau; turbo
typecheck 7/7; biome 0; boundary export core=7. ref:bench PASSED.
## D193 - Upgrade v1.2: library resep deterministik lengkap (spec 7.3, 11 resep) + kalibrasi ulang anchoring

Lanjutan antrean D192+ (sanction: lanjutkan; commit lokal, tanpa
push). Item yang bisa dieksekusi tanpa keputusan design: recipe
library C0/C1 (spec section 7.3 + Batch 4 + Batch 6 "reuse
deterministic recipes"). 11 resep persis daftar spec + metadata
lengkap: requiredParams, primitiveTypes, materialAssignments,
coordinateConvention, cameraPreset, complexityClass,
expectedBudget {parts, minTris}, validationRules, knownLimitations,
recipeVersion 1.0.

1. patterns.ts: 8 fungsi resep BARU (sphereWithMouth,
   sphereWithFace, cubeWithButtons, stylizedHead, lowPolyTree,
   table, chair, bottle, container = 9 fungsi; cylinder_with_cap
   reuse simplePropPattern; sphere_with_eyes reuse mascotPattern) +
   interface RecipeSpec + RECIPES (11, urutan = daftar spec 7.3).
   GEOMETRY_PATTERNS kini 20 (8 struktural + 12 baru/lama C0/C1) -
   test loop lama otomatis memvalidasi parse+eval semuanya.
2. Test BARU reference-recipes.test.ts (19 test): daftar id =
   daftar spec PERSIS; tiap resep parse+eval, budget parts/tris
   terukur, volume > 0, determinisme 2x; kontrak per resep: mulut
   di bawah mata & fitur +Z (sphere family), tombol tertanam muka
   depan, 4 kaki simetris x & z berdiri di lantai, tutup container
   TERPISAH + footprint > shell + rongga (vol < 0.2), tutup botol
   menyentuh leher + radius > leher, tajuk menyentuh batang,
   kamera front az=0 untuk sphere family.
3. Skill 3d-image-reconstruction: section 4 += "Recipe reuse
   first" (mulai dari resep bila bentuk cocok; bukti referensi
   menimpa parameter; resep = starting point, bukan output kaku).

Kalibrasi ulang anchoring (bukti probe, bukan asumsi):
- cyl BOTTOM-anchored (y 0..h) - catatan lama "cyl centered" pada
  known issue D191 BERLAKU untuk kasus fixture kettle tertentu,
  bukan semantik umum; resep tree/table/chair/bottle dikoreksi
  (batang tanpa move berdiri di 0; kaki tanpa offset-y; tutup
  botol move(0, 0.78, 0)).
- .repeat arg posisional kedua = r (RADIAL), bukan dx: pola
  `.repeat(2, 1.04, 0, 0)` diametapi radial (kaki terlempar radius
  1.04 + terangkat). Resep memakai NAMED args `.repeat(n=2,
  dx=1.04)` - eksplisit dan kebal trap.
- revolve profil = poligon AUTO-CLOSED: profil flask awal (lip
  melebar di atas) membuat closing edge MEMOTONG edge leher tepat
  di y=0.622 -> loop atas lenyap oleh fill rule (bbox terpotong
  0.78 -> 0.622). Profil baru monotone mengecil di atas; klausul
  validasi "simple polygon" masuk validationRules resep bottle.
- telinga kepala stylized melayang DI DALAM sphere (posisi lama
  sepenuhnya di bawah permukaan; invisible) - dipindah keluar.

Trap D193: (dk) arg kedua .repeat posisional = r radial - gunakan
named dx; (dl) profil revolve self-intersecting gagal SENYAP
(loop atas hilang, volume/tris turun, tanpa error) - validasi
bbox profil vs ekspektasi; (dm) chain operator di baris baru
(`  .repeat(...)`) bukan statement sah parser - satu baris atau
named args; (dn) PartResult pakai bboxMin/bboxMax (bukan
bounds.min/max) - 6 test sempat TypeError undefined.

Ritual: core 125 file / 803 test PASS (+19); turbo typecheck 7/7;
biome 0; boundary 9/web=91/core=7. Probe terukur: 11 resep
parse+eval sehat (tris 36-1548, volume > 0 semua).
## D194 - Batch 7 tuntas: loop reparasi terarah otomatis + early stopping + checkpoint best-known-good

Item mekanis terakhir dari daftar D193+ (spec section 9 + Batch 7
sisa; dua ceklis akhir: "Add early stopping" + "Keep a
best-known-good source checkpoint"). Eksekusi tanpa keputusan
design. Lihat PLAN-DIAGRAM-3D D194 untuk detail.

1. NEW packages/core/src/reference/refine.ts: refineReconstruction
   - tiap iterasi = SATU reparasi terarah (section 9.3):
     assign-dominant-color (material part terbesar membawa warna
     dominan manifest; hanya properti color), align-mirrored-pair
     (bounds counterpart = mirror master tentang sumbu x scene;
     "counterpart stays a mirror, never a re-planned part"),
     snap-to-contact (part ber-parent-link digeser menutup gap
     sambungan bbox).
   - bukti tiap iterasi diperoleh in-process: parse -> eval ->
     render kontras #ff00ff -> compare (regenerasi net D192).
   - acceptance = sinyal TARGET reparasi membaik + guard tak
     memburuk (gate kernel, recommendation, color role, jumlah gap
     parent-linked). Skor metrik comparison SENGAJA bukan guard:
     metrik self-referential (rencana vs emisi rencana yang sama),
     normalisasi relatif scene bisa turun-naik tanpa regresi nyata
     (bukti: snap tutup kettle menurunkan componentPlacement
     84->80 padahal reparasinya benar).
   - early stopping (9.2): berhenti saat allGood; budget =
     plan.maxRefinements per kelas C0-C4; budget habis DIBEDAKAN
     dari tak-ada-reparasi (probe nextRepair saat budget 0) dan
     kegagalan tersisa WAJIB dilaporkan di remainingIssues +
     catch-all jujur (gate != pass / recommendation != pass
     dilaporkan eksplisit walau tak ada "issue" spesifik).
   - checkpoint best-known-good: reparasi ditolak -> state kembali
     ke kondisi diterima terakhir; input plan/build tak pernah
     dimutasi (loop bekerja pada salinan structuredClone).
   - deterministik: tanpa timestamp/RNG; manifest sama = summary
     identik (test 2x run).
2. Tool asset3d_reconstruct menjalankan loop pasca-build: output +
   refinement {iterations, stoppedReason, repairsApplied,
   bestKnownGood, remainingIssues}; cache kini menyimpan hasil
   TERBAIK post-loop + summary (summary = fungsi murni konten
   manifest; cache-hit = fresh-compute identik; validasi tetap
   tiap panggilan). timingsMs + refineMs (distrtrip oleh test
   determinisme). CachedReconstruction +field refinement (trap de:
   semua fixture cache test diberi field).
3. Test: reference-refine.test.ts 7 test (early stop bersih 0
   iterasi; color role swap mascot; mirror wheel_r robot; snap lid
   kettle + guard no-regresi; budget 1 = budget-exhausted + sisa
   dilaporkan; input tak termutasi; determinisme 2x) +
   reference-tools 2 test D194 (loop di tool + cache-hit identik;
   manifest bersih 0 iterasi + strip determinisme). Core 126 file
   / 812 test PASS.
4. Skill 3d-image-reconstruction section 10 += "Automatic targeted
   repair loop (D194)": perilaku loop, cara baca refinement block,
   remainingIssues tak boleh dikubur; lanjutkan refine manual dari
   source yang dikembalikan (jangan ulangi yang sudah difix loop).

Trap D194: (do) skenario test color MASCOT: jarak warna #8a8f94
vs #f5f5f0 hanya 0.394 < threshold 0.55 (hitung ulang jangan
mental-math; pakai #1a1a1a utk melewati ambang); (dp) pasangan
mirror kecil (mata mascot) TIDAK menurunkan symmetry di bawah 90
(area mask terlalu kecil) - skenario mirror pakai part BESAR
(wheel robot); (dq) sumbu mirror = pusat bbox scene plan, BUKAN
0.5 - asersi harus menghitung axis dari plan final; (dr) acceptance
berbasis minScore menolak reparasi yang benar (metrik
self-referential turun oleh artefak normalisasi) - acceptance
harus berbasis sinyal target + guard; (ds) field refinement baru
di CachedReconstruction = semua entry cache test butuh field.

Ritual: core 126 file / 812 test (+9); turbo typecheck 7/7; biome 0
(8 infos); boundary 9/web=91/core=7. Probe: robot mirror accepted
(symmetry 87->100), kettle snap handle+lid accepted (gap 32.9mm +
16.8mm tertutup), mascot color-swap accepted, clean manifest 0
iterasi.
## D195 - TIER 2 fase 1: UV planar + TEXCOORD_0 di GLB (keputusan design review: ketiganya disetujui)

Product owner menyetujui KETIGA item design review TIER 2 (bevel,
UV, joint graph) dengan urutan rekomendasi section 4: UV -> joint
graph -> chamfer. D195 = item 1.

1. NEW packages/sculpt/src/uv.ts: planarUvs() murni deterministik -
   proyeksi planar per part: sumbu dominan (extent bbox terbesar,
   tie-break indeks terkecil) jadi normal bidang; dua sumbu sisa
   dipetakan u/v 0..1 ter-normalisasi bbox part; extent degenerate
   (<1e-9, sheet) -> koordinat 0.5 (bukan NaN); clamp defensif
   [0,1]; konvensi v bottom-up terdokumentasi di modul.
2. glb.ts: tiap primitive mesh membawa TEXCOORD_0 (accessor VEC2
   float32, count = vertex count; min/max tak wajib spec,
   dilewati). Tanpa tekstur bitmap - material tetap faktor PBR
   flat; kata grammar tex/uv TETAP reserved. Aset kini
   texture-ready: viewer eksternal (three/Sketchfab/Blender/plugin
   3D Figma) bisa menempel tekstur tanpa unwrap ulang.
3. facts.ts: SceneFacts + field uv: "planar" (kontrak eksplisit
   mode UV di file).
4. Test: uv.test.ts 5 (tie-break axis; proyeksi u/v dari dua sumbu
   sisa; silinder axis y semua nilai [0,1]; degenerate 0.5;
   determinisme 2x) + sculpt.test: accessor 6->9 + TEXCOORD_0
   assertion + BIN chunk read UV (0,0)/(1,1) + facts.uv. Sculpt 4
   file / 63 test PASS; core reference 36 test PASS.
5. Skill 3d-advanced-modeling section 10 + 3d-quality-control
   section 5: kejujuran baru - TEXCOORD_0 planar ada & stabil,
   TIDAK ada bitmap; painting/baking = tool eksternal, bukan
   kernel.
6. apps/web viewer.ts literal facts + uv: planar (trap de).

Trap D195: (dt) urutan alokasi bufferView (pos, idx, uv) WAJIB
identik dengan urutan penulisan BIN - tulis (pos, uv, idx) membuat
UV tertulis di region indeks, dibaca sebagai float denormal TANPA
error (probe: 8.4e-45); (du) sudut box(1,1,1) = x/z TERPUSAT
[-0.5,0.5] (hanya y bottom-anchored 0..1) - asersi sudut jangan
asumsikan [0,1]; (dv) ParseResult tak punya field error - pakai
issues[0].message.

Ritual: turbo typecheck 7/7; biome 0; boundary 9/web=91/core=7;
sculpt 63 test; core 36 reference+tool test.
## D196 - TIER 2 item 2: joint graph metadata (plan + GLB node, tanpa deform)

Opsi A design review: rig = DATA GRAPH, bukan deformasi kernel.
Tanggung jawab animasi tetap di runtime host.

1. Kernel sculpt (packages/sculpt/src):
   - model.ts: JointDef {id, parent, child, axis, limitsDeg,
     pivot, line}; SculptDoc + joints.
   - parse.ts: statement baru `joint ID parent=P child=C
     [axis=x|y|z] [min=d] [max=d] [x= y= z=]` (default axis y,
     limits [0,0], pivot origin); validasi semantik: parent/child
     wajib part terdefinisi, beda; id unik; satu part tak boleh
     jadi child dua joint; min<=max; axis enum; part child joint
     TIDAK boleh punya parent statement (konflik hierarki -
     parser menolak, English actionable).
   - eval.ts: EvalResult + joints (pass-through; GEOMETRI TAK
     BERUBAH - test volume/positions identik).
   - facts.ts: SceneFacts + joints (pivot r4) + catatan jujur
     struktur-saja.
   - glb.ts: node joint kosong BERNAMA + extras yuikaJoint
     (parent/child/axis/limitsDeg/pivot); hierarki parentPart ->
     jointNode -> childPart; SEMUA node identitas (posisi baked -
     joint TIDAK menggeser geometri; pivot murni metadata utk
     konsumen). writeGlb(parts, title?, joints?) - caller
     index/bridge pass ev.joints.
2. Pipeline reference (packages/core/src/reference):
   - types.ts: manifest + joints?: ReferenceJoint[] (pivot RELATIF
     0..1 bbox objek, default pusat); ModelingPlan + joints
     (required - trap de: semua literal plan test diberi field).
   - validate.ts: 7 aturan (id unik, parent/child part terdeklarasi
     & beda, axis enum, limits min<=max dalam 360, pivot 0..1,
     child tak boleh dobel).
   - planner.ts: mapping + default.
   - builder.ts: emisi `joint ... min=.. max=.. x=.. y=.. z=..`
     (pivot relatif -> METER pakai faktor f sama dengan bounds);
     child joint TANPA parent line (konsisten aturan parser).
3. Test: sculpt joint.test.ts 6 (parse penuh+default; 7 error
   actionable; eval tak mengubah geometri; facts; GLB node/extras/
   hierarki/identitas/byte-deterministik; buildSculpt penuh) + core
   reference-joints.test.ts 5 (validasi 9 kasus; planner default;
   builder emisi + roundtrip parse/eval + volume tak berubah).
   Sculpt 69 (+6); core 817 (+5).
4. Skill 3d-advanced-modeling (rig = data; "joint structure export
   only"; skinning keywords tetap reserved) + 3d-image-reconstruction
   section 3 (deklarasi joints di manifest, konvensi, larangan
   parent+joint ganda).

Trap D196: (dw) part child joint dilarang punya parent statement -
tanpa aturan ini hierarki GLB ambigu (joint vs parent statement);
(dx) literal SceneFacts/ModelingPlan baru (viewer else-branch,
builder test) wajib field joints (TS2345/TS2740 massal); (dy) pivot
manifest RELATIF 0..1 (bukan meter) - konversi di builder dengan
faktor skala yang sama dengan bounds part; (dz) blok validasi
joints ditempatkan SETELAH partIds terkumpul (TDZ bila sebelum).

Ritual: core 127 file / 817 test; sculpt 5 file / 69 test; turbo
typecheck 7/7; biome 0 error (4 infos pre-existing); boundary
9/web=91/core=7.
## D197 - TIER 2 item 3 (terakhir): chamfer terbatas via wedge boolean

Opsi B versi TERBATAS dari design review: statement blok part
`bevel w` SETELAH boolean part selesai (deviasi sadar dari notasi
`.bevel()` di dokumen review: op postfix pada TERM akan digilas
union pasca-bevel - justru keluhan yang ditolak review; statement
blok menjamin posisi pasca-boolean). Chamfer 45 derajat, profil
bulat penuh (round) tetap ditunda.

1. Kernel sculpt:
   - parse.ts: statement `bevel 0.05` (atau bevel w=..) di blok part;
     validasi: wajib setelah part, satu bevel per part, w positif.
   - eval.ts applyBevel (SETELAH evalExpr):
     * eligibilitas DARI EKSPRESI (deterministik, bukan heuristik
       volume): term tunggal, head prim box/cyl, ops hanya
       move/scale/mirror/on (rot/repeat = tolak); boolean composite
       = tolak; cyl anisotropic (W != D > 2%) = tolak.
     * box: subtract 12 wedge prisma - penampang wajik sisi
       2*sqrt(2)*w diputar 45° di sekitar sumbu tepi, pusat di
       (tepi + w/2 ke arah eksterior); face wajik yang menghadap
       solid jatuh TEPAT di bidang chamfer (offset w dari tepi).
       Terukur: box(1,1,1) bevel 0.1 -> volume 0.946 EKSAK, tris
       60, bbox TIDAK berubah (face interior utuh), genus 0.
     * cyl: subtract 2 cincin revolve segitiga (kaki w di rim
       atas+bawah); terukur r=0.5 h=1 seg=32 w=0.05 -> removed
       0.0073 (~98% teori lingkaran; silinder poligon).
     * tidak eligibel -> WARNING English (solid utuh, tidak rusak),
       5 kasus: boolean composite, silinder eliptik, rot, w kebesaran,
       prim bukan box/cyl.
2. Test bevel.test.ts 7: box eksak (volume/tris/bbox/genus), cyl
   KEDUA rim (trap winding), move/scale tetap eksak, 5 warning
   jujur, 4 parse error, determinisme byte (positions + GLB),
   buildSculpt penuh. Sculpt 76 test (+7); core 817 tetap.
3. Skill 3d-advanced-modeling section 10: baris bevel lama
   (safe-alternative) diganti kontrak nyata + batas jujur.

Trap D197: (ea) winding segitiga ring WAJIB CCW - urutan CW membuat
CrossSection kosong/terbalik dan subtract jadi NO-OP SENYAP (probe:
rim atas tak terpotong, volume turun separuh teori, TANPA error;
fix: reorder vertex top ring); (eb) wajib bangun eligibility dari
struktur ekspresi (term/ops), bukan heuristik volume-bbox - bentuk
aneh bisa kebetulan memenuhi heuristik; (ec) cube manifold maps
[x, z(our), y(our)] - wedge dims harus ditukar sumbu y/z saat
membuat cube mentah.

Ritual: core 127 file / 817 test; sculpt 6 file / 76 test; turbo
typecheck 7/7; biome 0; boundary 9/web=91/core=7. Probe: 12-wedge
box exact 0.946; ring ganda 0.0073; 5 path warning; determinisme.
## D198 - Settings persist lintas rebuild container + higiene probe 3DDua laporan user: (1) data vision model yang diisi lewat modal Settingster-reset tiap container dibuild ulang (data model utama tidak);(2) workspace kotor karena probe/iterasi aset 3D ikut tersimpan.FIX 1 - root cause: updateProviderSettings menulis .env di REPO ROOTCONTAINER (layer image, ephemeral) - volume /data tak menyentuhnya;boot membaca env dari compose env_file host yang tak pernah punyanilai vision.1. env-file.ts: parseEnvLines + loadEnvOverride(file, {override}) -   dipakai env-boot api SEBELUM core dievaluasi; updateEnvFile kini   mkdir direktori induk (persist di /data).2. runtime.ts updateProviderSettings: target persist =   YUI_ENV_PERSIST_FILE bila di-set (default dev tetap <root>/.env).3. env-boot.ts: muat persist-file SETELAH .env root dengan override   (file = tulisan UI terbaru; hapus file untuk paksa env host).4. Semua compose (dev api + api-pg, prod, ghcr, with-portal):   YUI_ENV_PERSIST_FILE=/data/provider.env (volume yui-data).5. DEPLOY.md: dokumentasi semantik override + cara paksa env host.FIX 2 - probe & cleanup:1. asset3d_eval + probe=true: validasi+eval penuh (facts/warnings/   quality) TANPA menulis file; path jadi opsional (wajib saat simpan);   probe bebas-approval.2. delete_file BARU (file-tools): hapus file workspace; isi lama   di-snapshot ke revisi dulu (khusus file teks - biner glb/png tidak   bisa dipulihkan dari snapshot utf-8 lossy, jujur diisi restored:   false); rmdir best-effort direktori kosong; approval prefix   code/docs/reports/assets, di luar itu minta persetujuan.3. Toolset 10 persona + delete_file; skill sculpt-studio +   3d-image-reconstruction: iterasi pakai probe, simpan SEKALI di SATU   path stabil (overwrite in-place), bersihkan file usang dengan   delete_file.Trap D198: (ef) ritual biome WAJIB per-package (`biome check src` ditiap package - mencakup __tests__; lint file yang diedit sajamelewatkan joint.test.ts -> CI merah setelah push D196/D197, fix91755a4); (eg) tool read/bash MANGLE output yang mengandung127.0.0.1:3211 - sanitize lewat node copy dulu; (eh) string dengan\n + quote di node -e -> file .cjs (literal rusak jadi newline nyata,transform vitest gagal senyap-parsial); (ei) refine zod: messagehidup di issues[] bukan di error string; (ej) registry dispatchvalidasi zod via safeParse (refine DIEKSEKUSI) lalu approvalPolicyjalan SETELAH validasi - defensif untuk args mentah tetap wajib;(ek) snapshot revisi utf-8 hanya untuk file teks (cek NUL byte).   (em) boundary checker: WAJIB cek EXIT CODE - baris pelanggaran muncul   DI ATAS baris summary "cek selesai"; "| tail -1" menyembunyikannya   (CI merah ba30937 walau lokal tampak OK); subpath export yang menarik   node:* wajib masuk NODE_BOUND_EXPORTS eksplisit (./env-file D198).   (el) autocrlf TIDAK menormalkan file bila blob di INDEX sudah   mengandung CRLF (heuristic) - blob mixed-endings lolos ke history;   fix: tulis ulang LF + git add --renormalize + amend sebelum push.Ritual: core 825 test (+8: env-file 5, file-tools 1, sculpt-tools 2);typecheck 7/7; biome per-package SEMUA exit 0; boundary core export 8(+env-file).## D199 - Prompt uji 3D TIER 2 + aksi per-file tab Files (download/delete)Permintaan user: (1) prompt untuk menguji fitur 3D studio; (2) tomboldelete per file di tab Files tetap tersedia + tombol download tiap file.1. TEST-ANGELO-PROMPTS.md seksi H (H1-H8): bevel jujur/tolakan, joint   graph, UV planar, probe iterasi bersih, cleanup delete_file, siluet   kamera referensi, aksi per-file manual. Prompt English, Cek kriteria.2. project/files.ts deleteProjectFile(root, rel, revisions): semantik   IDENTIK tool delete_file D198 (snapshot teks, biner jujur restored:   false, rmdir best-effort, throw English 'file not found').3. runtime.ts deleteProjectFile(id, rel) - inject FileRevisionStore.4. routes/projects.ts DELETE /api/projects/:id/files body {path};   404 file hilang, 400 path invalid; konfirmasi di UI (user = otoritas,   tanpa gate approval agent).5. FileTab.tsx TreeRow: aksi hover per-file - Download (reuse   downloadArtifact endpoint artifact) + Delete (ConfirmDialog: teks →   catatan restore via revisi; biner → peringatan tidak bisa restore);   viewer tertutup bila file terpilih dihapus; aria-label exact   "Download <name>" / "Delete <name>" (e2e).6. Fix bahasa error D198 ke English: sculpt-tools refine + handler,   file-tools delete_file (konstraint: error WAJIB English).Trap D199: (en) FileTab.tsx ber-CRLF - edit tool gagal match, WAJIBvia node script; (eo) delete konfirmasi: tombol dialog 'Delete' exactvs aria-label 'Delete <name>' - exact:true memisahkan keduanya;(ep) page.evaluate fetch RELATIF mengenai origin web (3990) bukan API   (3291) - pakai URL absolut API di evaluate; (eq) e2e hitung baris   tree: tombol aksi per-file (aria-label) ikut terhitung oleh   querySelectorAll("button") - filter :not([aria-label]) (fix D126).(3291) - pakai URL absolut API di evaluate.Ritual: core 828 (+3 deleteProjectFile: snapshot/rmdir/biner/traversal);e2e files-delete 1/1 (download toast + delete biner + delete teks +assets dir hilang); typecheck 7/7; biome per-package exit 0 semua;boundary exit 0 (dicek eksplisit).## D200 - Rig ladder rung 2: pose statis + variant hemat-space

Permintaan user: setelah model referensi disepakati, buat variant
(pose/ekspresi berbeda) dengan MENYALIN file + mengubah pose via
rigging yang ada - hemat space, tanpa duplikasi geometri.

Desain (DESIGN-KERNEL-TIER2.md Opsi A + rung 2):
1. Grammar: statement `pose <joint>=<deg> [...]` (last-wins antar
   statement; validasi joint ada; error English).
2. pose.ts MURNI: resolvePoses (clamp ke limits + flag; konvensi
   limits [0,0] = bebas), poseNodeMatrix (glTF column-major
   M = T(P)·R·T(-P)), applyPose (salinan part utk render + bbox
   ulang; part tak terkena = by-reference).
3. EvalResult + poses + renderParts (posed utk PNG; parts tetap
   unposed utk GLB). Warning clamp jujur.
4. GLB: joint node di-pose membawa node matrix + extras poseDeg;
   BIN buffer TIDAK berubah - invariant SPACE: chunk BIN identik
   antar variant (diuji byte-level).
5. Facts: pose ter-resolusi (optional field - literal viewer lama
   tetap valid).
6. Caller: buildSculpt, asset3d_render, reference/refine (silhouette
   camera-matched) memakai renderParts; perbandingan geometri tetap
   parts (unposed).
7. Web: bridge writeGlb(...poses); viewer jointControls()
   (extras yuikaJoint) + setJointPose (matrix T(P)·R·T(-P) three.js);
   SculptTab panel Pose (slider per joint, aria-label 'Pose <id>',
   preview-only + catatan persist via source).

Trap D200: (er) file packages/sculpt/src/*.ts dan SculptTab/viewer
   semuanya CRLF - edit WAJIB via node script; (es) jointed child
   TIDAK boleh punya parent statement (e2e seed awal ditolak
   parser); (et) e2e '45°' - simbol derajat literal di UI
   ({v}&deg;), getByText('45° y') match; (eu) three.js:
   GLTFLoader men-decompose matrix ke TRS - setJointPose WAJIB
   matrixAutoUpdate=false + copy matrix (kalau tidak, matrix
   di-overwrite dari decomposition di frame berikutnya).

Ritual: sculpt 82 (76 + 6 pose baru: parse/last-wins/error English/
   clamp/matrix-pivot/BIN-identik/PNG-berubah/determinisme); core 828;
   e2e sculpt-pose 1/1 + sculpt 5/5 (regresi); typecheck 7/7; biome
   per-package exit 0; boundary exit 0 (dicek eksplisit).
## D201 - Inspect modes (Rig/UV) + export/attach view + timing + thinking modal

Permintaan user (batch 6 + 1 fix): (1) mode inspeksi rig (ghost +
helper joint) di viewer; (2) mode UV (chart TEXCOORD_0 2D); (3)
attach VIEW ke chat (PNG user-captured); (4) timing per-section
kernel + durasi iterasi refine; (5) export view PNG dari angle
kamera user; (6) bubble reasoning tertutup default + pill mascot
modal thinking live; (7) fix error Start workshop (Fastify
empty-json); (8) bubble chat +2px (13px -> 15px).

1. Kernel: BuildTimings {parseMs, evalMs, glbMs, pngMs, totalMs} di
   buildSculpt (Date.now per section; jumlah section = total persis,
   diuji).
2. Core: asset3d_eval sections (parse/eval/glb/png/total, English);
   asset3d_render renderMs; refine RefineIteration.durationMs +
   RefineSummary.totalMs; reference-tools refinement.totalMs.
   Determinisme test: strip timing sebelum compare.
3. viewer.ts: SculptViewMode model/rig + setMode + uvCharts(); rig
   ghost (opacity 0.22, depthWrite off) + helper: pivot sphere
   0xe8b04b, tripod axis x/y/z, ring rotasi, pose-marker di sudut
   poseDeg, garis hierarki; depthTest false menembus ghost; rebuild
   saat setGlb/setJointPose; dispose bersih.
4. UV view: canvas 2D overlay (bukan WebGL) - checker 8x8, wire tri
   per part palet 8 warna, label part di centroid, flip v glTF
   (py = 1 - v), pesan jujur bila TEXCOORD_0 hilang.
5. Export view to PNG: WebGL canvas preserveDrawingBuffer=true,
   WYSIWYG angle kamera user, nama <base>-view-<mode>.png. BUKAN
   pengganti PNG deterministik kernel (canonical tetap
   asset3d_eval - skill mendokumentasikan ini jujur).
6. Attach view: uploadFile scope session (data WAJIB ArrayBuffer)
   -> chip composer (Camera) -> embed '[sculpt views attached]' +
   path; persona baca via doc_read/vision; max 4 (slice -4).
7. Thinking: bubble reasoning <details> TERTUTUP default (akar
   masalah: accordion streaming auto-open tumbuh terus mencuri
   scroll); ThinkingLive.tsx diekstrak dari ChatView (boundary
   800): pill mascot saat busy + elapsed mm:ss + tail 90 char;
   modal auto-scroll internal + Escape/X/backdrop; footer jujur
   live-only.
8. WorkshopPanel: POST tanpa body TIDAK boleh membawa content-type
   json (Fastify 400 empty-json - error user 'Start' di tab
   Config). Regresi api inject: tanpa header 200; dengan header +
   body kosong 400 (terdokumentasi sebagai kontrak klien).
9. Bubble chat +2px: text-body 13px -> text-[15px] untuk user +
   agent (comment D201; token tak diubah).

Trap D201: (ev) backtick dalam inline node -e DIEKSPANSI bash -
   konten backtick WAJIB file .cjs (kambuh di D200 docs); (ew)
   uploadFile data HARUS ArrayBuffer bukan Uint8Array; (ex) JSX
   via .cjs rawan syntax - tsc SEGERA setelah patch; (ey)
   determinisme: strip durationMs/totalMs sebelum JSON compare;
   (ez) fakeRefinement wajib totalMs: 0; (fa) page.tsx DUA ChatView
   instance (anchor 26 spasi; loop count harus 2). LATE: (fb)
   boundary ChatView > 800 baris setelah pill+modal -> ekstrak
   ThinkingLive.tsx (ChatView 793); (fc) script wiring INSERT
   menimpa baris anchor - sculptRefs prop hilang senyap, chip
   sculpt-parts hilang (D180 + smoke e2e merah; insert WAJIB
   menyertakan baris asli + verifikasi jumlah prop); (fd) e2e
   sculpt-inspect seed posebot kena trap es LAGI (parent base pada
   child joint) - head TANPA parent; (fe) getByText 'Posebot'
   ambigu nama project lama - scope ke panel facts; assert font
   bubble: div[class*='15px'] bukan div pertama (chip caption
   12px); (ff) script edit api.test.ts memakan closing brace -
   vitest run segera untuk parse; (fg) Fastify menolak content-type
   json + body kosong ('Body cannot be empty...') - header hanya
   saat ada payload.

Ritual: sculpt 83 (+1 timings); core 828; api 85 (+1 D201b); e2e
   BARU sculpt-inspect 1/1 (rig marker readback, UV chart pixel,
   download event, attach chip + embed path, bubble 15px) +
   regresi sculpt 5/5 + pose 1/1 + smoke + chat-slash + files-
   tree/delete 12/12; typecheck 7/7; biome per-package exit 0;
   boundary exit 0 (ChatView 793 < 800); web build hijau.
## D202 - Kamera drone (free-fly) di Sculpt viewer

Permintaan user: kamera viewer saat ini orbit di sekitar pusat model
dengan radius tertentu; ingin kamera DRONE yang bisa terbang ke
manapun dan melihat model dari berbagai segi. (Konfirmasi sekalian:
export PNG berbasis viewport user SUDAH jalan sejak D201 - WYSIWYG
dari angle kamera apa pun, termasuk angle drone.)

Desain:
1. viewer.ts: setCameraMode('orbit' | 'drone') + tipe
   SculptCameraMode + opts.onCameraModeChange (Esc dari dalam viewer
   sinkron balik ke state UI).
2. Modul BARU apps/web/src/lib/sculpt/drone.ts (165 baris; viewer.ts
   tetap 754 < boundary 800, preseden ekstrak D180/D201): state +
   input drone hidup di modul - keyboard window (W/A/S/D + arrow,
   Q/E turun-naik world-Y, Shift boost 2.6x) digate hover-canvas +
   target bukan input teks; wheel = dolly searah pandangan;
   pointerenter/leave + window blur menghentikan gerak; tick() per
   frame (dt clamp 50ms; return true = drone aktif, viewer skip
   controls.update). Esc -> onExit -> viewer mengembalikan orbit
   (target = pusat model; posisi kamera tetap di posisi drone).
3. viewer.ts pointer: drag = look (yaw 0.0045 rad/px, pitch clamp
   +-1.55; lx/ly delta; threshold 6px tetap membedakan klik-seleksi
   vs drag-look); klik tetap memilih part di mode drone; marquee
   Shift+drag tetap jalan; controls.enabled selalu cek
   !drone.active() (onUp/onCancel).
4. frame(): drone.setSpeed(max(radius*1.8, 0.25)) - kecepatan
   proporsional ukuran model (meter/detik).
5. SculptTab: tombol toggle (icon Drone phosphor; aria-label
   'Drone camera' / 'Orbit camera' saat aktif) + hint overlay
   kontrol (hanya saat drone aktif + bukan mode UV).

Trap D202: (fh) e2e keyboard drone WAJIB hover canvas dulu
   (page.mouse.move) - gerak digate hover, bukan cuma camMode; (fi)
   boundary viewer.ts > 800 setelah inline drone -> WAJIB ekstrak
   modul drone.ts (viewer 754); (fj) script rep() newText yang
   menyimpan baris asli + hapus -> duplikat identifier 'rig' (tsc
   menangkap cepat; verifikasi blok interface setelah patch); (fk)
   marquee onUp/onCancel re-enable controls WAJIB cek drone.active()
   (kalau tidak, orbit menyala diam-diam di tengah mode drone).

Ritual: e2e BARU sculpt-drone 1/1 (fly W ubah view, drag look ubah
   view, export PNG dari angle drone, Esc kembali orbit + hint
   hilang) + regresi 11/11 (sculpt/pose/inspect/smoke/chat-slash);
   web unit 58; typecheck 7/7; biome exit 0; boundary exit 0
   (viewer 754 < 800); web build hijau.
## D203 - Thinking: indikator + modal + riwayat waktu (hapus accordion/pill)

Permintaan user: tampilan thinking di halaman Chat disederhanakan.
Sebelumnya muncul di TIGA tempat: (1) accordion 'Thinking... (x
chars)' buka-tutup di percakapan; (2) indikator avatar + tiga titik
hijau; (3) bar biru 'Thinking' (timer + preview + chevron) di atas
input. Yang diinginkan: HAPUS accordion (header, jumlah karakter,
chevron, garis kiri, kotak scroll, state expand/collapse) dan HAPUS
pill biru; sisakan HANYA indikator avatar + tiga titik; klik = modal.

Desain:
1. ChatBubbles.tsx: cabang it.kind === 'reasoning' render null
   (item tetap mengalir; logika streaming tidak diubah) + buang
   import Brain (phosphor) & Chevron (FillCards) yang tak terpakai;
   field ChatItem.reasoningOpen (sisa state accordion, tak terpakai
   di mana pun) dihapus.
2. ThinkingLive.tsx dirombak jadi ThinkingWidget komposit: indikator
   <button> (min 44x44 px  - root font 14px, min-h-11 hanya 38.5px;
   pakai min-h-[44px]) + avatar PersonaFace 28 + tiga typing-dot +
   tooltip/aria 'Show thinking progress' + focus ring + hover; klik/
   Enter/Space buka modal (button native); Escape/X tutup + fokus
   kembali ke indikator; hanya tampil selama agent bekerja
   (showTyping || busy). Pill (w-full + timer + preview + CaretUp)
   dihapus - tidak ada ruang kosong sisa.
3. Modal: terbuka HANYA dari klik indikator (tidak otomatis); judul
   '<Nama> thinking' + chip timer + dot live saat busy + X; body =
   chip tool berjalan + pre reasoning (teks SEBELUM modal dibuka tetap
   tampil); agent selesai saat modal terbuka → modal TETAP terbuka
   sampai ditutup (state open internal, bukan gate busy).
4. Auto-scroll pintar: ikuti ekor stream hanya saat user di dasar
   (jarak < 24px); scroll ke atas → follow berhenti; kembali ke bawah
   → lanjut (onScroll body menghitung, stickRef).
5. Riwayat waktu per iterasi (historical timing  - 'catatan waktu agar
   prompt/iterasi bisa di-track'): entri {startedAt, durationMs,
   promptTail(ekor pesan user), reasoningChars} maks 20; ditampilkan
   sebagai daftar 'Iteration timing (latest first)' di bawah body
   modal (jam mulai + durasi + ekor prompt + jumlah karakter).

Trap D203: (fl) REKAM BATAS TURN WAJIB DI LEVEL EVENT, BUKAN prop
   busy  - transisi busy true→false pada turn cepat (mock instan) di-
   batch React → efek widget tidak pernah melihat busy=true (riwayat
   kosong); fix: ThinkMark ref di useApplyEvent (turn.started menandai
   start; persona.state done/celebrating/error/idle + turn.cancelled +
   session.error menutup entri) + page memegang state thinkHistory +
   mirror items via ref; (fm) 'details' untuk assert 'tidak ada
   accordion' harus di-scope testid chat-scroll (ada 2 details lain
   di panel project); (fn) indikator w-fit (grid minmax(1fr) melebar
   966px seperti pill lama  - klik tak sengaja); (fo) min-h-11 =
   38.5px karena root font 14px  - min 44px WAJIB min-h-[44px]; (fp)
   e2e mock delayMs baru (script provider menahan SSE 8s supaya
   jendela busy bisa diuji); (fq) page punya DUA ChatView (ternary
   items.length 0 vs ada isi = remount saat pesan pertama; desktop
   vs mobile)  - prop thinkHistory wajib keduanya.

Ritual: e2e BARU chat-thinking 1/1 (indikator 44x44 <300px lebar;
   modal tidak auto-buka; teks reasoning pra-buka tetap tampil;
   Escape→fokus balik indikator; Enter buka lagi; modal tetap terbuka
   setelah agent selesai; 2 entri riwayat; X tutup; indikator hilang
   saat idle) + regresi 8/8 (chat-slash/smoke/vision/files); web unit
   58; typecheck 7/7; lint turbo 0; boundary 0 (ChatView 791,
   ThinkingLive 269); web build hijau.
## D204 - Export view to PNG = RENDER BENERAN (bukan screenshot)

Permintaan user (konsep dari Blender): GLB menyimpan BENDANYA
(geometri + material), bukan fotonya - bayangan/gelap kolong/
pantulan dihitung ulang aplikasi pembuka. Maka export PNG di Sculpt
studio harus render beneran: set lampu, render, simpan PNG (jalur 1
ilustrasi); BUKAN screenshot kanvas WebGL.

Desain:
1. KERNEL split: render.ts dipecah - raster.ts berisi rasterizer
   MURNI rasterizeScene(parts, opts) -> {rgb, w, h} (sync, tanpa
   node:zlib; aman di-bundle browser via web.ts), render.ts jadi
   wrapper tipis (+ writePng). Byte PNG node TIDAK berubah
   (regresi 83 test lama hijau).
2. RenderOpts.camera { eye, target, fovYDeg } - kamera eksplisit
   menang atas az/el + auto-framing: eye = posisi kamera user,
   target = titik pandang, fovY mengikuti viewer (40 derajat);
   near/far tetap dari bbox (clipping aman); lighting tetap
   resolveLights relatif ARAH PANDANG (D182: default studio
   3-point + hemisphere ikut kamera, persis konsep 'atur matahari
   lalu render').
3. web.ts ekspor rasterizeScene; bridge previewSculpt kini
   mengembalikan renderParts (part POSED - pose D200 ikut) +
   lightDefs (baris light mentah). Helper BARU bridge renderViewPng
   (prev, pose, w, h): rasterize + RGB->RGBA + encode PNG via
   canvas browser (piksel deterministik rasterizer; encoder native).
4. viewer.ts getCameraPose(): orbit = position + controls.target;
   drone = position + arah pandang diproyeksikan sejauh jarak
   kamera ke pusat scene; fovYDeg = camera.fov; dibulatkan 3 desimal
   (stabilitas float).
5. SculptTab captureView: mode model/rig -> renderViewPng (aspek
   kanvas user, tinggi 960, max lebar 1600); mode UV tetap kanvas
   2D (chart UV artefak 2D). NOTE jujur: mode rig merender GEOMETRI
   saja (helper rig = overlay viewer, bukan GLB). Export dan Attach
   view to chat otomatis ikut jalur baru. Background PNG = studio
   terang kernel (konsisten render canonical asset3d_eval),
   independen GPU/state GL (preserveDrawingBuffer tak relevan lagi).

Trap D204: (fr) raster.ts WAJIB modul terpisah - kalau web.ts
   mengimpor render.js, dynamic import ./png.js (node:zlib) ikut
   ke chunk browser dan build pecah; (fs) test kamera depan vs
   belakang pada scene BOT hasilnya IDENTIK (box persegi + cyl +
   sphere = simetris rotasi; lighting kamera-relatif juga sama) -
   pakai depan vs DARI ATAS; (ft) edit bridge: oldText anchor
   salah bisa MEMOTONG 'export async function previewSculpt' -
   selalu re-grep fungsi utama setelah edit; (fu) y-component
   interpolasi normal: w2 harus [ic*3+1] BUKAN [ic*3+2] (salin
   ulang blok raster = rawan off-by-one komponen; determinisme
   test menangkap); (fv) THREE namespace di viewer: file pakai
   dynamic import - tipe pakai import("three").Vector3, bukan
   THREE.Vector3 global.

Ritual: sculpt 84/84 (test BARU: rasterizeScene camera eksplisit -
   deterministik byte, sudut atas vs depan beda, renderScene+camera
   PNG valid magic+dimensi); web unit 58; e2e 10/10 (sculpt-drone
   kini baca BYTE file unduhan: magic PNG + >4000 byte dari angle
   drone; inspect/pose/sculpt regresi); typecheck 7/7; biome 0;
   boundary 0 (viewer 783, SculptTab 780); web build hijau.
## D205 - Hapus fitur attach-view ke chat + preview anti-silau (tone mapping) + doc render kernel

Permintaan user: (1) fitur "upload the current view as png and attach
it to the chat composer" tidak dibutuhkan - HAPUS TOTAL; (2) preview
viewer 3D sangat silau padahal render tidak; (3) buat file MD
menjelaskan konsep render kernel untuk konsultasi dengan expert.

1. ATTACH-VIEW DIHAPUS (D201 dibongkar, D180 part-attach TETAP):
   - SculptTab.tsx: tombol Camera, fn attachView, 3 state, 2 toast,
     2 efek reset, prop sessionKey + onAttachViewToChat, import
     uploadFile/Camera; ViewMode lokal menggantikan SculptViewKind
     (720 baris, turun dari 780).
   - TaskDrawer.tsx: prop onSculptViewAttach + 2 pass ke SculptTab.
   - page.tsx: state sculptViewAttachs + 3 callback + props ke DUA
     ChatView + onSculptViewAttach ke ProjectTabs.
   - ChatView.tsx: 3 prop, blok buildSculptViewText di submit, 3x
     onClearSculptViewAttachs, pass ke chips.
   - ComposerAttachChips.tsx: blok chip view + import Camera.
   - ref.ts: SculptViewKind/SculptViewAttach/sculptViewLabel/
     buildSculptViewText dihapus (parseSculptAttachment TETAP - bagian
     part-attach D180; riwayat lama ber-marker "[sculpt views
     attached]" tetap ter-render sebagai teks biasa, tidak pecah).
   - e2e sculpt-inspect: bagian attach dihapus; tab Chat + kirim
     pesan biasa tetap (cek bubble 15px).

2. PREVIEW SILAU - akar masalah: viewer three.js menumpuk IBL
   RoomEnvironment PENUH (PMREM) + 3 directional + hemisphere TANPA
   tone mapping (default NoToneMapping) - diffuse irradiance IBL
   kira-kira MENGGANDAKAN cahaya total, highlight metal ter-clip
   putih; sedangkan PNG kernel hanya 3 lampu + hemi redup + gamma.
   Fix D205 (viewer.ts): scene.environmentIntensity = 0.25 (IBL jadi
   hint refleksi redup utk metal), ACESFilmicToneMapping + exposure
   1.0 (rolloff highlight, bukan clip keras). Preview kini sekeluarga
   dengan render kernel (bukan identik numerik - didokumentasikan
   jujur di RENDER-KERNEL.md pertanyaan #9).

3. DOCS/RENDER-KERNEL.md (BARU): referensi konsep render kernel utk
   konsultasi expert - pipeline, model kamera (auto-framing vs
   eksplisit), normal smooth merge-posisi, lighting 3-slot + hemi
   kamera-relatif, Blinn-Phong, kontrak determinisme, tabel modul,
   9 pertanyaan terbuka (PBR vs Blinn-Phong, clipping highlight,
   AO, shadow map software, seam normal, AA supersampling, bake
   UV, color management, paritas preview/render) + daftar keterbatasan
   jujur.

Trap D205: (fw) penghapusan blok via substring: blok state di
   page.tsx di-cut sampai BARIS TERAKHIR file cuplikan - baris
   'const attachSculptToChat = ...' ikut terpotong (tsc menangkap;
   cuplikan anchor JANGAN menyertakan baris setelah target); (fx)
   e2e inspect: blok attach yang dihapus mengandung 'klik tab Chat'
   yang dibutuhkan composer VISIBLE sebelum fill - pesan tanpa
   pindah tab = timeout 150s; (fy) biome paket sculpt setelah D204
   menemukan 2 useOptionalChain baru (raster.ts fwdDir + parse
   pre-existing) - selalu jalankan biome src FULL kedua paket, bukan
   file yang diedit saja; (fz) tone mapping MENGUBAH semua probe
   piksel viewer - e2e rig ghost (readback luminance) dan signature
   drone diverifikasi ulang, tetap hijau.

Ritual: web unit 58; e2e 12/12 (sculpt/inspect/pose/drone/smoke/
   chat-slash); typecheck 7/7; biome web+sculpt 0 (2 fix unsafe);
   boundary 0 (viewer 791, SculptTab 720); web build hijau; sculpt
   kernel 84/84 tidak tersentuh.
## D206 - Render kernel v2 (ulasan expert) + panduan universal agent 3D

Permintaan user: baca dua dokumen lokal (panduan-konsep-agent: guide
universal 3D agent 3 lapis; peningkatan-render-kernel: usulan tahapan
dari review expert), lakukan enhancement sesuai dokumen, lalu push.

KERNEL RENDER v2 (RENDER_VERSION=2; semua tahap dokumen masuk kecuali
GGX yang ditunda - belum ada kebutuhan material nyata):
1. dmath.ts BARU: dsin/dcos/dtan/datan/datan2/dasin/dcbrt/dpow5inv/
   dPowInv2_4/dPow2_4/dPowInt - Math.sin/cos/pow/hypot adalah
   implementation-approximated (beda antar mesin JS) diganti operasi
   dasar + Newton/Taylor iterasi tetap. Bug istilah Taylor dcos
   diperbaiki (error terburuk kini ~3e-7).
2. model.ts: MatAttr.shadowOnly, LightDef.space camera|world,
   RENDER_VERSION=2, RenderOpts.samples 1|2 + clay + debugBackfaces;
   srgbToLinear kini dPow2_4.
3. parse.ts: direktif light space=world (wajib az+el eksplisit);
   atribut mat shadowonly (bareword + shadowonly=true).
4. lights.ts: arah light world-space + dcoss/dsin (determinisme).
5. raster.ts REWRITE penuh (multi-pass, tetap < 800 baris):
   - pass 0 shadow map: ortho 256 dari KEY light (PCF 3x3,
     normal-offset + bias 0.0022; part shadowOnly IKUT meneduhi).
   - pass 1 G-buffer: eyeZ + gPart/gTri + barycentric gW0/gW1 +
     near-clip Sutherland-Hodgman (kamera dalam ruangan aman) +
     backface cull (tanpa flip normal) + buildShadingMesh: normal
     crease-angle 40 derajat (cluster arah muka + weld posisi
     5-desimal; kubus flat per sisi, bola tetap halus).
   - debugBackfaces: muka ter-cull digambar magenta (1, 0.05, 1).
   - pass 2 per-pixel Blinn-Phong: key x shadow; ambient x SSAO
     8 sampel tetap (radius relatif scene, hanya ambient); clay =
     abu 0.5 linier (nilai bentuk tanpa warna); soft-clip di atas
     0.8 di ruang LINIER (bukan ACES - warna material tetap bisa
     dinilai); encode sRGB deterministik; bg dikecualikan soft-clip.
   - SSAA samples=2 opsional: rata-rata LINIER sebelum gamma.
6. eval.ts ResolvedMat.shadowOnly; glb.ts alphaMode BLEND outAlpha 0;
   facts.ts renderVersion + placement HEURISTIK bbox (melayang/
   menembus/di luar induk - approx jujur, bukan analisis eksak);
   sculpt-tools.ts asset3d_render + clay + views multi-sudut satu
   perintah (front/back/left/right/top/iso -> PNG <stem>-<view>.png,
   renderMs per sudut + total).
7. render2.test.ts BARU (11 test, adegan uji TETAP dokumen seksi 7):
   kubus crease flat; lantai+kotak bayangan kontak; AO dekat kontak;
   ruangan light world-space + plafon shadowonly (arah identik
   antar kamera; plafon menggelapkan scene); determinisme byte +
   hash FNV tercetak; tanpa pure white (soft-clip); clay netral;
   SSAA valid + timing; kamera dalam ruangan; debugBackfaces
   magenta; PNG round-trip renderScene.

PANDUAN UNIVERSAL (dokumen 1) -> skill BARU 3d-universal-forms:
Lapis 1 prinsip (tabel analisis sebelum bangun, urutan kerja, cek
jangan-detail-sebelum-siluet), Lapis 2 keluarga perilaku (rigid/
flexible/soft/organic branching/creature/fluid/granular + tabel
aturan bentuk + tanda gagal + contoh; material & cahaya), Lapis 3
templat adapter tool (diuji contoh kecil), templat benda baru, uji
keuniversalan (5-10 benda asing, grading, fix per keluarga bukan
resep per benda). Bundled Angelo (urutan ke-3, setelah sculpt-studio).
sculpt-studio SKILL.md: + disiplin panduan universal + fakta adapter
.sculpt (box/cyl bottom-anchored, sphere y=r, sudut bulat = box+cyl+
sphere union, gembung = scaled sphere, lipatan = cyl + sphere
setengah tertanam) + status render v2 + dukungan agent D206.
RENDER-KERNEL.md: seksi BARU "D206 implementation status" (tabel
tahap 0-6 + GGX ditunda + dukungan ruangan + agent + validasi).

Trap D206: (ga) Math.sin/cos/pow/hypot DILARANG langsung di kernel -
   wajib dmath (Math.min/max/sqrt boleh); (gb) SSAA samples=2 = 4x
   biaya piksel - default 1, browser export tetap 1; (gc) backface
   dipilih CULL tanpa flip (normal geometri tetap dipakai pass 1,
   flip bikin siluet salah); (gd) test adegan simetris (BOT) tidak
   bisa membedakan crease - adegan uji wajib kubus flat vs bola;
   (ge) shadow bias 0.0022 + normal-offset hasil eksperimen -
   kurang = acne, lebih = bayangan lepas; (gf) placement heuristik:
   .on() menyentuh = vy 0 TIDAK dihitung intersect (butuh vy > eps);
   (gg) field SceneFacts baru WAJIB diisi literal viewer.ts
   (resetView) - renderVersion: 0 + placement kosong, tsc menangkap.

Ritual: kernel 95/95 (+11 render2); core 838; typecheck 7/7; biome
3 paket exit 0; boundary 0; web build hijau; e2e sculpt+smoke+chat
12/12 lalu penuh 50/50.

## D207 - Skill discipline: hint deterministik + metadata 65 skill

Permintaan user: pastikan tiap persona AT LEAST memakai salah satu
skill relevan saat bekerja (bukan menebak dari ingatan sehingga
iterasi panjang); perbaiki deskripsi + tag relevan + detail konteks
kapan skill dibutuhkan.

1. RULE KERAS di core prompt (prompt/builder.ts): "MANDATORY skills
   discipline" - tugas domain non-trivial WAJIB scan index skill dan
   memanggil skill_view pada kecocokan terbaik SEBELUM menyusun
   jawaban; menjawab dari ingatan saat ada skill cocok = kegagalan
   kualitas; catatan [skill hint] dalam turn = mengikat.
2. skills/hint.ts BARU: matchSkillsForHint(userText, index) - token
   nama skill skor 2, tag skor 1, kata kunci when_to_use skor 1; tag
   generik (design/data/writing/dll) TIDAK cukup sendirian; lolos
   bila skor >= 2 ATAU 1 hit spesifik; hasil maksimal 3 urut skor.
   buildSkillHintMessage: pesan [skill hint] + perintah WAJIB
   skill_view("<top>").
3. loop.ts: opts.skillHint - pesan user-role non-persist (pola D178)
   di-inject SEBELUM pesan user terakhir (tidak masuk store/riwayat).
4. runtime.ts runTurnInternal: tanpa pemanggilan "/skill" eksplisit
   -> hitung index skill persona (bundled skills.yaml UNION binding
   Dungeon UNION skill global) -> matcher -> hint ke loop.
5. skills/loader.ts: SkillIndexEntry + tags + whenToUse (frontmatter
   metadata.yui.when_to_use BARU); re-export matcher dari hint.ts.
6. prompt/builder.ts: index per skill kini membawa baris "Use when:"
   (konteks pemakaian) - persona tahu KAPAN skill relevan.
7. Pengayaan metadata 65 skill bundled: when_to_use (kalimat konteks
   English, kata kunci domain) + tag trigger BILINGUAL EN+ID (maskot/
   mascot, empuk/soft, kayu/wood, laporan/report, iklan/ad, kertas/
   paper, dst) digabung dengan tags lama (tidak menimpa).
   3d-universal-forms + tag Indonesia keluarga bentuk: kaku/lentur/
   empuk/lembut/makhluk/cair/butiran.
8. Test: skills-hint.test.ts (matcher sintetis 6: domain match,
   sapaan tanpa hint, top-3 urut skor, hint message) +
   skills-hint-real.test.ts (index repo NYATA + persona nyata:
   "bikin robot maskot 3D" -> sculpt-studio; "bikin sofa empuk di
   lantai kayu" -> 3d-universal-forms; scribe copy landing page ->
   copywriting, dokumen word -> docx-documents; sapaan tanpa hint;
   60+ skill punya whenToUse).

Trap D207: (gn) findIndex("---") menangkap PEMBUKA frontmatter
   (baris 0) -> blok metadata ter-prepend DI ATAS file (luar
   frontmatter) - cari "---" PERTAMA setelah baris 1; (go) blok
   palsu 5-baris WAJIB di-strip sebelum re-run penyisipan (deteksi:
   baris-0 "metadata:" + baris-3 when_to_use); (gp) frontmatter
   metadata: berisi key author: SEBELUM yui: (design-style-library)
   -> regex metadata+yui gagal -> metadata KEDUA -> YAML "Map keys
   must be unique" (tertangkap skills-category test); (gq) kata
   Indonesia user ("empuk") tidak otomatis cocok tag EN - tag wajib
   memuat padanan ID dua arah; (gr) anti banjir: tag generik skor 1
   sendirian TIDAK lolos; (gs) node -e inline dengan backtick di
   anchor di-MANGLE shell - pakai file .cjs, bukan heredoc/inline.

Ritual: core 838 (+9: hint 6 + real 3); typecheck 7/7; biome 3 paket
exit 0 (core 37 info pre-existing); boundary 0; kernel 95/95; web
58/58; build hijau; e2e 50/50; 65 SKILL.md valid + pretrain-roster hijau.


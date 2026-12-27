# FEATURES.md, Papan Fitur Menuju Rilis Publik

> Dibuat 2026-11 atas permintaan user: satu papan **berorientasi fitur** (bukan
> batch) untuk memantau ke mana fitur baru mengarah dan seberapa jauh
> progresnya sampai 100%. Menggantikan `ROADMAP-NEXT.md` sebagai antrian
> aktif (dokumen itu kini dibekukan, lihat banner-nya).
>
> Relasi dokumen:
> - **FEATURES.md (file ini)** = papan fitur aktif + progres %.
> - **TASKS.md** = definisi resmi task per-item (jangan dobel di sini).
> - **BATCHES.md** = log riwayat pekerjaan selesai.
> - **PLAN.md** = visi produk (mengapa).
>
> Cara update: setiap milestone fitur selesai → centang di sini + catat di
> TASKS.md/BATCHES.md seperti biasa. Persen = milestone selesai / total
> milestone fitur itu (basis hitung ditulis eksplisit, bukan feeling).
>
> Aturan keras: **Publish prep tidak boleh dikerjakan sebelum semua fitur
> di atasnya mencapai 100%** (dikembangkan DAN teruji).

## Ringkasan

| Fitur | Progres | Sisa inti |
| --- | --- | --- |
| F1 Mobile remote (Yuika-Mobile) | 100% | CLEAR 2026-11-14 (keputusan user; sisanya dianggap selesai) |
| F2 Desktop app (Yuika-Desktop) | 100% | SELESAI (D117-D118): lazy-config + auto-update; secrets updater menunggu user |
| F3 Design-to-code (embedded canvas) | 100% | SELESAI (D86): draw loop live + generate acceptance + golden path |
| F4 Persona training & QA | 100% | CLOSED 2026-11-14: blind test dihapus (konsep), Forge v2 + share jadi penutup |
| F5 Publish prep (GERBANG) | 60% | 9/15 gerbang; sisa: PUB-2 lisensi, smoke rutin, sandbox run staging, 10 user, mobile push, analytics, feedback, sec-review |
| F6 Diagram Maker (visual workspace) | 100% CLOSED | v2 core selesai (D174); 19 chartKind (D228: radar/histogram/box-plot/treemap/cohort/sankey/network, layout deterministik di core); seleksi node + attach ke chat utk revisi (D229: click/Shift+click/marquee → chip composer, blok JSON node ditanam ke pesan); live reload mid-turn via mtime signature (D230: re-write path sama → tab reload, progres terlihat); geo symbol map chartKind (D231: silhouette dunia stylized embedded + marker sqrt-scaled, tanpa dataset boundary eksternal); rekomendasi chartKind otomatis (D232: tool diagram_recommend — heuristik deterministik dari bentuk data + scaffold node siap pakai); D242: export CSV data (RFC 4180-lite, semua 20 chartKind + table, seksi per node) + Print/PDF (dialog print browser, raster 2x jalur render sama; SVG vektor DITUNDA — renderer kedua = risiko divergensi invariant preview=export).; D243: view filter read-only (core diagram/view.ts — filterDiagramDoc + chartLegendItems; sheet Data node terpilih: drill-down tabel data + toggle series = legend filter + collapse group via baris In-group & chip di banner; banner View filtered + Reset; INVARIANT export pristine: filter view TIDAK PERNAH bocor ke file/CSV). F6 CLOSED |
| F7 Sculpt Studio (3D assets) | 100% | v1 + pipeline reference-to-3D (D184-D196) + kernel v2-v4 (D206-D212: dmath, shadow, SSAO, GGX, camera strategy, slope bias, plane-reference AO, alpha skip) + craft rules Angelo (D213) + BAKING fase 6 (D214/D215: bake stylized deterministik + GLB unlit + tool asset3d_bake) + operator parametrik (D216: roundedBox/lathe/tube/sheet) + preset material (D217) + blend organik smin-style (D218) + keyframe tracks glTF (D219) + soft triplanar UV uv box (D221) + tekstur prosedural tex (D222: 7 pattern, 3 jalur konsisten kernel/bake/GLB) + easing keyframe in/out/inout densify-LINEAR (D223) + progressive delivery staged build (D230: blockout → structure → components → materials → QC, save tiap tahap; viewer keep-camera saat reload file sama) + photo comparison vision `asset3d_compare_photo` (D227); CLOSED 2026-12-22 (sisa AOV-lite = fase Nolan, defer terdefinisi) |
| F8 Video Studio (code-to-video) | 100% | Batch A (D233): dokumen `.video.json` + tool video_write + persona yui-nolan + tab Video preview player. Batch B1 (D234): motion keyframe pan/zoom (grammar sculpt) + gate storyboard mekanis + pipeline crew paralel. Batch B2 (D235): scene 3D sculpt di timeline — visual kind sculpt (path .sculpt + anim + camera), player compositor three.js passif (GLB kernel browser, anim sinkron jam video via mixer.setTime, kamera az/el/dist + motion), gate sculpt cross-file di video_write (file wajib ada + track anim wajib cocok). E2E crew nyata D236 (Nolan: storyboard + 2 delegate_task paralel dalam satu pesan → Pierre+Poe tulis berkas → merge video_write gate storyboard → tab Video). Batch C (D237): seleksi section (scene) → attach ke chat (payload verbatim + chip + persist events; paritas D229) + refer storyboard di-persist → tombol dua arah Video→Diagram. Batch D1 (D238): player craft (frame-step/speed/loop/scene aktif) + kartu artefak video_write (bytes + Open in Video tab). Batch D2 (D239): export .webm client-side (MediaRecorder + captureStream, satu jalur render preview, overlay=false). CLOSED — batch A-D tuntas: preview+lint (D233), motion+gate sculpt (D234-D236), section attach dua arah (D237), player craft+artifact card (D238), export webm realtime (D239), TTS voice-over Gemini preview (D240), mux audio ke export (D241) |

```
F1 [##########] 100%  F2 [##########] 100%  F3 [##########] 100%
F4 [##########] 100%  F5 [######····] 60%  F6 [##########] 100%
F7 [##########] 100%
```

Urutan eksekusi yang disarankan: **F1 → F2 → F4 → F5** (F3 selesai D86).

---

## F1 · Mobile remote (Yuika-Mobile) — 85%

HP sebagai remote pertama: kendalikan host lewat portal relay, approve dari
mana saja. Basis hitung: 9/11 milestone (D76 menambah picker/missions/push).

Selesai (9):
- [x] Interop crypto relay (Ed25519/X25519 noble, seal/open dua arah).
- [x] Shell + login portal (OAuth client `yuika-mobile`, redirect
      `yuika://auth/callback`; fix param `client` + splash 9eadb0a).
- [x] Chat streaming + resume (B8, envelope relay, snapshot). ✅ D123:
      riwayat panjang dimuat bertahap (windowed hydration + tombol "Load
      earlier" di host, action `load_older` di remote) - sesi lama tak lagi
      menarik seluruh event/pesan sekaligus. ✅ D124: hydration host jadi
      berbasis PESAN (bubble user tampil, tiap load memuat banyak pesan, tak
      ada lagi loop "blitz"). ✅ D125: chat host menampilkan kartu artefak
      (file dok/report hasil write_file persona, tombol download per file,
      dedupe per path; kartu ikut replay hydration). ✅ D126: pohon file
tab Files di-walk BFS per level dengan cap per-direktori (500 anak) +
indikator eksplisit per-folder - upload repo raksasa di code/ tidak lagi
menyembunyikan folder root lain (design/, docs/, reports/) seperti kasus
staging p_4ce99609. ✅ D127: kartu artefak kini persist - dibangun ulang dari row tool messages table (path+bytes) pada posisi seq asli, jadi reload browser tidak lagi menghilangkan kartu download. ✅ D130: kartu "Yui noted" (memory learn) memakai struktur kartu artefak (lebar penuh kolom pesan, bukan chip kecil terpusat) + composer chat slash-suggestion: ketik "/" → popup skill persona (slug + nama + deskripsi), pilih = pemanggilan "/<slug>" (core meng-inject body SKILL.md utk satu turn, tak ter-persist). ✅ D131: row suggestion = nama skill + pill slug sejajar di atas, deskripsi di bawah; test paritas canvas/Try-it utk label full-height (regresi terkunci). ✅ D132: teks canvas center vertikal dengan paritas penuh DOM (baseline half-leading + ascent, block tanpa clamp, clip overflow; koreksi diagnosis staging D131) + test 6 varian delta <= 1px. ✅ D133: Lakar P1+P2 diadopsi — lint desain subset LC (kontras WCAG, font<12, type scale, >2 font, nama default, overflow estimasi, overlap, grid, whitespace, emoji) di-inject ke respons design_add_shape/design_update_shape + tool design_lint; design tokens (spacing/type scale/kontras) jadi modul bersama. ✅ D134: rule slop (frasa terlarang en+id) di lint + skill design-content (konten nyata/angka konsisten) & design-review (enam pertanyaan + slop visual) bundled ke Designer. ✅ D135: tool design_analyze (read-only: inventaris layar, frekuensi warna + kandidat aksen, gaya teks + off-scale, struktur berulang kandidat komponen) — read-before-write utk file existing. ✅ D136: eval harness golden task lint (6 task, recall+precision, task clean anti false-positive) + command demo npm run design:demo (output tool nyata di terminal). ✅ D178: composer multi-skill — token "/<slug>" di mana pun (bukan hanya awal prompt), semua body SKILL.md di-inject berurutan per turn; buka tab Chat auto-scroll ke chat terbaru + tombol chevron Scroll-to-bottom saat membaca ke atas.
      ✅ D179: iteration-budget auto-continue — budget iterasi turn habis yang progresif (tool/delegation terpakai) dilanjutkan OTOMATIS dengan budget segar (inject "[lanjut otomatis]" jujur di transcript); guard kuota env.budgetAutoCont default 2 + syarat progres per segmen; 0 = perilaku lama graceful.
- [x] D137: fix radius canvas (clamp world-unit — kotak saat zoom-out) + clip children frame paritas Try it — `e2e/design-radius.spec.ts`
- [x] D138: konsistensi iterasi desain in-session - consistency hints di design_add/update_shape + styleDigest design_analyze - `packages/core/src/design/analyze.ts`
- [x] D139: interaksi kanvas ala Figma - marquee multi-select (drag area kosong), Space+drag pan, klik-tak-reset-seleksi - `e2e/design-marquee.spec.ts`
- [x] D140: export ZIP terstruktur - full canvas per halaman + per screen + per komponen (frame non-root, prefix layar) - `e2e/design-export.spec.ts`
- [x] D141: prototype Figma-like - scroll container, open overlay (sheet/modal/popover), toggle visibility, hover trigger, back, url, transisi navigasi + animasi reveal - `e2e/design-proto-rich.spec.ts`
- [x] D142: emulator mobile (tapflow) dijahit ke Studio - tab Emulator (stream H.264/JPEG + input + watch), subset protokol core, katalog MCP tapflow - `e2e/emulator.spec.ts`
- [x] D143: emulator Android embedded (bongkar MCP tapflow) - floating window fixed-aspect, scrcpy-server port, tools emulator_* (Watson/Neo/Hiro) - `e2e/emulator.spec.ts`
- [x] D144: emulator add-on - card setup satu-klik di MCP & Tools (JDK/SDK/AVD, job progress) + bubble chat Open Emulator ala CDP - `e2e/emulator.spec.ts`
- [x] D145: build artifacts - attach_artifact tool + APK/AAB/build outputs jadi kartu artefak, skill flutter-build untuk dev loop lokal + release via CI - `e2e/artifact-card.spec.ts`
- [x] D146: CI handoff - skill github-actions-build (push → watch → download → artifact card) + live dev loop flutter run di terminal dengan mirror emulator (parity localhost) - `packages/skills/*`
- [x] D147: GitHub Actions jadi default release-build CI (codemagic fallback kondisional) - `packages/skills/flutter-build` + `packages/skills/github-actions-build`
- [x] D148: GitHub CLI add-on card - install one-click + sync PAT server MCP GitHub ke gh auth (langsung terpakai) - `packages/core/src/mcp/gh.ts`, `e2e/emulator.spec.ts`
- [x] D148-fix: card add-on (gh CLI, Android setup) di-gate hosted deployment - info mesin-lokal, tanpa tombol install di web host - `packages/core/src/hosted.ts`
- [x] D149: Android QA self-hosted ala tapflow - JDK Temurin tarball root-free + deteksi KVM + boot swiftshader di container - `packages/core/src/emulator/setup.ts`, `packages/core/src/emulator/adb.ts`
- [x] D150: gh CLI self-hosted - install tarball root-free (~/.yuika/gh), card un-gate hosted, CI loop jalan di workspace server - `packages/core/src/mcp/gh.ts`
- [x] D151: redroid remote container - Android QA di server tanpa KVM (binder), auto adb connect, setup platform-tools only - `packages/core/src/emulator/adb.ts`
- [x] Approvals remote (B8; approve/reject dari HP).
- [x] Remote control UI + bukti e2e fake-relay 13/13.
- [x] Pipeline build APK: GitHub Actions hijau + codemagic.yaml
      (android-release, versionCode = run number).
- [x] **P2-MOB-4** Persona picker + portrait (D73/D76: sheet new-chat
      `personas.list`, portrait rig Mascot shapes Orin v8 + model label).
- [x] **P2-MOB-5** Mission Control mini (D76): tab Missions lintas project
      (Running now / Recently finished), live `delegation.update` via relay;
      cron host-side menyusul bersama cron v1 (backlog PLAN fase 2).
- [x] Multi-host pick via hosts screen (D59/v1.2; D76: tap push membuka
      host terkait langsung).

Sisa (2):
- [~] **P2-MOB-3** Push notification (FCM) — pipeline LENGKAP D76: portal
      `POST /api/devices/push-token` + `POST /api/push/notify` (FCM HTTP v1,
      tanpa deps baru, env-gated), host kirim notify saat approval.request
      + replay approval pending saat remote join, mobile register token +
      tap deep-link ke host. Menunggu: project Firebase (google-services.json
      mobile + service account portal) + bukti e2e < 10 dtk device nyata.
- [ ] Distribusi Play internal track ke tester (G-BETA; butuh akun Play).

100% ketika: dua sisa di atas terimplementasi dan lulus pengujian
(device nyata + suite mobile hijau).

## F2 · Desktop app (Yuika-Desktop) — 75%

Shell desktop Tauri: host engine lokal (workshop/terminal/Docker di mesin
sendiri) atau remote ke host lain. Basis hitung: 6/8 milestone.

Selesai (6):
- [x] Tauri shell + mode switch host/remote + welcome onboarding
      (D47/D48/D56).
- [x] First-run env wizard (D67) + welcome redesign (D68).
- [x] Packaged engine (esbuild, node.exe + sqlite ABI dinamis, D65).
- [x] Host data reset: respawn engine exit-87 + factory welcome ulang
      (D70, terpasang di lib.rs; teruji user).
- [x] CI NSIS installer hijau (pin studio_ref).
- [x] Remote watch (SCR-7, screen 1fps via relay) + ikon brand set (D66).

Sisa (2):
- [x] **P2-DTL-3 / D49** Auto-update aplikasi (tauri-plugin-updater, endpoint latest.json, CI signing + stable artifact names).
- [x] **D49 lazy-config** first-run penuh tanpa env file wajib (jalur
      tanpa wizard pun bisa boot) — API boot kosong, guard + banner Settings.

100% ketika: kedua sisa selesai dan installer teruji end-to-end
(install bersih → pakai → update otomatis → reset factory).

## F3 · Design-to-code (embedded canvas) — 70%

> **Polish D90 (layers panel):** dropdown Pages diganti layers tree ala
> Canva/Figma di panel kiri — Pages → Screen (badge Monitor) → komponen
> nested (z-order depan-ke-belakang); rename inline double-click (nama =
> D95: hapus file desain (trash di file menu + konfirmasi, tool
persona design_delete_file).
D96 canvas: ruler atas/kiri + indikator kursor; smart guides snap
(edge/tengah) saat drag; props panel pakai Dropdown custom; layers
panel bisa di-fold (canvas lebih lebar).
F2 Persona Forge v2: persona BARU di luar 9 built-in - nama, deskripsi, saat boot - container yuika-ws-* + volume +
row registry milik project yang sudah dihapus dibersihkan otomatis
(delete project sudah membersihkan miliknya; ini jaring pengaman yatim).
D113: Image publik GHCR (yuika-api/yuika-web, auto-build tiap push main) +
compose pull-only + docs/TRY-YUIKA.md - nyoba Yuika 3 perintah tanpa clone.
D112: Persona rename - user bisa menganti nama tampilan persona
(id internal tetap; berlaku di prompt, picker, roster, growth, blind test).
D111: design_get_file bertahap: file besar dijawab indeks frame (bbox absolut),
lalu baca per jendela Y (yMin/yMax) atau per komponen (shapeId subtree) -
desain 2704px tidak lagi terpotong di 20k chars.
D110: Grouping komponen wajib utk Picasso: Card/Button/Navbar = frame berisi
anak (geser/center 1 panggilan, layers terstruktur, handoff 1 frame = 1
komponen).
D109: Export design: tombol PNG (halaman aktif) dan ZIP (semua halaman) di
toolbar Design; render 2x dengan font/icon/aset terpramuat.
D108: Poe copy editor canvas: minta Poe memperbaiki copywriting desain jadi
langsung di file desain (patch text saja, layout tetap milik Picasso).
D107: Picasso ritme rolling: default satu layar tuntas per bagian (live di tab
Design, lapor satu baris, lanjut otomatis); mode checkpoint tetap opsional via
playbook PICASSO-PROMPT.
D106: MCP Cloudflare Quick Tunnel: persona bisa publikasikan dev lokal ke
URL publik tanpa login (cf_quick_start -> trycloudflare.com, URL terbaru
di browser_open).
D104: card skill Persona = hanya terpasang + modal library per kategori
(equipped chips di awal, toggle langsung; kategori = domain persona).
D102/D103: Design tab font bank (Google Fonts, 90+ family per kategori,
load CDN runtime) + icon bank SVG (221 Phosphor, 9 kategori) - Picasso
dan user bisa pilih dari props panel; validasi nama EN.
D99: pretrain bawaan seluruh persona dari docs/skills (PM toolkit, PRD,
issue breakdown, triage, journey map, wayfinder, workflow grilling, AI
strategy; handoff + review loop; copywriting + docx/pdf; xlsx + dataviz +
diagram; source/user research + web scraping; LLM product engineering;
eval audit).
D98: pretrain bawaan Picasso (67 style pack + taste/color/platform/microcopy)
dan Hiro (figma-to-code, web craft, prototype); Figma dua arah:
Picasso authoring, Hiro konsumsi (dijaga test designer-wiring).
D97: semua persona dilarang emoji & em dash di output (prompt inti);
skill Picasso +typography-basics +design-language-basics (gaya, ikon
SVG pack, pairing font).
D183: upload progress — lampiran chat (chip "uploading N%" + bar,
error format eksplisit + tooltip) dan tab Files (baris progres
Upload) pakai XHR upload.onprogress; limit 64 MB; format 3D
(glb/gltf/sculpt) first-class di upload - `e2e/upload-progress.spec.ts`.
D184: vision attach + model vision terpisah - lampiran
gambar chat (png/jpg/jpeg/webp/gif) jadi blok gambar NYATA ke
provider (image_url / image / inline_data), turn ber-gambar
dirutekan ke model vision dengan provider config sendiri
(Settings > Provider, bagian "Vision model"; env YUI_VISION_*,
swap panas) - `e2e/vision-attach.spec.ts`.
D185: Angelo GUIT - skill 3d-geometry-unity + modul unity core
(classifier relasi batas + planner mesh-group + tabel kapabilitas
kernel jujur: voxel remesh/surface bridge UNSUPPORTED) + fixture
perencanaan Rathalos; persona Angelo kini baca referensi gambar
(vision turn) dan dilarang default primitive-per-part (bagian
semantik != mesh final) - plan v1.1 section 25-27 diimpor.
D186: Batch 2 pipeline manifest - modul reference core (validator
ber-error actionable + planner skala/profil/strategi deterministik)
+ skill 3d-reference-analysis + 3d-image-reconstruction: gambar
referensi -> manifest ber-bukti (observed/inferred/user_specified;
skala tak diketahui tidak pernah diklaim terukur) -> modeling plan
part-based dengan asumsi + kebutuhan unsupported tercatat.
D187: Batch 3 builder - modeling plan -> source .sculpt
deterministik (sanitasi nama, order topologis, mirror pair, fallback
konservatif + warning jujur, mat flat PBR dari estimasi) + 8 pola
geometri teruji + comparison lite (proportions/componentPlacement
saja, metrik lain dinyatakan unavailable) + report ber-uncertainty;
fixture e2e stylized + mechanical sampai GLB/PNG byte-identical;
skill 3d-geometry-planning + 3d-advanced-modeling (bundled 14).
D188: tool asset3d_reconstruct - manifest JSON -> blockout .sculpt
deterministik via tool registry (error validasi actionable, prefix
guard, file opsional); skill loop eksekusi (inspect sebelum eval,
render multi-angle, rekomendasi report = quality gate); pipeline
reference-to-3D Angelo end-to-end kini terevaluasi end to end
(DoD section 22 pasca-kernel).
D189: fix baseline composer chat (items-center; tombol kiri/kanan
sejajar baseline teks, tetap rapi saat multi-baris); expertise
Angelo artists (konsisten memory.domain).
D190: Batch 4A+4 - diagnostik topologi per part (components,
genus, watertight by-construction, degenerateTris) di facts/inspect;
quality gate kernel pass/review/fail (critical: kosong/error/terputus)
di eval + blokir PASS di report rekonstruksi; junction bbox-level;
FIX kernel revolve/torus (arg quality vs degrees tertukar - torus
penuh genus 1, revolve menyapu derajat sesuai kontrak); skill
3d-quality-control (bundled 15).
D93: klik kanan shape → "Attach to chat" — komponen desain jadi
context chat (chip + snapshot JSON, bisa dirujuk/diubah persona).
D94: delete project bersih total (design files, browser_visits,
workflow_runs, orphan delegation/checkpoint rows).
D92: interaksi ala Figma — resize 8 handle, auto-parent saat
drop/create, group/ungroup (Ctrl+G), copy/paste/duplicate, DnD
reparent di layers, upload image ke canvas + background image frame,
file menu custom + modal nama, chip Saved floating, ctrl+wheel zoom.
D91: file desain diikat per-project (dropdown hanya file project itu +
> legacy); toolbar tunggal (select file+Try it di ujung kanan sebelah
> chip Saved); delete page; props panel label-di-atas tanpa overflow.
> kontrak komponen design-to-code), eye toggle hidden, filter nama lintas
> halaman (breadcrumb), crosshair zoom-ke-shape, klik = select sinkron
> canvas.
> **Putusan ulang (D81, arahan user):** jalur connector Penpot self-host
> (instance + token + RPC) DIBERHENTIKAN — terlalu berat (requirement stack
> eksternal, token per user, schema ketat). Yang dipertahankan dari Penpot
> adalah REFERENSI: data model shapes + konsep editor. Implementasi Yuika
> sendiri: **canvas editor embedded zero-dep** (tab Design) + tools
> `design_*` — tanpa server eksternal, tanpa token, user & persona menggambar
> di file yang sama. Riwayat jalur lama: TASKS.md D79–D79c.

Selesai (2):
- [x] **Model + store + tools** (D81): pages → frame/rect/circle/text
      (parentId + z-order, fills/stroke/radius/text), JSON di
      workspace/design/, revn per mutasi; 7 tools design_* (list/create_file/
      add_page/add_shape/update_shape/delete_shape/get_file) dengan validasi
      English + ringkasan persona-friendly. Test design.test.ts 3/3 +
      designer-wiring 2/2.
- [x] **Canvas editor embedded** (D81): tab Design = editor canvas 2D
      murni (bukan iframe): render frame/rect/circle/text + grid, select +
      move + resize handles, toolbar create, props panel (fill/stroke/radius/
      text/opacity), zoom/pan, undo/redo, multi-page, autosave 1.5 dtk +
      guard revn (409 stale). Persona ↔ user melihat saling mengedit
      (polling 12-15 dtk).

- [x] **Prototype mode (D83)**: tombol "Try it" di tab Design menjalankan
      file desain sebagai prototype hidup — renderer DOM atas JSON yang sama;
      wiring on-click antar layar (interaction navigate, Figma-style, bisa
      diset user di panel props ATAU persona via design_update_shape);
      live sync: edit canvas → autosave → player re-render (~2.5 dtk poll);
      transisi layar + back history + switcher layar/halaman; hapus frame
      target otomatis membersihkan wiring.

SELESAI (D86, run nyata):
- [x] **Canvas render paritas prototype (D127)**: view auto-fit saat file/halaman dimuat (layar lebar tidak lagi terpotong off-canvas - dulu hanya tombol toolbar) + alpha label text = shape.opacity (fillOpacity 0 dari persona tidak lagi membuat label tak tergambar). ✅ D128: nama frame on-canvas hanya saat terpilih (aksen seleksi) - label nama semua komponen tidak lagi menumpuk konten canvas. ✅ D129: teks di-center vertikal di kotaknya di ketiga renderer (canvas, export PNG/ZIP, prototype) - label button presisi di tengah, dulu selalu menempel atas.
- [x] **Persona draw loop hidup**: Picasso (sesi nyata) membaca skill
design-canvas-basics lalu design_create_file + 4x design_add_shape;
artboard otomatis isScreen=true; user edit via route canvas (PUT guard
revn) terbaca balik oleh persona.
- [x] **P2-DSN-4**: Hiro (sesi nyata) design_list lalu design_get_file lalu
write_file code/demo/LoginScreen.tsx dengan mapping nama shape ke elemen
di header + token warna dari fills; regenerate setelah user edit
(#007cf7 ke #5865f2) diff 3+/3- persis perubahan desain.
- [x] **P2-DSN-6**: golden path otomatis (design-golden-path.test.ts)
hijau 2x berturut + run nyata dua arah terverifikasi lewat trace.

100% ketika: golden path jalan di project demo tanpa keluar platform.

## F4 · Persona training & QA — 100% (CLOSED)

> CLOSED 2026-11-14 (keputusan user): konsep blind test DIHAPUS TOTAL dari
> semua lapisan; papan F4 ditutup lewat Persona Forge v2 (persona mandiri +
> native functions + share import/export). Misi dungeon + readiness roster +
> QA watch tetap hidup sebagai fitur pelatihan.

Arena latihan + bukti kualitas persona: skill lahir dari misi nyata,
dinilai buta, readiness terlihat di roster; QA persona menonton layar.
Basis hitung: 6.5/9 milestone (D77 blind test infrastruktur +0.5; gerbang numeriknya menunggu penguji manusia).

Selesai (6):
- [x] **D207 (pasca-close, engine-level semua persona)**: skill
      discipline ENFORCED - matcher deterministik (nama+tag+when-
      to-use, bilingual EN+ID) meng-inject [skill hint] mengikat
      per turn (WAJIB skill_view sebelum jawab); rule core prompt
      mandatory; index prompt memuat "Use when:"; 65 skill bundled
      kaya when_to_use + tag trigger; test matcher index nyata.
- [x] Dungeon v0 penuh: misi mission.yaml, runner sandbox, skill
      inventory lifecycle draft→tested→ready, eval buta (sesi hakim),
      arena UI custom + bahan ajar file (P1-DUN-1..4).
- [x] Readiness gating di roster project (P1-DUN-5).
- [x] Persona ke-9 Sherlock Yui (QA) + toolset qa_watch/qa_snapshot/
      qa_check (P1-PER-8, Batch 14b).
- [x] SCR-6 watch QA: persona menonton live screen persona lain, event
      `qa.check.*`, laporan non-blocking.
- [x] Template misi phaser-research + misi user custom.
- [x] Metering skill/dungeon ikut usage ledger (jujur).

Sisa (1.5):
- [ ] **ROADMAP #9** Minimal 1 persona produksi lulus misi research nyata
      → skill `ready` → di-assign ke project nyata (bukti end-to-end
      nilai arena, bukan hanya demo).
- [~] **P1-PER-5** Blind test antar persona — infrastruktur lengkap D77
      (core blindtest + tab Blind test di Persona Studio: 5 prompt uji,
      jawaban anonim A/B/C, tebakan penguji, skor + gate ≥80%, reveal).
      Menunggu: run nyata dengan penguji manusia lulus gerbang 80%.
- [x] **D78** Scribe dokumen v1: docx zero-dep (ZIP + document.xml → Markdown,
      heading + tabel pipe), paging offset/nextOffset semua format, PERSONA.md
      scribe pahami nextOffset; test 11/11.

100% ketika: dua gerbang live selesai — blind test penguji manusia ≥80%
dan 1 persona produksi lulus misi riset nyata → skill ready → di-assign
ke project nyata (arena terbukti menghasilkan persona terbedakan dan
siap pakai). Keduanya hanya butuh provider live di studio Anda; semua
mekanika sudah terpasang dan teruji.

## F5 · Publish prep (GERBANG TERAKHIR) — 60%

TIDAK BOLEH dikerjakan sebelum F1-F4 100% (dikembangkan dan teruji).
Isi = gerbang alpha → beta → publik. Basis hitung: 9/15 gerbang
(6 baru di D121: runbook, load 100-sesi p95 0.83s, PUB-1, PUB-3,
PUB-4, audit dev-deps).

Selesai (3):
- [x] Staging live: studio + portal + relay produksi (notu.dev), TLS,
      update.sh + update satu-klik (D50-D52, D60-D63, D71), reset data
      (D70).
- [x] Audit keamanan prod deps = 0 vulnerabilities + gate CI (PUB-5).
- [x] Self-host docs lengkap (DEPLOY.md dua opsi + backup + update).

Sisa alpha (internal):
- [ ] Smoke E2E + skenario persona hijau di staging (G-ALPHA). ✅ D121: spec siap
      (`e2e/staging.spec.ts` + `playwright.staging.config.ts`; WAJIB akun owner -
      studio single-owner 403 utk akun lain; `STAGING_EMAIL/PASSWORD` env);
      menunggu run berkalanya (lihat RUNBOOK-ALPHA.md).
- [ ] Metering akurat < 2% vs tagihan provider; saldo tak pernah minus.
      ✅ D121: `scripts/usage-report.mjs` (rollup per model + harga price book +
      `--expect` akurasi vs tagihan, PASS/FAIL <2%); verifikasi mingguan vs
      tagihan nyata = rutinitas runbook.
- [ ] Sandbox no-escape checklist (path, network, resource, fork bomb).
      ✅ D121: matrix lengkap `docs/SANDBOX-CHECKLIST.md` + suite gated
      `sandbox-escape.test.ts` (path escape, host surface, network, fork bomb
      pids-limit); menunggu satu run di host staging dengan Docker hidup.
- [ ] 10 pengguna internal aktif 1 minggu tanpa data loss.
- [x] Runbook alpha (known issues + cara lapor). ✅ D121: docs/RUNBOOK-ALPHA.md
      (health sweep harian, metering mingguan, smoke staging, load, known
      issues, cara lapor, definisi alpha hijau).

Sisa beta (closed):
- [ ] Mobile distribusi internal track + push E2E < 10 detik.
- [x] Load 100 sesi paralel, p95 turn-start < 2 detik. ✅ D121:
      `scripts/load-test.mjs` (zero-dep, SSE time-to-first-event p50/p95/p99);
      terukur 100/100 OK, p95 0.83 dtk, wall 32.6 dtk (stack lokal tsx + mock
      provider, laptop; rerun di VPS saat beta sebagai bukti produksi).
- [ ] Analytics dasar (activation, retention, cost per workspace).
- [ ] Support channel + feedback widget + triage SLA internal.
- [ ] Security review ulang terminal/browser/relay scope.

Sisa publik repo:
- [x] **PUB-1** THIRD-PARTY-NOTICES.md regenerasi. ✅ D121: 268 paket via
      `scripts/gen-notices.mjs` + special notices (docs/PUB-AUDIT.md).
- [ ] **PUB-2** Keputusan lisensi final (BSL/PolyForm/open-core).
- [x] **PUB-3** Bersih artefak internal + audit secrets/history git. ✅ D121:
      343 commit discan (semua match = fixture test), Orin Playground dihapus,
      temuan di docs/PUB-AUDIT.md (URL notu.dev: keputusan scrub terakhir).
- [x] **PUB-4** CONTRIBUTING.md + CLA/DCO + cek trademark Yuika/Orin. ✅ D121:
      CONTRIBUTING.md (DCO tanpa CLA + trademark note); pendaftaran PDKI di
      luar repo.
- [x] `npm audit` dev-deps (6 vuln toolchain dev) ditutup atau waivered.
      ✅ D121: vitest 2.1.9 -> 5.1.0 semua workspace; total 0 vulnerabilities
      (prod & dev), tanpa waiver; semua suite hijau pasca upgrade.

100% = siap push repo publik dan mengundang beta tester.

---

## Ditangguhkan (post-publish; bukan penghalang F1-F5)

Keputusan sadar, bukan hilang. Dirinci kembali saat masuk fasenya:

- **Autonomy suite**: cron natural-language + blueprint (AGT-1), kanban
  review gates (AGT-2), curator skill basi (AGT-3), knowledge base
  pgvector (AGT-4), background jobs web push (DEL-2).
- **Billing** (CRED-5/6, BIL-1): free tier sampai launching (keputusan
  Batch 11).
- **Growth penuh**: skin/event/achievement design (GROW-1), timeline UI
  varian unlock (GROW-2).
- **Figma connector** (STU-5): opsional, tergantikan jalur Penpot F3.
- **DevTools embed** (SCR-5): opsional, bisa diserap ke QA bila butuh
  DOM inspector.
- **Workflow yaml eksternal** (FLOW-1 sisa): reuse template lintas
  project; engine saat ini template + brief chat-driven.
- **Delegation queue v1** (DEL-1 sisa): antrian saat cap + prioritas
  front + auto-pause saat budget warn.
- **Iterasi berantai** (PM-6): run berikutnya dari delta hasil testing.
- **Vault related-origins lintas domain** (VLT-4 lanjutan: SSO chain
  capture).
- **P3 ekosistem**: marketplace persona/skill/MCP, teams multi-user,
  voice per persona, eval harness, self-host license server.
- **P4 skala**: visual workflow builder, sandbox microVM, enterprise.

---

## F6 · Diagram Maker (visual workspace) — 100% CLOSED

Persona menulis dokumen visual deklaratif (.diagram.json); user melihat
tab Diagram read-only (canvas Yuika, zoom/pan, export PNG). Semua persona
bisa (tool diagram_write + skill).

Selesai (2):
- [x] **v1 (D172)**: 7 node (text/shape/table/chart bar-line-pie/image/
      metric/code) + edge arrow/line/dashed; renderer canvas 2D satu jalur
      (preview = export); gating tab = file ada di project.
- [x] **D177**: metric gap value→delta proporsional (~14px, fs
      auto-budget) + sheet JSON reveal slide/fade 220ms.
- [x] **D176**: polish dari output nyata — annotation jadi hover
      tooltip (marker di node) + notes strip saat export PNG; metric
      stack label→value→delta; text node center; footer center; edge
      routing anchor-sisi + obstacle-aware; JSON source side sheet.
- [x] **v2 (D174, spec enhancement user)**: bentuk visual mengikuti makna
      informasi — 12 chartKind (tambah donut/area/stacked-bar/waterfall/
      lollipop/scatter/heatmap/funnel/bullet + unit/showValues/reference/
      axisLabels), node timeline (gantt) + group (swimlane), rel edge
      semantik (10 tipe, warna konsisten) + routing ortho/curve, legend/
      annotation anchored/footer, auto-layout (flow/tree/grid, x/y opsional
      = data terpisah dari rendering), lint layer actionable (overlap/clip/
      orphan/cycle/dsb) dengan loop self-correct tool → persona, band lint
      amber di tab utk user. Renderer dipecah 5 file (<800 baris masing2).
- [x] **D175**: export kode = view/copy/download JSON source dari tab
      (pretty-print; fallback raw utk debug output persona invalid).

Sisa (roadmap, prioritas rendah sampai ada permintaan):
- [x] **D228**: 7 chartKind baru — radar (3-8 axes, 1-3 series),
      histogram (values mentah + bins auto sqrt clamped), box-plot
      (kuartil interpolasi linear + fence 1.5*IQR + outlier), treemap
      (squarified Bruls, flat 1 level), cohort (retention %, null =
      absent), sankey (layer DAG jalur-terpanjang, band + ribbon,
      siklus ditoleransi), network (force-directed BER-SEED deterministik
      — mulberry32 + seed hash konten graph, invariant preview = export
      tetap utuh). Statistik + layout murni di core (advanced.ts,
      isomorphic + unit-test), renderer web dipecah charts-stats.ts +
      charts-flow.ts (boundary <800 baris). Geo map DULU di-DEFER
      (concern lisensi data boundary + bundle) — LUNAS D231 lewat
      silhouette stylized embedded (lihat checklist).
- [x] **D231**: geo symbol map chartKind `geo` — keputusan data:
      TIDAK membundel dataset boundary (lisensi/bundle); silhouette dunia
      stylized di-author sendiri (public domain, ±340 titik, ~3KB) di
      core geo.ts + proyeksi equirect 2:1 murni + marker radius
      sqrt(|value|) (persepsi area) + label flip deterministik; skema
      zod (points 1..40, lat ±85, lon ±180) + default 480x300 + lint
      (geo-dense >24, geo-mixed-values); renderer web graticule 30°,
      silhouette fill lembut; skill 2.3.0 dengan geo honesty rule
      (stylized, bukan survei).
- [x] **D229**: seleksi node di tab Diagram — click = single,
      Shift+click = toggle, Shift+drag = marquee multi; overlay aksen
      di canvas interaktif (export PNG merender doc terpisah →
      seleksi tidak pernah bocor). Tombol Attach to chat → chip
      composer → blok JSON node verbatim ditanam ke pesan user
      (paritas D93 design / D180 sculpt: transparan, ter-persist,
      bubble merender chip + JSON collapsed).
- [x] **D230**: progressive delivery — aturan prompt inti universal
      (semua persona bekerja bertahap: file dibuat dini, save tiap
      inkremen, status satu baris antar tahap) + skill diagram-maker
      staged draft + live reload konten: page scan pakai mtime per
      file (bukan hanya munculnya file) → rev naik saat path sama
      di-rewrite mid-turn → tab reload. FileNode kini membawa
      `mtime` (contract + core).
- [x] **D242**: export CSV data + Print/PDF — core diagram/csv.ts
      (csvCell RFC 4180-lite: quote koma/quote/newline; nodeCsvTable
      semua 20 chartKind + table node — series/categories, scatter
      x,y,label, heatmap matriks, histogram mentah, box-plot format
      panjang, treemap, cohort periods, sankey/network label-via-
      indeks, geo lat/lon, bullet value/target; diagramCsv satu file,
      node data >1 → seksi `# node "title"` — murni data isomorphic).
      Tab Diagram: tombol Export CSV (nama `<file>-data.csv`, toast
      jumlah node data) + Print / PDF (iframe tersembunyi, @page
      landscape, gambar 2x JALUR RENDER SAMA dengan export PNG —
      invariant preview=print=export utuh; data-printed = state jujur
      bahwa print() terpanggil). KEPUTUSAN: SVG vektor ditunda —
      butuh renderer kedua (divergensi risiko invariant),
      print-to-PDF + PNG 2x + CSV menutup kebutuhan print & data.
- [x] **D243**: view filter read-only (interaksi output terakhir) — core
      diagram/view.ts: filterDiagramDoc({hiddenSeries, collapsedGroups})
      (collapse = drop anak group + edge yang menyentuh, group frame tetap;
      hiddenSeries = series bernama dibuang; doc ASLI tak tersentuh) +
      chartLegendItems/groupNodes/isViewPristine. Web: sheet Data (node
      terpilih → tabel data + CSV per node), chip series = legend filter
      (aria-pressed), baris In-group Collapse/Expand, banner View
      filtered + Reset + chip expand group (anak tersembunyi tetap
      terjangkau). INVARIANT: export PNG/CSV/Print selalu dari doc
      pristine — filter view tidak pernah bocor ke file (paritas D229).
      Tab tetap read-only: editing milik persona.

- [x] **D232**: rekomendasi chart otomatis — core
      diagram/recommend.ts (heuristik deterministik: deteksi kategori
      temporal tahun/bulan/kuartal/minggu → line/area; part-to-whole
      ≤6 positif → pie, banyak → treemap, ada negatif → waterfall;
      sampel mentah → histogram; grup mentah → box-plot; x/y → scatter;
      alur bernilai → sankey, relasi → network; lat/lon → geo; retensi
      → cohort; goal boost 12 poin) + tool `diagram_recommend`
      (read-only; balas ranking + reason + topScaffold node siap
      diagram_write) + toolset 10 persona + skill 2.4.0 (section pick
      automatically). 32 test baru.

## F7 · Sculpt Studio (3D assets) — 100% (CLOSED)

- [x] **D230**: progressive delivery — sculpt-studio 1.7.0: save IN
      STAGES di satu path stabil (bukan "simpan sekali di akhir");
      pipeline blockout → structure → components → materials → QC
      dengan status satu baris tiap tahap; tool asset3d_eval ikut
      mendorong staged saves; viewer me-render ulang tiap re-save
      dengan kamera user dipertahankan (keepCamera) sehingga aset
      terlihat tumbuh dari sudut yang sama.

Aset 3D stylized statis untuk project web/game/video, ditulis
persona lewat DSL dan dihasilkan in-process (deterministik,
zero-GPU, lisensi bersih). Keputusan arsitektur: rewrite clean-room
(preseden Design Studio/Penpot), kernel @yuika/sculpt + manifold-3d
(Apache-2.0) — bukan engine eksternal. Dokumen induk:
PLAN-DIAGRAM-3D.md Bagian 2 (rewrite D173).

Selesai:
- [x] **D173**: package @yuika/sculpt v1 — DSL `.sculpt` (grammar
      Yuika: part/boolean/postfix ops, mat PBR, pivot/parent,
      reserved light/anim/tex/bone informatif) + evaluator manifold
      in-process deterministik + GLB writer + PNG rasterizer studio
      + facts per part; tools asset3d_eval/inspect/render (tanpa
      spawn, approval prefix); skill sculpt-studio bundled designer;
      test kernel nyata 26+10.

Sisa (tangga lengkap di PLAN-DIAGRAM-3D):
- [x] D174: tab Sculpt web — three.js lazy viewer + live preview (kernel @yuika/sculpt/web jalan di browser, preview = export; shim vendor manifold utk trap node:module emscripten) + facts + source + e2e.
- [x] D175: persona Angelo Yui (paket persona ke-10: shape dome, leaf executor, asset3d_* + diagram_write, bundled diagram-maker pertama + sculpt-studio) + forge kategori 3D assets + e2e.
- [x] **D176**: bank skill 3D craft — port 12 skill dari koleksi
      open-source Skills-main (MIT, Meng To): 8 bundled Angelo
      (material PBR metal/wood/cloth/paper, high-res textures,
      camera lenses, workspace light, sky) + 4 recommended
      (modular buildings, retro consoles, water, character rig).
      Kategori skill "3D" baru di galeri + kosakata test.
- [x] **D177**: viewer Sculpt FIX — model benar-benar tergambar
      (bug mount canvas sejak D174: viewer tidak pernah dibuat,
      probe e2e salah canvas) + background gelap --color-canvas
      senada canvas design/diagram + e2e asersi model terlihat
      (regresi scene nyata user).
- [x] **D180**: Sculpt multi-select part (click / Ctrl+click / Shift+drag
      marquee + highlight emissive) + **Attach to chat**: part terpilih
      jadi chip composer, blok source verbatim ditanam ke pesan user
      (persist di riwayat, persona iterasi via chat) — paritas konsep
      D93 design attach + D139 marquee.
- [x] **D200**: pose statis `pose joint=deg` - rig ladder rung 2:
      variant hemat-space (salin .sculpt + edit baris pose; BIN GLB
      byte-identik antar variant, pose = node matrix T(P)·R·T(-P);
      PNG render posed; slider live di viewer web, preview-only).
- [x] **D201**: inspect modes + view sharing + timing - Rig view
      (ghost + helper joint read-only: pivot/tripod/ring/pose-
      marker/hierarki, rebuild saat pose digeser), UV view (chart
      TEXCOORD_0 2D + label part + pesan jujur bila UV hilang),
      Export view to PNG (D204: real render - rasterizer kernel
      pada pose kamera user, cahaya dihitung ulang, geometri posed;
      canonical tetap asset3d_eval),
      timing per-section (BuildTimings + sections di tool result +
      durationMs iterasi refine + busy elapsed di UI), reasoning
      tertutup default + pill/modal thinking live (thinking
      progress mm:ss + tail; live-only).
      D203: accordion + pill dihapus; kini hanya indikator avatar
      (44x44 button) + modal (auto-scroll pintar, tetap terbuka
      setelah selesai, fokus balik) + riwayat waktu per iterasi.
- [x] **D206**: render kernel v2 (ulasan expert) - determinisme
      lintas mesin (dmath: Math.sin/cos/pow/hypot diganti operasi
      dasar iterasi tetap), normal crease-angle 40 derajat + weld,
      shadow map key-light PCF, SSAO ambient, SSAA 2x opsional,
      soft-clip linier (bukan ACES), near-clip Sutherland-Hodgman,
      debug backface magenta; ruangan: light space=world + part
      shadowonly; agent: asset3d_render clay + views multi-sudut
      satu perintah; facts renderVersion + placement heuristik;
      skill baru 3d-universal-forms (panduan universal 3 lapis)
      bundled Angelo; RENDER-KERNEL.md status D206; 11 test
      adegan tetap (render2.test).
- [x] **D205**: fitur attach-view-to-chat dihapus end-to-end
      (part-attach D180 tetap; export PNG D204 tetap); preview viewer
      anti-silau (environmentIntensity 0.25 + ACES tone mapping -
      sebelumnya IBL penuh + 3 lampu tanpa tone mapping, highlight
      metal ter-clip putih); docs/RENDER-KERNEL.md baru (referensi
      konsep render kernel utk konsultasi expert).
- [x] **D202**: kamera drone free-fly di viewer - toggle orbit/
      drone (icon Drone), W/A/S/D + Q/E gerak, drag = look, wheel =
      dolly, Shift = boost, Esc = kembali orbit; kecepatan diskalakan
      ke ukuran model; klik-seleksi + marquee tetap hidup; modul
      drone.ts (viewer.ts tetap < 800 baris). Export/attach view
      tetap render angle kamera manapun (D204: real render).
- [x] **D219**: keyframe anim - statement `anim`/`key` (track + key
      ABSOLUT, rot Euler XYZ derajat/pos/scale, ease linear|step),
      ekspor glTF animations (SCALAR times + VEC4 quaternion/VEC3,
      channel per part node; tanpa anim = byte lama identik), facts
      ringkas, viewer autoplay LoopRepeat, kernel PNG rest pose
      (batas terdokumentasi). `anim` keluar dari reserved words.
- [x] **D221**: soft triplanar UV - statement `uv planar|box` per
      part; box = kunci dominan per vertex dari normal face
      terakumulasi (cross = 2x luas), tanpa vertex splitting (mesh
      kanonik utuh; interpolasi zona 45 derajat lembut, bukan seam
      keras); UV dihitung SEKALI di eval (part.uvs) = satu sumber
      untuk GLB TEXCOORD_0 + raster + bake; facts uv mode. `uv`
      keluar dari reserved words.
- [x] **D222**: procedural texture slots - statement `tex <pattern>
      scale=4 color2=#hex` (checker/stripes/dots/grid/grain/noise/
      weave, semua periodik [0,1) tile seamless; value-noise lattice
      wrap + hash integer Math.imul, bukan Math.random). Kontrak tiga
      jalur: kernel raster (UV barycentric perspektif-koreksi per
      corner D221+D222), bake (srcUvs kanonik per texel), GLB (UV x
      scale + sampler REPEAT 10497 + tile PNG 128 ter-embed,
      baseColorFactor putih + baseColorTexture). Tanpa tex =
      byte-identik (diverifikasi silang dua tree git worktree).
      `tex` keluar dari reserved words.
- [x] **D223**: eased keyframes - ease=in|out|inout (kuadratik/
      kebalikan/smoothstep) per key; ekspor densify-LINEAR 8 subkey
      per segmen (waktu strictly increasing, nilai eased eksak, rot
      di-densify di ruang Euler sebelum quaternion; linear/step
      tidak berubah byte). easeFactor diekspor untuk test formula.
- [x] Lapis 2 texture (D221/D222): soft triplanar `uv box` + tekstur prosedural `tex` (checker/stripes/dots/grid/grain/noise/weave, tile seamless periodik, konsisten kernel raster + bake + GLB embed tile PNG REPEAT).
- [x] **D212**: kernel v4 (konsultasi expert) - slope-scaled shadow
      bias (acne hilang sampai 60+ derajat), SSAO acuan bidang
      (lantai datar AO=255), part alpha<1 di-skip (warna+shadow),
      shadowRes default 512, RENDER_VERSION 4, 14 test golden baru
      (render4.test: flat-floor AO, acne 45/60/70, contact shadow,
      alpha skip, determinisme).
- [x] **D213**: craft rules Angelo (SKILL 1.3.0) - complexity
      triage Tier 1-3 (hard static/parametric/organic hero),
      anti-primitive-soup (epsilon 0.002, bevel radius 0.008-
      0.025), tabel material PBR family, self-check 5 detik,
      klaim basi dihapus (bevel kini ada, kernel v4).
- [x] **D214/D215**: BAKING fase 6 (spec P2) - bakeScene
      deterministik (AO raycast geometrik per sampel + interior
      proporsional luas, box unwrap 3x2 region atlas, texel
      lighting formula kernel persis, dilasi padding, invalidation
      hash FNV-1a per spec 12.3) + writeBakedGlb (KHR_materials_
      unlit, atlas PNG ter-embed, sampler CLAMP anti-bleed,
      byte-deterministik) + tool `asset3d_bake` (baca .sculpt →
      tulis <stem>-baked.glb + report kontribusi/invalidation/
      timing; artefak derivatif terpisah dari GLB kanonik per
      spec 12.4). Tanpa spekular (view-dependent, jujur).
- [x] **D216**: operator parametrik Tier 2 - roundedBox (hull 8
      bola sudut, r=0 = cube), lathe (alias revolve), tube
      (path 2D XY + sambungan bola, cap round/flat), sheet
      (grid tipis + gelombang dsin/dcos deterministik; volume
      w·d·t terpelihara persis di bawah wave = oracle).
- [x] **D217**: preset material - mat fabric/concrete/wood/metal/
      glass/matte_plastic (bareword pertama atau preset=);
      override eksplisit menang; glass alpha 0.35; GLB material
      name fallback preset; parseBareArgs izinkan 1 bareword
      sebelum named.
- [x] **D218**: blend organik smin-style - statement `blend r`
      (setelah boolean; 2 pass Jacobi Laplacian berbobot seam =
      dua jarak permukaan terkecil; melting konveks/isian cekung
      seperti tanah liat; deterministik; round-trip Mesh manifold
      dengan fallback warning).
- [x] D182: lighting authoring - slot `light` (key/fill/rim/ambient,
      field opsional, default kamera-relatif; backward-compat byte
      PNG) mempengaruhi render kernel + viewer; facts row Lights.
- [x] **D227**: photo comparison foto nyata - tool `asset3d_compare_photo`:
      eval + render DETERMINISTIK kernel (az/el, default iso 35/18,
      w/h 640) + foto referensi -> judge slot vision (D184) dengan
      kontrak JSON ketat (viewpoint + skor 0..100 lima metrik:
      silhouette/proportions/components/details/colors + catatan
      per metrik); parser brace-matched + clamp; rekomendasi
      deterministik dari metrik terburuk (sejajar compare.ts: >=80
      pass, >=50 refine). JUJUR: skor = estimasi model vision
      (assessedBy vision, model dilaporkan), bukan pengukuran;
      guard path foto = spirit loadImageBlocks; butuh slot vision,
      tanpa itu tolak jujur; bebas-approval (baca + provider call);
      menutup metrik yang D187 tandai unavailable terhadap foto.
      Skill 3d-quality-control 1.1.0 (workflow step 7 + honesty
      section 8). F7 CLOSED.
- [ ] AOV-lite (fase Nolan).
## F8 · Video Studio (code-to-video) — CLOSED (100%)

Keputusan arsitektur (diskusi user 2026-12-22):
- Code-to-video: dokumen deklaratif `.video.json` (bukan timeline editor
  GUI); render deterministik function-of-t; persona = satu-satunya
  penulis (read-only by design, pola diagram/sculpt).
- Storyboard-first: storyboard = `.diagram.json` TERPISAH (moodboard
  image node, alur = edge, timing = timeline node) → tab Diagram + lint
  + attach D229 jalan gratis; scene video merefer `storyboardNodeId`
  (shared scene ID → review dua arah di Batch C).
- Nolan = sutradara (persona ke-11) + crew paralel: Pierre (yui-scholar,
  riset) + Poe (yui-scribe, naskah) via delegation existing.

- [x] **D233 (Batch A)**: core `video/` — model zod (scene id unik,
      t1 > t0, NO overlap; kinetic-text budget 240; image path+fit;
      voice text+tone utk pacing) + lint (gap, opening gap, rapid cut
      <1.5s, static >12s, voice-pace ~2.5 kata/detik, caption panjang,
      tanpa storyboard ref) + tool `video_write` (approval
      code|docs|reports|videos, lint report self-correct) + export
      `@yuika/core/video`. Persona yui-nolan (manifest + toolset +
      skills + delegation crew + PERSONA.md storyboard-first) + skill
      video-director 0.1.0 (grammar, timing craft, honesty: preview
      silent, no camera moves). Web: tab Video (gating file ada, poll
      mtime signature D230) + player canvas (play/pause rAF, scrub,
      counter scene, voice-over muted indicator, progress bar) + klik
      file .video.json di tab Files → tab Video. 18 test core + 1
      persona roster + e2e video (tab, scrub pixel accent, lint bar,
      Files routing).
- [x] **D234 (Batch B1)**: motion keyframe per scene (panX/panY/zoom,
      grammar `keys: [{t, value, ease}]` paritas sculpt D219/D223;
      t lokal scene, key pertama wajib t:0, ease linear/in/out/inout
      kuadratik; evaluasi murni `evalKeyTrack`/`sceneMotion` di core
      (function-of-t), render di preview (transform hanya visual,
      overlay diam); lint: static-scene sadar amplitudo gerak,
      motion-keys-overflow, contain-pan. Gate storyboard-first jadi
      MEKANIS: `video_write` arg `storyboard: path` → verifikasi
      cross-file setiap scene.storyboardNodeId ada di node storyboard
      (mismatch = ditolak, file tidak ditulis). Pipeline crew paralel
      (Pierre riset + Poe naskah): skill 0.2.0 + PERSONA Nolan — dua
      delegate_task dalam SATU pesan dieksekusi paralel (Promise.all
      loop; max_concurrent runner).
- [x] **D235 (Batch B2)**: visual kind `sculpt` — scene 3D dari file
      `.sculpt` workspace + `anim` (nama track, dimainkan sinkron jam
      video: `mixer.setTime(tLocal)` deterministik, scrub mundur aman,
      BUKAN wall-clock autoplay) + `camera` {az, el, dist} framing
      deterministik; `motion` pada scene sculpt menggerakkan KAMERA
      (zoom = jarak, pan = geser target). Compositor: layer three.js
      passif baru (`lib/video/sculptLayer.ts` — tanpa orbit/selection;
      GLB bytes kernel browser, invariant preview = export; env + ACES
      senada viewer) di-layer DI BAWAH canvas 2D transparan (overlay
      caption/counter/progress tetap 2D). Gate sculpt mekanis di
      video_write (pola storyboard): file .sculpt wajib terbaca +
      parse (parseSculpt), anim wajib ada di track file — mismatch
      DITOLAK sebelum tulis. Lint: sculpt dengan anim = bergerak
      (bukan static >12s); tanpa anim = static. Crew Nolan + Angelo
      (yui-angelo masuk can_spawn; skill 0.3.0 + PERSONA). Trap
      didokumentasikan: rot key 0→360 dua-key = quaternion identitas
      (anim no-op) — pakai 300 atau multi-key.
- [x] **D236**: e2e crew multi-persona NYATA (mock provider FIFO):
      Nolan mengirim SATU pesan dengan diagram_write (storyboard)
      + DUA delegate_task (Pierre riset + Poe naskah) — anak
      dieksekusi paralel, menulis berkas ke workspace PROJECT yang
      sama; Nolan merge via video_write dengan storyboard gate
      (beat id cocok lintas file, verifikasi nyata); tab Video
      merender hasil. FIFO mock antar dua anak paralel = race →
      script anak race-safe (teks final identik; assertion hanya
      keberadaan berkas, bukan attribution persona).
- [x] **D237 (Batch C)**: seleksi section = scene (range t + komponen:
      visual kind + caption + voice + storyboardNodeId). Strip scene
      di tab Video: click = pilih satu, Shift+click = toggle;
      scene terpilih di-highlight outline accent di progress bar
      canvas (murni display player; doc tetap read-only by design).
      Tombol Attach to chat → payload verbatim per scene (kap 2 file
      × 8 scene) + ringkasan "id t0-t1s (kind [beat])" → chip
      composer FilmSlate + blok [video sections attached] ditanam ke
      pesan (persist di riwayat, dirender ulang sebagai chip + JSON
      collapsed — bukan JSON polos). Revisi partial = scope: user
      attach HANYA scene yang ingin diubah → persona revisi konteks
      itu, tulis ulang file utuh (konvensi satu write penuh per
      revisi — paritas design/diagram/sculpt). Dua arah: payload
      menyertakan storyboardNodeId + hint baca storyboard; attach
      diagram D229 (node id) membawa sisi board ke konteks yang
      sama. UI dua arah: video_write PERSIST arg storyboard ke doc
      (field optional) → tombol Storyboard di tab Video membuka
      board di tab Diagram. Skill 0.4.0 (section menerima attach:
      blok = scope revisi) + PERSONA Nolan step 5.
- [x] **D238 (Batch D1) — player craft + artifact card**: baris kontrol
      player: frame-step ±1 frame (1/fps; render deterministik
      function-of-t), speed 0.5x/1x/2x (multiplier wall-clock, ganti
      mid-play reset acuan), loop (Repeat toggle, ujung → balik 0),
      chip scene AKTIF di-highlight di strip (posisi scrub). Kartu
      ARTEFAK .video.json di chat: video_write result kini membawa
      bytes (pola write_file) + isDocArtifact menerima .video.json →
      kartu (ikon FilmSlate + bytes + rev dedupe) + tombol "Open in
      Video tab" (wiring onOpenVideo bubbles → page → tab Video).
      Register video_write di writeCards live + hydration tool rows.
- [x] **D239 (Batch D2) — export video file**: tombol Export di tab
      Video → lib/video/export.ts: canvas resolusi DOKUMEN (bukan box
      player) + captureStream(fps) + MediaRecorder VP9/VP8 → blob .webm
      (download). SATU jalur render dengan preview (renderVideoFrame
      + opt overlay:false — chrome player [chip voice, counter,
      progress bar, outline seleksi, teks gap] DILEWATI; konten scene
      tetap) → invariant per-frame preview = export. Scene sculpt:
      layer WebGL export terpisah resolusi doc (kernel sama, dpr 1)
      dikomposit DI BAWAH overlay 2D; ganti file .sculpt mid-timeline
      → setSource on the fly. Warmup image asset sebelum encode. Batasan
      jujur (header modul): REALTIME (8s video = 8s ekspor — offline
      lebih cepat itu batch WebCodecs), TANPA AUDIO (TTS batch D3).
      vitest.config.ts web baru: alias @ → src (modul dengan alias
      kini bisa ditarik unit test).
- [x] **D240 (Batch D3a) — TTS voice-over preview**: core
      @yuika/core/tts (generateContent AUDIO → PCM L16 → WAV;
      tone→voice prebuilt Kore/Aoede/Puck + style prompt; env slot
      sendiri YUI_TTS_API_KEY/_BASE_URL/_MODEL, parsial = mati,
      pola vision D184). Route POST /api/projects/:id/tts — cache
      per project .yui/tts/<sha1>.wav (naskah identik tidak
      di-sintesis dua kali); 503 jujur bila belum dikonfigurasi.
      Player: audio per scene di-fetch saat PLAY (offset t-t0,
      HTMLAudio), scrub/pause/scene berganti = senyap; gagal →
      status per scene (no retry spam) + chip canvas tetap
      "voice-over (muted)" + ikon SpeakerSlash. mock-provider e2e
      + endpoint generateContent AUDIO (sine 440Hz deterministik,
      rekaman GET /__tts). FIX race gate tab (kelas bug D238):
      mainTab "video" kini lolos gate bila videoPath di-set
      eksplisit (klik "Open in Video tab" saat file baru — dulu
      poll 4s belum menemukan file → tab di-revert ke chat).
- [x] **D241 (Batch D3b) — mux audio ke export**: exportVideoDoc
      menerima fetchVoice — scene ber-voice di-sintesis (route TTS +
      cache server, dedup per tone+naskah), di-decode ke AudioBuffer,
      dijadwalkan t0..t1 (dipotong di akhir scene) di
      MediaStreamAudioDestinationNode; trek audio digabung canvas
      stream → MediaRecorder satu file (vp9,opus → vp8,opus → webm).
      Sinkron: loop video di-offset LEAD (0.15s) sama dengan lead
      penjadwalan audio → scene audio & visual sampai di trek
      rekaman pada momen dinding yang sama. Scene gagal fetch →
      senyap untuk scene itu, toast jujur "voice-over partial";
      tanpa voice → export video-only seperti D239. E2e D241: download
      .webm + toast "(voice-over included)" + mock /__tts menerima
      kedua naskah scene.
- [ ] Batch D: encode (WebCodecs/MediaRecorder client-side) + TTS
      voice-over (Gemini) + export file video.

## Selesai (konteks; tidak dibahas lagi di papan ini)

Workbench studio multi-tab (Batch 6), workflow engine + steering + board
(FLOW-2..8), project entity + roster + TaskTree (PRJ-1..8), delegation
isolation/steer/pause (DEL-3/4), vault v0 + fill_login (VLT-4/5), live
browser + screen watch (Batch 14a, SCR-1..4/6/7), workshop persisten
(Batch 13), dungeon arena v0 (lihat F4), usage metering + budget (CRED),
multi-model router + smoke (MDL), SSO portal-only + pairing + unlink +
devices (PRT-1..10, portal live), growth v0, terminal + commands log,
MCP catalog/trust/audit, deploy & ops (D50-D63, D70, D71), env wizard +
welcome desktop (D67/D68), Codemagic MCP + skill (D69).

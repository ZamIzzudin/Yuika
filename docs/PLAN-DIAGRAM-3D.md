# PLAN: Diagram Maker + 3D Assets Studio (Angelo) + arah Nolan

Riset dan rencana pengembangan dua fitur major (plus arah masa depan
video studio). Disusun setelah membedah Sculta, arsitektur design canvas,
skill bindings, dan bank skill eksternal (Skills-main karya Meng To).

## Bagian 1: Diagram Maker

### Kebutuhan (dari user)

- Tab baru yang muncul saat ada file diagram di workspace.
- Konsep ala draw.io tapi: READ-ONLY bagi user (murni dokumentasi visual
  dari persona ke persona atau persona ke user).
- Guna: alur, konsep, statistik; laporan riset visual (screenshot, data,
  tabel) untuk pitching.
- Persona membaca/menulis via raw code; user melihat preview; export PNG
  untuk dibawa keluar sistem.
- SEMUA persona punya skill diagram maker.

### Keputusan desain

**Format file: JSON deklaratif milik Yuika, disimpan sebagai file project
biasa ber-ekstensi `.diagram.json`** (contoh `reports/tts-landscape.diagram.json`).

Pilihan ini dibanding mermaid/D2 murni karena kebutuhan user melampaui
flowchart: tabel, chart, metric, dan embed screenshot tidak didukung
mermaid; JSON juga paritas dengan model design (persona sudah biasa
menulis shape JSON), tervalidasi zod di contracts, dan aman di-attach ke
chat sebagai file.

Skema inti (contracts, zod):

```
DiagramDoc {
  format: "yui-diagram", version: 1,
  title, size {w,h},
  nodes: [
    { id, type: "text" | "table" | "chart" | "image" | "shape"
            | "metric" | "code",
      x, y, w, h, style? ("card" | "plain"),
      // per type: text, rows/columns, chartKind+data,
      // path (file project, mis. screenshot), shapeKind
      // ("rect"|"circle"|"diamond") + label, value+label }
  ],
  edges: [ { from, to, label?, kind: "arrow"|"line"|"dashed" } ]
}
```

Node types menutup semua use case user: shape+edges = alur/konsep; chart
(bar/line/pie) + metric (angka besar) + table = statistik/data; image =
screenshot hasil riset/emulator; text/code = narasi.

**Renderer: canvas 2D ala design canvas, TANPA editing.** DiagramTab =
mini DesignCanvas read-only: auto-fit saat buka, zoom/pan, node digambar
dengan token visual Yuika (radius, warna surface, font) sehingga gaya
konsisten dengan aplikasi ("style dari komponen project"). Canvas 2D
dipilih (bukan SVG) supaya export PNG tinggal reuse pola D109/D140:
render ulang ke offscreen canvas 2x lalu download (satu jalur render,
preview = export).

**Tools (registry core, dipasang di toolsets SEMUA persona bundled):**

- `diagram_write(path, doc)` - tulis + validasi skema (tolak doc rusak).
- `diagram_read(path)` - baca raw JSON (persona melihat pekerjaan lain).
- Export PNG = tombol di tab (user); persona cukup attach file
  `.diagram.json` (kartu artefak file sudah ada).

**Skill:** `packages/skills/diagram-maker/SKILL.md` (kategori docs,
status ready) - panduan skema + kapan pakai node apa + guideline layout
(koordinat, spacing, jumlah elemen) + pola laporan riset visual.
Di-attach ke 9 persona bundled via skills.yaml masing-masing (kelihatan
di UI skill persona), melengkapi skill `diagram-design` yang sudah ada
(grammar visual diagram, milik Nighty).

**Aktivasi tab:** FileTab klik file `.diagram.json` -> buka tab Diagram
(pola klik file design -> tab Design); tombol tab Diagram muncul saat
persona aktif adalah persona mana pun dan file diagram ada di project.
Kartu artefak chat untuk file diagram mendapat tombol "Open".

### Kompatibilitas arsitektur

- contracts: skema zod baru (pola design model).
- core: 2 tool baru + validasi (mengikuti pola design tools; tanpa store
  baru - file project biasa lewat files API).
- web: DiagramTab + renderer canvas + export (reuse designExport helper
  slug/download; draw functions baru).
- TANPA dependency baru. Tanpa service baru.

## Bagian 2: 3D Assets Studio + persona Angelo Yui

### Riset Sculta (referensi D:\projects\sculta)

Intisari yang kita ambil (pola Hermess/Penpot/Lakar/TapFlow: serap
konsep, bangun dengan gaya Yuika, tanpa MCP):

1. **Bahasa pipe deklaratif** (`box(4,2,0.4) | bevel | cut(cyl(...))`)
   + selector semantik (`top_rim`, `vertical`, bukan indeks vertex) -
   dirancang agent-first: kompak, token-efficient (3.5x lebih hemat dari
   bpy), sulit salah.
2. **Headless eval**: kode -> mesh watertight manifold -> export GLB
   (PBR + UV) + PNG render studio (zero-GPU, milidetik) + SVG blueprint.
3. **Craftsmanship lint + inspect**: fakta geometris deterministik
   (ketebalan dinding, simetri, genus) + contact graph perakitan.
4. **Engine = proses terpisah kecil**: WASM ~0.8 MB via npm
   `sculta-3d`, jalan di mana pun Node jalan.

Yang dibuang: layer MCP server (kita panggil CLI langsung dari core,
pola adb/gh), goal-planner cross-engine, bridge Blender. Yang kita
bangun sendiri dengan gaya Yuika: file workflow di project, tools
native, tab viewer interaktif, persona, forge category, artifact cards.

### Temuan lisensi (KRITIS)

Sculta berlisensi **GPL-3.0**. Konsekuensi: kita TIDAK men-vendor kode/
wasm Sculta ke repo Yuika (proprietary) dan tidak menyalin SKILL.md
mereka. Sebagai gantinya, engine dipanggil sebagai **proses eksternal**:
`npx -y -p sculta-3d sculta eval ...` (preseden adb/gh: binary eksternal
di-path/cache, kode kita hanya shell out). Agregasi proses terpisah tidak
menularkan GPL; binary ter-install sendiri oleh npm user/server.
Egress allowlist sudah membuka npm registry secara default; cache npm
di HOME container ikut volume data. Dokumen dan skill kita ditulis
prosa sendiri (fakta sintaks/grammar DSL tidak copyrightable; contoh
ditulis ulang).

### Batasan jujur

- **Tanpa rigging** (minus yang user sebut): Sculta polyhedral modeling
  saja; tidak ada bone/skin. Aset statis + transform-level animation
  (rotasi/posisi objek) tetap bisa; skeletal animation catat sebagai
  pengembangan masa depan (format GLB mendukung skin; engine lain
  dipikirkan belakangan).
- iOS/Android preview real-time di device: tidak; viewer = tab web.
- PBR factors (bukan tekstur penuh) - cukup untuk aset stylized.

### Keputusan desain

**File di project**: sumber `assets/<nama>.pipe` (teks, persona
edit via write_file/diagram-style tools) + hasil eval:
`assets/<nama>.glb` (untuk Hiro) + `assets/<nama>.png` (render studio,
untuk kartu artefak/thumbnail) + opsional `.svg` blueprint.

**Core: `packages/core/src/sculpt/engine.ts`** - wrapper spawn:
- `scultaBin()`: env `YUI_SCULTA_BIN` override -> `npx -y -p sculta-3d`
  (preseden cmdOf(adb) D143).
- `evalPipe(code, { out: ["scene.glb","preview.png"], view, strict })`:
  spawn, tulis output ke workspace project, kembalikan ringkasan delta
  Sculta (bbox, vol, lint) untuk dibacakan persona.
- Tool `asset3d_eval(path | code, outputs?)` (fused 1-turn build+render+
  export, pola MCP eval mereka tapi native), `asset3d_inspect(part?,
  lint?)`, `asset3d_render(view)`.
- **Testing hermetik: fixture `fake-sculta.mjs`** (pola fake-adb):
  script dummy yang meng-echo delta JSON + menulis GLB/png kecil - test
  tanpa engine asli; satu test opsional env-gated utk engine nyata.

**Web: tab 3D** (`Assets3dTab.tsx`) - dependency baru `three` di
apps/web (bundle +~600 KB gzip-able, lazy-load via dynamic import agar
first-load tab lain tak terbebani): GLTFLoader + OrbitControls + preset
studio lighting; daftar aset (.glb) di kiri; viewer orbit/zoom; source
.pipe tampil read-only dengan highlight; render PNG studio jadi galeri.
Muncul saat ada .pipe/.glb di project atau persona aktif Angelo.

**Persona Angelo Yui** (`yui-angelo`, nama tampil "Angelo Yui" -
Michelangelo: pematung): paket persona ke-10 - PERSONA.md (identitas
pematung materialis, teliti, lint-keeper), toolsets.yaml (files +
asset3d_* + design read), skills.yaml (sculta-pipe referensi + material/
lighting dari bank skill), shape Orin (pilih key existing yang pas atau
tambah satu varian), delegation.yaml (executor, bukan orkestrator).
names.ts: "yui-angelo" = Angelo.

**Forge**: kategori baru TOOL_CATEGORIES "3D assets" berisi asset3d_*
sehingga persona buatan user bisa di-assign kemampuan 3D (permintaan
user eksplisit).

**Alur ke Hiro**: Angelo menghasilkan `assets/xxx.glb` -> kartu artefak
di chat dengan thumbnail render + download -> Hiro memakai
`assets/xxx.glb` di kode three.js project-nya (atau flutter/
react-three-fiber). Skill `asset-handoff` kecil untuk Hiro (cara load
GLB + skala unit).

## Bagian 3: arah Nolan Yui (video studio, FASE BELAKANG)

Belum batch sekarang; catat arsitektur supaya tidak salah pijak:

- Scene timeline deklaratif (JSON: scene list, aset 3D dari studio,
  diagram/cards, kamera, durasi) - konsep "semua fungsi murni dari t"
  dari skill html-reel Meng To (deterministik, retime mudah) adalah
  intisari yang paling layak diambil.
- Encode video: client-side WebCodecs/MediaRecorder (browser encode
  h264) = zero server dep; render per-frame via canvas/three.js offscreen.
- Voice-over: Gemini TTS (Google AI Studio) - Gemini sudah jadi provider
  kind Yuika; endpoint TTS via provider adapter/secret_http, voice
  di-pick per scene.
- Persona `yui-nolan` (sutradara), skill dari kategori procedural-film/
  video-editing bank Meng To (diadaptasi, tanpa dependensi ffmpeg/
  ElevenLabs eksternal - konsepnya saja).

## Skill bank (Skills-main) untuk dua fitur ini

- Angelo: 3d/material (metal, wood, cloth, paper, sky), lighting
  (light-a-threejs-workspace, control-camera-lenses), game-development
  subset (build-rigged-game-assets, model-procedural-3d-cars,
  texture-3d-game-landscapes) - pilih 6-8, adapt frontmatter MIT +
  atribusi, kategori 3d.
- Diagram: skill kita sendiri; bank tidak punya padanan langsung
  (illustration styles bisa melengkapi arah artistik, prioritas rendah).
- Nolan (nanti): procedural-film + html-reel/techniques-short konsep.

## Rencana batch

| Batch | Isi | Ukuran |
| --- | --- | --- |
| D172 | Diagram Maker v1: skema contracts + tool diagram_write/read + skill diagram-maker + attach 9 persona + DiagramTab (renderer canvas: text/shape/image/table/chart/metric + edges, auto-fit, zoom/pan) + export PNG + FileTab klik buka tab + e2e | Besar |
| D173 | 3D foundation: core sculpt/engine + tools asset3d_* + fake-sculta fixture + test + kartu artefak render PNG di chat | Sedang |
| D174 | 3D tab viewer: three.js lazy-load, GLTFLoader + OrbitControls, daftar aset, source .pipe read-only, e2e | Sedang |
| D175 | Angelo Yui: paket persona + shape + names + skill sculta-pipe + skill bank 3d (adaptasi) + forge kategori 3D + e2e picker | Sedang |
| D176+ | Nolan: PLAN terpisah saat disanksi | - |

Urutan D172 dulu: mandiri, tanpa dep baru, langsung menjawab kebutuhan
riset->pitching; 3D menyusul karena butuh keputusan dep three + engine
eksternal.

## Risiko & mitigasi

- Bundle web (three): lazy import dynamic per tab; ukuran diukur saat
  build (regresi rit web build).
- npx cold-start pertama di VPS (download ~1 MB + cache): kartu status
  engine + timeout jelas + pesan EN informatif; cache ikut volume.
- Token persona: skill sculta-pipe memuat ringkasan grammar + contoh
  (bukan dokumen penuh upstream - progresif via skill_view).
- GPL: tidak menyalin prose upstream; skill kita tulis sendiri; engine
  hanya proses eksternal.
- e2e 3D di CI tanpa GPU: viewer WebGL di headless Chromium jalan
  (swiftshader); render studio Sculta zero-GPU di sisi server.

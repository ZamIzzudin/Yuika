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

## Bagian 2: 3D Assets Studio + persona Angelo Yui (REWRITE D173)

> Keputusan user (2026-12-20): tulis ulang penuh clean-room "seperti design
> studio yang kita tulis ulang dari Penpot" — serap konsep, bangun native
> bergaya arsitektur Yuika. Menggantikan rencana lama "panggil sculta
> eksternal via npx" (GPL workaround + beban proses eksternal; pengalaman
> redroid tidak diulang). User juga minta fitur di luar jangkauan Sculta
> (rigging, texture, lighting) — hanya mungkin bila kernel milik kita.

### Arsitektur: `@yuika/sculpt` (kernel in-process)

Satu package TS baru `packages/sculpt`, dipakai core (tools) DAN nanti web
(viewer D174 — satu sumber kebenaran, preview = export). Alur:

    assets/x.sculpt (teks DSL, persona tulis via tool)
        | parse (grammar sendiri, error English per baris)
        v  IR (model.ts; slot growth: pivot/parent/material/light/anim)
    eval (manifold-3d WASM in-process, deterministik)
        |--- assets/x.glb  (glTF 2.0 Y-up, PBR factors, node-tree)
        |--- assets/x.png  (rasterizer software studio, zero-GPU)
        v  facts (volume/bbox/tris/watertight) -> dibaca persona

- DSL yui-sculpt v1: line-statement grammar milik Yuika (part = term
  boolean + postfix ops; mat/pivot/parent bare-args). Y-UP, satuan METER,
  primitif bottom-anchored ("berdiri di lantai") — pilihan ergonomis
  agent-first, berbeda dari Z-up internal Sculta.
- Kernel: manifold-3d 4.0.0 (Apache-2.0, zero dep, WASM 841 KB) —
  boolean CSG watertight-robust kelas industri. SATU-satunya dep geometri.
- GLB writer + PNG encoder + rasterizer 3-point-light ditulis sendiri
  (deterministik: input sama = byte sama; tanpa random/Date/timestamp).
- Testing hermetik dengan kernel NYATA di vitest (manifold jalan di Node)
  — fixture fake-engine TIDAK diperlukan (itu keuntungan in-process).
- Keyword growth di-reservasi sejak v1: light/anim/tex/uv/bone/skin ->
  error informatif "planned for a future version" (grammar tak pernah
  breaking); IR menyimpan pivot/parent (fondasi rig ladder), slot
  material, lights, animations.

### Keputusan lisensi (menggantikan temuan GPL lama)

Sculta GPL-3.0 TIDAK dipakai sama sekali: tidak vendor, tidak spawn, tidak
npx, tidak salin prose/skill. Yang diserap hanya KONSEP (pipe DSL agent-
first, headless eval deterministic, craftsmanship lint) — grammar/fakta
tidak copyrightable, dan sintaks kita sendiri. Dep geometri manifold-3d
Apache-2.0 permissive (aman untuk repo proprietary; catat di
LICENSE-AUDIT.md). Rujukan raea (FSL-1.1-ALv2) untuk arah Nolan: referensi
konsep saja, kode/prose tidak disentuh.

### Tangga fitur (kurasi dari riset fitur produksi user)

- TIER 1 (align, masuk roadmap): subdivision/smooth, PBR factors, disiplin
  warna linear-sRGB, lighting authoring (slot light), DSL-as-scripting,
  glTF sebagai interchange, pivot/parent (rig ladder), keyframe anim
  function-of-t ( feeder Nolan), AOV-lite G-buffer (fase Nolan), LOD via
  decimate, physics/collision metadata export.
- TIER 2 (aproksimasi, fase berikutnya): projection UV + tekstur
  prosedural (canvas 2D — expertise diagram maker), bake normal dari
  height, wrap-SSS, baked AO, DoF/motion-blur, sim -> anim prosedural.
- TIER 3 (ditolak, alasan di chat user): brush sculpting, retopology
  manual, UDIM, node shader visual, path tracer + GPU farm + denoise AI,
  engine simulasi cloth/hair/fluid/rigid, ACEScg, compositor penuh,
  OpenUSD.

### Batasan jujur v1

- Tanpa rigging/skeletal (pivot + hierarki = fondasi; keyframe lapis 2).
- PBR factors saja (tanpa tekstur); estetika stylized low-poly.
- Tanpa fillet/bevel halus (aprokimasi via cut).
- Lighting render fixed 3-point (kamera saja yang diatur).
- Watertight dijamin kernel KECUALI warning status; aset dengan warning
  tidak boleh dianggap selesai.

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
| D173 | Sculpt Studio v1 (DONE): package @yuika/sculpt (parser+eval manifold+GLB+PNG+facts) + tools asset3d_eval/inspect/render in-process + skill sculpt-studio + persona wiring designer + test kernel nyata | Besar (selesai) |
| D174 | 3D tab viewer (DONE): three.js lazy + kernel browser via subpath ./web (preview = export; shim vendor manifold utk trap node:module emscripten) + facts + source + e2e | Sedang (selesai) |
| D175 | Angelo Yui (DONE): paket persona ke-10 (shape dome, leaf executor, asset3d_* + diagram_write) + forge kategori 3D assets + e2e picker + popup | Sedang (selesai) |
| D176 | Bank skill 3D (DONE): port 12 skill craft Skills-main MIT (8 bundled Angelo + 4 recommended); kategori 3D | Sedang (selesai) |
| D177 | Viewer FIX (DONE): bug mount canvas (viewer tak pernah dibuat sejak D174; probe e2e salah canvas) + bg gelap --color-canvas + e2e model-visible | Sedang (selesai) |
| D180 | Sculpt: multi-select part + Attach to chat (DONE) — paritas D93/D139; ChatView dipecah (ComposerAttachChips) | Sedang (selesai) |
| D182 | Sculpt direktif light (TIER 2 rung 1) - DONE: slot key/fill/rim/ambient, resolve render-time, viewer approx | Selesai |
| D183 | Upload progress (Chat+Files) + 64 MB + glb/gltf/sculpt; kurasi skill Angelo (5 dihapus); plan reference-3D diimpor (docs/ANGELO-3D-ENHANCEMENT-PLAN.md + Appendix D) | Selesai |
| D184 | Vision attach: blok gambar chat ke provider + routing model vision terpisah (env YUI_VISION_*, Settings UI) - input reference-aware Angelo jalan | Selesai |
| D185 | Angelo GUIT Batch 1A+1B (plan v1.1): modul unity core + skill 3d-geometry-unity + persona; plan v1.1 diimpor (section 25-27) | Selesai |
| D186 | Batch 2 plan v1.1: modul reference core (manifest types + validator + planner skala/profil/strategi) + skill 3d-reference-analysis + 3d-image-reconstruction | Selesai |
| D187 | Batch 3 plan v1.1: builder source deterministik (plan -> .sculpt) + 8 pola geometri teruji + comparison lite + report ber-uncertainty + e2e fixture stylized+mechanical (GLB/PNG byte-identical) + 2 skill (3d-geometry-planning, 3d-advanced-modeling) | Selesai |
| D188 | Tool asset3d_reconstruct (manifest -> blockout .sculpt, jembatan pipeline D184-D187) + skill DoD loop (inspect->eval->multi-angle->gate); Angelo toolset += | Selesai |
| D190 | Batch 4A+4: diagnostik topologi + quality gate + FIX kernel revolve/torus (torus penuh genus 1); skill 3d-quality-control (bundled 15); critical blokir PASS di report | Selesai |
| D191 | Upgrade v1.2 reference accuracy + performance: klasifikasi C0-C4 + rute fast/structured/advanced + placement permukaan imageRegion (mata di muka depan, bukan puncak) + peran warna dominantColorHex (inversi mascot terdeteksi) + kamera render = view referensi + budget iterasi + timings per-stage + reparasi terarah; spec v1.2 diimpor docs | Selesai |
| D192 | Upgrade v1.2 lanjutan: siluet camera-matched (piksel render bg kontras vs proyeksi kamera identik + simetri mirror; regression net kanvas polos) + cache rekonstruksi (hash konten manifest, LRU, hit 95.5%) + benchmark p50/p95 agregat via npm run ref:bench + Benchmark C kettle mekanis 5 part terpisah + design review TIER 2 (docs/DESIGN-KERNEL-TIER2.md: keputusan bevel/UV/rig menunggu product owner) | Selesai |
| D193 | Library resep deterministik spec 7.3 PENUH: 11 resep C0/C1 + RecipeSpec (params/primitif/material/koordinat/kamera/kelas/budget/validasi/limitasi/versi 1.0) + test 19 (budget terukur + kontrak per resep) + skill reuse-first; kalibrasi probe: cyl bottom-anchored, .repeat named dx (trap radial), profil revolve simple polygon | Selesai |
| D194 | Loop reparasi terarah otomatis (Batch 7 TUNTAS): 3 reparasi deterministik (warna dominan / mirror pair / snap kontak) + acceptance sinyal-target & guard non-regresi + early stopping budget per kelas + checkpoint best-known-good + remainingIssues jujur; tool asset3d_reconstruct menjalankan loop + cache hasil terbaik; test 9 baru; skill += perilaku loop | Selesai |
| D195 | TIER 2 fase 1 (keputusan PO 2026-12-23: ketiganya disetujui, urutan UV -> joint graph -> chamfer): UV planar + TEXCOORD_0 di GLB per part (proyeksi sumbu dominan, deterministik; tanpa bitmap, tex/uv grammar tetap reserved); facts uv: planar; skill advanced-modeling + quality-control jujur texture-ready | Selesai |
| D196 | TIER 2 item 2: joint graph metadata - statement joint kernel (validasi penuh, tanpa efek geometri), manifest joints (pivot relatif 0..1 -> meter di builder), export GLB node joint bernama + extras + hierarki parent->joint->child (identitas murni); skinning tetap reserved; test 11 baru; skill jujur joint-structure-export-only | Selesai |
| D197 | TIER 2 item 3 (TERAKHIR - TIER 2 lengkap): chamfer terbatas statement blok `bevel w` pasca-boolean - box 12 wedge subtract eksak (vol 0.946 terukur), cyl 2 cincin revolve rim, eligibility dari struktur ekspresi, warning jujur 5 kasus, deterministik; profil round ditunda | Selesai |
| D197+ | Comparison foto nyata (butuh mask vision di manifest); 6E organic surface (feasibility review); benchmark vision live (modelLatencyMs); Rathalos Benchmark B butuh 6E; fase 2 tekstur prosedural (menunggu bukti stabilitas UV di pipa) | - |
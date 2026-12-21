# Angelo: Peta Kemampuan 3D (Inventaris Skill + Menu Enhance)

> Referensi untuk meningkatkan kemampuan Angelo (`yui-angelo`) sebagai 3D maker.
> Cakupan: pengetahuan yang ter-embed hari ini, kesenjangan terukur, dan menu
> enhance yang bisa dieksekusi per item. Semua klaim bisa diverifikasi ke file
> sumber yang dicantumkan.

Sumber utama:

- `packages/personas/yui-angelo/PERSONA.md` (identitas + cara kerja)
- `packages/personas/yui-angelo/skills.yaml` (bundled + recommended)
- `packages/personas/yui-angelo/toolsets.yaml` (tool yang boleh dipakai)
- `packages/skills/*/SKILL.md` (isi pengetahuan tiap skill)
- `packages/sculpt/src/*` (kernel; grammar di `parse.ts`, eval di `eval.ts`)
- Bank port: `agent-skills/3d` (Skills-main, MIT, Meng To), 52 skill
- Roadmap reference-aware (image-to-3D): `docs/ANGELO-3D-ENHANCEMENT-PLAN.md`
  (plan user v1.0, diimpor D183 + Appendix D rekonsiliasi state repo)

---

## 1. Identitas Angelo (ringkas)

Sculptor tim Yui. Membuat aset bergaya stylized (robot, maskot, prop, mockup
produk) **sebagai kode**: file `.sculpt` yang dievaluasi kernel secara
deterministik menjadi `.glb` + render `.png` + geometry facts. Prinsip kerja:
mulai dari facts, selesai dengan facts (`asset3d_inspect` sebelum,
`asset3d_eval` sesudah); semua edit di source DSL, bukan di file hasil;
model Y-up, meter, bottom-anchored; jangan kirim aset dengan warning senyap.

Tool yang tersedia (toolsets.yaml): `asset3d_eval`, `asset3d_inspect`,
`asset3d_render`, plus file tools (`read_file`, `write_file`, `search_files`,
`doc_read`, `attach_artifact`), `diagram_write`, `todo_*`, `memory_append`,
`session_search`, skills tools.

Sejak D180, user bisa mengirim **blok source part terpilih** langsung ke chat
(multi-select di viewer + Attach to chat), jadi Angelo menerima definisi part
secara verbatim untuk di-iterasi, bukan deskripsi kata-kata.

---

## 2. Kemampuan inti: kernel Sculpt (skill `sculpt-studio`)

Grammar DSL `.sculpt` (dokumen penuh: `packages/skills/sculpt-studio/SKILL.md`):

| Kelompok | Yang tersedia |
|---|---|
| Primitif | `box`, `cyl` (taper via `r2`), `sphere`, `torus`, `revolve` (profil 2D), `extrude` (footprint + twist) |
| Boolean | `+` tambah, `-` potong, `*` intersect, evaluasi kiri ke kanan per part |
| Transform | `.move`, `.rot` (derajat), `.scale` (uniform/per-axis), `.mirror` (satu axis) |
| Penempatan | `.on(part, face, gap, dx, dz)` face top/bottom/left/right/front/back; stacking ground-up |
| Repetisi | `.repeat(n, r, a0)` radial; `.repeat(n, dy)` linear |
| Material | `mat color= metal= rough= emissive= alpha= name=` (faktor PBR flat, tanpa tekstur) |
| Struktur | `pivot x y z` (origin rotasi, fondasi rig), `parent otherPart` (hierarki) |
| Reuse | part sebagai term: `part hand_r = hand_l.mirror(x=1)` |
| Render | `render w= h= bg= az= el= gap=`; iterasi kamera via `asset3d_render` tanpa ubah geometri |
| Pencahayaan (D182) | `light key/fill/rim/ambient az= el= int= color=`; field opsional, default studio kamera-relatif; mempengaruhi PNG kernel (ground truth) + viewer (approx) |

Invarian yang dijaga kernel: preview = export (jalur sama), deterministik
byte-per-byte, watertight kecuali warning menyatakan sebaliknya, raster
software zero-GPU.

**Kata cadang yang SUDAH dipesan tapi belum ada** (menulisnya = error,
jangan dihalusinasikan): `anim`, `tex`, `uv`, `bone`, `skin`.
(`light` kini HIDUP - D182.)

---

## 3. Skill craft 3D ter-bundle (aktif, 5 skill pasca D183)

Diambil dari bank Skills-main (MIT, Meng To) pada D176, kategori `3d`.
D183: 3 skill craft dihapus dari bundle+repo karena mengajarkan fitur
engine yang tidak dimiliki kernel (tekstur UV/normal, setup cahaya three.js,
atmosfer langit) - lihat baris kurasi di bawah dan Appendix D
`docs/ANGELO-3D-ENHANCEMENT-PLAN.md`.
Angka konstanta di skill ini (F0, roughness, densitas) langsung dipakai
sebagai nilai param `mat` di `.sculpt`, dan pola realismenya jadi bahan
handoff kode three.js.

| Skill | Inti pengetahuan | Dipakai untuk |
|---|---|---|
| `3d-metal-material` | Logam sebagai konduktor sejati: metalness 1, F0 terukur per logam (steel/brass/gold/copper/iron), roughness per finish (polished, brushed anisotropic, aged + patina), studio HDR gelap + window cards + PMREM | `mat metal= rough= color=` untuk shell robot, badge, trim; angka F0 untuk tint warna konduktor |
| `3d-wood-material` | Kayu prosedural satu MeshPhysicalMaterial: growth rings, cathedral figure, pores, medullary rays, checks, tool marks, end grain, finish oil/wax/lacquer | `mat rough=` per spesies; konstanta spesies untuk prop kayu |
| `3d-cloth-material` | Tenunan: thread-level weave normal map, sheen, anisotropic highlight, fold yang tidak meregang tekstur, hem, jahitan, fray, transmit cahaya | `mat rough=` + alpha untuk elemen kain; pola untuk handoff |
| `3d-paper-material` | Kertas washi/cotton/kraft: fibre + tooth relief, laid/chain lines, deckle edge, ketebalan 4 lapis, sudut tergulung, tinta merambat, edge tua | `mat alpha rough` untuk kertas; close-up authenticity |
| `control-camera-lenses` | Focal length fotografis, sensor fit, subject tracking, depth-aware shallow focus | Komposisi kamera `render az= el=`; handoff shot sinematik |

---

## 4. Skill recommended (equip manual, 2 skill pasca D183)

TIER 2/3 craft: scene building blocks dan prop modeling - keduanya murni
primitif/Boolean, selaras kapabilitas kernel. D183: water (shader Gerstner)
dan rig (Blender + anim) dikeluarkan dari recommended karena di luar
jangkauan kernel hari ini; rig kandidat re-add saat tangga anim/bone jadi.
Tidak otomatis terpasang supaya
budget token persona tetap ramping; equip via `skill_propose`/settings saat
misinya memang butuh.

| Skill | Inti pengetahuan |
|---|---|
| `3d-modular-buildings` | Footprint + circulation dulu, bay modular di koordinat sendiri, belanjakan geometri sesuai jarak kamera, inspeksi bangunan terisi |
| `model-retro-consoles` | Fitting hardware skala nyata, penuaan permukaan dengan laju berbeda (plastic mold, label, debu), cek dari jarak pintu dan sejengkal |

---

## 5. Skill pendukung non-craft dalam bundle

- `asset3d_reconstruct` (tool, BARU D188): manifest JSON -> blockout
source .sculpt deterministik + warning jujur - jembatan eksekusi
skill 3d-reference-analysis/3d-image-reconstruction (validasi
manifest -> modeling plan -> builder D187). D191: output +
route/complexityClass/maxRefinements/findings/primaryCamera +
timings per-stage (ms; tidak pernah masuk artefak deterministik).
- `3d-quality-control` (BARU D190, plan v1.1 section 12.5): disiplin
quality gate kernel - pass/review/fail, severity (critical blokir
PASS), topology facts jujur (NOT_AVAILABLE tak difabrikasi),
junction bbox-level, checklist delivery.
- `3d-geometry-planning` (BARU D187, self-authored dari plan v1.1
  section 12.3, Batch 3): modeling plan -> urutan build .sculpt -
  prioritas part critical-first, vocabulary kernel lengkap, dimensi
  dari skala plan, stacking .on vs .move, mirror/repeat, pivot+parent,
  mat flat PBR, budget kompleksitas, determinisme source.
- `3d-advanced-modeling` (BARU D187, self-authored dari plan v1.1
  section 12.4, Batch 3): craft lanjutan - komposisi primitif,
  boolean terencana (urutan kiri-ke-kanan, anti-degenerate), profil
  revolve/extrude, repeat/mirror sadar-desain, panel berlapis skala
  nyata, detail mekanis, disiplin proporsi, simplifikasi, tabel
  operasi unsupported + alternatif aman (bevel -> wedge cut, dsb.).
- `3d-reference-analysis` (BARU D186, plan v1.1 section 12.1 Batch 2;
  D191 upgrade v1.2): analisis gambar referensi -> manifest ber-bukti
  - inventaris input, klasifikasi view, dekomposisi part, disiplin
  skala (unknown tidak pernah diklaim terukur), material ber-limitasi,
  hipotesis bentuk, register uncertainty, validasi. D191: + warna
  dominan dari region koheren TERBESAR (dominantColorHex; must-not
  tukar warna badan/fitur - inversi mascot), + imageRegion per fitur
  kecil (u,v pusat object-relative, v BAWAH-ATAS, w,h relatif bbox
  objek) yang menggerakkan placement permukaan deterministik.
- `3d-image-reconstruction` (BARU D186, plan v1.1 section 12.2 Batch 2;
  D191 upgrade v1.2): manifest tervalidasi -> modeling plan part-based
  - korrespondensi view, kebijakan skala Y-up/meter, strategi geometri
  per part (primitive/boolean/revolve/extrude/mirrored/repeated/
  layered), render views, asumsi + kebutuhan unsupported tercatat,
  budget kompleksitas. D191: + routing C0-C4 (fast/structured/
  advanced, budget iterasi C1=2; spend complexity only where the
  reference requires it), render PERTAMA = kamera view referensi
  (front az 0), placement permukaan imageRegion (image-space height
  bukan world-Y), reparasi TERARAH (ubah hanya yang salah; material
  swap tanpa regenerasi; critical failure tidak dikubur saat budget
  habis).
  D192: + langkah silhouette check camera-matched (render kamera
  referensi dengan background kontras; kanvas polos = masalah
  kamera dulu; tidak pernah klaim pixel-level ke foto) + info cache
  reuse di output tool.
  D193: + reuse-first resep deterministik 7.3 (11 resep C0/C1,
  metadata lengkap + versi) - mulai dari resep saat bentuk cocok.
  D194: + loop reparasi terarah otomatis di asset3d_reconstruct
  (3 reparasi: warna dominan / mirror pair / snap kontak; early
  stopping + checkpoint best-known-good; baca refinement block
  tool; remainingIssues tak boleh dikubur).
  D195: + UV planar TEXCOORD_0 di GLB (texture-ready, tanpa bitmap;
  tex/uv grammar tetap reserved; facts uv: planar).
  D196: + joint graph metadata (manifest joints pivot relatif; node
  GLB bernama + extras; struktur saja, tanpa deform; skinning tetap
  reserved).
  D197: + chamfer terbatas `bevel w` (statement blok part, pasca
  boolean; box 12 tepi / cyl 2 rim; eligibility ketat + warning
  jujur). TIER 2 lengkap: UV + joint + bevel.
  D198: + higiene workspace 3D - iterasi via probe=true
  (eval tanpa tulis file), simpan final sekali di SATU path,
  delete_file untuk bersih-bersih (snapshot revisi teks).
- `3d-geometry-unity` (GUIT, BARU D185, self-authored dari plan v1.1
  section 25, bukan port bank): disiplin menyatukan vs memisahkan
  geometri sebelum menulis source - bagian semantik != mesh final;
  vocabulary relasi (unified continuous / remesh candidate / attached /
  intersecting / embedded / flexible surface / open shell / independent /
  uncertain), tabel kapabilitas merge kernel, anggaran densitas poligon
  berdasarkan kontribusi siluet. Pendamping kerja sculpt-studio.
- `diagram-maker` (bundled pertama, konvensi D172, wajib): diagram `.diagram.json`
- `design-taste` (kategori design): penilaian visual umum, dipakai saat
  menimbang proporsi/warna dengan Picasso
- `unsplash-asset-images` (referensi foto): bahan acuan realisme
  (Fakta referensi, bukan deliverable 3D)

---

## 6. Dua jalur pengetahuan (penting dipahami sebelum enhance)

1. **Jalur kernel** (deliverable utama): konstanta dari skill material
   diterjemahkan ke parameter `mat` flat. Batasnya: kernel v1 = faktor PBR
   tanpa tekstur, tanpa env map, cahaya 3-point tetap.
2. **Jalur handoff** (deliverable interaktif): skill mengajarkan pattern
   three.js lengkap (MeshPhysicalMaterial, PMREM, normal map prosedural,
   shader air). Angelo menyusun kode/scene three.js untuk kebutuhan di luar
   kernel, mis. viewer web embed.

Kesenjangan terukur antara dua jalur: skill material jauh di depan kernel
(skill = tekstur + env map + anisotropi; kernel = warna flat + metal/rough).
Menutup celah ini adalah kerja engine (bagian B di bawah), bukan kerja skill.

---

## 7. Menu enhance A: port skill tambahan dari bank

Bank `agent-skills/3d` berisi 52 skill; terpasang baru 12. Port mengikuti
resep D176 (kurasi, adaptasi header frontmatter + tag kategori `3d`,
attribusi MIT, cek lisensi, skills.yaml update, e2e + vocab test).

### Kandidat kuat (sudah diidentifikasi, menunggu keputusan)

| Kandidat | Alasan |
|---|---|
| `3d-wood-lighting-scorecard` | Scorecard pencahayaan kayu gelap: melengkapi `3d-wood-material` dengan rubrik cahaya + grain prosedural; pola rubrik self-score bisa dipindai dari semua skill |
| `3d-retina-resolution` | Render tajam di HiDPI: DPR eksplisit, sinkronisasi renderer + post-processing; langsung menaikkan kualitas PNG hero render dan viewer |
| `model-threejs-control-icons` | Ikon kontrol mini 3D untuk UI: satu use case paling sering diminta produk (aset UI 3D berdensitas tinggi) |
| `3d-high-poly-models` | Model detail tinggi + bevel meyakinkan: menutup kelemahan terbesar kernel (tidak ada fillet/bevel) di jalur handoff |
| `3d-survey-scan` | Pulsa scanner replayable: efek presentasi untuk inspeksi aset (traces edge mesh, sapuan cyan) |

### Menu lengkap bank per tema (52 item, 12 terpasang)

Tema material/finish: metal, wood, cloth, paper, high-resolution-textures
(terpasang), wood-lighting-scorecard, kasumidera-ultra-realism.
Tema air/langit/atmosfer: sky-background (dihapus D183), ultra-realistic-water (dihapus D183),
harbour-water, sky-rays, underwater-god-rays, four-seasons, falling-leaves.
Tema lingkungan/arsitektur: light-a-threejs-workspace (dihapus D183), modular-buildings
(terpasang), virtual-tour, floorplan-intro, kasumidera (dua), cyberpunk-room.
Tema karakter/rig: rig-modular-characters (dihapus D183 - di luar kernel), ashwyrm
character + moves, simulate-character-cloth, stage-3d-portraits.
Tema motion/animasi: construction-sequence, procedural-birds, perching-
butterfly, animate-station-sign, wax-seals morph, ride-particles-clouds.
Tema interaksi UI 3D: orbit-inspect-demo, feature-objects, hover-particle-
dissolve, inspect-game-cartridges, readable-3d-books, interactive-topography,
threejs-control-icons, survey-scan, relight-painted-surfaces.
Tema kamera/presentasi: camera-lenses (terpasang), scroll-3d-scene-tour,
scroll-fisheye-dolly-zoom, woodland-chapter-cameras, endless-riding-parallax,
retina-resolution, depth-mapped-layers, light-shallow-focus-groves.
Tema spesifik Blender pipeline: relight-layers-in-blender,
project-depth-mapped-layers, high-poly-models.
Tema prop naturalistik: forest-floor-specimen, retro-consoles (terpasang).

Pilih sesuai misi produk berikutnya; tiap port = satu batch kecil
(SKILL.md + skills.yaml + test vocab + docs), bukan big-bang.

---

## 8. Menu enhance B: kernel TIER 2 (kerja engine)

Berurutan dari fondasi yang sudah ada (`pivot` + `parent` sudah hidup):

1. **Light directive (SELESAI D182)**: slot `light` key/fill/rim/ambient
   per source; field opsional (default kamera-relatif + studio D173,
   backward-compat byte PNG); resolve render-time; viewer approx, PNG
   ground truth. Sisa open: AOV-lite.
2. **Texture/UV** (`tex`, `uv`): projection UV sederhana + tekstur prosedural
   canvas (pola skill wood/cloth jadi nyata di kernel).
3. **Rig ladder** (`anim`, `bone`, `skin`): keyframe anim function-of-t
   per pivot (rotasi/gap), export glTF animasi; bone/skin menyusul.
4. **Fillet/bevel**: bevel uniform di tepi boolean; menutup gap look
   low-poly vs high-poly (sementara itu tetap approximasi stack + cut).

Rencana induk: `docs/PLAN-DIAGRAM-3D.md` (row D183+ : plan terpisah
saat disanksi).

---

## 9. Menu enhance C: integrasi workflow

- **Loop iterasi via chat (D180, sudah hidup):** user pilih part di viewer
  (click / Ctrl+click / Shift+drag marquee) → Attach to chat → Angelo menerima
  blok source verbatim → edit → `asset3d_eval` → jawab dengan facts.
  Enhance berikutnya: Angelo membalas dengan diff part yang diubah (hanya
  blok yang berubah), bukan seluruh file.
- **Viewer:** orbit + seleksi + highlight sudah jalan; kandidat berikutnya
  isolasi part (hide lain), toggle wireframe, ukur on-click (bbox/volume
  per part di panel).

---

## 10. Mekanisme embed (cara kerja skills.yaml)

```yaml
bundled: [diagram-maker, sculpt-studio, 3d-metal-material, ...]   # aktif, urutan = urutan popup chat-slash
recommended: [3d-modular-buildings, ...]                          # equip manual saat misi butuh
```

- Konvensi D172: `diagram-maker` WAJIB bundled pertama (e2e chat-slash
  D130 meng-assert baris pertama popup).
- Kategori `3d` baru (D176) di `CharacterStage` + vocab test
  (`packages/core/src/__tests__/skills-category.test.ts`).
- Port skill baru = copy SKILL.md ke `packages/skills/<nama>/`, adaptasi
  frontmatter (name, description, `metadata.yui.category: 3d`,
  `personas: [yui-angelo]`, attribusi "Meng To (ported by Yuika)", lisensi
  MIT), lalu tambah ke `bundled`/`recommended`, jalankan vocab test + e2e
  chat-slash. Cek `docs/LICENSE-AUDIT.md` untuk aturan lisensi.

---

## Checklist verifikasi cepat sehabis enhance

1. `npx turbo run typecheck test lint --force` hijau.
2. e2e: `sculpt.spec.ts` + `chat-slash.spec.ts` (urutan popup tetap
   diagram-maker pertama).
3. `node scripts/lint-boundaries.mjs` (tidak ada file web baru > 800 baris).
4. Docs-driven: TASKS.md + BATCHES.md + FEATURES.md (jika mengubah fitur)
   diupdate pada batch yang sama.

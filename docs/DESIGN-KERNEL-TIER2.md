# DESIGN KERNEL TIER 2 - Review Desain (bevel, texture/UV, rig ladder)

Status: KEPUTUSAN TERCATAT 2026-12-21 - product owner menyetujui
KETIGA item dengan urutan section 4: (1) UV planar diimplementasi
D195 (uv.ts + TEXCOORD_0 di GLB + facts uv: planar); (2) joint graph metadata diimplementasi D196 (statement joint
kernel + manifest joints + GLB node bernama + extras; tanpa
deformasi; skinning tetap reserved); (3) chamfer terbatas diimplementasi D197 (statement blok part
bevel pasca-boolean: 12 wedge subtract box / 2 cincin revolve cyl;
round profile tetap ditunda). Ketiga item TIER 2 kini LENGKAP. Fase 2
tekstur prosedural (Opsi B) tetap menunggu bukti stabilitas fase 1
di pipa GLB.
Tanggal: 2026-12-21
Terkait: docs/ANGELO-3D-ENHANCEMENT-PLAN.md (section 8.3 bevel, 8.6
UV/texture, 27 urutan prioritas), docs/PLAN-DIAGRAM-3D.md (TIER 1/2/3),
grammar .sculpt (kata reserved: anim, tex, uv, bone, skin).

Prinsip tetap: Sculpt Kernel adalah SATU-SATUNYA geometry engine;
kata reserved TIDAK dipretend punya kemampuan sebelum diimplementasi;
tidak ada dependensi baru tanpa audit lisensi; determinisme byte
dijaga (GLB/PNG identik lintas run untuk source sama).

## 1. Bevel (section 8.3)

Pertanyaan inti plan v1.1: "is bevel a primitive-level modifier or a
mesh-level operation?"

Opsi A - modifier level primitif: `.bevel(width, segments)` diterapkan
pada hasil tiap primitif (sphere/box/cyl) sebelum boolean.
- Plus: sederhana, per-part, cocok DSL deklaratif.
- Minus: boolean union pasca-bevel MENGGILAS tepi yang sudah dibulat
(reunion menghasilkan edge tajam baru di seam) - nilai bevel hilang
justru di junction yang paling butuh; operator manifold-3d tidak
menjanjikan presisi tepi pasca-boolean.

Opsi B - operasi mesh-level selektif pasca-boolean: bevel dijalankan
pada SELEKSI bagian/edge tertentu (per part atau pasca union final).
- Plus: sesuai arsitektur kernel saat ini (semua part jadi solid
tertutup; boolean terjadi dulu, lalu operasi mesh); resep C1/C2 cukup
menandai part mana yang dibulat.
- Minus: bevel edge pada mesh arbitrer adalah masalah topologi non-
trivial (perlu deteksi edge tajam, offset shell, jahit ulang);
manifold-3d tidak menyediakan bevel siap pakai - harus dibangun dari
boolean shell (offset + union + subtract) yang mahal dan rapuh.

Rekomendasi: Opsi B versi TERBATAS - "chamfer via shell boolean"
hanya untuk box/cyl axis-aligned (offset deterministik, hasil
tertutup terjamin), terekspos sebagai `.bevel(width, segments?)`
pada statement part SETELAH boolean part itu selesai (bukan global).
Profile bulat penuh (round) ditunda; chamfer 45 derajat dulu.
Estimasi: M per rung; tes determinisme + genus tetap 0/1 sesuai
bentuk.

Keputusan yang dibutuhkan: apakah chamfer terbatas ini cukup nilai
untuk Angelo (visual stylized) dibanding biaya implementasinya, atau
bevel ditunda sampai ada permintaan aset nyata.

## 2. Texture / UV (section 8.6)

Rencana plan v1.1: "do not implement texture maps before deciding
the mesh and UV data model." Keputusan data model yang harus dibuat:

Opsi A - UV per part, planar projection: tiap part dapat atribut UV
box-planar deterministik (proyeksi sumbu dominan), ditulis ke GLB
sebagai TEXCOORD_0; tanpa tekstur bitmap (flat PBR saja seperti
sekarang). Ini membuka pintu exporter ke engine lain (Godot/Unity/
three) tanpa mengubah kernel.
- Plus: murah, deterministik, tanpa dependensi, segera berguna untuk
pipa publish.
- Minus: tidak memperbaiki visual render internal (masih flat).

Opsi B - tekstur prosedural canvas 2D (keahlian diagram maker):
material memuat resep canvas (noise, band, checker, gradient) yang
di-bake ke bitmap kecil (mis. 256x256) saat render/export.
- Plus: visual naik nyata tanpa UV kompleks (triplanar sederhana).
- Minus: menambah jalur rasterisasi + encoder PNG ke jalur material;
determinisme harus dijaga (canvas deterministik, tanpa random);
ukuran artefak naik.

Rekomendasi: fase 1 = Opsi A (UV planar + TEXCOORD_0 di GLB, plus
METADATA kecil di facts: "uv: planar"), fase 2 (terpisah, setelah A
terbukti stabil di pipa GLB) = Opsi B triplanar sederhana untuk
stylized saja. Kata `tex`/`uv` di grammar tetap reserved sampai
fase 1 rilis.

Keputusan yang dibutuhkan: apakah pipa publish (F5) butuh UV di GLB
dalam waktu dekat (menentukan prioritas fase 1 vs pekerjaan lain).

## 3. Rig ladder (bone/skin/anim)

Yang SUDAH ada: pivot + parent (hierarchy statis), `repeat`,
`mirror`. TIER 1 roadmap menyebut "pivot/parent (rig ladder),
keyframe anim function-of-t (feeder Nolan)".

Opsi A - rig sebagai data graph, bukan deform kernel: manifest/plan
menyimpan graph joint (pivot, axis, limits) sebagai metadata; GLB
mengekspor node hierarchy + nama joint; DEFORMASI tidak dikerjakan
kernel (tidak ada skinning di .sculpt versi ini). Animasi tetap
tanggung jawab runtime host (feeder Nolan: fungsi waktu eksternal).
- Plus: jujur terhadap kemampuan kernel; membuka ekspor ke engine
game yang punya animasi matang; biaya kecil.
- Minus: Angelo tidak bisa mengklaim "model siap animasi penuh"
(hanya struktur joint yang siap).

Opsi B - skinning kernel (bone + weight): kernel men-deform mesh
per keyframe; grammar `bone/skin/anim` hidup penuh.
- Minus: biaya besar (weight paint otomatis, blend shape, evaluasi
per frame), determinisme per frame harus dijaga, dan tidak ada
konsumen in-repo yang membutuhkannya sebelum Nolan/live viewer.

Rekomendasi: Opsi A sekarang (joint graph metadata + ekspor nama
node di GLB), Opsi B ditunda sampai ada konsumen nyata (player
Nolan / viewer live). Kata `bone/skin/anim` tetap reserved;
dokumentasi skill mengatakan jujur "joint structure export only".

Update D200 (rung 2 terkirim): statement `pose joint=deg` hidup - rotasi node
joint di sekitar pivot (matrix T(P)·R·T(-P) + extras poseDeg; BIN
buffer unposed dan identik antar variant = hemat space). Skinning
tetap reserved; keyframe anim function-of-t tetap reserved.

Keputusan yang dibutuhkan: apakah aset target terdekat (mascot /
prop stylized) perlu joint graph, atau cukup statis dulu.

## 4. Urutan yang diusulkan bila ketiganya disetujui

1. UV planar + TEXCOORD_0 (nilai publish, risiko terkecil).
2. Joint graph metadata di plan + GLB (kecil, jujur).
3. Chamfer terbatas `.bevel()` (visual, paling mahal).
Teks prosedural dan skinning tetap TIER 2 penuh: menunggu bukti
kebutuhan dari benchmark aset nyata, bukan spekulasi.

## 5. Yang tetap TIDAK dibangun (TIER 3, keputusan lama berlaku)

Brush sculpting, retopology manual, UDIM, node shader visual, path
tracer + GPU farm, cloth/hair/fluid/rigid solver, ACEScg,
compositor penuh, OpenUSD. Alasan tetap: biaya/nilai dan lisensi;
lihat PLAN-DIAGRAM-3D.

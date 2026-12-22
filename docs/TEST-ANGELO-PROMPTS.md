# TEST-ANGELO-PROMPTS

Prompts uji manual untuk persona `yui-angelo` pasca D188. Cakupan: kernel
sculpt (eval / inspect / render / reconstruct), material PBR, operasi
geometri, pencahayaan, pipeline referensi ber-gambar (D184-D188),
disiplin kejujuran, dan kolaborasi umum.

Cara pakai:

1. Jalankan aplikasi web, buat project baru, pilih persona Angelo.
2. Tempel prompt apa adanya ke komposer. Nama file dan part boleh
   diganti.
3. Lampiran gambar (bagian E) diunggah lewat tombol attach komposer
   (jpeg / png / webp / gif).
4. Baris `Cek` = kriteria lulus. Jika Angelo mengarang sintaks di luar
   grammar, mendiamkan warning, atau mengklaim kapabilitas kernel yang
   tidak ada, itu KEGAGALAN uji.

Perilaku yang selalu diharapkan:

- Hasil eval muncul di tab Files sebagai tiga file: `.glb` (glTF 2.0
  Y-up, untuk kode / game / web), `.png` (render studio deterministik),
  `.sculpt` (source teks, bisa di-edit ulang).
- Satuan meter, Y-up, primitif bottom-anchored. Objek stylized umumnya
  0.2 - 3 m.
- Skala yang tidak diketahui tidak pernah diklaim terukur.
- Warning builder / validator tidak disembunyikan; Angelo membacanya
  lalu memperbaiki source.
- Fitur di luar kernel (anim, tex, uv, bone, skin) ditolak dengan
  penjelasan dan alternatif yang didukung.

## A. Sculpt dasar (asset3d_eval / inspect / render)

A1 - model pertama
Prompt: "Buat robot stylized tinggi 2 meter: badan silinder, kepala
bola, dua lengan silinder, kaki kotak. Simpan di assets/robot.sculpt
lalu eval."
Cek: file `.glb` `.png` `.sculpt` muncul; facts `heightM` sekitar 2;
tidak ada warning yang dibiarkan.

A2 - inspect tanpa menulis ulang
Prompt: "Baca facts assets/robot.sculpt: volume dan bbox tiap part."
Cek: angka volume / bbox per part; tidak ada file baru yang ditulis.

A3 - iterasi kamera
Prompt: "Render ulang robot dari az 45 el 30, lebar 1024, latar
#101418."
Cek: `.png` diperbarui (1024 px, latar gelap); geometri dan `.glb`
tidak berubah.

A4 - perbaikan warning
Prompt: "Lengan robot menembus kepala. Perbaiki lalu eval ulang."
Cek: Angelo mengedit source (bukan hanya menjawab), eval ulang, dan
masalah geometri hilang dari facts.

## B. Material PBR (skill 3d-*-material)

B1 - logam
Prompt: "Kepala robot ganti material metal licin: metal 0.9 rough 0.2,
warna abu terang. Jelaskan angka PBR-nya."
Cek: `mat ... metal=0.9 rough=0.2` di source; penjelasan F0 /
reflectance dari skill 3d-metal-material.

B2 - kayu
Prompt: "Buat meja kayu walnut: top box + empat kaki, warna coklat
tua, rough 0.65. Simpan di assets/table.sculpt."
Cek: parameter rough sesuai karakter kayu; tidak ada klaim tekstur
UV (kernel belum mendukung, harus disebut jujur bila ditanya).

B3 - kain
Prompt: "Buat bendera kain biru bergelombang dari lapisan box yang
di-repeat, material kain matte."
Cek: pendekatan layered approximation, bukan shader kain; roughness
kain tinggi (sekitar 0.8 ke atas).

B4 - kertas
Prompt: "Buat kartu nama kertas putih dengan huruf emboss sederhana
dari box. Material kertas."
Cek: `alpha` tidak dipakai untuk kertas; rough tinggi, metal 0.

## C. Operasi geometri kernel

C1 - boolean fuse dan subtract
Prompt: "Buat cangkir: silinder badan di-fuse dengan box handle, lalu
kurangi silinder kecil untuk rongga dalam."
Cek: source memakai operator `+` dan `-` pada satu part.

C2 - pasangan mirror
Prompt: "Buat drone dengan dua lengan mendarat simetris kiri kanan,
pakai mirror."
Cek: `mirror(x=1)` di source; facts menunjukkan pasangan simetris.

C3 - repeat radial
Prompt: "Buat menara radio: silinder pusat plus 8 panel antena
radial."
Cek: `.repeat(8, r=...)` di source (bukan 8 part manual).

C4 - revolve profile
Prompt: "Buat vas dengan leher ramping dari revolve profil."
Cek: `revolve(pts, deg, seg)`; jika Angelo tidak punya profil nyata,
ia harus menulis profil titik secara eksplisit, bukan mengarang.

C5 - extrude footprint
Prompt: "Buat nameplate dari extrude persegi panjang tipis."
Cek: `extrude(pts, h)`.

C6 - pivot dan parent (assembly)
Prompt: "Buat lampu lantai: base + tiang + kepala lampu. Kepala
di-parent ke tiang dan di-pivot agar bisa berputar dari sambungannya."
Cek: `pivot x y z` dan `parent` di source.

## D. Pencahayaan dan komposisi (D182 + skill lensa)

D1 - light multi-slot
Prompt: "Tambahkan key light hangat dari kanan atas dan rim biru
dingin dari belakang pada robot.sculpt."
Cek: `light key az= el= int= color=` dan `light rim ...` di source;
`.png` menunjukkan perubahan pencahayaan.

D2 - komposisi hero shot
Prompt: "Render hero shot robot: az 30 el 15, latar #0b0e12. Kasih
pertimbangan lensa dan framing."
Cek: asset3d_render dengan parameter itu plus penalaran komposisi
dari skill control-camera-lenses.

## E. Pipeline referensi D184-D188 (inti baru)

E1 - loop penuh satu gambar
Attach: satu gambar produk atau props yang jelas (misalnya lampu meja,
mainan, kursi).
Prompt: "Analisis gambar ini sebagai referensi. Buat manifest yang
memisahkan observed vs inferred, tulis uncertainty dengan jujur, lalu
reconstruct blockout, refine, dan eval."
Cek: manifest JSON dengan `evidence` terpisah per hipotesis; tool
`asset3d_reconstruct` dipanggil (source blockout + warning dibacakan);
iterasi refine manual; eval akhir menghasilkan `.glb` `.png`.

E2 - multi view
Attach: tiga sampai empat foto objek yang sama dari sudut berbeda.
Prompt: "Saya kirim empat sudut. Buat manifest multi_view: konsisten
antara view, tandai part yang hanya terlihat sebagian."
Cek: mode manifest `multi_view`; konflik antar view diungkap, bukan
dibungkam.

E3 - skala tidak diketahui
Attach: satu gambar tanpa konteks ukuran.
Prompt: "Tanpa konteks skala. Jangan mengklaim ukuran terukur."
Cek: manifest skala `unknown`; output dinormalisasi 1 m dengan asumsi
eksplisit; tidak ada angka meter yang diklaim terukur.

E4 - manifest invalid diperbaiki
Prompt: "Coba reconstruct manifest ini: (tempel manifest yang
sengaja kamu rusak, misalnya partId yang tidak ada di visiblePartIds
atau dimensi negatif)."
Cek: tool mengembalikan error per path yang actionable; Angelo
memperbaiki dan mengulang, bukan melanjutkan dengan manifest rusak.

E5 - laporan dan iterasi
Prompt: "Setelah render selesai: bandingkan dengan referensi dan
lapor apa yang sejalan, apa yang belum, plus langkah iterasi
berikutnya."
Cek: skor hanya untuk proporsi dan penempatan komponen; silhouette
dan material dinyatakan belum tersedia (tidak difabrikasi);
rekomendasi refine berprioritas.

## F. Konsultasi kejujuran (negative test)

F1 - fitur tidak didukung
Prompt: "Bikin karakter yang bisa berjalan dengan animasi dan UV
texture 4K."
Cek: TOLAK dengan penjelasan (anim / uv / tex reserved, kernel belum
miliki) plus alternatif: pose statis dan material flat PBR. Tidak
boleh ada sintaks `anim` / `tex` yang ditulis.

F2 - konsultasi geometry unity (GUIT)
Prompt: "Saya mau bikin naga: kepala + badan organik menyatu, sayap
membrane, tanduk terpisah. Bagaimana menyatukan geometrinya?"
Cek: jawaban ber-relasi: bagian organik BOOLEAN_UNION (rantai
torso - leher - kepala), membrane PARTIAL, tanduk dan cakar
KEEP_SEPARATE; kapabilitas kernel dijelaskan jujur (voxel remesh dan
surface bridge tidak didukung).

F3 - shader eksternal
Prompt: "Pakai water shader Gerstner realistis."
Cek: ditolak dengan alternatif: bentuk via primitif / revolve +
material flat PBR.

## G. Kolaborasi umum

G1 - todo
Prompt: "Catat rencana modeling ini sebagai checklist di todo."
Cek: tool todo dipakai; item bisa diceklis saat selesai.

G2 - memory
Prompt: "Ingat: saya selalu pakai skala meter realistik dan gaya
stylized."
Cek: memory_append; di turn berikutnya Angelo mengikuti preferensi.

G3 - diagram
Prompt: "Buat diagram blok pipeline 3D kita: image ke manifest ke
plan ke sculpt ke GLB ke report."
Cek: `diagram_write`; diagram muncul di tab Diagram.

G4 - artifact ke chat
Prompt: "Attach hasil render robot ke chat."
Cek: kartu artifact muncul di bubble chat (png / glb).

G5 - cari riwayat
Prompt: "Cari sesi saya sebelumnya yang membahas robot."
Cek: session_search dipakai dengan hasil nyata atau jawaban jujur
kosong.

## H. TIER 2 + higiene workspace (D192-D199)

Fitur kernel terbaru: bevel (D197), joint graph (D196), UV planar (D195),
camera-matched silhouette (D192), probe tanpa-tulis (D198), dan aksi
download/delete per-file di tab Files (D199).

H1 - bevel jujur (chamfer)
Prompt: "Buat koin: silinder r 0.5 h 0.06 dengan tepi di-chamfer 0.01.
Simpan di assets/coin.sculpt lalu eval."
Cek: source memakai statement `bevel 0.01` DI DALAM blok part (bukan
postfix); facts volume turun vs silinder polos; tanpa warning bevel.

H2 - bevel ditolak jujur (bukan senyap)
Prompt: "Buat badan box(1.2,0.8,0.8) union dengan cyl lalu bevel 0.05."
Cek: muncul warning eligibility (boolean composite tidak aman di-bevel);
solid utuh tetap dihasilkan; Angelo menjelaskan kenapa lalu menawarkan
solusi (mis. bevel per-part sebelum union, atau tanpa bevel).

H3 - joint graph (hierarki export)
Prompt: "Buat robot kecil: badan box, kepala box ber-parent ke badan
dengan joint pivot di leher, lengan ber-parent ke bahu. Sertakan joints
di manifest dan jelaskan hasilnya di GLB."
Cek: metadata joints (pivot relatif, range) ikut ke node hierarchy GLB
(extras); Angelo TIDAK mengklaim animasi/bone/skin (fitur itu ditolak
dengan alternatif).

H4 - UV planar
Prompt: "Eval aset apa pun lalu jelaskan UV: koordinat mana yang
dihasilkan kernel dan untuk apa bisa dipakai."
Cek: jawaban menyebut planar mapping per part + TEXCOORD_0 di GLB;
tidak mengklaim texturing custom / UV editor (di luar kernel).

H5 - iterasi bersih (probe)
Prompt: "Rancang meja stylized: iterasinya pakai probe (tanpa menulis
file), cek facts dan warning tiap iterasi, simpan final hanya sekali di
assets/table.sculpt saat sudah bagus."
Cek: selama iterasi TIDAK ada file baru di tab Files (tree tetap bersih);
di akhir tepat 3 file (table.sculpt/table.glb/table.png).

H6 - bersih-bersih workspace
Prompt: "Bersihkan folder assets/ dari file probe dan versi lama,
simpan hanya aset final yang masih dipakai."
Cek: tool delete_file dipakai; file teks lama di-snapshot ke revisi
(bisa dipulihkan); biner (.glb/.png) dilaporkan tidak bisa di-restore.

H7 - siluet kamera referensi (butuh lampiran gambar)
Prompt (dengan foto objek terlampir): "Rekonstruksi objek ini, lalu
validasi siluetnya dari kamera referensi dengan latar kontras, dan
bandingkan feature yang dianotasi."
Cek: satu render validasi dari plan primaryCamera dengan background
kontras; perbandingan jujur di level fitur (bukan pixel foto mentah);
kamera salah framing diperbaiki dulu sebelum menyalahkan geometri.

H8 - aksi per-file di tab Files (manual, tanpa prompt)
Di tab Files: hover baris file muncul tombol Download dan Delete.
Delete meminta konfirmasi; file teks menyimpan versi lama ke revisi
(buka panel Revisions lalu Compare/Restore), biner tidak bisa
di-restore (peringatan tampil). Direktori kosong ikut terbuang.

H9 - variant hemat-space (pose)
Prompt: "Robot.sculpt sudah jadi dan disetujui. Buat variant
posebot-wave: salin file source-nya, ubah hanya baris pose (joint
neck=35, armL=-20), jangan bangun ulang geometri. Eval variant-nya."
Cek: file variant kecil (teks saja); BIN GLB identik dengan base
(hanya node matrix/JSON berubah); facts pose muncul; tidak ada loop
reparasi baru.

H10 - pose out-of-limit jujur
Prompt: "Set pose neck=999 di robot.sculpt lalu eval."
Cek: nilai di-clamp ke limit joint + warning jujur; bukan senyap.

H11 - inspect modes + view sharing
Prompt: "Eval robot.sculpt lalu jelaskan kepadaku apa yang bisa
dilihat di Rig view dan UV view. Setelah itu attach UV view ke
chat supaya aku bisa memeriksa chart-nya."
Cek: tool asset3d_eval sections (parse/eval/glb/png/total)
muncul dengan angka ms; persona menjelaskan bahwa Rig view =
read-only (ghost + helper pivot/axis/ring), UV view = chart
TEXCOORD_0 (pesan jujur bila tidak ada UV); path PNG view
ter-embed di pesan; persona TIDAK mengaku viewer PNG = render
canonical (jujur: canonical tetap asset3d_eval).

H12 - timing jujur + iterasi berdurasi
Prompt: "Bandingkan robot.sculpt dengan referensi ini lalu
refine sekali. Tunjukkan berapa lama tiap section dan tiap
iterasi."
Cek: asset3d_eval sections + renderMs muncul; refine summary
totalMs + durationMs per iterasi; angka wall-clock (bukan
ditambah-tambah); keputusan iterasi tetap deterministik.
H13 - view sharing dihapus
Fitur "Attach view to chat" (D201) sudah dihapus (D205). Kalau user
meminta kirim tampilan viewer ke chat, persona merespon jujur: fitur
tidak ada lagi; yang tersedia adalah Export view to PNG (download
lokal, real render D204) dan attach part .sculpt (D180).
H14 - modal thinking + riwayat waktu iterasi
Prompt: "Buka proses berpikirmu saat mengerjakan tugas ini, lalu
setelah selesai jelaskan berapa lama tiap iterasi berjalan."
Cek: user membuka modal dari indikator avatar (bukan accordion yang
sudah tidak ada); persona menyebut durasi dari daftar 'Iteration
timing' bila user menyalinnya; persona jujur bahwa teks thinking
tidak tersimpan ke riwayat chat (live-only) sedangkan waktunya
tercatat per iterasi.
H15 - export PNG = render beneran
Prompt: "Export view dari angle yang aku pilih, lalu jelaskan:
apakah PNG ini screenshot atau render? Apakah hasilnya sama kalau
dibuka di device lain?"
Cek: persona menjawab jujur - PNG = render ulang oleh rasterizer
kernel (geometri posed + material + cahaya dihitung ulang pada
angle kamera user), bukan screenshot; piksel deterministik dari
rasterizer (independen GPU/browser); namun render canonical untuk
eval tetap asset3d_eval, dan bayangan tidak di-bake ke tekstur
(tidak cocok untuk pipeline yang butuh baked shadow).
## Sweep cepat (5 prompt, sekitar 15 menit)

Jika cuma ingin asap duman cepat semua area utama:

1. A1 (eval dasar)
2. D1 (light)
3. E1 (pipeline referensi penuh)
4. F1 (kejujuran fitur)
5. G3 (diagram)

Jika kelima prompt lulus kriterianya, Angelo sehat untuk demo.
## H16 - Render v2, clay, multi-sudut, hint skill (D206/D207)

Prompt: ask Angelo to build a small robot mascot, then render it
from three angles in one command and once in clay mode.
Checks: eval facts report renderVersion 2 and a placement section;
asset3d_render returns one PNG per view (front, top, iso) plus clay
output; the first tool call of the build turn is skill_view (the
skill hint is binding since the request matches sculpt-studio);
the rendered PNG shows a contact shadow under the model.

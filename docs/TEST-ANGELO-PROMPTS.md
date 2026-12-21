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

## Sweep cepat (5 prompt, sekitar 15 menit)

Jika cuma ingin asap duman cepat semua area utama:

1. A1 (eval dasar)
2. D1 (light)
3. E1 (pipeline referensi penuh)
4. F1 (kejujuran fitur)
5. G3 (diagram)

Jika kelima prompt lulus kriterianya, Angelo sehat untuk demo.

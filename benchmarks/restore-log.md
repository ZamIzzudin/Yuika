# Restore ritual log (P3-QUA-4)

Jalankan tiap rilis mayor: `node scripts/restore-verify.mjs` (dari root
repo; stack mock provider lokal, zero-dep). Alur penuh: boot api sumber →
seed marker → unduh bundle + yuika-restore.mjs → restore ke repo target
kosong → boot api pada data hasil restore → smoke marker terbaca.
Exit 0 = lulus; nonzero = JANGAN rilis.

Catat satu baris per rilis mayor (tanggal, versi, hasil, catatan).

| Tanggal | Rilis | Hasil | Catatan |
| --- | --- | --- | --- |
| 2026-12-19 | (baseline, pasca-Q2) | **PASS** | bundle 2 files (db + workspace); marker project terbaca kembali di api target; auth/portal sengaja fresh (bundle F2 = data project, bukan akun) |

> Catatan desain jujur: bundle backup F2 memuat workspace + db project,
> TIDAK memuat auth.db / akun - setelah restore di host baru, user portal
> sign-in ulang. Bila kelak akun ikut dibackup, tambahkan cek login di
> script ini.

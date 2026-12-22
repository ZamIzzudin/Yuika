# Audit Lisensi & Pihak Ketiga, 2026-11

> Cakupan: 297 package npm (30 deps langsung, +pino 9.14 MIT (P0-INF-3),
> +fastify 5.12 MIT, @fastify/cors 10.1 MIT, tsx 4.23 MIT (P0-INF-1 split apps/api))
>
> - aset non-npm (ikon, art, MCP server,
>   skill, dokumen). Metode: enumerasi `license` field seluruh `node_modules` +
>   `npm audit` + inspeksi file sumber non-npm. Kesimpulan singkat:
>   **tidak ada lisensi copyleft kuat (GPL/AGPL/SSPL/NC), aman jalur komersial,
>   dengan 4 catatan di bawah.**

## 1. Deps langsung (30), semua permissive

| Paket                                                                                                                          | Lisensi    | Catatan                                            |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------- | -------------------------------------------------- |
| react, react-dom, next, tailwindcss, @tailwindcss/postcss                                                                      | MIT        | ✓                                                  |
| @phosphor-icons/react                                                                                                          | MIT        | satu-satunya set ikon, benar                       |
| @rive-app/react-canvas                                                                                                         | MIT        | runtime Rive MIT (editor proprietary, tak relevan) |
| react-hot-toast, ajv, yaml, vitest, turbo, unpdf, better-sqlite3, @modelcontextprotocol/sdk, pino, fastify, @fastify/cors, tsx | MIT/ISC    | ✓ (fastify = service api P0-INF-1)                 |
| openai, typescript                                                                                                             | Apache-2.0 | ✓ (Apache = patent grant eksplisit, bagus)         |
| xlsx@0.18.5                                                                                                                    | Apache-2.0 | lisensi OK, **tapi ada CVE, lihat §4**             |

## 2. Transitif, histogram

MIT 215 · Apache-2.0 18 · ISC 14 · BSD-3 4 · BSD-2 2 · 0BSD 2 ·
LGPL-3.0 2 · MPL-2.0 2 · CC-BY-4.0 1 · dual (MIT OR WTFPL) 1.
**Tidak ada GPL/AGPL/SSPL/Commons-Clause/NC.**

## 3. Catatan lisensi (bukan blocker)

1. **`@img/sharp-*` (LGPL-3.0, ditarik `next`)**, binari prebuilt libvips sebagai
   pustaka dinamis terpisah (`.dll`/`.wasm`). Interpretasi umum: **OK untuk produk
   closed-source** (linking dinamis). Wajib: cantumkan di THIRD-PARTY-NOTICES.
   Catatan khusus: varian `sharp-wasm32` menautkan libvips sebagai wasm, abu-abu
   secara teori linking, tapi proyek sharp menegaskan aman; hanya terpakai di
   environment tanpa binari native.
2. **`lightningcss` (MPL-2.0, ditarik tailwind v4)**, weak file-level copyleft.
   Kita pakai apa adanya (build tool, tak dimodifikasi) → **aman**. Jika suatu saat
   di-patch, kewajiban berbagi patch terbatas pada file MPL itu saja.
3. **`caniuse-lite` (CC-BY-4.0)**, data browserslist, hanya dipakai saat build,
   tidak ikut ter-ship ke user. Atribusi cukup lewat THIRD-PARTY-NOTICES.
4. **`expand-template` (MIT OR WTFPL)**, dual-license, pilih MIT. OK.

## 4. Masalah nyata, KEAMANAN, bukan lisensi (npm audit: 4 high prod, sisanya dev-only)

1. **`xlsx@0.18.5`, 2 HIGH, "No fix available" di npm**
   (GHSA-4r6h-8v6p-xvw6 prototype pollution; GHSA-5pgg-2g8v-p4x9 ReDoS).
   Fix ada di 0.19.3/0.20.2 tapi SheetJS pindah distribusi ke `cdn.sheetjs.com`,
   npm registry berhenti di 0.18.5. Vektor input kita: file Excel **milik user
   sendiri** (`doc_read`) → rendah selama single-user dev, **tinggi saat multi-user**.
   Opsi: (a) pin tarball `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`
   (masih Apache-2.0, drop-in, zero-code-change); (b) migrasi `exceljs` (MIT,
   rewrite kecil). → ✅ **SELESAI 2026-11**: core deps pin ke tarball 0.20.3
   (prod code `XLSX.read(buffer)` tak berubah; fixture test dialih dari
   `writeFile` → `write(type:buffer)` karena ESM ≥0.19 tak lagi auto-bind fs).
   CVE terpakai: `npm audit` xlsx hilang.
2. **`postcss ≤8.5.22` via `next@15.5.28`, 4 advisories** (XSS stringify, arbitrary
   file read via sourceMappingURL, semua build-time, bukan runtime serving input
   user). Fix resmi = next@16 (breaking). Mitigasi non-breaking: npm `overrides`
   postcss `^8.5.23`. Rendah risiko (kita juga pakai @tailwindcss/postcss sendiri).
3. **`zod@3.25.76`, 1 HIGH** (GHSA-mrhx-c7xc-m3w5 memory exhaustion pada koleksi
   besar). Fix = zod ≥4.6.6 (major, breaking, zod v4 API beda di beberapa titik;
   juga openai SDK v4 belum pin zod 4). Terpakai di kontrak API (batas size body
   request). Risiko nyata: endpoint upload/stream menerima array besar → DoS.
   Mitigasi murah tanpa upgrade: cap ukuran body di route (sudah sebagian) +
   `z.string().max()` konsisten di kontrak upload. Upgrade zod v4 = tugas sendiri
   (pecah kontrak), jadwalkan, jangan buru-buru.
   → ✅ **MITIGASI DIPASANG 2026-11**: cap `.max()` di SEMUA skema request
   (SendMessage 200k, memory 1MB, roster ≤64, addRefs/addArtefak ≤100×400,
   MCP trust ≤500 tools ×200, install env ≤50 key ×2k, provider settings);
   upload route sudah cap 10MB pra-parse. Sisa 2 high di `npm audit` = zod
   (root cause tunggal), hilang saat upgrade zod v4.
   → ✅ **UPGRADE ZOD v4 SELESAI 2026-11**: zod ^4.6.7 di semua workspace +
   override global (nested MCP SDK/openai ikut v4, keduanya resmi dukung `^4.0`);
   openai SDK 4.104 → **7.51** (menutup advisory high openai 4.55–5.23);
   zod-to-json-schema diganti `z.toJSONSchema()` native; `npm audit --omit=dev`
   = **0 vulnerabilities**.
4. Moderate: vitest/vite/esbuild, **devDependency saja**, tidak ter-ship. Abaikan.

## 5. Aset & kode non-npm

- `mcp-servers/tailscale/index.mjs`, **kode orisinal** (wrap CLI `tailscale`,
  stdio JSON-RPC tanpa SDK), bukan turunan repo tailscale → tanpa kewajiban BSD-3.
- `apps/web/public/*` (favicon Orin), artefak AI Studio milik kita; **pastikan
  nama/gaya "Orin" tidak menabrak trademark pihak ketiga** (lihat §7 butir 3).
- `packages/personas/*`, `packages/skills/*`, konten orisinal kita.
- `docs/Orin v*.html`, artefak internal AI Studio; tidak di-ship. Boleh ikut repo
  privat; **hapus dari repo jika suatu saat dibuka publik** (berisi prompt kerja).
- Font: system stack via CSS var, tidak ada font web ter-embed → tanpa kewajiban
  lisensi font (OFL dsb).
- `unpdf` (MIT) membungkus pdf.js (Apache-2.0), OK.

## 6. Status hukum proyek sendiri, **KOSONG, harus diputuskan**

- Belum ada `LICENSE` file; **tidak ada field `license`** di 4 package.json.
  Konsekuensi: default "All rights reserved" (hak cipta penuh kita), sebenarnya
  protektif, tapi ambigu bagi kontributor/inspeksi CI (`license` kosong memicu
  warning & beberapa registry menolak).
- Rencana bisnis (PLAN §12 D11: lisensi self-host berbayar + credits) → **jangan
  MIT-kan repo root sekarang** kalau jalur komersial dituju. Opsi:
  1. `"license": "UNLICENSED"` + file LICENSE "Proprietary, All rights reserved"
     (paling aman untuk repo privat → publik-partial nanti);
  2. Dual-track: core engine open (MIT/Apache) + apps/web komersial, kompleks,
     putuskan di Fase 3 (self-host edition §12.15);
  3. BSL/Source-available, overkill sekarang.
     → **Rekomendasi: opsi 1 sekarang; revisi saat keputusan open-core (Fase 3).**

## 7. Daftar tindak (urutan prioritas)

1. [ ] Putuskan & pasang LICENSE + `"license": "UNLICENSED"` di 4 package.json
       (root, contracts, core, web). _Keputusan user, blok publish repo publik._
2. [ ] Buat `THIRD-PARTY-NOTICES.md` (sharp/libvips LGPL, caniuse-lite CC-BY,
       expand-template MIT, dsb), regenerasi via skrip audit.
3. [x] ~~Swap `xlsx`~~ ✅ 2026-11, pin tarball cdn.sheetjs.com 0.20.3; P3-QUA-3 (2026-12): tarball di-mirror ke `vendor/xlsx-0.20.3.tgz` (sha512 identik) — lepas dari availability CDN, `file:` dep dari packages/core
       (Apache-2.0); fixture test via `write(type:buffer)`. 232 test hijau.
4. [x] ~~npm `overrides` postcss~~ ✅ 2026-11, root override `"postcss":
  "8.5.32"` (perlu hapus entri lock nested milik next agar ter-resolve).
       4 advisories postcss hilang dari audit.
5. [x] ~~zod cap `.max()`~~ ✅ 2026-11, semua skema request dibatasi (lihat §4.3);
       upgrade zod v4 tetap terjadwal terpisah (2 high tersisa di audit = zod).
6. [ ] Konfirmasi provenans & nama "Orin" (trademark ringan) sebelum branding publik.
7. [ ] CI: tambah step `npm audit --omit=dev --audit-level=high` (fail >
       threshold) + regenerasi laporan lisensi berkala.

---

_Skrip audit (enumerasi license + histogram + flag) dijalankan lokal; hasil
histogram di §2 adalah snapshot 2026-11 (259 package, sebelum +pino MIT
2026-11 untuk P0-INF-3 dan +fastify/@fastify/cors/tsx MIT 2026-11 untuk
P0-INF-1, keduanya MIT, tidak mengubah kesimpulan)._

## Catatan dep baru (D173, 2026-12-20)

- `manifold-3d` 4.0.0 — **Apache-2.0** (permissive, kompatibel
  proprietary). Satu-satunya dep geometri `@yuika/sculpt` (Sculpt
  Studio in-process; WASM ~841 KB di dalam paket npm, zero dep).
  Dipilih menggantikan jalur `sculta-3d` (GPL-3.0) yang lama: tidak
  ada kode/prose Sculta di repo; hanya konsep (fakta tidak
  copyrightable). Lihat PLAN-DIAGRAM-3D.md Bagian 2.

## Catatan dep + konten baru (D174-D176, 2026-12-20)

- `three` 0.187 + `@types/three` 0.187 — **MIT** (permissive). Viewer
  Sculpt tab web (lazy chunk, tidak membebani first-load).
- Skill bank port (D176): 12 SKILL.md dari koleksi 3D Rendering Skills
  (agent-skills/3d) karya Meng To — **MIT** (lisensi repo Skills-main
  milik user). Port = adaptasi: frontmatter Yuika, description
  dipangkas, dash dinormalisasi, link relatif dihapus, footer
  atribusi; craft guidance tetap verbatim. File demo/references/
  scripts source TIDAK dibawa. Lokasi: packages/skills/ (3d-metal-
  material, 3d-wood-material, 3d-cloth-material, 3d-paper-material,
  3d-modular-buildings, control-camera-lenses,
  model-retro-consoles). D183: 5 port dihapus dari repo
  (3d-high-resolution-textures, 3d-sky-background,
  3d-ultra-realistic-water, light-a-threejs-workspace,
  rig-modular-characters) - kurasi align kernel (mengajarkan fitur
  engine yang tidak dimiliki kernel; plan Angelo rule: jangan biarkan
  skill menyuruh agent memakai fitur engine yang tak ada). Asal:
  https://github.com/mengto/agent-skills (Skills-main).
## Catatan konten baru (D185, 2026-12-21)- Skill `3d-geometry-unity` (packages/skills/3d-geometry-unity/):
  SELF-AUTHORED Yuika Team, MIT, bersih dari port bank - ditulis dari
  plan v1.1 milik user (section 25 GUIT). Tidak membawa kode/aset
  eksternal.
- Modul `packages/core/src/unity/` (types/classify/planner): kode
  original Yuika.
## Catatan konten baru (D186, 2026-12-21)- Skill `3d-reference-analysis` + `3d-image-reconstruction`
  (packages/skills/): SELF-AUTHORED Yuika Team, MIT, ditulis dari
  plan v1.1 milik user (section 12.1/12.2). Tidak membawa
  kode/aset eksternal.
- Modul `packages/core/src/reference/` (types/validate/planner):
  kode original Yuika.
## Catatan konten baru (D187, 2026-12-21)- Skill `3d-geometry-planning` + `3d-advanced-modeling`
  (packages/skills/): SELF-AUTHORED Yuika Team, MIT, ditulis dari
  plan v1.1 milik user (section 12.3/12.4).
- Modul `packages/core/src/reference/` bertambah builder/patterns/
  compare/report: kode original Yuika.
## Catatan konten baru (D188, 2026-12-21)- Tool `asset3d_reconstruct` (packages/core/src/tools/reference-
  tools.ts): kode original Yuika (validasi manifest + builder
  D187). Tanpa dependensi/konten eksternal baru.
## Catatan konten baru (D190, 2026-12-21)- Skill `3d-quality-control` (packages/skills/3d-quality-control/
  SKILL.md): self-authored Yuika dari plan v1.1 section 12.5. MIT.
- Modul sculpt quality.ts + facts topology: kode original Yuika
  (diagnostik di atas manifold-3d, Apache-2.0). Tanpa konten
  eksternal baru.

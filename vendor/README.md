# vendor/

Tarball dependensi yang di-mirror ke repo (P3-QUA-3) supaya build tidak
bergantung pada availability CDN pihak ketiga.

- `xlsx-0.20.3.tgz` - SheetJS Community Edition (Apache-2.0). Sumber asli:
  https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz (sha512 sama dengan
  yang tercatat di package-lock.json saat masih CDN). Dipakai
  `@yuika/core` (doc_tools, baca .xlsx/.xls user) lewat dep
  `file:../../vendor/xlsx-0.20.3.tgz`.

Upgrade: unduh versi baru dari cdn.sheetjs.com, taruh di sini, ganti path
dep di packages/core/package.json, `npm install`, commit tarball + lockfile.

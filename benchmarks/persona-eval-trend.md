# Persona eval trend log (P1-QUA-1)

Skor output persona vs provider NYATA (mode ii, pra-rilis manual). Dua mode
eval (lihat packages/core/src/personas/eval.ts):
- mode (i) mock: CI deterministik (wiring + rubric) - test persona-eval.test.ts
- mode (ii) live: `npx tsx scripts/persona-eval.mts --tasks 6` (biaya provider
  nyata, 1 turn per golden task) - catat hasil di sini tiap pra-rilis.

Rubric = kriteria DETERMINISTIK (personas/rubric.ts): struktur heading, tanpa
emoji/em-dash (house style), sumber ter-rujuk (scholar), rentang panjang,
tanpa secret, JSON diagram valid. Skor turun = prompt/skill persona regresi.

| Tanggal | Persona | Mode | Lulus | Skor |
| --- | --- | --- | --- | --- |
| 2026-12-19 | yui-scholar | live (.env provider) | 1/1 | skor 100 |

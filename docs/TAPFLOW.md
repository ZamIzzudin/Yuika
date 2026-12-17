# Tapflow Emulator di Yuika (D142)

Yuika tidak menelan infrastruktur emulator; Yuika menjahit *konsep* emulator
dari [tapflow](https://github.com/jo-duhan/tapflow) (MIT) ke dalam Studio,
mengambil hanya bagian yang dipakai:

| Bagian tapflow | Status | Penempatan di Yuika |
| --- | --- | --- |
| Relay + ios-agent / android-agent (adb, scrcpy, simulator) | DIPAKAI, jalan terpisah | Proses/container sendiri (self-hosted, default `ws://localhost:4000`) |
| Protokol WS (session, boot, stream H.264/JPEG, input) | DIPAKAI (subset) | `packages/core/src/emulator/envelope.ts` + tab Emulator |
| MCP server (`@tapflowio/mcp-server`) | DIPAKAI | Katalog MCP panel: "Tapflow Emulator" |
| Dashboard UI, auth/team, runs, app-center, capture | TIDAK DIPAKAI | - |

Jawaban atas "harus container berbeda?": ya, relay + agent emulator adalah
infra berat (Android SDK, AVD, scrcpy, simulator) yang di-versi-kan sendiri.
Yuika hanya butuh alamat WS relay-nya. MCP server-nya sendiri jalan sebagai
child process Yuika (npx), bukan di container tapflow.

## Setup tapflow (satu kali, di mesin emulator)

Dari clone tapflow (mis. `D:\projects\tapflow`):

```bash
cd D:\projects\tapflow
pnpm install
pnpm build
pnpm dev          # relay + dashboard (:4000) + ios-agent + android-agent
```

Prasyarat Android (Windows): Android SDK dengan `adb` (`ANDROID_HOME` atau
`ADB_PATH`), AVD system image `google_apis` (android-34 disarankan). iOS
simulator hanya jalan di macOS (jalankan ios-agent di Mac; relay tetap bisa di
mesin lain, isi URL relay-nya di tab Emulator).

Loopback dianggap lokal oleh relay: tanpa token (default `ws://localhost:4000`
sudah cukup). Relay di host lain butuh token (PAT) - untuk v1 tab Emulator
targetkan relay lokal.

## Memakai di Yuika

1. **Tab Emulator** (muncul saat persona aktif Neo Yui / Hiro): daftar device
   dari relay (refresh 5 dtk). `Use` = boot + stream + bisa disentuh;
   `Watch` = menonton sesi yang sedang dipegang agent (read-only, cocok saat
   persona mengetes). Input: klik/drag kanvas = touch, kanvas fokus lalu
   Enter/Backspace/panah = key, tombol Home/Back = hardware nav, field teks
   kirim `input:type`.
2. **Kontrol persona (agent)**: panel MCP → install **Tapflow Emulator** →
   Trust. Persona (mis. Neo) lalu bisa `list_devices`, `boot_device`,
   `install_app` (buildId dari `list_builds`, mis. hasil Codemagic),
   `launch_app`, `tap`, `type_text`, `screenshot`, `query_ui_tree`, dan
   `capture_flow`/`run_flow` untuk QA berulang.
3. URL relay bisa diganti di header tab Emulator (tersimpan per-browser via
   localStorage, default `ws://localhost:4000`).

Pola kerja yang disarankan: user membuka tab Emulator, persona meng-install
APK hasil build dan menjalankan flow QA; user menonton sesi agent dari tab
(via Watch) atau mengambil alih (Use) untuk cek manual.

## Batasan v1

- Tanpa audio, tanpa pinch/rotate, tanpa clipboard, tanpa software-keyboard
  toggle (teks lewat field "Type text").
- Dekode H.264 butuh WebCodecs (Chromium modern; iOS simulator stream JPEG
  otomatis dipakai bila viewer tak mendeklarasikan H.264).
- Koneksi browser langsung ke relay (tanpa proxy Yuika); relay lokal tanpa
  auth. Remote relay + token = kerja lanjutan.

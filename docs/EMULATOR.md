# Emulator Android (D143)

Emulator Android **embedded di Yuika**, konsep sama dengan browser CDP dan
canvas design: tidak ada MCP eksternal, tidak ada relay/proses terpisah.
Yuika sendiri yang spawn adb, emulator, dan scrcpy-server; viewer jadi
floating window di Studio.

Insinyur desainnya dipelajari dari **tapflow** (MIT, github.com/jo-duhan/
tapflow) — yang diambil konsep intinya saja:

| Bagian tapflow | Status | Penempatan Yuika |
| --- | --- | --- |
| scrcpy-server dijalankan di device (video H.264 + kontrol biner) | DIPAKAI | `packages/core/src/emulator/scrcpy.ts` (jar vendored di `src/emulator/bin/`, Apache-2.0) |
| Envelope biner TFFE + keyframe gating + WebCodecs decoder | DIPAKAI | `envelope.ts` + `apps/web/src/components/emulatorDecoder.ts` |
| Relay WS + dashboard + auth + MCP server | TIDAK DIPAKAI | route WS `/api/emulator/stream` milik API Yuika sendiri |
| iOS (helper native Swift) | BELUM | v1 Android only |

## Arsitektur

```
scrcpy-server 3.3 (di device, via adb app_process)
  │  video socket (H.264 30fps) + control socket (touch/key 32/14 byte)
  ▼
EmulatorManager (packages/core/src/emulator/manager.ts, proses API)
  │  fan-out per-subscriber + keyframe-aware dropper + fallback JPEG polling
  ▼
WS /api/emulator/stream (apps/api/src/routes/emulator.ts, auth bearer)
  │  JSON devices/ready/input + frame TFFE biner
  ▼
EmulatorPip (apps/web) — floating window, ukuran FIXED ke rasio layar
  device (tidak resize-bebas), WebCodecs/canvas decode, input pointer→touch
```

- Persona (Watson/Neo/Hiro) mengemudikan device yang SAMA lewat tools
  native `emulator_*` (registry core, di toolsets ketiga persona).
- Holder (`user` / personaId) tampil di window — sesi yang dipegang persona
  bisa ditonton read-only.
- Jalur scrcpy gagal (mis. API level device tua) → fallback otomatis ke
  polling `adb exec-out screencap` JPEG (3-10fps, tap via `adb input`).

## Setup satu-klik (D144)

Tanpa SDK terpasang, buka **Settings > MCP & Tools > Add-ons > Android
emulator > Set up**. Konfirmasi sekali, lalu setup berjalan sebagai job
background (progress per langkah di card, download total ±1.5-2 GB, 5-15
menit tergantung jaringan):

1. **Java (JDK 17)** — deteksi PATH/Adoptium; bila tidak ada, install
   Temurin 17 (Windows: winget, macOS: Homebrew; Linux: instruksi manual).
2. **Command-line tools** — download resmi `dl.google.com` → ekstrak ke
   `~/.yuika/android-sdk/cmdline-tools/latest`.
3. **SDK** — `sdkmanager` install `platform-tools`, `emulator`, dan
   `system-images;android-35;google_apis;x86_64` (license otomatis).
4. **AVD** — `avdmanager create avd yuika-phone` (profil pixel_8,
   fallback hardware default).
5. **Verify** — adb + emulator + AVD terdeteksi; tombol card berubah jadi
   **Open Emulator**.

Deteksi otomatis (tanpa env var): SDK existing di `ANDROID_HOME` dipakai
lebih dulu; lalu lokasi standar Android Studio —
`%LOCALAPPDATA%\Android\Sdk` (Windows), `~/Library/Android/sdk` (macOS),
`~/Android/Sdk` (Linux) — jadi machine yang sudah pasang Android Studio
langsung tampil ready tanpa setup ulang. Java juga auto-detect termasuk
JBR bundelan Android Studio.
Semua file masuk `~/.yuika/android-sdk` (fixed location — adbPath()
resolver otomatis menemukannya, tidak menyentuh PATH/shell rc milik
user). SDK/AVD yang sudah ada di `ANDROID_HOME` tetap dipakai lebih dulu.

Paritas pemakaian ala CDP browser: persona (Watson/Neo/Hiro) yang boot
device memunculkan bubble chat "is driving an Android emulator" dengan
tombol **Open Emulator** — user menonton/mengambil alih dari floating
window, sama seperti pola browser live.
## Prasyarat manual (alternatif setup satu-klik)

1. Android SDK: `ANDROID_HOME` (atau adb di PATH) + minimal satu AVD
   (`avdmanager create avd -n Pixel_8_API_34 -k "system-images;android-34;google_apis;x86_64"`).
2. Node API Yuika jalan di mesin yang sama dengan emulator (default lokal).

Tanpa SDK, tombol Emulator tetap aman: daftar kosong, tanpa error.

## Memakai

- **User**: tombol "Emulator" di kiri baris tab (muncul saat persona aktif
  Neo/Hiro/Watson) → floating window → pilih device (Use/Watch/Stop) atau
  boot AVD. Klik/drag layar = touch; Home/Back = tombol hardware; field
  teks = `input type`.
- **Persona**: `emulator_list_devices` → `emulator_boot` →
  `emulator_install_app` (APK, mis. hasil Codemagic yang di-download ke
  project) → `emulator_launch_app` → drive + verifikasi
  (`emulator_screenshot` ke `reports/`, `emulator_ui_tree`).

## Env (opsional)

| Env | Default | Fungsi |
| --- | --- | --- |
| `YUI_EMULATOR_ADB` | dari ANDROID_HOME/PATH | path adb (test: fake-adb.mjs) |
| `YUI_EMULATOR_EMULATOR` | ANDROID_HOME/emulator | path binary emulator |
| `YUI_EMULATOR_NO_SCRCPY` | - | `1` = paksa jalur JPEG polling |
| `YUI_EMULATOR_FPS` | 4 | fps jalur JPEG fallback |

## Batasan v1

- Android only (iOS simulator butuh helper native macOS — kerja lanjutan).
- Tanpa audio, tanpa pinch/rotate-animasi (rotasi layar ditangani portrait
  terkunci + CSS, mengikuti desain tapflow).
- Remote device (emulator di mesin lain) belum — infra sekarang lokal
  per-mesin (konsep relay lintas mesin tapflow bisa dipor v2 bila perlu).

## Self-hosted Android QA (D149, ala tapflow)

Studio yang di-host sendiri (Dokploy/Traefik/Caddy) bisa menjalankan QA emulator
DI SERVER itu — setup card memasang JDK Temurin (tarball, tanpa root) + SDK +
AVD ke `~/.yuika`, mirror + input jalan dari browser mana pun.

Prasyarat:

1. `/dev/kvm` di host (emulator x86_64 wajib KVM). Cek: `ls -l /dev/kvm`.
   Kalau CPU punya flag vmx/svm tapi node tidak ada: `sudo modprobe kvm kvm_intel`
   (Intel) atau `kvm kvm_amd` (AMD). VPS LXC/OpenVZ tanpa nested virt: tidak bisa.
2. Pasok ke container service `api`:

   ```yaml
   environment:
     HOME: /data        # ~/.yuika (JDK+SDK+AVD+gh) ikut volume, selamat lintas redeploy
   devices:
     - /dev/kvm:/dev/kvm
   ```

3. RAM: emulator + swiftshader butuh sekitar 2.5-3 GB.

Tanpa KVM, card menampilkan pesan mount `/dev/kvm` (boot di-guard fail-fast
dengan pesan yang sama). gh CLI (D150) tidak butuh KVM — tarball root-free ke
`~/.yuika/gh`, login via sync PAT server MCP GitHub (card "Sign in via MCP
token"), loop CI Actions jalan di workspace server.

## Remote Android container (D151, redroid; D157: opt-in via profile)

OPT-IN sejak D157: redroid tidak jalan default (profile compose `redroid`).
Trigger: host VPS user tanpa cgroup v2 memory controller — zygote/surfaceflinger
crash-loop sebelum boot (init: "Activation of cgroup controller +memory failed"),
beban CPU tinggi sampai host tidak responsif. Redroid WAJIB cgroup v2 memory.

Untuk server TANPA KVM dengan cgroup v2 memory + binder: jalankan
Android ASLI di container redroid — service sendiri di compose, pola sama
dengan chromium CDP (`YUI_SCREEN_CDP_URL`). api terhubung via `adb connect`
di network docker; mirror scrcpy, input, install APK, QA semuanya tetap
jalan lewat lapisan adb yang sama.

Prasyarat host (satu kali, di VPS):

```
sudo apt install -y linux-modules-extra-$(uname -r)
sudo modprobe binder_linux        # cek: grep binder /proc/filesystems
grep memory /sys/fs/cgroup/cgroup.controllers   # WAJIB ada (cgroup v2)
```

Aktifkan (compose ship dengan profile, default off — cukup lewat env, tanpa edit file):

```
# Dokploy: Environment Variables deployment, atau .env di root compose:
COMPOSE_PROFILES=redroid
YUI_EMULATOR_REMOTE=redroid:5555

# CLI alternatif:
docker compose --profile redroid up -d
```

Compose:

```yaml
  api:
    environment:
      YUI_EMULATOR_REMOTE: redroid:5555

  redroid:
    image: redroid/redroid:15.0.0-250627
    # (D160: 16.0.0-250627 broken — surfaceflinger crash-loop
    #  "Could not find 'aidl/SurfaceFlingerAIDL'"; satu-satunya build 16.
    #  15.0.0-250627 terbukti boot di host produksi.)
    profiles:
      - redroid
    privileged: true
    # D158: WAJIB — docker default cgroupns private tidak meneruskan
    # controller memory → init Android 15/16 gagal aktivasi "+memory" →
    # zygote crash-loop. cgroup host + caps = aman.
    cgroup: host
    cpus: 2
    mem_limit: 4g
    volumes:
      - redroid-data:/data
    command:
      - androidboot.redroid_width=720
      - androidboot.redroid_height=1600   # 20:9 — rasio ponsel modern
      # (1280 dulu terasa cebol; 1600 = 20:9 seperti AVD 1080x2400; dpi default 320 = 360x800dp)
```

Card Android di Settings > MCP & Tools mendeteksi mode remote: Set Up hanya
memasang platform-tools (adb, ±12 MB, root-free) — tanpa JDK, SDK, AVD,
atau KVM. Device `redroid:5555` otomatis muncul di daftar device emulator
(auto adb connect per poll) dan dipakai seperti emulator lokal.

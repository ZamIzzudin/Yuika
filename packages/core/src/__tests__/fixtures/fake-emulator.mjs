#!/usr/bin/env node
// Fixture e2e/unit D144: fake binary "emulator". Dipanggil lewat cmdOf
// (spawn via process.execPath karena .mjs). Menjawab:
//   -list-avds → daftar AVD fake (buat status.ready = true di e2e)
// Argumen lain (boot dll.) tidak dipakai manager di jalur e2e (YUI_EMULATOR_ADB
// fake-adb.mjs yang menangani adb devices/emu kill).
const args = process.argv.slice(2);
if (args.includes("-list-avds")) {
  process.stdout.write("fake-pixel\n");
  process.exit(0);
}
// default: diam sukses
process.exit(0);

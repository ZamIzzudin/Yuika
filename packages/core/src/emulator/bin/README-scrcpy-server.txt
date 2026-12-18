Apache License 2.0 — scrcpy-server.jar
=====================================

Vendored from the scrcpy project (https://github.com/Genymobile/scrcpy),
server build v3.3.4 (matching the protocol constants we parse in
`packages/core/src/emulator/scrcpy.ts`: 76-byte device-meta header,
12-byte packet meta with CONFIG/KEY_FRAME flags, control message
layout for INJECT_TOUCH_EVENT / INJECT_KEYCODE / RESET_VIDEO).

v3.3.4 (bukan v3.3): Android 16 menambah method binder baru
`IDisplayWindowListener.onDisplayAnimationsDisabledChanged` — stub
v3.3 tidak mengimplementasikannya → ART SIGABRT (JNI FatalError)
saat DisplaySizeMonitor menerima callback. Fix upstream masuk di
3.3.4; terverifikasi lokal terhadap AVD API 36.1 (Android 16):
meta h264 1080x2400, keyevent APP_SWITCH + touch menghasilkan frame,
control socket tetap writable.

The jar is executed ON the Android device via
`adb push /data/local/tmp/scrcpy-server.jar` + `app_process`, the same
way the scrcpy desktop client does. Upstream license text:
https://github.com/Genymobile/scrcpy/blob/master/LICENSE

Protocol reference adopted from tapflow (MIT,
https://github.com/jo-duhan/tapflow) whose android-agent we studied
while porting the subset used here.

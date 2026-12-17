Apache License 2.0 — scrcpy-server.jar
=====================================

Vendored from the scrcpy project (https://github.com/Genymobile/scrcpy),
server build v3.3 (matching the protocol constants we parse in
`packages/core/src/emulator/scrcpy.ts`: 76-byte device-meta header,
12-byte packet meta with CONFIG/KEY_FRAME flags, control message
layout for INJECT_TOUCH_EVENT / INJECT_KEYCODE / RESET_VIDEO).

The jar is executed ON the Android device via
`adb push /data/local/tmp/scrcpy-server.jar` + `app_process`, the same
way the scrcpy desktop client does. Upstream license text:
https://github.com/Genymobile/scrcpy/blob/master/LICENSE

Protocol reference adopted from tapflow (MIT,
https://github.com/jo-duhan/tapflow) whose android-agent we studied
while porting the subset used here.

---
name: flutter-build
description: "Build Flutter apps with Yuika: dev loop builds the APK locally, installs it on the Android emulator for QA, and attaches the output as a downloadable artifact card. Release builds go through CI (Codemagic), never ad-hoc on a server."
version: 0.1.0
author: Yuika Team
license: MIT
platforms: [linux, macos, windows]
metadata:
  yui:
    tags: [flutter, mobile, build, android, artifact]
    category: software-development
    personas: [yui-coder]
---

# Flutter build loop (Yuika)

## Where each build happens

| Build | Machine | Why |
| --- | --- | --- |
| Debug/profile APK for the dev loop | The user's local machine (this workspace) | Fast, and the emulator QA loop lives here |
| Release (signed) APK/AAB | CI (Codemagic) | Signing keys never sit on a chat server; builds are reproducible and cached |
| `flutter build web` | Local or CI | Static output, host anywhere |

Never build release artifacts on a shared/web host.

## Dev loop (default)

1. Build a debug APK from the project workspace:
   `flutter build apk --debug` (add `--flavor`/`--dart-define` only when the project uses them).
2. The output lands in `build/app/outputs/flutter-apk/app-debug.apk`.
3. Attach it as an artifact so the user gets a download card:
   call `attach_artifact` with `path: build/app/outputs/flutter-apk/app-debug.apk`.
4. For QA, install it on the emulator (see the android-emulator skill context):
   `emulator_install` with the same path, then hand the device to QA or drive it yourself.

## Prerequisites (first run only)

- `flutter doctor --android-licenses` must pass once; if a build fails with a
  license error, tell the user to run it and stop (do not try to auto-accept).
- `flutter doctor` should show the Android toolchain; report missing pieces
  instead of guessing.

## Release build

Do not sign locally unless the user explicitly asks. Default path:

1. Trigger the CI build (Codemagic skill / MCP server if configured).
2. Watch the build status, then post the artifact link in chat when done.

If the user insists on a local release build: use their existing keystore,
never generate a keystore for them, and attach the APK/AAB with `attach_artifact`.

## Web build

`flutter build web --release`, then attach `build/web` as a zip artifact or
hand the folder to deployment. Mention the output is static hosting only.

## Rules

- Build inside the project workspace only.
- Attach every build output you want the user to have; do not paste binary paths as text.
- If a build takes more than a few minutes, say so before starting and use the
  terminal tool with the user's approval.

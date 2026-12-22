---
name: flutter-build
description: "Build Flutter apps with Yuika: dev loop builds the APK locally, installs it on the Android emulator for QA, and attaches the output as a downloadable artifact card. Release builds go through GitHub Actions CI by default (Codemagic only when the user already wired it), never ad-hoc on a server."
version: 0.1.0
author: Yuika Team
license: MIT
platforms: [linux, macos, windows]
metadata:
  yui:
    tags: [flutter, mobile, build, android, artifact, dart, apk, appbundle, release]
    when_to_use: "building, testing, and releasing a Flutter app"
    category: software-development
    personas: [yui-coder]
---

# Flutter build loop (Yuika)

## Where each build happens

| Build | Machine | Why |
| --- | --- | --- |
| Debug/profile APK for the dev loop | The user's local machine (this workspace) | Fast, and the emulator QA loop lives here |
| Release (signed) APK/AAB | GitHub Actions CI (default; Codemagic if already wired) | Signing keys never sit on a chat server; builds are reproducible and cached |
| `flutter build web` | Local or CI | Static output, host anywhere |

Never build release artifacts on a shared/web host.

## Dev loop (default)

How to run the flutter CLI: use the `terminal` tool (the project terminal
session the user sees). On self-hosted deployments the managed toolchain
(flutter, java, adb under `~/.yuika/*`) is already on PATH there — `flutter`
just works. Do NOT use `run_command` for flutter (it has no `flutter`
command and its sandbox blocks network, which pub/gradle need on first
build).

1. Build a debug APK from the project workspace:
   `flutter build apk --debug` (add `--flavor`/`--dart-define` only when the project uses them).
2. The output lands in `build/app/outputs/flutter-apk/app-debug.apk`.
3. Attach it as an artifact so the user gets a download card:
   call `attach_artifact` with `path: build/app/outputs/flutter-apk/app-debug.apk`.
4. For QA, install it on the emulator (see the android-emulator skill context):
   `emulator_install` with the same path, then hand the device to QA or drive it yourself.
5. First build downloads gradle and artifacts (several minutes on a server) —
   use a generous `timeoutMs` and report progress instead of retrying.

## Prerequisites (first run only)

- `flutter doctor --android-licenses` must pass once; if a build fails with a
  license error, tell the user to run it and stop (do not try to auto-accept).
- `flutter doctor` should show the Android toolchain; report missing pieces
  instead of guessing.

## Release build

Do not sign locally unless the user explicitly asks. Default path is
GitHub Actions (every Studio user has GitHub; see the github-actions-build
skill for the full loop):

1. Push the workspace repo (user approval) and watch the workflow run.
2. Download the artifact back into the workspace and attach it with
   `attach_artifact` so the user gets a download card.

Codemagic is the alternative only when the user already has its MCP server
configured. In that case trigger it via the codemagic skill and post the
artifact link in chat when done.

If the user insists on a local release build: use their existing keystore,
never generate a keystore for them, and attach the APK/AAB with `attach_artifact`.

## Live dev loop (flutter run) — the localhost-preview equivalent

The Yuika Android emulator window mirrors the WHOLE device screen (not a
specific app), so a live `flutter run` shows up there just like a web app
on localhost shows up in the browser view:

1. Boot the emulator (emulator_boot or the user opens the window).
2. Run `flutter devices` to confirm the device id (e.g. emulator-5554).
3. Start the live session in the Yuika terminal: `flutter run -d
emulator-5554`. It is a long-running interactive process — run it in the
terminal tab, never as a one-shot command.
4. The app installs in debug mode and launches; the floating window shows
it live.
5. Hot reload: press `r` in the terminal (hot restart `R`). First run is
slow (gradle); after that, reloads take seconds.
6. Stop with `q` in the terminal when the loop is done.

Tell the user they can watch the floating window while you develop, and
that they can also take over input on the device themselves.

## Server-side (self-hosted + redroid, D154)

On a self-hosted deployment the Android device is the redroid container
(`YUI_EMULATOR_REMOTE`, e.g. redroid:5555) and the whole build chain runs
in the api container. Check Settings → MCP & Tools → Add-ons → Flutter SDK:

- Card shows the SDK version → chain is ready; nothing to install.
- Card shows "Set up" → tell the user to click it (it downloads ~2 GB,
  root-free, into ~/.yuika; needs their confirmation, not yours).

Build + install + QA loop on the server (all through adb, the device is
already connected):

1. `flutter build apk --debug` in the project workspace (first run downloads
   gradle deps; warn the user it takes minutes).
2. Install on the device: emulator_install with
   `build/app/outputs/flutter-apk/app-debug.apk` (it targets the connected
   redroid device automatically), or plain `adb -s <serial> install -r <apk>`.
3. Launch and QA: screenshot + uiautomator dump through the emulator tools,
   same as a local AVD.

A literal interactive `flutter run` (hot reload) is for the user's desktop
(local emulator); on the server use the build-install-QA loop above — it
produces the same outcome for agent-driven work without an attached session.
Release builds still go through GitHub Actions (never on the server).
## Web build

`flutter build web --release`, then attach `build/web` as a zip artifact or
hand the folder to deployment. Mention the output is static hosting only.

## Rules

- Build inside the project workspace only.
- Attach every build output you want the user to have; do not paste binary paths as text.
- If a build takes more than a few minutes, say so before starting and use the
  terminal tool with the user's approval.

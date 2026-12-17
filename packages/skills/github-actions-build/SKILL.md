---
name: github-actions-build
description: "Build Flutter projects on GitHub Actions: push the workspace repo, watch the workflow run, download the build artifact back into the workspace, and attach it as an artifact card. Alternative to Codemagic when the repo already lives on GitHub."
version: 0.1.0
author: Yuika Team
license: MIT
platforms: [linux, macos, windows]
metadata:
  yui:
    tags: [github, actions, ci, flutter, build, artifact]
    category: software-development
    personas: [yui-coder]
---

# GitHub Actions build loop (Yuika)

Use this when the project repo lives on (or can be pushed to) GitHub and the
user wants release builds done by CI instead of a local machine.

## Prerequisites

- The workspace must be a git repo with a GitHub remote. If it is not yet,
  offer to `git init` + push, but always with the user's approval.
- `gh` CLI installed and authenticated (`gh auth status`). If missing, tell
  the user to install it (`winget install GitHub.cli` on Windows, brew on
  macOS) and run `gh auth login`; do not attempt token-free workarounds.
- Never commit secrets to the repo. Signing keys belong in GitHub secrets.

## Workflow file (once per repo)

`.github/workflows/build.yml`:

```yaml
name: build
on: [push, workflow_dispatch]
jobs:
  apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
        with:
          channel: stable
      - run: flutter pub get
      - run: flutter build apk --release
      - uses: actions/upload-artifact@v4
        with:
          name: app-release-apk
          path: build/app/outputs/flutter-apk/app-release.apk
```

Adapt version/branch to the project; do not invent signing steps unless the
user provides them.

## The loop

1. Commit and push from the workspace (terminal tool, user approval required
   for network operations).
2. Watch the run: `gh run watch` or poll `gh run list --limit 1`.
3. When it succeeds, download the artifact into the workspace:
   `gh run download <run-id> -n app-release-apk -D build/ci/`.
4. Attach it: call `attach_artifact` with `path: build/ci/app-release.apk`
   (adjust to the actual downloaded path).
5. Tell the user the artifact card is ready to download.

## Notes

- Actions artifacts expire after 90 days; for permanence ask the user to cut
  a release tag and attach the APK to a GitHub Release instead.
- If the repo is private, minutes are limited; keep builds on tags/branches
   that matter.
- If the user already has Codemagic wired (see the codemagic skill), prefer
  whichever they already pay for or trust.

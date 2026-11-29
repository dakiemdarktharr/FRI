# Design verification · 29 November 2026

Host: Windows. Source baseline: `d5f28972c95d2375e245f72623a781f63420a10c`. Scope: [Apple-guided redesign](apple-design-redesign.md). Screenshots and test fixtures contain synthetic plans.

| Check | Observed result |
| --- | --- |
| `npm test --prefix preview` | 46/46 passed after fixes. Includes keyboard, time wheel, import queue, calendar interactions, updates and appearance. |
| Light/dark appearance | Nine views/dialogs per theme checked with Axe color-contrast. Vietnamese font coverage, completion boundary, 375/768/1440px layout, 44px mobile completion target and full-width month view passed. |
| `website/verify-v2.cjs` | 9/9 Chromium interaction checks passed; no runtime errors or Axe violations. Intro, one demo crossing the fold, download chooser, scramble timing, source/complete demonstration, Pricing/tilt/back and footer motion covered. Ocean source frames were not re-exported. |
| `website/verify-responsive.cjs` | Chromium and WebKit at 320/375/390/768/1024/1440px passed. Includes Pricing, eight product stories and the mobile footer download remaining uncovered. Chromium WCAG A/AA checks passed. |
| `website/verify-positioning.cjs` | Both engines passed four viewport widths, unclipped feature diagrams, route actions, reduced motion and 90 sampled frames of the three-card collection animation. Platform labels now reflect the Android alpha and non-notarized Mac preview. |
| `website/verify-product.cjs` | Fresh start, sample review, persistence, actual local image OCR, missing-field card, staged commit, overlap review and failed-source recovery passed at three widths; no outbound uploads observed. |
| Electron widget tests | 2/2 passed: creation, responsive disclosure without font enlargement, movement/DPI round-trip, completion, encrypted restart/persistence and deletion. Ran with hidden test windows and an isolated synthetic profile. |
| Electron keyboard test | Passed draft protection and keyboard create/move/resize/remove widget. |
| Android `typecheck` and `lint` | Passed. |
| Android release build | `:app:assembleRelease -PreactNativeArchitectures=x86_64` succeeded. Local debug-signed emulator artifact, not a store release or an ARM64 phone build. |
| Windows review package | `npm run pack -- --config.directories.output=../dist/apple-design-review` succeeded. Local unsigned unpacked app; existing published installer versions are unchanged. |
| Packaged Windows executable | Keyboard and widget suites repeated against `FRI_TEST_EXE=dist/apple-design-review/win-unpacked/FRI.exe`: 3/3 passed in hidden isolated test windows. |
| Apple handoff integrity | 89 reference checksums, asset catalogs, 22 acceptance-case definitions and time/date fixtures passed the portable checker. This is not an Xcode runtime test. |

The first contrast run exposed the completed control edge; the completed state now retains a contrasting boundary. The visual mobile pass exposed a collapsed footer reveal container; its height override was removed and an occlusion assertion added. Layout assertions use a settled scroll position and one DOM snapshot so deferred rendering of off-screen day groups is not mistaken for a missing appointment.

## Limits

- Android Emulator startup was rejected by automatic approval review with `blocked by policy`. Android compilation is verified; a visual/TalkBack/large-system-text run on Android is still needed.
- Windows-hosted WebKit cannot decode the MP4/WebM fixture reliably; its video-playback assertion remains explicitly skipped. Chromium autoplay passed. Safari on macOS/iOS still needs playback verification.
- No new SwiftUI build, iOS Simulator run, real-device test, code signing or notarization was performed on this Windows host. Native Mac **0.8.2 build 8** remains the released baseline; the new visual port is described in the handoff.
- Tests validate the changed presentation and existing flows, not a guarantee of zero defects across all devices. Windows Explorer icon reflow and the GPU glass engine were not modified or retested against the user's real desktop in this task.

## Review locally

- Open `FRI-liquid-glass.html` for the synthetic app preview or `FRI-website.html` for the website.
- The unpacked Windows review executable is `dist/apple-design-review/win-unpacked/FRI.exe`. Keep its entire directory together. It is not an installer and does not replace a published release.
- Android emulator artifact: `mobile/android/app/build/outputs/apk/release/app-release.apk`; build details are in `mobile/README.md`.
- Machine-local logs are in ignored `test-results/apple-design/`. Portable visual references are in `docs/apple/reference-design/`.

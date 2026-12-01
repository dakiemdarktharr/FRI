# Fri 0.10.2 — your palette, without the glass

Design approved December 1, 2026. Windows and browser update; native macOS/iOS receive a rebuild contract and reference assets. Android development remains paused.

## Changes

- The main workspace starts with a fully opaque background from the selected palette. All 13 palettes support Light and Dark, with opaque cards and controls.
- Light workspace backgrounds are adjusted for readable secondary labels (5:1 design target); original reference swatches and accent colors stay intact.
- Existing calendars adopt the new default once. Plans, sources and account settings are preserved. **Settings → Comfort → Transparent workspace** remains available, and an explicit opt-in survives restart. **Restore look** returns to opaque.
- Opaque mode skips the refraction map, native glass panel, Acrylic and vibrancy. The sidebar retains its selected gradient without the old dark overlay.
- The website app demo and downloadable browser preview use the same opaque default.

## Verification

The design gallery contains 130 screenshots: 13 palettes × Light/Dark × feed/week/month/form/mobile. These are synthetic-data captures of the running shared Windows/browser UI; mobile screenshots are responsive web, not native iOS.

Targeted checks cover every palette's opaque fill, text contrast, old-preference migration, saved transparency choice, Restore look and Windows content surfaces. The browser test changes the backdrop between magenta and green and verifies that workspace background pixels stay identical. Chromium and WebKit both pass.

Release checks on December 1, 2026:

- Browser regression: 63/64 passed on the full run. The remaining WebKit screenshot comparison included live widget pixels; the check now samples empty workspace background. Both Chromium/WebKit opacity tests passed after that correction, including all 26 palette/mode combinations, migration, opt-in persistence and Restore look.
- Desktop regression: 97/98 passed on the full run. One hidden Electron screenshot returned `UnknownVizError` while other capture jobs were running. All 8 tests in that file passed when rerun, including the sandboxed assistant and review flow.
- Extracted Windows installer: 4/4 production-binary tests passed for appearance, keyboard/widget interactions, offline image import and persisted sound preferences. Its `app.asar` checksum matches the unpacked release payload.
- Upgrade from the extracted 0.10.1 binary to 0.10.2 passed with an isolated synthetic profile: plans and unrelated settings were preserved; the one-time opaque migration applied; explicit transparency opt-in survived a process restart.
- Package audit passed (1,938 packaged files, required offline resources present, no development credentials). The widget walkthrough was captured again with the new Windows binary.
- Website: 18/18 browser checks and 4/4 download-control/sound-demo checks passed across Chromium and WebKit, including mobile layouts and dialogs. Axe reported no WCAG A/AA violations in the tested view. The unchanged ocean-animation frame suite was not repeated.
- Apple handoff validation passed: 210 reference files and 37 native acceptance cases. Native macOS/iOS execution remains a separate gate; see [the rebuild contract](apple/16-OPAQUE-WORKSPACE-REVIEW.md).

Windows artifact: `FRI-0.10.2-win-x64.exe`, **139,241,228 bytes**. SHA-256:

```text
2b6d944f52cbb5cef55433a2fdc5a95bc187371dda9556b4ce077a6d8f83afab
```

Windows signing remains unchanged (unsigned). Package verification used extracted NSIS payloads without modifying a personal installation; an interactive installer-wizard test is not claimed.

## Reproduce

```sh
node brand/export-palettes.cjs
node preview/build.mjs
node preview/capture-palettes.cjs
npm test --prefix preview
npm test --prefix desktop
npm run dist --prefix desktop
node desktop/verify-package.cjs
node website/build.mjs
node apple/Tools/rebuild-handoff.cjs check
```

For native Electron tests that should not interrupt the desktop, set `FRI_TEST_HIDDEN=1`. Capture gallery: `test-results/palette-opaque-review/index.html`. Committed Apple visual references: `docs/apple/reference-0102/`.

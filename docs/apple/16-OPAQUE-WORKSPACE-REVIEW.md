# Opaque workspace — design review, December 1, 2026

Status: design approved by the user on December 1, 2026. Windows/browser reference version: 0.10.2. Native implementation is included in 0.10.4 build 12; core migration tests and iOS Simulator UI tests passed. See [current Apple verification](verification/mac-0.10.4-build12.md) for Mac UI test limitations and signing status. Public Mac download remains gated on Developer ID and notarization.

## Design contract

- Default main space: opaque `palette.light.bg` / `palette.dark.bg`, with alpha 1. Cards and controls retain their opaque `paper` surfaces. Keep the 13 approved named palettes and their original swatches.
- Secondary text against the opaque background has a minimum 4.5:1 contrast. The generated light background moves toward white where necessary (target 5:1) without changing the palette's accent or swatches.
- Sidebar gradient remains available and must not acquire the legacy dark overlay when workspace glass is off.
- Transparent workspace is opt-in. Restore look returns to opaque. Do not rasterize/refraction-filter the content, create a native glass panel, or enable Acrylic/vibrancy while opacity is selected.
- Existing Windows/browser state receives `settings.workspaceAppearance = 1` and `settings.glass = false` once. Explicit choices made after this migration survive restart. Calendar data is untouched. Native Apple code should use an equivalent versioned appearance migration, preserving account, calendar, Keychain and App Group identifiers.
- Draw the opaque surface from the first frame; do not briefly reveal the desktop while preferences load.

## Apple implementation

Use the canonical values in `brand/palettes.json`, mirrored in `apple/Packages/FRICore/Sources/FRIDesign/Resources/fri-palettes.json`. The calendar/feed/overview container needs a solid fill covering its full bounds, including the safe-area background where appropriate. Avoid `.ultraThinMaterial`, `NSVisualEffectView`, window vibrancy or `.opacity(...)` on the default content plane. Keep existing navigation, calendar logic, accessibility and widgets.

Use `preview/app.js`, `preview/brand.css`, `desktop/main.cjs` and `desktop/glass.cjs` for behavioral reference, not as evidence that native macOS/iOS has been rebuilt. Verify native first-launch, migrated preferences, Light/Dark, all palette selections, explicit transparency opt-in and Restore look on Mac/iOS before release.

## Review artifacts and verification

Generate the review with `node preview/build.mjs` and `node preview/capture-palettes.cjs`. Local gallery: `test-results/palette-opaque-review/index.html`. It contains 130 synthetic-data captures: 13 palettes × Light/Dark × feed/week/month/form/mobile. Mobile images are responsive browser captures, not native iOS screenshots.

Checks: `node --test brand/palettes.test.cjs preview/opaque-workspace.test.cjs preview/appearance.test.cjs`; prepare the desktop UI, then `FRI_TEST_HIDDEN=1 node --test desktop/brand.test.cjs`. The opacity test changes desktop pixels from magenta to green and requires the interior workspace background sample to remain identical. It also covers migration, saved opt-in and restore defaults in Chromium and WebKit.

The handoff manifest tracks the approved reference. Build and verify native Apple binaries separately. Do not claim the existing native macOS 0.9.1 binary already contains this appearance change.

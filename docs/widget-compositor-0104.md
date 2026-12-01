# Fri 0.10.4 — clean desktop widget movement

Dragging a Windows widget no longer leaves black trails on the wallpaper. Rounded corners now use antialiased alpha over the actual desktop; widget content remains fully opaque in the selected palette.

The fix removes repeated native region clipping, enables layered composition after attaching to Explorer, and avoids changing resizability during position-only movement. Existing custom resize, fractional-DPI geometry, icon reflow and saved placement remain in place. Fri does not refresh or replace the wallpaper as a workaround.

## Wallpaper verification

An isolated test profile created a real Explorer-attached widget on the user's cleared desktop. Nine snapshots covered creation, a pointer drag, six move/resize positions (240 × 170 through 620 × 560 DIP) and removal. Compared with a clean desktop baseline, every snapshot had **zero changed wallpaper pixels outside the widget and zero new black pixels** in the measured region. Transparent corner pixels matched the wallpaper exactly within the test tolerance. Native desktop verification used Windows at 100% scale.

The visible test is reproducible with `desktop/scripts/verify-widget-compositor.cjs`; local full-desktop screenshots are intentionally excluded from the repository. The test rejects a black baseline, checks all four transparent corners and checks antialiased edge pixels rather than trusting a renderer screenshot alone.

## Border and interaction verification

- All 13 palettes in Light and Dark passed renderer alpha checks: transparent corners, opaque content, antialiased edges and no black fringe.
- Thirteen focused tests passed for keyboard creation/movement/resizing/removal, task completion, encrypted persistence/restart, deletion during pending saves, icon reflow, and bounds conversion at 100–200% scale. Fractional scale checks cover geometry; they do not substitute for physical multi-monitor screenshots.
- Seven tests passed against the extracted NSIS installer: appearance, keyboard actions, sound persistence, offline image import, widget alpha, geometry, completion/resize/restart/removal. Packaged widget/compositor source files match the source that passed the real desktop test.
- The widget walkthrough was recorded again with the 0.10.4 executable. Eighteen website checks passed in Chromium/WebKit, including mobile dialogs and overflow, demo progression and download controls. Axe reported no A/AA violations in the tested view. The unchanged ocean-frame suite was not repeated.
- Apple handoff validation passed for 222 reference files and 39 acceptance cases; native execution is still separate. [Machine-readable verification](verification/widget-compositor-0104.json) records the measured desktop results.

## Distribution

Windows installer: `FRI-0.10.4-win-x64.exe`, 139,241,903 bytes. SHA-256:

```text
e41ec85955f24ae35c0657a1db17865447fb8ebed436ee03fb3f50432a2e3257
```

The extracted installer's ASAR matches the unpacked build (`3dbba270c1660d33528baae44cba5a194b8aef67f945147ea5c6fad032bbb85f`). Package audit found required resources and no development credentials. Signing remains unchanged (unsigned). Tests use isolated profiles; no calendar migration is introduced.

The [Apple rebuild contract](apple/18-WIDGET-COMPOSITION-REBUILD.md) adds equivalent native compositor acceptance checks. No new macOS/iOS binary is claimed; Android remains paused.

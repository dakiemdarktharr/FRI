# Widget composition — Windows 0.10.4 reference

The Windows fix changes the native window compositor, not the palette or widget layout. Preserve all 13 palettes, opaque card fills, existing radii, adaptive content, keyboard movement, resizing, completion and removal.

## Windows implementation

`desktop/widgets.cjs` creates transparent, frameless, shadowless widget windows. `desktop/windows-desktop.cjs` attaches them to Explorer and enables `WS_EX_LAYERED` with global alpha 255 after reparenting. Chromium supplies per-pixel corner alpha. Native `SetWindowRgn` clipping has been removed. Position-only updates use `SWP_NOSIZE` and do not toggle resizability; custom resize updates keep the existing fractional-DPI bounds conversion.

The previous opaque/clipped child window could leave black wallpaper trails; changing only the BrowserWindow background fixed the trail but left black corner squares. Layered child composition is required too. Do not add wallpaper refresh, background replacement, Explorer restart or screen-wide repaint to normal widget operations.

Native API rationale: [layered windows](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features) and [SetLayeredWindowAttributes](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setlayeredwindowattributes). Electron's [transparent window limitations](https://www.electronjs.org/docs/latest/tutorial/custom-window-styles) mean a renderer screenshot alone is insufficient verification.

## Native Apple behavior to reproduce

Do not port Win32 calls. For a standalone macOS widget/panel, use the native compositor with transparent pixels outside the rounded container and opaque palette content inside. Let the system composite edges over the desktop. Do not capture or paint a copy of the wallpaper. WidgetKit on macOS/iOS remains system-managed: use its container, margins and clipping behavior rather than reproducing a Windows desktop child window.

Verify on an actual Mac desktop and in the iOS WidgetKit host:

1. Inspect all four corners over a contrasting wallpaper in Light and Dark. Edges must be antialiased, without black fringes or opaque corner squares.
2. Move, resize, hide, restore and remove standalone macOS widgets. Previously covered wallpaper must match its original appearance. No ghosts or accumulated trails.
3. Check normal and Retina displays and movement between displays when hardware is available. Resize should reveal more content, retaining font sizes.
4. Retest completion, persisted placement, keyboard actions and removal without deleting calendar entries. WidgetKit size changes follow the supported system families.

Windows evidence: opt-in real-desktop trajectory (creation, pointer drag, six move/resize positions and removal), plus alpha coverage across 26 palette/mode combinations. Windows native screenshots were checked at 100% display scale; fractional scale geometry has automated coverage. Native macOS/iOS execution remains a separate gate, recorded in `apple/Handoff/acceptance.json`.

## Reproduce the Windows check

From the repository root, with a clear, non-black desktop of at least 1500 × 1100 DIP:

```powershell
$env:FRI_TEST_NATIVE_DESKTOP='1'
$env:FRI_PROBE_LABEL='release-check'
node desktop/scripts/verify-widget-compositor.cjs
```

Optionally set `FRI_TEST_EXE` to the extracted installer executable. This is an explicit visible test, excluded from routine hidden tests. It creates an isolated profile, captures local evidence under ignored `test-results/widget-compositor/`, compares wallpaper and transparent corner pixels, and closes the test app. Never upload screenshots containing a user's personal desktop without their authorization.

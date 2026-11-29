# Aqua palettes and Spotify connection

Reference date: 2026-11-29. Windows 0.9.1 / Android 0.5.0. All 13 palettes approved by the user.

## User decisions

- The first supplied swatch is the default: Aqua (`#E3FDFD`, `#CBF1F5`, `#A6E3E9`, `#71C9CE`).
- All 13 supplied palettes are available by one-word names. Cards and controls stay opaque; the main workspace retains native glass.
- Enter a personal Spotify Developer Client ID when adding Spotify. Never ask for a Client Secret. This supersedes waiting for a project-wide Client ID.
- Compact dialogs, five File menu choices, custom file picker, no decorative arrows. Keep all keyboard commands and less-used actions reachable.
- Advanced optional AI permission stays inside Source settings, with its actual data-sharing behavior visible. No automatic expansion of consent.

## Canonical files

- `brand/palettes.cjs`: exact swatches, derived semantic light/dark roles, contrast helpers.
- `brand/palettes.json`: generated portable token catalog. `node brand/export-palettes.cjs` also exports the identical Android asset.
- `preview/polish.css`: compact sheets, palette picker, ring, music widget.
- `integrations/spotify.cjs`: PKCE and playback contract; desktop and browser share this module.
- `desktop/spotify.cjs`: loopback callback; OS-encrypted session outside calendar backups.
- `mobile/.../SpotifyConnection.kt`: Android loopback callback and Keystore session under noBackupFilesDir.
- `mobile/src/app/spotify.tsx`: Client ID, connect/disconnect, album cover, transport and devices.

## Spotify setup

Register these Redirect URIs in the user's Spotify app dashboard:

- Windows and Android: `http://127.0.0.1/spotify/callback` (no port; Spotify permits a dynamic loopback port).
- Production web: `https://getfri.vercel.app/app/` (exact trailing slash).

Only playback read/current/modify scopes are requested. The app does not request email, calendar, listening history or library scopes. Controls act on an existing Spotify Connect device; Fri does not become an audio-streaming player. Open Spotify on a computer, phone or browser first. Development-mode app access and Spotify Premium requirements still apply. The setup screen explains these requirements.

Web tokens are tab-session scoped. Native tokens are encrypted by the OS. Changing Client ID clears the previous session; disconnect removes tokens while retaining the public Client ID for convenience. No token belongs in Git, screenshots, analytics, backup exports, Vercel configuration or logs.

## Design decisions and sources

Applied the installed apple-design skill: `layout.md › Visual hierarchy` (grouping/progressive disclosure), `typography.md › Ensuring legibility`, `accessibility.md › Vision` (contrast and scaling), `menus.md › Organization`, `sheets.md › Anatomy`, `motion.md › Best practices` (optional motion), and `widgets.md › Anatomy` (adapt content to size). Cross-platform conventions remain native to Windows and Android.

ShaderGradient remains pinned at 2.4.20 in the lockfile. Checked upstream README, package manifest (2.4.24) and types on 2026-11-29; this change does not upgrade dependencies. Speed changes from 0.08 to 0.24. Palette colors drive the actual shader. Reduced motion uses a static frame and demand rendering; hidden documents release the renderer.

Primary sources consulted:

- https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
- https://developer.spotify.com/documentation/web-api/concepts/redirect_uri
- https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide
- https://developer.spotify.com/documentation/design
- https://developer.android.com/privacy-and-security/keystore
- https://github.com/ruucm/shadergradient

Album art stays intact with a small corner radius, never cropped into a disc or overlaid by controls. Metadata remains attributed and linked to Spotify.

## User review

2026-11-29: all 13 palettes approved after reviewing 104 actual UI captures (light/dark; feed/month/form/mobile web). Gallery: `test-results/palette-review/index.html`; reproducible with `node preview/capture-palettes.cjs`. Native Android screenshots are a separate verification gate.


## Verification and reproduction

- Palette review: 104 screenshots; 13 palettes × 2 modes × feed/month/form/mobile-web. The user approved them. `node preview/capture-palettes.cjs` recreates the local gallery.
- Browser app: 56 tests passed, covering calendar data, import review, keyboard navigation, compact menus, palette persistence, opaque surfaces and mocked Spotify sign-in/device control. Run `npm test --prefix preview` after `node preview/build.mjs`.
- Shared Spotify: six deterministic tests cover PKCE/state/expiry, replay including concurrent callbacks, refresh rotation, device transfer, rate limits, disconnect and safe artwork. Run `node --test integrations/spotify.test.cjs`.
- Desktop suite: 90 tests passed. The additional concurrent OAuth replay regression passed separately after the final token change.
- Packaged Windows: five native checks passed using the actual 0.9.1 executable in an isolated hidden profile: appearance, keyboard, widget create/move/resize/done/delete, encrypted persistence, and Spotify Client ID plus OS safeStorage/real loopback callback. Spotify's token endpoint was mocked; no real user's Spotify account was used.
- Website: Chromium and WebKit check the intro, routes, pricing, demo and footer. Six viewport widths (320–1440), eight product sections, zero Axe violations in the checked states, and Chromium autoplay passed. 276 consecutive halftone frames were captured at 30 fps. Windows WebKit cannot decode the available MP4/WebM in this environment; real Safari playback remains a separate gate.
- Demo recording: `node website/capture-widget-demo.cjs` uses real hidden native window frames with a synthetic calendar and virtual backdrop, not the user's private desktop. The new 28.5-second video shows creation, dragging, responsive resizing, task completion and removal. Sampled frames were visually reviewed.
- Android: `npm run typecheck --prefix mobile`, `npm run lint --prefix mobile`, ARM64 `:app:assembleRelease`, and `:fri-android:testDebugUnitTest` passed (9 Kotlin tests). Version 0.5.0 / code 7; APK signature verified. No Android device connected during this pass, so new native screens, live Spotify account authorization, launcher interaction and upgrade-over-old are not newly verified. Earlier emulator receipts do not establish those results for this version.
- Apple handoff: 108 canonical checksums, native asset catalogs, 27 pending native acceptance cases and date/time fixtures pass the portable checker. Native Mac stays at 0.8.2 build 8; this handoff does not claim an Xcode build.

Windows commands:

```powershell
node brand/export-palettes.cjs
node preview/build.mjs
$env:FRI_TEST_HIDDEN='1'
npm test --prefix desktop
npm run dist --prefix desktop
node desktop/verify-package.cjs
$env:FRI_TEST_EXE='D:/FRI/dist/win-unpacked/FRI.exe'
node --test --test-concurrency=1 desktop/keyboard.test.cjs desktop/widget.test.cjs desktop/brand.test.cjs desktop/spotify-native.test.cjs
node website/capture-widget-demo.cjs
node website/build.mjs
node website/verify-v2.cjs
node website/verify-responsive.cjs
node website/verify-product.cjs
node website/verify-positioning.cjs
node apple/Tools/rebuild-handoff.cjs check
```

Install `preview`, `desktop`, `tests`, `website` and `mobile` dependencies first (`npm ci --prefix <directory>`). Use the existing mobile build runbook for JDK 21/Android SDK setup. Metro explicitly watches the canonical brand directory and resolves native assets against mobile/node_modules.

## Packaging boundaries

Windows installer retains app ID `com.fri.calendar`, replaces the installed binary through NSIS/updater and preserves local user data. It is unsigned; this pass verifies packaging and updater behavior, not Authenticode trust or a manual install over the user's running copy. Android keeps `com.fri.calendar.android` and the existing local alpha signing certificate, not Play Store signing. Mac downloads remain unchanged.

No project-wide Spotify secret, paid provider service or analytics was added. Users supply their own public Client ID. Real Spotify controls depend on their developer-app access, Premium eligibility and an active device. Playback promises are bounded by those provider requirements.


## 0.9.1 interaction follow-up

CI found two issues after the first upload: the Docker build omitted the new shared integration module, and WebKit could lose a task click when Spotify refreshed the whole page on window focus. Docker now includes the module. Spotify refreshes only its own card, defers replacement until pointer release and restores the focused playback control. A regression test checks that calendar nodes remain attached and unfinished pointer actions remain intact. Targeted WebKit checks passed (11), including the original day-completion case. The 0.9.1 installer replaces 0.9.0 as the latest Windows release; Android remains 0.5.0.

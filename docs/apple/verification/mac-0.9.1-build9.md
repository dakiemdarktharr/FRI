# FRI 0.9.1 build 9 for macOS

Verified on November 30, 2026 with Xcode 27.2 (27B52), XcodeGen 2.48.0 and macOS 26.6.2 on Apple silicon. The native source is [77e2406](https://github.com/dakiemdarktharr/FRI/commit/77e2406dc2769e5d37d8dedf8bd7a53535858118), based on [89cb908](https://github.com/dakiemdarktharr/FRI/commit/89cb908e8e847f6215c80e674e59eb79de40026d) and the [Aqua and Spotify rebuild contract](../13-AQUA-SPOTIFY-REBUILD.md).

| Property | Value |
| --- | --- |
| [Development DMG](../../../artifacts/macos/development/FRI-0.9.1-build9-mac-universal-development.dmg) | 6,788,204 bytes |
| SHA-256 | `1e1049883b97e1089abd0dcb96b6c16f0cce4d6a1604db0e9a1c8e2e8b4e07d5` |
| App bundle | `com.fri.calendar.native.mac`, standalone storage, version 0.9.1 (9), macOS 14 minimum |
| Executable | arm64 and x86_64 in the same app |
| Signing | Ad-hoc. Strict nested signature verification and DMG integrity checks passed. Gatekeeper rejected the app. Developer ID signing and Apple notarization remain pending. |

## Verification

- The mounted DMG contained the exact Release app and an Applications shortcut. Its standalone bundle ID, storage mode, two executable slices, canonical palette catalog, three Be Vietnam Pro fonts and sandbox entitlements were verified. The mounted app showed its first-run window on arm64 and on x86_64 under Rosetta. Physical Intel hardware was outside this run.
- The Swift packages passed 48 FRICore tests and 14 FRIDesign tests. The palette test covers the 13 IDs, Aqua fallback and native light/dark colors. Eight portable palette, Spotify and widget checks passed. The backup interoperability probe opened the encrypted native store and round-tripped the supported records.
- Native UI runs covered first-launch and relaunch, the time wheel and Escape, saved-source persistence, review of real public ICS over HTTPS, the meeting-assistant example, adaptive widget sizes, and desktop widget creation, dragging, resizing, Spotify routing and removal. The settings test verified all 13 options and persisted Berry and dark mode across relaunch.
- Eight distinct Mac UI tests passed across the initial run and targeted reruns. The deadline verification reached missing-field validation, exact 16:20 selection, save and relaunch. Its combined automated search and collection case remained unverified end to end because the macOS input-source overlay interrupted XCTest event synthesis.
- All 13 hosted tests passed. Build 8's `CalendarStore` wrote an isolated encrypted fixture that build 9 opened with the completed appointment, draft, dark appearance and saved/staged sources intact. Spotify checks used TCP loopback and a disposable macOS Keychain. Spotify token and playback responses were simulated and covered wrong state, cancellation, expiry, replay, refresh rotation, HTTP 401/429, device restrictions and transfer.
- Release builds of the Mac WidgetKit host and extension and the iOS Simulator compatibility target compiled. The standalone DMG uses AppKit desktop widgets.

## Coverage limits

The download here is a development DMG. The public download continues to serve the existing build 8 pending signing and notarization. Real Spotify account playback, a quarantined distribution install, signed WidgetKit runtime, manual VoiceOver and replacement of a personal calendar installation remain outside the verified coverage. The native UI and upgrade checks used isolated synthetic profiles.

Build instructions are in the [Mac runbook](../11-082-BUILD-RUNBOOK.md). Use `rebuild-on-mac.sh local-app` and `package-native-mac.sh --development` with the Release app path. The Xcode logs and test results are generated under `apple/artifacts/`.

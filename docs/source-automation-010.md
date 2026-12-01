# Source automation and navigation — Windows 0.10.0

Verified 2026-12-01 on Windows 11. User decision: automatically add valid future source plans; ask separately for missing details/fixed conflicts. Two-state sidebar retains all 13 approved palettes. New Android work is paused; the previous 0.5.0 alpha remains archived. Focus is Windows plus native macOS/iOS.

## Changes

- Source loading no longer waits on every image/analytics request. A recognized successful-but-stalled login handoff retries the original URL with bounded backoff. Read-only observed same-origin class/exam/assignment links are followed automatically. Native browser isolation, DNS/private-network checks, encrypted cookie storage, Disconnect and cancellation remain.
- Local OCR bundles English and Vietnamese models and reconstructs table/card geometry before parsing. It preserves explicit duration and does not borrow an end time from a neighboring row. Structured sources and the synthetic benchmark use no LLM/API key.
- Valid upcoming plans auto-apply; incomplete/conflicting records remain in Sources. Answers re-run local planning. Fixed events never shift automatically. Duplicate and past records are excluded. **Check sources** replaces the old initial **Add ready plans** gate.
- Untouched source forms close with X; empty File placeholders no longer trigger false dirty-draft protection. Genuine edits still offer Keep editing/Discard. Question submissions are guarded while processing.
- Expanded sidebar or compact accessible icon rail; grouped opaque menus with canonical Fri symbols; custom choice popovers with pointer/keyboard/disabled-item/focus handling. Download action and platform picker share a single split-control outline. The website demo labels match automatic import. Intro timing is independent of media/font readiness, with a poster fallback when the ocean video is slow or unavailable. Mobile demo time/title columns cannot overlap.

## Evidence

| Check | Result |
| --- | --- |
| `npm test --prefix desktop` | 97/97 pass; includes persistence, native IPC/keyboard, widget create/move/resize/delete/restart, source routing, local image import and geometry |
| `npm test --prefix preview` | 58/58 pass; Chromium/WebKit source dismissal, real dirty drafts, compact rail, custom choice navigation and existing calendar flows |
| `node tests/verify-schedule-images.cjs` | 30/30 exact; 120 events matched by title/date/start/duration across ten layout families and three themes |
| Packaged executable, `source-image.test.cjs` | Actual PNG → bundled OCR → four calendar appointments, no model calls |
| Packaged executable, `FRI_SOURCE_LIVE=1 source-live.test.cjs` | Real HTTPS login → delayed handoff → three linked pages → five fixed events + two deadlines + 210 minutes planned work; past event excluded; session restored after process restart; no duplicates |
| `node --test test-portal/portal.test.cjs` | Authenticated dashboard, delayed redirect, tampered cookie, wrong password and origin validation pass |
| Website `verify-v2.cjs` | 18 interaction checks plus two dedicated split-control layout checks pass in Chromium/WebKit; zero axe violations. Earlier 276 consecutive halftone frames inspected/tested at 30fps; final rerun skipped unchanged ocean frames |
| Website `verify-product.cjs` | Browser sample/relaunch, missing details, conflict correction, actual local image OCR, failure recovery, 375/768/1440 widths; no outbound uploads |
| Installer payload | NSIS extracted successfully, payload app.asar SHA-256 matches packaged app; payload executable passes native keyboard and widget create/move/resize/remove test |
| Apple handoff | Manifest/asset/fixture checks pass; 33 native acceptance cases defined, new source/navigation cases explicitly pending native verification |

The live fixture is [Fri Source Lab](https://fri-source-lab.vercel.app); its source is in `test-portal/`. Only synthetic records are used, with credentials excluded from Git. Live auth test is opt-in. Test profiles and screenshots outside the committed Apple references remain ignored.

## Artifact

`FRI-0.10.0-win-x64.exe`: 139,237,417 bytes (132.8 MiB).
SHA-256: `ad0c6919cc228bef461f44003144fb0eece5ec34c3a645edb017c7e8b8a8a1b7`.
The approximately 2.8 MiB increase from 0.9.1 includes bundled English OCR data. The installer is unsigned; no signing certificate was configured. The payload was launched in isolated profiles; the interactive NSIS wizard and replacement of the user's personal installation were not exercised this run.

## Boundaries and Apple continuation

A synthetic successful login does not establish current UEH server availability, MFA compatibility or arbitrary authenticated-site support. Original source outages still require recovery/export. The 30-image corpus has typed English titles and ISO dates; it is not a guarantee for handwriting, blurry photos, Vietnamese weekday-only grids or all document layouts. Required missing data stays explicit; existing source-size/page/time limits protect responsiveness.

macOS remains verified native **0.9.1 build 9** (ad-hoc development DMG); public Mac download remains build 8 as specified by its existing release receipt. This Windows change has not been compiled or tested by Xcode here. Use [the Apple rebuild entry point](../CODEX-APPLE-REBUILD.md) and [exact file-by-file source/navigation contract](apple/14-SOURCE-AUTOMATION-REBUILD.md). Physical iPhone, signed WidgetKit, Developer ID/notarization and TestFlight remain Mac/device gates. No new Android binary is part of 0.10.0.

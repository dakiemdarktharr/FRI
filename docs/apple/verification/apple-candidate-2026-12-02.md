# Apple candidate: Search, shared source bridge and release gates

Date: 2 December 2026 (Asia/Ho_Chi_Minh). Working baseline: `880660a01173df44c346d6562c68e22ed83d8915`, isolated branch `codex/momo-trust-20261202`. This is a source change on Windows, not a new native release receipt.

This document records that candidate. A later, separate development branch addresses the JSON-LD/EventKit limitations below; see [native source follow-up](native-source-followup-2026-12-02.md). It does not replace the candidate artifacts or certify native execution.

## Search and sidebar

The build-12 receipt records `testSidebarCompactRailRetainsPrimaryActions` failing because `fri.sidebar.search` was absent from the XCTest query. Its `.xcresult` is not present on this host. Only the older, empty receipt templates are present in the original checkout's `apple/artifacts` directory.

Source inspection found two concrete problems with that test and layout:

- The header placed the mark/wordmark, toggle and Search in the same horizontal row. In compact mode their fixed widths alone were 30 + 36 + 44 points, before padding, inside a 76-point rail. This cannot fit. The design handoff specifies Search on a separate row.
- The sidebar only exists above an 800-point content width. The test isolated its calendar store but neither controlled nor checked the restored macOS window frame. A legitimate narrow-window layout uses toolbar Search instead.

The candidate places Search on its own row and stacks the compact header controls. Search and toggle keep 44-point minimum targets. Explicit accessibility containment preserves the child controls and identifies the sidebar for geometry assertions.

The existing regression now resizes the real window to the wide layout, keeps all its previous action assertions, checks Search is hittable and fully inside the sidebar without overlapping the toggle, and opens the actual Search sheet in expanded, compact and expanded-again states. It saves screenshots at each state and includes the accessibility hierarchy on missing-control failure. No assertion was removed and no skip was introduced.

These changes address an invalid layout and an uncontrolled test precondition. **The exact cause of the historical missing-element failure and the native outcome of this patch still require the fresh XCTest run.** Do not convert that historical FAIL into PASS from source inspection.

## Shared source and backup implementation

The candidate loads `source-intent`, `import-plan`, `inbox`, `source-lifecycle` and `source-actions` in dependency order. Source refresh now passes the full calendar state through `FriSourceActions.mutate(..., {action: 'prepare'})`; it no longer calls `FriInbox.prepare` directly. ICS updates and cancellations stay pending for review. Source identity, revision, recurrence range, baseline, decision evidence, `sourceHistory` and `sourceLastResult` are preserved by Swift Codable. Manual edits retain the original baseline so a later feed update can flag them. A file's stable source scope hashes its local path rather than storing that path in the calendar.

Native source review now exposes before/after fields, evidence, exact target selection, an evidence-bound operation choice, explicit manual-overwrite/overlap confirmation, apply and receipt-based Undo. Mutations validate the latest state inside the existing store transaction. A stale preview or edited Undo target is rejected by the shared core. Source filtering no longer drops an update/cancellation simply because it refers to an earlier date.

Vision text now retains all recognized words. The prior geometric reconstruction could omit a negation, alternative time or quoted-message suffix. This source change does **not** establish native OCR quality or multi-column accuracy; both need actual Vision execution. Native EventKit and JSON-LD routes retain their older reader semantics and do not yet have the same fresh end-to-end lifecycle proof as the ICS bridge. JSON-LD's existing cancellation omission remains a native limitation and is not represented as lifecycle parity.

Backup export now uses schema 2, the shared `backup.cjs` canonical JSON function and CryptoKit SHA-256. Restore checks the checksum before proposing any write, accepts schema 1 with a visible legacy warning, and refuses fields that this native version would silently discard. It preserves source receipts and prevents stale cancelled feeds from resurrecting events after a supported backup round trip. Cross-platform checksum fixture tests include Vietnamese, a surrogate pair and exponential numbers; those Swift tests are authored, **not executed here**.

`SourceLifecycleTests.swift` adds eight native cases for import/re-import/update, cancellation/tombstones/Undo, stale/manual edits, scope isolation/source timestamp, intent safety, evidence-bound decisions, OCR field review and safe creation Undo. `BackupIntegrityTests.swift` adds three cases for the shared v2 fixture, tampering/legacy migration and refusing unsupported data. Their result is **NEEDS EVIDENCE**, not PASS.

## Fresh checks on this host

- Before changing the runner/handoff references, `node apple/Tools/rebuild-handoff.cjs check`: PASS, 223 reference files, asset catalogs, 39 acceptance cases and time/date fixtures. This is portable handoff integrity only.
- `bash -n apple/Tools/rebuild-on-mac.sh`: PASS using Git for Windows Bash.
- `git diff --check -- apple`: PASS for the source patch.
- `node apple/Tools/BundleCalendarReader.mjs`: PASS, regenerated the current ICS and extraction-schema resources from the locked dependencies.
- `node apple/Tools/verify-shared-source-bridge.cjs`: PASS, 11 groups. This runs the exact Apple JavaScript resources in a Node VM, checks native dependency declarations/source fields, and exercises intent safety, identity, stale/manual edits, cancel/Undo, scope isolation and portable backup integrity. Receipt: `output/momo-implementation-2026-12-02/apple-bridge-source-runtime.json`. **It does not execute Swift Codable, JavaScriptCore, SwiftUI, Vision or CryptoKit.**
- `bash apple/Tools/rebuild-on-mac.sh mac-sidebar-test`: blocked by the deliberate Darwin guard with `Xcode steps require macOS`. No native app was built or launched.
- Available executable check: Node 24.18.0 and Python; no `swift`, `xcodebuild` or `xcrun` on PATH. No Mac/Xcode connector was exposed to this agent.
- Read-only GitHub workflow inspection: the latest Apple job at baseline is [Apple handoff integrity](https://github.com/dakiemdarktharr/FRI/actions/runs/46701279120). Its local workflow uses Ubuntu and does not execute SwiftUI. The native installer workflow packages/publishes existing artifacts; it is not a native regression suite. No workflow was dispatched.

The machine-readable workflow snapshot is `output/momo-implementation-2026-12-02/apple-workflow-baseline.json`. Source hashes and fresh command results are in `apple-verification.json` beside it. Refresh the handoff manifest only after the shared web/core edits are reviewed and stable; a checksum refresh does not certify native parity.

## iOS skipped coverage

The latest native receipt remains historical: 26 UI cases, 16 passed, 10 skipped, zero failed. The source retains these conditional cases; skips are not passes:

| Case | Required environment |
| --- | --- |
| EventKit import | Dedicated account-free QA Simulator, CalendarFixture helper, `FRI_EVENTKIT_TESTS=1` |
| Larger text/photo/sidebar layout cases | Wide iPad landscape destination; photo case also needs synthetic Files fixtures and `FRI_PHOTO_PICKER_TESTS=1` |
| Local notification delivery | Dedicated Simulator and `FRI_NOTIFICATION_TESTS=1`; real notification permission/delivery |
| Availability Files workflow | Current synthetic Files fixtures and `FRI_AVAILABILITY_PICKER_TESTS=1` |
| Spotify embed | `FRI_SPOTIFY_NETWORK_TEST=1`, network |
| Weather | `FRI_WEATHER_NETWORK_TEST=1`, network |
| Maps | `FRI_MAPS_NETWORK_TEST=1`, network |
| Public calendar link | `FRI_IMPORT_NETWORK_TESTS=1`, network; current test verifies unsafe-link rejection and a past calendar returning no rows, not positive lifecycle integration |

Run the iPhone and wide iPad cases separately. Follow the existing fixture READMEs; do not grant the tests access to personal calendars or clear permissions/data for an ordinary FRI identity.

## Native rerun and distribution gates

On an authorized Mac with Xcode and XcodeGen, from this exact candidate checkout:

```sh
node apple/Tools/rebuild-handoff.cjs check
bash apple/Tools/rebuild-on-mac.sh doctor
bash apple/Tools/rebuild-on-mac.sh generate
bash apple/Tools/rebuild-on-mac.sh unit-test
bash apple/Tools/rebuild-on-mac.sh mac-sidebar-test
bash apple/Tools/rebuild-on-mac.sh mac-test
bash apple/Tools/rebuild-on-mac.sh ios-test <QA-iPhone-Simulator-UDID>
bash apple/Tools/rebuild-on-mac.sh ios-test <QA-iPad-Simulator-UDID>
bash apple/Tools/rebuild-on-mac.sh build
```

The focused mode is now in the runner and uses local ad-hoc signing with standalone storage. It does not publish, notarize or use a real calendar. Record result bundles, all failure/skip counts, screenshots, commit and source hashes. Then run the opt-in cases with their fixture requirements. Full-suite results and the focused Search result are separate gates.

Existing `archive-on-mac.sh`, export-option templates, App Group/Keychain entitlements and `package-native-mac.sh` are present. They deliberately require actual team/signing values for distribution. Do not place credentials in the repository. Do not switch an installed standalone store to shared storage without the explicit migration path and restore verification.

| Gate | Candidate status | Minimum missing step |
| --- | --- | --- |
| Search/compact rail native regression | NEEDS EVIDENCE | Run focused XCTest and inspect saved screenshots on a Mac |
| Full Mac/iOS current-source tests/builds | BLOCKED | Authorized Mac/Xcode execution and separate iPhone/iPad destinations |
| Native ICS/text intent/lifecycle bridge | NEEDS EVIDENCE | Run new Swift tests and actual native review/apply/Undo workflows; Node VM is not native proof |
| Native Vision, EventKit and JSON-LD lifecycle | NEEDS EVIDENCE / PARTIAL | Execute native OCR and source routes; JSON-LD/EventKit do not yet have equivalent lifecycle verification |
| Native upgrade/backup/concurrent widget writes | NEEDS EVIDENCE | Exercise candidate in synthetic old/new native profiles |
| Developer ID and notarization | BLOCKED | Real authorized signing identity, notarization, staple/Gatekeeper evidence |
| Signed WidgetKit/App Group/Keychain | BLOCKED | Provision host and extension, inspect resolved entitlements, exercise shared writes |
| Physical iPhone and system behaviors | BLOCKED | Authorized test device; sleep/lock/notification/WidgetKit observations |

The historical 0.10.4 build-12 DMG remains ad-hoc and unnotarized, SHA-256 `eedf9cd7ea8c8b2bed4677adcaaa2c556269bb00532d8b9ef3943339b7454699`. No artifact link was replaced. Apple readiness remains development candidate; this patch does not grant GA status or replace the historical receipt.

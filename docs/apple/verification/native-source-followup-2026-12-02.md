# Apple source lifecycle follow-up — 2 December 2026

This work is isolated on `codex/apple-source-lifecycle-20261202`, based on candidate `39c74a35f21a6b1b7c52e5e2151499a4e00370a5`. It is a development patch. It does not replace that candidate's installer, source archive, video, PDFs or pending deployment proposal. No public release or contest submission was made.

The prior Apple reader discarded JSON-LD cancellations and keyed EventKit items by their current start time. A moved event could therefore be treated as a new item. The website reader also preferred matching visible prose over structured data, losing the typed operation and identity. These are source findings in the baseline, not claims that the old Swift application was executed on Windows.

## Implemented behavior

- `native-source.cjs` is the parser used by the `SourcePlanner` JavaScriptCore bridge. JSON-LD retains scheduled, rescheduled and cancelled operations, including cancellations without a start date. It uses a source-scoped explicit identifier, keeps evidence, converts explicit offsets, and preserves a supplied modification date. Floating times, missing identity, unexpanded recurrence, postponed/unsupported status and incomplete rescheduling stay in review.
- EventKit passes calendar ID, external/local item IDs, original recurrence date, modification date and status to that same resource. Current start time is content, not identity. Occurrences remain distinct after a move. A server UID survives a changed local lookup ID without a duplicate or a needless update. A fallback local-only identity that later acquires a server UID requires linking to the existing item.
- Legacy records require explicit target selection before linking. Missing or equal source revisions never become the import time. A conflicting native source with an existing target requires an explicit confirmation after the evidence and changes are shown. The decision is recorded in the receipt. An older known revision remains rejected.
- Changes keep the shared preview, stale-state checks, manual-edit/overlap safeguards, atomic Apply, history, cancellation tombstones and Undo. An empty or partial EventKit read cannot cancel an event merely because it is absent.
- Website extraction retains structured identity/operation when the visible text describes the same event. Raw JSON-LD files use the same typed reader.
- Browser review supports source-version confirmation for restored/imported native records. The browser test found that a rejected Apply poisoned the next command's save barrier. A new source command now waits for the old operation and revalidates in a fresh transaction. Unfinished ordinary saves still block it; export/flush still propagates a failed durability acknowledgement.

## Evidence and scope

The exact bundled resource executes in a Node VM in `node apple/Tools/verify-native-sources.cjs`. Its report is `output/apple-source-followup-2026-12-02/native-source-runtime.json`. The 20 checks cover create/reimport, rename/move, cancel without dates, stale/manual edits, scoped IDs, recurrence siblings, legacy linking, no inferred cancellation from absence, missing/equal revisions, explicit confirmation, original snapshots after a reviewed change, limits, and local-ID replacement after sync. Failing full-sync and missing-new-revision regressions are preserved as `native-source-local-id-failure.json` and `native-source-missing-revision-failure.json`.

`node apple/Tools/verify-shared-source-bridge.cjs` exercises the existing ICS/text/backup bridge separately. Its receipt remains under this worktree's `output/momo-implementation-2026-12-02` directory. Neither Node result is Swift, EventKit, Vision, CryptoKit or native UI evidence.

`node website/verify-native-source-review.cjs` loads the actual native JS resource as a test-only same-origin script into the built browser app, then imports its resulting JSON through the real file UI. It verifies rejection without confirmation, successful retry after confirmation, same-item update, cancel/Undo/reload, old-source protection and a deliberate editor save failure that must block source mutation. Run with both Chromium and `FRI_BROWSER=webkit`. The native resource is **not** added to the public browser bundle by this test.

The first browser failures, before the retry-barrier fix, are preserved as `source-review-*-first-failure.json`. An additional long-running batch timed out in existing UI cases; `preview-tests-final.tap` and the timeout receipts retain those failures. They are not counted as passes. Current command results and artifact hashes are consolidated in `output/apple-source-followup-2026-12-02/verification.json` after the final run.

Seven new Swift tests in `NativeSourceTests.swift` and two Mac source-reader tests are authored but **not run on this Windows host**. The previous floating-time test now uses the shared parser while keeping assertions for names, time, duration, location and unresolved floating time. Native acceptance rows remain pending; no skips were converted into passes.

The handoff digest now resolves both a real filesystem symlink and Git's Windows link placeholder to the referenced resource, hashes normalized target content, and records/checks the target path. The old digest hashed the placeholder text on Windows but target bytes on macOS. `node --test apple/Tools/handoff-digest.test.cjs` verifies target content changes and path containment here; its real-symlink comparison is explicitly skipped because this Windows account lacks file-symlink privileges. Run that case on the Mac. This corrects the portable manifest format without claiming a successful native checkout/build.

## Native verification still required

On an authorized Mac checkout of this branch:

```sh
cd apple/Packages/FRICore
swift test
cd ../../..
bash apple/Tools/rebuild-on-mac.sh mac-sidebar-test
bash apple/Tools/rebuild-on-mac.sh mac-test
bash apple/Tools/rebuild-on-mac.sh ios-test <QA-iPhone-Simulator-UDID>
```

Use a synthetic calendar to import an EventKit event, move a singleton, detach/move one recurring occurrence, cancel it where the provider exposes a cancelled item, and re-read/relaunch/Undo. Capture the exact source commit, app build, XCTest result bundles, screenshots and before/after state. Do not request calendar permission or write to a personal calendar merely to run the core tests.

EventKit query results are bounded to seven days and 500 events; missing entries are not deletion evidence. Cross-midnight/multiple-day records are retained for review, not truncated to 24 hours or represented as complete multi-day support. JSON-LD `eventSchedule` is not expanded. Provider deletion detection, recurrence-rule expansion for these two native routes, real native schema/backup bridging, permission behavior and full-sync behavior still need native execution. Signing, notarization, physical-device and notification-delivery gates remain unchanged.

## API references

Apple documents that [occurrenceDate](https://developer.apple.com/documentation/eventkit/ekevent/occurrencedate) retains the original occurrence even after detaching and moving it. Its [local identifier](https://developer.apple.com/documentation/eventkit/ekcalendaritem/calendaritemidentifier) can change on a full sync. The [external identifier](https://developer.apple.com/documentation/eventkit/ekcalendaritem/calendaritemexternalidentifier) can be shared by occurrences and by copies in different calendars, which is why the reader also scopes it to the calendar and occurrence. [lastModifiedDate](https://developer.apple.com/documentation/eventkit/ekcalendaritem/lastmodifieddate) is optional. [EventKit status](https://developer.apple.com/documentation/eventkit/ekevent/status) exposes explicit cancellation; this implementation does not infer it from absent query results. [Schema.org eventStatus](https://schema.org/eventStatus) supplies the JSON-LD status semantics.

import CryptoKit
import Foundation
import Testing
@testable import FRICore

private func task(_ title: String, time: String, duration: Int) -> Appointment {
    var item = Appointment()
    item.title = title
    item.date = "2026-11-23"
    item.time = time
    item.duration = duration
    item.kind = duration == 0 ? "deadline" : "schedule"
    return item
}

private func withStore(_ action: (CalendarStore, URL) async throws -> Void) async throws {
    let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: directory) }
    let key = SymmetricKey(size: .bits256)
    let store = CalendarStore(directory: directory) { _ in key }
    try await action(store, directory)
}

@Test func opaqueWorkspaceMigrationRunsOnceWithoutChangingCalendar() throws {
    var state = CalendarState()
    let appointment = task("Keep my appointment", time: "10:00", duration: 30)
    state.tasks = [appointment]
    state.settings = ["glass": .bool(true), "theme": .string("dark"), "unrelated": .string("keep")]

    let migrated = state.migrateWorkspaceAppearance()
    #expect(migrated)
    #expect(state.settings["workspaceAppearance"] == .number(1))
    #expect(state.settings["glass"] == .bool(false))
    #expect(state.settings["theme"] == .string("dark"))
    #expect(state.settings["unrelated"] == .string("keep"))
    #expect(state.tasks == [appointment])

    state.settings["glass"] = .bool(true)
    let migratedAgain = state.migrateWorkspaceAppearance()
    #expect(!migratedAgain)
    #expect(state.settings["glass"] == .bool(true), "An explicit opt-in after migration must survive")
}

@Test func datesAndDurationsMatchFRI() throws {
    #expect(CalendarClock.date("2024-02-29") != nil)
    #expect(CalendarClock.date("2026-02-29") == nil)
    #expect(CalendarClock.minutes("24:00") == nil)
    let early = task("Early", time: "08:00", duration: 120)
    let overlap = task("Overlap", time: "09:30", duration: 90)
    let adjacent = task("Adjacent", time: "11:00", duration: 60)
    let deadline = task("Deadline", time: "12:00", duration: 0)
    #expect(overlap.conflict(in: [early]) == early)
    #expect(adjacent.conflict(in: [overlap]) == nil)
    #expect(Planning.free(in: [early, overlap, deadline], day: early.date) == [660..<1080])
    #expect(throws: CalendarError.self) { try task("Crosses midnight", time: "23:59", duration: 2).validate() }
}

@Test func availabilityWireFormatAndOffsets() throws {
    var vietnam = Calendar(identifier: .gregorian)
    vietnam.timeZone = try #require(TimeZone(secondsFromGMT: 25_200))
    let local = try Planning.Availability.export([task("Secret title", time: "10:00", duration: 60)],
                                                  day: "2026-11-23", days: 1, calendar: vietnam)
    #expect(!String(decoding: local, as: UTF8.self).contains("Secret"))
    let other = """
    {"format":"fri-free-time","version":1,"windows":[{"start":"2026-11-23T09:30:00+07:00","end":"2026-11-23T03:00:00Z"}]}
    """
    let matches = try Planning.Availability.compare(local, Data(other.utf8))
    #expect(matches.count == 1)
    #expect(matches.first?.duration == 1800)
}

@Test func availabilityRejectsInvalidFilesWithActionableErrors() throws {
    let local = try Planning.Availability.export([], day: "2026-11-24")
    for invalid in [
        "not JSON", "{}", "[]",
        #"{"format":"fri-backup","version":1,"windows":[]}"#,
        #"{"format":"fri-free-time","version":2,"windows":[]}"#,
        #"{"format":"fri-free-time","version":1,"windows":[{"start":"2026-11-24T10:00:00Z","end":"2026-11-24T09:00:00Z"}]}"#,
        #"{"format":"fri-free-time","version":1,"windows":[{"start":"2026-11-24T10:00:00Z","end":"2026-11-26T10:00:00Z"}]}"#
    ] {
        #expect(throws: Planning.Availability.ReadError.invalidFile) {
            try Planning.Availability.compare(local, Data(invalid.utf8))
        }
    }
    #expect(throws: Planning.Availability.ReadError.tooLarge) {
        try Planning.Availability.compare(local, Data(repeating: 32, count: 1_000_001))
    }
    var valid = Data(#"{"format":"fri-free-time","version":1,"windows":[]}"#.utf8)
    valid.append(Data(repeating: 32, count: 1_000_000 - valid.count))
    #expect(try Planning.Availability.compare(local, valid).isEmpty)
}

@Test func sidebarPhotosRemainPortableAcrossDesktopAndAppleBackups() throws {
    let desktop = Data([0x89, 0x50, 0x4e, 0x47])
    let apple = Data([0xff, 0xd8, 0xff, 0xd9])
    var state = CalendarState()
    state.settings["sidebar"] = .string("image")
    state.settings["image"] = .string("data:image/png;base64," + desktop.base64EncodedString())
    #expect(state.sidebarImageData == desktop)
    #expect(try CalendarBackup.read(CalendarBackup.export(state)) == state)
    state.settings["appleSidebarImage"] = .string(apple.base64EncodedString())
    #expect(state.sidebarImageData == apple)
    let restored = try CalendarBackup.read(CalendarBackup.export(state))
    #expect(restored.settings["appleSidebarImage"] == nil)
    #expect(restored.settings["image"]?.string == "data:image/jpeg;base64," + apple.base64EncodedString())
    #expect(restored.sidebarImageData == apple)
    #expect(state.settings["appleSidebarImage"] != nil) // Export must not mutate the live state.
    state.settings["appleSidebarImage"] = nil
    for invalid in ["https://example.com/photo.jpg", "data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64,?", "data:image/png;base64,"] {
        state.settings["image"] = .string(invalid)
        #expect(state.sidebarImageData == nil)
    }
    let tooLarge = Data(repeating: 1, count: 4 * 1024 * 1024 + 1)
    state.settings["image"] = .string("data:image/png;base64," + tooLarge.base64EncodedString())
    #expect(state.sidebarImageData == nil)
}

@Test func backupKeepsSettingsDraftsAndLegacyTasks() throws {
    let windows = """
    {"format":"fri-backup","schema":1,"state":{"version":1,
    "tasks":[{"id":"sample-1","title":"Legacy","date":"2026-11-23","time":"09:00","duration":60,
    "category":"Work","location":"","notes":"","done":false}],
    "tabs":["2026-11-23"],"active":"2026-11-23","drafts":[],
    "settings":{"desktopWidgets":[{"x":3,"y":7}],"futureOption":true}}}
    """
    var state = try CalendarBackup.read(Data(windows.utf8))
    #expect(state.tasks.first?.isDeadline == false)
    #expect(state.settings["futureOption"] == .bool(true))
    #expect(state.active == "2026-11-23")
    var draft = task("Draft", time: "", duration: 60)
    draft.kind = "schedule"
    state.drafts = [draft]
    let data = try CalendarBackup.export(state)
    #expect(try CalendarBackup.read(data) == state)
    let unsafe = windows.replacingOccurrences(of: "futureOption", with: "__proto__")
    #expect(throws: CalendarError.self) { try CalendarBackup.read(Data(unsafe.utf8)) }
}

@Test func concurrentCompletionAndEditPreserveBothWrites() async throws {
    try await withStore { store, _ in
        let item = task("Original", time: "10:00", duration: 30)
        #expect(try store.read().revision == 0)
        try store.update { $0.tasks.append(item) }
        try await withThrowingTaskGroup(of: Void.self) { group in
            group.addTask { try store.complete(item.id) }
            group.addTask { try store.update { $0.tasks[0].title = "Edited" } }
            group.addTask { try store.complete(item.id) }
            try await group.waitForAll()
        }
        let saved = try store.read()
        #expect(saved.revision == 3)
        #expect(saved.state.tasks.first?.done == true)
        #expect(saved.state.tasks.first?.title == "Edited")
        try store.update { $0.tasks.removeAll() }
        #expect(throws: CalendarError.self) { try store.complete(item.id) }
        #expect(try store.read().state.tasks.isEmpty)
    }
}

#if os(macOS)
@Test func configuredStoreFollowsTheStorageModeOfTheApp() throws {
    let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: directory) }
    func bundle(_ mode: String) throws -> Bundle {
        let root = directory.appending(path: mode + ".bundle"), contents = root.appending(path: "Contents")
        try FileManager.default.createDirectory(at: contents, withIntermediateDirectories: true)
        let info = ["CFBundleIdentifier": "fri.tests." + mode, "FRIStorageMode": mode]
        try PropertyListSerialization.data(fromPropertyList: info, format: .xml, options: 0)
            .write(to: contents.appending(path: "Info.plist"))
        return try #require(Bundle(url: root))
    }
    _ = try CalendarStore.configured(bundle: bundle("standalone"))
    // Without an App Group the shared store has to fail, not fall back.
    #expect(throws: CalendarError.self) { try CalendarStore.configured(bundle: bundle("shared")) }
}
#endif

@Test func invalidRestorePreservesCalendarAndRecoverySnapshot() async throws {
    try await withStore { store, directory in
        let original = task("Keep the original", time: "09:00", duration: 30)
        try store.update { $0.tasks = [original] }
        var replacement = CalendarState()
        replacement.tasks = [task("Current calendar", time: "11:00", duration: 45)]
        _ = try store.restore(replacement)
        let file = directory.appending(path: "calendar.v1.aesgcm")
        let recovery = directory.appending(path: "pre-restore.v1.aesgcm")
        let bytes = try Data(contentsOf: file)
        let recoveryBytes = try Data(contentsOf: recovery)
        var incomplete = task("Unreviewed schedule", time: "12:00", duration: 0)
        incomplete.kind = "schedule"
        try incomplete.validate(draft: true)
        #expect(throws: CalendarError.self) { try incomplete.validate() }
        var invalidState = CalendarState()
        invalidState.tasks = [incomplete]
        // Bypass export's validation to represent a file from outside the app.
        let invalidData = try JSONEncoder().encode(CalendarBackup(format: "fri-backup", schema: 1, state: invalidState))
        let readError = #expect(throws: CalendarError.self) { try CalendarBackup.read(invalidData) }
        if case .invalidBackup? = readError {} else { Issue.record("Invalid file must report a backup error") }
        for invalid in [incomplete, task("Crosses midnight", time: "23:50", duration: 20)] {
            replacement.tasks = [invalid]
            #expect(throws: CalendarError.self) { try store.restore(replacement) }
            #expect(try Data(contentsOf: file) == bytes)
            #expect(try Data(contentsOf: recovery) == recoveryBytes)
        }
        #expect(try store.read().state.tasks.first?.title == "Current calendar")
    }
}

@Test func encryptedRestoreAndDamagedFileFailClosed() async throws {
    try await withStore { store, directory in
        let original = task("Original secret", time: "10:00", duration: 30)
        try store.update { $0.tasks = [original] }
        var replacement = CalendarState()
        replacement.tasks = [task("Replacement secret", time: "14:00", duration: 40)]
        #expect(try store.restore(replacement).restored.state.tasks == replacement.tasks)
        let before = try Data(contentsOf: directory.appending(path: "pre-restore.v1.aesgcm"))
        #expect(before.range(of: Data(original.title.utf8)) == nil)
        let file = directory.appending(path: "calendar.v1.aesgcm")
        let damaged = Data([1, 2, 3, 4])
        try damaged.write(to: file)
        #expect(throws: CalendarError.self) { try store.update { $0.tasks = [] } }
        #expect(try Data(contentsOf: file) == damaged)
    }
}

@Test func deniedKeychainPreparationPreservesExistingCalendar() async throws {
    try await withStore { store, directory in
        let item = task("Keep this calendar", time: "10:00", duration: 30)
        try store.update { $0.tasks = [item] }
        let file = directory.appending(path: "calendar.v1.aesgcm")
        let original = try Data(contentsOf: file)
        let denied = CalendarStore(directory: directory) { _ in throw CalendarError.unavailableStore }
        #expect(throws: CalendarError.self) { try denied.prepare() }
        #expect(try Data(contentsOf: file) == original)
        #expect(try store.prepare().state.tasks == [item])
    }
}

@Test func initialPreparationRequiresKeyBeforeAcceptingEmptyCalendar() throws {
    let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: directory) }
    let denied = CalendarStore(directory: directory) { _ in throw CalendarError.unavailableStore }
    #expect(throws: CalendarError.self) { try denied.prepare() }
    #expect(!FileManager.default.fileExists(atPath: directory.appending(path: "calendar.v1.aesgcm").path))
    let permitted = CalendarStore(directory: directory) { mayCreate in
        guard mayCreate else { throw CalendarError.unavailableStore }
        return SymmetricKey(data: Data(repeating: 1, count: 32))
    }
    #expect(try permitted.prepare().revision == 0)
}

@Test func calendarImportUnfoldsRetainsAllDayAndFlagsAmbiguousTimes() throws {
    let source = """
    BEGIN:VCALENDAR
    BEGIN:VEVENT
    UID:a
    SEQUENCE:0
    DTSTART;VALUE=DATE:20261123
    SUMMARY:Old
    END:VEVENT
    BEGIN:VEVENT
    UID:a
    SEQUENCE:1
    DTSTART;VALUE=DATE:20261123
    RRULE:FREQ=WEEKLY
    SUMMARY:Team
     lunch
    END:VEVENT
    BEGIN:VEVENT
    UID:b
    DTSTART;TZID=America/New_York:20261101T013000
    SUMMARY:Ambiguous
    END:VEVENT
    BEGIN:VEVENT
    UID:c
    DTSTART;TZID=America/New_York:20260308T023000
    SUMMARY:Skipped
    END:VEVENT
    END:VCALENDAR
    """
    let result = PlanImport.ics(source)
    #expect(result.appointments.map(\.title) == ["Teamlunch", "Ambiguous", "Skipped"])
    #expect(result.appointments.allSatisfy { $0.time.isEmpty })
    #expect(result.appointments.first?.date == "2026-11-23")
    #expect(result.notices.count == 2)
}

@Test func csvAndTextPreserveReviewInputs() throws {
    let source = "title,date,time,duration\r\n\"Read, then write\",2026-11-23,09:15,35"
    let result = try PlanImport.csv(source)
    #expect(result.appointments.first?.title == "Read, then write")
    #expect(result.appointments.first?.duration == 35)
    let text = PlanImport.text("Take a walk 2026-11-23")
    #expect(text.appointments.first?.time == "")
    #expect(text.appointments.first?.date == "2026-11-23")
}

@Test func importedDraftClarificationSurvivesReopeningWithoutDuplicatingSource() async throws {
    try await withStore { store, directory in
        var imported = task("Imported all-day event", time: "", duration: 0)
        imported.sourceKey = "ics:fixture-event"
        imported.kind = "schedule"
        try store.update { $0.stageDrafts([imported]) }
        imported.time = "15:30"
        imported.duration = 45
        try store.update { $0.stageDrafts([imported]) }
        let reopened = try store.read()
        #expect(reopened.state.drafts == [imported])
        var duplicate = imported
        duplicate.id = UUID().uuidString
        duplicate.title = "Same event imported a second time"
        try store.update { $0.stageDrafts([duplicate]) }
        #expect(try store.read().state.drafts == [imported])
        try store.update { state in
            state.tasks = [imported]
            state.drafts = []
            state.stageDrafts([duplicate])
        }
        #expect(try store.read().state.drafts.isEmpty)
        #expect(FileManager.default.fileExists(atPath: directory.appending(path: "calendar.v1.aesgcm").path))
    }
}

@Test func publicSourcesRejectPrivateAddressesAndInvalidHTTP() throws {
    for address in ["10.0.0.1", "127.0.0.1", "169.254.169.254", "192.168.1.1", "198.18.0.1",
                    "::1", "::ffff:192.168.1.1", "fe80::1", "2001:db8::1", "fc00::1"] {
        #expect(!PublicCalendarSource.isPublic(address))
    }
    #expect(PublicCalendarSource.isPublic("8.8.8.8"))
    #expect(PublicCalendarSource.isPublic("2606:4700::1111"))
    let chunked = Data("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n4\r\nTest\r\n0\r\n\r\n".utf8)
    #expect(try PublicCalendarSource.decodeResponse(chunked) == "Test")
    let redirect = Data("HTTP/1.1 302 Found\r\nLocation: https://example.com\r\n\r\n".utf8)
    #expect(throws: PublicCalendarSource.Failure.self) { try PublicCalendarSource.decodeResponse(redirect) }
    let partial = Data("HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\nPartial".utf8)
    #expect(throws: PublicCalendarSource.Failure.self) { try PublicCalendarSource.decodeResponse(partial) }
}

@Test func structuredEventsKeepSourceEvidenceAndRequireReviewForFloatingTime() throws {
    let source = """
    <script type="application/ld+json">
    {"@graph":[{"@type":"MusicEvent","@id":"concert","name":"Concert","startDate":"2026-11-23T17:00:00+07:00",
    "endDate":"2026-11-23T18:00:00+07:00","location":{"name":"Hall"}},
    {"@type":"Event","@id":"floating","name":"Floating","startDate":"2026-11-23T09:00:00"}]}
    </script>
    """
    let result = try SourcePlanner().structuredEvents(source, sourceScope: "test:events")
    let start = try #require(ISO8601DateFormatter().date(from: "2026-11-23T10:00:00Z"))
    let local = CalendarClock.local
    #expect(result.rows.compactMap { $0["title"]?.string } == ["Concert", "Floating"])
    #expect(result.rows.first?["time"]?.string == CalendarClock.time(local.component(.hour, from: start) * 60 + local.component(.minute, from: start)))
    #expect(result.rows.first?["duration"] == .number(60))
    #expect(result.rows.first?["location"] == .string("Hall"))
    #expect(result.rows.last?["time"] == .string(""))
}

@Test(.enabled(if: ProcessInfo.processInfo.environment["FRI_VERIFY_PUBLIC_NETWORK"] == "1"))
func directPublicHTTPSConnectsUsingTheVerifiedHostname() async throws {
    let text = try await PublicCalendarSource.read("https://example.com/")
    #expect(text.contains("Example Domain"))
}

@Test func widgetPrioritizesActiveThenUpcomingAndCompletedState() throws {
    let day = try #require(CalendarClock.date("2026-11-23"))
    let now = try #require(CalendarClock.local.date(bySettingHour: 10, minute: 30, second: 0, of: day))
    var state = CalendarState()
    state.tasks = [task("Past", time: "08:00", duration: 30),
                   task("Upcoming", time: "11:00", duration: 30),
                   task("Active", time: "10:00", duration: 60)]
    let snapshot = WidgetSnapshot(state: state, day: day, now: now)
    #expect(snapshot.tasks.map(\.title) == ["Active", "Upcoming", "Past"])
    #expect(snapshot.total == 3 && snapshot.completed == 0)
    state.tasks = state.tasks.map { var item = $0; item.done = true; return item }
    let completed = WidgetSnapshot(state: state, day: day, now: now)
    #expect(completed.tasks.isEmpty && completed.completed == 3)
    #expect(WidgetSnapshot(state: CalendarState(), day: day, now: now).total == 0)
}

@Test func widgetShowsTimedPlansBeforeAnAllDayPlan() throws {
    let day = try #require(CalendarClock.date("2026-11-23"))
    let now = try #require(CalendarClock.local.date(bySettingHour: 10, minute: 30, second: 0, of: day))
    var state = CalendarState(), holiday = task("Holiday", time: "00:00", duration: 1440)
    holiday.allDay = true
    state.tasks = [holiday, task("Past", time: "08:00", duration: 30), task("Upcoming", time: "11:00", duration: 30)]
    #expect(WidgetSnapshot(state: state, day: day, now: now).tasks.map(\.title) == ["Upcoming", "Holiday", "Past"])
    let earlier = try #require(CalendarClock.date("2026-11-22"))
    #expect(WidgetSnapshot(state: state, day: day, now: earlier).tasks.first?.title == "Past")
}

@Test func widgetTimelineContainsStartsEndsAndStaysBounded() throws {
    let day = try #require(CalendarClock.date("2026-11-23"))
    let now = try #require(CalendarClock.local.date(bySettingHour: 8, minute: 0, second: 0, of: day))
    var state = CalendarState()
    state.tasks = [task("Read", time: "09:00", duration: 60), task("Walk", time: "10:00", duration: 30)]
    let dates = WidgetSnapshot.refreshDates(state: state, day: day, now: now)
    #expect(dates.map { CalendarClock.local.component(.hour, from: $0) } == [8, 9, 10, 10, 0])
    #expect(dates.count == Set(dates).count)
    let tomorrow = try #require(CalendarClock.local.date(byAdding: .day, value: 1, to: day))
    #expect(WidgetSnapshot.refreshDates(state: state, day: tomorrow, now: now) == [now, CalendarClock.local.startOfDay(for: tomorrow)])
    state.tasks = (0..<100).map { task("Task \($0)", time: CalendarClock.time(500 + $0 * 5), duration: 2) }
    #expect(WidgetSnapshot.refreshDates(state: state, day: day, now: now).count == 31)
    #expect(WidgetSnapshot(state: state, day: day, now: now).tasks.count == 5)
}

@Test func widgetTimelinePreparesNewDayWithoutChangingPinnedDate() throws {
    let today = try #require(CalendarClock.date("2026-12-31"))
    let tomorrow = CalendarClock.local.startOfDay(for: try #require(CalendarClock.date("2027-01-01")))
    let now = try #require(CalendarClock.local.date(bySettingHour: 23, minute: 59, second: 0, of: today))
    var yesterdayTask = task("Finish this year", time: "23:50", duration: 10)
    yesterdayTask.date = "2026-12-31"
    var newTask = task("Begin the new year", time: "00:00", duration: 30)
    newTask.date = "2027-01-01"
    var state = CalendarState()
    state.tasks = [yesterdayTask, newTask]
    state.settings["activity"] = .object(["date": .string("2026-12-31"), "steps": .number(3200)])
    let following = WidgetSnapshot.timeline(state: state, selectedDay: nil, now: now)
    #expect(following.map(\.date) == [now, tomorrow])
    #expect(following[0].snapshot.tasks.map(\.id) == [yesterdayTask.id])
    #expect(following[0].snapshot.service == "3200 steps")
    #expect(following[1].snapshot.tasks.map(\.id) == [newTask.id])
    #expect(CalendarClock.day(following[1].snapshot.day) == "2027-01-01")
    #expect(following[1].snapshot.service == nil)
    let pinned = WidgetSnapshot.timeline(state: state, selectedDay: today, now: now)
    #expect(pinned.map(\.date) == [now, tomorrow])
    #expect(pinned.allSatisfy { CalendarClock.day($0.snapshot.day) == "2026-12-31" })
    #expect(pinned[1].snapshot.tasks.map(\.id) == [yesterdayTask.id])
    let empty = WidgetSnapshot.timeline(state: CalendarState(), selectedDay: nil, now: now)
    #expect(empty.map(\.date) == [now, tomorrow])
    #expect(empty.allSatisfy { $0.snapshot.tasks.isEmpty && !$0.snapshot.locked })
    let nextTimeline = WidgetSnapshot.timeline(state: state, selectedDay: tomorrow, now: tomorrow)
    #expect(nextTimeline.contains { $0.date == tomorrow.addingTimeInterval(1800) })
}

@Test func widgetServicesRespectOptOutAndCachedAge() throws {
    let day = try #require(CalendarClock.date("2026-11-23"))
    var state = CalendarState()
    state.settings["appleWeatherCache"] = .object(["summary": .string("Sunny"), "fetchedAt": .number(day.timeIntervalSince1970 - 3601)])
    #expect(WidgetSnapshot(state: state, day: day, now: day).service == "Sunny · cached")
    #expect(WidgetSnapshot(state: state, day: day, now: day, showServices: false).service == nil)
    state.settings["activity"] = .object(["date": .string("2026-11-23"), "steps": .number(3200)])
    #expect(WidgetSnapshot(state: state, day: day, now: day).service == "3200 steps")
}

@Test func undoRestoreReturnsTheEntireCalendarAndSettings() async throws {
    try await withStore { store, _ in
        var before = CalendarState()
        before.tasks = [task("Original", time: "09:00", duration: 30)]
        before.active = "2026-11-23"
        before.tabs = ["2026-11-23"]
        before.settings = ["large": .bool(true), "reminders": .bool(true)]
        before.widgets = [.object(["name": .string("Original widget")])]
        before.collections = [.string("Original collection")]
        before.finished = [.string("2026-11-22")]
        _ = try store.restore(before)
        var replacement = CalendarState()
        replacement.active = "2026-12-01"
        replacement.settings = ["large": .bool(false)]
        let restored = try store.restore(replacement)
        let undo = CalendarUndo.restore(before: restored.previous, after: restored.restored.state)
        try store.update { $0 = try undo.applying(to: $0) }
        #expect(try store.read().state == before)
    }
}

@Test func undoAppointmentsPreservesUnrelatedSettingsAndRejectsNewerCompletion() throws {
    var before = CalendarState()
    before.tasks = [task("Appointment", time: "10:00", duration: 30)]
    var after = before
    after.tasks[0].title = "Edited"
    let undo = CalendarUndo.appointments(before: before, after: after)
    var latest = after
    latest.settings["large"] = .bool(true)
    latest.active = "2026-12-01"
    let result = try undo.applying(to: latest)
    #expect(result.tasks == before.tasks)
    #expect(result.settings == latest.settings && result.active == latest.active)
    latest.tasks[0].done = true
    #expect(throws: CalendarError.self) { try undo.applying(to: latest) }
    latest = after
    latest.finished = [.string("2026-11-23")]
    #expect(throws: CalendarError.self) { try undo.applying(to: latest) }
    latest = after
    latest.settings["large"] = .bool(true)
    #expect(throws: CalendarError.self) {
        try CalendarUndo.restore(before: before, after: after).applying(to: latest)
    }
}

@Test func reminderLeadTimeCompletionAndMidnight() throws {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = try #require(TimeZone(secondsFromGMT: 25_200))
    let day = try #require(CalendarClock.date("2026-11-23", calendar: calendar))
    let now = try #require(calendar.date(bySettingHour: 9, minute: 56, second: 0, of: day))
    var done = task("Already complete", time: "10:30", duration: 30)
    done.done = true
    let plans = ReminderPlan.upcoming([task("Imminent", time: "10:00", duration: 30),
                                     task("Later", time: "11:00", duration: 60),
                                     task("Past", time: "09:00", duration: 30), done], now: now, calendar: calendar)
    #expect(plans.count == 2)
    #expect(plans[0].firesAt == now.addingTimeInterval(1))
    #expect(plans[1].startsAt.timeIntervalSince(plans[1].firesAt) == 300)
    var midnight = task("Tomorrow", time: "00:02", duration: 30)
    midnight.date = "2026-11-24"
    let target = try #require(ReminderPlan.upcoming([midnight], now: now, calendar: calendar).first)
    #expect(CalendarClock.day(target.firesAt, calendar: calendar) == "2026-11-23")
    #expect(calendar.component(.hour, from: target.firesAt) == 23)
    #expect(calendar.component(.minute, from: target.firesAt) == 57)
    midnight.time = "00:00"
    midnight.duration = 1440
    midnight.allDay = true
    #expect(ReminderPlan.upcoming([midnight], now: now, calendar: calendar).isEmpty)
}

@Test func reminderDoesNotShiftNonexistentDSTTimeToAnotherDay() throws {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = try #require(TimeZone(identifier: "America/New_York"))
    var missing = task("Skipped clock time", time: "02:30", duration: 30)
    missing.date = "2026-03-08"
    let now = try #require(CalendarClock.date("2026-03-07", calendar: calendar))
    #expect(ReminderPlan.upcoming([missing], now: now, calendar: calendar).isEmpty)
}

@Test func spotifyLinksUseSupportedPublicResources() {
    #expect(ServiceLinks.spotify("https://open.spotify.com/playlist/abc123?si=tracking")?.absoluteString == "https://open.spotify.com/playlist/abc123")
    #expect(ServiceLinks.spotify("https://open.spotify.com/artist/abc123") == nil)
    #expect(ServiceLinks.spotify("https://open.spotify.com.evil.example/track/abc") == nil)
    #expect(ServiceLinks.spotify("https://user@open.spotify.com/track/abc") == nil)
    #expect(ServiceLinks.spotify("http://open.spotify.com/track/abc") == nil)
}

@Test func spotifyEmbedAndProviderBoundaries() throws {
    #expect(ServiceLinks.spotifyEmbed("https://open.spotify.com/episode/abc123?si=private#fragment")?.absoluteString == "https://open.spotify.com/embed/episode/abc123")
    #expect(ServiceLinks.spotifyEmbed("https://open.spotify.com/embed/track/abc") == nil)
    #expect(ServiceLinks.spotifyEmbed("https://open.spotify.com:443/track/abc") == nil)
    #expect(ServiceLinks.spotifyBrowserLink(URL(string: "https://accounts.spotify.com/login")!))
    for raw in ["https://accounts.spotify.com.evil.test/login", "https://user@accounts.spotify.com/login", "file:///tmp/a", "http://open.spotify.com/track/abc"] {
        #expect(!ServiceLinks.spotifyBrowserLink(URL(string: raw)!))
    }
    let rules = try #require(JSONSerialization.jsonObject(with: Data(ServiceLinks.spotifyContentRules.utf8)) as? [[String: Any]])
    let expressions = try rules.dropFirst().map { rule in
        let allow = try #require((rule["trigger"] as? [String: String])?["url-filter"])
        return try NSRegularExpression(pattern: allow)
    }
    for raw in ["https://open.spotify.com/embed/track/abc", "https://i.scdn.co/image/abc", "https://audio.spotifycdn.com/a", "https://a.b.spotifycdn.net/a"] {
        #expect(expressions.contains { $0.firstMatch(in: raw, range: NSRange(raw.startIndex..., in: raw)) != nil })
    }
    for raw in ["http://open.spotify.com/a", "https://evilspotify.com/a", "https://spotify.com.evil.test/a", "https://spotify.com@evil.test/a", "https://evil.test/?https://spotify.com/a"] {
        #expect(!expressions.contains { $0.firstMatch(in: raw, range: NSRange(raw.startIndex..., in: raw)) != nil })
    }
}

#if canImport(WebKit)
import WebKit

@Test @MainActor func spotifyContentRulesCompileInWebKit() async throws {
    let list = try await WKContentRuleListStore.default().compileContentRuleList(
        forIdentifier: "FRI.Test.Spotify", encodedContentRuleList: ServiceLinks.spotifyContentRules)
    #expect(list != nil)
    try await WKContentRuleListStore.default().removeContentRuleList(forIdentifier: "FRI.Test.Spotify")
}
#endif

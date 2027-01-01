import Foundation
import Testing
@testable import FRICore

// Produced by the shared preview/backup.cjs, including Vietnamese, a surrogate
// pair and a small exponential number to exercise canonical JSON compatibility.
private let webBackupV2 = #"{"format":"fri-backup","schema":2,"createdAt":"2030-01-01T00:00:00.000Z","state":{"version":1,"tasks":[],"settings":{"unicode":"Hủy lịch / <script> — 𝄞","fraction":1e-7},"active":"2030-01-01","sourceHistory":[]},"integrity":{"algorithm":"SHA-256","value":"69ee9325779777818d10254222bca8fc0c03b4e1206cfa82941d4b11b1b9fc93"}}"#

@Test func nativeAcceptsSharedVersionTwoBackupChecksumAndDetectsTampering() throws {
    let preview = try CalendarBackup.readPreview(Data(webBackupV2.utf8))
    #expect(!preview.legacy)
    #expect(preview.state.settings["unicode"] == .string("Hủy lịch / <script> — 𝄞"))
    let changed = webBackupV2.replacingOccurrences(of: "Hủy lịch", with: "Đổi lịch")
    #expect(throws: CalendarError.self) { try CalendarBackup.read(Data(changed.utf8)) }
    let timestamp = webBackupV2.replacingOccurrences(of: "00:00:00.000Z", with: "01:00:00.000Z")
    #expect(throws: CalendarError.self) { try CalendarBackup.read(Data(timestamp.utf8)) }
    let object = try JSONSerialization.jsonObject(with: Data(webBackupV2.utf8))
    let reordered = try JSONSerialization.data(withJSONObject: object, options: [.sortedKeys, .prettyPrinted])
    #expect(try CalendarBackup.read(reordered) == preview.state)
}

@Test func nativeExportsVerifiedVersionTwoAndLabelsLegacyBackups() throws {
    var state = CalendarState()
    state.settings["unicode"] = .string("Tiếng Việt · 😀")
    state.sourceHistory = [["id": .string("observed-1"), "operation": .string("observed-cancel"),
        "rows": .array([.object(["sourceUid": .string("synthetic-only")])])]]
    let data = try CalendarBackup.export(state)
    let object = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
    #expect(object["schema"] as? Int == 2)
    #expect((object["integrity"] as? [String: String])?["algorithm"] == "SHA-256")
    #expect(try CalendarBackup.read(data) == state)
    let legacy = try JSONEncoder().encode(CalendarBackup(format: "fri-backup", schema: 1, state: state))
    #expect(try CalendarBackup.readPreview(legacy).legacy)
    #expect(try CalendarBackup.read(legacy) == state)
}

// Produced by preview/backup.cjs from a calendar with a prepared source, its
// library entry and a plan added by Day. verify-backup-interop.cjs compares the
// stored fields with the Swift declarations and runs in CI.
private let webBackupWithSources = #"{"format":"fri-backup","schema":2,"createdAt":"2030-01-01T00:00:00.000Z","state":{"version":1,"active":"2030-01-01","settings":{},"tasks":[{"id":"day-1","title":"Họp nhóm","date":"2030-01-02","time":"15:00","duration":30,"kind":"schedule","category":"Personal","location":"","notes":"","done":false,"sourceType":"inline","sourceLabel":"Day"}],"importQueue":[{"id":"b1","label":"Pasted","rows":[{"title":"Physics","date":"","sourceKey":"k"}],"settings":{"workStart":540},"warnings":[],"status":"attention","links":[],"scope":"","sourceTimestamp":"","localSources":1,"modelCalls":0}],"sourceLibrary":[{"id":"b1","label":"Pasted","links":[],"scope":"file:a.ics","readAt":1}]},"integrity":{"algorithm":"SHA-256","value":"113d32fea013d5ad3cc30bfc75dc5e1c6868ca960d578a5eb7c6fe6983179988"}}"#

@Test func nativeAcceptsWebBackupsWithPreparedSourcesAndDayPlans() throws {
    let state = try CalendarBackup.read(Data(webBackupWithSources.utf8))
    #expect(state.importQueue.first?.scope == "")
    #expect(state.importQueue.first?.sourceTimestamp == .string(""))
    #expect(state.importQueue.first?.localSources == 1)
    #expect(state.importQueue.first?.modelCalls == 0)
    #expect(state.sourceLibrary.first?.scope == "file:a.ics")
    #expect(try CalendarBackup.read(CalendarBackup.export(state)) == state)
    let current = try #require(state.tasks.first)
    var edited = Appointment()
    edited.retainSourceMetadata(from: current)
    #expect(edited.sourceType == "inline" && edited.sourceLabel == "Day")
}

@Test func aTimedPlanIsNoLongerMarkedAllDay() throws {
    var plan = Appointment()
    plan.title = "Holiday"; plan.date = "2030-01-02"; plan.time = "00:00"; plan.duration = 1440; plan.allDay = true
    plan.clearAllDayIfTimed()
    #expect(plan.allDay == true)
    plan.time = "09:00"; plan.duration = 60
    var state = CalendarState()
    state.tasks = [plan]
    #expect(try CalendarBackup.read(CalendarBackup.export(state)).tasks.first?.allDay == false)
    plan.clearAllDayIfTimed()
    #expect(plan.allDay == false)

    let row: SourceRow = ["allDay": .bool(true), "time": .string("00:00"), "duration": .number(0)]
    #expect(SourcePlanner.clearAllDayIfTimed(row) == row)
    var answered = row
    answered["duration"] = .number(60)
    #expect(SourcePlanner.clearAllDayIfTimed(answered)["allDay"] == .bool(false))
    answered["duration"] = .number(1440)
    #expect(SourcePlanner.clearAllDayIfTimed(answered)["allDay"] == .bool(true))
}

@Test func nativeRefusesBackupFieldsItCannotRetainInsteadOfSilentlyDroppingThem() throws {
    let future = #"{"format":"fri-backup","schema":1,"state":{"version":1,"tasks":[],"settings":{},"futureSourceRevision":{"critical":true}}}"#
    #expect(throws: CalendarError.self) { try CalendarBackup.read(Data(future.utf8)) }
}

// Created with the Classic Focus form and preview/backup.cjs.
@Test func desktopFocusBackupKeepsItsPlanningOrigin() throws {
    let json = #"{"format":"fri-backup","schema":2,"createdAt":"2030-01-01T00:00:00.000Z","state":{"version":1,"settings":{},"tasks":[{"id":"focus-test","title":"Essay","date":"2030-01-07","time":"09:00","duration":60,"kind":"schedule","flexible":true,"flexibleUntil":"18:00","planningOrigin":"focus","category":"Work","location":"","notes":"Xếp vào giờ trống trước 18:00","done":false}]},"integrity":{"algorithm":"SHA-256","value":"0131334839ec8efb6fe8855e80152d0afb294242d3f4a14c63df5c9ce749f23c"}}"#
    let preview = try CalendarBackup.readPreview(Data(json.utf8))
    #expect(!preview.legacy)
    let saved = try CalendarBackup.export(preview.state)
    let payload = try #require(JSONSerialization.jsonObject(with: saved) as? [String: Any])
    let state = try #require(payload["state"] as? [String: Any])
    let tasks = try #require(state["tasks"] as? [[String: Any]])
    let task = try #require(tasks.first)
    #expect(task["planningOrigin"] as? String == "focus")
    #expect(task["flexibleUntil"] as? String == "18:00")
    #expect(task["flexible"] as? Bool == true)
    #expect(try CalendarBackup.read(saved) == preview.state)
}

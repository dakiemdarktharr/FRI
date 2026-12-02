import Foundation
import Testing
@testable import FRICore

private func nativeJSON(_ fields: SourceRow = [:]) throws -> String {
    var value: SourceRow = ["@type": .string("Event"), "@id": .string("native-test-event"), "name": .string("Nhóm nghiên cứu"),
        "startDate": .string("2030-01-05T09:00:00+07:00"), "endDate": .string("2030-01-05T10:00:00+07:00"),
        "dateModified": .string("2030-01-01T00:00:00Z")]
    value.merge(fields) { _, next in next }
    return String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
}

private func nativeStage(_ read: SourceRead, state: inout CalendarState, planner: SourcePlanner, now: Date) throws -> String {
    let batch = PreparedSource(label: "Synthetic native source", rows: read.rows)
    try state.stageSource(batch, now: now)
    _ = try planner.refresh(&state, now: now)
    return batch.id
}

@Test func structuredCancellationRetainsIdentityThroughBackupAndUndo() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    let originalRead = try planner.structuredEvents(nativeJSON(), sourceScope: "test:jsonld")
    _ = try nativeStage(originalRead, state: &state, planner: planner, now: now)
    let original = try #require(state.tasks.first)
    let canceled = try planner.structuredEvents(nativeJSON(["eventStatus": .string("https://schema.org/EventCancelled"),
        "startDate": .null, "endDate": .null, "dateModified": .string("2030-01-03T00:00:00Z")]), sourceScope: "test:jsonld")
    #expect(canceled.rows.first?["operation"] == .string("cancel"))
    let batch = try nativeStage(canceled, state: &state, planner: planner, now: now)
    #expect(state.tasks == [original])
    let proposal = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    try planner.apply(proposal, batchID: batch, to: &state, now: now)
    #expect(state.tasks.isEmpty)
    state = try CalendarBackup.read(CalendarBackup.export(state))
    _ = try nativeStage(originalRead, state: &state, planner: planner, now: now)
    #expect(state.tasks.isEmpty)
    try planner.undo(try #require(state.sourceHistory.last?["id"]?.string), in: &state, now: now)
    #expect(state.tasks == [original])
}

@Test func structuredMovePreservesOneAppointmentAndRejectsStalePreview() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    _ = try nativeStage(planner.structuredEvents(nativeJSON(), sourceScope: "test:jsonld"), state: &state, planner: planner, now: now)
    let id = try #require(state.tasks.first?.id)
    let changed = try planner.structuredEvents(nativeJSON(["name": .string("Nhóm thiết kế"), "eventStatus": .string("EventRescheduled"),
        "startDate": .string("2030-01-05T11:00:00+07:00"), "endDate": .string("2030-01-05T12:00:00+07:00"),
        "dateModified": .string("2030-01-02T00:00:00Z")]), sourceScope: "test:jsonld")
    let batch = try nativeStage(changed, state: &state, planner: planner, now: now)
    let stale = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    state.tasks[0].title = "Manual title"
    #expect(throws: (any Error).self) { try planner.apply(stale, batchID: batch, to: &state, now: now) }
    let fresh = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    #expect(fresh["manualConflict"] == .bool(true))
    try planner.apply(fresh, batchID: batch, to: &state, allowManualOverwrite: true, now: now)
    #expect(state.tasks.count == 1 && state.tasks[0].id == id && state.tasks[0].title == "Nhóm thiết kế")
}

@Test func structuredUnknownRevisionRequiresExplicitSourceConfirmation() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    let read = try planner.structuredEvents(nativeJSON(["dateModified": .null]), sourceScope: "test:jsonld")
    #expect(read.rows.first?["sourceDtstamp"] == .string(""))
    _ = try nativeStage(read, state: &state, planner: planner, now: now)
    let changed = try planner.structuredEvents(nativeJSON(["dateModified": .null, "name": .string("New title")]), sourceScope: "test:jsonld")
    let batch = try nativeStage(changed, state: &state, planner: planner, now: now)
    let proposal = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    #expect(proposal["sourceRevisionConflict"] == .bool(true))
    let before = state
    #expect(throws: (any Error).self) { try planner.apply(proposal, batchID: batch, to: &state, now: now) }
    #expect(state == before)
    try planner.apply(proposal, batchID: batch, to: &state, allowSourceRevision: true, now: now)
    #expect(state.tasks.first?.title == "New title")
    #expect(state.sourceHistory.last?["sourceRevisionConfirmed"] == .bool(true))
    state = try CalendarBackup.read(CalendarBackup.export(state))
    #expect(state.sourceHistory.last?["sourceRevisionConfirmed"] == .bool(true))
}

@Test func structuredUncertainStatusMissingIdentityAndNewTimeDoNotCreate() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    let cases: [SourceRow] = [["eventStatus": .string("EventPostponed")], ["@id": .null],
        ["eventStatus": .string("EventRescheduled"), "endDate": .null], ["eventSchedule": .object(["repeatFrequency": .string("P1W")])]]
    for fields in cases {
        var state = CalendarState()
        let read = try planner.structuredEvents(nativeJSON(fields), sourceScope: "test:jsonld")
        #expect(read.rows.first?["operation"] == .string("unknown"))
        _ = try nativeStage(read, state: &state, planner: planner, now: now)
        #expect(state.tasks.isEmpty && state.importQueue.count == 1)
    }
}

@Test func structuredMissingNewRevisionIsReviewedAndKnownOlderFloorSurvives() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    _ = try nativeStage(planner.structuredEvents(nativeJSON(), sourceScope: "test:jsonld"), state: &state, planner: planner, now: now)
    let changed = try planner.structuredEvents(nativeJSON(["dateModified": .null, "name": .string("Current notice")]), sourceScope: "test:jsonld")
    let batch = try nativeStage(changed, state: &state, planner: planner, now: now)
    let proposal = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    #expect(proposal["sourceRevisionConflict"] == .bool(true))
    try planner.apply(proposal, batchID: batch, to: &state, allowSourceRevision: true, now: now)
    let older = try planner.structuredEvents(nativeJSON(["dateModified": .string("2029-12-31T00:00:00Z"), "name": .string("Old notice")]), sourceScope: "test:jsonld")
    _ = try nativeStage(older, state: &state, planner: planner, now: now)
    #expect(state.tasks.first?.title == "Current notice")
    #expect(state.importQueue.isEmpty)
}

private func nativeEventKit(_ fields: SourceRow = [:]) -> SourceRow {
    var row: SourceRow = ["title": .string("Nhóm nghiên cứu"), "date": .string("2030-01-05"), "time": .string("09:00"),
        "duration": .number(60), "calendarIdentifier": .string("calendar-A"), "localIdentifier": .string("local-1"),
        "externalIdentifier": .string("server-UID"), "recurring": .bool(true), "occurrenceDate": .string("2030-01-05T02:00:00Z"),
        "lastModified": .string("2030-01-01T00:00:00Z"), "status": .string("confirmed")]
    row.merge(fields) { _, next in next }
    return row
}

@Test func eventKitMovedOccurrenceRetainsIdentityAndSiblingIsIndependent() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    let read = try planner.eventKit([nativeEventKit(), nativeEventKit(["date": .string("2030-01-12"), "occurrenceDate": .string("2030-01-12T02:00:00Z")])])
    _ = try nativeStage(read, state: &state, planner: planner, now: now)
    #expect(state.tasks.count == 2)
    let moved = try planner.eventKit([nativeEventKit(["date": .string("2030-01-06"), "time": .string("11:00"), "lastModified": .string("2030-01-02T00:00:00Z")])])
    #expect(moved.rows[0]["eventIdentity"] == read.rows[0]["eventIdentity"])
    let batch = try nativeStage(moved, state: &state, planner: planner, now: now)
    let proposal = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    try planner.apply(proposal, batchID: batch, to: &state, now: now)
    #expect(state.tasks.map(\.date).sorted() == ["2030-01-06", "2030-01-12"])
}

@Test func eventKitLegacyRecordRequiresExplicitLinkBeforeUpdating() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var old = Appointment()
    old.title = "Old name"; old.date = "2030-01-05"; old.time = "09:00"; old.duration = 60; old.kind = "schedule"
    old.sourceKey = "eventkit:local-1:1893808800:2030-01-05:09:00:schedule"
    var state = CalendarState(); state.tasks = [old]
    let read = try planner.eventKit([nativeEventKit(["recurring": .bool(false), "time": .string("11:00")])])
    let batch = try nativeStage(read, state: &state, planner: planner, now: now)
    #expect(state.tasks == [old])
    #expect(try planner.preview(state, batchID: batch, now: now).proposals.isEmpty)
    let index = try #require(state.importQueue.firstIndex { $0.id == batch })
    state.importQueue[index].rows[0]["targetId"] = .string(old.id)
    let proposal = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    try planner.apply(proposal, batchID: batch, to: &state, now: now)
    #expect(state.tasks.count == 1 && state.tasks[0].id == old.id && state.tasks[0].time == "11:00")
}

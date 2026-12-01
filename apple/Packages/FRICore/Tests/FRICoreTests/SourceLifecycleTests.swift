import Foundation
import Testing
@testable import FRICore

private func lifecycleCalendar(sequence: Int, time: String = "090000", cancelled: Bool = false) -> String {
    """
    BEGIN:VCALENDAR
    VERSION:2.0
    BEGIN:VEVENT
    UID:source-lifecycle-fixture
    SEQUENCE:\(sequence)
    DTSTAMP:2030010\(sequence)T070000Z
    DTSTART:20300105T\(time)
    DURATION:PT1H
    SUMMARY:Nhóm nghiên cứu
    \(cancelled ? "STATUS:CANCELLED" : "STATUS:CONFIRMED")
    END:VEVENT
    END:VCALENDAR
    """
}

private func stageLifecycle(_ text: String, state: inout CalendarState, planner: SourcePlanner, now: Date,
                            scope: String = "test:calendar") throws -> String {
    let read = try planner.read(text, name: "synthetic.ics", sourceScope: scope, now: now)
    let batch = PreparedSource(label: "Synthetic calendar", rows: read.rows)
    try state.stageSource(batch, now: now)
    return batch.id
}

@Test func lifecycleIdentitySurvivesBackupAndUpdatesWithoutDuplicate() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    _ = try stageLifecycle(lifecycleCalendar(sequence: 1), state: &state, planner: planner, now: now)
    #expect(try planner.refresh(&state, now: now).added == 1)
    let original = try #require(state.tasks.first)
    #expect(original.sourceScope == "test:calendar")
    #expect(original.sourceUid == "source-lifecycle-fixture")
    #expect(original.eventIdentity != nil && original.sourceBaseline != nil)
    state = try CalendarBackup.read(CalendarBackup.export(state))
    #expect(state.tasks.first == original)
    #expect(state.sourceLastResult?["added"] == .number(1))

    _ = try stageLifecycle(lifecycleCalendar(sequence: 1), state: &state, planner: planner, now: now)
    #expect(try planner.refresh(&state, now: now).added == 0)
    #expect(state.tasks.count == 1)
    let changedBatch = try stageLifecycle(lifecycleCalendar(sequence: 2, time: "110000"), state: &state, planner: planner, now: now)
    #expect(try planner.refresh(&state, now: now).added == 0)
    #expect(state.tasks.first?.time == "09:00")
    let preview = try planner.preview(state, batchID: changedBatch, now: now)
    let proposal = try #require(preview.proposals.first)
    #expect(proposal["operation"] == .string("update"))
    try planner.apply(proposal, batchID: changedBatch, to: &state, now: now)
    #expect(state.tasks.count == 1)
    #expect(state.tasks.first?.id == original.id)
    #expect(state.tasks.first?.time == "11:00")
    #expect(state.tasks.first?.sourceSequence == 2)
    state = try CalendarBackup.read(CalendarBackup.export(state))
    let receipt = try #require(state.sourceHistory.last?["id"]?.string)
    try planner.undo(receipt, in: &state, now: now)
    #expect(state.tasks.first == original)
    #expect(state.sourceHistory.last?["operation"] == .string("undo"))
    let beforeRepeatUndo = state
    #expect(throws: (any Error).self) { try planner.undo(receipt, in: &state, now: now) }
    #expect(state == beforeRepeatUndo)
}

@Test func cancellationIsReviewedAndOldFeedCannotResurrectItAfterBackup() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    _ = try stageLifecycle(lifecycleCalendar(sequence: 1), state: &state, planner: planner, now: now)
    _ = try planner.refresh(&state, now: now)
    let batch = try stageLifecycle(lifecycleCalendar(sequence: 2, cancelled: true), state: &state, planner: planner, now: now)
    #expect(try planner.refresh(&state, now: now).added == 0)
    #expect(state.tasks.count == 1)
    let cancel = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    #expect(cancel["operation"] == .string("cancel"))
    try planner.apply(cancel, batchID: batch, to: &state, now: now)
    #expect(state.tasks.isEmpty)
    state = try CalendarBackup.read(CalendarBackup.export(state))
    _ = try stageLifecycle(lifecycleCalendar(sequence: 1), state: &state, planner: planner, now: now)
    #expect(try planner.refresh(&state, now: now).added == 0)
    #expect(state.tasks.isEmpty)
    #expect(state.sourceHistory.count == 2)
    try planner.undo(try #require(state.sourceHistory.last?["id"]?.string), in: &state, now: now)
    #expect(state.tasks.count == 1)
}

@Test func sourceChangesRejectStalePreviewAndProtectManualEdits() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    _ = try stageLifecycle(lifecycleCalendar(sequence: 1), state: &state, planner: planner, now: now)
    _ = try planner.refresh(&state, now: now)
    let batch = try stageLifecycle(lifecycleCalendar(sequence: 2, time: "110000"), state: &state, planner: planner, now: now)
    _ = try planner.refresh(&state, now: now)
    let stale = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    state.tasks[0].title = "My manual name"
    let before = state
    #expect(throws: (any Error).self) { try planner.apply(stale, batchID: batch, to: &state, now: now) }
    #expect(state == before)
    let fresh = try #require(planner.preview(state, batchID: batch, now: now).proposals.first)
    #expect(fresh["manualConflict"] == .bool(true))
    #expect(throws: (any Error).self) { try planner.apply(fresh, batchID: batch, to: &state, now: now) }
    #expect(state == before)
    try planner.apply(fresh, batchID: batch, to: &state, allowManualOverwrite: true, now: now)
    #expect(state.tasks[0].time == "11:00")
}

@Test func unrelatedCalendarScopesDoNotMatchAndRelativeDatesNeedSourceTime() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    _ = try stageLifecycle(lifecycleCalendar(sequence: 1), state: &state, planner: planner, now: now, scope: "test:first")
    _ = try planner.refresh(&state, now: now)
    _ = try stageLifecycle(lifecycleCalendar(sequence: 2, cancelled: true), state: &state, planner: planner, now: now, scope: "test:unrelated")
    _ = try planner.refresh(&state, now: now)
    #expect(state.tasks.count == 1)
    #expect(state.sourceHistory.last?["operation"] == .string("observed-cancel"))
    let relative = try #require(planner.read("Họp nhóm ngày mai lúc 10h trong 45 phút", now: now).rows.first)
    #expect(relative["date"] == .string(""))
    #expect(try planner.question(relative) != nil)
    let dated = try #require(planner.read("Họp nhóm ngày mai lúc 10h trong 45 phút", sourceTimestamp: now, now: now).rows.first)
    #expect(dated["date"] == .string("2030-01-02"))
}

@Test func nativeSourceBridgeNeverCreatesCancellationNegationOrUncertainChoice() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    for text in [
        "Hủy họp nhóm 2030-01-05 09:00 60 min",
        "Không tạo lịch họp nhóm 2030-01-05 09:00 60 min",
        "Họp đề tài 2030-01-05 lúc 09:00 hoặc 14:00, chưa rõ giờ"
    ] {
        var state = CalendarState()
        let source = try planner.read(text, now: now)
        #expect(!source.rows.isEmpty)
        try state.stageSource(PreparedSource(label: "Synthetic intent", rows: source.rows), now: now)
        #expect(try planner.refresh(&state, now: now).added == 0)
        #expect(state.tasks.isEmpty)
    }
}

@Test func operationConfirmationIsBoundToCurrentEvidenceAndSurvivesEncoding() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    let read = try planner.read("Có thể họp nhóm 2030-01-05 09:00 60 min", now: now)
    let row = try #require(read.rows.first)
    var state = CalendarState()
    let batch = PreparedSource(label: "Synthetic confirmation", rows: [row])
    try state.stageSource(batch, now: now)
    _ = try planner.refresh(&state, now: now)
    let held = try #require(state.importQueue.first?.rows.first)
    try planner.decide("create", row: held, batchID: batch.id, in: &state, now: now)
    state = try CalendarBackup.read(CalendarBackup.export(state))
    #expect(try planner.refresh(&state, now: now).added == 1)
    #expect(state.tasks.first?.operationDecision != nil)
    var changed = try planner.confirmedOperation("create", for: row, now: now)
    changed["evidence"] = .string("Hủy họp nhóm 2030-01-05 09:00 60 min")
    #expect(try planner.normalized(changed, userDecision: true)["operation"] == .string("unknown"))
}

@Test func ocrFieldReviewAndExplicitConfirmationSurviveNativeBackup() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var row = try #require(planner.read("Họp nhóm 2030-01-05 09:00 60 min", now: now).rows.first)
    row["ocrReview"] = .object(["title": .object(["confidence": .number(40), "words": .array([]), "reason": .string("Synthetic low-confidence fixture")])])
    var state = CalendarState()
    try state.stageSource(PreparedSource(label: "Synthetic OCR review", rows: [row]), now: now)
    #expect(try planner.refresh(&state, now: now).added == 0)
    let held = try #require(state.importQueue.first?.rows.first)
    #expect(try planner.question(held)?.first == "title")
    state.importQueue[0].rows[0] = try planner.confirmedField("title", value: .string("Họp nhóm"), for: held)
    state = try CalendarBackup.read(CalendarBackup.export(state))
    #expect(try planner.refresh(&state, now: now).added == 1)
    #expect(state.tasks.first?.fieldDecisions != nil)
    #expect(state.tasks.first?.ocrReview != nil)
    #expect(try CalendarBackup.read(CalendarBackup.export(state)) == state)
}

@Test func automaticSourceCreationHasSafeReceiptUndo() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    var state = CalendarState()
    _ = try stageLifecycle(lifecycleCalendar(sequence: 1), state: &state, planner: planner, now: now)
    #expect(try planner.refresh(&state, now: now).added == 1)
    let created = state
    let receipt = try #require(state.sourceHistory.first?["id"]?.string)
    #expect(state.sourceHistory.first?["operation"] == .string("create"))
    state.tasks[0].title = "An intervening manual edit"
    let edited = state
    #expect(throws: (any Error).self) { try planner.undo(receipt, in: &state, now: now) }
    #expect(state == edited)
    state = created
    try planner.undo(receipt, in: &state, now: now)
    #expect(state.tasks.isEmpty)
    #expect(state.sourceHistory.last?["operation"] == .string("undo"))
}

@Test func imageOriginWithoutConfidenceRequiresTitleConfirmationForNativeAndHostedReaders() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    let text = "Họp nhóm 2030-01-05 09:00 60 min"
    let vision = try planner.read(text, name: "synthetic.png", ocr: ["text": .string(text)], now: now)
    let textRead = try planner.read(text, now: now)
    let hosted = try planner.reviewImageRows(textRead.rows)
    for rows in [vision.rows, hosted] {
        var state = CalendarState()
        try state.stageSource(PreparedSource(label: "Synthetic image marker", rows: rows), now: now)
        #expect(try planner.refresh(&state, now: now).added == 0)
        let row = try #require(state.importQueue.first?.rows.first)
        #expect(try planner.question(row)?.first == "title")
        #expect(row["ocrReview"]?.object?["title"]?.object?["confidence"] == .null)
        state.importQueue[0].rows[0] = try planner.confirmedField("title", value: .string("Họp nhóm"), for: row)
        #expect(try planner.refresh(&state, now: now).added == 1)
    }
}

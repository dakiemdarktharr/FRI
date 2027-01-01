import Foundation
import Testing
@testable import FRICore

@Test func refreshPersistsSourcesAndReservesFixedPlansBeforeAssignmentWork() throws {
    let planner = try SourcePlanner()
    let now = try #require(CalendarClock.date("2030-06-05"))
    var state = CalendarState()
    let assignment = try planner.read(#"[{"title":"Essay","kind":"task","dueDate":"2030-06-06","dueTime":"11:00","effortMinutes":60,"leadDays":1}]"#)
    let fixed = try planner.read("title,kind,date,time,duration\nClass,schedule,2030-06-06,09:00,60\nClash,schedule,2030-06-06,09:30,15\nPast,schedule,2020-01-01,09:30,10", name: "plans.csv")
    try state.stageSource(PreparedSource(label: "Assignments", rows: assignment.rows))
    try state.stageSource(PreparedSource(label: "Classes", rows: fixed.rows))
    state = try CalendarBackup.read(CalendarBackup.export(state))
    #expect(state.tasks.isEmpty)
    #expect(state.importQueue.count == 2)
    let result = try planner.refresh(&state, now: now)
    #expect(result.added == 3 && result.held == 1 && result.skipped == 1)
    #expect(state.sourceLibrary.count == 2)
    #expect(state.tasks.first { $0.title == "Class" }?.time == "09:00")
    #expect(state.tasks.contains { $0.assignmentKey != nil })
    #expect(state.importQueue.first?.rows.first?["title"] == .string("Clash"))
    let retry = try planner.refresh(&state, now: now)
    #expect(retry.added == 0 && retry.held == 1)
    state.importQueue[0].rows[0]["time"] = .string("16:00")
    #expect(try planner.refresh(&state, now: now).added == 1)
    try state.stageSource(PreparedSource(label: "Classes again", rows: fixed.rows))
    #expect(try planner.refresh(&state, now: now).skipped >= 2)
}

@Test func stagingAndRefreshingAReadInOneTransactionAddsValidRowsAndRetainsQuestions() throws {
    let planner = try SourcePlanner()
    var state = CalendarState()
    let source = try planner.read(#"[{"title":"Robotics","kind":"schedule","date":"2030-02-11","time":"08:00","duration":60},{"title":"Design Studio","kind":"schedule","time":"10:30","duration":90}]"#)
    #expect(source.rows.count == 2)
    #expect(try planner.question(source.rows[1])?.first == "date")
    try state.stageSource(PreparedSource(label: "Study schedule", rows: source.rows, links: ["https://example.test/schedules"]))

    let first = try planner.refresh(&state, now: #require(CalendarClock.date("2030-02-01")))
    #expect(first.added == 1 && first.held == 1 && first.skipped == 0)
    #expect(state.tasks.map(\.title) == ["Robotics"])
    #expect(state.sourceLibrary.first?.links == ["https://example.test/schedules"])
    #expect(state.importQueue.count == 1 && state.importQueue[0].rows.count == 1)

    state.importQueue[0].rows[0]["date"] = .string("2030-02-12")
    let answered = try planner.refresh(&state, now: #require(CalendarClock.date("2030-02-01")))
    #expect(answered.added == 1 && answered.held == 0 && answered.skipped == 0)
    #expect(state.tasks.map(\.title).sorted() == ["Design Studio", "Robotics"])
    #expect(state.importQueue.isEmpty)
    #expect(try planner.refresh(&state, now: #require(CalendarClock.date("2030-02-01"))).added == 0)
}

@Test func skippingALessonTheSourceIsUnsureAboutKeepsIt() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-02"))
    func export(_ stamp: String, _ extra: String = "") throws -> PreparedSource {
        let text = "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:w\nDTSTAMP:\(stamp)T000000Z\nSUMMARY:Class\nDTSTART:20300107T090000\nDTEND:20300107T100000\nRRULE:FREQ=WEEKLY;COUNT=3\nEND:VEVENT\n\(extra)END:VCALENDAR"
        return PreparedSource(label: "Class", rows: try planner.read(text, name: "class.ics", now: now).rows)
    }
    var state = CalendarState()
    try state.stageSource(export("20300101"))
    _ = try planner.refresh(&state, now: now)
    let days = ["2030-01-07", "2030-01-14", "2030-01-21"]
    #expect(state.tasks.map(\.date).sorted() == days)
    try state.stageSource(export("20300102", "BEGIN:VEVENT\nUID:w\nDTSTAMP:20300102T000000Z\nRECURRENCE-ID:20300114T090000\nSTATUS:TENTATIVE\nSUMMARY:Class\nDTSTART:20300114T090000\nDTEND:20300114T100000\nEND:VEVENT\n"))
    _ = try planner.refresh(&state, now: now)
    let batch = try #require(state.importQueue.first)
    let row = try #require(batch.rows.first { (try? planner.question($0))?.first == "operation" })
    try planner.skip(row, batchID: batch.id, in: &state, now: now)
    #expect(state.importQueue.isEmpty)
    #expect(state.tasks.map(\.date).sorted() == days)
}

@Test func calendarReaderAndQuestionsUseDesktopSemantics() throws {
    let planner = try SourcePlanner()
    let date = try #require(CalendarClock.local.date(byAdding: .day, value: 5, to: .now))
    let stamp = CalendarClock.day(date).replacingOccurrences(of: "-", with: "")
    let result = try planner.read("""
    BEGIN:VCALENDAR
    VERSION:2.0
    BEGIN:VEVENT
    UID:fri-recurrence
    DTSTART:\(stamp)T090000
    DTEND:\(stamp)T093000
    RRULE:FREQ=DAILY;COUNT=3
    SUMMARY:Vật lý
    END:VEVENT
    END:VCALENDAR
    """, name: "course.ics")
    #expect(result.rows.count == 3)
    #expect(result.rows.allSatisfy { $0["title"] == .string("Vật lý") })
    let missing = try #require(planner.read("Read chapter 09:15").rows.first)
    #expect(try planner.question(missing)?.first == "date")
}

@Test func docxReaderExtractsCalendarTextAndPastRecordsStayOut() throws {
    let document = try #require(Data(base64Encoded: "UEsDBBQAAAAIACSzeF3rp3bIfgAAAKAAAAARAAAAd29yZC9kb2N1bWVudC54bWw1zkEKwyAUBNCrSPapP2kTqFgXvYkYawS/X9Rie/vGQDcPhpnFyCY2Mm+0sbIPhlhEewx7rUlwXsxuUZcLJRuP7kUZdT1idrxR3lImY0vx0WHgM8DKUfs4KNlE6uROVU9PgdyXzXCdRljHaWFwFwDstjD0UfI+6ubTdPr/pH5QSwECFAMUAAAACAAks3hd66d2yH4AAACgAAAAEQAAAAAAAAAAAAAAgAEAAAAAd29yZC9kb2N1bWVudC54bWxQSwUGAAAAAAEAAQA/AAAArQAAAAAA"))
    let planner = try SourcePlanner()
    let text = try planner.documentText(document)
    #expect(text.contains("Biology"))
    let row = try #require(planner.read(text, name: "course.docx").rows.first)
    #expect(try planner.question(row) == nil)
    #expect(try !planner.past(row, now: #require(CalendarClock.date("2031-06-14"))))
    #expect(try planner.past(row, now: #require(CalendarClock.date("2031-06-16"))))
}

@Test func calendarLimitPreservesLessonsBeyondTheLastRow() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    let padding = (0..<499).map { "BEGIN:VEVENT\nUID:pad\($0)\nSUMMARY:Other\nDTSTART:20300106T100000\nDURATION:PT1H\nEND:VEVENT\n" }.joined()
    let text = "BEGIN:VCALENDAR\nVERSION:2.0\n\(padding)BEGIN:VEVENT\nUID:class\nSUMMARY:Class\nDTSTART:20300107T100000\nDURATION:PT1H\nRRULE:FREQ=WEEKLY;COUNT=2\nEND:VEVENT\nEND:VCALENDAR"
    let read = try planner.read(text, name: "class.ics", now: now)
    #expect(read.rows.count == 500)
    let last = try #require(read.rows.last)
    #expect(last["sourceUid"] == .string("class"))
    #expect(last["sourceRangeUntil"] == last["sourceOccurrenceStart"])
    #expect(!read.warnings.isEmpty)
}

@Test func combinedFilesLimitTheLastSeriesBeforePastRowsAreRemoved() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-01"))
    let old = try planner.read("Old 2028-01-01 10:00 60 min", name: "a.txt", now: now)
    let past = try #require(old.rows.first)
    let text = "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:n\nSUMMARY:Class\nDTSTART:20300102T100000\nDURATION:PT1H\nRRULE:FREQ=DAILY;COUNT=3\nEND:VEVENT\nEND:VCALENDAR"
    let series = try planner.read(text, name: "n.ics", now: now)
    #expect(series.rows.count == 3)
    let rows = try planner.limitedRows(Array(repeating: past, count: 499) + series.rows)
        .map { try planner.normalized($0) }
    let future = try rows.filter { try !planner.past($0, now: now) }
    #expect(future.count == 1)
    let first = try #require(future.first)
    #expect(first["sourceOccurrenceStart"] != nil)
    #expect(first["sourceRangeUntil"] == first["sourceOccurrenceStart"])
}

@Test func skippingACompleteLessonKeepsItWhenApplyingTheRestOfTheSeries() throws {
    let planner = try SourcePlanner(), now = try #require(CalendarClock.date("2030-01-02"))
    func series(_ title: String, _ version: Int) throws -> PreparedSource {
        let text = "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:weekly\nSEQUENCE:\(version)\nSUMMARY:\(title)\nDTSTART:20300107T090000\nDURATION:PT1H\nRRULE:FREQ=WEEKLY;COUNT=3\nEND:VEVENT\nEND:VCALENDAR"
        return PreparedSource(label: "Class", rows: try planner.read(text, name: "class.ics", now: now).rows)
    }
    var state = CalendarState()
    try state.stageSource(series("Class", 1))
    _ = try planner.refresh(&state, now: now)
    let original = try #require(state.tasks.first { $0.date == "2030-01-14" })
    try state.stageSource(series("Revised", 2))
    _ = try planner.refresh(&state, now: now)
    let batch = try #require(state.importQueue.first)
    let row = try #require(batch.rows.first { $0["date"]?.string == original.date })
    #expect(try planner.question(row) == nil)
    try planner.skip(row, batchID: batch.id, in: &state, now: now)
    let preview = try planner.preview(state, batchID: batch.id, now: now)
    let proposal = try #require(preview.proposals.first)
    try planner.apply(proposal, batchID: batch.id, to: &state, now: now)
    #expect(state.tasks.first { $0.id == original.id }?.title == "Class")
    #expect(state.tasks.filter { $0.title == "Revised" }.map(\.date).sorted() == ["2030-01-07", "2030-01-21"])
    #expect(state.tasks.count == 3)
    #expect(state.importQueue.isEmpty)
}

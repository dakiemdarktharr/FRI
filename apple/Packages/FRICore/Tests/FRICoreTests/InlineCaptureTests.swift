import XCTest
@testable import FRICore

@MainActor final class InlineCaptureTests: XCTestCase {
    func testSharedRecognizerDoesNotAnchorHistoricalRelativeDateToToday() async throws {
        let reader = try InlineCaptureRecognition()
        let item = try XCTUnwrap(reader.analyze("hay đổi sang thứ 2 làm tiếp bài này"))
        XCTAssertEqual(item.date, "")
        XCTAssertEqual(item.time, "")
        XCTAssertTrue(item.requiresNewConfirmation)
        XCTAssertTrue(item.relativeDateUnresolved)
        XCTAssertNil(reader.analyze("Không có lịch hẹn ngày mai."))
    }
    func testDuplicateAndOverlapUseCurrentState() async throws {
        let reader = try InlineCaptureRecognition()
        let proposal = try XCTUnwrap(reader.analyze("Hẹn họp nhóm ngày 07/12/2026 lúc 14h30"))
        XCTAssertEqual(proposal.title,"họp nhóm")
        XCTAssertEqual(proposal.date,"2026-12-07")
        XCTAssertEqual(proposal.time,"14:30")
        var state = CalendarState(), item = proposal.appointment
        let id = try InlineCaptureSave.append(item,to:&state,proposal:proposal,confirmNew:false,allowOverlap:false)
        item.id = UUID().uuidString
        XCTAssertEqual(try InlineCaptureSave.append(item,to:&state,proposal:proposal,confirmNew:false,allowOverlap:false),id)
        XCTAssertEqual(state.tasks.count,1)
        item.title="Một lịch khác"
        XCTAssertThrowsError(try InlineCaptureSave.append(item,to:&state,proposal:proposal,confirmNew:false,allowOverlap:false))
        _ = try InlineCaptureSave.append(item,to:&state,proposal:proposal,confirmNew:false,allowOverlap:true)
        XCTAssertEqual(state.tasks.count,2)
    }
    func testFreshEditorOnlyAndRawUnicodeRange() async throws {
        let reader=try InlineCaptureRecognition(),epoch=Date(timeIntervalSince1970:1000)
        XCTAssertNil(reader.observeEdit("",controlID:"editor",caret:0,now:epoch))
        let prefix="👋 Chào bạn!\n",clause="Hẹn họp thiết kế ngày 09/12/2026 lúc 15h30".decomposedStringWithCanonicalMapping,text=prefix+clause
        XCTAssertNil(reader.observeEdit(text,controlID:"editor",caret:text.utf16.count,now:epoch.addingTimeInterval(0.1)))
        let item=try XCTUnwrap(reader.observeEdit(text,controlID:"editor",caret:text.utf16.count,now:epoch.addingTimeInterval(1)))
        XCTAssertEqual(item.text,clause);XCTAssertEqual(item.sourceSpan?.start,prefix.utf16.count);XCTAssertEqual(item.sourceSpan?.end,text.utf16.count)
        XCTAssertEqual(item.date,"2026-12-09");XCTAssertEqual(item.time,"15:30")
        XCTAssertNil(reader.observeEdit(text,controlID:"different-editor",caret:text.utf16.count,now:epoch.addingTimeInterval(2)))
    }
    func testNewChatDraftPrefillsRelativeDateAndExplainsTypo() async throws {
        let reader=try InlineCaptureRecognition(),epoch=Date(timeIntervalSince1970:1796299200)
        XCTAssertNil(reader.observeEdit("",controlID:"chat",caret:0,now:epoch))
        let text="ngày mai 10:00 hợp nhé"
        XCTAssertNil(reader.observeEdit(text,controlID:"chat",caret:text.utf16.count,now:epoch.addingTimeInterval(0.1)))
        let item=try XCTUnwrap(reader.observeEdit(text,controlID:"chat",caret:text.utf16.count,now:epoch.addingTimeInterval(1)))
        XCTAssertEqual(item.title,"Họp");XCTAssertEqual(item.time,"10:00");XCTAssertFalse(item.date.isEmpty)
        XCTAssertEqual(item.dateBasis,"draft-observed");XCTAssertEqual(item.interpretationNotes?.count,2)
        XCTAssertEqual(item.text,text);XCTAssertNil(reader.analyze("ngày mai 10:00 không họp nhé"))
    }
}

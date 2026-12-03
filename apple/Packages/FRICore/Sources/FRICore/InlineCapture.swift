import Foundation
import JavaScriptCore

public struct InlineCaptureProposal: Codable, Sendable {
    public struct Span: Codable, Sendable { public let start: Int; public let end: Int }
    public let text: String
    public let title: String
    public let date: String
    public let time: String
    public let duration: Int
    public let requiresNewConfirmation: Bool
    public let relativeDateUnresolved: Bool
    public let language: String
    public let span: Span
    public let sourceSpan: Span?
    public let dateBasis: String?
    public let interpretationNotes: [String]?
    public var appointment: Appointment {
        var item = Appointment()
        item.title = title; item.date = date; item.time = time
        item.duration = duration; item.kind = "schedule"
        return item
    }
}

/// Same local parser as desktop/web. One instance belongs to one serial executor.
@MainActor public final class InlineCaptureRecognition {
    private let context: JSContext
    public init() throws {
        guard let js = JSContext() else { throw SourceFailure("Day không khởi động được.") }
        context = js
        js.evaluateScript("var window = globalThis;")
        for name in ["source-intent", "inline-capture"] {
            guard let url = Bundle.module.url(forResource: name, withExtension: "cjs") else { throw SourceFailure("Thiếu bộ nhận diện Day.") }
            js.evaluateScript(try String(contentsOf: url, encoding: .utf8), withSourceURL: url)
            if js.exception != nil { throw SourceFailure("Bộ nhận diện Day không hợp lệ.") }
        }
    }
    public func analyze(_ text: String) -> InlineCaptureProposal? {
        guard text.utf16.count <= 1200,
              let value = context.objectForKeyedSubscript("FriInlineCapture")?.invokeMethod("analyze", withArguments: [text]),
              value.isObject, let fields = value.toDictionary(),
              let data = try? JSONSerialization.data(withJSONObject: fields) else { return nil }
        return try? JSONDecoder().decode(InlineCaptureProposal.self, from: data)
    }
    public func resetEditing() { context.evaluateScript("globalThis.friEditTracker = FriInlineCapture.createEditTracker({delay:300});") }
    public func observeEdit(_ text: String, controlID: String, caret: Int, now: Date = Date()) -> InlineCaptureProposal? {
        guard text.utf16.count <= 12000 else { resetEditing(); return nil }
        if context.objectForKeyedSubscript("friEditTracker")?.isUndefined != false { resetEditing() }
        let sample: [String:Any] = ["text":text,"controlId":controlID,"caret":caret,"editable":true]
        guard let value=context.objectForKeyedSubscript("friEditTracker")?.invokeMethod("observe",withArguments:[sample,now.timeIntervalSince1970*1000]),
              value.isObject, let fields=value.toDictionary(), let data=try? JSONSerialization.data(withJSONObject:fields) else { return nil }
        return try? JSONDecoder().decode(InlineCaptureProposal.self,from:data)
    }
}

public enum InlineCaptureSave {
    /// Invoke inside CalendarStore.update so deduplication and overlap use latest state.
    @discardableResult public static func append(_ item: Appointment, to state: inout CalendarState,
        proposal: InlineCaptureProposal, confirmNew: Bool, allowOverlap: Bool) throws -> String {
        guard !proposal.requiresNewConfirmation || confirmNew else { throw SourceFailure("Đoạn này nói đổi lịch. Xác nhận tạo lịch mới để tiếp tục.") }
        guard item.title.count <= 160, item.duration >= 5 else { throw CalendarError.invalidAppointment }
        try item.validate()
        let fold: (String) -> String = { $0.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "vi_VN")).trimmingCharacters(in: .whitespacesAndNewlines) }
        if let duplicate = state.tasks.first(where: { fold($0.title) == fold(item.title) && $0.date == item.date && $0.time == item.time }) { return duplicate.id }
        if !allowOverlap, let overlap = item.conflict(in: state.tasks) { throw CalendarError.overlap(overlap.title) }
        state.tasks.append(item)
        state.finished.removeAll { $0.string == item.date }
        return item.id
    }
}

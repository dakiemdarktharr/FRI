import Foundation
import JavaScriptCore

public typealias SourceRow = [String: JSONValue]

public struct PreparedSource: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var label: String
    public var rows: [SourceRow]
    public var links: [String]?
    public var status: String?
    public var settings: SourceRow?
    public var warnings: [String]?
    // Written by the web and desktop calendars. A backup is refused when a
    // field cannot be kept, so these have to survive the round trip.
    public var scope: String?
    public var sourceTimestamp: JSONValue?
    public var localSources: Int?
    public var modelCalls: Int?

    public init(label: String, rows: [SourceRow], links: [String] = [], warnings: [String] = []) {
        let batchID = UUID().uuidString
        id = batchID
        self.label = label
        self.rows = rows.enumerated().map { index, entry in
            var row = entry
            if row["sourceKey"]?.string?.isEmpty != false { row["sourceKey"] = .string("inbox-\(batchID)-\(index)") }
            return row
        }
        settings = ["workStart": .number(540), "workEnd": .number(1080), "sessionMinutes": .number(60), "breakMinutes": .number(10)]
        status = "ready"
        self.links = links
        self.warnings = warnings
    }
}

public struct SavedSource: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var label: String
    public var links: [String]?
    public var scope: String?
    public var readAt: Double?
}

public struct SourceRead: Decodable, Sendable {
    public var rows: [SourceRow]
    public var warnings: [String]
    /// In-memory review image only. It is never placed into CalendarState/cache.
    public var previewImage: Data?
    public init(rows: [SourceRow] = [], warnings: [String] = [], previewImage: Data? = nil) {
        self.rows = rows
        self.warnings = warnings
        self.previewImage = previewImage
    }
}

/// Proposals retain the complete shared-core receipt, including stale-state
/// fingerprints. The native view only renders it; it never rebuilds a mutation.
public struct SourcePreview: Decodable, Sendable {
    public var createRows: [SourceRow]
    public var proposals: [SourceRow]
    public var observations: [SourceRow]
    public var held: [SourceRow]
    public var skipped: [SourceRow]
}

public struct SourceFailure: LocalizedError {
    public var errorDescription: String? { reason }
    public let reason: String
    public init(_ reason: String) { self.reason = reason }
}

/// Calls only bundled calendar logic. Source text is a JS argument, never executable script.
public final class SourcePlanner {
    private let context: JSContext

    public init() throws {
        guard let js = JSContext() else { throw SourceFailure("Calendar reader unavailable.") }
        context = js
        js.evaluateScript("var window = globalThis;")
        try load("source-intent", ext: "cjs")
        try load("import-plan", ext: "cjs")
        try load("inbox", ext: "cjs")
        try load("source-lifecycle", ext: "cjs")
        try load("source-actions", ext: "cjs")
    }

    private func load(_ name: String, ext: String) throws {
        guard let url = Bundle.module.url(forResource: name, withExtension: ext) else {
            throw SourceFailure("Missing calendar reader: " + name)
        }
        context.evaluateScript(try String(contentsOf: url, encoding: .utf8), withSourceURL: url)
        try check()
    }

    public func documentText(_ bytes: Data) throws -> String {
        guard bytes.count <= 8 * 1024 * 1024 else { throw SourceFailure("Choose a document under 8 MB.") }
        try load("document-reader", ext: "js")
        // Pass file bytes across the Objective-C bridge as one bounded string.
        let xml: String = try call("FriDocument", "documentXML", [bytes.base64EncodedString()], as: String.self)
        let collector = WordText()
        let parser = XMLParser(data: Data(xml.utf8))
        parser.shouldResolveExternalEntities = false
        parser.delegate = collector
        guard parser.parse() else { throw SourceFailure("Invalid Word document XML.") }
        return collector.text
    }

    private func check() throws {
        if let exception = context.exception {
            let message = exception.toString() ?? "Could not read this source."
            context.exception = nil
            throw SourceFailure(message)
        }
    }

    private func call<T: Decodable>(_ object: String, _ method: String, _ args: [Any], as type: T.Type) throws -> T {
        let result = context.objectForKeyedSubscript(object)?.invokeMethod(method, withArguments: args)
        try check()
        guard let result else { throw SourceFailure("No result from the source reader.") }
        let json = context.objectForKeyedSubscript("JSON")?.invokeMethod("stringify", withArguments: [result])?.toString()
        try check()
        guard let json else { throw SourceFailure("Invalid source record.") }
        return try JSONDecoder().decode(type, from: Data(json.utf8))
    }

    private func argument<T: Encodable>(_ value: T) throws -> Any {
        try JSONSerialization.jsonObject(with: JSONEncoder().encode(value), options: .fragmentsAllowed)
    }

    public func read(_ text: String, name: String = "", sourceScope: String? = nil,
                     sourceTimestamp: Date? = nil, ocr: SourceRow? = nil, now: Date = .now) throws -> SourceRead {
        if text.trimmingCharacters(in: .whitespacesAndNewlines).uppercased().hasPrefix("BEGIN:VCALENDAR") {
            struct CalendarResult: Decodable { var events: [SourceRow]; var warnings: [String] }
            try load("calendar-reader", ext: "js")
            let parsed = try call("FriCalendarSource", "parseCalendar", [text,
                ["sourceScope": sourceScope ?? (name.isEmpty ? "calendar:pasted" : "file:" + name),
                 "from": now.timeIntervalSince1970 * 1000, "maxRows": 500]], as: CalendarResult.self)
            let rows: [SourceRow]
            if ocr == nil { rows = parsed.events }
            else { rows = try reviewImageRows(parsed.events, text: text) }
            return SourceRead(rows: rows, warnings: parsed.warnings)
        }
        if name.lowercased().hasSuffix(".ics") { throw SourceFailure("Invalid calendar file.") }
        // Relative dates need an explicitly supplied source timestamp. Never
        // substitute the time the import happened for when the message was sent.
        var options: [String: Any] = [:]
        if let sourceTimestamp { options["sourceTimestamp"] = sourceTimestamp.timeIntervalSince1970 * 1000 }
        if let ocr { options["ocr"] = try argument(ocr) }
        var result = try call("FriInbox", "parse", [text, name, options], as: SourceRead.self)
        if result.rows.isEmpty && name.isEmpty {
            result.rows = try call("FriImport", "plain", [text], as: [SourceRow].self)
            if ocr != nil { result.rows = try reviewImageRows(result.rows, text: text) }
        }
        return result
    }

    public func reviewImageRows(_ rows: [SourceRow], text: String = "") throws -> [SourceRow] {
        // No synthetic confidence number: an explicit image marker alone is
        // enough to require name confirmation, including hosted extraction.
        try call("FriSourceIntent", "withOcrEvidence", [argument(rows), ["text": text]], as: [SourceRow].self)
    }

    public func structuredEvents(_ text: String, sourceScope: String) throws -> SourceRead {
        try load("native-source", ext: "cjs")
        return try call("FriNativeSource", "structuredEvents", [text, ["sourceScope": sourceScope]], as: SourceRead.self)
    }

    public func eventKit(_ rows: [SourceRow]) throws -> SourceRead {
        try load("native-source", ext: "cjs")
        return try call("FriNativeSource", "eventKit", [argument(rows)], as: SourceRead.self)
    }

    // Several individually complete files may exceed the cap together. Preserve
    // event boundaries and narrow the last series before filtering past rows.
    public func limitedRows(_ rows: [SourceRow]) throws -> [SourceRow] {
        guard rows.count > 500 else { return rows }
        return try call("FriImport", "limitRows", [argument(rows), 500], as: [SourceRow].self)
    }

    public func normalized(_ row: SourceRow, userDecision: Bool = false) throws -> SourceRow {
        try call("FriImport", "normalize", [argument(row), ["userDecision": userDecision]], as: SourceRow.self)
    }

    /// A time or length the user gave ends an all-day plan.
    public static func clearAllDayIfTimed(_ row: SourceRow) -> SourceRow {
        let time = row["time"]?.string ?? "", duration = row["duration"]?.number ?? 0
        guard row["allDay"]?.bool == true,
              (!time.isEmpty && time != "00:00") || (duration > 0 && duration != 1440) else { return row }
        var result = row
        result["allDay"] = .bool(false)
        return result
    }

    public func question(_ row: SourceRow) throws -> [String]? {
        try call("FriImport", "missing", [argument(row)], as: [String]?.self)
    }

    public func past(_ row: SourceRow, now: Date = .now) throws -> Bool {
        try call("FriImport", "past", [argument(row), now.timeIntervalSince1970 * 1000], as: Bool.self)
    }

    public func refresh(_ state: inout CalendarState, now: Date = .now) throws -> (added: Int, held: Int, skipped: Int) {
        try mutate(&state, input: ["action": .string("prepare")], now: now)
        let result = state.sourceLastResult ?? [:]
        return (Int(result["added"]?.number ?? 0), Int(result["held"]?.number ?? 0), Int(result["skipped"]?.number ?? 0))
    }

    public func preview(_ state: CalendarState, batchID: String, now: Date = .now) throws -> SourcePreview {
        guard let batch = state.importQueue.first(where: { $0.id == batchID }) else { throw SourceFailure("This source changed. Reopen it.") }
        let rows = try batch.rows.map { try normalized($0, userDecision: true) }
        return try call("FriSourceLifecycle", "preview", [argument(rows), argument(state.tasks),
            ["history": argument(state.sourceHistory), "now": now.timeIntervalSince1970 * 1000]], as: SourcePreview.self)
    }

    public func apply(_ proposal: SourceRow, batchID: String, to state: inout CalendarState,
                      allowManualOverwrite: Bool = false, allowConflicts: Bool = false,
                      allowSourceRevision: Bool = false, now: Date = .now) throws {
        try mutate(&state, input: ["action": .string("apply"), "batchId": .string(batchID),
            "proposal": .object(proposal), "allowManualOverwrite": .bool(allowManualOverwrite),
            "allowConflicts": .bool(allowConflicts), "allowSourceRevision": .bool(allowSourceRevision)], now: now)
    }

    public func undo(_ receiptID: String, in state: inout CalendarState, allowConflicts: Bool = false, now: Date = .now) throws {
        try mutate(&state, input: ["action": .string("undo"), "receiptId": .string(receiptID),
            "allowConflicts": .bool(allowConflicts)], now: now)
    }

    public func confirmedOperation(_ operation: String, for row: SourceRow, now: Date = .now) throws -> SourceRow {
        guard ["create", "update", "cancel", "ignore"].contains(operation) else { throw SourceFailure("Choose a source operation.") }
        let hash = try call("FriImport", "hash", [row["evidence"]?.string ?? ""], as: String.self)
        var result = row
        result["operation"] = .string(operation)
        result["operationDecision"] = .object(["operation": .string(operation), "evidenceHash": .string(hash),
            "at": .number(now.timeIntervalSince1970 * 1000)])
        return try normalized(result, userDecision: true)
    }

    /// A complete series uses an absent occurrence to signal deletion. Keep the explicit
    /// skip with the revision even when the lesson has no open questions.
    public func skip(_ row: SourceRow, batchID: String, in state: inout CalendarState, now: Date = .now) throws {
        guard let i = state.importQueue.firstIndex(where: { $0.id == batchID }), state.importQueue[i].rows.contains(row) else { return }
        let calendarEvent = row["seriesIdentity"]?.string?.hasPrefix("ics:") == true
        if try question(row)?.first == "operation" || row["sourceSeriesComplete"]?.bool == true || calendarEvent {
            try decide("ignore", row: row, batchID: batchID, in: &state, now: now)
            _ = try refresh(&state, now: now)
            return
        }
        state.importQueue[i].rows.removeAll { $0 == row }
        if state.importQueue[i].rows.isEmpty { state.importQueue.remove(at: i) }
    }

    public func confirmedField(_ field: String, value: JSONValue, for row: SourceRow) throws -> SourceRow {
        try call("FriImport", "confirmField", [argument(row), field, argument(value)], as: SourceRow.self)
    }

    public func decide(_ operation: String, row: SourceRow, batchID: String, in state: inout CalendarState, now: Date = .now) throws {
        let hash = try call("FriImport", "hash", [row["evidence"]?.string ?? ""], as: String.self)
        try mutate(&state, input: ["action": .string("decide"), "batchId": .string(batchID),
            "sourceKey": row["sourceKey"] ?? .string(""), "operation": .string(operation), "evidenceHash": .string(hash)], now: now)
    }

    private func mutate(_ state: inout CalendarState, input: SourceRow, now: Date) throws {
        let next = try call("FriSourceActions", "mutate", [argument(state), argument(input),
            ["now": now.timeIntervalSince1970 * 1000]], as: CalendarState.self)
        try next.validate()
        state = next
    }
}

public extension CalendarState {
    mutating func stageSource(_ batch: PreparedSource, now: Date = .now) throws {
        guard !batch.rows.isEmpty, batch.rows.count <= 500,
              importQueue.reduce(batch.rows.count, { $0 + $1.rows.count }) <= 1000 else {
            throw SourceFailure("Prepare 1–500 plans per source and refresh before accumulating over 1,000 plans.")
        }
        importQueue.append(batch)
        sourceLibrary.insert(SavedSource(id: batch.id, label: batch.label, links: batch.links, readAt: now.timeIntervalSince1970 * 1000), at: 0)
        sourceLibrary = Array(sourceLibrary.prefix(100))
    }
}

private final class WordText: NSObject, XMLParserDelegate {
    var text = ""
    private var inText = false
    func parser(_ parser: XMLParser, didStartElement elementName: String, namespaceURI: String?, qualifiedName qName: String?, attributes: [String: String]) {
        inText = elementName == "w:t"
    }
    func parser(_ parser: XMLParser, foundCharacters string: String) { if inText { text += string } }
    func parser(_ parser: XMLParser, didEndElement elementName: String, namespaceURI: String?, qualifiedName qName: String?) {
        inText = false
        if elementName == "w:p" { text += "\n" }
    }
}

import Foundation

public enum CalendarError: LocalizedError, Sendable {
    case invalidBackup, invalidDate, invalidAppointment, invalidRange
    case missingAppointment, unavailableStore, damagedStore, changedSinceUndo
    case overlap(String)

    public var errorDescription: String? {
        switch self {
        case .invalidBackup: "Choose a valid FRI calendar backup."
        case .invalidDate: "Choose an existing calendar date."
        case .invalidAppointment: "Check the name, time and duration. Appointments must end by midnight."
        case .invalidRange: "Choose valid times within one day."
        case .missingAppointment: "This appointment was deleted."
        case .unavailableStore: "FRI could not open secure calendar storage."
        case .damagedStore: "FRI could not read this calendar. Your data was kept."
        case .changedSinceUndo: "The calendar changed. Undo would replace newer edits."
        case .overlap(let title): "This time overlaps “\(title)”. Choose a different time."
        }
    }
}

public enum JSONValue: Codable, Hashable, Sendable {
    case string(String), number(Double), bool(Bool), array([Self]), object([String: Self]), null

    public init(from decoder: any Decoder) throws {
        let value = try decoder.singleValueContainer()
        if value.decodeNil() { self = .null }
        else if let bool = try? value.decode(Bool.self) { self = .bool(bool) }
        else if let number = try? value.decode(Double.self) { self = .number(number) }
        else if let string = try? value.decode(String.self) { self = .string(string) }
        else if let items = try? value.decode([Self].self) { self = .array(items) }
        else { self = .object(try value.decode([String: Self].self)) }
    }

    public func encode(to encoder: any Encoder) throws {
        var value = encoder.singleValueContainer()
        switch self {
        case .string(let string): try value.encode(string)
        case .number(let number): try value.encode(number)
        case .bool(let bool): try value.encode(bool)
        case .array(let items): try value.encode(items)
        case .object(let items): try value.encode(items)
        case .null: try value.encodeNil()
        }
    }

    public var string: String? { if case .string(let value) = self { value } else { nil } }
    public var bool: Bool? { if case .bool(let value) = self { value } else { nil } }
    public var number: Double? { if case .number(let value) = self { value } else { nil } }
    public var array: [Self]? { if case .array(let value) = self { value } else { nil } }
    public var object: [String: Self]? { if case .object(let value) = self { value } else { nil } }
}

public enum CalendarClock {
    public static var local: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .autoupdatingCurrent
        return calendar
    }

    public static func day(_ date: Date = .now, calendar: Calendar = local) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    public static func date(_ day: String, calendar: Calendar = local) -> Date? {
        guard day.utf8.count == 10,
              day.range(of: #"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"#, options: .regularExpression) != nil
        else { return nil }
        let parts = day.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3, parts[0] > 0,
              let date = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12)),
              Self.day(date, calendar: calendar) == day else { return nil }
        return date
    }

    public static func minutes(_ time: String) -> Int? {
        guard time.utf8.count == 5,
              time.range(of: #"^[0-9]{2}:[0-9]{2}$"#, options: .regularExpression) != nil,
              let hour = Int(time.prefix(2)), let minute = Int(time.suffix(2)),
              hour < 24, minute < 60 else { return nil }
        return hour * 60 + minute
    }

    public static func time(_ minutes: Int) -> String {
        String(format: "%02d:%02d", minutes / 60, minutes % 60)
    }
}

public struct Appointment: Codable, Identifiable, Equatable, Sendable {
    public var id: String = UUID().uuidString
    public var title = ""
    public var date = CalendarClock.day()
    public var time = ""
    public var duration = 0
    public var category = "Personal"
    public var location = ""
    public var notes = ""
    public var done = false
    public var kind: String?
    public var allDay: Bool?
    public var flexible: Bool?
    public var flexibleUntil: String?
    public var planningOrigin: String?
    public var sourceId: String?
    public var seriesKey: String?
    public var assignmentKey: String?
    public var dueDate: String?
    public var dueTime: String?
    public var sourceKey: String?
    public var sourceType: String?
    public var sourceLabel: String?
    // Preserve the shared source identity and revision through storage, backup,
    // widgets and manual edits. Dropping these fields turns a re-read into a copy.
    public var sourceScope: String?
    public var sourceUid: String?
    public var recurrenceId: String?
    public var eventIdentity: String?
    public var seriesIdentity: String?
    public var sourceSequence: Int?
    public var sourceDtstamp: String?
    public var sourceSnapshotHash: String?
    public var sourcePart: Int?
    public var sourceTargetScope: String?
    public var operationId: String?
    public var sourceSeriesComplete: Bool?
    public var sourceRangeFrom: String?
    public var sourceRangeUntil: String?
    public var sourceOccurrenceStart: String?
    public var sourceBaseline: String?
    public var evidence: String?
    public var sourceTimestamp: JSONValue?
    public var targetTitle: String?
    public var targetDate: String?
    public var targetTime: String?
    public var targetId: String?
    public var clarification: String?
    public var fieldEvidence: JSONValue?
    public var operationDecision: JSONValue?
    public var ocrReview: JSONValue?
    public var fieldDecisions: JSONValue?

    public init() {}

    /// A local edit changes content, not the source baseline. The next feed
    /// update must be able to detect and review that manual edit.
    public mutating func retainSourceMetadata(from current: Self) {
        sourceKey = current.sourceKey; sourceId = current.sourceId
        sourceType = current.sourceType; sourceLabel = current.sourceLabel
        seriesKey = current.seriesKey; assignmentKey = current.assignmentKey
        sourceScope = current.sourceScope; sourceUid = current.sourceUid
        recurrenceId = current.recurrenceId; eventIdentity = current.eventIdentity
        seriesIdentity = current.seriesIdentity; sourceSequence = current.sourceSequence
        sourceDtstamp = current.sourceDtstamp; sourceSnapshotHash = current.sourceSnapshotHash
        sourcePart = current.sourcePart; sourceTargetScope = current.sourceTargetScope
        operationId = current.operationId; sourceSeriesComplete = current.sourceSeriesComplete
        sourceRangeFrom = current.sourceRangeFrom; sourceRangeUntil = current.sourceRangeUntil
        sourceOccurrenceStart = current.sourceOccurrenceStart; sourceBaseline = current.sourceBaseline
        evidence = current.evidence; sourceTimestamp = current.sourceTimestamp
        targetTitle = current.targetTitle; targetDate = current.targetDate
        targetTime = current.targetTime; targetId = current.targetId
        clarification = current.clarification; fieldEvidence = current.fieldEvidence
        operationDecision = current.operationDecision
        ocrReview = current.ocrReview; fieldDecisions = current.fieldDecisions
    }

    /// An all-day plan covers 00:00 to 24:00. The web and desktop calendars
    /// refuse a backup in which a plan with other times is still marked all-day.
    public mutating func clearAllDayIfTimed() {
        if allDay == true, time != "00:00" || duration != 1440 { allDay = false }
    }

    public var isDeadline: Bool { kind == "deadline" }

    public var endMinute: Int? { CalendarClock.minutes(time).map { $0 + duration } }

    public func validate(draft: Bool = false) throws {
        guard id.utf8.count <= 100,
              id.range(of: #"^[A-Za-z0-9_-]+$"#, options: .regularExpression) != nil,
              (draft || !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty),
              title.utf16.count <= 160, category.utf16.count <= 35,
              location.utf16.count <= 200, notes.utf16.count <= 2000,
              (0...1440).contains(duration), !isDeadline || duration == 0,
              draft || isDeadline || duration > 0,
              (draft && date.isEmpty) || CalendarClock.date(date) != nil,
              (draft && time.isEmpty) || (endMinute ?? 1441) <= 1440
        else { throw CalendarError.invalidAppointment }
    }

    public func conflict(in tasks: [Self]) -> Self? {
        guard let begin = CalendarClock.minutes(time), duration > 0, !isDeadline else { return nil }
        return tasks.first { task in
            guard task.id != id, task.date == date, !task.isDeadline, task.duration > 0,
                  let other = CalendarClock.minutes(task.time) else { return false }
            return begin < other + task.duration && other < begin + duration
        }
    }
}

public struct CalendarState: Codable, Equatable, Sendable {
    public var version = 1
    public var tasks: [Appointment] = []
    public var drafts: [Appointment] = []
    public var importCache: [SourceCacheEntry] = []
    public var importQueue: [PreparedSource] = []
    public var sourceLibrary: [SavedSource] = []
    public var sourceHistory: [SourceRow] = []
    public var sourceLastResult: SourceRow?
    public var tabs: [String] = []
    public var active = CalendarClock.day()
    public var settings: [String: JSONValue] = [:]
    public var widgets: [JSONValue] = [.string("upnext")]
    public var collections: [JSONValue] = []
    public var finished: [JSONValue] = []

    public init() {}

    /// Desktop stores a data URL; early Apple builds stored a bare JPEG payload.
    /// Prefer the legacy Apple photo when both keys exist, because those builds
    /// retained the old desktop value when the user selected a replacement.
    public var sidebarImageData: Data? {
        let limit = 4 * 1024 * 1024
        func decode(_ value: String) -> Data? {
            guard value.utf8.count <= ((limit + 2) / 3) * 4,
                  let data = Data(base64Encoded: value), !data.isEmpty, data.count <= limit else { return nil }
            return data
        }
        if let legacy = settings["appleSidebarImage"]?.string, let data = decode(legacy) { return data }
        guard let source = settings["image"]?.string,
              let comma = source.firstIndex(of: ","),
              ["data:image/png;base64", "data:image/jpeg;base64", "data:image/webp;base64"].contains(String(source[..<comma])) else { return nil }
        return decode(String(source[source.index(after: comma)...]))
    }

    /// Switch existing calendars to the approved opaque workspace once, while
    /// leaving calendar contents and later transparency choices untouched.
    @discardableResult
    public mutating func migrateWorkspaceAppearance() -> Bool {
        if case .number(1) = settings["workspaceAppearance"] { return false }
        settings["workspaceAppearance"] = .number(1)
        settings["glass"] = .bool(false)
        return true
    }

    private enum CodingKeys: CodingKey { case version, tasks, drafts, importCache, importQueue, sourceLibrary, sourceHistory, sourceLastResult, tabs, active, settings, widgets, collections, finished }

    public init(from decoder: any Decoder) throws {
        self.init()
        let values = try decoder.container(keyedBy: CodingKeys.self)
        version = try values.decode(Int.self, forKey: .version)
        tasks = try values.decode([Appointment].self, forKey: .tasks)
        drafts = try values.decodeIfPresent([Appointment].self, forKey: .drafts) ?? []
        importCache = try values.decodeIfPresent([SourceCacheEntry].self, forKey: .importCache) ?? []
        importQueue = try values.decodeIfPresent([PreparedSource].self, forKey: .importQueue) ?? []
        sourceLibrary = try values.decodeIfPresent([SavedSource].self, forKey: .sourceLibrary) ?? []
        sourceHistory = try values.decodeIfPresent([SourceRow].self, forKey: .sourceHistory) ?? []
        sourceLastResult = try values.decodeIfPresent(SourceRow.self, forKey: .sourceLastResult)
        tabs = try values.decodeIfPresent([String].self, forKey: .tabs) ?? []
        active = try values.decodeIfPresent(String.self, forKey: .active) ?? CalendarClock.day()
        settings = try values.decodeIfPresent([String: JSONValue].self, forKey: .settings) ?? [:]
        widgets = try values.decodeIfPresent([JSONValue].self, forKey: .widgets) ?? [.string("upnext")]
        collections = try values.decodeIfPresent([JSONValue].self, forKey: .collections) ?? []
        finished = try values.decodeIfPresent([JSONValue].self, forKey: .finished) ?? []
    }

    public func validate() throws {
        guard version == 1, tasks.count <= 10_000, drafts.count <= 10_000,
              Set(tasks.map(\.id)).count == tasks.count,
              Set(drafts.map(\.id)).count == drafts.count,
              CalendarClock.date(active) != nil,
              tabs.allSatisfy({ CalendarClock.date($0) != nil }) else { throw CalendarError.invalidBackup }
        for task in tasks { try task.validate() }
        for draft in drafts { try draft.validate(draft: true) }
        guard try JSONEncoder().encode(self).count <= CalendarBackup.sizeLimit else { throw CalendarError.invalidBackup }
    }

    /// Update an existing draft before checking source identity for a new import.
    /// Source deduplication must not discard the user's clarification edits.
    public mutating func stageDrafts(_ incoming: [Appointment]) {
        for draft in incoming {
            if let index = drafts.firstIndex(where: { $0.id == draft.id }) {
                drafts[index] = draft
            } else if let key = draft.sourceKey, !key.isEmpty,
                      (tasks + drafts).contains(where: { $0.sourceKey == key }) {
                continue
            } else {
                drafts.append(draft)
            }
        }
    }

    public func tasks(on day: String) -> [Appointment] {
        tasks.filter { $0.date == day }.sorted { ($0.time, $0.id) < ($1.time, $1.id) }
    }
}

public struct CalendarBackup: Codable, Sendable {
    public static let sizeLimit = 8 * 1024 * 1024
    public static let fileSizeLimit = sizeLimit + 4096
    public let format: String
    public let schema: Int
    public let state: CalendarState
    public var createdAt: String?
    public var integrity: Integrity?

    public struct Integrity: Codable, Sendable {
        public let algorithm: String
        public let value: String
    }

    public init(format: String, schema: Int, state: CalendarState, createdAt: String? = nil, integrity: Integrity? = nil) {
        self.format = format; self.schema = schema; self.state = state
        self.createdAt = createdAt; self.integrity = integrity
    }

    public static func export(_ state: CalendarState) throws -> Data {
        try state.validate()
        var portable = state
        for index in portable.tasks.indices { portable.tasks[index].clearAllDayIfTimed() }
        if let legacy = state.settings["appleSidebarImage"]?.string,
           let bytes = Data(base64Encoded: legacy), !bytes.isEmpty,
           bytes == state.sidebarImageData {
            portable.settings["image"] = .string("data:image/jpeg;base64," + legacy)
            portable.settings["appleSidebarImage"] = nil
        }
        let clock = ISO8601DateFormatter()
        clock.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        var backup = Self(format: "fri-backup", schema: 2, state: portable, createdAt: clock.string(from: .now))
        let payload = try JSONSerialization.jsonObject(with: JSONEncoder().encode(backup))
        backup.integrity = Integrity(algorithm: "SHA-256", value: try BackupIntegrity.checksum(payload))
        let data = try JSONEncoder().encode(backup)
        guard data.count <= fileSizeLimit else { throw CalendarError.invalidBackup }
        return data
    }

    public static func read(_ data: Data) throws -> CalendarState {
        try readPreview(data).state
    }

    public static func readPreview(_ data: Data) throws -> (state: CalendarState, legacy: Bool) {
        guard data.count <= fileSizeLimit,
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any], validKeys(object),
              let backup = try? JSONDecoder().decode(Self.self, from: data),
              backup.format == "fri-backup", [1, 2].contains(backup.schema) else { throw CalendarError.invalidBackup }
        do {
            try backup.state.validate()
            // Fail before restore if this native version cannot retain a field
            // from another platform. Never silently discard future source data.
            let retained = try JSONSerialization.jsonObject(with: JSONEncoder().encode(backup.state))
            guard let rawState = object["state"], retainsFields(rawState, retained) else { throw CalendarError.invalidBackup }
            if backup.schema == 2 {
                guard let stamp = backup.createdAt, !stamp.isEmpty,
                      ISO8601DateFormatter().date(from: stamp) != nil || {
                          let formatter = ISO8601DateFormatter()
                          formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
                          return formatter.date(from: stamp) != nil
                      }(),
                      backup.integrity?.algorithm == "SHA-256",
                      let expected = backup.integrity?.value,
                      expected.range(of: #"^[a-f0-9]{64}$"#, options: .regularExpression) != nil else { throw CalendarError.invalidBackup }
                let payload: [String: Any] = ["format": backup.format, "schema": backup.schema, "createdAt": stamp, "state": rawState]
                guard try BackupIntegrity.checksum(payload) == expected else { throw CalendarError.invalidBackup }
            }
        }
        catch { throw CalendarError.invalidBackup }
        return (backup.state, backup.schema == 1)
    }

    private static func retainsFields(_ original: Any, _ retained: Any) -> Bool {
        if let object = original as? [String: Any] {
            guard let saved = retained as? [String: Any] else { return false }
            return object.allSatisfy { key, value in
                if value is NSNull { return true }
                guard let next = saved[key] else { return false }
                return retainsFields(value, next)
            }
        }
        if let array = original as? [Any] {
            guard let saved = retained as? [Any], array.count == saved.count else { return false }
            return zip(array, saved).allSatisfy { retainsFields($0.0, $0.1) }
        }
        return true
    }

    private static func validKeys(_ value: Any) -> Bool {
        var nodes = 0
        func walk(_ item: Any, depth: Int) -> Bool {
            nodes += 1
            guard depth <= 32, nodes <= 300_000 else { return false }
            if let object = item as? [String: Any] {
                return object.allSatisfy {
                    !["__proto__", "constructor", "prototype"].contains($0.key) && walk($0.value, depth: depth + 1)
                }
            }
            if let list = item as? [Any] { return list.allSatisfy { walk($0, depth: depth + 1) } }
            return true
        }
        return walk(value, depth: 0)
    }
}

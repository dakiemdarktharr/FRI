import CryptoKit
import EventKit
import FRICore
import FRIDesign
import ImageIO
import PDFKit
import SwiftUI
import UniformTypeIdentifiers
import Vision

private enum FRIImportFailure: LocalizedError {
    case unreadable, limit, calendarPermission

    var errorDescription: String? {
        switch self {
        case .unreadable: "FRI could not read this source."
        case .limit: "This source exceeds the import limit."
        case .calendarPermission: "Calendar access was declined. File import is still available."
        }
    }
}

enum FRIImportReader {
    static func link(_ entered: String) async throws -> SourceRead {
        let source = try await PublicCalendarSource.read(entered)
        return try parse(source, name: "", sourceScope: "url:" + entered.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    static func parse(_ text: String, name: String, sourceScope: String? = nil) throws -> SourceRead {
        let planner = try SourcePlanner()
        let scope = sourceScope ?? (name.isEmpty ? "pasted" : "file:" + name)
        if text.localizedCaseInsensitiveContains("application/ld+json") || ["html", "htm"].contains(URL(fileURLWithPath: name).pathExtension.lowercased()) {
            return try planner.structuredEvents(text, sourceScope: scope)
        }
        if text.contains("\"@type\"") {
            let structured = try planner.structuredEvents(text, sourceScope: scope)
            if !structured.rows.isEmpty { return structured }
        }
        return try planner.read(text, name: name, sourceScope: sourceScope)
    }

    static func website(_ pages: [FRISourcePage], warnings: [String] = []) throws -> SourceRead {
        let planner = try SourcePlanner()
        var result = SourceRead(warnings: warnings)
        var seen = Set<String>()
        func normalized(_ row: SourceRow) -> SourceRow {
            (try? planner.normalized(row)) ?? row
        }
        func append(_ rows: [SourceRow]) {
            for row in rows {
                let normalized = normalized(row)
                let kind = normalized["kind"]?.string ?? ""
                let identityFields = kind == "task" || kind == "deadline"
                    ? ["title", "kind", "dueDate", "dueTime", "effortMinutes", "leadDays"]
                    : ["title", "kind", "date", "time", "duration", "weekdays", "repeatFrom", "repeatUntil"]
                let identity = (["operation", "sourceScope", "eventIdentity", "operationId"] + identityFields)
                    .map { key -> String in
                        guard let value = normalized[key] else { return "" }
                        if case .string(let string) = value { return string }
                        if case .number(let number) = value { return String(number) }
                        if case .array(let values) = value {
                            return values.map { item -> String in
                                if case .string(let string) = item { return string }
                                if case .number(let number) = item { return String(number) }
                                return ""
                            }.joined(separator: ",")
                        }
                        return ""
                    }.joined(separator: "|")
                let key = identity.trimmingCharacters(in: CharacterSet(charactersIn: "|" )).isEmpty
                    ? normalized["sourceKey"]?.string ?? UUID().uuidString : identity
                guard seen.insert(key).inserted else { continue }
                result.rows.append(normalized)
            }
        }
        for page in pages.prefix(12) {
            try Task.checkCancellation()
            guard page.state == .ready else { continue }
            var structuredRows: [SourceRow] = []
            for json in page.jsonLD.prefix(20) {
                try Task.checkCancellation()
                let read = try planner.structuredEvents(json, sourceScope: "url:" + page.url)
                structuredRows += read.rows.map(normalized)
                result.warnings.append(contentsOf: read.warnings)
            }
            append(structuredRows)
            if !page.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                do {
                    let read = try planner.read(page.text, name: "", sourceScope: "url:" + page.url)
                    // Visible text must not replace a typed cancellation or
                    // discard stable identity just because the title matches.
                    append(read.rows.map(normalized).filter { candidate in
                        let title = candidate["title"]?.string?.lowercased() ?? ""
                        return !structuredRows.contains { structured in
                            let sameTitle = !title.isEmpty && structured["title"]?.string?.lowercased() == title
                            return sameTitle && (structured["operation"]?.string != "create" || structured["date"] == candidate["date"])
                        }
                    })
                    result.warnings.append(contentsOf: read.warnings)
                } catch {
                    let title = page.title.trimmingCharacters(in: .whitespacesAndNewlines)
                    result.warnings.append("\(title.isEmpty ? "Calendar page" : title): \(error.localizedDescription)")
                }
            }
        }
        return result
    }

    static func calendarEvents(_ events: [EKEvent]) throws -> SourceRead {
        let clock = CalendarClock.local, formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let rows: [SourceRow] = try events.prefix(500).map { event in
            guard let start = event.startDate, let end = event.endDate, let sourceCalendar = event.calendar else {
                throw FRIImportFailure.unreadable
            }
            let recurring = event.hasRecurrenceRules || event.isDetached
            let days = clock.dateComponents([.day], from: clock.startOfDay(for: start), to: clock.startOfDay(for: end)).day ?? 0
            let duration = event.isAllDay ? days * 1440 : Int(end.timeIntervalSince(start) / 60)
            let lastInstant = end.addingTimeInterval(-1)
            let status: String
            switch event.status {
            case .none: status = "none"
            case .confirmed: status = "confirmed"
            case .tentative: status = "tentative"
            case .canceled: status = "canceled"
            @unknown default: status = "unknown"
            }
            return ["title": .string(event.title ?? ""), "date": .string(CalendarClock.day(start)),
                "time": .string(event.isAllDay ? "00:00" : CalendarClock.time(clock.component(.hour, from: start) * 60 + clock.component(.minute, from: start))),
                "duration": .number(Double(duration)), "allDay": .bool(event.isAllDay),
                "crossesMidnight": .bool(!clock.isDate(start, inSameDayAs: lastInstant)),
                "location": .string(event.location ?? ""), "notes": .string("Apple Calendar · " + String(sourceCalendar.title.prefix(120))),
                "calendarIdentifier": .string(sourceCalendar.calendarIdentifier),
                "localIdentifier": .string(event.calendarItemIdentifier),
                "externalIdentifier": .string(event.calendarItemExternalIdentifier ?? ""),
                "recurring": .bool(recurring), "occurrenceDate": .string(event.occurrenceDate.map { formatter.string(from: $0) } ?? ""),
                "lastModified": .string(event.lastModifiedDate.map { formatter.string(from: $0) } ?? ""), "status": .string(status)]
        }
        var result = try SourcePlanner().eventKit(rows)
        if events.count > 500 { result.warnings.append("Only the first 500 Apple Calendar events were read.") }
        return result
    }

    static func file(_ url: URL) throws -> SourceRead {
        let scope = url.startAccessingSecurityScopedResource()
        defer { if scope { url.stopAccessingSecurityScopedResource() } }
        let kind = url.pathExtension.lowercased()
        let info = try url.resourceValues(forKeys: [.fileSizeKey, .contentTypeKey])
        let document = kind == "pdf"
        let image = info.contentType?.conforms(to: .image) == true
        let limit = kind == "docx" ? 8 * 1024 * 1024 : document ? 12 * 1024 * 1024 : (image ? 4 * 1024 * 1024 : 1_048_576)
        guard (info.fileSize ?? limit + 1) <= limit else { throw FRIImportFailure.limit }
        if document {
            guard let pdf = PDFDocument(url: url), !pdf.isLocked else { throw FRIImportFailure.unreadable }
            var usedOCR = false
            let text = try (0..<min(pdf.pageCount, 15)).compactMap { index -> String? in
                guard let page = pdf.page(at: index) else { return nil }
                if let text = page.string, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return text }
                let pageImage = page.thumbnail(of: CGSize(width: 1_400, height: 1_800), for: .mediaBox)
                #if os(macOS)
                var rect = CGRect(origin: .zero, size: pageImage.size)
                guard let cgImage = pageImage.cgImage(forProposedRect: &rect, context: nil, hints: nil) else { return nil }
                #else
                guard let cgImage = pageImage.cgImage else { return nil }
                #endif
                usedOCR = true
                return try recognize(cgImage, orientation: .up)
            }.joined(separator: "\n")
            var result = try SourcePlanner().read(text, name: url.lastPathComponent, ocr: usedOCR ? ["text": .string(text)] : nil)
            if pdf.pageCount > 15 { result.warnings.append("Only the first 15 PDF pages were read.") }
            return result
        }
        if image {
            guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
                  let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                    kCGImageSourceCreateThumbnailFromImageAlways: true,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceThumbnailMaxPixelSize: 2400
                  ] as CFDictionary) else { throw FRIImportFailure.unreadable }
            let text = try recognize(cgImage, orientation: .up)
            var result = try SourcePlanner().read(text, name: url.lastPathComponent, ocr: ["text": .string(text)])
            let preview = NSMutableData()
            if let destination = CGImageDestinationCreateWithData(preview, UTType.jpeg.identifier as CFString, 1, nil) {
                CGImageDestinationAddImage(destination, cgImage, [kCGImageDestinationLossyCompressionQuality: 0.75] as CFDictionary)
                if CGImageDestinationFinalize(destination), preview.length <= 2 * 1024 * 1024 { result.previewImage = preview as Data }
            }
            return result
        }
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        let data = try handle.read(upToCount: limit + 1) ?? Data()
        guard data.count <= limit else { throw FRIImportFailure.limit }
        if kind == "docx" {
            let planner = try SourcePlanner()
            return try planner.read(planner.documentText(data), name: url.lastPathComponent)
        }
        guard let text = String(data: data, encoding: .utf8) else { throw FRIImportFailure.unreadable }
        // A source path is hashed locally: stable across reads, no private path
        // is written into the calendar or exported backup.
        let digest = SHA256.hash(data: Data(url.standardizedFileURL.path.utf8)).map { String(format: "%02x", $0) }.joined()
        return try parse(text, name: url.lastPathComponent, sourceScope: "file:" + digest)
    }

    static func recognize(_ image: CGImage, orientation: CGImagePropertyOrientation) throws -> String {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        try VNImageRequestHandler(cgImage: image, orientation: orientation).perform([request])
        let observations = request.results ?? []
        // Preserve every recognized word: layout reconstruction must not discard
        // cancellation, negation, alternatives or quoted-message context.
        // Native multi-column recognition still needs a real-device receipt.
        return observations.compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    }
}

struct FRIImportView: View {
    @Environment(\.friPalette) private var palette
    let calendar: FRICalendarSession
    @State private var text = ""
    @State private var link = ""
    @State private var pickFiles = false
    @State private var pickFolder = false
    @State private var selectedFileNames: [String] = []
    @State private var feedback = ""
    @State private var selectedRow: String?
    @State private var proposals: [SourceRow] = []
    @State private var previewError = ""
    @State private var website: SourceWebsite?
    @State private var apiKey = ""
    @State private var pickAIImage = false
    @State private var websiteLink: String?
    @State private var eventStore = EKEventStore()

    private var selected: PreparedSource? {
        calendar.state.importQueue.first { $0.id == calendar.selectedSource }
    }
    private var archived: SavedSource? {
        calendar.state.sourceLibrary.first { $0.id == calendar.selectedSource }
    }
    private let fileTypes: [UTType] = [.calendarEvent, .commaSeparatedText, .plainText, .pdf, .image, .json, .html,
                                       UTType(filenameExtension: "docx") ?? .data]

    var body: some View {
        FRISheetView(title: "Sources") {
            Form {
                if let selected {
                    if !proposals.isEmpty {
                        Section("Review source changes") {
                            ForEach(Array(proposals.enumerated()), id: \.offset) { entry in
                                SourceChangeReview(proposal: entry.element) { manual, conflicts, revision in
                                    calendar.change { state in
                                        try SourcePlanner().apply(entry.element, batchID: selected.id, to: &state,
                                            allowManualOverwrite: manual, allowConflicts: conflicts, allowSourceRevision: revision)
                                    }
                                }.id(entry.element["id"]?.string ?? "")
                            }
                        }
                    }
                    if !previewError.isEmpty { Text(previewError).foregroundStyle(.red) }
                    Section(selected.label) {
                        if let data = calendar.sourcePreviews[selected.id] {
                            #if os(macOS)
                            if let image = NSImage(data: data) { Image(nsImage: image).resizable().scaledToFit().frame(maxHeight: 280).accessibilityLabel("Selected source image") }
                            #else
                            if let image = UIImage(data: data) { Image(uiImage: image).resizable().scaledToFit().frame(maxHeight: 280).accessibilityLabel("Selected source image") }
                            #endif
                        }
                        if let warnings = selected.warnings {
                            ForEach(Array(warnings.enumerated()), id: \.offset) { Text($0.element).foregroundStyle(.secondary) }
                        }
                        ForEach(selected.rows, id: \.sourceKey) { row in
                            Button {
                                selectedRow = row.sourceKey
                            } label: {
                                VStack(alignment: .leading) {
                                    Text(row["title"]?.string ?? "Untitled plan")
                                    Text(row.holdReason ?? (row["date"]?.string).nonempty ?? (row["dueDate"]?.string).nonempty ?? "Review details")
                                        .friFont(.caption).foregroundStyle(palette.muted)
                                }
                            }
                            if selectedRow == row.sourceKey {
                                SourceQuestion(row: row, targets: calendar.state.tasks) { updated in
                                    let ok = calendar.change { state in
                                        guard let batch = state.importQueue.firstIndex(where: { $0.id == selected.id }),
                                              let index = state.importQueue[batch].rows.firstIndex(of: row) else {
                                            throw SourceFailure("This source changed. Reopen its current row.")
                                        }
                                        state.importQueue[batch].rows[index] = updated
                                        for field in ["repeatFrom", "repeatUntil"] where row[field] != updated[field] {
                                            for i in state.importQueue[batch].rows.indices {
                                                if case .array(let days) = state.importQueue[batch].rows[i]["weekdays"], !days.isEmpty,
                                                   (state.importQueue[batch].rows[i][field]?.string).nonempty == nil {
                                                    state.importQueue[batch].rows[i][field] = updated[field]
                                                }
                                            }
                                        }
                                        _ = try SourcePlanner().refresh(&state)
                                    }
                                    if ok {
                                        let planner = try? SourcePlanner()
                                        let remaining = calendar.state.importQueue.first { batch in
                                            batch.rows.contains { row in
                                                row.holdReason != nil || (try? planner?.question(row)) != nil
                                            }
                                        }
                                        if let remaining {
                                            calendar.selectedSource = remaining.id
                                            selectedRow = remaining.rows.first { row in
                                                row.holdReason != nil || (try? planner?.question(row)) != nil
                                            }?.sourceKey
                                        } else {
                                            calendar.selectedSource = nil
                                            selectedRow = nil
                                            calendar.panel = nil
                                        }
                                    }
                                    return ok
                                }.id(row)
                                Button("Skip this plan") {
                                    _ = calendar.change { state in
                                        guard let i = state.importQueue.firstIndex(where: { $0.id == selected.id }) else { return }
                                        state.importQueue[i].rows.removeAll { $0 == row }
                                        if state.importQueue[i].rows.isEmpty { state.importQueue.remove(at: i) }
                                    }
                                }
                            }
                        }
                    }
                    SourceWorkingHours(source: selected) { start, end in
                        calendar.change { state in
                            guard let index = state.importQueue.firstIndex(where: { $0.id == selected.id }) else {
                                throw SourceFailure("Source already refreshed.")
                            }
                            var settings = state.importQueue[index].settings ?? [:]
                            settings["workStart"] = .number(Double(start))
                            settings["workEnd"] = .number(Double(end))
                            state.importQueue[index].settings = settings
                        }
                    }.id(selected.id)
                    Button("Check sources") { refresh() }.accessibilityIdentifier("fri.import.refresh")
                    Button("All sources") { calendar.selectedSource = nil; selectedRow = nil }
                    Button("Remove source", role: .destructive) { removeSource(selected.id) }
                } else if let archived {
                    Section(archived.label) {
                        Text("Source saved")
                        Button("Read again") { link = archived.links?.first ?? ""; calendar.selectedSource = nil }
                        Button("All sources") { calendar.selectedSource = nil }
                        Button("Remove source", role: .destructive) { removeSource(archived.id) }
                    }
                } else {
                    Section("Add a source") {
                        #if os(macOS)
                        TextEditor(text: $text)
                            .frame(minHeight: 72)
                            .accessibilityLabel("Paste plans").accessibilityIdentifier("fri.import.text")
                        #else
                        TextField("Paste plans", text: $text, axis: .vertical).accessibilityIdentifier("fri.import.text")
                        #endif
                        Button("Read text") {
                            let input = String(text.prefix(60_000))
                            read(label: websiteLink.flatMap { URL(string: $0)?.host } ?? "Pasted text", links: websiteLink.map { [$0] } ?? []) { try FRIImportReader.parse(input, name: "") }
                        }.disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                            .accessibilityIdentifier("fri.import.reviewText")
                        Button("Choose files or images…") { pickFiles = true }
                            .fileImporter(isPresented: $pickFiles, allowedContentTypes: fileTypes, allowsMultipleSelection: true) { result in
                                guard case .success(let urls) = result else { return }
                                readFiles(urls, folder: false)
                            }
                        Button("Choose a folder…") { pickFolder = true }
                            .fileImporter(isPresented: $pickFolder, allowedContentTypes: [.folder]) { result in
                                guard case .success(let url) = result else { return }
                                readFiles([url], folder: true)
                            }
                        if !selectedFileNames.isEmpty {
                            LabeledContent("Selected files", value: selectedFileNames.formatted(.list(type: .and)))
                                .fixedSize(horizontal: false, vertical: true)
                                .accessibilityIdentifier("fri.import.selectedFiles")
                        }
                        TextField("Public HTTPS calendar link", text: $link).accessibilityIdentifier("fri.import.link")
                        Button("Read link") {
                            let value = link.trimmingCharacters(in: .whitespacesAndNewlines)
                            read(label: URL(string: value)?.host ?? "Calendar link", links: [value]) { try await FRIImportReader.link(value) }
                        }.disabled(link.isEmpty).accessibilityIdentifier("fri.import.readLink")
                        Button("Open website to sign in…") {
                            do {
                                guard let url = URL(string: link) else { throw FRIImportFailure.unreadable }
                                website = try SourceWebsite(url)
                            } catch { feedback = error.localizedDescription }
                        }.disabled(link.isEmpty)
                        Button("Connect Apple Calendar") { connectCalendar() }.accessibilityIdentifier("fri.import.connectCalendar")
                    }
                    DisclosureGroup("Optional OpenAI extraction") {
                        Text("Use this for a complex timetable after reviewing the local result. Sending uses your OpenAI account and may incur charges.")
                            .friFont(.caption)
                        SecureField("OpenAI API key", text: $apiKey)
                        HStack {
                            Button("Save key on this device") { setKey(apiKey) }.disabled(apiKey.isEmpty)
                            Button("Remove key") { setKey("") }
                        }
                        Button("Send pasted text to OpenAI") {
                            let input = text
                            assist(text: input, label: websiteLink.flatMap { URL(string: $0)?.host } ?? "Pasted text")
                        }.disabled(text.isEmpty || calendar.readingSource)
                        Button("Choose image to send to OpenAI…") { pickAIImage = true }
                            .fileImporter(isPresented: $pickAIImage, allowedContentTypes: [.png, .jpeg, .webP]) { result in
                                guard case .success(let url) = result else { return }
                                do {
                                    let scoped = url.startAccessingSecurityScopedResource()
                                    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                                    let info = try url.resourceValues(forKeys: [.fileSizeKey, .contentTypeKey])
                                    guard let size = info.fileSize, size <= 8 * 1024 * 1024,
                                          let mime = info.contentType?.preferredMIMEType else { throw FRIImportFailure.limit }
                                    assist(text: "", label: url.lastPathComponent, image: try Data(contentsOf: url), mime: mime)
                                } catch { feedback = error.localizedDescription }
                            }
                    }
                    if !calendar.state.sourceLibrary.isEmpty || !calendar.state.importQueue.isEmpty {
                        Section("Your sources") {
                            ForEach(calendar.state.importQueue) { batch in
                                Button("\(batch.label) · \(batch.rows.count) prepared") { choose(batch) }
                            }
                            ForEach(calendar.state.sourceLibrary.filter { item in !calendar.state.importQueue.contains { $0.id == item.id } }) { source in
                                Button(source.label) { calendar.selectedSource = source.id }
                            }
                        }
                    }
                    Button("Check sources") { refresh() }.disabled(calendar.state.importQueue.isEmpty)
                }
                if !calendar.state.sourceHistory.isEmpty {
                    Section("Source change history") {
                        ForEach(Array(calendar.state.sourceHistory.suffix(10).reversed().enumerated()), id: \.offset) { entry in
                            let receipt = entry.element
                            let receiptID = receipt["id"]?.string ?? ""
                            let operation = receipt["operation"]?.string ?? ""
                            let undone = calendar.state.sourceHistory.contains { $0["undoOf"]?.string == receiptID }
                            SourceReceiptView(receipt: receipt, canUndo: ["create", "update", "cancel"].contains(operation) && !undone) { allowConflicts in
                                calendar.change { state in
                                    try SourcePlanner().undo(receiptID, in: &state, allowConflicts: allowConflicts)
                                }
                            }.id(receiptID)
                        }
                    }
                }
                if calendar.readingSource {
                    ProgressView("Reading source…")
                    Button("Cancel reading") { calendar.cancelSourceRead() }
                }
                if !feedback.isEmpty { Text(feedback).accessibilityIdentifier("fri.import.feedback.message") }
                if let message = calendar.message { Text(message).accessibilityIdentifier("fri.source.status") }
            }.formStyle(.grouped).accessibilityIdentifier("fri.import.form")
            .sheet(item: $website) { source in
                FRISourceWebsiteView(source: source) { read, links in
                    calendar.readSource(label: source.url.host ?? "Source website", links: links) { read }
                }
            }
            .onChange(of: calendar.selectedSource, initial: true) {
                if let selected { choose(selected) }
                else { proposals = []; previewError = "" }
            }
            .onChange(of: calendar.state) { refreshPreview() }
        }
        .onDisappear { calendar.selectedSource = nil }
    }

    private func setKey(_ value: String) {
        do {
            try AssistedSourceRead.storeKey(value)
            apiKey = ""
            feedback = value.isEmpty ? "Key removed." : "Key saved in Keychain."
        } catch { feedback = error.localizedDescription }
    }

    private func assist(text: String, label: String, image: Data? = nil, mime: String = "image/jpeg") {
        let cacheKey = AssistedSourceRead.cacheKey(text: text, image: image)
        calendar.readSource(label: label, links: image == nil ? websiteLink.map { [$0] } ?? [] : [], cacheKey: cacheKey) {
            var result = try await AssistedSourceRead.extract(text: text, image: image, mime: mime)
            if let image {
                result.rows = try SourcePlanner().reviewImageRows(result.rows, text: text)
                if image.count <= 2 * 1024 * 1024 { result.previewImage = image }
            }
            return result
        }
    }

    private func choose(_ batch: PreparedSource) {
        calendar.selectedSource = batch.id
        let planner = try? SourcePlanner()
        selectedRow = batch.rows.first { (try? planner?.question($0)) != nil || $0.holdReason != nil }?.sourceKey
        refreshPreview()
    }

    private func refreshPreview() {
        guard let selected else { proposals = []; previewError = ""; return }
        do {
            proposals = try SourcePlanner().preview(calendar.state, batchID: selected.id).proposals
            previewError = ""
        } catch { proposals = []; previewError = error.localizedDescription }
    }

    private func removeSource(_ id: String) {
        if calendar.change({ state in
            state.importQueue.removeAll { $0.id == id }
            state.sourceLibrary.removeAll { $0.id == id }
        }) { calendar.sourcePreviews[id] = nil; calendar.selectedSource = nil }
    }

    private func refresh() {
        calendar.refreshSources()
        if let selected { choose(selected) }
    }

    private func read(label: String, links: [String] = [], work: @escaping @Sendable () async throws -> SourceRead) {
        feedback = ""
        calendar.readSource(label: label, links: links, work: work)
    }

    private func readFiles(_ urls: [URL], folder: Bool) {
        selectedFileNames = urls.prefix(10).map(\.lastPathComponent)
        if urls.count > 10 { selectedFileNames.append("+\(urls.count - 10) more") }
        guard let first = urls.first else { return }
        read(label: urls.count == 1 ? first.lastPathComponent : "\(first.lastPathComponent) + \(urls.count - 1)") {
            let scoped = folder && first.startAccessingSecurityScopedResource()
            defer { if scoped { first.stopAccessingSecurityScopedResource() } }
            let files: [URL]
            if folder {
                let allowed = Set(["ics","csv","json","txt","html","htm","pdf","docx","png","jpg","jpeg","heic","webp"])
                let contents = try FileManager.default.contentsOfDirectory(at: first, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey], options: .skipsHiddenFiles)
                files = try contents.filter {
                    let info = try $0.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
                    return info.isRegularFile == true && info.isSymbolicLink != true && allowed.contains($0.pathExtension.lowercased())
                }.sorted { $0.lastPathComponent < $1.lastPathComponent }
            } else { files = urls }
            var result = SourceRead()
            for url in files.prefix(50) {
                try Task.checkCancellation()
                do {
                    let part = try FRIImportReader.file(url)
                    result.rows += part.rows
                    result.warnings += part.warnings
                    if files.count == 1 { result.previewImage = part.previewImage }
                } catch { result.warnings.append("\(url.lastPathComponent): \(error.localizedDescription)") }
                if result.rows.count >= 500 { break }
            }
            if files.count > 50 { result.warnings.append("Only the first 50 files were read.") }
            return result
        }
    }

    private func connectCalendar() {
        Task {
            do {
                // Keep EKEventStore on this actor; only the Bool/error crosses
                // the SDK callback boundary (also supported by Xcode 16).
                let granted: Bool = try await withCheckedThrowingContinuation { continuation in
                    eventStore.requestFullAccessToEvents { allowed, error in
                        if let error { continuation.resume(throwing:error) }
                        else { continuation.resume(returning:allowed) }
                    }
                }
                guard granted else { throw FRIImportFailure.calendarPermission }
                let clock = CalendarClock.local, start = CalendarClock.local.startOfDay(for: .now)
                guard let end = clock.date(byAdding: .day, value: 7, to: start) else { throw CalendarError.invalidDate }
                let events = eventStore.events(matching: eventStore.predicateForEvents(withStart: start, end: end, calendars: nil))
                let result = try FRIImportReader.calendarEvents(events)
                read(label: "Apple Calendar") { result }
            } catch { feedback = error.localizedDescription }
        }
    }
}

private extension Optional where Wrapped == String {
    var nonempty: String? { flatMap { $0.isEmpty ? nil : $0 } }
}

private extension Dictionary where Key == String, Value == JSONValue {
    var sourceKey: String { self["sourceKey"]?.string ?? "" }
    var holdReason: String? {
        if case .array(let reasons) = self["holdReasons"] { return reasons.compactMap(\.string).first }
        return nil
    }
}

private func sourceFieldLabel(_ field: String) -> String {
    switch field {
    case "title": "Name"
    case "date": "Date"
    case "time": "Start time"
    case "duration": "Duration in minutes"
    case "allDay": "All day"
    case "location": "Location"
    case "notes": "Notes"
    case "kind": "Plan type"
    case "operation": "Source action"
    case "targetId": "Related plan"
    case "dueDate": "Due date"
    case "dueTime": "Due time"
    case "effortMinutes": "Work in minutes"
    case "leadDays": "Days to start before the deadline"
    case "repeatFrom": "First day"
    case "repeatUntil": "Last day"
    case "weekdays": "Weekdays"
    case "periodMinutes": "Minutes per class period"
    default: "Plan"
    }
}

private struct SourceChangeReview: View {
    let proposal: SourceRow
    let apply: (Bool, Bool, Bool) -> Bool
    @State private var allowManual = false
    @State private var allowConflicts = false
    @State private var allowSourceRevision = false

    private var manualRequired: Bool { proposal["manualConflict"]?.bool == true }
    private var revisionRequired: Bool { proposal["sourceRevisionConflict"]?.bool == true }
    private var conflicts: [JSONValue] { proposal["collisions"]?.array ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(proposal["operation"]?.string == "cancel" ? "Cancel existing plan" : "Update existing plan").friFont(.headline)
            Text(proposal["title"]?.string ?? "")
            Text(proposal["reason"]?.string ?? "").foregroundStyle(.secondary)
            SourceChangeDetails(value: proposal)
            if manualRequired { Toggle("Replace my manual edits with this source version", isOn: $allowManual) }
            if !conflicts.isEmpty {
                Text("Overlaps: " + conflicts.compactMap { $0.object?["title"]?.string }.joined(separator: ", "))
                Toggle("Keep both overlapping plans", isOn: $allowConflicts)
            }
            if revisionRequired {
                Toggle("I checked this source version and it is still current", isOn: $allowSourceRevision)
            }
            Button("Apply reviewed change") { _ = apply(allowManual, allowConflicts, allowSourceRevision) }
                .disabled(manualRequired && !allowManual || !conflicts.isEmpty && !allowConflicts || revisionRequired && !allowSourceRevision)
                .accessibilityIdentifier("fri.source.applyChange")
        }.accessibilityElement(children: .contain).accessibilityIdentifier("fri.source.changePreview")
    }
}

private struct SourceReceiptView: View {
    let receipt: SourceRow
    let canUndo: Bool
    let undo: (Bool) -> Bool
    @State private var allowConflicts = false

    var body: some View {
        DisclosureGroup((receipt["operation"]?.string ?? "") + " · " + (receipt["title"]?.string ?? "")) {
            SourceChangeDetails(value: receipt)
            if canUndo {
                Toggle("Allow overlaps when restoring these plans", isOn: $allowConflicts)
                Button("Undo this source change") { _ = undo(allowConflicts) }
                    .accessibilityIdentifier("fri.source.undoChange")
            }
        }
    }
}

private struct SourceChangeDetails: View {
    let value: SourceRow

    private func display(_ value: JSONValue?) -> String {
        guard let value, value != .null else { return "—" }
        if let text = value.string { return text.isEmpty ? "—" : text }
        if let number = value.number { return number.rounded() == number ? String(Int(number)) : String(number) }
        if let flag = value.bool { return flag ? "Yes" : "No" }
        return "—"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(Array((value["changes"]?.array ?? []).enumerated()), id: \.offset) { entry in
                if let change = entry.element.object {
                    Text("\(sourceFieldLabel(change["field"]?.string ?? "")): \(display(change["before"])) → \(display(change["after"]))")
                        .textSelection(.enabled)
                }
            }
            if let evidence = value["evidence"]?.string, !evidence.isEmpty {
                Text("Source evidence").friFont(.caption)
                Text(evidence).textSelection(.enabled)
            }
        }
    }
}

private struct SourceQuestion: View {
    let row: SourceRow
    let targets: [Appointment]
    let save: (SourceRow) -> Bool
    @State private var field = ""
    @State private var answer = ""
    @State private var question: [String]?
    @State private var error = ""
    @State private var isSubmitting = false
    @State private var selectedWeekdays: Set<Int> = []

    private var fields: [String] {
        if row["operation"]?.string == "cancel" { return ["targetId", "title"] }
        if row["operation"]?.string == "update" { return ["targetId", "title", "date", "time", "duration"] }
        if !(row["candidates"]?.array ?? []).isEmpty { return ["targetId", "title", "date", "time", "duration"] }
        let kind = row["kind"]?.string
        if kind == "task" { return ["title", "dueDate", "dueTime", "effortMinutes", "leadDays"] }
        if kind == "deadline" { return ["title", "dueDate", "dueTime"] }
        if case .array(let days) = row["weekdays"], !days.isEmpty { return ["title","repeatFrom","repeatUntil","time","duration"] }
        return ["title", "date", "time", "duration"]
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let question { Text(question[1]).friFont(.headline) }
            else {
                Picker("Edit detail", selection: $field) { ForEach(fields, id: \.self) { Text(sourceFieldLabel($0)).tag($0) } }
            }
            if field == "operation" {
                Text(row["evidence"]?.string ?? "").textSelection(.enabled)
                Picker("Source action", selection: $answer) {
                    Text("Choose an action").tag("")
                    Text("Create a new plan").tag("create")
                    Text("Update an existing plan").tag("update")
                    Text("Cancel an existing plan").tag("cancel")
                    Text("Ignore this information").tag("ignore")
                }.accessibilityIdentifier("fri.source.operation")
            } else if field == "targetId" {
                Picker("Related plan", selection: $answer) {
                    Text("Choose the exact plan").tag("")
                    ForEach(targets) { item in Text("\(item.title) · \(item.date) \(item.time)").tag(item.id) }
                }.accessibilityIdentifier("fri.source.target")
            } else if field == "weekdays" {
                ForEach(0..<7, id: \.self) { index in
                    let day = (index + 1) % 7
                    Toggle(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][index], isOn: Binding(get: { selectedWeekdays.contains(day) }, set: { selected in
                        if selected { selectedWeekdays.insert(day) } else { selectedWeekdays.remove(day) }
                    }))
                }
            } else if field == "kind" {
                Picker("Plan type", selection: $answer) {
                    Text("Fixed appointment").tag("schedule")
                    Text("Work before deadline").tag("task")
                    Text("Deadline only").tag("deadline")
                }
            } else {
                TextField(sourceFieldLabel(field), text: $answer).accessibilityIdentifier("fri.source.answer")
            }
            Button(question == nil ? "Save detail" : "Continue") { submit() }
                .disabled(isSubmitting)
                .accessibilityIdentifier("fri.source.save")
            if !error.isEmpty { Text(error).foregroundStyle(.red) }
        }.onAppear {
            question = try? SourcePlanner().question(row)
            field = question?.first ?? (row.holdReason == nil ? "title" : (fields.contains("targetId") ? "targetId" : fields.contains("time") ? "time" : fields[0]))
            populate()
        }.onChange(of: field) { populate() }
    }

    private func populate() {
        if field == "weekdays" { selectedWeekdays = Set((row[field]?.array ?? []).compactMap { $0.number.map { Int($0) } }) }
        else if case .number(let n) = row[field] { answer = n == 0 ? "" : String(Int(n)) }
        else { answer = field == "kind" ? "schedule" : row[field]?.string ?? "" }
    }

    private func submit() {
        guard !isSubmitting else { return }
        isSubmitting = true
        defer { isSubmitting = false }
        do {
            let planner = try SourcePlanner()
            var next = row
            if field == "operation" {
                next = try planner.confirmedOperation(answer, for: row)
            } else if field == "weekdays" {
                next[field] = .array(selectedWeekdays.sorted().map { .number(Double($0)) })
            } else if ["duration","effortMinutes","leadDays","periodMinutes"].contains(field) {
                guard let number = Int(answer), number > 0, number <= 525600 else { throw SourceFailure("Enter a positive whole number.") }
                next[field] = .number(Double(number))
                if field == "periodMinutes", case .number(let periods) = row["periods"] { next["duration"] = .number(periods * Double(number)) }
            } else { next[field] = .string(answer) }
            next = SourcePlanner.clearAllDayIfTimed(try planner.normalized(next, userDecision: true))
            if field == "weekdays" || next["ocrReview"]?.object?[field] != nil, let value = next[field] {
                next = try planner.confirmedField(field, value: value, for: next)
            }
            guard next[field] != .string(""), next[field] != .number(0),
                  !(field == "repeatUntil" && (next[field]?.string ?? "") < (next["repeatFrom"]?.string ?? "")) else {
                throw SourceFailure("Enter a valid value.")
            }
            guard save(next) else { throw SourceFailure("This source changed. Reopen its current row.") }
        } catch { self.error = error.localizedDescription }
    }
}

private struct SourceWorkingHours: View {
    let source: PreparedSource
    let save: (Int, Int) -> Bool
    @State private var start = "09:00"
    @State private var end = "18:00"
    @State private var feedback = ""
    var body: some View {
        DisclosureGroup("Work hours for assignments") {
            TextField("Start (HH:mm)", text: $start)
            TextField("End (HH:mm)", text: $end)
            Button("Save hours") {
                guard let first = CalendarClock.minutes(start), let last = CalendarClock.minutes(end), first < last else {
                    feedback = "Choose a valid start and end on the same day."; return
                }
                if save(first, last) { feedback = "Work hours saved." }
            }
            if !feedback.isEmpty { Text(feedback).font(.caption) }
        }.onAppear {
            if case .number(let n) = source.settings?["workStart"], (0..<1440).contains(n) { start = CalendarClock.time(Int(n)) }
            if case .number(let n) = source.settings?["workEnd"], (1...1440).contains(n) { end = CalendarClock.time(Int(n)) }
        }
    }
}

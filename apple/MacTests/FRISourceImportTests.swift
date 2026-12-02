import Foundation
import FRICore
import XCTest
import WebKit
import AppKit
@testable import FRIMac

private struct ScheduleImageManifestEntry: Decodable {
    struct Event: Decodable, Equatable {
        let title: String
        let date: String
        let time: String
        let duration: Int
    }
    let file: String
    let events: [Event]
}

@MainActor
final class FRISourceImportTests: XCTestCase {
    func testNativeVisionAndPlannerAgainstAllThirtyScheduleImages() throws {
        let fixtureDirectory = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .appendingPathComponent("tests/fixtures/schedules")
        let manifest = try JSONDecoder().decode(
            [ScheduleImageManifestEntry].self,
            from: Data(contentsOf: fixtureDirectory.appendingPathComponent("manifest.json"))
        )
        XCTAssertEqual(manifest.count, 30)
        let planner = try SourcePlanner()
        let now = try XCTUnwrap(CalendarClock.date("2030-01-01"))

        for fixture in manifest {
            let source = fixtureDirectory.appendingPathComponent(fixture.file)
            let read = try FRIImportReader.file(source)
            XCTAssertFalse(read.rows.isEmpty, "Vision must return actual recognized rows for \(fixture.file).")
            var actual: [ScheduleImageManifestEntry.Event] = []
            for row in read.rows {
                let normalized = try planner.normalized(row)
                XCTAssertNotNil(normalized["ocrReview"]?.object?["title"], "Images require name review even without word confidence.")
                var duration = 0
                if case .number(let value) = normalized["duration"] { duration = Int(value) }
                actual.append(ScheduleImageManifestEntry.Event(
                    title: normalized["title"]?.string?.lowercased() ?? "",
                    date: normalized["date"]?.string ?? "",
                    time: normalized["time"]?.string ?? "",
                    duration: duration
                ))
            }
            actual.sort(by: eventOrder)
            let expected = fixture.events.map {
                ScheduleImageManifestEntry.Event(
                    title: $0.title.lowercased(), date: $0.date, time: $0.time, duration: $0.duration
                )
            }.sorted(by: eventOrder)
            XCTAssertEqual(actual, expected, "Native Vision import mismatch for \(fixture.file). Warnings: \(read.warnings)")
            // Keep the exact extraction assertion above. The new review policy
            // must also prevent automatic creation before a human confirms it.
            var state = CalendarState()
            try state.stageSource(PreparedSource(label: fixture.file, rows: read.rows), now: now)
            XCTAssertEqual(try planner.refresh(&state, now: now).added, 0)
            XCTAssertTrue(state.tasks.isEmpty, "The fixture labels must never bypass image confirmation.")
        }
    }

    private func eventOrder(_ left: ScheduleImageManifestEntry.Event, _ right: ScheduleImageManifestEntry.Event) -> Bool {
        if left.date != right.date { return left.date < right.date }
        if left.time != right.time { return left.time < right.time }
        return left.title < right.title
    }

    func testWebsiteImportKeepsPageBoundariesAndDeduplicatesStructuredEvents() throws {
        let firstPage = FRISourcePage(
            state: .ready,
            title: "Timetable",
            url: "https://school.example/timetable",
            text: "Robotics 2030-02-11 08:00 09:00",
            jsonLD: [#"{"@type":"Event","name":"Robotics","startDate":"2030-02-11T08:00:00Z","endDate":"2030-02-11T09:00:00Z"}"#],
            links: []
        )
        let secondPage = FRISourcePage(
            state: .ready,
            title: "Exam schedule",
            url: "https://school.example/exams",
            text: "Design Studio 2030-02-12 10:30 12:00",
            jsonLD: [],
            links: []
        )
        let read = try FRIImportReader.website([firstPage, secondPage])
        let titles = read.rows.compactMap { $0["title"]?.string }.sorted()
        XCTAssertEqual(titles, ["Design Studio", "Robotics"], "Rows: \(read.rows)")
    }

    func testWebsiteRoutesStayOnObservedCalendarPages() {
        let links = [
            FRISourceLink(title: "Term dates 01/01/2020 - 31/12/2030", url: "https://school.example/course/view.php?id=4"),
            FRISourceLink(title: "Expired course 01/01/2019 - 31/12/2020", url: "https://school.example/course/view.php?id=5"),
            FRISourceLink(title: "Exams", url: "https://school.example/exams?term=2030"),
            FRISourceLink(title: "Calendar", url: "https://school.example/calendar/view.php?view=month"),
            FRISourceLink(title: "Logout", url: "https://school.example/logout"),
            FRISourceLink(title: "Open search", url: "https://school.example/search?q=calendar"),
            FRISourceLink(title: "External calendar", url: "https://other.example/calendar"),
            FRISourceLink(title: "Unsafe redirect", url: "https://school.example/calendar?redirect=https://other.example")
        ]
        let page = FRISourcePage(state: .ready, title: "Home", url: "https://school.example/home",
                                 text: "", jsonLD: [], links: links)
        let routes = Set(SourceWebsite.relatedLinks(in: page).map(\.url))
        XCTAssertEqual(routes, Set([
            "https://school.example/course/view.php?id=4",
            "https://school.example/exams?term=2030",
            "https://school.example/calendar/view.php?view=month"
        ]))
        XCTAssertTrue(SourceWebsite.isCalendarView("https://school.example/Home/Schedules?term=2030"))
        XCTAssertFalse(SourceWebsite.isCalendarView("https://school.example/calendar?redirect=https://other.example"))
        XCTAssertFalse(SourceWebsite.isCalendarView("http://school.example/calendar"))
    }

    func testWebsiteStructuredCancellationOverridesStaleVisibleSchedule() throws {
        let page = FRISourcePage(state: .ready, title: "Schedule", url: "https://school.example/calendar",
            text: "Robotics 2030-02-11 08:00 09:00", jsonLD: [
                #"{"@type":"Event","@id":"robotics","name":"Robotics","eventStatus":"https://schema.org/EventCancelled","dateModified":"2030-01-03T00:00:00Z"}"#
            ], links: [])
        let read = try FRIImportReader.website([page])
        XCTAssertEqual(read.rows.count, 1)
        XCTAssertEqual(read.rows.first?["operation"], .string("cancel"))
        XCTAssertEqual(read.rows.first?["sourceUid"], .string("robotics"))
        XCTAssertEqual(read.rows.first?["sourceScope"], .string("jsonld:url:https://school.example/calendar"))
    }

    func testRawJSONLDFileUsesTypedSourceReaderAndRetainsMissingDateCancellation() throws {
        let read = try FRIImportReader.parse(
            #"{"@type":"Event","@id":"robotics","name":"Robotics","eventStatus":"EventCancelled"}"#,
            name: "calendar.json", sourceScope: "file:synthetic-path-hash")
        XCTAssertEqual(read.rows.count, 1)
        XCTAssertEqual(read.rows.first?["operation"], .string("cancel"))
        XCTAssertEqual(read.rows.first?["date"], .string(""))
    }

    func testWebsiteReadsVisibleHTMLAndStructuredEventsWithWebKit() async throws {
        let address = URL(string: "https://school.example/calendar")!
        let website = try SourceWebsite(address, loadAddress: false, permitsWebsite: { _ in true })
        defer { website.cancel() }
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 480, height: 320),
                              styleMask: [.titled], backing: .buffered, defer: false)
        window.contentView = website.webView
        NSApp.activate(ignoringOtherApps: true)
        window.makeKeyAndOrderFront(nil)
        defer { window.close() }
        website.webView.loadHTMLString("""
        <html><head><title>Exam calendar</title>
        <script type="application/ld+json">{"@context":"https://schema.org","@type":"Event","name":"Robotics","startDate":"2030-02-11T08:00:00+07:00","endDate":"2030-02-11T09:00:00+07:00"}</script>
        </head><body><main><h1>Exam calendar</h1><article><h2>Design Studio</h2><p>2030-02-12 10:30 12:00</p></article></main></body></html>
        """, baseURL: address)

        var result: Result<FRISourcePage, Error>?
        let finished = expectation(description: "WebKit exposes the synthetic schedule")
        let readTask = Task { @MainActor in
            do {
                try await Task.sleep(for: .milliseconds(500))
                result = .success(try await website.currentPage())
            }
            catch { result = .failure(error) }
            finished.fulfill()
        }
        await fulfillment(of: [finished], timeout: 10)
        readTask.cancel()
        website.cancel()
        guard case .success(let page) = result else {
            XCTFail("WebKit did not expose the local fixture: \(String(describing: result))")
            return
        }
        XCTAssertEqual(page.state, .ready)
        XCTAssertTrue(page.text.contains("Design Studio"))
        XCTAssertEqual(page.jsonLD.count, 1)

        let read = try FRIImportReader.website([page])
        let titles = Set(read.rows.compactMap { $0["title"]?.string })
        XCTAssertTrue(titles.contains("Design Studio"))
        XCTAssertTrue(titles.contains("Robotics"))
    }
}

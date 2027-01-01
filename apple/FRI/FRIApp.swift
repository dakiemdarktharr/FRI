import CryptoKit
import FRICore
import FRIDesign
import SwiftUI
@preconcurrency import UserNotifications
import WidgetKit

@main
struct FRIApp: App {
    @Environment(\.scenePhase) private var scenePhase

    #if os(macOS)
    @NSApplicationDelegateAdaptor(FRIMacLifecycle.self) private var lifecycle
    @AppStorage(FRIUsageGuide.completionKey, store: FRIUsageGuide.defaults) private var guideCompleted = false
    @State private var deferredURL: URL?
    private var meetingAgent: FRIMeetingAgent { lifecycle.meetingAgent }
    private var inlineAgent: FRIInlineAgent { lifecycle.inlineAgent }
    private var calendar: FRICalendarSession { lifecycle.calendar }
    private var sound: FRISoundFeedback { lifecycle.calendar.soundFeedback }
    @Environment(\.openWindow) private var openWindow
    #else
    @State private var calendar = FRICalendarSession()
    private var sound: FRISoundFeedback { calendar.soundFeedback }
    #endif

    init() {
        UNUserNotificationCenter.current().delegate = FRIAppointmentsNotification.shared
    }

    var body: some Scene {
        WindowGroup("FRI", id: "calendar") {
            #if os(macOS)
            Group {
                if guideCompleted {
                    FRIWorkspaceView(calendar: calendar)
                } else {
                    welcome
                }
            }
            .environment(sound)
            .buttonStyle(FRISoundButtonStyle(base: DefaultButtonStyle()))
            .toggleStyle(FRISoundToggleStyle(base: DefaultToggleStyle()))
            .environment(\.friPalette, FRIPalette.selected(calendar.state.settings["palette"]?.string))
            .frame(minWidth: 540, minHeight: 520)
            .onOpenURL { url in
                if guideCompleted { openLink(url) } else { deferredURL = url }
            }
            .onChange(of: guideCompleted) { _, completed in
                if completed, let url = deferredURL { deferredURL = nil; openLink(url) }
            }
            #else
            FRIWorkspaceView(calendar: calendar)
                .environment(sound)
                .buttonStyle(FRISoundButtonStyle(base: DefaultButtonStyle()))
                .toggleStyle(FRISoundToggleStyle(base: DefaultToggleStyle()))
            #endif
        }
        .onChange(of: scenePhase, initial: true) { _, phase in
            sound.setSceneActive(phase == .active)
            #if os(iOS)
            calendar.setPeriodicUpdatesEnabled(phase == .active)
            #else
            // AppKit panels remain useful when the main calendar is not frontmost.
            if phase == .active { calendar.setPeriodicUpdatesEnabled(true) }
            #endif
        }
        #if os(macOS)
        .defaultSize(width: 1050, height: 740)
        .commands {
            CommandGroup(replacing: .appTermination) {
                Button(inlineAgent.enabled ? "Đóng lịch, giữ Day chạy nền" : "Thoát Fri") {
                    if inlineAgent.enabled { NSApp.hide(nil) } else { NSApp.terminate(nil) }
                }.keyboardShortcut("q")
            }
            CommandGroup(replacing: .newItem) {
                Group {
                    Menu("New plan") {
                        Button("New Schedule") { calendar.newDraft(deadline: false) }
                            .keyboardShortcut("n")
                        Button("New Deadline") { calendar.newDraft(deadline: true) }
                            .keyboardShortcut("n", modifiers: [.command, .shift])
                    }
                    Button("Add a source…") { calendar.show(.importPlans) }
                    Button("Check sources") { calendar.refreshSources() }
                    Menu("Widgets") {
                        Button("New Desktop Widget") { calendar.addDesktopWidget() }
                        Button("Show Desktop Widgets") { calendar.showDesktopWidgets() }
                        Button("Widget Gallery…") { calendar.show(.widget) }
                    }
                    Menu("Calendar backup") {
                        Button("Export Backup…") { calendar.requestFile(.exportBackup) }
                        Button("Restore Backup…") { calendar.requestFile(.restoreBackup) }
                    }
                }.disabled(!guideCompleted || calendar.panel != nil || calendar.appointment != nil)
            }
            CommandGroup(replacing: .undoRedo) {
                Button("Undo") { calendar.undo() }.keyboardShortcut("z").disabled(!guideCompleted || !calendar.canUndo)
            }
            CommandGroup(after: .pasteboard) {
                Group {
                    Button("Thư ký lịch…") { openWindow(id: "meeting-agent") }
                    Button("Day · Nhãn nhỏ…") { openWindow(id: "inline-agent") }
                    Button("Find time…") { calendar.show(.planner) }
                    Button("Compare availability…") { calendar.show(.availability) }
                    Button("Settings…") { calendar.show(.appearance) }.keyboardShortcut(",")
                }.disabled(!guideCompleted || calendar.panel != nil || calendar.appointment != nil)
            }
            CommandGroup(after: .sidebar) {
                Group {
                    Button("Today") { calendar.revealCalendar?(); calendar.select(CalendarClock.day()) }.keyboardShortcut("1")
                    Button("Month") { calendar.revealCalendar?(); calendar.view = .month }.keyboardShortcut("2")
                    Button("Year") { calendar.revealCalendar?(); calendar.view = .year }.keyboardShortcut("3")
                    Button("Search") { calendar.show(.search) }.keyboardShortcut("f")
                    Button("Search appointments…") { calendar.show(.search) }.keyboardShortcut("k")
                    Button("Toggle sidebar") { calendar.sidebarToggle.toggle() }.keyboardShortcut("b")
                    Button("Keyboard shortcuts") { calendar.shortcutHelp = true }
                }.disabled(!guideCompleted || calendar.panel != nil || calendar.appointment != nil)
            }
        }
        #endif
        #if os(macOS)
        Window("Day · Nhãn nhỏ", id: "inline-agent") {
            Group { if guideCompleted { FRIInlineAgentSettings(agent: inlineAgent) } else { welcome } }
        }
        Window("Thư ký lịch", id: "meeting-agent") {
            Group {
                if guideCompleted { FRIMeetingAgentSettings(agent: meetingAgent) }
                else { welcome }
            }
            .environment(sound)
            .buttonStyle(FRISoundButtonStyle(base: DefaultButtonStyle()))
            .toggleStyle(FRISoundToggleStyle(base: DefaultToggleStyle()))
        }
        MenuBarExtra("FRI · Day", systemImage: meetingAgent.enabled || inlineAgent.enabled ? "calendar.badge.clock" : "calendar") {
            Text(meetingAgent.status)
            Button("Day · Nhãn nhỏ…") { NSApp.activate(ignoringOtherApps: true); openWindow(id: guideCompleted ? "inline-agent" : "calendar") }
            if inlineAgent.enabled {
                Text(inlineAgent.status)
                Button(inlineAgent.paused ? "Tiếp tục nhãn Day" : "Tạm dừng nhãn Day") { if inlineAgent.paused { inlineAgent.resume() } else { inlineAgent.pause() } }
                Button("Tắt nhận diện tự động") { inlineAgent.stop() }
            }
            Button("Thư ký lịch…") { NSApp.activate(ignoringOtherApps: true); openWindow(id: guideCompleted ? "meeting-agent" : "calendar") }
            Button("Mở lịch FRI") { NSApp.activate(ignoringOtherApps: true); openWindow(id: "calendar") }
            if meetingAgent.hasSources {
                Button(meetingAgent.enabled ? "Tạm dừng nhận diện" : "Tiếp tục nhận diện") {
                    if meetingAgent.enabled { meetingAgent.pause() } else { meetingAgent.resume() }
                }
            }
            Divider()
            Button("Dừng Day và thoát hoàn toàn") { lifecycle.quitCompletely() }
        }
        #endif
    }

    #if os(macOS)
    private var welcome: some View {
        FRIFirstPlanWelcome { item in
            calendar.prepareFirstPlan(item)
            guideCompleted = true
            if let window = NSApp.windows.first(where: { $0.identifier?.rawValue.hasPrefix("calendar-") == true }) {
                window.makeKeyAndOrderFront(nil)
            } else { openWindow(id: "calendar") }
        } explore: { guideCompleted = true }
    }

    private func openLink(_ url: URL) {
        if url.scheme == "fri", url.host == "meeting-agent" { openWindow(id: "meeting-agent") }
        else { calendar.open(); calendar.openURL(url) }
    }
    #endif
}

#if os(macOS)
@MainActor
final class FRIMacLifecycle: NSObject, NSApplicationDelegate {
    let calendar = FRICalendarSession()
    let meetingAgent = FRIMeetingAgent()
    let inlineAgent = FRIInlineAgent()
    private var explicitTermination = false
    private var systemTermination = false
    private var logoutObserver: NSObjectProtocol?

    func applicationDidFinishLaunching(_ notification: Notification) {
        calendar.appInForeground = NSApp.isActive
        meetingAgent.attach(calendar)
        inlineAgent.calendar = calendar
        logoutObserver=NSWorkspace.shared.notificationCenter.addObserver(forName:NSWorkspace.willPowerOffNotification,object:nil,queue:.main) { [weak self] _ in
            MainActor.assumeIsolated { self?.systemTermination=true }
        }
        if (meetingAgent.enabled || UserDefaults.standard.bool(forKey:"FRI.Day.automatic")) && !calendar.ready { calendar.open() }
        if Self.launchedAtLogin { NSApp.hide(nil) }
    }

    private static var launchedAtLogin: Bool {
        let event = NSAppleEventManager.shared().currentAppleEvent
        return event?.eventID == kAEOpenApplication &&
            event?.paramDescriptor(forKeyword: keyAEPropData)?.enumCodeValue == keyAELaunchedAsLogInItem
    }

    func applicationDidBecomeActive(_ notification: Notification) { calendar.appInForeground = true }
    func applicationDidResignActive(_ notification: Notification) { calendar.appInForeground = false }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
    func applicationShouldOpenUntitledFile(_ sender: NSApplication) -> Bool { !Self.launchedAtLogin }
    func quitCompletely() { explicitTermination=true;NSApp.terminate(nil) }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if inlineAgent.enabled && !explicitTermination && !systemTermination { NSApp.hide(nil);return .terminateCancel }
        return .terminateNow
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let logoutObserver { NSWorkspace.shared.notificationCenter.removeObserver(logoutObserver) }
        meetingAgent.shutdown()
        inlineAgent.shutdown()
        calendar.setPeriodicUpdatesEnabled(false)
    }
}
#endif

@MainActor
@Observable
final class FRICalendarSession {
    enum CalendarView: String, CaseIterable { case day = "Feed", week = "Week", month = "Month", year = "Year" }
    enum Panel: String, Identifiable {
        case draft, search, manage, importPlans, widget, appearance, services, planner, availability, dayAssistant, collections
        var id: String { rawValue }
    }
    enum FileAction { case exportBackup, restoreBackup, exportAvailability, compareAvailability }

    #if os(macOS)
    var appInForeground = false
    #else
    let appInForeground = true
    #endif

    var animateCalendar: Bool { appInForeground && state.settings["motion"]?.bool != false }

    private(set) var state = CalendarState()
    private(set) var ready = false
    private(set) var opening = false
    private var pendingOpenURL: URL?
    private(set) var synthetic = false
    private var store: CalendarStore?
    @ObservationIgnored let spotifyPlayer = FRISpotifyPlayer()
    @ObservationIgnored let soundFeedback = FRISoundFeedback()
    @ObservationIgnored private let automaticWeather = WeatherAutoRefresh()
    @ObservationIgnored private var periodicUpdates: Task<Void, Never>?
    @ObservationIgnored private var weatherUpdatesEnabled = false
    #if os(macOS)
    @ObservationIgnored var revealCalendar: (() -> Void)?
    @ObservationIgnored let spotifyAccount = FRISpotifyConnect()
    @ObservationIgnored private var desktopWidgets: FRIDesktopWidgetManager?
    func addDesktopWidget() {
        guard ready else { return }
        desktopWidgets?.add()
    }
    func showDesktopWidgets() { desktopWidgets?.showAll() }
    #endif
    private var observedWrite: Date?
    private var undoState: CalendarUndo?
    private var reminderSchedule = ReminderSchedule()
    var canUndo: Bool { undoState != nil }
    var message: String?
    private(set) var readingSource = false
    @ObservationIgnored private var sourceRead: Task<Void, Never>?
    @ObservationIgnored private var sourceReadGeneration = UUID()
    var selectedSource: String?
    var panel: Panel?
    var serviceToShow: FRIService?
    var fileAction: FileAction?
    var view: CalendarView = .day
    var cursor: Date = .now
    var appointment: Appointment?
    #if os(macOS)
    var firstPlan: Appointment?
    var shortcutHelp = false
    var sidebarToggle = false
    private var firstEditorPending = false

    func prepareFirstPlan(_ item: Appointment?) {
        firstPlan = item
        firstEditorPending = true
        draftReviewIDs = nil
        draftStartingID = nil
        draftDeadline = false
    }

    func presentFirstPlanIfReady() {
        guard ready, firstEditorPending, panel == nil else { return }
        firstEditorPending = false
        panel = .draft
    }
    #endif
    var draftDeadline = false
    var draftReviewIDs: Set<String>?
    var draftStartingID: String?
    var dayHistory: [FRIDayMessage] = [.greeting]
    var onlyPending = false
    var collection: String?
    var restoreCandidate: CalendarState?
    var restoreIsLegacy = false
    var sourcePreviews: [String: Data] = [:]
    private var sourcePreviewOrder: [String] = []
    var matchResults: [DateInterval]?

    func open() {
        guard !opening else { return }
        do {
            if store == nil {
                #if DEBUG
                let environment = ProcessInfo.processInfo.environment
                let testID = environment["FRI_TEST_STORE_ID"].flatMap(UUID.init(uuidString:))
                if environment["FRI_SYNTHETIC_PREVIEW"] == "1" || testID != nil {
                    synthetic = environment["FRI_SYNTHETIC_PREVIEW"] == "1"
                    let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
                    let directory = testID.map { "FRI-Tests/\($0.uuidString)" } ?? "FRI-Synthetic"
                    store = CalendarStore(directory: root.appending(path: directory)) { _ in
                        // Fixed fixture key for Debug smoke runs with synthetic data only.
                        CryptoKit.SymmetricKey(data: Data(repeating: 0x46, count: 32))
                    }
                } else {
                    store = try CalendarStore.configured()
                }
                #else
                store = try CalendarStore.configured()
                #endif
            }
            guard let store else { throw CalendarError.unavailableStore }
            if !ready {
                opening = true
                message = nil
                Task {
                    defer { opening = false }
                    do {
                        let result = try await Task.detached {
                            var revision = try store.prepare()
                            if revision.state.migrateWorkspaceAppearance() {
                                revision = try store.update { $0.migrateWorkspaceAppearance() }
                            }
                            return (revision, store.modificationDate)
                        }.value
                        accept(result.0, stamp: result.1)
                    } catch {
                        ready = false
                        message = error.localizedDescription
                    }
                }
            } else {
                let stamp = store.modificationDate
                accept(try store.read(), stamp: stamp)
            }
        } catch {
            ready = false
            message = error.localizedDescription
        }
    }

    private func accept(_ revision: CalendarRevision, stamp: Date?) {
        var loaded = revision
        var effectiveStamp = stamp
        if loaded.state.migrateWorkspaceAppearance(), let store {
            do {
                loaded = try store.update { $0.migrateWorkspaceAppearance() }
                effectiveStamp = store.modificationDate
            } catch {
                ready = false
                message = error.localizedDescription
                return
            }
        }
        observedWrite = effectiveStamp
        if !ready { cursor = CalendarClock.date(loaded.state.active) ?? .now }
        if loaded.state != state || !ready {
            state = loaded.state
        }
        updateSpotifyPlayer()
        ready = true
        #if os(macOS)
        presentFirstPlanIfReady()
        #endif
        reconcileReminders()
        refreshWeatherAutomatically()
        #if os(macOS)
        if desktopWidgets == nil { desktopWidgets = FRIDesktopWidgetManager(calendar: self, sound: soundFeedback) }
        #endif
        if let pending = pendingOpenURL {
            pendingOpenURL = nil
            openURL(pending)
        }
    }

    private func updateSpotifyPlayer() {
        spotifyPlayer.largeText = state.settings["large"]?.bool == true
        if let playing = spotifyPlayer.resourceURL,
           state.settings["spotifyUrl"]?.string.flatMap(ServiceLinks.spotify) != playing {
            spotifyPlayer.close()
        }
    }

    func refreshIfChanged() {
        if store?.modificationDate != observedWrite { open() }
    }

    func setPeriodicUpdatesEnabled(_ enabled: Bool) {
        weatherUpdatesEnabled = enabled
        if !enabled {
            periodicUpdates?.cancel()
            periodicUpdates = nil
            automaticWeather.cancel()
            return
        }
        reconcileReminders()
        refreshWeatherAutomatically()
        guard periodicUpdates == nil else { return }
        periodicUpdates = Task { [weak self] in
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
                guard let self, !Task.isCancelled else { return }
                self.refreshIfChanged()
                self.reconcileReminders()
                self.refreshWeatherAutomatically()
            }
        }
    }

    func cancelAutomaticWeather() { automaticWeather.cancel() }

    private func refreshWeatherAutomatically() {
        guard weatherUpdatesEnabled, ready, panel != .services else { return }
        automaticWeather.refreshIfNeeded(settings: state.settings) { [weak self] forecast, expected in
            guard let self, let store = self.store, self.ready else { return }
            var previous = self.state
            let current = try store.update {
                previous = $0
                try $0.applyWeather(forecast, replacing: expected)
            }
            // A background cache update must not make a just-restored backup impossible to undo.
            if case let .restore(before, after) = self.undoState, after == previous {
                self.undoState = .restore(before: before, after: current.state)
            }
            self.accept(current, stamp: store.modificationDate)
            WidgetCenter.shared.reloadTimelines(ofKind: "FRIDayWidget")
        }
    }

    func newDraft(deadline: Bool, startingID: String? = nil) {
        guard ready else { return }
        #if os(macOS)
        firstPlan = nil
        #endif
        draftReviewIDs = nil
        draftStartingID = startingID
        draftDeadline = deadline
        show(.draft)
    }

    func reviewDrafts(_ ids: Set<String>) {
        guard ready, !ids.isEmpty else { return }
        draftStartingID = nil
        draftReviewIDs = ids
        show(.draft)
    }

    func show(_ destination: Panel) {
        guard ready else { return }
        #if os(macOS)
        revealCalendar?()
        #endif
        panel = destination
    }

    func showService(_ service: FRIService? = nil) {
        guard ready else { return }
        serviceToShow = service
        show(.services)
    }

    func requestFile(_ action: FileAction) {
        guard ready else { return }
        #if os(macOS)
        revealCalendar?()
        #endif
        fileAction = action
    }

    func select(_ day: String) {
        guard let date = CalendarClock.date(day) else { return }
        guard change({ state in
            state.active = day
            if !state.tabs.contains(day) { state.tabs.append(day) }
        }) else { return }
        cursor = date
        view = .day
        collection = nil
    }

    func closeTab(_ day: String) {
        _ = change { state in
            state.tabs.removeAll { $0 == day }
            if state.active == day { state.active = state.tabs.last ?? CalendarClock.day() }
        }
        cursor = CalendarClock.date(state.active) ?? .now
    }

    @discardableResult
    func change(undoable: Bool = false, _ update: (inout CalendarState) throws -> Void) -> Bool {
        do {
            guard let store else { throw CalendarError.unavailableStore }
            var previous = state
            let current = try store.update { latest in
                previous = latest
                try update(&latest)
            }
            observedWrite = store.modificationDate
            state = current.state
            spotifyPlayer.largeText = state.settings["large"]?.bool == true
            if previous.tasks != state.tasks || previous.drafts != state.drafts {
                undoState = undoable ? .appointments(before: previous, after: state) : nil
            }
            WidgetCenter.shared.reloadTimelines(ofKind: "FRIDayWidget")
            reconcileReminders()
            return true
        } catch {
            message = error.localizedDescription
            return false
        }
    }

    func undo() {
        guard let undo = undoState else { return }
        if change({ latest in latest = try undo.applying(to: latest) }) {
            undoState = nil
            updateSpotifyPlayer()
            cursor = CalendarClock.date(state.active) ?? .now
            appointment = appointment.flatMap { selected in state.tasks.first { $0.id == selected.id } }
        }
    }

    func cancelSourceRead() {
        sourceReadGeneration = UUID()
        sourceRead?.cancel()
        sourceRead = nil
        readingSource = false
    }

    func readSource(label: String, links: [String], cacheKey: String? = nil, work: @escaping @Sendable () async throws -> SourceRead) {
        cancelSourceRead()
        let generation = UUID()
        let startingPanel = panel
        let startingSource = selectedSource
        sourceReadGeneration = generation
        readingSource = true
        message = nil
        sourceRead = Task {
            defer {
                if sourceReadGeneration == generation {
                    readingSource = false
                    sourceRead = nil
                }
            }
            do {
                let result: SourceRead
                if let cached = state.importCache.first(where: { $0.key == cacheKey }) {
                    result = SourceRead(rows: cached.rows, warnings: cached.warnings)
                } else { result = try await work() }
                try Task.checkCancellation()
                guard sourceReadGeneration == generation else { return }
                guard !result.rows.isEmpty else { throw SourceFailure(result.warnings.first ?? "No plans found in this source.") }
                let planner = try SourcePlanner()
                let candidates = try planner.limitedRows(result.rows).map { try planner.normalized($0) }
                let rows = try candidates.filter { row in
                    // A cancellation/update can refer to an older appointment.
                    // The lifecycle core must receive it to match and review it.
                    if row["operation"]?.string != "create" { return true }
                    return try !planner.past(row)
                }
                guard !rows.isEmpty else { throw SourceFailure("All plans in this source have already passed.") }
                var warnings = result.warnings
                if rows.count < result.rows.count { warnings.append("\(result.rows.count - rows.count) past or excess plans skipped.") }
                var batch = PreparedSource(label: label, rows: rows, links: links, warnings: warnings)
                if try rows.contains(where: { try planner.question($0) != nil }) { batch.status = "attention" }
                var summary = ""
                var held = 0
                if change({ state in
                    try state.stageSource(batch)
                    if let cacheKey {
                        let entry = SourceCacheEntry(key: cacheKey, result: SourceRead(rows: rows, warnings: result.warnings))
                        if try JSONEncoder().encode(entry).count < 200_000 {
                            state.importCache.removeAll { $0.key == cacheKey }
                            state.importCache.insert(entry, at: 0)
                            state.importCache = Array(state.importCache.prefix(12))
                        }
                    }
                    let outcome = try planner.refresh(&state)
                    held = outcome.held
                    summary = "Added \(outcome.added) · Needs attention \(outcome.held) · Skipped \(outcome.skipped)"
                }) {
                    guard sourceReadGeneration == generation else { return }
                    if let image = result.previewImage, image.count <= 2 * 1024 * 1024 {
                        sourcePreviews[batch.id] = image
                        sourcePreviewOrder.removeAll { sourcePreviews[$0] == nil }
                        sourcePreviewOrder.append(batch.id)
                        while sourcePreviewOrder.count > 5 {
                            sourcePreviews.removeValue(forKey: sourcePreviewOrder.removeFirst())
                        }
                    }
                    message = summary
                    guard panel == startingPanel, selectedSource == startingSource,
                          startingPanel == .importPlans else { return }
                    if held > 0 {
                        selectedSource = batch.id
                    } else {
                        selectedSource = nil
                        panel = nil
                    }
                }
            } catch {
                if sourceReadGeneration == generation && !Task.isCancelled { message = error.localizedDescription }
            }
        }
    }

    func refreshSources() {
        var feedback = ""
        if change({ state in
            let result = try SourcePlanner().refresh(&state)
            feedback = "Added \(result.added) · Needs attention \(result.held) · Skipped \(result.skipped)"
        }) { message = feedback }
    }

    func addDrafts(_ drafts: [Appointment]) -> Bool {
        change { $0.stageDrafts(drafts) }
    }

    func save(_ plans: [Appointment], editing base: Appointment? = nil, allowOverlap: Bool = false) -> Bool {
        change(undoable: true) { state in
            for incoming in plans {
                var item = incoming
                var targetIndex: Int?
                if let base {
                    guard let index = state.tasks.firstIndex(where: { $0.id == base.id }) else { throw CalendarError.missingAppointment }
                    targetIndex = index
                    let current = state.tasks[index]
                    if item.title == base.title { item.title = current.title }
                    if item.date == base.date { item.date = current.date }
                    if item.time == base.time { item.time = current.time }
                    if item.duration == base.duration { item.duration = current.duration }
                    if item.kind == base.kind { item.kind = current.kind }
                    if item.category == base.category { item.category = current.category }
                    if item.location == base.location { item.location = current.location }
                    if item.flexible == base.flexible { item.flexible = current.flexible }
                    if item.notes == base.notes { item.notes = current.notes }
                    item.done = current.done
                    item.retainSourceMetadata(from: current)
                }
                item.clearAllDayIfTimed()
                try item.validate()
                if !item.isDeadline, item.duration == 0 { throw CalendarError.invalidAppointment }
                if !allowOverlap, let overlap = item.conflict(in: state.tasks) { throw CalendarError.overlap(overlap.title) }
                if let targetIndex { state.tasks[targetIndex] = item }
                else if !state.tasks.contains(where: { $0.id == item.id }) { state.tasks.append(item) }
                state.finished.removeAll { $0.string == item.date || $0.string == base?.date }
                state.drafts.removeAll { $0.id == item.id }
            }
        }
    }

    @discardableResult
    func setDoneWithoutOpening(_ item: Appointment) -> Bool {
        setDone(item, showDetails: false)
    }

    @discardableResult
    func setDone(_ item: Appointment, showDetails: Bool = true) -> Bool {
        let saved = change(undoable: true, { latest in
            guard let index = latest.tasks.firstIndex(where: { $0.id == item.id }) else { throw CalendarError.missingAppointment }
            latest.tasks[index].done = !item.done
            if item.done { latest.finished.removeAll { $0.string == item.date } }
        })
        if saved, showDetails {
            appointment = state.tasks.first { $0.id == item.id }
        }
        return saved
    }

    func remove(_ ids: Set<String>) {
        if change(undoable: true, { state in
            let days = Set(state.tasks.filter { ids.contains($0.id) }.map(\.date))
            state.tasks.removeAll { ids.contains($0.id) }
            state.finished.removeAll { $0.string.map(days.contains) ?? false }
        }) {
            appointment = nil
        }
    }

    func updateSetting(_ key: String, _ value: JSONValue?) {
        _ = change { $0.settings[key] = value }
        if key == "sounds" { reconcileReminders(force: true) }
    }

    func restore() {
        guard let backup = restoreCandidate, let store else { return }
        do {
            var replacement = backup
            replacement.migrateWorkspaceAppearance()
            let result = try store.restore(replacement)
            observedWrite = store.modificationDate
            state = result.restored.state
            updateSpotifyPlayer()
            undoState = .restore(before: result.previous, after: state)
            cursor = CalendarClock.date(state.active) ?? .now
            WidgetCenter.shared.reloadTimelines(ofKind: "FRIDayWidget")
            reconcileReminders(force: true)
        } catch {
            message = error.localizedDescription
        }
        restoreCandidate = nil
    }

    func openURL(_ url: URL) {
        guard ready else { pendingOpenURL = url; return }
        guard url.scheme == "fri", url.user == nil, url.password == nil,
              url.port == nil, url.query == nil, url.fragment == nil else { message = "This FRI link is invalid."; return }
        let parts = url.pathComponents.dropFirst()
        guard parts.count == 1, let value = parts.first else { message = "This FRI link is invalid."; return }
        switch url.host {
        case "day":
            guard CalendarClock.date(value) != nil else { message = "This calendar date is invalid."; return }
            select(value)
        case "task":
            guard let task = state.tasks.first(where: { $0.id == value }) else {
                message = CalendarError.missingAppointment.localizedDescription
                return
            }
            select(task.date)
            appointment = task
        default: message = "This FRI link is invalid."
        }
    }

    func setReminders(_ enabled: Bool) async {
        if enabled {
            do {
                guard try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) else {
                    message = "Notifications are disabled in system settings."
                    return
                }
            } catch {
                message = error.localizedDescription
                return
            }
        }
        updateSetting("reminders", .bool(enabled))
        reconcileReminders(force: true)
    }

    private var reminderUpdate: Task<Void, Never>?

    private func reconcileReminders(force: Bool = false) {
        guard ready else { return }
        let tasks = state.settings["reminders"]?.bool == true ? state.tasks : []
        guard let plans = reminderSchedule.update(for: tasks, force: force) else { return }
        let previous = reminderUpdate
        reminderUpdate = Task {
            await previous?.value
            guard !Task.isCancelled else { return }
            let soundEnabled = state.settings["sounds"]?.bool ?? true
            let failure = await FRIAppointmentsNotification.reconcile(plans, soundEnabled: soundEnabled)
            if !Task.isCancelled, let failure {
                reminderSchedule.retryAfterFailure()
                message = failure
            }
        }
        previous?.cancel()
    }
}

@MainActor
private final class FRIAppointmentsNotification: NSObject, UNUserNotificationCenterDelegate {
    static let shared = FRIAppointmentsNotification()

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter,
                                            willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        // Keep the same private heads-up while the user is working inside FRI.
        notification.request.identifier.hasPrefix("fri.appointment.") ? [.banner, .list, .sound] : []
    }

    static func reconcile(_ plans: [ReminderPlan], soundEnabled: Bool) async -> String? {
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        let delivered = await center.deliveredNotifications()
        guard !Task.isCancelled else { return nil }
        let receiptKey = "FRI.localReminderReceipts.v1"
        var receipts = UserDefaults.standard.data(forKey: receiptKey)
            .flatMap { try? JSONDecoder().decode(ReminderReceipts.self, from: $0) } ?? ReminderReceipts()
        receipts.retain(plans)
        defer {
            if let data = try? JSONEncoder().encode(receipts) {
                UserDefaults.standard.set(data, forKey: receiptKey)
            }
        }
        let wanted = Set(plans.map(\.identifier))
        center.removePendingNotificationRequests(withIdentifiers: pending.map(\.identifier).filter {
            $0.hasPrefix("fri.appointment.") && !wanted.contains($0)
        })
        center.removeDeliveredNotifications(withIdentifiers: delivered.map { $0.request.identifier }.filter {
            $0.hasPrefix("fri.appointment.") && !wanted.contains($0)
        })
        for plan in plans {
            guard !Task.isCancelled else { return nil }
            guard plan.startsAt > .now else { continue }
            // A waiting reminder keeps the sound it was created with, so it is
            // added again when the sound setting changed. A delivered one is not.
            let waiting = pending.first { $0.identifier == plan.identifier }
            let existing = waiting ?? delivered.first { $0.request.identifier == plan.identifier }?.request
            let soundChanged = waiting.map { ($0.content.sound != nil) != soundEnabled } ?? false
            if !soundChanged, let stamp = existing?.content.userInfo["appointmentStart"] as? Double,
               stamp == plan.startsAt.timeIntervalSince1970 {
                // Migrate requests accepted before local receipts were introduced.
                let fireDate = (existing?.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate()
                    ?? Date.distantPast
                receipts.record(plan, firesAt: fireDate)
                continue
            }
            // Notification Center forgets dismissed alerts. OS acceptance plus an
            // elapsed fire date prevents recreating the same alert after relaunch.
            guard !receipts.hasElapsed(plan) else { continue }
            let content = UNMutableNotificationContent()
            content.title = "FRI · Coming up"
            content.body = "You have an appointment soon. Open FRI to view it."
            content.sound = soundEnabled ? .default : nil
            content.userInfo = ["appointmentStart": plan.startsAt.timeIntervalSince1970]
            let fireDate = max(plan.firesAt, Date.now.addingTimeInterval(1))
            let trigger = UNCalendarNotificationTrigger(
                dateMatching: CalendarClock.local.dateComponents([.year, .month, .day, .hour, .minute, .second], from: fireDate),
                repeats: false
            )
            do {
                try await center.add(UNNotificationRequest(identifier: plan.identifier, content: content, trigger: trigger))
                receipts.record(plan, firesAt: fireDate)
            }
            catch { return "FRI could not schedule reminders. Check notification access in system settings and try again." }
        }
        return nil
    }
}

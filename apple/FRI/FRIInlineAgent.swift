#if os(macOS)
import AppKit
@preconcurrency import Carbon
@preconcurrency import ApplicationServices
import FRICore
@preconcurrency import ScreenCaptureKit
import SwiftUI
import Vision
import ServiceManagement

@MainActor @Observable final class FRIInlineAgent {
    private(set) var selected: SCWindow?
    private(set) var enabled = false
    private(set) var paused = false
    private(set) var excluded = UserDefaults.standard.stringArray(forKey: "FRI.Day.excluded") ?? []
    private(set) var status = "Đang tắt"
    private(set) var mode = UserDefaults.standard.string(forKey:"FRI.Day.mode") ?? "typing"
    private(set) var selectedAppName: String?
    private var selectedBundle: String?
    var loginEnabled: Bool { SMAppService.mainApp.status == .enabled || SMAppService.mainApp.status == .requiresApproval }
    @ObservationIgnored private var editElement: AXUIElement?
    private var editIdentity = 0
    private var loop: Task<Void, Never>?
    private var recognizer: InlineCaptureRecognition?
    private var chip: NSPanel?
    private var underlines: [NSPanel] = []
    private var lastRects: [NSRect] = []
    private var editor: NSPanel?
    private var proposal: InlineCaptureProposal?
    private var lastText = ""
    private var lastEditedText: String?
    private var lastEditedCaret = -1
    private var dismissed = Set<String>()
    private var generation = 0
    // Sleep, user switching and the lock screen overlap; each ends on its own.
    private var suspendedBy = Set<String>()
    private var suspended: Bool { !suspendedBy.isEmpty }
    @ObservationIgnored private var workspaceObservers: [NSObjectProtocol] = []
    @ObservationIgnored private var lockObservers: [NSObjectProtocol] = []
    weak var calendar: FRICalendarSession?

    init() {
        let workspace = NSWorkspace.shared.notificationCenter
        for (name, reason, value) in [(NSWorkspace.willSleepNotification,"sleep",true),(NSWorkspace.didWakeNotification,"sleep",false),
                                      (NSWorkspace.sessionDidResignActiveNotification,"session",true),(NSWorkspace.sessionDidBecomeActiveNotification,"session",false)] {
            workspaceObservers.append(workspace.addObserver(forName:name,object:nil,queue:.main) { [weak self] _ in Task { @MainActor in self?.setSuspended(value,by:reason) } })
        }
        for (name, value) in [("com.apple.screenIsLocked",true),("com.apple.screenIsUnlocked",false)] {
            lockObservers.append(DistributedNotificationCenter.default().addObserver(forName:Notification.Name(name),object:nil,queue:.main) { [weak self] _ in Task { @MainActor in self?.setSuspended(value,by:"lock") } })
        }
        if UserDefaults.standard.bool(forKey: "FRI.Day.automatic") {
            let wasPaused=UserDefaults.standard.bool(forKey:"FRI.Day.paused")
            Task { [weak self] in
                await self?.start(askPermission:false)
                if wasPaused { self?.pause() }
            }
        }
    }
    private func setSuspended(_ value: Bool, by reason: String) { if value { suspendedBy.insert(reason) } else { suspendedBy.remove(reason) }; generation += 1; clearEditing() }
    func shutdown() {
        stop(persist:false)
        workspaceObservers.forEach { NSWorkspace.shared.notificationCenter.removeObserver($0) }; workspaceObservers.removeAll()
        lockObservers.forEach { DistributedNotificationCenter.default().removeObserver($0) }; lockObservers.removeAll()
    }

    func start(askPermission: Bool = true, registerLogin: Bool = true) async {
        if mode == "typing" {
            let options=[kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String:askPermission] as CFDictionary
            guard AXIsProcessTrustedWithOptions(options) else { status="Cho phép Fri trong Cài đặt hệ thống → Quyền riêng tư → Trợ năng, rồi bật lại Day."; return }
        } else {
            guard CGPreflightScreenCaptureAccess() || (askPermission && CGRequestScreenCaptureAccess()) else { status = "Cho phép Ghi màn hình để đọc văn bản đang hiển thị."; return }
        }
        loop?.cancel(); generation += 1; enabled = true; paused = false
        UserDefaults.standard.set(true,forKey:"FRI.Day.automatic")
        UserDefaults.standard.set(false,forKey:"FRI.Day.paused")
        status = "Đang tự nhận diện trong cửa sổ bạn sử dụng"
        if askPermission && registerLogin { await setLogin(true) }
        loop = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                await self.sample()
                do { try await Task.sleep(for: .milliseconds(self.mode == "typing" ? 250 : 1100)) } catch { return }
            }
        }
    }
    func setMode(_ value: String) async {
        guard ["typing","visible"].contains(value) else { return }
        let restart=enabled,wasPaused=paused;stop(persist:false);mode=value;UserDefaults.standard.set(value,forKey:"FRI.Day.mode")
        if restart {
            await start(registerLogin:false)
            if wasPaused && enabled { pause() }
        }
    }
    func setLogin(_ value: Bool) async {
        do {
            if value { try SMAppService.mainApp.register() } else { try await SMAppService.mainApp.unregister() }
            if SMAppService.mainApp.status == .requiresApproval { status="Cho phép Fri trong Cài đặt hệ thống → Mục đăng nhập." }
        } catch { status="Day đang chạy; chưa đăng ký được mở khi đăng nhập. \(error.localizedDescription)" }
    }
    func pause() { paused = true; generation += 1; clearEditing(); UserDefaults.standard.set(true,forKey:"FRI.Day.paused"); status = "Đã tạm dừng" }
    func resume() { paused = false; generation += 1; clearEditing(); UserDefaults.standard.set(false,forKey:"FRI.Day.paused"); status = "Đang tự nhận diện trong cửa sổ bạn sử dụng" }
    func stop(persist: Bool = true) { loop?.cancel(); loop = nil; enabled = false; paused = false; selected = nil; generation += 1; clearEditing(); dismissed.removeAll(); status = "Đang tắt"; if persist { UserDefaults.standard.set(false,forKey:"FRI.Day.automatic"); UserDefaults.standard.set(false,forKey:"FRI.Day.paused"); Task { await setLogin(false) } } }
    func excludeCurrentApp() {
        guard let id = selectedBundle ?? selected?.owningApplication?.bundleIdentifier, !id.isEmpty else { return }
        if !excluded.contains(id) { excluded.append(id) }
        UserDefaults.standard.set(excluded,forKey:"FRI.Day.excluded"); generation += 1; hideHint()
    }
    func clearExclusions() { excluded=[]; UserDefaults.standard.removeObject(forKey:"FRI.Day.excluded") }
    private func hideHint() { chip?.orderOut(nil); chip = nil; underlines.forEach { $0.orderOut(nil) }; underlines=[]; proposal = nil; lastText = "";lastRects=[] }
    private func clearEditing() { editElement=nil;lastEditedText=nil;lastEditedCaret = -1;dismissed.removeAll();recognizer?.resetEditing();hideHint() }
    private func sampleEditing() {
        guard enabled,!paused,!suspended,!IsSecureEventInputEnabled(),AXIsProcessTrusted(),
              let app=NSWorkspace.shared.frontmostApplication,app.processIdentifier != ProcessInfo.processInfo.processIdentifier,
              !excluded.contains(app.bundleIdentifier ?? ""),
              (app.localizedName ?? "").range(of:#"codex|chatgpt|password|bitwarden|keepass|lastpass"#,options:[.regularExpression,.caseInsensitive]) == nil,
              let sample=FRIEditAccessibility.read(pid:app.processIdentifier) else { clearEditing(); return }
        if recognizer == nil { recognizer=try? InlineCaptureRecognition() }
        if editElement == nil || !CFEqual(editElement,sample.element) { recognizer?.resetEditing();editElement=sample.element;editIdentity += 1;lastEditedText=nil;dismissed.removeAll();hideHint() }
        selectedBundle=app.bundleIdentifier;selectedAppName=app.localizedName
        let unchanged = lastEditedText == sample.text && lastEditedCaret == sample.caret
        if lastEditedText != sample.text { dismissed.removeAll() }
        lastEditedText=sample.text;lastEditedCaret=sample.caret
        guard let item=recognizer?.observeEdit(sample.text,controlID:"\(app.processIdentifier):\(editIdentity)",caret:sample.caret) ?? (unchanged ? proposal : nil),
              !dismissed.contains(item.text),let span=item.sourceSpan else { hideHint();return }
        let rects=FRIEditAccessibility.rectangles(sample,start:span.start,end:span.end)
        guard !rects.isEmpty,NSWorkspace.shared.frontmostApplication?.processIdentifier==app.processIdentifier,
              let current=FRIEditAccessibility.read(pid:app.processIdentifier),CFEqual(sample.element,current.element),current.text==sample.text,current.caret==sample.caret else { hideHint();return }
        show(item,rects:rects)
    }
    private func current(_ source: SCWindow) -> Bool {
        guard enabled, !paused, !suspended, !IsSecureEventInputEnabled(), CGPreflightScreenCaptureAccess(),
              NSWorkspace.shared.frontmostApplication?.processIdentifier == source.owningApplication?.processID else { return false }
        let info = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]
        guard let front = info?.first(where: { ($0[kCGWindowLayer as String] as? Int) == 0 && ($0[kCGWindowOwnerPID as String] as? Int32) == source.owningApplication?.processID }) else { return false }
        return front[kCGWindowNumber as String] as? CGWindowID == source.windowID && front[kCGWindowName as String] as? String == source.title
    }
    private func sample() async {
        guard editor == nil else { return }
        if mode == "typing" { sampleEditing();return }
        guard enabled, !paused, !suspended, !IsSecureEventInputEnabled(), CGPreflightScreenCaptureAccess(),
              let frontApp = NSWorkspace.shared.frontmostApplication,
              frontApp.processIdentifier != ProcessInfo.processInfo.processIdentifier,
              !excluded.contains(frontApp.bundleIdentifier ?? "") else { hideHint(); return }
        let epoch = generation
        do {
            // Automatically follow the foreground window after one-time opt-in.
            let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
            guard let source = content.windows.first(where: { $0.windowLayer == 0 && $0.owningApplication?.processID == frontApp.processIdentifier && current($0) }), epoch == generation,
                  let name=source.title, !name.isEmpty,
                  (name+" "+(frontApp.localizedName ?? "")).range(of:#"password|mật khẩu|sign.?in|đăng nhập|payment|thanh toán|1password|bitwarden|keepass|lastpass|codex|chatgpt|incognito|inprivate|private browsing"#,options:[.regularExpression,.caseInsensitive]) == nil else { hideHint(); return }
            selected=source
            let config = SCStreamConfiguration(); config.capturesAudio = false; config.showsCursor = false; config.ignoreShadowsSingleWindow = true
            let scale=min(1.5,1600/max(source.frame.width,source.frame.height))
            config.width = max(1,Int(source.frame.width*scale)); config.height = max(1,Int(source.frame.height*scale))
            let image = try await SCScreenshotManager.captureImage(contentFilter: SCContentFilter(desktopIndependentWindow: source), configuration: config)
            let rows = try await Task.detached(priority: .utility) {
                let request = VNRecognizeTextRequest(); request.recognitionLevel = .accurate; request.usesLanguageCorrection = true
                let supported = try request.supportedRecognitionLanguages(); request.recognitionLanguages = ["vi-VN", "en-US"].filter(supported.contains)
                try VNImageRequestHandler(cgImage: image).perform([request])
                return (request.results ?? []).compactMap { observation -> InlineOCRRow? in
                    guard let text = observation.topCandidates(1).first, text.confidence >= 0.55 else { return nil }
                    var words: [InlineOCRWord] = []
                    text.string.enumerateSubstrings(in:text.string.startIndex..<text.string.endIndex,options:.byWords) { _,range,_,_ in
                        if let box=try? text.boundingBox(for:range) {
                            let offset=NSRange(range,in:text.string)
                            words.append(InlineOCRWord(start:offset.location,end:offset.location+offset.length,rect:box.boundingBox))
                        }
                    }
                    return InlineOCRRow(text: text.string, words: words)
                }
            }.value
            guard !Task.isCancelled, epoch == generation, current(source) else { hideHint(); return }
            if recognizer == nil { recognizer = try InlineCaptureRecognition() }
            guard let row = rows.first(where: { !dismissed.contains($0.text) && recognizer?.analyze($0.text) != nil }), let item = recognizer?.analyze(row.text) else { hideHint(); return }
            let words=row.words.filter { $0.end > item.span.start && $0.start < item.span.end }
            guard let first=words.first else { hideHint(); return }
            let box=words.dropFirst().reduce(first.rect) { $0.union($1.rect) }
            let top = NSScreen.screens.first?.frame.maxY ?? 0
            let rect = NSRect(x: source.frame.minX + box.minX * source.frame.width,
                y: top - source.frame.maxY + box.minY * source.frame.height,
                width: box.width * source.frame.width, height: box.height * source.frame.height)
            show(item, at: rect)
        } catch { hideHint(); status = "Nguồn tạm dừng. Kiểm tra cửa sổ và quyền." }
    }
    private func show(_ item: InlineCaptureProposal, at rect: NSRect) {
        show(item,rects:[rect])
    }
    private func show(_ item: InlineCaptureProposal, rects: [NSRect]) {
        guard let rect=rects.first else { hideHint();return }
        guard let display = NSScreen.screens.first(where: { $0.visibleFrame.intersects(rect) }) else { hideHint(); return }
        guard rects.allSatisfy({ display.visibleFrame.contains($0) }) else { hideHint();return }
        if lastText == item.text,lastRects==rects,chip != nil { return }
        hideHint(); proposal = item; lastText = item.text;lastRects=rects
        let panel = NSPanel(contentRect: NSRect(x:0,y:0,width:190,height:38), styleMask:[.nonactivatingPanel,.borderless], backing:.buffered, defer:false)
        panel.level = .floating; panel.hidesOnDeactivate = false; panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = true
        panel.contentView = NSHostingView(rootView: HStack(spacing: 2) {
            Button { self.review() } label: { Label(item.language == "en" ? "Add to Fri" : "Thêm vào Fri", systemImage:"calendar.badge.plus").padding(.horizontal,8).frame(minHeight:32) }.buttonStyle(.plain)
            Button { self.dismissed.insert(item.text); self.hideHint() } label: { Image(systemName:"xmark").frame(width:28,height:32) }.buttonStyle(.plain).accessibilityLabel("Bỏ qua gợi ý")
        }.font(.system(size:13)).padding(3).background(.background,in:RoundedRectangle(cornerRadius:9)).overlay(RoundedRectangle(cornerRadius:9).stroke(.secondary.opacity(0.3),lineWidth:1)))
        position(panel,above:rect,area:display.visibleFrame); chip=panel; panel.orderFrontRegardless()
        for rect in rects {
            let line = NSPanel(contentRect:NSRect(x:rect.minX,y:rect.minY-1,width:rect.width,height:rect.height+2),styleMask:[.nonactivatingPanel,.borderless],backing:.buffered,defer:false)
            line.backgroundColor = .clear; line.isOpaque = false; line.level = .floating; line.ignoresMouseEvents = true; line.hidesOnDeactivate = false; line.hasShadow = false
            line.contentView = NSHostingView(rootView: RoundedRectangle(cornerRadius:3).fill(Color(nsColor:.systemTeal).opacity(0.16))
                .overlay(alignment:.bottom) { Rectangle().fill(Color(nsColor:.systemTeal)).frame(height:2) }.accessibilityHidden(true))
            underlines.append(line); line.orderFrontRegardless()
        }
    }
    private func position(_ panel: NSPanel, above rect: NSRect, area: NSRect) {
        let y = rect.maxY + panel.frame.height + 8 <= area.maxY ? rect.maxY + 8 : rect.minY - panel.frame.height - 8
        panel.setFrameOrigin(NSPoint(x:max(area.minX+8,min(rect.minX,area.maxX-panel.frame.width-8)),y:max(area.minY+8,min(y,area.maxY-panel.frame.height-8))))
    }
    func review() {
        guard let proposal, let calendar, calendar.ready, let chip else { return }
        let anchor = chip.frame
        let area = (chip.screen ?? NSScreen.main)?.visibleFrame ?? anchor.insetBy(dx:-220,dy:-300)
        hideHint()
        let panel=InlineEditorPanel(contentRect:NSRect(origin:anchor.origin,size:NSSize(width:420,height:560)),styleMask:[.titled,.closable,.resizable],backing:.buffered,defer:false)
        panel.title="Day · Tạo lịch mới"
        // Clamp the outer frame, including the title bar, when the label is near
        // a screen edge. The grouped form scrolls inside a shorter display.
        let width = min(panel.frame.width,area.width-16), height = min(panel.frame.height,area.height-16)
        panel.setFrame(NSRect(x:max(area.minX+8,min(anchor.minX,area.maxX-width-8)),
                              y:max(area.minY+8,min(anchor.minY,area.maxY-height-8)),width:width,height:height),display:false)
        panel.minSize=NSSize(width:min(340,width),height:min(450,height))
        panel.onClose = { [weak self] in self?.dismissed.insert(proposal.text); self?.editor = nil }
        panel.contentView=NSHostingView(rootView:FRIInlineEditor(proposal:proposal,save:{ item,confirm,overlap in
            var failure: Error?
            guard calendar.change({ state in do { _ = try InlineCaptureSave.append(item,to:&state,proposal:proposal,confirmNew:confirm,allowOverlap:overlap) } catch { failure = error; throw error } }) else { throw failure ?? SourceFailure(calendar.message ?? "Chưa lưu được lịch.") }
            self.dismissed.insert(proposal.text); self.editor?.orderOut(nil); self.editor=nil
        },cancel:{ self.dismissed.insert(proposal.text); self.editor?.orderOut(nil); self.editor=nil }))
        editor=panel; NSApp.activate(ignoringOtherApps:true); panel.makeKeyAndOrderFront(nil)
    }
}
private struct InlineOCRWord: Sendable { let start: Int; let end: Int; let rect: CGRect }
private struct InlineOCRRow: Sendable { let text: String; let words: [InlineOCRWord] }
private final class InlineEditorPanel: NSPanel {
    var onClose: (() -> Void)?
    override func close() { onClose?(); super.close() }
}
struct FRIInlineAgentSettings: View {
    @Bindable var agent: FRIInlineAgent
    var body: some View {
        Form {
            Text("Day · Nhãn nhỏ").font(.title2.bold())
            Picker("Nhận diện từ",selection:Binding(get:{agent.mode},set:{ value in Task { await agent.setMode(value) } })) {
                Text("Lời hẹn đang gõ").tag("typing")
                Text("Văn bản hiển thị, có thể gồm tin cũ").tag("visible")
            }
            Text(agent.status).foregroundStyle(.secondary)
            if agent.enabled {
                Button(agent.paused ? "Tiếp tục" : "Tạm dừng") { if agent.paused { agent.resume() } else { agent.pause() } }
                Button("Tắt nhận diện tự động") { agent.stop() }
                if let name=agent.selectedAppName ?? agent.selected?.owningApplication?.applicationName { Button("Bỏ qua ứng dụng \(name)") { agent.excludeCurrentApp() } }
            } else {
                Button("Bật nhận diện tự động…") { Task { await agent.start() } }
            }
            if !agent.excluded.isEmpty { Button("Đặt lại ứng dụng đã bỏ qua") { agent.clearExclusions() } }
            Toggle("Chạy Day khi đăng nhập máy",isOn:Binding(get:{agent.loginEnabled},set:{ value in Task { await agent.setLogin(value) } }))
            DisclosureGroup("Quyền riêng tư") {
                Text("Đọc ô đang gõ trên thiết bị. Chỉ lưu lịch khi bạn xác nhận. Day tiếp tục ở thanh menu khi đóng lịch; chọn “Dừng Day và thoát hoàn toàn” để kết thúc.")
            }
        }.formStyle(.grouped).frame(minWidth:380,minHeight:400)
    }
}
#endif

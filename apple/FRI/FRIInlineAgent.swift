#if os(macOS)
import AppKit
import Carbon
import FRICore
import ScreenCaptureKit
import SwiftUI
import Vision

@MainActor @Observable final class FRIInlineAgent {
    private(set) var windows: [SCWindow] = []
    private(set) var selected: SCWindow?
    private(set) var enabled = false
    private(set) var status = "Đang tắt"
    private var loop: Task<Void, Never>?
    private var recognizer: InlineCaptureRecognition?
    private var chip: NSPanel?
    private var underline: NSPanel?
    private var editor: NSPanel?
    private var proposal: InlineCaptureProposal?
    private var lastText = ""
    private var dismissed = Set<String>()
    private var generation = 0
    private var suspended = false
    @ObservationIgnored private var workspaceObservers: [NSObjectProtocol] = []
    @ObservationIgnored private var lockObservers: [NSObjectProtocol] = []
    weak var calendar: FRICalendarSession?

    init() {
        let workspace = NSWorkspace.shared.notificationCenter
        for name in [NSWorkspace.willSleepNotification, NSWorkspace.sessionDidResignActiveNotification] {
            workspaceObservers.append(workspace.addObserver(forName:name,object:nil,queue:.main) { [weak self] _ in Task { @MainActor in self?.setSuspended(true) } })
        }
        for name in [NSWorkspace.didWakeNotification, NSWorkspace.sessionDidBecomeActiveNotification] {
            workspaceObservers.append(workspace.addObserver(forName:name,object:nil,queue:.main) { [weak self] _ in Task { @MainActor in self?.setSuspended(false) } })
        }
        for (name, value) in [("com.apple.screenIsLocked",true),("com.apple.screenIsUnlocked",false)] {
            lockObservers.append(DistributedNotificationCenter.default().addObserver(forName:Notification.Name(name),object:nil,queue:.main) { [weak self] _ in Task { @MainActor in self?.setSuspended(value) } })
        }
    }
    private func setSuspended(_ value: Bool) { suspended=value; generation += 1; hideHint() }
    func shutdown() {
        stop()
        workspaceObservers.forEach { NSWorkspace.shared.notificationCenter.removeObserver($0) }; workspaceObservers.removeAll()
        lockObservers.forEach { DistributedNotificationCenter.default().removeObserver($0) }; lockObservers.removeAll()
    }

    func refresh(ask: Bool = false) async {
        guard CGPreflightScreenCaptureAccess() || (ask && CGRequestScreenCaptureAccess()) else { status = "Cho phép Ghi màn hình để chọn cửa sổ."; return }
        do {
            let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
            windows = content.windows.filter { w in
                guard w.windowLayer == 0, let name = w.title, !name.isEmpty, w.owningApplication?.processID != ProcessInfo.processInfo.processIdentifier else { return false }
                return name.range(of: #"password|mật khẩu|sign.?in|đăng nhập|payment|thanh toán|1password|bitwarden|keepass|lastpass|codex|chatgpt"#, options: [.regularExpression, .caseInsensitive]) == nil
            }
        } catch { status = "Không đọc được danh sách cửa sổ." }
    }
    func select(_ window: SCWindow) {
        stop(); selected = window; enabled = true; status = "Đang bật cho " + (window.title ?? "cửa sổ đã chọn")
        loop = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                await self.sample()
                do { try await Task.sleep(for: .milliseconds(1100)) } catch { return }
            }
        }
    }
    func pause() { enabled = false; generation += 1; hideHint(); status = "Đã tạm dừng" }
    func resume() { if let selected { select(selected) } }
    func stop() { loop?.cancel(); loop = nil; enabled = false; selected = nil; generation += 1; hideHint(); dismissed.removeAll(); status = "Đang tắt" }
    private func hideHint() { chip?.orderOut(nil); chip = nil; underline?.orderOut(nil); underline = nil; proposal = nil; lastText = "" }
    private func current(_ source: SCWindow) -> Bool {
        guard enabled, !suspended, !IsSecureEventInputEnabled(), CGPreflightScreenCaptureAccess(),
              NSWorkspace.shared.frontmostApplication?.processIdentifier == source.owningApplication?.processID else { return false }
        let info = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]
        guard let front = info?.first(where: { ($0[kCGWindowLayer as String] as? Int) == 0 && ($0[kCGWindowOwnerPID as String] as? Int32) == source.owningApplication?.processID }) else { return false }
        return front[kCGWindowNumber as String] as? CGWindowID == source.windowID && front[kCGWindowName as String] as? String == source.title
    }
    private func sample() async {
        guard editor == nil else { return }
        guard let selected, current(selected) else { hideHint(); return }
        let epoch = generation
        do {
            // Re-fetch the same identity to keep geometry valid after moving/resizing.
            let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
            guard let source = content.windows.first(where: { $0.windowID == selected.windowID && $0.title == selected.title && $0.owningApplication?.processID == selected.owningApplication?.processID }), current(source), epoch == generation else { hideHint(); return }
            let config = SCStreamConfiguration(); config.capturesAudio = false; config.showsCursor = false; config.ignoreShadowsSingleWindow = true
            config.width = min(1600, Int(source.frame.width * 1.5)); config.height = Int(source.frame.height * CGFloat(config.width) / source.frame.width)
            let image = try await SCScreenshotManager.captureImage(contentFilter: SCContentFilter(desktopIndependentWindow: source), configuration: config)
            let rows = try await Task.detached(priority: .utility) {
                let request = VNRecognizeTextRequest(); request.recognitionLevel = .accurate; request.usesLanguageCorrection = true
                let supported = try request.supportedRecognitionLanguages(); request.recognitionLanguages = ["vi-VN", "en-US"].filter(supported.contains)
                try VNImageRequestHandler(cgImage: image).perform([request])
                return (request.results ?? []).compactMap { observation -> InlineOCRRow? in
                    guard let text = observation.topCandidates(1).first, text.confidence >= 0.55 else { return nil }
                    return InlineOCRRow(text: text.string, rect: observation.boundingBox)
                }
            }.value
            guard !Task.isCancelled, epoch == generation, current(source) else { hideHint(); return }
            if recognizer == nil { recognizer = try InlineCaptureRecognition() }
            guard let row = rows.first(where: { !dismissed.contains($0.text) && recognizer?.analyze($0.text) != nil }), let item = recognizer?.analyze(row.text) else { hideHint(); return }
            let top = NSScreen.screens.first?.frame.maxY ?? 0
            let rect = NSRect(x: source.frame.minX + row.rect.minX * source.frame.width,
                y: top - source.frame.maxY + row.rect.minY * source.frame.height,
                width: row.rect.width * source.frame.width, height: row.rect.height * source.frame.height)
            show(item, at: rect)
        } catch { hideHint(); status = "Nguồn tạm dừng. Kiểm tra cửa sổ và quyền." }
    }
    private func show(_ item: InlineCaptureProposal, at rect: NSRect) {
        guard let display = NSScreen.screens.first(where: { $0.visibleFrame.intersects(rect) }) else { hideHint(); return }
        if lastText == item.text, let chip { position(chip, above: rect, area: display.visibleFrame); underline?.setFrame(NSRect(x: rect.minX, y: rect.minY-2, width: rect.width, height: 2), display: true); return }
        hideHint(); proposal = item; lastText = item.text
        let panel = NSPanel(contentRect: NSRect(x:0,y:0,width:190,height:38), styleMask:[.nonactivatingPanel,.borderless], backing:.buffered, defer:false)
        panel.level = .floating; panel.hidesOnDeactivate = false; panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = true
        panel.contentView = NSHostingView(rootView: HStack(spacing: 2) {
            Button { self.review() } label: { Label(item.language == "en" ? "Add to Fri" : "Thêm vào Fri", systemImage:"calendar.badge.plus").padding(.horizontal,8).frame(minHeight:32) }.buttonStyle(.plain)
            Button { self.dismissed.insert(item.text); self.hideHint() } label: { Image(systemName:"xmark").frame(width:28,height:32) }.buttonStyle(.plain).accessibilityLabel("Bỏ qua gợi ý")
        }.font(.system(size:13)).padding(3).background(.background,in:RoundedRectangle(cornerRadius:9)).overlay(RoundedRectangle(cornerRadius:9).stroke(.secondary.opacity(0.3),lineWidth:1)))
        position(panel,above:rect,area:display.visibleFrame); chip=panel; panel.orderFrontRegardless()
        let line = NSPanel(contentRect:NSRect(x:rect.minX,y:rect.minY-2,width:rect.width,height:2),styleMask:[.nonactivatingPanel,.borderless],backing:.buffered,defer:false)
        line.backgroundColor = .systemTeal; line.level = .floating; line.ignoresMouseEvents = true; line.hidesOnDeactivate = false; line.hasShadow = false
        underline=line; line.orderFrontRegardless()
    }
    private func position(_ panel: NSPanel, above rect: NSRect, area: NSRect) {
        let y = rect.maxY + panel.frame.height + 8 <= area.maxY ? rect.maxY + 8 : rect.minY - panel.frame.height - 8
        panel.setFrameOrigin(NSPoint(x:max(area.minX+8,min(rect.minX,area.maxX-panel.frame.width-8)),y:max(area.minY+8,min(y,area.maxY-panel.frame.height-8))))
    }
    func review() {
        guard let proposal, let calendar, calendar.ready, let chip else { return }
        let origin = chip.frame.origin; hideHint()
        let panel=InlineEditorPanel(contentRect:NSRect(origin:origin,size:NSSize(width:420,height:560)),styleMask:[.titled,.closable,.resizable],backing:.buffered,defer:false)
        panel.title="Day · Tạo lịch mới"; panel.minSize=NSSize(width:340,height:450)
        panel.onClose = { [weak self] in self?.dismissed.insert(proposal.text); self?.editor = nil }
        panel.contentView=NSHostingView(rootView:FRIInlineEditor(proposal:proposal,save:{ item,confirm,overlap in
            var failure: Error?
            guard calendar.change({ state in do { _ = try InlineCaptureSave.append(item,to:&state,proposal:proposal,confirmNew:confirm,allowOverlap:overlap) } catch { failure = error; throw error } }) else { throw failure ?? SourceFailure(calendar.message ?? "Chưa lưu được lịch.") }
            self.dismissed.insert(proposal.text); self.editor?.orderOut(nil); self.editor=nil
        },cancel:{ self.dismissed.insert(proposal.text); self.editor?.orderOut(nil); self.editor=nil }))
        editor=panel; NSApp.activate(ignoringOtherApps:true); panel.makeKeyAndOrderFront(nil)
    }
}
private struct InlineOCRRow: Sendable { let text: String; let rect: CGRect }
private final class InlineEditorPanel: NSPanel {
    var onClose: (() -> Void)?
    override func close() { onClose?(); super.close() }
}
struct FRIInlineAgentSettings: View {
    @Bindable var agent: FRIInlineAgent
    var body: some View {
        Form {
            Text("Day · Nhãn nhỏ").font(.title2.bold())
            Text("Chọn một cửa sổ để nhận diện Việt / English trên máy. Gợi ý chỉ xuất hiện khi cửa sổ đó ở phía trước. Ảnh không được lưu hoặc gửi đi.")
            Text(agent.status).foregroundStyle(.secondary)
            Button("Chọn cửa sổ…") { Task { await agent.refresh(ask:true) } }
            ForEach(agent.windows,id:\.windowID) { window in Button(window.title ?? "Cửa sổ") { agent.select(window) } }
            if agent.selected != nil {
                Button(agent.enabled ? "Tạm dừng" : "Tiếp tục") { if agent.enabled { agent.pause() } else { agent.resume() } }
                Button("Quên cửa sổ") { agent.stop() }
            }
            Text("Đóng lịch vẫn giữ Day ở thanh menu. Thoát Fri để tắt hoàn toàn. Sau khi mở lại Fri, chọn lại cửa sổ để bật.").font(.callout)
        }.formStyle(.grouped).frame(minWidth:380,minHeight:400)
    }
}
#endif

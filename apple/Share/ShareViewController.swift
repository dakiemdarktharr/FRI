import FRICore
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WidgetKit

/// iOS permits explicit sharing, not a global background reader/overlay.
@MainActor final class ShareViewController: UIViewController {
    private var content: UIViewController?
    private var recognition: InlineCaptureRecognition?
    override func viewDidLoad() {
        super.viewDidLoad()
        showMessage("Day đang đọc đoạn được chia sẻ…")
        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        guard let provider = items.flatMap({ $0.attachments ?? [] }).first(where: { $0.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) }) else { showMessage("Chọn và chia sẻ một đoạn văn có lịch hẹn."); return }
        provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { [weak self] value, _ in
            let text = value as? String
            Task { @MainActor in self?.review(text) }
        }
    }
    private func review(_ text: String?) {
        guard let text, text.utf16.count <= 1200 else { showMessage("Chia sẻ một đoạn ngắn, tối đa 1.200 ký tự."); return }
        do {
            recognition = try InlineCaptureRecognition()
            guard let proposal = recognition?.analyze(text) else { showMessage("Chưa thấy lịch hẹn rõ trong đoạn được chọn."); return }
            let store = try CalendarStore.shared()
            embed(FRIInlineEditor(proposal: proposal, save: { [weak self] item, confirm, overlap in
                _ = try await Task.detached(priority: .userInitiated) {
                    _ = try store.prepare()
                    return try store.update { state in
                        _ = try InlineCaptureSave.append(item, to: &state, proposal: proposal, confirmNew: confirm, allowOverlap: overlap)
                    }
                }.value
                WidgetCenter.shared.reloadAllTimelines()
                self?.showMessage("Đã thêm vào Fri.")
                try? await Task.sleep(for: .milliseconds(800))
                self?.extensionContext?.completeRequest(returningItems: nil)
            }, cancel: { [weak self] in self?.extensionContext?.completeRequest(returningItems: nil) }))
        } catch { showMessage(error.localizedDescription) }
    }
    private func showMessage(_ text: String) {
        embed(VStack(spacing: 20) {
            Image(systemName: "calendar.badge.plus").font(.largeTitle).foregroundStyle(.teal)
            Text(text).multilineTextAlignment(.center)
            Button("Đóng") { [weak self] in self?.extensionContext?.completeRequest(returningItems: nil) }
        }.padding(24).frame(maxWidth: .infinity, maxHeight: .infinity))
    }
    private func embed<Content: View>(_ view: Content) {
        content?.willMove(toParent: nil); content?.view.removeFromSuperview(); content?.removeFromParent()
        let host = UIHostingController(rootView: view); addChild(host)
        host.view.translatesAutoresizingMaskIntoConstraints = false; self.view.addSubview(host.view)
        NSLayoutConstraint.activate([host.view.leadingAnchor.constraint(equalTo: self.view.leadingAnchor), host.view.trailingAnchor.constraint(equalTo: self.view.trailingAnchor), host.view.topAnchor.constraint(equalTo: self.view.safeAreaLayoutGuide.topAnchor), host.view.bottomAnchor.constraint(equalTo: self.view.safeAreaLayoutGuide.bottomAnchor)])
        host.didMove(toParent: self); content = host
    }
}

import FRICore
import SwiftUI

struct FRIInlineEditor: View {
    let proposal: InlineCaptureProposal
    let save: @MainActor (Appointment, Bool, Bool) async throws -> Void
    let cancel: () -> Void
    @State private var item: Appointment
    @State private var confirmNew = false
    @State private var allowOverlap = false
    @State private var conflict = false
    @State private var error: String?
    @State private var saving = false

    init(proposal: InlineCaptureProposal, save: @escaping @MainActor (Appointment, Bool, Bool) async throws -> Void, cancel: @escaping () -> Void) {
        self.proposal = proposal; self.save = save; self.cancel = cancel
        _item = State(initialValue: proposal.appointment)
    }
    private var valid: Bool {
        (try? item.validate()) != nil && item.duration >= 5 && item.title.count <= 160 && (!proposal.requiresNewConfirmation || confirmNew)
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Label("Tạo lịch mới", systemImage: "calendar.badge.plus").font(.title2.bold())
            Form {
                TextField("Tên lịch", text: $item.title)
                TextField("Ngày · YYYY-MM-DD", text: $item.date)
                    .help("Ngày cần được xác nhận; ví dụ 2026-12-07")
                TextField("Giờ bắt đầu · HH:mm", text: $item.time)
                Stepper("\(item.duration) phút", value: $item.duration, in: 5...240, step: 5)
                if proposal.relativeDateUnresolved { Text("Chọn ngày cụ thể cho đoạn văn này.").font(.callout).foregroundStyle(.secondary) }
                if let notes = proposal.interpretationNotes, !notes.isEmpty { Text(notes.joined(separator: " ")).font(.callout).foregroundStyle(.secondary) }
                if proposal.requiresNewConfirmation { Toggle("Đoạn này nói đổi lịch. Tôi muốn tạo lịch mới.", isOn: $confirmNew) }
                if conflict { Toggle("Giữ cả hai lịch trùng giờ", isOn: $allowOverlap) }
                Text(proposal.text).font(.callout).foregroundStyle(.secondary).lineLimit(4)
                if let error { Text(error).foregroundStyle(.red).accessibilityIdentifier("fri.inline.error") }
            }.formStyle(.grouped)
            HStack {
                Button("Hủy", role: .cancel, action: cancel).keyboardShortcut(.cancelAction)
                Spacer()
                Button("Thêm vào Fri") {
                    guard valid, !saving else { return }; saving = true
                    Task {
                        do { try await save(item, confirmNew, allowOverlap) }
                        catch CalendarError.overlap(let title) { conflict = true; error = "Trùng giờ với “\(title)”." }
                        catch { self.error = error.localizedDescription }
                        saving = false
                    }
                }.buttonStyle(.borderedProminent).disabled(!valid || saving).keyboardShortcut(.defaultAction)
                    .accessibilityIdentifier("fri.inline.save")
            }
        }.padding(20).frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

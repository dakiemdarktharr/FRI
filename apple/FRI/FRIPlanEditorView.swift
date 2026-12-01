import FRICore
import FRIDesign
import SwiftUI

struct FRISheetView<Content: View>: View {
    @Environment(\.friPalette) private var palette
    let title: String
    var onClose: (() -> Void)? = nil
    @ViewBuilder let content: Content
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            content
                .friFont(.body)
                .scrollContentBackground(.hidden)
                .background(palette.cloud)
                .foregroundStyle(palette.ink)
                .textFieldStyle(FRISheetTextFieldStyle())
                .navigationTitle(title)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { if let onClose { onClose() } else { dismiss() } } } }
        }
        .tint(palette.accent)
        #if os(macOS)
        .frame(width: 480).frame(minHeight: 380)
        #endif
    }
}

/// Keep native text editing and accessibility rather than drawing replacement controls.
struct FRISheetTextFieldStyle: TextFieldStyle {
    @Environment(\.friPalette) private var palette
    func _body(configuration: TextField<Self._Label>) -> some View {
        configuration
            .textFieldStyle(.plain)
            .padding(8)
            .foregroundStyle(palette.ink)
            .tint(palette.accent)
            .background(palette.surface, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(palette.controlEdge))
    }
}

struct FRIPlanEditorView: View {
    @Environment(\.friPalette) private var palette
    let calendar: FRICalendarSession
    var editing: Appointment?
    @Environment(\.dismiss) private var dismiss
    @State private var draft = Appointment()
    @State private var reviewing = false
    @State private var queue: [Appointment] = []
    @State private var batchIDs: Set<String> = []
    @State private var saved = false
    @State private var askOverlap = false
    @State private var error: String?
    @State private var missingTime = ""
    @State private var missingDate = Date.now
    @State private var missingDuration = 0

    private var missing: Appointment? { queue.first { CalendarClock.date($0.date) == nil || $0.time.isEmpty || (!$0.isDeadline && $0.duration == 0) } }

    var body: some View {
        FRISheetView(title: title) {
            Form {
                if reviewing {
                    if let item = missing { clarification(item) }
                    else { reviewSummary }
                } else {
                    FRIPlanFields(draft: $draft)
                    if editing == nil, !calendar.state.drafts.isEmpty {
                        Section("Saved drafts") {
                            ForEach(calendar.state.drafts) { item in
                                HStack {
                                    Button {
                                        if !draft.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                                           draft.id != item.id, !stashDraft() { return }
                                        draft = item
                                    } label: {
                                        Text(item.title)
                                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                            .contentShape(Rectangle())
                                    }
                                    .buttonStyle(FRISoundButtonStyle(base: PlainButtonStyle()))
                                    .accessibilityIdentifier("fri.draft.\(item.id)")
                                    Button("Remove draft", systemImage: "trash", role: .destructive) {
                                        if calendar.change({ $0.drafts.removeAll { $0.id == item.id } }), draft.id == item.id { resetDraft() }
                                    }.labelStyle(.iconOnly).buttonStyle(.borderless)
                                }
                            }
                            Button("Review saved drafts") { startReview(calendar.state.drafts) }
                        }
                    }
                    if editing == nil {
                        Button("Add another") {
                            guard stashDraft() else { return }
                            resetDraft()
                        }.disabled(draft.title.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                    Button("Done") { submitForm() }
                        .buttonStyle(FRISoundButtonStyle(base: BorderedProminentButtonStyle())).tint(palette.accent).foregroundStyle(palette.onAccent)
                        .accessibilityIdentifier("fri.editor.submit")
                }
                if let error { Text(error).foregroundStyle(.red) }
            }.formStyle(.grouped)
                .accessibilityIdentifier("fri.editor.form")
        }
        .onAppear {
            if let editing { draft = editing }
            else {
                resetDraft()
                if let id = calendar.draftStartingID {
                    calendar.draftStartingID = nil
                    if let savedDraft = calendar.state.drafts.first(where: { $0.id == id }) {
                        draft = savedDraft
                    }
                }
                if let ids = calendar.draftReviewIDs {
                    calendar.draftReviewIDs = nil
                    let imported = calendar.state.drafts.filter { ids.contains($0.id) }
                    if !imported.isEmpty { startReview(imported) }
                }
            }
        }
        .onDisappear {
            if editing == nil, !saved, !reviewing, !draft.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
               (try? draft.validate(draft: true)) != nil {
                _ = calendar.addDrafts([draft])
            }
        }
        .alert("These plans overlap", isPresented: $askOverlap) {
            Button("Change times", role: .cancel) { reviewing = true }
            Button("Keep both") { finish(allowOverlap: true) }
        } message: {
            Text(error ?? "Confirm that you want to keep the overlapping appointments.")
        }
    }

    private var title: String {
        if editing != nil { return "Edit appointment" }
        if reviewing { return "Review plans" }
        return draft.isDeadline ? "New deadline" : "New schedule"
    }

    private func resetDraft() {
        draft = Appointment()
        draft.date = calendar.state.active
        draft.kind = calendar.draftDeadline ? "deadline" : "schedule"
    }

    private func stashDraft() -> Bool {
        guard draftLooksValid() else { return false }
        if calendar.addDrafts([draft]) {
            batchIDs.insert(draft.id)
            return true
        }
        captureError()
        return false
    }

    private func draftLooksValid() -> Bool {
        do {
            try draft.validate(draft: true)
            guard !draft.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                throw CalendarError.invalidAppointment
            }
            error = nil
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }

    private func submitForm() {
        if editing != nil {
            guard draftLooksValid() else { return }
            startReview([draft])
        } else {
            if !draft.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, !stashDraft() { return }
            let batch = calendar.state.drafts.filter { batchIDs.contains($0.id) }
            guard !batch.isEmpty else {
                error = "Give your appointment a name."
                return
            }
            startReview(batch)
        }
    }

    private func startReview(_ items: [Appointment]) {
        batchIDs.formUnion(items.map(\.id))
        queue = items
        reviewing = true
        resetQuestion()
        if missing == nil { finish() }
    }

    private func resetQuestion() {
        missingTime = ""
        missingDate = CalendarClock.date(calendar.state.active) ?? .now
        missingDuration = 0
        error = nil
    }

    private func clarification(_ item: Appointment) -> some View {
        Section(CalendarClock.date(item.date) == nil ? "Which day is it for?" : (item.time.isEmpty ? (item.isDeadline ? "When is it due?" : "When shall we begin?") : "How much time does it need?")) {
            Text(item.title)
            if CalendarClock.date(item.date) == nil {
                DatePicker("Date", selection: $missingDate, displayedComponents: .date)
                    .accessibilityIdentifier("fri.editor.missingDate")
            } else if item.time.isEmpty {
                TextField("Time (HH:mm)", text: $missingTime).accessibilityIdentifier("fri.editor.missingTime")
            } else {
                TextField("Duration in minutes", value: $missingDuration, format: .number)
                    .accessibilityIdentifier("fri.editor.missingDuration")
            }
            Button("Continue") {
                guard let index = queue.firstIndex(where: { $0.id == item.id }) else { return }
                var updated = item
                if CalendarClock.date(item.date) == nil {
                    updated.date = CalendarClock.day(missingDate)
                } else if item.time.isEmpty {
                    guard CalendarClock.minutes(missingTime) != nil else { error = "Enter a time from 00:00 to 23:59."; return }
                    updated.time = missingTime
                } else {
                    guard missingDuration > 0 else { error = "Enter a positive duration."; return }
                    updated.duration = missingDuration
                }
                do { try updated.validate(draft: true) }
                catch { self.error = error.localizedDescription; return }
                if editing == nil, !calendar.addDrafts([updated]) { captureError(); return }
                queue[index] = updated
                resetQuestion()
                if missing == nil { finish() }
            }
            .accessibilityIdentifier("fri.editor.continue")
            Button("Back to plans") { returnToPlans() }
        }
    }

    private var reviewSummary: some View {
        Section("Plans to save") {
            ForEach(queue) { item in
                VStack(alignment: .leading, spacing: 5) {
                    Text(item.title)
                    Text("\(item.date) · \(item.time)").friFont(.caption).foregroundStyle(.secondary)
                    TextField("Adjust time (HH:mm)", text: Binding(get: { item.time }, set: { value in
                        if let index = queue.firstIndex(where: { $0.id == item.id }) { queue[index].time = value }
                    })).accessibilityIdentifier("fri.editor.adjustTime.\(item.id)")
                }
            }
            Button("Save plans") { finish() }.accessibilityIdentifier("fri.editor.saveReviewed")
            Button("Back to plans") { returnToPlans() }
        }
    }

    private func returnToPlans() {
        draft = queue.first { $0.id == draft.id } ?? queue.first ?? draft
        reviewing = false
    }

    private func finish(allowOverlap: Bool = false) {
        if calendar.save(queue, editing: editing, allowOverlap: allowOverlap) {
            saved = true
            if let day = queue.first?.date { calendar.select(day) }
            dismiss()
        } else {
            captureError()
            askOverlap = error?.hasPrefix("This time overlaps") == true
        }
    }

    private func captureError() {
        error = calendar.message
        calendar.message = nil
    }
}

struct FRIPlanFields: View {
    @Binding var draft: Appointment

    var body: some View {
        Section("Appointment") {
            labeledField("Name") {
                TextField("Name", text: $draft.title).accessibilityIdentifier("fri.editor.title")
            }
            Picker("Type", selection: Binding(get: { draft.isDeadline }, set: { deadline in
                draft.kind = deadline ? "deadline" : "schedule"
                if deadline { draft.duration = 0 }
            })) {
                Text("Schedule").tag(false)
                Text("One-time deadline").tag(true)
            }
            DatePicker("Date", selection: Binding(get: { CalendarClock.date(draft.date) ?? .now }, set: {
                draft.date = CalendarClock.day($0)
            }), displayedComponents: .date)
            if CalendarClock.date(draft.date) == nil {
                Text("No date was found in the source. Choose a date above or use today.").friFont(.caption).foregroundStyle(.secondary)
                Button("Use today") { draft.date = CalendarClock.day() }
            }
            #if os(macOS)
            LabeledContent("Start time") { FRIMacTimeField(value: $draft.time) }
            #else
            labeledField("Time (HH:mm)") {
                TextField("Time (HH:mm)", text: $draft.time).accessibilityIdentifier("fri.editor.time")
            }
            #endif
            if !draft.isDeadline {
                labeledField("Duration in minutes") {
                    TextField("Duration in minutes", value: $draft.duration, format: .number)
                        .accessibilityIdentifier("fri.editor.duration")
                }
            }
            #if os(macOS)
            DisclosureGroup("Location & more") {
                extraFields
                if !draft.isDeadline {
                    Toggle("Flexible time", isOn: Binding(get: { draft.flexible == true }, set: { draft.flexible = $0 }))
                }
            }
            #else
            extraFields
            #endif
        }
    }

    @ViewBuilder private var extraFields: some View {
        labeledField("Category") { TextField("Category", text: $draft.category) }
        labeledField("Location") { TextField("Location", text: $draft.location) }
        labeledField("Notes") { TextField("Notes", text: $draft.notes, axis: .vertical) }
    }

    private func labeledField<Content: View>(_ title: LocalizedStringKey, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).friFont(.caption).foregroundStyle(.secondary)
            content()
        }
    }
}

struct FRIPlanDetailView: View {
    let item: Appointment
    let calendar: FRICalendarSession
    @State private var editing: Appointment?

    var body: some View {
        let current = calendar.state.tasks.first { $0.id == item.id } ?? item
        if let editing {
            #if os(macOS)
            FRIMacPlanEditor(calendar: calendar, editing: editing)
            #else
            FRIPlanEditorView(calendar: calendar, editing: editing)
            #endif
        } else {
            FRISheetView(title: current.title) {
                Form {
                    LabeledContent("Date", value: current.date)
                    LabeledContent("Time", value: current.time)
                    if current.isDeadline { LabeledContent("Type", value: "Deadline") }
                    else { LabeledContent("Duration", value: "\(current.duration) min") }
                    if !current.location.isEmpty { LabeledContent("Location", value: current.location) }
                    if !current.notes.isEmpty { Text(current.notes) }
                    Button(current.done ? "Mark as pending" : "Done", systemImage: "checkmark.circle") { calendar.setDone(current) }
                        .accessibilityIdentifier("fri.detail.done")
                    Button("Edit", systemImage: "pencil") { editing = current }
                        .accessibilityIdentifier("fri.detail.edit")
                    Button("Delete", systemImage: "trash", role: .destructive) { calendar.remove([current.id]) }
                        .accessibilityIdentifier("fri.detail.delete")
                }.formStyle(.grouped)
            }
        }
    }
}

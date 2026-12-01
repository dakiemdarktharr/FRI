import AVFoundation
import Observation
import SwiftUI

@MainActor
@Observable
final class FRISoundFeedback {
    enum Cue: String, CaseIterable { case hover, click, success, notification }

    private(set) var enabled = true
    private var active = true
    @ObservationIgnored private var players: [Cue: AVAudioPlayer] = [:]
    @ObservationIgnored private var lastPlayed: [Cue: TimeInterval] = [:]
    @ObservationIgnored private var lastMessage = ""
    @ObservationIgnored private var idle: Task<Void, Never>?
    @ObservationIgnored private var sessionObservers: [NSObjectProtocol] = []
    @ObservationIgnored private let bundle: Bundle

    init(bundle: Bundle = .main) {
        self.bundle = bundle
        #if os(iOS)
        let center = NotificationCenter.default
        let session = AVAudioSession.sharedInstance()
        if #available(iOS 27.0, *) {
            sessionObservers.append(center.addObserver(forName: AVAudioSession.didBecomeInactiveNotification,
                                                       object: session, queue: .main) { [weak self] _ in
                Task { @MainActor in self?.stop() }
            })
        } else {
            sessionObservers.append(center.addObserver(forName: AVAudioSession.interruptionNotification,
                                                       object: session, queue: .main) { [weak self] _ in
                Task { @MainActor in self?.stop() }
            })
        }
        sessionObservers.append(center.addObserver(forName: AVAudioSession.routeChangeNotification,
                                                   object: session, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.stop() }
        })
        #endif
    }

    func setEnabled(_ value: Bool) {
        enabled = value
        if !value { stop() }
    }

    func setSceneActive(_ value: Bool) {
        active = value
        if !value { stop() }
    }

    func resourceURL(for cue: Cue) -> URL? {
        bundle.url(forResource: "fri-" + cue.rawValue, withExtension: "wav")
            ?? bundle.url(forResource: "fri-" + cue.rawValue, withExtension: "wav", subdirectory: "Sounds")
    }

    func play(_ cue: Cue, message: String = "") {
        guard enabled, active else { return }
        let now = ProcessInfo.processInfo.systemUptime
        let elapsed = now - (lastPlayed[cue] ?? -.infinity)
        if cue == .hover && (elapsed < 0.25 || now - (lastPlayed[.click] ?? -.infinity) < 0.3) { return }
        if cue == .click && elapsed < 0.07 { return }
        if cue == .notification && (elapsed < 1.6 || (!message.isEmpty && message == lastMessage && elapsed < 8)) { return }

        do {
            #if os(iOS)
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.ambient)
            try session.setActive(true)
            #endif
            if players[cue] == nil {
                guard let url = resourceURL(for: cue) else { return }
                let player = try AVAudioPlayer(contentsOf: url)
                player.numberOfLoops = 0
                player.volume = 1
                player.prepareToPlay()
                players[cue] = player
            }
            if cue != .hover {
                players.values.forEach { $0.stop() }
            }
            guard players.values.filter(\.isPlaying).count < 2, let player = players[cue] else { return }
            player.currentTime = 0
            guard player.play() else { return }
            lastPlayed[cue] = now
            if cue == .notification { lastMessage = message }
            idle?.cancel()
            idle = Task { [weak self] in
                do { try await Task.sleep(for: .seconds(15)) } catch { return }
                self?.stop()
            }
        } catch {
            // Audio feedback must never block a calendar action.
        }
    }

    func stop() {
        idle?.cancel()
        idle = nil
        players.values.forEach { $0.stop() }
        players.removeAll()
        #if os(iOS)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        #endif
    }
}

struct FRISoundButtonStyle<Base: PrimitiveButtonStyle>: PrimitiveButtonStyle {
    let base: Base
    @Environment(FRISoundFeedback.self) private var sound

    func makeBody(configuration: Configuration) -> some View {
        FRISoundButtonMonitor(content: Button(role: configuration.role, action: {
            sound.play(.click)
            configuration.trigger()
        }) {
            configuration.label
        }.buttonStyle(base))
    }
}

private struct FRISoundButtonMonitor<Content: View>: View {
    let content: Content
    @Environment(FRISoundFeedback.self) private var sound
    @Environment(\.isEnabled) private var isEnabled
    @State private var hoverTask: Task<Void, Never>?

    var body: some View {
        content
            #if os(macOS)
            .onHover { inside in
                hoverTask?.cancel()
                guard inside, isEnabled else { return }
                hoverTask = Task {
                    do { try await Task.sleep(for: .milliseconds(110)) } catch { return }
                    guard !Task.isCancelled else { return }
                    sound.play(.hover)
                }
            }
            #endif
            .onDisappear { hoverTask?.cancel(); hoverTask = nil }
    }
}

struct FRISoundToggleStyle<Base: ToggleStyle>: ToggleStyle {
    let base: Base
    @Environment(FRISoundFeedback.self) private var sound
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        base.makeBody(configuration: configuration)
            .onChange(of: configuration.isOn) { _, _ in
                if isEnabled { sound.play(.click) }
            }
    }
}

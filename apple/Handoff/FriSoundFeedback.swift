// Integration reference: add to native app/FRIDesign, NOT the WidgetKit target.
// Requires native build + device verification before claiming Apple parity.
import AVFoundation
import Foundation

@MainActor
final class FriSoundFeedback {
    enum Cue: String { case hover, click, success, notification }
    private var enabled = true
    private var players: [Cue: AVAudioPlayer] = [:]
    private var last: [Cue: TimeInterval] = [:]
    private var lastMessage = ""
    private var idle: Task<Void, Never>?
    private let bundle: Bundle

    init(bundle: Bundle = .main) { self.bundle = bundle }

    func setEnabled(_ value: Bool) {
        enabled = value
        if !value { stop() }
    }

    // Call only for a direct user interaction or an active, visible in-app result.
    // Caller owns scene activity and pointer dwell; WidgetKit must not call this.
    func play(_ cue: Cue, message: String = "") {
        guard enabled else { return }
        let now = ProcessInfo.processInfo.systemUptime
        let elapsed = now - (last[cue] ?? -.infinity)
        if cue == .hover && (elapsed < 0.25 || now - (last[.click] ?? -.infinity) < 0.3) { return }
        if cue == .click && elapsed < 0.07 { return }
        if cue == .notification && (elapsed < 1.6 || (!message.isEmpty && message == lastMessage && elapsed < 8)) { return }
        do {
            #if os(iOS)
            try AVAudioSession.sharedInstance().setCategory(.ambient)
            try AVAudioSession.sharedInstance().setActive(true)
            #endif
            if players[cue] == nil {
                guard let url = bundle.url(forResource: "fri-" + cue.rawValue, withExtension: "wav") else { return }
                let player = try AVAudioPlayer(contentsOf: url)
                player.numberOfLoops = 0
                player.volume = 1 // Quiet mix is already baked into the PCM asset.
                player.prepareToPlay()
                players[cue] = player
            }
            if cue != .hover { players.values.forEach { $0.stop() } }
            guard players.values.filter({ $0.isPlaying }).count < 2,
                  let player = players[cue] else { return }
            player.currentTime = 0
            guard player.play() else { return }
            last[cue] = now
            if cue == .notification { lastMessage = message }
            idle?.cancel()
            idle = Task { [weak self] in
                do { try await Task.sleep(for: .seconds(15)) } catch { return }
                self?.stop()
            }
        } catch { /* Feedback never prevents the calendar action. */ }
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

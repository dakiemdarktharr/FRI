#if os(macOS)
import AppKit
import FRIDesign
import SwiftUI

@MainActor @Observable
final class FRISpotifyConnect {
    private(set) var clientID = ""
    private(set) var connected = false
    private(set) var authorizing = false
    private(set) var controlling = false
    private(set) var updatingCredentials = false
    private(set) var playback: FRISpotifyPlayback?
    private(set) var devices: [FRISpotifyDevice] = []
    private(set) var message: String?

    @ObservationIgnored private let api: FRISpotifyAPI
    @ObservationIgnored private let keychain: FRISpotifyKeychain
    @ObservationIgnored private let defaults: UserDefaults
    @ObservationIgnored private var tokens: FRISpotifyTokens?
    @ObservationIgnored private var authorization: Task<Void, Never>?
    @ObservationIgnored private var action: Task<Void, Never>?
    @ObservationIgnored private var refresh: Task<FRISpotifyTokens, Error>?
    @ObservationIgnored private var generation = UUID()
    @ObservationIgnored private var retryAfter = Date.distantPast
    @ObservationIgnored private var loaded = false
    @ObservationIgnored private var polling = false

    private let clientKey = "FRI.Spotify.ClientID"

    init(api: FRISpotifyAPI = FRISpotifyAPI(), keychain: FRISpotifyKeychain = FRISpotifyKeychain(),
         defaults: UserDefaults = .standard) {
        self.api = api
        self.keychain = keychain
        self.defaults = defaults
    }

    func load() async {
        guard !loaded else { return }
        loaded = true
        clientID = defaults.string(forKey: clientKey) ?? ""
        guard FRISpotifyAuthorization.validClientID(clientID) else { return }
        updatingCredentials = true
        defer { updatingCredentials = false }
        do {
            tokens = try await keychain.read()
            connected = tokens != nil
        } catch { report(error) }
    }

    func connect(_ input: String) {
        let id = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard FRISpotifyAuthorization.validClientID(id) else {
            message = "Enter the 32-character Spotify Developer Client ID."
            return
        }
        guard !connected, !authorizing, !updatingCredentials else { return }
        message = nil
        authorizing = true
        let current = generation
        let loopback = FRISpotifyLoopback()
        authorization = Task { [weak self] in
            guard let self else { return }
            defer { if generation == current { authorizing = false; authorization = nil } }
            do {
                if id != clientID {
                    try await keychain.delete()
                    try Task.checkCancellation()
                    clientID = id
                    defaults.set(id, forKey: clientKey)
                }
                let (code, transaction) = try await loopback.authorize(clientID: id)
                let response = try await api.redeem(code, clientID: id, transaction: transaction)
                try Task.checkCancellation()
                guard current == generation else { return }
                try await keychain.write(response)
                guard current == generation else { return }
                if Task.isCancelled {
                    try await keychain.delete()
                    return
                }
                tokens = response
                connected = true
                NSApp.activate(ignoringOtherApps: true)
            } catch {
                if current == generation && !Task.isCancelled { report(error) }
            }
        }
    }

    func cancelAuthorization() {
        authorization?.cancel()
    }

    @discardableResult func disconnect() async -> Bool {
        guard !updatingCredentials else { return false }
        updatingCredentials = true
        defer { updatingCredentials = false }
        generation = UUID()
        authorization?.cancel()
        action?.cancel()
        refresh?.cancel()
        authorization = nil
        action = nil
        refresh = nil
        authorizing = false
        controlling = false
        do { try await keychain.delete() } catch { report(error); return false }
        connected = false
        tokens = nil
        playback = nil
        devices = []
        message = nil
        retryAfter = .distantPast
        return true
    }

    func poll() async {
        guard connected, !polling, !controlling, !updatingCredentials, .now >= retryAfter else { return }
        polling = true
        defer { polling = false }
        await updatePlayback(generation: generation)
    }

    private func updatePlayback(generation current: UUID) async {
        guard Date.now >= retryAfter else { return }
        do {
            let update = try await withAccess { [api] access in
                let state = try await api.playback(access: access)
                let devices = try await api.devices(access: access)
                return (state, devices)
            }
            guard current == generation, !Task.isCancelled else { return }
            playback = update.0
            devices = update.1
            message = nil
        } catch {
            if current == generation && !Task.isCancelled { report(error) }
        }
    }

    func perform(_ control: FRISpotifyControl) {
        guard playback?.permits(control) == true else { return }
        command { [api] access in try await api.control(control, access: access) }
    }

    var permitsTransfer: Bool { playback?.actions?.disallows["transferring_playback"] != true }

    func transfer(_ device: FRISpotifyDevice) {
        guard permitsTransfer, !device.isRestricted, !device.isActive, let id = device.id else { return }
        command { [api] access in try await api.transfer(to: id, access: access) }
    }

    func stopControls() { action?.cancel() }

    private func command(_ send: @escaping (String) async throws -> Void) {
        guard connected, !controlling, !updatingCredentials, .now >= retryAfter else { return }
        let current = generation
        controlling = true
        action = Task {
            defer { if generation == current { controlling = false; action = nil } }
            do {
                try await withAccess(send)
                try await Task.sleep(for: .milliseconds(450))
                guard generation == current else { return }
                await updatePlayback(generation: current)
            } catch {
                if generation == current && !Task.isCancelled { report(error) }
            }
        }
    }

    private func withAccess<T: Sendable>(_ send: (String) async throws -> T) async throws -> T {
        let current = generation
        let access = try await accessToken()
        try Task.checkCancellation()
        guard generation == current else { throw CancellationError() }
        do { return try await send(access) }
        catch FRISpotifyError.status(401) {
            try Task.checkCancellation()
            guard generation == current else { throw CancellationError() }
            let updated = try await accessToken(rejected: access)
            try Task.checkCancellation()
            guard generation == current else { throw CancellationError() }
            return try await send(updated)
        }
    }

    private func accessToken(rejected: String? = nil) async throws -> String {
        guard let tokens else { throw FRISpotifyError.status(401) }
        if let refresh { return try await refresh.value.access }
        if tokens.expiry.timeIntervalSinceNow > 30 && tokens.access != rejected { return tokens.access }
        let previous = tokens
        let id = clientID
        let current = generation
        let pending = Task {
            let next: FRISpotifyTokens
            do { next = try await api.refresh(previous, clientID: id) } catch FRISpotifyError.revoked {
                guard generation == current else { throw CancellationError() }
                try await keychain.delete()
                guard generation == current else { throw CancellationError() }
                self.tokens = nil
                connected = false
                playback = nil
                devices = []
                throw FRISpotifyError.revoked
            }
            guard generation == current else { throw CancellationError() }
            // Spotify may have replaced the refresh token already. Keep the new
            // one for this session even when the Keychain is locked.
            self.tokens = next
            try await keychain.write(next)
            guard generation == current else { throw CancellationError() }
            return next
        }
        refresh = pending
        defer { if generation == current { refresh = nil } }
        return try await pending.value.access
    }

    private func report(_ error: Error) {
        if case FRISpotifyError.throttled(let until) = error { retryAfter = until }
        message = (error as? FRISpotifyError)?.localizedDescription ?? "Could not reach Spotify. Check your connection and try again."
    }
}

struct FRISpotifyConnectSection: View {
    let account: FRISpotifyConnect
    let isForeground: Bool
    let isSynthetic: Bool
    @State private var clientID = ""
    @Environment(\.colorScheme) private var scheme
    @Environment(\.friPalette) private var palette

    var body: some View {
        Section {
            Text("Connect to control playback on an active Spotify device. Spotify receives your playback requests. Your calendar stays in FRI.")
                .friFont(.caption).foregroundStyle(.secondary)
            if account.connected { player }
            else { setup }
            if let message = account.message {
                Text(message).friFont(.caption).foregroundStyle(.secondary)
                    .accessibilityIdentifier("fri.spotify.account.message")
            }
        } header: {
            Image(scheme == .dark ? "SpotifyLogoWhite" : "SpotifyLogoBlack")
                .resizable().scaledToFit().frame(width: 88, height: 28, alignment: .leading)
                .accessibilityLabel("Spotify")
        }
        .task {
            if !isSynthetic { await account.load() }
            clientID = account.clientID
        }
        .onDisappear {
            account.cancelAuthorization()
            account.stopControls()
        }
        .task(id: isForeground && account.connected) {
            guard isForeground, account.connected else { return }
            while !Task.isCancelled {
                await account.poll()
                try? await Task.sleep(for: .seconds(15))
            }
        }
    }

    private var setup: some View {
        Group {
            TextField("Spotify Developer Client ID", text: $clientID)
                .accessibilityIdentifier("fri.spotify.clientID")
                .disabled(account.authorizing || account.updatingCredentials)
            DisclosureGroup("Spotify app setup") {
                Text("In your Spotify developer dashboard, register this Redirect URI and copy the Client ID. Spotify Premium and developer app access are required.")
                    .friFont(.caption).foregroundStyle(.secondary)
                Text(FRISpotifyAuthorization.setupRedirect)
                    .textSelection(.enabled).friFont(.caption)
                    .accessibilityIdentifier("fri.spotify.redirect")
                Link("Spotify developer dashboard", destination: URL(string: "https://developer.spotify.com/dashboard")!)
            }
            if account.authorizing {
                ProgressView("Waiting for Spotify sign-in…")
                Button("Cancel sign-in") { account.cancelAuthorization() }
            } else {
                Button("Connect Spotify") { account.connect(clientID) }
                    .disabled(account.updatingCredentials || (isSynthetic && FRISpotifyAuthorization.validClientID(clientID)))
                    .accessibilityIdentifier("fri.spotify.connect")
            }
        }
    }

    private var player: some View {
        Group {
            if let item = account.playback?.item {
                HStack(spacing: 12) {
                    if let artwork = item.artwork {
                        AsyncImage(url: artwork) { image in image.resizable().scaledToFit() } placeholder: {
                            RoundedRectangle(cornerRadius: 6).fill(palette.control)
                        }
                        .frame(width: 68, height: 68)
                        .accessibilityHidden(true)
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        if let url = item.spotifyURL {
                            Link(item.name, destination: url).friFont(.headline)
                        } else { Text(item.name).friFont(.headline) }
                        if let artists = item.artists {
                            Text(artists.map(\.name).joined(separator: ", "))
                                .friFont(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
            } else {
                Text("Open Spotify on a device and start playback.")
                    .friFont(.caption).foregroundStyle(.secondary)
            }
            HStack {
                transport(.previous, "Previous track", icon: "backward.end.fill")
                if account.playback?.isPlaying == true {
                    transport(.pause, "Pause", icon: "pause.fill")
                } else { transport(.play, "Play", icon: "play.fill") }
                transport(.next, "Next track", icon: "forward.end.fill")
            }
            Menu(account.playback?.device?.name ?? "Choose a device") {
                ForEach(account.devices.filter { $0.id != nil }, id: \.id) { device in
                    Button(device.name) { account.transfer(device) }
                        .disabled(device.isRestricted || device.isActive)
                }
            }
            .disabled(account.devices.isEmpty || account.controlling || !account.permitsTransfer)
            Button("Refresh playback") { Task { await account.poll() } }
            Button("Disconnect Spotify", role: .destructive) { Task { await account.disconnect() } }
                .disabled(account.updatingCredentials)
        }
    }

    private func transport(_ control: FRISpotifyControl, _ label: String, icon: String) -> some View {
        Button(label, systemImage: icon) { account.perform(control) }
            .labelStyle(.iconOnly)
            .disabled(account.controlling || account.playback?.permits(control) != true)
    }
}
#endif

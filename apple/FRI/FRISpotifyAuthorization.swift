#if os(macOS)
import AppKit
import CryptoKit
import Network
import Security

struct FRISpotifyAuthorization {
    static let setupRedirect = "http://127.0.0.1/spotify/callback"
    let port: UInt16
    let verifier: String
    let state: String
    let redirect: URL
    let expires: Date

    init(port: UInt16, now: Date = .now) throws {
        self.port = port
        verifier = try Self.random()
        state = try Self.random()
        redirect = URL(string: "http://127.0.0.1:\(port)/spotify/callback")!
        expires = now.addingTimeInterval(600)
    }

    static func validClientID(_ value: String) -> Bool {
        value.utf8.count == 32 && value.utf8.allSatisfy {
            (48...57).contains($0) || (65...70).contains($0) || (97...102).contains($0)
        }
    }

    func authorizationURL(clientID: String) -> URL {
        var url = URLComponents(string: "https://accounts.spotify.com/authorize")!
        url.queryItems = [
            .init(name: "client_id", value: clientID),
            .init(name: "response_type", value: "code"),
            .init(name: "redirect_uri", value: redirect.absoluteString),
            .init(name: "state", value: state),
            .init(name: "code_challenge_method", value: "S256"),
            .init(name: "code_challenge", value: Self.base64(Data(SHA256.hash(data: Data(verifier.utf8))))),
            .init(name: "scope", value: "user-read-playback-state user-read-currently-playing user-modify-playback-state")
        ]
        return url.url!
    }

    func callback(_ target: String, now: Date = .now) -> Result<String, FRISpotifyError>? {
        guard target.hasPrefix("/"), !target.hasPrefix("//"),
              let url = URLComponents(string: "http://127.0.0.1:\(port)" + target),
              url.percentEncodedPath == redirect.path, url.fragment == nil,
              let items = url.queryItems, items.count <= 8,
              Set(items.map(\.name)).count == items.count,
              items.first(where: { $0.name == "state" })?.value == state else { return nil }
        guard now < expires else { return .failure(.expired) }
        if items.contains(where: { $0.name == "error" }) { return .failure(.denied) }
        guard let code = items.first(where: { $0.name == "code" })?.value, !code.isEmpty else { return nil }
        return .success(code)
    }

    private static func random() throws -> String {
        var data = Data(count: 32)
        let count = data.count
        guard data.withUnsafeMutableBytes({ SecRandomCopyBytes(kSecRandomDefault, count, $0.baseAddress!) }) == errSecSuccess
        else { throw FRISpotifyError.authorization }
        return base64(data)
    }

    private static func base64(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

@MainActor
final class FRISpotifyLoopback {
    private var listener: NWListener?
    private var transaction: FRISpotifyAuthorization?
    private var continuation: CheckedContinuation<(String, FRISpotifyAuthorization), Error>?
    private var connections: [ObjectIdentifier: NWConnection] = [:]
    private var timeout: Task<Void, Never>?

    func authorize(clientID: String, open: @escaping @MainActor @Sendable (URL) -> Bool = { NSWorkspace.shared.open($0) })
        async throws -> (String, FRISpotifyAuthorization) {
        try Task.checkCancellation()
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
        let listener = try NWListener(using: parameters)
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                self.continuation = continuation
                self.listener = listener
                listener.stateUpdateHandler = { [weak self] state in
                    Task { @MainActor in
                        guard let self, self.listener === listener else { return }
                        switch state {
                        case .ready:
                            guard let port = listener.port?.rawValue,
                                  let transaction = try? FRISpotifyAuthorization(port: port) else {
                                self.finish(.failure(FRISpotifyError.authorization)); return
                            }
                            self.transaction = transaction
                            if !open(transaction.authorizationURL(clientID: clientID)) {
                                self.finish(.failure(FRISpotifyError.authorization))
                            }
                        case .failed: self.finish(.failure(FRISpotifyError.authorization))
                        default: break
                        }
                    }
                }
                listener.newConnectionHandler = { [weak self] connection in
                    Task { @MainActor in
                        guard let self, self.listener === listener, self.connections.count < 8 else { connection.cancel(); return }
                        self.connections[ObjectIdentifier(connection)] = connection
                        connection.start(queue: .main)
                        self.receive(connection)
                    }
                }
                listener.start(queue: .main)
                timeout = Task { [weak self] in
                    try? await Task.sleep(for: .seconds(600))
                    if !Task.isCancelled { self?.finish(.failure(FRISpotifyError.expired)) }
                }
            }
        } onCancel: {
            Task { @MainActor in self.finish(.failure(CancellationError())) }
        }
    }

    private func receive(_ connection: NWConnection, buffered: Data = Data()) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 8192 - buffered.count) { [weak self] data, _, complete, error in
            Task { @MainActor in
                guard let self, self.connections[ObjectIdentifier(connection)] != nil else { return }
                let header = buffered + (data ?? Data())
                if let separator = header.range(of: Data("\r\n\r\n".utf8)) {
                    let lines = String(decoding: header[..<separator.lowerBound], as: UTF8.self).components(separatedBy: "\r\n")
                    self.respond(connection, lines: lines)
                } else if header.count >= 8192 || complete || error != nil {
                    self.close(connection)
                } else {
                    self.receive(connection, buffered: header)
                }
            }
        }
    }

    private func respond(_ connection: NWConnection, lines: [String]) {
        let request = lines.first?.split(separator: " ") ?? []
        let hosts = lines.dropFirst().filter { $0.lowercased().hasPrefix("host:") }
        let host = hosts.first?.dropFirst(5).trimmingCharacters(in: .whitespaces)
        let transaction = self.transaction
        var result: Result<String, FRISpotifyError>?
        if let transaction, hosts.count == 1, host == "127.0.0.1:\(transaction.port)",
           request.count == 3, request[0] == "GET", request[2] == "HTTP/1.1" {
            result = transaction.callback(String(request[1]))
            if result != nil { self.transaction = nil }
        }
        let message: String
        switch result {
        case .success: message = "Spotify responded. Return to FRI to finish connecting."
        case .failure: message = "Spotify authorization ended. Return to FRI to try again."
        case nil: message = "No pending FRI authorization matches this request."
        }
        let status = result == nil ? "400 Bad Request" : "200 OK"
        let response = "HTTP/1.1 \(status)\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: \(message.utf8.count)\r\n\r\n\(message)"
        let outcome = result
        connection.send(content: Data(response.utf8), completion: .contentProcessed { [weak self] _ in
            Task { @MainActor in
                guard let self else { return }
                self.close(connection)
                if let outcome, let transaction {
                    self.finish(outcome.map { ($0, transaction) }.mapError { $0 as Error })
                }
            }
        })
    }

    private func close(_ connection: NWConnection) {
        connections[ObjectIdentifier(connection)] = nil
        connection.cancel()
    }

    private func finish(_ result: Result<(String, FRISpotifyAuthorization), Error>) {
        let waiter = continuation
        continuation = nil
        timeout?.cancel()
        timeout = nil
        listener?.newConnectionHandler = nil
        listener?.stateUpdateHandler = nil
        listener?.cancel()
        listener = nil
        transaction = nil
        connections.values.forEach { $0.cancel() }
        connections.removeAll()
        waiter?.resume(with: result)
    }
}
#endif

#if os(macOS)
import Foundation
@preconcurrency import Security

enum FRISpotifyError: LocalizedError {
    case authorization, expired, denied, revoked, client, keychain, invalidResponse, status(Int), throttled(Date)

    var errorDescription: String? {
        switch self {
        case .authorization: "FRI could not open the Spotify sign-in. Try again."
        case .expired: "Spotify sign-in expired. Start again from FRI."
        case .denied: "Spotify sign-in was declined. Check access to your developer app."
        case .revoked: "Your Spotify session has ended or access was removed. Connect again."
        case .client: "Spotify did not accept this app. Check the Client ID. Your connection is kept."
        case .keychain: "Unlock Keychain and allow FRI to manage the Spotify connection."
        case .invalidResponse: "Spotify returned an unexpected response. Try again."
        case .status(400), .status(401): "Spotify authorization is no longer valid. Disconnect and connect again."
        case .status(403): "Check Spotify Premium and access to your Spotify developer app."
        case .status(404): "Open Spotify on a device and start playback, then try again."
        case .throttled: "Spotify is limiting requests. FRI will wait before trying again."
        case .status: "Spotify is unavailable. Try again."
        }
    }
}

struct FRISpotifyTokens: Codable, Sendable {
    let access: String
    let refresh: String
    let expiry: Date
}

struct FRISpotifyPlayback: Decodable, Sendable {
    struct Restrictions: Decodable, Sendable {
        let disallows: [String: Bool]

        init(from decoder: Decoder) throws {
            let values = try decoder.singleValueContainer()
            if let nested = try? values.decode([String: [String: Bool]].self), let disallowed = nested["disallows"] {
                disallows = disallowed
            } else {
                disallows = try values.decode([String: Bool].self)
            }
        }
    }

    struct Item: Decodable, Sendable {
        struct Album: Decodable, Sendable {
            struct Artwork: Decodable, Sendable { let url: String }
            let images: [Artwork]?
        }

        struct Artist: Decodable, Sendable { let name: String }
        let name: String
        let album: Album?
        let artists: [Artist]?
        let externalURLs: [String: String]?

        var artwork: URL? {
            guard let value = album?.images?.first?.url,
                  let url = URL(string: value), url.scheme == "https",
                  ["i.scdn.co", "image-cdn-ak.spotifycdn.com"].contains(url.host),
                  url.user == nil, url.password == nil, url.port == nil else { return nil }
            return url
        }

        var spotifyURL: URL? {
            guard let value = externalURLs?["spotify"], let url = URL(string: value),
                  url.scheme == "https", url.host == "open.spotify.com",
                  url.user == nil, url.password == nil, url.port == nil else { return nil }
            return url
        }

        enum CodingKeys: String, CodingKey { case name, album, artists, externalURLs = "external_urls" }
    }

    let isPlaying: Bool
    let device: FRISpotifyDevice?
    let item: Item?
    let actions: Restrictions?

    func permits(_ action: FRISpotifyControl) -> Bool {
        guard device?.isActive == true, device?.isRestricted == false else { return false }
        return actions?.disallows[action.restriction] != true
    }

    enum CodingKeys: String, CodingKey { case isPlaying = "is_playing", device, item, actions }
}

struct FRISpotifyDevice: Decodable, Sendable {
    let id: String?
    let name: String
    let isActive: Bool
    let isRestricted: Bool

    enum CodingKeys: String, CodingKey { case id, name, isActive = "is_active", isRestricted = "is_restricted" }
}

enum FRISpotifyControl: String, Sendable {
    case play, pause, next, previous

    var restriction: String {
        switch self {
        case .play: "resuming"
        case .pause: "pausing"
        case .next: "skipping_next"
        case .previous: "skipping_prev"
        }
    }

    var method: String { self == .play || self == .pause ? "PUT" : "POST" }
}

struct FRISpotifyAPI: Sendable {
    let send: @Sendable (URLRequest) async throws -> (Int, Data, String?)

    init(send: (@Sendable (URLRequest) async throws -> (Int, Data, String?))? = nil) {
        self.send = send ?? Self.request
    }

    func redeem(_ code: String, clientID: String, transaction: FRISpotifyAuthorization) async throws -> FRISpotifyTokens {
        do {
            return try await tokens(["grant_type": "authorization_code", "code": code, "client_id": clientID,
                                     "redirect_uri": transaction.redirect.absoluteString, "code_verifier": transaction.verifier])
        } catch FRISpotifyError.revoked {
            // A refused sign-in code says nothing about a saved session.
            throw FRISpotifyError.expired
        }
    }

    func refresh(_ previous: FRISpotifyTokens, clientID: String) async throws -> FRISpotifyTokens {
        try await tokens(["grant_type": "refresh_token", "refresh_token": previous.refresh, "client_id": clientID],
                         fallbackRefresh: previous.refresh)
    }

    private func tokens(_ fields: [String: String], fallbackRefresh: String? = nil) async throws -> FRISpotifyTokens {
        struct Reply: Decodable {
            let access_token: String
            let refresh_token: String?
            let expires_in: Int
        }

        var form = URLComponents()
        form.queryItems = fields.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        var request = URLRequest(url: URL(string: "https://accounts.spotify.com/api/token")!, timeoutInterval: 12)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data((form.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").utf8)
        let (status, data, retry) = try await send(request)
        if status == 400 || status == 401 { throw Self.refusal(data) }
        let reply = try JSONDecoder().decode(Reply.self, from: accepted(status, data, retry))
        guard let refresh = reply.refresh_token ?? fallbackRefresh, !refresh.isEmpty, !reply.access_token.isEmpty,
              (1...86_400).contains(reply.expires_in) else { throw FRISpotifyError.invalidResponse }
        return FRISpotifyTokens(access: reply.access_token, refresh: refresh, expiry: .now.addingTimeInterval(Double(reply.expires_in)))
    }

    /// Only an explicit `invalid_grant` means the grant is dead. A wrong app setup or an unclear reply does not.
    private static func refusal(_ data: Data) -> FRISpotifyError {
        struct Reply: Decodable { let error: String }
        switch (try? JSONDecoder().decode(Reply.self, from: data))?.error {
        case "invalid_grant": return .revoked
        case "invalid_client", "unauthorized_client": return .client
        default: return .invalidResponse
        }
    }

    func playback(access: String) async throws -> FRISpotifyPlayback? {
        let (data, status) = try await player("", access: access)
        return status == 204 ? nil : try JSONDecoder().decode(FRISpotifyPlayback.self, from: data)
    }

    func devices(access: String) async throws -> [FRISpotifyDevice] {
        struct Reply: Decodable { let devices: [FRISpotifyDevice] }
        let (data, _) = try await player("/devices", access: access)
        return try JSONDecoder().decode(Reply.self, from: data).devices
    }

    func control(_ action: FRISpotifyControl, access: String) async throws {
        _ = try await player("/" + action.rawValue, access: access, method: action.method)
    }

    func transfer(to deviceID: String, access: String) async throws {
        let body = try JSONEncoder().encode(["device_ids": [deviceID]])
        _ = try await player("", access: access, method: "PUT", body: body)
    }

    private func player(_ path: String, access: String, method: String = "GET", body: Data? = nil) async throws -> (Data, Int) {
        var request = URLRequest(url: URL(string: "https://api.spotify.com/v1/me/player" + path)!, timeoutInterval: 12)
        request.httpMethod = method
        request.setValue("Bearer " + access, forHTTPHeaderField: "Authorization")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        }
        return try await response(request)
    }

    private func response(_ request: URLRequest) async throws -> (Data, Int) {
        let (status, data, retry) = try await send(request)
        return (try accepted(status, data, retry), status)
    }

    private func accepted(_ status: Int, _ data: Data, _ retry: String?) throws -> Data {
        if status == 429 {
            let seconds = retry.flatMap(Int.init) ?? 15
            throw FRISpotifyError.throttled(.now.addingTimeInterval(Double(max(1, seconds))))
        }
        guard (200..<300).contains(status) else { throw FRISpotifyError.status(status) }
        return data
    }

    private static let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForResource = 15
        return URLSession(configuration: configuration, delegate: NoRedirect(), delegateQueue: nil)
    }()

    private static func request(_ request: URLRequest) async throws -> (Int, Data, String?) {
        let (bytes, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse else { throw FRISpotifyError.invalidResponse }
        var data = Data()
        if (200..<300).contains(http.statusCode) {
            for try await byte in bytes {
                guard data.count < 512 * 1024 else {
                    bytes.task.cancel()
                    throw FRISpotifyError.invalidResponse
                }
                data.append(byte)
            }
        } else { bytes.task.cancel() }
        return (http.statusCode, data, http.value(forHTTPHeaderField: "Retry-After"))
    }

    private final class NoRedirect: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }
}

actor FRISpotifyKeychain {
    private let service: String
    private let isolatedKeychain: SecKeychain?

    init(service: String = "com.fri.calendar.native.mac.spotify", isolatedKeychain: SecKeychain? = nil) {
        self.service = service
        self.isolatedKeychain = isolatedKeychain
    }

    private var query: [String: Any] {
        var attributes: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service, kSecAttrAccount as String: "spotify-connect"]
        if let isolatedKeychain { attributes[kSecMatchSearchList as String] = [isolatedKeychain] }
        return attributes
    }

    func read() throws -> FRISpotifyTokens? {
        var item: CFTypeRef?
        var lookup = query
        lookup[kSecReturnData as String] = true
        let result = SecItemCopyMatching(lookup as CFDictionary, &item)
        if result == errSecItemNotFound { return nil }
        guard result == errSecSuccess, let data = item as? Data else { throw FRISpotifyError.keychain }
        return try JSONDecoder().decode(FRISpotifyTokens.self, from: data)
    }

    func write(_ tokens: FRISpotifyTokens) throws {
        try Task.checkCancellation()
        let value = [kSecValueData as String: try JSONEncoder().encode(tokens)]
        let status = SecItemUpdate(query as CFDictionary, value as CFDictionary)
        if status == errSecItemNotFound {
            var item = query.merging(value) { _, new in new }
            item[kSecMatchSearchList as String] = nil
            if let isolatedKeychain { item[kSecUseKeychain as String] = isolatedKeychain }
            guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else { throw FRISpotifyError.keychain }
        } else if status != errSecSuccess { throw FRISpotifyError.keychain }
    }

    func delete() throws {
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw FRISpotifyError.keychain }
    }
}
#endif

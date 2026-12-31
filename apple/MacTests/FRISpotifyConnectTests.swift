import CryptoKit
import Foundation
import os
@preconcurrency import Security
import XCTest
@testable import FRIMac

@MainActor
final class FRISpotifyConnectTests: XCTestCase {
    private let clientID = String(repeating: "a", count: 32)

    func testAuthorizationUsesPKCEAndRejectsInvalidCallbacks() throws {
        let now = Date.now
        let transaction = try FRISpotifyAuthorization(port: 45678, now: now)
        let authorization = transaction.authorizationURL(clientID: clientID)
        let query = parameters(authorization)
        let expected = Data(SHA256.hash(data: Data(transaction.verifier.utf8))).base64EncodedString()
            .replacingOccurrences(of: "=", with: "").replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
        XCTAssertEqual(authorization.host, "accounts.spotify.com")
        XCTAssertEqual(query["code_challenge"], expected)
        XCTAssertEqual(query["code_challenge_method"], "S256")
        XCTAssertEqual(query["redirect_uri"], "http://127.0.0.1:45678/spotify/callback")
        XCTAssertEqual(transaction.state.count, 43)
        XCTAssertNotEqual(transaction.state, transaction.verifier)
        XCTAssertTrue(FRISpotifyAuthorization.validClientID(clientID))
        XCTAssertFalse(FRISpotifyAuthorization.validClientID(String(repeating: "g", count: 32)))
        let target = "/spotify/callback?code=sample&state=\(transaction.state)"
        XCTAssertEqual(try transaction.callback(target)?.get(), "sample")
        XCTAssertNil(transaction.callback(target + "&state=duplicate"))
        XCTAssertNil(transaction.callback("/elsewhere" + target))
        XCTAssertNil(transaction.callback(target.replacingOccurrences(of: transaction.state, with: "wrong")))
        XCTAssertThrowsError(try transaction.callback(target, now: now.addingTimeInterval(600))?.get())
        XCTAssertThrowsError(try transaction.callback("/spotify/callback?error=access_denied&state=\(transaction.state)")?.get())
    }

    func testRealLoopbackIgnoresUnrelatedRequestsAndConsumesCallbackOnce() async throws {
        let server = FRISpotifyLoopback()
        let (browserURLs, browser) = AsyncStream.makeStream(of: URL.self)
        let pending = Task {
            try await server.authorize(clientID: clientID) { url in
                browser.yield(url)
                browser.finish()
                return true
            }
        }
        defer { pending.cancel() }
        let authorization = try await firstURL(browserURLs)
        let query = parameters(authorization)
        let redirect = try XCTUnwrap(query["redirect_uri"])
        let state = try XCTUnwrap(query["state"])
        XCTAssertEqual(URL(string: redirect)?.host, "127.0.0.1")

        let bad = try await loopback(redirect + "?code=sample&state=wrong")
        XCTAssertEqual(bad.statusCode, 400)
        let target = redirect + "?code=sample&state=" + state
        let good = try await loopback(target)
        XCTAssertEqual(good.statusCode, 200)
        let (code, _) = try await pending.value
        XCTAssertEqual(code, "sample")
        do {
            _ = try await loopback(target)
            XCTFail("The listener should be closed after the first accepted callback.")
        } catch { XCTAssertNotNil(error as? URLError) }
    }

    func testCancellationClosesRealLoopbackListener() async throws {
        let server = FRISpotifyLoopback()
        let (browserURLs, browser) = AsyncStream.makeStream(of: URL.self)
        let pending = Task {
            try await server.authorize(clientID: clientID) { url in
                browser.yield(url)
                browser.finish()
                return true
            }
        }
        defer { pending.cancel() }
        let authorization = try await firstURL(browserURLs)
        let redirect = try XCTUnwrap(parameters(authorization)["redirect_uri"])
        pending.cancel()
        do {
            _ = try await pending.value
            XCTFail("Cancellation should end the authorization.")
        } catch { XCTAssertTrue(error is CancellationError) }
        do {
            _ = try await loopback(redirect)
            XCTFail("The cancelled listener should be closed.")
        } catch { XCTAssertNotNil(error as? URLError) }
    }

    func testTokenFormAndRefreshRotation() async throws {
        let api = FRISpotifyAPI { request in
            XCTAssertEqual(request.url?.absoluteString, "https://accounts.spotify.com/api/token")
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertNil(request.value(forHTTPHeaderField: "Authorization"))
            let body = String(decoding: request.httpBody ?? Data(), as: UTF8.self)
            XCTAssertFalse(body.contains("client_secret"))
            if body.contains("grant_type=authorization_code") {
                XCTAssertTrue(body.contains("code=sample%2Bcode"))
                XCTAssertTrue(body.contains("code_verifier="))
                XCTAssertTrue(body.contains("redirect_uri="))
            } else {
                XCTAssertTrue(body.contains("refresh_token=first-refresh"))
            }
            let next = body.contains("grant_type=refresh_token") ? "rotated-refresh" : "first-refresh"
            return (200, Data("{\"access_token\":\"fixture\",\"refresh_token\":\"\(next)\",\"expires_in\":3600}".utf8), nil)
        }
        let transaction = try FRISpotifyAuthorization(port: 45678)
        let initial = try await api.redeem("sample+code", clientID: clientID, transaction: transaction)
        XCTAssertEqual(initial.refresh, "first-refresh")
        let refreshed = try await api.refresh(initial, clientID: clientID)
        XCTAssertEqual(refreshed.refresh, "rotated-refresh")
        XCTAssertGreaterThan(refreshed.expiry, Date.now)
    }

    func testPlaybackRestrictionsDevicesAndTransfer() async throws {
        let api = FRISpotifyAPI { request in
            XCTAssertEqual(request.url?.host, "api.spotify.com")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer test")
            switch (request.httpMethod, request.url?.path) {
            case ("GET", "/v1/me/player"):
                return (200, Data("""
                    {"is_playing":true,"device":{"id":"a","name":"Mac","is_active":true,"is_restricted":false},
                    "item":{"name":"Track","album":{"images":[{"url":"https://i.scdn.co/image/test"}]},
                    "external_urls":{"spotify":"https://open.spotify.com/track/test"}},
                    "actions":{"skipping_next":true}}
                    """.utf8), nil)
            case ("GET", "/v1/me/player/devices"):
                return (200, Data("""
                    {"devices":[{"id":"b","name":"Phone","is_active":false,"is_restricted":false}]}
                    """.utf8), nil)
            case ("PUT", "/v1/me/player"):
                let payload = try JSONDecoder().decode([String: [String]].self, from: request.httpBody ?? Data())
                XCTAssertEqual(payload, ["device_ids": ["b"]])
                return (204, Data(), nil)
            case ("PUT", "/v1/me/player/pause"):
                return (204, Data(), nil)
            default:
                XCTFail("Unexpected Spotify request")
                return (404, Data(), nil)
            }
        }
        let fetched = try await api.playback(access: "test")
        let playback = try XCTUnwrap(fetched)
        XCTAssertTrue(playback.permits(.pause))
        XCTAssertFalse(playback.permits(.next))
        XCTAssertEqual(playback.item?.artwork?.host, "i.scdn.co")
        XCTAssertEqual(playback.item?.spotifyURL?.host, "open.spotify.com")
        let devices = try await api.devices(access: "test")
        XCTAssertEqual(devices.map(\.name), ["Phone"])
        try await api.transfer(to: "b", access: "test")
        try await api.control(.pause, access: "test")
    }

    func testRateLimitAndEmptyPlayback() async throws {
        let paused = FRISpotifyAPI { _ in (204, Data(), nil) }
        let playback = try await paused.playback(access: "test")
        XCTAssertNil(playback)
        let limited = FRISpotifyAPI { _ in (429, Data(), "90") }
        do {
            _ = try await limited.playback(access: "test")
            XCTFail("Rate limit must be reported.")
        } catch FRISpotifyError.throttled(let until) {
            XCTAssertGreaterThan(until.timeIntervalSinceNow, 85)
        }
    }

    func testKeychainRoundTripRefreshAndDisconnectWithMockSpotify() async throws {
        let domain = "fri.spotify.tests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: domain))
        let directory = FileManager.default.temporaryDirectory.appending(path: domain)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
        defer {
            try? FileManager.default.removeItem(at: directory)
            defaults.removePersistentDomain(forName: domain)
        }
        var interactionAllowed = DarwinBoolean(true)
        XCTAssertEqual(SecKeychainGetUserInteractionAllowed(&interactionAllowed), errSecSuccess)
        XCTAssertEqual(SecKeychainSetUserInteractionAllowed(false), errSecSuccess)
        defer { _ = SecKeychainSetUserInteractionAllowed(interactionAllowed.boolValue) }
        let password = UUID().uuidString
        var keychainFile: SecKeychain?
        let status = SecKeychainCreate(directory.appending(path: "test.keychain").path, UInt32(password.utf8.count),
                                       password, false, nil, &keychainFile)
        XCTAssertEqual(status, errSecSuccess)
        let file = try XCTUnwrap(keychainFile)
        defer { _ = SecKeychainDelete(file) }
        XCTAssertEqual(SecKeychainUnlock(file, UInt32(password.utf8.count), password, true), errSecSuccess)
        let keychain = FRISpotifyKeychain(service: domain, isolatedKeychain: file)
        try await keychain.write(.init(access: "stale", refresh: "first-refresh", expiry: .now.addingTimeInterval(3600)))
        defaults.set(clientID, forKey: "FRI.Spotify.ClientID")
        let api = FRISpotifyAPI { request in
            if request.url?.host == "accounts.spotify.com" {
                return (200, Data("""
                    {"access_token":"updated","refresh_token":"rotated","expires_in":3600}
                    """.utf8), nil)
            }
            if request.value(forHTTPHeaderField: "Authorization") == "Bearer stale" { return (401, Data(), nil) }
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer updated")
            if request.url?.path.hasSuffix("/devices") == true { return (200, Data("{\"devices\":[]}".utf8), nil) }
            return (204, Data(), nil)
        }
        let connection = FRISpotifyConnect(api: api, keychain: keychain, defaults: defaults)
        await connection.load()
        XCTAssertTrue(connection.connected)
        await connection.poll()
        XCTAssertNil(connection.message)
        let rotated = try await keychain.read()
        XCTAssertEqual(rotated?.refresh, "rotated")
        let disconnected = await connection.disconnect()
        XCTAssertTrue(disconnected)
        XCTAssertFalse(connection.connected)
        let deleted = try await keychain.read()
        XCTAssertNil(deleted)
        XCTAssertEqual(defaults.string(forKey: "FRI.Spotify.ClientID"), clientID)
    }

    func testARotatedTokenSurvivesALockedKeychain() async throws {
        let domain = "fri.spotify.tests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: domain))
        let directory = FileManager.default.temporaryDirectory.appending(path: domain)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
        defer {
            try? FileManager.default.removeItem(at: directory)
            defaults.removePersistentDomain(forName: domain)
        }
        var interactionAllowed = DarwinBoolean(true)
        XCTAssertEqual(SecKeychainGetUserInteractionAllowed(&interactionAllowed), errSecSuccess)
        XCTAssertEqual(SecKeychainSetUserInteractionAllowed(false), errSecSuccess)
        defer { _ = SecKeychainSetUserInteractionAllowed(interactionAllowed.boolValue) }
        let password = UUID().uuidString
        var created: SecKeychain?
        XCTAssertEqual(SecKeychainCreate(directory.appending(path: "test.keychain").path, UInt32(password.utf8.count),
                                         password, false, nil, &created), errSecSuccess)
        let file = try XCTUnwrap(created)
        defer { _ = SecKeychainDelete(file) }
        let keychain = FRISpotifyKeychain(service: domain, isolatedKeychain: file)
        try await keychain.write(.init(access: "stale", refresh: "first-refresh", expiry: .now.addingTimeInterval(-60)))
        defaults.set(clientID, forKey: "FRI.Spotify.ClientID")
        let used = OSAllocatedUnfairLock(initialState: false)
        let api = FRISpotifyAPI { request in
            if request.url?.host == "accounts.spotify.com" {
                // Spotify accepts a rotated refresh token only once.
                let repeated = used.withLock { value in
                    let before = value
                    value = true
                    return before
                }
                if repeated { return (400, Data("{\"error\":\"invalid_grant\"}".utf8), nil) }
                return (200, Data("""
                    {"access_token":"updated","refresh_token":"rotated","expires_in":3600}
                    """.utf8), nil)
            }
            if request.url?.path.hasSuffix("/devices") == true { return (200, Data("{\"devices\":[]}".utf8), nil) }
            return (204, Data(), nil)
        }
        let connection = FRISpotifyConnect(api: api, keychain: keychain, defaults: defaults)
        await connection.load()
        XCTAssertEqual(SecKeychainLock(file), errSecSuccess)
        await connection.poll()
        XCTAssertNotNil(connection.message, "The token could not be stored")
        XCTAssertEqual(SecKeychainUnlock(file, UInt32(password.utf8.count), password, true), errSecSuccess)
        await connection.poll()
        XCTAssertTrue(connection.connected)
        XCTAssertNil(connection.message)
    }

    func testOnlyARevokedRefreshTokenEndsTheSession() async throws {
        let cases: [(Int, String, Bool)] = [
            (400, "{\"error\":\"invalid_grant\"}", false), (401, "{\"error\":\"invalid_grant\"}", false),
            (400, "{\"error\":\"invalid_client\"}", true), (401, "{\"error\":\"invalid_client\"}", true),
            (400, "", true), (401, "<html>proxy</html>", true), (400, "{\"error\":{\"message\":\"invalid_grant\"}}", true),
            (429, "{\"error\":\"invalid_grant\"}", true), (500, "{\"error\":\"invalid_grant\"}", true), (503, "", true)
        ]
        for (status, body, kept) in cases {
            let domain = "fri.spotify.tests." + UUID().uuidString
            let defaults = try XCTUnwrap(UserDefaults(suiteName: domain))
            let directory = FileManager.default.temporaryDirectory.appending(path: domain)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
            defer {
                try? FileManager.default.removeItem(at: directory)
                defaults.removePersistentDomain(forName: domain)
            }
            let password = UUID().uuidString
            var created: SecKeychain?
            XCTAssertEqual(SecKeychainCreate(directory.appending(path: "test.keychain").path, UInt32(password.utf8.count),
                                             password, false, nil, &created), errSecSuccess)
            let file = try XCTUnwrap(created)
            defer { _ = SecKeychainDelete(file) }
            let keychain = FRISpotifyKeychain(service: domain, isolatedKeychain: file)
            try await keychain.write(.init(access: "old", refresh: "saved-refresh", expiry: .now.addingTimeInterval(-60)))
            defaults.set(clientID, forKey: "FRI.Spotify.ClientID")
            let api = FRISpotifyAPI { request in
                XCTAssertEqual(request.url?.host, "accounts.spotify.com", "A failed refresh must not reach the player")
                return (status, Data(body.utf8), nil)
            }
            let connection = FRISpotifyConnect(api: api, keychain: keychain, defaults: defaults)
            await connection.load()
            XCTAssertTrue(connection.connected)
            await connection.poll()
            XCTAssertEqual(connection.connected, kept, "\(status) \(body)")
            let saved = try await keychain.read()
            XCTAssertEqual(saved?.refresh, kept ? "saved-refresh" : nil, "\(status) \(body)")
            XCTAssertNotNil(connection.message)
            XCTAssertFalse(connection.message?.contains("saved-refresh") ?? false)
        }
    }

    func testARefusedSignInCodeIsNotARevokedSession() async throws {
        let api = FRISpotifyAPI { _ in (400, Data("{\"error\":\"invalid_grant\"}".utf8), nil) }
        do {
            _ = try await api.redeem("code", clientID: clientID, transaction: FRISpotifyAuthorization(port: 45678))
            XCTFail("A refused code should not produce a session.")
        } catch FRISpotifyError.expired {}
    }

    private func parameters(_ url: URL) -> [String: String] {
        Dictionary(uniqueKeysWithValues: (URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? [])
            .compactMap { item in item.value.map { (item.name, $0) } })
    }

    private func loopback(_ value: String) async throws -> HTTPURLResponse {
        let request = URLRequest(url: try XCTUnwrap(URL(string: value)), timeoutInterval: 3)
        let (_, response) = try await URLSession.shared.data(for: request)
        return try XCTUnwrap(response as? HTTPURLResponse)
    }

    private func firstURL(_ urls: AsyncStream<URL>) async throws -> URL {
        try await withThrowingTaskGroup(of: URL.self) { group in
            group.addTask {
                for await url in urls { return url }
                throw URLError(.cannotConnectToHost)
            }
            group.addTask {
                try await Task.sleep(for: .seconds(5))
                throw URLError(.timedOut)
            }
            defer { group.cancelAll() }
            return try await group.next()!
        }
    }
}

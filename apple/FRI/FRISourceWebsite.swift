import CryptoKit
import FRICore
import SwiftUI
import WebKit

enum FRISourcePageState: String, Sendable { case loading, signIn = "sign-in", redirecting, ready, external }

struct FRISourceLink: Decodable, Sendable {
    let title: String
    let url: String
}

struct FRISourcePage: Sendable {
    let state: FRISourcePageState
    let title: String
    let url: String
    let text: String
    let jsonLD: [String]
    let links: [FRISourceLink]
}

struct FRISourceCollection: Sendable {
    let pages: [FRISourcePage]
    let warnings: [String]
}

private struct FRIWebCapture: Decodable {
    let state: String
    let title: String?
    let url: String
    let text: String?
    let jsonLD: [String]?
    let links: [FRISourceLink]?
}

/// The user signs in inside WebKit. FRI reads only visible content on the entered HTTPS origin.
@MainActor
final class SourceWebsite: NSObject, WKNavigationDelegate, Identifiable {
    let url: URL
    let webView: WKWebView
    let id = UUID()
    private let origin: String
    private var navigationStartedAt = Date()
    private var navigationSettled = false
    private var cancelled = false
    private let permitsWebsite: @Sendable (URL) async -> Bool

    init(_ url: URL, loadAddress: Bool = true,
         permitsWebsite: @escaping @Sendable (URL) async -> Bool = { await PublicCalendarSource.permitsWebsite($0) }) throws {
        guard url.scheme?.lowercased() == "https", let host = url.host?.lowercased(), !host.isEmpty,
              url.user == nil, url.password == nil, url.port == nil || url.port == 443 else {
            throw SourceFailure("Enter an HTTPS website address without credentials.")
        }
        self.url = url
        origin = Self.origin(of: url)
        self.permitsWebsite = permitsWebsite
        let digest = SHA256.hash(data: Data(origin.utf8))
        let identifier = digest.withUnsafeBytes { UUID(uuid: $0.loadUnaligned(as: uuid_t.self)) }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore(forIdentifier: identifier)
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        webView.navigationDelegate = self
        if loadAddress { webView.load(URLRequest(url: url)) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let destination = action.request.url,
              destination.scheme?.lowercased() == "https",
              destination.user == nil,
              destination.password == nil else { return .cancel }
        if action.targetFrame?.isMainFrame == true,
           !(await permitsWebsite(destination)) { return .cancel }
        return .allow
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        navigationStartedAt = Date()
        navigationSettled = false
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        navigationSettled = true
    }

    func cancel() {
        cancelled = true
        webView.stopLoading()
    }

    func disconnect() async {
        cancel()
        await webView.configuration.websiteDataStore.removeData(
            ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast
        )
    }

    /// Waits for a readable schedule after the user signs in, then follows only observed same-origin calendar links.
    func readCalendar(onStatus: @MainActor (String) -> Void) async throws -> FRISourceCollection {
        cancelled = false
        var sawSignIn = false
        var retryCount = 0
        var previousText = ""
        var stableSamples = 0

        while true {
            try Task.checkCancellation()
            guard !cancelled else { throw CancellationError() }
            if let page = try? await capturePage() {
                switch page.state {
                case .loading:
                    break
                case .signIn:
                    sawSignIn = true
                    navigationSettled = true
                    previousText = ""
                    stableSamples = 0
                    onStatus("Sign in here. FRI will read the calendar after it appears.")
                case .redirecting:
                    sawSignIn = true
                    navigationSettled = true
                    previousText = ""
                    stableSamples = 0
                    if retryCount < 3 {
                        retryCount += 1
                        onStatus("Sign-in succeeded. Returning to your calendar…")
                        try await Task.sleep(for: .seconds(4))
                        try Task.checkCancellation()
                        guard !cancelled else { throw CancellationError() }
                        if let latest = try? await capturePage(), latest.state == .redirecting {
                            navigationStartedAt = Date()
                            navigationSettled = false
                            webView.load(URLRequest(url: url))
                        }
                    } else {
                        onStatus("Sign-in finished. Open a timetable, exam or assignment page to continue.")
                    }
                case .external:
                    navigationSettled = true
                    previousText = ""
                    stableSamples = 0
                    onStatus("Finish signing in, then return to the calendar website.")
                case .ready:
                    navigationSettled = true
                    if page.text == previousText && !page.text.isEmpty { stableSamples += 1 }
                    else { previousText = page.text; stableSamples = 0 }
                    let hasCalendarLinks = !Self.relatedLinks(in: page).isEmpty
                    if stableSamples >= 1 && (!page.text.isEmpty) && (hasCalendarLinks || Self.isCalendarView(page.url)) {
                        onStatus("Reading the visible calendar pages…")
                        return try await collectPages(startingWith: page, onStatus: onStatus)
                    }
                    if sawSignIn {
                        onStatus("Signed in. Open a timetable, exam or assignment page to continue.")
                    } else {
                        onStatus("Open a timetable or sign in. FRI reads only visible calendar pages.")
                    }
                }
            }

            if !navigationSettled && Date().timeIntervalSince(navigationStartedAt) >= 20 {
                navigationSettled = true
                webView.stopLoading()
                onStatus("This page took over 20 seconds. Reload it or open a specific calendar page.")
            }
            try await Task.sleep(for: .milliseconds(450))
        }
    }

    func currentPage() async throws -> FRISourcePage {
        try Task.checkCancellation()
        let page = try await capturePage()
        guard page.state == .ready, Self.origin(of: URL(string: page.url) ?? url) == origin else {
            throw SourceFailure("Open a readable calendar page on the entered website first.")
        }
        return page
    }

    static func isCalendarView(_ input: String) -> Bool {
        guard let components = URLComponents(string: input),
              components.scheme?.lowercased() == "https",
              components.user == nil, components.password == nil,
              components.port == nil || components.port == 443 else { return false }
        let allowed = Set(["id", "view", "time", "course", "courseid", "lang", "week", "month", "year", "semester", "term", "page"])
        guard (components.queryItems ?? []).allSatisfy({ allowed.contains($0.name.lowercased()) }) else { return false }
        let path = components.path
        let php = ["/calendar/view.php", "/course/view.php", "/mod/assign/view.php"]
        if php.contains(where: { $0.caseInsensitiveCompare(path) == .orderedSame }) { return true }
        let pattern = #"^/(?:home/)?(?:schedules?|timetable|class-schedule|exam-schedule|exams?|assignments?|calendar)(?:/[\w-]+)?/?$"#
        return path.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
    }

    static func relatedLinks(in page: FRISourcePage) -> [FRISourceLink] {
        guard let pageURL = URL(string: page.url) else { return [] }
        let sourceOrigin = origin(of: pageURL)
        return page.links.filter { link in
            guard let candidate = URL(string: link.url),
                  candidate.user == nil, candidate.password == nil,
                  origin(of: candidate) == sourceOrigin,
                  isCalendarView(link.url) else { return false }
            let courseView = candidate.path.caseInsensitiveCompare("/course/view.php") == .orderedSame
            let dates = link.title.matches(of: #/\d{2}\/\d{2}\/\d{4}/#).map { String($0.output) }
            if courseView, dates.count >= 2,
               let date = Self.parseDate(dates[dates.count - 1], endOfDay: true) {
                return date >= .now
            }
            return true
        }
        .sorted {
            let first = $0.url.range(of: #"assign|calendar|schedule|exam"#, options: [.regularExpression, .caseInsensitive]) != nil
            let second = $1.url.range(of: #"assign|calendar|schedule|exam"#, options: [.regularExpression, .caseInsensitive]) != nil
            return first && !second
        }
    }

    private func collectPages(startingWith first: FRISourcePage,
                              onStatus: @MainActor (String) -> Void) async throws -> FRISourceCollection {
        let boundedFirst = Self.truncated(first, to: 60_000)
        var pages = [boundedFirst]
        var seen = Set([first.url])
        var queue = Self.relatedLinks(in: first).map { (link: $0, depth: 1) }
        var size = Self.contentSize(boundedFirst)
        var index = 0
        var warnings: [String] = []

        while index < queue.count && pages.count < 12 && size < 60_000 {
            try Task.checkCancellation()
            guard !cancelled else { throw CancellationError() }
            let candidate = queue[index]
            index += 1
            guard !seen.contains(candidate.link.url),
                  let destination = URL(string: candidate.link.url),
                  Self.isCalendarView(candidate.link.url),
                  Self.origin(of: destination) == origin,
                  await PublicCalendarSource.permitsWebsite(destination) else { continue }
            seen.insert(candidate.link.url)
            onStatus("Reading page \(pages.count + 1)…")
            guard let page = try await navigate(to: destination) else {
                warnings.append("A linked calendar page took over 20 seconds to load.")
                continue
            }
            guard page.state == .ready, Self.origin(of: URL(string: page.url) ?? destination) == origin else {
                warnings.append("A linked calendar page needs sign-in. Open it separately to continue.")
                continue
            }
            let budget = max(0, 60_000 - size)
            let bounded = Self.truncated(page, to: budget)
            pages.append(bounded)
            size += Self.contentSize(bounded)
            if candidate.depth < 2 {
                queue.append(contentsOf: Self.relatedLinks(in: page).map { (link: $0, depth: candidate.depth + 1) })
            }
        }

        if index < queue.count { warnings.append("Some linked pages were not read within the 12-page or 60,000-character limit.") }
        let specific = pages.filter { page in
            guard Self.isCalendarView(page.url), let path = URL(string: page.url)?.path else { return false }
            return !path.hasPrefix("/course/")
        }
        return FRISourceCollection(pages: specific.isEmpty ? pages : specific, warnings: warnings)
    }

    private func navigate(to destination: URL) async throws -> FRISourcePage? {
        navigationStartedAt = Date()
        navigationSettled = false
        webView.load(URLRequest(url: destination))
        let deadline = Date().addingTimeInterval(20)
        while Date() < deadline {
            try Task.checkCancellation()
            guard !cancelled else { throw CancellationError() }
            if let page = try? await capturePage(), page.state != .loading,
               let current = URL(string: page.url), Self.origin(of: current) == origin {
                navigationSettled = true
                return page
            }
            try await Task.sleep(for: .milliseconds(250))
        }
        webView.stopLoading()
        navigationSettled = true
        return nil
    }

    private func capturePage() async throws -> FRISourcePage {
        let result = try await webView.callAsyncJavaScript(Self.readPageScript,
                                                           arguments: ["sourceOrigin": origin],
                                                           in: nil, contentWorld: .defaultClient)
        guard let result, JSONSerialization.isValidJSONObject(result) else { throw SourceFailure("The website page is not ready to read.") }
        let data = try JSONSerialization.data(withJSONObject: result)
        let capture = try JSONDecoder().decode(FRIWebCapture.self, from: data)
        let state = FRISourcePageState(rawValue: capture.state) ?? .loading
        let pageURL = URL(string: capture.url)
        let actualState: FRISourcePageState = state == .ready && pageURL.map { Self.origin(of: $0) } != origin ? .external : state
        return FRISourcePage(state: actualState, title: capture.title ?? "", url: capture.url,
                             text: String((capture.text ?? "").prefix(60_000)),
                             jsonLD: Array((capture.jsonLD ?? []).prefix(20)),
                             links: Array((capture.links ?? []).prefix(120)))
    }

    private static func origin(of url: URL) -> String {
        let port = url.port.flatMap { $0 == 443 ? nil : $0 }
        return "https://\(url.host?.lowercased() ?? "")" + (port.map { ":\($0)" } ?? "")
    }

    private static func parseDate(_ value: String, endOfDay: Bool = false) -> Date? {
        let parts = value.split(separator: "/").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        var components = DateComponents()
        components.day = parts[0]
        components.month = parts[1]
        components.year = parts[2]
        if endOfDay { components.hour = 23; components.minute = 59 }
        return Calendar(identifier: .gregorian).date(from: components)
    }

    private static func contentSize(_ page: FRISourcePage) -> Int {
        page.text.utf16.count + page.jsonLD.reduce(0) { $0 + $1.utf16.count }
    }

    private static func truncated(_ page: FRISourcePage, to budget: Int) -> FRISourcePage {
        guard contentSize(page) > budget else { return page }
        let text = String(page.text.prefix(budget))
        return FRISourcePage(state: page.state, title: page.title, url: page.url, text: text, jsonLD: [], links: page.links)
    }

    private static let readPageScript = #"""
    return (() => {
      if (!document.documentElement || document.readyState === 'loading') return {state:'loading',url:location.href};
      const visible = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
      const bodyText = document.body?.innerText || '';
      const success = /sign[ -]in successful|login successful|signed in successfully|đăng nhập thành công/i.test(bodyText);
      const redirect = success && /redirect|chuyển|đang chuyển/i.test(bodyText);
      const loginPath = /\/(login|signin|sign-in|auth)(\/|\.|$)/i.test(location.pathname);
      const password = [...document.querySelectorAll('input[type=password]')].some(visible);
      if (password || (loginPath && !success)) return {state:'sign-in',url:location.href};
      if (redirect) return {state:'redirecting',url:location.href};
      if (location.origin !== sourceOrigin) return {state:'external',url:location.href};
      const root = document.querySelector('[role=main],#region-main,main') || document.body;
      const clone = root.cloneNode(true);
      clone.querySelectorAll('script,style,noscript,input,textarea,select,[hidden],[aria-hidden=true],.d-none,nav,header,footer').forEach(e => e.remove());
      clone.querySelectorAll('td,th').forEach(e => e.append('\t'));
      clone.querySelectorAll('tr,p,li,h1,h2,h3,h4,article,section,div,br').forEach(e => e.append('\n'));
      const text = (clone.textContent || '').replace(/[ ]+/g,' ').replace(/\n\s*\n/g,'\n').trim().slice(0,60000);
      const jsonLD = []; let jsonSize = 0;
      for (const node of document.querySelectorAll('script[type="application/ld+json"]')) {
        const value = node.textContent || '';
        if (jsonSize + value.length > 60000) break;
        try { JSON.parse(value); jsonLD.push(value); jsonSize += value.length; } catch {}
      }
      const links = [...document.querySelectorAll('a[href]')].filter(visible).map(a => ({
        title:(a.innerText || a.getAttribute('aria-label') || '').trim().slice(0,120), url:a.href
      })).filter(a => a.title && /^https:/i.test(a.url)).filter(a => {
        try { const u = new URL(a.url); return u.origin === location.origin && !/logout|delete|enrol|unenrol|submit/i.test(u.pathname); }
        catch { return false; }
      }).filter((a,i,all) => all.findIndex(b => b.url === a.url) === i).slice(0,120);
      return {state:'ready',text,jsonLD,links,url:location.href,title:document.title};
    })()
    """#
}

#if os(macOS)
private struct SourcePage: NSViewRepresentable {
    let webView: WKWebView
    func makeNSView(context: Context) -> WKWebView { webView }
    func updateNSView(_ webView: WKWebView, context: Context) {}
}
#else
private struct SourcePage: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ webView: WKWebView, context: Context) {}
}
#endif

struct FRISourceWebsiteView: View {
    let source: SourceWebsite
    let importRead: (SourceRead, [String]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var status = "Loading the source website…"
    @State private var feedback = ""
    @State private var readingCurrentPage = false
    @State private var didImport = false

    var body: some View {
        FRISheetView(title: source.url.host ?? "Source website") {
            VStack(spacing: 10) {
                Text(source.url.host ?? "Source website").friFont(.caption).lineLimit(1)
                SourcePage(webView: source.webView)
                    .accessibilityIdentifier("fri.source.website.webview")
                Text(status).friFont(.caption).fixedSize(horizontal: false, vertical: true)
                    .accessibilityIdentifier("fri.source.website.status")
                if !feedback.isEmpty { Text(feedback).friFont(.caption).foregroundStyle(.secondary) }
                HStack {
                    Button("Disconnect") {
                        Task { await source.disconnect(); dismiss() }
                    }
                    Spacer()
                    Button("Cancel import") { source.cancel(); dismiss() }
                    Button("Use this page") { Task { await importCurrentPage() } }
                        .buttonStyle(FRISoundButtonStyle(base: BorderedProminentButtonStyle()))
                        .disabled(readingCurrentPage)
                }.padding()
            }
        }
        .task {
            do {
                let collection = try await source.readCalendar { status = $0 }
                let read = try await Task.detached(priority: .userInitiated) {
                    try FRIImportReader.website(collection.pages, warnings: collection.warnings)
                }.value
                guard !read.rows.isEmpty else {
                    status = "No calendar plans were found. Open a specific timetable or use this page to review it."
                    return
                }
                guard !didImport else { return }
                didImport = true
                importRead(read, collection.pages.map(\.url))
                dismiss()
            } catch is CancellationError {
                // Closing the sheet stops the read and rejects late results.
            } catch { feedback = error.localizedDescription }
        }
        .onDisappear { source.cancel() }
    }

    private func importCurrentPage() async {
        guard !readingCurrentPage else { return }
        readingCurrentPage = true
        defer { readingCurrentPage = false }
        do {
            let page = try await source.currentPage()
            let read = try await Task.detached(priority: .userInitiated) { try FRIImportReader.website([page]) }.value
            guard !read.rows.isEmpty else { feedback = "No calendar plans were found on this page."; return }
            guard !didImport else { return }
            didImport = true
            source.cancel()
            importRead(read, [page.url])
            dismiss()
        } catch is CancellationError {
        } catch { feedback = error.localizedDescription }
    }
}

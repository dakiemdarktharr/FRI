import CryptoKit
import Foundation
import JavaScriptCore

/// Uses the very same canonical JSON function as the web/desktop envelope.
/// CryptoKit hashes its UTF-8 bytes; keys, escaping and JS number formatting
/// therefore do not depend on Foundation's JSON serialization conventions.
enum BackupIntegrity {
    static func checksum(_ payload: Any) throws -> String {
        guard let context = JSContext(), let url = Bundle.module.url(forResource: "backup", withExtension: "cjs") else {
            throw CalendarError.invalidBackup
        }
        context.evaluateScript("var window = globalThis;")
        context.evaluateScript(try String(contentsOf: url, encoding: .utf8), withSourceURL: url)
        guard context.exception == nil,
              let canonical = context.objectForKeyedSubscript("FriBackup")?.invokeMethod("canonical", withArguments: [payload])?.toString(),
              context.exception == nil else { throw CalendarError.invalidBackup }
        return SHA256.hash(data: Data(canonical.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}

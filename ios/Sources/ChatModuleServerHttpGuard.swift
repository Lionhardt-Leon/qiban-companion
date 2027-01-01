import Foundation

/// Pure HTTP header & static extension validation helpers for `ChatModuleServer`.
enum ChatModuleServerHttpGuard {
    enum HeaderError: Error, Sendable {
        case invalid
    }

    private static let blockedPresentationExts: Set<String> = [
        "html", "htm", "js", "mjs", "svg"
    ]

    static let largeBodyThresholdBytes = 2 * 1024 * 1024
    static let maxConcurrentLargeBodies = 2

    /// Rejects `Transfer-Encoding`, duplicate/conflicting `Content-Length`,
    /// negative values, non-decimal garbage, or integer overflows.
    static func parseAndValidateContentLength(headText: String) -> Result<Int, HeaderError> {
        var foundContentLength: Int?
        for line in headText.components(separatedBy: "\r\n").dropFirst() {
            guard let colon = line.firstIndex(of: ":") else { continue }
            let name = line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()
            let value = line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
            if name == "transfer-encoding" {
                return .failure(.invalid)
            }
            if name == "content-length" {
                guard !value.isEmpty, value.utf8.allSatisfy({ $0 >= 48 && $0 <= 57 }),
                      let parsed = Int(value), parsed >= 0 else {
                    return .failure(.invalid)
                }
                if foundContentLength != nil {
                    return .failure(.invalid)
                }
                foundContentLength = parsed
            }
        }
        return .success(foundContentLength ?? 0)
    }

    /// Requires a single Host header matching exact IPv4 loopback and active port.
    /// Rejects missing, duplicated, spoofed, or IPv6 `[::1]:port` Host headers since
    /// `ChatModuleServer` binds strictly to IPv4 `127.0.0.1:<activePort>`.
    static func isValidLoopbackHost(lines: [String], expectedPort: UInt16) -> Bool {
        let expected = "127.0.0.1:\(expectedPort)"
        var matchedHostCount = 0
        for line in lines.dropFirst() {
            guard let colon = line.firstIndex(of: ":") else { continue }
            let name = line[..<colon].trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            if name == "host" {
                let value = line[line.index(after: colon)...]
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                    .lowercased()
                guard value == expected else { return false }
                matchedHostCount += 1
            }
        }
        return matchedHostCount == 1
    }

    /// Case-insensitive extension filter protecting APFS-backed presentation roots.
    static func isPresentationExtensionAllowed(_ extLower: String) -> Bool {
        !blockedPresentationExts.contains(extLower.lowercased())
    }
}

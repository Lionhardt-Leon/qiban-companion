import Foundation

/// Strict HTTP header parsing, duplicate-header rejection, Host/Origin/Referer checks,
/// and Unicode Bidi control-character stripping helpers for `LanTransferServer`.
enum LanTransferHttpGuards {
    static let criticalSingleHeaders: Set<String> = [
        "host",
        "origin",
        "referer",
        "x-qiban-pin",
        "x-upload-target",
        "x-file-name",
        "x-kb-folder",
        "content-length",
        "transfer-encoding"
    ]

    /// Parses request headers strictly; rejects duplicate occurrences of critical security headers with HTTP 400.
    static func parseHeadersStrict(_ lines: [String]) throws -> [String: String] {
        var out: [String: String] = [:]
        for line in lines.dropFirst() {
            let pair = line.split(separator: ":", maxSplits: 1)
            guard pair.count == 2 else { continue }
            let key = pair[0].trimmingCharacters(in: .whitespaces).lowercased()
            let val = pair[1].trimmingCharacters(in: .whitespaces)
            if out[key] != nil && criticalSingleHeaders.contains(key) {
                throw LanTransferError(
                    httpStatus: "400 Bad Request",
                    code: .badRequest,
                    message: "检测到重复的关键请求头：\(key)。"
                )
            }
            out[key] = val
        }
        return out
    }

    /// Validates mandatory `Host`, allowed listen host set, optional `Origin`, and optional `Referer`.
    /// Missing/blank `Host` yields `400 Bad Request`; host mismatch or cross-origin `Origin`/`Referer` yields `403 Forbidden`.
    static func validateRequestOrigin(
        headers: [String: String],
        activePort: UInt16,
        activeIPs: [String]
    ) -> (status: String, message: String)? {
        guard let rawHost = headers["host"]?.trimmingCharacters(in: .whitespacesAndNewlines),
              !rawHost.isEmpty else {
            return ("400 Bad Request", "缺少 Host 请求头。")
        }
        let hostClean = rawHost.lowercased()
        let allowedHosts = Set((activeIPs + ["127.0.0.1", "localhost"]).map { "\($0):\(activePort)".lowercased() })
        guard allowedHosts.contains(hostClean) else {
            return ("403 Forbidden", "Host 不在允许的局域网监听列表中。")
        }
        if let origin = headers["origin"] {
            guard !origin.isEmpty, LanTransferHttpSession.isSameOrigin(origin: origin, host: hostClean) else {
                return ("403 Forbidden", "禁止跨站访问（Origin 不匹配）。")
            }
        }
        if let referer = headers["referer"] {
            guard !referer.isEmpty, LanTransferHttpSession.isSameOrigin(origin: referer, host: hostClean) else {
                return ("403 Forbidden", "禁止跨站访问（Referer 不匹配）。")
            }
        }
        return nil
    }

    /// Detects Unicode bidirectional formatting/override characters used in extension-spoofing filenames.
    static func isBidiControlScalar(_ scalar: UnicodeScalar) -> Bool {
        let v = scalar.value
        return (v >= 0x202A && v <= 0x202E)
            || (v >= 0x2066 && v <= 0x2069)
            || v == 0x200E
            || v == 0x200F
            || v == 0x061C
    }
}

import Foundation
import Darwin

/// Loopback / link-local / cloud-metadata host blocker that still permits RFC1918 LAN
/// endpoints (for local Ollama, MCP, WebDAV, and LAN card-game rooms).
enum LoopbackHostGuard {
    private static let blockedNames: Set<String> = [
        "localhost",
        "localhost.localdomain",
        "ip6-localhost",
        "ip6-loopback",
        "metadata",
        "metadata.google.internal",
        "metadata.goog",
        "instance-data"
    ]

    static func isBlocked(_ rawHost: String) -> Bool {
        let trimmed = rawHost.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard var host = stripBracketsAndPort(trimmed) else {
            return true
        }
        if let zoneIdx = host.firstIndex(of: "%") {
            host = String(host[..<zoneIdx])
        }
        while host.hasSuffix(".") {
            host.removeLast()
        }
        guard !host.isEmpty else { return true }
        if blockedNames.contains(host) || host.hasSuffix(".localhost") {
            return true
        }
        if let ipv4 = ToolUrlGuard.parseIPv4(host) {
            return isBlockedIPv4(ipv4)
        }
        if isNumericObfuscatedHost(host) {
            return true
        }
        if host.contains(":") {
            guard let ipv6 = ToolUrlGuard.parseIPv6(host) else {
                return true
            }
            return isBlockedIPv6(ipv6)
        }
        return false
    }

    private static func stripBracketsAndPort(_ raw: String) -> String? {
        if raw.hasPrefix("[") {
            guard let closeBracket = raw.firstIndex(of: "]") else {
                return nil
            }
            let inner = String(raw[raw.index(after: raw.startIndex)..<closeBracket])
            let after = raw[raw.index(after: closeBracket)...]
            if !after.isEmpty {
                guard after.hasPrefix(":"), isValidPort(after.dropFirst()) else {
                    return nil
                }
            }
            return inner
        }
        if let firstColon = raw.firstIndex(of: ":"), raw.lastIndex(of: ":") == firstColon {
            let portStr = raw[raw.index(after: firstColon)...]
            guard isValidPort(portStr) else {
                return nil
            }
            return String(raw[..<firstColon])
        }
        return raw
    }

    private static func isValidPort(_ rawPort: Substring) -> Bool {
        guard !rawPort.isEmpty,
              rawPort.utf8.allSatisfy({ $0 >= 48 && $0 <= 57 }),
              let value = Int(rawPort),
              value >= 1 && value <= 65535 else {
            return false
        }
        return true
    }

    private static func isBlockedIPv4(_ b: [UInt8]) -> Bool {
        guard b.count == 4 else { return true }
        if b[0] == 0 || b[0] == 127 { return true }
        if b[0] == 169 && b[1] == 254 { return true }
        return false
    }

    private static func isBlockedIPv6(_ b: [UInt8]) -> Bool {
        guard b.count == 16 else { return true }
        if b.allSatisfy({ $0 == 0 }) { return true }
        if b[0..<15].allSatisfy({ $0 == 0 }) && b[15] == 1 { return true }
        // IPv4-compatible ::/96
        if b[0..<12].allSatisfy({ $0 == 0 }) { return true }
        // IPv4-mapped ::ffff:a.b.c.d
        if b[0..<10].allSatisfy({ $0 == 0 }) && b[10] == 0xff && b[11] == 0xff {
            return isBlockedIPv4(Array(b[12..<16]))
        }
        // NAT64 well-known 64:ff9b::/96
        if b[0] == 0x00 && b[1] == 0x64 && b[2] == 0xff && b[3] == 0x9b
            && b[4..<12].allSatisfy({ $0 == 0 }) {
            return isBlockedIPv4(Array(b[12..<16]))
        }
        // Link-local fe80::/10
        if b[0] == 0xfe && (b[1] & 0xc0) == 0x80 { return true }
        return false
    }

    private static func isNumericObfuscatedHost(_ host: String) -> Bool {
        let parts = host.split(separator: ".", omittingEmptySubsequences: false)
        guard !parts.isEmpty && parts.count <= 4 else { return false }
        for part in parts {
            guard !part.isEmpty else { return false }
            if part.hasPrefix("0x") {
                let hex = part.dropFirst(2)
                guard !hex.isEmpty, hex.allSatisfy(\.isHexDigit) else { return false }
            } else if !part.allSatisfy(\.isNumber) {
                return false
            }
        }
        return true
    }
}

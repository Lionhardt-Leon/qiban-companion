import Foundation
import Darwin

struct ToolHttpResponse: Sendable {
    let statusCode: Int
    let headers: [String: String]
    let data: Data
}

protocol ToolHttpTransport: Sendable {
    func send(_ request: URLRequest, maxBytes: Int) async throws -> ToolHttpResponse
}

enum ToolUrlGuardError: LocalizedError, Sendable {
    case invalidURL(String)
    case blockedSSRF(String)

    var errorDescription: String? {
        switch self {
        case .invalidURL(let reason):
            return "invalid_url: \(reason)"
        case .blockedSSRF(let reason):
            return "blocked_ssrf: \(reason)"
        }
    }
}

struct ToolDnsValidationResult: Equatable, Sendable {
    let blockedReason: String?
    let fakeIpBypass: Bool
}

/// Strict SSRF URL & IP validator shared by `/api/tools/fetch` and `/api/tools/media-cache`.
enum ToolUrlGuard {
    static let maxURLLength = 4096

    static func validatePublicHttpURL(_ raw: String) -> Result<URL, ToolUrlGuardError> {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.utf8.count <= maxURLLength else {
            return .failure(.invalidURL("empty or oversized URL"))
        }
        guard !trimmed.contains("\r"), !trimmed.contains("\n") else {
            return .failure(.invalidURL("control characters in URL"))
        }
        guard let components = URLComponents(string: trimmed),
              let scheme = components.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else {
            return .failure(.blockedSSRF("only http/https schemes allowed"))
        }
        guard components.user == nil, components.password == nil else {
            return .failure(.blockedSSRF("userinfo not permitted"))
        }
        guard let rawHost = components.host, !rawHost.isEmpty, let url = components.url else {
            return .failure(.invalidURL("missing host"))
        }
        if let reason = blockedHostReason(rawHost) {
            return .failure(.blockedSSRF(reason))
        }
        return .success(url)
    }

    static func blockedHostReason(_ rawHost: String) -> String? {
        var host = rawHost.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if host.hasPrefix("[") && host.hasSuffix("]") {
            host = String(host.dropFirst().dropLast())
        }
        if let zoneIdx = host.firstIndex(of: "%") {
            host = String(host[..<zoneIdx])
        }
        while host.hasSuffix(".") {
            host.removeLast()
        }
        guard !host.isEmpty else { return "empty host" }

        let forbiddenHosts: Set<String> = [
            "localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback",
            "metadata", "metadata.google.internal", "metadata.goog", "instance-data"
        ]
        if forbiddenHosts.contains(host)
            || host.hasSuffix(".localhost")
            || host.hasSuffix(".local")
            || host.hasSuffix(".internal")
            || host.hasSuffix(".home.arpa") {
            return "internal or local hostname blocked"
        }

        if let ipv4 = parseIPv4(host) {
            return isPublicIPv4(ipv4) ? nil : "non-public IPv4 address blocked"
        }
        if isNumericObfuscatedHost(host) {
            return "obfuscated numeric IP host blocked"
        }
        if host.contains(":") {
            guard let bytes = parseIPv6(host) else {
                return "malformed IPv6 literal blocked"
            }
            return isPublicIPv6(bytes) ? nil : "non-public IPv6 address blocked"
        }
        return nil
    }

    static func validateResolvedHostIPs(_ host: String) -> String? {
        validateResolvedHostIPsResult(host).blockedReason
    }

    static func validateResolvedHostIPsResult(_ host: String) -> ToolDnsValidationResult {
        if let direct = blockedHostReason(host) {
            return ToolDnsValidationResult(blockedReason: direct, fakeIpBypass: false)
        }
        var hints = addrinfo()
        hints.ai_socktype = SOCK_STREAM
        var res: UnsafeMutablePointer<addrinfo>?
        let status = getaddrinfo(host, nil, &hints, &res)
        guard status == 0, let first = res else {
            return ToolDnsValidationResult(blockedReason: nil, fakeIpBypass: false)
        }
        defer { freeaddrinfo(first) }
        var ipv4List: [[UInt8]] = []
        var ipv6List: [[UInt8]] = []
        var cursor: UnsafeMutablePointer<addrinfo>? = first
        while let current = cursor {
            if let sa = current.pointee.ai_addr {
                let family = Int32(sa.pointee.sa_family)
                if family == AF_INET {
                    let sinAddr = sa.withMemoryRebound(to: sockaddr_in.self, capacity: 1) {
                        $0.pointee.sin_addr
                    }
                    let n = UInt32(bigEndian: sinAddr.s_addr)
                    ipv4List.append([
                        UInt8((n >> 24) & 0xff),
                        UInt8((n >> 16) & 0xff),
                        UInt8((n >> 8) & 0xff),
                        UInt8(n & 0xff)
                    ])
                } else if family == AF_INET6 {
                    var sin6Addr = sa.withMemoryRebound(to: sockaddr_in6.self, capacity: 1) {
                        $0.pointee.sin6_addr
                    }
                    ipv6List.append(withUnsafeBytes(of: &sin6Addr) { Array($0) })
                }
            }
            cursor = current.pointee.ai_next
        }
        return validateResolvedIpBytes(host: host, ipv4List: ipv4List, ipv6List: ipv6List)
    }

    static func validateResolvedIpBytes(
        host: String,
        ipv4List: [[UInt8]],
        ipv6List: [[UInt8]]
    ) -> ToolDnsValidationResult {
        if let direct = blockedHostReason(host) {
            return ToolDnsValidationResult(blockedReason: direct, fakeIpBypass: false)
        }
        var fakeIpBypass = false
        for bytes in ipv4List {
            if isFakeIpV4(bytes) {
                fakeIpBypass = true
                continue
            }
            if !isPublicIPv4(bytes) {
                return ToolDnsValidationResult(blockedReason: "resolved IP blocked (non-public IPv4 address blocked)", fakeIpBypass: false)
            }
        }
        for bytes in ipv6List {
            if isFakeIpV6(bytes) {
                fakeIpBypass = true
                continue
            }
            if !isPublicIPv6(bytes) {
                return ToolDnsValidationResult(blockedReason: "resolved IP blocked (non-public IPv6 address blocked)", fakeIpBypass: false)
            }
        }
        return ToolDnsValidationResult(blockedReason: nil, fakeIpBypass: fakeIpBypass)
    }

    static func isFakeIpV4(_ b: [UInt8]) -> Bool {
        b.count == 4 && b[0] == 198 && (b[1] == 18 || b[1] == 19)
    }

    static func isFakeIpV6(_ b: [UInt8]) -> Bool {
        guard b.count == 16 else { return false }
        let isMapped = b[0..<10].allSatisfy { $0 == 0 } && b[10] == 0xff && b[11] == 0xff
        if isMapped { return isFakeIpV4(Array(b[12..<16])) }
        let isNat64 = b[0] == 0x00 && b[1] == 0x64 && b[2] == 0xff && b[3] == 0x9b
            && b[4..<12].allSatisfy { $0 == 0 }
        if isNat64 { return isFakeIpV4(Array(b[12..<16])) }
        return false
    }

    static func parseIPv4(_ host: String) -> [UInt8]? {
        var addr = in_addr()
        guard inet_pton(AF_INET, host, &addr) == 1 else { return nil }
        let n = UInt32(bigEndian: addr.s_addr)
        return [
            UInt8((n >> 24) & 0xff),
            UInt8((n >> 16) & 0xff),
            UInt8((n >> 8) & 0xff),
            UInt8(n & 0xff)
        ]
    }

    static func isPublicIPv4(_ b: [UInt8]) -> Bool {
        guard b.count == 4 else { return false }
        let a = b[0]
        let c = b[1]
        let d = b[2]
        if a == 0 || a == 10 || a == 127 { return false }
        if a == 100 && c >= 64 && c <= 127 { return false }
        if a == 169 && c == 254 { return false }
        if a == 172 && c >= 16 && c <= 31 { return false }
        if a == 192 && c == 0 && (d == 0 || d == 2) { return false }
        if a == 192 && c == 168 { return false }
        if a == 198 && (c == 18 || c == 19) { return false }
        if a >= 224 { return false }
        return true
    }

    static func parseIPv6(_ host: String) -> [UInt8]? {
        var addr = in6_addr()
        guard inet_pton(AF_INET6, host, &addr) == 1 else { return nil }
        return withUnsafeBytes(of: &addr) { Array($0) }
    }

    static func isPublicIPv6(_ b: [UInt8]) -> Bool {
        guard b.count == 16 else { return false }
        let allZero = b.allSatisfy { $0 == 0 }
        if allZero { return false }
        let isLoopback = b[0..<15].allSatisfy { $0 == 0 } && b[15] == 1
        if isLoopback { return false }
        let isIPv4Mapped = b[0..<10].allSatisfy { $0 == 0 } && b[10] == 0xff && b[11] == 0xff
        if isIPv4Mapped {
            return isPublicIPv4(Array(b[12..<16]))
        }
        let isIPv4Compatible = b[0..<12].allSatisfy { $0 == 0 }
        if isIPv4Compatible {
            return false
        }
        let isNat64WellKnown = b[0] == 0x00 && b[1] == 0x64 && b[2] == 0xff && b[3] == 0x9b
            && b[4..<12].allSatisfy { $0 == 0 }
        if isNat64WellKnown {
            return isPublicIPv4(Array(b[12..<16]))
        }
        if (b[0] & 0xfe) == 0xfc { return false }
        if b[0] == 0xfe && (b[1] & 0xc0) == 0x80 { return false }
        if b[0] == 0xfe && (b[1] & 0xc0) == 0xc0 { return false }
        if b[0] == 0x20 && b[1] == 0x02 { return false }
        if b[0] == 0x20 && b[1] == 0x01 && b[2] == 0x00 && b[3] == 0x00 { return false }
        if b[0] == 0x00 && b[1] == 0x64 && b[2] == 0xff && b[3] == 0x9b && b[4] == 0x00 && b[5] == 0x01 { return false }
        if b[0] == 0xff { return false }
        return true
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

/// Ephemeral, non-redirecting, size-bounded off-main URLSession transport.
final class DefaultToolHttpTransport: ToolHttpTransport, @unchecked Sendable {
    private final class NoRedirectDelegate: NSObject, URLSessionTaskDelegate {
        func urlSession(
            _ session: URLSession,
            task: URLSessionTask,
            willPerformHTTPRedirection response: HTTPURLResponse,
            newRequest request: URLRequest,
            completionHandler: @escaping (URLRequest?) -> Void
        ) {
            completionHandler(nil)
        }
    }

    private let session: URLSession
    private let enforceDnsSSRF: Bool

    init(timeoutSeconds: TimeInterval = 20, enforceDnsSSRF: Bool = true) {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = timeoutSeconds
        config.timeoutIntervalForResource = max(timeoutSeconds, 35)
        config.httpMaximumConnectionsPerHost = 12
        self.session = URLSession(configuration: config, delegate: NoRedirectDelegate(), delegateQueue: nil)
        self.enforceDnsSSRF = enforceDnsSSRF
    }

    deinit {
        session.invalidateAndCancel()
    }

    func send(_ request: URLRequest, maxBytes: Int) async throws -> ToolHttpResponse {
        var fakeIpBypass = false
        if enforceDnsSSRF, let host = request.url?.host {
            let dnsCheck: ToolDnsValidationResult = await Task.detached(priority: .utility) {
                ToolUrlGuard.validateResolvedHostIPsResult(host)
            }.value
            if let blocked = dnsCheck.blockedReason {
                throw ToolUrlGuardError.blockedSSRF(blocked)
            }
            fakeIpBypass = dnsCheck.fakeIpBypass
        }
        let (stream, response) = try await session.bytes(for: request)
        var completed = false
        defer {
            if !completed {
                stream.task.cancel()
            }
        }
        guard let http = response as? HTTPURLResponse else {
            throw CompanionError.message("工具代理未收到有效 HTTP 响应。")
        }
        if response.expectedContentLength > Int64(maxBytes) {
            throw CompanionError.message("工具响应体积超过限制。")
        }
        var data = Data()
        data.reserveCapacity(min(maxBytes, 32_768))
        for try await byte in stream {
            if data.count % 4096 == 0 {
                try Task.checkCancellation()
            }
            guard data.count < maxBytes else {
                throw CompanionError.message("工具响应体积超过限制。")
            }
            data.append(byte)
        }
        completed = true
        var headers: [String: String] = [:]
        for (key, value) in http.allHeaderFields {
            headers[String(describing: key).lowercased()] = String(describing: value)
        }
        if fakeIpBypass {
            headers["x-qiban-fakeip-bypass"] = "1"
        }
        return ToolHttpResponse(statusCode: http.statusCode, headers: headers, data: data)
    }
}

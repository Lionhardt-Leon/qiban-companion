import Darwin
import Foundation

struct LanInterfaceCandidate: Equatable, Sendable {
    let interfaceName: String
    let ipv4: String
    let isUp: Bool
    let isLoopback: Bool
}

/// Filters out loopback (`127/8`), link-local (`169.254/16`), cellular (`pdp_ip*`),
/// VPN tunnels (`utun*`/`tun*`/`wg*`), and Shadowrocket/Clash Fake-IP (`198.18.0.0/15`),
/// returning real Wi-Fi RFC 1918 LAN IPv4 addresses in deterministic priority order.
enum LanTransferNetworkGuard {
    private static let blockedInterfacePrefixes: [String] = [
        "lo", "pdp_ip", "utun", "tun", "tap", "ppp", "ipsec", "wg",
        "tailscale", "awdl", "llw", "anpi", "rmnet", "ccmni", "v4-rmnet", "dummy"
    ]

    static func detectLanIPv4Addresses() -> [String] {
        var first: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&first) == 0 else { return [] }
        defer { freeifaddrs(first) }
        var candidates: [LanInterfaceCandidate] = []
        var cursor = first
        while let current = cursor {
            defer { cursor = current.pointee.ifa_next }
            guard let addr = current.pointee.ifa_addr, addr.pointee.sa_family == UInt8(AF_INET) else {
                continue
            }
            let flags = current.pointee.ifa_flags
            let isUp = (flags & UInt32(IFF_UP)) != 0
            let isLoopback = (flags & UInt32(IFF_LOOPBACK)) != 0
            let name = String(cString: current.pointee.ifa_name)
            var hostBuf = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            let rc = getnameinfo(
                addr,
                socklen_t(addr.pointee.sa_len),
                &hostBuf,
                socklen_t(hostBuf.count),
                nil,
                0,
                NI_NUMERICHOST
            )
            guard rc == 0 else { continue }
            candidates.append(LanInterfaceCandidate(
                interfaceName: name,
                ipv4: String(cString: hostBuf),
                isUp: isUp,
                isLoopback: isLoopback
            ))
        }
        return selectLanIPv4Addresses(from: candidates)
    }

    static func selectLanIPv4Addresses(from candidates: [LanInterfaceCandidate]) -> [String] {
        struct Scored {
            let ip: String
            let ifaceRank: Int
            let subnetRank: Int
        }
        var seen = Set<String>()
        var scored: [Scored] = []
        for item in candidates {
            guard item.isUp, !item.isLoopback else { continue }
            let iface = item.interfaceName.lowercased()
            if blockedInterfacePrefixes.contains(where: { iface.hasPrefix($0) }) { continue }
            guard let octets = parseIPv4Octets(item.ipv4), let subnetRank = rfc1918Priority(octets) else {
                continue
            }
            guard seen.insert(item.ipv4).inserted else { continue }
            scored.append(Scored(ip: item.ipv4, ifaceRank: interfacePriority(iface), subnetRank: subnetRank))
        }
        scored.sort { lhs, rhs in
            if lhs.ifaceRank != rhs.ifaceRank { return lhs.ifaceRank < rhs.ifaceRank }
            if lhs.subnetRank != rhs.subnetRank { return lhs.subnetRank < rhs.subnetRank }
            return lhs.ip < rhs.ip
        }
        return scored.map(\.ip)
    }

    private static func interfacePriority(_ lowerName: String) -> Int {
        if lowerName == "en0" || lowerName == "wlan0" { return 0 }
        if lowerName.hasPrefix("wlan") || lowerName.hasPrefix("en") { return 1 }
        if lowerName.hasPrefix("ap") || lowerName.hasPrefix("bridge") { return 2 }
        return 3
    }

    private static func rfc1918Priority(_ octets: [UInt8]) -> Int? {
        let a = octets[0]
        let b = octets[1]
        if a == 127 || a == 0 { return nil }
        if a == 169 && b == 254 { return nil }
        if a == 198 && (b == 18 || b == 19) { return nil }
        if a == 192 && b == 168 { return 0 }
        if a == 10 { return 1 }
        if a == 172 && (16...31).contains(b) { return 2 }
        return nil
    }

    private static func parseIPv4Octets(_ ip: String) -> [UInt8]? {
        let parts = ip.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 4 else { return nil }
        var out: [UInt8] = []
        out.reserveCapacity(4)
        for p in parts {
            guard let v = UInt8(p) else { return nil }
            out.append(v)
        }
        return out
    }
}

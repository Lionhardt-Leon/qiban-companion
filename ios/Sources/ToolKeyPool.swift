import Foundation
import CryptoKit

enum ToolLane: String, Sendable {
    case laneA = "lane_a"
    case laneB = "lane_b"
}

enum ToolEndpointKind: String, Sendable {
    case search
    case fetch
}

struct ToolKeySlot: Sendable, CustomStringConvertible {
    let slotId: String
    let keyFingerprint: String
    let apiKey: String

    init(slotId: String, apiKey: String) {
        self.slotId = slotId
        self.apiKey = apiKey
        self.keyFingerprint = ToolKeyPool.fingerprint(apiKey)
    }

    var description: String {
        "ToolKeySlot(\(slotId), fp=\(keyFingerprint))"
    }
}

struct ToolKeyLease: Sendable, CustomStringConvertible {
    let slotId: String
    let lane: ToolLane
    let keyFingerprint: String
    let apiKey: String
    let softThrottled: Bool

    var description: String {
        "ToolKeyLease(\(lane.rawValue), slot=\(slotId), fp=\(keyFingerprint), soft=\(softThrottled))"
    }
}

/// Thread-safe Dual-Lane API key pool for DeepSeek official tool endpoints.
/// - Lane A (`lane_a`): Sticky session affinity preserving 90%-98% KV-Cache,
///   with circuit breaking on 402/429 or 2 consecutive 5xx (60s cooldown recovery).
/// - Lane B (`lane_b`): Stateless concurrent fan-out with per-slot 25 QPS sliding
///   window soft ceiling for `/v1/tools/fetch` and automatic spillover to backup keys.
final class ToolKeyPool: @unchecked Sendable {
    static let deepSeekDefaultBase = "https://api.deepseek.com/v1"
    static let deepSeekSearchURL = URL(string: "https://api.deepseek.com/v1/tools/search")!
    static let deepSeekFetchURL = URL(string: "https://api.deepseek.com/v1/tools/fetch")!
    static let managedPoolURL = URL(string: "https://qiban.app/v1/tools/search")!

    private struct SlotHealth {
        var consecutive5xx: Int = 0
        var cooldownUntilMs: Int64 = 0
        var fetchWindowMs: [Int64] = []
    }

    private let lock = NSLock()
    private let fetchSoftQpsLimit: Int
    private let cooldownMs: Int64
    private let clockMs: @Sendable () -> Int64
    private var slots: [ToolKeySlot]
    private var healthBySlot: [String: SlotHealth] = [:]
    private var stickyBySession: [String: String] = [:]
    private var rrCursor: Int = 0

    init(
        slots: [ToolKeySlot] = [],
        fetchSoftQpsLimit: Int = 25,
        cooldownMs: Int64 = 60_000,
        nowMs: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000.0) }
    ) {
        self.slots = Self.deduplicate(slots)
        self.fetchSoftQpsLimit = max(1, fetchSoftQpsLimit)
        self.cooldownMs = max(1_000, cooldownMs)
        self.clockMs = nowMs
    }

    private func withLock<T>(_ body: () -> T) -> T {
        lock.lock()
        defer { lock.unlock() }
        return body()
    }

    var slotCount: Int {
        withLock { slots.count }
    }

    func reload(slots incoming: [ToolKeySlot]) {
        let deduped = Self.deduplicate(incoming)
        withLock {
            var healthByFp: [String: SlotHealth] = [:]
            for old in self.slots {
                if let h = healthBySlot[old.slotId] {
                    healthByFp[old.keyFingerprint] = h
                }
            }
            var nextHealth: [String: SlotHealth] = [:]
            for slot in deduped {
                if let preserved = healthByFp[slot.keyFingerprint] {
                    nextHealth[slot.slotId] = preserved
                }
            }
            self.slots = deduped
            self.healthBySlot = nextHealth
            let validIds = Set(deduped.map(\.slotId))
            self.stickyBySession = self.stickyBySession.filter { validIds.contains($0.value) }
        }
    }

    func acquire(
        lane: ToolLane,
        endpoint: ToolEndpointKind,
        sessionId: String? = nil,
        excludingSlotIds: Set<String> = []
    ) -> ToolKeyLease? {
        switch lane {
        case .laneA:
            let key = (sessionId ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return acquireSticky(
                sessionId: key.isEmpty ? "default" : key,
                endpoint: endpoint,
                excludingSlotIds: excludingSlotIds
            )
        case .laneB:
            return acquireFanOut(endpoint: endpoint, excludingSlotIds: excludingSlotIds)
        }
    }

    func acquireSticky(
        sessionId: String,
        endpoint: ToolEndpointKind = .search,
        excludingSlotIds: Set<String> = []
    ) -> ToolKeyLease? {
        let now = clockMs()
        return withLock {
            guard !slots.isEmpty else { return nil }
            let cleanSession = sessionId.trimmingCharacters(in: .whitespacesAndNewlines)
            let sessionKey = cleanSession.isEmpty ? "default" : cleanSession
            if let pinnedId = stickyBySession[sessionKey],
               !excludingSlotIds.contains(pinnedId),
               let pinned = slots.first(where: { $0.slotId == pinnedId }),
               isHealthyLocked(pinned.slotId, nowMs: now) {
                if endpoint == .fetch {
                    recordFetchHitLocked(pinned.slotId, nowMs: now)
                }
                return makeLease(pinned, lane: .laneA, softThrottled: false)
            }
            let candidates = slots.filter { !excludingSlotIds.contains($0.slotId) }
            let pool = candidates.isEmpty ? slots : candidates
            let chosen = pool.first(where: { isHealthyLocked($0.slotId, nowMs: now) })
                ?? earliestRecoverySlotLocked(from: pool)
            guard let chosen else { return nil }
            stickyBySession[sessionKey] = chosen.slotId
            if stickyBySession.count > 256, let oldestKey = stickyBySession.keys.sorted().first {
                stickyBySession.removeValue(forKey: oldestKey)
            }
            if endpoint == .fetch {
                recordFetchHitLocked(chosen.slotId, nowMs: now)
            }
            return makeLease(chosen, lane: .laneA, softThrottled: false)
        }
    }

    func acquireFanOut(
        endpoint: ToolEndpointKind,
        excludingSlotIds: Set<String> = []
    ) -> ToolKeyLease? {
        let now = clockMs()
        return withLock {
            guard !slots.isEmpty else { return nil }
            let basePool = slots.filter { !excludingSlotIds.contains($0.slotId) }
            let pool = basePool.isEmpty ? slots : basePool
            let healthy = pool.filter { isHealthyLocked($0.slotId, nowMs: now) }
            let activePool: [ToolKeySlot]
            if healthy.isEmpty {
                activePool = earliestRecoverySlotLocked(from: pool).map { [$0] } ?? []
            } else {
                activePool = healthy
            }
            guard !activePool.isEmpty else { return nil }

            if endpoint == .fetch {
                let startIdx = rrCursor % activePool.count
                var underCap: [(slot: ToolKeySlot, load: Int, order: Int)] = []
                var allLoads: [(slot: ToolKeySlot, load: Int, order: Int)] = []
                for offset in 0..<activePool.count {
                    let idx = (startIdx + offset) % activePool.count
                    let slot = activePool[idx]
                    let load = fetchWindowCountLocked(slot.slotId, nowMs: now)
                    allLoads.append((slot, load, offset))
                    if load < fetchSoftQpsLimit {
                        underCap.append((slot, load, offset))
                    }
                }
                rrCursor = (rrCursor + 1) & 0x3fffffff
                let softThrottled = underCap.isEmpty
                let ranked = (softThrottled ? allLoads : underCap).sorted { a, b in
                    if a.load != b.load { return a.load < b.load }
                    return a.order < b.order
                }
                guard let picked = ranked.first?.slot else { return nil }
                recordFetchHitLocked(picked.slotId, nowMs: now)
                return makeLease(picked, lane: .laneB, softThrottled: softThrottled)
            }

            let chosen = activePool[rrCursor % activePool.count]
            rrCursor = (rrCursor + 1) & 0x3fffffff
            return makeLease(chosen, lane: .laneB, softThrottled: false)
        }
    }

    static let minRetryAfterMs: Int64 = 5_000
    static let maxRetryAfterMs: Int64 = 300_000

    func recordOutcome(slotId: String, httpStatus: Int, retryAfterHeader: String? = nil) {
        let now = clockMs()
        let parsedRetryMs = httpStatus == 429 ? Self.parseRetryAfterMs(retryAfterHeader, nowMs: now) : nil
        withLock {
            var h = healthBySlot[slotId] ?? SlotHealth()
            if (200..<300).contains(httpStatus) {
                h.consecutive5xx = 0
                if h.cooldownUntilMs <= now {
                    h.cooldownUntilMs = 0
                }
            } else if httpStatus == 402 || httpStatus == 429 {
                let waitMs = parsedRetryMs ?? cooldownMs
                h.cooldownUntilMs = now + waitMs
                h.consecutive5xx = 0
            } else if (500..<600).contains(httpStatus) {
                h.consecutive5xx += 1
                if h.consecutive5xx >= 2 {
                    h.cooldownUntilMs = now + cooldownMs
                    h.consecutive5xx = 0
                }
            }
            healthBySlot[slotId] = h
        }
    }

    static func parseRetryAfterMs(_ rawHeader: String?, nowMs: Int64) -> Int64? {
        guard let rawHeader else { return nil }
        let trimmed = rawHeader.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if let seconds = Double(trimmed), seconds.isFinite {
            let ms = Int64((seconds * 1000.0).rounded())
            return max(minRetryAfterMs, min(maxRetryAfterMs, ms))
        }
        let fmt = DateFormatter()
        fmt.locale = Locale(identifier: "en_US_POSIX")
        fmt.timeZone = TimeZone(secondsFromGMT: 0)
        for pattern in [
            "EEE, dd MMM yyyy HH:mm:ss zzz",
            "EEEE, dd-MMM-yy HH:mm:ss zzz",
            "EEE MMM d HH:mm:ss yyyy"
        ] {
            fmt.dateFormat = pattern
            if let date = fmt.date(from: trimmed) {
                let delta = Int64((date.timeIntervalSince1970 * 1000.0).rounded()) - nowMs
                return max(minRetryAfterMs, min(maxRetryAfterMs, delta))
            }
        }
        return nil
    }

    func redactSecrets(_ raw: String) -> String {
        var text = raw
        let keys = withLock { slots.map(\.apiKey) }
        for secret in keys where secret.count >= 6 {
            text = text.replacingOccurrences(of: secret, with: "***")
        }
        let pattern = #"(?i)(Bearer\s+|sk-|rk-|qiban-vault:)[A-Za-z0-9._-]+"#
        if let regex = try? NSRegularExpression(pattern: pattern) {
            let range = NSRange(text.startIndex..<text.endIndex, in: text)
            text = regex.stringByReplacingMatches(in: text, range: range, withTemplate: "$1***")
        }
        return text
    }

    static func fingerprint(_ apiKey: String) -> String {
        let digest = SHA256.hash(data: Data(apiKey.utf8))
        return digest.prefix(4).map { String(format: "%02x", $0) }.joined()
    }

    static func isDeepSeekHost(_ rawURL: String) -> Bool {
        guard let components = URLComponents(string: rawURL.trimmingCharacters(in: .whitespacesAndNewlines)),
              let host = components.host?.lowercased() else {
            return false
        }
        return host == "api.deepseek.com" || host.hasSuffix(".deepseek.com")
    }

    private static func deduplicate(_ list: [ToolKeySlot]) -> [ToolKeySlot] {
        var seen = Set<String>()
        var out: [ToolKeySlot] = []
        for slot in list where !slot.apiKey.isEmpty {
            if seen.insert(slot.keyFingerprint).inserted {
                out.append(slot)
            }
        }
        return out
    }

    private func isHealthyLocked(_ slotId: String, nowMs: Int64) -> Bool {
        guard let h = healthBySlot[slotId] else { return true }
        return h.cooldownUntilMs <= nowMs
    }

    private func earliestRecoverySlotLocked(from pool: [ToolKeySlot]) -> ToolKeySlot? {
        pool.min { a, b in
            let ta = healthBySlot[a.slotId]?.cooldownUntilMs ?? 0
            let tb = healthBySlot[b.slotId]?.cooldownUntilMs ?? 0
            return ta < tb
        }
    }

    private func fetchWindowCountLocked(_ slotId: String, nowMs: Int64) -> Int {
        guard var h = healthBySlot[slotId] else { return 0 }
        let cutoff = nowMs - 1_000
        h.fetchWindowMs.removeAll { $0 <= cutoff }
        healthBySlot[slotId] = h
        return h.fetchWindowMs.count
    }

    private func recordFetchHitLocked(_ slotId: String, nowMs: Int64) {
        var h = healthBySlot[slotId] ?? SlotHealth()
        let cutoff = nowMs - 1_000
        h.fetchWindowMs.removeAll { $0 <= cutoff }
        h.fetchWindowMs.append(nowMs)
        healthBySlot[slotId] = h
    }

    private func makeLease(_ slot: ToolKeySlot, lane: ToolLane, softThrottled: Bool) -> ToolKeyLease {
        ToolKeyLease(
            slotId: slot.slotId,
            lane: lane,
            keyFingerprint: slot.keyFingerprint,
            apiKey: slot.apiKey,
            softThrottled: softThrottled
        )
    }
}

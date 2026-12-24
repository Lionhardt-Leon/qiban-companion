import Foundation

enum SpeechUnloadReason: String, Sendable {
    case memoryWarning
    case manualRelease
    case idleTimeout
    case backgroundReclaim
    case explicit
}

struct HqVoiceEngineConfig: Equatable, Sendable {
    let rootPath: String
    let computeMode: VoiceComputeMode
    let residentCache: Bool
    let skipChineseBert: Bool

    init(
        root: URL,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool
    ) {
        self.rootPath = root.standardizedFileURL.path
        self.computeMode = computeMode
        self.residentCache = residentCache
        self.skipChineseBert = skipChineseBert
    }
}

struct FastVoiceEngineConfig: Equatable, Sendable {
    let rootPath: String
    let sharedResourcesPath: String?
    let computeMode: VoiceComputeMode

    init(
        root: URL,
        sharedResourcesRoot: URL?,
        computeMode: VoiceComputeMode
    ) {
        self.rootPath = root.standardizedFileURL.path
        self.sharedResourcesPath = sharedResourcesRoot?.standardizedFileURL.path
        self.computeMode = computeMode
    }
}

enum SpeechPoolPolicy {
    static let sixGiBBytes: UInt64 = 6 * 1024 * 1024 * 1024
    static let defaultIdleTimeoutSeconds: TimeInterval = 180
    static let defaultBackgroundDelaySeconds: TimeInterval = 12

    static func maxHqResident(physicalMemory: UInt64 = ProcessInfo.processInfo.physicalMemory) -> Int {
        physicalMemory <= sixGiBBytes ? 1 : 2
    }

    static func maxFastResident(physicalMemory: UInt64 = ProcessInfo.processInfo.physicalMemory) -> Int {
        physicalMemory <= sixGiBBytes ? 1 : 2
    }

    static func stripVoicePrefixes(_ raw: String) -> String {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while s.hasPrefix("hq:") || s.hasPrefix("qwen3:") || s.hasPrefix("fast:") {
            if s.hasPrefix("hq:") {
                s = String(s.dropFirst(3))
            } else if s.hasPrefix("qwen3:") {
                s = String(s.dropFirst(6))
            } else if s.hasPrefix("fast:") {
                s = String(s.dropFirst(5))
            }
        }
        return s
    }

    static func hqPoolKey(voiceID: String) -> String {
        "hq:\(stripVoicePrefixes(voiceID))"
    }

    static func fastPoolKey(voiceID: String) -> String {
        "fast:\(stripVoicePrefixes(voiceID))"
    }
}

/// Thread-safe LRU engine pool keyed strictly by canonical engine+voice ID.
/// Config changes for the same voice evict the old instance in place before a new one is built.
final class SpeechVoiceEnginePool<Engine: AnyObject, Config: Equatable>: @unchecked Sendable {
    private struct Entry {
        let engine: Engine
        let config: Config
    }

    let maxResident: Int
    private let lock = NSLock()
    private var entries: [String: Entry] = [:]
    private var order: [String] = []

    init(maxResident: Int) {
        self.maxResident = max(1, maxResident)
    }

    func lookupOrEvictMismatch(key: String, config: Config) -> (hit: Engine?, replaced: Engine?) {
        lock.lock()
        defer { lock.unlock() }
        guard let existing = entries[key] else {
            return (nil, nil)
        }
        if existing.config == config {
            order.removeAll { $0 == key }
            order.append(key)
            return (existing.engine, nil)
        }
        entries.removeValue(forKey: key)
        order.removeAll { $0 == key }
        return (nil, existing.engine)
    }

    func store(key: String, engine: Engine, config: Config) -> (replaced: Engine?, evicted: [Engine]) {
        lock.lock()
        defer { lock.unlock() }
        let replaced = entries.removeValue(forKey: key)?.engine
        entries[key] = Entry(engine: engine, config: config)
        order.removeAll { $0 == key }
        order.append(key)
        var evicted: [Engine] = []
        while order.count > maxResident {
            let victim = order.removeFirst()
            if let old = entries.removeValue(forKey: victim)?.engine {
                evicted.append(old)
            }
        }
        return (replaced, evicted)
    }

    func removeAll() -> [Engine] {
        lock.lock()
        defer { lock.unlock() }
        let removed = Array(entries.values.map(\.engine))
        entries.removeAll()
        order.removeAll()
        return removed
    }

    func values() -> [Engine] {
        lock.lock()
        defer { lock.unlock() }
        return Array(entries.values.map(\.engine))
    }

    func snapshot() -> (resident: Int, limit: Int, keys: [String]) {
        lock.lock()
        defer { lock.unlock() }
        return (entries.count, maxResident, Array(order))
    }
}

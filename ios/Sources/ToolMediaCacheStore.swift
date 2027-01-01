import Foundation

/// Anti-410 local thumbnail cache under `Caches/QibanToolMediaCache` with:
/// - `isExcludedFromBackup = true` (strictly excluded from `.qbackup` v2 & iCloud backup)
/// - Single-Flight (`inFlightById`) deduplication for concurrent downloads of the same ID
/// - Up to 2 SSRF-guarded manual redirect hops via `ToolMediaCacheCodec`
/// - Magic-byte verification (JPEG / PNG / WebP / GIF), 5 MiB cap & 50 MiB LRU eviction
final class ToolMediaCacheStore: @unchecked Sendable {
    static let defaultMaxItemBytes = 5 * 1024 * 1024
    static let defaultMaxTotalBytes = 50 * 1024 * 1024
    static let cacheDirectoryName = "QibanToolMediaCache"

    typealias IndexEntry = ToolMediaCacheCodec.IndexEntry
    typealias CacheStoreResult = ToolMediaCacheCodec.CacheStoreResult
    typealias MediaCacheError = ToolMediaCacheCodec.MediaCacheError

    let directory: URL
    private let maxItemBytes: Int
    private let maxTotalBytes: Int
    private let clockMs: @Sendable () -> Int64
    private let lock = NSLock()
    private var entries: [String: IndexEntry] = [:]
    private var inFlightById: [String: Task<CacheStoreResult, Error>] = [:]
    private var indexLoaded = false
    private var lastAccessPersistMs: Int64 = 0

    init(
        directory: URL? = nil,
        maxItemBytes: Int = ToolMediaCacheStore.defaultMaxItemBytes,
        maxTotalBytes: Int = ToolMediaCacheStore.defaultMaxTotalBytes,
        nowMs: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000.0) }
    ) {
        if let directory {
            self.directory = directory
        } else {
            let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            self.directory = caches.appendingPathComponent(Self.cacheDirectoryName, isDirectory: true)
        }
        self.maxItemBytes = max(1024, maxItemBytes)
        self.maxTotalBytes = max(maxItemBytes, maxTotalBytes)
        self.clockMs = nowMs
    }

    private func withLock<T>(_ body: () throws -> T) rethrows -> T {
        lock.lock()
        defer { lock.unlock() }
        return try body()
    }

    static func isValidImageId(_ id: String) -> Bool {
        ToolMediaCacheCodec.isValidImageId(id)
    }

    static func deriveId(for urlString: String) -> String {
        ToolMediaCacheCodec.deriveId(for: urlString)
    }

    static func detectImageFormat(_ data: Data) -> (mime: String, ext: String)? {
        ToolMediaCacheCodec.detectImageFormat(data)
    }

    func cacheRemoteImage(
        id requestedId: String?,
        urlString: String,
        fallbackUrlString: String? = nil,
        transport: ToolHttpTransport
    ) async throws -> CacheStoreResult {
        let url: URL
        switch ToolUrlGuard.validatePublicHttpURL(urlString) {
        case .success(let valid):
            url = valid
        case .failure(let err):
            throw err
        }
        var fallbackURL: URL?
        if let rawFallback = fallbackUrlString?.trimmingCharacters(in: .whitespacesAndNewlines),
           !rawFallback.isEmpty,
           rawFallback != url.absoluteString,
           case .success(let validFallback) = ToolUrlGuard.validatePublicHttpURL(rawFallback) {
            fallbackURL = validFallback
        }
        let targetId: String
        if let raw = requestedId?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty {
            guard Self.isValidImageId(raw) else { throw MediaCacheError.invalidId }
            targetId = raw
        } else {
            targetId = Self.deriveId(for: url.absoluteString)
        }

        let (cachedHit, sharedTask): (CacheStoreResult?, Task<CacheStoreResult, Error>?) = withLock {
            if let existing = existingResultIfCachedLocked(id: targetId) {
                return (existing, nil)
            }
            if let active = inFlightById[targetId] {
                return (nil, active)
            }
            let created = Task.detached(priority: .utility) { [self] () throws -> CacheStoreResult in
                defer {
                    self.clearInFlight(id: targetId)
                }
                return try await self.downloadAndStoreWithFallback(
                    targetId: targetId,
                    initialURL: url,
                    fallbackURL: fallbackURL,
                    transport: transport
                )
            }
            inFlightById[targetId] = created
            return (nil, created)
        }
        if let cachedHit {
            return cachedHit
        }
        guard let sharedTask else {
            throw MediaCacheError.downloadFailed("single-flight task unavailable")
        }
        return try await sharedTask.value
    }

    private func clearInFlight(id: String) {
        withLock {
            inFlightById.removeValue(forKey: id)
        }
    }

    private func downloadAndStoreWithFallback(
        targetId: String,
        initialURL: URL,
        fallbackURL: URL?,
        transport: ToolHttpTransport
    ) async throws -> CacheStoreResult {
        do {
            return try await downloadAndStore(
                targetId: targetId,
                initialURL: initialURL,
                usedFallback: false,
                transport: transport
            )
        } catch let primaryErr {
            guard let fallbackURL else {
                throw primaryErr
            }
            return try await downloadAndStore(
                targetId: targetId,
                initialURL: fallbackURL,
                usedFallback: true,
                transport: transport
            )
        }
    }

    private func downloadAndStore(
        targetId: String,
        initialURL: URL,
        usedFallback: Bool,
        transport: ToolHttpTransport
    ) async throws -> CacheStoreResult {
        let (response, finalURL) = try await ToolMediaCacheCodec.downloadImageWithSafeRedirects(
            initialURL: initialURL,
            maxBytes: maxItemBytes,
            transport: transport
        )
        guard (200..<300).contains(response.statusCode) else {
            throw MediaCacheError.downloadFailed("HTTP \(response.statusCode)")
        }
        guard response.data.count <= maxItemBytes else {
            throw MediaCacheError.imageTooLarge
        }
        guard let format = Self.detectImageFormat(response.data) else {
            throw MediaCacheError.invalidImageFormat
        }
        return try storeVerified(
            id: targetId,
            data: response.data,
            mime: format.mime,
            ext: format.ext,
            sourceUrl: finalURL.absoluteString,
            usedFallback: usedFallback
        )
    }

    func storeVerified(
        id: String,
        data: Data,
        mime: String,
        ext: String,
        sourceUrl: String,
        usedFallback: Bool = false
    ) throws -> CacheStoreResult {
        guard Self.isValidImageId(id) else { throw MediaCacheError.invalidId }
        guard data.count <= maxItemBytes else { throw MediaCacheError.imageTooLarge }
        guard Self.detectImageFormat(data) != nil else { throw MediaCacheError.invalidImageFormat }

        return try withLock {
            try ensureDirectoryLocked()
            loadIndexLocked()
            let now = clockMs()
            if let previous = entries[id] {
                let prevURL = directory.appendingPathComponent(previous.fileName)
                try? FileManager.default.removeItem(at: prevURL)
            }
            let fileName = "\(id).\(ext)"
            let targetURL = directory.appendingPathComponent(fileName)
            try data.write(to: targetURL, options: [.atomic])
            markExcludedFromBackup(targetURL)
            entries[id] = IndexEntry(
                id: id,
                fileName: fileName,
                mime: mime,
                bytes: data.count,
                sourceUrl: sourceUrl,
                createdAtMs: now,
                lastAccessMs: now
            )
            let evicted = evictIfNeededLocked(preservingId: id)
            saveIndexLocked()
            let total = totalBytesLocked()
            return CacheStoreResult(
                id: id,
                mime: mime,
                bytes: data.count,
                evictedCount: evicted,
                totalBytes: total,
                usedFallback: usedFallback
            )
        }
    }

    func readCachedImage(id: String) -> (mime: String, data: Data)? {
        guard Self.isValidImageId(id) else { return nil }
        return withLock {
            loadIndexLocked()
            guard var entry = entries[id] else { return nil }
            let fileURL = directory.appendingPathComponent(entry.fileName)
            guard let data = try? Data(contentsOf: fileURL, options: [.mappedIfSafe]) else {
                entries.removeValue(forKey: id)
                saveIndexLocked()
                return nil
            }
            let now = clockMs()
            entry.lastAccessMs = now
            entries[id] = entry
            if now - lastAccessPersistMs >= 30_000 {
                lastAccessPersistMs = now
                saveIndexLocked()
            }
            return (entry.mime, data)
        }
    }

    func snapshotStats() -> (count: Int, totalBytes: Int, ids: [String]) {
        withLock {
            loadIndexLocked()
            return (entries.count, totalBytesLocked(), entries.keys.sorted())
        }
    }

    private func existingResultIfCachedLocked(id: String) -> CacheStoreResult? {
        loadIndexLocked()
        guard var entry = entries[id] else { return nil }
        let fileURL = directory.appendingPathComponent(entry.fileName)
        guard FileManager.default.fileExists(atPath: fileURL.path) else {
            entries.removeValue(forKey: id)
            saveIndexLocked()
            return nil
        }
        entry.lastAccessMs = clockMs()
        entries[id] = entry
        saveIndexLocked()
        return CacheStoreResult(
            id: entry.id,
            mime: entry.mime,
            bytes: entry.bytes,
            evictedCount: 0,
            totalBytes: totalBytesLocked()
        )
    }

    private func ensureDirectoryLocked() throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        markExcludedFromBackup(directory)
    }

    private func markExcludedFromBackup(_ url: URL) {
        var mutableURL = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? mutableURL.setResourceValues(values)
    }

    private var indexURL: URL {
        directory.appendingPathComponent("index.json")
    }

    private func loadIndexLocked() {
        guard !indexLoaded else { return }
        indexLoaded = true
        guard let data = try? Data(contentsOf: indexURL),
              let decoded = try? JSONDecoder().decode([IndexEntry].self, from: data) else {
            return
        }
        for entry in decoded {
            let fileURL = directory.appendingPathComponent(entry.fileName)
            if FileManager.default.fileExists(atPath: fileURL.path) {
                entries[entry.id] = entry
            }
        }
    }

    private func saveIndexLocked() {
        let sorted = entries.values.sorted { $0.id < $1.id }
        guard let data = try? JSONEncoder().encode(sorted) else { return }
        try? data.write(to: indexURL, options: [.atomic])
        markExcludedFromBackup(indexURL)
    }

    private func totalBytesLocked() -> Int {
        entries.values.reduce(0) { $0 + $1.bytes }
    }

    private func evictIfNeededLocked(preservingId: String) -> Int {
        var total = totalBytesLocked()
        guard total > maxTotalBytes else { return 0 }
        let ordered = entries.values
            .filter { $0.id != preservingId }
            .sorted { a, b in
                if a.lastAccessMs != b.lastAccessMs { return a.lastAccessMs < b.lastAccessMs }
                return a.createdAtMs < b.createdAtMs
            }
        var evicted = 0
        for candidate in ordered where total > maxTotalBytes {
            entries.removeValue(forKey: candidate.id)
            let fileURL = directory.appendingPathComponent(candidate.fileName)
            try? FileManager.default.removeItem(at: fileURL)
            total -= candidate.bytes
            evicted += 1
        }
        return evicted
    }
}

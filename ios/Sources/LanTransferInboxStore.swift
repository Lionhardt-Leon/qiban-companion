import Foundation

struct LanTransferInboxItem: Codable, Equatable, Sendable {
    let id: String
    let filename: String
    let storedName: String
    let ext: String
    let kind: String
    let kindLabel: String
    let sizeBytes: UInt64
    let receivedAtMs: Int64

    func toDictionary() -> [String: Any] {
        [
            "id": id,
            "filename": filename,
            "ext": ext,
            "kind": kind,
            "kindLabel": kindLabel,
            "sizeBytes": sizeBytes,
            "receivedAtMs": receivedAtMs
        ]
    }
}

struct LanTransferKbRecord: Codable, Equatable, Sendable {
    let id: String
    let folderId: String
    let folderName: String
    let filename: String
    let chapterCount: Int
    let totalChars: Int
    let receivedAtMs: Int64

    func toDictionary() -> [String: Any] {
        [
            "id": id,
            "folderId": folderId,
            "folderName": folderName,
            "filename": filename,
            "chapterCount": chapterCount,
            "totalChars": totalChars,
            "receivedAtMs": receivedAtMs
        ]
    }
}

/// Thread-safe, `.qbackup`-excluded inbox storage located in `Caches/QibanLanTransferInbox`.
/// Cleans up orphan `.part` files older than 24 hours on startup and tracks received inbox packs
/// plus recent KB transfer records with strictly synchronous lock scopes.
final class LanTransferInboxStore: @unchecked Sendable {
    static let directoryName = "QibanLanTransferInbox"
    private static let metadataFileName = "inbox.json"
    private static let partDirName = ".parts"
    private static let maxInboxItems = 40
    private static let maxKbRecords = 30

    let rootDirectory: URL
    private let lock = NSLock()
    private var kbRecords: [LanTransferKbRecord] = []

    init(rootDirectory: URL? = nil, now: Date = Date()) {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        self.rootDirectory = (rootDirectory ?? caches.appendingPathComponent(Self.directoryName, isDirectory: true))
            .standardizedFileURL
        cleanupOrphanPartFiles(olderThanSeconds: LanTransferPolicy.orphanPartMaxAgeSeconds, now: now)
    }

    var partDirectory: URL {
        rootDirectory.appendingPathComponent(Self.partDirName, isDirectory: true)
    }

    private var metadataURL: URL {
        rootDirectory.appendingPathComponent(Self.metadataFileName)
    }

    func createPartFile() throws -> URL {
        try withLock {
            try ensureDirectoriesLocked()
            let name = "upload-\(UUID().uuidString.lowercased()).part"
            let url = partDirectory.appendingPathComponent(name)
            guard FileManager.default.createFile(
                atPath: url.path,
                contents: nil,
                attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]
            ) else {
                throw LanTransferError(
                    httpStatus: "500 Internal Server Error",
                    code: .importFailed,
                    message: "无法创建临时接收文件。"
                )
            }
            return url
        }
    }

    func commitInboxItem(
        fromPart partURL: URL,
        filename: String,
        ext: String,
        sizeBytes: UInt64,
        nowMs: Int64 = Int64(Date().timeIntervalSince1970 * 1000.0)
    ) throws -> LanTransferInboxItem {
        try withLock {
            try ensureDirectoriesLocked()
            let id = "lan_" + String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(12))
            let storedName = "\(id).\(ext.lowercased())"
            let dest = rootDirectory.appendingPathComponent(storedName)
            let fm = FileManager.default
            if fm.fileExists(atPath: dest.path) {
                try? fm.removeItem(at: dest)
            }
            try fm.moveItem(at: partURL, to: dest)
            let meta = LanTransferPolicy.kindMeta(for: ext)
            let item = LanTransferInboxItem(
                id: id,
                filename: filename,
                storedName: storedName,
                ext: ext.lowercased(),
                kind: meta.kind,
                kindLabel: meta.label,
                sizeBytes: sizeBytes,
                receivedAtMs: nowMs
            )
            var existing = loadItemsLocked()
            existing.insert(item, at: 0)
            if existing.count > Self.maxInboxItems {
                let overflow = existing.suffix(from: Self.maxInboxItems)
                for old in overflow {
                    try? fm.removeItem(at: rootDirectory.appendingPathComponent(old.storedName))
                }
                existing = Array(existing.prefix(Self.maxInboxItems))
            }
            try saveItemsLocked(existing)
            return item
        }
    }

    func listInboxItems() -> [LanTransferInboxItem] {
        withLock {
            let items = loadItemsLocked()
            try? saveItemsLocked(items)
            return items
        }
    }

    func item(id: String) -> (item: LanTransferInboxItem, fileURL: URL)? {
        withLock {
            let cleanId = id.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !cleanId.isEmpty else { return nil }
            let items = loadItemsLocked()
            guard let found = items.first(where: { $0.id == cleanId }) else { return nil }
            let url = rootDirectory.appendingPathComponent(found.storedName)
            guard FileManager.default.fileExists(atPath: url.path) else { return nil }
            return (found, url)
        }
    }

    @discardableResult
    func deleteItem(id: String) -> Bool {
        withLock {
            let cleanId = id.trimmingCharacters(in: .whitespacesAndNewlines)
            var items = loadItemsLocked()
            guard let idx = items.firstIndex(where: { $0.id == cleanId }) else { return false }
            let removed = items.remove(at: idx)
            try? FileManager.default.removeItem(at: rootDirectory.appendingPathComponent(removed.storedName))
            try? saveItemsLocked(items)
            return true
        }
    }

    @discardableResult
    func clearAllItems() -> Int {
        withLock {
            let items = loadItemsLocked()
            let fm = FileManager.default
            for item in items {
                try? fm.removeItem(at: rootDirectory.appendingPathComponent(item.storedName))
            }
            try? saveItemsLocked([])
            return items.count
        }
    }

    func recordKbImport(
        folderId: String,
        folderName: String,
        filename: String,
        chapterCount: Int,
        totalChars: Int,
        nowMs: Int64 = Int64(Date().timeIntervalSince1970 * 1000.0)
    ) -> LanTransferKbRecord {
        withLock {
            let record = LanTransferKbRecord(
                id: "kbrec_" + String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(10)),
                folderId: folderId,
                folderName: folderName,
                filename: filename,
                chapterCount: chapterCount,
                totalChars: totalChars,
                receivedAtMs: nowMs
            )
            kbRecords.insert(record, at: 0)
            if kbRecords.count > Self.maxKbRecords {
                kbRecords = Array(kbRecords.prefix(Self.maxKbRecords))
            }
            return record
        }
    }

    func listKbRecords() -> [LanTransferKbRecord] {
        withLock { kbRecords }
    }

    @discardableResult
    func cleanupOrphanPartFiles(olderThanSeconds: TimeInterval, now: Date = Date()) -> Int {
        withLock {
            let fm = FileManager.default
            guard let entries = try? fm.contentsOfDirectory(
                at: partDirectory,
                includingPropertiesForKeys: [.contentModificationDateKey]
            ) else {
                return 0
            }
            var removed = 0
            for url in entries where url.pathExtension.lowercased() == "part" {
                let attrs = try? url.resourceValues(forKeys: [.contentModificationDateKey])
                let mod = attrs?.contentModificationDate ?? Date.distantPast
                if now.timeIntervalSince(mod) >= olderThanSeconds {
                    try? fm.removeItem(at: url)
                    removed += 1
                }
            }
            return removed
        }
    }

    private func withLock<T>(_ body: () throws -> T) rethrows -> T {
        lock.lock()
        defer { lock.unlock() }
        return try body()
    }

    private func ensureDirectoriesLocked() throws {
        let fm = FileManager.default
        try fm.createDirectory(at: rootDirectory, withIntermediateDirectories: true)
        try fm.createDirectory(at: partDirectory, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var mutableRoot = rootDirectory
        try? mutableRoot.setResourceValues(values)
    }

    private func loadItemsLocked() -> [LanTransferInboxItem] {
        let fm = FileManager.default
        guard let data = try? Data(contentsOf: metadataURL),
              let decoded = try? JSONDecoder().decode([LanTransferInboxItem].self, from: data) else {
            return []
        }
        return decoded.filter { item in
            let url = rootDirectory.appendingPathComponent(item.storedName)
            return fm.fileExists(atPath: url.path)
        }
    }

    private func saveItemsLocked(_ items: [LanTransferInboxItem]) throws {
        try ensureDirectoriesLocked()
        let encoded = try JSONEncoder().encode(items)
        try encoded.write(to: metadataURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}

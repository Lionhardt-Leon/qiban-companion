import Foundation

/// Persistent sandboxed catalog (`QibanOfficeFiles/`) for AI-generated office deliverables.
/// Strictly excluded from `.qbackup` v2 and iCloud backups; all disk writes are atomic.
final class OfficeFileCatalogStore: @unchecked Sendable {
    typealias Entry = OfficeFileCatalogPolicy.Entry

    static let directoryName = OfficeFileCatalogPolicy.directoryName
    static let manifestFileName = OfficeFileCatalogPolicy.manifestFileName
    static let maxFileBytes = OfficeFileCatalogPolicy.maxFileBytes
    static let allowedExtensions = OfficeFileCatalogPolicy.allowedExtensions

    private struct ManifestFile: Codable {
        let version: Int
        let items: [Entry]
    }

    struct ListSnapshot: Sendable {
        let items: [Entry]
        let totalCount: Int
        let totalBytes: Int64
    }

    struct ReadResult: Sendable {
        let item: Entry
        let data: Data
        let text: String?
    }

    let rootDirectory: URL
    private let lock = NSLock()
    private let nowMs: @Sendable () -> Int64

    init(
        rootDirectory: URL? = nil,
        nowMs: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000.0) }
    ) {
        if let rootDirectory {
            self.rootDirectory = rootDirectory
        } else {
            let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            self.rootDirectory = appSupport
                .appendingPathComponent(AppIdentity.storageNamespace, isDirectory: true)
                .appendingPathComponent(Self.directoryName, isDirectory: true)
        }
        self.nowMs = nowMs
    }

    func saveFile(
        fileName rawName: String,
        base64: String?,
        text: String?,
        mimeType rawMime: String? = nil,
        conversationId: String = "",
        conversationTitle: String = "",
        messageId: String = "",
        source: String = "docgen",
        summary: String = ""
    ) throws -> (entry: Entry, totalCount: Int, totalBytes: Int64) {
        let validated = try OfficeFileCatalogPolicy.validateFileName(rawName)
        let data = try OfficeFileCatalogPolicy.decodePayload(base64: base64, text: text)
        return try withLock {
            try ensureRootDirLocked()
            var items = loadAndHealManifestLocked().items
            let uniqueName = allocateUniqueFileNameLocked(stem: validated.stem, ext: validated.ext, existing: items)
            let fileURL = try resolvedChildURL(uniqueName)
            try data.write(to: fileURL, options: [.atomic, .completeFileProtection])
            markExcludedFromBackup(fileURL)

            let cleanMime = (rawMime ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let entry = Entry(
                id: UUID().uuidString.lowercased(),
                fileName: uniqueName,
                ext: validated.ext,
                category: OfficeFileCatalogPolicy.category(forExt: validated.ext),
                mimeType: cleanMime.isEmpty ? OfficeFileCatalogPolicy.mimeType(forExt: validated.ext) : cleanMime,
                sizeBytes: Int64(data.count),
                createdAt: nowMs(),
                conversationId: String(conversationId.trimmingCharacters(in: .whitespacesAndNewlines).prefix(120)),
                conversationTitle: String(conversationTitle.trimmingCharacters(in: .whitespacesAndNewlines).prefix(120)),
                messageId: String(messageId.trimmingCharacters(in: .whitespacesAndNewlines).prefix(120)),
                source: OfficeFileCatalogPolicy.normalizeSource(source),
                summary: String(summary.trimmingCharacters(in: .whitespacesAndNewlines).prefix(240))
            )
            items.insert(entry, at: 0)
            items.sort { $0.createdAt > $1.createdAt }
            try writeManifestLocked(items)
            let totalBytes = items.reduce(Int64(0)) { $0 + $1.sizeBytes }
            return (entry, items.count, totalBytes)
        }
    }

    func listFiles(category: String? = nil, query: String? = nil) throws -> ListSnapshot {
        try withLock {
            let allItems = loadAndHealManifestLocked().items
            let totalBytes = allItems.reduce(Int64(0)) { $0 + $1.sizeBytes }
            let cat = (category ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            let q = (query ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            let filtered = allItems.filter { item in
                if !cat.isEmpty && cat != "all" && item.category != cat {
                    return false
                }
                if !q.isEmpty {
                    return item.fileName.lowercased().contains(q)
                        || item.conversationTitle.lowercased().contains(q)
                        || item.ext.lowercased().contains(q)
                }
                return true
            }
            return ListSnapshot(items: filtered, totalCount: allItems.count, totalBytes: totalBytes)
        }
    }

    func readFile(id rawId: String) throws -> ReadResult {
        let id = rawId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !id.isEmpty else {
            throw CompanionError.message("缺少办公文件 ID。")
        }
        return try withLock {
            let items = loadAndHealManifestLocked().items
            guard let item = items.first(where: { $0.id == id }) else {
                throw CompanionError.message("未找到该办公文件，可能已被删除。")
            }
            let fileURL = try resolvedChildURL(item.fileName)
            let fileSize = (try? fileURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
            guard fileSize <= Self.maxFileBytes else {
                throw CompanionError.message("文件超出 32 MiB 读取限制。")
            }
            let data = try Data(contentsOf: fileURL)
            guard data.count <= Self.maxFileBytes else {
                throw CompanionError.message("文件超出 32 MiB 读取限制。")
            }
            let text: String? = (
                OfficeFileCatalogPolicy.textExtensions.contains(item.ext)
                && data.count <= OfficeFileCatalogPolicy.maxInlineTextBytes
            ) ? String(data: data, encoding: .utf8) : nil
            return ReadResult(item: item, data: data, text: text)
        }
    }

    func resolveFileForShare(id rawId: String) throws -> (entry: Entry, fileURL: URL) {
        let id = rawId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !id.isEmpty else {
            throw CompanionError.message("缺少办公文件 ID。")
        }
        return try withLock {
            let items = loadAndHealManifestLocked().items
            guard let item = items.first(where: { $0.id == id }) else {
                throw CompanionError.message("未找到该办公文件，可能已被删除。")
            }
            let fileURL = try resolvedChildURL(item.fileName)
            guard FileManager.default.fileExists(atPath: fileURL.path) else {
                throw CompanionError.message("磁盘上的办公文件已不存在。")
            }
            return (item, fileURL)
        }
    }

    func deleteFile(id rawId: String) throws -> (deleted: Bool, totalCount: Int, totalBytes: Int64) {
        let id = rawId.trimmingCharacters(in: .whitespacesAndNewlines)
        return try withLock {
            var items = loadAndHealManifestLocked().items
            guard let idx = items.firstIndex(where: { $0.id == id }) else {
                return (false, items.count, items.reduce(Int64(0)) { $0 + $1.sizeBytes })
            }
            let removed = items.remove(at: idx)
            if let fileURL = try? resolvedChildURL(removed.fileName) {
                try? FileManager.default.removeItem(at: fileURL)
            }
            try writeManifestLocked(items)
            return (true, items.count, items.reduce(Int64(0)) { $0 + $1.sizeBytes })
        }
    }

    func clearAll() throws -> Int {
        try withLock {
            let items = loadAndHealManifestLocked().items
            for item in items {
                if let fileURL = try? resolvedChildURL(item.fileName) {
                    try? FileManager.default.removeItem(at: fileURL)
                }
            }
            if FileManager.default.fileExists(atPath: rootDirectory.path) {
                OfficeFileCatalogMaintenance.deleteOrphanFiles(
                    rootDirectory: rootDirectory,
                    manifestFileName: Self.manifestFileName
                )
                try writeManifestLocked([])
            }
            return items.count
        }
    }

    func rename(id rawId: String, newFileName rawName: String) throws -> Entry {
        try withLock {
            var items = loadAndHealManifestLocked().items
            return try OfficeFileCatalogMaintenance.renameEntry(
                rootDirectory: rootDirectory,
                manifestFileName: Self.manifestFileName,
                items: &items,
                rawId: rawId,
                rawName: rawName,
                resolveChild: { try resolvedChildURL($0) },
                writeManifest: { try writeManifestLocked($0) }
            )
        }
    }

    private func withLock<T>(_ body: () throws -> T) rethrows -> T {
        lock.lock()
        defer { lock.unlock() }
        return try body()
    }

    private func ensureRootDirLocked() throws {
        try FileManager.default.createDirectory(at: rootDirectory, withIntermediateDirectories: true)
        markExcludedFromBackup(rootDirectory)
    }

    private func manifestURL() -> URL {
        rootDirectory.appendingPathComponent(Self.manifestFileName)
    }

    private func resolvedChildURL(_ fileName: String) throws -> URL {
        let target = rootDirectory.appendingPathComponent(fileName)
        let resolvedBase = rootDirectory.resolvingSymlinksInPath().standardizedFileURL.path
        let resolvedTarget = target.resolvingSymlinksInPath().standardizedFileURL.path
        guard resolvedTarget.hasPrefix(resolvedBase + "/") else {
            throw CompanionError.message("办公文件路径越界。")
        }
        return target
    }

    private func allocateUniqueFileNameLocked(stem: String, ext: String, existing: [Entry]) -> String {
        var usedLower = Set(existing.map { $0.fileName.lowercased() })
        usedLower.insert(Self.manifestFileName.lowercased())
        if let disk = try? FileManager.default.contentsOfDirectory(atPath: rootDirectory.path) {
            for name in disk { usedLower.insert(name.lowercased()) }
        }
        let first = "\(stem).\(ext)"
        if !usedLower.contains(first.lowercased()) {
            return first
        }
        var seq = 2
        while true {
            let suffix = " (\(seq))"
            let trimmedStem = String(stem.prefix(max(1, 132 - ext.count - suffix.count)))
            let candidate = "\(trimmedStem)\(suffix).\(ext)"
            if !usedLower.contains(candidate.lowercased()) {
                return candidate
            }
            seq += 1
        }
    }

    private func loadAndHealManifestLocked() -> (items: [Entry], healed: Bool) {
        OfficeFileCatalogMaintenance.loadAndHeal(
            rootDirectory: rootDirectory,
            manifestFileName: Self.manifestFileName,
            nowMs: nowMs(),
            resolveChild: { try resolvedChildURL($0) },
            writeManifest: { try writeManifestLocked($0) }
        )
    }

    private func writeManifestLocked(_ items: [Entry]) throws {
        try ensureRootDirLocked()
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        let data = try encoder.encode(ManifestFile(version: 1, items: items))
        let mURL = manifestURL()
        try data.write(to: mURL, options: [.atomic, .completeFileProtection])
        markExcludedFromBackup(mURL)
    }

    private func markExcludedFromBackup(_ url: URL) {
        OfficeFileCatalogMaintenance.markExcludedFromBackup(url)
    }
}

import Foundation
import SQLite3

/// Local folder knowledge base storage (`AssistantCore/KnowledgeFolders/`) and
/// derived sidecar SQLite WAL FTS5 index (`Caches/QibanKbIndex/kb-index.sqlite3`)
/// with automatic corruption recovery, folder isolation, and 0 `.qbackup` coupling.
final class AssistantKbStore: @unchecked Sendable {
    static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
    static let schemaDDL = """
        PRAGMA journal_mode=WAL;
        PRAGMA synchronous=NORMAL;
        CREATE TABLE IF NOT EXISTS kb_chapters (
            doc_id INTEGER PRIMARY KEY AUTOINCREMENT, folder_id TEXT NOT NULL,
            chapter_index INTEGER NOT NULL, path TEXT NOT NULL, title TEXT NOT NULL,
            char_count INTEGER NOT NULL, content TEXT NOT NULL, UNIQUE(folder_id, chapter_index)
        );
        CREATE INDEX IF NOT EXISTS idx_kb_chapters_folder ON kb_chapters(folder_id, chapter_index);
        CREATE VIRTUAL TABLE IF NOT EXISTS kb_chapters_fts USING fts5(tokens);
        """

    private let lock = NSLock()
    let foldersRoot: URL
    let indexDatabaseURL: URL
    let allowedImportRoots: [URL]
    let nowMs: @Sendable () -> Int64
    var db: OpaquePointer?
    var closed = false

    init(
        foldersRoot: URL? = nil,
        indexDatabaseURL: URL? = nil,
        allowedImportRoots: [URL]? = nil,
        nowMs: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000.0) }
    ) {
        let fm = FileManager.default
        let appSupport = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        self.foldersRoot = foldersRoot ?? appSupport
            .appendingPathComponent(AppIdentity.storageNamespace, isDirectory: true)
            .appendingPathComponent("AssistantCore", isDirectory: true)
            .appendingPathComponent("KnowledgeFolders", isDirectory: true)
        self.indexDatabaseURL = indexDatabaseURL ?? caches
            .appendingPathComponent("QibanKbIndex", isDirectory: true)
            .appendingPathComponent("kb-index.sqlite3")
        self.allowedImportRoots = AssistantKbImportGuard.normalizeRoots(
            allowedImportRoots ?? [AssistantKbImportGuard.defaultStagingRoot]
        )
        self.nowMs = nowMs
    }

    deinit { close() }

    func close() {
        let handle: OpaquePointer? = withLock {
            closed = true
            let current = db
            db = nil
            return current
        }
        if let handle { sqlite3_close_v2(handle) }
    }

    func withLock<T>(_ body: () throws -> T) rethrows -> T {
        lock.lock()
        defer { lock.unlock() }
        return try body()
    }

    func importDocument(_ req: [String: Any]) throws -> [String: Any] {
        try withLock {
            let t0 = DispatchTime.now().uptimeNanoseconds
            let filePath = (req["filePath"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
            let b64 = req["contentBase64"] as? String
            let inlineText = req["text"] as? String
            let filename = try resolveFilename(req["filename"] as? String, filePath: filePath, text: inlineText)
            let ext = AssistantKbPathGuard.fileExtension(filename)
            guard ext == "zip" || AssistantKbLimits.textExtensions.contains(ext) else {
                throw AssistantKbError.blocked(.unsupportedFormat, "不支持的文件格式：.\(ext)")
            }
            let validatedFile: URL?
            if let filePath, !filePath.isEmpty {
                let cap = (ext == "zip" || ext == "docx")
                    ? AssistantKbLimits.maxTotalUncompressedBytes
                    : AssistantKbLimits.maxSingleFileBytes
                validatedFile = try AssistantKbImportGuard.requireAllowedFile(
                    filePath, allowedRoots: allowedImportRoots, maxBytes: cap
                )
            } else {
                validatedFile = nil
            }
            defer { AssistantKbImportGuard.cleanupIfStaged(validatedFile) }
            let rawName = (req["name"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let displayName = rawName.isEmpty ? AssistantKbPathGuard.stripExtension(filename) : rawName
            try ensureExcludedDirectory(foldersRoot)
            let folderId = "kb_" + String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(12))
            let staging = foldersRoot.appendingPathComponent(".tmp_\(folderId)", isDirectory: true)
            let tempWork = staging.appendingPathComponent(".work", isDirectory: true)
            try FileManager.default.createDirectory(at: tempWork, withIntermediateDirectories: true)
            do {
                var titles: [String] = []
                var texts: [String] = []
                try collectSources(ext: ext, displayName: displayName, fileURL: validatedFile, b64: b64,
                                   inlineText: inlineText, tempWork: tempWork, titles: &titles, texts: &texts)
                let chapters = AssistantKbSplitter.splitSources(titles: titles, texts: texts)
                guard !chapters.isEmpty else {
                    throw AssistantKbError.blocked(.unsupportedFormat, "导入内容为空，未提取到有效文本")
                }
                try? FileManager.default.removeItem(at: tempWork)
                let chDir = staging.appendingPathComponent(AssistantKbLimits.dirChapters, isDirectory: true)
                try FileManager.default.createDirectory(at: chDir, withIntermediateDirectories: true)
                try FileManager.default.createDirectory(at: staging.appendingPathComponent(AssistantKbLimits.dirIndex, isDirectory: true), withIntermediateDirectories: true)
                try FileManager.default.createDirectory(at: staging.appendingPathComponent(AssistantKbLimits.dirArchive, isDirectory: true), withIntermediateDirectories: true)
                var totalChars = 0
                var chapterDicts: [[String: Any]] = []
                var indexed: [AssistantKbIndexedChapter] = []
                for ch in chapters {
                    try Data(ch.content.utf8).write(to: chDir.appendingPathComponent(ch.filename), options: .atomic)
                    totalChars += ch.charCount
                    chapterDicts.append(AssistantKbChapterMeta(
                        index: ch.index, charCount: ch.charCount, offsetStart: ch.offsetStart,
                        offsetEnd: ch.offsetEnd, title: ch.title, path: ch.path).toDictionary())
                    indexed.append(AssistantKbIndexedChapter(
                        chapterIndex: ch.index, charCount: ch.charCount, path: ch.path, title: ch.title, content: ch.content))
                }
                let catalog: [String: Any] = [
                    "folderId": folderId, "name": displayName, "totalChars": totalChars,
                    "chapterCount": chapters.count, "chapters": chapterDicts
                ]
                try AssistantKbJSON.encode(catalog).write(to: staging.appendingPathComponent(AssistantKbLimits.catalogPath), options: .atomic)
                let now = nowMs()
                let summary = AssistantKbFolderSummary(
                    folderId: folderId, name: displayName, sourceFilename: filename, format: ext,
                    summaryStatus: "idle", totalChars: totalChars, chapterCount: chapters.count,
                    indexedChapters: chapters.count, summaryDone: 0, summaryTotal: chapters.count,
                    createdAtMs: now, updatedAtMs: now, hasOverview: false, hasCharacters: false)
                try AssistantKbJSON.encode(summary.toDictionary()).write(to: staging.appendingPathComponent(AssistantKbLimits.metaFile), options: .atomic)
                let finalDir = foldersRoot.appendingPathComponent(folderId, isDirectory: true)
                if FileManager.default.fileExists(atPath: finalDir.path) { try FileManager.default.removeItem(at: finalDir) }
                try FileManager.default.moveItem(at: staging, to: finalDir)
                replaceIndexFolderLocked(folderId: folderId, chapters: indexed)
                let elapsedMs = (Double(DispatchTime.now().uptimeNanoseconds - t0) / 10_000.0).rounded() / 100.0
                return ["ok": true, "folder": summary.toDictionary(), "chapters": chapterDicts, "elapsedMs": elapsedMs]
            } catch {
                try? FileManager.default.removeItem(at: staging)
                throw error
            }
        }
    }

    func listFolders() -> [String: Any] {
        withLock {
            guard let urls = try? FileManager.default.contentsOfDirectory(at: foldersRoot, includingPropertiesForKeys: nil) else {
                return ["ok": true, "folders": []]
            }
            var items: [AssistantKbFolderSummary] = []
            for url in urls where !url.lastPathComponent.hasPrefix(".") {
                if let meta = readMetaLocked(folderDir: url) { items.append(meta) }
            }
            items.sort { $0.updatedAtMs != $1.updatedAtMs ? $0.updatedAtMs > $1.updatedAtMs : $0.folderId < $1.folderId }
            return ["ok": true, "folders": items.map { $0.toDictionary() }]
        }
    }

    func getTree(folderId rawId: String?) throws -> [String: Any] {
        try withLock {
            let folderId = try AssistantKbPathGuard.validateFolderId(rawId)
            let dir = try requireFolderDirLocked(folderId)
            let meta = try requireMetaLocked(folderDir: dir)
            let fm = FileManager.default
            var chapters: [[String: Any]] = []
            for ch in readCatalogLocked(folderDir: dir) {
                let fileURL = try AssistantKbPathGuard.resolveInside(folderRoot: dir, relativePath: ch.path)
                let attrs = try? fm.attributesOfItem(atPath: fileURL.path)
                let size = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
                let modMs = (attrs?[.modificationDate] as? Date).map { Int64($0.timeIntervalSince1970 * 1000.0) } ?? meta.updatedAtMs
                chapters.append(AssistantKbTreeEntry(
                    name: fileURL.lastPathComponent, path: ch.path, group: "chapters", sizeBytes: size,
                    updatedAtMs: modMs, charCount: ch.charCount, chapterIndex: ch.index, title: ch.title).toDictionary())
            }
            let groups: [String: Any] = [
                "chapters": chapters,
                "index": listGroupEntriesLocked(folderDir: dir, subDir: AssistantKbLimits.dirIndex, group: "index"),
                "archive": listGroupEntriesLocked(folderDir: dir, subDir: AssistantKbLimits.dirArchive, group: "archive")
            ]
            return ["ok": true, "folder": meta.toDictionary(), "groups": groups]
        }
    }

    func readRange(_ req: [String: Any]) throws -> [String: Any] {
        try withLock {
            let folderId = try AssistantKbPathGuard.validateFolderId(req["folderId"] as? String)
            let dir = try requireFolderDirLocked(folderId)
            let catalog = readCatalogLocked(folderDir: dir)
            let rawPath = (req["path"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let relPath: String
            let matched: AssistantKbChapterMeta?
            if !rawPath.isEmpty {
                relPath = try AssistantKbPathGuard.validateRelativePath(rawPath, forWrite: false)
                matched = catalog.first { $0.path == relPath }
            } else if let idx = (req["chapterIndex"] as? NSNumber)?.intValue, idx > 0 {
                guard let hit = catalog.first(where: { $0.index == idx }) else {
                    throw AssistantKbError.notFound("chapter not found: \(idx)")
                }
                relPath = hit.path
                matched = hit
            } else {
                throw AssistantKbError.badRequest("missing path or chapterIndex")
            }
            let fileURL = try AssistantKbPathGuard.resolveInside(folderRoot: dir, relativePath: relPath)
            guard let data = try? Data(contentsOf: fileURL) else { throw AssistantKbError.notFound("file not found: \(relPath)") }
            let scalars = Array(String(decoding: data, as: UTF8.self).unicodeScalars)
            let total = scalars.count
            let off = min(max(0, (req["offset"] as? NSNumber)?.intValue ?? 0), total)
            let lim = max(1, min(AssistantKbLimits.maxReadLimit, (req["limit"] as? NSNumber)?.intValue ?? AssistantKbLimits.defaultReadLimit))
            let take = min(lim, total - off)
            let title = matched?.title ?? AssistantKbPathGuard.stripExtension(relPath)
            let slice = String(String.UnicodeScalarView(scalars[off..<(off + take)]))
            var out: [String: Any] = [
                "ok": true, "folderId": folderId, "path": relPath, "title": title, "content": slice,
                "offset": off, "limit": lim, "totalChars": total, "hasMore": off + take < total, "nextOffset": off + take
            ]
            if let matched { out["chapterIndex"] = matched.index }
            return out
        }
    }

    func writeFile(_ req: [String: Any]) throws -> [String: Any] {
        try withLock {
            let folderId = try AssistantKbPathGuard.validateFolderId(req["folderId"] as? String)
            let relPath = try AssistantKbPathGuard.validateRelativePath(req["path"] as? String, forWrite: true)
            guard let content = req["content"] as? String else { throw AssistantKbError.badRequest("missing content") }
            let dir = try requireFolderDirLocked(folderId)
            let target = try AssistantKbPathGuard.resolveInside(folderRoot: dir, relativePath: relPath)
            try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data(content.utf8).write(to: target, options: .atomic)
            let now = nowMs()
            let updated = try requireMetaLocked(folderDir: dir).syncedAfterWrite(path: relPath, content: content, nowMs: now)
            try AssistantKbJSON.encode(updated.toDictionary()).write(
                to: dir.appendingPathComponent(AssistantKbLimits.metaFile), options: .atomic)
            return ["ok": true, "folderId": folderId, "path": relPath,
                    "charCount": AssistantKbPathGuard.charCount(content), "updatedAtMs": now]
        }
    }

    func search(_ req: [String: Any]) throws -> [String: Any] {
        try withLock {
            let t0 = DispatchTime.now().uptimeNanoseconds
            let folderId = try AssistantKbPathGuard.validateFolderId(req["folderId"] as? String)
            let query = ((req["query"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !query.isEmpty else { throw AssistantKbError.badRequest("missing query") }
            let dir = try requireFolderDirLocked(folderId)
            let meta = try requireMetaLocked(folderDir: dir)
            let from = (req["chapterFrom"] as? NSNumber)?.intValue
            let to = (req["chapterTo"] as? NSNumber)?.intValue
            let lim = max(1, min(AssistantKbLimits.maxSearchLimit, (req["limit"] as? NSNumber)?.intValue ?? AssistantKbLimits.defaultSearchLimit))
            let tokens = Self.extractSearchTokens(query)
            if meta.chapterCount > 0 && countIndexedFolderLocked(folderId: folderId) == 0 {
                rebuildFolderIndexLocked(dir: dir, folderId: folderId)
            }
            let hits = tokens.isEmpty ? [] : searchFtsLocked(folderId: folderId, tokens: tokens, chapterFrom: from, chapterTo: to, limit: lim)
            let elapsedMs = (Double(DispatchTime.now().uptimeNanoseconds - t0) / 10_000.0).rounded() / 100.0
            return ["ok": true, "folderId": folderId, "engine": "fts5", "elapsedMs": elapsedMs,
                    "totalChapters": meta.chapterCount, "hits": hits.map { $0.toDictionary() }]
        }
    }

    func deleteFolder(folderId rawId: String?) throws -> [String: Any] {
        try withLock {
            let folderId = try AssistantKbPathGuard.validateFolderId(rawId)
            let dir = foldersRoot.appendingPathComponent(folderId, isDirectory: true)
            var deleted = false
            if FileManager.default.fileExists(atPath: dir.path) {
                try FileManager.default.removeItem(at: dir)
                deleted = true
            }
            deleteIndexFolderLocked(folderId: folderId)
            return ["ok": true, "deleted": deleted, "folderId": folderId]
        }
    }

    func ensureExcludedDirectory(_ url: URL) throws {
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        var target = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? target.setResourceValues(values)
    }

    func resolveFilename(_ raw: String?, filePath: String?, text: String?) throws -> String {
        let trimmed = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { return trimmed }
        if let filePath, !filePath.isEmpty { return URL(fileURLWithPath: filePath).lastPathComponent }
        if text != nil { return "untitled.txt" }
        throw AssistantKbError.badRequest("missing filename")
    }

    func collectSources(
        ext: String, displayName: String, fileURL: URL?, b64: String?,
        inlineText: String?, tempWork: URL, titles: inout [String], texts: inout [String]
    ) throws {
        if ext == "zip" || ext == "docx" {
            let archiveURL: URL
            if let fileURL {
                archiveURL = fileURL
            } else if let b64, !b64.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                archiveURL = tempWork.appendingPathComponent("in.\(ext)")
                try decodeBase64Guarded(b64, maxBytes: AssistantKbLimits.maxTotalUncompressedBytes).write(to: archiveURL, options: .atomic)
            } else {
                throw AssistantKbError.badRequest("missing contentBase64 or filePath")
            }
            if ext == "zip" {
                try AssistantKbZipUnpacker.extractZip(url: archiveURL, tempDir: tempWork) { _, title, text in
                    titles.append(title)
                    texts.append(text)
                }
            } else {
                titles.append(displayName)
                texts.append(try AssistantKbZipUnpacker.extractDocx(url: archiveURL))
            }
            return
        }
        let text: String
        if let inlineText {
            text = inlineText
        } else if let b64 {
            text = AssistantKbTextDecoder.decodeTextData(try decodeBase64Guarded(b64, maxBytes: AssistantKbLimits.maxSingleFileBytes))
        } else if let fileURL {
            text = AssistantKbTextDecoder.decodeTextData(try Data(contentsOf: fileURL))
        } else {
            throw AssistantKbError.badRequest("missing contentBase64, text, or filePath")
        }
        titles.append(displayName)
        texts.append(text)
    }

    private func decodeBase64Guarded(_ b64: String, maxBytes: UInt64) throws -> Data {
        guard let data = Data(base64Encoded: b64, options: .ignoreUnknownCharacters) else {
            throw AssistantKbError.badRequest("invalid base64 payload")
        }
        if UInt64(data.count) > maxBytes { throw AssistantKbError.blocked(.zipBomb, "decoded payload exceeds limit") }
        return data
    }
}

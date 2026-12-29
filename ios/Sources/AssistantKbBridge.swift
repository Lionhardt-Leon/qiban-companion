import Foundation
import SQLite3

/// Sidecar SQLite WAL FTS5 indexing, corruption auto-recovery, folder metadata helpers,
/// and off-main loopback HTTP routing for `POST api/assistant-kb/*`.
extension AssistantKbStore {
    func requireFolderDirLocked(_ folderId: String) throws -> URL {
        let dir = foldersRoot.appendingPathComponent(folderId, isDirectory: true)
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: dir.path, isDirectory: &isDir), isDir.boolValue else {
            throw AssistantKbError.notFound("folder not found: \(folderId)")
        }
        return dir
    }

    func readMetaLocked(folderDir: URL) -> AssistantKbFolderSummary? {
        let url = folderDir.appendingPathComponent(AssistantKbLimits.metaFile)
        guard let data = try? Data(contentsOf: url), let dict = AssistantKbJSON.decodeObject(data) else { return nil }
        return AssistantKbFolderSummary.fromDictionary(dict)
    }

    func requireMetaLocked(folderDir: URL) throws -> AssistantKbFolderSummary {
        guard let meta = readMetaLocked(folderDir: folderDir) else {
            throw AssistantKbError.notFound("folder meta.json missing")
        }
        return meta
    }

    func readCatalogLocked(folderDir: URL) -> [AssistantKbChapterMeta] {
        let url = folderDir.appendingPathComponent(AssistantKbLimits.catalogPath)
        guard let data = try? Data(contentsOf: url),
              let dict = AssistantKbJSON.decodeObject(data),
              let arr = dict["chapters"] as? [[String: Any]] else { return [] }
        return arr.map { AssistantKbChapterMeta.fromDictionary($0) }
    }

    func listGroupEntriesLocked(folderDir: URL, subDir: String, group: String) -> [[String: Any]] {
        let subURL = folderDir.appendingPathComponent(subDir, isDirectory: true)
        let fm = FileManager.default
        guard let urls = try? fm.contentsOfDirectory(at: subURL, includingPropertiesForKeys: nil) else { return [] }
        let sorted = urls.sorted { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
        return sorted.map { url in
            let attrs = try? fm.attributesOfItem(atPath: url.path)
            let size = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
            let modMs = (attrs?[.modificationDate] as? Date).map { Int64($0.timeIntervalSince1970 * 1000.0) } ?? 0
            let chars: Int
            if size <= 4 * 1024 * 1024, let data = try? Data(contentsOf: url) {
                chars = AssistantKbPathGuard.charCount(String(decoding: data, as: UTF8.self))
            } else {
                chars = 0
            }
            let title = AssistantKbPathGuard.stripExtension(url.lastPathComponent)
            return AssistantKbTreeEntry(
                name: url.lastPathComponent, path: "\(subDir)/\(url.lastPathComponent)", group: group,
                sizeBytes: size, updatedAtMs: modMs, charCount: chars, chapterIndex: nil, title: title
            ).toDictionary()
        }
    }

    func openDatabaseLocked() -> OpaquePointer? {
        guard !closed else { return nil }
        if let existing = db { return existing }
        if let opened = tryOpenAndInitDBLocked() {
            db = opened
            return opened
        }
        resetCorruptDatabaseLocked()
        db = tryOpenAndInitDBLocked()
        return db
    }

    private func tryOpenAndInitDBLocked() -> OpaquePointer? {
        try? ensureExcludedDirectory(indexDatabaseURL.deletingLastPathComponent())
        var handle: OpaquePointer?
        let flags = SQLITE_OPEN_CREATE | SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX
        guard sqlite3_open_v2(indexDatabaseURL.path, &handle, flags, nil) == SQLITE_OK, let handle else {
            if let handle { sqlite3_close(handle) }
            return nil
        }
        var stmt: OpaquePointer?
        var healthy = false
        if sqlite3_prepare_v2(handle, "PRAGMA quick_check;", -1, &stmt, nil) == SQLITE_OK {
            if sqlite3_step(stmt) == SQLITE_ROW && Self.colText(stmt, 0) == "ok" { healthy = true }
            sqlite3_finalize(stmt)
        }
        guard healthy, sqlite3_exec(handle, Self.schemaDDL, nil, nil, nil) == SQLITE_OK else {
            sqlite3_close(handle)
            return nil
        }
        return handle
    }

    private func resetCorruptDatabaseLocked() {
        if let handle = db {
            sqlite3_close(handle)
            db = nil
        }
        let fm = FileManager.default
        try? fm.removeItem(at: indexDatabaseURL)
        try? fm.removeItem(atPath: indexDatabaseURL.path + "-wal")
        try? fm.removeItem(atPath: indexDatabaseURL.path + "-shm")
    }

    func replaceIndexFolderLocked(folderId: String, chapters: [AssistantKbIndexedChapter]) {
        guard let handle = openDatabaseLocked() else { return }
        _ = sqlite3_exec(handle, "BEGIN IMMEDIATE;", nil, nil, nil)
        deleteIndexFolderLocked(folderId: folderId)
        let docSQL = "INSERT INTO kb_chapters(folder_id, chapter_index, path, title, char_count, content) VALUES(?1, ?2, ?3, ?4, ?5, ?6);"
        let ftsSQL = "INSERT INTO kb_chapters_fts(rowid, tokens) VALUES(?1, ?2);"
        var insDoc: OpaquePointer?
        var insFts: OpaquePointer?
        defer {
            sqlite3_finalize(insDoc)
            sqlite3_finalize(insFts)
        }
        guard sqlite3_prepare_v2(handle, docSQL, -1, &insDoc, nil) == SQLITE_OK,
              sqlite3_prepare_v2(handle, ftsSQL, -1, &insFts, nil) == SQLITE_OK else {
            _ = sqlite3_exec(handle, "ROLLBACK;", nil, nil, nil)
            return
        }
        for ch in chapters {
            sqlite3_reset(insDoc)
            sqlite3_clear_bindings(insDoc)
            Self.bindText(insDoc, 1, folderId)
            sqlite3_bind_int(insDoc, 2, Int32(ch.chapterIndex))
            Self.bindText(insDoc, 3, ch.path)
            Self.bindText(insDoc, 4, ch.title)
            sqlite3_bind_int(insDoc, 5, Int32(ch.charCount))
            Self.bindText(insDoc, 6, ch.content)
            guard sqlite3_step(insDoc) == SQLITE_DONE else { continue }
            let tokens = UnifiedMemoryIndex.tokenize(ch.title + " " + ch.content)
            if !tokens.isEmpty {
                sqlite3_reset(insFts)
                sqlite3_clear_bindings(insFts)
                sqlite3_bind_int64(insFts, 1, sqlite3_last_insert_rowid(handle))
                Self.bindText(insFts, 2, tokens.joined(separator: " "))
                _ = sqlite3_step(insFts)
            }
        }
        _ = sqlite3_exec(handle, "COMMIT;", nil, nil, nil)
    }

    func deleteIndexFolderLocked(folderId: String) {
        guard let handle = openDatabaseLocked() else { return }
        let sqls = [
            "DELETE FROM kb_chapters_fts WHERE rowid IN (SELECT doc_id FROM kb_chapters WHERE folder_id = ?1);",
            "DELETE FROM kb_chapters WHERE folder_id = ?1;"
        ]
        for sql in sqls {
            var stmt: OpaquePointer?
            if sqlite3_prepare_v2(handle, sql, -1, &stmt, nil) == SQLITE_OK {
                Self.bindText(stmt, 1, folderId)
                _ = sqlite3_step(stmt)
                sqlite3_finalize(stmt)
            }
        }
    }

    func countIndexedFolderLocked(folderId: String) -> Int {
        guard let handle = openDatabaseLocked() else { return 0 }
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(handle, "SELECT COUNT(*) FROM kb_chapters WHERE folder_id = ?1;", -1, &stmt, nil) == SQLITE_OK else {
            return 0
        }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, folderId)
        return sqlite3_step(stmt) == SQLITE_ROW ? Int(sqlite3_column_int64(stmt, 0)) : 0
    }

    func rebuildFolderIndexLocked(dir: URL, folderId: String) {
        var docs: [AssistantKbIndexedChapter] = []
        for ch in readCatalogLocked(folderDir: dir) {
            guard let url = try? AssistantKbPathGuard.resolveInside(folderRoot: dir, relativePath: ch.path),
                  let data = try? Data(contentsOf: url) else { continue }
            docs.append(AssistantKbIndexedChapter(
                chapterIndex: ch.index, charCount: ch.charCount, path: ch.path,
                title: ch.title, content: String(decoding: data, as: UTF8.self)))
        }
        replaceIndexFolderLocked(folderId: folderId, chapters: docs)
    }

    func searchFtsLocked(
        folderId: String, tokens: [String], chapterFrom: Int?, chapterTo: Int?, limit: Int
    ) -> [AssistantKbSearchHit] {
        let matchExpr = Self.buildFts5MatchExpr(tokens)
        guard !matchExpr.isEmpty, let handle = openDatabaseLocked() else { return [] }
        let sql = "SELECT d.chapter_index, d.path, d.title, d.content, bm25(kb_chapters_fts) "
            + "FROM kb_chapters_fts JOIN kb_chapters d ON d.doc_id = kb_chapters_fts.rowid "
            + "WHERE kb_chapters_fts MATCH ?1 AND d.folder_id = ?2 AND d.chapter_index >= ?3 AND d.chapter_index <= ?4 "
            + "ORDER BY bm25(kb_chapters_fts) LIMIT 120;"
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(handle, sql, -1, &stmt, nil) == SQLITE_OK else { return [] }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, matchExpr)
        Self.bindText(stmt, 2, folderId)
        sqlite3_bind_int(stmt, 3, chapterFrom.map { Int32(clamping: $0) } ?? Int32.min)
        sqlite3_bind_int(stmt, 4, chapterTo.map { Int32(clamping: $0) } ?? Int32.max)
        var scored: [(hit: AssistantKbSearchHit, score: Double)] = []
        while sqlite3_step(stmt) == SQLITE_ROW {
            let content = Self.colText(stmt, 3)
            let lower = content.lowercased()
            let matched = tokens.filter { lower.contains($0) }.count
            guard matched > 0 else { continue }
            let rawBm25 = max(0.0, -sqlite3_column_double(stmt, 4))
            let sc = 0.7 * (Double(matched) / Double(max(1, tokens.count))) + 0.3 * min(1.0, max(0.05, rawBm25) / 4.0)
            let (snippet, offset) = Self.buildSnippetAndOffset(content: content, tokens: tokens)
            let hit = AssistantKbSearchHit(
                chapterIndex: Int(sqlite3_column_int(stmt, 0)), matchOffset: offset,
                path: Self.colText(stmt, 1), title: Self.colText(stmt, 2),
                snippet: snippet, score: (sc * 10_000.0).rounded() / 10_000.0)
            scored.append((hit, sc))
        }
        scored.sort { a, b in a.score == b.score ? a.hit.chapterIndex < b.hit.chapterIndex : a.score > b.score }
        return Array(scored.prefix(limit).map(\.hit))
    }

    static func extractSearchTokens(_ query: String) -> [String] {
        var unique: [String] = []
        var seen = Set<String>()
        for tok in UnifiedMemoryIndex.tokenize(query) where tok.unicodeScalars.count >= 2 {
            if seen.insert(tok).inserted {
                unique.append(tok)
                if unique.count >= 12 { break }
            }
        }
        if unique.isEmpty {
            let fb = String(query.lowercased().unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) })
            if !fb.isEmpty { unique.append(String(fb.prefix(32))) }
        }
        return unique
    }

    static func buildFts5MatchExpr(_ tokens: [String]) -> String {
        tokens.compactMap { raw -> String? in
            let clean = String(raw.lowercased().unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) })
            guard !clean.isEmpty else { return nil }
            let ascii = clean.unicodeScalars.allSatisfy { $0.isASCII }
            return (!ascii || clean.count >= 3) ? "\"\(clean)\"*" : "\"\(clean)\""
        }.joined(separator: " OR ")
    }

    static func buildSnippetAndOffset(content: String, tokens: [String]) -> (snippet: String, offset: Int) {
        var best: Range<String.Index>?
        for tok in tokens where !tok.isEmpty {
            if let r = content.range(of: tok, options: [.caseInsensitive]), best == nil || r.lowerBound < best!.lowerBound {
                best = r
            }
        }
        guard let r = best else {
            let flat = content.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            return (flat.count > 100 ? String(flat.prefix(100)) + "…" : flat, 0)
        }
        let offset = content[..<r.lowerBound].unicodeScalars.count
        let start = content.index(r.lowerBound, offsetBy: -32, limitedBy: content.startIndex) ?? content.startIndex
        let end = content.index(r.upperBound, offsetBy: 48, limitedBy: content.endIndex) ?? content.endIndex
        let pre = String(content[start..<r.lowerBound]).replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
        let hit = String(content[r]).replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
        let post = String(content[r.upperBound..<end]).replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
        return ("\(start > content.startIndex ? "…" : "")\(pre)**\(hit)**\(post)\(end < content.endIndex ? "…" : "")", offset)
    }

    static func bindText(_ stmt: OpaquePointer?, _ index: Int32, _ value: String) {
        _ = value.withCString { sqlite3_bind_text(stmt, index, $0, -1, transient) }
    }

    static func colText(_ stmt: OpaquePointer?, _ index: Int32) -> String {
        sqlite3_column_text(stmt, index).map { String(cString: $0) } ?? ""
    }
}

/// Off-main loopback HTTP router bridging `POST api/assistant-kb/*` to `AssistantKbStore`.
final class AssistantKbBridge: @unchecked Sendable {
    static let shared = AssistantKbBridge()
    static let routePrefix = AssistantKbLimits.routePrefix
    let store: AssistantKbStore
    let ioQueue = DispatchQueue(label: "qiban.assistant.kb.io", qos: .userInitiated)

    init(store: AssistantKbStore = AssistantKbStore()) { self.store = store }

    func makeAsyncPostHandler() -> @Sendable (String, Data) async -> (String, Data)? {
        { [self] relative, reqBody in
            await self.handlePost(relative: relative, reqBody: reqBody)
        }
    }

    static func composePostHandlers(
        existing: @escaping @Sendable (String, Data) async -> (String, Data)?,
        kbBridge: AssistantKbBridge = .shared
    ) -> @Sendable (String, Data) async -> (String, Data)? {
        let kbHandler = kbBridge.makeAsyncPostHandler()
        return { relative, reqBody in
            if relative.hasPrefix(routePrefix) { return await kbHandler(relative, reqBody) }
            return await existing(relative, reqBody)
        }
    }

    func handlePost(relative: String, reqBody: Data) async -> (String, Data)? {
        guard relative.hasPrefix(Self.routePrefix) else { return nil }
        guard let body = AssistantKbJSON.decodeObject(reqBody) else {
            return ("400 Bad Request", AssistantKbJSON.encode(["ok": false, "error": "invalid json"]))
        }
        return await withCheckedContinuation { continuation in
            ioQueue.async { [store] in
                continuation.resume(returning: Self.dispatchSync(store: store, relative: relative, body: body))
            }
        }
    }

    private static func dispatchSync(store: AssistantKbStore, relative: String, body: [String: Any]) -> (String, Data) {
        do {
            let result: [String: Any]
            switch relative {
            case routePrefix + "import": result = try store.importDocument(body)
            case routePrefix + "list": result = store.listFolders()
            case routePrefix + "tree": result = try store.getTree(folderId: body["folderId"] as? String)
            case routePrefix + "read-range": result = try store.readRange(body)
            case routePrefix + "write-file": result = try store.writeFile(body)
            case routePrefix + "search": result = try store.search(body)
            case routePrefix + "delete": result = try store.deleteFolder(folderId: body["folderId"] as? String)
            default: return ("404 Not Found", AssistantKbJSON.encode(["ok": false, "error": "unknown assistant kb route"]))
            }
            return ("200 OK", AssistantKbJSON.encode(result))
        } catch let err as AssistantKbError {
            return (err.httpStatus, AssistantKbJSON.encode(err.toDictionary()))
        } catch {
            return ("500 Internal Server Error", AssistantKbJSON.encode(["ok": false, "error": error.localizedDescription]))
        }
    }
}

import Foundation
import SQLite3

struct MemoryRecord: Equatable {
    let id: String
    let personaID: String
    let scope: String
    let source: String
    let content: String
    let importance: Double
    let createdAt: Int64
}

struct LifeLogRecord: Equatable {
    let id: String
    let personaID: String
    let category: String
    let detail: String
    let createdAt: Int64
}

/// Local derived SQLite3 + FTS5 memory index (not stored in .qbackup / archive.json).
final class UnifiedMemoryIndex: @unchecked Sendable {
    static let shared = UnifiedMemoryIndex()
    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
    private let lock = NSLock()
    private var db: OpaquePointer?
    let databaseURL: URL

    init(url: URL? = nil) {
        let resolved = url ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(AppIdentity.storageNamespace, isDirectory: true)
            .appendingPathComponent("UnifiedMemoryIndex", isDirectory: true)
            .appendingPathComponent("memory.sqlite3")
        self.databaseURL = resolved
        openIfNeededLocked()
    }

    deinit {
        if let db { sqlite3_close(db) }
    }

    private func openIfNeededLocked() {
        if db != nil { return }
        try? FileManager.default.createDirectory(at: databaseURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        var handle: OpaquePointer?
        let flags = SQLITE_OPEN_CREATE | SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX
        guard sqlite3_open_v2(databaseURL.path, &handle, flags, nil) == SQLITE_OK, let handle else {
            if let handle { sqlite3_close(handle) }
            return
        }
        db = handle
        execLocked("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS memory_items (
                id TEXT PRIMARY KEY,
                persona_id TEXT NOT NULL,
                scope TEXT NOT NULL,
                source TEXT NOT NULL,
                content TEXT NOT NULL,
                importance REAL DEFAULT 1.0,
                created_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_memory_scope ON memory_items(scope, persona_id);
            CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(id UNINDEXED, tokens);
            CREATE TABLE IF NOT EXISTS life_logs (id TEXT PRIMARY KEY, persona_id TEXT NOT NULL, category TEXT NOT NULL, detail TEXT NOT NULL, created_at INTEGER NOT NULL);
            CREATE INDEX IF NOT EXISTS idx_life_logs ON life_logs(persona_id, created_at);
            CREATE TABLE IF NOT EXISTS pending_proactive (id TEXT PRIMARY KEY, persona_id TEXT NOT NULL, character_name TEXT NOT NULL, content TEXT NOT NULL, fire_at INTEGER NOT NULL, consumed INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
            """)
    }

    func withLockedDB<T>(_ body: (OpaquePointer) -> T) -> T? {
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return nil }
        return body(db)
    }

    @discardableResult
    private func execLocked(_ sql: String) -> Bool {
        guard let db else { return false }
        return sqlite3_exec(db, sql, nil, nil, nil) == SQLITE_OK
    }

    static func bindText(_ stmt: OpaquePointer?, _ index: Int32, _ value: String) {
        _ = value.withCString { sqlite3_bind_text(stmt, index, $0, -1, transient) }
    }

    static func colText(_ stmt: OpaquePointer?, _ index: Int32) -> String {
        sqlite3_column_text(stmt, index).map { String(cString: $0) } ?? ""
    }

    static func normalizePersonaID(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let stripped = trimmed.hasPrefix("qiban_") ? String(trimmed.dropFirst(6)) : trimmed
        return String(stripped.prefix(120))
    }

    static func normalizeScope(_ raw: String) -> String {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if s == "global" || s == "private" { return s }
        if s.hasPrefix("group:"), s.count > 6, s.count <= 120 { return s }
        return "private"
    }

    /// Segment CJK / JA / EN text into whitespace-delimited tokens for FTS5 indexing & search.
    static func tokenize(_ text: String) -> [String] {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }
        let cf = trimmed as CFString
        let locale = Locale(identifier: "zh_Hans_CN") as CFLocale
        guard let tok = CFStringTokenizerCreate(kCFAllocatorDefault, cf, CFRangeMake(0, CFStringGetLength(cf)), kCFStringTokenizerUnitWord, locale) else { return [] }
        var out: [String] = []
        while CFStringTokenizerAdvanceToNextToken(tok) != [] {
            let r = CFStringTokenizerGetCurrentTokenRange(tok)
            guard r.length > 0, let sub = CFStringCreateWithSubstring(kCFAllocatorDefault, cf, r) as String? else { continue }
            let clean = String(sub.lowercased().unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) })
            if !clean.isEmpty { out.append(clean) }
        }
        return out
    }

    func count() -> Int {
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return 0 }
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, "SELECT COUNT(*) FROM memory_items;", -1, &stmt, nil) == SQLITE_OK else { return 0 }
        defer { sqlite3_finalize(stmt) }
        return sqlite3_step(stmt) == SQLITE_ROW ? Int(sqlite3_column_int64(stmt, 0)) : 0
    }

    func upsert(id: String, personaID: String, scope: String, source: String, content: String, importance: Double = 1.0, createdAt: Int64 = Int64(Date().timeIntervalSince1970)) {
        let cleanID = String(id.trimmingCharacters(in: .whitespacesAndNewlines).prefix(160))
        let cleanContent = String(content.trimmingCharacters(in: .whitespacesAndNewlines).prefix(4000))
        guard !cleanID.isEmpty, !cleanContent.isEmpty else { return }
        let tokens = Self.tokenize(cleanContent)
        guard !tokens.isEmpty else { return }
        let normScope = Self.normalizeScope(scope)
        let normPersona = normScope == "global" ? "global" : Self.normalizePersonaID(personaID)
        let normSource = String(source.trimmingCharacters(in: .whitespacesAndNewlines).prefix(32))
        let normImp = importance.isFinite ? max(0.1, min(5.0, importance)) : 1.0
        let ts = createdAt > 0 ? createdAt : Int64(Date().timeIntervalSince1970)
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return }
        _ = execLocked("BEGIN IMMEDIATE;")
        var s1: OpaquePointer?, s2: OpaquePointer?, s3: OpaquePointer?
        defer { sqlite3_finalize(s1); sqlite3_finalize(s2); sqlite3_finalize(s3) }
        let q1 = "INSERT OR REPLACE INTO memory_items(id,persona_id,scope,source,content,importance,created_at) VALUES(?,?,?,?,?,?,?);"
        let q2 = "DELETE FROM memory_fts WHERE id = ?;"
        let q3 = "INSERT INTO memory_fts(id,tokens) VALUES(?,?);"
        guard sqlite3_prepare_v2(db, q1, -1, &s1, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, q2, -1, &s2, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, q3, -1, &s3, nil) == SQLITE_OK else {
            _ = execLocked("ROLLBACK;"); return
        }
        Self.bindText(s1, 1, cleanID); Self.bindText(s1, 2, normPersona); Self.bindText(s1, 3, normScope)
        Self.bindText(s1, 4, normSource.isEmpty ? "memory" : normSource); Self.bindText(s1, 5, cleanContent)
        sqlite3_bind_double(s1, 6, normImp); sqlite3_bind_int64(s1, 7, ts)
        Self.bindText(s2, 1, cleanID)
        Self.bindText(s3, 1, cleanID); Self.bindText(s3, 2, tokens.joined(separator: " "))
        if sqlite3_step(s1) == SQLITE_DONE, sqlite3_step(s2) == SQLITE_DONE, sqlite3_step(s3) == SQLITE_DONE {
            _ = execLocked("COMMIT;")
        } else {
            _ = execLocked("ROLLBACK;")
        }
    }

    func upsertLines(_ text: String, personaID: String, scope: String = "private", source: String = "memory", importance: Double = 1.0, createdAt: Int64 = Int64(Date().timeIntervalSince1970)) {
        let lines = text.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        let key = Self.normalizePersonaID(personaID), normScope = Self.normalizeScope(scope)
        lock.lock()
        openIfNeededLocked()
        if let db {
            var d1: OpaquePointer?, d2: OpaquePointer?
            if sqlite3_prepare_v2(db, "DELETE FROM memory_fts WHERE id IN (SELECT id FROM memory_items WHERE persona_id=? AND scope=? AND source=?);", -1, &d1, nil) == SQLITE_OK,
               sqlite3_prepare_v2(db, "DELETE FROM memory_items WHERE persona_id=? AND scope=? AND source=?;", -1, &d2, nil) == SQLITE_OK {
                for s in [d1, d2] { Self.bindText(s, 1, key); Self.bindText(s, 2, normScope); Self.bindText(s, 3, source); _ = sqlite3_step(s) }
            }
            sqlite3_finalize(d1); sqlite3_finalize(d2)
        }
        lock.unlock()
        for (idx, line) in lines.prefix(200).enumerated() {
            upsert(id: "\(source):\(key):\(idx)", personaID: key, scope: normScope, source: source, content: line, importance: importance, createdAt: createdAt)
        }
    }

    func logLife(id: String = UUID().uuidString, personaID: String, category: String, detail: String, createdAt: Int64 = Int64(Date().timeIntervalSince1970)) {
        let cat = String(category.trimmingCharacters(in: .whitespacesAndNewlines).prefix(32))
        let body = String(detail.trimmingCharacters(in: .whitespacesAndNewlines).prefix(240))
        guard !cat.isEmpty, !body.isEmpty else { return }
        let pid = Self.normalizePersonaID(personaID.isEmpty ? "global" : personaID)
        let ts = createdAt > 0 ? createdAt : Int64(Date().timeIntervalSince1970)
        _ = withLockedDB { db in
            var stmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, "INSERT OR REPLACE INTO life_logs(id,persona_id,category,detail,created_at) VALUES(?,?,?,?,?);", -1, &stmt, nil) == SQLITE_OK else { return }
            defer { sqlite3_finalize(stmt) }
            Self.bindText(stmt, 1, String(id.prefix(120))); Self.bindText(stmt, 2, pid); Self.bindText(stmt, 3, cat); Self.bindText(stmt, 4, body)
            sqlite3_bind_int64(stmt, 5, ts); _ = sqlite3_step(stmt)
        }
    }

    func recentLifeLogs(personaID: String, days: Int = 7, limit: Int = 3, now: Int64 = Int64(Date().timeIntervalSince1970)) -> [LifeLogRecord] {
        let pid = Self.normalizePersonaID(personaID), cutoff = now - Int64(max(1, days) * 86_400), cap = Int32(max(1, min(10, limit)))
        return withLockedDB { db in
            var stmt: OpaquePointer?, out: [LifeLogRecord] = []
            let sql = "SELECT id,persona_id,category,detail,created_at FROM life_logs WHERE created_at >= ?1 AND created_at <= ?2 AND (persona_id = ?3 OR persona_id = 'global') ORDER BY created_at DESC LIMIT ?4;"
            guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return [] }
            defer { sqlite3_finalize(stmt) }
            sqlite3_bind_int64(stmt, 1, cutoff); sqlite3_bind_int64(stmt, 2, now + 300); Self.bindText(stmt, 3, pid); sqlite3_bind_int(stmt, 4, cap)
            while sqlite3_step(stmt) == SQLITE_ROW {
                out.append(LifeLogRecord(id: Self.colText(stmt, 0), personaID: Self.colText(stmt, 1), category: Self.colText(stmt, 2), detail: Self.colText(stmt, 3), createdAt: sqlite3_column_int64(stmt, 4)))
            }
            return out
        } ?? []
    }

    func search(query: String, personaID: String, scope: String = "private", limit: Int = 5, now: Int64 = Int64(Date().timeIntervalSince1970)) -> [MemoryRecord] {
        let qTokens = Array(NSOrderedSet(array: Self.tokenize(query)).compactMap { $0 as? String }.prefix(16))
        guard !qTokens.isEmpty else { return [] }
        let matchExpr = qTokens.map { $0.count >= 2 ? "\"\($0)\"*" : "\"\($0)\"" }.joined(separator: " OR ")
        let normScope = Self.normalizeScope(scope), normPersona = Self.normalizePersonaID(personaID)
        let cap = max(1, min(10, limit))
        let isGroup = normScope.hasPrefix("group:")
        let sql = isGroup
            ? "SELECT m.id,m.persona_id,m.scope,m.source,m.content,m.importance,m.created_at,bm25(memory_fts) FROM memory_fts JOIN memory_items m ON m.id=memory_fts.id WHERE memory_fts MATCH ?1 AND (m.scope='global' OR m.scope=?2) ORDER BY bm25(memory_fts) LIMIT 40;"
            : "SELECT m.id,m.persona_id,m.scope,m.source,m.content,m.importance,m.created_at,bm25(memory_fts) FROM memory_fts JOIN memory_items m ON m.id=memory_fts.id WHERE memory_fts MATCH ?1 AND ((m.scope='global' AND (m.persona_id='global' OR m.persona_id='' OR m.persona_id=?2)) OR (m.scope='private' AND m.persona_id=?2)) ORDER BY bm25(memory_fts) LIMIT 40;"
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return [] }
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return [] }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, matchExpr)
        Self.bindText(stmt, 2, isGroup ? normScope : normPersona)
        var scored: [(MemoryRecord, Double)] = []
        while sqlite3_step(stmt) == SQLITE_ROW {
            let rec = MemoryRecord(
                id: Self.colText(stmt, 0), personaID: Self.colText(stmt, 1), scope: Self.colText(stmt, 2),
                source: Self.colText(stmt, 3), content: Self.colText(stmt, 4),
                importance: sqlite3_column_double(stmt, 5), createdAt: sqlite3_column_int64(stmt, 6)
            )
            let bm25Rel = max(0.05, -sqlite3_column_double(stmt, 7))
            let ageDays = max(0.0, Double(now - rec.createdAt) / 86_400.0)
            let decay = 1.0 / (1.0 + ageDays / 30.0)
            scored.append((rec, bm25Rel * decay * max(0.1, rec.importance)))
        }
        scored.sort { $0.1 > $1.1 }
        var seen = Set<String>(), out: [MemoryRecord] = []
        for (rec, _) in scored {
            let sig = rec.content.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
            if seen.insert(sig).inserted { out.append(rec); if out.count >= cap { break } }
        }
        return out
    }

    func ensureBuilt(archive: LocalArchive, chatState: [String: String]? = nil) {
        if count() == 0 { rebuild(archive: archive, chatState: chatState) }
    }

    func rebuild(archive: LocalArchive, chatState: [String: String]? = nil) {
        lock.lock(); openIfNeededLocked(); _ = execLocked("DELETE FROM memory_items; DELETE FROM memory_fts;"); lock.unlock()
        let activePersona = archive.personaSessionKey ?? archive.settings.personas?.defaultCardID?.uuidString ?? "default"
        func indexConv(_ memories: String, _ diary: [JournalEntry], personaID: String, prefix: String) {
            if !memories.isEmpty { upsertLines(memories, personaID: personaID, scope: "private", source: prefix + "memory", importance: 1.2) }
            for entry in diary {
                upsert(id: "diary:\(entry.id.uuidString)", personaID: personaID, scope: "private", source: "diary", content: entry.text, importance: 1.0, createdAt: Int64(entry.createdAt.timeIntervalSince1970))
            }
        }
        for (key, conv) in archive.personaConversations ?? [:] { indexConv(conv.memories, conv.diary, personaID: key, prefix: "") }
        indexConv(archive.memories, archive.diary, personaID: activePersona, prefix: "")
        let ownerBySession = Dictionary((archive.conversationSessions ?? []).map { ($0.id, $0.personaKey) }, uniquingKeysWith: { _, latest in latest })
        for (sid, conv) in archive.sessionHistories ?? [:] { indexConv(conv.memories, conv.diary, personaID: ownerBySession[sid] ?? activePersona, prefix: "sess:\(sid):") }
        let state = chatState ?? (try? ChatModuleLibrary().state()) ?? [:]
        guard let rawMem = state["fritia_qiban_structured_memory_v1"],
              let list = (try? JSONSerialization.jsonObject(with: Data(rawMem.utf8))) as? [[String: Any]] else { return }
        for item in list where (item["enabled"] as? Bool) != false {
            guard let id = item["id"] as? String, let content = item["content"] as? String else { continue }
            let rawScope = (item["scope"] as? String ?? "global").trimmingCharacters(in: .whitespacesAndNewlines)
            let isGlobal = rawScope.isEmpty || rawScope == "global" || rawScope == "all"
            let scope = isGlobal ? "global" : (rawScope.hasPrefix("group:") ? rawScope : "private")
            let personaID = isGlobal ? "global" : (rawScope.hasPrefix("group:") ? "" : Self.normalizePersonaID(rawScope))
            let weight = (item["weight"] as? NSNumber)?.doubleValue ?? 60.0
            let createdMs = (item["createdAt"] as? NSNumber)?.doubleValue ?? (Date().timeIntervalSince1970 * 1000.0)
            let title = (item["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let text = title.isEmpty || content.hasPrefix(title) ? content : "\(title)：\(content)"
            upsert(id: "chat:\(id)", personaID: personaID, scope: scope, source: "chat", content: text, importance: max(0.2, min(2.0, weight / 50.0)), createdAt: Int64(createdMs / 1000.0))
        }
    }
}

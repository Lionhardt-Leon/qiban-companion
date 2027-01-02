import Foundation
import SQLite3

struct MemoryRecord: Equatable, Sendable {
    let id: String
    let personaID: String
    let scope: String
    let source: String
    let content: String
    let importance: Double
    let createdAt: Int64
}

struct LifeLogRecord: Equatable, Sendable {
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
    let ioQueue = DispatchQueue(label: "qiban.memory.sqlite.io", qos: .userInitiated)
    private let observerLock = NSLock()
    private var offMainObserver: (@Sendable (String, Bool) -> Void)?
    private var db: OpaquePointer?
    private var closed = false
    var walCheckpointer: UnifiedMemoryWalCheckpointer?
    let databaseURL: URL

    init(url: URL? = nil, notificationCenter: NotificationCenter = .default, walPassiveThresholdBytes: Int = UnifiedMemoryWalCheckpointer.defaultPassiveThresholdBytes) {
        let resolved = url ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(AppIdentity.storageNamespace, isDirectory: true)
            .appendingPathComponent("UnifiedMemoryIndex", isDirectory: true)
            .appendingPathComponent("memory.sqlite3")
        self.databaseURL = resolved
        self.walCheckpointer = makeWalCheckpointer(notificationCenter: notificationCenter, passiveThresholdBytes: walPassiveThresholdBytes)
    }

    deinit {
        if let closing = detachDatabaseHandle() {
            let cp = walCheckpointer
            DispatchQueue.global(qos: .utility).async {
                cp?.closeHandleOnBackgroundQueue(closing)
            }
        } else {
            walCheckpointer?.invalidateObservers()
        }
    }

    func setOffMainObserverForTesting(_ observer: (@Sendable (String, Bool) -> Void)?) {
        observerLock.lock()
        offMainObserver = observer
        observerLock.unlock()
    }

    func recordOffMainExecution(_ operation: String) {
        observerLock.lock()
        let observer = offMainObserver
        observerLock.unlock()
        observer?(operation, Thread.isMainThread)
    }

    func detachDatabaseHandle() -> OpaquePointer? {
        lock.lock()
        defer { lock.unlock() }
        closed = true
        let closing = db
        db = nil
        return closing
    }

    func withExistingLockedDB<T>(_ body: (OpaquePointer) -> T) -> T? {
        lock.lock()
        defer { lock.unlock() }
        guard let db else { return nil }
        return body(db)
    }

    @discardableResult
    private func commitAndMaintainLocked() -> Bool {
        let ok = execLocked("COMMIT;")
        if ok {
            walCheckpointer?.schedulePassiveIfNeeded(walBytes: storageBytes().walBytes)
        } else {
            _ = execLocked("ROLLBACK;")
        }
        return ok
    }

    private func openIfNeededLocked() {
        guard !closed, db == nil else { return }
        try? FileManager.default.createDirectory(at: databaseURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        var handle: OpaquePointer?
        let flags = SQLITE_OPEN_CREATE | SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX
        guard sqlite3_open_v2(databaseURL.path, &handle, flags, nil) == SQLITE_OK, let handle else {
            if let handle { sqlite3_close(handle) }
            return
        }
        db = handle
        sqlite3_busy_timeout(handle, UnifiedMemoryWalCheckpointer.defaultBusyTimeoutMs)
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
        if s.hasPrefix("rpg:"), s.count > 4, s.count <= 120 { return s }
        return "private"
    }

    private static let singleCharCjkStopWords: Set<String> = [
        "的", "了", "吗", "呢", "啊", "吧", "哦", "呀", "嘛", "嗯", "哈",
        "我", "你", "他", "她", "它", "这", "那", "是", "在", "有", "和",
        "与", "就", "都", "也", "很", "太", "真", "不", "着", "过", "得", "地"
    ]

    private static func isCjkWord(_ s: String) -> Bool {
        !s.isEmpty && s.unicodeScalars.allSatisfy { v in
            (0x4E00...0x9FFF).contains(v.value) || (0x3400...0x4DBF).contains(v.value)
        }
    }

    /// Segment CJK / JA / EN text into whitespace-delimited tokens for FTS5 indexing & search.
    /// Augments CFStringTokenizer output with CJK bigrams for out-of-lexicon 1-char CJK runs
    /// (e.g. "抹茶千层") and 3+ char CJK compounds so short domain phrases always recall reliably.
    static func tokenize(_ text: String) -> [String] {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }
        let cf = trimmed as CFString
        let locale = Locale(identifier: "zh_Hans_CN") as CFLocale
        guard let tok = CFStringTokenizerCreate(kCFAllocatorDefault, cf, CFRangeMake(0, CFStringGetLength(cf)), kCFStringTokenizerUnitWord, locale) else { return [] }
        var out: [String] = []
        var seen = Set<String>()
        var extraBigrams: [String] = []
        var prevSingle: String? = nil
        var prevEnd: CFIndex = -1
        while CFStringTokenizerAdvanceToNextToken(tok) != [] {
            let r = CFStringTokenizerGetCurrentTokenRange(tok)
            guard r.length > 0, let sub = CFStringCreateWithSubstring(kCFAllocatorDefault, cf, r) as String? else { continue }
            let clean = String(sub.lowercased().unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) })
            if clean.isEmpty {
                prevSingle = nil
                prevEnd = -1
                continue
            }
            out.append(clean)
            seen.insert(clean)
            let cjk = isCjkWord(clean)
            if cjk && clean.count == 1 && !singleCharCjkStopWords.contains(clean) {
                if let prev = prevSingle, r.location == prevEnd {
                    extraBigrams.append(prev + clean)
                }
                prevSingle = clean
                prevEnd = r.location + r.length
            } else {
                prevSingle = nil
                prevEnd = -1
                if cjk && clean.count >= 3 {
                    let chars = Array(clean)
                    for i in 0..<(chars.count - 1) {
                        extraBigrams.append(String(chars[i]) + String(chars[i + 1]))
                    }
                }
            }
        }
        for bg in extraBigrams where !seen.contains(bg) {
            seen.insert(bg)
            out.append(bg)
        }
        return out
    }

    private static let searchStopWords: Set<String> = [
        "什么", "怎么", "为什么", "这个", "那个", "这些", "那些", "我们", "你们", "他们", "她们", "它们",
        "自己", "大家", "这里", "那里", "现在", "今天", "刚才", "一下", "一点", "一些", "已经", "可以",
        "没有", "不是", "就是", "还是", "或者", "因为", "所以", "如果", "虽然", "但是", "然后", "不过",
        "其实", "应该", "可能", "觉得", "知道", "记得", "时候", "东西", "事情", "这样", "那样", "非常",
        "真的", "有点", "比较", "一起", "一直", "这么", "那么", "是不是", "有没有", "好不好", "怎么样",
        "你好", "您好", "谢谢", "再见", "好的", "嗯嗯", "哈哈", "呵呵", "呜呜", "啊啊",
        "the", "and", "for", "that", "this", "with", "from", "have", "has", "had", "was", "were",
        "are", "been", "being", "will", "would", "could", "should", "can", "may", "might", "not",
        "but", "you", "your", "yours", "they", "them", "their", "she", "her", "his", "him", "its",
        "our", "ours", "who", "what", "when", "where", "why", "how", "all", "any", "some", "more",
        "very", "just", "than", "then", "now", "here", "there", "also", "too", "about", "into",
        "out", "off", "over", "under", "again", "only", "own", "same", "such", "or", "in", "on",
        "at", "to", "of", "is", "it", "be", "as", "by", "an", "do", "no", "so", "up", "if", "me",
        "my", "we", "he", "hi", "ok", "yes", "hello", "thanks", "please", "near"
    ]

    private static func isAsciiOnly(_ s: String) -> Bool {
        s.unicodeScalars.allSatisfy { $0.isASCII }
    }

    private func countLocked() -> Int {
        guard let db else { return 0 }
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, "SELECT COUNT(*) FROM memory_items;", -1, &stmt, nil) == SQLITE_OK else { return 0 }
        defer { sqlite3_finalize(stmt) }
        return sqlite3_step(stmt) == SQLITE_ROW ? Int(sqlite3_column_int64(stmt, 0)) : 0
    }

    func count() -> Int {
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        return countLocked()
    }

    func storageBytes() -> (dbBytes: Int, walBytes: Int, shmBytes: Int) {
        let sizeOf: (URL) -> Int = { (try? $0.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0 }
        let walURL = URL(fileURLWithPath: databaseURL.path + "-wal")
        let shmURL = URL(fileURLWithPath: databaseURL.path + "-shm")
        return (sizeOf(databaseURL), sizeOf(walURL), sizeOf(shmURL))
    }

    @discardableResult
    func upsert(id: String, personaID: String, scope: String, source: String, content: String, importance: Double = 1.0, createdAt: Int64 = Int64(Date().timeIntervalSince1970)) -> Bool {
        let cleanID = String(id.trimmingCharacters(in: .whitespacesAndNewlines).prefix(160))
        let cleanContent = String(content.trimmingCharacters(in: .whitespacesAndNewlines).prefix(4000))
        guard !cleanID.isEmpty, !cleanContent.isEmpty else { return true }
        let tokens = Self.tokenize(cleanContent)
        guard !tokens.isEmpty else { return true }
        let normScope = Self.normalizeScope(scope)
        let isRpg = normScope.hasPrefix("rpg:")
        let finalID = isRpg
            ? (cleanID.hasPrefix("\(normScope):") ? cleanID : String("\(normScope):\(cleanID)".prefix(160)))
            : cleanID
        let normPersona = isRpg ? "" : (normScope == "global" ? "global" : Self.normalizePersonaID(personaID))
        let normSource = isRpg ? "rpg" : String(source.trimmingCharacters(in: .whitespacesAndNewlines).prefix(32))
        let normImp = importance.isFinite ? max(0.1, min(5.0, importance)) : 1.0
        let ts = createdAt > 0 ? createdAt : Int64(Date().timeIntervalSince1970)
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return false }
        guard execLocked("BEGIN IMMEDIATE;") else { return false }
        var s1: OpaquePointer?, s2: OpaquePointer?, s3: OpaquePointer?
        defer { sqlite3_finalize(s1); sqlite3_finalize(s2); sqlite3_finalize(s3) }
        let q1 = "INSERT OR REPLACE INTO memory_items(id,persona_id,scope,source,content,importance,created_at) VALUES(?,?,?,?,?,?,?);"
        let q2 = "DELETE FROM memory_fts WHERE id = ?;"
        let q3 = "INSERT INTO memory_fts(id,tokens) VALUES(?,?);"
        guard sqlite3_prepare_v2(db, q1, -1, &s1, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, q2, -1, &s2, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, q3, -1, &s3, nil) == SQLITE_OK else {
            _ = execLocked("ROLLBACK;")
            return false
        }
        Self.bindText(s1, 1, finalID); Self.bindText(s1, 2, normPersona); Self.bindText(s1, 3, normScope)
        Self.bindText(s1, 4, normSource.isEmpty ? "memory" : normSource); Self.bindText(s1, 5, cleanContent)
        sqlite3_bind_double(s1, 6, normImp); sqlite3_bind_int64(s1, 7, ts)
        Self.bindText(s2, 1, finalID)
        Self.bindText(s3, 1, finalID); Self.bindText(s3, 2, tokens.joined(separator: " "))
        if sqlite3_step(s1) == SQLITE_DONE, sqlite3_step(s2) == SQLITE_DONE, sqlite3_step(s3) == SQLITE_DONE {
            return commitAndMaintainLocked()
        } else {
            _ = execLocked("ROLLBACK;")
            return false
        }
    }

    @discardableResult
    func delete(id: String) -> Bool {
        let cleanID = String(id.trimmingCharacters(in: .whitespacesAndNewlines).prefix(160))
        guard !cleanID.isEmpty else { return true }
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return false }
        guard execLocked("BEGIN IMMEDIATE;") else { return false }
        var d1: OpaquePointer?, d2: OpaquePointer?
        defer { sqlite3_finalize(d1); sqlite3_finalize(d2) }
        guard sqlite3_prepare_v2(db, "DELETE FROM memory_fts WHERE id = ?;", -1, &d1, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, "DELETE FROM memory_items WHERE id = ?;", -1, &d2, nil) == SQLITE_OK else {
            _ = execLocked("ROLLBACK;")
            return false
        }
        Self.bindText(d1, 1, cleanID)
        Self.bindText(d2, 1, cleanID)
        if sqlite3_step(d1) == SQLITE_DONE, sqlite3_step(d2) == SQLITE_DONE {
            return commitAndMaintainLocked()
        } else {
            _ = execLocked("ROLLBACK;")
            return false
        }
    }

    @discardableResult
    func deleteScope(_ rawScope: String) -> Int {
        deleteScopeChecked(rawScope) ?? 0
    }

    func deleteScopeChecked(_ rawScope: String) -> Int? {
        let s = rawScope.trimmingCharacters(in: .whitespacesAndNewlines)
        guard s.hasPrefix("rpg:"), s.count > 4, s.count <= 120 else { return 0 }
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return nil }
        guard execLocked("BEGIN IMMEDIATE;") else { return nil }
        var d1: OpaquePointer?, d2: OpaquePointer?
        defer { sqlite3_finalize(d1); sqlite3_finalize(d2) }
        guard sqlite3_prepare_v2(db, "DELETE FROM memory_fts WHERE id IN (SELECT id FROM memory_items WHERE scope = ?);", -1, &d1, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, "DELETE FROM memory_items WHERE scope = ?;", -1, &d2, nil) == SQLITE_OK else {
            _ = execLocked("ROLLBACK;")
            return nil
        }
        Self.bindText(d1, 1, s)
        Self.bindText(d2, 1, s)
        if sqlite3_step(d1) == SQLITE_DONE, sqlite3_step(d2) == SQLITE_DONE {
            let deleted = Int(sqlite3_changes(db))
            return commitAndMaintainLocked() ? deleted : nil
        } else {
            _ = execLocked("ROLLBACK;")
            return nil
        }
    }

    /// Replace structured chat memories (`source = 'chat'` except `chat:rol_*` rollouts) atomically.
    /// Strictly preserves `chat:rol_*`, `call:*`, `diary:*`, `memory`, and `sess:*` rows.
    @discardableResult
    func replaceChatStructured(items: [MemoryRecord]) -> Bool {
        struct Prepared {
            let id: String, personaID: String, scope: String, source: String
            let content: String, importance: Double, createdAt: Int64, tokens: String
        }
        var prepared: [Prepared] = []
        let fallbackTS = Int64(Date().timeIntervalSince1970)
        for rec in items.prefix(2000) {
            let cleanID = String(rec.id.trimmingCharacters(in: .whitespacesAndNewlines).prefix(160))
            let cleanContent = String(rec.content.trimmingCharacters(in: .whitespacesAndNewlines).prefix(4000))
            guard !cleanID.isEmpty, !cleanContent.isEmpty else { continue }
            let toks = Self.tokenize(cleanContent)
            guard !toks.isEmpty else { continue }
            let normScope = Self.normalizeScope(rec.scope)
            guard !normScope.hasPrefix("rpg:") else { continue }
            let normPersona = normScope == "global" ? "global" : Self.normalizePersonaID(rec.personaID)
            let normImp = rec.importance.isFinite ? max(0.1, min(5.0, rec.importance)) : 1.0
            let ts = rec.createdAt > 0 ? rec.createdAt : fallbackTS
            prepared.append(Prepared(
                id: cleanID, personaID: normPersona, scope: normScope, source: "chat",
                content: cleanContent, importance: normImp, createdAt: ts, tokens: toks.joined(separator: " ")
            ))
        }
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return false }
        guard execLocked("BEGIN IMMEDIATE;") else { return false }
        let delFts = "DELETE FROM memory_fts WHERE id IN (SELECT id FROM memory_items WHERE source = 'chat' AND id NOT LIKE 'chat:rol\\_%' ESCAPE '\\');"
        let delItems = "DELETE FROM memory_items WHERE source = 'chat' AND id NOT LIKE 'chat:rol\\_%' ESCAPE '\\';"
        guard execLocked(delFts), execLocked(delItems) else {
            _ = execLocked("ROLLBACK;")
            return false
        }
        if prepared.isEmpty {
            return commitAndMaintainLocked()
        }
        var s1: OpaquePointer?, s2: OpaquePointer?, s3: OpaquePointer?
        defer { sqlite3_finalize(s1); sqlite3_finalize(s2); sqlite3_finalize(s3) }
        let q1 = "INSERT OR REPLACE INTO memory_items(id,persona_id,scope,source,content,importance,created_at) VALUES(?,?,?,?,?,?,?);"
        let q2 = "DELETE FROM memory_fts WHERE id = ?;"
        let q3 = "INSERT INTO memory_fts(id,tokens) VALUES(?,?);"
        guard sqlite3_prepare_v2(db, q1, -1, &s1, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, q2, -1, &s2, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, q3, -1, &s3, nil) == SQLITE_OK else {
            _ = execLocked("ROLLBACK;")
            return false
        }
        for p in prepared {
            _ = sqlite3_reset(s1); _ = sqlite3_clear_bindings(s1)
            _ = sqlite3_reset(s2); _ = sqlite3_clear_bindings(s2)
            _ = sqlite3_reset(s3); _ = sqlite3_clear_bindings(s3)
            Self.bindText(s1, 1, p.id); Self.bindText(s1, 2, p.personaID); Self.bindText(s1, 3, p.scope)
            Self.bindText(s1, 4, p.source); Self.bindText(s1, 5, p.content)
            sqlite3_bind_double(s1, 6, p.importance); sqlite3_bind_int64(s1, 7, p.createdAt)
            Self.bindText(s2, 1, p.id)
            Self.bindText(s3, 1, p.id); Self.bindText(s3, 2, p.tokens)
            guard sqlite3_step(s1) == SQLITE_DONE, sqlite3_step(s2) == SQLITE_DONE, sqlite3_step(s3) == SQLITE_DONE else {
                _ = execLocked("ROLLBACK;")
                return false
            }
        }
        return commitAndMaintainLocked()
    }

    @discardableResult
    func upsertLines(_ text: String, personaID: String, scope: String = "private", source: String = "memory", importance: Double = 1.0, createdAt: Int64 = Int64(Date().timeIntervalSince1970)) -> Bool {
        let lines = text.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        let key = Self.normalizePersonaID(personaID), normScope = Self.normalizeScope(scope)
        lock.lock()
        openIfNeededLocked()
        let ok = db.map { UnifiedMemoryBatchOps.replaceLinesAtomic(db: $0, lines: lines, personaKey: key, scope: normScope, source: source, importance: importance, createdAt: createdAt) } ?? false
        lock.unlock()
        if ok { walCheckpointer?.schedulePassiveIfNeeded(walBytes: storageBytes().walBytes) }
        return ok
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
        walCheckpointer?.schedulePassiveIfNeeded(walBytes: storageBytes().walBytes)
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
        let filtered = Self.tokenize(query).filter { $0.count >= 2 && !Self.searchStopWords.contains($0) }
        let qTokens = Array(NSOrderedSet(array: filtered).compactMap { $0 as? String }.prefix(12))
        guard !qTokens.isEmpty else { return [] }
        let matchExpr = qTokens.map { (!Self.isAsciiOnly($0) || $0.count >= 3) ? "\"\($0)\"*" : "\"\($0)\"" }.joined(separator: " OR ")
        let normScope = Self.normalizeScope(scope), normPersona = Self.normalizePersonaID(personaID)
        let cap = max(1, min(10, limit))
        let isGroup = normScope.hasPrefix("group:")
        let isRpg = normScope.hasPrefix("rpg:")
        let sql: String
        if isRpg {
            sql = "SELECT m.id,m.persona_id,m.scope,m.source,m.content,m.importance,m.created_at,bm25(memory_fts),memory_fts.tokens FROM memory_fts JOIN memory_items m ON m.id=memory_fts.id WHERE memory_fts MATCH ?1 AND m.scope=?2 ORDER BY bm25(memory_fts) LIMIT 40;"
        } else if isGroup {
            sql = "SELECT m.id,m.persona_id,m.scope,m.source,m.content,m.importance,m.created_at,bm25(memory_fts),memory_fts.tokens FROM memory_fts JOIN memory_items m ON m.id=memory_fts.id WHERE memory_fts MATCH ?1 AND (m.scope='global' OR m.scope=?2) ORDER BY bm25(memory_fts) LIMIT 40;"
        } else {
            sql = "SELECT m.id,m.persona_id,m.scope,m.source,m.content,m.importance,m.created_at,bm25(memory_fts),memory_fts.tokens FROM memory_fts JOIN memory_items m ON m.id=memory_fts.id WHERE memory_fts MATCH ?1 AND ((m.scope='global' AND (m.persona_id='global' OR m.persona_id='' OR m.persona_id=?2)) OR (m.scope='private' AND m.persona_id=?2)) ORDER BY bm25(memory_fts) LIMIT 40;"
        }
        lock.lock(); defer { lock.unlock() }
        openIfNeededLocked()
        guard let db else { return [] }
        let totalDocs = countLocked()
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return [] }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, matchExpr)
        Self.bindText(stmt, 2, (isGroup || isRpg) ? normScope : normPersona)
        var scored: [(MemoryRecord, Double)] = []
        while sqlite3_step(stmt) == SQLITE_ROW {
            let rec = MemoryRecord(
                id: Self.colText(stmt, 0), personaID: Self.colText(stmt, 1), scope: Self.colText(stmt, 2),
                source: Self.colText(stmt, 3), content: Self.colText(stmt, 4),
                importance: sqlite3_column_double(stmt, 5), createdAt: sqlite3_column_int64(stmt, 6)
            )
            let rawBM25 = max(0.0, -sqlite3_column_double(stmt, 7))
            let docTokens = Self.colText(stmt, 8).split(separator: " ").map(String.init)
            var matchedTerms = 0
            for qt in qTokens {
                let prefixOK = !Self.isAsciiOnly(qt) || qt.count >= 3
                if docTokens.contains(where: { prefixOK ? $0.hasPrefix(qt) : $0 == qt }) {
                    matchedTerms += 1
                }
            }
            guard matchedTerms >= 1 else { continue }
            if totalDocs > 10 {
                if rawBM25 < 0.35 { continue }
                if qTokens.count >= 3 && matchedTerms < 2 && rawBM25 < 1.2 { continue }
            } else if qTokens.count >= 3 && rawBM25 > 0.001 && matchedTerms < 2 && rawBM25 < 0.6 {
                continue
            }
            let bm25Rel = max(0.05, rawBM25)
            let coverageBoost = 1.0 + 0.35 * Double(matchedTerms - 1)
            let ageDays = max(0.0, Double(now - rec.createdAt) / 86_400.0)
            let decay = 1.0 / (1.0 + ageDays / 30.0)
            scored.append((rec, bm25Rel * coverageBoost * decay * max(0.1, rec.importance)))
        }
        scored.sort { $0.1 > $1.1 }
        let minScore = (totalDocs > 10 && qTokens.count >= 2) ? ((scored.first?.1 ?? 0.0) * 0.15) : 0.0
        var seen = Set<String>(), out: [MemoryRecord] = []
        for (rec, score) in scored {
            if score < minScore { break }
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
        if let rawMem = state["fritia_qiban_structured_memory_v1"],
           let list = (try? JSONSerialization.jsonObject(with: Data(rawMem.utf8))) as? [[String: Any]] {
            for item in list where (item["enabled"] as? Bool) != false {
                guard let id = item["id"] as? String, let content = item["content"] as? String else { continue }
                let rawScope = (item["scope"] as? String ?? "global").trimmingCharacters(in: .whitespacesAndNewlines)
                if rawScope.hasPrefix("rpg:") { continue }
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
        if let rawRpg = state["fritia_qiban_rpg_store_v1"],
           let rpgObj = (try? JSONSerialization.jsonObject(with: Data(rawRpg.utf8))) as? [String: Any],
           let campaigns = rpgObj["campaigns"] as? [String: [String: Any]] {
            let nowTS = Int64(Date().timeIntervalSince1970)
            for (campID, camp) in campaigns where !campID.isEmpty {
                let scope = "rpg:\(campID)"
                if let kbs = camp["kbEntries"] as? [[String: Any]] {
                    for kb in kbs where (kb["enabled"] as? Bool) != false {
                        guard let kbID = kb["id"] as? String, let content = kb["content"] as? String, !content.isEmpty else { continue }
                        let title = (kb["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        let text = title.isEmpty || content.hasPrefix(title) ? content : "\(title)：\(content)"
                        let weight = (kb["weight"] as? NSNumber)?.doubleValue ?? 75.0
                        let updatedMs = (kb["updatedAt"] as? NSNumber)?.doubleValue ?? (Double(nowTS) * 1000.0)
                        upsert(id: "\(scope):kb_\(kbID)", personaID: "", scope: scope, source: "rpg", content: text, importance: max(0.2, min(2.0, weight / 50.0)), createdAt: Int64(updatedMs / 1000.0))
                    }
                }
                if let wm = camp["worldMemory"] as? [String: Any] {
                    for (k, label) in [("chronicle", "世界编年史"), ("npcs", "NPC人物志"), ("milestones", "关键里程碑与刻痕")] {
                        let body = (wm[k] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !body.isEmpty else { continue }
                        upsert(id: "\(scope):wm_camp_\(k)", personaID: "", scope: scope, source: "rpg", content: "\(label)：\(body)", importance: 1.5, createdAt: nowTS)
                    }
                }
            }
            if let slots = rpgObj["slots"] as? [String: [String: Any]] {
                for (slotID, slot) in slots {
                    guard let campID = slot["campaignId"] as? String, !campID.isEmpty, campaigns[campID] != nil,
                          let wm = slot["worldMemory"] as? [String: Any] else { continue }
                    let scope = "rpg:\(campID)"
                    for (k, label) in [("chronicle", "世界编年史"), ("npcs", "NPC人物志"), ("milestones", "关键里程碑与刻痕")] {
                        let body = (wm[k] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !body.isEmpty else { continue }
                        upsert(id: "\(scope):wm_\(slotID)_\(k)", personaID: "", scope: scope, source: "rpg", content: "\(label)：\(body)", importance: 1.6, createdAt: nowTS)
                    }
                }
            }
        }
    }
}

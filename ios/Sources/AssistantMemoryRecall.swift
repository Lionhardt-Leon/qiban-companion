import Foundation
import SQLite3

/// Layer 2 cross-session SQLite FTS5 history recall & loopback API routing for `AssistantMemoryStore`.
/// Reads `chat-store.sqlite3` read-only and indexes ONLY `mode = 'assistant' AND conv_type = 'private'`.
extension AssistantMemoryStore {
    private static let dayMs: Int64 = 86_400_000
    private static let recallStopWords: Set<String> = [
        "什么", "怎么", "为什么", "这个", "那个", "我们", "你们", "他们", "现在", "今天",
        "刚才", "一下", "一点", "已经", "可以", "没有", "不是", "就是", "还是", "或者",
        "the", "and", "for", "that", "this", "with", "from", "have", "was", "were", "are"
    ]

    private struct RawDoc {
        let convId, msgId, role, title, text: String
        let createdAtMs: Int64
        let rawBm25: Double
    }

    func recallHistory(
        query: String,
        daysAgo: Int? = nil,
        fromMs: Int64? = nil,
        toMs: Int64? = nil,
        excludeSessionId: String? = nil,
        limit: Int = 5
    ) -> AssistantRecallResponse {
        let t0 = DispatchTime.now().uptimeNanoseconds
        let tokens = Self.extractRecallTokens(query.trimmingCharacters(in: .whitespacesAndNewlines))
        let now = nowMs()
        let dayBound: Int64 = (daysAgo ?? 0) > 0 ? now - Int64(daysAgo!) * Self.dayMs : 0
        let resolvedFrom = max(max(Int64(0), fromMs ?? 0), dayBound)
        let resolvedTo: Int64 = (toMs ?? 0) > 0 ? toMs! : Int64.max
        let exclude = (excludeSessionId ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let cap = max(1, min(10, limit))

        let result: (Int, [AssistantRecallHit]) = withLockedDB { db in
            self.syncHistoryFromChatStoreLocked(db)
            let indexed = self.queryCountLocked(db, "SELECT COUNT(*) FROM assistant_history_docs;")
            let matchExpr = Self.buildFts5MatchExpr(tokens)
            guard !tokens.isEmpty, !matchExpr.isEmpty else { return (indexed, []) }
            let sql = "SELECT d.conv_id, d.msg_id, d.role, d.session_title, d.created_at_ms, d.text_content, bm25(assistant_history_fts) "
                + "FROM assistant_history_fts JOIN assistant_history_docs d ON d.doc_id = assistant_history_fts.rowid "
                + "WHERE assistant_history_fts MATCH ?1 AND d.created_at_ms >= ?2 AND d.created_at_ms <= ?3 AND d.conv_id != ?4 "
                + "ORDER BY bm25(assistant_history_fts) LIMIT 160;"
            var stmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return (indexed, []) }
            defer { sqlite3_finalize(stmt) }
            Self.bindText(stmt, 1, matchExpr)
            sqlite3_bind_int64(stmt, 2, resolvedFrom)
            sqlite3_bind_int64(stmt, 3, resolvedTo)
            Self.bindText(stmt, 4, exclude)
            var docs: [RawDoc] = []
            while sqlite3_step(stmt) == SQLITE_ROW {
                docs.append(RawDoc(
                    convId: Self.colText(stmt, 0), msgId: Self.colText(stmt, 1), role: Self.colText(stmt, 2),
                    title: Self.colText(stmt, 3), text: Self.colText(stmt, 5),
                    createdAtMs: sqlite3_column_int64(stmt, 4), rawBm25: max(0.0, -sqlite3_column_double(stmt, 6))
                ))
            }
            return (indexed, Self.rankHits(docs: docs, tokens: tokens, nowMs: now, limit: cap))
        } ?? (0, [])

        let elapsedMs = (Double(DispatchTime.now().uptimeNanoseconds - t0) / 10_000.0).rounded() / 100.0
        return AssistantRecallResponse(engine: "fts5", elapsedMs: elapsedMs, indexedMessages: result.0, hits: result.1)
    }

    func syncHistoryFromChatStoreLocked(_ db: OpaquePointer) {
        guard FileManager.default.fileExists(atPath: chatStoreURL.path) else {
            pruneDisallowedLocked(db, allowed: [])
            return
        }
        var chatDB: OpaquePointer?
        var stmt: OpaquePointer?
        let querySQL = "SELECT conv_id, title FROM chat_conversations WHERE mode = 'assistant' AND conv_type = 'private';"
        let openedRO = sqlite3_open_v2(chatStoreURL.path, &chatDB, SQLITE_OPEN_READONLY, nil) == SQLITE_OK
        if openedRO, let ro = chatDB { sqlite3_busy_timeout(ro, 3000) }
        var prepared = openedRO && chatDB != nil && sqlite3_prepare_v2(chatDB, querySQL, -1, &stmt, nil) == SQLITE_OK
        if !prepared {
            if let old = chatDB {
                sqlite3_close(old)
                chatDB = nil
            }
            if sqlite3_open_v2(chatStoreURL.path, &chatDB, SQLITE_OPEN_READWRITE, nil) == SQLITE_OK, let rw = chatDB {
                _ = sqlite3_exec(rw, "PRAGMA query_only=ON;", nil, nil, nil)
                prepared = sqlite3_prepare_v2(rw, querySQL, -1, &stmt, nil) == SQLITE_OK
            }
        }
        defer {
            if let stmt { sqlite3_finalize(stmt) }
            if let chatDB { sqlite3_close(chatDB) }
        }
        guard prepared, let chatDB, let stmt else { return }
        var allowed: [String: String] = [:]
        while sqlite3_step(stmt) == SQLITE_ROW {
            allowed[Self.colText(stmt, 0)] = Self.colText(stmt, 1)
        }
        pruneDisallowedLocked(db, allowed: Set(allowed.keys))
        for (convId, title) in allowed {
            syncConversationLocked(db, chatDB: chatDB, convId: convId, title: title)
        }
    }

    private func pruneDisallowedLocked(_ db: OpaquePointer, allowed: Set<String>) {
        var stmt: OpaquePointer?
        var stale: [String] = []
        let sql = "SELECT conv_id FROM assistant_history_convs UNION SELECT DISTINCT conv_id FROM assistant_history_docs;"
        if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
            defer { sqlite3_finalize(stmt) }
            while sqlite3_step(stmt) == SQLITE_ROW {
                let cid = Self.colText(stmt, 0)
                if !allowed.contains(cid) { stale.append(cid) }
            }
        }
        for cid in stale {
            deleteDocsLocked(db, whereClause: "conv_id = ?1", binds: [cid])
            execStepLocked(db, "DELETE FROM assistant_history_convs WHERE conv_id = ?1;", texts: [cid])
        }
    }

    private func syncConversationLocked(_ db: OpaquePointer, chatDB: OpaquePointer, convId: String, title: String) {
        let cur = queryConvStatsLocked(chatDB, sql: "SELECT COUNT(*), COALESCE(MAX(seq), 0), COALESCE(SUM(LENGTH(payload_json)), 0), '' FROM chat_messages WHERE conv_id = ?1;", convId: convId)
        let prev = queryConvStatsLocked(db, sql: "SELECT msg_count, last_seq, payload_bytes, title FROM assistant_history_convs WHERE conv_id = ?1;", convId: convId)
        let sameStats = prev.found && prev.count == cur.count && prev.seq == cur.seq && prev.bytes == cur.bytes
        if sameStats && prev.title == title { return }
        guard sqlite3_exec(db, "BEGIN IMMEDIATE;", nil, nil, nil) == SQLITE_OK else { return }
        if !sameStats {
            let appendOnly = prev.found && cur.seq > prev.seq
            if !appendOnly { deleteDocsLocked(db, whereClause: "conv_id = ?1", binds: [convId]) }
            let added = indexRowsLocked(db, chatDB: chatDB, convId: convId, title: title, afterSeq: appendOnly ? prev.seq : Int64.min)
            if appendOnly && (prev.count + added.rows != cur.count || prev.bytes + added.bytes != cur.bytes) {
                deleteDocsLocked(db, whereClause: "conv_id = ?1", binds: [convId])
                _ = indexRowsLocked(db, chatDB: chatDB, convId: convId, title: title, afterSeq: Int64.min)
            }
        }
        execStepLocked(db, "UPDATE assistant_history_docs SET session_title = ?1 WHERE conv_id = ?2;", texts: [title, convId])
        execStepLocked(db, "INSERT OR REPLACE INTO assistant_history_convs(conv_id, title, msg_count, last_seq, payload_bytes) VALUES(?1, ?2, ?3, ?4, ?5);", texts: [convId, title], ints: [cur.count, cur.seq, cur.bytes])
        if sqlite3_exec(db, "COMMIT;", nil, nil, nil) != SQLITE_OK { _ = sqlite3_exec(db, "ROLLBACK;", nil, nil, nil) }
    }

    private func indexRowsLocked(_ db: OpaquePointer, chatDB: OpaquePointer, convId: String, title: String, afterSeq: Int64) -> (rows: Int64, bytes: Int64) {
        let selSQL = "SELECT msg_id, seq, role, created_at, payload_json, LENGTH(payload_json) FROM chat_messages WHERE conv_id = ?1 AND seq > ?2 ORDER BY seq ASC;"
        let insDocSQL = "INSERT INTO assistant_history_docs(conv_id, msg_id, seq, role, session_title, created_at_ms, text_content) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7);"
        var sel: OpaquePointer?, insDoc: OpaquePointer?, insFts: OpaquePointer?
        defer {
            sqlite3_finalize(sel)
            sqlite3_finalize(insDoc)
            sqlite3_finalize(insFts)
        }
        guard sqlite3_prepare_v2(chatDB, selSQL, -1, &sel, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, insDocSQL, -1, &insDoc, nil) == SQLITE_OK,
              sqlite3_prepare_v2(db, "INSERT INTO assistant_history_fts(rowid, tokens) VALUES(?1, ?2);", -1, &insFts, nil) == SQLITE_OK else {
            return (0, 0)
        }
        Self.bindText(sel, 1, convId)
        sqlite3_bind_int64(sel, 2, afterSeq)
        var rows: Int64 = 0, bytes: Int64 = 0
        while sqlite3_step(sel) == SQLITE_ROW {
            rows += 1
            bytes += sqlite3_column_int64(sel, 5)
            let msgId = Self.colText(sel, 0)
            guard let parsed = Self.parsePayload(Self.colText(sel, 4), rowRole: Self.colText(sel, 2), rowCreatedAt: sqlite3_column_int64(sel, 3)) else { continue }
            let tokens = UnifiedMemoryIndex.tokenize(parsed.text)
            guard !tokens.isEmpty else { continue }
            deleteDocsLocked(db, whereClause: "conv_id = ?1 AND msg_id = ?2", binds: [convId, msgId])
            sqlite3_reset(insDoc)
            sqlite3_clear_bindings(insDoc)
            Self.bindText(insDoc, 1, convId)
            Self.bindText(insDoc, 2, msgId)
            sqlite3_bind_int64(insDoc, 3, sqlite3_column_int64(sel, 1))
            Self.bindText(insDoc, 4, parsed.role)
            Self.bindText(insDoc, 5, title)
            sqlite3_bind_int64(insDoc, 6, parsed.createdAtMs)
            Self.bindText(insDoc, 7, parsed.text)
            guard sqlite3_step(insDoc) == SQLITE_DONE else { continue }
            sqlite3_reset(insFts)
            sqlite3_clear_bindings(insFts)
            sqlite3_bind_int64(insFts, 1, sqlite3_last_insert_rowid(db))
            Self.bindText(insFts, 2, tokens.joined(separator: " "))
            _ = sqlite3_step(insFts)
        }
        return (rows, bytes)
    }

    private func deleteDocsLocked(_ db: OpaquePointer, whereClause: String, binds: [String]) {
        execStepLocked(db, "DELETE FROM assistant_history_fts WHERE rowid IN (SELECT doc_id FROM assistant_history_docs WHERE \(whereClause));", texts: binds)
        execStepLocked(db, "DELETE FROM assistant_history_docs WHERE \(whereClause);", texts: binds)
    }

    private func execStepLocked(_ db: OpaquePointer, _ sql: String, texts: [String] = [], ints: [Int64] = []) {
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return }
        defer { sqlite3_finalize(stmt) }
        for (i, t) in texts.enumerated() { Self.bindText(stmt, Int32(i + 1), t) }
        for (i, v) in ints.enumerated() { sqlite3_bind_int64(stmt, Int32(texts.count + i + 1), v) }
        _ = sqlite3_step(stmt)
    }

    private func queryConvStatsLocked(_ db: OpaquePointer, sql: String, convId: String) -> (found: Bool, count: Int64, seq: Int64, bytes: Int64, title: String) {
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return (false, 0, 0, 0, "") }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, convId)
        guard sqlite3_step(stmt) == SQLITE_ROW else { return (false, 0, 0, 0, "") }
        return (true, sqlite3_column_int64(stmt, 0), sqlite3_column_int64(stmt, 1), sqlite3_column_int64(stmt, 2), Self.colText(stmt, 3))
    }

    private func queryCountLocked(_ db: OpaquePointer, _ sql: String) -> Int {
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return 0 }
        defer { sqlite3_finalize(stmt) }
        return sqlite3_step(stmt) == SQLITE_ROW ? Int(sqlite3_column_int64(stmt, 0)) : 0
    }

    static func extractRecallTokens(_ query: String) -> [String] {
        var unique: [String] = []
        var seen = Set<String>()
        for tok in UnifiedMemoryIndex.tokenize(query) where tok.unicodeScalars.count >= 2 && !recallStopWords.contains(tok) {
            if seen.insert(tok).inserted {
                unique.append(tok)
                if unique.count >= 12 { break }
            }
        }
        if unique.isEmpty {
            let fallback = String(query.lowercased().unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) })
            if !fallback.isEmpty { unique.append(String(fallback.prefix(32))) }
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

    private static func parsePayload(_ rawJSON: String, rowRole: String, rowCreatedAt: Int64) -> (role: String, text: String, createdAtMs: Int64)? {
        guard let data = rawJSON.data(using: .utf8),
              let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
        let status = (obj["status"] as? String) ?? "sent"
        let role = (obj["role"] as? String) ?? rowRole
        let text = ((obj["text"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, status != "typing", status != "error", role == "user" || role == "assistant" else { return nil }
        let created = rowCreatedAt > 0 ? rowCreatedAt : ((obj["createdAt"] as? NSNumber)?.int64Value ?? 0)
        return (role, String(text.prefix(4000)), created)
    }

    private static func rankHits(docs: [RawDoc], tokens: [String], nowMs: Int64, limit: Int) -> [AssistantRecallHit] {
        var scored: [(RawDoc, Double)] = []
        for doc in docs {
            let lower = doc.text.lowercased()
            let matched = tokens.filter { lower.contains($0) }.count
            guard matched > 0 else { continue }
            let coverage = Double(matched) / Double(max(1, tokens.count))
            let bm25Part = min(1.0, max(0.05, doc.rawBm25) / 4.0)
            let recency = 1.0 / (1.0 + max(0.0, Double(nowMs - doc.createdAtMs) / Double(dayMs)) / 30.0)
            scored.append((doc, 0.5 * coverage + 0.25 * bm25Part + 0.25 * recency))
        }
        scored.sort { a, b in a.1 == b.1 ? a.0.createdAtMs > b.0.createdAtMs : a.1 > b.1 }
        var seen = Set<String>()
        var out: [AssistantRecallHit] = []
        for (doc, sc) in scored where seen.insert("\(doc.convId)\u{0000}\(normalizeKey(doc.text))").inserted {
            out.append(AssistantRecallHit(
                sessionId: doc.convId, sessionTitle: doc.title, messageId: doc.msgId, role: doc.role,
                snippet: buildSnippet(doc.text, tokens: tokens), createdAtMs: doc.createdAtMs,
                score: (sc * 10_000.0).rounded() / 10_000.0
            ))
            if out.count >= limit { break }
        }
        return out
    }

    static func buildSnippet(_ text: String, tokens: [String]) -> String {
        let flat = text.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines)
        var best: Range<String.Index>?
        for tok in tokens where !tok.isEmpty {
            if let r = flat.range(of: tok, options: [.caseInsensitive]), best == nil || r.lowerBound < best!.lowerBound { best = r }
        }
        guard let r = best else { return flat.count > 80 ? String(flat.prefix(80)) + "…" : flat }
        let start = flat.index(r.lowerBound, offsetBy: -24, limitedBy: flat.startIndex) ?? flat.startIndex
        let end = flat.index(r.upperBound, offsetBy: 40, limitedBy: flat.endIndex) ?? flat.endIndex
        return "\(start > flat.startIndex ? "…" : "")\(flat[start..<r.lowerBound])**\(flat[r])**\(flat[r.upperBound..<end])\(end < flat.endIndex ? "…" : "")"
    }

    func handleLoopbackPost(relative: String, reqBody: Data) async -> (String, Data)? {
        guard relative.hasPrefix(Self.routePrefix) else { return nil }
        let obj: [String: Any]
        if reqBody.isEmpty {
            obj = [:]
        } else if let decoded = (try? JSONSerialization.jsonObject(with: reqBody)) as? [String: Any] {
            obj = decoded
        } else {
            return Self.errorResponse("400 Bad Request", "invalid json")
        }
        if let reqScope = obj["scope"] as? String, reqScope != Self.scope {
            return Self.errorResponse("400 Bad Request", "scope must be assistant")
        }
        switch relative {
        case Self.routePrefix + "profile/list":
            let items = await performOffMain { $0.listProfile() }
            let total = items.reduce(0) { $0 + Self.charCount($1.content) }
            let body: [String: Any] = ["ok": true, "scope": Self.scope, "items": items.map { $0.toDictionary() }, "totalChars": total, "maxChars": Self.maxCoreMemoryChars]
            return ("200 OK", Self.encodeJSON(body))
        case Self.routePrefix + "profile/save":
            let id = obj["id"] as? String
            let cat = obj["category"] as? String
            let text = (obj["content"] as? String) ?? ""
            let res = await performOffMain { $0.saveProfile(id: id, category: cat, content: text) }
            let status = res.ok ? "200 OK" : (res.overLimit ? "422 Unprocessable Entity" : "400 Bad Request")
            return (status, Self.encodeJSON(res.toDictionary()))
        case Self.routePrefix + "profile/delete":
            let id = (obj["id"] as? String) ?? ""
            let res = await performOffMain { $0.deleteProfile(id: id) }
            let body: [String: Any] = ["ok": true, "deleted": res.deleted, "id": id, "totalChars": res.totalChars, "maxChars": Self.maxCoreMemoryChars]
            return ("200 OK", Self.encodeJSON(body))
        case Self.routePrefix + "profile/clear":
            let cleared = await performOffMain { $0.clearProfile() }
            let body: [String: Any] = ["ok": true, "cleared": cleared, "totalChars": 0, "maxChars": Self.maxCoreMemoryChars]
            return ("200 OK", Self.encodeJSON(body))
        case Self.routePrefix + "recall":
            let q = ((obj["query"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !q.isEmpty else { return Self.errorResponse("400 Bad Request", "missing query") }
            let days = (obj["daysAgo"] as? NSNumber)?.intValue
            let fromMs = (obj["fromMs"] as? NSNumber)?.int64Value
            let toMs = (obj["toMs"] as? NSNumber)?.int64Value
            let excl = obj["excludeSessionId"] as? String
            let lim = (obj["limit"] as? NSNumber)?.intValue ?? 5
            let res = await performOffMain {
                $0.recallHistory(query: q, daysAgo: days, fromMs: fromMs, toMs: toMs, excludeSessionId: excl, limit: lim)
            }
            return ("200 OK", Self.encodeJSON(res.toDictionary()))
        default:
            return Self.errorResponse("404 Not Found", "unknown assistant memory route")
        }
    }

    private static func encodeJSON(_ obj: [String: Any]) -> Data {
        (try? JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])) ?? Data("{}".utf8)
    }

    private static func errorResponse(_ status: String, _ message: String) -> (String, Data) {
        (status, encodeJSON(["ok": false, "error": message]))
    }
}

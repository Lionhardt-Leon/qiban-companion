import Foundation
import SQLite3

/// Atomic SQLite batch replacement helper for `UnifiedMemoryIndex.upsertLines`.
/// Keeps the host god file under its line-count ratchet while guaranteeing zero half-empty windows.
enum UnifiedMemoryBatchOps {
    @discardableResult
    static func replaceLinesAtomic(
        db: OpaquePointer,
        lines: [String],
        personaKey: String,
        scope: String,
        source: String,
        importance: Double,
        createdAt: Int64
    ) -> Bool {
        guard sqlite3_exec(db, "BEGIN IMMEDIATE;", nil, nil, nil) == SQLITE_OK else {
            return false
        }
        var ok = true
        var d1: OpaquePointer?
        var d2: OpaquePointer?
        var s1: OpaquePointer?
        var s2: OpaquePointer?
        var s3: OpaquePointer?
        defer {
            sqlite3_finalize(d1)
            sqlite3_finalize(d2)
            sqlite3_finalize(s1)
            sqlite3_finalize(s2)
            sqlite3_finalize(s3)
        }
        let delFts = "DELETE FROM memory_fts WHERE id IN (SELECT id FROM memory_items WHERE persona_id=? AND scope=? AND source=?);"
        let delItems = "DELETE FROM memory_items WHERE persona_id=? AND scope=? AND source=?;"
        if sqlite3_prepare_v2(db, delFts, -1, &d1, nil) == SQLITE_OK,
           sqlite3_prepare_v2(db, delItems, -1, &d2, nil) == SQLITE_OK {
            for stmt in [d1, d2] {
                UnifiedMemoryIndex.bindText(stmt, 1, personaKey)
                UnifiedMemoryIndex.bindText(stmt, 2, scope)
                UnifiedMemoryIndex.bindText(stmt, 3, source)
                if sqlite3_step(stmt) != SQLITE_DONE {
                    ok = false
                }
            }
        } else {
            ok = false
        }
        let insItem = "INSERT OR REPLACE INTO memory_items(id,persona_id,scope,source,content,importance,created_at) VALUES(?,?,?,?,?,?,?);"
        let delOneFts = "DELETE FROM memory_fts WHERE id=?;"
        let insFts = "INSERT INTO memory_fts(id,tokens) VALUES(?,?);"
        if ok,
           sqlite3_prepare_v2(db, insItem, -1, &s1, nil) == SQLITE_OK,
           sqlite3_prepare_v2(db, delOneFts, -1, &s2, nil) == SQLITE_OK,
           sqlite3_prepare_v2(db, insFts, -1, &s3, nil) == SQLITE_OK {
            for (idx, line) in lines.prefix(200).enumerated() {
                let id = "\(source):\(personaKey):\(idx)"
                let toks = UnifiedMemoryIndex.tokenize(line).joined(separator: " ")
                _ = sqlite3_reset(s1)
                _ = sqlite3_clear_bindings(s1)
                _ = sqlite3_reset(s2)
                _ = sqlite3_clear_bindings(s2)
                _ = sqlite3_reset(s3)
                _ = sqlite3_clear_bindings(s3)
                UnifiedMemoryIndex.bindText(s1, 1, id)
                UnifiedMemoryIndex.bindText(s1, 2, personaKey)
                UnifiedMemoryIndex.bindText(s1, 3, scope)
                UnifiedMemoryIndex.bindText(s1, 4, source)
                UnifiedMemoryIndex.bindText(s1, 5, line)
                sqlite3_bind_double(s1, 6, importance)
                sqlite3_bind_int64(s1, 7, createdAt)
                UnifiedMemoryIndex.bindText(s2, 1, id)
                UnifiedMemoryIndex.bindText(s3, 1, id)
                UnifiedMemoryIndex.bindText(s3, 2, toks)
                if sqlite3_step(s1) != SQLITE_DONE
                    || sqlite3_step(s2) != SQLITE_DONE
                    || sqlite3_step(s3) != SQLITE_DONE {
                    ok = false
                    break
                }
            }
        } else {
            ok = false
        }
        if ok {
            let committed = sqlite3_exec(db, "COMMIT;", nil, nil, nil) == SQLITE_OK
            if !committed {
                _ = sqlite3_exec(db, "ROLLBACK;", nil, nil, nil)
            }
            return committed
        }
        _ = sqlite3_exec(db, "ROLLBACK;", nil, nil, nil)
        return false
    }
}

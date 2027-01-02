import Foundation
import SQLite3

/// Restore-side operations for `.qbackup` v2 assistant data:
/// preserves existing target-device Vault keys, non-destructively merges whitelisted `officePrefs`,
/// commits logical Layer 1 memory + portable tasks, and rebuilds the local SQLite FTS5 index.
enum AssistantBackupRestoreOps {
    private struct StateRecordEnvelope: Codable {
        let key: String
        let value: String
    }

    static func preserveTargetVaultAndMergeOfficePrefs(
        liveStateDir: URL,
        stagedStateDir: URL,
        officePrefs: AssistantBackupOfficePrefs?
    ) throws {
        try ChatModuleLibrary.withStateLock {
            let fm = FileManager.default
            for vaultKey in ChatModuleVault.protectedKeys.sorted() {
                let fileName = ChatModuleLibrary.stateRecordFilename(forKey: vaultKey)
                let src = liveStateDir.appendingPathComponent(fileName)
                let dst = stagedStateDir.appendingPathComponent(fileName)
                guard fm.fileExists(atPath: src.path) else { continue }
                if fm.fileExists(atPath: dst.path) {
                    try? fm.removeItem(at: dst)
                }
                try fm.copyItem(at: src, to: dst)
            }
            guard let officePrefs, !officePrefs.isEmpty else { return }
            if officePrefs.assistantSystemPrompt != nil || officePrefs.assistantParamsJSON != nil {
                var settingsObj = readStateJSONObject(in: stagedStateDir, key: "fritia_settings") ?? [:]
                if let prompt = officePrefs.assistantSystemPrompt {
                    settingsObj["assistantSystemPrompt"] = prompt
                }
                if let paramsData = officePrefs.assistantParamsJSON,
                   let paramsObj = (try? JSONSerialization.jsonObject(with: paramsData)) as? [String: Any] {
                    settingsObj["assistantParams"] = paramsObj
                }
                try writeStateJSONObject(settingsObj, in: stagedStateDir, key: "fritia_settings")
            }
            if let overseas = officePrefs.overseasSearch {
                var toolObj = readStateJSONObject(in: stagedStateDir, key: "fritia_tool_config") ?? [:]
                toolObj["overseasSearch"] = overseas
                if var searchObj = toolObj["search"] as? [String: Any] {
                    searchObj["overseasSearch"] = overseas
                    toolObj["search"] = searchObj
                }
                try writeStateJSONObject(toolObj, in: stagedStateDir, key: "fritia_tool_config")
            }
        }
    }

    struct RollbackSnapshot: Sendable {
        let memoryItems: [AssistantCoreMemoryItem]?
        let tasks: [AssistantTaskRecord]?
    }

    @discardableResult
    static func commitRestoredAssistantData(
        _ bundle: AssistantBackupBundle?,
        environment: QibanBackupEnvironment
    ) async throws -> RollbackSnapshot? {
        guard let bundle else { return nil }
        _ = environment.chatStore.metrics()
        let prevMemory = environment.assistantMemoryStore?.listProfile()
        let prevTasks: [AssistantTaskRecord]?
        if let taskStore = environment.assistantTaskStore {
            prevTasks = await taskStore.snapshotAll()
        } else {
            prevTasks = nil
        }
        let snapshot = RollbackSnapshot(memoryItems: prevMemory, tasks: prevTasks)
        do {
            if let memoryStore = environment.assistantMemoryStore {
                let items = bundle.memoryItems
                try await memoryStore.performOffMainThrowing { store in
                    try store.replaceProfileAndRebuildHistory(items: items)
                }
            }
            if let taskStore = environment.assistantTaskStore {
                try await taskStore.replaceAll(bundle.tasks)
            }
            return snapshot
        } catch {
            await rollbackRestoredAssistantData(snapshot, environment: environment)
            throw error
        }
    }

    static func rollbackRestoredAssistantData(
        _ snapshot: RollbackSnapshot?,
        environment: QibanBackupEnvironment
    ) async {
        guard let snapshot else { return }
        if let prevMemory = snapshot.memoryItems, let memoryStore = environment.assistantMemoryStore {
            try? await memoryStore.performOffMainThrowing { store in
                try store.replaceProfileAndRebuildHistory(items: prevMemory)
            }
        }
        if let prevTasks = snapshot.tasks, let taskStore = environment.assistantTaskStore {
            try? await taskStore.restoreSnapshot(prevTasks)
        }
    }

    private static func readStateJSONObject(in dir: URL, key: String) -> [String: Any]? {
        let file = dir.appendingPathComponent(ChatModuleLibrary.stateRecordFilename(forKey: key))
        guard let data = try? Data(contentsOf: file),
              let env = try? JSONDecoder().decode(StateRecordEnvelope.self, from: data),
              env.key == key,
              let obj = (try? JSONSerialization.jsonObject(with: Data(env.value.utf8))) as? [String: Any] else {
            return nil
        }
        return obj
    }

    private static func writeStateJSONObject(_ obj: [String: Any], in dir: URL, key: String) throws {
        let valueData = try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
        let valueStr = String(decoding: valueData, as: UTF8.self)
        let encoded = try JSONEncoder().encode(StateRecordEnvelope(key: key, value: valueStr))
        let file = dir.appendingPathComponent(ChatModuleLibrary.stateRecordFilename(forKey: key))
        try encoded.write(to: file, options: [.atomic, .completeFileProtection])
    }
}

extension AssistantMemoryStore {
    func performOffMainThrowing<T: Sendable>(
        _ work: @escaping @Sendable (AssistantMemoryStore) throws -> T
    ) async throws -> T {
        try await withCheckedThrowingContinuation { continuation in
            ioQueue.async { [self] in
                do {
                    continuation.resume(returning: try work(self))
                } catch {
                    continuation.resume(throwing: error)
                }
            }
        }
    }

    func replaceProfileAndRebuildHistory(items: [AssistantCoreMemoryItem]) throws {
        var failure: Error?
        let opened = withLockedDB { db -> Void in
            let errMsg: () -> String = {
                sqlite3_errmsg(db).map { String(cString: $0) } ?? "unknown sqlite error"
            }
            guard sqlite3_exec(db, "BEGIN IMMEDIATE;", nil, nil, nil) == SQLITE_OK else {
                failure = QibanBackupError.ioFailure("assistant memory BEGIN failed: \(errMsg())")
                return
            }
            do {
                guard sqlite3_exec(db, "DELETE FROM assistant_core_memory;", nil, nil, nil) == SQLITE_OK else {
                    throw QibanBackupError.ioFailure("assistant memory DELETE failed: \(errMsg())")
                }
                let sql = "INSERT OR REPLACE INTO assistant_core_memory(id, scope, category, content, created_at_ms, updated_at_ms) VALUES(?1, 'assistant', ?2, ?3, ?4, ?5);"
                var stmt: OpaquePointer?
                guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
                    throw QibanBackupError.ioFailure("assistant memory PREPARE failed: \(errMsg())")
                }
                defer { sqlite3_finalize(stmt) }
                for item in items {
                    sqlite3_reset(stmt)
                    sqlite3_clear_bindings(stmt)
                    Self.bindText(stmt, 1, item.id)
                    Self.bindText(stmt, 2, Self.normalizeCategory(item.category))
                    Self.bindText(stmt, 3, item.content)
                    sqlite3_bind_int64(stmt, 4, item.createdAtMs)
                    sqlite3_bind_int64(stmt, 5, item.updatedAtMs)
                    guard sqlite3_step(stmt) == SQLITE_DONE else {
                        throw QibanBackupError.ioFailure("assistant memory INSERT failed: \(errMsg())")
                    }
                }
                guard sqlite3_exec(db, "COMMIT;", nil, nil, nil) == SQLITE_OK else {
                    throw QibanBackupError.ioFailure("assistant memory COMMIT failed: \(errMsg())")
                }
            } catch {
                _ = sqlite3_exec(db, "ROLLBACK;", nil, nil, nil)
                failure = error
                return
            }
            guard sqlite3_exec(
                db,
                "DELETE FROM assistant_history_fts; DELETE FROM assistant_history_docs; DELETE FROM assistant_history_convs;",
                nil, nil, nil
            ) == SQLITE_OK else {
                failure = QibanBackupError.ioFailure("assistant history reset failed: \(errMsg())")
                return
            }
            self.syncHistoryFromChatStoreLocked(db)
        }
        if opened == nil {
            throw QibanBackupError.ioFailure("assistant memory store unavailable or closed")
        }
        if let failure {
            throw failure
        }
    }
}

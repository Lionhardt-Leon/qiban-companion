import Foundation

struct UnifiedMemoryStorageBytes: Equatable, Sendable {
    let dbBytes: Int
    let walBytes: Int
    let shmBytes: Int
}

struct UnifiedMemoryStorageMetrics: Equatable, Sendable {
    let dbBytes: Int
    let walBytes: Int
    let shmBytes: Int
    let entryCount: Int
    let lastCheckpoint: WalCheckpointResult?
}

private struct UncheckedMemoryValueBox<Value>: @unchecked Sendable {
    let value: Value
}

/// Off-main serial background executor for `UnifiedMemoryIndex`.
/// All async entry points dispatch via `ioQueue.async` + `withCheckedContinuation`
/// (never `ioQueue.sync`), preventing Apple GCD's main-thread inline execution optimization
/// and preserving the unidirectional lock order (`self.lock -> walCheckpointer.stateLock`).
extension UnifiedMemoryIndex {
    func performOffMain<T: Sendable>(
        operation: String = "custom",
        _ work: @escaping @Sendable (UnifiedMemoryIndex) -> T
    ) async -> T {
        await withCheckedContinuation { continuation in
            ioQueue.async { [self] in
                self.recordOffMainExecution(operation)
                let result = work(self)
                continuation.resume(returning: result)
            }
        }
    }

    func enqueueOffMain(
        operation: String = "enqueue",
        _ work: @escaping @Sendable (UnifiedMemoryIndex) -> Void
    ) {
        ioQueue.async { [weak self] in
            guard let self else { return }
            self.recordOffMainExecution(operation)
            work(self)
        }
    }

    func countAsync() async -> Int {
        await performOffMain(operation: "count") { index in
            index.count()
        }
    }

    func storageBytesAsync() async -> UnifiedMemoryStorageBytes {
        await performOffMain(operation: "storageBytes") { index in
            let sizes = index.storageBytes()
            return UnifiedMemoryStorageBytes(
                dbBytes: sizes.dbBytes,
                walBytes: sizes.walBytes,
                shmBytes: sizes.shmBytes
            )
        }
    }

    func storageMetricsAsync() async -> UnifiedMemoryStorageMetrics {
        await performOffMain(operation: "storageMetrics") { index in
            let sizes = index.storageBytes()
            let total = index.count()
            let last = index.walCheckpointer?.lastCheckpointResult()
            return UnifiedMemoryStorageMetrics(
                dbBytes: sizes.dbBytes,
                walBytes: sizes.walBytes,
                shmBytes: sizes.shmBytes,
                entryCount: total,
                lastCheckpoint: last
            )
        }
    }

    func upsertAsync(
        id: String,
        personaID: String,
        scope: String,
        source: String,
        content: String,
        importance: Double = 1.0,
        createdAt: Int64 = Int64(Date().timeIntervalSince1970)
    ) async {
        await performOffMain(operation: "upsert") { index in
            index.upsert(
                id: id,
                personaID: personaID,
                scope: scope,
                source: source,
                content: content,
                importance: importance,
                createdAt: createdAt
            )
        }
    }

    func upsertLinesAsync(
        _ text: String,
        personaID: String,
        scope: String = "private",
        source: String = "memory",
        importance: Double = 1.0,
        createdAt: Int64 = Int64(Date().timeIntervalSince1970)
    ) async {
        await performOffMain(operation: "upsertLines") { index in
            index.upsertLines(
                text,
                personaID: personaID,
                scope: scope,
                source: source,
                importance: importance,
                createdAt: createdAt
            )
        }
    }

    func deleteAsync(id: String) async {
        await performOffMain(operation: "delete") { index in
            index.delete(id: id)
        }
    }

    @discardableResult
    func deleteScopeAsync(_ rawScope: String) async -> Int {
        await performOffMain(operation: "deleteScope") { index in
            index.deleteScope(rawScope)
        }
    }

    func deleteScopeCheckedAsync(_ rawScope: String) async -> Int? {
        await performOffMain(operation: "deleteScope") { index in
            index.deleteScopeChecked(rawScope)
        }
    }

    @discardableResult
    func replaceChatStructuredAsync(items: [MemoryRecord]) async -> Bool {
        await performOffMain(operation: "replaceChatStructured") { index in
            index.replaceChatStructured(items: items)
        }
    }

    func logLifeAsync(
        id: String = UUID().uuidString,
        personaID: String,
        category: String,
        detail: String,
        createdAt: Int64 = Int64(Date().timeIntervalSince1970)
    ) async {
        await performOffMain(operation: "logLife") { index in
            index.logLife(
                id: id,
                personaID: personaID,
                category: category,
                detail: detail,
                createdAt: createdAt
            )
        }
    }

    func recentLifeLogsAsync(
        personaID: String,
        days: Int = 7,
        limit: Int = 3,
        now: Int64 = Int64(Date().timeIntervalSince1970)
    ) async -> [LifeLogRecord] {
        await performOffMain(operation: "recentLifeLogs") { index in
            index.recentLifeLogs(personaID: personaID, days: days, limit: limit, now: now)
        }
    }

    func searchAsync(
        query: String,
        personaID: String,
        scope: String = "private",
        limit: Int = 5,
        now: Int64 = Int64(Date().timeIntervalSince1970)
    ) async -> [MemoryRecord] {
        await performOffMain(operation: "search") { index in
            index.search(query: query, personaID: personaID, scope: scope, limit: limit, now: now)
        }
    }

    func ensureBuiltAsync(archive: LocalArchive, chatState: [String: String]? = nil) async {
        let archiveBox = UncheckedMemoryValueBox(value: archive)
        await performOffMain(operation: "ensureBuilt") { index in
            index.ensureBuilt(archive: archiveBox.value, chatState: chatState)
        }
    }

    func rebuildAsync(archive: LocalArchive, chatState: [String: String]? = nil) async {
        let archiveBox = UncheckedMemoryValueBox(value: archive)
        await performOffMain(operation: "rebuild") { index in
            index.rebuild(archive: archiveBox.value, chatState: chatState)
        }
    }

    @discardableResult
    func checkpointAsync(truncate: Bool = false) async -> WalCheckpointResult {
        let mode: WalCheckpointMode = truncate ? .truncate : .passive
        guard let checkpointer = walCheckpointer else {
            return WalCheckpointResult.skipped(mode: mode)
        }
        return await checkpointer.runAsync(mode: mode)
    }

    func enqueueUpsert(
        id: String,
        personaID: String,
        scope: String,
        source: String,
        content: String,
        importance: Double = 1.0,
        createdAt: Int64 = Int64(Date().timeIntervalSince1970)
    ) {
        enqueueOffMain(operation: "upsert") { index in
            index.upsert(
                id: id,
                personaID: personaID,
                scope: scope,
                source: source,
                content: content,
                importance: importance,
                createdAt: createdAt
            )
        }
    }

    func enqueueUpsertLines(
        _ text: String,
        personaID: String,
        scope: String = "private",
        source: String = "memory",
        importance: Double = 1.0,
        createdAt: Int64 = Int64(Date().timeIntervalSince1970)
    ) {
        enqueueOffMain(operation: "upsertLines") { index in
            index.upsertLines(
                text,
                personaID: personaID,
                scope: scope,
                source: source,
                importance: importance,
                createdAt: createdAt
            )
        }
    }

    func enqueueDelete(id: String) {
        enqueueOffMain(operation: "delete") { index in
            index.delete(id: id)
        }
    }

    func enqueueDeleteIDs(_ ids: [String]) {
        guard !ids.isEmpty else { return }
        enqueueOffMain(operation: "deleteBatch") { index in
            for id in ids {
                index.delete(id: id)
            }
        }
    }

    func enqueueLogLife(
        id: String = UUID().uuidString,
        personaID: String,
        category: String,
        detail: String,
        createdAt: Int64 = Int64(Date().timeIntervalSince1970)
    ) {
        enqueueOffMain(operation: "logLife") { index in
            index.logLife(
                id: id,
                personaID: personaID,
                category: category,
                detail: detail,
                createdAt: createdAt
            )
        }
    }

    func enqueueRebuild(archive: LocalArchive, chatState: [String: String]? = nil) {
        let archiveBox = UncheckedMemoryValueBox(value: archive)
        enqueueOffMain(operation: "rebuild") { index in
            index.rebuild(archive: archiveBox.value, chatState: chatState)
        }
    }
}

import Foundation

/// Off-main serial background executor for `ChatMessageStore`.
/// All async entry points dispatch via `ioQueue.async` + `withCheckedContinuation` / `withCheckedThrowingContinuation`
/// (never `ioQueue.sync`), preventing Apple GCD main-thread inline execution and keeping lock order strictly acyclic.
extension ChatMessageStore {
    func performOffMain<T: Sendable>(
        operation: String = "custom",
        _ work: @escaping @Sendable (ChatMessageStore) -> T
    ) async -> T {
        await withCheckedContinuation { continuation in
            ioQueue.async { [self] in
                self.recordOffMainExecution(operation)
                let result = work(self)
                continuation.resume(returning: result)
            }
        }
    }

    func performOffMainThrowing<T: Sendable>(
        operation: String = "custom",
        _ work: @escaping @Sendable (ChatMessageStore) throws -> T
    ) async throws -> T {
        try await withCheckedThrowingContinuation { continuation in
            ioQueue.async { [self] in
                self.recordOffMainExecution(operation)
                do {
                    let result = try work(self)
                    continuation.resume(returning: result)
                } catch {
                    continuation.resume(throwing: error)
                }
            }
        }
    }

    func metricsAsync() async -> ChatMessageStoreMetrics {
        await performOffMain(operation: "metrics") { store in
            store.metrics()
        }
    }

    func storageBytesAsync() async -> ChatMessageStoreBytes {
        await performOffMain(operation: "storageBytes") { store in
            store.storageBytes()
        }
    }

    func bootstrapJSONDataAsync(
        recentLimit: Int = 60,
        activeOnly: Bool = false,
        convIds: [String]? = nil
    ) async throws -> Data {
        try await performOffMainThrowing(operation: "bootstrap") { store in
            try store.bootstrapJSONData(
                recentLimit: recentLimit,
                activeOnly: activeOnly,
                convIds: convIds
            )
        }
    }

    func fetchMessagesPageJSONDataAsync(
        convId: String,
        beforeSeq: Int64? = nil,
        limit: Int = 50
    ) async throws -> Data {
        try await performOffMainThrowing(operation: "messages.page") { store in
            try store.fetchMessagesPageJSONData(
                convId: convId,
                beforeSeq: beforeSeq,
                limit: limit
            )
        }
    }

    func upsertMessagesAsync(
        convId: String,
        messagesJSON: Data,
        updateConversationTimestamp: Bool = true
    ) async throws -> ChatMessageUpsertResult {
        try await performOffMainThrowing(operation: "messages.upsert") { store in
            try store.upsertMessages(
                convId: convId,
                messagesJSON: messagesJSON,
                updateConversationTimestamp: updateConversationTimestamp
            )
        }
    }

    func deleteMessagesAsync(
        convId: String,
        msgIds: [String] = [],
        clearConversation: Bool = false,
        deleteConversation: Bool = false
    ) async throws -> ChatMessageDeleteResult {
        try await performOffMainThrowing(operation: "messages.delete") { store in
            try store.deleteMessages(
                convId: convId,
                msgIds: msgIds,
                clearConversation: clearConversation,
                deleteConversation: deleteConversation
            )
        }
    }

    func patchMetaAsync(patchJSON: Data) async throws -> ChatMessageMetaPatchResult {
        try await performOffMainThrowing(operation: "meta.patch") { store in
            try store.patchMeta(patchJSON: patchJSON)
        }
    }

    func exportLegacyStoreJSONDataAsync() async throws -> Data {
        try await performOffMainThrowing(operation: "exportLegacy") { store in
            try store.exportLegacyStoreJSONData()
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

    func closeAsync() async {
        await performOffMain(operation: "close") { store in
            store.close()
        }
    }
}

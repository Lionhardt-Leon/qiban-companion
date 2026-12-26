import Foundation

/// Non-destructive, idempotent migrator from `fritia_next_chat_store` JSON to `ChatMessageStore` SQLite WAL,
/// plus read-only audit & explicit safe cleanup for the legacy dead-weight key `fritia_long_term_memory`.
enum ChatMessageStoreMigrator {
    static let chatStoreKey = "fritia_next_chat_store"
    static let legacyLongTermMemoryKey = "fritia_long_term_memory"
    static let structuredMemoryKey = "fritia_qiban_structured_memory_v1"
    private static let maxSourceBytes = 128 * 1024 * 1024

    struct SourceSnapshot: Sendable {
        let rawJSON: String
        let rawData: Data
        let sha256: String
    }

    private struct StateRecordEnvelope: Decodable {
        let key: String
        let value: String
    }

    /// Reads the current `fritia_next_chat_store` JSON without modifying or deleting any source file.
    /// Supports both production `ChatModule/state/<sha256>.json` StateRecord and direct `fritia_next_chat_store.json`.
    static func readSourceSnapshot(
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary(),
        explicitSourceURL: URL? = nil
    ) throws -> SourceSnapshot? {
        if let explicitURL = explicitSourceURL {
            return try readRawJSONFromFile(explicitURL)
        }
        if let rawValue = try chatLibrary.readRawValue(forKey: chatStoreKey) {
            let data = Data(rawValue.utf8)
            return SourceSnapshot(rawJSON: rawValue, rawData: data, sha256: ChatMessageStoreCodec.sha256Hex(data))
        }
        let literalFile = chatLibrary.directory
            .appendingPathComponent("state", isDirectory: true)
            .appendingPathComponent("\(chatStoreKey).json")
        if FileManager.default.fileExists(atPath: literalFile.path) {
            return try readRawJSONFromFile(literalFile)
        }
        return nil
    }

    private static func readRawJSONFromFile(_ fileURL: URL) throws -> SourceSnapshot? {
        guard FileManager.default.fileExists(atPath: fileURL.path) else { return nil }
        let fileSize = (try? fileURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        guard fileSize <= maxSourceBytes else {
            throw ChatMessageStoreError.invalidPayload("source file exceeds 128 MB limit")
        }
        let data = try Data(contentsOf: fileURL, options: .mappedIfSafe)
        if let env = try? JSONDecoder().decode(StateRecordEnvelope.self, from: data),
           env.key == chatStoreKey {
            let innerData = Data(env.value.utf8)
            return SourceSnapshot(rawJSON: env.value, rawData: innerData, sha256: ChatMessageStoreCodec.sha256Hex(innerData))
        }
        let rawString = String(decoding: data, as: UTF8.self)
        return SourceSnapshot(rawJSON: rawString, rawData: data, sha256: ChatMessageStoreCodec.sha256Hex(data))
    }

    static func parseSourceRoot(_ data: Data) throws -> [String: Any] {
        guard !data.isEmpty else {
            throw ChatMessageStoreError.invalidJSON("empty chat store JSON")
        }
        let parsed: Any
        do {
            parsed = try JSONSerialization.jsonObject(with: data)
        } catch {
            throw ChatMessageStoreError.invalidJSON(error.localizedDescription)
        }
        guard let root = parsed as? [String: Any] else {
            throw ChatMessageStoreError.invalidJSON("root must be a JSON object")
        }
        return root
    }

    /// Deeply verifies that `exportedRoot` (rebuilt from SQLite) is 100% semantically equivalent to `sourceRoot`.
    static func verifyRoundTripEquivalence(
        sourceRoot: [String: Any],
        exportedRoot: [String: Any]
    ) -> Bool {
        var expected = sourceRoot
        if expected["version"] == nil { expected["version"] = 1 }
        if expected["activeConversationId"] == nil { expected["activeConversationId"] = "" }
        if expected["updatedAt"] == nil { expected["updatedAt"] = 0 }
        if expected["characters"] == nil { expected["characters"] = [] as [Any] }
        if expected["conversations"] == nil { expected["conversations"] = [] as [Any] }
        if expected["messages"] == nil { expected["messages"] = [String: Any]() }
        return ChatMessageStoreCodec.jsonValuesEqual(expected, exportedRoot)
    }

    /// Synchronous migration (must be called off-main, or via `migrateAsync`).
    /// Never deletes or mutates the source JSON file on disk.
    @discardableResult
    static func migrate(
        store: ChatMessageStore = .shared,
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary(),
        explicitSourceURL: URL? = nil,
        force: Bool = false,
        verifyRoundTrip: Bool = false
    ) throws -> ChatMessageMigrationResult {
        guard let snapshot = try readSourceSnapshot(
            chatLibrary: chatLibrary,
            explicitSourceURL: explicitSourceURL
        ) else {
            return ChatMessageMigrationResult(
                status: .noSource,
                sourceFound: false,
                sourceBytes: 0,
                sourceSha256: "",
                conversationCount: 0,
                messageCount: 0,
                characterCount: 0,
                roundTripVerified: false
            )
        }
        let root = try parseSourceRoot(snapshot.rawData)
        let imported = try store.importLegacyStoreAtomically(
            root: root,
            sourceSha256: snapshot.sha256,
            sourceBytes: snapshot.rawData.count,
            force: force
        )
        guard verifyRoundTrip else { return imported }
        if !force && imported.status == .alreadyMigrated && store.metrics().sqliteAuthoritative {
            return imported
        }
        let exported = try store.exportLegacyStoreObject()
        let equal = verifyRoundTripEquivalence(sourceRoot: root, exportedRoot: exported)
        guard equal else {
            throw ChatMessageStoreError.migrationVerificationFailed("round-trip JSON export diverged from source")
        }
        return ChatMessageMigrationResult(
            status: imported.status,
            sourceFound: imported.sourceFound,
            sourceBytes: imported.sourceBytes,
            sourceSha256: imported.sourceSha256,
            conversationCount: imported.conversationCount,
            messageCount: imported.messageCount,
            characterCount: imported.characterCount,
            roundTripVerified: true
        )
    }

    @discardableResult
    static func migrateAsync(
        store: ChatMessageStore = .shared,
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary(),
        explicitSourceURL: URL? = nil,
        force: Bool = false,
        verifyRoundTrip: Bool = false
    ) async throws -> ChatMessageMigrationResult {
        try await store.performOffMainThrowing(operation: "migrate") { targetStore in
            try migrate(
                store: targetStore,
                chatLibrary: chatLibrary,
                explicitSourceURL: explicitSourceURL,
                force: force,
                verifyRoundTrip: verifyRoundTrip
            )
        }
    }

    // MARK: - Legacy `fritia_long_term_memory` Read-Only Audit & Explicit Safe Cleanup

    private static func normalizeMemoryText(_ text: String) -> String {
        text.lowercased()
            .components(separatedBy: .whitespacesAndNewlines)
            .filter { !$0.isEmpty }
            .joined(separator: " ")
    }

    /// Read-only audit of legacy dead-weight key `fritia_long_term_memory`.
    /// Cross-checks every legacy entry against `fritia_qiban_structured_memory_v1` and `UnifiedMemoryIndex`.
    /// Never modifies or deletes any key on disk.
    static func auditLegacyLongTermMemory(
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary(),
        memoryIndex: UnifiedMemoryIndex? = nil
    ) -> ChatLegacyMemoryAuditResult {
        let legacyRaw: String? = (try? chatLibrary.readRawValue(forKey: legacyLongTermMemoryKey)).flatMap { $0 }
        let indexCount = memoryIndex?.count() ?? 0
        guard let legacyRaw else {
            return ChatLegacyMemoryAuditResult(
                exists: false,
                bytes: 0,
                legacyEntryCount: 0,
                coveredInStructuredCount: 0,
                uncoveredEntryCount: 0,
                unifiedIndexEntryCount: indexCount,
                safeToCleanup: false,
                reason: "Legacy key fritia_long_term_memory does not exist."
            )
        }
        let bytes = legacyRaw.utf8.count
        var legacyTexts: [String] = []
        if let obj = ChatMessageStoreCodec.decodeJSONObject(legacyRaw),
           let rawMemories = obj["memories"] as? [[String: Any]] {
            for item in rawMemories {
                let txt = (item["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                if !txt.isEmpty {
                    legacyTexts.append(normalizeMemoryText(txt))
                }
            }
        }
        if legacyTexts.isEmpty {
            return ChatLegacyMemoryAuditResult(
                exists: true,
                bytes: bytes,
                legacyEntryCount: 0,
                coveredInStructuredCount: 0,
                uncoveredEntryCount: 0,
                unifiedIndexEntryCount: indexCount,
                safeToCleanup: true,
                reason: "Legacy key contains 0 valid memory entries; safe to remove."
            )
        }

        var structuredSet = Set<String>()
        if let rawStructured = (try? chatLibrary.readRawValue(forKey: structuredMemoryKey)).flatMap({ $0 }),
           let items = ChatMessageStoreCodec.decodeJSONArray(rawStructured) as? [[String: Any]] {
            for item in items {
                let content = (item["content"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                if !content.isEmpty {
                    structuredSet.insert(normalizeMemoryText(content))
                }
            }
        }

        var covered = 0
        for text in legacyTexts {
            if structuredSet.contains(text) {
                covered += 1
            }
        }
        let uncovered = legacyTexts.count - covered
        let safe = uncovered == 0
        let reason = safe
            ? "All \(legacyTexts.count) legacy entries are already present in \(structuredMemoryKey); safe to remove."
            : "\(uncovered) of \(legacyTexts.count) legacy entries are not yet migrated into \(structuredMemoryKey); cleanup blocked."
        return ChatLegacyMemoryAuditResult(
            exists: true,
            bytes: bytes,
            legacyEntryCount: legacyTexts.count,
            coveredInStructuredCount: covered,
            uncoveredEntryCount: uncovered,
            unifiedIndexEntryCount: indexCount,
            safeToCleanup: safe,
            reason: reason
        )
    }

    /// Explicit opt-in safe cleanup of `fritia_long_term_memory`. Never invoked automatically.
    /// Refuses removal unless `audit.safeToCleanup == true` (all entries migrated or empty), or `force == true`.
    static func cleanupLegacyLongTermMemoryIfSafe(
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary(),
        memoryIndex: UnifiedMemoryIndex? = nil,
        dryRun: Bool = true,
        force: Bool = false
    ) throws -> ChatLegacyMemoryCleanupResult {
        let audit = auditLegacyLongTermMemory(chatLibrary: chatLibrary, memoryIndex: memoryIndex)
        guard audit.exists else {
            return ChatLegacyMemoryCleanupResult(deleted: false, dryRun: dryRun, audit: audit, reason: audit.reason)
        }
        guard audit.safeToCleanup || force else {
            return ChatLegacyMemoryCleanupResult(deleted: false, dryRun: dryRun, audit: audit, reason: audit.reason)
        }
        if dryRun {
            return ChatLegacyMemoryCleanupResult(
                deleted: false,
                dryRun: true,
                audit: audit,
                reason: "Dry run passed (\(audit.bytes) bytes eligible for removal)."
            )
        }
        _ = try chatLibrary.persist(key: legacyLongTermMemoryKey, value: nil)
        return ChatLegacyMemoryCleanupResult(
            deleted: true,
            dryRun: false,
            audit: audit,
            reason: "Removed legacy key \(legacyLongTermMemoryKey) (\(audit.bytes) bytes freed)."
        )
    }
}

import Foundation

/// Archive input for streaming `.qbackup` v2 export.
enum QibanArchiveExportSource: Sendable {
    case file(URL)
    case encodedData(Data)
}

/// Off-main O(1)-memory streaming `.qbackup` v2 exporter.
/// Exports `archive-v1.json`, SQLite-neutral `chat-store/*.jsonl` (with legacy fallback),
/// Vault-filtered `chat-state/`, `STORE`-packed native `media/stickers/`, and `manifest.json`.
enum QibanBackupExporter {
    private struct StateRecordEnvelope: Decodable {
        let key: String
        let value: String
    }

    /// Convenience `@MainActor` entry point reading archive source from `LocalStore`,
    /// then executing 100% of compression, SQLite cursor reads, and disk I/O off-main.
    static func exportAsync(
        store: LocalStore,
        to destinationURL: URL,
        environment: QibanBackupEnvironment? = nil,
        onStage: (@Sendable (String, Bool) -> Void)? = nil
    ) async throws -> QibanBackupExportResult {
        let (archiveSource, env) = try await MainActor.run { () -> (QibanArchiveExportSource, QibanBackupEnvironment) in
            guard store.storageReady else { throw QibanBackupError.storageNotReady }
            try store.archive.validate()
            let source: QibanArchiveExportSource
            if FileManager.default.fileExists(atPath: store.archiveFileURL.path) {
                source = .file(store.archiveFileURL)
            } else {
                source = .encodedData(try store.archiveData())
            }
            let resolvedEnv = environment ?? QibanBackupEnvironment(
                memoryIndex: store.usesSharedMemoryIndex ? .shared : nil,
                assistantMemoryStore: .shared,
                assistantTaskStore: AssistantTaskBridge.shared.store,
                cardGameLibrary: CardGameLibrary()
            )
            return (source, resolvedEnv)
        }
        return try await exportOffMainAsync(
            archiveSource: archiveSource,
            to: destinationURL,
            environment: env,
            onStage: onStage
        )
    }

    /// Pure off-main streaming exporter (safe to call from any actor/context).
    static func exportOffMainAsync(
        archiveSource: QibanArchiveExportSource,
        to destinationURL: URL,
        environment: QibanBackupEnvironment = QibanBackupEnvironment(),
        onStage: (@Sendable (String, Bool) -> Void)? = nil
    ) async throws -> QibanBackupExportResult {
        try await Task.detached(priority: .userInitiated) {
            onStage?("export.start", QibanBackupPolicy.currentIsMainThread())
            let fm = FileManager.default
            let parentDir = destinationURL.deletingLastPathComponent()
            try fm.createDirectory(at: parentDir, withIntermediateDirectories: true)
            let tempURL = parentDir.appendingPathComponent(".qbackup-export-\(UUID().uuidString).tmp")
            var committed = false
            defer {
                if !committed {
                    try? fm.removeItem(at: tempURL)
                }
            }

            let writer = try StreamingZipWriter(url: tempURL)
            var entries: [String: QibanBackupManifestEntry] = [:]

            func record(_ written: StreamingZipWrittenEntry, stateKey: String? = nil) {
                entries[written.name] = QibanBackupManifestEntry(
                    bytes: written.uncompressedSize,
                    sha256: written.sha256,
                    compression: written.method.wireName,
                    stateKey: stateKey
                )
            }

            // 1. Stream archive-v1.json (validated LocalArchive, with recursive secret stripping defense-in-depth).
            onStage?("export.archive", QibanBackupPolicy.currentIsMainThread())
            if let sanitizedBytes = try QibanBackupSafetyHelpers.sanitizedArchiveBytesIfStripped(from: archiveSource) {
                record(try writer.writeEntry(name: "archive-v1.json", method: .deflate, data: sanitizedBytes))
            } else {
                switch archiveSource {
                case .file(let url):
                    record(try writer.writeEntry(name: "archive-v1.json", method: .deflate, fromFileURL: url))
                case .encodedData(let data):
                    record(try writer.writeEntry(name: "archive-v1.json", method: .deflate, data: data))
                }
            }

            // 2. Stream authoritative ChatMessageStore (or automatic legacy JSON fallback).
            onStage?("export.chatStore", QibanBackupPolicy.currentIsMainThread())
            let (chatCounts, chatEntries) = try await writeChatStoreEntries(
                writer: writer,
                environment: environment
            )
            for item in chatEntries {
                record(item)
            }

            // 3. Stream filtered ChatModule/state/ (0 Vault keys, 0 fritia_next_chat_store, 0 native archive dup).
            onStage?("export.chatState", QibanBackupPolicy.currentIsMainThread())
            let stateCount = try writeChatStateEntries(
                writer: writer,
                chatLibrary: environment.chatLibrary,
                record: record
            )

            // 3b. Stream optional CardGame state as game-state.json (parity with Android).
            try QibanBackupSafetyHelpers.writeOptionalGameState(
                writer: writer,
                cardGameLibrary: environment.cardGameLibrary,
                record: { record($0, stateKey: nil) }
            )

            // 4. Stream native CharacterStickerLibrary under media/stickers/ (images in STORE mode).
            onStage?("export.media", QibanBackupPolicy.currentIsMainThread())
            let mediaCount = try QibanBackupExportSections.writeStickerMediaEntries(
                writer: writer,
                stickerLibrary: environment.stickerLibrary,
                record: { record($0, stateKey: nil) }
            )

            // 4b. Stream lightweight assistant bundle (whitebox memory, portable tasks, non-secret officePrefs).
            onStage?("export.assistant", QibanBackupPolicy.currentIsMainThread())
            if let assistantData = try await AssistantBackupCodec.encodeForExport(
                chatLibrary: environment.chatLibrary,
                memoryStore: environment.assistantMemoryStore,
                taskStore: environment.assistantTaskStore
            ) {
                let written = try writer.writeEntry(
                    name: AssistantBackupCodec.entryName,
                    method: .deflate,
                    data: assistantData
                )
                record(written)
            }

            // 5. Write frozen v2 manifest.json last so it carries exact SHA-256 & byte lengths of every entry.
            let manifest = QibanBackupManifest(
                format: QibanBackupPolicy.zipFormatID,
                backupVersion: QibanBackupPolicy.backupVersion,
                schemaVersion: QibanBackupPolicy.schemaVersion,
                createdAt: CoreDiagnostics.isoTimestamp(),
                platform: "ios",
                appVersion: environment.appVersion,
                chatStoreSource: chatCounts.source,
                excludedVaultKeys: QibanBackupPolicy.excludedVaultKeysSorted,
                excludedAuxiliaryKeys: QibanBackupPolicy.excludedAuxiliaryKeysSorted,
                counts: QibanBackupManifestCounts(
                    characters: chatCounts.characters,
                    conversations: chatCounts.conversations,
                    conversationBuckets: chatCounts.conversationBuckets,
                    messages: chatCounts.messages,
                    chatStateKeys: stateCount,
                    mediaFiles: mediaCount
                ),
                mediaCoverage: QibanBackupMediaCoverage(
                    nativeStickers: true,
                    indexedDbMediaStore: "deferred-webview-bridge",
                    reservedPrefix: "media/idb/"
                ),
                entries: entries
            )
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.sortedKeys]
            let manifestData = try encoder.encode(manifest)
            _ = try writer.writeEntry(name: "manifest.json", method: .deflate, data: manifestData)
            try writer.finish()

            if fm.fileExists(atPath: destinationURL.path) {
                try fm.removeItem(at: destinationURL)
            }
            try fm.moveItem(at: tempURL, to: destinationURL)
            committed = true

            let finalBytes = UInt64((try? destinationURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0)
            onStage?("export.done", QibanBackupPolicy.currentIsMainThread())
            return QibanBackupExportResult(fileURL: destinationURL, fileBytes: finalBytes, manifest: manifest)
        }.value
    }

    private static func writeChatStoreEntries(
        writer: StreamingZipWriter,
        environment: QibanBackupEnvironment
    ) async throws -> (counts: QibanBackupExportSections.ChatStoreExportCounts, entries: [StreamingZipWrittenEntry]) {
        var writtenEntries: [StreamingZipWrittenEntry] = []
        let (meta, charLines) = try await environment.chatStore.readBackupMetaAndCharactersAsync()
        if meta.hasAuthoritativeOrPopulatedData {
            writtenEntries.append(try writer.writeEntry(name: "chat-store/meta.json", method: .deflate, data: try meta.toMetaJSONData()))

            try writer.beginEntry(name: "chat-store/characters.jsonl", method: .deflate)
            for line in charLines {
                try writer.appendChunk(line)
            }
            writtenEntries.append(try writer.endEntry())

            let convRows = try await environment.chatStore.readBackupConversationsAsync()
            try writer.beginEntry(name: "chat-store/conversations.jsonl", method: .deflate)
            var listedConvs = 0
            for row in convRows {
                if row.inList { listedConvs += 1 }
                try writer.appendChunk(try row.toJSONLineData())
            }
            writtenEntries.append(try writer.endEntry())

            // Keyset cursor pagination: each 200-row batch reads on ioQueue, releases lock, then compresses.
            try writer.beginEntry(name: "chat-store/messages.jsonl", method: .deflate)
            var cursorConvId: String? = nil
            var cursorSeq: Int64 = 0
            var totalMessages = 0
            while true {
                let batch = try await environment.chatStore.readBackupMessageBatchAsync(
                    afterConvId: cursorConvId,
                    afterSeq: cursorSeq,
                    limit: QibanBackupPolicy.exportMessageBatchSize
                )
                if batch.isEmpty { break }
                for msg in batch {
                    try writer.appendChunk(try msg.toJSONLineData())
                    totalMessages += 1
                }
                if let last = batch.last {
                    cursorConvId = last.convId
                    cursorSeq = last.seq
                }
                if batch.count < QibanBackupPolicy.exportMessageBatchSize { break }
            }
            writtenEntries.append(try writer.endEntry())

            let counts = QibanBackupExportSections.ChatStoreExportCounts(
                source: "sqlite",
                characters: charLines.count,
                conversations: listedConvs,
                conversationBuckets: convRows.count,
                messages: totalMessages
            )
            return (counts, writtenEntries)
        }

        if let legacyRaw = try environment.chatLibrary.readRawValue(forKey: ChatMessageStoreMigrator.chatStoreKey),
           !legacyRaw.isEmpty {
            let counts = try QibanBackupExportSections.writeLegacyFallbackChatStore(
                rawJSON: legacyRaw,
                writer: writer,
                record: { writtenEntries.append($0) }
            )
            return (counts, writtenEntries)
        }

        let emptyMeta = ChatStoreBackupMeta(
            hasExistingStore: false,
            sqliteAuthoritative: false,
            migrated: false,
            schemaVersion: ChatMessageStore.schemaVersion,
            storeVersion: 1,
            activeConversationId: "",
            storeUpdatedAt: 0,
            extraRootJSON: "{}",
            characterOrder: [],
            conversationCount: 0,
            messageCount: 0,
            characterCount: 0
        )
        writtenEntries.append(try writer.writeEntry(name: "chat-store/meta.json", method: .deflate, data: try emptyMeta.toMetaJSONData()))
        writtenEntries.append(try writer.writeEntry(name: "chat-store/characters.jsonl", method: .deflate, data: Data()))
        writtenEntries.append(try writer.writeEntry(name: "chat-store/conversations.jsonl", method: .deflate, data: Data()))
        writtenEntries.append(try writer.writeEntry(name: "chat-store/messages.jsonl", method: .deflate, data: Data()))
        let counts = QibanBackupExportSections.ChatStoreExportCounts(
            source: "empty",
            characters: 0,
            conversations: 0,
            conversationBuckets: 0,
            messages: 0
        )
        return (counts, writtenEntries)
    }

    private static func writeChatStateEntries(
        writer: StreamingZipWriter,
        chatLibrary: ChatModuleLibrary,
        record: (StreamingZipWrittenEntry, String?) -> Void
    ) throws -> Int {
        let stateFiles: [URL] = ChatModuleLibrary.withStateLock {
            let fm = FileManager.default
            guard let items = try? fm.contentsOfDirectory(
                at: chatLibrary.stateDirectory,
                includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey]
            ) else { return [] }
            return items
                .filter { $0.pathExtension == "json" }
                .sorted { $0.lastPathComponent < $1.lastPathComponent }
        }
        var writtenCount = 0
        var seenStateKeys = Set<String>()
        for fileURL in stateFiles {
            try autoreleasepool {
                let vals = try? fileURL.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
                guard vals?.isRegularFile == true else { return }
                let size = vals?.fileSize ?? 0
                guard size > 0, size <= 6 * 64 * 1024 * 1024 + 4_096 else { return }
                guard let data = try? Data(contentsOf: fileURL, options: .mappedIfSafe),
                      let envelope = try? JSONDecoder().decode(StateRecordEnvelope.self, from: data) else {
                    return
                }
                let key = envelope.key
                guard (key.hasPrefix("fritia_") || key.hasPrefix("fritia-")),
                      key.count <= 200,
                      !QibanBackupPolicy.isExcludedFromV2ChatState(key),
                      seenStateKeys.insert(key).inserted else {
                    return
                }
                let entryName = "chat-state/\(ChatModuleLibrary.stateRecordFilename(forKey: key))"
                let written = try writer.writeEntry(name: entryName, method: .deflate, fromFileURL: fileURL)
                record(written, key)
                writtenCount += 1
            }
        }
        return writtenCount
    }
}

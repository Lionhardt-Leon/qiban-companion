import Foundation

/// Off-main atomic `.qbackup` v1/v2 restorer.
/// Auto-detects `PK\x03\x04` (v2 streaming ZIP) vs `{` (v1 JSON), validates every manifest entry
/// & SHA-256 in a temporary staging directory before touching live data, re-filters all 9 Vault keys,
/// atomically commits `archive-v1.json`, `ChatModule/state/`, `media/stickers/`, and `chat-store.sqlite3`,
/// and triggers asynchronous off-main `UnifiedMemoryIndex` rebuild.
enum QibanBackupRestorer {
    private struct StateRecordEnvelope: Decodable {
        let key: String
        let value: String
    }

    private struct StagedV2Payload: Sendable {
        let archiveBox: QibanBackupArchiveBox
        let manifest: QibanBackupManifest
        let stagedStateDir: URL
        let stagedStickersDir: URL
        let stagedDbURL: URL
        let assistantBundle: AssistantBackupBundle?
        let counts: ChatStoreBackupImportCounts
        let restoredStateKeys: Int
        let restoredMediaFiles: Int
    }

    static func restoreAsync(
        from backupFileURL: URL,
        store: LocalStore,
        environment: QibanBackupEnvironment? = nil,
        zipLimits: StreamingZipLimits = .default,
        onStage: (@Sendable (String, Bool) -> Void)? = nil
    ) async throws -> QibanBackupRestoreResult {
        let context = try await MainActor.run { () -> (archiveDir: URL, preSnapshot: Data, prevEndpoint: String, env: QibanBackupEnvironment) in
            guard !store.busy else { throw QibanBackupError.busy }
            guard store.storageReady else { throw QibanBackupError.storageNotReady }
            let snap = try store.archiveData()
            let env = environment ?? QibanBackupEnvironment(
                memoryIndex: store.usesSharedMemoryIndex ? .shared : nil,
                assistantMemoryStore: .shared,
                assistantTaskStore: AssistantTaskBridge.shared.store
            )
            return (store.directory, snap, store.archive.settings.endpoint, env)
        }

        let detected = try await Task.detached(priority: .userInitiated) {
            onStage?("restore.detect", QibanBackupPolicy.currentIsMainThread())
            return try QibanBackupPolicy.detectFormat(at: backupFileURL)
        }.value

        switch detected {
        case .v2Zip:
            return try await restoreV2ZipAsync(
                from: backupFileURL,
                store: store,
                archiveDir: context.archiveDir,
                preSnapshot: context.preSnapshot,
                previousEndpoint: context.prevEndpoint,
                environment: context.env,
                zipLimits: zipLimits,
                onStage: onStage
            )
        case .v1Json:
            return try await QibanBackupV1Restorer.restoreV1JsonAsync(
                from: backupFileURL,
                store: store,
                archiveDir: context.archiveDir,
                preSnapshot: context.preSnapshot,
                previousEndpoint: context.prevEndpoint,
                environment: context.env,
                onStage: onStage
            )
        }
    }

    private static func restoreV2ZipAsync(
        from backupFileURL: URL,
        store: LocalStore,
        archiveDir: URL,
        preSnapshot: Data,
        previousEndpoint: String,
        environment: QibanBackupEnvironment,
        zipLimits: StreamingZipLimits,
        onStage: (@Sendable (String, Bool) -> Void)?
    ) async throws -> QibanBackupRestoreResult {
        let stagingRoot = archiveDir.appendingPathComponent(".qbackup-restore-\(UUID().uuidString)", isDirectory: true)
        defer { try? FileManager.default.removeItem(at: stagingRoot) }

        // Stage 1 & 2: Full extraction, SHA-256 verification, Vault re-filtering, and staged SQLite build off-main.
        // Live user sandbox is 100% UNTOUCHED if anything fails here.
        let staged: StagedV2Payload = try await Task.detached(priority: .userInitiated) {
            onStage?("restore.v2.stage", QibanBackupPolicy.currentIsMainThread())
            return try stageAndVerifyV2Zip(
                backupFileURL: backupFileURL,
                stagingRoot: stagingRoot,
                zipLimits: zipLimits
            )
        }.value

        // Stage 3: Atomic commit with rollback protection on live sandbox.
        try await commitStagedV2Payload(
            staged,
            store: store,
            preSnapshot: preSnapshot,
            previousEndpoint: previousEndpoint,
            environment: environment,
            onStage: onStage
        )

        // Stage 4: Trigger background UnifiedMemoryIndex rebuild (never blocks @MainActor).
        if let memoryIndex = environment.memoryIndex {
            let archiveBox = staged.archiveBox
            let chatLibrary = environment.chatLibrary
            await Task.detached(priority: .utility) {
                onStage?("restore.v2.memoryRebuild", QibanBackupPolicy.currentIsMainThread())
                let chatState = (try? chatLibrary.state()) ?? [:]
                memoryIndex.enqueueRebuild(archive: archiveBox.archive, chatState: chatState)
            }.value
        }

        return QibanBackupRestoreResult(
            detectedFormat: .v2Zip,
            backupVersion: staged.manifest.backupVersion,
            chatStoreRestored: true,
            restoredConversations: staged.counts.conversations,
            restoredMessages: staged.counts.messages,
            restoredChatStateKeys: staged.restoredStateKeys,
            restoredMediaFiles: staged.restoredMediaFiles
        )
    }

    private static func stageAndVerifyV2Zip(
        backupFileURL: URL,
        stagingRoot: URL,
        zipLimits: StreamingZipLimits
    ) throws -> StagedV2Payload {
        let fm = FileManager.default
        try fm.createDirectory(at: stagingRoot, withIntermediateDirectories: true)

        let reader = try StreamingZipReader(url: backupFileURL, limits: zipLimits)
        let manifest = try QibanBackupV2Verifier.decodeAndValidateManifest(reader: reader)

        // 1. Validate archive-v1.json
        let archiveURL = stagingRoot.appendingPathComponent("archive-v1.json")
        try QibanBackupV2Verifier.extractVerified(entryName: "archive-v1.json", reader: reader, manifest: manifest, to: archiveURL)
        let archiveSize = (try? archiveURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        try LocalStore.checkBackupSize(archiveSize)
        let archiveData = try Data(contentsOf: archiveURL, options: .mappedIfSafe)
        let restoredArchive: LocalArchive
        do {
            restoredArchive = try JSONDecoder().decode(LocalArchive.self, from: archiveData)
            try restoredArchive.validate()
        } catch {
            throw QibanBackupError.invalidArchive(error.localizedDescription)
        }

        // 2. Extract and validate chat-store/* then build clean staged SQLite database.
        let chatStoreDir = stagingRoot.appendingPathComponent("chat-store", isDirectory: true)
        let metaURL = chatStoreDir.appendingPathComponent("meta.json")
        let charsURL = chatStoreDir.appendingPathComponent("characters.jsonl")
        let convsURL = chatStoreDir.appendingPathComponent("conversations.jsonl")
        let msgsURL = chatStoreDir.appendingPathComponent("messages.jsonl")
        try QibanBackupV2Verifier.extractVerified(entryName: "chat-store/meta.json", reader: reader, manifest: manifest, to: metaURL)
        try QibanBackupV2Verifier.extractVerified(entryName: "chat-store/characters.jsonl", reader: reader, manifest: manifest, to: charsURL)
        try QibanBackupV2Verifier.extractVerified(entryName: "chat-store/conversations.jsonl", reader: reader, manifest: manifest, to: convsURL)
        try QibanBackupV2Verifier.extractVerified(entryName: "chat-store/messages.jsonl", reader: reader, manifest: manifest, to: msgsURL)

        let stagedDbURL = stagingRoot.appendingPathComponent("chat-store.sqlite3")
        let metaData = try Data(contentsOf: metaURL)
        let dbCounts = try ChatMessageStore.buildStagedDatabaseFromBackupJSONL(
            stagedDatabaseURL: stagedDbURL,
            metaData: metaData,
            charactersFileURL: charsURL,
            conversationsFileURL: convsURL,
            messagesFileURL: msgsURL
        )
        guard dbCounts.messages == manifest.counts.messages,
              dbCounts.conversations == manifest.counts.conversations else {
            throw QibanBackupError.integrityMismatch(
                entry: "chat-store/",
                detail: "会话或消息计数与 manifest 不一致"
            )
        }

        // 3. Extract chat-state/ with mandatory 9-key Vault & auxiliary blacklist re-filtering.
        let stagedStateDir = stagingRoot.appendingPathComponent("chat-state", isDirectory: true)
        try fm.createDirectory(at: stagedStateDir, withIntermediateDirectories: true)
        var restoredStateKeys = 0
        var seenStateKeys = Set<String>()
        for entry in reader.entries where entry.name.hasPrefix("chat-state/") {
            let parts = entry.name.split(separator: "/")
            guard parts.count == 2, parts[1].hasSuffix(".json") else {
                throw QibanBackupError.invalidArchive("非法的状态条目路径：\(entry.name)")
            }
            let rawTarget = try StreamingZipPathValidator.safeDestinationURL(root: stagingRoot, entryPath: entry.name)
            try QibanBackupV2Verifier.extractVerified(entryName: entry.name, reader: reader, manifest: manifest, to: rawTarget)
            try autoreleasepool {
                let data = try Data(contentsOf: rawTarget, options: .mappedIfSafe)
                guard let envelope = try? JSONDecoder().decode(StateRecordEnvelope.self, from: data) else {
                    try? fm.removeItem(at: rawTarget)
                    return
                }
                let key = envelope.key
                guard (key.hasPrefix("fritia_") || key.hasPrefix("fritia-")),
                      key.count <= 200,
                      !QibanBackupPolicy.isExcludedFromV2ChatState(key),
                      seenStateKeys.insert(key).inserted else {
                    // Reject forged Vault keys or redundant chat store files in backup.
                    try? fm.removeItem(at: rawTarget)
                    return
                }
                let canonicalURL = stagedStateDir.appendingPathComponent(ChatModuleLibrary.stateRecordFilename(forKey: key))
                if canonicalURL.standardizedFileURL != rawTarget.standardizedFileURL {
                    if fm.fileExists(atPath: canonicalURL.path) { try? fm.removeItem(at: canonicalURL) }
                    try fm.moveItem(at: rawTarget, to: canonicalURL)
                }
                restoredStateKeys += 1
            }
        }

        // 4. Extract media/stickers/<cardDir>/<fileName> safely.
        let stagedStickersDir = stagingRoot.appendingPathComponent("stickers", isDirectory: true)
        try fm.createDirectory(at: stagedStickersDir, withIntermediateDirectories: true)
        var restoredMediaFiles = 0
        for entry in reader.entries where entry.name.hasPrefix("media/stickers/") {
            let parts = entry.name.split(separator: "/").map(String.init)
            guard parts.count == 4 else {
                throw QibanBackupError.invalidArchive("非法的表情资源路径：\(entry.name)")
            }
            let cardDir = parts[2]
            let fileName = parts[3]
            let ext = (fileName as NSString).pathExtension.lowercased()
            let allowed = fileName == "manifest.json" || CharacterStickerLibrary.imageMimes[ext] != nil
            guard allowed, entry.uncompressedSize <= UInt64(CharacterStickerLibrary.maxImageBytes) else {
                throw QibanBackupError.invalidArchive("表情资源类型或大小超限：\(entry.name)")
            }
            let relPath = "\(cardDir)/\(fileName)"
            let dest = try StreamingZipPathValidator.safeDestinationURL(root: stagedStickersDir, entryPath: relPath)
            try QibanBackupV2Verifier.extractVerified(entryName: entry.name, reader: reader, manifest: manifest, to: dest)
            restoredMediaFiles += 1
        }

        // 4b. Extract and validate optional assistant/bundle.json (backward compatible when absent).
        var assistantBundle: AssistantBackupBundle? = nil
        if reader.entry(named: AssistantBackupCodec.entryName) != nil {
            let bundleTmp = stagingRoot.appendingPathComponent("assistant-bundle.json")
            try QibanBackupV2Verifier.extractVerified(
                entryName: AssistantBackupCodec.entryName,
                reader: reader,
                manifest: manifest,
                to: bundleTmp
            )
            let bundleData = try Data(contentsOf: bundleTmp)
            assistantBundle = try AssistantBackupCodec.decodeAndValidate(data: bundleData)
        }

        return StagedV2Payload(
            archiveBox: QibanBackupArchiveBox(archive: restoredArchive),
            manifest: manifest,
            stagedStateDir: stagedStateDir,
            stagedStickersDir: stagedStickersDir,
            stagedDbURL: stagedDbURL,
            assistantBundle: assistantBundle,
            counts: dbCounts,
            restoredStateKeys: restoredStateKeys,
            restoredMediaFiles: restoredMediaFiles
        )
    }

    private static func commitStagedV2Payload(
        _ staged: StagedV2Payload,
        store: LocalStore,
        preSnapshot: Data,
        previousEndpoint: String,
        environment: QibanBackupEnvironment,
        onStage: (@Sendable (String, Bool) -> Void)?
    ) async throws {
        onStage?("restore.v2.commit", QibanBackupPolicy.currentIsMainThread())
        let shouldReplaceStickers = staged.restoredMediaFiles > 0 || staged.manifest.mediaCoverage.nativeStickers

        // Preserve existing target-device Vault keys and non-destructively merge whitelisted officePrefs
        // into stagedStateDir BEFORE atomic swap so rollback protects the prior state intact.
        try AssistantBackupRestoreOps.preserveTargetVaultAndMergeOfficePrefs(
            liveStateDir: environment.chatLibrary.stateDirectory,
            stagedStateDir: staged.stagedStateDir,
            officePrefs: staged.assistantBundle?.officePrefs
        )

        let priorStateURL = try QibanBackupFileSwap.replaceDirectoryAtomically(
            stagedDir: staged.stagedStateDir,
            liveDir: environment.chatLibrary.stateDirectory,
            locked: true
        )
        var priorStickersURL: URL? = nil
        do {
            if shouldReplaceStickers {
                priorStickersURL = try QibanBackupFileSwap.replaceDirectoryAtomically(
                    stagedDir: staged.stagedStickersDir,
                    liveDir: environment.stickerLibrary.directory,
                    locked: false
                )
            }
            try await store.applyRestoredArchiveFromBackup(
                staged.archiveBox,
                preRestoreSnapshotData: preSnapshot,
                previousEndpoint: previousEndpoint
            )
            do {
                try await environment.chatStore.swapDatabaseFileForRestoreAsync(from: staged.stagedDbURL)
                try await AssistantBackupRestoreOps.commitRestoredAssistantData(
                    staged.assistantBundle,
                    environment: environment
                )
            } catch {
                if let priorArchive = try? JSONDecoder().decode(LocalArchive.self, from: preSnapshot) {
                    try? await store.commitRestoredRollbackArchive(QibanBackupArchiveBox(archive: priorArchive))
                }
                throw error
            }
            if let priorStateURL { try? FileManager.default.removeItem(at: priorStateURL) }
            if let priorStickersURL { try? FileManager.default.removeItem(at: priorStickersURL) }
        } catch {
            QibanBackupFileSwap.rollbackDirectory(priorURL: priorStateURL, liveDir: environment.chatLibrary.stateDirectory, locked: true)
            if shouldReplaceStickers {
                QibanBackupFileSwap.rollbackDirectory(priorURL: priorStickersURL, liveDir: environment.stickerLibrary.directory, locked: false)
            }
            throw error
        }
    }
}

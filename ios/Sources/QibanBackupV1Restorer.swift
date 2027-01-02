import Foundation

/// Atomic directory swap helpers shared between v2 and v1 backup restorers.
enum QibanBackupFileSwap {
    static func replaceDirectoryAtomically(
        stagedDir: URL,
        liveDir: URL,
        locked: Bool
    ) throws -> URL? {
        let perform: () throws -> URL? = {
            let fm = FileManager.default
            let parent = liveDir.deletingLastPathComponent()
            try fm.createDirectory(at: parent, withIntermediateDirectories: true)
            let priorURL = parent.appendingPathComponent(".\(liveDir.lastPathComponent)-prior-\(UUID().uuidString)", isDirectory: true)
            let hadLive = fm.fileExists(atPath: liveDir.path)
            if hadLive {
                try fm.moveItem(at: liveDir, to: priorURL)
            }
            do {
                try fm.moveItem(at: stagedDir, to: liveDir)
            } catch {
                if hadLive && fm.fileExists(atPath: priorURL.path) && !fm.fileExists(atPath: liveDir.path) {
                    try? fm.moveItem(at: priorURL, to: liveDir)
                }
                throw error
            }
            return hadLive ? priorURL : nil
        }
        return locked ? try ChatModuleLibrary.withStateLock(perform) : try perform()
    }

    static func rollbackDirectory(priorURL: URL?, liveDir: URL, locked: Bool, removeIfNoPrior: Bool = false) {
        let perform = {
            let fm = FileManager.default
            guard let priorURL else {
                if removeIfNoPrior {
                    try? fm.removeItem(at: liveDir)
                }
                return
            }
            if fm.fileExists(atPath: priorURL.path) {
                try? fm.removeItem(at: liveDir)
                try? fm.moveItem(at: priorURL, to: liveDir)
            }
        }
        if locked {
            ChatModuleLibrary.withStateLock(perform)
        } else {
            perform()
        }
    }
}

/// 100% backward-compatible `.qbackup` v1 JSON restorer (supports both Android `qiban-mobile-backup/1`
/// envelopes with `chatStorage` and iOS bare `LocalArchive` JSON files).
/// Always overrides stale `sqlite_authoritative = "1"` via `ChatMessageStoreMigrator.migrateAsync(force: true)`
/// when `fritia_next_chat_store` is present, or cleanly resets `chat-store.sqlite3` when absent.
enum QibanBackupV1Restorer {
    private struct StateRecordEnvelope: Encodable {
        let key: String
        let value: String
    }

    private struct ParsedV1Payload: Sendable {
        let archiveBox: QibanBackupArchiveBox
        let stagedStateDir: URL?
        let restoredStateKeys: Int
        let hasLegacyChatStore: Bool
    }

    static func restoreV1JsonAsync(
        from backupFileURL: URL,
        store: LocalStore,
        archiveDir: URL,
        preSnapshot: Data,
        previousEndpoint: String,
        environment: QibanBackupEnvironment,
        onStage: (@Sendable (String, Bool) -> Void)?
    ) async throws -> QibanBackupRestoreResult {
        let stagingRoot = archiveDir.appendingPathComponent(".qbackup-v1-restore-\(UUID().uuidString)", isDirectory: true)
        defer { try? FileManager.default.removeItem(at: stagingRoot) }

        let parsed: ParsedV1Payload = try await Task.detached(priority: .userInitiated) {
            onStage?("restore.v1.parse", QibanBackupPolicy.currentIsMainThread())
            return try parseAndStageV1(backupFileURL: backupFileURL, stagingRoot: stagingRoot)
        }.value

        var priorStateURL: URL? = nil
        var didSwapStateDir = false
        var pendingKeychain: PendingBackupKeychainTransition?
        do {
            if let stagedStateDir = parsed.stagedStateDir {
                try AssistantBackupRestoreOps.preserveTargetVaultAndMergeOfficePrefs(
                    liveStateDir: environment.chatLibrary.stateDirectory,
                    stagedStateDir: stagedStateDir,
                    officePrefs: nil
                )
                priorStateURL = try QibanBackupFileSwap.replaceDirectoryAtomically(
                    stagedDir: stagedStateDir,
                    liveDir: environment.chatLibrary.stateDirectory,
                    locked: true
                )
                didSwapStateDir = true
            }
            pendingKeychain = try await store.applyRestoredArchiveFromBackup(
                parsed.archiveBox,
                preRestoreSnapshotData: preSnapshot,
                previousEndpoint: previousEndpoint
            )
        } catch {
            QibanBackupFileSwap.rollbackDirectory(
                priorURL: priorStateURL,
                liveDir: environment.chatLibrary.stateDirectory,
                locked: true,
                removeIfNoPrior: didSwapStateDir
            )
            throw error
        }

        // Coordinate ChatMessageStore: force-migrate v1 fritia_next_chat_store (bypassing stale sqlite_authoritative),
        // or cleanly reset stale chat-store.sqlite3 if v1 carried no chat store.
        let chatStoreRestored: Bool
        let restoredConvs: Int
        let restoredMsgs: Int
        var priorDbURL: URL? = nil
        var touchedDb = false
        do {
            if parsed.hasLegacyChatStore {
                priorDbURL = try await environment.chatStore.snapshotDatabaseBundleForRestoreAsync()
                touchedDb = true
                let migration = try await ChatMessageStoreMigrator.migrateAsync(
                    store: environment.chatStore,
                    chatLibrary: environment.chatLibrary,
                    force: true,
                    verifyRoundTrip: false
                )
                chatStoreRestored = (migration.status == .migrated)
                restoredConvs = migration.conversationCount
                restoredMsgs = migration.messageCount
            } else {
                priorDbURL = try await environment.chatStore.resetDatabaseForRestoreAsync()
                touchedDb = true
                chatStoreRestored = false
                restoredConvs = 0
                restoredMsgs = 0
            }
            await store.finalizeRestoredBackupKeychain(pendingKeychain)
            await environment.chatStore.cleanupPriorDatabaseAsync(priorURL: priorDbURL)
            if let priorStateURL { try? FileManager.default.removeItem(at: priorStateURL) }
        } catch {
            if touchedDb {
                await environment.chatStore.rollbackSwappedDatabaseAsync(priorURL: priorDbURL)
            }
            if let priorArchive = try? JSONDecoder().decode(LocalArchive.self, from: preSnapshot) {
                try? await store.rollbackRestoredArchiveFromBackup(
                    QibanBackupArchiveBox(archive: priorArchive),
                    keychainTransition: pendingKeychain
                )
            }
            QibanBackupFileSwap.rollbackDirectory(
                priorURL: priorStateURL,
                liveDir: environment.chatLibrary.stateDirectory,
                locked: true,
                removeIfNoPrior: didSwapStateDir
            )
            throw error
        }

        if let memoryIndex = environment.memoryIndex {
            let archiveBox = parsed.archiveBox
            let chatLibrary = environment.chatLibrary
            await Task.detached(priority: .utility) {
                onStage?("restore.v1.memoryRebuild", QibanBackupPolicy.currentIsMainThread())
                let chatState = (try? chatLibrary.state()) ?? [:]
                memoryIndex.enqueueRebuild(archive: archiveBox.archive, chatState: chatState)
            }.value
        }

        return QibanBackupRestoreResult(
            detectedFormat: .v1Json,
            backupVersion: 1,
            chatStoreRestored: chatStoreRestored,
            restoredConversations: restoredConvs,
            restoredMessages: restoredMsgs,
            restoredChatStateKeys: parsed.restoredStateKeys,
            restoredMediaFiles: 0
        )
    }

    private static func parseAndStageV1(
        backupFileURL: URL,
        stagingRoot: URL
    ) throws -> ParsedV1Payload {
        let size = (try? backupFileURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        try LocalStore.checkBackupSize(size)
        let handle = try FileHandle(forReadingFrom: backupFileURL)
        defer { try? handle.close() }
        let rawData = try handle.read(upToCount: QibanBackupPolicy.maxV1BackupBytes + 1) ?? Data()
        try LocalStore.checkBackupSize(rawData.count)
        let trimmedData = stripOptionalUTF8BOM(rawData)

        guard let rootObj = (try? JSONSerialization.jsonObject(with: trimmedData)) as? [String: Any] else {
            throw QibanBackupError.invalidArchive("旧版 JSON 备份格式无效。")
        }

        if let schema = rootObj["schema"] as? String {
            guard schema == QibanBackupPolicy.androidV1Schema else {
                throw QibanBackupError.unsupportedFormat("不支持的旧版备份 schema：\(schema)")
            }
            guard let nativeObj = rootObj["nativeArchive"] as? [String: Any],
                  JSONSerialization.isValidJSONObject(nativeObj) else {
                throw QibanBackupError.invalidArchive("完整备份缺少 nativeArchive。")
            }
            let nativeData = try JSONSerialization.data(withJSONObject: nativeObj)
            let archive = try JSONDecoder().decode(LocalArchive.self, from: nativeData)
            try archive.validate()

            guard let chatStorage = rootObj["chatStorage"] as? [String: Any] else {
                throw QibanBackupError.invalidArchive("完整备份缺少 chatStorage。")
            }
            let fm = FileManager.default
            let stagedStateDir = stagingRoot.appendingPathComponent("chat-state", isDirectory: true)
            try fm.createDirectory(at: stagedStateDir, withIntermediateDirectories: true)

            var restoredKeys = 0
            var hasLegacyChatStore = false
            for (key, rawVal) in chatStorage {
                guard let strVal = rawVal as? String else {
                    throw QibanBackupError.invalidArchive("chatStorage[\(key)] 必须是字符串。")
                }
                guard (key.hasPrefix("fritia_") || key.hasPrefix("fritia-")),
                      key.count <= 200,
                      !QibanBackupPolicy.isExcludedFromV1ChatStorage(key) else {
                    continue
                }
                let encoded = try JSONEncoder().encode(StateRecordEnvelope(key: key, value: strVal))
                let target = stagedStateDir.appendingPathComponent(ChatModuleLibrary.stateRecordFilename(forKey: key))
                try encoded.write(to: target, options: [.atomic, .completeFileProtection])
                restoredKeys += 1
                if key == ChatMessageStoreMigrator.chatStoreKey {
                    hasLegacyChatStore = true
                }
            }
            return ParsedV1Payload(
                archiveBox: QibanBackupArchiveBox(archive: archive),
                stagedStateDir: stagedStateDir,
                restoredStateKeys: restoredKeys,
                hasLegacyChatStore: hasLegacyChatStore
            )
        }

        // Bare iOS legacy LocalArchive JSON (schemaVersion 1..3).
        let archive = try JSONDecoder().decode(LocalArchive.self, from: trimmedData)
        try archive.validate()
        return ParsedV1Payload(
            archiveBox: QibanBackupArchiveBox(archive: archive),
            stagedStateDir: nil,
            restoredStateKeys: 0,
            hasLegacyChatStore: false
        )
    }

    private static func stripOptionalUTF8BOM(_ data: Data) -> Data {
        if data.count >= 3, data[data.startIndex] == 0xEF,
           data[data.startIndex + 1] == 0xBB,
           data[data.startIndex + 2] == 0xBF {
            return Data(data.dropFirst(3))
        }
        return data
    }
}

/// Thin `@MainActor` archive-commit bridge keeping `LocalStore.swift` at Δ = 0 lines.
extension LocalStore {
    func applyRestoredArchiveFromBackup(
        _ box: QibanBackupArchiveBox,
        preRestoreSnapshotData: Data,
        previousEndpoint: String
    ) throws -> PendingBackupKeychainTransition {
        let restored = box.archive
        guard !busy else { throw QibanBackupError.busy }
        guard storageReady else { throw QibanBackupError.storageNotReady }
        try restored.validate()
        let snapshot = directory.appendingPathComponent("before-restore-\(UUID().uuidString).json")
        try preRestoreSnapshotData.write(to: snapshot, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        pruneRestoreSnapshots(keep: 2)

        let endpointChanged = APIKeyStore.identity(restored.settings.endpoint) != APIKeyStore.identity(previousEndpoint)
        let oldKey = endpointChanged ? try APIKeyStore.read(forSavedEndpoint: previousEndpoint) : ""
        // Do NOT wipe old Keychain key yet; finalize only after DB, assistant, and game-state commit.
        try commit(restored)
        return PendingBackupKeychainTransition(
            endpointChanged: endpointChanged,
            previousEndpoint: previousEndpoint,
            previousKey: oldKey
        )
    }

    func finalizeRestoredBackupKeychain(_ transition: PendingBackupKeychainTransition?) {
        guard let transition, transition.endpointChanged else { return }
        try? APIKeyStore.write("", for: transition.previousEndpoint)
    }

    func rollbackRestoredArchiveFromBackup(
        _ box: QibanBackupArchiveBox,
        keychainTransition: PendingBackupKeychainTransition?
    ) throws {
        if let transition = keychainTransition, transition.endpointChanged {
            try? APIKeyStore.write(transition.previousKey, for: transition.previousEndpoint)
        }
        try commit(box.archive)
    }
}

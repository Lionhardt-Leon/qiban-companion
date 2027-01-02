import Foundation

/// Two-phase Keychain transition handle so old endpoint API keys are NEVER wiped
/// until backup archive, SQLite, assistant data, and game state all commit successfully.
struct PendingBackupKeychainTransition: Sendable {
    let endpointChanged: Bool
    let previousEndpoint: String
    let previousKey: String

    static let none = PendingBackupKeychainTransition(
        endpointChanged: false,
        previousEndpoint: "",
        previousKey: ""
    )
}

/// Defense-in-depth helpers for `.qbackup` v2 export/restore:
/// recursive archive secret stripping, `chat-state/` byte limits matching Android,
/// optional `game-state.json` symmetric packing/swap/rollback, and SQLite snapshot rollback.
enum QibanBackupSafetyHelpers {
    static let chatStateMaxRecordUtf8Bytes = 64 * 1024 * 1024
    static let chatStateMaxTotalUtf8Bytes = 128 * 1024 * 1024
    static let chatStateMaxSingleFileBytes: UInt64 = 2 * UInt64(chatStateMaxRecordUtf8Bytes) + 4_096
    static let gameStateMaxBytes = 40 * 1024 * 1024

    static let archiveSensitiveKeys: Set<String> = [
        "apikey", "api_key", "api-key", "x-api-key", "x-qw-api-key",
        "serperapikey", "serper_api_key", "qweatherapikey",
        "password", "authorization", "webdavpassword"
    ]

    /// Recursively removes sensitive credential field names (case-insensitive) from JSON trees.
    static func stripSensitiveArchiveFields(_ node: Any) -> (sanitized: Any, stripped: Bool) {
        if let arr = node as? [Any] {
            var anyStripped = false
            let mapped = arr.map { elem -> Any in
                let res = stripSensitiveArchiveFields(elem)
                if res.stripped { anyStripped = true }
                return res.sanitized
            }
            return (mapped, anyStripped)
        }
        if let dict = node as? [String: Any] {
            var anyStripped = false
            var out: [String: Any] = [:]
            out.reserveCapacity(dict.count)
            for (k, v) in dict {
                if archiveSensitiveKeys.contains(k.lowercased()) {
                    anyStripped = true
                    continue
                }
                let res = stripSensitiveArchiveFields(v)
                if res.stripped { anyStripped = true }
                out[k] = res.sanitized
            }
            return (out, anyStripped)
        }
        return (node, false)
    }

    /// Returns sanitized UTF-8 JSON bytes if any sensitive key was detected and stripped;
    /// returns `nil` when clean so normal exports keep zero-copy file streaming.
    static func sanitizedArchiveBytesIfStripped(from source: QibanArchiveExportSource) throws -> Data? {
        let rawData: Data
        switch source {
        case .file(let url):
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
            try LocalStore.checkBackupSize(size)
            rawData = try Data(contentsOf: url, options: .mappedIfSafe)
        case .encodedData(let data):
            try LocalStore.checkBackupSize(data.count)
            rawData = data
        }
        guard let obj = try? JSONSerialization.jsonObject(with: rawData) else {
            return nil
        }
        let result = stripSensitiveArchiveFields(obj)
        guard result.stripped else {
            return nil
        }
        let sanitized = try JSONSerialization.data(withJSONObject: result.sanitized, options: [.sortedKeys])
        try LocalStore.checkBackupSize(sanitized.count)
        return sanitized
    }

    static func validateChatStateFileLimit(
        entryName: String,
        sizeBytes: UInt64,
        maxFileBytes: UInt64 = chatStateMaxSingleFileBytes
    ) throws {
        guard sizeBytes <= maxFileBytes else {
            throw QibanBackupError.invalidArchive("单条通讯记录超过读取上限：\(entryName)")
        }
    }

    static func validateChatStateRecordLimit(
        entryName: String,
        recordUtf8Bytes: Int,
        runningTotalBytes: inout Int,
        maxRecordBytes: Int = chatStateMaxRecordUtf8Bytes,
        maxTotalBytes: Int = chatStateMaxTotalUtf8Bytes
    ) throws {
        guard recordUtf8Bytes <= maxRecordBytes else {
            throw QibanBackupError.invalidArchive("单条通讯记录超过 UTF-8 字节上限：\(entryName)")
        }
        guard recordUtf8Bytes <= maxTotalBytes - runningTotalBytes else {
            throw QibanBackupError.invalidArchive("通讯资料总量超过上限。")
        }
        runningTotalBytes += recordUtf8Bytes
    }

    static func writeOptionalGameState(
        writer: StreamingZipWriter,
        cardGameLibrary: CardGameLibrary?,
        record: (StreamingZipWrittenEntry) -> Void
    ) throws {
        guard let stateURL = cardGameLibrary?.stateFileURL,
              FileManager.default.fileExists(atPath: stateURL.path) else {
            return
        }
        let size = (try? stateURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        guard size > 0, size <= gameStateMaxBytes else { return }
        let data = try Data(contentsOf: stateURL, options: .mappedIfSafe)
        guard let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              obj["preferences"] is [String: Any] else {
            return
        }
        let written = try writer.writeEntry(name: "game-state.json", method: .deflate, fromFileURL: stateURL)
        record(written)
    }

    static func stageOptionalGameState(
        reader: StreamingZipReader,
        manifest: QibanBackupManifest,
        stagingRoot: URL
    ) throws -> URL? {
        guard let entry = reader.entry(named: "game-state.json") else {
            return nil
        }
        guard entry.uncompressedSize <= UInt64(gameStateMaxBytes) else {
            throw QibanBackupError.invalidArchive("牌桌存档超过大小上限。")
        }
        let dest = stagingRoot.appendingPathComponent("game-state.json")
        try QibanBackupV2Verifier.extractVerified(
            entryName: "game-state.json",
            reader: reader,
            manifest: manifest,
            to: dest
        )
        let data = try Data(contentsOf: dest, options: .mappedIfSafe)
        guard data.count <= gameStateMaxBytes,
              let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              parsed["preferences"] is [String: Any] else {
            throw QibanBackupError.invalidArchive("牌桌存档无效。")
        }
        return dest
    }

    static func replaceFileAtomically(stagedURL: URL, liveURL: URL) throws -> URL? {
        let fm = FileManager.default
        let parent = liveURL.deletingLastPathComponent()
        try fm.createDirectory(at: parent, withIntermediateDirectories: true)
        let priorURL = parent.appendingPathComponent(".\(liveURL.lastPathComponent)-prior-\(UUID().uuidString)")
        let hadLive = fm.fileExists(atPath: liveURL.path)
        if hadLive {
            try fm.moveItem(at: liveURL, to: priorURL)
        }
        do {
            try fm.moveItem(at: stagedURL, to: liveURL)
        } catch {
            if hadLive && fm.fileExists(atPath: priorURL.path) && !fm.fileExists(atPath: liveURL.path) {
                try? fm.moveItem(at: priorURL, to: liveURL)
            }
            throw error
        }
        return hadLive ? priorURL : nil
    }

    static func rollbackFile(priorURL: URL?, liveURL: URL, removeIfNoPrior: Bool = false) {
        let fm = FileManager.default
        guard let priorURL else {
            if removeIfNoPrior {
                try? fm.removeItem(at: liveURL)
            }
            return
        }
        if fm.fileExists(atPath: priorURL.path) {
            try? fm.removeItem(at: liveURL)
            try? fm.moveItem(at: priorURL, to: liveURL)
        }
    }

    static func cleanupFile(_ url: URL?) {
        guard let url else { return }
        try? FileManager.default.removeItem(at: url)
    }

    static func removeDatabaseBundle(baseURL: URL) {
        let fm = FileManager.default
        for suffix in ["", "-wal", "-shm"] {
            let path = baseURL.path + suffix
            if fm.fileExists(atPath: path) {
                try? fm.removeItem(atPath: path)
            }
        }
    }

    static func restoreDatabaseBundle(priorURL: URL, liveURL: URL) {
        let fm = FileManager.default
        removeDatabaseBundle(baseURL: liveURL)
        for suffix in ["", "-wal", "-shm"] {
            let src = URL(fileURLWithPath: priorURL.path + suffix)
            let dst = URL(fileURLWithPath: liveURL.path + suffix)
            if fm.fileExists(atPath: src.path) {
                try? fm.moveItem(at: src, to: dst)
            }
        }
    }
}

extension ChatMessageStore {
    func snapshotDatabaseBundleForRestoreAsync() async throws -> URL? {
        try await performOffMainThrowing(operation: "backup.snapshotDB") { store in
            try store.withClosedHandleForRestoreLocked { liveURL in
                let fm = FileManager.default
                guard fm.fileExists(atPath: liveURL.path) else { return nil }
                let priorURL = liveURL.deletingLastPathComponent()
                    .appendingPathComponent(".chat-store-prior-\(UUID().uuidString).sqlite3")
                for suffix in ["", "-wal", "-shm"] {
                    let src = URL(fileURLWithPath: liveURL.path + suffix)
                    let dst = URL(fileURLWithPath: priorURL.path + suffix)
                    if fm.fileExists(atPath: src.path) {
                        try fm.copyItem(at: src, to: dst)
                    }
                }
                return priorURL
            }
        }
    }

    func rollbackSwappedDatabaseAsync(priorURL: URL?) async {
        try? await performOffMainThrowing(operation: "backup.rollbackDB") { store in
            try store.withClosedHandleForRestoreLocked { liveURL in
                if let priorURL {
                    QibanBackupSafetyHelpers.restoreDatabaseBundle(priorURL: priorURL, liveURL: liveURL)
                } else {
                    QibanBackupSafetyHelpers.removeDatabaseBundle(baseURL: liveURL)
                }
            }
        }
    }

    func cleanupPriorDatabaseAsync(priorURL: URL?) async {
        guard let priorURL else { return }
        await Task.detached(priority: .utility) {
            QibanBackupSafetyHelpers.removeDatabaseBundle(baseURL: priorURL)
        }.value
    }
}

extension QibanBackupRestorer {
    static func commitStagedV2PayloadWithRollback(
        archiveBox: QibanBackupArchiveBox,
        manifest: QibanBackupManifest,
        stagedStateDir: URL,
        stagedStickersDir: URL,
        stagedDbURL: URL,
        stagedGameStateURL: URL?,
        assistantBundle: AssistantBackupBundle?,
        restoredMediaFiles: Int,
        store: LocalStore,
        preSnapshot: Data,
        previousEndpoint: String,
        environment: QibanBackupEnvironment,
        onStage: (@Sendable (String, Bool) -> Void)?
    ) async throws {
        onStage?("restore.v2.commit", QibanBackupPolicy.currentIsMainThread())
        let shouldReplaceStickers = restoredMediaFiles > 0 || manifest.mediaCoverage.nativeStickers

        try AssistantBackupRestoreOps.preserveTargetVaultAndMergeOfficePrefs(
            liveStateDir: environment.chatLibrary.stateDirectory,
            stagedStateDir: stagedStateDir,
            officePrefs: assistantBundle?.officePrefs
        )

        let priorStateURL = try QibanBackupFileSwap.replaceDirectoryAtomically(
            stagedDir: stagedStateDir, liveDir: environment.chatLibrary.stateDirectory, locked: true
        )
        var priorStickersURL: URL?, didSwapStickers = false
        var pendingKeychain: PendingBackupKeychainTransition?, didCommitArchive = false
        var didSwapDb = false, priorDbURL: URL?
        var assistantRollback: AssistantBackupRestoreOps.RollbackSnapshot?
        var priorGameStateURL: URL?, didSwapGameState = false
        do {
            if shouldReplaceStickers {
                priorStickersURL = try QibanBackupFileSwap.replaceDirectoryAtomically(
                    stagedDir: stagedStickersDir, liveDir: environment.stickerLibrary.directory, locked: false
                )
                didSwapStickers = true
            }
            pendingKeychain = try await store.applyRestoredArchiveFromBackup(
                archiveBox, preRestoreSnapshotData: preSnapshot, previousEndpoint: previousEndpoint
            )
            didCommitArchive = true
            priorDbURL = try await environment.chatStore.swapDatabaseFileForRestoreAsync(from: stagedDbURL)
            didSwapDb = true
            assistantRollback = try await AssistantBackupRestoreOps.commitRestoredAssistantData(
                assistantBundle, environment: environment
            )
            if let stagedGame = stagedGameStateURL, let gameLib = environment.cardGameLibrary {
                priorGameStateURL = try QibanBackupSafetyHelpers.replaceFileAtomically(
                    stagedURL: stagedGame, liveURL: gameLib.stateFileURL
                )
                didSwapGameState = true
            }
            await store.finalizeRestoredBackupKeychain(pendingKeychain)
            await environment.chatStore.cleanupPriorDatabaseAsync(priorURL: priorDbURL)
            QibanBackupSafetyHelpers.cleanupFile(priorGameStateURL)
            if let priorStateURL { try? FileManager.default.removeItem(at: priorStateURL) }
            if let priorStickersURL { try? FileManager.default.removeItem(at: priorStickersURL) }
        } catch {
            if didSwapGameState, let gameLib = environment.cardGameLibrary {
                QibanBackupSafetyHelpers.rollbackFile(priorURL: priorGameStateURL, liveURL: gameLib.stateFileURL, removeIfNoPrior: true)
            }
            if didSwapDb {
                await environment.chatStore.rollbackSwappedDatabaseAsync(priorURL: priorDbURL)
            }
            // Rebuild assistant FTS only after SQLite has been rolled back to the prior database.
            await AssistantBackupRestoreOps.rollbackRestoredAssistantData(assistantRollback, environment: environment)
            if didCommitArchive, let priorArchive = try? JSONDecoder().decode(LocalArchive.self, from: preSnapshot) {
                try? await store.rollbackRestoredArchiveFromBackup(
                    QibanBackupArchiveBox(archive: priorArchive), keychainTransition: pendingKeychain
                )
            }
            QibanBackupFileSwap.rollbackDirectory(priorURL: priorStateURL, liveDir: environment.chatLibrary.stateDirectory, locked: true, removeIfNoPrior: true)
            if didSwapStickers {
                QibanBackupFileSwap.rollbackDirectory(priorURL: priorStickersURL, liveDir: environment.stickerLibrary.directory, locked: false, removeIfNoPrior: true)
            }
            throw error
        }
    }
}

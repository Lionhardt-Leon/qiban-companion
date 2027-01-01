import Foundation
import UniformTypeIdentifiers
import XCTest
@testable import QibanCompanion

final class QibanBackupCompatAndSafetyTests: XCTestCase {
    private struct Sandbox {
        let root: URL
        let store: LocalStore
        let chatLibrary: ChatModuleLibrary
        let chatStore: ChatMessageStore
        let stickerLibrary: CharacterStickerLibrary
        let memoryIndex: UnifiedMemoryIndex

        var env: QibanBackupEnvironment {
            QibanBackupEnvironment(
                chatLibrary: chatLibrary,
                chatStore: chatStore,
                stickerLibrary: stickerLibrary,
                memoryIndex: memoryIndex,
                appVersion: "0.49.0"
            )
        }

        func close() {
            chatStore.close()
            memoryIndex.close()
        }
    }

    @MainActor
    private func makeSandbox(_ prefix: String) throws -> Sandbox {
        let root = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        let store = LocalStore(directory: root.appendingPathComponent("Archive", isDirectory: true), readKey: { "" })
        let chatDir = root.appendingPathComponent("ChatModule", isDirectory: true)
        let chatLibrary = ChatModuleLibrary(directory: chatDir)
        let chatStore = ChatMessageStore(
            url: chatDir.appendingPathComponent("chat-store.sqlite3"),
            notificationCenter: NotificationCenter()
        )
        let stickerLibrary = CharacterStickerLibrary(
            directory: chatDir.appendingPathComponent("stickers", isDirectory: true)
        )
        let memoryIndex = UnifiedMemoryIndex(
            url: root.appendingPathComponent("UnifiedMemoryIndex/memory.sqlite3"),
            notificationCenter: NotificationCenter()
        )
        return Sandbox(
            root: root,
            store: store,
            chatLibrary: chatLibrary,
            chatStore: chatStore,
            stickerLibrary: stickerLibrary,
            memoryIndex: memoryIndex
        )
    }

    @MainActor
    func testV2ExportAutomaticallyFallsBackToLegacyJsonWhenSqliteAbsent() async throws {
        let src = try makeSandbox("qbackup-fallback-src")
        let dst = try makeSandbox("qbackup-fallback-dst")
        defer {
            src.close()
            dst.close()
            try? FileManager.default.removeItem(at: src.root)
            try? FileManager.default.removeItem(at: dst.root)
        }

        let legacyChatJSON = """
        {"version":1,"activeConversationId":"private:c1","updatedAt":1735000005000,
         "characters":[{"id":"c1","name":"旧态角色"}],
         "conversations":[{"id":"private:c1","type":"private","title":"旧态会话","mode":"companion","createdAt":1735000000000,"updatedAt":1735000005000}],
         "messages":{"private:c1":[{"id":"m_legacy_1","role":"user","text":"来自尚未开启SQLite的旧态消息","createdAt":1735000001000}]}}
        """
        _ = try src.chatLibrary.persist(key: ChatMessageStoreMigrator.chatStoreKey, value: legacyChatJSON)
        let srcMetrics = await src.chatStore.metricsAsync()
        XCTAssertFalse(srcMetrics.exists, "Source must not have chat-store.sqlite3")

        let backupURL = src.root.appendingPathComponent("fallback.qbackup")
        let exported = try await QibanBackupExporter.exportAsync(store: src.store, to: backupURL, environment: src.env)
        XCTAssertEqual(exported.manifest.chatStoreSource, "legacy_json_fallback")
        XCTAssertEqual(exported.manifest.counts.messages, 1)
        XCTAssertEqual(exported.manifest.counts.conversations, 1)

        let restored = try await QibanBackupRestorer.restoreAsync(from: backupURL, store: dst.store, environment: dst.env)
        XCTAssertEqual(restored.restoredMessages, 1)
        let dstMetrics = await dst.chatStore.metricsAsync()
        XCTAssertTrue(dstMetrics.sqliteAuthoritative)
        XCTAssertEqual(dstMetrics.messageCount, 1)
    }

    @MainActor
    func testV1BackwardCompatOverridesSqliteAuthoritativeViaForceMigrateAndResetsWhenAbsent() async throws {
        let sb = try makeSandbox("qbackup-v1-compat")
        defer {
            sb.close()
            try? FileManager.default.removeItem(at: sb.root)
        }

        // Seed existing authoritative SQLite store with sqlite_authoritative = "1".
        let livePatch = try JSONSerialization.data(withJSONObject: [
            "activeConversationId": "private:live",
            "upsertConversations": [["id": "private:live", "type": "private", "title": "现存会话", "mode": "companion"]]
        ])
        _ = try await sb.chatStore.patchMetaAsync(patchJSON: livePatch)
        let liveMsg = try JSONSerialization.data(withJSONObject: [[
            "id": "live_1", "role": "user", "text": "LIVE_NEW_MSG", "createdAt": 1_735_900_000_000
        ]])
        _ = try await sb.chatStore.upsertMessagesAsync(convId: "private:live", messagesJSON: liveMsg)
        let before = await sb.chatStore.metricsAsync()
        XCTAssertTrue(before.sqliteAuthoritative)

        // Sub-case A: Android v1 qiban-mobile-backup/1 with chatStorage + fritia_next_chat_store + forged Vault key.
        var v1Archive = LocalArchive()
        v1Archive.schemaVersion = 3
        v1Archive.memories = "来自 V1 完整备份的记忆"
        let nativeObj = try XCTUnwrap(JSONSerialization.jsonObject(with: JSONEncoder().encode(v1Archive)) as? [String: Any])
        let v1ChatStoreJSON = """
        {"version":1,"activeConversationId":"private:v1","updatedAt":1735000009000,
         "characters":[{"id":"v1_char","name":"V1角色"}],
         "conversations":[{"id":"private:v1","type":"private","title":"V1旧会话","mode":"companion","createdAt":1735000000000,"updatedAt":1735000009000}],
         "messages":{"private:v1":[{"id":"v1_m1","role":"assistant","text":"LEGACY_V1_MSG","createdAt":1735000001000}]}}
        """
        let v1FullObj: [String: Any] = [
            "schema": "qiban-mobile-backup/1",
            "nativeArchive": nativeObj,
            "chatStorage": [
                "fritia_next_chat_store": v1ChatStoreJSON,
                "fritia_qiban_rpg_store_v1": #"{"campaigns":{}}"#,
                "fritia_qiban_group_pool_v1": #"{"extraKeysText":"sk-forged-must-drop"}"#
            ]
        ]
        let v1FullURL = sb.root.appendingPathComponent("android-v1.qbackup")
        try JSONSerialization.data(withJSONObject: v1FullObj).write(to: v1FullURL)

        // Seed existing device Vault key that MUST survive v1 full restore.
        let deviceVaultValue = #"{"baseUrl":"https://api.example.com/v1","apiKey":"qiban-vault:device01"}"#
        let savedDeviceVaultValue = try XCTUnwrap(
            try sb.chatLibrary.persist(key: "fritia_qiban_group_pool_v1", value: deviceVaultValue)
        )

        let resFull = try await QibanBackupRestorer.restoreAsync(from: v1FullURL, store: sb.store, environment: sb.env)
        XCTAssertEqual(resFull.detectedFormat, .v1Json)
        XCTAssertTrue(resFull.chatStoreRestored)
        XCTAssertEqual(resFull.restoredMessages, 1)
        XCTAssertEqual(sb.store.archive.memories, "来自 V1 完整备份的记忆")

        let afterFullState = try sb.chatLibrary.state()
        XCTAssertEqual(afterFullState["fritia_qiban_rpg_store_v1"], #"{"campaigns":{}}"#)
        let restoredVaultRaw = try XCTUnwrap(
            afterFullState["fritia_qiban_group_pool_v1"],
            "Device Vault key must survive v1 restore and ignore forged backup key"
        )
        XCTAssertEqual(restoredVaultRaw, savedDeviceVaultValue, "Device Vault key must survive v1 restore byte-for-byte")
        XCTAssertFalse(restoredVaultRaw.contains("sk-forged-must-drop"), "Forged backup Vault key must be ignored")
        let exportedAfterV1 = try sb.chatStore.exportLegacyStoreJSONData()
        let exportedText = String(decoding: exportedAfterV1, as: UTF8.self)
        XCTAssertTrue(exportedText.contains("LEGACY_V1_MSG"))
        XCTAssertFalse(exportedText.contains("LIVE_NEW_MSG"), "force: true migration must replace stale authoritative store")

        // Re-mark sqlite_authoritative = "1", then test Sub-case B: bare iOS v1 JSON with UTF-8 BOM & no chat store.
        _ = try await sb.chatStore.upsertMessagesAsync(convId: "private:v1", messagesJSON: liveMsg)
        let beforeBare = await sb.chatStore.metricsAsync()
        XCTAssertTrue(beforeBare.sqliteAuthoritative)

        var bareArchive = LocalArchive()
        bareArchive.schemaVersion = 3
        bareArchive.memories = "来自 iOS 裸 V1 JSON 的记忆"
        var bomPayload = Data([0xEF, 0xBB, 0xBF, 0x20, 0x0A])
        bomPayload.append(try JSONEncoder().encode(bareArchive))
        let bareURL = sb.root.appendingPathComponent("ios-bare-v1.json")
        try bomPayload.write(to: bareURL)

        let resBare = try await QibanBackupRestorer.restoreAsync(from: bareURL, store: sb.store, environment: sb.env)
        XCTAssertEqual(resBare.detectedFormat, .v1Json)
        XCTAssertFalse(resBare.chatStoreRestored)
        XCTAssertEqual(sb.store.archive.memories, "来自 iOS 裸 V1 JSON 的记忆")
        let afterBareMetrics = await sb.chatStore.metricsAsync()
        XCTAssertFalse(afterBareMetrics.exists, "Bare v1 restore without fritia_next_chat_store must cleanly reset stale SQLite DB")
        XCTAssertFalse(afterBareMetrics.sqliteAuthoritative)
        XCTAssertEqual(afterBareMetrics.messageCount, 0)
    }

    @MainActor
    func testTamperedSha256RollsBackAtomicallyWithZeroTempResidueAndBlocksForgedV2VaultKeys() async throws {
        let sb = try makeSandbox("qbackup-atomic-rollback")
        let donor = try makeSandbox("qbackup-donor")
        defer {
            sb.close()
            donor.close()
            try? FileManager.default.removeItem(at: sb.root)
            try? FileManager.default.removeItem(at: donor.root)
        }

        // Seed live sandbox with precious data that MUST survive failed restore intact.
        var keepArchive = sb.store.archive
        keepArchive.schemaVersion = 3
        keepArchive.memories = "KEEP_PRECIOUS_ARCHIVE"
        try sb.store.commit(keepArchive)
        _ = try sb.chatLibrary.persist(key: "fritia_qiban_rpg_store_v1", value: #"{"keep":"KEEP_RPG"}"#)
        let keepPatch = try JSONSerialization.data(withJSONObject: [
            "upsertConversations": [["id": "private:keep", "type": "private", "title": "保留", "mode": "companion"]]
        ])
        _ = try await sb.chatStore.patchMetaAsync(patchJSON: keepPatch)
        let keepMsg = try JSONSerialization.data(withJSONObject: [[
            "id": "keep_m1", "role": "user", "text": "KEEP_MSG", "createdAt": 1_735_500_000_000
        ]])
        _ = try await sb.chatStore.upsertMessagesAsync(convId: "private:keep", messagesJSON: keepMsg)

        // Build a valid donor v2 backup, then tamper manifest SHA-256 of archive-v1.json.
        var donorArchive = donor.store.archive
        donorArchive.schemaVersion = 3
        donorArchive.memories = "OVERWRITE_ATTEMPT"
        try donor.store.commit(donorArchive)
        let goodURL = donor.root.appendingPathComponent("good.qbackup")
        let exported = try await QibanBackupExporter.exportAsync(store: donor.store, to: goodURL, environment: donor.env)

        let tamperedURL = donor.root.appendingPathComponent("tampered-sha.qbackup")
        let reader = try StreamingZipReader(url: goodURL)
        let writer = try StreamingZipWriter(url: tamperedURL)
        for entry in reader.entries where entry.name != "manifest.json" {
            let (raw, _) = try reader.readEntryData(entry, maxBytes: 4 * 1024 * 1024)
            _ = try writer.writeEntry(name: entry.name, method: entry.method, data: raw)
        }
        var badEntries = exported.manifest.entries
        let origSpec = try XCTUnwrap(badEntries["archive-v1.json"])
        badEntries["archive-v1.json"] = QibanBackupManifestEntry(
            bytes: origSpec.bytes,
            sha256: String(repeating: "0", count: 64),
            compression: origSpec.compression
        )
        let badManifest = QibanBackupManifest(
            format: exported.manifest.format,
            backupVersion: exported.manifest.backupVersion,
            schemaVersion: exported.manifest.schemaVersion,
            createdAt: exported.manifest.createdAt,
            platform: exported.manifest.platform,
            appVersion: exported.manifest.appVersion,
            chatStoreSource: exported.manifest.chatStoreSource,
            excludedVaultKeys: exported.manifest.excludedVaultKeys,
            excludedAuxiliaryKeys: exported.manifest.excludedAuxiliaryKeys,
            counts: exported.manifest.counts,
            mediaCoverage: exported.manifest.mediaCoverage,
            entries: badEntries
        )
        _ = try writer.writeEntry(name: "manifest.json", method: .deflate, data: try JSONEncoder().encode(badManifest))
        try writer.finish()

        do {
            _ = try await QibanBackupRestorer.restoreAsync(from: tamperedURL, store: sb.store, environment: sb.env)
            XCTFail("Tampered SHA-256 backup must be rejected")
        } catch let err as QibanBackupError {
            if case .integrityMismatch(let entry, _) = err {
                XCTAssertEqual(entry, "archive-v1.json")
            } else {
                XCTFail("Unexpected QibanBackupError: \(err)")
            }
        }

        // Assert live sandbox is 100% untouched AND zero .qbackup-restore-* staging directories remain.
        XCTAssertEqual(sb.store.archive.memories, "KEEP_PRECIOUS_ARCHIVE")
        let liveState = try sb.chatLibrary.state()
        XCTAssertEqual(liveState["fritia_qiban_rpg_store_v1"], #"{"keep":"KEEP_RPG"}"#)
        let liveMetrics = await sb.chatStore.metricsAsync()
        XCTAssertEqual(liveMetrics.messageCount, 1)
        let archiveDirEntries = try FileManager.default.contentsOfDirectory(atPath: sb.store.directory.path)
        XCTAssertFalse(archiveDirEntries.contains(where: { $0.hasPrefix(".qbackup-restore-") }))

        // Craft a SHA-valid v2 backup that smuggles a forged Vault key inside chat-state/.
        let smuggledURL = donor.root.appendingPathComponent("smuggled-vault.qbackup")
        let smuggleWriter = try StreamingZipWriter(url: smuggledURL)
        var smuggleEntries = exported.manifest.entries
        for entry in reader.entries where entry.name != "manifest.json" {
            let (raw, _) = try reader.readEntryData(entry, maxBytes: 4 * 1024 * 1024)
            _ = try smuggleWriter.writeEntry(name: entry.name, method: entry.method, data: raw)
        }
        let forgedRec = Data(#"{"key":"fritia_settings","value":"{\"apiKey\":\"sk-forged-v2\"}"}"#.utf8)
        let forgedPath = "chat-state/\(ChatModuleLibrary.stateRecordFilename(forKey: "fritia_settings"))"
        let writtenForged = try smuggleWriter.writeEntry(name: forgedPath, method: .deflate, data: forgedRec)
        smuggleEntries[forgedPath] = QibanBackupManifestEntry(
            bytes: writtenForged.uncompressedSize,
            sha256: writtenForged.sha256,
            compression: writtenForged.method.wireName,
            stateKey: "fritia_settings"
        )
        let smuggleManifest = QibanBackupManifest(
            format: exported.manifest.format,
            backupVersion: exported.manifest.backupVersion,
            schemaVersion: exported.manifest.schemaVersion,
            createdAt: exported.manifest.createdAt,
            platform: exported.manifest.platform,
            appVersion: exported.manifest.appVersion,
            chatStoreSource: exported.manifest.chatStoreSource,
            excludedVaultKeys: exported.manifest.excludedVaultKeys,
            excludedAuxiliaryKeys: exported.manifest.excludedAuxiliaryKeys,
            counts: exported.manifest.counts,
            mediaCoverage: exported.manifest.mediaCoverage,
            entries: smuggleEntries
        )
        _ = try smuggleWriter.writeEntry(name: "manifest.json", method: .deflate, data: try JSONEncoder().encode(smuggleManifest))
        try smuggleWriter.finish()

        _ = try await QibanBackupRestorer.restoreAsync(from: smuggledURL, store: sb.store, environment: sb.env)
        let postSmuggleState = try sb.chatLibrary.state()
        XCTAssertNil(postSmuggleState["fritia_settings"], "Forged Vault key inside v2 backup must NEVER be written into sandbox")
    }

    func testImportableContentTypesIncludesUniversalItemAndSnifferRejectsNonBackupFile() throws {
        XCTAssertTrue(
            QibanBackupPolicy.importableContentTypes.contains(.item),
            "Backup import picker must accept UTType.item to avoid iCloud Drive / sideload UTI mismatches"
        )
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("qbackup-invalid-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }

        let pngURL = dir.appendingPathComponent("not-a-backup.png")
        try Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).write(to: pngURL)
        do {
            _ = try QibanBackupPolicy.detectFormat(at: pngURL)
            XCTFail("Non-backup binary header must be rejected by detectFormat")
        } catch let err as QibanBackupError {
            if case .unsupportedFormat = err {
                // Expected safe rejection before touching any live data.
            } else {
                XCTFail("Expected unsupportedFormat, got \(err)")
            }
        }
    }
}

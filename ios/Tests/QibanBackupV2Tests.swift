import Foundation
import XCTest
@testable import QibanCompanion

final class QibanBackupV2Tests: XCTestCase {
    private final class StageThreadLog: @unchecked Sendable {
        private let lock = NSLock()
        private var records: [(stage: String, isMain: Bool)] = []

        func append(_ stage: String, isMain: Bool) {
            lock.lock()
            records.append((stage, isMain))
            lock.unlock()
        }

        func snapshot() -> [(stage: String, isMain: Bool)] {
            lock.lock()
            defer { lock.unlock() }
            return records
        }
    }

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

    private func makeRichChatStoreRoot(messageCount: Int = 225) -> [String: Any] {
        var msgsA: [[String: Any]] = []
        for idx in 1...messageCount {
            msgsA.append([
                "id": "msg_a_\(idx)",
                "role": idx % 2 == 1 ? "user" : "assistant",
                "text": "流式分批第\(idx)条消息：星夜手冲咖啡",
                "createdAt": 1_735_100_000_000 + idx * 1_000,
                "meta": ["seqTag": idx]
            ])
        }
        let orphanMsgs: [[String: Any]] = [[
            "id": "orphan_m_1",
            "role": "assistant",
            "text": "孤儿桶历史消息必须无损保留",
            "createdAt": 1_735_000_000_123
        ]]
        return [
            "version": 1,
            "activeConversationId": "private:enya",
            "updatedAt": 1_735_200_000_000,
            "customRootTag": "preserve-root",
            "characters": [
                ["id": "enya", "name": "恩雅", "prompt": "温柔伴侣", "tags": ["App人设"]],
                ["id": "fenny", "name": "芬妮", "prompt": "元气搭档", "tags": ["群友"]]
            ],
            "conversations": [
                [
                    "id": "private:enya", "type": "private", "title": "恩雅", "mode": "companion",
                    "pinned": true, "unread": 1, "createdAt": 1_735_000_000_000, "updatedAt": 1_735_200_000_000,
                    "qibanStateCard": ["base": ["地点": "观景台"]]
                ],
                [
                    "id": "private:empty_conv", "type": "private", "title": "空会话", "mode": "companion",
                    "createdAt": 1_735_000_000_000, "updatedAt": 1_735_000_000_000
                ]
            ],
            "messages": [
                "private:enya": msgsA,
                "orphan:legacy_bucket": orphanMsgs
            ]
        ]
    }

    @MainActor
    func testV2StreamingExportAndRestoreRoundTripWithVaultIsolationAndOffMainExecution() async throws {
        XCTAssertTrue(QibanBackupPolicy.currentIsMainThread())
        let src = try makeSandbox("qbackup-v2-src")
        let dst = try makeSandbox("qbackup-v2-dst")
        defer {
            src.close()
            dst.close()
            try? FileManager.default.removeItem(at: src.root)
            try? FileManager.default.removeItem(at: dst.root)
        }

        // 1. Seed LocalArchive (archive-v1.json)
        var archive = src.store.archive
        archive.schemaVersion = 3
        archive.memories = "喜欢浅烘耶加雪菲手冲与雨夜书店"
        archive.diary = [JournalEntry(text: "今天一起完成了流式备份测试")]
        archive.messages = [Message(role: "user", content: "晚安"), Message(role: "assistant", content: "晚安，好梦。")]
        try src.store.commit(archive)

        // 2. Seed authoritative ChatMessageStore (>200 msgs so multi-batch cursor runs + orphan bucket + empty conv)
        let seedRoot = makeRichChatStoreRoot(messageCount: 225)
        let seedData = try JSONSerialization.data(withJSONObject: seedRoot)
        let sha = ChatMessageStoreCodec.sha256Hex(seedData)
        _ = try src.chatStore.importLegacyStoreAtomically(root: seedRoot, sourceSha256: sha, sourceBytes: seedData.count, force: true)
        let liveMsg = try JSONSerialization.data(withJSONObject: [[
            "id": "msg_live_226", "role": "user", "text": "SQLite 权威新增消息", "createdAt": 1_735_200_500_000
        ]])
        _ = try await src.chatStore.upsertMessagesAsync(convId: "private:enya", messagesJSON: liveMsg)
        let beforeMetrics = await src.chatStore.metricsAsync()
        XCTAssertTrue(beforeMetrics.sqliteAuthoritative)
        XCTAssertEqual(beforeMetrics.messageCount, 227) // 225 + 1 orphan + 1 live
        let beforeExportedObj = try src.chatStore.exportLegacyStoreObject()

        // 3. Seed ALL 9 Vault keys + stale fritia_next_chat_store + native archive dup + valid RPG/memory/soul keys
        let dummyToken = "qiban-vault:" + String(repeating: "a", count: 64)
        for vaultKey in ChatModuleVault.protectedKeys.sorted() {
            let payload = #"{"baseUrl":"https://api.example.com/v1","apiKey":"\#(dummyToken)","keyName":"\#(vaultKey)"}"#
            _ = try src.chatLibrary.persist(key: vaultKey, value: payload)
        }
        _ = try src.chatLibrary.persist(key: ChatMessageStoreMigrator.chatStoreKey, value: #"{"version":1,"conversations":[],"messages":{}}"#)
        _ = try src.chatLibrary.persist(key: "fritia_qiban_native_archive", value: #"{"schemaVersion":3}"#)
        let rpgJSON = #"{"campaigns":{"camp_1":{"kbEntries":[{"id":"kb1","title":"星海编年史","content":"海港灯塔在午夜点亮","enabled":true,"weight":80}]}}}"#
        let memJSON = #"[{"id":"sm1","scope":"global","title":"咖啡偏好","content":"偏爱浅烘耶加雪菲手冲","enabled":true,"weight":90,"createdAt":1735000000000}]"#
        let soulJSON = #"{"stateCardMode":"detailed"}"#
        _ = try src.chatLibrary.persist(key: "fritia_qiban_rpg_store_v1", value: rpgJSON)
        _ = try src.chatLibrary.persist(key: "fritia_qiban_structured_memory_v1", value: memJSON)
        _ = try src.chatLibrary.persist(key: "fritia_qiban_soul_prefs_v1", value: soulJSON)

        // 4. Seed native CharacterStickerLibrary + derived UnifiedMemoryIndex
        let cardID = UUID()
        let fakePNG = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01, 0x02, 0x03, 0x04])
        let stickerFolder = src.stickerLibrary.folder(for: cardID)
        try FileManager.default.createDirectory(at: stickerFolder, withIntermediateDirectories: true)
        try fakePNG.write(to: stickerFolder.appendingPathComponent("s1.png"))
        try src.stickerLibrary.save(
            CharacterStickerPack(enabled: true, items: [
                CharacterStickerItem(id: "s1", label: "开心", file: "s1.png", originalName: "happy.png", mime: "image/png", size: fakePNG.count)
            ]),
            for: cardID
        )
        await src.memoryIndex.upsertAsync(id: "stale_mem", personaID: "global", scope: "global", source: "memory", content: "不应该进备份包的衍生索引")

        // 5. Export .qbackup v2 off-main
        let backupURL = src.root.appendingPathComponent("export.qbackup")
        let exportStages = StageThreadLog()
        let exportResult = try await QibanBackupExporter.exportAsync(
            store: src.store,
            to: backupURL,
            environment: src.env
        ) { stage, isMain in
            exportStages.append(stage, isMain: isMain)
        }

        let expLogs = exportStages.snapshot()
        XCTAssertFalse(expLogs.isEmpty)
        XCTAssertTrue(expLogs.allSatisfy { !$0.isMain }, "All export stages must execute off @MainActor")
        XCTAssertEqual(exportResult.manifest.format, "qiban-qbackup-zip")
        XCTAssertEqual(exportResult.manifest.backupVersion, 2)
        XCTAssertEqual(exportResult.manifest.schemaVersion, 3)
        XCTAssertEqual(exportResult.manifest.chatStoreSource, "sqlite")
        XCTAssertEqual(exportResult.manifest.excludedVaultKeys, ChatModuleVault.protectedKeys.sorted())
        XCTAssertEqual(exportResult.manifest.mediaCoverage.indexedDbMediaStore, "deferred-webview-bridge")
        XCTAssertEqual(exportResult.manifest.counts.messages, 227)
        XCTAssertEqual(exportResult.manifest.counts.conversations, 2)
        XCTAssertEqual(exportResult.manifest.counts.conversationBuckets, 3)
        XCTAssertEqual(exportResult.manifest.counts.chatStateKeys, 3)
        XCTAssertEqual(exportResult.manifest.counts.mediaFiles, 2)

        // 6. Audit ZIP contents directly: 0 Vault keys, 0 stale chat store, 0 memory.sqlite3, PNG stored with STORE
        let zipReader = try StreamingZipReader(url: backupURL)
        let allEntryNames = Set(zipReader.entries.map(\.name))
        XCTAssertFalse(allEntryNames.contains(where: { $0.contains("memory.sqlite3") }))
        for vaultKey in ChatModuleVault.protectedKeys {
            let forbiddenName = "chat-state/\(ChatModuleLibrary.stateRecordFilename(forKey: vaultKey))"
            XCTAssertFalse(allEntryNames.contains(forbiddenName), "Vault key \(vaultKey) must NEVER enter .qbackup v2")
        }
        let staleChatName = "chat-state/\(ChatModuleLibrary.stateRecordFilename(forKey: ChatMessageStoreMigrator.chatStoreKey))"
        XCTAssertFalse(allEntryNames.contains(staleChatName), "Redundant fritia_next_chat_store must be skipped from chat-state/")
        let pngEntry = try XCTUnwrap(zipReader.entry(named: "media/stickers/\(cardID.uuidString)/s1.png"))
        XCTAssertEqual(pngEntry.method, .store, "Pre-compressed sticker PNG must use STORE (0) mode")

        // 7. Restore into brand-new empty destination sandbox
        let restoreStages = StageThreadLog()
        let restoreResult = try await QibanBackupRestorer.restoreAsync(
            from: backupURL,
            store: dst.store,
            environment: dst.env
        ) { stage, isMain in
            restoreStages.append(stage, isMain: isMain)
        }
        let resLogs = restoreStages.snapshot()
        XCTAssertTrue(resLogs.allSatisfy { !$0.isMain }, "All restore I/O stages must execute off @MainActor")
        XCTAssertEqual(restoreResult.detectedFormat, .v2Zip)
        XCTAssertEqual(restoreResult.restoredMessages, 227)
        XCTAssertEqual(restoreResult.restoredConversations, 2)
        XCTAssertEqual(restoreResult.restoredChatStateKeys, 3)
        XCTAssertEqual(restoreResult.restoredMediaFiles, 2)

        // 8. Verify 100% lossless restored sandbox
        XCTAssertEqual(dst.store.archive.memories, archive.memories)
        XCTAssertEqual(dst.store.archive.diary.map(\.text), archive.diary.map(\.text))
        XCTAssertEqual(dst.store.archive.messages.map(\.content), archive.messages.map(\.content))

        let dstState = try dst.chatLibrary.state()
        XCTAssertEqual(dstState["fritia_qiban_rpg_store_v1"], rpgJSON)
        XCTAssertEqual(dstState["fritia_qiban_structured_memory_v1"], memJSON)
        XCTAssertEqual(dstState["fritia_qiban_soul_prefs_v1"], soulJSON)
        XCTAssertNil(dstState[ChatMessageStoreMigrator.chatStoreKey])
        for vaultKey in ChatModuleVault.protectedKeys {
            XCTAssertNil(dstState[vaultKey], "Vault key \(vaultKey) must remain absent after restore")
        }

        let dstMetrics = await dst.chatStore.metricsAsync()
        XCTAssertTrue(dstMetrics.sqliteAuthoritative)
        XCTAssertEqual(dstMetrics.messageCount, 227)
        XCTAssertEqual(dstMetrics.conversationCount, 2)
        let afterExportedObj = try dst.chatStore.exportLegacyStoreObject()
        XCTAssertTrue(
            ChatMessageStoreMigrator.verifyRoundTripEquivalence(sourceRoot: beforeExportedObj, exportedRoot: afterExportedObj),
            "Restored ChatMessageStore must be 100% equivalent including orphan buckets & extra fields"
        )

        let restoredSticker = try dst.stickerLibrary.imageData(stickerID: "s1", for: cardID)
        XCTAssertEqual(restoredSticker.data, fakePNG)

        // Drain memory index async queue and verify rebuilt FTS5 index contains restored RPG/structured memory.
        let memCount = await dst.memoryIndex.countAsync()
        XCTAssertGreaterThan(memCount, 0)
        let recalled = await dst.memoryIndex.searchAsync(query: "耶加雪菲", personaID: "global", scope: "global", limit: 5)
        XCTAssertFalse(recalled.isEmpty)
    }
}

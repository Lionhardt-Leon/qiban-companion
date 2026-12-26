import Foundation
import XCTest
@testable import QibanCompanion

final class ChatMessageStoreTests: XCTestCase {
    private final class ThreadAudit: @unchecked Sendable {
        private let lock = NSLock()
        private var entries: [(op: String, isMain: Bool)] = []

        func record(_ op: String, isMain: Bool) {
            lock.lock()
            entries.append((op, isMain))
            lock.unlock()
        }

        func snapshot() -> [(op: String, isMain: Bool)] {
            lock.lock()
            defer { lock.unlock() }
            return entries
        }
    }

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func makeFixtureStoreObject() -> [String: Any] {
        var convAMsgs: [[String: Any]] = []
        for idx in 1...8 {
            let att: [String: Any] = [
                "id": "att_1", "type": "image", "name": "tea.png",
                "dataRef": "idb-media:tea_1", "dataUrl": "", "mime": "image/png", "size": 1024
            ]
            let attachments: [Any] = idx == 2 ? [att] : []
            let richMeta: [String: Any] = [
                "qibanSpokenChinese": "海边咖啡", "qibanRevision": 1, "qibanSwipes": [["text": "变体A"]]
            ]
            let meta: [String: Any] = idx == 2 ? richMeta : [:]
            let msg: [String: Any] = [
                "id": "msg_a_\(idx)",
                "role": idx % 2 == 1 ? "user" : "assistant",
                "speakerId": idx % 2 == 1 ? "player" : "qiban_enya",
                "speakerName": idx % 2 == 1 ? "你" : "恩雅",
                "text": "私聊第\(idx)条：海边咖啡与星光",
                "attachments": attachments,
                "createdAt": 1_735_000_000_000 + idx * 1000,
                "status": "sent",
                "meta": meta,
                "extraMsgField": "keep-msg-\(idx)"
            ]
            convAMsgs.append(msg)
        }
        let convBMsgs: [[String: Any]] = [
            [
                "id": "msg_g_1",
                "role": "assistant",
                "speakerId": "qiban_fenny",
                "speakerName": "芬妮",
                "text": "圆桌群聊开场白！",
                "attachments": [] as [Any],
                "createdAt": 1_735_000_100_000,
                "status": "sent",
                "meta": ["qibanRpgChoices": ["探索东岸", "回基地"]]
            ]
        ]
        return [
            "version": 1,
            "activeConversationId": "private:qiban_enya",
            "updatedAt": 1_735_000_200_000,
            "customRootFlag": "lossless-root-v1",
            "characters": [
                [
                    "id": "qiban_enya",
                    "qibanId": "11111111-2222-3333-4444-555555555555",
                    "name": "恩雅",
                    "description": "温柔体贴",
                    "prompt": "人设正文",
                    "tags": ["App人设", "伴侣"],
                    "extraCardField": 42
                ],
                [
                    "id": "qiban_fenny",
                    "name": "芬妮",
                    "description": "元气满满",
                    "prompt": "群聊角色",
                    "tags": ["群友"]
                ]
            ],
            "conversations": [
                [
                    "id": "private:qiban_enya",
                    "type": "private",
                    "title": "恩雅",
                    "memberIds": ["qiban_enya"],
                    "mode": "companion",
                    "unread": 2,
                    "pinned": true,
                    "createdAt": 1_735_000_000_000,
                    "updatedAt": 1_735_000_010_000,
                    "qibanSessionId": "sess-001",
                    "qibanContextSummary": "前情摘要",
                    "qibanSummaryUpToId": "msg_a_3",
                    "qibanSummaryUpdatedAt": 1_735_000_005_000,
                    "qibanStateCard": ["base": ["地点": "观景台"], "baseMsgId": "msg_a_6", "updatedAt": 1_735_000_008_000],
                    "qibanMemEpoch": ["rev": "r1", "builtAt": 1_735_000_009_000, "text": "核心记忆"],
                    "extraConvField": ["nested": true]
                ],
                [
                    "id": "group:rt_1",
                    "type": "group",
                    "title": "茶话会",
                    "memberIds": ["qiban_enya", "qiban_fenny"],
                    "mode": "companion",
                    "unread": 0,
                    "unique_id": "grp_u_1",
                    "groupSettings": ["autoBotChat": true, "maxParticipants": 6, "botChainLimit": 3],
                    "createdAt": 1_735_000_050_000,
                    "updatedAt": 1_735_000_100_000
                ]
            ],
            "messages": [
                "private:qiban_enya": convAMsgs,
                "group:rt_1": convBMsgs
            ]
        ]
    }

    private static func currentIsMainThread() -> Bool {
        Thread.isMainThread
    }

    @MainActor
    func testLazyCreationOffMainExecutionAndClosePreventsResurrection() async throws {
        XCTAssertTrue(Self.currentIsMainThread(), "Test driver must start on @MainActor")
        let dir = try makeTempDir("chat-store-offmain")
        defer { try? FileManager.default.removeItem(at: dir) }

        let dbURL = dir.appendingPathComponent("chat-store.sqlite3")
        let store = ChatMessageStore(
            url: dbURL,
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { store.close() }

        XCTAssertFalse(FileManager.default.fileExists(atPath: dbURL.path), "init must be strictly lazy and not create DB")
        XCTAssertFalse(store.isDatabaseOpenForTesting)

        let audit = ThreadAudit()
        store.setOffMainObserverForTesting { op, isMain in audit.record(op, isMain: isMain) }

        let initialMetrics = await store.metricsAsync()
        XCTAssertFalse(initialMetrics.exists)
        XCTAssertFalse(FileManager.default.fileExists(atPath: dbURL.path), "metricsAsync on absent DB must not lazily create file")

        let patchData = try JSONSerialization.data(withJSONObject: [
            "activeConversationId": "private:c1",
            "upsertConversations": [[
                "id": "private:c1", "type": "private", "title": "测试", "mode": "companion",
                "createdAt": 1_735_000_000_000, "updatedAt": 1_735_000_000_000
            ]]
        ])
        let patchRes = try await store.patchMetaAsync(patchJSON: patchData)
        XCTAssertEqual(patchRes.conversationCount, 1)

        let msgData = try JSONSerialization.data(withJSONObject: [[
            "id": "m1", "role": "user", "text": "离主线程写入", "createdAt": 1_735_000_001_000
        ]])
        let upRes = try await store.upsertMessagesAsync(convId: "private:c1", messagesJSON: msgData)
        XCTAssertEqual(upRes.inserted, 1)
        XCTAssertEqual(upRes.messageCount, 1)

        let pageData = try await store.fetchMessagesPageJSONDataAsync(convId: "private:c1", beforeSeq: nil, limit: 10)
        let pageObj = try XCTUnwrap(JSONSerialization.jsonObject(with: pageData) as? [String: Any])
        let pageMsgs = pageObj["messages"] as? [[String: Any]] ?? []
        XCTAssertEqual(pageMsgs.count, 1)

        let bootData = try await store.bootstrapJSONDataAsync(recentLimit: 10)
        let bootObj = try XCTUnwrap(JSONSerialization.jsonObject(with: bootData) as? [String: Any])
        XCTAssertEqual(bootObj["activeConversationId"] as? String, "private:c1")

        let exportedData = try await store.exportLegacyStoreJSONDataAsync()
        XCTAssertGreaterThan(exportedData.count, 0)

        let delRes = try await store.deleteMessagesAsync(convId: "private:c1", msgIds: ["m1"])
        XCTAssertEqual(delRes.deleted, 1)

        let ckpt = await store.checkpointAsync(truncate: true)
        XCTAssertFalse(ckpt.executedOnMainThread)
        XCTAssertTrue(ckpt.succeeded)

        await store.closeAsync()
        XCTAssertTrue(store.isClosed)
        XCTAssertFalse(store.isDatabaseOpenForTesting)

        try? FileManager.default.removeItem(at: dbURL)
        try? FileManager.default.removeItem(at: URL(fileURLWithPath: dbURL.path + "-wal"))
        try? FileManager.default.removeItem(at: URL(fileURLWithPath: dbURL.path + "-shm"))
        do {
            _ = try await store.upsertMessagesAsync(convId: "private:c1", messagesJSON: msgData)
            XCTFail("Closed store must reject writes without resurrecting DB")
        } catch let err as ChatMessageStoreError {
            if case .storeClosed = err {
                // Expected anti-resurrection guard.
            } else {
                XCTFail("Expected storeClosed, got \(err)")
            }
        } catch {
            XCTFail("Unexpected error: \(error)")
        }
        let afterCloseMetrics = await store.metricsAsync()
        XCTAssertFalse(afterCloseMetrics.exists)
        XCTAssertFalse(FileManager.default.fileExists(atPath: dbURL.path), "Closed store must never recreate DB file")

        XCTAssertTrue(Self.currentIsMainThread(), "Caller must resume on @MainActor")
        let records = audit.snapshot()
        XCTAssertFalse(records.isEmpty)
        XCTAssertTrue(records.allSatisfy { !$0.isMain }, "Every async SQLite operation must run off main thread")
    }

    func testLosslessMigrationPreservesSourcePaginationIncrementalIsolationAndRoundTrip() async throws {
        let dir = try makeTempDir("chat-store-migrate")
        defer { try? FileManager.default.removeItem(at: dir) }

        let library = ChatModuleLibrary(directory: dir.appendingPathComponent("ChatModule", isDirectory: true))
        let fixture = makeFixtureStoreObject()
        let rawFixtureData = try JSONSerialization.data(withJSONObject: fixture, options: [.sortedKeys])
        let rawFixtureString = String(decoding: rawFixtureData, as: UTF8.self)
        _ = try library.persist(key: ChatMessageStoreMigrator.chatStoreKey, value: rawFixtureString)

        let sourceRecordURL = library.stateRecordURL(forKey: ChatMessageStoreMigrator.chatStoreKey)
        let originalFileData = try Data(contentsOf: sourceRecordURL)

        let store = ChatMessageStore(
            url: library.directory.appendingPathComponent("chat-store.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { store.close() }

        let first = try await ChatMessageStoreMigrator.migrateAsync(
            store: store, chatLibrary: library, force: false, verifyRoundTrip: true
        )
        XCTAssertEqual(first.status, .migrated)
        XCTAssertEqual(first.conversationCount, 2)
        XCTAssertEqual(first.messageCount, 9)
        XCTAssertEqual(first.characterCount, 2)
        XCTAssertTrue(first.roundTripVerified)

        let afterFileData = try Data(contentsOf: sourceRecordURL)
        XCTAssertEqual(afterFileData, originalFileData, "Migration must never delete or mutate source JSON")

        let second = try await ChatMessageStoreMigrator.migrateAsync(
            store: store, chatLibrary: library, force: false, verifyRoundTrip: false
        )
        XCTAssertEqual(second.status, .alreadyMigrated)
        XCTAssertEqual(second.messageCount, 9)

        let exported = try store.exportLegacyStoreObject()
        XCTAssertTrue(ChatMessageStoreMigrator.verifyRoundTripEquivalence(sourceRoot: fixture, exportedRoot: exported))

        let p1Data = try await store.fetchMessagesPageJSONDataAsync(convId: "private:qiban_enya", beforeSeq: nil, limit: 3)
        let p1 = try XCTUnwrap(JSONSerialization.jsonObject(with: p1Data) as? [String: Any])
        let p1Msgs = p1["messages"] as? [[String: Any]] ?? []
        XCTAssertEqual(p1Msgs.map { $0["id"] as? String ?? "" }, ["msg_a_6", "msg_a_7", "msg_a_8"])
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(p1["hasMore"]), true)
        let cursor1 = try XCTUnwrap(ChatMessageStoreCodec.extractInt64(p1["nextBeforeSeq"]))

        let p2Data = try await store.fetchMessagesPageJSONDataAsync(convId: "private:qiban_enya", beforeSeq: cursor1, limit: 3)
        let p2 = try XCTUnwrap(JSONSerialization.jsonObject(with: p2Data) as? [String: Any])
        let p2Msgs = p2["messages"] as? [[String: Any]] ?? []
        XCTAssertEqual(p2Msgs.map { $0["id"] as? String ?? "" }, ["msg_a_3", "msg_a_4", "msg_a_5"])
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(p2["hasMore"]), true)

        let groupBeforeData = try await store.fetchMessagesPageJSONDataAsync(convId: "group:rt_1", beforeSeq: nil, limit: 10)
        let upsertPayload = try JSONSerialization.data(withJSONObject: [
            ["id": "msg_a_2", "role": "assistant", "text": "已编辑的第2条", "createdAt": 1_735_000_002_000],
            ["id": "msg_a_9", "role": "user", "text": "新增的第9条", "createdAt": 1_735_000_009_000]
        ])
        let upRes = try await store.upsertMessagesAsync(convId: "private:qiban_enya", messagesJSON: upsertPayload)
        XCTAssertEqual(upRes.inserted, 1)
        XCTAssertEqual(upRes.updated, 1)
        XCTAssertEqual(upRes.seqs["msg_a_2"], 2, "In-place update must preserve original seq")
        XCTAssertEqual(upRes.seqs["msg_a_9"], 9)
        XCTAssertEqual(upRes.messageCount, 9)

        let groupAfterData = try await store.fetchMessagesPageJSONDataAsync(convId: "group:rt_1", beforeSeq: nil, limit: 10)
        XCTAssertEqual(groupAfterData, groupBeforeData, "Upsert into conv A must not alter conv B")

        let delOne = try await store.deleteMessagesAsync(convId: "private:qiban_enya", msgIds: ["msg_a_9"])
        XCTAssertEqual(delOne.deleted, 1)
        XCTAssertEqual(delOne.messageCount, 8)
        let cleared = try await store.deleteMessagesAsync(convId: "private:qiban_enya", clearConversation: true)
        XCTAssertEqual(cleared.deleted, 8)
        XCTAssertEqual(cleared.messageCount, 0)
        let groupFinalData = try await store.fetchMessagesPageJSONDataAsync(convId: "group:rt_1", beforeSeq: nil, limit: 10)
        XCTAssertEqual(groupFinalData, groupBeforeData)
    }

    func testCorruptSourceJSONRollsBackWithoutDamagingExistingDatabase() async throws {
        let dir = try makeTempDir("chat-store-rollback")
        defer { try? FileManager.default.removeItem(at: dir) }

        let library = ChatModuleLibrary(directory: dir.appendingPathComponent("ChatModule", isDirectory: true))
        let fixture = makeFixtureStoreObject()
        let rawFixture = String(decoding: try JSONSerialization.data(withJSONObject: fixture), as: UTF8.self)
        _ = try library.persist(key: ChatMessageStoreMigrator.chatStoreKey, value: rawFixture)

        let store = ChatMessageStore(
            url: library.directory.appendingPathComponent("chat-store.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { store.close() }

        let initial = try await ChatMessageStoreMigrator.migrateAsync(store: store, chatLibrary: library)
        XCTAssertEqual(initial.messageCount, 9)

        let corruptURL = dir.appendingPathComponent("truncated.json")
        try Data(#"{"version":1,"conversations":[{"id":"c1"}],"messages":{"c1":[{"id":"m1""#.utf8).write(to: corruptURL)
        do {
            _ = try await ChatMessageStoreMigrator.migrateAsync(store: store, explicitSourceURL: corruptURL, force: true)
            XCTFail("Truncated JSON must fail migration")
        } catch {
            // Expected failure.
        }

        let invalidStructURL = dir.appendingPathComponent("invalid-struct.json")
        try Data(#"{"version":1,"conversations":[{"id":"c1"}],"messages":{"c1":["not-an-object"]}}"#.utf8).write(to: invalidStructURL)
        do {
            _ = try await ChatMessageStoreMigrator.migrateAsync(store: store, explicitSourceURL: invalidStructURL, force: true)
            XCTFail("Invalid message element must fail and rollback")
        } catch {
            // Expected failure.
        }

        let afterMetrics = await store.metricsAsync()
        XCTAssertEqual(afterMetrics.conversationCount, 2)
        XCTAssertEqual(afterMetrics.messageCount, 9)
        XCTAssertTrue(afterMetrics.migrated)
    }
}

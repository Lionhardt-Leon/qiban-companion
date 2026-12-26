import Foundation
import SQLite3
import XCTest
@testable import QibanCompanion

final class ChatMessageStoreWalTests: XCTestCase {
    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    func testWalPassiveAndDualConnectionSqliteBusyDegradesSafelyAndRecovers() throws {
        let dir = try makeTempDir("chat-store-wal-busy")
        defer { try? FileManager.default.removeItem(at: dir) }

        let center = NotificationCenter()
        let dbURL = dir.appendingPathComponent("chat-store.sqlite3")
        let store = ChatMessageStore(
            url: dbURL,
            notificationCenter: center,
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { store.close() }

        let filler = String(repeating: "增量消息流WAL测试语料片段", count: 32)
        for i in 1...18 {
            let msgData = try JSONSerialization.data(withJSONObject: [[
                "id": "wal_m_\(i)",
                "role": "user",
                "text": "第\(i)条：\(filler)",
                "createdAt": 1_735_000_000_000 + i * 1000
            ]])
            _ = try store.upsertMessages(convId: "private:wal", messagesJSON: msgData)
        }
        XCTAssertGreaterThan(store.storageBytes().walBytes, 0)

        let passive = store.checkpoint(truncate: false)
        XCTAssertFalse(passive.executedOnMainThread)
        XCTAssertEqual(passive.mode, .passive)

        var readerDB: OpaquePointer?
        var readStmt: OpaquePointer?
        defer {
            if let stmt = readStmt { sqlite3_finalize(stmt) }
            if let db = readerDB { _ = sqlite3_close_v2(db) }
        }
        XCTAssertEqual(
            sqlite3_open_v2(dbURL.path, &readerDB, SQLITE_OPEN_READONLY | SQLITE_OPEN_FULLMUTEX, nil),
            SQLITE_OK
        )
        let reader = try XCTUnwrap(readerDB)
        XCTAssertEqual(sqlite3_exec(reader, "BEGIN DEFERRED;", nil, nil, nil), SQLITE_OK)
        XCTAssertEqual(sqlite3_prepare_v2(reader, "SELECT msg_id FROM chat_messages LIMIT 1;", -1, &readStmt, nil), SQLITE_OK)
        XCTAssertEqual(sqlite3_step(readStmt), SQLITE_ROW)

        let extraMsg = try JSONSerialization.data(withJSONObject: [[
            "id": "wal_m_19",
            "role": "assistant",
            "text": "读者持锁期间追加",
            "createdAt": 1_735_000_099_000
        ]])
        _ = try store.upsertMessages(convId: "private:wal", messagesJSON: extraMsg)

        let busyRes = store.checkpoint(truncate: true)
        XCTAssertTrue(busyRes.busy, "TRUNCATE must detect SQLITE_BUSY while reader holds snapshot")
        XCTAssertFalse(busyRes.succeeded)
        XCTAssertFalse(busyRes.executedOnMainThread)
        XCTAssertEqual(busyRes.mode, .truncate)
        XCTAssertGreaterThan(store.storageBytes().walBytes, 0)

        XCTAssertEqual(sqlite3_finalize(readStmt), SQLITE_OK)
        readStmt = nil
        XCTAssertEqual(sqlite3_exec(reader, "COMMIT;", nil, nil, nil), SQLITE_OK)
        XCTAssertEqual(sqlite3_close_v2(reader), SQLITE_OK)
        readerDB = nil

        let recovered = store.checkpoint(truncate: true)
        XCTAssertFalse(recovered.busy)
        XCTAssertTrue(recovered.succeeded)
        XCTAssertFalse(recovered.executedOnMainThread)
        XCTAssertEqual(recovered.mode, .truncate)
        XCTAssertEqual(store.storageBytes().walBytes, 0)

        let postMsg = try JSONSerialization.data(withJSONObject: [[
            "id": "wal_m_20",
            "role": "user",
            "text": "通知回收测试",
            "createdAt": 1_735_000_120_000
        ]])
        _ = try store.upsertMessages(convId: "private:wal", messagesJSON: postMsg)
        XCTAssertGreaterThan(store.storageBytes().walBytes, 0)

        center.post(name: AppleHardwareBudget.releaseMemoryNotification, object: nil)
        let deadline = Date().addingTimeInterval(3.0)
        while store.storageBytes().walBytes > 0 && Date() < deadline {
            RunLoop.current.run(until: Date().addingTimeInterval(0.05))
        }
        XCTAssertEqual(store.storageBytes().walBytes, 0)
        XCTAssertEqual(store.metrics().messageCount, 20)
    }

    func testWalPassiveThresholdAutoSchedulesBackgroundCheckpoint() throws {
        let dir = try makeTempDir("chat-store-wal-passive")
        defer { try? FileManager.default.removeItem(at: dir) }

        let dbURL = dir.appendingPathComponent("chat-store.sqlite3")
        let store = ChatMessageStore(
            url: dbURL,
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 4096
        )
        defer { store.close() }

        let filler = String(repeating: "自动PASSIVE阈值验证语料", count: 64)
        for i in 1...10 {
            let msgData = try JSONSerialization.data(withJSONObject: [[
                "id": "auto_p_\(i)",
                "role": "user",
                "text": "\(i): \(filler)",
                "createdAt": 1_735_000_000_000 + i * 1000
            ]])
            _ = try store.upsertMessages(convId: "private:auto", messagesJSON: msgData)
        }

        let deadline = Date().addingTimeInterval(3.0)
        while store.metrics().lastCheckpoint == nil && Date() < deadline {
            RunLoop.current.run(until: Date().addingTimeInterval(0.05))
        }
        let ckpt = try XCTUnwrap(store.metrics().lastCheckpoint)
        XCTAssertEqual(ckpt.mode, .passive)
        XCTAssertFalse(ckpt.executedOnMainThread)
    }

    func testSqliteAuthoritativeSentinelBlocksOverwriteUnlessForced() async throws {
        let dir = try makeTempDir("chat-store-auth-sentinel")
        defer { try? FileManager.default.removeItem(at: dir) }

        let library = ChatModuleLibrary(directory: dir.appendingPathComponent("ChatModule", isDirectory: true))
        func seedJSON(_ marker: String) throws -> String {
            let obj: [String: Any] = [
                "version": 1, "activeConversationId": "private:enya", "updatedAt": 1_735_300_000_000,
                "characters": [["id": "enya", "name": "恩雅", "prompt": "伙伴"]],
                "conversations": [["id": "private:enya", "type": "private", "title": "恩雅", "mode": "companion",
                                   "createdAt": 1_735_300_000_000, "updatedAt": 1_735_300_001_000]],
                "messages": ["private:enya": [["id": "m1", "role": "user", "text": marker, "createdAt": 1_735_300_001_000]]]
            ]
            return String(decoding: try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys]), as: UTF8.self)
        }
        _ = try library.persist(key: ChatMessageStoreMigrator.chatStoreKey, value: try seedJSON("旧档V1"))
        let store = ChatMessageStore(
            url: library.directory.appendingPathComponent("chat-store.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { store.close() }

        let m1 = try await ChatMessageStoreMigrator.migrateAsync(store: store, chatLibrary: library, force: false, verifyRoundTrip: true)
        XCTAssertEqual(m1.status, .migrated)
        let met1 = await store.metricsAsync()
        XCTAssertFalse(met1.sqliteAuthoritative)

        let liveMsg = try JSONSerialization.data(withJSONObject: [["id": "m_live", "role": "assistant", "text": "SQLite新消息", "createdAt": 1_735_300_002_000]])
        _ = try await store.upsertMessagesAsync(convId: "private:enya", messagesJSON: liveMsg)
        let met2 = await store.metricsAsync()
        XCTAssertTrue(met2.sqliteAuthoritative)
        XCTAssertEqual(met2.messageCount, 2)

        _ = try library.persist(key: ChatMessageStoreMigrator.chatStoreKey, value: try seedJSON("陈旧覆盖V2"))
        let skipped = try await ChatMessageStoreMigrator.migrateAsync(store: store, chatLibrary: library, force: false, verifyRoundTrip: true)
        XCTAssertEqual(skipped.status, .alreadyMigrated)
        XCTAssertEqual(skipped.messageCount, 2)
        let pageBlocked = try await store.fetchMessagesPageJSONDataAsync(convId: "private:enya", beforeSeq: nil, limit: 10)
        let blockedText = String(decoding: pageBlocked, as: UTF8.self)
        XCTAssertTrue(blockedText.contains("SQLite新消息"))
        XCTAssertFalse(blockedText.contains("陈旧覆盖V2"))

        let forced = try await ChatMessageStoreMigrator.migrateAsync(store: store, chatLibrary: library, force: true, verifyRoundTrip: true)
        XCTAssertEqual(forced.status, .migrated)
        XCTAssertTrue(forced.roundTripVerified)
        XCTAssertEqual(forced.messageCount, 1)
        let met3 = await store.metricsAsync()
        XCTAssertFalse(met3.sqliteAuthoritative)

        let patchData = try JSONSerialization.data(withJSONObject: ["activeConversationId": "private:enya"])
        _ = try await store.patchMetaAsync(patchJSON: patchData)
        let met4 = await store.metricsAsync()
        XCTAssertTrue(met4.sqliteAuthoritative)

        _ = try await ChatMessageStoreMigrator.migrateAsync(store: store, chatLibrary: library, force: true)
        _ = try await store.deleteMessagesAsync(convId: "private:enya", msgIds: ["m1"])
        let met5 = await store.metricsAsync()
        XCTAssertTrue(met5.sqliteAuthoritative)
    }
}

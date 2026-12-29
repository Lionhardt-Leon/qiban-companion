import Foundation
import SQLite3
import XCTest
@testable import QibanCompanion

final class Wave4BMemoryTests: XCTestCase {
    private static let nowMs: Int64 = 1_767_000_000_000
    private static let dayMs: Int64 = 86_400_000

    private final class MutableClock: @unchecked Sendable {
        private let lock = NSLock()
        private var current: Int64

        init(_ initial: Int64) {
            self.current = initial
        }

        func now() -> Int64 {
            lock.lock()
            defer { lock.unlock() }
            return current
        }

        func advance(ms: Int64) {
            lock.lock()
            current += ms
            lock.unlock()
        }
    }

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func encodeJSON(_ obj: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }

    private func decodeJSON(_ data: Data) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    private func openChatStoreFixture(at url: URL) throws -> OpaquePointer {
        var db: OpaquePointer?
        XCTAssertEqual(sqlite3_open_v2(url.path, &db, SQLITE_OPEN_CREATE | SQLITE_OPEN_READWRITE, nil), SQLITE_OK)
        let handle = try XCTUnwrap(db)
        XCTAssertEqual(sqlite3_exec(handle, ChatMessageStore.schemaDDL, nil, nil, nil), SQLITE_OK)
        return handle
    }

    private func insertConversation(
        _ db: OpaquePointer,
        convId: String,
        convType: String,
        mode: String,
        title: String
    ) {
        let sql = """
            INSERT OR REPLACE INTO chat_conversations(
                conv_id, conv_type, mode, title, created_at, updated_at, meta_json
            ) VALUES(?1, ?2, ?3, ?4, 1, 1, '{}');
            """
        var stmt: OpaquePointer?
        XCTAssertEqual(sqlite3_prepare_v2(db, sql, -1, &stmt, nil), SQLITE_OK)
        defer { sqlite3_finalize(stmt) }
        AssistantMemoryStore.bindText(stmt, 1, convId)
        AssistantMemoryStore.bindText(stmt, 2, convType)
        AssistantMemoryStore.bindText(stmt, 3, mode)
        AssistantMemoryStore.bindText(stmt, 4, title)
        XCTAssertEqual(sqlite3_step(stmt), SQLITE_DONE)
    }

    private func insertMessage(
        _ db: OpaquePointer,
        convId: String,
        msgId: String,
        seq: Int64,
        role: String,
        createdAtMs: Int64,
        text: String,
        status: String = "sent"
    ) throws {
        let payload: [String: Any] = [
            "id": msgId,
            "role": role,
            "text": text,
            "status": status,
            "createdAt": createdAtMs
        ]
        let payloadJSON = String(decoding: try encodeJSON(payload), as: UTF8.self)
        let sql = """
            INSERT OR REPLACE INTO chat_messages(
                conv_id, msg_id, seq, role, created_at, payload_json
            ) VALUES(?1, ?2, ?3, ?4, ?5, ?6);
            """
        var stmt: OpaquePointer?
        XCTAssertEqual(sqlite3_prepare_v2(db, sql, -1, &stmt, nil), SQLITE_OK)
        defer { sqlite3_finalize(stmt) }
        AssistantMemoryStore.bindText(stmt, 1, convId)
        AssistantMemoryStore.bindText(stmt, 2, msgId)
        sqlite3_bind_int64(stmt, 3, seq)
        AssistantMemoryStore.bindText(stmt, 4, role)
        sqlite3_bind_int64(stmt, 5, createdAtMs)
        AssistantMemoryStore.bindText(stmt, 6, payloadJSON)
        XCTAssertEqual(sqlite3_step(stmt), SQLITE_DONE)
    }

    private func seedMixedChatStore(at url: URL) throws {
        let db = try openChatStoreFixture(at: url)
        defer { sqlite3_close(db) }
        insertConversation(db, convId: "private:assist_1", convType: "private", mode: "assistant", title: "Q3 成本复核")
        insertConversation(db, convId: "private:assist_2", convType: "private", mode: "assistant", title: "供应商合同")
        insertConversation(db, convId: "private:assist_3", convType: "private", mode: "assistant", title: "早期定价")
        insertConversation(db, convId: "private:fenny", convType: "private", mode: "companion", title: "芬妮私聊")
        insertConversation(db, convId: "private:rpg_1", convType: "private", mode: "rpg", title: "酒馆剧本")
        insertConversation(db, convId: "group_assist", convType: "group", mode: "assistant", title: "办公群聊")
        insertConversation(db, convId: "group_comp", convType: "group", mode: "companion", title: "圆桌群聊")

        try insertMessage(db, convId: "private:assist_1", msgId: "m1", seq: 1, role: "user",
                          createdAtMs: Self.nowMs - 1 * Self.dayMs, text: "Q3 预算表里抹茶千层的采购成本需要复核")
        try insertMessage(db, convId: "private:assist_1", msgId: "m1_err", seq: 2, role: "assistant",
                          createdAtMs: Self.nowMs - 1 * Self.dayMs, text: "抹茶千层错误流", status: "error")
        try insertMessage(db, convId: "private:assist_1", msgId: "m1_typ", seq: 3, role: "assistant",
                          createdAtMs: Self.nowMs - 1 * Self.dayMs, text: "抹茶千层输入中", status: "typing")
        try insertMessage(db, convId: "private:assist_2", msgId: "m2", seq: 1, role: "assistant",
                          createdAtMs: Self.nowMs - 10 * Self.dayMs, text: "上次讨论的抹茶千层供应商合同已经签了")
        try insertMessage(db, convId: "private:assist_3", msgId: "m3", seq: 1, role: "user",
                          createdAtMs: Self.nowMs - 40 * Self.dayMs, text: "很久以前提过抹茶千层的定价策略")
        try insertMessage(db, convId: "private:fenny", msgId: "c1", seq: 1, role: "user",
                          createdAtMs: Self.nowMs - 1 * Self.dayMs, text: "伴侣私聊：我最喜欢抹茶千层了")
        try insertMessage(db, convId: "private:rpg_1", msgId: "r1", seq: 1, role: "user",
                          createdAtMs: Self.nowMs - 1 * Self.dayMs, text: "RPG 剧情：酒馆里的抹茶千层")
        try insertMessage(db, convId: "group_assist", msgId: "g1", seq: 1, role: "user",
                          createdAtMs: Self.nowMs - 1 * Self.dayMs, text: "群聊里的抹茶千层讨论")
        try insertMessage(db, convId: "group_comp", msgId: "g2", seq: 1, role: "user",
                          createdAtMs: Self.nowMs - 1 * Self.dayMs, text: "圆桌抹茶千层聚会")
    }

    func testLayer1CrudDedupLimitAndScopeIsolation() throws {
        let dir = try makeTempDir("w4b-mem-l1")
        defer { try? FileManager.default.removeItem(at: dir) }
        let clock = MutableClock(Self.nowMs)
        let store = AssistantMemoryStore(
            databaseURL: dir.appendingPathComponent("assistant-memory.sqlite3"),
            chatStoreURL: dir.appendingPathComponent("missing-chat.sqlite3"),
            nowMs: { clock.now() }
        )
        defer { store.close() }

        let first = store.saveProfile(category: "preference", content: "  回答尽量简洁，先给结论  ")
        XCTAssertTrue(first.ok)
        XCTAssertFalse(first.duplicate)
        let savedItem = try XCTUnwrap(first.item)
        XCTAssertEqual(savedItem.scope, "assistant")
        XCTAssertEqual(savedItem.category, "preference")
        XCTAssertEqual(savedItem.content, "回答尽量简洁，先给结论")

        let dup = store.saveProfile(category: "work", content: "回答尽量简洁， 先给结论")
        XCTAssertTrue(dup.ok)
        XCTAssertTrue(dup.duplicate)
        XCTAssertEqual(dup.item?.id, savedItem.id)
        XCTAssertEqual(store.listProfile().count, 1)

        clock.advance(ms: 2_000)
        let edited = store.saveProfile(id: savedItem.id, category: "invalid", content: "回答简洁")
        XCTAssertTrue(edited.ok)
        XCTAssertEqual(edited.item?.category, "other")
        XCTAssertEqual(edited.item?.createdAtMs, Self.nowMs)
        XCTAssertEqual(edited.item?.updatedAtMs, Self.nowMs + 2_000)

        let over = store.saveProfile(category: "profile", content: String(repeating: "记", count: 497))
        XCTAssertFalse(over.ok)
        XCTAssertTrue(over.overLimit)
        XCTAssertEqual(over.currentChars, 4)
        XCTAssertEqual(over.maxChars, 500)

        let exact = store.saveProfile(category: "profile", content: String(repeating: "记", count: 496))
        XCTAssertTrue(exact.ok)
        XCTAssertEqual(exact.totalChars, 500)

        let del = store.deleteProfile(id: savedItem.id)
        XCTAssertTrue(del.deleted)
        XCTAssertEqual(del.totalChars, 496)

        let cleared = store.clearProfile()
        XCTAssertEqual(cleared, 1)
        XCTAssertTrue(store.listProfile().isEmpty)
    }

    func testLayer2Fts5RecallIsolationFiltersAndModeChangePruning() throws {
        let dir = try makeTempDir("w4b-mem-l2")
        defer { try? FileManager.default.removeItem(at: dir) }
        let chatURL = dir.appendingPathComponent("chat-store.sqlite3")
        try seedMixedChatStore(at: chatURL)

        let store = AssistantMemoryStore(
            databaseURL: dir.appendingPathComponent("assistant-memory.sqlite3"),
            chatStoreURL: chatURL,
            nowMs: { Self.nowMs }
        )
        defer { store.close() }

        let all = store.recallHistory(query: "抹茶千层", limit: 10)
        XCTAssertEqual(all.engine, "fts5")
        XCTAssertEqual(all.indexedMessages, 3)
        XCTAssertEqual(all.hits.count, 3)
        for hit in all.hits {
            XCTAssertTrue(hit.sessionId.hasPrefix("private:assist_"))
            XCTAssertTrue(hit.snippet.contains("**"))
            XCTAssertFalse(hit.snippet.contains("伴侣"))
            XCTAssertFalse(hit.snippet.contains("RPG"))
            XCTAssertFalse(hit.snippet.contains("群聊"))
            XCTAssertFalse(hit.snippet.contains("圆桌"))
        }

        let recent = store.recallHistory(query: "抹茶千层", daysAgo: 7, limit: 10)
        XCTAssertEqual(recent.hits.map(\.sessionId), ["private:assist_1"])

        let excluded = store.recallHistory(query: "抹茶千层", daysAgo: 30, excludeSessionId: "private:assist_1", limit: 10)
        XCTAssertEqual(excluded.hits.map(\.sessionId), ["private:assist_2"])

        let ranged = store.recallHistory(
            query: "抹茶千层",
            fromMs: Self.nowMs - 45 * Self.dayMs,
            toMs: Self.nowMs - 20 * Self.dayMs,
            limit: 10
        )
        XCTAssertEqual(ranged.hits.map(\.sessionId), ["private:assist_3"])

        let bigram = store.recallHistory(query: "供应商合同", limit: 5)
        XCTAssertEqual(bigram.hits.first?.sessionId, "private:assist_2")

        // Mutate chat-store: switch assist_2 to companion and delete assist_3 -> immediate pruning on next recall!
        let mutDB = try openChatStoreFixture(at: chatURL)
        defer { sqlite3_close(mutDB) }
        XCTAssertEqual(sqlite3_exec(mutDB, "UPDATE chat_conversations SET mode = 'companion' WHERE conv_id = 'private:assist_2';", nil, nil, nil), SQLITE_OK)
        XCTAssertEqual(sqlite3_exec(mutDB, "DELETE FROM chat_conversations WHERE conv_id = 'private:assist_3';", nil, nil, nil), SQLITE_OK)

        let afterPrune = store.recallHistory(query: "抹茶千层", limit: 10)
        XCTAssertEqual(afterPrune.indexedMessages, 1)
        XCTAssertEqual(afterPrune.hits.map(\.sessionId), ["private:assist_1"])
    }

    func testLoopbackRouterEndpointsAndComposePassthrough() async throws {
        let dir = try makeTempDir("w4b-mem-http")
        defer { try? FileManager.default.removeItem(at: dir) }
        let chatURL = dir.appendingPathComponent("chat-store.sqlite3")
        try seedMixedChatStore(at: chatURL)

        let store = AssistantMemoryStore(
            databaseURL: dir.appendingPathComponent("assistant-memory.sqlite3"),
            chatStoreURL: chatURL,
            nowMs: { Self.nowMs }
        )
        defer { store.close() }

        let composed = AssistantMemoryStore.composePostHandlers(
            existing: { rel, _ in ("200 OK", Data("{\"route\":\"\(rel)\"}".utf8)) },
            memoryStore: store
        )

        let passthrough = await composed("api/memory/search", Data("{}".utf8))
        let passTuple = try XCTUnwrap(passthrough)
        XCTAssertEqual(passTuple.0, "200 OK")
        let passJSON = try decodeJSON(passTuple.1)
        XCTAssertEqual(passJSON["route"] as? String, "api/memory/search")

        let saveResp = await composed("api/assistant-memory/profile/save", try encodeJSON([
            "category": "work",
            "content": "偏好结构化清单与结论先行"
        ]))
        let saveTuple = try XCTUnwrap(saveResp)
        XCTAssertEqual(saveTuple.0, "200 OK")
        let saveJSON = try decodeJSON(saveTuple.1)
        let savedItem = try XCTUnwrap(saveJSON["item"] as? [String: Any])
        let savedId = try XCTUnwrap(savedItem["id"] as? String)

        let badScope = await composed("api/assistant-memory/profile/save", try encodeJSON([
            "scope": "companion",
            "content": "越权写入"
        ]))
        let badScopeTuple = try XCTUnwrap(badScope)
        XCTAssertEqual(badScopeTuple.0, "400 Bad Request")

        let overResp = await composed("api/assistant-memory/profile/save", try encodeJSON([
            "content": String(repeating: "超", count: 501)
        ]))
        let overTuple = try XCTUnwrap(overResp)
        XCTAssertEqual(overTuple.0, "422 Unprocessable Entity")
        let overJSON = try decodeJSON(overTuple.1)
        XCTAssertEqual(overJSON["overLimit"] as? Bool, true)

        let listResp = await composed("api/assistant-memory/profile/list", Data("{}".utf8))
        let listJSON = try decodeJSON(try XCTUnwrap(listResp).1)
        XCTAssertEqual(listJSON["scope"] as? String, "assistant")
        XCTAssertEqual((listJSON["items"] as? [[String: Any]])?.count, 1)

        let recallResp = await composed("api/assistant-memory/recall", try encodeJSON([
            "query": "抹茶千层",
            "daysAgo": 30,
            "excludeSessionId": "private:assist_2",
            "limit": 5
        ]))
        let recallTuple = try XCTUnwrap(recallResp)
        XCTAssertEqual(recallTuple.0, "200 OK")
        let recallJSON = try decodeJSON(recallTuple.1)
        let hits = try XCTUnwrap(recallJSON["hits"] as? [[String: Any]])
        XCTAssertEqual(hits.count, 1)
        XCTAssertEqual(hits.first?["sessionId"] as? String, "private:assist_1")

        let delResp = await composed("api/assistant-memory/profile/delete", try encodeJSON(["id": savedId]))
        let delJSON = try decodeJSON(try XCTUnwrap(delResp).1)
        XCTAssertEqual(delJSON["deleted"] as? Bool, true)

        let clearResp = await composed("api/assistant-memory/profile/clear", Data("{}".utf8))
        let clearJSON = try decodeJSON(try XCTUnwrap(clearResp).1)
        XCTAssertEqual(clearJSON["totalChars"] as? Int, 0)
    }
}

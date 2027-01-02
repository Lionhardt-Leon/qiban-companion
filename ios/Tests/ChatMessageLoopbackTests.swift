import Foundation
import XCTest
@testable import QibanCompanion

final class ChatMessageLoopbackTests: XCTestCase {
    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func postJSON(url: URL, body: [String: Any]) async throws -> (status: Int, json: [String: Any]) {
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, resp) = try await URLSession.shared.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        let obj = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
        return (code, obj)
    }

    func testAllSevenChatStoreLoopbackRoutesAndMemoryRouteComposition() async throws {
        let root = try makeTempDir("chat-store-loopback")
        defer { try? FileManager.default.removeItem(at: root) }

        let siteDir = root.appendingPathComponent("site", isDirectory: true)
        try FileManager.default.createDirectory(at: siteDir, withIntermediateDirectories: true)
        try Data("<html>ok</html>".utf8).write(to: siteDir.appendingPathComponent("index.html"))

        let library = ChatModuleLibrary(directory: root.appendingPathComponent("ChatModule", isDirectory: true))
        let seedStore: [String: Any] = [
            "version": 1,
            "activeConversationId": "private:enya",
            "updatedAt": 1_735_100_000_000,
            "customFlag": "seed",
            "characters": [["id": "enya", "name": "恩雅", "prompt": "温柔伙伴"]],
            "conversations": [[
                "id": "private:enya", "type": "private", "title": "恩雅",
                "memberIds": ["enya"], "mode": "companion",
                "createdAt": 1_735_100_000_000, "updatedAt": 1_735_100_003_000
            ]],
            "messages": [
                "private:enya": [
                    ["id": "m1", "role": "user", "text": "你好", "createdAt": 1_735_100_001_000],
                    ["id": "m2", "role": "assistant", "text": "晚上好呀", "createdAt": 1_735_100_002_000],
                    ["id": "m3", "role": "user", "text": "去散步吧", "createdAt": 1_735_100_003_000]
                ]
            ]
        ]
        let rawSeed = String(decoding: try JSONSerialization.data(withJSONObject: seedStore), as: UTF8.self)
        _ = try library.persist(key: ChatMessageStoreMigrator.chatStoreKey, value: rawSeed)

        let chatStore = ChatMessageStore(
            url: library.directory.appendingPathComponent("chat-store.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { chatStore.close() }

        let memIndex = UnifiedMemoryIndex(
            url: root.appendingPathComponent("memory.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { memIndex.close() }

        let port: UInt16 = 49355
        let server = ChatModuleServer(
            root: siteDir,
            port: port,
            asyncPostHandler: ChatMessageLoopback.composeAsyncHandlers(
                memoryIndex: memIndex,
                chatStore: chatStore,
                chatLibrary: library
            )
        )
        defer { server.stop() }
        try await server.start()

        let base = URL(string: "http://127.0.0.1:\(port)/\(server.token)/")!

        // 1. status before migrate
        let stBefore = try await postJSON(url: base.appendingPathComponent("api/chat-store/status"), body: [:])
        XCTAssertEqual(stBefore.status, 200)
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(stBefore.json["ok"]), true)
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(stBefore.json["migrated"]), false)
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(stBefore.json["sqliteAuthoritative"]), false)

        // 2. migrate (with round-trip verification)
        let mig = try await postJSON(url: base.appendingPathComponent("api/chat-store/migrate"), body: [
            "force": false, "verifyRoundTrip": true
        ])
        XCTAssertEqual(mig.status, 200)
        XCTAssertEqual(mig.json["status"] as? String, "migrated")
        XCTAssertEqual(ChatMessageStoreCodec.extractInt(mig.json["messageCount"]), 3)
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(mig.json["roundTripVerified"]), true)

        // 3. bootstrap (bounded recent window)
        let boot = try await postJSON(url: base.appendingPathComponent("api/chat-store/bootstrap"), body: [
            "recentLimit": 2, "activeOnly": true
        ])
        XCTAssertEqual(boot.status, 200)
        XCTAssertEqual(boot.json["activeConversationId"] as? String, "private:enya")
        let bootMsgs = (boot.json["messages"] as? [String: Any])?["private:enya"] as? [[String: Any]] ?? []
        XCTAssertEqual(bootMsgs.map { $0["id"] as? String ?? "" }, ["m2", "m3"])
        let bootWin = (boot.json["messageWindows"] as? [String: Any])?["private:enya"] as? [String: Any]
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(bootWin?["hasMore"]), true)
        let beforeSeq = try XCTUnwrap(ChatMessageStoreCodec.extractInt64(bootWin?["nextBeforeSeq"]))

        // 4. messages/page (older page)
        let page = try await postJSON(url: base.appendingPathComponent("api/chat-store/messages/page"), body: [
            "convId": "private:enya", "beforeSeq": beforeSeq, "limit": 10
        ])
        XCTAssertEqual(page.status, 200)
        let pageMsgs = page.json["messages"] as? [[String: Any]] ?? []
        XCTAssertEqual(pageMsgs.map { $0["id"] as? String ?? "" }, ["m1"])
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(page.json["hasMore"]), false)

        // 5. messages/upsert (insert + update)
        let upsert = try await postJSON(url: base.appendingPathComponent("api/chat-store/messages/upsert"), body: [
            "convId": "private:enya",
            "messages": [
                ["id": "m3", "role": "user", "text": "去海边散步吧", "createdAt": 1_735_100_003_000],
                ["id": "m4", "role": "assistant", "text": "好呀，带上外套", "createdAt": 1_735_100_004_000]
            ]
        ])
        XCTAssertEqual(upsert.status, 200)
        XCTAssertEqual(upsert.json["inserted"] as? Int, 1)
        XCTAssertEqual(upsert.json["updated"] as? Int, 1)
        XCTAssertEqual(upsert.json["messageCount"] as? Int, 4)

        // 6. meta/patch (updates meta without rewriting messages)
        let patch = try await postJSON(url: base.appendingPathComponent("api/chat-store/meta/patch"), body: [
            "upsertCharacters": [["id": "fenny", "name": "芬妮", "prompt": "伙伴2"]],
            "extra": ["customFlag": "patched", "draft": "未发送草稿"]
        ])
        XCTAssertEqual(patch.status, 200)
        XCTAssertEqual(patch.json["characterCount"] as? Int, 2)

        // 7. messages/delete
        let del = try await postJSON(url: base.appendingPathComponent("api/chat-store/messages/delete"), body: [
            "convId": "private:enya", "msgIds": ["m4"]
        ])
        XCTAssertEqual(del.status, 200)
        XCTAssertEqual(del.json["deleted"] as? Int, 1)
        XCTAssertEqual(del.json["messageCount"] as? Int, 3)

        // Existing /api/memory/* routes remain 100% functional through composed handler.
        let memUp = try await postJSON(url: base.appendingPathComponent("api/memory/upsert"), body: [
            "id": "comp_1", "persona_id": "enya", "scope": "private",
            "source": "chat", "content": "组合路由回归：红茶千层蛋糕"
        ])
        XCTAssertEqual(memUp.status, 200)
        let memSearch = try await postJSON(url: base.appendingPathComponent("api/memory/search"), body: [
            "query": "红茶千层", "persona_id": "enya", "scope": "private", "limit": 3
        ])
        XCTAssertEqual(memSearch.status, 200)
        let memHits = memSearch.json["items"] as? [[String: Any]] ?? []
        XCTAssertEqual(memHits.count, 1)
    }

    func testLegacyLongTermMemoryAuditRefusesUncoveredAndCleansWhenFullyMigrated() throws {
        let dir = try makeTempDir("legacy-mem-audit")
        defer { try? FileManager.default.removeItem(at: dir) }

        let library = ChatModuleLibrary(directory: dir.appendingPathComponent("ChatModule", isDirectory: true))
        let legacyPayload = """
        {"memories":[{"text":"喜欢手冲耶加雪菲"},{"text":"周末去海港观测站"}]}
        """
        _ = try library.persist(key: ChatMessageStoreMigrator.legacyLongTermMemoryKey, value: legacyPayload)

        let partialStructured = """
        [{"id":"m1","content":"喜欢手冲耶加雪菲","scope":"global","enabled":true}]
        """
        _ = try library.persist(key: ChatMessageStoreMigrator.structuredMemoryKey, value: partialStructured)

        let blockedAudit = ChatMessageStoreMigrator.auditLegacyLongTermMemory(chatLibrary: library)
        XCTAssertTrue(blockedAudit.exists)
        XCTAssertEqual(blockedAudit.legacyEntryCount, 2)
        XCTAssertEqual(blockedAudit.coveredInStructuredCount, 1)
        XCTAssertEqual(blockedAudit.uncoveredEntryCount, 1)
        XCTAssertFalse(blockedAudit.safeToCleanup)

        let refused = try ChatMessageStoreMigrator.cleanupLegacyLongTermMemoryIfSafe(
            chatLibrary: library, dryRun: false, force: false
        )
        XCTAssertFalse(refused.deleted)
        let stillPresent = try library.readRawValue(forKey: ChatMessageStoreMigrator.legacyLongTermMemoryKey)
        XCTAssertNotNil(stillPresent, "Refused cleanup must leave legacy key intact")

        let fullStructured = """
        [{"id":"m1","content":"喜欢手冲耶加雪菲","scope":"global","enabled":true},{"id":"m2","content":"周末去海港观测站","scope":"global","enabled":true}]
        """
        _ = try library.persist(key: ChatMessageStoreMigrator.structuredMemoryKey, value: fullStructured)

        let dryRun = try ChatMessageStoreMigrator.cleanupLegacyLongTermMemoryIfSafe(
            chatLibrary: library, dryRun: true, force: false
        )
        XCTAssertFalse(dryRun.deleted)
        XCTAssertTrue(dryRun.audit.safeToCleanup)

        let cleaned = try ChatMessageStoreMigrator.cleanupLegacyLongTermMemoryIfSafe(
            chatLibrary: library, dryRun: false, force: false
        )
        XCTAssertTrue(cleaned.deleted)
        let afterDelete = try library.readRawValue(forKey: ChatMessageStoreMigrator.legacyLongTermMemoryKey)
        XCTAssertNil(afterDelete)
    }

    func testCoreDiagnosticsExposesChatMessageStoreMetricsWithoutLeakingMessageText() throws {
        let dir = try makeTempDir("diag-chat-store")
        defer { try? FileManager.default.removeItem(at: dir) }

        let archiveURL = dir.appendingPathComponent("archive.json")
        try Data("{}".utf8).write(to: archiveURL)
        let library = ChatModuleLibrary(directory: dir.appendingPathComponent("ChatModule", isDirectory: true))
        let chatStore = ChatMessageStore(
            url: library.directory.appendingPathComponent("chat-store.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { chatStore.close() }
        let memIndex = UnifiedMemoryIndex(
            url: dir.appendingPathComponent("memory.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { memIndex.close() }

        let secretBody = "PRIVATE_MESSAGE_BODY_NEVER_IN_DIAG"
        let msgData = try JSONSerialization.data(withJSONObject: [[
            "id": "d1", "role": "user", "text": secretBody, "createdAt": 1_735_200_000_000
        ]])
        _ = try chatStore.upsertMessages(convId: "private:diag", messagesJSON: msgData)
        _ = chatStore.checkpoint(truncate: true)

        let (storage, _) = CoreDiagnostics.collectStorageAndHygiene(
            archiveURL: archiveURL,
            chatLibrary: library,
            memoryIndex: memIndex,
            chatMessageStore: chatStore
        )
        let cms = try XCTUnwrap(storage["chatMessageStore"] as? [String: Any])
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(cms["exists"]), true)
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(cms["sqliteAuthoritative"]), true)
        XCTAssertEqual(ChatMessageStoreCodec.extractInt(cms["messageCount"]), 1)
        XCTAssertGreaterThan(ChatMessageStoreCodec.extractInt(cms["dbBytes"]) ?? 0, 0)
        XCTAssertEqual(ChatMessageStoreCodec.extractInt(cms["walBytes"]), 0)
        XCTAssertNotNil(cms["lastCheckpoint"])

        let md = CoreDiagnostics.renderMarkdown(snapshot: [
            "schema": CoreDiagnostics.schema,
            "platform": "ios",
            "storage": storage
        ])
        XCTAssertTrue(md.contains("ChatMessageStore"))
        XCTAssertFalse(md.contains(secretBody), "Diagnostics markdown must never expose chat message text")
    }

    func testChatStoreLoopbackAllowsOver512KiBWhileMemoryRouteStaysCapped() async throws {
        let root = try makeTempDir("chat-store-16mb-cap")
        defer { try? FileManager.default.removeItem(at: root) }
        let siteDir = root.appendingPathComponent("site", isDirectory: true)
        try FileManager.default.createDirectory(at: siteDir, withIntermediateDirectories: true)
        try Data("<html>ok</html>".utf8).write(to: siteDir.appendingPathComponent("index.html"))
        let library = ChatModuleLibrary(directory: root.appendingPathComponent("ChatModule", isDirectory: true))
        let chatStore = ChatMessageStore(url: library.directory.appendingPathComponent("chat-store.sqlite3"), notificationCenter: NotificationCenter())
        defer { chatStore.close() }
        let memIndex = UnifiedMemoryIndex(url: root.appendingPathComponent("memory.sqlite3"), notificationCenter: NotificationCenter())
        defer { memIndex.close() }

        let port: UInt16 = 49356
        let server = ChatModuleServer(
            root: siteDir,
            port: port,
            asyncPostHandler: ChatMessageLoopback.composeAsyncHandlers(memoryIndex: memIndex, chatStore: chatStore, chatLibrary: library)
        )
        defer { server.stop() }
        try await server.start()
        let base = URL(string: "http://127.0.0.1:\(port)/\(server.token)/")!

        let largePatch = try await postJSON(url: base.appendingPathComponent("api/chat-store/meta/patch"), body: [
            "extra": ["largeNote": String(repeating: "a", count: 600 * 1024)]
        ])
        XCTAssertEqual(largePatch.status, 200)
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(largePatch.json["ok"]), true)

        let allowedMem = try await postJSON(url: base.appendingPathComponent("api/memory/upsert"), body: [
            "id": "mid-size", "persona_id": "enya", "scope": "private",
            "source": "chat", "content": String(repeating: "m", count: 530 * 1024)
        ])
        XCTAssertEqual(allowedMem.status, 200)
        XCTAssertEqual(ChatMessageStoreCodec.extractBool(allowedMem.json["ok"]), true)

        do {
            let oversizeMem = try await postJSON(url: base.appendingPathComponent("api/memory/upsert"), body: [
                "id": "big", "persona_id": "enya", "scope": "private",
                "source": "chat", "content": String(repeating: "m", count: 4 * 1024 * 1024 + 16 * 1024)
            ])
            XCTAssertEqual(oversizeMem.status, 413)
        } catch {
            // Early connection close on >4 MiB body for /api/memory/* routes is also acceptable.
        }

        do {
            let oversizeDefault = try await postJSON(url: base.appendingPathComponent("api/default-cap-probe"), body: [
                "payload": String(repeating: "x", count: 530 * 1024)
            ])
            XCTAssertEqual(oversizeDefault.status, 413)
        } catch {
            // Early connection close on >512 KiB body for non-exempt default routes is also acceptable.
        }
    }
}

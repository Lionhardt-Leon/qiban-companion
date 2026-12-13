import XCTest
@testable import QibanCompanion

final class UnifiedMemoryIndexTests: XCTestCase {
    private func makeTempDB(_ name: String = "memory.sqlite3") throws -> (dir: URL, db: URL) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("qiban-mem-" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return (dir, dir.appendingPathComponent(name))
    }

    func testChineseTokenizerAndRecallWithDecayAndDeduplication() throws {
        let (dir, dbURL) = try makeTempDB(); defer { try? FileManager.default.removeItem(at: dir) }
        let index = UnifiedMemoryIndex(url: dbURL)
        let now: Int64 = 1_800_000_000
        let tokens = UnifiedMemoryIndex.tokenize("我最喜欢喝草莓拿铁咖啡！")
        XCTAssertTrue(tokens.contains("草莓") || tokens.contains("拿铁") || tokens.contains("咖啡"))

        index.upsert(id: "m1", personaID: "enya", scope: "private", source: "memory", content: "用户最喜欢喝冰美式和草莓拿铁咖啡", importance: 1.5, createdAt: now - 3600)
        index.upsert(id: "m2", personaID: "enya", scope: "private", source: "diary", content: "很久以前提到过普通拿铁咖啡", importance: 0.6, createdAt: now - 86_400 * 180)
        index.upsert(id: "m3", personaID: "enya", scope: "private", source: "memory", content: "用户最喜欢喝冰美式和草莓拿铁咖啡", importance: 1.2, createdAt: now - 7200) // duplicate content
        for i in 4...9 {
            index.upsert(id: "m\(i)", personaID: "enya", scope: "private", source: "chat", content: "关于咖啡馆第\(i)条记录", importance: 0.8, createdAt: now - Int64(i * 86_400))
        }

        let hits = index.search(query: "你还记得我喜欢喝什么草莓拿铁咖啡吗？ OR NOT *", personaID: "enya", scope: "private", limit: 5, now: now)
        XCTAssertEqual(hits.count, 5)
        XCTAssertEqual(hits.first?.id, "m1")
        XCTAssertEqual(Set(hits.map(\.content)).count, hits.count) // deduplicated

        // Verify upsertLines clears stale lines when memories are shortened
        index.upsertLines("第一条：喜欢桂花糕\n第二条：讨厌香菜", personaID: "enya", scope: "private", source: "memory")
        XCTAssertFalse(index.search(query: "香菜", personaID: "enya", scope: "private").isEmpty)
        index.upsertLines("第一条：喜欢桂花糕", personaID: "enya", scope: "private", source: "memory")
        XCTAssertTrue(index.search(query: "香菜", personaID: "enya", scope: "private").isEmpty)
    }

    func testStrictScopeIsolationBetweenPrivateAndGroupChats() throws {
        let (dir, dbURL) = try makeTempDB(); defer { try? FileManager.default.removeItem(at: dir) }
        let index = UnifiedMemoryIndex(url: dbURL)
        let now: Int64 = 1_800_000_000
        index.upsert(id: "p_enya", personaID: "enya", scope: "private", source: "memory", content: "私密约定：晚上十点天台看星星", importance: 1.5, createdAt: now)
        index.upsert(id: "p_fenny", personaID: "fenny", scope: "private", source: "memory", content: "私密约定：明早一起吃蛋糕", importance: 1.5, createdAt: now)
        index.upsert(id: "g1", personaID: "", scope: "group:room1", source: "chat", content: "群聊约定：周末全员去游乐园", importance: 1.2, createdAt: now)
        index.upsert(id: "g2", personaID: "", scope: "group:room2", source: "chat", content: "群聊约定：下周一起去爬山", importance: 1.2, createdAt: now)
        index.upsert(id: "glob", personaID: "global", scope: "global", source: "chat", content: "全局约定：每天按时休息", importance: 1.0, createdAt: now)

        // Private query for Enya: ONLY global + Enya's private (no Fenny, no group1/group2)
        let enyaPrivate = index.search(query: "约定", personaID: "qiban_enya", scope: "private", limit: 5, now: now)
        let enyaIDs = Set(enyaPrivate.map(\.id))
        XCTAssertTrue(enyaIDs.contains("p_enya"))
        XCTAssertTrue(enyaIDs.contains("glob"))
        XCTAssertFalse(enyaIDs.contains("p_fenny"))
        XCTAssertFalse(enyaIDs.contains("g1"))
        XCTAssertFalse(enyaIDs.contains("g2"))

        // Group query for room1: ONLY global + group:room1 (ZERO private leak!)
        let group1 = index.search(query: "约定", personaID: "enya", scope: "group:room1", limit: 5, now: now)
        let group1IDs = Set(group1.map(\.id))
        XCTAssertTrue(group1IDs.contains("g1"))
        XCTAssertTrue(group1IDs.contains("glob"))
        XCTAssertFalse(group1IDs.contains("p_enya"))
        XCTAssertFalse(group1IDs.contains("p_fenny"))
        XCTAssertFalse(group1IDs.contains("g2"))
    }

    func testIndexAutoRebuildsFromArchiveAndChatStateAfterDeletion() throws {
        let (dir, dbURL) = try makeTempDB(); defer { try? FileManager.default.removeItem(at: dir) }
        var archive = LocalArchive()
        archive.schemaVersion = 3
        archive.personaSessionKey = "card-enya"
        archive.memories = "最喜欢的甜点是抹茶千层\n周末喜欢听雨声"
        archive.diary = [JournalEntry(text: "今天一起去了樱花公园散步")]
        let structuredChatJSON = """
        [
          {"id":"s1","title":"咖啡口味","content":"平时只喝无糖黑咖啡","scope":"qiban_card-enya","weight":80,"enabled":true,"createdAt":1790000000000},
          {"id":"s2","title":"全局称呼","content":"大家都称呼对方为分析员","scope":"global","weight":90,"enabled":true,"createdAt":1790000000000}
        ]
        """
        let chatState = ["fritia_qiban_structured_memory_v1": structuredChatJSON]

        do {
            let first = UnifiedMemoryIndex(url: dbURL)
            first.ensureBuilt(archive: archive, chatState: chatState)
            XCTAssertGreaterThanOrEqual(first.count(), 5)
        }
        // Delete derived SQLite files completely
        for suffix in ["", "-wal", "-shm"] {
            try? FileManager.default.removeItem(atPath: dbURL.path + suffix)
        }
        XCTAssertFalse(FileManager.default.fileExists(atPath: dbURL.path))

        // Reopen and verify automatic rebuild from original schemaVersion 3 archive + chat state
        let rebuilt = UnifiedMemoryIndex(url: dbURL)
        XCTAssertEqual(rebuilt.count(), 0)
        rebuilt.ensureBuilt(archive: archive, chatState: chatState)
        XCTAssertGreaterThanOrEqual(rebuilt.count(), 5)
        XCTAssertEqual(archive.schemaVersion, 3)

        let sweetHits = rebuilt.search(query: "抹茶千层", personaID: "card-enya", scope: "private")
        XCTAssertTrue(sweetHits.contains { $0.content.contains("抹茶千层") })
        let diaryHits = rebuilt.search(query: "樱花公园", personaID: "card-enya", scope: "private")
        XCTAssertTrue(diaryHits.contains { $0.content.contains("樱花公园") })
        let chatHits = rebuilt.search(query: "无糖黑咖啡", personaID: "card-enya", scope: "private")
        XCTAssertTrue(chatHits.contains { $0.content.contains("无糖黑咖啡") })
        let globalHits = rebuilt.search(query: "分析员", personaID: "other-char", scope: "group:g99")
        XCTAssertTrue(globalHits.contains { $0.content.contains("分析员") })
    }

    func testDynamicMemoryTailPreservesStaticSystemPrefixForKVCache() throws {
        var settings = APISettings()
        settings.endpoint = "https://example.invalid/v1"
        settings.model = "fixture"
        let history = [Message(role: "user", content: "今天喝什么？")]
        let baseReq = try APIClient.makeRequest(settings: settings, key: "", history: history, memories: "静态记忆", actions: [])
        let mem = MemoryRecord(id: "m1", personaID: "default", scope: "private", source: "memory", content: "喜欢冰拿铁", importance: 1.0, createdAt: 1_800_000_000)
        let tailReq = try APIClient.makeRequest(settings: settings, key: "", history: history, memories: "静态记忆", actions: [], retrievedMemories: [mem])
        let baseTurns = try XCTUnwrap((JSONSerialization.jsonObject(with: baseReq.httpBody!) as? [String: Any])?["messages"] as? [[String: Any]])
        let tailTurns = try XCTUnwrap((JSONSerialization.jsonObject(with: tailReq.httpBody!) as? [String: Any])?["messages"] as? [[String: Any]])
        XCTAssertEqual(baseTurns[0]["content"] as? String, tailTurns[0]["content"] as? String)
        let userTurn = try XCTUnwrap(tailTurns.last?["content"] as? String)
        XCTAssertTrue(userTurn.contains("喜欢冰拿铁"))
        XCTAssertTrue(userTurn.contains("今天喝什么？"))
    }

    func testDeleteAndReplaceChatStructuredPreservesRolloutsCallsDiariesAndCoreMemories() throws {
        let (dir, dbURL) = try makeTempDB(); defer { try? FileManager.default.removeItem(at: dir) }
        let index = UnifiedMemoryIndex(url: dbURL)
        let now: Int64 = 1_800_000_000
        index.upsert(id: "chat:mem_old1", personaID: "enya", scope: "private", source: "chat", content: "旧结构化记忆：喜欢乌龙茶", importance: 1.0, createdAt: now)
        index.upsert(id: "chat:rol_keep1", personaID: "enya", scope: "private", source: "chat", content: "主线卷宗：海边烟花约定", importance: 1.4, createdAt: now)
        index.upsert(id: "call:keep1", personaID: "enya", scope: "private", source: "call", content: "语音通话摘要：晚安祝福", importance: 1.2, createdAt: now)
        index.upsert(id: "diary:keep1", personaID: "enya", scope: "private", source: "diary", content: "本体日记：清晨桂花香", importance: 1.0, createdAt: now)
        index.upsert(id: "memory:enya:0", personaID: "enya", scope: "private", source: "memory", content: "本体记忆：最爱薄荷糖", importance: 1.2, createdAt: now)

        // Replace with empty array clears ONLY chat structured rows (not chat:rol_*, call:*, diary:*, memory:*)
        index.replaceChatStructured(items: [])
        XCTAssertTrue(index.search(query: "乌龙茶", personaID: "enya", scope: "private", now: now).isEmpty)
        XCTAssertFalse(index.search(query: "海边烟花", personaID: "enya", scope: "private", now: now).isEmpty)
        XCTAssertFalse(index.search(query: "晚安祝福", personaID: "enya", scope: "private", now: now).isEmpty)
        XCTAssertFalse(index.search(query: "桂花香", personaID: "enya", scope: "private", now: now).isEmpty)
        XCTAssertFalse(index.search(query: "薄荷糖", personaID: "enya", scope: "private", now: now).isEmpty)

        // Replace with fresh structured items inserts them cleanly
        index.replaceChatStructured(items: [
            MemoryRecord(id: "chat:mem_new1", personaID: "enya", scope: "private", source: "chat", content: "新结构化记忆：喜欢手冲瑰夏咖啡", importance: 1.3, createdAt: now)
        ])
        XCTAssertFalse(index.search(query: "瑰夏咖啡", personaID: "enya", scope: "private", now: now).isEmpty)

        // Explicit delete removes rollout & diary from both tables
        index.delete(id: "chat:rol_keep1")
        index.delete(id: "diary:keep1")
        XCTAssertTrue(index.search(query: "海边烟花", personaID: "enya", scope: "private", now: now).isEmpty)
        XCTAssertTrue(index.search(query: "桂花香", personaID: "enya", scope: "private", now: now).isEmpty)

        // Stopword / single-char queries return empty
        XCTAssertTrue(index.search(query: "你好 什么 怎么 的 了", personaID: "enya", scope: "private", now: now).isEmpty)

        // Loopback handler routes api/memory/replace_chat and api/memory/delete
        let handler = ChatModuleController.makeLoopbackAPIHandler(memoryIndex: index)
        let delBody = try JSONSerialization.data(withJSONObject: ["ids": ["chat:mem_new1"]])
        let delResp = try XCTUnwrap(handler("api/memory/delete", delBody))
        XCTAssertEqual(delResp.0, "200 OK")
        XCTAssertTrue(index.search(query: "瑰夏咖啡", personaID: "enya", scope: "private", now: now).isEmpty)

        let repBody = try JSONSerialization.data(withJSONObject: ["items": [["id": "chat:mem_loop", "persona_id": "enya", "scope": "private", "content": "回环路由同步：樱桃派"]]])
        let repResp = try XCTUnwrap(handler("api/memory/replace_chat", repBody))
        XCTAssertEqual(repResp.0, "200 OK")
        XCTAssertFalse(index.search(query: "樱桃派", personaID: "enya", scope: "private", now: now).isEmpty)
    }
}

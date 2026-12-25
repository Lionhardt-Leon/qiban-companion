import Foundation
import SQLite3
import XCTest
@testable import QibanCompanion

final class OffMainMemoryAndServerTests: XCTestCase {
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

    private func makePostJSONRequest(url: URL, body: [String: Any]) throws -> URLRequest {
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        return req
    }

    @MainActor
    func testUnifiedMemoryIndexAsyncOperationsExecuteOffMainThread() async throws {
        XCTAssertTrue(Thread.isMainThread, "Test driver must start on @MainActor")
        let dir = try makeTempDir("offmain-mem")
        defer { try? FileManager.default.removeItem(at: dir) }

        let index = UnifiedMemoryIndex(
            url: dir.appendingPathComponent("memory.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { index.close() }

        let audit = ThreadAudit()
        index.setOffMainObserverForTesting { op, isMain in audit.record(op, isMain: isMain) }
        let now: Int64 = 1_800_000_000

        await index.upsertAsync(
            id: "diary:async_m1", personaID: "enya", scope: "private", source: "diary",
            content: "离主线程写入校验：海港星光观测日记", importance: 1.4, createdAt: now
        )
        await index.upsertLinesAsync(
            "离主线程逐行：最爱红茶千层", personaID: "enya",
            scope: "private", source: "memory", importance: 1.2, createdAt: now
        )
        await index.replaceChatStructuredAsync(items: [
            MemoryRecord(
                id: "chat:async_s1", personaID: "enya", scope: "private", source: "chat",
                content: "结构化异步替换：周六去天台看流星雨", importance: 1.3, createdAt: now
            )
        ])
        await index.logLifeAsync(
            id: "life_1", personaID: "enya", category: "作息",
            detail: "离主线程记录早睡打卡", createdAt: now
        )
        index.enqueueUpsert(
            id: "enq_1", personaID: "enya", scope: "rpg:camp_offmain", source: "rpg",
            content: "入队写入校验：青岚星舰密匙", importance: 1.3, createdAt: now
        )

        let hits = await index.searchAsync(query: "流星雨", personaID: "enya", scope: "private", limit: 5, now: now)
        XCTAssertTrue(hits.contains { $0.id == "chat:async_s1" })

        let rpgHits = await index.searchAsync(query: "青岚星舰", personaID: "", scope: "rpg:camp_offmain", limit: 5, now: now)
        XCTAssertEqual(rpgHits.count, 1)

        let logs = await index.recentLifeLogsAsync(personaID: "enya", days: 7, limit: 3, now: now)
        XCTAssertEqual(logs.first?.detail, "离主线程记录早睡打卡")

        let sizes = await index.storageBytesAsync()
        XCTAssertGreaterThan(sizes.dbBytes, 0)

        let total = await index.countAsync()
        XCTAssertGreaterThanOrEqual(total, 4)

        let metrics = await index.storageMetricsAsync()
        XCTAssertEqual(metrics.entryCount, total)

        let removedScope = await index.deleteScopeAsync("rpg:camp_offmain")
        XCTAssertEqual(removedScope, 1)
        await index.deleteAsync(id: "diary:async_m1")
        let remaining = await index.countAsync()
        XCTAssertEqual(remaining, 2)

        let ckpt = await index.checkpointAsync(truncate: true)
        XCTAssertFalse(ckpt.executedOnMainThread)
        XCTAssertTrue(ckpt.succeeded)

        XCTAssertTrue(Thread.isMainThread, "Caller must resume back on @MainActor")
        let records = audit.snapshot()
        let observedOps = Set(records.map(\.op))
        for required in [
            "upsert", "upsertLines", "replaceChatStructured", "logLife",
            "search", "recentLifeLogs", "storageBytes", "count",
            "storageMetrics", "deleteScope", "delete"
        ] {
            XCTAssertTrue(observedOps.contains(required), "Missing off-main audit entry for \(required)")
        }
        XCTAssertTrue(
            records.allSatisfy { !$0.isMain },
            "Every UnifiedMemoryIndex async SQLite operation must run with Thread.isMainThread == false"
        )
    }

    func testDualConnectionSqliteBusyDegradesSafelyAndRecoversOnTruncate() throws {
        let dir = try makeTempDir("dual-conn-busy")
        defer { try? FileManager.default.removeItem(at: dir) }

        let dbURL = dir.appendingPathComponent("memory.sqlite3")
        let index = UnifiedMemoryIndex(
            url: dbURL,
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { index.close() }

        let now: Int64 = 1_800_000_000
        let filler = String(repeating: "双连接并发锁降级验证语料片段", count: 16)
        for i in 0..<24 {
            index.upsert(
                id: "busy_bg_\(i)", personaID: "enya", scope: "private", source: "memory",
                content: "常规记录\(i)号：\(filler)", importance: 1.0, createdAt: now - Int64((i + 10) * 60)
            )
        }
        index.upsert(
            id: "busy_target", personaID: "enya", scope: "private", source: "memory",
            content: "双连接星港观测站：今晚守望银色彗星", importance: 1.5, createdAt: now
        )
        XCTAssertGreaterThan(index.storageBytes().walBytes, 0, "Writes must produce non-empty -wal")

        var readerDB: OpaquePointer?
        var readStmt: OpaquePointer?
        defer {
            if let stmt = readStmt { sqlite3_finalize(stmt) }
            if let db = readerDB { _ = sqlite3_close_v2(db) }
        }

        let openRc = sqlite3_open_v2(dbURL.path, &readerDB, SQLITE_OPEN_READONLY | SQLITE_OPEN_FULLMUTEX, nil)
        XCTAssertEqual(openRc, SQLITE_OK, "Second read-only SQLite connection must open cleanly")
        let reader = try XCTUnwrap(readerDB)

        XCTAssertEqual(sqlite3_exec(reader, "BEGIN DEFERRED;", nil, nil, nil), SQLITE_OK)
        XCTAssertEqual(sqlite3_prepare_v2(reader, "SELECT id FROM memory_items LIMIT 1;", -1, &readStmt, nil), SQLITE_OK)
        XCTAssertEqual(sqlite3_step(readStmt), SQLITE_ROW, "Reader must acquire active WAL read snapshot")

        // Advance WAL while connection 2 holds the older read snapshot.
        index.upsert(
            id: "busy_after_reader", personaID: "enya", scope: "private", source: "memory",
            content: "双连接星港观测站：读事务期间追加记录", importance: 1.4, createdAt: now + 10
        )

        let busyResult = index.checkpoint(truncate: true)
        XCTAssertTrue(busyResult.busy, "TRUNCATE checkpoint must detect SQLITE_BUSY while reader holds snapshot")
        XCTAssertFalse(busyResult.succeeded, "Busy checkpoint must safely degrade with succeeded == false")
        XCTAssertFalse(busyResult.executedOnMainThread)
        XCTAssertEqual(busyResult.mode, .truncate)
        XCTAssertGreaterThan(index.storageBytes().walBytes, 0)

        // Release connection 2 read snapshot and close the read-only handle.
        XCTAssertEqual(sqlite3_finalize(readStmt), SQLITE_OK)
        readStmt = nil
        XCTAssertEqual(sqlite3_exec(reader, "COMMIT;", nil, nil, nil), SQLITE_OK)
        XCTAssertEqual(sqlite3_close_v2(reader), SQLITE_OK)
        readerDB = nil

        let recovered = index.checkpoint(truncate: true)
        XCTAssertFalse(recovered.busy, "Checkpoint must no longer be busy after reader closes")
        XCTAssertTrue(recovered.succeeded)
        XCTAssertFalse(recovered.executedOnMainThread)
        XCTAssertEqual(recovered.mode, .truncate)
        XCTAssertEqual(index.storageBytes().walBytes, 0, "Recovered TRUNCATE must shrink -wal to 0 bytes")

        let hits = index.search(query: "双连接星港观测站", personaID: "enya", scope: "private", limit: 5, now: now + 20)
        XCTAssertEqual(hits.count, 2)
        XCTAssertTrue(hits.allSatisfy { $0.content.contains("双连接星港观测站") })
    }

    @MainActor
    func testChatModuleServerSnapshotNeverBlocksWhileQueueIsBusy() async throws {
        XCTAssertTrue(Thread.isMainThread)
        let siteDir = try makeTempDir("srv-snapshot")
        defer { try? FileManager.default.removeItem(at: siteDir) }
        try Data("<html>ok</html>".utf8).write(to: siteDir.appendingPathComponent("index.html"))

        let port: UInt16 = 49341
        let server = ChatModuleServer(root: siteDir, port: port)
        defer { server.stop() }
        try await server.start()
        XCTAssertTrue(server.isListening)

        let started = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        server.queue.async {
            started.signal()
            Thread.sleep(forTimeInterval: 0.30)
            finished.signal()
        }
        XCTAssertEqual(started.wait(timeout: .now() + 2.0), .success)

        let t0 = ProcessInfo.processInfo.systemUptime
        for _ in 0..<50 {
            XCTAssertTrue(server.isListening)
            let snap = server.diagnosticsSnapshot()
            XCTAssertEqual(snap["isListening"] as? Bool, true)
            XCTAssertEqual(snap["restartAttempt"] as? Int, 0)
            XCTAssertEqual(snap["port"] as? Int, Int(port))
        }
        let elapsedMs = (ProcessInfo.processInfo.systemUptime - t0) * 1000.0
        XCTAssertLessThan(elapsedMs, 50.0, "Main-thread snapshot reads must not wait behind busy server.queue")
        XCTAssertEqual(finished.wait(timeout: .now()), .timedOut, "server.queue must still be busy after snapshot reads")
        XCTAssertEqual(finished.wait(timeout: .now() + 2.0), .success)
    }

    func testChatModuleServerConcurrentRequestsLifecycleAndOffMainLoopback() async throws {
        let root = try makeTempDir("srv-concurrent")
        defer { try? FileManager.default.removeItem(at: root) }
        let siteDir = root.appendingPathComponent("site", isDirectory: true)
        try FileManager.default.createDirectory(at: siteDir, withIntermediateDirectories: true)
        try Data("<html>concurrent</html>".utf8).write(to: siteDir.appendingPathComponent("index.html"))

        let index = UnifiedMemoryIndex(
            url: root.appendingPathComponent("memory.sqlite3"),
            notificationCenter: NotificationCenter(),
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { index.close() }

        let audit = ThreadAudit()
        index.setOffMainObserverForTesting { op, isMain in audit.record(op, isMain: isMain) }

        let port: UInt16 = 49342
        let server = ChatModuleServer(
            root: siteDir,
            port: port,
            asyncPostHandler: UnifiedMemoryLoopback.makeAsyncHandler(memoryIndex: index)
        )
        defer { server.stop() }
        try await server.start()

        let base = URL(string: "http://127.0.0.1:\(port)/\(server.token)/")!
        let upsertReq = try makePostJSONRequest(url: base.appendingPathComponent("api/memory/upsert"), body: [
            "id": "loop_1", "persona_id": "enya", "scope": "private",
            "source": "chat", "content": "异步回环并发测试：雪夜暖炉热可可"
        ])
        let (_, upsertResp) = try await URLSession.shared.data(for: upsertReq)
        XCTAssertEqual((upsertResp as? HTTPURLResponse)?.statusCode, 200)

        let searchReq = try makePostJSONRequest(url: base.appendingPathComponent("api/memory/search"), body: [
            "query": "热可可", "persona_id": "enya", "scope": "private", "limit": 3
        ])
        try await withThrowingTaskGroup(of: Int.self) { group in
            for i in 0..<8 {
                group.addTask {
                    if i % 2 == 0 {
                        let (_, resp) = try await URLSession.shared.data(from: server.pageURL)
                        return (resp as? HTTPURLResponse)?.statusCode ?? 0
                    } else {
                        let (data, resp) = try await URLSession.shared.data(for: searchReq)
                        let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any]
                        let items = obj?["items"] as? [[String: Any]] ?? []
                        return items.isEmpty ? 500 : ((resp as? HTTPURLResponse)?.statusCode ?? 0)
                    }
                }
            }
            for _ in 0..<4 {
                group.addTask {
                    for _ in 0..<25 {
                        _ = server.isListening
                        _ = server.diagnosticsSnapshot()
                    }
                    return 200
                }
            }
            for try await code in group {
                XCTAssertEqual(code, 200)
            }
        }

        let records = audit.snapshot()
        XCTAssertFalse(records.isEmpty)
        XCTAssertTrue(records.allSatisfy { !$0.isMain }, "Loopback memory routes must execute off main thread")

        // Concurrent recovery after simulated drop must coalesce cleanly without deadlock.
        server.simulateListenerDropForTesting()
        XCTAssertFalse(server.isListening)
        async let r1 = server.ensureRunning()
        async let r2 = server.ensureRunning()
        async let r3 = server.ensureRunning()
        let results = await [r1, r2, r3]
        XCTAssertEqual(results, [true, true, true])
        XCTAssertTrue(server.isListening)

        // Verify slow POST runs off server.queue without blocking concurrent static GET.
        let slowPort: UInt16 = 49343
        let slowStarted = DispatchSemaphore(value: 0)
        let releaseSlowPost = DispatchSemaphore(value: 0)
        let slowServer = ChatModuleServer(root: siteDir, port: slowPort, postHandler: { rel, _ in
            guard rel == "api/slow" else { return nil }
            slowStarted.signal()
            let released = releaseSlowPost.wait(timeout: .now() + 2.0) == .success
            return ("200 OK", Data((released ? #"{"released":true}"# : #"{"released":false}"#).utf8))
        })
        defer {
            releaseSlowPost.signal()
            slowServer.stop()
        }
        try await slowServer.start()

        let slowURL = URL(string: "http://127.0.0.1:\(slowPort)/\(slowServer.token)/api/slow")!
        let slowReq = try makePostJSONRequest(url: slowURL, body: [:])
        let slowTask = Task.detached { try await URLSession.shared.data(for: slowReq) }
        let waited: DispatchTimeoutResult = await withCheckedContinuation { cont in
            DispatchQueue.global(qos: .userInitiated).async {
                cont.resume(returning: slowStarted.wait(timeout: .now() + 2.0))
            }
        }
        XCTAssertEqual(waited, .success)

        let (_, fastResp) = try await URLSession.shared.data(from: slowServer.pageURL)
        XCTAssertEqual((fastResp as? HTTPURLResponse)?.statusCode, 200)
        releaseSlowPost.signal()
        let (slowData, slowResp) = try await slowTask.value
        XCTAssertEqual((slowResp as? HTTPURLResponse)?.statusCode, 200)
        XCTAssertEqual(String(decoding: slowData, as: UTF8.self), #"{"released":true}"#)

        server.stop()
        XCTAssertFalse(server.isListening)
        let afterStop = await server.ensureRunning()
        XCTAssertFalse(afterStop, "ensureRunning must respect explicit stop()")
    }
}

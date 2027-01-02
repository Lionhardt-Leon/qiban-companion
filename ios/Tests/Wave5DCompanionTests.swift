import Foundation
import XCTest
@testable import QibanCompanion

final class Wave5DCompanionTests: XCTestCase {
    private final class StubScheduler: AssistantTaskNotificationScheduling, @unchecked Sendable {
        private let lock = NSLock()
        private var scheduledRecords: [AssistantTaskRecord] = []
        private var cancelledIds: [String] = []

        private func withLock<T>(_ work: () -> T) -> T {
            lock.lock()
            defer { lock.unlock() }
            return work()
        }

        func records() -> [AssistantTaskRecord] { withLock { scheduledRecords } }
        func cancelled() -> [String] { withLock { cancelledIds } }

        func schedule(task: AssistantTaskRecord) async -> AssistantTaskNotificationResult {
            withLock {
                scheduledRecords.append(task)
                return AssistantTaskNotificationResult(scheduled: task.dueAtMs != nil, permissionNote: nil)
            }
        }

        func cancel(taskId: String) async {
            withLock { cancelledIds.append(taskId) }
        }
    }

    private final class StubCalendarSyncer: AssistantTaskCalendarSyncing, @unchecked Sendable {
        func sync(task: AssistantTaskRecord, target: String, allowPrompt: Bool) async -> AssistantTaskCalendarSyncResult {
            AssistantTaskCalendarSyncResult(synced: false, osEventId: "", reason: "disabled")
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

    func testDomainIsolationAcrossStoreAndHttpBridge() async throws {
        let dir = try makeTempDir("w5d3-domain")
        defer { try? FileManager.default.removeItem(at: dir) }
        let baseNow: Int64 = 1_767_200_000_000
        let store = AssistantTaskStore(fileURL: dir.appendingPathComponent("tasks.json"), nowMs: { baseNow })
        let scheduler = StubScheduler()
        let bridge = AssistantTaskBridge(store: store, scheduler: scheduler, calendarSyncer: StubCalendarSyncer())

        let officeTask = try await store.create(AssistantTaskCreateInput(
            title: "季度财务汇报",
            kind: .plan,
            dueAtMs: baseNow - 30_000,
            sessionId: "private:qiban_builtin_office_assistant"
        ))
        let enyaReminder = try await store.create(AssistantTaskCreateInput(
            title: "睡前喝杯温水",
            notes: "恩雅来轻轻提醒你，别忘了「睡前喝杯温水」呀。",
            kind: .reminder,
            dueAtMs: baseNow - 15_000,
            domain: .companion,
            characterId: "char_enya",
            characterName: "恩雅",
            sessionId: "private:char_enya"
        ))
        let fennyReminder = try await store.create(AssistantTaskCreateInput(
            title: "早点休息",
            kind: .reminder,
            dueAtMs: baseNow + 1_800_000,
            domain: .companion,
            characterId: "char_fenny",
            characterName: "芬妮",
            sessionId: "private:char_fenny"
        ))

        let defaultOffice = await store.list()
        XCTAssertEqual(defaultOffice.tasks.map(\.id), [officeTask.id])
        XCTAssertEqual(defaultOffice.overdueCount, 1)

        let allCompanion = await store.list(filter: AssistantTaskFilter(domain: "companion"))
        XCTAssertEqual(Set(allCompanion.tasks.map(\.id)), Set([enyaReminder.id, fennyReminder.id]))
        XCTAssertEqual(allCompanion.overdueCount, 1)

        let enyaOnly = await store.list(filter: AssistantTaskFilter(domain: "companion", characterId: "char_enya"))
        XCTAssertEqual(enyaOnly.tasks.map(\.id), [enyaReminder.id])

        // Cross-domain update & delete MUST be blocked cleanly
        let blockedUpdate = try await store.update(AssistantTaskUpdatePatch(
            id: enyaReminder.id,
            status: .done,
            expectedDomain: .office
        ))
        XCTAssertNil(blockedUpdate)
        let blockedDelete = try await store.delete(id: enyaReminder.id, expectedDomain: .office)
        XCTAssertFalse(blockedDelete)
        let stillThere = await store.get(id: enyaReminder.id)
        XCTAssertNotNil(stillThere)

        // HTTP bridge list strictly isolates office vs companion
        let officeResp = await bridge.handlePost(relative: "api/assistant-tasks/list", reqBody: try encodeJSON([:]))
        let officePair = try XCTUnwrap(officeResp)
        let officeBody = try decodeJSON(officePair.1)
        let officeItems = try XCTUnwrap(officeBody["tasks"] as? [[String: Any]])
        XCTAssertEqual(officeItems.count, 1)
        XCTAssertEqual(officeItems.first?["domain"] as? String, "office")

        let compResp = await bridge.handlePost(
            relative: "api/assistant-tasks/list",
            reqBody: try encodeJSON(["domain": "companion", "characterId": "char_fenny"])
        )
        let compPair = try XCTUnwrap(compResp)
        let compBody = try decodeJSON(compPair.1)
        let compItems = try XCTUnwrap(compBody["tasks"] as? [[String: Any]])
        XCTAssertEqual(compItems.count, 1)
        XCTAssertEqual(compItems.first?["id"] as? String, fennyReminder.id)
        XCTAssertEqual(compItems.first?["characterName"] as? String, "芬妮")

        let deletedComp = try await store.delete(id: fennyReminder.id, expectedDomain: .companion)
        XCTAssertTrue(deletedComp)
    }

    func testStrictEmptyInvalidDomainGuardCorruptQuarantineAndVaultOverride() async throws {
        let dir = try makeTempDir("w5d3-strict")
        defer { try? FileManager.default.removeItem(at: dir) }
        let baseNow: Int64 = 1_767_200_000_000
        let tasksURL = dir.appendingPathComponent("tasks.json")
        try Data("{corrupt json!!!".utf8).write(to: tasksURL)
        let store = AssistantTaskStore(fileURL: tasksURL, nowMs: { baseNow })
        let afterCorrupt = await store.list()
        XCTAssertTrue(afterCorrupt.tasks.isEmpty)
        let quarantined = try FileManager.default.contentsOfDirectory(atPath: dir.path)
            .filter { $0.hasPrefix("tasks.json.corrupt-") }
        XCTAssertEqual(quarantined.count, 1)

        final class CountingSyncer: AssistantTaskCalendarSyncing, @unchecked Sendable {
            private let lock = NSLock()
            private var count = 0
            func sync(task: AssistantTaskRecord, target: String, allowPrompt: Bool) async -> AssistantTaskCalendarSyncResult {
                lock.lock()
                count += 1
                lock.unlock()
                return AssistantTaskCalendarSyncResult(synced: true, osEventId: "ev_1", reason: nil)
            }
            func callCount() -> Int {
                lock.lock()
                defer { lock.unlock() }
                return count
            }
        }
        let syncer = CountingSyncer()
        let bridge = AssistantTaskBridge(store: store, scheduler: StubScheduler(), calendarSyncer: syncer)
        let comp = try await store.create(AssistantTaskCreateInput(
            title: "早点睡", kind: .reminder, dueAtMs: baseNow + 60_000, domain: .companion, characterId: "char_enya"
        ))
        // nil/empty domain defaults to office and MUST NOT touch companion task
        let updNil = try await store.update(AssistantTaskUpdatePatch(id: comp.id, status: .done, expectedDomain: nil))
        XCTAssertNil(updNil)
        let delFalse = try await store.delete(id: comp.id, expectedDomain: nil)
        XCTAssertFalse(delFalse)
        let emptyUpdRaw = await bridge.handlePost(relative: "api/assistant-tasks/update", reqBody: try encodeJSON(["id": comp.id, "status": "done"]))
        let emptyUpd = try XCTUnwrap(emptyUpdRaw)
        XCTAssertEqual(emptyUpd.0, "404 Not Found")
        let emptyDelRaw = await bridge.handlePost(relative: "api/assistant-tasks/delete", reqBody: try encodeJSON(["id": comp.id, "domain": ""]))
        let emptyDel = try XCTUnwrap(emptyDelRaw)
        let emptyDelJson = try decodeJSON(emptyDel.1)
        XCTAssertEqual(emptyDelJson["deleted"] as? Bool, false)
        // Invalid domain rejected 400
        let badDomRaw = await bridge.handlePost(relative: "api/assistant-tasks/create", reqBody: try encodeJSON(["title": "x", "domain": "bogus"]))
        let badDom = try XCTUnwrap(badDomRaw)
        XCTAssertEqual(badDom.0, "400 Bad Request")
        // Companion calendar sync blocked 403 and skipped in finishWrite
        let calBlockedRaw = await bridge.handlePost(relative: "api/assistant-tasks/sync-calendar", reqBody: try encodeJSON(["id": comp.id, "domain": "companion"]))
        let calBlocked = try XCTUnwrap(calBlockedRaw)
        XCTAssertEqual(calBlocked.0, "403 Forbidden")
        let compCreateWithCalRaw = await bridge.handlePost(relative: "api/assistant-tasks/create", reqBody: try encodeJSON(["title": "喝水", "domain": "companion", "syncToCalendar": true]))
        let compCreateWithCal = try XCTUnwrap(compCreateWithCalRaw)
        XCTAssertEqual(compCreateWithCal.0, "200 OK")
        XCTAssertEqual(syncer.callCount(), 0)

        // ChatModuleVault managed header split & target-domain resolution
        let managedURL = URL(string: "https://qiban.app/v1/chat/completions")!
        let realURL = URL(string: "https://api.deepseek.com/v1/chat/completions")!
        let token = "qiban-vault:" + String(repeating: "a", count: 64)
        let split = try ChatModuleVault.splitManagedHeaders(["X-Qiban-Api-Key": token, "Content-Type": "application/json"], url: managedURL, isManagedHost: true)
        XCTAssertNil(split.headers["X-Qiban-Api-Key"])
        XCTAssertEqual(split.rawOverrideKey, token)
        let extSplit = try ChatModuleVault.splitManagedHeaders(["X-Qiban-Api-Key": token, "Content-Type": "application/json"], url: realURL, isManagedHost: false)
        XCTAssertNil(extSplit.headers["X-Qiban-Api-Key"])
        XCTAssertEqual(extSplit.rawOverrideKey, "")
        var resolvedTarget: URL?
        _ = try ChatModuleVault.resolveManagedOverrideKey(token, managedURL: managedURL, targetURL: realURL) { _, u in
            resolvedTarget = u
            return "sk-resolved"
        }
        XCTAssertEqual(resolvedTarget, realURL)
        XCTAssertEqual(try ChatModuleVault.resolveManagedOverrideKey("qiban-app-managed", managedURL: managedURL, targetURL: realURL), "")
    }

    func testCompanionNotificationCopyAndDeepLinkRoutingIsolation() {
        let nowMs: Int64 = 1_767_200_000_000
        let companionTask = AssistantTaskRecord(
            id: "task_comp_1",
            title: "出门记得带伞",
            notes: "",
            kind: .reminder,
            dueAtMs: nowMs + 1_800_000,
            domain: .companion,
            characterId: "char_enya",
            characterName: "恩雅",
            sessionId: "private:char_enya",
            createdAtMs: nowMs,
            updatedAtMs: nowMs
        )
        let compPayload = CompanionReminderSupport.buildNotificationPayload(for: companionTask)
        XCTAssertEqual(compPayload.title, "恩雅")
        XCTAssertTrue(compPayload.body.contains("恩雅"))
        XCTAssertTrue(compPayload.body.contains("出门记得带伞"))
        XCTAssertEqual(compPayload.userInfo["domain"], "companion")
        XCTAssertEqual(compPayload.userInfo["characterId"], "char_enya")

        let compRoute = CompanionReminderSupport.extractNotificationRoute(from: compPayload.userInfo)
        XCTAssertEqual(compRoute, .companion(CompanionNotificationTarget(
            characterId: "char_enya",
            sessionId: "private:char_enya",
            taskId: "task_comp_1"
        )))
        // Legacy office extractor MUST NEVER return a session for companion notifications
        XCTAssertNil(AssistantTaskBridge.extractSessionId(fromNotificationUserInfo: compPayload.userInfo))

        let officeTask = AssistantTaskRecord(
            id: "task_off_1",
            title: "提交月报",
            notes: "含附件",
            kind: .plan,
            dueAtMs: nowMs + 3_600_000,
            domain: .office,
            sessionId: "private:qiban_builtin_office_assistant",
            createdAtMs: nowMs,
            updatedAtMs: nowMs
        )
        let offPayload = CompanionReminderSupport.buildNotificationPayload(for: officeTask)
        XCTAssertEqual(offPayload.title, "栖伴计划")
        XCTAssertEqual(offPayload.body, "提交月报")
        XCTAssertEqual(
            CompanionReminderSupport.extractNotificationRoute(from: offPayload.userInfo),
            .office(sessionId: "private:qiban_builtin_office_assistant", taskId: "task_off_1")
        )
        XCTAssertEqual(
            AssistantTaskBridge.extractSessionId(fromNotificationUserInfo: offPayload.userInfo),
            "private:qiban_builtin_office_assistant"
        )
    }

    func testBackupV2RoundTripAndLegacyTaskDomainBackwardCompat() async throws {
        let dir = try makeTempDir("w5d3-backup")
        defer { try? FileManager.default.removeItem(at: dir) }
        let nowMs: Int64 = 1_767_200_000_000
        let tasksURL = dir.appendingPathComponent("tasks.json")

        // 1. Legacy tasks.json without `domain` decodes cleanly as `.office`
        let legacyJSON = """
        {"version":1,"tasks":[{"id":"legacy_1","title":"旧版办公待办","notes":"","kind":"reminder","dueAtMs":1767300000000,"repeatRule":"none","status":"pending","sessionId":"private:assist_old","osEventId":"","calendarSynced":false,"createdAtMs":1767200000000,"updatedAtMs":1767200000000}]}
        """
        try Data(legacyJSON.utf8).write(to: tasksURL)
        let store = AssistantTaskStore(fileURL: tasksURL, nowMs: { nowMs })
        let legacyLoaded = await store.list()
        XCTAssertEqual(legacyLoaded.tasks.count, 1)
        XCTAssertEqual(legacyLoaded.tasks.first?.domain, .office)

        // 2. Add companion reminder and round-trip through AssistantBackupCodec
        _ = try await store.create(AssistantTaskCreateInput(
            title: "晚安打卡",
            notes: "芬妮来轻轻提醒你，别忘了「晚安打卡」呀。",
            kind: .reminder,
            dueAtMs: nowMs + 3_600_000,
            domain: .companion,
            characterId: "char_fenny",
            characterName: "芬妮",
            sessionId: "private:char_fenny"
        ))
        let chatLibrary = ChatModuleLibrary(directory: dir.appendingPathComponent("ChatModule", isDirectory: true))
        let exported = try await AssistantBackupCodec.encodeForExport(
            chatLibrary: chatLibrary,
            memoryStore: nil,
            taskStore: store
        )
        let bundleData = try XCTUnwrap(exported)
        let decoded = try AssistantBackupCodec.decodeAndValidate(data: bundleData)
        XCTAssertEqual(decoded.tasks.count, 2)
        let officeRestored = decoded.tasks.first { $0.id == "legacy_1" }
        let compRestored = decoded.tasks.first { $0.domain == .companion }
        XCTAssertEqual(officeRestored?.domain, .office)
        XCTAssertEqual(compRestored?.characterId, "char_fenny")
        XCTAssertEqual(compRestored?.characterName, "芬妮")
    }
}

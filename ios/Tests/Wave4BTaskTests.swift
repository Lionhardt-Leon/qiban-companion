import Foundation
import XCTest
@testable import QibanCompanion

final class Wave4BTaskTests: XCTestCase {
    private final class MockClock: @unchecked Sendable {
        private let lock = NSLock()
        private var currentMs: Int64

        init(_ initialMs: Int64) { self.currentMs = initialMs }

        func now() -> Int64 {
            lock.lock()
            defer { lock.unlock() }
            return currentMs
        }

        func advance(ms: Int64) {
            lock.lock()
            currentMs += ms
            lock.unlock()
        }
    }

    private final class MockScheduler: AssistantTaskNotificationScheduling, @unchecked Sendable {
        private let lock = NSLock()
        private var allowSchedule: Bool
        private var note: String?
        private var scheduledIds: [String] = []
        private var cancelledIds: [String] = []

        init(allowSchedule: Bool = true, permissionNote: String? = nil) {
            self.allowSchedule = allowSchedule
            self.note = permissionNote
        }

        private func withLock<T>(_ body: () -> T) -> T {
            lock.lock()
            defer { lock.unlock() }
            return body()
        }

        func scheduledTaskIds() -> [String] { withLock { scheduledIds } }
        func cancelledTaskIds() -> [String] { withLock { cancelledIds } }

        func schedule(task: AssistantTaskRecord) async -> AssistantTaskNotificationResult {
            withLock {
                scheduledIds.append(task.id)
                let ok = allowSchedule && task.status == .pending && task.dueAtMs != nil
                return AssistantTaskNotificationResult(scheduled: ok, permissionNote: ok ? nil : note)
            }
        }

        func cancel(taskId: String) async {
            withLock { cancelledIds.append(taskId) }
        }
    }

    private final class MockCalendarSyncer: AssistantTaskCalendarSyncing, @unchecked Sendable {
        private let lock = NSLock()
        private var outcome: AssistantTaskCalendarSyncResult
        private var calls = 0

        init(outcome: AssistantTaskCalendarSyncResult) { self.outcome = outcome }

        private func withLock<T>(_ body: () -> T) -> T {
            lock.lock()
            defer { lock.unlock() }
            return body()
        }

        func setOutcome(_ next: AssistantTaskCalendarSyncResult) { withLock { outcome = next } }
        func callCount() -> Int { withLock { calls } }

        func sync(task: AssistantTaskRecord, target: String, allowPrompt: Bool) async -> AssistantTaskCalendarSyncResult {
            withLock {
                calls += 1
                return outcome
            }
        }
    }

    private func makeTempTaskFile() throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("qiban-w4b-tasks-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("tasks.json")
    }

    private func encodeBody(_ obj: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }

    private func decodeBody(_ data: Data) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    func testCrudPersistenceRoundTripFilteringOverdueAndSorting() async throws {
        let fileURL = try makeTempTaskFile()
        let baseNow: Int64 = 1_767_000_000_000
        let clock = MockClock(baseNow)
        let store = AssistantTaskStore(fileURL: fileURL, nowMs: { clock.now() })

        let overdueTask = try await store.create(AssistantTaskCreateInput(
            title: "提交报销单",
            notes: "含发票扫描件",
            kind: .reminder,
            dueAtMs: baseNow - 60_000,
            repeatRule: .none,
            sessionId: "private:assist_1"
        ))
        clock.advance(ms: 1_000)
        let futurePlan = try await store.create(AssistantTaskCreateInput(
            title: "每周五复盘",
            kind: .plan,
            dueAtMs: baseNow + 3_600_000,
            repeatRule: .weekly,
            sessionId: "private:assist_1"
        ))
        clock.advance(ms: 1_000)
        let memoTask = try await store.create(AssistantTaskCreateInput(
            title: "买咖啡豆",
            kind: .memo,
            sessionId: "private:assist_2"
        ))
        clock.advance(ms: 1_000)
        let doneSeed = try await store.create(AssistantTaskCreateInput(
            title: "发周报",
            kind: .reminder,
            dueAtMs: baseNow - 120_000
        ))
        clock.advance(ms: 1_000)
        let updatedDone = try await store.update(AssistantTaskUpdatePatch(id: doneSeed.id, status: .done))
        XCTAssertEqual(updatedDone?.status, .done)

        let reloaded = AssistantTaskStore(fileURL: fileURL, nowMs: { clock.now() })
        let allRes = await reloaded.list()
        XCTAssertEqual(allRes.tasks.count, 4)
        XCTAssertEqual(allRes.overdueCount, 1)
        XCTAssertEqual(allRes.tasks.map(\.id), [overdueTask.id, futurePlan.id, memoTask.id, doneSeed.id])

        let session1Res = await reloaded.list(filter: AssistantTaskFilter(sessionId: "private:assist_1"))
        XCTAssertEqual(session1Res.tasks.count, 2)
        XCTAssertEqual(session1Res.overdueCount, 1)

        let memoRes = await reloaded.list(filter: AssistantTaskFilter(kind: "memo"))
        XCTAssertEqual(memoRes.tasks.map(\.id), [memoTask.id])
        XCTAssertEqual(memoRes.overdueCount, 0)

        let doneRes = await reloaded.list(filter: AssistantTaskFilter(status: "done"))
        XCTAssertEqual(doneRes.tasks.map(\.id), [doneSeed.id])
        XCTAssertEqual(doneRes.overdueCount, 1)
    }

    func testRepeatRuleNextOccurrenceAndTriggerComponents() {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(secondsFromGMT: 0)!
        let startDate = cal.date(from: DateComponents(year: 2026, month: 1, day: 31, hour: 17, minute: 15, second: 0))!
        let startMs = Int64(startDate.timeIntervalSince1970 * 1000.0)
        let afterThreeDays = startMs + 3 * 86_400_000 + 60_000

        XCTAssertNil(AssistantTaskSchedule.nextOccurrenceMs(dueAtMs: startMs, repeatRule: .none, nowMs: afterThreeDays, calendar: cal))
        XCTAssertEqual(
            AssistantTaskSchedule.nextOccurrenceMs(dueAtMs: startMs, repeatRule: .daily, nowMs: afterThreeDays, calendar: cal),
            startMs + 4 * 86_400_000
        )
        XCTAssertEqual(
            AssistantTaskSchedule.nextOccurrenceMs(dueAtMs: startMs, repeatRule: .weekly, nowMs: afterThreeDays, calendar: cal),
            startMs + 7 * 86_400_000
        )

        let monthlyNext = AssistantTaskSchedule.nextOccurrenceMs(dueAtMs: startMs, repeatRule: .monthly, nowMs: afterThreeDays, calendar: cal)
        XCTAssertNotNil(monthlyNext)
        let febComps = cal.dateComponents([.month, .day, .hour, .minute], from: Date(timeIntervalSince1970: Double(monthlyNext!) / 1000.0))
        XCTAssertEqual(febComps.month, 2)
        XCTAssertEqual(febComps.day, 28)
        XCTAssertEqual(febComps.hour, 17)

        let weeklyTrigger = AssistantTaskSchedule.triggerDateComponents(dueAtMs: startMs, repeatRule: .weekly, calendar: cal)
        XCTAssertEqual(weeklyTrigger.weekday, 7)
        XCTAssertEqual(weeklyTrigger.hour, 17)
        XCTAssertEqual(weeklyTrigger.minute, 15)

        let monthlyTrigger = AssistantTaskSchedule.triggerDateComponents(dueAtMs: startMs, repeatRule: .monthly, calendar: cal)
        XCTAssertEqual(monthlyTrigger.day, 31)
    }

    func testNotificationScheduleCancelAndEventKitGracefulFallback() async throws {
        let fileURL = try makeTempTaskFile()
        let baseNow: Int64 = 1_767_000_000_000
        let store = AssistantTaskStore(fileURL: fileURL, nowMs: { baseNow })
        let scheduler = MockScheduler(allowSchedule: true)
        let syncer = MockCalendarSyncer(outcome: AssistantTaskCalendarSyncResult(synced: false, osEventId: "", reason: "未授予系统提醒事项权限"))
        let bridge = AssistantTaskBridge(store: store, scheduler: scheduler, calendarSyncer: syncer)

        let createData = try encodeBody([
            "title": "下午五点对账",
            "kind": "reminder",
            "dueAtMs": baseNow + 7_200_000,
            "repeatRule": "weekly",
            "sessionId": "private:assist_9"
        ])
        let createdRaw = await bridge.handlePost(relative: "api/assistant-tasks/create", reqBody: createData)
        let createdPair = try XCTUnwrap(createdRaw)
        XCTAssertEqual(createdPair.0, "200 OK")
        let createdJson = try decodeBody(createdPair.1)
        XCTAssertEqual(createdJson["notificationScheduled"] as? Bool, true)
        XCTAssertEqual(createdJson["calendarSynced"] as? Bool, false)
        XCTAssertEqual(syncer.callCount(), 0)

        let taskObj = try XCTUnwrap(createdJson["task"] as? [String: Any])
        let taskId = try XCTUnwrap(taskObj["id"] as? String)
        XCTAssertEqual(scheduler.scheduledTaskIds(), [taskId])

        let syncReq = try encodeBody(["id": taskId, "target": "reminder"])
        let deniedRaw = await bridge.handlePost(relative: "api/assistant-tasks/sync-calendar", reqBody: syncReq)
        let deniedPair = try XCTUnwrap(deniedRaw)
        let deniedJson = try decodeBody(deniedPair.1)
        XCTAssertEqual(deniedJson["ok"] as? Bool, true)
        XCTAssertEqual(deniedJson["synced"] as? Bool, false)
        XCTAssertNotNil(deniedJson["reason"] as? String)

        syncer.setOutcome(AssistantTaskCalendarSyncResult(synced: true, osEventId: "ek-rem-42", reason: nil))
        let grantedRaw = await bridge.handlePost(relative: "api/assistant-tasks/sync-calendar", reqBody: syncReq)
        let grantedPair = try XCTUnwrap(grantedRaw)
        let grantedJson = try decodeBody(grantedPair.1)
        XCTAssertEqual(grantedJson["synced"] as? Bool, true)
        XCTAssertEqual(grantedJson["osEventId"] as? String, "ek-rem-42")
        let persisted = await store.get(id: taskId)
        XCTAssertEqual(persisted?.calendarSynced, true)

        let doneBody = try encodeBody(["id": taskId, "status": "done"])
        let doneRaw = await bridge.handlePost(relative: "api/assistant-tasks/update", reqBody: doneBody)
        let donePair = try XCTUnwrap(doneRaw)
        let doneJson = try decodeBody(donePair.1)
        XCTAssertEqual(doneJson["notificationScheduled"] as? Bool, false)
        XCTAssertEqual(scheduler.cancelledTaskIds(), [taskId])

        let delBody = try encodeBody(["id": taskId])
        let delRaw = await bridge.handlePost(relative: "api/assistant-tasks/delete", reqBody: delBody)
        let delPair = try XCTUnwrap(delRaw)
        let delJson = try decodeBody(delPair.1)
        XCTAssertEqual(delJson["deleted"] as? Bool, true)
        XCTAssertEqual(scheduler.cancelledTaskIds(), [taskId, taskId])
    }

    func testLoopbackRouterCompositionAndErrorResponses() async throws {
        let fileURL = try makeTempTaskFile()
        let store = AssistantTaskStore(fileURL: fileURL, nowMs: { 1_767_000_000_000 })
        let bridge = AssistantTaskBridge(
            store: store,
            scheduler: MockScheduler(allowSchedule: false, permissionNote: "通知权限未开"),
            calendarSyncer: MockCalendarSyncer(outcome: AssistantTaskCalendarSyncResult(synced: false, osEventId: "", reason: "denied"))
        )
        let composed = AssistantTaskBridge.composePostHandlers(
            existing: { relative, _ in
                relative == "api/other/ping" ? ("200 OK", Data("{\"pong\":true}".utf8)) : nil
            },
            taskBridge: bridge
        )

        let passthrough = await composed("api/other/ping", Data())
        let passPair = try XCTUnwrap(passthrough)
        XCTAssertEqual(passPair.0, "200 OK")

        let badTitle = await composed("api/assistant-tasks/create", try encodeBody(["title": "   "]))
        let badTitlePair = try XCTUnwrap(badTitle)
        XCTAssertEqual(badTitlePair.0, "400 Bad Request")

        let missing = await composed("api/assistant-tasks/update", try encodeBody(["id": "task_missing", "status": "done"]))
        let missingPair = try XCTUnwrap(missing)
        XCTAssertEqual(missingPair.0, "404 Not Found")

        let sid = AssistantTaskBridge.extractSessionId(fromNotificationUserInfo: [
            "kind": "assistantTask",
            "taskId": "task_1",
            "sessionId": "private:assist_42"
        ])
        XCTAssertEqual(sid, "private:assist_42")
    }
}

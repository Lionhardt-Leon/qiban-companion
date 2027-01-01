import EventKit
import Foundation
import UserNotifications

struct AssistantTaskNotificationResult: Equatable, Sendable {
    let scheduled: Bool
    let permissionNote: String?
}

struct AssistantTaskCalendarSyncResult: Equatable, Sendable {
    let synced: Bool
    let osEventId: String
    let reason: String?
}

protocol AssistantTaskNotificationScheduling: Sendable {
    func schedule(task: AssistantTaskRecord) async -> AssistantTaskNotificationResult
    func cancel(taskId: String) async
}

protocol AssistantTaskCalendarSyncing: Sendable {
    func sync(task: AssistantTaskRecord, target: String, allowPrompt: Bool) async -> AssistantTaskCalendarSyncResult
}

final class UserNotificationTaskScheduler: AssistantTaskNotificationScheduling, @unchecked Sendable {
    static let identifierPrefix = "qiban.assistant.task."
    private let clockMs: @Sendable () -> Int64
    private let calendar: Calendar

    init(
        calendar: Calendar = .current,
        nowMs: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000.0) }
    ) {
        self.calendar = calendar
        self.clockMs = nowMs
    }

    static func notificationIdentifier(for taskId: String) -> String {
        "\(identifierPrefix)\(taskId)"
    }

    func schedule(task: AssistantTaskRecord) async -> AssistantTaskNotificationResult {
        await cancel(taskId: task.id)
        guard task.status == .pending, let dueAtMs = task.dueAtMs, dueAtMs > 0 else {
            return AssistantTaskNotificationResult(scheduled: false, permissionNote: nil)
        }
        if task.repeatRule == .none && dueAtMs <= clockMs() {
            return AssistantTaskNotificationResult(scheduled: false, permissionNote: "提醒时间已过，任务已保存在待办清单。")
        }
        let center = UNUserNotificationCenter.current()
        let status = await center.notificationSettings().authorizationStatus
        var granted = status == .authorized || status == .provisional || status == .ephemeral
        if status == .notDetermined {
            granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        }
        guard granted else {
            return AssistantTaskNotificationResult(scheduled: false, permissionNote: "未授予系统通知权限，任务已保存至应用内清单。")
        }
        let content = UNMutableNotificationContent()
        CompanionReminderSupport.populateNotificationContent(content, task: task)
        let comps = AssistantTaskSchedule.triggerDateComponents(dueAtMs: dueAtMs, repeatRule: task.repeatRule, calendar: calendar)
        let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: task.repeatRule != .none)
        let req = UNNotificationRequest(identifier: Self.notificationIdentifier(for: task.id), content: content, trigger: trigger)
        do {
            try await center.add(req)
            return AssistantTaskNotificationResult(scheduled: true, permissionNote: nil)
        } catch {
            return AssistantTaskNotificationResult(scheduled: false, permissionNote: "系统通知注册失败：\(error.localizedDescription)")
        }
    }

    func cancel(taskId: String) async {
        let id = Self.notificationIdentifier(for: taskId)
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [id])
        center.removeDeliveredNotifications(withIdentifiers: [id])
    }
}

final class EventKitTaskSyncer: AssistantTaskCalendarSyncing, @unchecked Sendable {
    func sync(task: AssistantTaskRecord, target: String, allowPrompt: Bool) async -> AssistantTaskCalendarSyncResult {
        let useEvent = target.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() == "event"
        let store = EKEventStore()
        do {
            guard try await ensureAccess(store: store, useEvent: useEvent, allowPrompt: allowPrompt) else {
                let msg = useEvent ? "未授予系统日历写入权限，请在系统设置中开启。" : "未授予系统提醒事项权限，请在系统设置中开启。"
                return AssistantTaskCalendarSyncResult(synced: false, osEventId: "", reason: msg)
            }
            return useEvent ? try saveEvent(store: store, task: task) : try saveReminder(store: store, task: task)
        } catch {
            return AssistantTaskCalendarSyncResult(synced: false, osEventId: "", reason: "系统日历/提醒事项写入失败：\(error.localizedDescription)")
        }
    }

    private func ensureAccess(store: EKEventStore, useEvent: Bool, allowPrompt: Bool) async throws -> Bool {
        let status = EKEventStore.authorizationStatus(for: useEvent ? .event : .reminder)
        if status == .fullAccess || (useEvent && status == .writeOnly) {
            return true
        }
        guard status == .notDetermined && allowPrompt else { return false }
        return useEvent ? try await store.requestWriteOnlyAccessToEvents() : try await store.requestFullAccessToReminders()
    }

    private func saveReminder(store: EKEventStore, task: AssistantTaskRecord) throws -> AssistantTaskCalendarSyncResult {
        guard let cal = store.defaultCalendarForNewReminders() else {
            return AssistantTaskCalendarSyncResult(synced: false, osEventId: "", reason: "未找到默认系统提醒事项列表。")
        }
        let item = EKReminder(eventStore: store)
        item.title = task.title
        item.notes = task.notes.isEmpty ? nil : task.notes
        item.calendar = cal
        if let dueAtMs = task.dueAtMs, dueAtMs > 0 {
            let dueDate = Date(timeIntervalSince1970: Double(dueAtMs) / 1000.0)
            item.dueDateComponents = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: dueDate)
            item.addAlarm(EKAlarm(absoluteDate: dueDate))
        }
        if let rule = recurrenceRule(for: task.repeatRule) {
            item.addRecurrenceRule(rule)
        }
        try store.save(item, commit: true)
        return AssistantTaskCalendarSyncResult(synced: true, osEventId: item.calendarItemIdentifier, reason: nil)
    }

    private func saveEvent(store: EKEventStore, task: AssistantTaskRecord) throws -> AssistantTaskCalendarSyncResult {
        guard let cal = store.defaultCalendarForNewEvents else {
            return AssistantTaskCalendarSyncResult(synced: false, osEventId: "", reason: "未找到默认系统日历。")
        }
        let start = task.dueAtMs.map { Date(timeIntervalSince1970: Double($0) / 1000.0) } ?? Date()
        let event = EKEvent(eventStore: store)
        event.title = task.title
        event.notes = task.notes.isEmpty ? nil : task.notes
        event.calendar = cal
        event.startDate = start
        event.endDate = start.addingTimeInterval(30 * 60)
        event.addAlarm(EKAlarm(relativeOffset: -300))
        if let rule = recurrenceRule(for: task.repeatRule) {
            event.addRecurrenceRule(rule)
        }
        try store.save(event, span: .thisEvent, commit: true)
        return AssistantTaskCalendarSyncResult(synced: true, osEventId: event.eventIdentifier ?? event.calendarItemIdentifier, reason: nil)
    }

    private func recurrenceRule(for rule: AssistantTaskRepeatRule) -> EKRecurrenceRule? {
        switch rule {
        case .none: return nil
        case .daily: return EKRecurrenceRule(recurrenceWith: .daily, interval: 1, end: nil)
        case .weekly: return EKRecurrenceRule(recurrenceWith: .weekly, interval: 1, end: nil)
        case .monthly: return EKRecurrenceRule(recurrenceWith: .monthly, interval: 1, end: nil)
        }
    }
}

/// Off-main loopback HTTP router bridging `POST api/assistant-tasks/*` to `AssistantTaskStore`,
/// local `UNUserNotificationCenter` reminders, and explicit `EventKit` calendar/reminder sync.
final class AssistantTaskBridge: @unchecked Sendable {
    static let shared = AssistantTaskBridge()
    static let routePrefix = "api/assistant-tasks/"
    let store: AssistantTaskStore
    private let scheduler: AssistantTaskNotificationScheduling
    private let calendarSyncer: AssistantTaskCalendarSyncing

    init(
        store: AssistantTaskStore = AssistantTaskStore(),
        scheduler: AssistantTaskNotificationScheduling = UserNotificationTaskScheduler(),
        calendarSyncer: AssistantTaskCalendarSyncing = EventKitTaskSyncer()
    ) {
        self.store = store
        self.scheduler = scheduler
        self.calendarSyncer = calendarSyncer
    }

    func makeAsyncPostHandler() -> @Sendable (String, Data) async -> (String, Data)? {
        { [self] relative, reqBody in
            await self.handlePost(relative: relative, reqBody: reqBody)
        }
    }

    static func composePostHandlers(
        existing: @escaping @Sendable (String, Data) async -> (String, Data)?,
        taskBridge: AssistantTaskBridge
    ) -> @Sendable (String, Data) async -> (String, Data)? {
        let taskHandler = taskBridge.makeAsyncPostHandler()
        return { relative, reqBody in
            if relative.hasPrefix(routePrefix) {
                return await taskHandler(relative, reqBody)
            }
            return await existing(relative, reqBody)
        }
    }

    static func extractSessionId(fromNotificationUserInfo userInfo: [AnyHashable: Any]) -> String? {
        guard case let .office(sessionId, _) = CompanionReminderSupport.extractNotificationRoute(from: userInfo) else {
            return nil
        }
        return sessionId
    }

    func handlePost(relative: String, reqBody: Data) async -> (String, Data)? {
        guard relative.hasPrefix(Self.routePrefix) else { return nil }
        guard let body = AssistantTaskCodec.decodeObject(reqBody) else {
            return errorJSON("400 Bad Request", "invalid json body")
        }
        do {
            switch relative {
            case "api/assistant-tasks/list": return await handleList(body)
            case "api/assistant-tasks/create": return try await handleCreate(body)
            case "api/assistant-tasks/update": return try await handleUpdate(body)
            case "api/assistant-tasks/delete": return try await handleDelete(body)
            case "api/assistant-tasks/sync-calendar": return try await handleSyncCalendar(body)
            default: return errorJSON("404 Not Found", "unknown assistant task route")
            }
        } catch let err as AssistantTaskStoreError {
            return errorJSON("400 Bad Request", err.localizedDescription)
        } catch {
            return errorJSON("500 Internal Server Error", error.localizedDescription)
        }
    }

    private func requireId(_ body: [String: Any]) throws -> String {
        let id = (body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !id.isEmpty else { throw AssistantTaskStoreError.missingId }
        return id
    }

    private func handleList(_ body: [String: Any]) async -> (String, Data) {
        let filter = AssistantTaskFilter(
            status: body["status"] as? String,
            kind: body["kind"] as? String,
            sessionId: body["sessionId"] as? String,
            domain: body["domain"] as? String,
            characterId: body["characterId"] as? String
        )
        let now = store.currentNowMs()
        let result = await store.list(filter: filter)
        return ("200 OK", AssistantTaskCodec.encodeJSON([
            "ok": true,
            "tasks": result.tasks.map { $0.toJSONDictionary(nowMs: now) },
            "overdueCount": result.overdueCount
        ]))
    }

    private func handleCreate(_ body: [String: Any]) async throws -> (String, Data) {
        let dueAtMs = AssistantTaskCodec.extractPositiveInt64(body["dueAtMs"])
        let kind: AssistantTaskKind? = (body["kind"] as? String).map { AssistantTaskKind.normalize($0, hasDueAt: dueAtMs != nil) }
        let task = try await store.create(AssistantTaskCreateInput(
            title: body["title"] as? String ?? "",
            notes: body["notes"] as? String ?? "",
            kind: kind,
            dueAtMs: dueAtMs,
            repeatRule: AssistantTaskRepeatRule.normalize(body["repeatRule"] as? String),
            domain: AssistantTaskDomain.normalize(body["domain"] as? String),
            characterId: body["characterId"] as? String,
            characterName: body["characterName"] as? String,
            sessionId: body["sessionId"] as? String
        ))
        let notif = await scheduler.schedule(task: task)
        return await finishWrite(task: task, notif: notif, syncToCalendar: (body["syncToCalendar"] as? Bool) ?? false)
    }

    private func handleUpdate(_ body: [String: Any]) async throws -> (String, Data) {
        let id = try requireId(body)
        let clearDueAt = (body["clearDueAt"] as? Bool) ?? (body["dueAtMs"] is NSNull)
        let dueAtMs = clearDueAt ? nil : AssistantTaskCodec.extractPositiveInt64(body["dueAtMs"])
        let kind: AssistantTaskKind? = (body["kind"] as? String).map { AssistantTaskKind.normalize($0, hasDueAt: dueAtMs != nil) }
        let repeatRule: AssistantTaskRepeatRule? = (body["repeatRule"] as? String).map { AssistantTaskRepeatRule.normalize($0) }
        let status: AssistantTaskStatus? = (body["status"] as? String).map { AssistantTaskStatus.normalize($0) }
        let expectedDomain: AssistantTaskDomain? = (body["domain"] as? String).flatMap { raw in
            raw.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : AssistantTaskDomain.normalize(raw)
        }
        guard let task = try await store.update(AssistantTaskUpdatePatch(
            id: id, title: body["title"] as? String, notes: body["notes"] as? String,
            kind: kind, dueAtMs: dueAtMs, clearDueAt: clearDueAt, repeatRule: repeatRule, status: status,
            expectedDomain: expectedDomain
        )) else {
            return errorJSON("404 Not Found", "task not found")
        }
        let notif: AssistantTaskNotificationResult
        if task.status == .done || task.dueAtMs == nil {
            await scheduler.cancel(taskId: task.id)
            notif = AssistantTaskNotificationResult(scheduled: false, permissionNote: nil)
        } else {
            notif = await scheduler.schedule(task: task)
        }
        return await finishWrite(task: task, notif: notif, syncToCalendar: (body["syncToCalendar"] as? Bool) ?? false)
    }

    private func finishWrite(
        task initialTask: AssistantTaskRecord,
        notif: AssistantTaskNotificationResult,
        syncToCalendar: Bool
    ) async -> (String, Data) {
        var task = initialTask
        var notesOut: [String] = []
        if let note = notif.permissionNote, !note.isEmpty { notesOut.append(note) }
        var synced = task.calendarSynced
        if syncToCalendar {
            let target = task.kind == .plan ? "event" : "reminder"
            let calRes = await calendarSyncer.sync(task: task, target: target, allowPrompt: true)
            synced = calRes.synced || synced
            if calRes.synced, let updated = try? await store.markCalendarSynced(id: task.id, osEventId: calRes.osEventId) {
                task = updated
            } else if let reason = calRes.reason, !reason.isEmpty {
                notesOut.append(reason)
            }
        }
        var payload: [String: Any] = [
            "ok": true,
            "task": task.toJSONDictionary(nowMs: store.currentNowMs()),
            "notificationScheduled": notif.scheduled,
            "calendarSynced": synced
        ]
        if !notesOut.isEmpty { payload["permissionNote"] = notesOut.joined(separator: " ") }
        return ("200 OK", AssistantTaskCodec.encodeJSON(payload))
    }

    private func handleDelete(_ body: [String: Any]) async throws -> (String, Data) {
        let id = try requireId(body)
        let expectedDomain: AssistantTaskDomain? = (body["domain"] as? String).flatMap { raw in
            raw.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : AssistantTaskDomain.normalize(raw)
        }
        let deleted = try await store.delete(id: id, expectedDomain: expectedDomain)
        if deleted {
            await scheduler.cancel(taskId: id)
        }
        return ("200 OK", AssistantTaskCodec.encodeJSON(["ok": true, "deleted": deleted, "id": id]))
    }

    private func handleSyncCalendar(_ body: [String: Any]) async throws -> (String, Data) {
        let id = try requireId(body)
        let rawDom = (body["domain"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard var task = await store.get(id: id) else { return errorJSON("404 Not Found", "task not found") }
        if !rawDom.isEmpty && task.domain != AssistantTaskDomain.normalize(rawDom) {
            return errorJSON("403 Forbidden", "task domain mismatch")
        }
        let fallback = task.kind == .plan ? "event" : "reminder"
        let rawTarget = (body["target"] as? String ?? fallback).trimmingCharacters(in: .whitespacesAndNewlines)
        let calRes = await calendarSyncer.sync(task: task, target: rawTarget.isEmpty ? fallback : rawTarget, allowPrompt: true)
        if calRes.synced, let updated = try? await store.markCalendarSynced(id: task.id, osEventId: calRes.osEventId) { task = updated }
        var payload: [String: Any] = ["ok": true, "synced": calRes.synced, "osEventId": calRes.osEventId, "task": task.toJSONDictionary(nowMs: store.currentNowMs())]
        if let reason = calRes.reason, !reason.isEmpty { payload["reason"] = reason }
        return ("200 OK", AssistantTaskCodec.encodeJSON(payload))
    }

    private func errorJSON(_ status: String, _ message: String) -> (String, Data) {
        (status, AssistantTaskCodec.encodeJSON(["ok": false, "error": message]))
    }
}

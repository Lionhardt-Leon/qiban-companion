import Foundation
import UserNotifications
import WebKit

enum AssistantTaskDomain: String, Codable, CaseIterable, Equatable, Sendable {
    case office
    case companion

    static func normalize(_ raw: String?) -> AssistantTaskDomain {
        let cleaned = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return cleaned == Self.companion.rawValue ? .companion : .office
    }

    static func normalizeFilter(_ raw: String?) -> String {
        let cleaned = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if cleaned == "all" {
            return "all"
        }
        return cleaned == Self.companion.rawValue ? Self.companion.rawValue : Self.office.rawValue
    }

    static func parseStrict(_ raw: String?) -> AssistantTaskDomain? {
        let cleaned = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if cleaned.isEmpty || cleaned == Self.office.rawValue {
            return .office
        }
        return cleaned == Self.companion.rawValue ? .companion : nil
    }
}

struct CompanionNotificationTarget: Equatable, Sendable {
    let characterId: String
    let sessionId: String
    let taskId: String
}

enum TaskNotificationRoute: Equatable, Sendable {
    case office(sessionId: String, taskId: String)
    case companion(CompanionNotificationTarget)
}

struct TaskNotificationPayload: Equatable, Sendable {
    let title: String
    let subtitle: String?
    let body: String
    let userInfo: [String: String]
}

/// Companion-tone notification copy, domain isolation helpers, and cold/warm notification
/// deep-link routing extracted outside `AssistantTaskBridge` & `ChatModuleController`.
enum CompanionReminderSupport {
    static let maxCharacterIdLength = 120
    static let maxCharacterNameLength = 80
    static let openCompanionChatScript = "window.QibanNative?.openCompanionChat?.(payload);"
    static let companionCalendarSyncBlockedMessage = "伴侣轻提醒仅保存在应用内，不支持同步至系统办公日历。"

    static func requireDomain(_ raw: String?) throws -> AssistantTaskDomain {
        guard let domain = AssistantTaskDomain.parseStrict(raw) else {
            throw AssistantTaskStoreError.invalidDomain
        }
        return domain
    }

    static func cleanOptionalField(_ raw: String?, maxLen: Int) -> String? {
        guard let raw else { return nil }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if trimmed.count <= maxLen {
            return trimmed
        }
        return String(trimmed.prefix(maxLen))
    }

    static func formatCompanionToneBody(characterName: String?, title: String, notes: String) -> String {
        let cleanNotes = notes.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanNotes.isEmpty {
            return String(cleanNotes.prefix(160))
        }
        let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let who = cleanOptionalField(characterName, maxLen: maxCharacterNameLength) ?? "你的伴侣"
        guard !cleanTitle.isEmpty else {
            return "\(who)轻轻拍了拍你，记得回来看看聊天呀。"
        }
        let directPrefixes = ["记得", "别忘了", "该", "快去"]
        if directPrefixes.contains(where: { cleanTitle.hasPrefix($0) }) {
            return "\(who)来轻轻提醒你：\(cleanTitle)，忙完记得回来找我聊聊天。"
        }
        return "\(who)来轻轻提醒你，别忘了「\(cleanTitle)」呀，我会在这里等你。"
    }

    static func buildNotificationPayload(for task: AssistantTaskRecord) -> TaskNotificationPayload {
        if task.domain == .companion {
            let title = cleanOptionalField(task.characterName, maxLen: maxCharacterNameLength) ?? "你的伴侣"
            let body = formatCompanionToneBody(
                characterName: task.characterName,
                title: task.title,
                notes: task.notes
            )
            return TaskNotificationPayload(
                title: title,
                subtitle: nil,
                body: body,
                userInfo: [
                    "kind": "companionReminder",
                    "domain": AssistantTaskDomain.companion.rawValue,
                    "taskId": task.id,
                    "characterId": task.characterId ?? "",
                    "characterName": task.characterName ?? "",
                    "sessionId": task.sessionId ?? ""
                ]
            )
        }
        return TaskNotificationPayload(
            title: task.kind == .plan ? "栖伴计划" : "栖伴提醒",
            subtitle: task.notes.isEmpty ? nil : String(task.notes.prefix(80)),
            body: task.title,
            userInfo: [
                "kind": "assistantTask",
                "domain": AssistantTaskDomain.office.rawValue,
                "taskId": task.id,
                "sessionId": task.sessionId ?? ""
            ]
        )
    }

    static func populateNotificationContent(_ content: UNMutableNotificationContent, task: AssistantTaskRecord) {
        let payload = buildNotificationPayload(for: task)
        content.title = payload.title
        content.body = payload.body
        if let subtitle = payload.subtitle, !subtitle.isEmpty {
            content.subtitle = subtitle
        }
        content.sound = .default
        content.userInfo = payload.userInfo
    }

    static func extractNotificationRoute(from userInfo: [AnyHashable: Any]) -> TaskNotificationRoute? {
        let kind = (userInfo["kind"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let domainRaw = (userInfo["domain"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let taskId = (userInfo["taskId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let sessionId = (userInfo["sessionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

        if domainRaw == AssistantTaskDomain.companion.rawValue || kind == "companionReminder" {
            let charId = (userInfo["characterId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !charId.isEmpty || !sessionId.isEmpty else { return nil }
            return .companion(CompanionNotificationTarget(
                characterId: charId,
                sessionId: sessionId,
                taskId: taskId
            ))
        }
        if kind == "assistantTask" && (domainRaw.isEmpty || domainRaw == AssistantTaskDomain.office.rawValue) {
            guard !sessionId.isEmpty else { return nil }
            return .office(sessionId: sessionId, taskId: taskId)
        }
        return nil
    }

    static func jsArguments(for target: CompanionNotificationTarget) -> [String: Any] {
        [
            "payload": [
                "characterId": target.characterId,
                "sessionId": target.sessionId,
                "taskId": target.taskId
            ]
        ]
    }

    static func companionTarget(fromNotification note: Notification) -> CompanionNotificationTarget? {
        guard let info = note.userInfo else { return nil }
        guard case let .companion(target) = extractNotificationRoute(from: [
            "kind": "companionReminder",
            "domain": "companion",
            "characterId": info["characterId"] as? String ?? "",
            "sessionId": info["sessionId"] as? String ?? "",
            "taskId": info["taskId"] as? String ?? ""
        ]) else {
            return nil
        }
        return target
    }

    @MainActor
    static func invokeOpenCompanionChat(_ target: CompanionNotificationTarget, in webView: WKWebView) {
        Task { @MainActor in
            _ = try? await webView.callAsyncJavaScript(
                openCompanionChatScript,
                arguments: Self.jsArguments(for: target),
                in: nil,
                contentWorld: .page
            )
        }
    }
}

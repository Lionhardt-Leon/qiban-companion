import Foundation

enum AssistantTaskKind: String, Codable, CaseIterable, Equatable, Sendable {
    case reminder
    case plan
    case memo

    static func normalize(_ raw: String?, hasDueAt: Bool) -> AssistantTaskKind {
        let cleaned = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if let parsed = AssistantTaskKind(rawValue: cleaned) {
            return parsed
        }
        return hasDueAt ? .reminder : .memo
    }
}

enum AssistantTaskRepeatRule: String, Codable, CaseIterable, Equatable, Sendable {
    case none
    case daily
    case weekly
    case monthly

    static func normalize(_ raw: String?) -> AssistantTaskRepeatRule {
        let cleaned = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return AssistantTaskRepeatRule(rawValue: cleaned) ?? .none
    }
}

enum AssistantTaskStatus: String, Codable, CaseIterable, Equatable, Sendable {
    case pending
    case done

    static func normalize(_ raw: String?) -> AssistantTaskStatus {
        let cleaned = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return AssistantTaskStatus(rawValue: cleaned) ?? .pending
    }
}

struct AssistantTaskRecord: Codable, Equatable, Identifiable, Sendable {
    let id: String
    var title: String
    var notes: String
    var kind: AssistantTaskKind
    var dueAtMs: Int64?
    var repeatRule: AssistantTaskRepeatRule
    var status: AssistantTaskStatus
    var domain: AssistantTaskDomain
    var characterId: String?
    var characterName: String?
    var sessionId: String?
    var osEventId: String
    var calendarSynced: Bool
    let createdAtMs: Int64
    var updatedAtMs: Int64

    enum CodingKeys: String, CodingKey {
        case id, title, notes, kind, dueAtMs, repeatRule, status
        case domain, characterId, characterName, sessionId
        case osEventId, calendarSynced, createdAtMs, updatedAtMs
    }

    init(
        id: String,
        title: String,
        notes: String = "",
        kind: AssistantTaskKind = .reminder,
        dueAtMs: Int64? = nil,
        repeatRule: AssistantTaskRepeatRule = .none,
        status: AssistantTaskStatus = .pending,
        domain: AssistantTaskDomain = .office,
        characterId: String? = nil,
        characterName: String? = nil,
        sessionId: String? = nil,
        osEventId: String = "",
        calendarSynced: Bool = false,
        createdAtMs: Int64,
        updatedAtMs: Int64
    ) {
        self.id = id
        self.title = title
        self.notes = notes
        self.kind = kind
        self.dueAtMs = dueAtMs
        self.repeatRule = repeatRule
        self.status = status
        self.domain = domain
        self.characterId = CompanionReminderSupport.cleanOptionalField(characterId, maxLen: CompanionReminderSupport.maxCharacterIdLength)
        self.characterName = CompanionReminderSupport.cleanOptionalField(characterName, maxLen: CompanionReminderSupport.maxCharacterNameLength)
        let trimmedSession = sessionId?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        self.sessionId = trimmedSession.isEmpty ? nil : trimmedSession
        self.osEventId = osEventId
        self.calendarSynced = calendarSynced
        self.createdAtMs = createdAtMs
        self.updatedAtMs = updatedAtMs
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        notes = try c.decodeIfPresent(String.self, forKey: .notes) ?? ""
        kind = try c.decodeIfPresent(AssistantTaskKind.self, forKey: .kind) ?? .reminder
        dueAtMs = try c.decodeIfPresent(Int64.self, forKey: .dueAtMs)
        repeatRule = try c.decodeIfPresent(AssistantTaskRepeatRule.self, forKey: .repeatRule) ?? .none
        status = try c.decodeIfPresent(AssistantTaskStatus.self, forKey: .status) ?? .pending
        domain = try c.decodeIfPresent(AssistantTaskDomain.self, forKey: .domain) ?? .office
        characterId = CompanionReminderSupport.cleanOptionalField(try c.decodeIfPresent(String.self, forKey: .characterId), maxLen: CompanionReminderSupport.maxCharacterIdLength)
        characterName = CompanionReminderSupport.cleanOptionalField(try c.decodeIfPresent(String.self, forKey: .characterName), maxLen: CompanionReminderSupport.maxCharacterNameLength)
        sessionId = try c.decodeIfPresent(String.self, forKey: .sessionId)
        osEventId = try c.decodeIfPresent(String.self, forKey: .osEventId) ?? ""
        calendarSynced = try c.decodeIfPresent(Bool.self, forKey: .calendarSynced) ?? !osEventId.isEmpty
        createdAtMs = try c.decode(Int64.self, forKey: .createdAtMs)
        updatedAtMs = try c.decodeIfPresent(Int64.self, forKey: .updatedAtMs) ?? createdAtMs
    }

    func isOverdue(nowMs: Int64) -> Bool {
        guard status == .pending, let due = dueAtMs else { return false }
        return due < nowMs
    }

    func toJSONDictionary(nowMs: Int64? = nil) -> [String: Any] {
        let dueValue: Any
        if let dueAtMs {
            dueValue = dueAtMs
        } else {
            dueValue = NSNull()
        }
        var dict: [String: Any] = [
            "id": id,
            "title": title,
            "notes": notes,
            "kind": kind.rawValue,
            "dueAtMs": dueValue,
            "repeatRule": repeatRule.rawValue,
            "status": status.rawValue,
            "domain": domain.rawValue,
            "characterId": characterId ?? "",
            "characterName": characterName ?? "",
            "sessionId": sessionId ?? "",
            "osEventId": osEventId,
            "calendarSynced": calendarSynced,
            "createdAtMs": createdAtMs,
            "updatedAtMs": updatedAtMs
        ]
        if let nowMs {
            dict["overdue"] = isOverdue(nowMs: nowMs)
        }
        return dict
    }

    static func fromJSONDictionary(_ dict: [String: Any]) -> AssistantTaskRecord? {
        let id = (dict["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let title = (dict["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !id.isEmpty, !title.isEmpty else { return nil }
        let notes = (dict["notes"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let dueAtMs = AssistantTaskCodec.extractPositiveInt64(dict["dueAtMs"])
        let kind = AssistantTaskKind.normalize(dict["kind"] as? String, hasDueAt: dueAtMs != nil)
        let repeatRule = AssistantTaskRepeatRule.normalize(dict["repeatRule"] as? String)
        let status = AssistantTaskStatus.normalize(dict["status"] as? String)
        let domain = AssistantTaskDomain.normalize(dict["domain"] as? String)
        let characterId = CompanionReminderSupport.cleanOptionalField(dict["characterId"] as? String, maxLen: CompanionReminderSupport.maxCharacterIdLength)
        let characterName = CompanionReminderSupport.cleanOptionalField(dict["characterName"] as? String, maxLen: CompanionReminderSupport.maxCharacterNameLength)
        let rawSession = (dict["sessionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let osEventId = (dict["osEventId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let calendarSynced = (dict["calendarSynced"] as? Bool) ?? !osEventId.isEmpty
        let fallback = Int64(Date().timeIntervalSince1970 * 1000.0)
        let createdAtMs = AssistantTaskCodec.extractPositiveInt64(dict["createdAtMs"]) ?? fallback
        let updatedAtMs = AssistantTaskCodec.extractPositiveInt64(dict["updatedAtMs"]) ?? createdAtMs
        return AssistantTaskRecord(
            id: id,
            title: title,
            notes: notes,
            kind: kind,
            dueAtMs: dueAtMs,
            repeatRule: repeatRule,
            status: status,
            domain: domain,
            characterId: characterId,
            characterName: characterName,
            sessionId: rawSession.isEmpty ? nil : rawSession,
            osEventId: osEventId,
            calendarSynced: calendarSynced,
            createdAtMs: createdAtMs,
            updatedAtMs: updatedAtMs
        )
    }
}

struct AssistantTaskCreateInput: Sendable {
    let title: String
    var notes: String = ""
    var kind: AssistantTaskKind? = nil
    var dueAtMs: Int64? = nil
    var repeatRule: AssistantTaskRepeatRule = .none
    var domain: AssistantTaskDomain = .office
    var characterId: String? = nil
    var characterName: String? = nil
    var sessionId: String? = nil
}

struct AssistantTaskUpdatePatch: Sendable {
    let id: String
    var title: String? = nil
    var notes: String? = nil
    var kind: AssistantTaskKind? = nil
    var dueAtMs: Int64? = nil
    var clearDueAt: Bool = false
    var repeatRule: AssistantTaskRepeatRule? = nil
    var status: AssistantTaskStatus? = nil
    var expectedDomain: AssistantTaskDomain? = nil
}

struct AssistantTaskFilter: Sendable {
    var status: String? = nil
    var kind: String? = nil
    var sessionId: String? = nil
    var domain: String? = nil
    var characterId: String? = nil
}

struct AssistantTaskListResult: Equatable, Sendable {
    let tasks: [AssistantTaskRecord]
    let overdueCount: Int
}

enum AssistantTaskCodec {
    static func extractPositiveInt64(_ raw: Any?) -> Int64? {
        guard let raw, !(raw is NSNull), !(raw is Bool) else { return nil }
        if let n = raw as? NSNumber {
            if CFGetTypeID(n) == CFBooleanGetTypeID() { return nil }
            let val = n.int64Value
            return val > 0 ? val : nil
        }
        if let s = raw as? String,
           let val = Int64(s.trimmingCharacters(in: .whitespacesAndNewlines)),
           val > 0 {
            return val
        }
        return nil
    }

    static func encodeJSON(_ object: [String: Any]) -> Data {
        (try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys])) ?? Data("{}".utf8)
    }

    static func decodeObject(_ data: Data) -> [String: Any]? {
        let source = data.isEmpty ? Data("{}".utf8) : data
        return (try? JSONSerialization.jsonObject(with: source)) as? [String: Any]
    }
}

enum AssistantTaskSchedule {
    private static let dayMs: Int64 = 86_400_000

    static func nextOccurrenceMs(
        dueAtMs: Int64,
        repeatRule: AssistantTaskRepeatRule,
        nowMs: Int64,
        calendar: Calendar = .current
    ) -> Int64? {
        guard dueAtMs > 0 else { return nil }
        if repeatRule == .none {
            return dueAtMs > nowMs ? dueAtMs : nil
        }
        if dueAtMs > nowMs {
            return dueAtMs
        }
        let baseDate = Date(timeIntervalSince1970: Double(dueAtMs) / 1000.0)
        var candidate = baseDate
        let deltaMs = nowMs - dueAtMs
        switch repeatRule {
        case .none:
            return nil
        case .daily:
            let jumpDays = Int(max(1, deltaMs / dayMs))
            candidate = calendar.date(byAdding: .day, value: jumpDays, to: baseDate) ?? baseDate
            candidate = advanceUntilAfter(candidate, component: .day, step: 1, nowMs: nowMs, calendar: calendar)
        case .weekly:
            let jumpWeeks = Int(max(1, deltaMs / (dayMs * 7)))
            candidate = calendar.date(byAdding: .day, value: jumpWeeks * 7, to: baseDate) ?? baseDate
            candidate = advanceUntilAfter(candidate, component: .day, step: 7, nowMs: nowMs, calendar: calendar)
        case .monthly:
            let nowDate = Date(timeIntervalSince1970: Double(nowMs) / 1000.0)
            let jumpMonths = max(1, calendar.dateComponents([.month], from: baseDate, to: nowDate).month ?? 1)
            candidate = calendar.date(byAdding: .month, value: jumpMonths, to: baseDate) ?? baseDate
            candidate = advanceUntilAfter(candidate, component: .month, step: 1, nowMs: nowMs, calendar: calendar)
        }
        let nextMs = Int64(candidate.timeIntervalSince1970 * 1000.0)
        return nextMs > nowMs ? nextMs : nil
    }

    private static func advanceUntilAfter(
        _ start: Date,
        component: Calendar.Component,
        step: Int,
        nowMs: Int64,
        calendar: Calendar
    ) -> Date {
        var cur = start
        var guardCount = 0
        while Int64(cur.timeIntervalSince1970 * 1000.0) <= nowMs && guardCount < 24 {
            guard let next = calendar.date(byAdding: component, value: step, to: cur) else { break }
            cur = next
            guardCount += 1
        }
        return cur
    }

    static func triggerDateComponents(
        dueAtMs: Int64,
        repeatRule: AssistantTaskRepeatRule,
        calendar: Calendar = .current
    ) -> DateComponents {
        let date = Date(timeIntervalSince1970: Double(dueAtMs) / 1000.0)
        switch repeatRule {
        case .none:
            return calendar.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
        case .daily:
            return calendar.dateComponents([.hour, .minute], from: date)
        case .weekly:
            return calendar.dateComponents([.weekday, .hour, .minute], from: date)
        case .monthly:
            return calendar.dateComponents([.day, .hour, .minute], from: date)
        }
    }

    static func sortRecords(_ records: [AssistantTaskRecord]) -> [AssistantTaskRecord] {
        records.sorted { lhs, rhs in
            if lhs.status != rhs.status {
                return lhs.status == .pending
            }
            if lhs.status == .pending {
                switch (lhs.dueAtMs, rhs.dueAtMs) {
                case let (lDue?, rDue?):
                    if lDue != rDue { return lDue < rDue }
                case (_?, nil):
                    return true
                case (nil, _?):
                    return false
                case (nil, nil):
                    break
                }
            }
            if lhs.updatedAtMs != rhs.updatedAtMs {
                return lhs.updatedAtMs > rhs.updatedAtMs
            }
            return lhs.id < rhs.id
        }
    }
}

import EventKit
import Foundation
import SQLite3
import SwiftUI
import UIKit
import UserNotifications

struct PendingAssistantApproval: Identifiable, Equatable {
    enum Kind: String { case remind, event }
    let id = UUID()
    let kind: Kind
    let title: String
    let dueDate: Date
    let durationMinutes: Int
}

struct ProactiveMessageRecord: Equatable, Sendable {
    let id, personaID, characterName, content: String
    let fireAt: Int64
}

private final class BgTaskIDBox: @unchecked Sendable {
    private let lock = NSLock()
    private var value: UIBackgroundTaskIdentifier = .invalid

    func set(_ next: UIBackgroundTaskIdentifier) {
        lock.lock()
        value = next
        lock.unlock()
    }

    func take() -> UIBackgroundTaskIdentifier {
        lock.lock()
        let cur = value
        value = .invalid
        lock.unlock()
        return cur
    }
}

@MainActor final class CompanionAssistantKit: ObservableObject {
    static let shared = CompanionAssistantKit()
    private static let enabledKey = "qiban.assistant.proactive.enabled"
    private static let redactedKey = "qiban.assistant.proactive.redacted"
    private static let lastProactiveKey = "qiban.assistant.proactive.lastAt"
    private static let cooldownSeconds: TimeInterval = 12 * 3600

    @Published var pendingApproval: PendingAssistantApproval?
    @Published var notice: String?
    @Published var proactiveEnabled: Bool {
        didSet {
            UserDefaults.standard.set(proactiveEnabled, forKey: Self.enabledKey)
            if proactiveEnabled { Task { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) } }
        }
    }
    @Published var privacyRedacted: Bool { didSet { UserDefaults.standard.set(privacyRedacted, forKey: Self.redactedKey) } }

    private var queue: [PendingAssistantApproval] = []
    private var lastChatAt: Date?
    private var lastPersonaID = "default", lastCharacterName = "伙伴"
    private var noticeTask: Task<Void, Never>?, pregenTask: Task<Void, Never>?
    private let bgTaskBox = BgTaskIDBox()
    var inChatModule = false

    private init() {
        let d = UserDefaults.standard
        proactiveEnabled = d.bool(forKey: Self.enabledKey)
        privacyRedacted = d.object(forKey: Self.redactedKey) == nil ? true : d.bool(forKey: Self.redactedKey)
    }

    nonisolated static func parseDate(_ raw: String, timeZone: TimeZone = .current) -> Date? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty, s.count <= 40 else { return nil }
        for fmt in ["yyyy-MM-dd HH:mm", "yyyy/MM/dd HH:mm", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd HH:mm:ss"] {
            let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX")
            f.timeZone = timeZone; f.isLenient = false; f.dateFormat = fmt
            if let date = f.date(from: s) { return date }
        }
        return nil
    }

    /// Computes fire date in [4h, 12h] ahead, deferring 00:00–07:59 DND hours to 08:10 local time.
    nonisolated static func nextAllowedFireDate(from base: Date, delayHours: Double = 6.0, calendar: Calendar = .current) -> Date {
        let candidate = base.addingTimeInterval(max(4.0, min(12.0, delayHours)) * 3600.0)
        var comps = calendar.dateComponents([.year, .month, .day, .hour, .minute, .second], from: candidate)
        if let hour = comps.hour, hour >= 0, hour < 8 {
            comps.hour = 8; comps.minute = 10; comps.second = 0
            if let deferred = calendar.date(from: comps) { return deferred }
        }
        return candidate
    }

    func noteChatActivity(personaID: String, characterName: String) {
        lastChatAt = Date()
        if !personaID.isEmpty { lastPersonaID = UnifiedMemoryIndex.normalizePersonaID(personaID) }
        if !characterName.isEmpty { lastCharacterName = characterName }
    }

    func dispatch(_ actions: [AssistantAction], personaID: String, index: UnifiedMemoryIndex = .shared) {
        dispatchActions(actions, personaID: personaID, index: index, logOffMain: false)
    }

    func dispatchOffMain(_ actions: [AssistantAction], personaID: String, index: UnifiedMemoryIndex = .shared) {
        dispatchActions(actions, personaID: personaID, index: index, logOffMain: true)
    }

    private func dispatchActions(
        _ actions: [AssistantAction],
        personaID: String,
        index: UnifiedMemoryIndex,
        logOffMain: Bool
    ) {
        let pid = personaID.isEmpty ? lastPersonaID : UnifiedMemoryIndex.normalizePersonaID(personaID)
        for act in actions {
            switch act {
            case .log(let category, let detail):
                if logOffMain {
                    index.enqueueLogLife(personaID: pid, category: category, detail: detail)
                } else {
                    index.logLife(personaID: pid, category: category, detail: detail)
                }
            case .remind(let title, let dateStr):
                guard let due = Self.parseDate(dateStr) else {
                    showNotice("提醒时间格式无法识别（\(dateStr)），已安全跳过。")
                    continue
                }
                enqueue(PendingAssistantApproval(kind: .remind, title: title, dueDate: due, durationMinutes: 0))
            case .event(let title, let dateStr, let mins):
                guard let due = Self.parseDate(dateStr) else {
                    showNotice("日程时间格式无法识别（\(dateStr)），已安全跳过。")
                    continue
                }
                enqueue(PendingAssistantApproval(kind: .event, title: title, dueDate: due, durationMinutes: mins))
            }
        }
    }

    private func enqueue(_ item: PendingAssistantApproval) {
        if pendingApproval == nil { pendingApproval = item } else if queue.count < 8 { queue.append(item) }
    }

    func dismissPending() { pendingApproval = queue.isEmpty ? nil : queue.removeFirst() }

    func approvePending() {
        guard let item = pendingApproval else { return }
        dismissPending()
        Task { @MainActor in
            let ek = EKEventStore()
            do {
                if item.kind == .remind {
                    guard try await ek.requestFullAccessToReminders() else { showNotice("未授予提醒事项权限，请在系统设置开启。"); return }
                    guard let cal = ek.defaultCalendarForNewReminders() else { showNotice("未找到默认提醒列表，未能写入。"); return }
                    let r = EKReminder(eventStore: ek); r.title = item.title; r.calendar = cal
                    r.dueDateComponents = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: item.dueDate)
                    r.addAlarm(EKAlarm(absoluteDate: item.dueDate)); try ek.save(r, commit: true)
                    showNotice("已写入系统提醒：「\(item.title)」")
                } else {
                    guard try await ek.requestWriteOnlyAccessToEvents() else { showNotice("未授予日历写入权限，请在系统设置开启。"); return }
                    guard let cal = ek.defaultCalendarForNewEvents else { showNotice("未找到默认日历，未能写入。"); return }
                    let ev = EKEvent(eventStore: ek); ev.title = item.title; ev.calendar = cal; ev.startDate = item.dueDate
                    ev.endDate = item.dueDate.addingTimeInterval(TimeInterval(max(5, item.durationMinutes) * 60))
                    ev.addAlarm(EKAlarm(relativeOffset: -300)); try ek.save(ev, span: .thisEvent, commit: true)
                    showNotice("已写入系统日历：「\(item.title)」")
                }
            } catch { showNotice("系统写入失败：\(error.localizedDescription)") }
        }
    }

    private func showNotice(_ text: String) {
        notice = text; noticeTask?.cancel()
        noticeTask = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 3_200_000_000)
            if self?.notice == text { self?.notice = nil }
        }
    }

    nonisolated static func saveProactive(id: String = UUID().uuidString, personaID: String, characterName: String, content: String, fireAt: Int64, index: UnifiedMemoryIndex = .shared) {
        let clean = String(content.trimmingCharacters(in: .whitespacesAndNewlines).prefix(300))
        guard !clean.isEmpty else { return }
        let pid = UnifiedMemoryIndex.normalizePersonaID(personaID.isEmpty ? "default" : personaID), now = Int64(Date().timeIntervalSince1970)
        _ = index.withLockedDB { db in
            var stmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, "INSERT OR REPLACE INTO pending_proactive(id,persona_id,character_name,content,fire_at,consumed,created_at) VALUES(?,?,?,?,?,0,?);", -1, &stmt, nil) == SQLITE_OK else { return }
            defer { sqlite3_finalize(stmt) }
            UnifiedMemoryIndex.bindText(stmt, 1, String(id.prefix(120))); UnifiedMemoryIndex.bindText(stmt, 2, pid)
            UnifiedMemoryIndex.bindText(stmt, 3, String(characterName.prefix(80))); UnifiedMemoryIndex.bindText(stmt, 4, clean)
            sqlite3_bind_int64(stmt, 5, fireAt); sqlite3_bind_int64(stmt, 6, now); _ = sqlite3_step(stmt)
        }
    }

    nonisolated static func popDueProactive(personaID: String? = nil, index: UnifiedMemoryIndex = .shared, now: Int64 = Int64(Date().timeIntervalSince1970)) -> [ProactiveMessageRecord] {
        let filter = personaID.map { UnifiedMemoryIndex.normalizePersonaID($0) } ?? ""
        return index.withLockedDB { db in
            var stmt: OpaquePointer?, out: [ProactiveMessageRecord] = []
            let sql = filter.isEmpty
                ? "SELECT id,persona_id,character_name,content,fire_at FROM pending_proactive WHERE consumed=0 AND fire_at<=?1 ORDER BY fire_at ASC LIMIT 5;"
                : "SELECT id,persona_id,character_name,content,fire_at FROM pending_proactive WHERE consumed=0 AND fire_at<=?1 AND persona_id=?2 ORDER BY fire_at ASC LIMIT 5;"
            guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return [] }
            defer { sqlite3_finalize(stmt) }
            sqlite3_bind_int64(stmt, 1, now); if !filter.isEmpty { UnifiedMemoryIndex.bindText(stmt, 2, filter) }
            while sqlite3_step(stmt) == SQLITE_ROW {
                out.append(ProactiveMessageRecord(id: UnifiedMemoryIndex.colText(stmt, 0), personaID: UnifiedMemoryIndex.colText(stmt, 1), characterName: UnifiedMemoryIndex.colText(stmt, 2), content: UnifiedMemoryIndex.colText(stmt, 3), fireAt: sqlite3_column_int64(stmt, 4)))
            }
            for item in out {
                var upd: OpaquePointer?
                if sqlite3_prepare_v2(db, "UPDATE pending_proactive SET consumed=1 WHERE id=?;", -1, &upd, nil) == SQLITE_OK { UnifiedMemoryIndex.bindText(upd, 1, item.id); _ = sqlite3_step(upd) }
                sqlite3_finalize(upd)
            }
            return out
        } ?? []
    }

    nonisolated static func saveProactiveAsync(
        id: String = UUID().uuidString,
        personaID: String,
        characterName: String,
        content: String,
        fireAt: Int64,
        index: UnifiedMemoryIndex = .shared
    ) async {
        await index.performOffMain(operation: "saveProactive") { idx in
            Self.saveProactive(
                id: id,
                personaID: personaID,
                characterName: characterName,
                content: content,
                fireAt: fireAt,
                index: idx
            )
        }
    }

    nonisolated static func popDueProactiveAsync(
        personaID: String? = nil,
        index: UnifiedMemoryIndex = .shared,
        now: Int64 = Int64(Date().timeIntervalSince1970)
    ) async -> [ProactiveMessageRecord] {
        await index.performOffMain(operation: "popDueProactive") { idx in
            Self.popDueProactive(personaID: personaID, index: idx, now: now)
        }
    }

    private func endBgTask() {
        let id = bgTaskBox.take()
        if id != .invalid {
            UIApplication.shared.endBackgroundTask(id)
        }
    }

    func handleEnterBackground(store: LocalStore) {
        guard proactiveEnabled, pregenTask == nil, let recentAt = lastChatAt, Date().timeIntervalSince(recentAt) < 1800,
              Date().timeIntervalSince1970 - UserDefaults.standard.double(forKey: Self.lastProactiveKey) >= Self.cooldownSeconds else { return }
        let settings = store.archive.settings
        guard let url = try? APIClient.endpoint(settings.endpoint), !settings.model.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let key = try? store.mainKey(), !key.isEmpty else { return }
        let card = store.currentCard, pid = card?.id.uuidString ?? lastPersonaID
        let name = card?.name.isEmpty == false ? card!.name : lastCharacterName
        let recent = store.archive.messages.suffix(6).map { "\($0.role == "user" ? "用户" : name)：\($0.displayContent.prefix(90))" }.joined(separator: "\n")
        guard !recent.isEmpty else { return }
        let today = DailyInteractionTracker.shared.todayRecord(cardID: card?.id, characterName: name).summaryLine, redacted = privacyRedacted
        let box = self.bgTaskBox
        let newBgID = UIApplication.shared.beginBackgroundTask(withName: "qiban.proactive.pregen") { [weak self] in
            let id = box.take()
            if id != .invalid {
                UIApplication.shared.endBackgroundTask(id)
            }
            Task { @MainActor [weak self] in
                self?.pregenTask?.cancel()
            }
        }
        box.set(newBgID)
        guard newBgID != .invalid else { return }
        pregenTask = Task { [weak self] in
            defer { Task { @MainActor in self?.pregenTask = nil; self?.endBgTask() } }
            do {
                let sys = "你是\(name)（\(String((card?.personality ?? "").prefix(120)))）。请根据刚才对话与今日互动，写一句几小时后自然发给对方的短惦记消息（15~40字，口语自然，不要带任何[emo:]/[act:]标签或JSON）。"
                var req = URLRequest(url: url); req.httpMethod = "POST"; req.timeoutInterval = 14
                req.setValue("application/json", forHTTPHeaderField: "Content-Type"); req.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
                req.httpBody = try JSONEncoder().encode(ChatRequest(model: settings.model, messages: [.init(role: "system", content: sys), .init(role: "user", content: "【今日互动】\(today)\n【最近对话】\n\(recent)")], temperature: 0.7, max_tokens: 60))
                let cfg = URLSessionConfiguration.ephemeral; cfg.timeoutIntervalForResource = 15; cfg.httpCookieStorage = nil; cfg.urlCache = nil
                let session = URLSession(configuration: cfg, delegate: NoRedirects(), delegateQueue: nil); defer { session.invalidateAndCancel() }
                let (data, resp) = try await session.data(for: req)
                guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                      let raw = (try? JSONDecoder().decode(ChatResponse.self, from: data))?.choices.first?.message.content else { return }
                let clean = SpokenDialogue.extractTags(raw).cleanText; guard !clean.isEmpty else { return }
                let fireDate = Self.nextAllowedFireDate(from: Date(), delayHours: Double.random(in: 4.5...10.5)), msgID = UUID().uuidString
                await Self.saveProactiveAsync(id: msgID, personaID: pid, characterName: name, content: clean, fireAt: Int64(fireDate.timeIntervalSince1970))
                UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: Self.lastProactiveKey)
                let center = UNUserNotificationCenter.current()
                let status = await center.notificationSettings().authorizationStatus
                guard status == .authorized || status == .provisional else { return }
                let note = UNMutableNotificationContent(); note.sound = .default
                note.title = redacted ? "栖伴" : name; note.body = redacted ? "收到一条新消息" : String(clean.prefix(50))
                let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(60, fireDate.timeIntervalSinceNow), repeats: false)
                try? await center.add(UNNotificationRequest(identifier: "qiban.proactive.\(msgID)", content: note, trigger: trigger))
            } catch {}
        }
    }

    func deliverDueToHome(store: LocalStore) {
        guard !inChatModule else { return }
        Task { @MainActor [weak self, weak store] in
            let due = await Self.popDueProactiveAsync()
            guard let self, let store, !self.inChatModule else { return }
            for msg in due {
                store.appendProactiveMessage(personaID: msg.personaID, content: msg.content)
            }
        }
    }
}

struct AssistantApprovalOverlay: View {
    @ObservedObject private var kit = CompanionAssistantKit.shared
    private static let fmt: DateFormatter = { let f = DateFormatter(); f.locale = Locale(identifier: "zh_CN"); f.dateFormat = "M月d日 HH:mm"; return f }()

    var body: some View {
        VStack(spacing: 8) {
            if let item = kit.pendingApproval {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 8) {
                        Image(systemName: item.kind == .remind ? "bell.badge.fill" : "calendar.badge.plus").foregroundStyle(.indigo)
                        Text(item.kind == .remind ? "待批准 · 写入系统提醒" : "待批准 · 写入系统日历").font(.caption.bold())
                        Spacer()
                    }
                    Text(item.title).font(.subheadline.weight(.semibold)).lineLimit(2)
                    Text(Self.fmt.string(from: item.dueDate) + (item.kind == .event ? "（约 \(item.durationMinutes) 分钟）" : "")).font(.caption).foregroundStyle(.secondary)
                    HStack(spacing: 10) {
                        Button("批准写入") { kit.approvePending() }.buttonStyle(.borderedProminent).tint(.indigo).controlSize(.small)
                        Button("取消", role: .cancel) { kit.dismissPending() }.buttonStyle(.bordered).controlSize(.small)
                    }
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Color.indigo.opacity(0.35), lineWidth: 1))
                .shadow(color: .black.opacity(0.18), radius: 8, y: 4)
            }
            if let text = kit.notice {
                Text(text).font(.caption.weight(.medium)).foregroundStyle(.white)
                    .padding(.horizontal, 12).padding(.vertical, 7).background(Color.black.opacity(0.78), in: Capsule())
            }
            Spacer()
        }
        .padding(.horizontal, 14).padding(.top, 54)
        .animation(.easeInOut(duration: 0.2), value: kit.pendingApproval?.id)
        .allowsHitTesting(kit.pendingApproval != nil)
    }
}

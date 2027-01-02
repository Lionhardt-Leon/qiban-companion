import Foundation

enum AssistantTaskStoreError: Error, LocalizedError, Equatable, Sendable {
    case emptyTitle
    case missingId
    case invalidDomain

    var errorDescription: String? {
        switch self {
        case .emptyTitle:
            return "任务标题不能为空。"
        case .missingId:
            return "缺少任务 ID。"
        case .invalidDomain:
            return "任务域参数无效，仅支持 office 或 companion。"
        }
    }
}

/// Thread-safe off-main JSON persistence for Assistant Tasks, Reminders, and Memos.
/// Persists atomically under `Application Support/<AppIdentity.storageNamespace>/AssistantCore/tasks.json`
/// with `.atomic` + `.completeFileProtection` on a dedicated serial I/O queue.
final class AssistantTaskStore: @unchecked Sendable {
    private struct FileEnvelope: Codable {
        let version: Int
        let tasks: [AssistantTaskRecord]
    }

    static let maxTitleLength = 200
    static let maxNotesLength = 2000
    static let maxSessionIdLength = 160

    let fileURL: URL
    private let ioQueue = DispatchQueue(label: "qiban.assistant.tasks.io", qos: .userInitiated)
    private let clockMs: @Sendable () -> Int64
    private var loaded = false
    private var cache: [AssistantTaskRecord] = []

    static func defaultFileURL() -> URL {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        return appSupport
            .appendingPathComponent(AppIdentity.storageNamespace, isDirectory: true)
            .appendingPathComponent("AssistantCore", isDirectory: true)
            .appendingPathComponent("tasks.json")
    }

    init(
        fileURL: URL = AssistantTaskStore.defaultFileURL(),
        nowMs: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000.0) }
    ) {
        self.fileURL = fileURL
        self.clockMs = nowMs
    }

    func currentNowMs() -> Int64 {
        clockMs()
    }

    func list(filter: AssistantTaskFilter = AssistantTaskFilter()) async -> AssistantTaskListResult {
        await runOnIO {
            self.loadIfNeededLocked()
            return self.filterAndSortLocked(filter: filter, nowMs: self.clockMs())
        }
    }

    func get(id: String) async -> AssistantTaskRecord? {
        let targetId = id.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !targetId.isEmpty else { return nil }
        return await runOnIO {
            self.loadIfNeededLocked()
            return self.cache.first { $0.id == targetId }
        }
    }

    func create(_ input: AssistantTaskCreateInput) async throws -> AssistantTaskRecord {
        try await runThrowingOnIO {
            self.loadIfNeededLocked()
            let cleanTitle = Self.cleanText(input.title, maxLen: Self.maxTitleLength)
            guard !cleanTitle.isEmpty else {
                throw AssistantTaskStoreError.emptyTitle
            }
            let cleanNotes = Self.cleanText(input.notes, maxLen: Self.maxNotesLength)
            let dueAtMs = Self.normalizeDue(input.dueAtMs)
            let resolvedKind = input.kind ?? AssistantTaskKind.normalize(nil, hasDueAt: dueAtMs != nil)
            let cleanSession = Self.cleanOptionalSession(input.sessionId)
            let now = self.clockMs()
            let suffix = String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(8)).lowercased()
            let record = AssistantTaskRecord(
                id: "task_\(now)_\(suffix)",
                title: cleanTitle,
                notes: cleanNotes,
                kind: resolvedKind,
                dueAtMs: dueAtMs,
                repeatRule: input.repeatRule,
                status: .pending,
                domain: input.domain,
                characterId: input.characterId,
                characterName: input.characterName,
                sessionId: cleanSession,
                osEventId: "",
                calendarSynced: false,
                createdAtMs: now,
                updatedAtMs: now
            )
            self.cache.append(record)
            try self.persistLocked()
            return record
        }
    }

    func update(_ patch: AssistantTaskUpdatePatch) async throws -> AssistantTaskRecord? {
        try await runThrowingOnIO {
            self.loadIfNeededLocked()
            let targetId = patch.id.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !targetId.isEmpty else {
                throw AssistantTaskStoreError.missingId
            }
            guard let idx = self.cache.firstIndex(where: { $0.id == targetId }) else {
                return nil
            }
            var item = self.cache[idx]
            let expectedDomain = patch.expectedDomain ?? .office
            if item.domain != expectedDomain {
                return nil
            }
            if let nextTitle = patch.title {
                let cleanTitle = Self.cleanText(nextTitle, maxLen: Self.maxTitleLength)
                guard !cleanTitle.isEmpty else {
                    throw AssistantTaskStoreError.emptyTitle
                }
                item.title = cleanTitle
            }
            if let nextNotes = patch.notes {
                item.notes = Self.cleanText(nextNotes, maxLen: Self.maxNotesLength)
            }
            if let nextKind = patch.kind {
                item.kind = nextKind
            }
            if patch.clearDueAt {
                item.dueAtMs = nil
            } else if let nextDue = patch.dueAtMs {
                item.dueAtMs = Self.normalizeDue(nextDue)
            }
            if let nextRepeat = patch.repeatRule {
                item.repeatRule = nextRepeat
            }
            if let nextStatus = patch.status {
                item.status = nextStatus
            }
            item.updatedAtMs = self.clockMs()
            self.cache[idx] = item
            try self.persistLocked()
            return item
        }
    }

    func delete(id: String, expectedDomain: AssistantTaskDomain? = .office) async throws -> Bool {
        try await runThrowingOnIO {
            self.loadIfNeededLocked()
            let targetId = id.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !targetId.isEmpty else {
                throw AssistantTaskStoreError.missingId
            }
            let resolvedDomain = expectedDomain ?? .office
            let before = self.cache.count
            self.cache.removeAll { item in
                item.id == targetId && item.domain == resolvedDomain
            }
            guard self.cache.count != before else { return false }
            try self.persistLocked()
            return true
        }
    }

    func markCalendarSynced(id: String, osEventId: String) async throws -> AssistantTaskRecord? {
        try await runThrowingOnIO {
            self.loadIfNeededLocked()
            let targetId = id.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !targetId.isEmpty else {
                throw AssistantTaskStoreError.missingId
            }
            guard let idx = self.cache.firstIndex(where: { $0.id == targetId }) else {
                return nil
            }
            var item = self.cache[idx]
            let cleanEventId = Self.cleanText(osEventId, maxLen: 240)
            item.osEventId = cleanEventId
            item.calendarSynced = true
            item.updatedAtMs = self.clockMs()
            self.cache[idx] = item
            try self.persistLocked()
            return item
        }
    }

    func replaceAll(_ records: [AssistantTaskRecord]) async throws {
        try await runThrowingOnIO {
            self.loaded = true
            self.cache = records.map { rec in
                var clean = rec
                clean.osEventId = ""
                clean.calendarSynced = false
                return clean
            }
            try self.persistLocked()
        }
    }

    func snapshotAll() async -> [AssistantTaskRecord] {
        await runOnIO {
            self.loadIfNeededLocked()
            return self.cache
        }
    }

    func restoreSnapshot(_ records: [AssistantTaskRecord]) async throws {
        try await runThrowingOnIO {
            self.loaded = true
            self.cache = records
            try self.persistLocked()
        }
    }

    private func runOnIO<T: Sendable>(_ work: @escaping @Sendable () -> T) async -> T {
        await withCheckedContinuation { continuation in
            ioQueue.async {
                continuation.resume(returning: work())
            }
        }
    }

    private func runThrowingOnIO<T: Sendable>(_ work: @escaping @Sendable () throws -> T) async throws -> T {
        try await withCheckedThrowingContinuation { continuation in
            ioQueue.async {
                do {
                    continuation.resume(returning: try work())
                } catch {
                    continuation.resume(throwing: error)
                }
            }
        }
    }

    private func loadIfNeededLocked() {
        guard !loaded else { return }
        loaded = true
        guard FileManager.default.fileExists(atPath: fileURL.path),
              let data = try? Data(contentsOf: fileURL),
              !data.isEmpty else {
            cache = []
            return
        }
        let decoder = JSONDecoder()
        if let envelope = try? decoder.decode(FileEnvelope.self, from: data) {
            cache = envelope.tasks
            return
        }
        if let list = try? decoder.decode([AssistantTaskRecord].self, from: data) {
            cache = list
            return
        }
        if let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
           let rawTasks = obj["tasks"] as? [[String: Any]] {
            cache = rawTasks.compactMap { AssistantTaskRecord.fromJSONDictionary($0) }
            return
        }
        quarantineCorruptFileLocked()
        cache = []
    }

    private func quarantineCorruptFileLocked() {
        let target = fileURL.deletingLastPathComponent()
            .appendingPathComponent("\(fileURL.lastPathComponent).corrupt-\(clockMs())")
        try? FileManager.default.removeItem(at: target)
        try? FileManager.default.moveItem(at: fileURL, to: target)
    }

    private func persistLocked() throws {
        let dir = fileURL.deletingLastPathComponent()
        if !FileManager.default.fileExists(atPath: dir.path) {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        let envelope = FileEnvelope(version: 1, tasks: AssistantTaskSchedule.sortRecords(cache))
        let data = try encoder.encode(envelope)
        try data.write(to: fileURL, options: [.atomic, .completeFileProtection])
    }

    private func filterAndSortLocked(filter: AssistantTaskFilter, nowMs: Int64) -> AssistantTaskListResult {
        let statusRaw = (filter.status ?? "all").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let kindRaw = (filter.kind ?? "all").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let sessionRaw = (filter.sessionId ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let domainRaw = AssistantTaskDomain.normalizeFilter(filter.domain)
        let charRaw = (filter.characterId ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

        let scoped = cache.filter { item in
            if domainRaw != "all" && item.domain.rawValue != domainRaw {
                return false
            }
            if !kindRaw.isEmpty && kindRaw != "all" && item.kind.rawValue != kindRaw {
                return false
            }
            if !sessionRaw.isEmpty && (item.sessionId ?? "") != sessionRaw {
                return false
            }
            if !charRaw.isEmpty && (item.characterId ?? "") != charRaw {
                return false
            }
            return true
        }
        let overdueCount = scoped.reduce(0) { acc, item in
            acc + (item.isOverdue(nowMs: nowMs) ? 1 : 0)
        }
        let filtered: [AssistantTaskRecord]
        if statusRaw == "pending" {
            filtered = scoped.filter { $0.status == .pending }
        } else if statusRaw == "done" {
            filtered = scoped.filter { $0.status == .done }
        } else {
            filtered = scoped
        }
        return AssistantTaskListResult(
            tasks: AssistantTaskSchedule.sortRecords(filtered),
            overdueCount: overdueCount
        )
    }

    private static func cleanText(_ raw: String, maxLen: Int) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.count <= maxLen { return trimmed }
        return String(trimmed.prefix(maxLen))
    }

    private static func cleanOptionalSession(_ raw: String?) -> String? {
        guard let raw else { return nil }
        let clean = cleanText(raw, maxLen: maxSessionIdLength)
        return clean.isEmpty ? nil : clean
    }

    private static func normalizeDue(_ dueAtMs: Int64?) -> Int64? {
        guard let dueAtMs, dueAtMs > 0 else { return nil }
        return dueAtMs
    }
}

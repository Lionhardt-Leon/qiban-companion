import Foundation

struct AssistantBackupOfficePrefs: Equatable, Sendable {
    let assistantSystemPrompt: String?
    let assistantParamsJSON: Data?
    let overseasSearch: Bool?

    var isEmpty: Bool {
        assistantSystemPrompt == nil && assistantParamsJSON == nil && overseasSearch == nil
    }
}

struct AssistantBackupBundle: Equatable, Sendable {
    let schemaVersion: Int
    let whiteboxMemory: String
    let memoryItems: [AssistantCoreMemoryItem]
    let tasks: [AssistantTaskRecord]
    let officePrefs: AssistantBackupOfficePrefs

    var isEmpty: Bool {
        whiteboxMemory.isEmpty && memoryItems.isEmpty && tasks.isEmpty && officePrefs.isEmpty
    }
}

/// Cross-platform `.qbackup` v2 codec for lightweight assistant state (`assistant/bundle.json`).
/// Exports logical Layer 1 whitebox memory, portable tasks (stripping OS calendar/alarm handles),
/// and strict non-secret `officePrefs` while keeping 9-key Vault, KnowledgeFolders, kb-index, and caches out.
enum AssistantBackupCodec {
    static let entryName = "assistant/bundle.json"
    static let schemaVersion = 1
    static let maxBundleBytes = 4 * 1024 * 1024

    static let allowedAssistantParamKeys: Set<String> = [
        "temperature", "frequencyPenalty", "presencePenalty", "reasoningEffort",
        "maxTokens", "thinkingMaxTokens", "stream", "historyLimit",
        "autoSummaryEnabled", "autoSummaryLazyEnabled", "backgroundLightModelEnabled",
        "backgroundLightModel", "tailSaverEnabled", "softTokenThreshold",
        "hardTokenThreshold", "lazyIdleMinutes", "autoSummaryMsgThreshold",
        "autoSummaryTokenThreshold", "autoSummaryKeepRecent", "skipCompanionTuning"
    ]

    private static let forbiddenKeyNames: Set<String> = [
        "apikey", "api_key", "api-key", "x-api-key", "password", "webdavpassword",
        "authorization", "serperapikey", "serper_api_key", "qweatherapikey",
        "token", "secret", "baseurl", "base_url", "extrakeystext", "extrattsendpointstext",
        "chatproviders", "oseventid", "eventidentifier", "alarmrequestcode", "calendarsynced"
    ]

    private static let secretPattern =
        #"(?:qiban-vault:|Bearer\s+\S+|\bsk-[A-Za-z0-9._-]{6,}\b|\brk-[A-Za-z0-9._-]{8,}\b|\bAIza[0-9A-Za-z_-]{20,}\b)"#

    static func containsForbiddenSecret(_ text: String) -> Bool {
        guard !text.isEmpty else { return false }
        return text.range(of: secretPattern, options: [.regularExpression, .caseInsensitive]) != nil
    }

    static func hasForbiddenJsonKey(_ node: Any) -> Bool {
        if let list = node as? [Any] {
            return list.contains { hasForbiddenJsonKey($0) }
        }
        guard let dict = node as? [String: Any] else { return false }
        for (k, v) in dict {
            if forbiddenKeyNames.contains(k.lowercased()) || hasForbiddenJsonKey(v) {
                return true
            }
        }
        return false
    }

    static func encodeForExport(
        chatLibrary: ChatModuleLibrary,
        memoryStore: AssistantMemoryStore?,
        taskStore: AssistantTaskStore?
    ) async throws -> Data? {
        let rawItems = memoryStore?.listProfile() ?? []
        let cleanItems = rawItems.filter { !containsForbiddenSecret($0.content) }
        let whitebox = cleanItems.map { "- [\($0.category)] \($0.content)" }.joined(separator: "\n")

        let rawTasks = (await taskStore?.list(filter: AssistantTaskFilter(domain: "all")))?.tasks ?? []
        let cleanTasks: [[String: Any]] = rawTasks.compactMap { task in
            guard !containsForbiddenSecret(task.title),
                  !containsForbiddenSecret(task.notes),
                  !containsForbiddenSecret(task.characterName ?? "") else {
                return nil
            }
            var row: [String: Any] = [
                "id": task.id,
                "title": task.title,
                "notes": task.notes,
                "kind": task.kind.rawValue,
                "repeatRule": task.repeatRule.rawValue,
                "status": task.status.rawValue,
                "domain": task.domain.rawValue,
                "sessionId": task.sessionId ?? "",
                "createdAtMs": task.createdAtMs,
                "updatedAtMs": task.updatedAtMs
            ]
            if let charId = task.characterId, !charId.isEmpty {
                row["characterId"] = charId
            }
            if let charName = task.characterName, !charName.isEmpty {
                row["characterName"] = charName
            }
            if let due = task.dueAtMs, due > 0 {
                row["dueAtMs"] = due
            }
            return row
        }

        let officePrefsObj = extractWhitelistedOfficePrefs(chatLibrary: chatLibrary)
        if cleanItems.isEmpty && whitebox.isEmpty && cleanTasks.isEmpty && officePrefsObj.isEmpty {
            return nil
        }

        let payload: [String: Any] = [
            "schemaVersion": schemaVersion,
            "whiteboxMemory": whitebox,
            "memoryItems": cleanItems.map { $0.toDictionary() },
            "tasks": cleanTasks,
            "officePrefs": officePrefsObj
        ]
        let data = try JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys])
        guard data.count <= maxBundleBytes else {
            throw QibanBackupError.invalidArchive("助理备份条目超过 4 MiB 安全上限。")
        }
        try assertPayloadSafe(data: data, parsedObject: payload)
        return data
    }

    static func decodeAndValidate(data: Data) throws -> AssistantBackupBundle {
        guard data.count <= maxBundleBytes else {
            throw QibanBackupError.invalidArchive("助理备份条目超过 4 MiB 安全上限。")
        }
        guard let root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            throw QibanBackupError.invalidArchive("assistant/bundle.json 不是有效的 JSON 对象。")
        }
        guard (root["schemaVersion"] as? NSNumber)?.intValue == schemaVersion else {
            throw QibanBackupError.invalidArchive("不支持的 assistant/bundle.json 版本。")
        }
        let now = Int64(Date().timeIntervalSince1970 * 1000.0)
        let rawWhitebox = (root["whiteboxMemory"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let whitebox = containsForbiddenSecret(rawWhitebox) ? "" : rawWhitebox

        var items: [AssistantCoreMemoryItem] = []
        if let rawList = root["memoryItems"] as? [[String: Any]] {
            for (idx, row) in rawList.prefix(200).enumerated() {
                let content = (row["content"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                guard !content.isEmpty, !containsForbiddenSecret(content) else { continue }
                let idRaw = (row["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                let id = idRaw.isEmpty ? "am_imp_\(idx)" : String(idRaw.prefix(80))
                let created = (row["createdAtMs"] as? NSNumber)?.int64Value ?? now
                let updated = (row["updatedAtMs"] as? NSNumber)?.int64Value ?? created
                items.append(AssistantCoreMemoryItem(
                    id: id,
                    scope: AssistantMemoryStore.scope,
                    category: AssistantMemoryStore.normalizeCategory(row["category"] as? String),
                    content: content,
                    createdAtMs: created,
                    updatedAtMs: updated
                ))
            }
        }
        if items.isEmpty && !whitebox.isEmpty {
            for (idx, line) in whitebox.components(separatedBy: .newlines).enumerated() {
                let cleaned = line.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !cleaned.isEmpty, !containsForbiddenSecret(cleaned) else { continue }
                items.append(AssistantCoreMemoryItem(
                    id: "am_wb_\(idx)", scope: AssistantMemoryStore.scope, category: "other",
                    content: cleaned, createdAtMs: now + Int64(idx), updatedAtMs: now + Int64(idx)
                ))
            }
        }

        var tasks: [AssistantTaskRecord] = []
        if let rawTasks = root["tasks"] as? [[String: Any]] {
            for row in rawTasks.prefix(500) {
                var stripped = row
                stripped.removeValue(forKey: "osEventId")
                stripped.removeValue(forKey: "calendarSynced")
                stripped.removeValue(forKey: "eventIdentifier")
                stripped.removeValue(forKey: "alarmRequestCode")
                guard var rec = AssistantTaskRecord.fromJSONDictionary(stripped),
                      !containsForbiddenSecret(rec.title),
                      !containsForbiddenSecret(rec.notes),
                      !containsForbiddenSecret(rec.characterName ?? "") else { continue }
                rec.osEventId = ""
                rec.calendarSynced = false
                tasks.append(rec)
            }
        }

        let prefsObj = root["officePrefs"] as? [String: Any] ?? [:]
        let officePrefs = try decodeWhitelistedOfficePrefs(prefsObj)
        return AssistantBackupBundle(
            schemaVersion: schemaVersion,
            whiteboxMemory: whitebox,
            memoryItems: items,
            tasks: tasks,
            officePrefs: officePrefs
        )
    }

    private static func extractWhitelistedOfficePrefs(chatLibrary: ChatModuleLibrary) -> [String: Any] {
        var out: [String: Any] = [:]
        if let raw = try? chatLibrary.readRawValue(forKey: "fritia_settings"),
           let obj = (try? JSONSerialization.jsonObject(with: Data(raw.utf8))) as? [String: Any] {
            if let prompt = obj["assistantSystemPrompt"] as? String, !containsForbiddenSecret(prompt) {
                out["assistantSystemPrompt"] = prompt
            }
            if let params = obj["assistantParams"] as? [String: Any] {
                let clean = sanitizeAssistantParams(params)
                if !clean.isEmpty { out["assistantParams"] = clean }
            }
        }
        if let raw = try? chatLibrary.readRawValue(forKey: "fritia_tool_config"),
           let obj = (try? JSONSerialization.jsonObject(with: Data(raw.utf8))) as? [String: Any] {
            let searchObj = obj["search"] as? [String: Any]
            if let overseas = extractStrictBool(obj["overseasSearch"])
                ?? extractStrictBool(searchObj?["overseasSearch"]) {
                out["overseasSearch"] = overseas
            }
        }
        return out
    }

    private static func decodeWhitelistedOfficePrefs(_ raw: [String: Any]) throws -> AssistantBackupOfficePrefs {
        var prompt: String? = nil
        if let p = raw["assistantSystemPrompt"] as? String, !containsForbiddenSecret(p) {
            prompt = p
        }
        var paramsData: Data? = nil
        if let params = raw["assistantParams"] as? [String: Any] {
            let clean = sanitizeAssistantParams(params)
            if !clean.isEmpty {
                paramsData = try JSONSerialization.data(withJSONObject: clean, options: [.sortedKeys])
            }
        }
        let overseas = extractStrictBool(raw["overseasSearch"])
        return AssistantBackupOfficePrefs(
            assistantSystemPrompt: prompt,
            assistantParamsJSON: paramsData,
            overseasSearch: overseas
        )
    }

    private static func sanitizeAssistantParams(_ raw: [String: Any]) -> [String: Any] {
        var out: [String: Any] = [:]
        for (key, value) in raw where allowedAssistantParamKeys.contains(key) {
            if let str = value as? String {
                if !containsForbiddenSecret(str) {
                    out[key] = String(str.prefix(120))
                }
            } else if value is Bool || value is NSNumber {
                out[key] = value
            }
        }
        return out
    }

    private static func extractStrictBool(_ raw: Any?) -> Bool? {
        guard let num = raw as? NSNumber, CFGetTypeID(num) == CFBooleanGetTypeID() else { return nil }
        return num.boolValue
    }

    private static func assertPayloadSafe(data: Data, parsedObject: [String: Any]) throws {
        let jsonStr = String(decoding: data, as: UTF8.self)
        let leaked = containsForbiddenSecret(jsonStr)
            || hasForbiddenJsonKey(parsedObject)
            || ChatModuleVault.hasPlaintextSecret(jsonStr, key: "fritia_settings")
            || ChatModuleVault.hasPlaintextSecret(jsonStr, key: "fritia_tool_config")
        if leaked {
            throw QibanBackupError.invalidArchive("助理备份安全终检拦截到敏感凭据，已拒写。")
        }
    }
}

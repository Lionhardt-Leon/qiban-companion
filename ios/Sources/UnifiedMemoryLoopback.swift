import Foundation

/// Async loopback API router for `/api/memory/*` and `/api/assistant/*`.
/// Executes all SQLite work on `UnifiedMemoryIndex`'s off-main serial executor
/// so neither `ChatModuleServer.queue` nor `@MainActor` ever blocks on SQLite I/O.
enum UnifiedMemoryLoopback {
    private struct UpsertEntry: Sendable {
        let id: String
        let personaID: String
        let scope: String
        let source: String
        let content: String
        let importance: Double
        let createdAt: Int64
    }

    private struct SearchOutput: Sendable {
        let hits: [MemoryRecord]
        let logs: [LifeLogRecord]
    }

    static func makeAsyncHandler(
        memoryIndex: UnifiedMemoryIndex = .shared
    ) -> @Sendable (String, Data) async -> (String, Data)? {
        return { relative, reqBody in
            await handle(relative: relative, reqBody: reqBody, memoryIndex: memoryIndex)
        }
    }

    private static func jsonData(_ object: Any, fallback: String) -> Data {
        (try? JSONSerialization.data(withJSONObject: object)) ?? Data(fallback.utf8)
    }

    private static func isAssistantScope(_ raw: Any?) -> Bool {
        guard let str = raw as? String else { return false }
        return str.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() == "assistant"
    }

    private static func assistantScopeRejectedResponse() -> (String, Data) {
        (
            "400 Bad Request",
            jsonData(
                ["ok": false, "error": "assistant scope is isolated; use /api/assistant/memory/*"],
                fallback: #"{"ok":false,"error":"assistant scope is isolated"}"#
            )
        )
    }

    private static func handle(
        relative: String,
        reqBody: Data,
        memoryIndex: UnifiedMemoryIndex
    ) async -> (String, Data)? {
        let obj = (try? JSONSerialization.jsonObject(with: reqBody)) as? [String: Any]
        switch relative {
        case "api/memory/upsert":
            guard let obj else {
                return ("400 Bad Request", Data(#"{"error":"invalid json"}"#.utf8))
            }
            let list = (obj["items"] as? [[String: Any]]) ?? [obj]
            let nowTS = Int64(Date().timeIntervalSince1970)
            var entries: [UpsertEntry] = []
            for item in list.prefix(64) {
                if isAssistantScope(item["scope"]) {
                    return assistantScopeRejectedResponse()
                }
                guard let id = item["id"] as? String,
                      let content = item["content"] as? String else { continue }
                entries.append(UpsertEntry(
                    id: id,
                    personaID: item["persona_id"] as? String ?? "",
                    scope: item["scope"] as? String ?? "private",
                    source: item["source"] as? String ?? "chat",
                    content: content,
                    importance: (item["importance"] as? NSNumber)?.doubleValue ?? 1.0,
                    createdAt: (item["created_at"] as? NSNumber)?.int64Value ?? nowTS
                ))
            }
            let batch = entries
            let upserted: Int? = await memoryIndex.performOffMain(operation: "loopback.upsert") { index in
                for entry in batch {
                    let ok = index.upsert(
                        id: entry.id,
                        personaID: entry.personaID,
                        scope: entry.scope,
                        source: entry.source,
                        content: entry.content,
                        importance: entry.importance,
                        createdAt: entry.createdAt
                    )
                    if !ok { return nil }
                }
                return batch.count
            }
            guard let upserted else {
                return ("500 Internal Server Error", jsonData(["ok": false, "error": "sqlite write failed"], fallback: #"{"ok":false}"#))
            }
            return ("200 OK", jsonData(["ok": true, "upserted": upserted], fallback: "{}"))

        case "api/memory/replace_chat":
            guard let obj, let list = obj["items"] as? [[String: Any]] else {
                return ("400 Bad Request", Data(#"{"error":"invalid json"}"#.utf8))
            }
            let nowTS = Int64(Date().timeIntervalSince1970)
            var records: [MemoryRecord] = []
            for item in list.prefix(2000) {
                if isAssistantScope(item["scope"]) {
                    return assistantScopeRejectedResponse()
                }
                guard let id = item["id"] as? String,
                      let content = item["content"] as? String else { continue }
                records.append(MemoryRecord(
                    id: id,
                    personaID: item["persona_id"] as? String ?? "",
                    scope: item["scope"] as? String ?? "private",
                    source: "chat",
                    content: content,
                    importance: (item["importance"] as? NSNumber)?.doubleValue ?? 1.0,
                    createdAt: (item["created_at"] as? NSNumber)?.int64Value ?? nowTS
                ))
            }
            let ok = await memoryIndex.replaceChatStructuredAsync(items: records)
            guard ok else {
                return ("500 Internal Server Error", jsonData(["ok": false, "error": "sqlite write failed"], fallback: #"{"ok":false}"#))
            }
            return ("200 OK", jsonData(["ok": true, "replaced": records.count], fallback: #"{"ok":true}"#))

        case "api/memory/delete":
            guard let obj else {
                return ("400 Bad Request", Data(#"{"error":"invalid json"}"#.utf8))
            }
            let ids: [String]
            if let arr = obj["ids"] as? [String] {
                ids = arr
            } else if let single = obj["id"] as? String {
                ids = [single]
            } else {
                return ("400 Bad Request", Data(#"{"error":"missing ids"}"#.utf8))
            }
            let cleanIDs = ids.prefix(200)
                .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                .filter { !$0.isEmpty }
            let deleted: Int? = await memoryIndex.performOffMain(operation: "loopback.delete") { index in
                for id in cleanIDs {
                    if !index.delete(id: id) { return nil }
                }
                return cleanIDs.count
            }
            guard let deleted else {
                return ("500 Internal Server Error", jsonData(["ok": false, "error": "sqlite write failed"], fallback: #"{"ok":false}"#))
            }
            return ("200 OK", jsonData(["ok": true, "deleted": deleted], fallback: #"{"ok":true}"#))

        case "api/memory/delete_scope":
            guard let obj, let rawScope = obj["scope"] as? String else {
                return ("400 Bad Request", Data(#"{"error":"missing scope"}"#.utf8))
            }
            let scope = rawScope.trimmingCharacters(in: .whitespacesAndNewlines)
            guard scope.hasPrefix("rpg:"), scope.count > 4, scope.count <= 120 else {
                return ("400 Bad Request", Data(#"{"error":"only rpg:* scope may be deleted"}"#.utf8))
            }
            guard let deleted = await memoryIndex.deleteScopeCheckedAsync(scope) else {
                return ("500 Internal Server Error", jsonData(["ok": false, "error": "sqlite write failed"], fallback: #"{"ok":false}"#))
            }
            return ("200 OK", jsonData(["ok": true, "deleted": deleted], fallback: #"{"ok":true}"#))

        case "api/memory/search":
            guard let obj else {
                return ("400 Bad Request", Data(#"{"error":"invalid json"}"#.utf8))
            }
            let query = obj["query"] as? String ?? ""
            let pid = obj["persona_id"] as? String ?? ""
            if isAssistantScope(obj["scope"]) {
                return assistantScopeRejectedResponse()
            }
            let scope = obj["scope"] as? String ?? "private"
            let normScope = UnifiedMemoryIndex.normalizeScope(scope)
            let limit = max(1, min(5, (obj["limit"] as? NSNumber)?.intValue ?? 5))
            let result = await memoryIndex.performOffMain(operation: "loopback.search") { index in
                let hits = index.search(query: query, personaID: pid, scope: scope, limit: limit)
                let logs = (normScope == "private")
                    ? index.recentLifeLogs(personaID: pid, days: 7, limit: 3)
                    : []
                return SearchOutput(hits: hits, logs: logs)
            }
            let payload: [String: Any] = [
                "items": result.hits.map {
                    [
                        "id": $0.id,
                        "scope": $0.scope,
                        "source": $0.source,
                        "content": $0.content,
                        "created_at": $0.createdAt
                    ]
                },
                "life_logs": result.logs.map {
                    [
                        "id": $0.id,
                        "category": $0.category,
                        "detail": $0.detail,
                        "created_at": $0.createdAt
                    ]
                }
            ]
            return ("200 OK", jsonData(payload, fallback: #"{"items":[],"life_logs":[]}"#))

        case "api/assistant/proactive":
            let pid = (obj?["persona_id"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            let due = await CompanionAssistantKit.popDueProactiveAsync(
                personaID: pid,
                index: memoryIndex
            )
            let payload: [String: Any] = [
                "items": due.map {
                    [
                        "id": $0.id,
                        "persona_id": $0.personaID,
                        "character_name": $0.characterName,
                        "content": $0.content,
                        "fire_at": $0.fireAt
                    ]
                }
            ]
            return ("200 OK", jsonData(payload, fallback: #"{"items":[]}"#))

        case "api/assistant/dispatch":
            let text = obj?["text"] as? String ?? ""
            let pid = obj?["persona_id"] as? String ?? ""
            let name = obj?["character_name"] as? String ?? ""
            let parsed = SpokenDialogue.extractTags(text)
            let actions = parsed.actions
            Task { @MainActor in
                if !pid.isEmpty {
                    CompanionAssistantKit.shared.noteChatActivity(
                        personaID: pid,
                        characterName: name
                    )
                }
                if !actions.isEmpty {
                    CompanionAssistantKit.shared.dispatchOffMain(
                        actions,
                        personaID: pid,
                        index: memoryIndex
                    )
                }
            }
            let body: [String: Any] = [
                "ok": true,
                "clean_text": parsed.cleanText,
                "action_count": actions.count
            ]
            return ("200 OK", jsonData(body, fallback: #"{"ok":true}"#))

        default:
            return nil
        }
    }
}

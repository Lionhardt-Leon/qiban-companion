import Foundation

/// Async loopback API router for `/api/chat-store/*`.
/// Executes all SQLite & migration I/O off `ChatModuleServer.queue` and off `@MainActor`
/// via `ChatMessageStore`'s serial `ioQueue`. Keeps `ChatModuleServer.swift` completely dependency-free.
enum ChatMessageLoopback {
    static let routePrefix = "api/chat-store/"

    static func makeAsyncHandler(
        chatStore: ChatMessageStore = .shared,
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary()
    ) -> @Sendable (String, Data) async -> (String, Data)? {
        return { relative, reqBody in
            await handle(
                relative: relative,
                reqBody: reqBody,
                chatStore: chatStore,
                chatLibrary: chatLibrary
            )
        }
    }

    /// Composes `/api/chat-store/*` with existing `/api/memory/*` & `/api/assistant/*` routes
    /// inside `ChatModuleController.swift` without modifying `ChatModuleServer.swift`.
    static func composeAsyncHandlers(
        memoryIndex: UnifiedMemoryIndex = .shared,
        chatStore: ChatMessageStore = .shared,
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary()
    ) -> @Sendable (String, Data) async -> (String, Data)? {
        let memoryHandler = UnifiedMemoryLoopback.makeAsyncHandler(memoryIndex: memoryIndex)
        let chatHandler = makeAsyncHandler(chatStore: chatStore, chatLibrary: chatLibrary)
        return { relative, reqBody in
            if relative.hasPrefix(routePrefix) {
                return await chatHandler(relative, reqBody)
            }
            return await memoryHandler(relative, reqBody)
        }
    }

    private static func jsonData(_ object: Any, fallback: String = "{}") -> Data {
        (try? JSONSerialization.data(withJSONObject: object)) ?? Data(fallback.utf8)
    }

    private static func errorResponse(_ status: String, _ message: String) -> (String, Data) {
        (status, jsonData(["ok": false, "error": message], fallback: #"{"ok":false,"error":"internal error"}"#))
    }

    private static func parseOptionalObject(_ reqBody: Data) -> [String: Any]? {
        if reqBody.isEmpty { return [:] }
        return (try? JSONSerialization.jsonObject(with: reqBody)) as? [String: Any]
    }

    private static func handle(
        relative: String,
        reqBody: Data,
        chatStore: ChatMessageStore,
        chatLibrary: ChatModuleLibrary
    ) async -> (String, Data)? {
        guard relative.hasPrefix(routePrefix) else { return nil }

        switch relative {
        case "api/chat-store/status":
            let metrics = await chatStore.metricsAsync()
            var body = metrics.toDictionary()
            body["ok"] = true
            body["ready"] = !chatStore.isClosed
            return ("200 OK", jsonData(body))

        case "api/chat-store/bootstrap":
            guard let obj = parseOptionalObject(reqBody) else {
                return errorResponse("400 Bad Request", "invalid json")
            }
            let recentLimit = ChatMessageStoreCodec.extractInt(obj["recentLimit"]) ?? 60
            let activeOnly = ChatMessageStoreCodec.extractBool(obj["activeOnly"]) ?? false
            let convIds = obj["convIds"] as? [String]
            do {
                let data = try await chatStore.bootstrapJSONDataAsync(
                    recentLimit: recentLimit,
                    activeOnly: activeOnly,
                    convIds: convIds
                )
                return ("200 OK", data)
            } catch {
                return errorResponse("500 Internal Server Error", error.localizedDescription)
            }

        case "api/chat-store/messages/page":
            guard let obj = parseOptionalObject(reqBody),
                  let convId = obj["convId"] as? String,
                  !convId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return errorResponse("400 Bad Request", "missing convId")
            }
            let beforeSeq = ChatMessageStoreCodec.extractInt64(obj["beforeSeq"])
            let limit = ChatMessageStoreCodec.extractInt(obj["limit"]) ?? 50
            do {
                let data = try await chatStore.fetchMessagesPageJSONDataAsync(
                    convId: convId,
                    beforeSeq: beforeSeq,
                    limit: limit
                )
                return ("200 OK", data)
            } catch let err as ChatMessageStoreError {
                return errorResponse("400 Bad Request", err.localizedDescription)
            } catch {
                return errorResponse("500 Internal Server Error", error.localizedDescription)
            }

        case "api/chat-store/messages/upsert":
            guard let obj = parseOptionalObject(reqBody),
                  let convId = obj["convId"] as? String,
                  !convId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return errorResponse("400 Bad Request", "missing convId")
            }
            let rawPayload: Any
            if let arr = obj["messages"] {
                rawPayload = arr
            } else if let single = obj["message"] {
                rawPayload = [single]
            } else {
                return errorResponse("400 Bad Request", "missing messages")
            }
            guard JSONSerialization.isValidJSONObject(rawPayload),
                  let messagesData = try? JSONSerialization.data(withJSONObject: rawPayload) else {
                return errorResponse("400 Bad Request", "invalid messages payload")
            }
            let updateTs = ChatMessageStoreCodec.extractBool(obj["updateConversationTimestamp"]) ?? true
            do {
                let result = try await chatStore.upsertMessagesAsync(
                    convId: convId,
                    messagesJSON: messagesData,
                    updateConversationTimestamp: updateTs
                )
                return ("200 OK", jsonData(result.toDictionary()))
            } catch let err as ChatMessageStoreError {
                return errorResponse("400 Bad Request", err.localizedDescription)
            } catch {
                return errorResponse("500 Internal Server Error", error.localizedDescription)
            }

        case "api/chat-store/messages/delete":
            guard let obj = parseOptionalObject(reqBody),
                  let convId = obj["convId"] as? String,
                  !convId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return errorResponse("400 Bad Request", "missing convId")
            }
            var msgIds: [String] = []
            if let arr = obj["msgIds"] as? [String] {
                msgIds = arr
            } else if let single = obj["msgId"] as? String {
                msgIds = [single]
            }
            let clearConv = ChatMessageStoreCodec.extractBool(obj["clearConversation"]) ?? false
            let deleteConv = ChatMessageStoreCodec.extractBool(obj["deleteConversation"]) ?? false
            guard clearConv || deleteConv || !msgIds.isEmpty else {
                return errorResponse("400 Bad Request", "missing msgIds or clearConversation")
            }
            do {
                let result = try await chatStore.deleteMessagesAsync(
                    convId: convId,
                    msgIds: msgIds,
                    clearConversation: clearConv,
                    deleteConversation: deleteConv
                )
                return ("200 OK", jsonData(result.toDictionary()))
            } catch let err as ChatMessageStoreError {
                return errorResponse("400 Bad Request", err.localizedDescription)
            } catch {
                return errorResponse("500 Internal Server Error", error.localizedDescription)
            }

        case "api/chat-store/meta/patch":
            guard parseOptionalObject(reqBody) != nil, !reqBody.isEmpty else {
                return errorResponse("400 Bad Request", "invalid json")
            }
            do {
                let result = try await chatStore.patchMetaAsync(patchJSON: reqBody)
                return ("200 OK", jsonData(result.toDictionary()))
            } catch let err as ChatMessageStoreError {
                return errorResponse("400 Bad Request", err.localizedDescription)
            } catch {
                return errorResponse("500 Internal Server Error", error.localizedDescription)
            }

        case "api/chat-store/migrate":
            guard let obj = parseOptionalObject(reqBody) else {
                return errorResponse("400 Bad Request", "invalid json")
            }
            let force = ChatMessageStoreCodec.extractBool(obj["force"]) ?? false
            let verify = ChatMessageStoreCodec.extractBool(obj["verifyRoundTrip"]) ?? false
            do {
                let result = try await ChatMessageStoreMigrator.migrateAsync(
                    store: chatStore,
                    chatLibrary: chatLibrary,
                    force: force,
                    verifyRoundTrip: verify
                )
                return ("200 OK", jsonData(result.toDictionary()))
            } catch let err as ChatMessageStoreError {
                return ("422 Unprocessable Entity", jsonData([
                    "ok": false,
                    "status": "failed",
                    "error": err.localizedDescription
                ]))
            } catch {
                return ("500 Internal Server Error", jsonData([
                    "ok": false,
                    "status": "failed",
                    "error": error.localizedDescription
                ]))
            }

        default:
            return nil
        }
    }
}

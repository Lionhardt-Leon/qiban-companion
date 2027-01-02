import Foundation
import Network

enum CardGameRemoteClient {
    @MainActor
    static func startAndVerify(
        server: ChatModuleServer,
        isCurrent: () -> Bool
    ) async throws {
        do {
            try await server.start()
        } catch {
            try Task.checkCancellation()
            guard isCurrent() else {
                server.stop()
                throw CancellationError()
            }
            try? await Task.sleep(nanoseconds: 180_000_000)
            try Task.checkCancellation()
            guard isCurrent() else {
                server.stop()
                throw CancellationError()
            }
            try await server.start()
        }
        try Task.checkCancellation()
        guard isCurrent() else {
            server.stop()
            throw CancellationError()
        }
        let (html, response) = try await URLSession.shared.data(from: server.pageURL)
        try Task.checkCancellation()
        guard isCurrent() else {
            server.stop()
            throw CancellationError()
        }
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              String(decoding: html, as: UTF8.self).contains("app.mjs") else {
            throw CompanionError.message("本机牌桌页面载入失败，可点“重新打开”。")
        }
    }

    @MainActor
    static func bootstrapPayload(store: LocalStore, library: CardGameLibrary) async throws -> [String: Any] {
        let personas = store.archive.settings.personas
        let names = Array(Set(([personas?.userName ?? ""] + (personas?.cards.map(\.userName) ?? [])).filter { !$0.isEmpty })).sorted()
        return [
            "state": try library.state() as Any? ?? NSNull(),
            "characters": try library.catalog(),
            "themes": try library.themeCatalog(),
            "personas": names.map { ["name": $0] },
            "phoneHosting": true,
            "hostInfo": await PhoneCardRoomServer.shared.info()
        ]
    }

    static func encodePayload(_ object: [String: Any], limitMessage: String) throws -> Data {
        let bytes = try JSONSerialization.data(withJSONObject: object)
        guard bytes.count <= 1_700_000 else {
            throw CompanionError.message(limitMessage)
        }
        return bytes
    }

    static func post(body: [String: Any], redirects: CardGameNoRedirect) async throws -> [String: Any] {
        guard let address = body["url"] as? String,
              address.utf8.count <= 2048,
              let url = URL(string: address),
              ["http", "https"].contains(url.scheme?.lowercased() ?? ""),
              let host = url.host,
              !host.isEmpty,
              !LoopbackHostGuard.isBlocked(host),
              url.user == nil,
              url.password == nil,
              url.query == nil,
              url.fragment == nil,
              url.path.hasSuffix("/api"),
              let key = body["key"] as? String,
              key.count <= 4096,
              !key.contains("\r"),
              !key.contains("\n"),
              let object = body["body"] as? [String: Any] else {
            throw CompanionError.message("房间服务地址或请求无效。")
        }
        let bytes = try encodePayload(object, limitMessage: "联机图片或请求过大。")
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.httpBody = bytes
        request.timeoutInterval = 12
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(key, forHTTPHeaderField: "X-Qiban-Server-Key")
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.timeoutIntervalForRequest = 12
        config.timeoutIntervalForResource = 15
        let session = URLSession(configuration: config, delegate: redirects, delegateQueue: nil)
        defer {
            session.invalidateAndCancel()
        }
        let (data, http) = try await ServiceClient.boundedResponse(
            request,
            session: session,
            limit: 8 * 1024 * 1024,
            label: "房间服务"
        )
        guard let result = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            throw CompanionError.message("地址没有返回牌桌服务的数据，请检查端口与路径。")
        }
        if !(200..<300).contains(http.statusCode) {
            return ["error": result["error"] as? String ?? "服务返回 \(http.statusCode)"]
        }
        return result
    }
}

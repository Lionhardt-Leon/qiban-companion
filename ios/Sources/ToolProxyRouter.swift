import Foundation

/// Unified off-main router for all 4 Wave 4A native tool routes:
/// - `POST /api/tools/search`
/// - `POST /api/tools/fetch`
/// - `POST /api/tools/media-cache` & `GET /api/tools/media-cache?id=<id>`
/// - `POST /api/tools/weather`
final class ToolProxyRouter: @unchecked Sendable {
    static let routePrefix = "api/tools/"
    static let defaultKeyRefreshTtlMs: Int64 = 5_000
    static let keyCacheInvalidatingKeys: Set<String> = [
        "fritia_tool_config",
        "fritia_qiban_group_pool_v1",
        "fritia_settings",
        "fritia-settings"
    ]

    struct AppSettingsSnapshot: Sendable {
        let mainEndpoint: String
        let mainKey: String
        let searchEndpoint: String
        let searchProtocol: String
        let searchKey: String
    }

    typealias KeyRefresher = @Sendable () async -> [ToolKeySlot]

    let keyPool: ToolKeyPool
    let searchFetchService: ToolSearchFetchService
    let mediaCacheStore: ToolMediaCacheStore
    let weatherService: ToolWeatherService
    private let transport: ToolHttpTransport
    private let keyRefresher: KeyRefresher?
    private let keyRefreshTtlMs: Int64
    private let clockMs: @Sendable () -> Int64
    private let refreshLock = NSLock()
    private var lastKeyRefreshMs: Int64 = 0
    private var dirtyGeneration: UInt64 = 1
    private var loadedGeneration: UInt64 = 0

    init(
        keyPool: ToolKeyPool = ToolKeyPool(),
        transport: ToolHttpTransport = DefaultToolHttpTransport(),
        mediaCacheStore: ToolMediaCacheStore = ToolMediaCacheStore(),
        weatherConfigProvider: @escaping ToolWeatherService.ConfigProvider = { nil },
        overseasConfigProvider: @escaping ToolOverseasSearchService.ConfigProvider = { .disabled },
        locationProvider: @escaping ToolWeatherService.DeviceLocationProvider = ToolWeatherService.readCachedLocationIfAuthorized,
        keyRefresher: KeyRefresher? = nil,
        keyRefreshTtlMs: Int64 = ToolProxyRouter.defaultKeyRefreshTtlMs,
        nowMs: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000.0) }
    ) {
        self.keyPool = keyPool
        self.transport = transport
        self.mediaCacheStore = mediaCacheStore
        self.searchFetchService = ToolSearchFetchService(
            keyPool: keyPool,
            transport: transport,
            overseasConfigProvider: overseasConfigProvider
        )
        self.weatherService = ToolWeatherService(
            transport: transport,
            configProvider: weatherConfigProvider,
            locationProvider: locationProvider
        )
        self.keyRefresher = keyRefresher
        self.keyRefreshTtlMs = max(0, keyRefreshTtlMs)
        self.clockMs = nowMs
    }

    private func withRefreshLock<T>(_ body: () -> T) -> T {
        refreshLock.lock()
        defer { refreshLock.unlock() }
        return body()
    }

    func invalidateKeyCache() {
        withRefreshLock {
            dirtyGeneration &+= 1
        }
    }

    func invalidateKeyCache(forPersistedKey key: String) {
        guard Self.keyCacheInvalidatingKeys.contains(key) else { return }
        invalidateKeyCache()
    }

    static func makeForController(
        store: LocalStore,
        chatLibrary: ChatModuleLibrary
    ) -> ToolProxyRouter {
        makeDefault(chatLibrary: chatLibrary) { [weak store] in
            await MainActor.run {
                guard let store else {
                    return AppSettingsSnapshot(
                        mainEndpoint: "",
                        mainKey: "",
                        searchEndpoint: "",
                        searchProtocol: "",
                        searchKey: ""
                    )
                }
                let settings = store.archive.settings
                let mainKey = (try? store.mainKey()) ?? ""
                let search = settings.services?.search
                let searchKey: String
                if let search, search.enabled {
                    searchKey = (try? APIKeyStore.read(kind: .search, profile: search)) ?? ""
                } else {
                    searchKey = ""
                }
                return AppSettingsSnapshot(
                    mainEndpoint: settings.endpoint,
                    mainKey: mainKey,
                    searchEndpoint: search?.endpoint ?? "",
                    searchProtocol: search?.apiProtocol.rawValue ?? "",
                    searchKey: searchKey
                )
            }
        }
    }

    static func makeDefault(
        chatLibrary: ChatModuleLibrary,
        settingsSnapshot: @escaping @Sendable () async -> AppSettingsSnapshot
    ) -> ToolProxyRouter {
        let transport = DefaultToolHttpTransport()
        let pool = ToolKeyPool()
        let refresher: KeyRefresher = {
            let snap = await settingsSnapshot()
            return await Task.detached(priority: .utility) {
                ToolKeyPoolLoader.loadSlots(
                    stateReader: { key in try? chatLibrary.readRawValue(forKey: key) },
                    mainEndpoint: snap.mainEndpoint,
                    mainKey: snap.mainKey,
                    searchEndpoint: snap.searchEndpoint,
                    searchProtocol: snap.searchProtocol,
                    searchKey: snap.searchKey
                )
            }.value
        }
        let weatherConfig: ToolWeatherService.ConfigProvider = {
            ToolWeatherNormalization.loadQWeatherConfig(stateReader: { key in
                try? chatLibrary.readRawValue(forKey: key)
            })
        }
        let overseasConfig: ToolOverseasSearchService.ConfigProvider = {
            ToolOverseasSearchService.loadConfig(stateReader: { key in
                try? chatLibrary.readRawValue(forKey: key)
            })
        }
        return ToolProxyRouter(
            keyPool: pool,
            transport: transport,
            mediaCacheStore: ToolMediaCacheStore(),
            weatherConfigProvider: weatherConfig,
            overseasConfigProvider: overseasConfig,
            keyRefresher: refresher
        )
    }

    func makeAsyncPostHandler() -> @Sendable (String, Data) async -> (String, Data)? {
        return { [self] relative, reqBody in
            await self.handlePost(relative: relative, reqBody: reqBody)
        }
    }

    func makeAsyncGetHandler() -> @Sendable (String, String?) async -> (String, String, Data)? {
        return { [self] relative, query in
            await self.handleGet(relative: relative, query: query)
        }
    }

    static func composePostHandlers(
        existing: @escaping @Sendable (String, Data) async -> (String, Data)?,
        toolRouter: ToolProxyRouter
    ) -> @Sendable (String, Data) async -> (String, Data)? {
        let toolHandler = toolRouter.makeAsyncPostHandler()
        return { relative, reqBody in
            if relative.hasPrefix(routePrefix) {
                return await toolHandler(relative, reqBody)
            }
            return await existing(relative, reqBody)
        }
    }

    func handlePost(relative: String, reqBody: Data) async -> (String, Data)? {
        guard relative.hasPrefix(Self.routePrefix) else { return nil }
        switch relative {
        case "api/tools/search":
            await refreshKeysIfConfigured()
            return await searchFetchService.handleSearch(reqBody: reqBody)

        case "api/tools/fetch":
            await refreshKeysIfConfigured()
            return await searchFetchService.handleFetch(reqBody: reqBody)

        case "api/tools/media-cache":
            return await handleMediaCachePost(reqBody: reqBody)

        case "api/tools/weather":
            return await weatherService.handleWeather(reqBody: reqBody)

        default:
            return nil
        }
    }

    static func isMediaCacheRelativePath(_ relative: String) -> Bool {
        guard !relative.contains(".."), !relative.contains("\\") else { return false }
        return relative == "api/tools/media-cache" || relative.hasSuffix("/api/tools/media-cache")
    }

    func handleGet(relative: String, query: String?) async -> (String, String, Data)? {
        guard Self.isMediaCacheRelativePath(relative) else { return nil }
        let params = parseQueryParams(query)
        let id = (params["id"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard ToolMediaCacheStore.isValidImageId(id) else {
            let err = encodeJSON(["ok": false, "error": "invalid or missing id"])
            return ("400 Bad Request", "application/json; charset=utf-8", err)
        }
        let store = self.mediaCacheStore
        let cached = await Task.detached(priority: .utility) {
            store.readCachedImage(id: id)
        }.value
        guard let cached else {
            let err = encodeJSON(["ok": false, "error": "cached media not found"])
            return ("404 Not Found", "application/json; charset=utf-8", err)
        }
        return ("200 OK", cached.mime, cached.data)
    }

    private func handleMediaCachePost(reqBody: Data) async -> (String, Data) {
        let source = reqBody.isEmpty ? Data("{}".utf8) : reqBody
        guard let obj = (try? JSONSerialization.jsonObject(with: source)) as? [String: Any] else {
            return errorJSON("400 Bad Request", "invalid json body")
        }
        let rawId = (obj["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        var rawUrl = (obj["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        var fallbackUrl = (obj["thumbnailUrl"] as? String ?? obj["fallbackUrl"] as? String ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if !rawId.isEmpty, let candidate = searchFetchService.resolveCandidate(id: rawId) {
            if rawUrl.isEmpty {
                rawUrl = candidate.url
            }
            if fallbackUrl.isEmpty, !candidate.thumbnailUrl.isEmpty, candidate.thumbnailUrl != rawUrl {
                fallbackUrl = candidate.thumbnailUrl
            }
        }
        guard !rawUrl.isEmpty else {
            return errorJSON("400 Bad Request", "missing url or unknown candidate id")
        }
        do {
            let stored = try await mediaCacheStore.cacheRemoteImage(
                id: rawId.isEmpty ? nil : rawId,
                urlString: rawUrl,
                fallbackUrlString: fallbackUrl.isEmpty ? nil : fallbackUrl,
                transport: transport
            )
            let payload: [String: Any] = [
                "ok": true,
                "id": stored.id,
                "mime": stored.mime,
                "bytes": stored.bytes,
                "cached": true,
                "fallbackUsed": stored.usedFallback,
                "localUrl": "api/tools/media-cache?id=\(stored.id)",
                "evictedCount": stored.evictedCount,
                "totalBytes": stored.totalBytes
            ]
            return ("200 OK", encodeJSON(payload))
        } catch let err as ToolUrlGuardError {
            return errorJSON("400 Bad Request", err.localizedDescription)
        } catch let err as ToolMediaCacheStore.MediaCacheError {
            switch err {
            case .invalidId, .invalidImageFormat, .imageTooLarge:
                return errorJSON("422 Unprocessable Entity", err.localizedDescription)
            case .downloadFailed:
                return errorJSON("502 Bad Gateway", err.localizedDescription)
            }
        } catch {
            return errorJSON("500 Internal Server Error", error.localizedDescription)
        }
    }

    private func refreshKeysIfConfigured() async {
        guard let keyRefresher else { return }
        let now = clockMs()
        let startGen: UInt64? = withRefreshLock {
            if loadedGeneration == dirtyGeneration,
               lastKeyRefreshMs > 0,
               (now - lastKeyRefreshMs) < keyRefreshTtlMs {
                return nil
            }
            return dirtyGeneration
        }
        guard let targetGen = startGen else { return }
        let slots = await keyRefresher()
        if !slots.isEmpty {
            keyPool.reload(slots: slots)
        }
        let doneNow = clockMs()
        withRefreshLock {
            if dirtyGeneration == targetGen {
                loadedGeneration = targetGen
                lastKeyRefreshMs = doneNow
            }
        }
    }

    private func parseQueryParams(_ raw: String?) -> [String: String] {
        guard let raw, !raw.isEmpty else { return [:] }
        var out: [String: String] = [:]
        for pair in raw.split(separator: "&") {
            let kv = pair.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false)
            let k = String(kv[0]).removingPercentEncoding ?? String(kv[0])
            let v = kv.count > 1 ? (String(kv[1]).removingPercentEncoding ?? String(kv[1])) : ""
            out[k] = v
        }
        return out
    }

    private func encodeJSON(_ object: [String: Any]) -> Data {
        (try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys])) ?? Data("{}".utf8)
    }

    private func errorJSON(_ status: String, _ message: String) -> (String, Data) {
        (status, encodeJSON(["ok": false, "error": keyPool.redactSecrets(message)]))
    }
}

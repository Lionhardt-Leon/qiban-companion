import Foundation
import XCTest
@testable import QibanCompanion

final class Wave4AToolProxyTests: XCTestCase {
    private final class MockClock: @unchecked Sendable {
        private let lock = NSLock()
        private var current: Int64

        init(_ initial: Int64) {
            self.current = initial
        }

        func now() -> Int64 {
            lock.lock()
            defer { lock.unlock() }
            return current
        }

        func advance(ms: Int64) {
            lock.lock()
            current += ms
            lock.unlock()
        }
    }

    private final class MockTransport: ToolHttpTransport, @unchecked Sendable {
        private let handler: @Sendable (URLRequest) -> ToolHttpResponse

        init(handler: @escaping @Sendable (URLRequest) -> ToolHttpResponse) {
            self.handler = handler
        }

        func send(_ request: URLRequest, maxBytes: Int) async throws -> ToolHttpResponse {
            let resp = handler(request)
            if resp.data.count > maxBytes {
                throw CompanionError.message("工具响应体积超过限制。")
            }
            return resp
        }
    }

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func makeJSON(_ obj: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }

    private func decodeJSON(_ data: Data) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    private func makeFakePNG(totalBytes: Int) -> Data {
        var bytes: [UInt8] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D]
        if totalBytes > bytes.count {
            bytes.append(contentsOf: [UInt8](repeating: 0x42, count: totalBytes - bytes.count))
        }
        return Data(bytes)
    }

    func testDualLaneStickyCircuitBreakerCooldownAndFetch25QpsSpillover() throws {
        let clock = MockClock(1_000_000)
        let pool = ToolKeyPool(
            slots: [
                ToolKeySlot(slotId: "primary", apiKey: "sk-primary-secret-1111"),
                ToolKeySlot(slotId: "backup-1", apiKey: "sk-backup-secret-2222")
            ],
            fetchSoftQpsLimit: 25,
            cooldownMs: 60_000,
            nowMs: { clock.now() }
        )

        // Lane A stays sticky on primary for the same session.
        let lease1 = try XCTUnwrap(pool.acquireSticky(sessionId: "sess-a"))
        let lease2 = try XCTUnwrap(pool.acquireSticky(sessionId: "sess-a"))
        XCTAssertEqual(lease1.slotId, "primary")
        XCTAssertEqual(lease2.slotId, "primary")
        XCTAssertFalse(lease1.description.contains("sk-primary-secret-1111"))

        // Single 5xx does NOT trip; 2nd consecutive 5xx trips to backup-1.
        pool.recordOutcome(slotId: "primary", httpStatus: 502)
        let afterOne5xx = try XCTUnwrap(pool.acquireSticky(sessionId: "sess-a"))
        XCTAssertEqual(afterOne5xx.slotId, "primary")
        pool.recordOutcome(slotId: "primary", httpStatus: 503)
        let afterTwo5xx = try XCTUnwrap(pool.acquireSticky(sessionId: "sess-a"))
        XCTAssertEqual(afterTwo5xx.slotId, "backup-1")

        // 402 trips backup-1 immediately; after 60s primary recovers.
        pool.recordOutcome(slotId: "backup-1", httpStatus: 402)
        clock.advance(ms: 60_001)
        let recovered = try XCTUnwrap(pool.acquireSticky(sessionId: "sess-b"))
        XCTAssertEqual(recovered.slotId, "primary")

        // Lane B /v1/tools/fetch 25 QPS sliding window distributes across slots and flags soft cap at 50+.
        var primaryHits = 0
        var backupHits = 0
        for _ in 0..<50 {
            let lease = try XCTUnwrap(pool.acquireFanOut(endpoint: .fetch))
            XCTAssertFalse(lease.softThrottled)
            if lease.slotId == "primary" { primaryHits += 1 }
            if lease.slotId == "backup-1" { backupHits += 1 }
        }
        XCTAssertEqual(primaryHits, 25)
        XCTAssertEqual(backupHits, 25)
        let overCap = try XCTUnwrap(pool.acquireFanOut(endpoint: .fetch))
        XCTAssertTrue(overCap.softThrottled)

        // Secret redaction removes both raw keys and Bearer patterns.
        let scrubbed = pool.redactSecrets("Bearer sk-primary-secret-1111 failed with sk-backup-secret-2222")
        XCTAssertFalse(scrubbed.contains("sk-primary-secret-1111"))
        XCTAssertFalse(scrubbed.contains("sk-backup-secret-2222"))
    }

    func testVaultKeyLoaderReadsExistingProtectedKeysWithoutNewVaultKeys() {
        let storage: [String: String] = [
            "fritia_tool_config": #"{"search":{"baseUrl":"https://api.deepseek.com/v1","apiKey":"qiban-vault:tok_primary"}}"#,
            "fritia_qiban_group_pool_v1": #"{"extraKeysText":"qiban-vault:tok_backup | https://api.deepseek.com/v1\nqiban-vault:tok_openai | https://api.openai.com/v1"}"#
        ]
        let slots = ToolKeyPoolLoader.loadSlots(
            stateReader: { storage[$0] },
            vaultResolver: { token, url in
                if token == "qiban-vault:tok_primary", url.host == "api.deepseek.com" { return "sk-ds-primary-9999" }
                if token == "qiban-vault:tok_backup", url.host == "api.deepseek.com" { return "sk-ds-backup-8888" }
                throw CompanionError.message("unexpected vault resolution")
            }
        )
        XCTAssertEqual(slots.map(\.slotId), ["primary", "backup-1"])
        XCTAssertEqual(slots.count, 2)
    }

    func testSsrfUrlGuardBlocksPrivateLoopbackLinkLocalAndNonHttp() {
        let blocked = [
            "http://127.0.0.1/admin",
            "http://localhost:8080/secret",
            "http://169.254.169.254/latest/meta-data/",
            "http://10.0.0.5/internal",
            "http://172.16.12.3/private",
            "http://192.168.1.1/router",
            "http://[::1]/loopback",
            "http://[::ffff:127.0.0.1]/mapped",
            "http://2130706433/decimal",
            "file:///etc/passwd",
            "ftp://example.com/file"
        ]
        for raw in blocked {
            if case .success = ToolUrlGuard.validatePublicHttpURL(raw) {
                XCTFail("Expected SSRF block for \(raw)")
            }
        }
        if case .failure(let err) = ToolUrlGuard.validatePublicHttpURL("https://example.com/docs") {
            XCTFail("Expected public URL to pass, got \(err)")
        }
    }

    func testSearchRankingShortIdsFetchFailoverAndAnti410LruCache() async throws {
        let dir = try makeTempDir("tool-media-cache")
        defer { try? FileManager.default.removeItem(at: dir) }
        let clock = MockClock(5_000_000)
        let pool = ToolKeyPool(
            slots: [
                ToolKeySlot(slotId: "primary", apiKey: "sk-ds-main-1111"),
                ToolKeySlot(slotId: "backup-1", apiKey: "sk-ds-back-2222")
            ],
            nowMs: { clock.now() }
        )

        let pngA = makeFakePNG(totalBytes: 1200)
        let pngB = makeFakePNG(totalBytes: 1200)
        let pngC = makeFakePNG(totalBytes: 1200)

        let transport = MockTransport { req in
            let url = req.url?.absoluteString ?? ""
            let auth = req.value(forHTTPHeaderField: "Authorization") ?? ""
            if url.contains("/v1/tools/search") {
                let body: [String: Any] = [
                    "results": [
                        ["title": "High Auth", "url": "https://example.org/high", "summary": "best", "rerank_score": 2.4, "authority": 4],
                        ["title": "Low Noise", "url": "https://example.org/low", "summary": "noise", "rerank_score": 0.4, "authority": 1],
                        ["title": "Mid Good", "url": "https://example.org/mid", "summary": "good", "rerank_score": 1.8, "authority": 3],
                        ["title": "Top Auth", "url": "https://example.org/top", "summary": "top", "rerank_score": 2.8, "authority": 5]
                    ],
                    "images": [
                        ["image_url": "https://img.example.org/a.png", "title": "Cat A", "rerank_score": 2.3, "authority": 4, "width": 800, "height": 600]
                    ]
                ]
                let data = (try? JSONSerialization.data(withJSONObject: body, options: [.sortedKeys])) ?? Data()
                return ToolHttpResponse(statusCode: 200, headers: [:], data: data)
            }
            if url.contains("/v1/tools/fetch") {
                if auth.contains("sk-ds-main-1111") {
                    return ToolHttpResponse(statusCode: 429, headers: [:], data: Data(#"{"error":"rate limit"}"#.utf8))
                }
                let md = String(repeating: "A", count: 700)
                let body: [String: Any] = ["title": "Fetched Doc", "markdown": md, "site_name": "Example"]
                let data = (try? JSONSerialization.data(withJSONObject: body, options: [.sortedKeys])) ?? Data()
                return ToolHttpResponse(statusCode: 200, headers: [:], data: data)
            }
            if url == "https://img.example.org/a.png" {
                return ToolHttpResponse(statusCode: 200, headers: ["content-type": "image/png"], data: pngA)
            }
            if url == "https://img.example.org/b.png" {
                return ToolHttpResponse(statusCode: 200, headers: ["content-type": "image/png"], data: pngB)
            }
            if url == "https://img.example.org/c.png" {
                return ToolHttpResponse(statusCode: 200, headers: ["content-type": "image/png"], data: pngC)
            }
            if url == "https://img.example.org/bad.png" {
                return ToolHttpResponse(statusCode: 200, headers: ["content-type": "image/png"], data: Data("<html>not an image</html>".utf8))
            }
            return ToolHttpResponse(statusCode: 404, headers: [:], data: Data())
        }

        let cache = ToolMediaCacheStore(
            directory: dir,
            maxItemBytes: 2_000,
            maxTotalBytes: 2_600,
            nowMs: { clock.now() }
        )
        let router = ToolProxyRouter(keyPool: pool, transport: transport, mediaCacheStore: cache)

        // 1. Search filters out low noise & registers img_1.
        let searchBody = try makeJSON(["mode": "text_to_image", "queries": ["cat", "kitten"], "minRerankScore": 1.5, "minAuthority": 3])
        let searchResp = await router.handlePost(relative: "api/tools/search", reqBody: searchBody)
        let unwrappedSearch = try XCTUnwrap(searchResp)
        XCTAssertEqual(unwrappedSearch.0, "200 OK")
        let searchJSON = try decodeJSON(unwrappedSearch.1)
        let results = try XCTUnwrap(searchJSON["results"] as? [[String: Any]])
        XCTAssertEqual(results.count, 3)
        XCTAssertEqual(results.first?["url"] as? String, "https://example.org/top")
        let images = try XCTUnwrap(searchJSON["images"] as? [[String: Any]])
        XCTAssertEqual(images.first?["id"] as? String, "img_1")

        // 2. Fetch blocks private IP, fails over primary 429 -> backup-1, and truncates at maxChars=500.
        let fetchBody = try makeJSON(["urls": ["http://127.0.0.1/bad", "https://example.org/top"], "maxChars": 500])
        let fetchResp = await router.handlePost(relative: "api/tools/fetch", reqBody: fetchBody)
        let unwrappedFetch = try XCTUnwrap(fetchResp)
        XCTAssertEqual(unwrappedFetch.0, "200 OK")
        let fetchJSON = try decodeJSON(unwrappedFetch.1)
        let items = try XCTUnwrap(fetchJSON["items"] as? [[String: Any]])
        XCTAssertEqual(items.count, 2)
        XCTAssertEqual(items[0]["blocked"] as? Bool, true)
        XCTAssertEqual(items[1]["ok"] as? Bool, true)
        XCTAssertEqual(items[1]["truncated"] as? Bool, true)
        XCTAssertEqual(items[1]["charCount"] as? Int, 500)
        XCTAssertEqual(items[1]["slotId"] as? String, "backup-1")

        // 3. Anti-410 media cache resolves img_1, rejects fake HTML, enforces LRU eviction and excludes backup.
        let cacheAResp = await router.handlePost(relative: "api/tools/media-cache", reqBody: try makeJSON(["id": "img_1"]))
        let unwrappedA = try XCTUnwrap(cacheAResp)
        XCTAssertEqual(unwrappedA.0, "200 OK")
        let dirVals = try dir.resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(dirVals.isExcludedFromBackup, true)

        let badResp = await router.handlePost(relative: "api/tools/media-cache", reqBody: try makeJSON(["url": "https://img.example.org/bad.png"]))
        let unwrappedBad = try XCTUnwrap(badResp)
        XCTAssertEqual(unwrappedBad.0, "422 Unprocessable Entity")

        clock.advance(ms: 100)
        _ = await router.handlePost(relative: "api/tools/media-cache", reqBody: try makeJSON(["id": "img_b", "url": "https://img.example.org/b.png"]))
        // Touch img_1 via GET so img_b becomes the LRU victim when img_c arrives.
        clock.advance(ms: 100)
        let getA = await router.handleGet(relative: "api/tools/media-cache", query: "id=img_1")
        let unwrappedGetA = try XCTUnwrap(getA)
        XCTAssertEqual(unwrappedGetA.0, "200 OK")
        XCTAssertEqual(unwrappedGetA.1, "image/png")
        XCTAssertEqual(unwrappedGetA.2, pngA)

        clock.advance(ms: 100)
        let cacheCResp = await router.handlePost(relative: "api/tools/media-cache", reqBody: try makeJSON(["id": "img_c", "url": "https://img.example.org/c.png"]))
        let unwrappedC = try XCTUnwrap(cacheCResp)
        let cJSON = try decodeJSON(unwrappedC.1)
        XCTAssertEqual(cJSON["evictedCount"] as? Int, 1)
        let stats = cache.snapshotStats()
        XCTAssertEqual(stats.ids, ["img_1", "img_c"])
    }

    func testWeatherOpenMeteoAndQWeatherFallbackNormalization() async throws {
        let transport = MockTransport { req in
            let url = req.url?.absoluteString ?? ""
            if url.contains("qweatherapi.com") {
                return ToolHttpResponse(statusCode: 500, headers: [:], data: Data(#"{"code":"500"}"#.utf8))
            }
            if url.contains("geocoding-api.open-meteo.com") {
                let body: [String: Any] = [
                    "results": [[
                        "name": "上海", "admin1": "上海市", "country": "中国",
                        "latitude": 31.2304, "longitude": 121.4737, "timezone": "Asia/Shanghai"
                    ]]
                ]
                let data = (try? JSONSerialization.data(withJSONObject: body, options: [.sortedKeys])) ?? Data()
                return ToolHttpResponse(statusCode: 200, headers: [:], data: data)
            }
            let forecast: [String: Any] = [
                "timezone": "Asia/Shanghai",
                "current": [
                    "time": "2026-12-29T11:00", "temperature_2m": 18.5, "apparent_temperature": 17.8,
                    "relative_humidity_2m": 62, "wind_speed_10m": 12.4, "weather_code": 2, "is_day": 1
                ],
                "hourly": [
                    "time": ["2026-12-29T11:00", "2026-12-29T12:00"],
                    "temperature_2m": [18.5, 19.2],
                    "precipitation_probability": [10, 15],
                    "weather_code": [2, 0]
                ],
                "daily": [
                    "time": ["2026-12-29"],
                    "temperature_2m_min": [11.2],
                    "temperature_2m_max": [19.6],
                    "precipitation_probability_max": [20],
                    "uv_index_max": [4.2],
                    "weather_code": [2]
                ]
            ]
            let data = (try? JSONSerialization.data(withJSONObject: forecast, options: [.sortedKeys])) ?? Data()
            return ToolHttpResponse(statusCode: 200, headers: [:], data: data)
        }

        let service = ToolWeatherService(
            transport: transport,
            configProvider: { ToolQWeatherConfig(baseUrl: "https://dev.qweatherapi.com", apiKey: "qw-secret") },
            locationProvider: { nil }
        )
        let reqData = try makeJSON(["city": "上海", "days": 7, "useDeviceLocation": true])
        let resp = await service.handleWeather(reqBody: reqData)
        XCTAssertEqual(resp.0, "200 OK")
        let json = try decodeJSON(resp.1)
        XCTAssertEqual(json["schema"] as? String, "qiban-widget/1")
        XCTAssertEqual(json["kind"] as? String, "weather")
        XCTAssertEqual(json["provider"] as? String, "open-meteo")
        let meta = try XCTUnwrap(json["meta"] as? [String: Any])
        XCTAssertEqual(meta["fallbackFrom"] as? String, "qweather")
        XCTAssertEqual(meta["usedDeviceLocation"] as? Bool, false)
        let current = try XCTUnwrap(json["current"] as? [String: Any])
        XCTAssertEqual(current["condition"] as? String, "多云")
        XCTAssertEqual(current["icon"] as? String, "partly-cloudy")
    }

    func testMediaCacheTwoHopRedirectSsrfBlockAndSingleFlightDedup() async throws {
        let dir = try makeTempDir("tool-media-sf")
        defer { try? FileManager.default.removeItem(at: dir) }
        let png = makeFakePNG(totalBytes: 800)

        final class CountingTransport: ToolHttpTransport, @unchecked Sendable {
            private let lock = NSLock()
            private var hitsByUrl: [String: Int] = [:]
            private let pngData: Data

            init(pngData: Data) {
                self.pngData = pngData
            }

            func count(for url: String) -> Int {
                lock.lock()
                defer { lock.unlock() }
                return hitsByUrl[url] ?? 0
            }

            private func recordHit(_ url: String) {
                lock.lock()
                hitsByUrl[url, default: 0] += 1
                lock.unlock()
            }

            func send(_ request: URLRequest, maxBytes: Int) async throws -> ToolHttpResponse {
                let url = request.url?.absoluteString ?? ""
                recordHit(url)
                if url == "https://cdn.example.org/hop0" {
                    return ToolHttpResponse(statusCode: 302, headers: ["location": "https://cdn.example.org/hop1"], data: Data())
                }
                if url == "https://cdn.example.org/hop1" {
                    return ToolHttpResponse(statusCode: 301, headers: ["location": "/final.png"], data: Data())
                }
                if url == "https://cdn.example.org/final.png" {
                    try? await Task.sleep(nanoseconds: 40_000_000)
                    return ToolHttpResponse(statusCode: 200, headers: ["content-type": "image/png"], data: pngData)
                }
                if url == "https://cdn.example.org/too-many-0" {
                    return ToolHttpResponse(statusCode: 302, headers: ["location": "https://cdn.example.org/too-many-1"], data: Data())
                }
                if url == "https://cdn.example.org/too-many-1" {
                    return ToolHttpResponse(statusCode: 302, headers: ["location": "https://cdn.example.org/too-many-2"], data: Data())
                }
                if url == "https://cdn.example.org/too-many-2" {
                    return ToolHttpResponse(statusCode: 302, headers: ["location": "https://cdn.example.org/final.png"], data: Data())
                }
                if url == "https://cdn.example.org/ssrf-redirect" {
                    return ToolHttpResponse(statusCode: 302, headers: ["location": "http://127.0.0.1/secret.png"], data: Data())
                }
                return ToolHttpResponse(statusCode: 404, headers: [:], data: Data())
            }
        }

        let transport = CountingTransport(pngData: png)
        let store = ToolMediaCacheStore(directory: dir)

        // 2-hop redirect succeeds & concurrent Single-Flight shares 1 download.
        async let r1 = store.cacheRemoteImage(id: "img_sf", urlString: "https://cdn.example.org/hop0", transport: transport)
        async let r2 = store.cacheRemoteImage(id: "img_sf", urlString: "https://cdn.example.org/hop0", transport: transport)
        async let r3 = store.cacheRemoteImage(id: "img_sf", urlString: "https://cdn.example.org/hop0", transport: transport)
        let results = try await [r1, r2, r3]
        XCTAssertEqual(results.map(\.bytes), [800, 800, 800])
        XCTAssertEqual(transport.count(for: "https://cdn.example.org/hop0"), 1)
        XCTAssertEqual(transport.count(for: "https://cdn.example.org/final.png"), 1)

        // 3rd hop rejected.
        do {
            _ = try await store.cacheRemoteImage(id: "img_hop3", urlString: "https://cdn.example.org/too-many-0", transport: transport)
            XCTFail("Expected 3rd redirect hop to fail")
        } catch {
            XCTAssertTrue(error.localizedDescription.contains("redirect"))
        }

        // Redirect into loopback SSRF blocked before touching 127.0.0.1.
        do {
            _ = try await store.cacheRemoteImage(id: "img_ssrf", urlString: "https://cdn.example.org/ssrf-redirect", transport: transport)
            XCTFail("Expected SSRF redirect block")
        } catch let err as ToolUrlGuardError {
            XCTAssertTrue(err.localizedDescription.contains("blocked_ssrf"))
        }
    }

    func testRetryAfterClampingKeyPoolTtlDirtyInvalidationSubpathAndExportBridge() async throws {
        let clock = MockClock(2_000_000)
        let pool = ToolKeyPool(
            slots: [
                ToolKeySlot(slotId: "primary", apiKey: "sk-main-1111"),
                ToolKeySlot(slotId: "backup-1", apiKey: "sk-back-2222")
            ],
            cooldownMs: 60_000,
            nowMs: { clock.now() }
        )

        // Retry-After = 12s respected over default 60s; 1s clamped up to 5s; 999s clamped down to 300s.
        XCTAssertEqual(ToolKeyPool.parseRetryAfterMs("1", nowMs: clock.now()), 5_000)
        XCTAssertEqual(ToolKeyPool.parseRetryAfterMs("999", nowMs: clock.now()), 300_000)
        pool.recordOutcome(slotId: "primary", httpStatus: 429, retryAfterHeader: "12")
        let leaseDuring = try XCTUnwrap(pool.acquireSticky(sessionId: "s1"))
        XCTAssertEqual(leaseDuring.slotId, "backup-1")
        clock.advance(ms: 12_001)
        let leaseAfter = try XCTUnwrap(pool.acquireSticky(sessionId: "s2"))
        XCTAssertEqual(leaseAfter.slotId, "primary")

        // 5s TTL key refresh cache + immediate invalidation on fritia_tool_config persist.
        final class RefreshCounter: @unchecked Sendable {
            private let lock = NSLock()
            var count = 0
            func bump() -> Int {
                lock.lock()
                defer { lock.unlock() }
                count += 1
                return count
            }
        }
        let counter = RefreshCounter()
        let router = ToolProxyRouter(
            keyPool: pool,
            transport: MockTransport { _ in
                ToolHttpResponse(statusCode: 200, headers: [:], data: Data(#"{"results":[],"images":[]}"#.utf8))
            },
            keyRefresher: {
                _ = counter.bump()
                return [ToolKeySlot(slotId: "primary", apiKey: "sk-main-1111")]
            },
            keyRefreshTtlMs: 5_000,
            nowMs: { clock.now() }
        )
        let searchReq = try makeJSON(["mode": "text", "query": "test"])
        _ = await router.handlePost(relative: "api/tools/search", reqBody: searchReq)
        clock.advance(ms: 2_000)
        _ = await router.handlePost(relative: "api/tools/search", reqBody: searchReq)
        XCTAssertEqual(counter.count, 1)

        router.invalidateKeyCache(forPersistedKey: "fritia_tool_config")
        _ = await router.handlePost(relative: "api/tools/search", reqBody: searchReq)
        XCTAssertEqual(counter.count, 2)

        clock.advance(ms: 5_100)
        _ = await router.handlePost(relative: "api/tools/search", reqBody: searchReq)
        XCTAssertEqual(counter.count, 3)

        // Subpath matching & traversal guard.
        XCTAssertTrue(ToolProxyRouter.isMediaCacheRelativePath("api/tools/media-cache"))
        XCTAssertTrue(ToolProxyRouter.isMediaCacheRelativePath("chat-shell/api/tools/media-cache"))
        XCTAssertFalse(ToolProxyRouter.isMediaCacheRelativePath("../api/tools/media-cache"))

        // ChatExportBridge filename traversal guard + Caches/QibanExports write.
        let expDir = try makeTempDir("qiban-exports-test")
        defer { try? FileManager.default.removeItem(at: expDir) }
        XCTAssertNil(ChatExportBridge.sanitizeFilename("../evil.png"))
        XCTAssertNil(ChatExportBridge.sanitizeFilename("dir/file.csv"))
        let prepared = try ChatExportBridge.writeExportFile(
            filename: "chart_demo.csv",
            mimeType: "text/csv;charset=utf-8",
            base64: nil,
            text: "a,b\n1,2\n",
            directory: expDir
        )
        XCTAssertEqual(prepared.filename, "chart_demo.csv")
        XCTAssertEqual(prepared.bytes, 8)
        let vals = try prepared.fileURL.resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(vals.isExcludedFromBackup, true)
    }
}

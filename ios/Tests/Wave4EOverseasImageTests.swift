import Foundation
import XCTest
@testable import QibanCompanion

final class Wave4EOverseasImageTests: XCTestCase {
    private final class RecordingTransport: ToolHttpTransport, @unchecked Sendable {
        private let lock = NSLock()
        private var urls: [String] = []
        private var headersByUrl: [String: [String: String]] = [:]
        private let handler: @Sendable (URLRequest) -> ToolHttpResponse

        init(handler: @escaping @Sendable (URLRequest) -> ToolHttpResponse) {
            self.handler = handler
        }

        func send(_ request: URLRequest, maxBytes: Int) async throws -> ToolHttpResponse {
            let urlStr = request.url?.absoluteString ?? ""
            let hdrs = request.allHTTPHeaderFields ?? [:]
            record(url: urlStr, headers: hdrs)
            return handler(request)
        }

        private func record(url: String, headers: [String: String]) {
            lock.lock()
            defer { lock.unlock() }
            urls.append(url)
            headersByUrl[url] = headers
        }

        func recordedUrls() -> [String] {
            lock.lock()
            defer { lock.unlock() }
            return urls
        }

        func headers(matching substring: String) -> [String: String]? {
            lock.lock()
            defer { lock.unlock() }
            return headersByUrl.first(where: { $0.key.contains(substring) })?.value
        }
    }

    private func makeJSON(_ obj: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }

    private func decodeJSON(_ data: Data) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    private func makeFakePNG(size: Int = 64) -> Data {
        var bytes: [UInt8] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D]
        if size > bytes.count {
            bytes.append(contentsOf: [UInt8](repeating: 0x33, count: size - bytes.count))
        }
        return Data(bytes)
    }

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    func testOverseasFalseUsesCnBingFallbackAndNeverTouchesOverseasHosts() async throws {
        let pool = ToolKeyPool(slots: [ToolKeySlot(slotId: "primary", apiKey: "sk-ds-test-1111")])
        let bingHtml = #"<a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example.cn/furina_orig.jpg&quot;,&quot;turl&quot;:&quot;https://tse1.mm.bing.net/th?id=OIP.cn1&quot;,&quot;t&quot;:&quot;芙宁娜立绘&quot;,&quot;purl&quot;:&quot;https://example.cn/p1&quot;,&quot;mw&quot;:1024,&quot;mh&quot;:1536}"></a>"#
        let transport = RecordingTransport { req in
            let url = req.url?.absoluteString ?? ""
            if url.contains("/v1/tools/search") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(#"{"results":[],"images":[]}"#.utf8))
            }
            if url.contains("cn.bing.com/images/async") {
                return ToolHttpResponse(statusCode: 200, headers: ["content-type": "text/html"], data: Data(bingHtml.utf8))
            }
            return ToolHttpResponse(statusCode: 404, headers: [:], data: Data())
        }
        let service = ToolSearchFetchService(
            keyPool: pool,
            transport: transport,
            overseasConfigProvider: { .init(overseasEnabled: false, serperApiKey: "serper-secret-should-not-run") }
        )
        let reqData = try makeJSON(["mode": "text_to_image", "query": "芙宁娜 立绘", "overseas": false])
        let resp = await service.handleSearch(reqBody: reqData)
        XCTAssertEqual(resp.0, "200 OK")
        let json = try decodeJSON(resp.1)
        XCTAssertEqual(json["ok"] as? Bool, true)
        let imgs = try XCTUnwrap(json["images"] as? [[String: Any]])
        XCTAssertEqual(imgs.count, 1)
        XCTAssertEqual(imgs[0]["url"] as? String, "https://img.example.cn/furina_orig.jpg")
        XCTAssertEqual(imgs[0]["thumbnailUrl"] as? String, "https://tse1.mm.bing.net/th?id=OIP.cn1")

        let meta = try XCTUnwrap(json["meta"] as? [String: Any])
        XCTAssertEqual(meta["overseasEnabled"] as? Bool, false)
        let providers = try XCTUnwrap(meta["imageProviders"] as? [String])
        XCTAssertEqual(providers, ["bing-cn"])

        let touched = transport.recordedUrls()
        let forbiddenHosts = [
            "www.bing.com", "duckduckgo.com", "google.serper.dev",
            "wikipedia.org", "commons.wikimedia.org", "api.openverse.org",
            "api.bgm.tv", "api.jikan.moe"
        ]
        for host in forbiddenHosts {
            XCTAssertFalse(touched.contains(where: { $0.contains(host) }), "overseas=false must never touch \(host)")
        }
    }

    func testOverseasTrueFanoutCoversAllSixKeylessSourcesAndOptionalSerperGoogle() async throws {
        let pool = ToolKeyPool(slots: [])
        let bingGlobal = #"<a m="{&quot;murl&quot;:&quot;https://art.example.com/bing_char.png&quot;,&quot;turl&quot;:&quot;https://tse2.mm.bing.net/th?id=OIP.gl1&quot;,&quot;t&quot;:&quot;Bing Global Char&quot;,&quot;mw&quot;:800,&quot;mh&quot;:1200}"></a>"#
        let ddgHtml = #"<script>vqd='4-1234567890abcdef';</script>"#
        let ddgJson = #"{"results":[{"image":"https://cdn.example.org/ddg_art.jpg","thumbnail":"https://external-content.duckduckgo.com/iu/?u=ddg1","title":"DDG Art","url":"https://site.example.org/ddg","width":900,"height":900}]}"#
        let wikiJson = #"{"query":{"pages":{"1":{"index":1,"title":"Furina","fullurl":"https://zh.wikipedia.org/wiki/Furina","extract":"水神角色简介","original":{"source":"https://upload.wikimedia.org/wikipedia/commons/furina_wiki.png","width":1000,"height":1000},"thumbnail":{"source":"https://upload.wikimedia.org/wikipedia/commons/thumb/furina_800.png","width":800,"height":800}}}}}"#
        let commonsJson = #"{"query":{"pages":{"2":{"title":"File:Furina_cosplay.jpg","imageinfo":[{"url":"https://upload.wikimedia.org/wikipedia/commons/c1.jpg","thumburl":"https://upload.wikimedia.org/wikipedia/commons/thumb/c1_960.jpg","descriptionurl":"https://commons.wikimedia.org/wiki/File:Furina_cosplay.jpg","mime":"image/jpeg","width":1200,"height":800}]}}}}"#
        let openverseJson = #"{"results":[{"url":"https://live.staticflickr.com/open1.jpg","thumbnail":"https://api.openverse.org/v1/images/thumb/open1.jpg","title":"Openverse Shot","foreign_landing_url":"https://flickr.com/p/1","width":1024,"height":768}]}"#
        let bgmJson = #"{"data":[{"id":12345,"name":"芙宁娜","summary":"枫丹大明星","images":{"large":"https://lain.bgm.tv/pic/crt/l/furina.jpg","medium":"https://lain.bgm.tv/pic/crt/m/furina.jpg"}}]}"#
        let jikanJson = #"{"data":[{"name":"Furina","url":"https://myanimelist.net/character/1","images":{"jpg":{"image_url":"https://cdn.myanimelist.net/images/characters/furina.jpg"},"webp":{"image_url":"https://cdn.myanimelist.net/images/characters/furina.webp","small_image_url":"https://cdn.myanimelist.net/images/characters/furina_s.webp"}}}]}"#
        let serperImagesJson = #"{"images":[{"imageUrl":"https://google-hit.example.com/furina_g.png","thumbnailUrl":"https://encrypted-tbn0.gstatic.com/images?q=tbn:g1","title":"Google Hit","link":"https://example.com/g","imageWidth":1200,"imageHeight":1600}]}"#
        let serperSearchJson = #"{"organic":[{"title":"Google Web Hit","link":"https://example.com/google-guide","snippet":"Official guide snippet"}]}"#

        let transport = RecordingTransport { req in
            let url = req.url?.absoluteString ?? ""
            if url.contains("www.bing.com/images/async") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(bingGlobal.utf8))
            }
            if url.contains("duckduckgo.com/?q=") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(ddgHtml.utf8))
            }
            if url.contains("duckduckgo.com/i.js") && url.contains("vqd=4-1234567890abcdef") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(ddgJson.utf8))
            }
            if url.contains("wikipedia.org/w/api.php") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(wikiJson.utf8))
            }
            if url.contains("commons.wikimedia.org/w/api.php") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(commonsJson.utf8))
            }
            if url.contains("api.openverse.org/v1/images") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(openverseJson.utf8))
            }
            if url.contains("api.bgm.tv/v0/search/characters") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(bgmJson.utf8))
            }
            if url.contains("api.jikan.moe/v4/characters") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(jikanJson.utf8))
            }
            if url.contains("google.serper.dev/images") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(serperImagesJson.utf8))
            }
            if url.contains("google.serper.dev/search") {
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(serperSearchJson.utf8))
            }
            return ToolHttpResponse(statusCode: 404, headers: [:], data: Data())
        }

        let service = ToolSearchFetchService(
            keyPool: pool,
            transport: transport,
            overseasConfigProvider: { .init(overseasEnabled: true, serperApiKey: "serper-live-key-999") }
        )
        let imgReq = try makeJSON(["mode": "text_to_image", "query": "芙宁娜 立绘", "overseas": true])
        let imgResp = await service.handleSearch(reqBody: imgReq)
        XCTAssertEqual(imgResp.0, "200 OK")
        let imgJson = try decodeJSON(imgResp.1)
        XCTAssertEqual(imgJson["ok"] as? Bool, true)
        let meta = try XCTUnwrap(imgJson["meta"] as? [String: Any])
        XCTAssertEqual(meta["overseasEnabled"] as? Bool, true)
        let providers = Set(try XCTUnwrap(meta["imageProviders"] as? [String]))
        for expected in ["bing-global", "duckduckgo", "wikipedia", "wikimedia", "openverse", "bangumi", "jikan", "google-serper"] {
            XCTAssertTrue(providers.contains(expected), "expected provider \(expected) in \(providers)")
        }
        XCTAssertTrue((transport.headers(matching: "api.bgm.tv")?["User-Agent"] ?? "").contains("QibanCompanion/1.0"))
        XCTAssertEqual(transport.headers(matching: "google.serper.dev/images")?["X-API-KEY"], "serper-live-key-999")

        // Text mode with overseas=true hits Wikipedia + Serper /search
        let textReq = try makeJSON(["mode": "text", "query": "Furina", "overseas": true])
        let textResp = await service.handleSearch(reqBody: textReq)
        let textJson = try decodeJSON(textResp.1)
        let textResults = try XCTUnwrap(textJson["results"] as? [[String: Any]])
        XCTAssertTrue(textResults.contains(where: { ($0["siteName"] as? String) == "Google" }))
        XCTAssertTrue(textResults.contains(where: { ($0["url"] as? String)?.contains("wikipedia.org") == true }))

        // Without Serper key, Serper is skipped cleanly with zero calls
        let noKeyTransport = RecordingTransport { _ in ToolHttpResponse(statusCode: 404, headers: [:], data: Data()) }
        let noKeySvc = ToolSearchFetchService(
            keyPool: pool,
            transport: noKeyTransport,
            overseasConfigProvider: { .init(overseasEnabled: true, serperApiKey: "") }
        )
        _ = await noKeySvc.handleSearch(reqBody: try makeJSON(["mode": "text_to_image", "query": "Furina", "overseas": true]))
        XCTAssertFalse(noKeyTransport.recordedUrls().contains(where: { $0.contains("google.serper.dev") }))
    }

    func testMediaCacheFallsBackToThumbnailOn403AndVaultProtectsSerperKey() async throws {
        // 1. Vault tokenization & plaintext detection for search.serperApiKey inside fritia_tool_config
        var vaultMem: [String: Data] = [:]
        let rawToolCfg = #"{"overseasSearch":true,"search":{"serperApiKey":"serper-secret-xyz"}}"#
        XCTAssertTrue(ChatModuleVault.hasPlaintextSecret(rawToolCfg, key: "fritia_tool_config"))
        let protected = try ChatModuleVault.protect(rawToolCfg, key: "fritia_tool_config") { id, data in
            vaultMem[id] = data
        }
        XCTAssertFalse(protected.contains("serper-secret-xyz"))
        XCTAssertTrue(protected.contains("qiban-vault:"))
        XCTAssertFalse(ChatModuleVault.hasPlaintextSecret(protected, key: "fritia_tool_config"))

        let loadedCfg = ToolOverseasSearchService.loadConfig(
            stateReader: { $0 == "fritia_tool_config" ? protected : nil },
            vaultResolver: { token, url in
                XCTAssertEqual(url.host, "google.serper.dev")
                let id = String(token.dropFirst("qiban-vault:".count))
                let data = try XCTUnwrap(vaultMem[id])
                let obj = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: String])
                return obj["value"] ?? ""
            }
        )
        XCTAssertTrue(loadedCfg.overseasEnabled)
        XCTAssertEqual(loadedCfg.serperApiKey, "serper-secret-xyz")

        // 2. Anti-403 dual-insurance fallback: original URL returns 403 -> downloads thumbnailUrl & verifies magic bytes
        let dir = try makeTempDir("qiban-w4e-cache")
        defer { try? FileManager.default.removeItem(at: dir) }
        let png = makeFakePNG(size: 128)
        let transport = RecordingTransport { req in
            let url = req.url?.absoluteString ?? ""
            if url == "https://hotlink-blocked.example.com/orig.png" {
                return ToolHttpResponse(statusCode: 403, headers: ["content-type": "text/html"], data: Data("Forbidden".utf8))
            }
            if url == "https://tse1.mm.bing.net/th?id=OIP.safe_thumb" {
                return ToolHttpResponse(statusCode: 200, headers: ["content-type": "image/png"], data: png)
            }
            return ToolHttpResponse(statusCode: 404, headers: [:], data: Data())
        }
        let cache = ToolMediaCacheStore(directory: dir)
        let router = ToolProxyRouter(keyPool: ToolKeyPool(), transport: transport, mediaCacheStore: cache)
        let registeredId = router.searchFetchService.candidates.register(ToolImageHit(
            url: "https://hotlink-blocked.example.com/orig.png",
            thumbnailUrl: "https://tse1.mm.bing.net/th?id=OIP.safe_thumb",
            title: "Protected Art",
            sourceUrl: "https://example.com",
            width: 800,
            height: 800,
            rerankScore: 2.8,
            authority: 4
        ))

        let cacheResp = await router.handlePost(relative: "api/tools/media-cache", reqBody: try makeJSON(["id": registeredId]))
        let unwrapped = try XCTUnwrap(cacheResp)
        XCTAssertEqual(unwrapped.0, "200 OK")
        let cacheJson = try decodeJSON(unwrapped.1)
        XCTAssertEqual(cacheJson["ok"] as? Bool, true)
        XCTAssertEqual(cacheJson["fallbackUsed"] as? Bool, true)
        XCTAssertEqual(cacheJson["mime"] as? String, "image/png")

        let stored = try XCTUnwrap(cache.readCachedImage(id: registeredId))
        XCTAssertEqual(stored.data, png)
    }
}

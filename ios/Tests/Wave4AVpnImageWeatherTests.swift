import Foundation
import XCTest
@testable import QibanCompanion

final class Wave4AVpnImageWeatherTests: XCTestCase {
    private final class MockTransport: ToolHttpTransport, @unchecked Sendable {
        private let handler: @Sendable (URLRequest) -> ToolHttpResponse

        init(handler: @escaping @Sendable (URLRequest) -> ToolHttpResponse) {
            self.handler = handler
        }

        func send(_ request: URLRequest, maxBytes: Int) async throws -> ToolHttpResponse {
            handler(request)
        }
    }

    private func makeJSON(_ obj: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }

    private func decodeJSON(_ data: Data) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    func testFakeIpAllowedForPublicDomainButBlockedForDirectIpLiteralAndPrivateDns() {
        // Direct Fake-IP literal must remain strictly blocked.
        if case .success = ToolUrlGuard.validatePublicHttpURL("http://198.18.0.1/secret") {
            XCTFail("Direct 198.18.0.1 literal must be blocked")
        }
        let directCheck = ToolUrlGuard.validateResolvedIpBytes(
            host: "198.18.0.1",
            ipv4List: [[198, 18, 0, 1]],
            ipv6List: []
        )
        XCTAssertNotNil(directCheck.blockedReason)
        XCTAssertFalse(directCheck.fakeIpBypass)

        // Valid public domain resolved to Shadowrocket / Clash Fake-IP (198.18.0.0/15) must pass with fakeIpBypass=true.
        let fakeIpDomain = ToolUrlGuard.validateResolvedIpBytes(
            host: "api.deepseek.com",
            ipv4List: [[198, 18, 0, 23]],
            ipv6List: []
        )
        XCTAssertNil(fakeIpDomain.blockedReason)
        XCTAssertTrue(fakeIpDomain.fakeIpBypass)

        // Real private/loopback DNS rebinding must remain strictly blocked.
        for priv: [UInt8] in [[127, 0, 0, 1], [10, 0, 0, 5], [172, 16, 0, 2], [192, 168, 1, 1], [169, 254, 169, 254]] {
            let check = ToolUrlGuard.validateResolvedIpBytes(host: "evil.example.com", ipv4List: [priv], ipv6List: [])
            XCTAssertNotNil(check.blockedReason, "Private resolved IP \(priv) must be blocked")
            XCTAssertFalse(check.fakeIpBypass)
        }
    }

    func testHttp200MalformedHtmlAndBusinessErrorEmitReadableDiagnosticAndFailover() async throws {
        let pool = ToolKeyPool(slots: [
            ToolKeySlot(slotId: "primary", apiKey: "sk-ds-primary-1111"),
            ToolKeySlot(slotId: "backup-1", apiKey: "sk-ds-backup-2222")
        ])

        // 1. Primary returns HTTP 200 HTML challenge -> automatically fails over to backup-1 which succeeds.
        let failoverTransport = MockTransport { req in
            let auth = req.value(forHTTPHeaderField: "Authorization") ?? ""
            if auth.contains("sk-ds-primary-1111") {
                return ToolHttpResponse(
                    statusCode: 200,
                    headers: ["content-type": "text/html; charset=utf-8"],
                    data: Data("<html><body>VPN Proxy Challenge Page</body></html>".utf8)
                )
            }
            let ok = #"{"results":[{"title":"Recovered","url":"https://example.org/ok","summary":"fine","rerank_score":2.2,"authority":4}]}"#
            return ToolHttpResponse(
                statusCode: 200,
                headers: ["content-type": "application/json", "x-qiban-fakeip-bypass": "1"],
                data: Data(ok.utf8)
            )
        }
        let service1 = ToolSearchFetchService(keyPool: pool, transport: failoverTransport)
        let res1 = await service1.handleSearch(reqBody: try makeJSON(["mode": "text", "query": "test"]))
        let json1 = try decodeJSON(res1.1)
        XCTAssertEqual(json1["ok"] as? Bool, true)
        let meta1 = try XCTUnwrap(json1["meta"] as? [String: Any])
        XCTAssertEqual(meta1["fakeIpBypass"] as? Bool, true)

        // 2. All slots return HTTP 200 HTML -> error includes contentType & snippet, never bare "HTTP 200".
        let alwaysHtmlTransport = MockTransport { _ in
            ToolHttpResponse(
                statusCode: 200,
                headers: ["content-type": "text/html; charset=utf-8"],
                data: Data("<html><body>Blocked by edge gateway</body></html>".utf8)
            )
        }
        let service2 = ToolSearchFetchService(keyPool: pool, transport: alwaysHtmlTransport)
        let res2 = await service2.handleSearch(reqBody: try makeJSON(["mode": "text", "query": "test"]))
        let json2 = try decodeJSON(res2.1)
        XCTAssertEqual(json2["ok"] as? Bool, false)
        let errText = try XCTUnwrap(json2["error"] as? String)
        XCTAssertTrue(errText.contains("contentType=text/html"))
        XCTAssertTrue(errText.contains("Blocked by edge gateway"))
    }

    func testFetchExtractsWikiMarkdownPortraitsAndFiltersSmallIcons() async throws {
        let pool = ToolKeyPool(slots: [ToolKeySlot(slotId: "primary", apiKey: "sk-ds-primary-1111")])
        let wikiMd = """
        # 角色档案
        ![小图标](https://patchwiki.biligame.com/images/icon_16px-star.png)
        ![徽章](https://patchwiki.biligame.com/images/logo.svg)
        ![恩雅立绘](https://patchwiki.biligame.com/images/snowbreak/enya_portrait_full.png)
        ![技能图](https://static.wikia.nocookie.net/game/images/katya_cg.webp)
        """
        let transport = MockTransport { _ in
            let body: [String: Any] = ["title": "角色图鉴", "markdown": wikiMd, "site_name": "BWiki"]
            let data = (try? JSONSerialization.data(withJSONObject: body)) ?? Data()
            return ToolHttpResponse(statusCode: 200, headers: ["content-type": "application/json"], data: data)
        }
        let service = ToolSearchFetchService(keyPool: pool, transport: transport)
        let res = await service.handleFetch(reqBody: try makeJSON(["urls": ["https://wiki.biligame.com/char/enya"]]))
        let json = try decodeJSON(res.1)
        XCTAssertEqual(json["ok"] as? Bool, true)
        let imgs = try XCTUnwrap(json["images"] as? [[String: Any]])
        XCTAssertEqual(imgs.count, 2)
        let id1 = try XCTUnwrap(imgs[0]["id"] as? String)
        XCTAssertTrue(id1.hasPrefix("img_"))
        XCTAssertEqual(service.resolveCandidate(id: id1)?.url, "https://patchwiki.biligame.com/images/snowbreak/enya_portrait_full.png")
    }

    func testChineseCountyGeocodingFallbackResolvesWeihaiRongcheng() async throws {
        let candidates = ToolWeatherGeoHelper.buildGeocodeCandidates("威海荣成")
        XCTAssertTrue(candidates.contains(where: { $0.query == "威海荣成" && !$0.isPrefectureFallback }))
        XCTAssertTrue(candidates.contains(where: { $0.query == "荣成市" && !$0.isPrefectureFallback }))
        XCTAssertTrue(candidates.contains(where: { $0.query == "威海" && $0.isPrefectureFallback }))

        // Simulate Open-Meteo only matching "荣成市" (failing on "威海荣成").
        let transport = MockTransport { req in
            let url = req.url?.absoluteString ?? ""
            if url.contains("geocoding-api.open-meteo.com") {
                if url.contains("%E8%8D%A3%E6%88%90%E5%B8%82") {
                    let geo = #"{"results":[{"name":"荣成市","admin1":"山东省","country":"中国","latitude":37.16,"longitude":122.42,"timezone":"Asia/Shanghai"}]}"#
                    return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(geo.utf8))
                }
                return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(#"{"results":[]}"#.utf8))
            }
            let om = #"{"timezone":"Asia/Shanghai","current":{"time":"2026-12-29T22:30","temperature_2m":3.5,"apparent_temperature":0.2,"relative_humidity_2m":68,"wind_speed_10m":18.0,"weather_code":1,"is_day":0},"hourly":{"time":["2026-12-29T22:00"],"temperature_2m":[3.5],"precipitation_probability":[10],"weather_code":[1]},"daily":{"time":["2026-12-29"],"weather_code":[1],"temperature_2m_max":[5.0],"temperature_2m_min":[-1.0],"precipitation_probability_max":[10],"uv_index_max":[2.0]}}"#
            return ToolHttpResponse(statusCode: 200, headers: [:], data: Data(om.utf8))
        }
        let weather = ToolWeatherService(transport: transport, locationProvider: { nil })
        let res = await weather.handleWeather(reqBody: try makeJSON(["city": "威海荣成", "days": 3]))
        XCTAssertEqual(res.0, "200 OK")
        let json = try decodeJSON(res.1)
        let loc = try XCTUnwrap(json["location"] as? [String: Any])
        XCTAssertEqual(loc["name"] as? String, "荣成市")
    }
}

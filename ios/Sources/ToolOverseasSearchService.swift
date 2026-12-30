import Foundation

/// Domestic VPN-free Bing image fallback + optional overseas multi-engine search & image fan-out
/// (Bing Global, DuckDuckGo Images, optional Google via Serper.dev, Wikipedia/Wikimedia, Openverse,
/// Bangumi, Jikan). Strictly respects `overseas=false` (zero overseas network traffic).
final class ToolOverseasSearchService: @unchecked Sendable {
    struct OverseasConfig: Sendable {
        let overseasEnabled: Bool
        let serperApiKey: String

        static let disabled = OverseasConfig(overseasEnabled: false, serperApiKey: "")
    }

    struct SupplementOutcome: Sendable {
        let results: [ToolSearchHit]
        let images: [ToolImageHit]
        let imageProviders: [String]
        let overseasEnabled: Bool
    }

    typealias ConfigProvider = @Sendable () -> OverseasConfig
    private typealias ProviderBatch = ToolOpenMediaProviders.ProviderBatch

    static let serperSearchURL = URL(string: "https://google.serper.dev/search")!
    static let serperImagesURL = URL(string: "https://google.serper.dev/images")!

    private let transport: ToolHttpTransport
    private let configProvider: ConfigProvider

    init(
        transport: ToolHttpTransport,
        configProvider: @escaping ConfigProvider = { .disabled }
    ) {
        self.transport = transport
        self.configProvider = configProvider
    }

    static func loadConfig(
        stateReader: (String) -> String?,
        vaultResolver: ((String, URL) throws -> String)? = nil
    ) -> OverseasConfig {
        guard let raw = stateReader("fritia_tool_config"),
              !raw.isEmpty,
              let obj = (try? JSONSerialization.jsonObject(with: Data(raw.utf8))) as? [String: Any] else {
            return .disabled
        }
        let searchObj = obj["search"] as? [String: Any]
        let overseas = (obj["overseasSearch"] as? Bool)
            ?? (searchObj?["overseasSearch"] as? Bool)
            ?? false
        let rawKey = (searchObj?["serperApiKey"] as? String
            ?? searchObj?["serper_api_key"] as? String
            ?? obj["serperApiKey"] as? String
            ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        var resolvedKey = ""
        if !rawKey.isEmpty {
            if rawKey.hasPrefix("qiban-vault:") {
                let resolver = vaultResolver ?? { token, url in
                    let headers = try ChatModuleVault.headers(["X-API-KEY": token], url: url)
                    return headers["X-API-KEY"] ?? ""
                }
                resolvedKey = (try? resolver(rawKey, serperSearchURL))?
                    .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            } else {
                resolvedKey = rawKey
            }
        }
        return OverseasConfig(overseasEnabled: overseas, serperApiKey: resolvedKey)
    }

    func resolveOverseasEnabled(requestFlag: Bool?) -> Bool {
        requestFlag ?? configProvider().overseasEnabled
    }

    func supplement(spec: ToolSearchRequestSpec, deepSeekImageCount: Int) async -> SupplementOutcome {
        let config = configProvider()
        let overseas = spec.overseas ?? config.overseasEnabled
        let query = spec.queries.first(where: { !$0.isEmpty }) ?? ""
        guard !query.isEmpty, spec.mode != "image_to_image" else {
            return SupplementOutcome(results: [], images: [], imageProviders: [], overseasEnabled: overseas)
        }

        if !overseas {
            guard spec.mode == "text_to_image", deepSeekImageCount < 3 else {
                return SupplementOutcome(results: [], images: [], imageProviders: [], overseasEnabled: false)
            }
            let cn = await queryBingImages(host: "cn.bing.com", providerName: "bing-cn", query: query)
            return SupplementOutcome(
                results: [],
                images: cn.images,
                imageProviders: cn.images.isEmpty ? [] : [cn.provider],
                overseasEnabled: false
            )
        }

        let isImageMode = spec.mode == "text_to_image"
        let serperKey = config.serperApiKey
        let wantAcg = isImageMode && ToolOpenMediaProviders.shouldQueryAcg(query)
        var batches: [ProviderBatch] = []

        await withTaskGroup(of: ProviderBatch.self) { group in
            if isImageMode {
                group.addTask { [self] in await self.queryBingImages(host: "www.bing.com", providerName: "bing-global", query: query) }
                group.addTask { [self] in await self.queryDuckDuckGoImages(query: query) }
                group.addTask { [transport] in await ToolOpenMediaProviders.queryWikipedia(query: query, transport: transport) }
                group.addTask { [transport] in await ToolOpenMediaProviders.queryWikimediaCommons(query: query, transport: transport) }
                group.addTask { [transport] in await ToolOpenMediaProviders.queryOpenverse(query: query, transport: transport) }
                if wantAcg {
                    group.addTask { [transport] in await ToolOpenMediaProviders.queryBangumiCharacters(query: query, transport: transport) }
                    group.addTask { [transport] in await ToolOpenMediaProviders.queryJikanCharacters(query: query, transport: transport) }
                }
                if !serperKey.isEmpty {
                    group.addTask { [self] in await self.querySerperImages(query: query, apiKey: serperKey) }
                }
            } else {
                group.addTask { [transport] in await ToolOpenMediaProviders.queryWikipedia(query: query, transport: transport) }
                if !serperKey.isEmpty {
                    group.addTask { [self] in await self.querySerperSearch(query: query, apiKey: serperKey) }
                }
            }
            for await batch in group {
                batches.append(batch)
            }
        }

        var mergedResults: [ToolSearchHit] = []
        var mergedImages: [ToolImageHit] = []
        var hitProviders: [String] = []
        for batch in batches.sorted(by: { $0.provider < $1.provider }) {
            mergedResults.append(contentsOf: batch.results)
            if !batch.images.isEmpty {
                mergedImages.append(contentsOf: batch.images)
                if !hitProviders.contains(batch.provider) {
                    hitProviders.append(batch.provider)
                }
            }
        }
        return SupplementOutcome(
            results: mergedResults,
            images: mergedImages,
            imageProviders: hitProviders,
            overseasEnabled: true
        )
    }

    private func queryBingImages(host: String, providerName: String, query: String) async -> ProviderBatch {
        let enc = ToolSearchFetchHelpers.percentEncodeQuery(query)
        let urlStr = "https://\(host)/images/async?q=\(enc)&first=1&count=12&mmasync=1"
        guard let data = await ToolOpenMediaProviders.sendRequest(
            urlString: urlStr,
            headers: [
                "User-Agent": ToolSearchFetchHelpers.desktopUserAgent,
                "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
                "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"
            ],
            transport: transport
        ) else {
            return .empty(providerName)
        }
        let html = String(decoding: data, as: UTF8.self)
        let hits = Self.parseBingAsyncHtml(html, baseScore: host == "www.bing.com" ? 2.9 : 2.5)
        return ProviderBatch(provider: providerName, results: [], images: hits)
    }

    static func parseBingAsyncHtml(_ html: String, baseScore: Double = 2.6) -> [ToolImageHit] {
        guard !html.isEmpty,
              let regex = try? NSRegularExpression(pattern: #"m="(\{[^"]+\})""#, options: []) else {
            return []
        }
        let ns = html as NSString
        var out: [ToolImageHit] = []
        var seen = Set<String>()
        for match in regex.matches(in: html, options: [], range: NSRange(location: 0, length: ns.length)) {
            guard match.numberOfRanges >= 2 else { continue }
            let rawJson = ToolSearchFetchHelpers.unescapeHtmlEntities(ns.substring(with: match.range(at: 1)))
            guard let obj = (try? JSONSerialization.jsonObject(with: Data(rawJson.utf8))) as? [String: Any] else {
                continue
            }
            let murl = (obj["murl"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !murl.isEmpty, seen.insert(murl).inserted else { continue }
            if let hit = ToolOpenMediaProviders.makeImageHit(
                url: murl,
                thumb: obj["turl"] as? String ?? "",
                title: obj["t"] as? String ?? obj["desc"] as? String ?? "",
                sourceUrl: obj["purl"] as? String ?? "",
                width: ToolSearchFetchCodec.extractInt(obj["mw"] ?? obj["w"]) ?? 0,
                height: ToolSearchFetchCodec.extractInt(obj["mh"] ?? obj["h"]) ?? 0,
                score: baseScore,
                authority: 4
            ) {
                out.append(hit)
                if out.count >= 10 { break }
            }
        }
        return out
    }

    private func queryDuckDuckGoImages(query: String) async -> ProviderBatch {
        let enc = ToolSearchFetchHelpers.percentEncodeQuery(query)
        guard let pageData = await ToolOpenMediaProviders.sendRequest(
            urlString: "https://duckduckgo.com/?q=\(enc)&iax=images&ia=images",
            headers: [
                "User-Agent": ToolSearchFetchHelpers.desktopUserAgent,
                "Accept": "text/html,*/*;q=0.8"
            ],
            transport: transport
        ), let vqd = Self.extractDuckDuckGoVqd(String(decoding: pageData, as: UTF8.self)) else {
            return .empty("duckduckgo")
        }
        let apiStr = "https://duckduckgo.com/i.js?l=wt-wt&o=json&q=\(enc)&vqd=\(ToolSearchFetchHelpers.percentEncodeQuery(vqd))&p=1"
        guard let apiData = await ToolOpenMediaProviders.sendRequest(
            urlString: apiStr,
            headers: [
                "User-Agent": ToolSearchFetchHelpers.desktopUserAgent,
                "Accept": "application/json",
                "Referer": "https://duckduckgo.com/"
            ],
            transport: transport
        ), let root = (try? JSONSerialization.jsonObject(with: apiData)) as? [String: Any],
           let rows = root["results"] as? [[String: Any]] else {
            return .empty("duckduckgo")
        }
        let out = rows.prefix(10).compactMap { row in
            ToolOpenMediaProviders.makeImageHit(
                url: row["image"] as? String ?? "",
                thumb: row["thumbnail"] as? String ?? "",
                title: row["title"] as? String ?? "",
                sourceUrl: row["url"] as? String ?? "",
                width: ToolSearchFetchCodec.extractInt(row["width"]) ?? 0,
                height: ToolSearchFetchCodec.extractInt(row["height"]) ?? 0,
                score: 2.95,
                authority: 4
            )
        }
        return ProviderBatch(provider: "duckduckgo", results: [], images: out)
    }

    static func extractDuckDuckGoVqd(_ html: String) -> String? {
        guard let re = try? NSRegularExpression(pattern: #"vqd\s*[:=]\s*['"]?([0-9A-Za-z_-]{8,96})['"]?"#) else {
            return nil
        }
        let ns = html as NSString
        guard let m = re.firstMatch(in: html, options: [], range: NSRange(location: 0, length: ns.length)),
              m.numberOfRanges >= 2 else { return nil }
        return ns.substring(with: m.range(at: 1))
    }

    private func querySerperSearch(query: String, apiKey: String) async -> ProviderBatch {
        guard let data = await postSerper(url: Self.serperSearchURL, query: query, apiKey: apiKey),
              let root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let organic = root["organic"] as? [[String: Any]] else {
            return .empty("google-serper")
        }
        var results: [ToolSearchHit] = []
        for row in organic.prefix(8) {
            let link = (row["link"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !link.isEmpty, case .success = ToolUrlGuard.validatePublicHttpURL(link) else { continue }
            results.append(ToolSearchHit(
                title: String(ToolSearchFetchCodec.cleanInlineText(row["title"] as? String ?? link).prefix(200)),
                url: link,
                summary: String(ToolSearchFetchCodec.cleanInlineText(row["snippet"] as? String ?? "").prefix(800)),
                siteName: "Google",
                rerankScore: 3.1,
                authority: 5,
                query: query
            ))
        }
        return ProviderBatch(provider: "google-serper", results: results, images: [])
    }

    private func querySerperImages(query: String, apiKey: String) async -> ProviderBatch {
        guard let data = await postSerper(url: Self.serperImagesURL, query: query, apiKey: apiKey),
              let root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let rows = root["images"] as? [[String: Any]] else {
            return .empty("google-serper")
        }
        let images = rows.prefix(10).compactMap { row in
            ToolOpenMediaProviders.makeImageHit(
                url: row["imageUrl"] as? String ?? "",
                thumb: row["thumbnailUrl"] as? String ?? "",
                title: row["title"] as? String ?? "",
                sourceUrl: row["link"] as? String ?? "",
                width: ToolSearchFetchCodec.extractInt(row["imageWidth"]) ?? 0,
                height: ToolSearchFetchCodec.extractInt(row["imageHeight"]) ?? 0,
                score: 3.25,
                authority: 5
            )
        }
        return ProviderBatch(provider: "google-serper", results: [], images: images)
    }

    private func postSerper(url: URL, query: String, apiKey: String) async -> Data? {
        guard !apiKey.isEmpty,
              let body = try? JSONSerialization.data(withJSONObject: ["q": query, "num": 10], options: [.sortedKeys]) else {
            return nil
        }
        return await ToolOpenMediaProviders.sendRequest(
            urlString: url.absoluteString,
            method: "POST",
            headers: [
                "Content-Type": "application/json",
                "Accept": "application/json",
                "X-API-KEY": apiKey
            ],
            body: body,
            transport: transport
        )
    }
}

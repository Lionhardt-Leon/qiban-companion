import Foundation

/// Keyless official JSON API providers for overseas encyclopedia, CC photography,
/// and ACG / game character artwork (Wikipedia, Wikimedia Commons, Openverse, Bangumi, Jikan).
/// Every outbound URL passes `ToolUrlGuard.validatePublicHttpURL` with a 5s timeout.
enum ToolOpenMediaProviders {
    static let qibanUserAgent = "QibanCompanion/1.0 (https://github.com/Lionhardt-Leon/qiban-companion)"
    static let providerTimeoutSeconds: TimeInterval = 5.0
    static let maxResponseBytes = 524_288

    struct ProviderBatch: Sendable {
        let provider: String
        let results: [ToolSearchHit]
        let images: [ToolImageHit]

        static func empty(_ provider: String) -> ProviderBatch {
            ProviderBatch(provider: provider, results: [], images: [])
        }
    }

    private static let acgPositiveTokens: [String] = [
        "立绘", "角色", "人物", "图鉴", "干员", "队员", "原画", "皮肤", "设定图", "二次元",
        "动漫", "番剧", "手游", "攻略", "配队", "强度", "技能", "原神", "星铁", "崩坏",
        "鸣潮", "尘白", "明日方舟", "绝区零", "碧蓝", "少女前线", "重返未来", "战双",
        "蔚蓝档案", "赛马娘", "恋与", "无限暖暖", "character", "portrait", "anime",
        "manga", "waifu", "genshin", "honkai", "arknights", "snowbreak", "fgo", "fate"
    ]

    private static let acgNegativeTokens: [String] = [
        "天气", "气温", "汇率", "股价", "财报", "财年", "营收", "利润", "论文", "代码",
        "报错", "架构图", "流程图", "地图", "交通", "航班", "食谱", "菜谱", "医学",
        "weather", "stock", "earnings", "revenue", "forecast", "architecture", "benchmark"
    ]

    private static let acgStripSuffixes: [String] = [
        "高清立绘", "全身立绘", "角色立绘", "立绘", "图鉴", "原画", "壁纸", "皮肤",
        "设定图", "角色", "人物", "高清", "图片", "portrait", "artwork", "wallpaper",
        "character", "official art"
    ]

    static func shouldQueryAcg(_ query: String) -> Bool {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return false }
        let lower = trimmed.lowercased()
        if acgNegativeTokens.contains(where: { lower.contains($0) }) {
            return false
        }
        if acgPositiveTokens.contains(where: { lower.contains($0) }) {
            return true
        }
        return trimmed.count <= 20 && !trimmed.contains("http")
    }

    static func cleanCharacterKeyword(_ query: String) -> String {
        var cleaned = query.trimmingCharacters(in: .whitespacesAndNewlines)
        for token in acgStripSuffixes {
            cleaned = cleaned.replacingOccurrences(of: token, with: " ", options: .caseInsensitive)
        }
        cleaned = cleaned.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return cleaned.isEmpty ? query.trimmingCharacters(in: .whitespacesAndNewlines) : cleaned
    }

    static func makeImageHit(
        url rawUrl: String,
        thumb rawThumb: String,
        title: String,
        sourceUrl: String,
        width: Int = 0,
        height: Int = 0,
        score: Double = 2.5,
        authority: Int = 4,
        filterNoise: Bool = true
    ) -> ToolImageHit? {
        let primary = rawUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !primary.isEmpty,
              case .success = ToolUrlGuard.validatePublicHttpURL(primary) else {
            return nil
        }
        let cleanTitle = String(ToolSearchFetchCodec.cleanInlineText(title).prefix(160))
        if filterNoise && ToolSearchFetchHelpers.isNoisyImageCandidate(url: primary, alt: cleanTitle) {
            return nil
        }
        let thumb = rawThumb.trimmingCharacters(in: .whitespacesAndNewlines)
        let safeThumb: String
        if !thumb.isEmpty, case .success = ToolUrlGuard.validatePublicHttpURL(thumb) {
            safeThumb = thumb
        } else {
            safeThumb = primary
        }
        return ToolImageHit(
            url: primary, thumbnailUrl: safeThumb, title: cleanTitle,
            sourceUrl: sourceUrl.trimmingCharacters(in: .whitespacesAndNewlines),
            width: max(0, width), height: max(0, height), rerankScore: score, authority: authority
        )
    }

    static func sendRequest(
        urlString: String,
        method: String = "GET",
        headers: [String: String] = [:],
        body: Data? = nil,
        transport: ToolHttpTransport
    ) async -> Data? {
        guard case .success(let validUrl) = ToolUrlGuard.validatePublicHttpURL(urlString) else {
            return nil
        }
        var req = URLRequest(url: validUrl)
        req.httpMethod = method
        req.timeoutInterval = providerTimeoutSeconds
        for (k, v) in headers { req.setValue(v, forHTTPHeaderField: k) }
        req.httpBody = body
        guard let resp = try? await transport.send(req, maxBytes: maxResponseBytes),
              (200..<300).contains(resp.statusCode) else {
            return nil
        }
        return resp.data
    }

    static func queryWikipedia(query: String, transport: ToolHttpTransport) async -> ProviderBatch {
        let zhBatch = await queryWikipediaHost(host: "zh.wikipedia.org", query: query, transport: transport)
        if zhBatch.results.count >= 2 && !zhBatch.images.isEmpty {
            return zhBatch
        }
        let enBatch = await queryWikipediaHost(host: "en.wikipedia.org", query: query, transport: transport)
        return ProviderBatch(
            provider: "wikipedia",
            results: zhBatch.results + enBatch.results,
            images: zhBatch.images + enBatch.images
        )
    }

    private static func queryWikipediaHost(
        host: String,
        query: String,
        transport: ToolHttpTransport
    ) async -> ProviderBatch {
        let enc = ToolSearchFetchHelpers.percentEncodeQuery(query)
        let urlStr = "https://\(host)/w/api.php?action=query&format=json"
            + "&generator=search&gsrsearch=\(enc)&gsrlimit=5"
            + "&prop=extracts%7Cpageimages%7Cinfo&exintro=1&explaintext=1&exchars=320"
            + "&piprop=original%7Cthumbnail&pithumbsize=800&inprop=url"
        guard let data = await fetchJson(urlStr, transport: transport),
              let root = decodeObj(data),
              let pages = (root["query"] as? [String: Any])?["pages"] as? [String: Any] else {
            return .empty("wikipedia")
        }
        var results: [ToolSearchHit] = []
        var images: [ToolImageHit] = []
        let sortedPages = pages.values.compactMap { $0 as? [String: Any] }.sorted {
            (ToolSearchFetchCodec.extractInt($0["index"]) ?? 99)
                < (ToolSearchFetchCodec.extractInt($1["index"]) ?? 99)
        }
        for page in sortedPages {
            let title = ToolSearchFetchCodec.cleanInlineText(page["title"] as? String ?? "")
            let fullUrl = (page["fullurl"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let extract = ToolSearchFetchCodec.cleanInlineText(page["extract"] as? String ?? "")
            if !fullUrl.isEmpty, case .success = ToolUrlGuard.validatePublicHttpURL(fullUrl) {
                results.append(ToolSearchHit(
                    title: String((title.isEmpty ? fullUrl : title).prefix(200)),
                    url: fullUrl, summary: String(extract.prefix(600)),
                    siteName: host == "zh.wikipedia.org" ? "维基百科" : "Wikipedia",
                    rerankScore: 2.6, authority: 5, query: query
                ))
            }
            let origObj = page["original"] as? [String: Any]
            let thumbObj = page["thumbnail"] as? [String: Any]
            let origUrl = origObj?["source"] as? String ?? ""
            let thumbUrl = thumbObj?["source"] as? String ?? ""
            if let hit = makeImageHit(
                url: origUrl.isEmpty ? thumbUrl : origUrl,
                thumb: thumbUrl,
                title: title,
                sourceUrl: fullUrl,
                width: ToolSearchFetchCodec.extractInt(origObj?["width"] ?? thumbObj?["width"]) ?? 0,
                height: ToolSearchFetchCodec.extractInt(origObj?["height"] ?? thumbObj?["height"]) ?? 0,
                score: 2.7,
                authority: 5
            ) {
                images.append(hit)
            }
        }
        return ProviderBatch(provider: "wikipedia", results: results, images: images)
    }

    static func queryWikimediaCommons(query: String, transport: ToolHttpTransport) async -> ProviderBatch {
        let enc = ToolSearchFetchHelpers.percentEncodeQuery(query)
        let urlStr = "https://commons.wikimedia.org/w/api.php?action=query&format=json"
            + "&generator=search&gsrnamespace=6&gsrsearch=\(enc)&gsrlimit=6"
            + "&prop=imageinfo&iiprop=url%7Csize%7Cmime&iiurlwidth=960"
        guard let data = await fetchJson(urlStr, transport: transport),
              let root = decodeObj(data),
              let pages = (root["query"] as? [String: Any])?["pages"] as? [String: Any] else {
            return .empty("wikimedia")
        }
        var images: [ToolImageHit] = []
        for rawPage in pages.values {
            guard let page = rawPage as? [String: Any],
                  let info = (page["imageinfo"] as? [[String: Any]])?.first else { continue }
            let mime = (info["mime"] as? String ?? "").lowercased()
            if (!mime.isEmpty && !mime.hasPrefix("image/")) || mime.contains("svg") { continue }
            let title = (page["title"] as? String ?? "").replacingOccurrences(of: "File:", with: "")
            if let hit = makeImageHit(
                url: info["url"] as? String ?? "",
                thumb: info["thumburl"] as? String ?? "",
                title: title,
                sourceUrl: info["descriptionurl"] as? String ?? "",
                width: ToolSearchFetchCodec.extractInt(info["width"]) ?? 0,
                height: ToolSearchFetchCodec.extractInt(info["height"]) ?? 0,
                score: 2.5,
                authority: 5
            ) {
                images.append(hit)
            }
        }
        return ProviderBatch(provider: "wikimedia", results: [], images: images)
    }

    static func queryOpenverse(query: String, transport: ToolHttpTransport) async -> ProviderBatch {
        let urlStr = "https://api.openverse.org/v1/images/?q=\(ToolSearchFetchHelpers.percentEncodeQuery(query))&page_size=8"
        guard let data = await fetchJson(urlStr, transport: transport),
              let rows = decodeObj(data)?["results"] as? [[String: Any]] else {
            return .empty("openverse")
        }
        let images = rows.compactMap { row in
            makeImageHit(
                url: row["url"] as? String ?? "",
                thumb: row["thumbnail"] as? String ?? "",
                title: row["title"] as? String ?? "",
                sourceUrl: row["foreign_landing_url"] as? String ?? "",
                width: ToolSearchFetchCodec.extractInt(row["width"]) ?? 0,
                height: ToolSearchFetchCodec.extractInt(row["height"]) ?? 0,
                score: 2.4,
                authority: 4
            )
        }
        return ProviderBatch(provider: "openverse", results: [], images: images)
    }

    static func queryBangumiCharacters(query: String, transport: ToolHttpTransport) async -> ProviderBatch {
        let keyword = cleanCharacterKeyword(query)
        guard !keyword.isEmpty,
              let body = try? JSONSerialization.data(withJSONObject: ["keyword": keyword], options: [.sortedKeys]),
              let data = await sendRequest(
                  urlString: "https://api.bgm.tv/v0/search/characters?limit=5",
                  method: "POST",
                  headers: [
                      "Content-Type": "application/json",
                      "Accept": "application/json",
                      "User-Agent": qibanUserAgent
                  ],
                  body: body,
                  transport: transport
              ),
              let rows = decodeObj(data)?["data"] as? [[String: Any]] else {
            return .empty("bangumi")
        }
        var results: [ToolSearchHit] = []
        var images: [ToolImageHit] = []
        for row in rows.prefix(5) {
            let name = ToolSearchFetchCodec.cleanInlineText(row["name"] as? String ?? "")
            let summary = ToolSearchFetchCodec.cleanInlineText(row["summary"] as? String ?? "")
            let charId = ToolSearchFetchCodec.extractInt(row["id"]) ?? 0
            let pageUrl = charId > 0 ? "https://bgm.tv/character/\(charId)" : "https://bgm.tv"
            if !name.isEmpty && !summary.isEmpty {
                results.append(ToolSearchHit(
                    title: String(name.prefix(120)), url: pageUrl,
                    summary: String(summary.prefix(400)), siteName: "Bangumi",
                    rerankScore: 2.3, authority: 4, query: query
                ))
            }
            if let imgObj = row["images"] as? [String: Any] {
                let large = imgObj["large"] as? String ?? ""
                let medium = imgObj["medium"] as? String ?? ""
                if let hit = makeImageHit(
                    url: large.isEmpty ? medium : large,
                    thumb: medium,
                    title: name.isEmpty ? keyword : "\(name) 角色立绘",
                    sourceUrl: pageUrl,
                    score: 2.85,
                    filterNoise: false
                ) {
                    images.append(hit)
                }
            }
        }
        return ProviderBatch(provider: "bangumi", results: results, images: images)
    }

    static func queryJikanCharacters(query: String, transport: ToolHttpTransport) async -> ProviderBatch {
        let keyword = cleanCharacterKeyword(query)
        guard !keyword.isEmpty else { return .empty("jikan") }
        let urlStr = "https://api.jikan.moe/v4/characters?q=\(ToolSearchFetchHelpers.percentEncodeQuery(keyword))&limit=5"
        guard let data = await fetchJson(urlStr, transport: transport),
              let rows = decodeObj(data)?["data"] as? [[String: Any]] else {
            return .empty("jikan")
        }
        var images: [ToolImageHit] = []
        for row in rows.prefix(5) {
            let name = ToolSearchFetchCodec.cleanInlineText(row["name"] as? String ?? "")
            let imgRoot = row["images"] as? [String: Any]
            let jpgUrl = (imgRoot?["jpg"] as? [String: Any])?["image_url"] as? String ?? ""
            let webpObj = imgRoot?["webp"] as? [String: Any]
            let webpUrl = webpObj?["image_url"] as? String ?? ""
            let webpSmall = webpObj?["small_image_url"] as? String ?? webpUrl
            if let hit = makeImageHit(
                url: jpgUrl.isEmpty ? webpUrl : jpgUrl,
                thumb: webpSmall,
                title: name.isEmpty ? keyword : "\(name) (MAL)",
                sourceUrl: row["url"] as? String ?? "",
                score: 2.75,
                filterNoise: false
            ) {
                images.append(hit)
            }
        }
        return ProviderBatch(provider: "jikan", results: [], images: images)
    }

    private static func fetchJson(_ urlString: String, transport: ToolHttpTransport) async -> Data? {
        await sendRequest(
            urlString: urlString,
            headers: ["Accept": "application/json", "User-Agent": qibanUserAgent],
            transport: transport
        )
    }

    private static func decodeObj(_ data: Data) -> [String: Any]? {
        (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }
}

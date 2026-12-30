import Foundation

/// Pure request parsing, DeepSeek search/fetch JSON decoding, rerank/authority ranking
/// with non-empty floor backfill, and text/Markdown normalization helpers.
enum ToolSearchFetchCodec {
    static func parseSearchSpec(_ reqBody: Data) -> Result<ToolSearchRequestSpec, ToolRequestParseError> {
        let source = reqBody.isEmpty ? Data("{}".utf8) : reqBody
        guard let obj = (try? JSONSerialization.jsonObject(with: source)) as? [String: Any] else {
            return .failure(ToolRequestParseError(message: "invalid json body"))
        }
        let rawMode = (obj["mode"] as? String ?? "text")
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
        guard ["text", "text_to_image", "image_to_image"].contains(rawMode) else {
            return .failure(ToolRequestParseError(message: "unsupported search mode"))
        }
        let queries = extractStringList(obj, arrayKey: "queries", singleKey: "query", maxCount: 4)
        let imageUrl = firstString(obj, keys: ["imageUrl", "image_url"])
        if rawMode == "image_to_image" {
            guard !imageUrl.isEmpty else { return .failure(ToolRequestParseError(message: "image_to_image requires imageUrl")) }
            if case .failure(let err) = ToolUrlGuard.validatePublicHttpURL(imageUrl) {
                return .failure(ToolRequestParseError(message: err.localizedDescription))
            }
        } else if queries.isEmpty {
            return .failure(ToolRequestParseError(message: "missing query or queries"))
        }
        let lane = (obj["lane"] as? String) == ToolLane.laneA.rawValue ? ToolLane.laneA : ToolLane.laneB
        let count = max(1, min(20, extractInt(obj["count"]) ?? 8))
        let maxConc = max(1, min(8, extractInt(obj["maxConcurrency"]) ?? 4))
        let minRerank = extractDouble(obj["minRerankScore"]) ?? 1.5
        let minAuth = extractInt(obj["minAuthority"]) ?? 3
        let overseasFlag = obj["overseas"] as? Bool
        return .success(ToolSearchRequestSpec(
            mode: rawMode,
            queries: queries.isEmpty ? [""] : queries,
            imageUrl: imageUrl,
            count: count,
            maxConcurrency: maxConc,
            minRerankScore: minRerank,
            minAuthority: minAuth,
            lane: lane,
            sessionId: obj["sessionId"] as? String,
            overseas: overseasFlag
        ))
    }

    static func parseFetchSpec(_ reqBody: Data) -> Result<ToolFetchRequestSpec, ToolRequestParseError> {
        let source = reqBody.isEmpty ? Data("{}".utf8) : reqBody
        guard let obj = (try? JSONSerialization.jsonObject(with: source)) as? [String: Any] else {
            return .failure(ToolRequestParseError(message: "invalid json body"))
        }
        let urls = extractStringList(obj, arrayKey: "urls", singleKey: "url", maxCount: 5)
        guard !urls.isEmpty else { return .failure(ToolRequestParseError(message: "missing url or urls")) }
        let lane = (obj["lane"] as? String) == ToolLane.laneA.rawValue ? ToolLane.laneA : ToolLane.laneB
        let maxChars = max(500, min(32_000, extractInt(obj["maxChars"]) ?? 8_000))
        let maxConc = max(1, min(8, extractInt(obj["maxConcurrency"]) ?? 5))
        return .success(ToolFetchRequestSpec(
            urls: urls,
            maxChars: maxChars,
            maxConcurrency: maxConc,
            lane: lane,
            sessionId: obj["sessionId"] as? String
        ))
    }

    static func parseSearchData(_ data: Data, query: String, mode: String) -> (results: [ToolSearchHit], images: [ToolImageHit])? {
        guard let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            return nil
        }
        if ToolSearchFetchHelpers.detectBusinessError(in: parsed) != nil {
            return nil
        }
        let dataObj = (parsed["data"] as? [String: Any]) ?? parsed
        if ToolSearchFetchHelpers.detectBusinessError(in: dataObj) != nil {
            return nil
        }
        let rawRows = (dataObj["results"] as? [[String: Any]])
            ?? (dataObj["items"] as? [[String: Any]])
            ?? (dataObj["web_results"] as? [[String: Any]])
            ?? []
        let rawImgs = (dataObj["images"] as? [[String: Any]]) ?? []
        let isImageMode = mode != "text"

        var hits: [ToolSearchHit] = []
        var imgs: [ToolImageHit] = []
        for row in rawRows {
            let score = extractDouble(row["rerank_score"] ?? row["rerankScore"] ?? row["score"]) ?? 0.0
            let auth = extractInt(row["authority"] ?? row["authority_score"] ?? row["authorityScore"]) ?? 0
            let title = cleanInlineText(row["title"] as? String ?? "")
            let url = (row["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let imgUrl = firstString(row, keys: ["image_url", "imageUrl", "img_url", "pic", "cover", "thumbnail_url", "thumbnailUrl"])
            if isImageMode, !imgUrl.isEmpty, case .success = ToolUrlGuard.validatePublicHttpURL(imgUrl) {
                let thumb = firstString(row, keys: ["thumbnail_url", "thumbnailUrl", "pic", "cover"])
                imgs.append(ToolImageHit(
                    url: imgUrl,
                    thumbnailUrl: thumb.isEmpty ? imgUrl : thumb,
                    title: String(title.prefix(200)),
                    sourceUrl: url,
                    width: extractInt(row["width"]) ?? 0,
                    height: extractInt(row["height"]) ?? 0,
                    rerankScore: score,
                    authority: auth
                ))
            }
            guard !url.isEmpty, case .success = ToolUrlGuard.validatePublicHttpURL(url) else { continue }
            let summary = cleanInlineText(firstString(row, keys: ["summary", "snippet"]))
            let siteName = cleanInlineText(firstString(row, keys: ["site_name", "siteName"]))
            hits.append(ToolSearchHit(
                title: String((title.isEmpty ? url : title).prefix(200)),
                url: url,
                summary: String(summary.prefix(1_200)),
                siteName: String(siteName.prefix(80)),
                rerankScore: score,
                authority: auth,
                query: query
            ))
        }
        for row in rawImgs {
            let imgUrl = firstString(row, keys: ["image_url", "imageUrl", "img_url", "pic", "cover", "thumbnail_url", "thumbnailUrl", "url"])
            guard !imgUrl.isEmpty, case .success = ToolUrlGuard.validatePublicHttpURL(imgUrl) else { continue }
            let thumb = firstString(row, keys: ["thumbnail_url", "thumbnailUrl", "pic", "cover"])
            imgs.append(ToolImageHit(
                url: imgUrl,
                thumbnailUrl: thumb.isEmpty ? imgUrl : thumb,
                title: String(cleanInlineText(row["title"] as? String ?? "").prefix(200)),
                sourceUrl: firstString(row, keys: ["source_url", "sourceUrl", "url"]),
                width: extractInt(row["width"]) ?? 0,
                height: extractInt(row["height"]) ?? 0,
                rerankScore: extractDouble(row["rerank_score"] ?? row["rerankScore"] ?? row["score"]) ?? 0.0,
                authority: extractInt(row["authority"] ?? row["authority_score"] ?? row["authorityScore"]) ?? 0
            ))
        }
        return (hits, imgs)
    }

    static func parseFetchItem(data: Data, index: Int, url: String, maxChars: Int, slotId: String) -> ToolFetchItem? {
        guard let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            return nil
        }
        if ToolSearchFetchHelpers.detectBusinessError(in: parsed) != nil {
            return nil
        }
        let dataObj = (parsed["data"] as? [String: Any]) ?? parsed
        if ToolSearchFetchHelpers.detectBusinessError(in: dataObj) != nil {
            return nil
        }
        let rawContent = firstString(dataObj, keys: ["markdown", "content", "text"])
        let cleaned = cleanMarkdown(rawContent)
        let truncated = cleaned.count > maxChars
        let finalText = truncated ? String(cleaned.prefix(maxChars)) : cleaned
        return ToolFetchItem(
            index: index,
            url: url,
            ok: true,
            blocked: false,
            error: nil,
            title: String(cleanInlineText(dataObj["title"] as? String ?? "").prefix(240)),
            markdown: finalText,
            charCount: finalText.count,
            truncated: truncated,
            siteName: String(cleanInlineText(firstString(dataObj, keys: ["site_name", "siteName"])).prefix(80)),
            publishedAt: cleanInlineText(firstString(dataObj, keys: ["published_at", "publishedAt"])),
            slotId: slotId,
            images: []
        )
    }

    static func rankResults(
        _ items: [ToolSearchHit],
        minRerank: Double,
        minAuthority: Int,
        limit: Int
    ) -> ([ToolSearchHit], Bool) {
        rankGeneric(
            items,
            key: \.url,
            score: \.rerankScore,
            authority: \.authority,
            minRerank: minRerank,
            minAuthority: minAuthority,
            limit: limit
        )
    }

    static func rankImages(
        _ items: [ToolImageHit],
        minRerank: Double,
        minAuthority: Int,
        limit: Int
    ) -> ([ToolImageHit], Bool) {
        rankGeneric(
            items,
            key: \.url,
            score: \.rerankScore,
            authority: \.authority,
            minRerank: minRerank,
            minAuthority: minAuthority,
            limit: limit,
            floorTarget: limit
        )
    }

    private static func rankGeneric<T>(
        _ items: [T],
        key: (T) -> String,
        score: (T) -> Double,
        authority: (T) -> Int,
        minRerank: Double,
        minAuthority: Int,
        limit: Int,
        floorTarget: Int = 3
    ) -> ([T], Bool) {
        var bestByKey: [String: T] = [:]
        for item in items {
            let k = key(item)
            if let old = bestByKey[k] {
                if score(item) > score(old) || (score(item) == score(old) && authority(item) > authority(old)) {
                    bestByKey[k] = item
                }
            } else {
                bestByKey[k] = item
            }
        }
        let sorted = bestByKey.values.sorted { a, b in
            if score(a) != score(b) { return score(a) > score(b) }
            if authority(a) != authority(b) { return authority(a) > authority(b) }
            return key(a) < key(b)
        }
        let strict = sorted.filter { score($0) >= minRerank && authority($0) >= minAuthority }
        let floorCount = min(max(3, floorTarget), sorted.count)
        if strict.count >= floorCount {
            return (Array(strict.prefix(limit)), false)
        }
        var kept = strict
        var seen = Set(kept.map(key))
        for item in sorted where kept.count < floorCount {
            if seen.insert(key(item)).inserted {
                kept.append(item)
            }
        }
        return (Array(kept.prefix(limit)), kept.count > strict.count)
    }

    static func cleanInlineText(_ text: String) -> String {
        text.replacingOccurrences(of: "\r\n", with: " ")
            .replacingOccurrences(of: "\n", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func cleanMarkdown(_ raw: String) -> String {
        let normalized = raw.replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
        var lines: [String] = []
        var blankRun = 0
        for line in normalized.components(separatedBy: "\n") {
            let trimmedEnd = line.replacingOccurrences(of: #"[ \t]+$"#, with: "", options: .regularExpression)
            if trimmedEnd.trimmingCharacters(in: .whitespaces).isEmpty {
                blankRun += 1
                if blankRun <= 2 { lines.append("") }
            } else {
                blankRun = 0
                lines.append(trimmedEnd)
            }
        }
        return lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func firstString(_ dict: [String: Any], keys: [String]) -> String {
        for key in keys {
            if let s = dict[key] as? String {
                let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
                if !t.isEmpty { return t }
            }
        }
        return ""
    }

    static func extractInt(_ value: Any?) -> Int? {
        if let n = value as? Int { return n }
        if let num = value as? NSNumber { return num.intValue }
        if let s = value as? String { return Int(s.trimmingCharacters(in: .whitespacesAndNewlines)) }
        return nil
    }

    static func extractDouble(_ value: Any?) -> Double? {
        if let d = value as? Double { return d.isFinite ? d : nil }
        if let num = value as? NSNumber {
            let d = num.doubleValue
            return d.isFinite ? d : nil
        }
        if let s = value as? String, let d = Double(s.trimmingCharacters(in: .whitespacesAndNewlines)) {
            return d.isFinite ? d : nil
        }
        return nil
    }

    private static func extractStringList(_ obj: [String: Any], arrayKey: String, singleKey: String, maxCount: Int) -> [String] {
        var out: [String] = []
        var seen = Set<String>()
        if let list = obj[arrayKey] as? [Any] {
            for item in list {
                let text = (item as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                if !text.isEmpty && seen.insert(text).inserted {
                    out.append(text)
                    if out.count >= maxCount { break }
                }
            }
        }
        if out.isEmpty, let single = obj[singleKey] as? String {
            let text = single.trimmingCharacters(in: .whitespacesAndNewlines)
            if !text.isEmpty { out.append(text) }
        }
        return out
    }
}

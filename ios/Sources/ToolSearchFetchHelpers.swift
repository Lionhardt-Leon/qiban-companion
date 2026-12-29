import Foundation

/// Shared HTTP headers, HTTP 200 anomaly diagnostics, business-error detection,
/// and Markdown public image extractor for `ToolSearchFetchService` & `ToolSearchFetchCodec`.
enum ToolSearchFetchHelpers {
    static let desktopUserAgent =
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    static func applyUpstreamApiHeaders(_ req: inout URLRequest, apiKey: String) {
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue("gzip, deflate", forHTTPHeaderField: "Accept-Encoding")
        req.setValue(desktopUserAgent, forHTTPHeaderField: "User-Agent")
        req.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
    }

    static func detectBusinessError(in json: [String: Any]) -> (code: String, message: String)? {
        if let errObj = json["error"] as? [String: Any] {
            let code = scalarString(errObj["code"] ?? errObj["type"]) ?? "api_error"
            let msg = ToolSearchFetchCodec.firstString(errObj, keys: ["message", "msg", "detail"])
            return (code, msg.isEmpty ? "upstream returned error object" : msg)
        }
        if let errStr = json["error"] as? String {
            let trimmed = errStr.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty {
                return ("api_error", trimmed)
            }
        }
        if let rawCode = json["code"], !(rawCode is NSNull) {
            let codeStr = scalarString(rawCode) ?? ""
            let lower = codeStr.lowercased()
            let okCodes: Set<String> = ["", "0", "200", "ok", "success"]
            if !okCodes.contains(lower) {
                let msg = ToolSearchFetchCodec.firstString(json, keys: ["msg", "message", "detail", "error_msg"])
                return (codeStr, msg.isEmpty ? "business error code \(codeStr)" : msg)
            }
        }
        if let okFlag = json["ok"] as? Bool, okFlag == false {
            let msg = ToolSearchFetchCodec.firstString(json, keys: ["error", "msg", "message"])
            return ("ok_false", msg.isEmpty ? "upstream returned ok=false" : msg)
        }
        return nil
    }

    static func diagnoseHttpResponse(
        statusCode: Int,
        data: Data,
        headers: [String: String],
        keyPool: ToolKeyPool
    ) -> String {
        let ct = (headers["content-type"] ?? "unknown")
            .split(separator: ";")
            .first
            .map { String($0).trimmingCharacters(in: .whitespacesAndNewlines) } ?? "unknown"
        if let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
           let biz = detectBusinessError(in: parsed) {
            let safeMsg = safeSnippet(biz.message, maxBytes: 120)
            return keyPool.redactSecrets(
                "HTTP \(statusCode) 上游业务错误 [contentType=\(ct), code=\(biz.code)]: \(safeMsg)"
            )
        }
        let rawText = String(decoding: data.prefix(512), as: UTF8.self)
        let preview = safeSnippet(rawText, maxBytes: 120)
        if (200..<300).contains(statusCode) {
            let detail = preview.isEmpty ? "empty or unrecognized payload" : preview
            return keyPool.redactSecrets("HTTP \(statusCode) 非预期响应 [contentType=\(ct)]: \(detail)")
        }
        let suffix = preview.isEmpty ? "" : ": \(preview)"
        return keyPool.redactSecrets("HTTP \(statusCode) [contentType=\(ct)]\(suffix)")
    }

    static func safeSnippet(_ raw: String, maxBytes: Int = 120) -> String {
        let collapsed = raw
            .replacingOccurrences(of: "\r\n", with: " ")
            .replacingOccurrences(of: "\n", with: " ")
            .replacingOccurrences(of: "\t", with: " ")
            .replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard !collapsed.isEmpty else { return "" }
        var bytes = 0
        var out = ""
        for ch in collapsed {
            let len = ch.utf8.count
            if bytes + len > maxBytes { break }
            out.append(ch)
            bytes += len
        }
        return out
    }

    static func extractMarkdownImages(
        markdown: String,
        pageUrl: String,
        maxCount: Int = 8
    ) -> [ToolImageHit] {
        guard !markdown.isEmpty, maxCount > 0 else { return [] }
        let pattern = #"!\[([^\]]{0,160})\]\(\s*<?(https?://[^\s\)>]+)>?(?:\s+"[^"]*")?\s*\)"#
        guard let regex = try? NSRegularExpression(pattern: pattern, options: []) else { return [] }
        let ns = markdown as NSString
        let matches = regex.matches(in: markdown, options: [], range: NSRange(location: 0, length: ns.length))
        var seen = Set<String>()
        var out: [ToolImageHit] = []
        for m in matches {
            guard m.numberOfRanges >= 3 else { continue }
            let alt = ns.substring(with: m.range(at: 1)).trimmingCharacters(in: .whitespacesAndNewlines)
            var rawUrl = ns.substring(with: m.range(at: 2)).trimmingCharacters(in: .whitespacesAndNewlines)
            if rawUrl.hasSuffix(",") || rawUrl.hasSuffix(".") {
                rawUrl.removeLast()
            }
            guard seen.insert(rawUrl).inserted else { continue }
            guard case .success(let validUrl) = ToolUrlGuard.validatePublicHttpURL(rawUrl) else { continue }
            guard !isNoisyImageCandidate(url: validUrl.absoluteString, alt: alt) else { continue }
            let title = alt.isEmpty ? validUrl.lastPathComponent : alt
            out.append(ToolImageHit(
                url: validUrl.absoluteString,
                thumbnailUrl: validUrl.absoluteString,
                title: String(ToolSearchFetchCodec.cleanInlineText(title).prefix(120)),
                sourceUrl: pageUrl,
                width: 0,
                height: 0,
                rerankScore: 2.0,
                authority: 3
            ))
            if out.count >= maxCount { break }
        }
        return out
    }

    static func isNoisyImageCandidate(url: String, alt: String) -> Bool {
        let lowerUrl = url.lowercased()
        let pathOnly = lowerUrl.split(separator: "?").first.map(String.init) ?? lowerUrl
        if pathOnly.hasSuffix(".svg") || pathOnly.hasSuffix(".ico") || lowerUrl.contains(".svg/") {
            return true
        }
        if hasTinyDimensionHint(lowerUrl) || hasTinyDimensionHint(alt.lowercased()) {
            return true
        }
        let portraitKeep = ["立绘", "全身", "图鉴", "portrait", "char", "cg", "illust", "skin", "art", "full"]
        let combined = "\(lowerUrl) \(alt.lowercased())"
        if portraitKeep.contains(where: { combined.contains($0) }) {
            return false
        }
        let noiseTokens = [
            "favicon", "badge", "logo", "sprite", "emoji", "spacer", "pixel",
            "1x1", "shield", "/icon", "_icon", "-icon", "button", "arrow"
        ]
        return noiseTokens.contains(where: { combined.contains($0) })
    }

    private static func hasTinyDimensionHint(_ text: String) -> Bool {
        let patterns = [
            #"(?:^|[/?&_=-])(\d{1,2})px[-_]"#,
            #"[?&](?:w|width|h|height|size)=(\d{1,2})(?:&|$)"#,
            #"(?:^|[/_-])(\d{1,2})x(\d{1,2})(?:[./_-]|$)"#
        ]
        let ns = text as NSString
        for p in patterns {
            guard let re = try? NSRegularExpression(pattern: p, options: []) else { continue }
            for m in re.matches(in: text, options: [], range: NSRange(location: 0, length: ns.length)) {
                if m.numberOfRanges >= 2, let n = Int(ns.substring(with: m.range(at: 1))), n > 0, n < 32 {
                    return true
                }
            }
        }
        return false
    }

    static func buildImagePayloads(
        _ images: [ToolImageHit],
        candidates: ToolImageCandidateRegistry
    ) -> [[String: Any]] {
        images.map { img in
            let shortId = candidates.register(img)
            return [
                "id": shortId,
                "url": img.url,
                "thumbnailUrl": img.thumbnailUrl,
                "title": img.title,
                "sourceUrl": img.sourceUrl,
                "width": img.width,
                "height": img.height,
                "rerankScore": img.rerankScore,
                "authority": img.authority
            ]
        }
    }

    static func percentEncodeQuery(_ raw: String) -> String {
        var allowed = CharacterSet.urlQueryAllowed
        allowed.remove(charactersIn: "&+=?#/")
        return raw.addingPercentEncoding(withAllowedCharacters: allowed) ?? raw
    }

    static func unescapeHtmlEntities(_ raw: String) -> String {
        raw.replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "&amp;", with: "&")
            .replacingOccurrences(of: "&#39;", with: "'")
            .replacingOccurrences(of: "&lt;", with: "<")
            .replacingOccurrences(of: "&gt;", with: ">")
            .replacingOccurrences(of: "&#x2F;", with: "/")
    }

    static func fuseImages(
        deepSeekImages: [ToolImageHit],
        supplementImages: [ToolImageHit],
        supplementProviders: [String],
        limit: Int
    ) -> (images: [ToolImageHit], providers: [String]) {
        var providers: [String] = deepSeekImages.isEmpty ? [] : ["deepseek"]
        for p in supplementProviders where !providers.contains(p) {
            providers.append(p)
        }
        var byNormUrl: [String: ToolImageHit] = [:]
        var order: [String] = []
        for img in deepSeekImages + supplementImages {
            let norm = normalizeImageDedupKey(img.url)
            guard !norm.isEmpty else { continue }
            if let old = byNormUrl[norm] {
                if (!hasDistinctThumb(old) && hasDistinctThumb(img)) || img.rerankScore > old.rerankScore {
                    byNormUrl[norm] = img
                }
            } else {
                byNormUrl[norm] = img
                order.append(norm)
            }
        }
        let sorted = order.compactMap { byNormUrl[$0] }.sorted { a, b in
            let scoreA = a.rerankScore + (hasDistinctThumb(a) ? 0.35 : 0.0)
            let scoreB = b.rerankScore + (hasDistinctThumb(b) ? 0.35 : 0.0)
            if scoreA != scoreB { return scoreA > scoreB }
            if a.authority != b.authority { return a.authority > b.authority }
            return a.url < b.url
        }
        return (Array(sorted.prefix(max(1, limit))), providers)
    }

    private static func hasDistinctThumb(_ hit: ToolImageHit) -> Bool {
        !hit.thumbnailUrl.isEmpty && hit.thumbnailUrl != hit.url
    }

    private static func normalizeImageDedupKey(_ rawUrl: String) -> String {
        guard var comps = URLComponents(string: rawUrl.trimmingCharacters(in: .whitespacesAndNewlines)) else {
            return rawUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        comps.fragment = nil
        comps.scheme = comps.scheme?.lowercased()
        comps.host = comps.host?.lowercased()
        return comps.string ?? rawUrl
    }

    static func buildSearchResponsePayload(
        spec: ToolSearchRequestSpec,
        rankedResults: [ToolSearchHit],
        fusedImages: [ToolImageHit],
        candidates: ToolImageCandidateRegistry,
        elapsedMs: Int64,
        concurrency: Int,
        failedCount: Int,
        fallbackUsed: Bool,
        fakeIpBypass: Bool,
        imageProviders: [String],
        overseasEnabled: Bool,
        hasKeySlots: Bool,
        firstError: String?
    ) -> [String: Any] {
        let resultPayload = rankedResults.map { $0.toDictionary() }
        let imagePayload = buildImagePayloads(fusedImages, candidates: candidates)
        let ok = (hasKeySlots && failedCount < spec.queries.count)
            || !resultPayload.isEmpty
            || !imagePayload.isEmpty
        let meta: [String: Any] = [
            "lane": spec.lane.rawValue,
            "elapsedMs": elapsedMs,
            "concurrency": concurrency,
            "queryCount": spec.queries.count,
            "failedQueries": failedCount,
            "fallbackUsed": fallbackUsed,
            "fakeIpBypass": fakeIpBypass,
            "imageProviders": imageProviders,
            "overseasEnabled": overseasEnabled
        ]
        var payload: [String: Any] = [
            "ok": ok,
            "mode": spec.mode,
            "results": resultPayload,
            "images": imagePayload,
            "meta": meta
        ]
        if !ok {
            payload["error"] = firstError ?? "搜索请求未返回有效结果"
        }
        return payload
    }

    static func aggregateFetchImages(from items: [ToolFetchItem]) -> [[String: Any]] {
        var seen = Set<String>()
        var out: [[String: Any]] = []
        for it in items {
            for img in it.images where seen.insert(img.id).inserted {
                out.append(img.toDictionary())
            }
        }
        return out
    }

    static func failedFetchItem(index: Int, url: String, blocked: Bool, error: String, slotId: String?) -> ToolFetchItem {
        ToolFetchItem(
            index: index, url: url, ok: false, blocked: blocked, error: error,
            title: "", markdown: "", charCount: 0, truncated: false,
            siteName: "", publishedAt: "", slotId: slotId, images: []
        )
    }

    private static func scalarString(_ raw: Any?) -> String? {
        guard let raw, !(raw is NSNull) else { return nil }
        if let s = raw as? String { return s.trimmingCharacters(in: .whitespacesAndNewlines) }
        if let n = raw as? Int { return String(n) }
        if let num = raw as? NSNumber { return num.stringValue }
        return nil
    }
}

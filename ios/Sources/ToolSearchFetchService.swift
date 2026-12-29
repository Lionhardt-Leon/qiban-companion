import Foundation

/// Concurrent DeepSeek official `/v1/tools/search` & `/v1/tools/fetch` proxy service.
/// Runs 100% off-main with bounded `TaskGroup` concurrency (4-8), Dual-Lane key scheduling,
/// pre-flight SSRF validation, and short-ID image candidate tracking.
final class ToolSearchFetchService: @unchecked Sendable {
    private struct RawQueryOutcome: Sendable {
        let results: [ToolSearchHit]
        let images: [ToolImageHit]
        let failed: Bool
    }

    private let keyPool: ToolKeyPool
    private let transport: ToolHttpTransport
    private let searchEndpoint: URL
    private let fetchEndpoint: URL
    let candidates = ToolImageCandidateRegistry()

    init(
        keyPool: ToolKeyPool,
        transport: ToolHttpTransport = DefaultToolHttpTransport(),
        searchEndpoint: URL = ToolKeyPool.deepSeekSearchURL,
        fetchEndpoint: URL = ToolKeyPool.deepSeekFetchURL
    ) {
        self.keyPool = keyPool
        self.transport = transport
        self.searchEndpoint = searchEndpoint
        self.fetchEndpoint = fetchEndpoint
    }

    func resolveCandidate(id: String) -> ToolImageCandidate? {
        candidates.resolve(id: id)
    }

    func handleSearch(reqBody: Data) async -> (String, Data) {
        let startMs = currentTimeMs()
        let spec: ToolSearchRequestSpec
        switch ToolSearchFetchCodec.parseSearchSpec(reqBody) {
        case .success(let value):
            spec = value
        case .failure(let err):
            return errorJSON("400 Bad Request", err.message)
        }
        guard keyPool.slotCount > 0 else {
            return errorJSON("503 Service Unavailable", "no DeepSeek API key configured in Vault")
        }

        let concurrency = min(spec.maxConcurrency, max(1, spec.queries.count))
        var outcomes: [RawQueryOutcome] = []
        await withTaskGroup(of: RawQueryOutcome.self) { group in
            var nextIdx = 0
            while nextIdx < concurrency {
                let q = spec.queries[nextIdx]
                nextIdx += 1
                group.addTask { [self] in
                    await self.runSingleSearch(query: q, spec: spec)
                }
            }
            while let outcome = await group.next() {
                outcomes.append(outcome)
                if nextIdx < spec.queries.count {
                    let q = spec.queries[nextIdx]
                    nextIdx += 1
                    group.addTask { [self] in
                        await self.runSingleSearch(query: q, spec: spec)
                    }
                }
            }
        }

        let failedCount = outcomes.filter(\.failed).count
        let limit = spec.count * spec.queries.count
        let (rankedResults, resultFallback) = ToolSearchFetchCodec.rankResults(
            outcomes.flatMap(\.results),
            minRerank: spec.minRerankScore,
            minAuthority: spec.minAuthority,
            limit: limit
        )
        let (rankedImages, imageFallback) = ToolSearchFetchCodec.rankImages(
            outcomes.flatMap(\.images),
            minRerank: spec.minRerankScore,
            minAuthority: spec.minAuthority,
            limit: limit
        )

        let resultPayload = rankedResults.map { $0.toDictionary() }
        let imagePayload: [[String: Any]] = rankedImages.map { img in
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

        let elapsedMs = max(0, currentTimeMs() - startMs)
        let ok = failedCount < spec.queries.count || !resultPayload.isEmpty || !imagePayload.isEmpty
        let meta: [String: Any] = [
            "lane": spec.lane.rawValue,
            "elapsedMs": elapsedMs,
            "concurrency": concurrency,
            "queryCount": spec.queries.count,
            "failedQueries": failedCount,
            "fallbackUsed": resultFallback || imageFallback
        ]
        return ("200 OK", encodeJSON([
            "ok": ok,
            "mode": spec.mode,
            "results": resultPayload,
            "images": imagePayload,
            "meta": meta
        ]))
    }

    func handleFetch(reqBody: Data) async -> (String, Data) {
        let startMs = currentTimeMs()
        let spec: ToolFetchRequestSpec
        switch ToolSearchFetchCodec.parseFetchSpec(reqBody) {
        case .success(let value):
            spec = value
        case .failure(let err):
            return errorJSON("400 Bad Request", err.message)
        }

        var validJobs: [(index: Int, url: URL)] = []
        var items: [ToolFetchItem] = []
        for (idx, rawUrl) in spec.urls.enumerated() {
            switch ToolUrlGuard.validatePublicHttpURL(rawUrl) {
            case .success(let validUrl):
                validJobs.append((idx, validUrl))
            case .failure(let guardErr):
                items.append(failedFetchItem(index: idx, url: rawUrl, blocked: true, error: guardErr.localizedDescription, slotId: nil))
            }
        }

        if validJobs.isEmpty {
            let sorted = items.sorted { $0.index < $1.index }.map { $0.toDictionary() }
            let meta: [String: Any] = [
                "lane": spec.lane.rawValue,
                "elapsedMs": max(0, currentTimeMs() - startMs),
                "concurrency": 0,
                "requestedCount": spec.urls.count,
                "succeededCount": 0,
                "blockedCount": items.count
            ]
            return ("400 Bad Request", encodeJSON([
                "ok": false,
                "error": "all target URLs blocked by SSRF guard",
                "items": sorted,
                "meta": meta
            ]))
        }

        guard keyPool.slotCount > 0 else {
            return errorJSON("503 Service Unavailable", "no DeepSeek API key configured in Vault")
        }

        let concurrency = min(spec.maxConcurrency, validJobs.count)
        await withTaskGroup(of: ToolFetchItem.self) { group in
            var nextIdx = 0
            while nextIdx < concurrency {
                let job = validJobs[nextIdx]
                nextIdx += 1
                group.addTask { [self] in
                    await self.runSingleFetch(index: job.index, url: job.url, spec: spec)
                }
            }
            while let item = await group.next() {
                items.append(item)
                if nextIdx < validJobs.count {
                    let job = validJobs[nextIdx]
                    nextIdx += 1
                    group.addTask { [self] in
                        await self.runSingleFetch(index: job.index, url: job.url, spec: spec)
                    }
                }
            }
        }

        let ordered = items.sorted { $0.index < $1.index }
        let succeeded = ordered.filter(\.ok).count
        let blocked = ordered.filter(\.blocked).count
        let meta: [String: Any] = [
            "lane": spec.lane.rawValue,
            "elapsedMs": max(0, currentTimeMs() - startMs),
            "concurrency": concurrency,
            "requestedCount": spec.urls.count,
            "succeededCount": succeeded,
            "blockedCount": blocked
        ]
        return ("200 OK", encodeJSON([
            "ok": succeeded > 0,
            "items": ordered.map { $0.toDictionary() },
            "meta": meta
        ]))
    }

    private func runSingleSearch(query: String, spec: ToolSearchRequestSpec) async -> RawQueryOutcome {
        var bodyObj: [String: Any] = [
            "mode": spec.mode,
            "count": spec.count,
            "need_content": false
        ]
        if !query.isEmpty {
            bodyObj["query"] = String(query.prefix(256))
        }
        if spec.mode == "image_to_image", !spec.imageUrl.isEmpty {
            bodyObj["image_url"] = spec.imageUrl
        }
        guard let bodyData = try? JSONSerialization.data(withJSONObject: bodyObj, options: [.sortedKeys]),
              let (resp, _) = await executeWithFailover(
                  url: searchEndpoint,
                  body: bodyData,
                  endpoint: .search,
                  lane: spec.lane,
                  sessionId: spec.sessionId,
                  maxBytes: 1_048_576
              ),
              (200..<300).contains(resp.statusCode),
              let parsed = ToolSearchFetchCodec.parseSearchData(resp.data, query: query, mode: spec.mode) else {
            return RawQueryOutcome(results: [], images: [], failed: true)
        }
        return RawQueryOutcome(results: parsed.results, images: parsed.images, failed: false)
    }

    private func runSingleFetch(index: Int, url: URL, spec: ToolFetchRequestSpec) async -> ToolFetchItem {
        let reqObj: [String: Any] = ["url": url.absoluteString, "format": "markdown"]
        guard let bodyData = try? JSONSerialization.data(withJSONObject: reqObj, options: [.sortedKeys]),
              let (resp, lease) = await executeWithFailover(
                  url: fetchEndpoint,
                  body: bodyData,
                  endpoint: .fetch,
                  lane: spec.lane,
                  sessionId: spec.sessionId,
                  maxBytes: 2_097_152
              ) else {
            return failedFetchItem(index: index, url: url.absoluteString, blocked: false, error: "upstream fetch failed", slotId: nil)
        }
        guard (200..<300).contains(resp.statusCode),
              let item = ToolSearchFetchCodec.parseFetchItem(
                  data: resp.data,
                  index: index,
                  url: url.absoluteString,
                  maxChars: spec.maxChars,
                  slotId: lease.slotId
              ) else {
            let errText = keyPool.redactSecrets("HTTP \(resp.statusCode)")
            return failedFetchItem(index: index, url: url.absoluteString, blocked: false, error: errText, slotId: lease.slotId)
        }
        return item
    }

    private func executeWithFailover(
        url: URL,
        body: Data,
        endpoint: ToolEndpointKind,
        lane: ToolLane,
        sessionId: String?,
        maxBytes: Int
    ) async -> (ToolHttpResponse, ToolKeyLease)? {
        var triedSlots = Set<String>()
        let maxAttempts = min(2, max(1, keyPool.slotCount))
        for _ in 0..<maxAttempts {
            guard let lease = keyPool.acquire(
                lane: lane,
                endpoint: endpoint,
                sessionId: sessionId,
                excludingSlotIds: triedSlots
            ) else {
                return nil
            }
            triedSlots.insert(lease.slotId)
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 15
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("Bearer \(lease.apiKey)", forHTTPHeaderField: "Authorization")
            req.httpBody = body
            do {
                let resp = try await transport.send(req, maxBytes: maxBytes)
                keyPool.recordOutcome(
                    slotId: lease.slotId,
                    httpStatus: resp.statusCode,
                    retryAfterHeader: resp.headers["retry-after"]
                )
                if (200..<300).contains(resp.statusCode) {
                    return (resp, lease)
                }
                let retryable = resp.statusCode == 402 || resp.statusCode == 429 || (500..<600).contains(resp.statusCode)
                if !retryable || triedSlots.count >= keyPool.slotCount {
                    return (resp, lease)
                }
            } catch {
                keyPool.recordOutcome(slotId: lease.slotId, httpStatus: 503)
            }
        }
        return nil
    }

    private func failedFetchItem(index: Int, url: String, blocked: Bool, error: String, slotId: String?) -> ToolFetchItem {
        ToolFetchItem(
            index: index,
            url: url,
            ok: false,
            blocked: blocked,
            error: error,
            title: "",
            markdown: "",
            charCount: 0,
            truncated: false,
            siteName: "",
            publishedAt: "",
            slotId: slotId
        )
    }

    private func currentTimeMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000.0)
    }

    private func encodeJSON(_ object: [String: Any]) -> Data {
        (try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys])) ?? Data("{}".utf8)
    }

    private func errorJSON(_ status: String, _ message: String) -> (String, Data) {
        (status, encodeJSON(["ok": false, "error": keyPool.redactSecrets(message)]))
    }
}

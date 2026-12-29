import Foundation

/// Concurrent DeepSeek official `/v1/tools/search` & `/v1/tools/fetch` proxy service.
/// Runs 100% off-main with bounded `TaskGroup` concurrency (4-8), Dual-Lane key scheduling,
/// pre-flight SSRF validation, and short-ID image candidate tracking.
final class ToolSearchFetchService: @unchecked Sendable {
    private struct RawQueryOutcome: Sendable {
        let results: [ToolSearchHit]
        let images: [ToolImageHit]
        let failed: Bool
        let error: String?
        let fakeIpBypass: Bool
    }

    private struct FailoverExchange: Sendable {
        let response: ToolHttpResponse?
        let lease: ToolKeyLease?
        let error: String?
        let fakeIpBypass: Bool
    }

    private let keyPool: ToolKeyPool
    private let transport: ToolHttpTransport
    private let searchEndpoint: URL
    private let fetchEndpoint: URL
    private let overseasService: ToolOverseasSearchService
    let candidates = ToolImageCandidateRegistry()

    init(
        keyPool: ToolKeyPool,
        transport: ToolHttpTransport = DefaultToolHttpTransport(),
        searchEndpoint: URL = ToolKeyPool.deepSeekSearchURL,
        fetchEndpoint: URL = ToolKeyPool.deepSeekFetchURL,
        overseasConfigProvider: @escaping ToolOverseasSearchService.ConfigProvider = { .disabled }
    ) {
        self.keyPool = keyPool
        self.transport = transport
        self.searchEndpoint = searchEndpoint
        self.fetchEndpoint = fetchEndpoint
        self.overseasService = ToolOverseasSearchService(
            transport: transport,
            configProvider: overseasConfigProvider
        )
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
        let overseasEnabled = overseasService.resolveOverseasEnabled(requestFlag: spec.overseas)
        let allowKeyless = overseasEnabled || spec.mode == "text_to_image"
        guard keyPool.slotCount > 0 || allowKeyless else {
            return errorJSON("503 Service Unavailable", "no DeepSeek API key configured in Vault")
        }

        let concurrency = min(spec.maxConcurrency, max(1, spec.queries.count))
        var outcomes: [RawQueryOutcome] = []
        let sup: ToolOverseasSearchService.SupplementOutcome
        if overseasEnabled {
            async let overseasTask = overseasService.supplement(spec: spec, deepSeekImageCount: 0)
            if keyPool.slotCount > 0 {
                outcomes = await runDeepSeekFanout(spec: spec, concurrency: concurrency)
            }
            sup = await overseasTask
        } else {
            if keyPool.slotCount > 0 {
                outcomes = await runDeepSeekFanout(spec: spec, concurrency: concurrency)
            }
            sup = await overseasService.supplement(spec: spec, deepSeekImageCount: outcomes.flatMap(\.images).count)
        }

        let limit = spec.count * spec.queries.count
        let (rankedResults, resultFallback) = ToolSearchFetchCodec.rankResults(
            outcomes.flatMap(\.results) + sup.results,
            minRerank: spec.minRerankScore, minAuthority: spec.minAuthority, limit: limit
        )
        let (rankedDeepSeekImages, imageFallback) = ToolSearchFetchCodec.rankImages(
            outcomes.flatMap(\.images),
            minRerank: spec.minRerankScore, minAuthority: spec.minAuthority, limit: limit
        )
        let (fusedImages, imageProviders) = ToolSearchFetchHelpers.fuseImages(
            deepSeekImages: rankedDeepSeekImages, supplementImages: sup.images,
            supplementProviders: sup.imageProviders, limit: max(limit, 12)
        )
        let payload = ToolSearchFetchHelpers.buildSearchResponsePayload(
            spec: spec, rankedResults: rankedResults, fusedImages: fusedImages, candidates: candidates,
            elapsedMs: max(0, currentTimeMs() - startMs), concurrency: concurrency,
            failedCount: outcomes.filter(\.failed).count, fallbackUsed: resultFallback || imageFallback,
            fakeIpBypass: outcomes.contains(where: \.fakeIpBypass), imageProviders: imageProviders,
            overseasEnabled: sup.overseasEnabled, hasKeySlots: keyPool.slotCount > 0,
            firstError: outcomes.compactMap(\.error).first
        )
        return ("200 OK", encodeJSON(payload))
    }

    private func runDeepSeekFanout(spec: ToolSearchRequestSpec, concurrency: Int) async -> [RawQueryOutcome] {
        var outcomes: [RawQueryOutcome] = []
        await withTaskGroup(of: RawQueryOutcome.self) { group in
            var nextIdx = 0
            while nextIdx < concurrency && nextIdx < spec.queries.count {
                let q = spec.queries[nextIdx]
                nextIdx += 1
                group.addTask { [self] in await self.runSingleSearch(query: q, spec: spec) }
            }
            while let outcome = await group.next() {
                outcomes.append(outcome)
                if nextIdx < spec.queries.count {
                    let q = spec.queries[nextIdx]
                    nextIdx += 1
                    group.addTask { [self] in await self.runSingleSearch(query: q, spec: spec) }
                }
            }
        }
        return outcomes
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
                items.append(ToolSearchFetchHelpers.failedFetchItem(index: idx, url: rawUrl, blocked: true, error: guardErr.localizedDescription, slotId: nil))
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
        let extractedImages = ToolSearchFetchHelpers.aggregateFetchImages(from: ordered)
        let meta: [String: Any] = [
            "lane": spec.lane.rawValue, "elapsedMs": max(0, currentTimeMs() - startMs),
            "concurrency": concurrency, "requestedCount": spec.urls.count,
            "succeededCount": succeeded, "blockedCount": blocked
        ]
        return ("200 OK", encodeJSON([
            "ok": succeeded > 0,
            "items": ordered.map { $0.toDictionary() },
            "images": extractedImages,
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
        guard let bodyData = try? JSONSerialization.data(withJSONObject: bodyObj, options: [.sortedKeys]) else {
            return RawQueryOutcome(results: [], images: [], failed: true, error: "failed to encode search payload", fakeIpBypass: false)
        }
        let exchange = await executeWithFailover(
            url: searchEndpoint,
            body: bodyData,
            endpoint: .search,
            lane: spec.lane,
            sessionId: spec.sessionId,
            maxBytes: 1_048_576,
            validatePayload: { data in
                ToolSearchFetchCodec.parseSearchData(data, query: query, mode: spec.mode) != nil
            }
        )
        guard let resp = exchange.response else {
            return RawQueryOutcome(results: [], images: [], failed: true, error: exchange.error ?? "upstream search unreachable", fakeIpBypass: exchange.fakeIpBypass)
        }
        guard (200..<300).contains(resp.statusCode),
              let parsed = ToolSearchFetchCodec.parseSearchData(resp.data, query: query, mode: spec.mode) else {
            let diag = ToolSearchFetchHelpers.diagnoseHttpResponse(
                statusCode: resp.statusCode, data: resp.data, headers: resp.headers, keyPool: keyPool
            )
            return RawQueryOutcome(results: [], images: [], failed: true, error: diag, fakeIpBypass: exchange.fakeIpBypass)
        }
        return RawQueryOutcome(results: parsed.results, images: parsed.images, failed: false, error: nil, fakeIpBypass: exchange.fakeIpBypass)
    }

    private func runSingleFetch(index: Int, url: URL, spec: ToolFetchRequestSpec) async -> ToolFetchItem {
        let reqObj: [String: Any] = ["url": url.absoluteString, "format": "markdown"]
        guard let bodyData = try? JSONSerialization.data(withJSONObject: reqObj, options: [.sortedKeys]) else {
            return ToolSearchFetchHelpers.failedFetchItem(index: index, url: url.absoluteString, blocked: false, error: "failed to encode fetch payload", slotId: nil)
        }
        let exchange = await executeWithFailover(
            url: fetchEndpoint, body: bodyData, endpoint: .fetch, lane: spec.lane,
            sessionId: spec.sessionId, maxBytes: 2_097_152,
            validatePayload: { data in
                ToolSearchFetchCodec.parseFetchItem(data: data, index: index, url: url.absoluteString, maxChars: spec.maxChars, slotId: "") != nil
            }
        )
        guard let resp = exchange.response, let lease = exchange.lease else {
            return ToolSearchFetchHelpers.failedFetchItem(index: index, url: url.absoluteString, blocked: false, error: exchange.error ?? "upstream fetch failed", slotId: nil)
        }
        guard (200..<300).contains(resp.statusCode),
              let item = ToolSearchFetchCodec.parseFetchItem(
                  data: resp.data, index: index, url: url.absoluteString, maxChars: spec.maxChars, slotId: lease.slotId
              ) else {
            let diag = ToolSearchFetchHelpers.diagnoseHttpResponse(
                statusCode: resp.statusCode, data: resp.data, headers: resp.headers, keyPool: keyPool
            )
            return ToolSearchFetchHelpers.failedFetchItem(index: index, url: url.absoluteString, blocked: false, error: diag, slotId: lease.slotId)
        }
        let rawHits = ToolSearchFetchHelpers.extractMarkdownImages(markdown: item.markdown, pageUrl: url.absoluteString, maxCount: 6)
        let registered: [ToolImageCandidate] = rawHits.compactMap { candidates.resolve(id: candidates.register($0)) }
        return ToolFetchItem(
            index: item.index, url: item.url, ok: true, blocked: false, error: nil,
            title: item.title, markdown: item.markdown, charCount: item.charCount,
            truncated: item.truncated, siteName: item.siteName, publishedAt: item.publishedAt,
            slotId: item.slotId, images: registered
        )
    }

    private func executeWithFailover(
        url: URL,
        body: Data,
        endpoint: ToolEndpointKind,
        lane: ToolLane,
        sessionId: String?,
        maxBytes: Int,
        validatePayload: @Sendable (Data) -> Bool
    ) async -> FailoverExchange {
        var triedSlots = Set<String>()
        let maxAttempts = max(2, min(3, keyPool.slotCount + 1))
        var lastResp: ToolHttpResponse?
        var lastLease: ToolKeyLease?
        var lastErr: String?
        var anyFakeIp = false
        for attempt in 0..<maxAttempts {
            let excluded = triedSlots.count < keyPool.slotCount ? triedSlots : Set<String>()
            guard let lease = keyPool.acquire(lane: lane, endpoint: endpoint, sessionId: sessionId, excludingSlotIds: excluded) else {
                break
            }
            triedSlots.insert(lease.slotId)
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 15
            ToolSearchFetchHelpers.applyUpstreamApiHeaders(&req, apiKey: lease.apiKey)
            req.httpBody = body
            do {
                let resp = try await transport.send(req, maxBytes: maxBytes)
                lastResp = resp
                lastLease = lease
                if resp.headers["x-qiban-fakeip-bypass"] == "1" { anyFakeIp = true }
                let validOk = (200..<300).contains(resp.statusCode) && validatePayload(resp.data)
                keyPool.recordOutcome(
                    slotId: lease.slotId,
                    httpStatus: validOk ? resp.statusCode : (resp.statusCode >= 400 ? resp.statusCode : 502),
                    retryAfterHeader: resp.headers["retry-after"]
                )
                if validOk {
                    return FailoverExchange(response: resp, lease: lease, error: nil, fakeIpBypass: anyFakeIp)
                }
                let retryable = (200..<300).contains(resp.statusCode)
                    || resp.statusCode == 402 || resp.statusCode == 429 || (500..<600).contains(resp.statusCode)
                if !retryable || attempt + 1 >= maxAttempts {
                    return FailoverExchange(response: resp, lease: lease, error: lastErr, fakeIpBypass: anyFakeIp)
                }
            } catch {
                lastErr = keyPool.redactSecrets(error.localizedDescription)
                keyPool.recordOutcome(slotId: lease.slotId, httpStatus: 503)
                if attempt + 1 >= maxAttempts { break }
            }
        }
        return FailoverExchange(response: lastResp, lease: lastLease, error: lastErr, fakeIpBypass: anyFakeIp)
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

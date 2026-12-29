package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Predicate;
import java.util.function.Supplier;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) concurrent DeepSeek {@code /v1/tools/search} & {@code /v1/tools/fetch}
 * proxy service. Uses a bounded fan-out thread pool (4-8), {@link ToolKeyPool} Dual-Lane scheduling,
 * pre-flight {@link ToolUrlGuard} SSRF blocking, and short-ID image candidate registration.
 */
final class ToolSearchFetchService {
    private static final class ExchangePair {
        final ToolHttpTransport.HttpResponse response;
        final ToolKeyPoolModels.KeyLease lease;
        final String error;
        final boolean fakeIpBypass;

        ExchangePair(ToolHttpTransport.HttpResponse response, ToolKeyPoolModels.KeyLease lease,
                     String error, boolean fakeIpBypass) {
            this.response = response;
            this.lease = lease;
            this.error = error;
            this.fakeIpBypass = fakeIpBypass;
        }
    }

    private final ToolKeyPool keyPool;
    private final ToolHttpTransport transport;
    private final ExecutorService executor;
    private final String searchEndpoint;
    private final String fetchEndpoint;
    private final ToolOverseasSearchService overseasService;
    final ToolSearchFetchModels.ImageCandidateRegistry candidates =
            new ToolSearchFetchModels.ImageCandidateRegistry();

    ToolSearchFetchService(ToolKeyPool keyPool, ToolHttpTransport transport, ExecutorService executor) {
        this(keyPool, transport, executor, null);
    }

    ToolSearchFetchService(
            ToolKeyPool keyPool, ToolHttpTransport transport, ExecutorService executor,
            Supplier<ToolOverseasSearchService.OverseasConfig> overseasConfigProvider
    ) {
        this.keyPool = keyPool;
        this.transport = transport;
        this.executor = executor;
        this.searchEndpoint = ToolKeyPool.DEEPSEEK_SEARCH_URL;
        this.fetchEndpoint = ToolKeyPool.DEEPSEEK_FETCH_URL;
        this.overseasService = new ToolOverseasSearchService(transport, executor, overseasConfigProvider);
    }

    ToolSearchFetchModels.ImageCandidate resolveCandidate(String id) {
        return candidates.resolve(id);
    }

    ToolSearchFetchModels.ApiResult handleSearch(JSONObject obj) {
        long startMs = System.currentTimeMillis();
        String mode = obj.optString("mode", "text").trim().toLowerCase(Locale.ROOT);
        if (!List.of("text", "text_to_image", "image_to_image").contains(mode)) {
            return ToolSearchFetchModels.error(400, "unsupported search mode", keyPool);
        }
        List<String> queries = ToolSearchFetchCodec.extractStringList(obj, "queries", "query", 4);
        String imageUrl = ToolSearchFetchCodec.firstString(obj, "imageUrl", "image_url");
        if ("image_to_image".equals(mode)) {
            if (imageUrl.isEmpty()) {
                return ToolSearchFetchModels.error(400, "image_to_image requires imageUrl", keyPool);
            }
            try {
                ToolUrlGuard.validatePublicHttpUrl(imageUrl);
            } catch (ToolUrlGuard.BlockedUrlException e) {
                return ToolSearchFetchModels.error(400, e.getMessage(), keyPool);
            }
        } else if (queries.isEmpty()) {
            return ToolSearchFetchModels.error(400, "missing query or queries", keyPool);
        }
        Boolean reqOverseas = obj.has("overseas") && !obj.isNull("overseas") ? obj.optBoolean("overseas", false) : null;
        boolean overseasEnabled = overseasService.resolveOverseasEnabled(reqOverseas);
        boolean allowKeyless = overseasEnabled || "text_to_image".equals(mode);
        if (keyPool.slotCount() <= 0 && !allowKeyless) {
            return ToolSearchFetchModels.error(503, "no DeepSeek API key configured in Vault", keyPool);
        }

        List<String> effectiveQueries = queries.isEmpty() ? List.of("") : queries;
        int count = Math.max(1, Math.min(20, ToolSearchFetchCodec.optInt(obj, 8, "count")));
        int maxConc = Math.max(1, Math.min(8, ToolSearchFetchCodec.optInt(obj, 4, "maxConcurrency")));
        double minRerank = ToolSearchFetchCodec.optDouble(obj, 1.5, "minRerankScore");
        int minAuth = ToolSearchFetchCodec.optInt(obj, 3, "minAuthority");
        ToolKeyPoolModels.Lane lane = ToolKeyPoolModels.Lane.fromWire(obj.optString("lane", "lane_b"));
        String sessionId = obj.optString("sessionId", "");
        int concurrency = Math.min(maxConc, effectiveQueries.size());

        Future<ToolOverseasSearchService.SupplementOutcome> overseasFuture =
                overseasService.submitIfOverseas(mode, effectiveQueries, reqOverseas);
        List<ToolSearchFetchModels.QueryOutcome> outcomes = List.of();
        if (keyPool.slotCount() > 0) {
            List<Callable<ToolSearchFetchModels.QueryOutcome>> tasks = new ArrayList<>();
            for (String q : effectiveQueries) {
                tasks.add(() -> runSingleSearch(q, mode, imageUrl, count, lane, sessionId));
            }
            outcomes = runBounded(tasks, concurrency);
        }

        int failedCount = 0;
        String firstError = null;
        boolean fakeIpBypass = false;
        List<ToolSearchFetchModels.SearchHit> allHits = new ArrayList<>();
        List<ToolSearchFetchModels.ImageHit> dsImages = new ArrayList<>();
        for (ToolSearchFetchModels.QueryOutcome o : outcomes) {
            if (o.failed) {
                failedCount++;
                if (firstError == null && o.error != null) { firstError = o.error; }
            }
            if (o.fakeIpBypass) { fakeIpBypass = true; }
            allHits.addAll(o.results);
            dsImages.addAll(o.images);
        }

        ToolOverseasSearchService.SupplementOutcome sup = overseasService.resolveOrRun(
                overseasFuture, mode, effectiveQueries, reqOverseas, dsImages.size()
        );
        allHits.addAll(sup.results());
        int limit = count * effectiveQueries.size();
        var rankedResults = ToolSearchFetchCodec.rankResults(allHits, minRerank, minAuth, limit);
        var rankedDsImages = ToolSearchFetchCodec.rankImages(dsImages, minRerank, minAuth, limit);
        var fused = ToolOverseasSearchService.fuseImages(
                rankedDsImages.items, sup.images(), sup.imageProviders(), Math.max(limit, 12)
        );
        return ToolSearchFetchModels.buildSearchResponse(
                mode, effectiveQueries.size(), failedCount, concurrency, lane, startMs,
                rankedResults, fused.images(), rankedDsImages.fallbackUsed, fused.providers(),
                sup.overseasEnabled(), keyPool.slotCount() > 0, candidates, keyPool, firstError, fakeIpBypass
        );
    }

    ToolSearchFetchModels.ApiResult handleFetch(JSONObject obj) {
        long startMs = System.currentTimeMillis();
        List<String> urls = ToolSearchFetchCodec.extractStringList(obj, "urls", "url", 5);
        if (urls.isEmpty()) {
            return ToolSearchFetchModels.error(400, "missing url or urls", keyPool);
        }
        int maxChars = Math.max(500, Math.min(32_000, ToolSearchFetchCodec.optInt(obj, 8_000, "maxChars")));
        int maxConc = Math.max(1, Math.min(8, ToolSearchFetchCodec.optInt(obj, 5, "maxConcurrency")));
        ToolKeyPoolModels.Lane lane = ToolKeyPoolModels.Lane.fromWire(obj.optString("lane", "lane_b"));
        String sessionId = obj.optString("sessionId", "");

        List<ToolSearchFetchModels.FetchOutcome> outcomes = new ArrayList<>();
        List<Callable<ToolSearchFetchModels.FetchOutcome>> validTasks = new ArrayList<>();
        for (int i = 0; i < urls.size(); i++) {
            int idx = i;
            String rawUrl = urls.get(i);
            try {
                String validUrl = ToolUrlGuard.validatePublicHttpUrl(rawUrl).toString();
                validTasks.add(() -> runSingleFetch(idx, validUrl, maxChars, lane, sessionId));
            } catch (ToolUrlGuard.BlockedUrlException blocked) {
                JSONObject item = ToolSearchFetchModels.buildFailedItem(rawUrl, true, blocked.getMessage(), null);
                outcomes.add(new ToolSearchFetchModels.FetchOutcome(idx, item, false, true));
            }
        }

        if (validTasks.isEmpty()) {
            return ToolSearchFetchModels.buildFetchResponse(
                    400, "all target URLs blocked by SSRF guard", outcomes, urls.size(), 0, lane, startMs, keyPool
            );
        }
        if (keyPool.slotCount() <= 0) {
            return ToolSearchFetchModels.error(503, "no DeepSeek API key configured in Vault", keyPool);
        }

        int concurrency = Math.min(maxConc, validTasks.size());
        outcomes.addAll(runBounded(validTasks, concurrency));
        return ToolSearchFetchModels.buildFetchResponse(
                200, null, outcomes, urls.size(), concurrency, lane, startMs, keyPool
        );
    }

    private ToolSearchFetchModels.QueryOutcome runSingleSearch(
            String query, String mode, String imageUrl, int count, ToolKeyPoolModels.Lane lane, String sessionId
    ) {
        try {
            JSONObject body = new JSONObject().put("mode", mode).put("count", count).put("need_content", false);
            if (!query.isEmpty()) {
                body.put("query", ToolSearchFetchCodec.truncate(query, 256));
            }
            if ("image_to_image".equals(mode) && !imageUrl.isEmpty()) {
                body.put("image_url", imageUrl);
            }
            ExchangePair pair = executeWithFailover(
                    searchEndpoint, body.toString().getBytes(StandardCharsets.UTF_8),
                    ToolKeyPoolModels.EndpointKind.SEARCH, lane, sessionId, 1_048_576,
                    raw -> isSearchPayloadValid(raw, query, mode)
            );
            if (pair == null || pair.response == null) {
                String err = pair != null && pair.error != null ? pair.error : "upstream search unreachable";
                return new ToolSearchFetchModels.QueryOutcome(List.of(), List.of(), true, err, pair != null && pair.fakeIpBypass);
            }
            if (pair.response.statusCode >= 200 && pair.response.statusCode < 300) {
                try {
                    ToolSearchFetchModels.ParsedSearch parsed =
                            ToolSearchFetchCodec.parseSearchBody(pair.response.body, query, mode);
                    return new ToolSearchFetchModels.QueryOutcome(parsed.results, parsed.images, false, null, pair.fakeIpBypass);
                } catch (Exception ignored) {
                }
            }
            String diag = ToolSearchFetchHelpers.diagnoseHttpResponse(
                    pair.response.statusCode, pair.response.body, pair.response.headers, keyPool
            );
            return new ToolSearchFetchModels.QueryOutcome(List.of(), List.of(), true, diag, pair.fakeIpBypass);
        } catch (Exception e) {
            String msg = keyPool.redactSecrets(e.getMessage() == null ? "search error" : e.getMessage());
            return new ToolSearchFetchModels.QueryOutcome(List.of(), List.of(), true, msg, false);
        }
    }

    private ToolSearchFetchModels.FetchOutcome runSingleFetch(
            int index, String url, int maxChars, ToolKeyPoolModels.Lane lane, String sessionId
    ) {
        try {
            byte[] reqBytes = new JSONObject().put("url", url).put("format", "markdown")
                    .toString().getBytes(StandardCharsets.UTF_8);
            ExchangePair pair = executeWithFailover(
                    fetchEndpoint, reqBytes, ToolKeyPoolModels.EndpointKind.FETCH, lane, sessionId, 2_097_152,
                    raw -> isFetchPayloadValid(raw, url, maxChars)
            );
            if (pair == null || pair.response == null || pair.lease == null) {
                String err = pair != null && pair.error != null ? pair.error : "upstream fetch failed";
                return failedFetch(index, url, err, null);
            }
            if (pair.response.statusCode >= 200 && pair.response.statusCode < 300) {
                try {
                    JSONObject item = ToolSearchFetchCodec.parseFetchItemJson(
                            pair.response.body, url, maxChars, pair.lease.slotId
                    );
                    ToolSearchFetchHelpers.attachExtractedMarkdownImages(item, url, candidates);
                    return new ToolSearchFetchModels.FetchOutcome(index, item, true, false);
                } catch (Exception ignored) {
                }
            }
            String diag = ToolSearchFetchHelpers.diagnoseHttpResponse(
                    pair.response.statusCode, pair.response.body, pair.response.headers, keyPool
            );
            return failedFetch(index, url, diag, pair.lease.slotId);
        } catch (Exception e) {
            String msg = keyPool.redactSecrets(e.getMessage() == null ? "fetch error" : e.getMessage());
            return failedFetch(index, url, msg, null);
        }
    }

    private static boolean isSearchPayloadValid(byte[] raw, String query, String mode) {
        try {
            ToolSearchFetchCodec.parseSearchBody(raw, query, mode);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static boolean isFetchPayloadValid(byte[] raw, String url, int maxChars) {
        try {
            ToolSearchFetchCodec.parseFetchItemJson(raw, url, maxChars, "");
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static ToolSearchFetchModels.FetchOutcome failedFetch(int index, String url, String err, String slotId) {
        return new ToolSearchFetchModels.FetchOutcome(
                index, ToolSearchFetchModels.buildFailedItem(url, false, err, slotId), false, false
        );
    }

    private ExchangePair executeWithFailover(
            String url, byte[] body, ToolKeyPoolModels.EndpointKind endpoint,
            ToolKeyPoolModels.Lane lane, String sessionId, int maxBytes,
            Predicate<byte[]> payloadValidator
    ) {
        Set<String> triedSlots = new HashSet<>();
        int maxAttempts = Math.max(2, Math.min(3, keyPool.slotCount() + 1));
        ToolHttpTransport.HttpResponse lastResp = null;
        ToolKeyPoolModels.KeyLease lastLease = null;
        String lastErr = null;
        boolean anyFakeIp = false;
        for (int attempt = 0; attempt < maxAttempts; attempt++) {
            Set<String> excluded = triedSlots.size() < keyPool.slotCount() ? triedSlots : Set.of();
            ToolKeyPoolModels.KeyLease lease = keyPool.acquire(lane, endpoint, sessionId, excluded);
            if (lease == null) {
                break;
            }
            triedSlots.add(lease.slotId);
            Map<String, String> headers = ToolSearchFetchHelpers.buildUpstreamApiHeaders(lease.apiKey);
            try {
                ToolHttpTransport.HttpResponse resp = transport.send("POST", url, headers, body, maxBytes);
                lastResp = resp;
                lastLease = lease;
                if ("1".equals(resp.headers.get("x-qiban-fakeip-bypass"))) {
                    anyFakeIp = true;
                }
                boolean validOk = resp.statusCode >= 200 && resp.statusCode < 300
                        && (payloadValidator == null || payloadValidator.test(resp.body));
                int outcomeCode = validOk ? resp.statusCode : (resp.statusCode >= 400 ? resp.statusCode : 502);
                keyPool.recordOutcome(lease.slotId, outcomeCode, resp.headers.get("retry-after"));
                if (validOk) {
                    return new ExchangePair(resp, lease, null, anyFakeIp);
                }
                boolean retryable = (resp.statusCode >= 200 && resp.statusCode < 300)
                        || resp.statusCode == 402 || resp.statusCode == 429
                        || (resp.statusCode >= 500 && resp.statusCode < 600);
                if (!retryable || attempt + 1 >= maxAttempts) {
                    return new ExchangePair(resp, lease, lastErr, anyFakeIp);
                }
            } catch (Exception e) {
                lastErr = keyPool.redactSecrets(e.getMessage() == null ? "transport error" : e.getMessage());
                keyPool.recordOutcome(lease.slotId, 503);
                if (attempt + 1 >= maxAttempts) {
                    break;
                }
            }
        }
        return new ExchangePair(lastResp, lastLease, lastErr, anyFakeIp);
    }

    private <T> List<T> runBounded(List<Callable<T>> tasks, int concurrency) {
        Semaphore gate = new Semaphore(Math.max(1, concurrency));
        List<Future<T>> futures = new ArrayList<>(tasks.size());
        for (Callable<T> task : tasks) {
            futures.add(executor.submit(() -> {
                gate.acquire();
                try {
                    return task.call();
                } finally {
                    gate.release();
                }
            }));
        }
        List<T> out = new ArrayList<>(futures.size());
        for (Future<T> f : futures) {
            try {
                out.add(f.get());
            } catch (Exception ignored) {
            }
        }
        return out;
    }
}

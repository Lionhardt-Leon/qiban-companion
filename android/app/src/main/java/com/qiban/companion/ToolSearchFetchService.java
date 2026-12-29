package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) concurrent DeepSeek {@code /v1/tools/search} & {@code /v1/tools/fetch}
 * proxy service. Uses a bounded fan-out thread pool (4-8), {@link ToolKeyPool} Dual-Lane scheduling,
 * pre-flight {@link ToolUrlGuard} SSRF blocking, and short-ID image candidate registration.
 */
final class ToolSearchFetchService {
    private static final class QueryOutcome {
        final List<ToolSearchFetchModels.SearchHit> results;
        final List<ToolSearchFetchModels.ImageHit> images;
        final boolean failed;

        QueryOutcome(
                List<ToolSearchFetchModels.SearchHit> results,
                List<ToolSearchFetchModels.ImageHit> images,
                boolean failed
        ) {
            this.results = results;
            this.images = images;
            this.failed = failed;
        }
    }

    private static final class ExchangePair {
        final ToolHttpTransport.HttpResponse response;
        final ToolKeyPoolModels.KeyLease lease;

        ExchangePair(ToolHttpTransport.HttpResponse response, ToolKeyPoolModels.KeyLease lease) {
            this.response = response;
            this.lease = lease;
        }
    }

    private final ToolKeyPool keyPool;
    private final ToolHttpTransport transport;
    private final ExecutorService executor;
    private final String searchEndpoint;
    private final String fetchEndpoint;
    final ToolSearchFetchModels.ImageCandidateRegistry candidates =
            new ToolSearchFetchModels.ImageCandidateRegistry();

    ToolSearchFetchService(ToolKeyPool keyPool, ToolHttpTransport transport, ExecutorService executor) {
        this(keyPool, transport, executor, ToolKeyPool.DEEPSEEK_SEARCH_URL, ToolKeyPool.DEEPSEEK_FETCH_URL);
    }

    ToolSearchFetchService(
            ToolKeyPool keyPool,
            ToolHttpTransport transport,
            ExecutorService executor,
            String searchEndpoint,
            String fetchEndpoint
    ) {
        this.keyPool = keyPool;
        this.transport = transport;
        this.executor = executor;
        this.searchEndpoint = searchEndpoint;
        this.fetchEndpoint = fetchEndpoint;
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
        if (keyPool.slotCount() <= 0) {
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

        List<Callable<QueryOutcome>> tasks = new ArrayList<>();
        for (String q : effectiveQueries) {
            tasks.add(() -> runSingleSearch(q, mode, imageUrl, count, lane, sessionId));
        }
        List<QueryOutcome> outcomes = runBounded(tasks, concurrency);

        int failedCount = 0;
        List<ToolSearchFetchModels.SearchHit> allHits = new ArrayList<>();
        List<ToolSearchFetchModels.ImageHit> allImages = new ArrayList<>();
        for (QueryOutcome o : outcomes) {
            if (o.failed) {
                failedCount++;
            }
            allHits.addAll(o.results);
            allImages.addAll(o.images);
        }

        int limit = count * effectiveQueries.size();
        var rankedResults = ToolSearchFetchCodec.rankResults(allHits, minRerank, minAuth, limit);
        var rankedImages = ToolSearchFetchCodec.rankImages(allImages, minRerank, minAuth, limit);
        return ToolSearchFetchModels.buildSearchResponse(
                mode, effectiveQueries.size(), failedCount, concurrency, lane, startMs,
                rankedResults, rankedImages, candidates, keyPool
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

    private QueryOutcome runSingleSearch(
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
                    ToolKeyPoolModels.EndpointKind.SEARCH, lane, sessionId, 1_048_576
            );
            if (pair == null || pair.response.statusCode < 200 || pair.response.statusCode >= 300) {
                return new QueryOutcome(List.of(), List.of(), true);
            }
            ToolSearchFetchModels.ParsedSearch parsed =
                    ToolSearchFetchCodec.parseSearchBody(pair.response.body, query, mode);
            return new QueryOutcome(parsed.results, parsed.images, false);
        } catch (Exception e) {
            return new QueryOutcome(List.of(), List.of(), true);
        }
    }

    private ToolSearchFetchModels.FetchOutcome runSingleFetch(
            int index, String url, int maxChars, ToolKeyPoolModels.Lane lane, String sessionId
    ) {
        try {
            byte[] reqBytes = new JSONObject().put("url", url).put("format", "markdown")
                    .toString().getBytes(StandardCharsets.UTF_8);
            ExchangePair pair = executeWithFailover(
                    fetchEndpoint, reqBytes, ToolKeyPoolModels.EndpointKind.FETCH, lane, sessionId, 2_097_152
            );
            if (pair == null) {
                return new ToolSearchFetchModels.FetchOutcome(
                        index, ToolSearchFetchModels.buildFailedItem(url, false, "upstream fetch failed", null), false, false
                );
            }
            if (pair.response.statusCode < 200 || pair.response.statusCode >= 300) {
                String err = keyPool.redactSecrets("HTTP " + pair.response.statusCode);
                return new ToolSearchFetchModels.FetchOutcome(
                        index, ToolSearchFetchModels.buildFailedItem(url, false, err, pair.lease.slotId), false, false
                );
            }
            JSONObject item = ToolSearchFetchCodec.parseFetchItemJson(pair.response.body, url, maxChars, pair.lease.slotId);
            return new ToolSearchFetchModels.FetchOutcome(index, item, true, false);
        } catch (Exception e) {
            String msg = keyPool.redactSecrets(e.getMessage() == null ? "fetch error" : e.getMessage());
            return new ToolSearchFetchModels.FetchOutcome(
                    index, ToolSearchFetchModels.buildFailedItem(url, false, msg, null), false, false
            );
        }
    }

    private ExchangePair executeWithFailover(
            String url, byte[] body, ToolKeyPoolModels.EndpointKind endpoint,
            ToolKeyPoolModels.Lane lane, String sessionId, int maxBytes
    ) {
        Set<String> triedSlots = new HashSet<>();
        int maxAttempts = Math.min(2, Math.max(1, keyPool.slotCount()));
        for (int attempt = 0; attempt < maxAttempts; attempt++) {
            ToolKeyPoolModels.KeyLease lease = keyPool.acquire(lane, endpoint, sessionId, triedSlots);
            if (lease == null) {
                return null;
            }
            triedSlots.add(lease.slotId);
            Map<String, String> headers = new LinkedHashMap<>();
            headers.put("Content-Type", "application/json");
            headers.put("Authorization", "Bearer " + lease.apiKey);
            try {
                ToolHttpTransport.HttpResponse resp = transport.send("POST", url, headers, body, maxBytes);
                keyPool.recordOutcome(lease.slotId, resp.statusCode, resp.headers.get("retry-after"));
                if (resp.statusCode >= 200 && resp.statusCode < 300) {
                    return new ExchangePair(resp, lease);
                }
                boolean retryable = resp.statusCode == 402 || resp.statusCode == 429
                        || (resp.statusCode >= 500 && resp.statusCode < 600);
                if (!retryable || triedSlots.size() >= keyPool.slotCount()) {
                    return new ExchangePair(resp, lease);
                }
            } catch (Exception e) {
                keyPool.recordOutcome(lease.slotId, 503);
            }
        }
        return null;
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

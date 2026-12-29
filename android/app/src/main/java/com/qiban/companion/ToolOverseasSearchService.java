package com.qiban.companion;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) domestic VPN-free Bing image fallback + optional overseas multi-engine
 * search & image fan-out (Bing Global, DuckDuckGo Images, optional Google via Serper.dev, Wikipedia,
 * Wikimedia Commons, Openverse, Bangumi, Jikan). Strictly respects {@code overseas=false}.
 */
final class ToolOverseasSearchService {
    static final String SERPER_SEARCH_URL = "https://google.serper.dev/search";
    static final String SERPER_IMAGES_URL = "https://google.serper.dev/images";
    private static final long FANOUT_TASK_TIMEOUT_MS = 5_500L;
    private static final Pattern BING_M_PATTERN = Pattern.compile("m=\"(\\{[^\"]+\\})\"");
    private static final Pattern DDG_VQD_PATTERN = Pattern.compile("vqd\\s*[:=]\\s*['\"]?([0-9A-Za-z_-]{8,96})['\"]?");

    record OverseasConfig(boolean overseasEnabled, String serperApiKey) {
        static final OverseasConfig DISABLED = new OverseasConfig(false, "");
        OverseasConfig { serperApiKey = serperApiKey == null ? "" : serperApiKey.trim(); }
    }

    record SupplementOutcome(
            List<ToolSearchFetchModels.SearchHit> results,
            List<ToolSearchFetchModels.ImageHit> images,
            List<String> imageProviders,
            boolean overseasEnabled
    ) {}

    record FusedImages(List<ToolSearchFetchModels.ImageHit> images, List<String> providers) {}

    private final ToolHttpTransport transport;
    private final ExecutorService executor;
    private final Supplier<OverseasConfig> configProvider;

    ToolOverseasSearchService(
            ToolHttpTransport transport, ExecutorService executor, Supplier<OverseasConfig> configProvider
    ) {
        this.transport = transport;
        this.executor = executor;
        this.configProvider = configProvider != null ? configProvider : () -> OverseasConfig.DISABLED;
    }

    static OverseasConfig loadConfig(
            ToolKeyPoolLoader.StateReader stateReader, ToolKeyPoolLoader.VaultResolver vaultResolver
    ) {
        return ToolKeyPoolLoader.loadOverseasConfig(stateReader, vaultResolver);
    }

    boolean resolveOverseasEnabled(Boolean requestFlag) {
        if (requestFlag != null) {
            return requestFlag;
        }
        OverseasConfig cfg = configProvider.get();
        return cfg != null && cfg.overseasEnabled();
    }

    Future<SupplementOutcome> submitIfOverseas(String mode, List<String> queries, Boolean reqOverseas) {
        return resolveOverseasEnabled(reqOverseas)
                ? executor.submit(() -> supplement(mode, queries, reqOverseas, 0))
                : null;
    }

    SupplementOutcome resolveOrRun(
            Future<SupplementOutcome> future, String mode, List<String> queries,
            Boolean reqOverseas, int dsImageCount
    ) {
        if (future == null) {
            return supplement(mode, queries, reqOverseas, dsImageCount);
        }
        try {
            return future.get();
        } catch (Exception ignored) {
            return new SupplementOutcome(List.of(), List.of(), List.of(), true);
        }
    }

    SupplementOutcome supplement(String mode, List<String> queries, Boolean requestOverseas, int dsImageCount) {
        OverseasConfig cfg = configProvider.get();
        if (cfg == null) {
            cfg = OverseasConfig.DISABLED;
        }
        boolean overseas = requestOverseas != null ? requestOverseas : cfg.overseasEnabled();
        String query = firstNonEmpty(queries);
        if (query.isEmpty() || "image_to_image".equals(mode)) {
            return new SupplementOutcome(List.of(), List.of(), List.of(), overseas);
        }
        if (!overseas) {
            if (!"text_to_image".equals(mode) || dsImageCount >= 3) {
                return new SupplementOutcome(List.of(), List.of(), List.of(), false);
            }
            ToolOpenMediaProviders.ProviderBatch cn = queryBingImages("cn.bing.com", "bing-cn", query);
            return new SupplementOutcome(
                    List.of(), cn.images(), cn.images().isEmpty() ? List.of() : List.of(cn.provider()), false
            );
        }
        List<Future<ToolOpenMediaProviders.ProviderBatch>> futures = new ArrayList<>();
        for (Callable<ToolOpenMediaProviders.ProviderBatch> task : buildOverseasTasks("text_to_image".equals(mode), query, cfg.serperApiKey())) {
            futures.add(executor.submit(task));
        }
        List<ToolOpenMediaProviders.ProviderBatch> batches = new ArrayList<>();
        for (Future<ToolOpenMediaProviders.ProviderBatch> f : futures) {
            try {
                ToolOpenMediaProviders.addIfPresent(batches, f.get(FANOUT_TASK_TIMEOUT_MS, TimeUnit.MILLISECONDS));
            } catch (Exception ignored) {
                f.cancel(true);
            }
        }
        batches.sort(Comparator.comparing(ToolOpenMediaProviders.ProviderBatch::provider));
        List<ToolSearchFetchModels.SearchHit> results = new ArrayList<>();
        List<ToolSearchFetchModels.ImageHit> images = new ArrayList<>();
        Set<String> providerSet = new LinkedHashSet<>();
        for (ToolOpenMediaProviders.ProviderBatch b : batches) {
            results.addAll(b.results());
            if (!b.images().isEmpty()) {
                images.addAll(b.images());
                providerSet.add(b.provider());
            }
        }
        return new SupplementOutcome(results, images, new ArrayList<>(providerSet), true);
    }

    private List<Callable<ToolOpenMediaProviders.ProviderBatch>> buildOverseasTasks(
            boolean isImageMode, String query, String serperKey
    ) {
        List<Callable<ToolOpenMediaProviders.ProviderBatch>> tasks = new ArrayList<>();
        if (isImageMode) {
            tasks.add(() -> queryBingImages("www.bing.com", "bing-global", query));
            tasks.add(() -> queryDuckDuckGoImages(query));
            tasks.add(() -> ToolOpenMediaProviders.queryWikipedia(query, transport));
            tasks.add(() -> ToolOpenMediaProviders.queryWikimediaCommons(query, transport));
            tasks.add(() -> ToolOpenMediaProviders.queryOpenverse(query, transport));
            if (ToolOpenMediaProviders.shouldQueryAcg(query)) {
                tasks.add(() -> ToolOpenMediaProviders.queryBangumiCharacters(query, transport));
                tasks.add(() -> ToolOpenMediaProviders.queryJikanCharacters(query, transport));
            }
            if (!serperKey.isEmpty()) {
                tasks.add(() -> querySerperImages(query, serperKey));
            }
        } else {
            tasks.add(() -> ToolOpenMediaProviders.queryWikipedia(query, transport));
            if (!serperKey.isEmpty()) {
                tasks.add(() -> querySerperSearch(query, serperKey));
            }
        }
        return tasks;
    }

    static FusedImages fuseImages(
            List<ToolSearchFetchModels.ImageHit> dsImages,
            List<ToolSearchFetchModels.ImageHit> supImages,
            List<String> supProviders, int limit
    ) {
        Set<String> providerSet = new LinkedHashSet<>();
        if (dsImages != null && !dsImages.isEmpty()) { providerSet.add("deepseek"); }
        if (supProviders != null) { providerSet.addAll(supProviders); }
        Map<String, ToolSearchFetchModels.ImageHit> byNorm = new LinkedHashMap<>();
        List<ToolSearchFetchModels.ImageHit> combined = new ArrayList<>();
        if (dsImages != null) { combined.addAll(dsImages); }
        if (supImages != null) { combined.addAll(supImages); }
        for (ToolSearchFetchModels.ImageHit img : combined) {
            String key = normalizeImageDedupKey(img.url);
            if (key.isEmpty()) { continue; }
            ToolSearchFetchModels.ImageHit old = byNorm.get(key);
            if (old == null || (!hasDistinctThumb(old) && hasDistinctThumb(img)) || img.rerankScore > old.rerankScore) {
                byNorm.put(key, img);
            }
        }
        List<ToolSearchFetchModels.ImageHit> sorted = new ArrayList<>(byNorm.values());
        sorted.sort(Comparator.comparingDouble(
                (ToolSearchFetchModels.ImageHit h) -> -(h.rerankScore + (hasDistinctThumb(h) ? 0.35 : 0.0)))
                .thenComparingInt(h -> -h.authority)
                .thenComparing(h -> h.url));
        return new FusedImages(sorted.subList(0, Math.min(Math.max(1, limit), sorted.size())), new ArrayList<>(providerSet));
    }

    private ToolOpenMediaProviders.ProviderBatch queryBingImages(String host, String provider, String query) {
        String urlStr = "https://" + host + "/images/async?q="
                + ToolOpenMediaProviders.urlEncode(query) + "&first=1&count=12&mmasync=1";
        Map<String, String> headers = Map.of(
                "User-Agent", ToolSearchFetchHelpers.DESKTOP_USER_AGENT,
                "Accept", "text/html,application/xhtml+xml,*/*;q=0.8",
                "Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8"
        );
        byte[] data = ToolOpenMediaProviders.sendRequest("GET", urlStr, headers, null, transport);
        if (data == null) {
            return ToolOpenMediaProviders.ProviderBatch.empty(provider);
        }
        double score = "www.bing.com".equals(host) ? 2.9 : 2.5;
        return new ToolOpenMediaProviders.ProviderBatch(
                provider, List.of(), parseBingAsyncHtml(new String(data, StandardCharsets.UTF_8), score)
        );
    }

    static List<ToolSearchFetchModels.ImageHit> parseBingAsyncHtml(String html, double baseScore) {
        List<ToolSearchFetchModels.ImageHit> out = new ArrayList<>();
        if (html == null || html.isEmpty()) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        Matcher m = BING_M_PATTERN.matcher(html);
        while (m.find() && out.size() < 10) {
            try {
                JSONObject obj = new JSONObject(unescapeHtml(m.group(1)));
                String murl = obj.optString("murl", "").trim();
                if (murl.isEmpty() || !seen.add(murl)) {
                    continue;
                }
                ToolOpenMediaProviders.addIfPresent(out, ToolOpenMediaProviders.makeImageHit(
                        murl, obj.optString("turl", ""), ToolSearchFetchCodec.firstString(obj, "t", "desc"),
                        obj.optString("purl", ""), ToolSearchFetchCodec.optInt(obj, 0, "mw", "w"),
                        ToolSearchFetchCodec.optInt(obj, 0, "mh", "h"), baseScore, 4, true
                ));
            } catch (Exception ignored) {
            }
        }
        return out;
    }

    private ToolOpenMediaProviders.ProviderBatch queryDuckDuckGoImages(String query) {
        String enc = ToolOpenMediaProviders.urlEncode(query);
        byte[] page = ToolOpenMediaProviders.sendRequest(
                "GET", "https://duckduckgo.com/?q=" + enc + "&iax=images&ia=images",
                Map.of("User-Agent", ToolSearchFetchHelpers.DESKTOP_USER_AGENT, "Accept", "text/html,*/*;q=0.8"),
                null, transport
        );
        String vqd = page != null ? extractDuckDuckGoVqd(new String(page, StandardCharsets.UTF_8)) : null;
        if (vqd == null || vqd.isEmpty()) {
            return ToolOpenMediaProviders.ProviderBatch.empty("duckduckgo");
        }
        String apiUrl = "https://duckduckgo.com/i.js?l=wt-wt&o=json&q=" + enc
                + "&vqd=" + ToolOpenMediaProviders.urlEncode(vqd) + "&p=1";
        JSONObject root = ToolOpenMediaProviders.parseJsonObject(ToolOpenMediaProviders.sendRequest(
                "GET", apiUrl,
                Map.of("User-Agent", ToolSearchFetchHelpers.DESKTOP_USER_AGENT, "Accept", "application/json", "Referer", "https://duckduckgo.com/"),
                null, transport
        ));
        return new ToolOpenMediaProviders.ProviderBatch(
                "duckduckgo", List.of(),
                ToolOpenMediaProviders.parseImageRows(
                        root != null ? root.optJSONArray("results") : null, 10,
                        "image", "thumbnail", "title", "url", "width", "height", 2.95, 4
                )
        );
    }

    static String extractDuckDuckGoVqd(String html) {
        Matcher m = html == null ? null : DDG_VQD_PATTERN.matcher(html);
        return (m != null && m.find()) ? m.group(1) : null;
    }

    private ToolOpenMediaProviders.ProviderBatch querySerperSearch(String query, String apiKey) {
        JSONObject root = ToolOpenMediaProviders.parseJsonObject(postSerper(SERPER_SEARCH_URL, query, apiKey));
        JSONArray organic = root != null ? root.optJSONArray("organic") : null;
        List<ToolSearchFetchModels.SearchHit> results = new ArrayList<>();
        for (int i = 0; organic != null && i < Math.min(8, organic.length()); i++) {
            JSONObject row = organic.optJSONObject(i);
            String link = row != null ? row.optString("link", "").trim() : "";
            if (!ToolSearchFetchCodec.isValidPublicUrl(link)) {
                continue;
            }
            results.add(new ToolSearchFetchModels.SearchHit(
                    ToolSearchFetchCodec.truncate(ToolSearchFetchCodec.cleanInlineText(row.optString("title", link)), 200),
                    link, ToolSearchFetchCodec.truncate(ToolSearchFetchCodec.cleanInlineText(row.optString("snippet", "")), 800),
                    "Google", 3.1, 5, query
            ));
        }
        return new ToolOpenMediaProviders.ProviderBatch("google-serper", results, List.of());
    }

    private ToolOpenMediaProviders.ProviderBatch querySerperImages(String query, String apiKey) {
        JSONObject root = ToolOpenMediaProviders.parseJsonObject(postSerper(SERPER_IMAGES_URL, query, apiKey));
        return new ToolOpenMediaProviders.ProviderBatch(
                "google-serper", List.of(),
                ToolOpenMediaProviders.parseImageRows(
                        root != null ? root.optJSONArray("images") : null, 10,
                        "imageUrl", "thumbnailUrl", "title", "link", "imageWidth", "imageHeight", 3.25, 5
                )
        );
    }

    private byte[] postSerper(String url, String query, String apiKey) {
        if (apiKey == null || apiKey.isEmpty()) {
            return null;
        }
        try {
            byte[] body = new JSONObject().put("q", query).put("num", 10).toString().getBytes(StandardCharsets.UTF_8);
            Map<String, String> headers = Map.of(
                    "Content-Type", "application/json", "Accept", "application/json", "X-API-KEY", apiKey
            );
            return ToolOpenMediaProviders.sendRequest("POST", url, headers, body, transport);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static boolean hasDistinctThumb(ToolSearchFetchModels.ImageHit hit) {
        return hit.thumbnailUrl != null && !hit.thumbnailUrl.isEmpty() && !hit.thumbnailUrl.equals(hit.url);
    }

    private static String normalizeImageDedupKey(String rawUrl) {
        String trimmed = rawUrl == null ? "" : rawUrl.trim();
        if (trimmed.isEmpty()) {
            return "";
        }
        try {
            URI u = URI.create(trimmed);
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
            String scheme = u.getScheme() == null ? "https" : u.getScheme().toLowerCase(Locale.ROOT);
            return scheme + "://" + (u.getPort() > 0 ? (host + ":" + u.getPort()) : host)
                    + (u.getRawPath() == null ? "" : u.getRawPath())
                    + (u.getRawQuery() == null ? "" : ("?" + u.getRawQuery()));
        } catch (Exception ignored) {
            int hash = trimmed.indexOf('#');
            return hash >= 0 ? trimmed.substring(0, hash) : trimmed;
        }
    }

    private static String unescapeHtml(String raw) {
        return raw.replace("&quot;", "\"").replace("&amp;", "&").replace("&#39;", "'")
                .replace("&lt;", "<").replace("&gt;", ">").replace("&#x2F;", "/");
    }

    private static String firstNonEmpty(List<String> list) {
        return list == null ? "" : list.stream().filter(s -> s != null && !s.trim().isEmpty())
                .map(String::trim).findFirst().orElse("");
    }
}

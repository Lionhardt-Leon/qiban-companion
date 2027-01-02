package com.qiban.companion;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.util.Base64;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONObject;

/**
 * Android host bridge mounting the pure-JVM Wave 4A tool proxy suite onto
 * {@link WebMessageBridgeDispatcher}'s off-UI IO pool and WebView media interception.
 * Media cache lives strictly under {@code cacheDir/QibanToolMediaCache} (never in {@code .qbackup} v2).
 */
final class AndroidToolProxyBridge {
    private static final AtomicInteger THREAD_COUNTER = new AtomicInteger();

    private final ExecutorService fanOutPool;
    private final ToolKeyPool keyPool;
    private final ToolKeyPoolModels.KeyRefreshGate keyRefreshGate;
    private final ToolHttpTransport transport;
    private final ToolSearchFetchService searchFetchService;
    private final ToolMediaCacheStore mediaCacheStore;
    private final ToolWeatherService weatherService;
    private final MainActivity app;

    private AndroidToolProxyBridge(MainActivity app) {
        this.app = app;
        this.fanOutPool = Executors.newFixedThreadPool(6, r -> {
            Thread t = new Thread(r, "qiban-tool-fanout-" + THREAD_COUNTER.incrementAndGet());
            t.setDaemon(true);
            return t;
        });
        this.keyPool = new ToolKeyPool();
        this.keyRefreshGate = new ToolKeyPoolModels.KeyRefreshGate();
        this.transport = new ToolHttpTransport.Default();
        this.mediaCacheStore = new ToolMediaCacheStore(
                new File(app.cacheDirectory(), ToolMediaCacheStore.CACHE_DIR_NAME)
        );
        this.searchFetchService = new ToolSearchFetchService(
                keyPool, transport, fanOutPool, this::loadOverseasConfig
        );
        this.weatherService = new ToolWeatherService(
                transport,
                fanOutPool,
                this::loadQWeatherConfig,
                this::readCachedDeviceLocation
        );
    }

    static AndroidToolProxyBridge attach(MainActivity app) {
        if (app == null || app.isDestroyedState()) {
            return null;
        }
        return new AndroidToolProxyBridge(app);
    }

    static JSONObject handleCommand(MainActivity host, JSONObject body) throws Exception {
        if (host == null || host.toolProxy == null) {
            return bridgeError(503, "tool proxy unavailable");
        }
        return host.toolProxy.handleLocalToolApi(host, body);
    }

    static WebResourceResponse interceptIfChatMedia(String surfaceName, AndroidToolProxyBridge bridge, Uri uri) {
        return ("chat".equals(surfaceName) && bridge != null) ? bridge.tryInterceptMediaCache(uri) : null;
    }

    static void onPersistedKey(MainActivity host, String key) {
        if (host != null && host.toolProxy != null) {
            host.toolProxy.keyRefreshGate.invalidateForPersistedKey(key);
        }
    }

    JSONObject handleLocalToolApi(MainActivity host, JSONObject body) throws Exception {
        if (host == null || host.isDestroyedState()) {
            return bridgeError(503, "tool proxy unavailable");
        }
        String method = body != null ? body.optString("method", "POST").trim().toUpperCase() : "POST";
        String path = normalizeToolRoutePath(body != null ? body.optString("path", "").trim() : "");
        String query = body != null ? body.optString("query", "") : "";
        String rawBody = body != null ? body.optString("body", "{}") : "{}";

        if ("GET".equals(method) && "api/tools/media-cache".equals(path)) {
            return handleMediaCacheGet(query);
        }

        JSONObject payload;
        try {
            String trimmed = rawBody == null || rawBody.trim().isEmpty() ? "{}" : rawBody;
            payload = new JSONObject(trimmed);
        } catch (Exception e) {
            return bridgeError(400, "invalid json body");
        }

        return switch (path) {
            case "api/tools/search" -> {
                refreshKeys();
                yield toBridgeJson(searchFetchService.handleSearch(payload));
            }
            case "api/tools/fetch" -> {
                refreshKeys();
                yield toBridgeJson(searchFetchService.handleFetch(payload));
            }
            case "api/tools/media-cache" -> handleMediaCachePost(payload);
            case "api/tools/weather" -> toBridgeJson(weatherService.handleWeather(payload));
            default -> bridgeError(404, "unknown tool route");
        };
    }

    /**
     * Direct off-UI WebView interception for {@code <img src="/api/tools/media-cache?id=...">}
     * so cached anti-410 images render with zero base64 serialization overhead.
     */
    WebResourceResponse tryInterceptMediaCache(Uri uri) {
        if (uri == null || !ToolMediaCacheCodec.isMediaCachePath(uri.getPath())) {
            return null;
        }
        String id = uri.getQueryParameter("id");
        if (!ToolMediaCacheCodec.isValidImageId(id)) {
            return LocalOrigin.error(400, "invalid media cache id");
        }
        ToolMediaCacheCodec.CachedImage img = mediaCacheStore.readCachedImage(id);
        if (img == null) {
            return LocalOrigin.error(404, "cached media not found");
        }
        WebResourceResponse resp = new WebResourceResponse(
                img.mime,
                null,
                new ByteArrayInputStream(img.data)
        );
        resp.setStatusCodeAndReasonPhrase(200, "OK");
        resp.setResponseHeaders(Map.of(
                "Cache-Control", "no-store",
                "X-Content-Type-Options", "nosniff"
        ));
        return resp;
    }

    void shutdown() {
        fanOutPool.shutdownNow();
    }

    private JSONObject handleMediaCachePost(JSONObject payload) throws Exception {
        String rawId = payload.optString("id", "").trim();
        String rawUrl = payload.optString("url", "").trim();
        String fallbackUrl = ToolSearchFetchCodec.firstString(payload, "thumbnailUrl", "fallbackUrl");
        if (!rawId.isEmpty()) {
            ToolSearchFetchModels.ImageCandidate candidate = searchFetchService.resolveCandidate(rawId);
            if (candidate != null) {
                if (rawUrl.isEmpty()) {
                    rawUrl = candidate.url;
                }
                if (fallbackUrl.isEmpty() && candidate.thumbnailUrl != null
                        && !candidate.thumbnailUrl.isEmpty() && !candidate.thumbnailUrl.equals(rawUrl)) {
                    fallbackUrl = candidate.thumbnailUrl;
                }
            }
        }
        if (rawUrl.isEmpty()) {
            return bridgeError(400, "missing url or unknown candidate id");
        }
        try {
            ToolMediaCacheCodec.CacheResult stored = mediaCacheStore.cacheRemoteImage(
                    rawId.isEmpty() ? null : rawId,
                    rawUrl,
                    fallbackUrl.isEmpty() ? null : fallbackUrl,
                    transport
            );
            JSONObject resp = new JSONObject()
                    .put("ok", true)
                    .put("id", stored.id)
                    .put("mime", stored.mime)
                    .put("bytes", stored.bytes)
                    .put("cached", true)
                    .put("fallbackUsed", stored.usedFallback)
                    .put("localUrl", "api/tools/media-cache?id=" + stored.id)
                    .put("evictedCount", stored.evictedCount)
                    .put("totalBytes", stored.totalBytes);
            return new JSONObject().put("status", 200).put("body", resp);
        } catch (ToolUrlGuard.BlockedUrlException blocked) {
            return bridgeError(400, blocked.getMessage());
        } catch (ToolMediaCacheCodec.MediaCacheException cacheErr) {
            return bridgeError(cacheErr.httpStatus, cacheErr.getMessage());
        } catch (Exception e) {
            return bridgeError(500, e.getMessage() == null ? "media cache failed" : e.getMessage());
        }
    }

    private JSONObject handleMediaCacheGet(String query) throws Exception {
        String id = parseQueryParam(query, "id");
        if (!ToolMediaCacheCodec.isValidImageId(id)) {
            return bridgeError(400, "invalid or missing id");
        }
        ToolMediaCacheCodec.CachedImage img = mediaCacheStore.readCachedImage(id);
        if (img == null) {
            return bridgeError(404, "cached media not found");
        }
        String b64 = Base64.encodeToString(img.data, Base64.NO_WRAP);
        return new JSONObject()
                .put("status", 200)
                .put("mime", img.mime)
                .put("isBinary", true)
                .put("bodyBase64", b64)
                .put("dataUrl", "data:" + img.mime + ";base64," + b64);
    }

    private void refreshKeys() {
        long gen = keyRefreshGate.beginRefreshIfNeeded();
        if (gen < 0L) {
            return;
        }
        try {
            String mainEndpoint = "";
            String mainKey = "";
            String searchEndpoint = "";
            String searchProtocol = "";
            String searchKey = "";
            if (app.store != null && app.network != null && app.vault != null) {
                JSONObject settings = app.store.settings();
                mainEndpoint = settings.optString("endpoint", "");
                if (!mainEndpoint.isEmpty()) {
                    try {
                        mainKey = app.vault.get("main:" + NetworkBroker.endpoint(mainEndpoint, "chat/completions"));
                    } catch (Exception ignored) {
                    }
                }
                JSONObject search = app.network.service("search");
                if (search != null && search.optBoolean("enabled", false)) {
                    searchEndpoint = search.optString("endpoint", "");
                    searchProtocol = search.optString("apiProtocol", "");
                    try {
                        searchKey = app.network.key(search);
                    } catch (Exception ignored) {
                    }
                }
            }
            List<ToolKeyPoolModels.KeySlot> slots = ToolKeyPoolLoader.loadSlots(
                    key -> app.packs != null ? app.packs.readChatStateValue(key) : null,
                    (token, targetUrl) -> app.vault != null ? app.vault.resolve(token, targetUrl) : "",
                    mainEndpoint,
                    mainKey,
                    searchEndpoint,
                    searchProtocol,
                    searchKey
            );
            keyPool.reload(slots);
        } catch (Exception ignored) {
        } finally {
            keyRefreshGate.finishRefresh(gen);
        }
    }

    private static String normalizeToolRoutePath(String rawPath) {
        if (rawPath == null || rawPath.isEmpty() || rawPath.contains("..") || rawPath.indexOf('\\') >= 0) {
            return "";
        }
        String trimmed = rawPath.startsWith("/") ? rawPath.substring(1) : rawPath;
        int idx = trimmed.indexOf("api/tools/");
        return idx >= 0 ? trimmed.substring(idx) : trimmed;
    }

    private ToolOverseasSearchService.OverseasConfig loadOverseasConfig() {
        return ToolOverseasSearchService.loadConfig(
                key -> app.packs != null ? app.packs.readChatStateValue(key) : null,
                (token, targetUrl) -> app.vault != null ? app.vault.resolve(token, targetUrl) : ""
        );
    }

    private ToolWeatherNormalization.QWeatherConfig loadQWeatherConfig() {
        return ToolWeatherNormalization.loadQWeatherConfig(
                key -> app.packs != null ? app.packs.readChatStateValue(key) : null,
                (token, targetUrl) -> app.vault != null ? app.vault.resolve(token, targetUrl) : ""
        );
    }

    @SuppressLint("MissingPermission")
    private ToolWeatherService.Coordinates readCachedDeviceLocation() {
        try {
            boolean hasFine = app.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            boolean hasCoarse = app.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            if (!hasFine && !hasCoarse) {
                return null;
            }
            LocationManager lm = (LocationManager) app.getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) {
                return null;
            }
            Location best = null;
            for (String provider : List.of(LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER)) {
                try {
                    Location loc = lm.getLastKnownLocation(provider);
                    if (loc != null && (best == null || loc.getTime() > best.getTime())) {
                        best = loc;
                    }
                } catch (SecurityException ignored) {
                }
            }
            return best == null ? null : new ToolWeatherService.Coordinates(best.getLatitude(), best.getLongitude());
        } catch (Exception ignored) {
            return null;
        }
    }

    private static JSONObject toBridgeJson(ToolSearchFetchModels.ApiResult result) throws Exception {
        return new JSONObject()
                .put("status", result.status)
                .put("body", result.body);
    }

    private static JSONObject bridgeError(int status, String message) throws Exception {
        return new JSONObject()
                .put("status", status)
                .put("body", new JSONObject().put("ok", false).put("error", message == null ? "tool error" : message));
    }

    private static String parseQueryParam(String query, String key) {
        if (query == null || query.isEmpty()) {
            return "";
        }
        String raw = query.startsWith("?") ? query.substring(1) : query;
        for (String pair : raw.split("&")) {
            String[] kv = pair.split("=", 2);
            if (kv.length >= 1 && key.equals(Uri.decode(kv[0]))) {
                return kv.length > 1 ? Uri.decode(kv[1]) : "";
            }
        }
        return "";
    }
}

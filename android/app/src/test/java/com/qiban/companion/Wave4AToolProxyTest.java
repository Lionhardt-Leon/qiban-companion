package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public final class Wave4AToolProxyTest {
    private static byte[] fakePng(int totalBytes) {
        byte[] header = new byte[] {
                (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D
        };
        byte[] out = new byte[Math.max(header.length, totalBytes)];
        System.arraycopy(header, 0, out, 0, header.length);
        for (int i = header.length; i < out.length; i++) {
            out[i] = 0x42;
        }
        return out;
    }

    @Test
    public void dualLaneStickyCircuitBreakerCooldownAndFetch25QpsSpillover() {
        AtomicLong clock = new AtomicLong(1_000_000L);
        ToolKeyPool pool = new ToolKeyPool(
                List.of(
                        new ToolKeyPoolModels.KeySlot("primary", "sk-primary-secret-1111"),
                        new ToolKeyPoolModels.KeySlot("backup-1", "sk-backup-secret-2222")
                ),
                25,
                60_000L,
                clock::get
        );

        ToolKeyPoolModels.KeyLease l1 = pool.acquireSticky("sess-a", ToolKeyPoolModels.EndpointKind.SEARCH, null);
        ToolKeyPoolModels.KeyLease l2 = pool.acquireSticky("sess-a", ToolKeyPoolModels.EndpointKind.SEARCH, null);
        assertEquals("primary", l1.slotId);
        assertEquals("primary", l2.slotId);
        assertFalse(l1.toString().contains("sk-primary-secret-1111"));

        // 1x 5xx does not trip; 2nd consecutive 5xx trips to backup-1.
        pool.recordOutcome("primary", 502);
        assertEquals("primary", pool.acquireSticky("sess-a", ToolKeyPoolModels.EndpointKind.SEARCH, null).slotId);
        pool.recordOutcome("primary", 503);
        assertEquals("backup-1", pool.acquireSticky("sess-a", ToolKeyPoolModels.EndpointKind.SEARCH, null).slotId);

        // 402 trips backup-1 immediately; after 60s primary recovers.
        pool.recordOutcome("backup-1", 402);
        clock.addAndGet(60_001L);
        assertEquals("primary", pool.acquireSticky("sess-b", ToolKeyPoolModels.EndpointKind.SEARCH, null).slotId);

        // Lane B /v1/tools/fetch 25 QPS per-slot soft cap spills across primary & backup-1.
        int primaryHits = 0;
        int backupHits = 0;
        for (int i = 0; i < 50; i++) {
            ToolKeyPoolModels.KeyLease lease = pool.acquireFanOut(ToolKeyPoolModels.EndpointKind.FETCH, null);
            assertFalse(lease.softThrottled);
            if ("primary".equals(lease.slotId)) {
                primaryHits++;
            } else if ("backup-1".equals(lease.slotId)) {
                backupHits++;
            }
        }
        assertEquals(25, primaryHits);
        assertEquals(25, backupHits);
        assertTrue(pool.acquireFanOut(ToolKeyPoolModels.EndpointKind.FETCH, null).softThrottled);

        String scrubbed = pool.redactSecrets("Bearer sk-primary-secret-1111 failed sk-backup-secret-2222");
        assertFalse(scrubbed.contains("sk-primary-secret-1111"));
        assertFalse(scrubbed.contains("sk-backup-secret-2222"));
    }

    @Test
    public void vaultKeyLoaderReusesExistingProtectedKeysAndFiltersNonDeepSeek() {
        Map<String, String> storage = Map.of(
                "fritia_tool_config",
                "{\"search\":{\"baseUrl\":\"https://api.deepseek.com/v1\",\"apiKey\":\"qiban-vault:tok_primary\"}}",
                "fritia_qiban_group_pool_v1",
                "{\"extraKeysText\":\"qiban-vault:tok_backup | https://api.deepseek.com/v1\\nqiban-vault:tok_other | https://api.openai.com/v1\"}"
        );
        List<ToolKeyPoolModels.KeySlot> slots = ToolKeyPoolLoader.loadSlots(
                storage::get,
                (token, targetUrl) -> {
                    if ("qiban-vault:tok_primary".equals(token) && targetUrl.contains("api.deepseek.com")) {
                        return "sk-ds-primary-9999";
                    }
                    if ("qiban-vault:tok_backup".equals(token) && targetUrl.contains("api.deepseek.com")) {
                        return "sk-ds-backup-8888";
                    }
                    throw new IllegalArgumentException("unexpected vault resolution");
                },
                "", "", "", "", ""
        );
        assertEquals(2, slots.size());
        assertEquals("primary", slots.get(0).slotId);
        assertEquals("backup-1", slots.get(1).slotId);
    }

    @Test
    public void ssrfGuardBlocksInternalLoopbackLinkLocalAndNonHttp() throws Exception {
        List<String> blocked = List.of(
                "http://127.0.0.1/admin",
                "http://localhost:8080/secret",
                "http://169.254.169.254/latest/meta-data/",
                "http://10.0.0.5/internal",
                "http://172.16.12.3/private",
                "http://192.168.1.1/router",
                "http://[::1]/loopback",
                "http://[::ffff:127.0.0.1]/mapped",
                "http://2130706433/decimal",
                "file:///etc/passwd",
                "ftp://example.com/file"
        );
        for (String raw : blocked) {
            try {
                ToolUrlGuard.validatePublicHttpUrl(raw);
                fail("Expected SSRF block for " + raw);
            } catch (ToolUrlGuard.BlockedUrlException expected) {
                assertNotNull(expected.getMessage());
            }
        }
        assertEquals("example.com", ToolUrlGuard.validatePublicHttpUrl("https://example.com/docs").getHost());
    }

    @Test
    public void searchRankingShortIdsFetchFailoverAndAnti410LruCache() throws Exception {
        File tempDir = Files.createTempDirectory("qiban-tool-cache-test").toFile();
        ExecutorService exec = Executors.newFixedThreadPool(4);
        try {
            AtomicLong clock = new AtomicLong(5_000_000L);
            ToolKeyPool pool = new ToolKeyPool(
                    List.of(
                            new ToolKeyPoolModels.KeySlot("primary", "sk-ds-main-1111"),
                            new ToolKeyPoolModels.KeySlot("backup-1", "sk-ds-back-2222")
                    ),
                    25,
                    60_000L,
                    clock::get
            );
            byte[] pngA = fakePng(1200);
            byte[] pngB = fakePng(1200);
            byte[] pngC = fakePng(1200);

            ToolHttpTransport mockTransport = (method, url, headers, body, maxBytes) -> {
                String auth = headers != null ? headers.getOrDefault("Authorization", "") : "";
                if (url.contains("/v1/tools/search")) {
                    String json = "{\"results\":["
                            + "{\"title\":\"High\",\"url\":\"https://example.org/high\",\"summary\":\"s1\",\"rerank_score\":2.4,\"authority\":4},"
                            + "{\"title\":\"Low\",\"url\":\"https://example.org/low\",\"summary\":\"noise\",\"rerank_score\":0.4,\"authority\":1},"
                            + "{\"title\":\"Mid\",\"url\":\"https://example.org/mid\",\"summary\":\"s2\",\"rerank_score\":1.8,\"authority\":3},"
                            + "{\"title\":\"Top\",\"url\":\"https://example.org/top\",\"summary\":\"s3\",\"rerank_score\":2.8,\"authority\":5}"
                            + "],\"images\":["
                            + "{\"image_url\":\"https://img.example.org/a.png\",\"title\":\"Cat A\",\"rerank_score\":2.3,\"authority\":4,\"width\":800,\"height\":600}"
                            + "]}";
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), json.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("/v1/tools/fetch")) {
                    if (auth.contains("sk-ds-main-1111")) {
                        return new ToolHttpTransport.HttpResponse(429, Map.of(), "{\"error\":\"rate limit\"}".getBytes(StandardCharsets.UTF_8));
                    }
                    String md = "A".repeat(700);
                    String json = "{\"title\":\"Doc\",\"markdown\":\"" + md + "\",\"site_name\":\"Example\"}";
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), json.getBytes(StandardCharsets.UTF_8));
                }
                if ("https://img.example.org/a.png".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of("content-type", "image/png"), pngA);
                }
                if ("https://img.example.org/b.png".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of("content-type", "image/png"), pngB);
                }
                if ("https://img.example.org/c.png".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of("content-type", "image/png"), pngC);
                }
                if ("https://img.example.org/bad.png".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of("content-type", "image/png"), "<html>bad</html>".getBytes(StandardCharsets.UTF_8));
                }
                return new ToolHttpTransport.HttpResponse(404, Map.of(), new byte[0]);
            };

            ToolSearchFetchService sf = new ToolSearchFetchService(pool, mockTransport, exec);
            JSONObject searchReq = new JSONObject()
                    .put("mode", "text_to_image")
                    .put("queries", new JSONArray().put("cat").put("kitten"))
                    .put("minRerankScore", 1.5)
                    .put("minAuthority", 3);
            ToolSearchFetchModels.ApiResult searchRes = sf.handleSearch(searchReq);
            assertEquals(200, searchRes.status);
            assertEquals(3, searchRes.body.getJSONArray("results").length());
            assertEquals("https://example.org/top", searchRes.body.getJSONArray("results").getJSONObject(0).getString("url"));
            assertEquals("img_1", searchRes.body.getJSONArray("images").getJSONObject(0).getString("id"));
            assertNotNull(sf.resolveCandidate("img_1"));

            JSONObject fetchReq = new JSONObject()
                    .put("urls", new JSONArray().put("http://127.0.0.1/bad").put("https://example.org/top"))
                    .put("maxChars", 500);
            ToolSearchFetchModels.ApiResult fetchRes = sf.handleFetch(fetchReq);
            assertEquals(200, fetchRes.status);
            JSONArray items = fetchRes.body.getJSONArray("items");
            assertTrue(items.getJSONObject(0).getBoolean("blocked"));
            assertTrue(items.getJSONObject(1).getBoolean("ok"));
            assertTrue(items.getJSONObject(1).getBoolean("truncated"));
            assertEquals(500, items.getJSONObject(1).getInt("charCount"));
            assertEquals("backup-1", items.getJSONObject(1).getString("slotId"));

            // Anti-410 cache: magic-byte validation + LRU eviction
            ToolMediaCacheStore cache = new ToolMediaCacheStore(tempDir, 2_000, 2_600L, clock::get);
            ToolMediaCacheCodec.CacheResult resA = cache.cacheRemoteImage("img_1", sf.resolveCandidate("img_1").url, mockTransport);
            assertEquals("image/png", resA.mime);
            assertEquals(1200, resA.bytes);

            try {
                cache.cacheRemoteImage("img_bad", "https://img.example.org/bad.png", mockTransport);
                fail("Expected invalid magic bytes rejection");
            } catch (ToolMediaCacheCodec.MediaCacheException expected) {
                assertEquals(422, expected.httpStatus);
            }

            clock.addAndGet(100L);
            cache.cacheRemoteImage("img_b", "https://img.example.org/b.png", mockTransport);
            // Touch img_1 so img_b becomes LRU victim when img_c is inserted.
            clock.addAndGet(100L);
            ToolMediaCacheCodec.CachedImage readA = cache.readCachedImage("img_1");
            assertNotNull(readA);
            assertArrayEquals(pngA, readA.data);

            clock.addAndGet(100L);
            ToolMediaCacheCodec.CacheResult resC = cache.cacheRemoteImage("img_c", "https://img.example.org/c.png", mockTransport);
            assertEquals(1, resC.evictedCount);
            assertEquals(List.of("img_1", "img_c"), cache.snapshotStats().ids);
        } finally {
            exec.shutdownNow();
            deleteRecursively(tempDir);
        }
    }

    @Test
    public void weatherNormalizationQWeatherUpgradeAndOpenMeteoFallback() throws Exception {
        ExecutorService exec = Executors.newFixedThreadPool(3);
        try {
            ToolHttpTransport fallbackTransport = (method, url, headers, body, maxBytes) -> {
                if (url.contains("qweatherapi.com")) {
                    return new ToolHttpTransport.HttpResponse(500, Map.of(), "{\"code\":\"500\"}".getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("geocoding-api.open-meteo.com")) {
                    String geo = "{\"results\":[{\"name\":\"上海\",\"admin1\":\"上海市\",\"country\":\"中国\",\"latitude\":31.2304,\"longitude\":121.4737,\"timezone\":\"Asia/Shanghai\"}]}";
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), geo.getBytes(StandardCharsets.UTF_8));
                }
                String om = "{\"timezone\":\"Asia/Shanghai\","
                        + "\"current\":{\"time\":\"2026-12-29T11:00\",\"temperature_2m\":18.5,\"apparent_temperature\":17.8,\"relative_humidity_2m\":62,\"wind_speed_10m\":12.4,\"weather_code\":2,\"is_day\":1},"
                        + "\"hourly\":{\"time\":[\"2026-12-29T11:00\"],\"temperature_2m\":[18.5],\"precipitation_probability\":[10],\"weather_code\":[2]},"
                        + "\"daily\":{\"time\":[\"2026-12-29\"],\"temperature_2m_min\":[11.2],\"temperature_2m_max\":[19.6],\"precipitation_probability_max\":[20],\"uv_index_max\":[4.2],\"weather_code\":[2]}}";
                return new ToolHttpTransport.HttpResponse(200, Map.of(), om.getBytes(StandardCharsets.UTF_8));
            };

            ToolWeatherService service = new ToolWeatherService(
                    fallbackTransport,
                    exec,
                    () -> new ToolWeatherNormalization.QWeatherConfig("https://dev.qweatherapi.com", "qw-secret"),
                    () -> null
            );
            JSONObject req = new JSONObject().put("city", "上海").put("days", 7).put("useDeviceLocation", true);
            ToolSearchFetchModels.ApiResult res = service.handleWeather(req);
            assertEquals(200, res.status);
            assertEquals("qiban-widget/1", res.body.getString("schema"));
            assertEquals("weather", res.body.getString("kind"));
            assertEquals("open-meteo", res.body.getString("provider"));
            assertEquals("qweather", res.body.getJSONObject("meta").getString("fallbackFrom"));
            assertFalse(res.body.getJSONObject("meta").getBoolean("usedDeviceLocation"));
            assertEquals("多云", res.body.getJSONObject("current").getString("condition"));
            assertEquals("partly-cloudy", res.body.getJSONObject("current").getString("icon"));
            assertEquals(18.5, res.body.getJSONObject("current").getDouble("tempC"), 0.01);
        } finally {
            exec.shutdownNow();
        }
    }

    @Test
    public void mediaCacheTwoHopRedirectSsrfBlockAndSingleFlightDedup() throws Exception {
        File tempDir = Files.createTempDirectory("qiban-tool-sf-test").toFile();
        ExecutorService exec = Executors.newFixedThreadPool(4);
        try {
            byte[] png = fakePng(900);
            AtomicInteger hop0Hits = new AtomicInteger();
            AtomicInteger finalHits = new AtomicInteger();
            CountDownLatch started = new CountDownLatch(1);
            CountDownLatch release = new CountDownLatch(1);

            ToolHttpTransport redirectTransport = (method, url, headers, body, maxBytes) -> {
                if ("https://cdn.example.org/hop0".equals(url)) {
                    hop0Hits.incrementAndGet();
                    return new ToolHttpTransport.HttpResponse(302, Map.of("location", "https://cdn.example.org/hop1"), new byte[0]);
                }
                if ("https://cdn.example.org/hop1".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(301, Map.of("location", "/final.png"), new byte[0]);
                }
                if ("https://cdn.example.org/final.png".equals(url)) {
                    finalHits.incrementAndGet();
                    started.countDown();
                    try {
                        release.await();
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                    }
                    return new ToolHttpTransport.HttpResponse(200, Map.of("content-type", "image/png"), png);
                }
                if ("https://cdn.example.org/hop3-0".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(302, Map.of("location", "https://cdn.example.org/hop3-1"), new byte[0]);
                }
                if ("https://cdn.example.org/hop3-1".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(302, Map.of("location", "https://cdn.example.org/hop3-2"), new byte[0]);
                }
                if ("https://cdn.example.org/hop3-2".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(302, Map.of("location", "https://cdn.example.org/final.png"), new byte[0]);
                }
                if ("https://cdn.example.org/ssrf".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(302, Map.of("location", "http://127.0.0.1/private.png"), new byte[0]);
                }
                return new ToolHttpTransport.HttpResponse(404, Map.of(), new byte[0]);
            };

            ToolMediaCacheStore store = new ToolMediaCacheStore(tempDir);
            Future<ToolMediaCacheCodec.CacheResult> f1 = exec.submit(() ->
                    store.cacheRemoteImage("img_sf", "https://cdn.example.org/hop0", redirectTransport));
            started.await();
            Future<ToolMediaCacheCodec.CacheResult> f2 = exec.submit(() ->
                    store.cacheRemoteImage("img_sf", "https://cdn.example.org/hop0", redirectTransport));
            Future<ToolMediaCacheCodec.CacheResult> f3 = exec.submit(() ->
                    store.cacheRemoteImage("img_sf", "https://cdn.example.org/hop0", redirectTransport));
            Thread.sleep(30);
            release.countDown();

            assertEquals(900, f1.get().bytes);
            assertEquals(900, f2.get().bytes);
            assertEquals(900, f3.get().bytes);
            assertEquals(1, hop0Hits.get());
            assertEquals(1, finalHits.get());

            try {
                store.cacheRemoteImage("img_hop3", "https://cdn.example.org/hop3-0", redirectTransport);
                fail("Expected 3rd redirect hop failure");
            } catch (ToolMediaCacheCodec.MediaCacheException expected) {
                assertEquals(502, expected.httpStatus);
            }

            try {
                store.cacheRemoteImage("img_ssrf", "https://cdn.example.org/ssrf", redirectTransport);
                fail("Expected SSRF block on redirect");
            } catch (ToolUrlGuard.BlockedUrlException expected) {
                assertTrue(expected.ssrfBlocked);
            }
        } finally {
            exec.shutdownNow();
            deleteRecursively(tempDir);
        }
    }

    @Test
    public void retryAfterTtlDirtyInvalidationSubpathAndExportCodec() throws Exception {
        AtomicLong clock = new AtomicLong(2_000_000L);
        ToolKeyPool pool = new ToolKeyPool(
                List.of(
                        new ToolKeyPoolModels.KeySlot("primary", "sk-main-1111"),
                        new ToolKeyPoolModels.KeySlot("backup-1", "sk-back-2222")
                ),
                25,
                60_000L,
                clock::get
        );

        assertEquals(Long.valueOf(5_000L), ToolKeyPoolModels.parseRetryAfterMs("1", clock.get()));
        assertEquals(Long.valueOf(300_000L), ToolKeyPoolModels.parseRetryAfterMs("999", clock.get()));
        pool.recordOutcome("primary", 429, "12");
        assertEquals("backup-1", pool.acquireSticky("s1", ToolKeyPoolModels.EndpointKind.SEARCH, null).slotId);
        clock.addAndGet(12_001L);
        assertEquals("primary", pool.acquireSticky("s2", ToolKeyPoolModels.EndpointKind.SEARCH, null).slotId);

        // 5-second TTL + dirty invalidation gate.
        ToolKeyPoolModels.KeyRefreshGate gate = new ToolKeyPoolModels.KeyRefreshGate(5_000L, clock::get);
        long g1 = gate.beginRefreshIfNeeded();
        assertTrue(g1 > 0L);
        gate.finishRefresh(g1);
        clock.addAndGet(2_000L);
        assertEquals(-1L, gate.beginRefreshIfNeeded());

        gate.invalidateForPersistedKey("unrelated_key");
        assertEquals(-1L, gate.beginRefreshIfNeeded());
        gate.invalidateForPersistedKey("fritia_tool_config");
        long g2 = gate.beginRefreshIfNeeded();
        assertTrue(g2 > g1);
        gate.finishRefresh(g2);

        clock.addAndGet(5_001L);
        assertTrue(gate.beginRefreshIfNeeded() > 0L);

        // Subpath matching for WebViewAssetLoader & traversal rejection.
        assertTrue(ToolMediaCacheCodec.isMediaCachePath("/api/tools/media-cache"));
        assertTrue(ToolMediaCacheCodec.isMediaCachePath("/chat-shell/api/tools/media-cache"));
        assertFalse(ToolMediaCacheCodec.isMediaCachePath("/../api/tools/media-cache"));

        // Export file codec traversal guard & write to QibanExports/.
        File tempDir = Files.createTempDirectory("qiban-export-codec-test").toFile();
        try {
            assertNull(ToolExportFileCodec.sanitizeFilename("../evil.png"));
            assertNull(ToolExportFileCodec.sanitizeFilename("sub/evil.csv"));
            ToolExportFileCodec.PreparedExport prepared = ToolExportFileCodec.writeExportFile(
                    tempDir, "demo_chart.csv", "text/csv;charset=utf-8", null, "k,v\n1,2\n"
            );
            assertEquals("demo_chart.csv", prepared.filename);
            assertTrue(prepared.file.isFile());
            assertTrue(prepared.file.getParentFile().getName().equals("QibanExports"));
        } finally {
            deleteRecursively(tempDir);
        }
    }

    private static void deleteRecursively(File f) {
        if (f == null || !f.exists()) {
            return;
        }
        File[] children = f.listFiles();
        if (children != null) {
            for (File c : children) {
                deleteRecursively(c);
            }
        }
        f.delete();
    }
}

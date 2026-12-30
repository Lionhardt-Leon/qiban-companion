package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public final class Wave4EOverseasImageTest {
    private static byte[] fakePng(int totalBytes) {
        byte[] header = new byte[] {
                (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D
        };
        byte[] out = new byte[Math.max(header.length, totalBytes)];
        System.arraycopy(header, 0, out, 0, header.length);
        for (int i = header.length; i < out.length; i++) {
            out[i] = 0x33;
        }
        return out;
    }

    @Test
    public void overseasFalseUsesCnBingFallbackAndNeverTouchesOverseasHosts() throws Exception {
        ExecutorService exec = Executors.newFixedThreadPool(4);
        try {
            ToolKeyPool pool = new ToolKeyPool(
                    List.of(new ToolKeyPoolModels.KeySlot("primary", "sk-ds-test-1111")),
                    25, 60_000L, System::currentTimeMillis
            );
            String bingHtml = "<a class=\"iusc\" m=\"{&quot;murl&quot;:&quot;https://img.example.cn/furina_orig.jpg&quot;,"
                    + "&quot;turl&quot;:&quot;https://tse1.mm.bing.net/th?id=OIP.cn1&quot;,"
                    + "&quot;t&quot;:&quot;芙宁娜立绘&quot;,&quot;purl&quot;:&quot;https://example.cn/p1&quot;,"
                    + "&quot;mw&quot;:1024,&quot;mh&quot;:1536}\"></a>";
            List<String> touched = new CopyOnWriteArrayList<>();
            ToolHttpTransport transport = (method, url, headers, body, maxBytes) -> {
                touched.add(url);
                if (url.contains("/v1/tools/search")) {
                    return new ToolHttpTransport.HttpResponse(
                            200, Map.of(), "{\"results\":[],\"images\":[]}".getBytes(StandardCharsets.UTF_8)
                    );
                }
                if (url.contains("cn.bing.com/images/async")) {
                    return new ToolHttpTransport.HttpResponse(
                            200, Map.of("content-type", "text/html"), bingHtml.getBytes(StandardCharsets.UTF_8)
                    );
                }
                return new ToolHttpTransport.HttpResponse(404, Map.of(), new byte[0]);
            };

            ToolSearchFetchService svc = new ToolSearchFetchService(
                    pool, transport, exec,
                    () -> new ToolOverseasSearchService.OverseasConfig(false, "serper-must-not-run")
            );
            ToolSearchFetchModels.ApiResult res = svc.handleSearch(
                    new JSONObject().put("mode", "text_to_image").put("query", "芙宁娜 立绘").put("overseas", false)
            );
            assertEquals(200, res.status);
            assertTrue(res.body.getBoolean("ok"));
            JSONArray imgs = res.body.getJSONArray("images");
            assertEquals(1, imgs.length());
            assertEquals("https://img.example.cn/furina_orig.jpg", imgs.getJSONObject(0).getString("url"));
            assertEquals("https://tse1.mm.bing.net/th?id=OIP.cn1", imgs.getJSONObject(0).getString("thumbnailUrl"));

            JSONObject meta = res.body.getJSONObject("meta");
            assertFalse(meta.getBoolean("overseasEnabled"));
            assertEquals("bing-cn", meta.getJSONArray("imageProviders").getString(0));

            List<String> forbidden = List.of(
                    "www.bing.com", "duckduckgo.com", "google.serper.dev",
                    "wikipedia.org", "commons.wikimedia.org", "api.openverse.org",
                    "api.bgm.tv", "api.jikan.moe"
            );
            for (String host : forbidden) {
                for (String seen : touched) {
                    assertFalse("overseas=false must never touch " + host, seen.contains(host));
                }
            }
        } finally {
            exec.shutdownNow();
        }
    }

    @Test
    public void overseasTrueFanoutHitsAllSixKeylessSourcesAndOptionalSerperGoogle() throws Exception {
        ExecutorService exec = Executors.newFixedThreadPool(8);
        try {
            ToolKeyPool emptyPool = new ToolKeyPool(List.of(), 25, 60_000L, System::currentTimeMillis);
            String bingGlobal = "<a m=\"{&quot;murl&quot;:&quot;https://art.example.com/bing_char.png&quot;,"
                    + "&quot;turl&quot;:&quot;https://tse2.mm.bing.net/th?id=OIP.gl1&quot;,"
                    + "&quot;t&quot;:&quot;Bing Global Char&quot;,&quot;mw&quot;:800,&quot;mh&quot;:1200}\"></a>";
            String ddgHtml = "<script>vqd='4-1234567890abcdef';</script>";
            String ddgJson = "{\"results\":[{\"image\":\"https://cdn.example.org/ddg_art.jpg\","
                    + "\"thumbnail\":\"https://external-content.duckduckgo.com/iu/?u=ddg1\","
                    + "\"title\":\"DDG Art\",\"url\":\"https://site.example.org/ddg\",\"width\":900,\"height\":900}]}";
            String wikiJson = "{\"query\":{\"pages\":{\"1\":{\"index\":1,\"title\":\"Furina\","
                    + "\"fullurl\":\"https://zh.wikipedia.org/wiki/Furina\",\"extract\":\"水神角色简介\","
                    + "\"original\":{\"source\":\"https://upload.wikimedia.org/wikipedia/commons/furina_wiki.png\",\"width\":1000,\"height\":1000},"
                    + "\"thumbnail\":{\"source\":\"https://upload.wikimedia.org/wikipedia/commons/thumb/furina_800.png\",\"width\":800,\"height\":800}}}}}";
            String commonsJson = "{\"query\":{\"pages\":{\"2\":{\"title\":\"File:Furina_cosplay.jpg\","
                    + "\"imageinfo\":[{\"url\":\"https://upload.wikimedia.org/wikipedia/commons/c1.jpg\","
                    + "\"thumburl\":\"https://upload.wikimedia.org/wikipedia/commons/thumb/c1_960.jpg\","
                    + "\"descriptionurl\":\"https://commons.wikimedia.org/wiki/File:Furina_cosplay.jpg\","
                    + "\"mime\":\"image/jpeg\",\"width\":1200,\"height\":800}]}}}}";
            String openverseJson = "{\"results\":[{\"url\":\"https://live.staticflickr.com/open1.jpg\","
                    + "\"thumbnail\":\"https://api.openverse.org/v1/images/thumb/open1.jpg\","
                    + "\"title\":\"Openverse Shot\",\"foreign_landing_url\":\"https://flickr.com/p/1\",\"width\":1024,\"height\":768}]}";
            String bgmJson = "{\"data\":[{\"id\":12345,\"name\":\"芙宁娜\",\"summary\":\"枫丹大明星\","
                    + "\"images\":{\"large\":\"https://lain.bgm.tv/pic/crt/l/furina.jpg\","
                    + "\"medium\":\"https://lain.bgm.tv/pic/crt/m/furina.jpg\"}}]}";
            String jikanJson = "{\"data\":[{\"name\":\"Furina\",\"url\":\"https://myanimelist.net/character/1\","
                    + "\"images\":{\"jpg\":{\"image_url\":\"https://cdn.myanimelist.net/images/characters/furina.jpg\"},"
                    + "\"webp\":{\"image_url\":\"https://cdn.myanimelist.net/images/characters/furina.webp\","
                    + "\"small_image_url\":\"https://cdn.myanimelist.net/images/characters/furina_s.webp\"}}}]}";
            String serperImagesJson = "{\"images\":[{\"imageUrl\":\"https://google-hit.example.com/furina_g.png\","
                    + "\"thumbnailUrl\":\"https://encrypted-tbn0.gstatic.com/images?q=tbn:g1\","
                    + "\"title\":\"Google Hit\",\"link\":\"https://example.com/g\",\"imageWidth\":1200,\"imageHeight\":1600}]}";
            String serperSearchJson = "{\"organic\":[{\"title\":\"Google Web Hit\","
                    + "\"link\":\"https://example.com/google-guide\",\"snippet\":\"Official guide snippet\"}]}";

            Map<String, Map<String, String>> capturedHeaders = new ConcurrentHashMap<>();
            ToolHttpTransport transport = (method, url, headers, body, maxBytes) -> {
                capturedHeaders.put(url, headers != null ? headers : Map.of());
                if (url.contains("www.bing.com/images/async")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), bingGlobal.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("duckduckgo.com/?q=")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), ddgHtml.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("duckduckgo.com/i.js") && url.contains("vqd=4-1234567890abcdef")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), ddgJson.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("wikipedia.org/w/api.php")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), wikiJson.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("commons.wikimedia.org/w/api.php")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), commonsJson.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("api.openverse.org/v1/images")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), openverseJson.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("api.bgm.tv/v0/search/characters")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), bgmJson.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("api.jikan.moe/v4/characters")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), jikanJson.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("google.serper.dev/images")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), serperImagesJson.getBytes(StandardCharsets.UTF_8));
                }
                if (url.contains("google.serper.dev/search")) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), serperSearchJson.getBytes(StandardCharsets.UTF_8));
                }
                return new ToolHttpTransport.HttpResponse(404, Map.of(), new byte[0]);
            };

            ToolSearchFetchService svc = new ToolSearchFetchService(
                    emptyPool, transport, exec,
                    () -> new ToolOverseasSearchService.OverseasConfig(true, "serper-live-key-999")
            );
            ToolSearchFetchModels.ApiResult imgRes = svc.handleSearch(
                    new JSONObject().put("mode", "text_to_image").put("query", "芙宁娜 立绘").put("overseas", true)
            );
            assertEquals(200, imgRes.status);
            assertTrue(imgRes.body.getBoolean("ok"));
            JSONObject meta = imgRes.body.getJSONObject("meta");
            assertTrue(meta.getBoolean("overseasEnabled"));
            JSONArray provArr = meta.getJSONArray("imageProviders");
            Set<String> providers = new HashSet<>();
            for (int i = 0; i < provArr.length(); i++) {
                providers.add(provArr.getString(i));
            }
            for (String expected : List.of(
                    "bing-global", "duckduckgo", "wikipedia", "wikimedia",
                    "openverse", "bangumi", "jikan", "google-serper"
            )) {
                assertTrue("missing provider " + expected + " in " + providers, providers.contains(expected));
            }
            assertTrue(capturedHeaders.entrySet().stream()
                    .anyMatch(e -> e.getKey().contains("api.bgm.tv")
                            && e.getValue().getOrDefault("User-Agent", "").contains("QibanCompanion/1.0")));
            assertTrue(capturedHeaders.entrySet().stream()
                    .anyMatch(e -> e.getKey().contains("google.serper.dev/images")
                            && "serper-live-key-999".equals(e.getValue().get("X-API-KEY"))));

            // Text search hits Wikipedia + Serper /search
            ToolSearchFetchModels.ApiResult txtRes = svc.handleSearch(
                    new JSONObject().put("mode", "text").put("query", "Furina").put("overseas", true)
            );
            assertTrue(txtRes.body.getBoolean("ok"));
            JSONArray hits = txtRes.body.getJSONArray("results");
            boolean sawGoogle = false;
            boolean sawWiki = false;
            for (int i = 0; i < hits.length(); i++) {
                JSONObject h = hits.getJSONObject(i);
                if ("Google".equals(h.optString("siteName"))) {
                    sawGoogle = true;
                }
                if (h.optString("url").contains("wikipedia.org")) {
                    sawWiki = true;
                }
            }
            assertTrue(sawGoogle);
            assertTrue(sawWiki);

            // Empty Serper key skips Serper with zero calls
            List<String> noKeyUrls = new CopyOnWriteArrayList<>();
            ToolHttpTransport noKeyTransport = (m, u, h, b, mb) -> {
                noKeyUrls.add(u);
                return new ToolHttpTransport.HttpResponse(404, Map.of(), new byte[0]);
            };
            ToolSearchFetchService noKeySvc = new ToolSearchFetchService(
                    emptyPool, noKeyTransport, exec,
                    () -> new ToolOverseasSearchService.OverseasConfig(true, "")
            );
            noKeySvc.handleSearch(new JSONObject().put("mode", "text_to_image").put("query", "Furina").put("overseas", true));
            assertTrue(noKeyUrls.stream().noneMatch(u -> u.contains("google.serper.dev")));
        } finally {
            exec.shutdownNow();
        }
    }

    @Test
    public void mediaCacheFallsBackToThumbnailOn403AndVaultProtectsSerperKey() throws Exception {
        // 1. SecretVault tokenizes search.serperApiKey inside fritia_tool_config
        Map<String, String> vaultStore = new HashMap<>();
        String rawCfg = "{\"overseasSearch\":true,\"search\":{\"serperApiKey\":\"serper-secret-xyz\"}}";
        assertTrue(SecretVault.hasPlaintextSecret("fritia_tool_config", rawCfg));
        String protectedCfg = SecretVault.setting("fritia_tool_config", rawCfg, vaultStore::put);
        assertFalse(protectedCfg.contains("serper-secret-xyz"));
        assertTrue(protectedCfg.contains("qiban-vault:"));
        assertFalse(SecretVault.hasPlaintextSecret("fritia_tool_config", protectedCfg));

        ToolOverseasSearchService.OverseasConfig loaded = ToolOverseasSearchService.loadConfig(
                k -> "fritia_tool_config".equals(k) ? protectedCfg : null,
                (tok, targetUrl) -> {
                    assertTrue(targetUrl.startsWith("https://google.serper.dev"));
                    String rec = vaultStore.get("ref:" + tok.substring("qiban-vault:".length()));
                    return new JSONObject(rec).getString("value");
                }
        );
        assertTrue(loaded.overseasEnabled());
        assertEquals("serper-secret-xyz", loaded.serperApiKey());

        // 2. Anti-403 fallback: original returns 403 -> downloads thumbnailUrl, verifies PNG magic bytes, persists under id
        File dir = Files.createTempDirectory("qiban-w4e-cache-").toFile();
        try {
            byte[] png = fakePng(128);
            ToolHttpTransport transport = (method, url, headers, body, maxBytes) -> {
                if ("https://hotlink-blocked.example.com/orig.png".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(
                            403, Map.of("content-type", "text/html"), "Forbidden".getBytes(StandardCharsets.UTF_8)
                    );
                }
                if ("https://tse1.mm.bing.net/th?id=OIP.safe_thumb".equals(url)) {
                    return new ToolHttpTransport.HttpResponse(200, Map.of("content-type", "image/png"), png);
                }
                return new ToolHttpTransport.HttpResponse(404, Map.of(), new byte[0]);
            };
            ToolMediaCacheStore store = new ToolMediaCacheStore(dir);
            ToolMediaCacheCodec.CacheResult res = store.cacheRemoteImage(
                    "img_403",
                    "https://hotlink-blocked.example.com/orig.png",
                    "https://tse1.mm.bing.net/th?id=OIP.safe_thumb",
                    transport
            );
            assertEquals("img_403", res.id);
            assertEquals("image/png", res.mime);
            assertTrue(res.usedFallback);
            ToolMediaCacheCodec.CachedImage cached = store.readCachedImage("img_403");
            assertNotNull(cached);
            assertArrayEquals(png, cached.data);
        } finally {
            File[] files = dir.listFiles();
            if (files != null) {
                for (File f : files) {
                    f.delete();
                }
            }
            dir.delete();
        }
    }
}

package com.qiban.companion;

import static org.junit.Assert.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public final class Wave4AVpnImageWeatherTest {
    @Test
    public void fakeIpAllowedForPublicDomainAndBlockedForDirectIpLiteralAndPrivateDns() {
        try {
            ToolUrlGuard.validatePublicHttpUrl("http://198.18.0.1/internal");
            fail("Direct 198.18.0.1 literal must be blocked");
        } catch (ToolUrlGuard.BlockedUrlException expected) {
            assertTrue(expected.ssrfBlocked);
        }

        ToolUrlGuard.DnsValidationResult directCheck = ToolUrlGuard.validateResolvedIps(
                "198.18.0.1",
                List.of(new byte[] { (byte) 198, 18, 0, 1 })
        );
        assertNotNull(directCheck.blockedReason);
        assertFalse(directCheck.fakeIpBypass);

        ToolUrlGuard.DnsValidationResult fakeDomain = ToolUrlGuard.validateResolvedIps(
                "api.deepseek.com",
                List.of(new byte[] { (byte) 198, 18, 0, 23 })
        );
        assertNull(fakeDomain.blockedReason);
        assertTrue(fakeDomain.fakeIpBypass);

        List<byte[]> privates = List.of(
                new byte[] { 127, 0, 0, 1 },
                new byte[] { 10, 0, 0, 5 },
                new byte[] { (byte) 172, 16, 0, 2 },
                new byte[] { (byte) 192, (byte) 168, 1, 1 },
                new byte[] { (byte) 169, (byte) 254, (byte) 169, (byte) 254 }
        );
        for (byte[] ip : privates) {
            ToolUrlGuard.DnsValidationResult check = ToolUrlGuard.validateResolvedIps("evil.example.com", List.of(ip));
            assertNotNull("Private IP must be blocked", check.blockedReason);
            assertFalse(check.fakeIpBypass);
        }
    }

    @Test
    public void http200MalformedBodyEmitsReadableDiagnosticAndFailsOverToBackupSlot() throws Exception {
        ExecutorService exec = Executors.newFixedThreadPool(2);
        try {
            ToolKeyPool pool = new ToolKeyPool(
                    List.of(
                            new ToolKeyPoolModels.KeySlot("primary", "sk-ds-primary-1111"),
                            new ToolKeyPoolModels.KeySlot("backup-1", "sk-ds-backup-2222")
                    ),
                    25, 60_000L, System::currentTimeMillis
            );

            ToolHttpTransport failoverTransport = (method, url, headers, body, maxBytes) -> {
                String auth = headers != null ? headers.getOrDefault("Authorization", "") : "";
                if (auth.contains("sk-ds-primary-1111")) {
                    return new ToolHttpTransport.HttpResponse(
                            200,
                            Map.of("content-type", "text/html; charset=utf-8"),
                            "<html><body>VPN Proxy Challenge</body></html>".getBytes(StandardCharsets.UTF_8)
                    );
                }
                String ok = "{\"results\":[{\"title\":\"OK\",\"url\":\"https://example.org/ok\",\"summary\":\"ok\",\"rerank_score\":2.2,\"authority\":4}]}";
                return new ToolHttpTransport.HttpResponse(
                        200,
                        Map.of("content-type", "application/json", "x-qiban-fakeip-bypass", "1"),
                        ok.getBytes(StandardCharsets.UTF_8)
                );
            };
            ToolSearchFetchService svc1 = new ToolSearchFetchService(pool, failoverTransport, exec);
            ToolSearchFetchModels.ApiResult res1 = svc1.handleSearch(new JSONObject().put("mode", "text").put("query", "test"));
            assertTrue(res1.body.getBoolean("ok"));
            assertTrue(res1.body.getJSONObject("meta").getBoolean("fakeIpBypass"));

            ToolHttpTransport htmlTransport = (method, url, headers, body, maxBytes) ->
                    new ToolHttpTransport.HttpResponse(
                            200,
                            Map.of("content-type", "text/html; charset=utf-8"),
                            "<html><body>Gateway Blocked</body></html>".getBytes(StandardCharsets.UTF_8)
                    );
            ToolSearchFetchService svc2 = new ToolSearchFetchService(pool, htmlTransport, exec);
            ToolSearchFetchModels.ApiResult res2 = svc2.handleSearch(new JSONObject().put("mode", "text").put("query", "test"));
            assertFalse(res2.body.getBoolean("ok"));
            String err = res2.body.getString("error");
            assertTrue(err.contains("contentType=text/html"));
            assertTrue(err.contains("Gateway Blocked"));
        } finally {
            exec.shutdownNow();
        }
    }

    @Test
    public void fetchExtractsWikiPortraitsAndCountyGeocodingResolvesWeihaiRongcheng() throws Exception {
        ExecutorService exec = Executors.newFixedThreadPool(2);
        try {
            ToolKeyPool pool = new ToolKeyPool(
                    List.of(new ToolKeyPoolModels.KeySlot("primary", "sk-ds-primary-1111")),
                    25, 60_000L, System::currentTimeMillis
            );
            String wikiMd = "# 角色\n"
                    + "![小图标](https://patchwiki.biligame.com/images/icon_16px-star.png)\n"
                    + "![徽章](https://patchwiki.biligame.com/images/logo.svg)\n"
                    + "![恩雅立绘](https://patchwiki.biligame.com/images/snowbreak/enya_portrait_full.png)\n"
                    + "![技能图](https://static.wikia.nocookie.net/game/images/katya_cg.webp)\n";
            byte[] wikiJsonBytes = new JSONObject()
                    .put("title", "角色图鉴")
                    .put("markdown", wikiMd)
                    .put("site_name", "BWiki")
                    .toString()
                    .getBytes(StandardCharsets.UTF_8);
            ToolHttpTransport wikiTransport = (method, url, headers, body, maxBytes) ->
                    new ToolHttpTransport.HttpResponse(
                            200, Map.of("content-type", "application/json"), wikiJsonBytes
                    );
            ToolSearchFetchService sf = new ToolSearchFetchService(pool, wikiTransport, exec);
            ToolSearchFetchModels.ApiResult fetchRes = sf.handleFetch(
                    new JSONObject().put("urls", new JSONArray().put("https://wiki.biligame.com/char/enya"))
            );
            assertTrue(fetchRes.body.getBoolean("ok"));
            JSONArray imgs = fetchRes.body.getJSONArray("images");
            assertEquals(2, imgs.length());
            String id1 = imgs.getJSONObject(0).getString("id");
            assertTrue(id1.startsWith("img_"));
            assertEquals(
                    "https://patchwiki.biligame.com/images/snowbreak/enya_portrait_full.png",
                    sf.resolveCandidate(id1).url
            );

            List<ToolSearchFetchHelpers.GeoCandidate> cands = ToolSearchFetchHelpers.buildGeocodeCandidates("威海荣成");
            assertTrue(cands.stream().anyMatch(c -> "荣成市".equals(c.query) && !c.prefectureFallback));
            assertTrue(cands.stream().anyMatch(c -> "威海".equals(c.query) && c.prefectureFallback));

            ToolHttpTransport geoTransport = (method, url, headers, body, maxBytes) -> {
                if (url.contains("geocoding-api.open-meteo.com")) {
                    if (url.contains("%E8%8D%A3%E6%88%90%E5%B8%82")) {
                        String geo = "{\"results\":[{\"name\":\"荣成市\",\"admin1\":\"山东省\",\"country\":\"中国\",\"latitude\":37.16,\"longitude\":122.42,\"timezone\":\"Asia/Shanghai\"}]}";
                        return new ToolHttpTransport.HttpResponse(200, Map.of(), geo.getBytes(StandardCharsets.UTF_8));
                    }
                    return new ToolHttpTransport.HttpResponse(200, Map.of(), "{\"results\":[]}".getBytes(StandardCharsets.UTF_8));
                }
                String om = "{\"timezone\":\"Asia/Shanghai\",\"current\":{\"time\":\"2026-12-29T22:30\",\"temperature_2m\":3.5,\"apparent_temperature\":0.2,\"relative_humidity_2m\":68,\"wind_speed_10m\":18.0,\"weather_code\":1,\"is_day\":0},\"hourly\":{\"time\":[\"2026-12-29T22:00\"],\"temperature_2m\":[3.5],\"precipitation_probability\":[10],\"weather_code\":[1]},\"daily\":{\"time\":[\"2026-12-29\"],\"weather_code\":[1],\"temperature_2m_max\":[5.0],\"temperature_2m_min\":[-1.0],\"precipitation_probability_max\":[10],\"uv_index_max\":[2.0]}}";
                return new ToolHttpTransport.HttpResponse(200, Map.of(), om.getBytes(StandardCharsets.UTF_8));
            };
            ToolWeatherService weather = new ToolWeatherService(geoTransport, exec, () -> null, () -> null);
            ToolSearchFetchModels.ApiResult wRes = weather.handleWeather(new JSONObject().put("city", "威海荣成").put("days", 3));
            assertEquals(200, wRes.status);
            assertEquals("荣成市", wRes.body.getJSONObject("location").getString("name"));
        } finally {
            exec.shutdownNow();
        }
    }
}

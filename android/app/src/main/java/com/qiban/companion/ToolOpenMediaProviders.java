package com.qiban.companion;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) keyless official JSON API providers for overseas encyclopedia,
 * CC photography, and ACG/game character artwork (Wikipedia, Wikimedia Commons, Openverse,
 * Bangumi, Jikan). Every outbound URL passes {@link ToolUrlGuard} with a 5s timeout.
 */
final class ToolOpenMediaProviders {
    static final String QIBAN_USER_AGENT =
            "QibanCompanion/1.0 (https://github.com/Lionhardt-Leon/qiban-companion)";
    static final int PROVIDER_TIMEOUT_MS = 5_000;
    static final int MAX_RESPONSE_BYTES = 524_288;

    record ProviderBatch(
            String provider,
            List<ToolSearchFetchModels.SearchHit> results,
            List<ToolSearchFetchModels.ImageHit> images
    ) {
        static ProviderBatch empty(String provider) {
            return new ProviderBatch(provider, List.of(), List.of());
        }
    }

    private static final String[] ACG_POSITIVE = {
            "立绘", "角色", "人物", "图鉴", "干员", "队员", "原画", "皮肤", "设定图", "二次元", "动漫", "番剧",
            "手游", "攻略", "配队", "强度", "技能", "原神", "星铁", "崩坏", "鸣潮", "尘白", "明日方舟", "绝区零",
            "碧蓝", "少女前线", "重返未来", "战双", "蔚蓝档案", "赛马娘", "恋与", "无限暖暖",
            "character", "portrait", "anime", "manga", "waifu", "genshin", "honkai", "arknights", "snowbreak", "fgo", "fate"
    };
    private static final String[] ACG_NEGATIVE = {
            "天气", "气温", "汇率", "股价", "财报", "财年", "营收", "利润", "论文", "代码", "报错", "架构图",
            "流程图", "地图", "交通", "航班", "食谱", "菜谱", "医学", "weather", "stock", "earnings", "revenue", "forecast", "architecture", "benchmark"
    };
    private static final String[] ACG_STRIP = {
            "高清立绘", "全身立绘", "角色立绘", "立绘", "图鉴", "原画", "壁纸", "皮肤", "设定图",
            "角色", "人物", "高清", "图片", "portrait", "artwork", "wallpaper", "character", "official art"
    };

    private ToolOpenMediaProviders() {}

    static boolean shouldQueryAcg(String query) {
        String trimmed = query == null ? "" : query.trim();
        if (trimmed.isEmpty()) {
            return false;
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        for (String neg : ACG_NEGATIVE) {
            if (lower.contains(neg)) {
                return false;
            }
        }
        for (String pos : ACG_POSITIVE) {
            if (lower.contains(pos)) {
                return true;
            }
        }
        return trimmed.length() <= 20 && !lower.contains("http");
    }

    static String cleanCharacterKeyword(String query) {
        if (query == null) {
            return "";
        }
        String cleaned = query.trim();
        for (String tok : ACG_STRIP) {
            cleaned = cleaned.replaceAll("(?i)" + Pattern.quote(tok), " ");
        }
        cleaned = cleaned.replaceAll("\\s+", " ").trim();
        return cleaned.isEmpty() ? query.trim() : cleaned;
    }

    static String urlEncode(String raw) {
        String input = raw == null ? "" : raw;
        try {
            return URLEncoder.encode(input, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException("UTF-8 encoding unavailable", e);
        }
    }

    static byte[] sendRequest(
            String method, String urlStr, Map<String, String> headers, byte[] body, ToolHttpTransport transport
    ) {
        try {
            ToolUrlGuard.validatePublicHttpUrl(urlStr);
            ToolHttpTransport.HttpResponse resp = transport.sendWithTimeout(
                    method, urlStr, headers, body, MAX_RESPONSE_BYTES, PROVIDER_TIMEOUT_MS
            );
            if (resp != null && resp.statusCode >= 200 && resp.statusCode < 300) {
                return resp.body;
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    static JSONObject parseJsonObject(byte[] data) {
        if (data == null || data.length == 0) {
            return null;
        }
        try {
            return new JSONObject(new String(data, StandardCharsets.UTF_8));
        } catch (Exception ignored) {
            return null;
        }
    }

    static ToolSearchFetchModels.ImageHit makeImageHit(
            String rawUrl, String rawThumb, String title, String sourceUrl,
            int width, int height, double score, int authority, boolean filterNoise
    ) {
        String primary = rawUrl == null ? "" : rawUrl.trim();
        if (primary.isEmpty() || !ToolSearchFetchCodec.isValidPublicUrl(primary)) {
            return null;
        }
        String cleanTitle = ToolSearchFetchCodec.truncate(ToolSearchFetchCodec.cleanInlineText(title), 160);
        if (filterNoise && ToolSearchFetchHelpers.isNoisyImageCandidate(primary, cleanTitle)) {
            return null;
        }
        String thumb = rawThumb == null ? "" : rawThumb.trim();
        String safeThumb = (!thumb.isEmpty() && ToolSearchFetchCodec.isValidPublicUrl(thumb)) ? thumb : primary;
        return new ToolSearchFetchModels.ImageHit(
                primary, safeThumb, cleanTitle, sourceUrl == null ? "" : sourceUrl.trim(),
                Math.max(0, width), Math.max(0, height), score, authority
        );
    }

    static <T> void addIfPresent(List<T> list, T item) {
        if (item != null) {
            list.add(item);
        }
    }

    static List<ToolSearchFetchModels.ImageHit> parseImageRows(
            JSONArray rows, int limit, String urlKey, String thumbKey, String titleKey,
            String srcKey, String wKey, String hKey, double score, int auth
    ) {
        List<ToolSearchFetchModels.ImageHit> out = new ArrayList<>();
        for (int i = 0; rows != null && i < Math.min(limit, rows.length()); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null) {
                continue;
            }
            addIfPresent(out, makeImageHit(
                    row.optString(urlKey, ""), row.optString(thumbKey, ""),
                    row.optString(titleKey, ""), row.optString(srcKey, ""),
                    row.optInt(wKey, 0), row.optInt(hKey, 0), score, auth, true
            ));
        }
        return out;
    }

    static ProviderBatch queryWikipedia(String query, ToolHttpTransport transport) {
        ProviderBatch zh = queryWikipediaHost("zh.wikipedia.org", query, transport);
        if (zh.results().size() >= 2 && !zh.images().isEmpty()) {
            return zh;
        }
        ProviderBatch en = queryWikipediaHost("en.wikipedia.org", query, transport);
        List<ToolSearchFetchModels.SearchHit> results = new ArrayList<>(zh.results());
        results.addAll(en.results());
        List<ToolSearchFetchModels.ImageHit> images = new ArrayList<>(zh.images());
        images.addAll(en.images());
        return new ProviderBatch("wikipedia", results, images);
    }

    private static ProviderBatch queryWikipediaHost(String host, String query, ToolHttpTransport transport) {
        String urlStr = "https://" + host + "/w/api.php?action=query&format=json"
                + "&generator=search&gsrsearch=" + urlEncode(query) + "&gsrlimit=5"
                + "&prop=extracts%7Cpageimages%7Cinfo&exintro=1&explaintext=1&exchars=320"
                + "&piprop=original%7Cthumbnail&pithumbsize=800&inprop=url";
        List<JSONObject> pages = fetchMediaWikiPages(urlStr, transport);
        List<ToolSearchFetchModels.SearchHit> results = new ArrayList<>();
        List<ToolSearchFetchModels.ImageHit> images = new ArrayList<>();
        for (JSONObject page : pages) {
            String title = ToolSearchFetchCodec.cleanInlineText(page.optString("title", ""));
            String fullUrl = page.optString("fullurl", "").trim();
            if (ToolSearchFetchCodec.isValidPublicUrl(fullUrl)) {
                results.add(new ToolSearchFetchModels.SearchHit(
                        ToolSearchFetchCodec.truncate(title.isEmpty() ? fullUrl : title, 200),
                        fullUrl, ToolSearchFetchCodec.truncate(ToolSearchFetchCodec.cleanInlineText(page.optString("extract", "")), 600),
                        "zh.wikipedia.org".equals(host) ? "维基百科" : "Wikipedia", 2.6, 5, query
                ));
            }
            JSONObject orig = page.optJSONObject("original");
            JSONObject thumb = page.optJSONObject("thumbnail");
            String origUrl = orig != null ? orig.optString("source", "") : "";
            String thumbUrl = thumb != null ? thumb.optString("source", "") : "";
            JSONObject dimObj = orig != null ? orig : thumb;
            addIfPresent(images, makeImageHit(
                    origUrl.isEmpty() ? thumbUrl : origUrl, thumbUrl, title, fullUrl,
                    dimObj != null ? dimObj.optInt("width", 0) : 0,
                    dimObj != null ? dimObj.optInt("height", 0) : 0, 2.7, 5, true
            ));
        }
        return new ProviderBatch("wikipedia", results, images);
    }

    static ProviderBatch queryWikimediaCommons(String query, ToolHttpTransport transport) {
        String urlStr = "https://commons.wikimedia.org/w/api.php?action=query&format=json"
                + "&generator=search&gsrnamespace=6&gsrsearch=" + urlEncode(query) + "&gsrlimit=6"
                + "&prop=imageinfo&iiprop=url%7Csize%7Cmime&iiurlwidth=960";
        List<ToolSearchFetchModels.ImageHit> images = new ArrayList<>();
        for (JSONObject page : fetchMediaWikiPages(urlStr, transport)) {
            JSONArray infos = page.optJSONArray("imageinfo");
            JSONObject info = infos != null && infos.length() > 0 ? infos.optJSONObject(0) : null;
            if (info == null) {
                continue;
            }
            String mime = info.optString("mime", "").toLowerCase(Locale.ROOT);
            if ((!mime.isEmpty() && !mime.startsWith("image/")) || mime.contains("svg")) {
                continue;
            }
            addIfPresent(images, makeImageHit(
                    info.optString("url", ""), info.optString("thumburl", ""),
                    page.optString("title", "").replace("File:", ""),
                    info.optString("descriptionurl", ""), info.optInt("width", 0), info.optInt("height", 0),
                    2.5, 5, true
            ));
        }
        return new ProviderBatch("wikimedia", List.of(), images);
    }

    static ProviderBatch queryOpenverse(String query, ToolHttpTransport transport) {
        JSONObject root = fetchJsonObject(
                "https://api.openverse.org/v1/images/?q=" + urlEncode(query) + "&page_size=8", transport
        );
        List<ToolSearchFetchModels.ImageHit> images = parseImageRows(
                root != null ? root.optJSONArray("results") : null, 8,
                "url", "thumbnail", "title", "foreign_landing_url", "width", "height", 2.4, 4
        );
        return new ProviderBatch("openverse", List.of(), images);
    }

    static ProviderBatch queryBangumiCharacters(String query, ToolHttpTransport transport) {
        String keyword = cleanCharacterKeyword(query);
        if (keyword.isEmpty()) {
            return ProviderBatch.empty("bangumi");
        }
        byte[] body;
        try {
            body = new JSONObject().put("keyword", keyword).toString().getBytes(StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            return ProviderBatch.empty("bangumi");
        }
        Map<String, String> headers = Map.of(
                "Content-Type", "application/json", "Accept", "application/json", "User-Agent", QIBAN_USER_AGENT
        );
        JSONObject root = parseJsonObject(sendRequest(
                "POST", "https://api.bgm.tv/v0/search/characters?limit=5", headers, body, transport
        ));
        JSONArray rows = root != null ? root.optJSONArray("data") : null;
        List<ToolSearchFetchModels.SearchHit> results = new ArrayList<>();
        List<ToolSearchFetchModels.ImageHit> images = new ArrayList<>();
        for (int i = 0; rows != null && i < Math.min(5, rows.length()); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null) {
                continue;
            }
            String name = ToolSearchFetchCodec.cleanInlineText(row.optString("name", ""));
            String summary = ToolSearchFetchCodec.cleanInlineText(row.optString("summary", ""));
            int charId = row.optInt("id", 0);
            String pageUrl = charId > 0 ? ("https://bgm.tv/character/" + charId) : "https://bgm.tv";
            if (!name.isEmpty() && !summary.isEmpty()) {
                results.add(new ToolSearchFetchModels.SearchHit(
                        ToolSearchFetchCodec.truncate(name, 120), pageUrl,
                        ToolSearchFetchCodec.truncate(summary, 400), "Bangumi", 2.3, 4, query
                ));
            }
            JSONObject imgs = row.optJSONObject("images");
            if (imgs != null) {
                String large = imgs.optString("large", "");
                String med = imgs.optString("medium", "");
                addIfPresent(images, makeImageHit(
                        large.isEmpty() ? med : large, med,
                        name.isEmpty() ? keyword : (name + " 角色立绘"), pageUrl, 0, 0, 2.85, 4, false
                ));
            }
        }
        return new ProviderBatch("bangumi", results, images);
    }

    static ProviderBatch queryJikanCharacters(String query, ToolHttpTransport transport) {
        String keyword = cleanCharacterKeyword(query);
        if (keyword.isEmpty()) {
            return ProviderBatch.empty("jikan");
        }
        JSONObject root = fetchJsonObject(
                "https://api.jikan.moe/v4/characters?q=" + urlEncode(keyword) + "&limit=5", transport
        );
        JSONArray rows = root != null ? root.optJSONArray("data") : null;
        List<ToolSearchFetchModels.ImageHit> images = new ArrayList<>();
        for (int i = 0; rows != null && i < Math.min(5, rows.length()); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null) { continue; }
            String name = ToolSearchFetchCodec.cleanInlineText(row.optString("name", ""));
            JSONObject imgRoot = row.optJSONObject("images");
            JSONObject jpg = imgRoot != null ? imgRoot.optJSONObject("jpg") : null;
            JSONObject webp = imgRoot != null ? imgRoot.optJSONObject("webp") : null;
            String jpgUrl = jpg != null ? jpg.optString("image_url", "") : "";
            String webpUrl = webp != null ? webp.optString("image_url", "") : "";
            addIfPresent(images, makeImageHit(
                    jpgUrl.isEmpty() ? webpUrl : jpgUrl,
                    webp != null ? webp.optString("small_image_url", webpUrl) : webpUrl,
                    name.isEmpty() ? keyword : (name + " (MAL)"), row.optString("url", ""),
                    0, 0, 2.75, 4, false
            ));
        }
        return new ProviderBatch("jikan", List.of(), images);
    }

    private static List<JSONObject> fetchMediaWikiPages(String urlStr, ToolHttpTransport transport) {
        JSONObject root = fetchJsonObject(urlStr, transport);
        JSONObject pages = root != null && root.optJSONObject("query") != null
                ? root.optJSONObject("query").optJSONObject("pages") : null;
        List<JSONObject> list = new ArrayList<>();
        if (pages != null) {
            Iterator<?> it = pages.keys();
            while (it.hasNext()) {
                Object key = it.next();
                if (key instanceof String s) {
                    addIfPresent(list, pages.optJSONObject(s));
                }
            }
            list.sort(Comparator.comparingInt(p -> p.optInt("index", 99)));
        }
        return list;
    }

    private static JSONObject fetchJsonObject(String urlStr, ToolHttpTransport transport) {
        return parseJsonObject(sendRequest(
                "GET", urlStr, Map.of("Accept", "application/json", "User-Agent", QIBAN_USER_AGENT), null, transport
        ));
    }
}

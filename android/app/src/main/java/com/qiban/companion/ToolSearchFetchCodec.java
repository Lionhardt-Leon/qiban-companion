package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.function.ToDoubleFunction;
import java.util.function.ToIntFunction;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) DeepSeek search/fetch JSON parser, rerank/authority ranking
 * with non-empty floor backfill, and Markdown/text normalization helpers.
 */
final class ToolSearchFetchCodec {
    private ToolSearchFetchCodec() {}

    static List<String> extractStringList(JSONObject obj, String arrayKey, String singleKey, int maxCount) {
        List<String> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        JSONArray arr = obj.optJSONArray(arrayKey);
        if (arr != null) {
            for (int i = 0; i < arr.length() && out.size() < maxCount; i++) {
                String val = arr.optString(i, "").trim();
                if (!val.isEmpty() && seen.add(val)) {
                    out.add(val);
                }
            }
        }
        if (out.isEmpty()) {
            String single = obj.optString(singleKey, "").trim();
            if (!single.isEmpty()) {
                out.add(single);
            }
        }
        return out;
    }

    static ToolSearchFetchModels.ParsedSearch parseSearchBody(byte[] body, String query, String mode) throws Exception {
        JSONObject parsed = new JSONObject(new String(body, StandardCharsets.UTF_8));
        String topErr = ToolSearchFetchHelpers.detectBusinessError(parsed);
        if (topErr != null) {
            throw new java.io.IOException(topErr);
        }
        JSONObject dataObj = parsed.optJSONObject("data");
        if (dataObj == null) {
            dataObj = parsed;
        }
        String nestedErr = ToolSearchFetchHelpers.detectBusinessError(dataObj);
        if (nestedErr != null) {
            throw new java.io.IOException(nestedErr);
        }
        JSONArray rawRows = dataObj.optJSONArray("results");
        if (rawRows == null) {
            rawRows = dataObj.optJSONArray("items");
        }
        if (rawRows == null) {
            rawRows = dataObj.optJSONArray("web_results");
        }
        JSONArray rawImgs = dataObj.optJSONArray("images");
        boolean isImageMode = !"text".equals(mode);

        List<ToolSearchFetchModels.SearchHit> hits = new ArrayList<>();
        List<ToolSearchFetchModels.ImageHit> imgs = new ArrayList<>();

        if (rawRows != null) {
            for (int i = 0; i < rawRows.length(); i++) {
                JSONObject row = rawRows.optJSONObject(i);
                if (row == null) {
                    continue;
                }
                double score = optDouble(row, 0.0, "rerank_score", "rerankScore", "score");
                int auth = optInt(row, 0, "authority", "authority_score", "authorityScore");
                String title = cleanInlineText(row.optString("title", ""));
                String url = row.optString("url", "").trim();
                String imgUrl = firstString(row, "image_url", "imageUrl", "img_url", "pic", "cover", "thumbnail_url", "thumbnailUrl");
                if (isImageMode && isValidPublicUrl(imgUrl)) {
                    String thumb = firstString(row, "thumbnail_url", "thumbnailUrl", "pic", "cover");
                    imgs.add(new ToolSearchFetchModels.ImageHit(
                            imgUrl,
                            thumb.isEmpty() ? imgUrl : thumb,
                            truncate(title, 200),
                            url,
                            optInt(row, 0, "width"),
                            optInt(row, 0, "height"),
                            score,
                            auth
                    ));
                }
                if (!isValidPublicUrl(url)) {
                    continue;
                }
                String summary = cleanInlineText(firstString(row, "summary", "snippet"));
                String siteName = cleanInlineText(firstString(row, "site_name", "siteName"));
                hits.add(new ToolSearchFetchModels.SearchHit(
                        truncate(title.isEmpty() ? url : title, 200),
                        url,
                        truncate(summary, 1200),
                        truncate(siteName, 80),
                        score,
                        auth,
                        query
                ));
            }
        }
        if (rawImgs != null) {
            for (int i = 0; i < rawImgs.length(); i++) {
                JSONObject row = rawImgs.optJSONObject(i);
                if (row == null) {
                    continue;
                }
                String imgUrl = firstString(row, "image_url", "imageUrl", "img_url", "pic", "cover", "thumbnail_url", "thumbnailUrl", "url");
                if (!isValidPublicUrl(imgUrl)) {
                    continue;
                }
                String thumb = firstString(row, "thumbnail_url", "thumbnailUrl", "pic", "cover");
                imgs.add(new ToolSearchFetchModels.ImageHit(
                        imgUrl,
                        thumb.isEmpty() ? imgUrl : thumb,
                        truncate(cleanInlineText(row.optString("title", "")), 200),
                        firstString(row, "source_url", "sourceUrl", "url"),
                        optInt(row, 0, "width"),
                        optInt(row, 0, "height"),
                        optDouble(row, 0.0, "rerank_score", "rerankScore", "score"),
                        optInt(row, 0, "authority", "authority_score", "authorityScore")
                ));
            }
        }
        return new ToolSearchFetchModels.ParsedSearch(hits, imgs);
    }

    static JSONObject parseFetchItemJson(byte[] body, String url, int maxChars, String slotId) throws Exception {
        JSONObject parsed = new JSONObject(new String(body, StandardCharsets.UTF_8));
        String topErr = ToolSearchFetchHelpers.detectBusinessError(parsed);
        if (topErr != null) {
            throw new java.io.IOException(topErr);
        }
        JSONObject dataObj = parsed.optJSONObject("data");
        if (dataObj == null) {
            dataObj = parsed;
        }
        String nestedErr = ToolSearchFetchHelpers.detectBusinessError(dataObj);
        if (nestedErr != null) {
            throw new java.io.IOException(nestedErr);
        }
        String rawContent = firstString(dataObj, "markdown", "content", "text");
        String cleaned = cleanMarkdown(rawContent);
        boolean truncated = cleaned.length() > maxChars;
        String finalText = truncated ? cleaned.substring(0, maxChars) : cleaned;
        return new JSONObject()
                .put("url", url)
                .put("ok", true)
                .put("blocked", false)
                .put("title", truncate(cleanInlineText(dataObj.optString("title", "")), 240))
                .put("markdown", finalText)
                .put("charCount", finalText.length())
                .put("truncated", truncated)
                .put("siteName", truncate(cleanInlineText(firstString(dataObj, "site_name", "siteName")), 80))
                .put("publishedAt", cleanInlineText(firstString(dataObj, "published_at", "publishedAt")))
                .put("slotId", slotId);
    }

    static ToolSearchFetchModels.RankedList<ToolSearchFetchModels.SearchHit> rankResults(
            List<ToolSearchFetchModels.SearchHit> items,
            double minRerank,
            int minAuth,
            int limit
    ) {
        return rankGeneric(items, h -> h.url, h -> h.rerankScore, h -> h.authority, minRerank, minAuth, limit, 3);
    }

    static ToolSearchFetchModels.RankedList<ToolSearchFetchModels.ImageHit> rankImages(
            List<ToolSearchFetchModels.ImageHit> items,
            double minRerank,
            int minAuth,
            int limit
    ) {
        return rankGeneric(items, h -> h.url, h -> h.rerankScore, h -> h.authority, minRerank, minAuth, limit, limit);
    }

    private static <T> ToolSearchFetchModels.RankedList<T> rankGeneric(
            List<T> items,
            Function<T, String> keyFn,
            ToDoubleFunction<T> scoreFn,
            ToIntFunction<T> authFn,
            double minRerank,
            int minAuth,
            int limit,
            int floorTarget
    ) {
        Map<String, T> best = new LinkedHashMap<>();
        for (T hit : items) {
            String k = keyFn.apply(hit);
            T old = best.get(k);
            if (old == null || scoreFn.applyAsDouble(hit) > scoreFn.applyAsDouble(old)
                    || (scoreFn.applyAsDouble(hit) == scoreFn.applyAsDouble(old)
                    && authFn.applyAsInt(hit) > authFn.applyAsInt(old))) {
                best.put(k, hit);
            }
        }
        List<T> sorted = new ArrayList<>(best.values());
        sorted.sort(Comparator.comparingDouble((T h) -> -scoreFn.applyAsDouble(h))
                .thenComparingInt(h -> -authFn.applyAsInt(h))
                .thenComparing(keyFn));
        List<T> strict = new ArrayList<>();
        for (T h : sorted) {
            if (scoreFn.applyAsDouble(h) >= minRerank && authFn.applyAsInt(h) >= minAuth) {
                strict.add(h);
            }
        }
        int floor = Math.min(Math.max(3, floorTarget), sorted.size());
        if (strict.size() >= floor) {
            return new ToolSearchFetchModels.RankedList<>(strict.subList(0, Math.min(limit, strict.size())), false);
        }
        List<T> kept = new ArrayList<>(strict);
        Set<String> seen = new HashSet<>();
        for (T h : kept) {
            seen.add(keyFn.apply(h));
        }
        for (T h : sorted) {
            if (kept.size() >= floor) {
                break;
            }
            if (seen.add(keyFn.apply(h))) {
                kept.add(h);
            }
        }
        return new ToolSearchFetchModels.RankedList<>(
                kept.subList(0, Math.min(limit, kept.size())),
                kept.size() > strict.size()
        );
    }

    static String cleanInlineText(String text) {
        if (text == null) {
            return "";
        }
        return text.replace("\r\n", " ").replace('\n', ' ').trim();
    }

    static String cleanMarkdown(String raw) {
        if (raw == null) {
            return "";
        }
        String normalized = raw.replace("\r\n", "\n").replace('\r', '\n');
        StringBuilder out = new StringBuilder(normalized.length());
        int blankRun = 0;
        for (String line : normalized.split("\n", -1)) {
            String trimmedEnd = line.replaceAll("[ \\t]+$", "");
            if (trimmedEnd.trim().isEmpty()) {
                blankRun++;
                if (blankRun <= 2 && out.length() > 0) {
                    out.append('\n');
                }
            } else {
                blankRun = 0;
                if (out.length() > 0) {
                    out.append('\n');
                }
                out.append(trimmedEnd);
            }
        }
        return out.toString().trim();
    }

    static String firstString(JSONObject obj, String... keys) {
        for (String k : keys) {
            String val = obj.optString(k, "").trim();
            if (!val.isEmpty()) {
                return val;
            }
        }
        return "";
    }

    static double optDouble(JSONObject obj, double fallback, String... keys) {
        for (String k : keys) {
            if (!obj.has(k) || obj.isNull(k)) {
                continue;
            }
            Object raw = obj.opt(k);
            if (raw instanceof Number num) {
                double d = num.doubleValue();
                if (Double.isFinite(d)) {
                    return d;
                }
            } else if (raw instanceof String s) {
                try {
                    double d = Double.parseDouble(s.trim());
                    if (Double.isFinite(d)) {
                        return d;
                    }
                } catch (NumberFormatException ignored) {
                }
            }
        }
        return fallback;
    }

    static int optInt(JSONObject obj, int fallback, String... keys) {
        for (String k : keys) {
            if (!obj.has(k) || obj.isNull(k)) {
                continue;
            }
            Object raw = obj.opt(k);
            if (raw instanceof Number num) {
                return num.intValue();
            } else if (raw instanceof String s) {
                try {
                    return Integer.parseInt(s.trim());
                } catch (NumberFormatException ignored) {
                }
            }
        }
        return fallback;
    }

    static String truncate(String s, int max) {
        return s == null ? "" : (s.length() <= max ? s : s.substring(0, max));
    }

    static boolean isValidPublicUrl(String url) {
        if (url == null || url.isEmpty()) {
            return false;
        }
        try {
            ToolUrlGuard.validatePublicHttpUrl(url);
            return true;
        } catch (ToolUrlGuard.BlockedUrlException e) {
            return false;
        }
    }
}

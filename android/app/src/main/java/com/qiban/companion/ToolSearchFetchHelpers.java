package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) shared upstream headers, HTTP 200 anomaly diagnostics,
 * Markdown public image extractor, and Chinese county-level geocoding fallback builder.
 */
final class ToolSearchFetchHelpers {
    static final String DESKTOP_USER_AGENT =
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                    + "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private static final Pattern MD_IMG_PATTERN = Pattern.compile(
            "!\\[([^\\]]{0,160})\\]\\(\\s*<?(https?://[^\\s)>]+)>?(?:\\s+\"[^\"]*\")?\\s*\\)"
    );
    private static final Pattern TINY_PX_1 = Pattern.compile("(?:^|[/?&_=-])(\\d{1,2})px[-_]");
    private static final Pattern TINY_PX_2 = Pattern.compile("[?&](?:w|width|h|height|size)=(\\d{1,2})(?:&|$)");
    private static final Pattern TINY_PX_3 = Pattern.compile("(?:^|[/_-])(\\d{1,2})x(\\d{1,2})(?:[./_-]|$)");
    private static final Set<String> OK_CODES = Set.of("", "0", "200", "ok", "success");
    private static final String ADMIN_SUFFIXES = "市区县州盟旗省镇乡";
    private static final String[] PORTRAIT_KEEP = {
            "立绘", "全身", "图鉴", "portrait", "char", "cg", "illust", "skin", "art", "full"
    };
    private static final String[] NOISE_TOKENS = {
            "favicon", "badge", "logo", "sprite", "emoji", "spacer", "pixel",
            "1x1", "shield", "/icon", "_icon", "-icon", "button", "arrow"
    };

    static final class GeoCandidate {
        final String query;
        final boolean prefectureFallback;

        GeoCandidate(String query, boolean prefectureFallback) {
            this.query = query;
            this.prefectureFallback = prefectureFallback;
        }
    }

    private ToolSearchFetchHelpers() {}

    static Map<String, String> buildUpstreamApiHeaders(String apiKey) {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Content-Type", "application/json");
        headers.put("Accept", "application/json");
        headers.put("Accept-Encoding", "gzip, deflate");
        headers.put("User-Agent", DESKTOP_USER_AGENT);
        headers.put("Authorization", "Bearer " + apiKey);
        return headers;
    }

    static String detectBusinessError(JSONObject json) {
        if (json == null) {
            return null;
        }
        JSONObject errObj = json.optJSONObject("error");
        if (errObj != null) {
            String code = scalarString(errObj.opt("code"));
            if (code.isEmpty()) {
                code = scalarString(errObj.opt("type"));
            }
            if (code.isEmpty()) {
                code = "api_error";
            }
            String msg = ToolSearchFetchCodec.firstString(errObj, "message", "msg", "detail");
            return code + ": " + (msg.isEmpty() ? "upstream returned error object" : msg);
        }
        Object rawErr = json.opt("error");
        if (rawErr instanceof String s && !s.trim().isEmpty()) {
            return "api_error: " + s.trim();
        }
        if (json.has("code") && !json.isNull("code")) {
            String codeStr = scalarString(json.opt("code"));
            if (!OK_CODES.contains(codeStr.toLowerCase(Locale.ROOT))) {
                String msg = ToolSearchFetchCodec.firstString(json, "msg", "message", "detail", "error_msg");
                return codeStr + ": " + (msg.isEmpty() ? ("business error code " + codeStr) : msg);
            }
        }
        if (json.has("ok") && !json.isNull("ok") && json.opt("ok") instanceof Boolean b && !b) {
            String msg = ToolSearchFetchCodec.firstString(json, "error", "msg", "message");
            return "ok_false: " + (msg.isEmpty() ? "upstream returned ok=false" : msg);
        }
        return null;
    }

    static String diagnoseHttpResponse(
            int statusCode,
            byte[] body,
            Map<String, String> headers,
            ToolKeyPool keyPool
    ) {
        String rawCt = headers != null ? headers.getOrDefault("content-type", "unknown") : "unknown";
        int semi = rawCt.indexOf(';');
        String ct = (semi >= 0 ? rawCt.substring(0, semi) : rawCt).trim();
        if (ct.isEmpty()) {
            ct = "unknown";
        }
        String text = body == null ? "" : new String(body, 0, Math.min(body.length, 512), StandardCharsets.UTF_8);
        try {
            JSONObject parsed = new JSONObject(new String(body == null ? new byte[0] : body, StandardCharsets.UTF_8));
            String biz = detectBusinessError(parsed);
            if (biz != null) {
                int colon = biz.indexOf(':');
                String code = colon > 0 ? biz.substring(0, colon).trim() : "api_error";
                String msg = colon > 0 ? biz.substring(colon + 1).trim() : biz;
                String raw = "HTTP " + statusCode + " 上游业务错误 [contentType=" + ct + ", code=" + code + "]: "
                        + safeSnippet(msg, 120);
                return keyPool != null ? keyPool.redactSecrets(raw) : raw;
            }
        } catch (Exception ignored) {
        }
        String preview = safeSnippet(text, 120);
        String raw;
        if (statusCode >= 200 && statusCode < 300) {
            String detail = preview.isEmpty() ? "empty or unrecognized payload" : preview;
            raw = "HTTP " + statusCode + " 非预期响应 [contentType=" + ct + "]: " + detail;
        } else {
            raw = "HTTP " + statusCode + " [contentType=" + ct + "]" + (preview.isEmpty() ? "" : ": " + preview);
        }
        return keyPool != null ? keyPool.redactSecrets(raw) : raw;
    }

    static String safeSnippet(String raw, int maxBytes) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        String collapsed = raw.replaceAll("[\\r\\n\\t]+", " ").replaceAll("\\s+", " ").trim();
        StringBuilder out = new StringBuilder();
        int bytes = 0;
        for (int i = 0; i < collapsed.length(); ) {
            int cp = collapsed.codePointAt(i);
            String ch = new String(Character.toChars(cp));
            int len = ch.getBytes(StandardCharsets.UTF_8).length;
            if (bytes + len > maxBytes) {
                break;
            }
            out.append(ch);
            bytes += len;
            i += Character.charCount(cp);
        }
        return out.toString();
    }

    static List<ToolSearchFetchModels.ImageHit> extractMarkdownImages(
            String markdown,
            String pageUrl,
            int maxCount
    ) {
        List<ToolSearchFetchModels.ImageHit> out = new ArrayList<>();
        if (markdown == null || markdown.isEmpty() || maxCount <= 0) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        Matcher m = MD_IMG_PATTERN.matcher(markdown);
        while (m.find() && out.size() < maxCount) {
            String alt = m.group(1).trim();
            String rawUrl = m.group(2).trim();
            if (rawUrl.endsWith(",") || rawUrl.endsWith(".")) {
                rawUrl = rawUrl.substring(0, rawUrl.length() - 1);
            }
            if (!seen.add(rawUrl) || !ToolSearchFetchCodec.isValidPublicUrl(rawUrl)) {
                continue;
            }
            if (isNoisyImageCandidate(rawUrl, alt)) {
                continue;
            }
            String title = alt.isEmpty() ? fallbackFilename(rawUrl) : alt;
            out.add(new ToolSearchFetchModels.ImageHit(
                    rawUrl,
                    rawUrl,
                    ToolSearchFetchCodec.truncate(ToolSearchFetchCodec.cleanInlineText(title), 120),
                    pageUrl,
                    0,
                    0,
                    2.0,
                    3
            ));
        }
        return out;
    }

    static boolean isNoisyImageCandidate(String url, String alt) {
        String lowerUrl = url.toLowerCase(Locale.ROOT);
        int qIdx = lowerUrl.indexOf('?');
        String pathOnly = qIdx >= 0 ? lowerUrl.substring(0, qIdx) : lowerUrl;
        if (pathOnly.endsWith(".svg") || pathOnly.endsWith(".ico") || lowerUrl.contains(".svg/")) {
            return true;
        }
        String lowerAlt = alt == null ? "" : alt.toLowerCase(Locale.ROOT);
        if (hasTinyDimensionHint(lowerUrl) || hasTinyDimensionHint(lowerAlt)) {
            return true;
        }
        String combined = lowerUrl + " " + lowerAlt;
        for (String keep : PORTRAIT_KEEP) {
            if (combined.contains(keep)) {
                return false;
            }
        }
        for (String noise : NOISE_TOKENS) {
            if (combined.contains(noise)) {
                return true;
            }
        }
        return false;
    }

    static List<GeoCandidate> buildGeocodeCandidates(String rawCity) {
        List<GeoCandidate> out = new ArrayList<>();
        if (rawCity == null) {
            return out;
        }
        String trimmed = rawCity.trim();
        if (trimmed.isEmpty()) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        addCandidate(out, seen, trimmed, false);

        String cjkOnly = extractCjkOnly(trimmed);
        if (cjkOnly.length() < 2) {
            return out;
        }
        char lastChar = trimmed.charAt(trimmed.length() - 1);
        if (ADMIN_SUFFIXES.indexOf(lastChar) < 0) {
            addCandidate(out, seen, trimmed + "市", false);
            addCandidate(out, seen, trimmed + "区", false);
            addCandidate(out, seen, trimmed + "县", false);
        }
        String stripped = stripAdminDelimiters(cjkOnly);
        if (stripped.length() >= 4) {
            String tail2 = stripped.substring(stripped.length() - 2);
            if (stripped.length() >= 5) {
                String tail3 = stripped.substring(stripped.length() - 3);
                addCandidate(out, seen, tail3 + "市", false);
                addCandidate(out, seen, tail3, false);
            }
            addCandidate(out, seen, tail2 + "市", false);
            addCandidate(out, seen, tail2, false);
            addCandidate(out, seen, tail2 + "县", false);
            addCandidate(out, seen, tail2 + "区", false);

            String head2 = stripped.substring(0, 2);
            if (!head2.equals(tail2)) {
                addCandidate(out, seen, head2, true);
                addCandidate(out, seen, head2 + "市", true);
            }
        }
        return out;
    }

    private static void addCandidate(List<GeoCandidate> out, Set<String> seen, String q, boolean fallback) {
        String clean = q.trim();
        if (!clean.isEmpty() && seen.add(clean)) {
            out.add(new GeoCandidate(clean, fallback));
        }
    }

    private static String extractCjkOnly(String text) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if ((c >= 0x4E00 && c <= 0x9FFF) || (c >= 0x3400 && c <= 0x4DBF)) {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String stripAdminDelimiters(String text) {
        return text.replace("自治区", "").replace("自治州", "").replace("特别行政区", "")
                .replace("省", "").replace("市", "").replace("区", "").replace("县", "");
    }

    private static boolean hasTinyDimensionHint(String text) {
        for (Pattern p : new Pattern[] { TINY_PX_1, TINY_PX_2, TINY_PX_3 }) {
            Matcher m = p.matcher(text);
            while (m.find()) {
                try {
                    int n = Integer.parseInt(m.group(1));
                    if (n > 0 && n < 32) {
                        return true;
                    }
                } catch (NumberFormatException ignored) {
                }
            }
        }
        return false;
    }

    private static String fallbackFilename(String url) {
        int q = url.indexOf('?');
        String base = q >= 0 ? url.substring(0, q) : url;
        int slash = base.lastIndexOf('/');
        return slash >= 0 && slash + 1 < base.length() ? base.substring(slash + 1) : "image";
    }

    static void attachExtractedMarkdownImages(
            JSONObject item,
            String pageUrl,
            ToolSearchFetchModels.ImageCandidateRegistry candidates
    ) throws Exception {
        List<ToolSearchFetchModels.ImageHit> extracted =
                extractMarkdownImages(item.optString("markdown", ""), pageUrl, 6);
        if (extracted.isEmpty()) {
            return;
        }
        org.json.JSONArray arr = new org.json.JSONArray();
        for (ToolSearchFetchModels.ImageHit hit : extracted) {
            String shortId = candidates.register(hit);
            arr.put(new JSONObject()
                    .put("id", shortId)
                    .put("url", hit.url)
                    .put("thumbnailUrl", hit.thumbnailUrl)
                    .put("title", hit.title)
                    .put("sourceUrl", hit.sourceUrl)
                    .put("width", hit.width)
                    .put("height", hit.height));
        }
        item.put("images", arr);
    }

    private static String scalarString(Object raw) {
        if (raw == null || raw == JSONObject.NULL) {
            return "";
        }
        return String.valueOf(raw).trim();
    }
}

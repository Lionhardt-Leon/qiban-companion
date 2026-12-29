package com.qiban.companion;

import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) models, bounded short-ID image candidate registry,
 * and JSON response builders for {@link ToolSearchFetchService} and {@link ToolSearchFetchCodec}.
 */
final class ToolSearchFetchModels {
    private ToolSearchFetchModels() {}

    static final class ApiResult {
        final int status;
        final JSONObject body;

        ApiResult(int status, JSONObject body) {
            this.status = status;
            this.body = body;
        }
    }

    static final class ImageCandidate {
        final String id;
        final String url;
        final String thumbnailUrl;
        final String title;
        final String sourceUrl;
        final int width;
        final int height;

        ImageCandidate(String id, String url, String thumbnailUrl, String title, String sourceUrl, int width, int height) {
            this.id = id;
            this.url = url;
            this.thumbnailUrl = thumbnailUrl;
            this.title = title;
            this.sourceUrl = sourceUrl;
            this.width = width;
            this.height = height;
        }
    }

    static final class SearchHit {
        final String title;
        final String url;
        final String summary;
        final String siteName;
        final double rerankScore;
        final int authority;
        final String query;

        SearchHit(String title, String url, String summary, String siteName, double rerankScore, int authority, String query) {
            this.title = title;
            this.url = url;
            this.summary = summary;
            this.siteName = siteName;
            this.rerankScore = rerankScore;
            this.authority = authority;
            this.query = query;
        }

        JSONObject toJson() throws Exception {
            return new JSONObject()
                    .put("title", title)
                    .put("url", url)
                    .put("summary", summary)
                    .put("siteName", siteName)
                    .put("rerankScore", rerankScore)
                    .put("authority", authority)
                    .put("query", query);
        }
    }

    static final class ImageHit {
        final String url;
        final String thumbnailUrl;
        final String title;
        final String sourceUrl;
        final int width;
        final int height;
        final double rerankScore;
        final int authority;

        ImageHit(String url, String thumbnailUrl, String title, String sourceUrl, int width, int height, double rerankScore, int authority) {
            this.url = url;
            this.thumbnailUrl = thumbnailUrl;
            this.title = title;
            this.sourceUrl = sourceUrl;
            this.width = width;
            this.height = height;
            this.rerankScore = rerankScore;
            this.authority = authority;
        }
    }

    static final class RankedList<T> {
        final List<T> items;
        final boolean fallbackUsed;

        RankedList(List<T> items, boolean fallbackUsed) {
            this.items = items;
            this.fallbackUsed = fallbackUsed;
        }
    }

    static final class ParsedSearch {
        final List<SearchHit> results;
        final List<ImageHit> images;

        ParsedSearch(List<SearchHit> results, List<ImageHit> images) {
            this.results = results;
            this.images = images;
        }
    }

    static final class QueryOutcome {
        final List<SearchHit> results;
        final List<ImageHit> images;
        final boolean failed;
        final String error;
        final boolean fakeIpBypass;

        QueryOutcome(List<SearchHit> results, List<ImageHit> images, boolean failed, String error, boolean fakeIpBypass) {
            this.results = results;
            this.images = images;
            this.failed = failed;
            this.error = error;
            this.fakeIpBypass = fakeIpBypass;
        }
    }

    static final class FetchOutcome {
        final int index;
        final JSONObject item;
        final boolean ok;
        final boolean blocked;

        FetchOutcome(int index, JSONObject item, boolean ok, boolean blocked) {
            this.index = index;
            this.item = item;
            this.ok = ok;
            this.blocked = blocked;
        }
    }

    static final class ImageCandidateRegistry {
        private final int maxCandidates;
        private int nextSeq = 1;
        private final Map<String, ImageCandidate> byId = new HashMap<>();
        private final Map<String, String> idByUrl = new HashMap<>();
        private final Deque<String> order = new ArrayDeque<>();

        ImageCandidateRegistry() {
            this(512);
        }

        ImageCandidateRegistry(int maxCandidates) {
            this.maxCandidates = Math.max(16, maxCandidates);
        }

        synchronized ImageCandidate resolve(String id) {
            return id == null ? null : byId.get(id);
        }

        synchronized String register(ImageHit hit) {
            String existing = idByUrl.get(hit.url);
            if (existing != null) {
                return existing;
            }
            String id = "img_" + (nextSeq++);
            ImageCandidate candidate = new ImageCandidate(
                    id, hit.url, hit.thumbnailUrl, hit.title, hit.sourceUrl, hit.width, hit.height
            );
            byId.put(id, candidate);
            idByUrl.put(hit.url, id);
            order.addLast(id);
            while (order.size() > maxCandidates) {
                String oldest = order.pollFirst();
                ImageCandidate removed = byId.remove(oldest);
                if (removed != null) {
                    idByUrl.remove(removed.url);
                }
            }
            return id;
        }
    }

    static ApiResult buildSearchResponse(
            String mode, int queryCount, int failedCount, int concurrency,
            ToolKeyPoolModels.Lane lane, long startMs,
            RankedList<SearchHit> rankedResults, List<ImageHit> fusedImages,
            boolean imageFallbackUsed, List<String> imageProviders, boolean overseasEnabled,
            boolean hasKeySlots, ImageCandidateRegistry candidates,
            ToolKeyPool keyPool, String firstError, boolean fakeIpBypass
    ) {
        try {
            JSONArray resArr = new JSONArray();
            for (SearchHit hit : rankedResults.items) {
                resArr.put(hit.toJson());
            }
            JSONArray imgArr = new JSONArray();
            for (ImageHit img : fusedImages) {
                String shortId = candidates.register(img);
                imgArr.put(new JSONObject()
                        .put("id", shortId).put("url", img.url).put("thumbnailUrl", img.thumbnailUrl)
                        .put("title", img.title).put("sourceUrl", img.sourceUrl)
                        .put("width", img.width).put("height", img.height)
                        .put("rerankScore", img.rerankScore).put("authority", img.authority));
            }
            JSONArray provArr = new JSONArray();
            if (imageProviders != null) {
                for (String p : imageProviders) {
                    provArr.put(p);
                }
            }
            JSONObject meta = new JSONObject()
                    .put("lane", lane.wireName)
                    .put("elapsedMs", Math.max(0L, System.currentTimeMillis() - startMs))
                    .put("concurrency", concurrency)
                    .put("queryCount", queryCount)
                    .put("failedQueries", failedCount)
                    .put("fallbackUsed", rankedResults.fallbackUsed || imageFallbackUsed)
                    .put("fakeIpBypass", fakeIpBypass)
                    .put("imageProviders", provArr)
                    .put("overseasEnabled", overseasEnabled);
            boolean ok = (hasKeySlots && failedCount < queryCount) || resArr.length() > 0 || imgArr.length() > 0;
            JSONObject body = new JSONObject()
                    .put("ok", ok).put("mode", mode)
                    .put("results", resArr).put("images", imgArr).put("meta", meta);
            if (!ok) {
                String err = (firstError == null || firstError.isEmpty()) ? "搜索请求未返回有效结果" : firstError;
                body.put("error", keyPool != null ? keyPool.redactSecrets(err) : err);
            }
            return new ApiResult(200, body);
        } catch (Exception e) {
            return error(500, e.getMessage(), keyPool);
        }
    }

    static ApiResult buildFetchResponse(
            int status,
            String topError,
            List<FetchOutcome> outcomes,
            int requestedCount,
            int concurrency,
            ToolKeyPoolModels.Lane lane,
            long startMs,
            ToolKeyPool keyPool
    ) {
        outcomes.sort(Comparator.comparingInt(o -> o.index));
        int succeeded = 0;
        int blocked = 0;
        JSONArray items = new JSONArray();
        JSONArray allImages = new JSONArray();
        java.util.Set<String> seenImgIds = new java.util.HashSet<>();
        for (FetchOutcome o : outcomes) {
            if (o.ok) {
                succeeded++;
            }
            if (o.blocked) {
                blocked++;
            }
            items.put(o.item);
            JSONArray itemImgs = o.item.optJSONArray("images");
            if (itemImgs != null) {
                for (int i = 0; i < itemImgs.length(); i++) {
                    JSONObject imgObj = itemImgs.optJSONObject(i);
                    if (imgObj != null && seenImgIds.add(imgObj.optString("id", ""))) {
                        allImages.put(imgObj);
                    }
                }
            }
        }
        try {
            JSONObject meta = new JSONObject()
                    .put("lane", lane.wireName)
                    .put("elapsedMs", Math.max(0L, System.currentTimeMillis() - startMs))
                    .put("concurrency", concurrency)
                    .put("requestedCount", requestedCount)
                    .put("succeededCount", succeeded)
                    .put("blockedCount", blocked);
            JSONObject resp = new JSONObject()
                    .put("ok", topError == null && succeeded > 0)
                    .put("items", items)
                    .put("images", allImages)
                    .put("meta", meta);
            if (topError != null) {
                resp.put("error", topError);
            }
            return new ApiResult(status, resp);
        } catch (Exception e) {
            return error(500, e.getMessage(), keyPool);
        }
    }

    static JSONObject buildFailedItem(String url, boolean blocked, String err, String slotId) {
        try {
            JSONObject item = new JSONObject()
                    .put("url", url)
                    .put("ok", false)
                    .put("blocked", blocked)
                    .put("error", err == null ? "fetch failed" : err);
            if (slotId != null) {
                item.put("slotId", slotId);
            }
            return item;
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    static ApiResult error(int status, String message, ToolKeyPool keyPool) {
        try {
            String raw = message == null ? "tool error" : message;
            String safe = keyPool != null ? keyPool.redactSecrets(raw) : raw;
            return new ApiResult(status, new JSONObject().put("ok", false).put("error", safe));
        } catch (Exception ignored) {
            return new ApiResult(status, new JSONObject());
        }
    }
}

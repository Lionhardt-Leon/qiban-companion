package com.qiban.companion;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) search sorting ({@code relevance}, {@code chapter_asc},
 * {@code chapter_desc}) and path-aware read-range window policy for {@link AssistantKbStore}.
 */
final class AssistantKbQuerySupport {
    private AssistantKbQuerySupport() {}

    static final int SUMMARY_MD_MIN_DEFAULT_READ_LIMIT = 6_000;
    static final int SUMMARY_MD_DEFAULT_READ_LIMIT = 12_000;
    static final int SUMMARY_MD_MIN_MAX_READ_LIMIT = 12_000;

    enum SearchSort {
        RELEVANCE("relevance"),
        CHAPTER_ASC("chapter_asc"),
        CHAPTER_DESC("chapter_desc");

        final String wireValue;

        SearchSort(String wireValue) {
            this.wireValue = wireValue;
        }

        static SearchSort parse(String raw) {
            if (raw == null) {
                return RELEVANCE;
            }
            String norm = raw.trim().toLowerCase(Locale.ROOT);
            if ("chapter_asc".equals(norm)) {
                return CHAPTER_ASC;
            }
            if ("chapter_desc".equals(norm)) {
                return CHAPTER_DESC;
            }
            return RELEVANCE;
        }
    }

    interface SortableKbSearchIndex extends AssistantKbStore.KbSearchIndex {
        List<AssistantKbModels.SearchHit> searchSorted(
                String folderId,
                String query,
                List<String> tokens,
                Integer chapterFrom,
                Integer chapterTo,
                int limit,
                SearchSort sort
        ) throws Exception;
    }

    static boolean isSummaryOrArchiveMarkdown(String relPath) {
        if (relPath == null) {
            return false;
        }
        String trimmed = relPath.trim();
        if (!trimmed.toLowerCase(Locale.ROOT).endsWith(".md")) {
            return false;
        }
        return trimmed.startsWith(AssistantKbModels.DIR_INDEX + "/")
                || trimmed.startsWith(AssistantKbModels.DIR_ARCHIVE + "/");
    }

    static int resolveReadLimit(String relPath, JSONObject req) {
        boolean isSummaryMd = isSummaryOrArchiveMarkdown(relPath);
        int defaultLimit = isSummaryMd
                ? Math.max(SUMMARY_MD_DEFAULT_READ_LIMIT, AssistantKbModels.DEFAULT_READ_LIMIT)
                : AssistantKbModels.DEFAULT_READ_LIMIT;
        int maxLimit = isSummaryMd
                ? Math.max(SUMMARY_MD_MIN_MAX_READ_LIMIT, AssistantKbModels.MAX_READ_LIMIT)
                : AssistantKbModels.MAX_READ_LIMIT;
        int requested = (req != null && req.has("limit") && !req.isNull("limit"))
                ? req.optInt("limit", defaultLimit)
                : defaultLimit;
        return Math.max(1, Math.min(maxLimit, requested));
    }

    static boolean isOriginalChapterPath(String path) {
        return path != null && path.startsWith(AssistantKbModels.DIR_CHAPTERS + "/");
    }

    static String sqlOrderClause(String engine, SearchSort sort) {
        if (sort == SearchSort.CHAPTER_ASC) {
            return " ORDER BY d.chapter_index ASC, d.path ASC LIMIT 240;";
        }
        if (sort == SearchSort.CHAPTER_DESC) {
            return " ORDER BY d.chapter_index DESC, d.path DESC LIMIT 240;";
        }
        if ("fts5".equals(engine)) {
            return " ORDER BY bm25(kb_chapters_fts) LIMIT 120;";
        }
        return " ORDER BY d.chapter_index ASC LIMIT 160;";
    }

    static JSONObject runSearch(
            String folderId,
            int totalChapters,
            AssistantKbStore.KbSearchIndex index,
            JSONObject req,
            String query,
            long startNano
    ) throws Exception {
        Integer from = req.has("chapterFrom") && !req.isNull("chapterFrom") ? req.optInt("chapterFrom") : null;
        Integer to = req.has("chapterTo") && !req.isNull("chapterTo") ? req.optInt("chapterTo") : null;
        int lim = Math.max(
                1,
                Math.min(
                        AssistantKbModels.MAX_SEARCH_LIMIT,
                        req.optInt("limit", AssistantKbModels.DEFAULT_SEARCH_LIMIT)
                )
        );
        SearchSort sort = SearchSort.parse(AssistantKbModels.optText(req, "sort"));
        List<String> tokens = AssistantKbSplitter.extractSearchTokens(query);
        JSONArray arr = new JSONArray();
        if (!tokens.isEmpty()) {
            List<AssistantKbModels.SearchHit> hits = executeSearch(
                    index, folderId, query, tokens, from, to, lim, sort
            );
            for (AssistantKbModels.SearchHit hit : hits) {
                arr.put(hit.toJson());
            }
        }
        double elapsedMs = Math.round((System.nanoTime() - startNano) / 10_000.0) / 100.0;
        return AssistantKbModels.json(
                "ok", true,
                "folderId", folderId,
                "engine", index.engineName(),
                "sort", sort.wireValue,
                "elapsedMs", elapsedMs,
                "totalChapters", totalChapters,
                "hits", arr
        );
    }

    static List<AssistantKbModels.SearchHit> executeSearch(
            AssistantKbStore.KbSearchIndex index,
            String folderId,
            String query,
            List<String> tokens,
            Integer chapterFrom,
            Integer chapterTo,
            int limit,
            SearchSort sort
    ) throws Exception {
        if (index instanceof SortableKbSearchIndex sortable) {
            return sortable.searchSorted(folderId, query, tokens, chapterFrom, chapterTo, limit, sort);
        }
        List<AssistantKbModels.SearchHit> raw = index.search(
                folderId, query, tokens, chapterFrom, chapterTo, limit
        );
        return sortHits(raw, sort, limit);
    }

    static List<AssistantKbModels.SearchHit> rankChapterCandidates(
            List<AssistantKbModels.IndexedChapter> docs,
            List<String> tokens,
            Integer chapterFrom,
            Integer chapterTo,
            int limit,
            SearchSort sort
    ) {
        if (sort == null || sort == SearchSort.RELEVANCE) {
            return AssistantKbSplitter.rankChapterCandidates(docs, tokens, chapterFrom, chapterTo, limit);
        }
        List<AssistantKbModels.SearchHit> hits = new ArrayList<>();
        for (AssistantKbModels.IndexedChapter doc : docs) {
            if ((chapterFrom != null && doc.chapterIndex() < chapterFrom)
                    || (chapterTo != null && doc.chapterIndex() > chapterTo)) {
                continue;
            }
            String lower = doc.content().toLowerCase(Locale.ROOT);
            int matched = 0;
            int firstIdx = -1;
            String firstTok = "";
            for (String tok : tokens) {
                int pos = lower.indexOf(tok);
                if (pos >= 0) {
                    matched++;
                    if (firstIdx < 0 || pos < firstIdx) {
                        firstIdx = pos;
                        firstTok = tok;
                    }
                }
            }
            if (matched > 0) {
                String text = doc.content();
                int cpOffset = (firstIdx >= 0 && firstIdx <= text.length())
                        ? text.codePointCount(0, firstIdx)
                        : 0;
                double score = Math.round(((double) matched / Math.max(1, tokens.size())) * 10_000.0) / 10_000.0;
                hits.add(new AssistantKbModels.SearchHit(
                        doc.chapterIndex(),
                        doc.path(),
                        doc.title(),
                        AssistantKbSplitter.buildSnippet(text, firstIdx, firstTok.length()),
                        score,
                        cpOffset
                ));
            }
        }
        return sortHits(hits, sort, limit);
    }

    static List<AssistantKbModels.SearchHit> sortHits(
            List<AssistantKbModels.SearchHit> input,
            SearchSort sort,
            int limit
    ) {
        List<AssistantKbModels.SearchHit> copy = new ArrayList<>(input);
        Comparator<AssistantKbModels.SearchHit> cmp;
        if (sort == SearchSort.CHAPTER_ASC) {
            cmp = Comparator
                    .comparingInt((AssistantKbModels.SearchHit h) -> isOriginalChapterPath(h.path()) ? 0 : 1)
                    .thenComparingInt(AssistantKbModels.SearchHit::chapterIndex)
                    .thenComparing(AssistantKbModels.SearchHit::path, AssistantKbZipSupport::compareNatural)
                    .thenComparingInt(AssistantKbModels.SearchHit::matchOffset);
        } else if (sort == SearchSort.CHAPTER_DESC) {
            cmp = Comparator
                    .comparingInt((AssistantKbModels.SearchHit h) -> isOriginalChapterPath(h.path()) ? 0 : 1)
                    .thenComparing(Comparator.comparingInt(AssistantKbModels.SearchHit::chapterIndex).reversed())
                    .thenComparing((a, b) -> AssistantKbZipSupport.compareNatural(b.path(), a.path()))
                    .thenComparingInt(AssistantKbModels.SearchHit::matchOffset);
        } else {
            cmp = Comparator
                    .comparingDouble(AssistantKbModels.SearchHit::score).reversed()
                    .thenComparingInt(AssistantKbModels.SearchHit::chapterIndex)
                    .thenComparingInt(AssistantKbModels.SearchHit::matchOffset);
        }
        copy.sort(cmp);
        int cap = Math.max(1, limit);
        return copy.size() <= cap ? copy : new ArrayList<>(copy.subList(0, cap));
    }
}

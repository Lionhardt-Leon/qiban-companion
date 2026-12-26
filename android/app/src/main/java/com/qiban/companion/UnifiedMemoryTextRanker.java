package com.qiban.companion;

import java.text.BreakIterator;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Pure-JVM CJK/JA/EN tokenizer, FTS5/FTS4/LIKE query sanitizer, and
 * BM25 + coverage + 30-day recency decay + importance ranker with content deduplication.
 */
final class UnifiedMemoryTextRanker {
    static final int MAX_QUERY_TOKENS = 12;

    private static final Set<String> SINGLE_CHAR_CJK_STOP_WORDS = Set.of(
            "的", "了", "吗", "呢", "啊", "吧", "哦", "呀", "嘛", "嗯", "哈",
            "我", "你", "他", "她", "它", "这", "那", "是", "在", "有", "和",
            "与", "就", "都", "也", "很", "太", "真", "不", "着", "过", "得", "地"
    );

    private static final Set<String> SEARCH_STOP_WORDS = Set.of(
            "什么", "怎么", "为什么", "这个", "那个", "这些", "那些", "我们", "你们", "他们", "她们", "它们",
            "自己", "大家", "这里", "那里", "现在", "今天", "刚才", "一下", "一点", "一些", "已经", "可以",
            "没有", "不是", "就是", "还是", "或者", "因为", "所以", "如果", "虽然", "但是", "然后", "不过",
            "其实", "应该", "可能", "觉得", "知道", "记得", "时候", "东西", "事情", "这样", "那样", "非常",
            "真的", "有点", "比较", "一起", "一直", "这么", "那么", "是不是", "有没有", "好不好", "怎么样",
            "你好", "您好", "谢谢", "再见", "好的", "嗯嗯", "哈哈", "呵呵", "呜呜", "啊啊",
            "the", "and", "for", "that", "this", "with", "from", "have", "has", "had", "was", "were",
            "are", "been", "being", "will", "would", "could", "should", "can", "may", "might", "not",
            "but", "you", "your", "yours", "they", "them", "their", "she", "her", "his", "him", "its",
            "our", "ours", "who", "what", "when", "where", "why", "how", "all", "any", "some", "more",
            "very", "just", "than", "then", "now", "here", "there", "also", "too", "about", "into",
            "out", "off", "over", "under", "again", "only", "own", "same", "such", "or", "in", "on",
            "at", "to", "of", "is", "it", "be", "as", "by", "an", "do", "no", "so", "up", "if", "me",
            "my", "we", "he", "hi", "ok", "yes", "hello", "thanks", "please", "near"
    );

    private UnifiedMemoryTextRanker() {}

    static boolean isCjkWord(String s) {
        if (s == null || s.isEmpty()) {
            return false;
        }
        for (int i = 0; i < s.length(); ) {
            int cp = s.codePointAt(i);
            i += Character.charCount(cp);
            if (!((cp >= 0x4E00 && cp <= 0x9FFF) || (cp >= 0x3400 && cp <= 0x4DBF))) {
                return false;
            }
        }
        return true;
    }

    static boolean isAsciiOnly(String s) {
        if (s == null) {
            return true;
        }
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) >= 0x80) {
                return false;
            }
        }
        return true;
    }

    static String stripToAlphaNumLower(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        String lower = raw.toLowerCase(Locale.ROOT);
        StringBuilder sb = new StringBuilder(lower.length());
        for (int i = 0; i < lower.length(); ) {
            int cp = lower.codePointAt(i);
            i += Character.charCount(cp);
            if (Character.isLetterOrDigit(cp)) {
                sb.appendCodePoint(cp);
            }
        }
        return sb.toString();
    }

    /**
     * Segments CJK / JA / EN text into whitespace-delimited alphanumeric tokens and augments
     * adjacent 1-char CJK runs and 3+ char CJK compounds with bigrams (aligned with iOS).
     */
    static List<String> tokenize(String text) {
        if (text == null) {
            return List.of();
        }
        String trimmed = text.trim();
        if (trimmed.isEmpty()) {
            return List.of();
        }
        BreakIterator iter = BreakIterator.getWordInstance(Locale.SIMPLIFIED_CHINESE);
        iter.setText(trimmed);

        List<String> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        List<String> extraBigrams = new ArrayList<>();
        String prevSingle = null;
        int prevEnd = -1;

        int start = iter.first();
        for (int end = iter.next(); end != BreakIterator.DONE; start = end, end = iter.next()) {
            String clean = stripToAlphaNumLower(trimmed.substring(start, end));
            if (clean.isEmpty()) {
                prevSingle = null;
                prevEnd = -1;
                continue;
            }
            out.add(clean);
            seen.add(clean);
            boolean cjk = isCjkWord(clean);
            int cpLen = clean.codePointCount(0, clean.length());
            if (cjk && cpLen == 1 && !SINGLE_CHAR_CJK_STOP_WORDS.contains(clean)) {
                if (prevSingle != null && start == prevEnd) {
                    extraBigrams.add(prevSingle + clean);
                }
                prevSingle = clean;
                prevEnd = end;
            } else {
                prevSingle = null;
                prevEnd = -1;
                if (cjk && cpLen >= 3) {
                    int[] cps = clean.codePoints().toArray();
                    for (int i = 0; i < cps.length - 1; i++) {
                        extraBigrams.add(new String(cps, i, 2));
                    }
                }
            }
        }
        for (String bg : extraBigrams) {
            if (seen.add(bg)) {
                out.add(bg);
            }
        }
        return out;
    }

    static List<String> queryTokens(String query) {
        List<String> raw = tokenize(query);
        if (raw.isEmpty()) {
            return List.of();
        }
        LinkedHashSet<String> unique = new LinkedHashSet<>();
        for (String tok : raw) {
            if (tok.codePointCount(0, tok.length()) >= 2 && !SEARCH_STOP_WORDS.contains(tok)) {
                unique.add(tok);
                if (unique.size() >= MAX_QUERY_TOKENS) {
                    break;
                }
            }
        }
        return new ArrayList<>(unique);
    }

    static String buildFts5MatchExpr(List<String> qTokens) {
        if (qTokens == null || qTokens.isEmpty()) {
            return "";
        }
        List<String> parts = new ArrayList<>(qTokens.size());
        for (String raw : qTokens) {
            String tok = stripToAlphaNumLower(raw);
            if (tok.isEmpty()) {
                continue;
            }
            boolean prefixOk = !isAsciiOnly(tok) || tok.length() >= 3;
            parts.add(prefixOk ? "\"" + tok + "\"*" : "\"" + tok + "\"");
        }
        return String.join(" OR ", parts);
    }

    static String buildFts4MatchExpr(List<String> qTokens) {
        if (qTokens == null || qTokens.isEmpty()) {
            return "";
        }
        List<String> parts = new ArrayList<>(qTokens.size());
        for (String raw : qTokens) {
            String tok = stripToAlphaNumLower(raw);
            if (tok.isEmpty()) {
                continue;
            }
            boolean prefixOk = !isAsciiOnly(tok) || tok.length() >= 3;
            parts.add(prefixOk ? tok + "*" : tok);
        }
        return String.join(" OR ", parts);
    }

    static String escapeLikePattern(String token) {
        if (token == null || token.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder(token.length() + 4);
        for (int i = 0; i < token.length(); i++) {
            char c = token.charAt(i);
            if (c == '\\' || c == '%' || c == '_') {
                sb.append('\\');
            }
            sb.append(c);
        }
        return sb.toString();
    }

    static List<UnifiedMemoryCore.MemoryRecord> rankCandidates(
            List<String> qTokens,
            List<UnifiedMemoryCore.CandidateDoc> candidates,
            int totalDocs,
            int limit,
            long nowSec,
            boolean hasNativeBm25
    ) {
        if (qTokens == null || qTokens.isEmpty() || candidates == null || candidates.isEmpty()) {
            return List.of();
        }
        int cap = Math.max(1, Math.min(10, limit));
        record Scored(UnifiedMemoryCore.MemoryRecord record, double score) {}
        List<Scored> scored = new ArrayList<>();

        for (UnifiedMemoryCore.CandidateDoc cand : candidates) {
            if (cand == null || cand.record() == null) {
                continue;
            }
            UnifiedMemoryCore.MemoryRecord rec = cand.record();
            String joined = cand.tokensJoined() == null ? "" : cand.tokensJoined();
            String[] docTokens = joined.isEmpty() ? new String[0] : joined.split(" ");
            String lowerContent = rec.content().toLowerCase(Locale.ROOT);

            int matchedTerms = countMatchedTerms(qTokens, docTokens, lowerContent, hasNativeBm25);
            if (matchedTerms < 1) {
                continue;
            }
            double rawBm25 = computeEffectiveBm25(cand.rawBm25(), matchedTerms, docTokens.length, hasNativeBm25);
            if (shouldFilterNoise(rawBm25, matchedTerms, qTokens.size(), totalDocs, hasNativeBm25)) {
                continue;
            }
            double bm25Rel = Math.max(0.05, rawBm25);
            double coverageBoost = 1.0 + 0.35 * (matchedTerms - 1);
            double ageDays = Math.max(0.0, (nowSec - rec.createdAt()) / 86_400.0);
            double decay = 1.0 / (1.0 + ageDays / 30.0);
            double score = bm25Rel * coverageBoost * decay * Math.max(0.1, rec.importance());
            scored.add(new Scored(rec, score));
        }

        scored.sort(Comparator.comparingDouble((Scored s) -> s.score()).reversed()
                .thenComparingLong(s -> -s.record().createdAt()));
        double minScore = (totalDocs > 10 && qTokens.size() >= 2 && !scored.isEmpty())
                ? (scored.get(0).score() * 0.15)
                : 0.0;

        Set<String> seenContent = new HashSet<>();
        List<UnifiedMemoryCore.MemoryRecord> out = new ArrayList<>(cap);
        for (Scored row : scored) {
            if (row.score() < minScore) {
                break;
            }
            String sig = row.record().content().toLowerCase(Locale.ROOT).trim();
            if (seenContent.add(sig)) {
                out.add(row.record());
                if (out.size() >= cap) {
                    break;
                }
            }
        }
        return out;
    }

    private static int countMatchedTerms(
            List<String> qTokens,
            String[] docTokens,
            String lowerContent,
            boolean hasNativeBm25
    ) {
        int matchedTerms = 0;
        for (String qt : qTokens) {
            boolean prefixOk = !isAsciiOnly(qt) || qt.length() >= 3;
            boolean matched = false;
            for (String dt : docTokens) {
                if (prefixOk ? dt.startsWith(qt) : dt.equals(qt)) {
                    matched = true;
                    break;
                }
            }
            if (!matched && !hasNativeBm25 && lowerContent.contains(qt)) {
                matched = true;
            }
            if (matched) {
                matchedTerms++;
            }
        }
        return matchedTerms;
    }

    private static double computeEffectiveBm25(
            double nativeRawBm25,
            int matchedTerms,
            int docTokenCount,
            boolean hasNativeBm25
    ) {
        if (hasNativeBm25) {
            return Math.max(0.0, nativeRawBm25);
        }
        return (matchedTerms * 2.4) / Math.sqrt(Math.max(1, docTokenCount));
    }

    private static boolean shouldFilterNoise(
            double rawBm25,
            int matchedTerms,
            int qTokenCount,
            int totalDocs,
            boolean hasNativeBm25
    ) {
        if (hasNativeBm25) {
            if (totalDocs > 10) {
                return rawBm25 < 0.35 || (qTokenCount >= 3 && matchedTerms < 2 && rawBm25 < 1.2);
            }
            return qTokenCount >= 3 && rawBm25 > 0.001 && matchedTerms < 2 && rawBm25 < 0.6;
        }
        return totalDocs > 10 && qTokenCount >= 3 && matchedTerms < 2 && rawBm25 < 0.45;
    }
}

package com.qiban.companion;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Pure-JVM (zero android.*) single-pass O(N) million-character chapter splitter,
 * natural-break fallback chunker, and CJK-aware chapter hit ranker / snippet builder.
 */
final class AssistantKbSplitter {
    private AssistantKbSplitter() {}

    static final int NO_HEADING_FALLBACK_CHARS = 4_500;
    static final int LONG_CHAPTER_LIMIT_CHARS = 12_000;
    static final int MIN_CHUNK_CHARS = 3_500;
    static final int TARGET_CHUNK_CHARS = 4_000;
    static final int MAX_CHUNK_CHARS = 4_800;
    static final int MAX_HEADING_LINE_CHARS = 80;

    private static final Pattern CN_HEADING = Pattern.compile(
            "^(?:第[零一二三四五六七八九十百千万〇两0-9]+[卷部回章节篇幕集]"
                    + "|[卷部篇][零一二三四五六七八九十百千万0-9]+"
                    + "|楔子|序章|序幕|序言|引言|前言|尾声|番外|后记|终章)"
                    + "(?:[\\s：:·\\-—._、].{0,60})?$");
    private static final Pattern EN_HEADING = Pattern.compile(
            "^(?:(?:Chapter|Part|Book|Volume|Act)\\s+[0-9IVXivx]+"
                    + "|(?:Prologue|Epilogue)(?:\\s+[0-9IVXivx]+)?)(?:[\\s:.\\-—].{0,60})?$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern MD_HEADING = Pattern.compile("^#{1,2}\\s+\\S.{0,76}$");

    record SplitChapter(
            int index, String title, String filename, String path,
            String content, int charCount, int offsetStart, int offsetEnd
    ) {}

    private record RawSection(String title, String content) {}

    private record HeadingMatch(int lineStart, String title) {}

    static String normalizeNewlines(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        return raw.indexOf('\r') < 0 ? raw : raw.replace("\r\n", "\n").replace('\r', '\n');
    }

    static List<SplitChapter> splitText(String rawText, String fallbackTitle) {
        return finalizeChapters(extractSections(rawText, fallbackTitle));
    }

    static List<SplitChapter> splitSources(List<String> titles, List<String> texts) {
        List<RawSection> sections = new ArrayList<>();
        int n = Math.min(titles.size(), texts.size());
        for (int i = 0; i < n; i++) {
            sections.addAll(extractSections(texts.get(i), titles.get(i)));
        }
        return finalizeChapters(sections);
    }

    private static List<RawSection> extractSections(String rawText, String fallbackTitle) {
        String text = normalizeNewlines(rawText);
        if (text.trim().isEmpty()) {
            return List.of();
        }
        String base = (fallbackTitle == null || fallbackTitle.trim().isEmpty()) ? "正文" : fallbackTitle.trim();
        List<HeadingMatch> headings = scanHeadings(text);
        List<RawSection> out = new ArrayList<>();
        if (headings.size() >= 2) {
            if (headings.get(0).lineStart() > 0) {
                String pre = text.substring(0, headings.get(0).lineStart()).trim();
                if (!pre.isEmpty()) {
                    appendMaybeSplit(out, "序言", pre);
                }
            }
            for (int i = 0; i < headings.size(); i++) {
                int start = headings.get(i).lineStart();
                int end = (i + 1 < headings.size()) ? headings.get(i + 1).lineStart() : text.length();
                String body = text.substring(start, end).trim();
                if (!body.isEmpty()) {
                    appendMaybeSplit(out, headings.get(i).title(), body);
                }
            }
            return out;
        }
        String title = headings.size() == 1 ? headings.get(0).title() : base;
        String trimmed = text.trim();
        if (trimmed.length() > NO_HEADING_FALLBACK_CHARS) {
            appendSplitChunks(out, title, trimmed);
        } else {
            out.add(new RawSection(title, trimmed));
        }
        return out;
    }

    private static List<SplitChapter> finalizeChapters(List<RawSection> sections) {
        List<SplitChapter> out = new ArrayList<>(sections.size());
        int offset = 0;
        int idx = 1;
        for (RawSection sec : sections) {
            if (sec.content().isEmpty()) {
                continue;
            }
            int chars = AssistantKbModels.charCount(sec.content());
            String filename = AssistantKbModels.safeChapterFilename(idx, sec.title());
            out.add(new SplitChapter(idx, sec.title(), filename,
                    AssistantKbModels.DIR_CHAPTERS + "/" + filename, sec.content(), chars, offset, offset + chars));
            offset += chars;
            idx++;
        }
        return out;
    }

    private static void appendMaybeSplit(List<RawSection> out, String title, String content) {
        if (content.length() > LONG_CHAPTER_LIMIT_CHARS) {
            appendSplitChunks(out, title, content);
        } else {
            out.add(new RawSection(title, content));
        }
    }

    private static void appendSplitChunks(List<RawSection> out, String baseTitle, String content) {
        List<String> pieces = splitByNaturalBreaks(content);
        if (pieces.size() <= 1) {
            out.add(new RawSection(baseTitle, content));
            return;
        }
        for (int i = 0; i < pieces.size(); i++) {
            out.add(new RawSection(baseTitle + " (" + (i + 1) + ")", pieces.get(i)));
        }
    }

    private static List<HeadingMatch> scanHeadings(String text) {
        List<HeadingMatch> matches = new ArrayList<>();
        int len = text.length();
        int lineStart = 0;
        while (lineStart < len) {
            int nl = text.indexOf('\n', lineStart);
            int s = lineStart;
            int e = nl >= 0 ? nl : len;
            while (s < e && isInlineSpace(text.charAt(s))) {
                s++;
            }
            while (e > s && isInlineSpace(text.charAt(e - 1))) {
                e--;
            }
            if (e - s >= 1 && e - s <= MAX_HEADING_LINE_CHARS) {
                String title = matchHeadingTitle(text, s, e);
                if (title != null) {
                    matches.add(new HeadingMatch(lineStart, title));
                }
            }
            lineStart = nl >= 0 ? nl + 1 : len;
        }
        return matches;
    }

    private static String matchHeadingTitle(String text, int start, int end) {
        char c0 = text.charAt(start);
        if (c0 == '#') {
            String line = text.substring(start, end);
            if (!MD_HEADING.matcher(line).matches()) {
                return null;
            }
            int p = 0;
            while (p < line.length() && (line.charAt(p) == '#' || isInlineSpace(line.charAt(p)))) {
                p++;
            }
            return line.substring(p).trim();
        }
        if ("第卷部篇楔序引前尾番后终".indexOf(c0) >= 0) {
            String line = text.substring(start, end);
            return CN_HEADING.matcher(line).matches() ? line : null;
        }
        char u = (c0 >= 'a' && c0 <= 'z') ? (char) (c0 - 32) : c0;
        if (u == 'C' || u == 'P' || u == 'B' || u == 'V' || u == 'A' || u == 'E') {
            String line = text.substring(start, end);
            return EN_HEADING.matcher(line).matches() ? line : null;
        }
        return null;
    }

    private static boolean isInlineSpace(char c) {
        return c == ' ' || c == '\t' || c == '\u3000' || c == '\uFEFF';
    }

    static List<String> splitByNaturalBreaks(String text) {
        List<String> out = new ArrayList<>();
        int total = text.length();
        int cursor = 0;
        while (cursor < total) {
            while (cursor < total && (text.charAt(cursor) == '\n' || isInlineSpace(text.charAt(cursor)))) {
                cursor++;
            }
            if (cursor >= total) {
                break;
            }
            if (total - cursor <= MAX_CHUNK_CHARS) {
                String tail = text.substring(cursor).trim();
                if (!tail.isEmpty()) {
                    out.add(tail);
                }
                break;
            }
            int cut = findBestCut(text, Math.min(total, cursor + MIN_CHUNK_CHARS),
                    Math.min(total, cursor + TARGET_CHUNK_CHARS), Math.min(total, cursor + MAX_CHUNK_CHARS));
            if (cut < total && Character.isLowSurrogate(text.charAt(cut))) {
                cut--;
            }
            if (cut <= cursor) {
                cut = Math.min(total, cursor + TARGET_CHUNK_CHARS);
            }
            String chunk = text.substring(cursor, cut).trim();
            if (!chunk.isEmpty()) {
                out.add(chunk);
            }
            cursor = cut;
        }
        return out;
    }

    private static int findBestCut(String text, int minEnd, int targetEnd, int maxEnd) {
        int bestDouble = -1;
        int bestSingle = -1;
        int bestPunct = -1;
        int dDouble = Integer.MAX_VALUE;
        int dSingle = Integer.MAX_VALUE;
        int dPunct = Integer.MAX_VALUE;
        for (int i = minEnd; i < maxEnd; i++) {
            char c = text.charAt(i);
            if (c == '\n') {
                if (i + 1 < maxEnd && text.charAt(i + 1) == '\n') {
                    int dist = Math.abs(i + 2 - targetEnd);
                    if (dist < dDouble) {
                        dDouble = dist;
                        bestDouble = i + 2;
                    }
                } else {
                    int dist = Math.abs(i + 1 - targetEnd);
                    if (dist < dSingle) {
                        dSingle = dist;
                        bestSingle = i + 1;
                    }
                }
            } else if ("。！？；.!?;”」".indexOf(c) >= 0) {
                int dist = Math.abs(i + 1 - targetEnd);
                if (dist < dPunct) {
                    dPunct = dist;
                    bestPunct = i + 1;
                }
            }
        }
        if (bestDouble >= 0) {
            return bestDouble;
        }
        return bestSingle >= 0 ? bestSingle : (bestPunct >= 0 ? bestPunct : targetEnd);
    }

    static List<String> extractSearchTokens(String query) {
        List<String> tokens = new ArrayList<>(UnifiedMemoryTextRanker.queryTokens(query));
        if (tokens.isEmpty()) {
            String fb = UnifiedMemoryTextRanker.stripToAlphaNumLower(query);
            if (!fb.isEmpty()) {
                tokens.add(fb.length() <= 32 ? fb : fb.substring(0, 32));
            }
        }
        return tokens;
    }

    static List<AssistantKbModels.SearchHit> rankChapterCandidates(
            List<AssistantKbModels.IndexedChapter> docs, List<String> tokens,
            Integer chapterFrom, Integer chapterTo, int limit
    ) {
        record Scored(AssistantKbModels.IndexedChapter doc, double score, int matchIdx, String tok) {}
        List<Scored> scored = new ArrayList<>();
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
                scored.add(new Scored(doc, (double) matched / Math.max(1, tokens.size()), firstIdx, firstTok));
            }
        }
        scored.sort(Comparator.comparingDouble((Scored s) -> s.score()).reversed()
                .thenComparingInt(s -> s.doc().chapterIndex()));
        List<AssistantKbModels.SearchHit> out = new ArrayList<>(Math.min(limit, scored.size()));
        for (int i = 0; i < scored.size() && out.size() < limit; i++) {
            Scored s = scored.get(i);
            String text = s.doc().content();
            int cpOffset = (s.matchIdx() >= 0 && s.matchIdx() <= text.length())
                    ? text.codePointCount(0, s.matchIdx()) : 0;
            out.add(new AssistantKbModels.SearchHit(s.doc().chapterIndex(), s.doc().path(), s.doc().title(),
                    buildSnippet(text, s.matchIdx(), s.tok().length()),
                    Math.round(s.score() * 10_000.0) / 10_000.0, cpOffset));
        }
        return out;
    }

    static String buildSnippet(String text, int matchIdx, int matchLen) {
        if (text == null || text.isEmpty()) {
            return "";
        }
        if (matchIdx < 0 || matchIdx >= text.length()) {
            String flat = text.replaceAll("\\s+", " ").trim();
            return flat.length() > 100 ? flat.substring(0, 100) + "…" : flat;
        }
        int start = Math.max(0, matchIdx - 32);
        int hitEnd = Math.min(text.length(), matchIdx + Math.max(1, matchLen));
        int end = Math.min(text.length(), hitEnd + 48);
        if (start > 0 && Character.isLowSurrogate(text.charAt(start))) {
            start--;
        }
        if (end < text.length() && Character.isLowSurrogate(text.charAt(end))) {
            end++;
        }
        return (start > 0 ? "…" : "") + text.substring(start, matchIdx).replaceAll("\\s+", " ")
                + "**" + text.substring(matchIdx, hitEnd).replaceAll("\\s+", " ") + "**"
                + text.substring(hitEnd, end).replaceAll("\\s+", " ") + (end < text.length() ? "…" : "");
    }
}

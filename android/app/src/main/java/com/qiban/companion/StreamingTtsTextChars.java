package com.qiban.companion;

/**
 * Pure-JVM Unicode character classification helpers for {@link StreamingTtsClauseSplitter}.
 * Matches iOS {@code StreamingTtsClauseSplitter.swift} spoken-char, Emoji, Markdown, and punctuation rules.
 */
final class StreamingTtsTextChars {
    private StreamingTtsTextChars() {}

    static int effectiveCharCount(String text) {
        if (text == null || text.isEmpty()) {
            return 0;
        }
        int count = 0;
        int len = text.length();
        for (int i = 0; i < len; ) {
            int cp = text.codePointAt(i);
            i += Character.charCount(cp);
            if (isEffectiveSpokenCodePoint(cp)) {
                count++;
            }
        }
        return count;
    }

    static boolean isEffectiveSpokenCodePoint(int cp) {
        if (isEmojiCodePoint(cp)) {
            return false;
        }
        return Character.isLetter(cp) || Character.isDigit(cp);
    }

    static boolean isEmojiCodePoint(int cp) {
        if (cp < 0x80) {
            return false;
        }
        if (cp == 0xFE0F || cp == 0xFE0E || cp == 0x200D || cp == 0x20E3) {
            return true;
        }
        if (cp >= 0x1F000 && cp <= 0x1FAFF) {
            return true;
        }
        if (cp >= 0x2600 && cp <= 0x27BF) {
            return true;
        }
        if (cp >= 0x2300 && cp <= 0x23FF) {
            return true;
        }
        if (cp >= 0x2B00 && cp <= 0x2BFF) {
            return true;
        }
        if (cp >= 0x2194 && cp <= 0x21AA) {
            return true;
        }
        if (cp >= 0x25AA && cp <= 0x25FE) {
            return true;
        }
        return cp == 0x203C || cp == 0x2049 || cp == 0x2122 || cp == 0x2139
                || cp == 0x24C2 || cp == 0x2934 || cp == 0x2935
                || cp == 0x3030 || cp == 0x303D || cp == 0x3297 || cp == 0x3299;
    }

    static boolean isAsciiWord(int cp) {
        return (cp >= 'A' && cp <= 'Z')
                || (cp >= 'a' && cp <= 'z')
                || (cp >= '0' && cp <= '9');
    }

    static boolean isAsciiDigit(int cp) {
        return cp >= '0' && cp <= '9';
    }

    static boolean isStrongPunct(int cp) {
        return cp == '。' || cp == '！' || cp == '？' || cp == '；'
                || cp == '…' || cp == '\n' || cp == '!' || cp == '?' || cp == ';';
    }

    static boolean isWeakPunct(int cp) {
        return cp == '，' || cp == '：' || cp == '、' || cp == ',' || cp == ':';
    }

    static boolean isMarkdownStrip(int cp) {
        return cp == '*' || cp == '_' || cp == '`' || cp == '#' || cp == '~' || cp == '>';
    }

    static String stripLeadingWhitespace(String s) {
        int len = s.length();
        int i = 0;
        while (i < len) {
            int cp = s.codePointAt(i);
            if (!Character.isWhitespace(cp)) {
                break;
            }
            i += Character.charCount(cp);
        }
        return i == 0 ? s : s.substring(i);
    }

    static String stripUnicodeWhitespace(String s) {
        if (s == null || s.isEmpty()) {
            return "";
        }
        int len = s.length();
        int start = 0;
        while (start < len) {
            int cp = s.codePointAt(start);
            if (!Character.isWhitespace(cp)) {
                break;
            }
            start += Character.charCount(cp);
        }
        if (start >= len) {
            return "";
        }
        int end = len;
        while (end > start) {
            int cp = s.codePointBefore(end);
            if (!Character.isWhitespace(cp)) {
                break;
            }
            end -= Character.charCount(cp);
        }
        return (start == 0 && end == len) ? s : s.substring(start, end);
    }

    static String finalizeCandidate(String raw) {
        String cleaned = stripUnicodeWhitespace(raw);
        while (cleaned.startsWith("- ") || cleaned.startsWith("• ")) {
            cleaned = stripUnicodeWhitespace(cleaned.substring(2));
        }
        return effectiveCharCount(cleaned) > 0 ? cleaned : null;
    }
}

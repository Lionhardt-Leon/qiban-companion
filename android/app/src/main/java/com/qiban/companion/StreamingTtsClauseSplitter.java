package com.qiban.companion;

import java.util.ArrayList;
import java.util.List;

/**
 * Pure-JVM incremental two-tier bilingual (ZH/JA/EN) clause splitter for {@code < 1s} TTFA streaming TTS.
 * 100% byte-equivalent to iOS {@code StreamingTtsClauseSplitter.swift}:
 * char-by-char {@code appendDelta} + {@code finish()}, arbitrary batch slicing, and {@code splitAll(text)}
 * always produce identical chunk sequences. Zero I/O, zero {@code android.*} imports.
 */
final class StreamingTtsClauseSplitter {
    record SplitConfig(
            int firstMinChars,
            int firstTargetMaxChars,
            int firstHardLimitChars,
            int nextMinChars,
            int nextTargetMaxChars,
            int nextWeakFallbackChars,
            int nextHardLimitChars
    ) {
        static final SplitConfig DEFAULT = new SplitConfig(6, 12, 16, 16, 28, 34, 40);
    }

    private final SplitConfig config;
    private final StringBuilder pending = new StringBuilder();
    private int pendingEffective = 0;
    private boolean pendingDecimalDot = false;
    private boolean lastAsciiWordChar = false;
    private boolean lastWasSpace = false;
    private int emittedCount = 0;
    private char pendingHighSurrogate = 0;

    StreamingTtsClauseSplitter() {
        this(SplitConfig.DEFAULT);
    }

    StreamingTtsClauseSplitter(SplitConfig config) {
        this.config = config == null ? SplitConfig.DEFAULT : config;
    }

    SplitConfig config() {
        return config;
    }

    int emittedCount() {
        return emittedCount;
    }

    static List<String> splitAll(String text) {
        return splitAll(text, SplitConfig.DEFAULT);
    }

    static List<String> splitAll(String text, SplitConfig config) {
        StreamingTtsClauseSplitter splitter = new StreamingTtsClauseSplitter(config);
        List<String> out = new ArrayList<>();
        out.addAll(splitter.appendDelta(text));
        out.addAll(splitter.finish());
        return out;
    }

    static int effectiveCharCount(String text) {
        return StreamingTtsTextChars.effectiveCharCount(text);
    }

    void reset() {
        pending.setLength(0);
        pendingEffective = 0;
        pendingDecimalDot = false;
        lastAsciiWordChar = false;
        lastWasSpace = false;
        emittedCount = 0;
        pendingHighSurrogate = 0;
    }

    List<String> appendDelta(String delta) {
        if (delta == null || delta.isEmpty()) {
            return List.of();
        }
        List<String> emitted = new ArrayList<>();
        int len = delta.length();
        for (int i = 0; i < len; i++) {
            char ch = delta.charAt(i);
            if (pendingHighSurrogate != 0) {
                char high = pendingHighSurrogate;
                pendingHighSurrogate = 0;
                if (Character.isLowSurrogate(ch)) {
                    feedCodePoint(Character.toCodePoint(high, ch), emitted);
                    continue;
                }
                feedCodePoint(high, emitted);
            }
            if (Character.isHighSurrogate(ch)) {
                pendingHighSurrogate = ch;
                continue;
            }
            feedCodePoint(ch, emitted);
        }
        return emitted;
    }

    List<String> finish() {
        pendingHighSurrogate = 0;
        pendingDecimalDot = false;
        List<String> emitted = new ArrayList<>();
        String cleaned = StreamingTtsTextChars.finalizeCandidate(pending.toString());
        if (cleaned != null) {
            emitted.add(cleaned);
            emittedCount++;
        }
        pending.setLength(0);
        pendingEffective = 0;
        lastAsciiWordChar = false;
        lastWasSpace = false;
        return emitted;
    }

    private void feedCodePoint(int cp, List<String> emitted) {
        if (pendingDecimalDot) {
            pendingDecimalDot = false;
            boolean isDigit = StreamingTtsTextChars.isAsciiDigit(cp);
            if (!isDigit && cp != '.') {
                tryFlushAfterStrongPunctuation(emitted);
            }
        }
        if (StreamingTtsTextChars.isEmojiCodePoint(cp) || StreamingTtsTextChars.isMarkdownStrip(cp) || cp == '\r') {
            return;
        }
        if (cp == '\n') {
            pending.append('\n');
            lastAsciiWordChar = false;
            lastWasSpace = true;
            tryFlushAfterStrongPunctuation(emitted);
            return;
        }
        if (Character.isWhitespace(cp)) {
            handleWhitespace(emitted);
            return;
        }

        lastWasSpace = false;
        boolean isEffective = StreamingTtsTextChars.isEffectiveSpokenCodePoint(cp);
        boolean isAsciiWord = StreamingTtsTextChars.isAsciiWord(cp);
        boolean isPunct = (cp == '.')
                || StreamingTtsTextChars.isStrongPunct(cp)
                || StreamingTtsTextChars.isWeakPunct(cp);

        if (!isAsciiWord && !isPunct && lastAsciiWordChar) {
            int hardLimit = emittedCount == 0 ? config.firstHardLimitChars() : config.nextHardLimitChars();
            if (pendingEffective >= hardLimit) {
                flushPrefix(pending.length(), emitted);
            }
        }

        pending.appendCodePoint(cp);
        if (isEffective) {
            pendingEffective++;
        }
        lastAsciiWordChar = isAsciiWord;

        if (cp == '.') {
            pendingDecimalDot = true;
            return;
        }
        if (StreamingTtsTextChars.isStrongPunct(cp)) {
            tryFlushAfterStrongPunctuation(emitted);
            return;
        }
        if (StreamingTtsTextChars.isWeakPunct(cp)) {
            if (emittedCount == 0 && pendingEffective >= config.firstMinChars()) {
                flushPrefix(pending.length(), emitted);
                return;
            }
            if (emittedCount > 0 && pendingEffective >= config.nextWeakFallbackChars()) {
                flushPrefix(pending.length(), emitted);
                return;
            }
        }
        applyLengthCeilings(isAsciiWord, emitted);
    }

    private void handleWhitespace(List<String> emitted) {
        if (pending.length() > 0 && !lastWasSpace) {
            pending.append(' ');
            lastWasSpace = true;
        }
        lastAsciiWordChar = false;
        int hardLimit = emittedCount == 0 ? config.firstHardLimitChars() : config.nextHardLimitChars();
        if (pendingEffective >= hardLimit) {
            flushPrefix(pending.length(), emitted);
        }
    }

    private void applyLengthCeilings(boolean isAsciiWord, List<String> emitted) {
        if (emittedCount == 0 && pendingEffective >= config.firstHardLimitChars()) {
            if (!isAsciiWord) {
                flushPrefix(pending.length(), emitted);
            } else if (pendingEffective > config.firstHardLimitChars()) {
                flushAtSafeWordBoundary(config.firstMinChars(), emitted);
            }
            return;
        }
        if (emittedCount > 0 && pendingEffective > config.nextWeakFallbackChars()) {
            int cutIdx = findLastWeakCutIndex(config.nextMinChars(), config.nextWeakFallbackChars());
            if (cutIdx > 0) {
                flushPrefix(cutIdx, emitted);
                return;
            }
            int fallbackIdx = findLastWeakCutIndex(12, config.nextWeakFallbackChars());
            if (fallbackIdx > 0) {
                flushPrefix(fallbackIdx, emitted);
                return;
            }
        }
        if (emittedCount > 0 && pendingEffective >= config.nextHardLimitChars()) {
            if (!isAsciiWord) {
                flushPrefix(pending.length(), emitted);
            } else if (pendingEffective > config.nextHardLimitChars()) {
                flushAtSafeWordBoundary(config.nextMinChars(), emitted);
            }
        }
    }

    private void tryFlushAfterStrongPunctuation(List<String> emitted) {
        int minRequired = emittedCount == 0 ? config.firstMinChars() : config.nextMinChars();
        if (pendingEffective >= minRequired) {
            flushPrefix(pending.length(), emitted);
        }
    }

    private void flushAtSafeWordBoundary(int minEffective, List<String> emitted) {
        int spaceCut = findLastSpaceIndex(minEffective);
        if (spaceCut > 0) {
            flushPrefix(spaceCut, emitted);
            return;
        }
        if (pending.length() > 1) {
            int beforeLast = pending.offsetByCodePoints(pending.length(), -1);
            if (beforeLast > 0) {
                flushPrefix(beforeLast, emitted);
            }
        }
    }

    private void flushPrefix(int cutIndex, List<String> emitted) {
        String head = pending.substring(0, cutIndex);
        String tail = StreamingTtsTextChars.stripLeadingWhitespace(pending.substring(cutIndex));
        String cleaned = StreamingTtsTextChars.finalizeCandidate(head);
        if (cleaned != null) {
            emitted.add(cleaned);
            emittedCount++;
        }
        pending.setLength(0);
        pending.append(tail);
        pendingEffective = StreamingTtsTextChars.effectiveCharCount(tail);
        if (tail.isEmpty()) {
            lastWasSpace = false;
            lastAsciiWordChar = false;
        } else {
            int lastCp = tail.codePointBefore(tail.length());
            lastWasSpace = Character.isWhitespace(lastCp);
            lastAsciiWordChar = StreamingTtsTextChars.isAsciiWord(lastCp);
        }
    }

    private int findLastWeakCutIndex(int minEffective, int maxEffective) {
        int eff = 0;
        int best = -1;
        int len = pending.length();
        for (int i = 0; i < len; ) {
            int cp = pending.codePointAt(i);
            int nextIdx = i + Character.charCount(cp);
            if (StreamingTtsTextChars.isEffectiveSpokenCodePoint(cp)) {
                eff++;
            }
            if (eff >= minEffective && eff <= maxEffective && StreamingTtsTextChars.isWeakPunct(cp)) {
                best = nextIdx;
            }
            i = nextIdx;
        }
        return best;
    }

    private int findLastSpaceIndex(int minEffective) {
        int eff = 0;
        int best = -1;
        int len = pending.length();
        for (int i = 0; i < len; ) {
            int cp = pending.codePointAt(i);
            int nextIdx = i + Character.charCount(cp);
            if (StreamingTtsTextChars.isEffectiveSpokenCodePoint(cp)) {
                eff++;
            } else if (Character.isWhitespace(cp) && eff >= minEffective) {
                best = nextIdx;
            }
            i = nextIdx;
        }
        return best;
    }
}

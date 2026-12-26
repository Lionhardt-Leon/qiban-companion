package com.qiban.companion;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Pure-JVM (zero android.* dependencies) domain records, parameter normalization,
 * item preparation, and [emo:]/[act:] assistant tag parsing aligned with iOS UnifiedMemoryIndex.
 */
final class UnifiedMemoryCore {
    static final double SWIFT_REFERENCE_EPOCH_OFFSET_SEC = 978_307_200.0;
    static final int MAX_ID_CHARS = 160;
    static final int MAX_PERSONA_CHARS = 120;
    static final int MAX_SCOPE_CHARS = 120;
    static final int MAX_SOURCE_CHARS = 32;
    static final int MAX_CONTENT_CHARS = 4000;

    enum SearchEngine {
        FTS5("fts5"),
        FTS4("fts4"),
        LIKE("like"),
        NONE("none");

        final String wireName;

        SearchEngine(String wireName) {
            this.wireName = wireName;
        }

        static SearchEngine fromWireName(String raw) {
            if (raw == null) {
                return NONE;
            }
            for (SearchEngine engine : values()) {
                if (engine.wireName.equals(raw)) {
                    return engine;
                }
            }
            return NONE;
        }
    }

    record MemoryRecord(
            String id,
            String personaID,
            String scope,
            String source,
            String content,
            double importance,
            long createdAt
    ) {}

    record LifeLogRecord(
            String id,
            String personaID,
            String category,
            String detail,
            long createdAt
    ) {}

    record ProactiveRecord(
            String id,
            String personaID,
            String characterName,
            String content,
            long fireAt
    ) {}

    record PreparedItem(
            String id,
            String personaID,
            String scope,
            String source,
            String content,
            double importance,
            long createdAt,
            String tokensJoined
    ) {}

    record CandidateDoc(
            MemoryRecord record,
            double rawBm25,
            String tokensJoined
    ) {}

    record AssistantAction(
            String kind,
            String titleOrCategory,
            String dateOrDetail,
            int durationMinutes
    ) {}

    record ParsedAssistantText(
            String cleanText,
            List<AssistantAction> actions
    ) {}

    record StorageMetrics(
            boolean supported,
            SearchEngine engine,
            long dbBytes,
            long walBytes,
            long shmBytes,
            int entryCount
    ) {
        static StorageMetrics unsupported() {
            return new StorageMetrics(false, SearchEngine.NONE, 0L, 0L, 0L, 0);
        }
    }

    private static final Pattern EMO_TAG_PATTERN =
            Pattern.compile("(?i)\\[\\s*emo\\s*:\\s*([a-z]+)\\s*\\]");
    private static final Pattern ACT_TAG_PATTERN =
            Pattern.compile("(?i)\\[\\s*act\\s*:\\s*(remind|event|log)\\s*\\|([^\\[\\]\\r\\n]*)\\]");

    private UnifiedMemoryCore() {}

    static String truncate(String s, int maxChars) {
        if (s == null || s.isEmpty() || maxChars <= 0) {
            return "";
        }
        return s.length() <= maxChars ? s : s.substring(0, maxChars);
    }

    static String normalizePersonaID(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        String stripped = trimmed.startsWith("qiban_") ? trimmed.substring(6) : trimmed;
        return truncate(stripped, MAX_PERSONA_CHARS);
    }

    static String normalizeScope(String raw) {
        if (raw == null) {
            return "private";
        }
        String s = raw.trim();
        if ("global".equals(s) || "private".equals(s)) {
            return s;
        }
        if (s.startsWith("group:") && s.length() > 6 && s.length() <= MAX_SCOPE_CHARS) {
            return s;
        }
        if (s.startsWith("rpg:") && s.length() > 4 && s.length() <= MAX_SCOPE_CHARS) {
            return s;
        }
        return "private";
    }

    static boolean isRpgScope(String scope) {
        return scope != null && scope.startsWith("rpg:") && scope.length() > 4 && scope.length() <= MAX_SCOPE_CHARS;
    }

    static boolean isValidDeletableRpgScope(String rawScope) {
        return rawScope != null && isRpgScope(rawScope.trim());
    }

    static long swiftSecondsToUnixSeconds(double swiftSeconds, long fallbackNowSec) {
        if (!Double.isFinite(swiftSeconds)) {
            return fallbackNowSec;
        }
        long unix = Math.round(swiftSeconds + SWIFT_REFERENCE_EPOCH_OFFSET_SEC);
        return unix > 0L ? unix : fallbackNowSec;
    }

    static long millisToUnixSeconds(double millis, long fallbackNowSec) {
        if (!Double.isFinite(millis) || millis <= 0.0) {
            return fallbackNowSec;
        }
        long sec = Math.round(millis / 1000.0);
        return sec > 0L ? sec : fallbackNowSec;
    }

    static PreparedItem prepareItem(
            String id,
            String personaID,
            String scope,
            String source,
            String content,
            double importance,
            long createdAt,
            long fallbackNowSec
    ) {
        String cleanID = truncate(id == null ? "" : id.trim(), MAX_ID_CHARS);
        String cleanContent = truncate(content == null ? "" : content.trim(), MAX_CONTENT_CHARS);
        if (cleanID.isEmpty() || cleanContent.isEmpty()) {
            return null;
        }
        List<String> tokens = UnifiedMemoryTextRanker.tokenize(cleanContent);
        if (tokens.isEmpty()) {
            return null;
        }
        String normScope = normalizeScope(scope);
        boolean rpg = isRpgScope(normScope);
        String finalID = rpg
                ? (cleanID.startsWith(normScope + ":") ? cleanID : truncate(normScope + ":" + cleanID, MAX_ID_CHARS))
                : cleanID;
        String normPersona = rpg ? "" : ("global".equals(normScope) ? "global" : normalizePersonaID(personaID));
        String rawSrc = source == null ? "" : truncate(source.trim(), MAX_SOURCE_CHARS);
        String normSource = rpg ? "rpg" : (rawSrc.isEmpty() ? "memory" : rawSrc);
        double normImp = Double.isFinite(importance) ? Math.max(0.1, Math.min(5.0, importance)) : 1.0;
        long ts = createdAt > 0L ? createdAt : fallbackNowSec;
        return new PreparedItem(
                finalID,
                normPersona,
                normScope,
                normSource,
                cleanContent,
                normImp,
                ts,
                String.join(" ", tokens)
        );
    }

    static ParsedAssistantText extractAssistantTags(String input) {
        if (input == null || input.isEmpty()) {
            return new ParsedAssistantText("", List.of());
        }
        String text = EMO_TAG_PATTERN.matcher(input).replaceAll("");
        List<AssistantAction> actions = new ArrayList<>();
        Matcher m = ACT_TAG_PATTERN.matcher(text);
        while (m.find()) {
            String kind = m.group(1).toLowerCase(Locale.ROOT);
            String[] rawParts = m.group(2).split("\\|", -1);
            String[] parts = new String[rawParts.length];
            for (int i = 0; i < rawParts.length; i++) {
                parts[i] = rawParts[i].trim();
            }
            if ("remind".equals(kind) && parts.length >= 2 && !parts[0].isEmpty() && !parts[1].isEmpty()) {
                actions.add(new AssistantAction("remind", truncate(parts[0], 120), truncate(parts[1], 40), 0));
            } else if ("event".equals(kind) && parts.length >= 2 && !parts[0].isEmpty() && !parts[1].isEmpty()) {
                int mins = 60;
                if (parts.length >= 3) {
                    try {
                        mins = Math.max(5, Math.min(720, Integer.parseInt(parts[2])));
                    } catch (NumberFormatException ignored) {
                    }
                }
                actions.add(new AssistantAction("event", truncate(parts[0], 120), truncate(parts[1], 40), mins));
            } else if ("log".equals(kind) && parts.length >= 2 && !parts[0].isEmpty()) {
                StringBuilder detail = new StringBuilder();
                for (int i = 1; i < parts.length; i++) {
                    if (i > 1) {
                        detail.append('|');
                    }
                    detail.append(parts[i]);
                }
                String cleanDetail = detail.toString().trim();
                if (!cleanDetail.isEmpty()) {
                    actions.add(new AssistantAction("log", truncate(parts[0], 32), truncate(cleanDetail, 240), 0));
                }
            }
        }
        String cleaned = ACT_TAG_PATTERN.matcher(text).replaceAll("").trim();
        return new ParsedAssistantText(cleaned, actions);
    }
}

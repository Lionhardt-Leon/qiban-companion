package com.qiban.companion;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM data models, schedule math, and hook interfaces for Wave 4B Assistant Tasks,
 * Reminders, and Memos (zero {@code android.*} imports).
 */
final class AssistantTaskModels {
    private AssistantTaskModels() {}

    enum TaskKind {
        REMINDER("reminder"), PLAN("plan"), MEMO("memo");
        final String wire;
        TaskKind(String wire) { this.wire = wire; }
        static TaskKind normalize(String raw, boolean hasDueAt) {
            String clean = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
            for (TaskKind value : values()) {
                if (value.wire.equals(clean)) {
                    return value;
                }
            }
            return hasDueAt ? REMINDER : MEMO;
        }
    }

    enum RepeatRule {
        NONE("none"), DAILY("daily"), WEEKLY("weekly"), MONTHLY("monthly");
        final String wire;
        RepeatRule(String wire) { this.wire = wire; }
        static RepeatRule normalize(String raw) {
            String clean = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
            for (RepeatRule value : values()) {
                if (value.wire.equals(clean)) {
                    return value;
                }
            }
            return NONE;
        }
    }

    enum TaskStatus {
        PENDING("pending"), DONE("done");
        final String wire;
        TaskStatus(String wire) { this.wire = wire; }
        static TaskStatus normalize(String raw) {
            String clean = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
            return DONE.wire.equals(clean) ? DONE : PENDING;
        }
    }

    static final class TaskRecord {
        final String id;
        final String title;
        final String notes;
        final TaskKind kind;
        final Long dueAtMs;
        final RepeatRule repeatRule;
        final TaskStatus status;
        final String domain;
        final String characterId;
        final String characterName;
        final String sessionId;
        final String osEventId;
        final boolean calendarSynced;
        final long createdAtMs;
        final long updatedAtMs;

        TaskRecord(
                String id, String title, String notes, TaskKind kind, Long dueAtMs,
                RepeatRule repeatRule, TaskStatus status, String sessionId,
                String osEventId, boolean calendarSynced, long createdAtMs, long updatedAtMs
        ) {
            this(id, title, notes, kind, dueAtMs, repeatRule, status,
                    CompanionReminderSupport.DOMAIN_OFFICE, "", "",
                    sessionId, osEventId, calendarSynced, createdAtMs, updatedAtMs);
        }

        TaskRecord(
                String id, String title, String notes, TaskKind kind, Long dueAtMs,
                RepeatRule repeatRule, TaskStatus status, String domain,
                String characterId, String characterName, String sessionId,
                String osEventId, boolean calendarSynced, long createdAtMs, long updatedAtMs
        ) {
            this.id = id;
            this.title = title;
            this.notes = notes == null ? "" : notes;
            this.kind = kind == null ? TaskKind.normalize(null, dueAtMs != null) : kind;
            this.dueAtMs = (dueAtMs != null && dueAtMs > 0L) ? dueAtMs : null;
            this.repeatRule = repeatRule == null ? RepeatRule.NONE : repeatRule;
            this.status = status == null ? TaskStatus.PENDING : status;
            this.domain = CompanionReminderSupport.normalizeDomain(domain);
            this.characterId = cleanText(characterId, CompanionReminderSupport.MAX_CHARACTER_ID_LEN);
            this.characterName = cleanText(characterName, CompanionReminderSupport.MAX_CHARACTER_NAME_LEN);
            this.sessionId = sessionId == null ? "" : sessionId.trim();
            this.osEventId = osEventId == null ? "" : osEventId.trim();
            this.calendarSynced = calendarSynced;
            this.createdAtMs = createdAtMs;
            this.updatedAtMs = updatedAtMs;
        }

        boolean isOverdue(long nowMs) {
            return status == TaskStatus.PENDING && dueAtMs != null && dueAtMs < nowMs;
        }

        TaskRecord withCalendarSynced(String nextOsEventId, long nextUpdatedAtMs) {
            return new TaskRecord(
                    id, title, notes, kind, dueAtMs, repeatRule, status,
                    domain, characterId, characterName,
                    sessionId, nextOsEventId, true, createdAtMs, nextUpdatedAtMs
            );
        }

        TaskRecord withoutDeviceHandles() {
            return (osEventId.isEmpty() && !calendarSynced)
                    ? this
                    : new TaskRecord(
                            id, title, notes, kind, dueAtMs, repeatRule, status,
                            domain, characterId, characterName,
                            sessionId, "", false, createdAtMs, updatedAtMs
                    );
        }

        TaskRecord applyPatch(JSONObject patch, long nextUpdatedAtMs) {
            boolean has = patch != null;
            String nextTitle = has && patch.has("title") && !patch.isNull("title")
                    ? cleanText(patch.optString("title", ""), 200) : title;
            if (nextTitle.isEmpty()) {
                throw new IllegalArgumentException("任务标题不能为空。");
            }
            boolean clearDue = has
                    && (patch.optBoolean("clearDueAt", false) || (patch.has("dueAtMs") && patch.isNull("dueAtMs")));
            Long nextDue = clearDue ? null
                    : (has && patch.has("dueAtMs") ? extractPositiveLong(patch, "dueAtMs") : dueAtMs);
            return new TaskRecord(
                    id, nextTitle,
                    has && patch.has("notes") && !patch.isNull("notes") ? cleanText(patch.optString("notes", ""), 2000) : notes,
                    has && patch.has("kind") && !patch.isNull("kind") ? TaskKind.normalize(patch.optString("kind", ""), nextDue != null) : kind,
                    nextDue,
                    has && patch.has("repeatRule") && !patch.isNull("repeatRule") ? RepeatRule.normalize(patch.optString("repeatRule", "")) : repeatRule,
                    has && patch.has("status") && !patch.isNull("status") ? TaskStatus.normalize(patch.optString("status", "")) : status,
                    domain, characterId, characterName,
                    sessionId, osEventId, calendarSynced, createdAtMs, nextUpdatedAtMs);
        }

        JSONObject toJson(long nowMs) throws JSONException {
            return new JSONObject()
                    .put("id", id)
                    .put("title", title)
                    .put("notes", notes)
                    .put("kind", kind.wire)
                    .put("dueAtMs", dueAtMs == null ? JSONObject.NULL : dueAtMs)
                    .put("repeatRule", repeatRule.wire)
                    .put("status", status.wire)
                    .put("domain", domain)
                    .put("characterId", characterId)
                    .put("characterName", characterName)
                    .put("sessionId", sessionId)
                    .put("osEventId", osEventId)
                    .put("calendarSynced", calendarSynced)
                    .put("createdAtMs", createdAtMs)
                    .put("updatedAtMs", updatedAtMs)
                    .put("overdue", isOverdue(nowMs));
        }

        static TaskRecord fromJson(JSONObject obj, long fallbackNowMs) {
            if (obj == null) {
                return null;
            }
            String id = obj.optString("id", "").trim();
            String title = obj.optString("title", "").trim();
            if (id.isEmpty() || title.isEmpty()) {
                return null;
            }
            Long dueAtMs = extractPositiveLong(obj, "dueAtMs");
            String osEventId = obj.optString("osEventId", "").trim();
            Long created = extractPositiveLong(obj, "createdAtMs");
            Long updated = extractPositiveLong(obj, "updatedAtMs");
            long createdAt = created != null ? created : fallbackNowMs;
            long updatedAt = updated != null ? updated : createdAt;
            return new TaskRecord(
                    id,
                    title,
                    obj.optString("notes", "").trim(),
                    TaskKind.normalize(obj.optString("kind", ""), dueAtMs != null),
                    dueAtMs,
                    RepeatRule.normalize(obj.optString("repeatRule", "")),
                    TaskStatus.normalize(obj.optString("status", "")),
                    CompanionReminderSupport.normalizeDomain(obj.optString("domain", "")),
                    obj.optString("characterId", "").trim(),
                    obj.optString("characterName", "").trim(),
                    obj.optString("sessionId", "").trim(),
                    osEventId,
                    obj.optBoolean("calendarSynced", !osEventId.isEmpty()),
                    createdAt,
                    updatedAt
            );
        }
    }

    static final class ListResult {
        final List<TaskRecord> tasks;
        final int overdueCount;

        ListResult(List<TaskRecord> tasks, int overdueCount) {
            this.tasks = tasks;
            this.overdueCount = overdueCount;
        }
    }

    static final class ScheduleOutcome {
        final boolean scheduled;
        final String permissionNote;

        ScheduleOutcome(boolean scheduled, String permissionNote) {
            this.scheduled = scheduled;
            this.permissionNote = permissionNote == null ? "" : permissionNote.trim();
        }

        static ScheduleOutcome none() {
            return new ScheduleOutcome(false, "");
        }
    }

    static final class CalendarSyncOutcome {
        final boolean synced;
        final String osEventId;
        final String reason;

        CalendarSyncOutcome(boolean synced, String osEventId, String reason) {
            this.synced = synced;
            this.osEventId = osEventId == null ? "" : osEventId.trim();
            this.reason = reason == null ? "" : reason.trim();
        }
    }

    interface SchedulerHook {
        ScheduleOutcome schedule(TaskRecord task);

        void cancel(String taskId);
    }

    interface CalendarSyncHook {
        CalendarSyncOutcome sync(TaskRecord task, String target, boolean allowPrompt);
    }

    static final class ApiResponse {
        final int status;
        final JSONObject body;

        ApiResponse(int status, JSONObject body) {
            this.status = status;
            this.body = body;
        }

        JSONObject toBridgeJson() throws JSONException {
            return new JSONObject().put("status", status).put("body", body);
        }
    }

    static String cleanText(String raw, int maxLen) {
        String trimmed = raw == null ? "" : raw.trim();
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen);
    }

    static Long extractPositiveLong(JSONObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.isNull(key)) {
            return null;
        }
        Object raw = obj.opt(key);
        if (raw == null || raw == JSONObject.NULL || raw instanceof Boolean) {
            return null;
        }
        if (raw instanceof Number num) {
            long val = num.longValue();
            return val > 0L ? val : null;
        }
        if (raw instanceof String str) {
            try {
                long val = Long.parseLong(str.trim());
                return val > 0L ? val : null;
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    static Long nextFireAtMs(Long dueAtMs, RepeatRule repeatRule, long nowMs) {
        return nextFireAtMs(dueAtMs, repeatRule, nowMs, ZoneId.systemDefault());
    }

    static Long nextFireAtMs(Long dueAtMs, RepeatRule repeatRule, long nowMs, ZoneId zone) {
        if (dueAtMs == null || dueAtMs <= 0L) {
            return null;
        }
        RepeatRule rule = repeatRule == null ? RepeatRule.NONE : repeatRule;
        if (rule == RepeatRule.NONE) {
            return dueAtMs > nowMs ? dueAtMs : null;
        }
        if (dueAtMs > nowMs) {
            return dueAtMs;
        }
        ZoneId resolved = zone == null ? ZoneId.systemDefault() : zone;
        ZonedDateTime base = Instant.ofEpochMilli(dueAtMs).atZone(resolved);
        ZonedDateTime nowZdt = Instant.ofEpochMilli(nowMs).atZone(resolved);
        ChronoUnit unit = switch (rule) {
            case DAILY -> ChronoUnit.DAYS;
            case WEEKLY -> ChronoUnit.WEEKS;
            case MONTHLY -> ChronoUnit.MONTHS;
            case NONE -> null;
        };
        if (unit == null) {
            return null;
        }
        long jump = Math.max(1L, unit.between(base, nowZdt));
        ZonedDateTime candidate = base.plus(jump, unit);
        int guard = 0;
        while (candidate.toInstant().toEpochMilli() <= nowMs && guard++ < 24) {
            candidate = candidate.plus(1L, unit);
        }
        long nextMs = candidate.toInstant().toEpochMilli();
        return nextMs > nowMs ? nextMs : null;
    }

    static List<TaskRecord> sortTasks(List<TaskRecord> records) {
        return CompanionReminderSupport.sortTasks(records);
    }
}

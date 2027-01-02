package com.qiban.companion;

import com.qiban.companion.AssistantTaskModels.ListResult;
import com.qiban.companion.AssistantTaskModels.TaskRecord;
import com.qiban.companion.AssistantTaskModels.TaskStatus;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) domain isolation, companion-tone notification copy,
 * task sorting/filtering, and notification deep-link script builder for Wave 5D-3.
 */
final class CompanionReminderSupport {
    static final String DOMAIN_OFFICE = "office";
    static final String DOMAIN_COMPANION = "companion";
    static final String DOMAIN_ALL = "all";
    static final String CHANNEL_OFFICE_ID = "qiban_assistant_tasks";
    static final String CHANNEL_OFFICE_NAME = "栖伴计划与提醒";
    static final String CHANNEL_COMPANION_ID = "qiban_companion_reminders";
    static final String CHANNEL_COMPANION_NAME = "栖伴伴侣轻提醒";
    static final int MAX_CHARACTER_ID_LEN = 120;
    static final int MAX_CHARACTER_NAME_LEN = 80;

    private static final String[] DIRECT_PREFIXES = {"记得", "别忘了", "该", "快去"};

    record NotificationCopy(
            String title, String body, String bigText, String channelId, String channelName
    ) {}

    record DeepLinkTarget(String domain, String sessionId, String characterId, String taskId) {
        boolean isCompanion() {
            return DOMAIN_COMPANION.equals(domain);
        }

        boolean isValid() {
            return isCompanion() ? (!characterId.isEmpty() || !sessionId.isEmpty()) : !sessionId.isEmpty();
        }
    }

    private CompanionReminderSupport() {}

    static String normalizeDomain(String raw) {
        String clean = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        return DOMAIN_COMPANION.equals(clean) ? DOMAIN_COMPANION : DOMAIN_OFFICE;
    }

    static String normalizeFilterDomain(String raw) {
        String clean = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if (DOMAIN_ALL.equals(clean)) {
            return DOMAIN_ALL;
        }
        return DOMAIN_COMPANION.equals(clean) ? DOMAIN_COMPANION : DOMAIN_OFFICE;
    }

    static String requireDomain(String raw) {
        String clean = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if (clean.isEmpty() || DOMAIN_OFFICE.equals(clean)) {
            return DOMAIN_OFFICE;
        }
        if (DOMAIN_COMPANION.equals(clean)) {
            return DOMAIN_COMPANION;
        }
        throw new IllegalArgumentException("任务域参数无效，仅支持 office 或 companion。");
    }

    static String normalizeExpectedDomain(String raw) {
        return requireDomain(raw);
    }

    static String normalizeRoutePath(String rawPath, String routePrefix) {
        if (rawPath == null || rawPath.isEmpty() || rawPath.contains("..") || rawPath.indexOf('\\') >= 0) {
            return "";
        }
        String trimmed = rawPath.trim();
        if (trimmed.startsWith("/")) {
            trimmed = trimmed.substring(1);
        }
        int idx = trimmed.indexOf(routePrefix);
        return idx >= 0 ? trimmed.substring(idx) : trimmed;
    }

    static List<TaskRecord> sortTasks(List<TaskRecord> records) {
        List<TaskRecord> out = new ArrayList<>(records);
        out.sort(TASK_COMPARATOR);
        return out;
    }

    static ListResult filterAndSort(
            List<TaskRecord> cache, String statusFilter, String kindFilter,
            String sessionIdFilter, String domainFilter, String characterIdFilter, long nowMs
    ) {
        String statusRaw = statusFilter == null ? "all" : statusFilter.trim().toLowerCase(Locale.ROOT);
        String kindRaw = kindFilter == null ? "all" : kindFilter.trim().toLowerCase(Locale.ROOT);
        String sessionRaw = sessionIdFilter == null ? "" : sessionIdFilter.trim();
        String domainRaw = normalizeFilterDomain(domainFilter);
        String charRaw = characterIdFilter == null ? "" : characterIdFilter.trim();
        List<TaskRecord> filtered = new ArrayList<>();
        int overdueCount = 0;
        for (TaskRecord item : cache) {
            if ((!DOMAIN_ALL.equals(domainRaw) && !domainRaw.equals(item.domain))
                    || (!"all".equals(kindRaw) && !kindRaw.isEmpty() && !item.kind.wire.equals(kindRaw))
                    || (!sessionRaw.isEmpty() && !item.sessionId.equals(sessionRaw))
                    || (!charRaw.isEmpty() && !item.characterId.equals(charRaw))) {
                continue;
            }
            if (item.isOverdue(nowMs)) {
                overdueCount++;
            }
            if (("pending".equals(statusRaw) && item.status != TaskStatus.PENDING)
                    || ("done".equals(statusRaw) && item.status != TaskStatus.DONE)) {
                continue;
            }
            filtered.add(item);
        }
        return new ListResult(sortTasks(filtered), overdueCount);
    }

    static String formatCompanionToneBody(String characterName, String title, String notes) {
        String cleanNotes = notes == null ? "" : notes.trim();
        if (!cleanNotes.isEmpty()) {
            return cleanNotes.length() <= 160 ? cleanNotes : cleanNotes.substring(0, 160);
        }
        String cleanTitle = title == null ? "" : title.trim();
        String who = AssistantTaskModels.cleanText(characterName, MAX_CHARACTER_NAME_LEN);
        if (who.isEmpty()) {
            who = "你的伴侣";
        }
        if (cleanTitle.isEmpty()) {
            return who + "轻轻拍了拍你，记得回来看看聊天呀。";
        }
        for (String prefix : DIRECT_PREFIXES) {
            if (cleanTitle.startsWith(prefix)) {
                return who + "来轻轻提醒你：" + cleanTitle + "，忙完记得回来找我聊聊天。";
            }
        }
        return who + "来轻轻提醒你，别忘了「" + cleanTitle + "」呀，我会在这里等你。";
    }

    static NotificationCopy buildNotificationCopy(
            String domainRaw, String kindRaw, String title, String notes, String characterName
    ) {
        String domain = normalizeDomain(domainRaw);
        if (DOMAIN_COMPANION.equals(domain)) {
            String displayTitle = AssistantTaskModels.cleanText(characterName, MAX_CHARACTER_NAME_LEN);
            if (displayTitle.isEmpty()) {
                displayTitle = "你的伴侣";
            }
            String displayBody = formatCompanionToneBody(characterName, title, notes);
            return new NotificationCopy(
                    displayTitle, displayBody, displayBody, CHANNEL_COMPANION_ID, CHANNEL_COMPANION_NAME
            );
        }
        String displayTitle = "plan".equals(kindRaw) ? "栖伴计划" : "栖伴提醒";
        String cleanTitle = title == null ? "" : title.trim();
        String displayBody = cleanTitle.isEmpty() ? "你有一项待办提醒已到期" : cleanTitle;
        String cleanNotes = notes == null ? "" : notes.trim();
        String bigText = cleanNotes.isEmpty() ? displayBody : (displayBody + "\n" + cleanNotes);
        return new NotificationCopy(displayTitle, displayBody, bigText, CHANNEL_OFFICE_ID, CHANNEL_OFFICE_NAME);
    }

    static DeepLinkTarget resolveDeepLink(String domainRaw, String sessionId, String characterId, String taskId) {
        DeepLinkTarget target = new DeepLinkTarget(
                normalizeDomain(domainRaw),
                sessionId == null ? "" : sessionId.trim(),
                characterId == null ? "" : characterId.trim(),
                taskId == null ? "" : taskId.trim()
        );
        return target.isValid() ? target : null;
    }

    static String buildJsNavigationScript(DeepLinkTarget target) {
        if (target == null || !target.isValid()) {
            return "";
        }
        if (target.isCompanion()) {
            try {
                JSONObject payload = new JSONObject()
                        .put("characterId", target.characterId())
                        .put("sessionId", target.sessionId())
                        .put("taskId", target.taskId());
                return "window.QibanNative?.openCompanionChat?.(" + payload + ");";
            } catch (JSONException ignored) {
                return "";
            }
        }
        return "window.QibanNative?.openAssistantSession?.(" + JSONObject.quote(target.sessionId()) + ");";
    }

    private static final Comparator<TaskRecord> TASK_COMPARATOR = (lhs, rhs) -> {
        if (lhs.status != rhs.status) {
            return lhs.status == TaskStatus.PENDING ? -1 : 1;
        }
        if (lhs.status == TaskStatus.PENDING) {
            if (lhs.dueAtMs != null && rhs.dueAtMs != null) {
                int cmp = Long.compare(lhs.dueAtMs, rhs.dueAtMs);
                if (cmp != 0) {
                    return cmp;
                }
            } else if (lhs.dueAtMs != null) {
                return -1;
            } else if (rhs.dueAtMs != null) {
                return 1;
            }
        }
        int updCmp = Long.compare(rhs.updatedAtMs, lhs.updatedAtMs);
        return updCmp != 0 ? updCmp : lhs.id.compareTo(rhs.id);
    };
}

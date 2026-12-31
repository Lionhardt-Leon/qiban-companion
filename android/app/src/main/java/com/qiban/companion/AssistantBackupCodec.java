package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) {@code .qbackup} v2 codec for lightweight assistant data
 * ({@code assistant/bundle.json}). Mirrors iOS {@code AssistantBackupCodec.swift} 1:1 for
 * lossless bidirectional cross-platform export/restore while excluding all 9 Vault keys,
 * {@code KnowledgeFolders/}, {@code kb-index.sqlite3}, and tool media caches.
 */
final class AssistantBackupCodec {
    static final String ENTRY_NAME = "assistant/bundle.json";
    static final int SCHEMA_VERSION = 1;
    static final int MAX_BUNDLE_BYTES = 4 * 1024 * 1024;

    static final Set<String> ALLOWED_ASSISTANT_PARAM_KEYS = Set.of(
            "temperature", "frequencyPenalty", "presencePenalty", "reasoningEffort",
            "maxTokens", "thinkingMaxTokens", "stream", "historyLimit",
            "autoSummaryEnabled", "autoSummaryLazyEnabled", "backgroundLightModelEnabled",
            "backgroundLightModel", "tailSaverEnabled", "softTokenThreshold",
            "hardTokenThreshold", "lazyIdleMinutes", "autoSummaryMsgThreshold",
            "autoSummaryTokenThreshold", "autoSummaryKeepRecent", "skipCompanionTuning"
    );

    private static final Set<String> FORBIDDEN_KEY_NAMES = Set.of(
            "apikey", "api_key", "api-key", "x-api-key", "password", "webdavpassword",
            "authorization", "serperapikey", "serper_api_key", "qweatherapikey",
            "token", "secret", "baseurl", "base_url", "extrakeystext", "extrattsendpointstext",
            "chatproviders", "oseventid", "eventidentifier", "alarmrequestcode", "calendarsynced"
    );

    private static final Pattern SECRET_VALUE_PATTERN = Pattern.compile(
            "(?i)(?:qiban-vault:|Bearer\\s+\\S+|\\bsk-[A-Za-z0-9._-]{6,}\\b|\\brk-[A-Za-z0-9._-]{8,}\\b|\\bAIza[0-9A-Za-z_-]{20,}\\b)"
    );

    record ExportSource(
            AssistantMemoryStore memoryStore,
            AssistantTaskStore taskStore,
            Predicate<String> extraSecretScanner
    ) {}

    record RestoreTarget(
            AssistantMemoryStore memoryStore,
            AssistantTaskStore taskStore,
            Runnable rebuildHistoryIndex
    ) {}

    record OfficePrefs(String assistantSystemPrompt, JSONObject assistantParams, Boolean overseasSearch) {
        boolean isEmpty() {
            return assistantSystemPrompt == null && assistantParams == null && overseasSearch == null;
        }
    }

    record Bundle(
            int schemaVersion,
            String whiteboxMemory,
            List<AssistantMemoryStore.CoreItem> memoryItems,
            List<AssistantTaskModels.TaskRecord> tasks,
            OfficePrefs officePrefs
    ) {
        boolean isEmpty() {
            return whiteboxMemory.isEmpty() && memoryItems.isEmpty() && tasks.isEmpty() && officePrefs.isEmpty();
        }
    }

    private AssistantBackupCodec() {}

    static boolean containsForbiddenSecret(String text) {
        return text != null && !text.isEmpty() && SECRET_VALUE_PATTERN.matcher(text).find();
    }

    static boolean hasForbiddenJsonKey(Object node) {
        if (node instanceof JSONArray arr) {
            for (int i = 0; i < arr.length(); i++) {
                if (hasForbiddenJsonKey(arr.opt(i))) {
                    return true;
                }
            }
            return false;
        }
        if (!(node instanceof JSONObject obj)) {
            return false;
        }
        for (String key : ChatMessageJsonCanonical.objectKeys(obj)) {
            if (FORBIDDEN_KEY_NAMES.contains(key.toLowerCase(Locale.ROOT)) || hasForbiddenJsonKey(obj.opt(key))) {
                return true;
            }
        }
        return false;
    }

    static void writeBundleEntry(
            StreamingZipWriter writer,
            File stateDir,
            Object packsLock,
            ExportSource source,
            Map<String, QibanBackupManifest.EntrySpec> entries
    ) throws Exception {
        List<AssistantMemoryStore.CoreItem> rawMem = (source != null && source.memoryStore() != null)
                ? source.memoryStore().listProfile() : List.of();
        JSONArray memArr = new JSONArray();
        StringBuilder wb = new StringBuilder();
        for (AssistantMemoryStore.CoreItem item : rawMem) {
            if (containsForbiddenSecret(item.content())) {
                continue;
            }
            if (wb.length() > 0) {
                wb.append('\n');
            }
            wb.append("- [").append(item.category()).append("] ").append(item.content());
            memArr.put(item.toJson());
        }

        List<AssistantTaskModels.TaskRecord> rawTasks = (source != null && source.taskStore() != null)
                ? source.taskStore().list("all", "all", "", CompanionReminderSupport.DOMAIN_ALL, "").tasks : List.of();
        JSONArray tasksArr = new JSONArray();
        for (AssistantTaskModels.TaskRecord task : rawTasks) {
            if (containsForbiddenSecret(task.title)
                    || containsForbiddenSecret(task.notes)
                    || containsForbiddenSecret(task.characterName)) {
                continue;
            }
            JSONObject row = new JSONObject()
                    .put("id", task.id)
                    .put("title", task.title)
                    .put("notes", task.notes)
                    .put("kind", task.kind.wire)
                    .put("repeatRule", task.repeatRule.wire)
                    .put("status", task.status.wire)
                    .put("domain", task.domain)
                    .put("sessionId", task.sessionId)
                    .put("createdAtMs", task.createdAtMs)
                    .put("updatedAtMs", task.updatedAtMs);
            if (!task.characterId.isEmpty()) {
                row.put("characterId", task.characterId);
            }
            if (!task.characterName.isEmpty()) {
                row.put("characterName", task.characterName);
            }
            if (task.dueAtMs != null && task.dueAtMs > 0L) {
                row.put("dueAtMs", task.dueAtMs);
            }
            tasksArr.put(row);
        }

        JSONObject prefsObj = AssistantBackupRestoreOps.extractWhitelistedOfficePrefs(stateDir, packsLock);
        if (memArr.length() == 0 && wb.length() == 0 && tasksArr.length() == 0 && prefsObj.length() == 0) {
            return;
        }

        JSONObject root = new JSONObject()
                .put("schemaVersion", SCHEMA_VERSION)
                .put("whiteboxMemory", wb.toString())
                .put("memoryItems", memArr)
                .put("tasks", tasksArr)
                .put("officePrefs", prefsObj);
        String canonical = ChatMessageStoreCodec.encodeCanonicalJson(root);
        byte[] bytes = canonical.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_BUNDLE_BYTES) {
            throw new IOException("助理备份条目超过 4 MiB 安全上限。");
        }
        boolean leaked = containsForbiddenSecret(canonical)
                || hasForbiddenJsonKey(root)
                || (source != null && source.extraSecretScanner() != null && source.extraSecretScanner().test(canonical));
        if (leaked) {
            throw new IOException("助理备份安全终检拦截到敏感凭据，已拒写。");
        }
        StreamingZipModels.WrittenEntry written = writer.writeEntry(
                ENTRY_NAME, StreamingZipModels.CompressionMethod.DEFLATE, bytes
        );
        QibanBackupV2ExportSections.recordEntry(entries, written, null);
    }

    static Bundle decodeAndValidate(byte[] data) throws Exception {
        if (data == null || data.length > MAX_BUNDLE_BYTES) {
            throw new IOException("助理备份条目超过 4 MiB 安全上限。");
        }
        JSONObject root = ChatMessageStoreCodec.decodeJsonObject(new String(data, StandardCharsets.UTF_8));
        if (root == null) {
            throw new IOException("assistant/bundle.json 不是有效的 JSON 对象。");
        }
        Integer ver = ChatMessageStoreCodec.extractInt(root.opt("schemaVersion"));
        if (ver == null || ver != SCHEMA_VERSION) {
            throw new IOException("不支持的 assistant/bundle.json 版本。");
        }
        long now = System.currentTimeMillis();
        String rawWb = root.optString("whiteboxMemory", "").trim();
        String whitebox = containsForbiddenSecret(rawWb) ? "" : rawWb;

        List<AssistantMemoryStore.CoreItem> items = new ArrayList<>();
        JSONArray rawMem = root.optJSONArray("memoryItems");
        for (int i = 0; rawMem != null && i < Math.min(200, rawMem.length()); i++) {
            JSONObject row = rawMem.optJSONObject(i);
            if (row == null) continue;
            String content = row.optString("content", "").trim();
            if (content.isEmpty() || containsForbiddenSecret(content)) continue;
            String idRaw = row.optString("id", "").trim();
            String id = idRaw.isEmpty() ? ("am_imp_" + i) : (idRaw.length() > 80 ? idRaw.substring(0, 80) : idRaw);
            long created = row.optLong("createdAtMs", now);
            long updated = row.optLong("updatedAtMs", created);
            items.add(new AssistantMemoryStore.CoreItem(
                    id, AssistantMemoryStore.normalizeCategory(row.optString("category", "other")),
                    content, created, updated
            ));
        }
        if (items.isEmpty() && !whitebox.isEmpty()) {
            String[] lines = whitebox.split("\r?\n");
            for (int i = 0; i < lines.length; i++) {
                String cleaned = lines[i].trim();
                if (!cleaned.isEmpty() && !containsForbiddenSecret(cleaned)) {
                    items.add(new AssistantMemoryStore.CoreItem("am_wb_" + i, "other", cleaned, now + i, now + i));
                }
            }
        }

        List<AssistantTaskModels.TaskRecord> tasks = new ArrayList<>();
        JSONArray rawTasks = root.optJSONArray("tasks");
        for (int i = 0; rawTasks != null && i < Math.min(500, rawTasks.length()); i++) {
            JSONObject row = rawTasks.optJSONObject(i);
            if (row == null) continue;
            JSONObject clean = FilesSupport.copy(row);
            clean.remove("osEventId");
            clean.remove("calendarSynced");
            clean.remove("eventIdentifier");
            clean.remove("alarmRequestCode");
            AssistantTaskModels.TaskRecord rec = AssistantTaskModels.TaskRecord.fromJson(clean, now);
            if (rec == null
                    || containsForbiddenSecret(rec.title)
                    || containsForbiddenSecret(rec.notes)
                    || containsForbiddenSecret(rec.characterName)) continue;
            tasks.add(rec.withoutDeviceHandles());
        }

        OfficePrefs prefs = decodeWhitelistedOfficePrefs(root.optJSONObject("officePrefs"));
        return new Bundle(SCHEMA_VERSION, whitebox, List.copyOf(items), List.copyOf(tasks), prefs);
    }

    private static OfficePrefs decodeWhitelistedOfficePrefs(JSONObject raw) throws Exception {
        if (raw == null) {
            return new OfficePrefs(null, null, null);
        }
        String prompt = ChatMessageStoreCodec.optStrictString(raw, "assistantSystemPrompt");
        if (prompt != null && containsForbiddenSecret(prompt)) {
            prompt = null;
        }
        JSONObject cleanParams = sanitizeAssistantParams(raw.optJSONObject("assistantParams"));
        if (cleanParams != null && cleanParams.length() == 0) {
            cleanParams = null;
        }
        Boolean overseas = ChatMessageStoreCodec.extractBool(raw.opt("overseasSearch"));
        return new OfficePrefs(prompt, cleanParams, overseas);
    }

    static JSONObject sanitizeAssistantParams(JSONObject raw) throws Exception {
        if (raw == null) {
            return null;
        }
        JSONObject out = new JSONObject();
        for (String key : ChatMessageJsonCanonical.objectKeys(raw)) {
            if (!ALLOWED_ASSISTANT_PARAM_KEYS.contains(key)) {
                continue;
            }
            Object val = raw.opt(key);
            if (val instanceof String s) {
                if (!containsForbiddenSecret(s)) {
                    out.put(key, s.length() > 120 ? s.substring(0, 120) : s);
                }
            } else if (val instanceof Boolean || val instanceof Number) {
                out.put(key, val);
            }
        }
        return out;
    }
}

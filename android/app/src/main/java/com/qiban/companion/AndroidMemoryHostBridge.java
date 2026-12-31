package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Thin Android host bridge connecting {@link MainActivity}, {@link HomeConversation},
 * and {@link FileImportCoordinator} to {@link UnifiedMemoryIndex}.
 */
final class AndroidMemoryHostBridge {
    private AndroidMemoryHostBridge() {}

    static UnifiedMemoryIndex attach(MainActivity app, File privateRoot) {
        File dbFile = new File(new File(privateRoot, "UnifiedMemoryIndex"), "memory.sqlite3");
        return UnifiedMemorySqliteStore.createIndex(dbFile);
    }

    static JSONObject chatBootstrap(MainActivity app, String themeMode) throws Exception {
        long bs0 = System.nanoTime();
        JSONObject prof = app.requireStore().profile()
                .put("storage", app.packs.storage(app::protectChatSetting))
                .put("appearance", ThemeTokens.isLight(themeMode) ? "light" : "dark")
                .put("themeMode", themeMode)
                .put("capabilities", MainActivity.json(
                        "unifiedMemory", true,
                        "localMemoryApi", true,
                        "chatMessageStore", true,
                        "streamingTts", true,
                        "nativeToolProxy", true,
                        "nativeFileExport", true,
                        "assistantTasks", true,
                        "assistantLongTermMemory", true,
                        "assistantFolderKb", true,
                        "lanTransfer", true,
                        "offlinePdf", true,
                        "localOcr", false
                ));
        CoreDiagnostics.recordTiming("chatBootstrapMs", (System.nanoTime() - bs0) / 1_000_000.0);
        return prof;
    }

    static JSONObject restoreNativeArchive(MainActivity app, JSONObject body) throws Exception {
        if (app.conversation.busy()) {
            throw new IOException("请先停止当前回复。");
        }
        ArchiveStore store = app.requireStore();
        JSONObject next = new JSONObject(body.getString("archive"));
        ArchiveStore.prepare(next);
        store.save(next);
        AndroidMainHostBridge.syncAfterStoreWrite(app, store, true);
        enqueueRebuild(app, store);
        return new JSONObject().put("restored", true);
    }

    static JSONObject handleLocalMemoryApi(MainActivity app, JSONObject body) throws Exception {
        UnifiedMemoryIndex idx = app.memoryIndex;
        if (idx == null) {
            return new UnifiedMemoryApiRouter.ApiResponse(
                    503,
                    MainActivity.json("error", "memory index unavailable")
            ).toBridgeJson();
        }
        return idx.handleLocalApi(body.optString("path", ""), body.optString("body", ""));
    }

    static void addDiary(MainActivity app, JSONObject body) throws Exception {
        String text = body.getString("text").trim();
        if (text.isEmpty() || text.length() > 100000) {
            throw new IOException("日记内容为空或过长。");
        }
        ArchiveStore store = app.requireStore();
        String diaryId = ArchiveStore.uuid();
        String personaKey;
        synchronized (store) {
            JSONObject a = store.snapshot();
            personaKey = a.optString("personaSessionKey", "");
            JSONArray next = new JSONArray().put(
                    MainActivity.json("id", diaryId, "text", text, "createdAt", ArchiveStore.now()));
            JSONArray old = a.getJSONArray("diary");
            for (int i = 0; i < old.length(); i++) {
                next.put(old.get(i));
            }
            a.put("diary", next);
            store.save(a);
        }
        onDiaryAdded(app, personaKey, diaryId, text);
    }

    static void saveMemory(MainActivity app, JSONObject body) throws Exception {
        ArchiveStore store = app.requireStore();
        String memText = body.getString("text");
        String personaKey;
        synchronized (store) {
            JSONObject a = store.snapshot();
            personaKey = a.optString("personaSessionKey", "");
            a.put("memories", memText);
            store.save(a);
        }
        onMemoriesSaved(app, personaKey, memText);
    }

    static void onReleaseMemory(MainActivity app) {
        if (app.memoryIndex != null) {
            app.memoryIndex.scheduleTruncateCheckpoint();
        }
        AndroidChatStoreHostBridge.scheduleTruncateCheckpoint(app);
    }

    static void onHostStop(MainActivity app) {
        if (app.archiveCoordinator != null) {
            app.archiveCoordinator.flushAsync();
        }
        if (app.memoryIndex != null) {
            app.memoryIndex.scheduleTruncateCheckpoint();
        }
        AndroidChatStoreHostBridge.scheduleTruncateCheckpoint(app);
    }

    static void enqueueEnsureBuilt(MainActivity app, ArchiveStore store) {
        UnifiedMemoryIndex idx = app.memoryIndex;
        if (idx == null || store == null) {
            return;
        }
        idx.enqueueEnsureBuilt(() -> buildRebuildItems(store, app.packs));
    }

    static void enqueueRebuild(MainActivity app, ArchiveStore store) {
        UnifiedMemoryIndex idx = app.memoryIndex;
        if (idx == null || store == null) {
            return;
        }
        idx.enqueueRebuild(() -> buildRebuildItems(store, app.packs));
    }

    static void onMemoriesSaved(MainActivity app, String personaKey, String text) {
        UnifiedMemoryIndex idx = app.memoryIndex;
        if (idx != null) {
            idx.enqueueUpsertLines(text, personaKey, "private", "memory", 1.2);
        }
    }

    static void onDiaryAdded(MainActivity app, String personaKey, String entryId, String text) {
        UnifiedMemoryIndex idx = app.memoryIndex;
        if (idx != null && entryId != null && !entryId.isEmpty()) {
            idx.enqueueUpsert(
                    "diary:" + entryId,
                    personaKey,
                    "private",
                    "diary",
                    text,
                    1.0,
                    System.currentTimeMillis() / 1000L
            );
        }
    }

    static void onSummaryCommitted(
            MainActivity app,
            String personaKey,
            String memories,
            String diaryId,
            String diaryText
    ) {
        onMemoriesSaved(app, personaKey, memories);
        if (diaryText != null && !diaryText.trim().isEmpty()) {
            onDiaryAdded(app, personaKey, diaryId, diaryText);
        }
    }

    static String buildHomeMemoryTail(MainActivity app, String query, String personaKey) {
        UnifiedMemoryIndex idx = app.memoryIndex;
        if (idx == null || idx.isClosed()) {
            return "";
        }
        long nowSec = System.currentTimeMillis() / 1000L;
        List<UnifiedMemoryCore.MemoryRecord> hits = (query == null || query.trim().isEmpty())
                ? List.of()
                : idx.searchWithTimeout(
                        query,
                        personaKey,
                        "private",
                        5,
                        nowSec,
                        UnifiedMemoryIndex.DEFAULT_HOME_RECALL_TIMEOUT_MS
                );
        List<UnifiedMemoryCore.LifeLogRecord> logs = idx.recentLifeLogsWithTimeout(
                personaKey,
                7,
                3,
                nowSec,
                UnifiedMemoryIndex.DEFAULT_HOME_RECALL_TIMEOUT_MS
        );
        if (hits.isEmpty() && logs.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder("\n\n【本轮动态参考（仅作本轮参考，不改变人设）】");
        if (!hits.isEmpty()) {
            sb.append("\n【本轮检索到的长期记忆（仅作本轮参考，不改变人设）】");
            for (UnifiedMemoryCore.MemoryRecord hit : hits) {
                sb.append("\n- ").append(hit.content());
            }
        }
        if (!logs.isEmpty()) {
            sb.append("\n\n【近期生活打卡（近7天）】");
            for (UnifiedMemoryCore.LifeLogRecord log : logs) {
                sb.append("\n- [").append(log.category()).append("] ").append(log.detail());
            }
        }
        return sb.toString();
    }

    private static List<UnifiedMemoryCore.PreparedItem> buildRebuildItems(ArchiveStore store, PackLibrary packs) {
        try {
            JSONObject snap = store.snapshot();
            String structured = packs != null ? packs.readChatStateValue("fritia_qiban_structured_memory_v1") : null;
            String rpgStore = packs != null ? packs.readChatStateValue("fritia_qiban_rpg_store_v1") : null;
            return UnifiedMemoryRebuildExtractor.extract(snap, structured, rpgStore, System.currentTimeMillis() / 1000L);
        } catch (Exception ignored) {
            return List.of();
        }
    }
}

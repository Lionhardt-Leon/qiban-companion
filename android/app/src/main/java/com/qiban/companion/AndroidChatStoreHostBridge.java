package com.qiban.companion;

import java.io.File;
import org.json.JSONObject;

/**
 * Thin Android host bridge connecting {@link MainActivity}, {@link AndroidMainHostBridge},
 * {@link FileImportCoordinator}, {@link ThermalMemoryGuard}, and {@link CoreDiagnostics}
 * to {@link ChatMessageStore}. Keeps chat-store.sqlite3 strictly aligned with the active
 * storage generation (<activeProfileRoot>/chat-store.sqlite3, sibling to chat-state/).
 */
final class AndroidChatStoreHostBridge {
    private static final Object REBIND_LOCK = new Object();

    private AndroidChatStoreHostBridge() {}

    static File resolveDbFile(PackLibrary packs) {
        File stateDir = packs != null ? packs.stateDir() : null;
        File activeProfileRoot = stateDir != null ? stateDir.getParentFile() : null;
        return activeProfileRoot != null ? new File(activeProfileRoot, ChatMessageSqlSchema.DB_FILENAME) : null;
    }

    static ChatMessageStore createForPacks(PackLibrary packs) {
        File dbFile = resolveDbFile(packs);
        ChatMessageStoreModels.ChatStateSource source = new ChatMessageStoreModels.ChatStateSource() {
            @Override
            public String readValue(String key) {
                return packs != null ? packs.readChatStateValue(key) : null;
            }

            @Override
            public void deleteKey(String key) throws Exception {
                if (packs != null) {
                    packs.persist(key, null);
                }
            }
        };
        return new ChatMessageStore(
                dbFile,
                new ChatMessageSqliteStore(dbFile),
                new UnifiedMemoryWalPolicy(),
                UnifiedMemorySqliteSchema::isAndroidMainThread,
                System::currentTimeMillis,
                source,
                packs != null ? packs::stateDir : null
        );
    }

    static ChatMessageStore attach(MainActivity app, PackLibrary packs) {
        synchronized (REBIND_LOCK) {
            if (app == null || app.isDestroyedState() || packs == null) {
                return null;
            }
            return createForPacks(packs);
        }
    }

    /**
     * Rebinds ChatMessageStore whenever MobileBackup.active / packs.useState switches generations,
     * asynchronously closing the previous generation's SQLite handle so generations never cross-bleed.
     */
    static void rebindIfChanged(MainActivity app) {
        if (app == null || app.packs == null) {
            return;
        }
        ChatMessageStore oldToClose = null;
        synchronized (REBIND_LOCK) {
            if (app.isDestroyedState() || app.packs == null) {
                return;
            }
            File target = resolveDbFile(app.packs);
            ChatMessageStore current = app.chatMessageStore;
            if (target == null) {
                return;
            }
            if (current != null && !current.isClosed() && target.equals(current.databaseFile())) {
                return;
            }
            oldToClose = current;
            app.chatMessageStore = createForPacks(app.packs);
        }
        if (oldToClose != null) {
            oldToClose.closeAsync();
        }
    }

    static JSONObject handleLocalChatStoreApi(MainActivity app, JSONObject body) throws Exception {
        if (app == null || app.isDestroyedState()) {
            return ChatMessageApiRouter.errorResponse(503, "chat message store unavailable").toBridgeJson();
        }
        app.requireStore();
        rebindIfChanged(app);
        ChatMessageStore store = app.chatMessageStore;
        if (store == null || store.isClosed()) {
            return ChatMessageApiRouter.errorResponse(503, "chat message store unavailable").toBridgeJson();
        }
        String path = body != null ? body.optString("path", "") : "";
        String rawBody = body != null ? body.optString("body", "") : "";
        return store.handleLocalApi(path, rawBody);
    }

    static JSONObject snapshotDiagnosticsJson(MainActivity app) {
        ChatMessageStore store = app != null ? app.chatMessageStore : null;
        if (store == null) {
            return ChatMessageStoreModels.StoreMetrics.notExists().toJson(null);
        }
        return store.snapshotDiagnosticsJson();
    }

    static void scheduleTruncateCheckpoint(MainActivity app) {
        ChatMessageStore store = app != null ? app.chatMessageStore : null;
        if (store != null) {
            store.scheduleTruncateCheckpoint();
        }
    }

    static void closeAsync(MainActivity app) {
        ChatMessageStore current;
        synchronized (REBIND_LOCK) {
            current = app != null ? app.chatMessageStore : null;
        }
        if (current != null) {
            current.closeAsync();
        }
    }
}

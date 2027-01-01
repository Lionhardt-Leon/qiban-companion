package com.qiban.companion;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * Pure-JVM (zero android.*) 100% backward-compatible {@code .qbackup} v1 JSON restorer.
 * Handles both Android {@code qiban-mobile-backup/1} full bundles and iOS/Android bare
 * {@code LocalArchive} JSON (including optional UTF-8 BOM). Strips all 9 Vault keys on v1
 * bundle import while preserving {@code fritia_next_chat_store} so post-restore
 * {@link ChatMessageStoreMigrator#migrate} ({@code force = true}) can populate SQLite cleanly.
 */
final class QibanBackupV1Restorer {
    private QibanBackupV1Restorer() {}

    static JSONObject readV1JsonObject(File file) throws IOException {
        if (file == null || !file.isFile()) {
            throw new IOException("备份文件不存在。");
        }
        if (file.length() > FilesSupport.BACKUP_LIMIT) {
            throw new IOException("备份超过读取上限。");
        }
        byte[] raw;
        try (InputStream in = new FileInputStream(file)) {
            raw = FilesSupport.read(in, FilesSupport.BACKUP_LIMIT + 1);
        }
        if (raw.length > FilesSupport.BACKUP_LIMIT) {
            throw new IOException("备份超过读取上限。");
        }
        int offset = 0;
        if (raw.length >= 3
                && (raw[0] & 0xFF) == 0xEF
                && (raw[1] & 0xFF) == 0xBB
                && (raw[2] & 0xFF) == 0xBF) {
            offset = 3;
        }
        String text = new String(raw, offset, raw.length - offset, StandardCharsets.UTF_8).trim();
        if (text.isEmpty() || !text.startsWith("{")) {
            throw new IOException("旧版 JSON 备份格式无效。");
        }
        try {
            JSONTokener tok = new JSONTokener(text);
            Object val = tok.nextValue();
            if (!(val instanceof JSONObject obj) || tok.nextClean() != 0) {
                throw new IOException("旧版 JSON 备份格式无效。");
            }
            return obj;
        } catch (IOException e) {
            throw e;
        } catch (Exception e) {
            throw new IOException("旧版 JSON 备份解析失败：" + e.getMessage(), e);
        }
    }

    static QibanBackupV2Restorer.RestoreResult restoreV1JsonFile(
            File backupFile,
            QibanBackupV2Restorer.RestoreEnvironment env
    ) throws Exception {
        JSONObject data = readV1JsonObject(backupFile);
        return restoreV1JsonObject(data, env);
    }

    static QibanBackupV2Restorer.RestoreResult restoreV1JsonObject(
            JSONObject data,
            QibanBackupV2Restorer.RestoreEnvironment env
    ) throws Exception {
        if (data == null || env == null || env.archiveStore() == null) {
            throw new IOException("恢复环境未就绪。");
        }
        boolean full = data.has("schema");
        if (full && !QibanBackupPolicy.ANDROID_V1_SCHEMA.equals(data.optString("schema", ""))) {
            throw new IOException("不支持的备份版本。");
        }
        JSONObject archive = full ? data.optJSONObject("nativeArchive") : data;
        if (archive == null) {
            throw new IOException("完整备份缺少本体记录。");
        }
        JSONObject chatStorage = null;
        if (full) {
            chatStorage = data.optJSONObject("chatStorage");
            if (chatStorage == null) {
                throw new IOException("完整备份缺少通讯资料。");
            }
        }
        ArchiveStore.prepare(archive);
        ArchiveStore.validate(archive);

        File root = env.archiveStore().directory;
        File next = new File(root, "storage-" + UUID.randomUUID());
        File chatDir = new File(next, "chat-state");
        if (!chatDir.mkdirs()) {
            throw new IOException("无法建立恢复暂存目录。");
        }

        boolean active = false;
        try {
            ArchiveStore stagedStore = new ArchiveStore(next);
            stagedStore.save(archive);

            int restoredKeys;
            boolean hasLegacyChatStore;
            String gameState;

            if (full) {
                V1ChatWriteResult chatRes = writeV1ChatStorage(chatStorage, chatDir);
                restoredKeys = chatRes.restoredKeys();
                hasLegacyChatStore = chatRes.hasLegacyChatStore();
                File prevStateDir = env.callbacks() != null ? env.callbacks().currentStateDir() : null;
                AssistantBackupRestoreOps.preserveTargetVaultAndMergeOfficePrefs(
                        prevStateDir, env.packsLock(), chatDir, null
                );
                gameState = (data.has("gameState") && !data.isNull("gameState"))
                        ? data.getString("gameState")
                        : null;
            } else {
                File prevStateDir = env.callbacks() != null ? env.callbacks().currentStateDir() : null;
                V1ChatWriteResult copied = copyExistingStateDir(prevStateDir, env.packsLock(), chatDir);
                restoredKeys = copied.restoredKeys();
                hasLegacyChatStore = copied.hasLegacyChatStore();
                gameState = env.callbacks() != null ? env.callbacks().currentGameState() : null;
            }

            if (gameState != null) {
                FilesSupport.requireBytes(gameState, FilesSupport.GAME_LIMIT);
                JSONObject parsedGame = new JSONObject(gameState);
                if (!parsedGame.has("preferences")) {
                    throw new IOException("牌桌存档无效。");
                }
                FilesSupport.atomic(new File(next, "game-state.json"), gameState);
            }

            JSONObject detached = stagedStore.snapshot();
            Object packsLock = env.packsLock() != null ? env.packsLock() : new Object();
            synchronized (env.archiveStore()) {
                synchronized (packsLock) {
                    FilesSupport.atomic(new File(root, QibanBackupPolicy.ACTIVE_STORAGE_POINTER), next.getName());
                    active = true;
                    env.archiveStore().activate(new File(next, "archive.json"), detached);
                    if (env.callbacks() != null) {
                        env.callbacks().activateGeneration(next);
                    }
                }
            }

            return new QibanBackupV2Restorer.RestoreResult(
                    QibanBackupPolicy.DetectedFormat.V1_JSON,
                    1,
                    next,
                    false,
                    hasLegacyChatStore,
                    0,
                    0,
                    restoredKeys,
                    0
            );
        } finally {
            if (!active && next.exists()) {
                try {
                    FilesSupport.deleteTree(next, root);
                } catch (Exception ignored) {
                }
            }
        }
    }

    /**
     * Post-rebind coordination for v1 JSON restore: if the newly activated generation's
     * {@code chat-state/} contains {@code fritia_next_chat_store}, forces migration
     * ({@code force = true}) into the new generation's {@code chat-store.sqlite3}.
     * When absent, the fresh generation naturally stays a clean empty SQLite store.
     */
    static ChatMessageStoreModels.MigrationResult runPostRestoreMigrationIfNeeded(
            ChatMessageStore reboundStore,
            File nextChatStateDir,
            ChatMessageStoreModels.ChatStateSource stateSource
    ) throws ChatMessageStoreException {
        if (reboundStore == null || reboundStore.isClosed()) {
            return new ChatMessageStoreModels.MigrationResult(
                    ChatMessageStoreModels.MigrationStatus.NO_SOURCE, false, 0, "", 0, 0, 0, false
            );
        }
        ChatMessageStoreModels.ChatStateSource effectiveSource = stateSource != null
                ? stateSource
                : new DirBackedChatStateSource(nextChatStateDir);
        String legacy = effectiveSource.readValue(ChatMessageStoreMigrator.CHAT_STORE_KEY);
        if (legacy == null || legacy.isEmpty()) {
            return new ChatMessageStoreModels.MigrationResult(
                    ChatMessageStoreModels.MigrationStatus.NO_SOURCE, false, 0, "", 0, 0, 0, false
            );
        }
        return ChatMessageStoreMigrator.migrate(
                reboundStore,
                effectiveSource,
                nextChatStateDir,
                null,
                true,
                false
        );
    }

    private record V1ChatWriteResult(int restoredKeys, boolean hasLegacyChatStore) {}

    private static V1ChatWriteResult writeV1ChatStorage(JSONObject chatStorage, File chatDir)
            throws Exception {
        long total = 0L;
        int restoredKeys = 0;
        boolean hasLegacyChatStore = false;
        Set<String> seen = new HashSet<>();

        for (String key : ChatMessageJsonCanonical.objectKeys(chatStorage)) {
            Object rawVal = chatStorage.get(key);
            if (!(rawVal instanceof String strVal)) {
                throw new IOException("通讯记录值格式无效。");
            }
            if (!QibanBackupPolicy.isValidChatStateKey(key)) {
                throw new IOException("通讯存储键无效。");
            }
            if (QibanBackupPolicy.isExcludedFromV1ChatStorage(key) || !seen.add(key)) {
                continue;
            }
            String row = new JSONObject().put("key", key).put("value", strVal).toString();
            FilesSupport.requireBytes(row, FilesSupport.CHAT_RECORD_LIMIT);
            total += FilesSupport.utf8Length(row);
            if (total > FilesSupport.CHAT_TOTAL_LIMIT) {
                throw new IOException("通讯资料总量超过上限。");
            }
            FilesSupport.atomic(new File(chatDir, QibanBackupPolicy.stateRecordFilename(key)), row);
            restoredKeys++;
            if (ChatMessageStoreMigrator.CHAT_STORE_KEY.equals(key)) {
                hasLegacyChatStore = true;
            }
        }
        return new V1ChatWriteResult(restoredKeys, hasLegacyChatStore);
    }

    private static V1ChatWriteResult copyExistingStateDir(File prevStateDir, Object lock, File targetDir)
            throws IOException {
        if (prevStateDir == null || !prevStateDir.isDirectory()) {
            return new V1ChatWriteResult(0, false);
        }
        Object monitor = lock != null ? lock : prevStateDir;
        String chatStoreFilename = QibanBackupPolicy.stateRecordFilename(ChatMessageStoreMigrator.CHAT_STORE_KEY);
        String nativeDupFilename = QibanBackupPolicy.stateRecordFilename(QibanBackupPolicy.NATIVE_ARCHIVE_AUX_KEY);
        int copied = 0;
        boolean hasLegacy = false;
        synchronized (monitor) {
            File[] files = prevStateDir.listFiles(f -> f.isFile() && f.getName().matches("[a-f0-9]{64}\\.json"));
            if (files == null) {
                return new V1ChatWriteResult(0, false);
            }
            Arrays.sort(files, Comparator.comparing(File::getName));
            for (File f : files) {
                if (nativeDupFilename.equals(f.getName())) {
                    continue;
                }
                Files.copy(f.toPath(), new File(targetDir, f.getName()).toPath(), StandardCopyOption.REPLACE_EXISTING);
                copied++;
                if (chatStoreFilename.equals(f.getName())) {
                    hasLegacy = true;
                }
            }
        }
        return new V1ChatWriteResult(copied, hasLegacy);
    }

    static final class DirBackedChatStateSource implements ChatMessageStoreModels.ChatStateSource {
        private final File stateDir;

        DirBackedChatStateSource(File stateDir) {
            this.stateDir = stateDir;
        }

        @Override
        public String readValue(String key) {
            if (stateDir == null || !stateDir.isDirectory() || key == null) {
                return null;
            }
            File file = new File(stateDir, QibanBackupPolicy.stateRecordFilename(key));
            long maxBytes = 2L * FilesSupport.CHAT_RECORD_LIMIT + 2048L;
            if (!file.isFile() || file.length() > maxBytes) {
                return null;
            }
            try {
                JSONObject row = FilesSupport.json(file, (int) Math.min(Integer.MAX_VALUE, maxBytes));
                if (!key.equals(ChatMessageStoreCodec.optStrictString(row, "key"))) {
                    return null;
                }
                return ChatMessageStoreCodec.optStrictString(row, "value");
            } catch (Exception ignored) {
                return null;
            }
        }

        @Override
        public void deleteKey(String key) throws Exception {
            if (stateDir != null && key != null) {
                Files.deleteIfExists(new File(stateDir, QibanBackupPolicy.stateRecordFilename(key)).toPath());
            }
        }
    }
}

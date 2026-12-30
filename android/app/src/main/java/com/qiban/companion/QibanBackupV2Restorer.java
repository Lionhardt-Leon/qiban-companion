package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) auto-sniffing {@code .qbackup} v2 ZIP & v1 JSON atomic restorer.
 * Stages full extraction, SHA-256 verification, 9-key Vault re-filtering, and SQLite build inside
 * an isolated {@code storage-<uuid>/} generation directory before flipping {@code active-storage}.
 * Any failure deletes the incomplete generation tree with zero impact on the live sandbox.
 */
final class QibanBackupV2Restorer {
    interface GenerationCallbacks {
        void activateGeneration(File generationDir);

        File currentStateDir();

        String currentGameState() throws Exception;
    }

    record RestoreEnvironment(
            ArchiveStore archiveStore,
            Object packsLock,
            GenerationCallbacks callbacks,
            ChatMessageStoreBackupModels.StagedDbBuilder stagedDbBuilder,
            StreamingZipModels.Limits zipLimits,
            AssistantBackupCodec.RestoreTarget assistantTarget
    ) {
        RestoreEnvironment {
            zipLimits = zipLimits == null ? StreamingZipModels.Limits.DEFAULT : zipLimits;
        }

        RestoreEnvironment(
                ArchiveStore archiveStore,
                Object packsLock,
                GenerationCallbacks callbacks,
                ChatMessageStoreBackupModels.StagedDbBuilder stagedDbBuilder,
                StreamingZipModels.Limits zipLimits
        ) {
            this(archiveStore, packsLock, callbacks, stagedDbBuilder, zipLimits, null);
        }
    }

    record RestoreResult(
            QibanBackupPolicy.DetectedFormat detectedFormat,
            int backupVersion,
            File activatedGenerationDir,
            boolean chatStoreRestored,
            boolean needsForceMigrate,
            int restoredConversations,
            int restoredMessages,
            int restoredChatStateKeys,
            int restoredMediaFiles
    ) {}

    private QibanBackupV2Restorer() {}

    static RestoreResult restoreAuto(File backupFile, RestoreEnvironment env) throws Exception {
        QibanBackupPolicy.DetectedFormat format = QibanBackupPolicy.detectFormat(backupFile);
        if (format == QibanBackupPolicy.DetectedFormat.V2_ZIP) {
            return restoreV2Zip(backupFile, env);
        }
        return QibanBackupV1Restorer.restoreV1JsonFile(backupFile, env);
    }

    static RestoreResult restoreV2Zip(File backupFile, RestoreEnvironment env) throws Exception {
        if (env == null || env.archiveStore() == null || env.stagedDbBuilder() == null) {
            throw new IOException("恢复环境未就绪。");
        }
        File root = env.archiveStore().directory;
        File next = new File(root, "storage-" + UUID.randomUUID());
        File chatDir = new File(next, "chat-state");
        File staging = new File(next, ".staging");
        if (!chatDir.mkdirs() || !staging.mkdirs()) {
            throw new IOException("无法建立恢复暂存目录。");
        }

        boolean active = false;
        try {
            QibanBackupManifest manifest;
            ArchiveStore stagedArchiveStore;
            ChatMessageStoreBackupModels.BackupImportCounts dbCounts;
            int restoredStateKeys;
            int restoredMediaFiles;
            AssistantBackupCodec.Bundle assistantBundle;

            try (StreamingZipReader reader = new StreamingZipReader(backupFile, env.zipLimits())) {
                manifest = QibanBackupManifest.Verifier.decodeAndValidate(reader);

                // 1. Extract & validate archive-v1.json -> next/archive.json.
                File archiveTmp = new File(staging, "archive-v1.json");
                QibanBackupManifest.Verifier.extractVerified("archive-v1.json", reader, manifest, archiveTmp);
                if (archiveTmp.length() > FilesSupport.ARCHIVE_LIMIT) {
                    throw new IOException("存档超过 UTF-8 字节上限。");
                }
                JSONObject archive = FilesSupport.json(archiveTmp, FilesSupport.ARCHIVE_LIMIT);
                ArchiveStore.prepare(archive);
                ArchiveStore.validate(archive);
                stagedArchiveStore = new ArchiveStore(next);
                stagedArchiveStore.save(archive);

                // 2. Extract & verify chat-store/* -> build clean compacted next/chat-store.sqlite3.
                File chatStoreStage = new File(staging, "chat-store");
                File metaFile = new File(chatStoreStage, "meta.json");
                File charsFile = new File(chatStoreStage, "characters.jsonl");
                File convsFile = new File(chatStoreStage, "conversations.jsonl");
                File msgsFile = new File(chatStoreStage, "messages.jsonl");
                QibanBackupManifest.Verifier.extractVerified("chat-store/meta.json", reader, manifest, metaFile);
                QibanBackupManifest.Verifier.extractVerified("chat-store/characters.jsonl", reader, manifest, charsFile);
                QibanBackupManifest.Verifier.extractVerified("chat-store/conversations.jsonl", reader, manifest, convsFile);
                QibanBackupManifest.Verifier.extractVerified("chat-store/messages.jsonl", reader, manifest, msgsFile);

                byte[] metaBytes = Files.readAllBytes(metaFile.toPath());
                File stagedDbFile = new File(next, ChatMessageSqlSchema.DB_FILENAME);
                dbCounts = env.stagedDbBuilder().buildStagedDatabase(
                        stagedDbFile, metaBytes, charsFile, convsFile, msgsFile
                );
                if (dbCounts.messages() != manifest.counts.messages()
                        || dbCounts.conversations() != manifest.counts.conversations()) {
                    throw new IOException("备份完整性校验失败（chat-store/）：会话或消息计数与 manifest 不一致");
                }

                // 3. Extract & verify chat-state/* with mandatory 9-key Vault & auxiliary re-filter.
                restoredStateKeys = extractAndFilterChatState(reader, manifest, staging, chatDir);

                // 4. Extract & verify optional game-state.json.
                extractOptionalGameState(reader, manifest, staging, next);

                // 5. Extract & verify media/stickers/* (safe retention) & any other allowed media/*.
                restoredMediaFiles = extractAndVerifyMedia(reader, manifest, staging, next);

                // 6. Extract & verify optional assistant/bundle.json (backward compatible when absent).
                assistantBundle = AssistantBackupRestoreOps.stageAndVerifyBundle(reader, manifest, staging);
            }

            // Preserve existing target-device Vault keys and non-destructively merge whitelisted officePrefs.
            File prevStateDir = env.callbacks() != null ? env.callbacks().currentStateDir() : null;
            AssistantBackupRestoreOps.preserveTargetVaultAndMergeOfficePrefs(
                    prevStateDir,
                    env.packsLock(),
                    chatDir,
                    assistantBundle != null ? assistantBundle.officePrefs() : null
            );

            // Clean staging subfolder inside next before publishing the generation.
            if (staging.exists()) {
                FilesSupport.deleteTree(staging, next);
            }

            // Single atomic publication point under ArchiveStore + PackLibrary monitors.
            JSONObject detached = stagedArchiveStore.snapshot();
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

            AssistantBackupRestoreOps.commitRestoredBundle(assistantBundle, env.assistantTarget());

            return new RestoreResult(
                    QibanBackupPolicy.DetectedFormat.V2_ZIP,
                    manifest.backupVersion,
                    next,
                    true,
                    false,
                    dbCounts.conversations(),
                    dbCounts.messages(),
                    restoredStateKeys,
                    restoredMediaFiles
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

    private static int extractAndFilterChatState(
            StreamingZipReader reader,
            QibanBackupManifest manifest,
            File staging,
            File chatDir
    ) throws Exception {
        int restoredKeys = 0;
        long totalBytes = 0L;
        Set<String> seenKeys = new HashSet<>();
        File stateTmpDir = new File(staging, "chat-state-tmp");
        long maxFileBytes = 2L * FilesSupport.CHAT_RECORD_LIMIT + 4096L;

        for (StreamingZipModels.ScannedEntry entry : reader.entries()) {
            String name = entry.name();
            if (!name.startsWith("chat-state/")) {
                continue;
            }
            String[] parts = name.split("/", -1);
            if (parts.length != 2 || !parts[1].endsWith(".json")) {
                throw new IOException("非法的状态条目路径：" + name);
            }
            File rawTarget = StreamingZipModels.ZipPathValidator.safeDestination(stateTmpDir, parts[1]);
            QibanBackupManifest.Verifier.extractVerified(name, reader, manifest, rawTarget);
            if (rawTarget.length() > maxFileBytes) {
                throw new IOException("单条通讯记录超过读取上限：" + name);
            }
            JSONObject row = ChatMessageStoreCodec.decodeJsonObject(
                    new String(Files.readAllBytes(rawTarget.toPath()), StandardCharsets.UTF_8)
            );
            rawTarget.delete();
            if (row == null) {
                continue;
            }
            String key = ChatMessageStoreCodec.optStrictString(row, "key");
            String value = ChatMessageStoreCodec.optStrictString(row, "value");
            if (key == null || value == null
                    || !QibanBackupPolicy.isValidChatStateKey(key)
                    || QibanBackupPolicy.isExcludedFromV2ChatState(key)
                    || !seenKeys.add(key)) {
                // Hard-drop forged 9-key Vault records or redundant auxiliary keys.
                continue;
            }
            String encoded = new JSONObject().put("key", key).put("value", value).toString();
            FilesSupport.requireBytes(encoded, FilesSupport.CHAT_RECORD_LIMIT);
            totalBytes += FilesSupport.utf8Length(encoded);
            if (totalBytes > FilesSupport.CHAT_TOTAL_LIMIT) {
                throw new IOException("通讯资料总量超过上限。");
            }
            File canonicalTarget = new File(chatDir, QibanBackupPolicy.stateRecordFilename(key));
            FilesSupport.atomic(canonicalTarget, encoded);
            restoredKeys++;
        }
        return restoredKeys;
    }

    private static void extractOptionalGameState(
            StreamingZipReader reader,
            QibanBackupManifest manifest,
            File staging,
            File next
    ) throws Exception {
        if (reader.entry("game-state.json") == null) {
            return;
        }
        File tmp = new File(staging, "game-state.json");
        QibanBackupManifest.Verifier.extractVerified("game-state.json", reader, manifest, tmp);
        if (tmp.length() > FilesSupport.GAME_LIMIT) {
            throw new IOException("牌桌存档超过大小上限。");
        }
        String text = FilesSupport.text(tmp, FilesSupport.GAME_LIMIT);
        JSONObject parsed = new JSONObject(text);
        if (!parsed.has("preferences")) {
            throw new IOException("牌桌存档无效。");
        }
        FilesSupport.atomic(new File(next, "game-state.json"), text);
    }

    private static int extractAndVerifyMedia(
            StreamingZipReader reader,
            QibanBackupManifest manifest,
            File staging,
            File next
    ) throws Exception {
        File stickersRoot = new File(new File(next, "media"), "stickers");
        File otherMediaVerifyRoot = new File(staging, "media-verify");
        int mediaFiles = 0;

        for (StreamingZipModels.ScannedEntry entry : reader.entries()) {
            String name = entry.name();
            if (!name.startsWith("media/")) {
                continue;
            }
            if (name.startsWith("media/stickers/")) {
                String[] parts = name.split("/", -1);
                if (parts.length != 4) {
                    throw new IOException("非法的表情资源路径：" + name);
                }
                String cardDir = parts[2];
                String fileName = parts[3];
                if (!QibanBackupPolicy.isAllowedStickerFilename(fileName)
                        || entry.uncompressedSize() > QibanBackupPolicy.MAX_STICKER_IMAGE_BYTES) {
                    throw new IOException("表情资源类型或大小超限：" + name);
                }
                File dest = StreamingZipModels.ZipPathValidator.safeDestination(
                        stickersRoot, cardDir + "/" + fileName
                );
                QibanBackupManifest.Verifier.extractVerified(name, reader, manifest, dest);
                mediaFiles++;
            } else {
                String rel = name.substring("media/".length());
                File dest = StreamingZipModels.ZipPathValidator.safeDestination(otherMediaVerifyRoot, rel);
                QibanBackupManifest.Verifier.extractVerified(name, reader, manifest, dest);
                dest.delete();
                mediaFiles++;
            }
        }
        return mediaFiles;
    }
}

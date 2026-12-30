package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) O(1) 64 KiB streaming {@code .qbackup} v2 exporter.
 * 100% aligned with the frozen 2-4A §2.2 contract:
 * {@code archive-v1.json}, 200-row cursor-paginated {@code chat-store/*.jsonl} (with automatic
 * {@code fritia_next_chat_store} fallback), 9-key Vault-filtered {@code chat-state/*.json},
 * optional {@code game-state.json}, optional two-pass {@code STORED} {@code media/stickers/*},
 * and final {@code manifest.json}. Never packages {@code UnifiedMemoryIndex/memory.sqlite3}.
 */
final class QibanBackupV2Exporter {
    record ExportSources(
            ArchiveStore archiveStore,
            Object packsLock,
            ChatMessageStore chatMessageStore,
            File chatStateDir,
            File gameStateFile,
            File stickersDir,
            String appVersion,
            AssistantBackupCodec.ExportSource assistantSource
    ) {
        ExportSources(
                ArchiveStore archiveStore,
                Object packsLock,
                ChatMessageStore chatMessageStore,
                File chatStateDir,
                File gameStateFile,
                File stickersDir,
                String appVersion
        ) {
            this(archiveStore, packsLock, chatMessageStore, chatStateDir, gameStateFile, stickersDir, appVersion, null);
        }
    }

    record ExportResult(
            File file,
            long fileBytes,
            QibanBackupManifest manifest
    ) {}

    private QibanBackupV2Exporter() {}

    static ExportResult exportTo(File destination, ExportSources sources) throws Exception {
        if (destination == null || sources == null || sources.archiveStore() == null) {
            throw new IOException("备份参数无效，原资料未改变。");
        }
        File parent = destination.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new IOException("无法创建导出目录。");
        }
        File tempFile = new File(parent, ".qbackup-export-" + UUID.randomUUID() + ".tmp");
        boolean committed = false;

        try {
            Map<String, QibanBackupManifest.EntrySpec> entries = new LinkedHashMap<>();
            QibanBackupManifest manifest;

            try (StreamingZipWriter writer = new StreamingZipWriter(tempFile)) {
                writeValidatedArchive(writer, sources.archiveStore(), entries);

                ChatMessageStoreBackupModels.ChatStoreExportCounts chatCounts =
                        writeChatStoreEntries(writer, sources, entries);

                int chatStateCount = QibanBackupV2ExportSections.writeChatStateEntries(
                        writer, sources.chatStateDir(), sources.packsLock(), entries
                );

                QibanBackupV2ExportSections.writeOptionalGameState(
                        writer, sources.gameStateFile(), sources.packsLock(), entries
                );

                boolean hasNativeStickers = sources.stickersDir() != null && sources.stickersDir().isDirectory();
                int mediaCount = hasNativeStickers
                        ? QibanBackupV2ExportSections.writeStickerEntries(writer, sources.stickersDir(), entries)
                        : 0;

                AssistantBackupCodec.writeBundleEntry(
                        writer, sources.chatStateDir(), sources.packsLock(), sources.assistantSource(), entries
                );

                String cleanVersion = (sources.appVersion() == null || sources.appVersion().isEmpty())
                        ? "0.49.0"
                        : sources.appVersion();
                manifest = new QibanBackupManifest(
                        QibanBackupPolicy.ZIP_FORMAT_ID,
                        QibanBackupPolicy.BACKUP_VERSION,
                        QibanBackupPolicy.SCHEMA_VERSION,
                        UnifiedMemoryWalPolicy.isoNow(),
                        QibanBackupPolicy.PLATFORM,
                        cleanVersion,
                        chatCounts.source(),
                        QibanBackupPolicy.excludedVaultKeysSorted(),
                        QibanBackupPolicy.excludedAuxiliaryKeysSorted(),
                        new QibanBackupManifest.Counts(
                                chatCounts.characters(),
                                chatCounts.conversations(),
                                chatCounts.conversationBuckets(),
                                chatCounts.messages(),
                                chatStateCount,
                                mediaCount
                        ),
                        new QibanBackupManifest.MediaCoverage(
                                hasNativeStickers,
                                QibanBackupPolicy.MEDIA_INDEXEDDB_STATUS,
                                QibanBackupPolicy.MEDIA_RESERVED_PREFIX
                        ),
                        entries
                );
                writer.writeEntry(
                        "manifest.json",
                        StreamingZipModels.CompressionMethod.DEFLATE,
                        manifest.toCanonicalUtf8Bytes()
                );
                writer.finish();
            }

            Files.move(tempFile.toPath(), destination.toPath(), StandardCopyOption.REPLACE_EXISTING);
            committed = true;
            return new ExportResult(destination, destination.length(), manifest);
        } finally {
            if (!committed && tempFile.exists()) {
                tempFile.delete();
            }
        }
    }

    private static void writeValidatedArchive(
            StreamingZipWriter writer,
            ArchiveStore archiveStore,
            Map<String, QibanBackupManifest.EntrySpec> entries
    ) throws Exception {
        JSONObject snapshot;
        synchronized (archiveStore) {
            snapshot = archiveStore.snapshot();
            ArchiveStore.prepare(snapshot);
            ArchiveStore.validate(snapshot);
            boolean stripped = QibanBackupV2ExportSections.stripSensitiveArchiveFields(
                    snapshot.optJSONObject("settings")
            );
            File activeFile = archiveStore.activeFile();
            if (!stripped && activeFile != null && activeFile.isFile()
                    && activeFile.length() <= FilesSupport.ARCHIVE_LIMIT) {
                StreamingZipModels.WrittenEntry written = writer.writeEntryFromFile(
                        "archive-v1.json",
                        StreamingZipModels.CompressionMethod.DEFLATE,
                        activeFile
                );
                QibanBackupV2ExportSections.recordEntry(entries, written, null);
                return;
            }
        }
        byte[] bytes = snapshot.toString().getBytes(StandardCharsets.UTF_8);
        if (bytes.length > FilesSupport.ARCHIVE_LIMIT) {
            throw new IOException("存档超过 UTF-8 字节上限。");
        }
        StreamingZipModels.WrittenEntry written = writer.writeEntry(
                "archive-v1.json",
                StreamingZipModels.CompressionMethod.DEFLATE,
                bytes
        );
        QibanBackupV2ExportSections.recordEntry(entries, written, null);
    }

    private static ChatMessageStoreBackupModels.ChatStoreExportCounts writeChatStoreEntries(
            StreamingZipWriter writer,
            ExportSources sources,
            Map<String, QibanBackupManifest.EntrySpec> entries
    ) throws Exception {
        ChatMessageStore chatStore = sources.chatMessageStore();
        if (chatStore != null && !chatStore.isClosed()) {
            ChatMessageStoreBackupModels.BackupMetaAndCharacters metaAndChars =
                    chatStore.readBackupMetaAndCharacters();
            if (metaAndChars.meta().hasAuthoritativeOrPopulatedData()) {
                return streamAuthoritativeChatStore(writer, chatStore, metaAndChars, entries);
            }
        }

        String legacyRaw = QibanBackupV2ExportSections.readChatStateValue(
                sources.chatStateDir(), sources.packsLock(), ChatMessageStoreMigrator.CHAT_STORE_KEY
        );
        if (legacyRaw != null && !legacyRaw.isEmpty()) {
            List<StreamingZipModels.WrittenEntry> written = new ArrayList<>(4);
            ChatMessageStoreBackupModels.ChatStoreExportCounts counts =
                    ChatMessageBackupJsonlCodec.writeLegacyFallbackChatStore(legacyRaw, writer, written);
            for (StreamingZipModels.WrittenEntry item : written) {
                QibanBackupV2ExportSections.recordEntry(entries, item, null);
            }
            return counts;
        }

        ChatMessageStoreBackupModels.BackupMeta emptyMeta = ChatMessageStoreBackupModels.BackupMeta.empty();
        QibanBackupV2ExportSections.recordEntry(entries, writer.writeEntry(
                "chat-store/meta.json",
                StreamingZipModels.CompressionMethod.DEFLATE,
                emptyMeta.toMetaJsonBytes()
        ), null);
        QibanBackupV2ExportSections.recordEntry(entries, writer.writeEntry(
                "chat-store/characters.jsonl", StreamingZipModels.CompressionMethod.DEFLATE, new byte[0]
        ), null);
        QibanBackupV2ExportSections.recordEntry(entries, writer.writeEntry(
                "chat-store/conversations.jsonl", StreamingZipModels.CompressionMethod.DEFLATE, new byte[0]
        ), null);
        QibanBackupV2ExportSections.recordEntry(entries, writer.writeEntry(
                "chat-store/messages.jsonl", StreamingZipModels.CompressionMethod.DEFLATE, new byte[0]
        ), null);
        return new ChatMessageStoreBackupModels.ChatStoreExportCounts("empty", 0, 0, 0, 0);
    }

    private static ChatMessageStoreBackupModels.ChatStoreExportCounts streamAuthoritativeChatStore(
            StreamingZipWriter writer,
            ChatMessageStore chatStore,
            ChatMessageStoreBackupModels.BackupMetaAndCharacters metaAndChars,
            Map<String, QibanBackupManifest.EntrySpec> entries
    ) throws Exception {
        QibanBackupV2ExportSections.recordEntry(entries, writer.writeEntry(
                "chat-store/meta.json",
                StreamingZipModels.CompressionMethod.DEFLATE,
                metaAndChars.meta().toMetaJsonBytes()
        ), null);

        writer.beginEntry("chat-store/characters.jsonl", StreamingZipModels.CompressionMethod.DEFLATE);
        for (byte[] line : metaAndChars.characterLines()) {
            writer.appendChunk(line);
        }
        QibanBackupV2ExportSections.recordEntry(entries, writer.endEntry(), null);

        List<ChatMessageStoreBackupModels.BackupConversationRow> convRows = chatStore.readBackupConversations();
        writer.beginEntry("chat-store/conversations.jsonl", StreamingZipModels.CompressionMethod.DEFLATE);
        int listedConvs = 0;
        for (ChatMessageStoreBackupModels.BackupConversationRow row : convRows) {
            if (row.inList()) {
                listedConvs++;
            }
            writer.appendChunk(row.toJsonLineBytes());
        }
        QibanBackupV2ExportSections.recordEntry(entries, writer.endEntry(), null);

        // 200-row keyset cursor pagination: SQLite worker releases between every batch.
        writer.beginEntry("chat-store/messages.jsonl", StreamingZipModels.CompressionMethod.DEFLATE);
        String cursorConvId = null;
        long cursorSeq = 0L;
        int totalMessages = 0;
        int batchSize = QibanBackupPolicy.EXPORT_MESSAGE_BATCH_SIZE;
        while (true) {
            List<ChatMessageStoreBackupModels.BackupMessageRow> batch =
                    chatStore.readBackupMessageBatch(cursorConvId, cursorSeq, batchSize);
            if (batch.isEmpty()) {
                break;
            }
            for (ChatMessageStoreBackupModels.BackupMessageRow msg : batch) {
                writer.appendChunk(msg.toJsonLineBytes());
                totalMessages++;
            }
            ChatMessageStoreBackupModels.BackupMessageRow last = batch.get(batch.size() - 1);
            cursorConvId = last.convId();
            cursorSeq = last.seq();
            if (batch.size() < batchSize) {
                break;
            }
        }
        QibanBackupV2ExportSections.recordEntry(entries, writer.endEntry(), null);

        return new ChatMessageStoreBackupModels.ChatStoreExportCounts(
                "sqlite",
                metaAndChars.characterLines().size(),
                listedConvs,
                convRows.size(),
                totalMessages
        );
    }
}

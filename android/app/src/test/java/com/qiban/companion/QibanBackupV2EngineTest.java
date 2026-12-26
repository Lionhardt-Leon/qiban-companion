package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM (zero android.*) tests for Phase 9 Wave 2 Slice 2-4B:
 * 1. StreamingZipWriter/Reader (64 KiB DEFLATE & two-pass STORED, 0-byte entries, UTF-8 Chinese paths).
 * 2. End-to-end .qbackup v2 export -> restore round-trip (>200 paginated messages, orphan buckets,
 *    0/9 Vault keys leaked, zero fritia_next_chat_store dup, zero memory.sqlite3, sqlite_authoritative=1).
 * 3. Legacy fritia_next_chat_store fallback export, empty export, and optional native stickers export.
 */
public class QibanBackupV2EngineTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void streamingZipSupportsDeflateTwoPassStoredZeroByteAndUtf8ChinesePaths() throws Exception {
        File dir = folder.newFolder("zip-engine");
        File zipFile = new File(dir, "engine.qbackup");
        File bigImage = new File(dir, "贴纸大图.png");
        byte[] imageBytes = new byte[190_000];
        new Random(20261226L).nextBytes(imageBytes);
        Files.write(bigImage.toPath(), imageBytes);

        StringBuilder bigText = new StringBuilder();
        for (int i = 0; i < 4_500; i++) {
            bigText.append("{\"idx\":").append(i).append(",\"text\":\"你好栖伴流式压缩测试\"}\n");
        }
        byte[] bigTextBytes = bigText.toString().getBytes(StandardCharsets.UTF_8);

        StreamingZipModels.WrittenEntry wText;
        StreamingZipModels.WrittenEntry wStored;
        StreamingZipModels.WrittenEntry wEmptyDeflate;
        StreamingZipModels.WrittenEntry wEmptyStore;
        try (StreamingZipWriter writer = new StreamingZipWriter(zipFile)) {
            writer.beginEntry("chat-store/中文路径_messages.jsonl", StreamingZipModels.CompressionMethod.DEFLATE);
            int off = 0;
            while (off < bigTextBytes.length) {
                int len = Math.min(13_337, bigTextBytes.length - off);
                writer.appendChunk(bigTextBytes, off, len);
                off += len;
            }
            wText = writer.endEntry();
            wStored = writer.writeEntryFromFile(
                    "media/stickers/角色A/贴纸大图.png",
                    StreamingZipModels.CompressionMethod.STORE,
                    bigImage
            );
            wEmptyDeflate = writer.writeEntry(
                    "chat-store/empty_deflate.jsonl", StreamingZipModels.CompressionMethod.DEFLATE, new byte[0]
            );
            wEmptyStore = writer.writeEntry(
                    "media/stickers/角色A/empty.png", StreamingZipModels.CompressionMethod.STORE, new byte[0]
            );
            writer.finish();
        }

        assertEquals(bigTextBytes.length, wText.uncompressedSize());
        assertEquals(imageBytes.length, wStored.uncompressedSize());
        assertEquals(imageBytes.length, wStored.compressedSize());
        assertEquals(0L, wEmptyDeflate.uncompressedSize());
        assertEquals(0L, wEmptyStore.uncompressedSize());

        try (StreamingZipReader reader = new StreamingZipReader(zipFile)) {
            assertEquals(4, reader.entries().size());
            StreamingZipReader.EntryBytesResult rText =
                    reader.readEntryBytes("chat-store/中文路径_messages.jsonl", 4 * 1024 * 1024);
            assertArrayEquals(bigTextBytes, rText.bytes());
            assertEquals(wText.sha256(), rText.sha256());

            File extractedImg = new File(dir, "out/贴纸大图.png");
            StreamingZipModels.ReadSummary imgSum =
                    reader.extractEntry("media/stickers/角色A/贴纸大图.png", extractedImg);
            assertEquals(imageBytes.length, imgSum.bytesRead());
            assertEquals(wStored.sha256(), imgSum.sha256());
            assertArrayEquals(imageBytes, Files.readAllBytes(extractedImg.toPath()));

            assertEquals(0, reader.readEntryBytes("chat-store/empty_deflate.jsonl", 64).bytes().length);
            assertEquals(0, reader.readEntryBytes("media/stickers/角色A/empty.png", 64).bytes().length);
        }
    }

    @Test
    public void v2EndToEndExportAndAtomicRestorePreserves245PaginatedMessagesAndZeroVaultKeys() throws Exception {
        File srcRoot = folder.newFolder("src-profile");
        ArchiveStore srcArchive = new ArchiveStore(srcRoot);
        JSONObject snap = srcArchive.snapshot().put("memories", "长期记忆：跨端 v2 归档闭环");
        srcArchive.save(snap);

        File srcStateDir = new File(srcRoot, "chat-state");
        assertTrue(srcStateDir.mkdirs());
        // Plant ALL 9 Vault keys + 2 auxiliary keys + 2 compliant keys + decoy memory.sqlite3.
        for (String vaultKey : QibanBackupPolicy.PROTECTED_VAULT_KEYS) {
            writeStateRecord(srcStateDir, vaultKey, "{\"apiKey\":\"sk-secret-" + vaultKey + "\",\"token\":\"qiban-vault:deadbeef\"}");
        }
        writeStateRecord(srcStateDir, "fritia_next_chat_store", "{\"version\":1,\"stale\":true}");
        writeStateRecord(srcStateDir, "fritia_qiban_native_archive", "{\"schemaVersion\":3,\"dup\":true}");
        writeStateRecord(srcStateDir, "fritia_qiban_rpg_store_v1", "{\"chapter\":7,\"hero\":\"旅人\"}");
        writeStateRecord(srcStateDir, "fritia_qiban_soul_prefs", "{\"mood\":\"warm\"}");
        File memoryDir = new File(srcRoot, "UnifiedMemoryIndex");
        assertTrue(memoryDir.mkdirs());
        Files.write(new File(memoryDir, "memory.sqlite3").toPath(), "derived-fts5".getBytes(StandardCharsets.UTF_8));

        File srcGameFile = new File(srcRoot, "game-state.json");
        String gamePayload = "{\"preferences\":{\"speed\":\"fast\"},\"score\":99}";
        FilesSupport.atomic(srcGameFile, gamePayload);

        // Seed 245 messages across 2 listed conversations + 1 orphan bucket (>200 batch pagination!).
        JSONObject legacySeed = buildRichChatStoreJson(245);
        FakeChatMessageStoreOps srcOps = new FakeChatMessageStoreOps();
        try (ChatMessageStore srcChatStore = createFakeStore(new File(srcRoot, "chat-store.sqlite3"), srcOps)) {
            ChatMessageStoreModels.MigrationResult mig = srcChatStore.importLegacyStore(
                    legacySeed, ChatMessageStoreCodec.sha256HexUtf8(legacySeed.toString()),
                    legacySeed.toString().length(), true
            );
            assertEquals(ChatMessageStoreModels.MigrationStatus.MIGRATED, mig.status());
            srcOps.meta.put(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1");

            File backupFile = new File(folder.getRoot(), "android-v2-roundtrip.qbackup");
            QibanBackupV2Exporter.ExportResult exported = QibanBackupV2Exporter.exportTo(
                    backupFile,
                    new QibanBackupV2Exporter.ExportSources(
                            srcArchive, new Object(), srcChatStore, srcStateDir, srcGameFile, null, "0.49.0"
                    )
            );
            assertEquals(QibanBackupPolicy.DetectedFormat.V2_ZIP, QibanBackupPolicy.detectFormat(backupFile));
            QibanBackupManifest manifest = exported.manifest();
            assertEquals("qiban-qbackup-zip", manifest.format);
            assertEquals(2, manifest.backupVersion);
            assertEquals(3, manifest.schemaVersion);
            assertEquals("android", manifest.platform);
            assertEquals("sqlite", manifest.chatStoreSource);
            assertEquals(9, manifest.excludedVaultKeys.size());
            assertEquals(QibanBackupPolicy.excludedVaultKeysSorted(), manifest.excludedVaultKeys);
            assertEquals(List.of("fritia_next_chat_store", "fritia_qiban_native_archive"), manifest.excludedAuxiliaryKeys);
            assertEquals(2, manifest.counts.characters());
            assertEquals(2, manifest.counts.conversations());
            assertEquals(3, manifest.counts.conversationBuckets());
            assertEquals(245, manifest.counts.messages());
            assertEquals(2, manifest.counts.chatStateKeys());
            assertEquals(0, manifest.counts.mediaFiles());
            assertFalse(manifest.mediaCoverage.nativeStickers());
            assertEquals("deferred-webview-bridge", manifest.mediaCoverage.indexedDbMediaStore());
            assertEquals("media/idb/", manifest.mediaCoverage.reservedPrefix());

            // Inspect ZIP directly: 0 Vault keys, 0 fritia_next_chat_store, 0 memory.sqlite3, ordered messages.jsonl.
            try (StreamingZipReader reader = new StreamingZipReader(backupFile)) {
                assertNotNull(reader.entry("archive-v1.json"));
                assertNotNull(reader.entry("game-state.json"));
                for (StreamingZipModels.ScannedEntry e : reader.entries()) {
                    assertFalse("memory.sqlite3 must never enter backup", e.name().contains("memory.sqlite3"));
                    if (e.name().startsWith("chat-state/")) {
                        String body = new String(reader.readEntryBytes(e.name(), 1024 * 1024).bytes(), StandardCharsets.UTF_8);
                        assertFalse("Vault secret must never appear in backup", body.contains("sk-secret-"));
                        assertFalse("Vault token must never appear in backup", body.contains("qiban-vault:"));
                        JSONObject row = new JSONObject(body);
                        String k = row.getString("key");
                        assertFalse(QibanBackupPolicy.isProtectedVaultKey(k));
                        assertNotEquals("fritia_next_chat_store", k);
                        assertNotEquals("fritia_qiban_native_archive", k);
                    }
                }
                String msgsText = new String(
                        reader.readEntryBytes("chat-store/messages.jsonl", 8 * 1024 * 1024).bytes(),
                        StandardCharsets.UTF_8
                );
                String[] lines = msgsText.trim().split("\n");
                assertEquals(245, lines.length);
                String prevConv = "";
                long prevSeq = 0L;
                for (String line : lines) {
                    JSONObject r = new JSONObject(line);
                    String c = r.getString("conv_id");
                    long s = r.getLong("seq");
                    assertTrue("messages.jsonl must be ordered by conv_id ASC, seq ASC",
                            c.compareTo(prevConv) > 0 || (c.equals(prevConv) && s > prevSeq));
                    prevConv = c;
                    prevSeq = s;
                }
            }

            // Restore into a fresh destination profile root and verify 100% round-trip equivalence.
            File dstRoot = folder.newFolder("dst-profile");
            ArchiveStore dstArchive = new ArchiveStore(dstRoot);
            Map<String, FakeChatMessageStoreOps> dbRegistry = new HashMap<>();
            AtomicReference<File> activatedGen = new AtomicReference<>();
            QibanBackupV2Restorer.RestoreResult restored = QibanBackupV2Restorer.restoreAuto(
                    backupFile,
                    new QibanBackupV2Restorer.RestoreEnvironment(
                            dstArchive,
                            new Object(),
                            new QibanBackupV2Restorer.GenerationCallbacks() {
                                @Override public void activateGeneration(File gen) { activatedGen.set(gen); }
                                @Override public File currentStateDir() { return new File(dstRoot, "chat-state"); }
                                @Override public String currentGameState() { return null; }
                            },
                            FakeChatMessageStoreBackupHelper.stagedBuilder(dbRegistry),
                            StreamingZipModels.Limits.DEFAULT
                    )
            );

            assertEquals(QibanBackupPolicy.DetectedFormat.V2_ZIP, restored.detectedFormat());
            assertEquals(2, restored.backupVersion());
            assertTrue(restored.chatStoreRestored());
            assertEquals(2, restored.restoredConversations());
            assertEquals(245, restored.restoredMessages());
            assertEquals(2, restored.restoredChatStateKeys());
            assertNotNull(activatedGen.get());
            assertEquals(activatedGen.get().getName(),
                    FilesSupport.text(new File(dstRoot, QibanBackupPolicy.ACTIVE_STORAGE_POINTER), 100));
            assertEquals("长期记忆：跨端 v2 归档闭环", dstArchive.snapshot().getString("memories"));
            assertEquals(gamePayload, FilesSupport.text(new File(activatedGen.get(), "game-state.json"), 1024));
            assertFalse(new File(activatedGen.get(), ".staging").exists());

            File restoredDb = new File(activatedGen.get(), ChatMessageSqlSchema.DB_FILENAME);
            FakeChatMessageStoreOps dstOps = dbRegistry.get(restoredDb.getCanonicalPath());
            assertNotNull(dstOps);
            assertTrue(ChatMessageStoreCodec.isAuthoritativeFlag(
                    dstOps.meta.get(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE)));
            assertEquals(1, dstOps.truncateCount.get());
            assertEquals(1, dstOps.closeCount.get());
            JSONObject reExported = dstOps.exportLegacyStoreObject();
            assertTrue("Restored SQLite store must match original 245-message seed 100%",
                    ChatMessageStoreMigrator.verifyRoundTripEquivalence(legacySeed, reExported));
        }
    }

    @Test
    public void legacyJsonFallbackEmptyAndNativeStickersExportsFollowFrozenContract() throws Exception {
        File root = folder.newFolder("fallback-profile");
        ArchiveStore archive = new ArchiveStore(root);
        File stateDir = new File(root, "chat-state");
        assertTrue(stateDir.mkdirs());
        JSONObject legacySeed = buildRichChatStoreJson(12);
        writeStateRecord(stateDir, "fritia_next_chat_store", legacySeed.toString());

        File stickersDir = new File(root, "stickers");
        File cardDir = new File(stickersDir, "card-uuid-01");
        assertTrue(cardDir.mkdirs());
        Files.write(new File(cardDir, "manifest.json").toPath(),
                "{\"items\":[\"smile.png\"]}".getBytes(StandardCharsets.UTF_8));
        byte[] pngBytes = new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3, 4};
        Files.write(new File(cardDir, "smile.png").toPath(), pngBytes);

        File fallbackZip = new File(root, "fallback.qbackup");
        QibanBackupV2Exporter.ExportResult res = QibanBackupV2Exporter.exportTo(
                fallbackZip,
                new QibanBackupV2Exporter.ExportSources(
                        archive, new Object(), null, stateDir, null, stickersDir, "0.49.1"
                )
        );
        assertEquals("legacy_json_fallback", res.manifest().chatStoreSource);
        assertEquals(2, res.manifest().counts.conversations());
        assertEquals(3, res.manifest().counts.conversationBuckets());
        assertEquals(12, res.manifest().counts.messages());
        assertEquals(2, res.manifest().counts.mediaFiles());
        assertTrue(res.manifest().mediaCoverage.nativeStickers());
        assertEquals("store", res.manifest().entries.get("media/stickers/card-uuid-01/smile.png").compression());
        assertEquals("deflate", res.manifest().entries.get("media/stickers/card-uuid-01/manifest.json").compression());

        // Empty store (no SQLite, no fritia_next_chat_store) -> chatStoreSource == "empty".
        File emptyState = folder.newFolder("empty-state");
        File emptyZip = new File(root, "empty.qbackup");
        QibanBackupV2Exporter.ExportResult emptyRes = QibanBackupV2Exporter.exportTo(
                emptyZip,
                new QibanBackupV2Exporter.ExportSources(
                        archive, new Object(), null, emptyState, null, null, "0.49.1"
                )
        );
        assertEquals("empty", emptyRes.manifest().chatStoreSource);
        assertEquals(0, emptyRes.manifest().counts.messages());
        assertFalse(emptyRes.manifest().mediaCoverage.nativeStickers());
    }

    static void writeStateRecord(File stateDir, String key, String value) throws Exception {
        String row = new JSONObject().put("key", key).put("value", value).toString();
        FilesSupport.atomic(new File(stateDir, QibanBackupPolicy.stateRecordFilename(key)), row);
    }

    static ChatMessageStore createFakeStore(File dbFile, FakeChatMessageStoreOps ops) {
        return new ChatMessageStore(
                dbFile,
                ops,
                new UnifiedMemoryWalPolicy(),
                () -> false,
                System::currentTimeMillis,
                null,
                null
        );
    }

    static JSONObject buildRichChatStoreJson(int totalMessages) throws Exception {
        JSONArray chars = new JSONArray()
                .put(new JSONObject().put("id", "char_enya").put("name", "恩雅"))
                .put(new JSONObject().put("id", "char_fenny").put("name", "芬妮"));
        JSONArray convs = new JSONArray()
                .put(new JSONObject().put("id", "conv_alpha").put("type", "private").put("mode", "companion")
                        .put("title", "恩雅私聊").put("createdAt", 1_735_000_000_000L).put("updatedAt", 1_735_000_050_000L))
                .put(new JSONObject().put("id", "conv_beta").put("type", "group").put("mode", "roundtable")
                        .put("title", "圆桌剧场").put("createdAt", 1_735_000_010_000L).put("updatedAt", 1_735_000_060_000L));

        JSONArray alphaMsgs = new JSONArray();
        JSONArray betaMsgs = new JSONArray();
        JSONArray orphanMsgs = new JSONArray();
        for (int i = 1; i <= totalMessages; i++) {
            JSONObject m = new JSONObject()
                    .put("id", "msg_" + i)
                    .put("role", (i % 2 == 1) ? "user" : "assistant")
                    .put("text", "分页消息 #" + i)
                    .put("createdAt", 1_735_000_000_000L + i * 1000L);
            if (i <= totalMessages - 4) {
                alphaMsgs.put(m);
            } else if (i <= totalMessages - 2) {
                betaMsgs.put(m);
            } else {
                orphanMsgs.put(m);
            }
        }
        JSONObject messages = new JSONObject()
                .put("conv_alpha", alphaMsgs)
                .put("conv_beta", betaMsgs)
                .put("conv_orphan_bucket", orphanMsgs);
        return new JSONObject()
                .put("version", 1)
                .put("activeConversationId", "conv_alpha")
                .put("updatedAt", 1_735_000_999_000L)
                .put("customExtraField", "preserve-me")
                .put("characters", chars)
                .put("conversations", convs)
                .put("messages", messages);
    }
}

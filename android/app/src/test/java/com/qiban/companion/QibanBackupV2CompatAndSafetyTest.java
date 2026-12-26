package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM (zero android.*) cross-platform interop, v1 backward compatibility,
 * security defense (Zip Slip / Symlink / real-time Zip Bomb / SHA-256 tamper / forged 9-key Vault),
 * and atomic rollback tests for Phase 9 Wave 2 Slice 2-4B.
 */
public class QibanBackupV2CompatAndSafetyTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void restoresCanonicalIosV2ArchiveWithZeroDataDescriptorFlagsAndStoredStickers() throws Exception {
        File dstRoot = folder.newFolder("ios-interop-dst");
        ArchiveStore dstArchive = new ArchiveStore(dstRoot);
        JSONObject iosArchive = ArchiveStore.initial().put("memories", "来自 iPhone 2-4A 的记忆");
        byte[] archiveBytes = iosArchive.toString().getBytes(StandardCharsets.UTF_8);

        byte[] metaBytes = new JSONObject()
                .put("schema_version", 1)
                .put("store_version", 1)
                .put("active_conversation_id", "conv_ios_1")
                .put("store_updated_at", 1_735_100_000_000L)
                .put("extra_root_json", "{\"iosFlag\":true}")
                .put("character_order", new JSONArray().put("char_ios"))
                .toString().getBytes(StandardCharsets.UTF_8);
        byte[] charsBytes = ("{\"id\":\"char_ios\",\"name\":\"恩雅iOS\"}\n").getBytes(StandardCharsets.UTF_8);
        byte[] convsBytes = (new JSONObject()
                .put("conv_id", "conv_ios_1")
                .put("in_list", true)
                .put("has_messages_bucket", true)
                .put("sort_order", 0)
                .put("meta_json", "{\"id\":\"conv_ios_1\",\"title\":\"iOS对话\",\"type\":\"private\"}")
                .toString() + "\n").getBytes(StandardCharsets.UTF_8);
        byte[] msgsBytes = (new JSONObject()
                .put("conv_id", "conv_ios_1")
                .put("msg_id", "m_ios_1")
                .put("seq", 1)
                .put("role", "assistant")
                .put("created_at", 1_735_100_001_000L)
                .put("payload_json", "{\"id\":\"m_ios_1\",\"role\":\"assistant\",\"text\":\"跨端你好\"}")
                .toString() + "\n").getBytes(StandardCharsets.UTF_8);
        String stateKey = "fritia_qiban_soul_prefs";
        String statePath = "chat-state/" + QibanBackupPolicy.stateRecordFilename(stateKey);
        byte[] stateBytes = new JSONObject().put("key", stateKey).put("value", "{\"tone\":\"gentle\"}")
                .toString().getBytes(StandardCharsets.UTF_8);

        String stickerUuid = "11111111-2222-3333-4444-555555555555";
        byte[] stickerManifest = "{\"stickers\":[\"happy.png\"]}".getBytes(StandardCharsets.UTF_8);
        byte[] stickerPng = new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x42, 0x43};

        List<RawZipTestBuilder.EntrySpec> payloadEntries = List.of(
                RawZipTestBuilder.EntrySpec.deflate("archive-v1.json", archiveBytes, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/meta.json", metaBytes, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/characters.jsonl", charsBytes, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/conversations.jsonl", convsBytes, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/messages.jsonl", msgsBytes, null),
                RawZipTestBuilder.EntrySpec.deflate(statePath, stateBytes, stateKey),
                RawZipTestBuilder.EntrySpec.deflate("media/stickers/" + stickerUuid + "/manifest.json", stickerManifest, null),
                RawZipTestBuilder.EntrySpec.store("media/stickers/" + stickerUuid + "/happy.png", stickerPng, null)
        );
        byte[] manifestBytes = RawZipTestBuilder.buildManifestJson("ios", true, 1, 1, 1, 1, 1, 2, payloadEntries);
        List<RawZipTestBuilder.EntrySpec> all = new ArrayList<>(payloadEntries);
        all.add(RawZipTestBuilder.EntrySpec.deflate("manifest.json", manifestBytes, null));

        File iosZip = new File(folder.getRoot(), "ios-sample-v2.qbackup");
        RawZipTestBuilder.writeRawZip(iosZip, all);

        Map<String, FakeChatMessageStoreOps> dbRegistry = new HashMap<>();
        AtomicReference<File> activated = new AtomicReference<>();
        QibanBackupV2Restorer.RestoreResult res = QibanBackupV2Restorer.restoreAuto(
                iosZip,
                new QibanBackupV2Restorer.RestoreEnvironment(
                        dstArchive,
                        new Object(),
                        new QibanBackupV2Restorer.GenerationCallbacks() {
                            @Override public void activateGeneration(File gen) { activated.set(gen); }
                            @Override public File currentStateDir() { return new File(dstRoot, "chat-state"); }
                            @Override public String currentGameState() { return null; }
                        },
                        FakeChatMessageStoreBackupHelper.stagedBuilder(dbRegistry),
                        StreamingZipModels.Limits.DEFAULT
                )
        );

        assertEquals(QibanBackupPolicy.DetectedFormat.V2_ZIP, res.detectedFormat());
        assertEquals(1, res.restoredConversations());
        assertEquals(1, res.restoredMessages());
        assertEquals(1, res.restoredChatStateKeys());
        assertEquals(2, res.restoredMediaFiles());
        assertEquals("来自 iPhone 2-4A 的记忆", dstArchive.snapshot().getString("memories"));
        assertFalse(new File(activated.get(), "game-state.json").exists());
        File retainedPng = new File(activated.get(), "media/stickers/" + stickerUuid + "/happy.png");
        assertTrue(retainedPng.isFile());
        assertArrayEquals(stickerPng, Files.readAllBytes(retainedPng.toPath()));

        FakeChatMessageStoreOps restoredOps = dbRegistry.get(
                new File(activated.get(), ChatMessageSqlSchema.DB_FILENAME).getCanonicalPath()
        );
        assertNotNull(restoredOps);
        assertTrue(ChatMessageStoreCodec.isAuthoritativeFlag(
                restoredOps.meta.get(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE)));
        assertEquals(1, restoredOps.countAllMessages());
    }

    @Test
    public void restoresAndroidV1BundleAndIosBareJsonWithUtf8BomAndForceMigratesChatStore() throws Exception {
        File root = folder.newFolder("v1-compat");
        ArchiveStore store = new ArchiveStore(root);
        JSONObject v1ChatSeed = QibanBackupV2EngineTest.buildRichChatStoreJson(8);
        JSONObject chatStorage = new JSONObject()
                .put("fritia_next_chat_store", v1ChatSeed.toString())
                .put("fritia_qiban_rpg_store_v1", "{\"scene\":\"v1\"}")
                .put("fritia_settings", "{\"apiKey\":\"sk-must-drop\"}")
                .put("fritia_qiban_group_pool_v1", "{\"extraKeysText\":\"sk-pool-drop\"}")
                .put("fritia_qiban_native_archive", "{\"dup\":true}");
        JSONObject v1Bundle = new JSONObject()
                .put("schema", QibanBackupPolicy.ANDROID_V1_SCHEMA)
                .put("nativeArchive", store.snapshot().put("memories", "v1完整包记忆"))
                .put("chatStorage", chatStorage)
                .put("gameState", "{\"preferences\":{\"lang\":\"zh\"}}");

        File v1File = new File(root, "legacy-v1.qbackup");
        FilesSupport.atomic(v1File, v1Bundle.toString());
        assertEquals(QibanBackupPolicy.DetectedFormat.V1_JSON, QibanBackupPolicy.detectFormat(v1File));

        AtomicReference<File> activeGen = new AtomicReference<>(root);
        QibanBackupV2Restorer.RestoreEnvironment env = new QibanBackupV2Restorer.RestoreEnvironment(
                store,
                new Object(),
                new QibanBackupV2Restorer.GenerationCallbacks() {
                    @Override public void activateGeneration(File gen) { activeGen.set(gen); }
                    @Override public File currentStateDir() { return new File(activeGen.get(), "chat-state"); }
                    @Override public String currentGameState() throws Exception {
                        File g = new File(activeGen.get(), "game-state.json");
                        return g.isFile() ? FilesSupport.text(g, FilesSupport.GAME_LIMIT) : null;
                    }
                },
                FakeChatMessageStoreBackupHelper.stagedBuilder(new HashMap<>()),
                StreamingZipModels.Limits.DEFAULT
        );

        QibanBackupV2Restorer.RestoreResult r1 = QibanBackupV2Restorer.restoreAuto(v1File, env);
        assertEquals(QibanBackupPolicy.DetectedFormat.V1_JSON, r1.detectedFormat());
        assertTrue(r1.needsForceMigrate());
        assertEquals(2, r1.restoredChatStateKeys());
        assertEquals("v1完整包记忆", store.snapshot().getString("memories"));
        File gen1State = new File(activeGen.get(), "chat-state");
        for (String vaultKey : QibanBackupPolicy.PROTECTED_VAULT_KEYS) {
            assertFalse("v1 restore must drop Vault key " + vaultKey,
                    new File(gen1State, QibanBackupPolicy.stateRecordFilename(vaultKey)).exists());
        }

        // Verify post-restore migration forces overwrite even if sqlite_authoritative="1" was set.
        FakeChatMessageStoreOps ops = new FakeChatMessageStoreOps();
        ops.ensureOpen();
        ops.meta.put(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1");
        try (ChatMessageStore rebound = QibanBackupV2EngineTest.createFakeStore(
                new File(activeGen.get(), ChatMessageSqlSchema.DB_FILENAME), ops)) {
            ChatMessageStoreModels.MigrationResult mig =
                    QibanBackupV1Restorer.runPostRestoreMigrationIfNeeded(rebound, gen1State, null);
            assertEquals(ChatMessageStoreModels.MigrationStatus.MIGRATED, mig.status());
            assertEquals(8, mig.messageCount());
            assertTrue(ChatMessageStoreMigrator.verifyRoundTripEquivalence(v1ChatSeed, ops.exportLegacyStoreObject()));
        }

        // Restore iOS bare LocalArchive JSON with UTF-8 BOM + leading whitespace.
        JSONObject bareIos = store.snapshot().put("memories", "iOS裸档带BOM");
        byte[] bomJson = concat(new byte[] {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF, ' ', '\n'},
                bareIos.toString().getBytes(StandardCharsets.UTF_8));
        File bomFile = new File(root, "ios-bare-bom.json");
        Files.write(bomFile.toPath(), bomJson);
        assertEquals(QibanBackupPolicy.DetectedFormat.V1_JSON, QibanBackupPolicy.detectFormat(bomFile));

        QibanBackupV2Restorer.RestoreResult r2 = QibanBackupV2Restorer.restoreAuto(bomFile, env);
        assertEquals(QibanBackupPolicy.DetectedFormat.V1_JSON, r2.detectedFormat());
        assertEquals("iOS裸档带BOM", store.snapshot().getString("memories"));
        assertTrue(new File(activeGen.get(), "game-state.json").isFile());
        assertTrue(new File(new File(activeGen.get(), "chat-state"),
                QibanBackupPolicy.stateRecordFilename("fritia_qiban_rpg_store_v1")).isFile());
    }

    @Test
    public void securityDefensesBlockZipSlipSymlinkForgedZipBombTamperAndForgedVaultWithAtomicRollback()
            throws Exception {
        File work = folder.newFolder("safety");
        for (String badPath : List.of("../evil.json", "/abs/path.json", "a/../b.json", "a\\b.json", "C:evil.json")) {
            File slipZip = new File(work, "slip-" + Math.abs(badPath.hashCode()) + ".zip");
            RawZipTestBuilder.writeRawZip(slipZip,
                    List.of(RawZipTestBuilder.EntrySpec.store(badPath, "x".getBytes(StandardCharsets.UTF_8), null)));
            StreamingZipModels.StreamingZipException ex = assertThrows(
                    StreamingZipModels.StreamingZipException.class,
                    () -> new StreamingZipReader(slipZip).close()
            );
            assertEquals(StreamingZipModels.ErrorCode.INVALID_PATH, ex.code());
        }

        File symlinkZip = new File(work, "symlink.zip");
        RawZipTestBuilder.EntrySpec symlinkSpec = new RawZipTestBuilder.EntrySpec(
                "chat-state/link.json", 0, "/etc/passwd".getBytes(StandardCharsets.UTF_8),
                null, (0120777L << 16), -1L
        );
        RawZipTestBuilder.writeRawZip(symlinkZip, List.of(symlinkSpec));
        StreamingZipModels.StreamingZipException symEx = assertThrows(
                StreamingZipModels.StreamingZipException.class,
                () -> new StreamingZipReader(symlinkZip).close()
        );
        assertEquals(StreamingZipModels.ErrorCode.SYMLINK_REJECTED, symEx.code());

        // Real-time Zip Bomb circuit breaker: 2 MiB zeros deflated, header forged as 64 bytes.
        File bombZip = new File(work, "forged-bomb.zip");
        RawZipTestBuilder.EntrySpec bombSpec = new RawZipTestBuilder.EntrySpec(
                "archive-v1.json", 8, new byte[2 * 1024 * 1024], null, 0L, 64L
        );
        RawZipTestBuilder.writeRawZip(bombZip, List.of(bombSpec));
        try (StreamingZipReader reader = new StreamingZipReader(bombZip)) {
            StreamingZipModels.StreamingZipException bombEx = assertThrows(
                    StreamingZipModels.StreamingZipException.class,
                    () -> reader.extractEntry("archive-v1.json", new File(work, "bomb.out"))
            );
            assertEquals(StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED, bombEx.code());
            assertFalse(new File(work, "bomb.out").exists());
        }

        // Tampered single byte -> SHA-256 failure -> active-storage untouched & temp storage-<uuid>/ cleaned.
        File liveRoot = folder.newFolder("live-rollback");
        ArchiveStore liveStore = new ArchiveStore(liveRoot);
        liveStore.save(liveStore.snapshot().put("memories", "原始安全记忆"));

        byte[] goodArchive = liveStore.snapshot().put("memories", "即将被篡改").toString().getBytes(StandardCharsets.UTF_8);
        byte[] tamperedArchive = Arrays.copyOf(goodArchive, goodArchive.length);
        tamperedArchive[tamperedArchive.length - 2] = (byte) (tamperedArchive[tamperedArchive.length - 2] ^ 0x01);

        byte[] emptyMeta = ChatMessageStoreBackupModels.BackupMeta.empty().toMetaJsonBytes();
        List<RawZipTestBuilder.EntrySpec> manifestSpecs = List.of(
                RawZipTestBuilder.EntrySpec.deflate("archive-v1.json", goodArchive, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/meta.json", emptyMeta, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/characters.jsonl", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/conversations.jsonl", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/messages.jsonl", new byte[0], null)
        );
        byte[] manifestBytes = RawZipTestBuilder.buildManifestJson("android", false, 0, 0, 0, 0, 0, 0, manifestSpecs);
        List<RawZipTestBuilder.EntrySpec> tamperedEntries = new ArrayList<>(manifestSpecs);
        tamperedEntries.set(0, RawZipTestBuilder.EntrySpec.deflate("archive-v1.json", tamperedArchive, null));
        tamperedEntries.add(RawZipTestBuilder.EntrySpec.deflate("manifest.json", manifestBytes, null));
        File tamperedZip = new File(work, "tampered.qbackup");
        RawZipTestBuilder.writeRawZip(tamperedZip, tamperedEntries);

        QibanBackupV2Restorer.RestoreEnvironment liveEnv = new QibanBackupV2Restorer.RestoreEnvironment(
                liveStore, new Object(), null, FakeChatMessageStoreBackupHelper.stagedBuilder(new HashMap<>()),
                StreamingZipModels.Limits.DEFAULT
        );
        IOException tamperEx = assertThrows(IOException.class,
                () -> QibanBackupV2Restorer.restoreAuto(tamperedZip, liveEnv));
        assertTrue(tamperEx.getMessage().contains("SHA-256"));
        assertFalse(new File(liveRoot, QibanBackupPolicy.ACTIVE_STORAGE_POINTER).exists());
        assertEquals("原始安全记忆", liveStore.snapshot().getString("memories"));
        assertEquals(0, countStorageGenDirs(liveRoot));

        // Forged 9-key Vault entry disguised under valid SHA-256 is hard-dropped on restore.
        String forgedPath = "chat-state/" + QibanBackupPolicy.stateRecordFilename("fritia_innocent_alias");
        byte[] forgedVaultRow = new JSONObject()
                .put("key", "fritia_qiban_group_pool_v1")
                .put("value", "{\"extraKeysText\":\"sk-injected-evil\"}")
                .toString().getBytes(StandardCharsets.UTF_8);
        String goodStatePath = "chat-state/" + QibanBackupPolicy.stateRecordFilename("fritia_qiban_soul_prefs");
        byte[] goodStateRow = new JSONObject()
                .put("key", "fritia_qiban_soul_prefs")
                .put("value", "{\"ok\":true}")
                .toString().getBytes(StandardCharsets.UTF_8);
        List<RawZipTestBuilder.EntrySpec> forgedEntries = List.of(
                RawZipTestBuilder.EntrySpec.deflate("archive-v1.json", goodArchive, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/meta.json", emptyMeta, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/characters.jsonl", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/conversations.jsonl", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/messages.jsonl", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate(forgedPath, forgedVaultRow, "fritia_innocent_alias"),
                RawZipTestBuilder.EntrySpec.deflate(goodStatePath, goodStateRow, "fritia_qiban_soul_prefs")
        );
        byte[] forgedManifest = RawZipTestBuilder.buildManifestJson("android", false, 0, 0, 0, 0, 2, 0, forgedEntries);
        List<RawZipTestBuilder.EntrySpec> forgedZipAll = new ArrayList<>(forgedEntries);
        forgedZipAll.add(RawZipTestBuilder.EntrySpec.deflate("manifest.json", forgedManifest, null));
        File forgedZip = new File(work, "forged-vault.qbackup");
        RawZipTestBuilder.writeRawZip(forgedZip, forgedZipAll);

        QibanBackupV2Restorer.RestoreResult forgedRes = QibanBackupV2Restorer.restoreAuto(forgedZip, liveEnv);
        assertEquals(1, forgedRes.restoredChatStateKeys());
        File genState = new File(forgedRes.activatedGenerationDir(), "chat-state");
        assertFalse(new File(genState, QibanBackupPolicy.stateRecordFilename("fritia_qiban_group_pool_v1")).exists());
        assertFalse(new File(genState, QibanBackupPolicy.stateRecordFilename("fritia_innocent_alias")).exists());
        assertTrue(new File(genState, QibanBackupPolicy.stateRecordFilename("fritia_qiban_soul_prefs")).isFile());

        // Prohibited memory.sqlite3 or unregistered extra entry rejected by bidirectional manifest verifier.
        List<RawZipTestBuilder.EntrySpec> memEntries = new ArrayList<>(manifestSpecs);
        memEntries.add(RawZipTestBuilder.EntrySpec.deflate("chat-state/memory.sqlite3", "db".getBytes(StandardCharsets.UTF_8), null));
        byte[] memManifest = RawZipTestBuilder.buildManifestJson("android", false, 0, 0, 0, 0, 0, 0, memEntries);
        List<RawZipTestBuilder.EntrySpec> memAll = new ArrayList<>(memEntries);
        memAll.add(RawZipTestBuilder.EntrySpec.deflate("manifest.json", memManifest, null));
        File memZip = new File(work, "forbid-memory.qbackup");
        RawZipTestBuilder.writeRawZip(memZip, memAll);
        assertThrows(IOException.class, () -> QibanBackupV2Restorer.restoreAuto(memZip, liveEnv));

        List<RawZipTestBuilder.EntrySpec> extraUnreg = new ArrayList<>(manifestSpecs);
        extraUnreg.add(RawZipTestBuilder.EntrySpec.deflate("chat-state/extra.json", goodStateRow, null));
        extraUnreg.add(RawZipTestBuilder.EntrySpec.deflate("manifest.json", manifestBytes, null));
        File extraZip = new File(work, "unregistered-extra.qbackup");
        RawZipTestBuilder.writeRawZip(extraZip, extraUnreg);
        assertThrows(IOException.class, () -> QibanBackupV2Restorer.restoreAuto(extraZip, liveEnv));
    }

    private static int countStorageGenDirs(File root) {
        File[] list = root.listFiles(f -> f.isDirectory() && f.getName().startsWith("storage-"));
        return list == null ? 0 : list.length;
    }

    private static byte[] concat(byte[] a, byte[] b) {
        byte[] out = new byte[a.length + b.length];
        System.arraycopy(a, 0, out, 0, a.length);
        System.arraycopy(b, 0, out, a.length, b.length);
        return out;
    }
}

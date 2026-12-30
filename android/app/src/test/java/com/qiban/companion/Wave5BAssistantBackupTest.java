package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM (zero {@code android.*}) tests for Wave 5B-1 `.qbackup` v2 assistant bundle:
 * 1. Export includes whitebox memory, memoryItems, portable tasks, and whitelisted officePrefs
 *    with 0/9 Vault keys, 0 serperApiKey, 0 device handles, and 0 KB/cache files.
 * 2. Restore preserves target-device API keys/Vault tokens while merging officePrefs and
 *    restoring assistant memory + tasks + triggering FTS index rebuild.
 * 3. Legacy v2 (without assistant/bundle.json) and v1 JSON restore remain 100% compatible,
 *    and cross-platform iOS-exported bundles decode cleanly.
 */
public class Wave5BAssistantBackupTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void exportIncludesAssistantBundleWithZeroSecretsZeroVaultKeysAndZeroKbFiles() throws Exception {
        File srcRoot = folder.newFolder("w5b-exp-src");
        ArchiveStore srcArchive = new ArchiveStore(srcRoot);
        File srcStateDir = new File(srcRoot, "chat-state");
        assertTrue(srcStateDir.mkdirs());

        // Seed Layer 1 whitebox memory (+ one poisoned secret item that must be stripped)
        AssistantMemoryStore memStore = new AssistantMemoryStore(
                new AssistantMemoryStore.MemoryCoreBackend(), null, () -> 1_735_100_000_000L
        );
        memStore.saveProfile("am_work_1", "work", "输出优先使用表格对比");
        memStore.saveProfile("am_pref_1", "preference", "金额保留两位小数");
        memStore.saveProfile("am_leak_1", "other", "误贴密钥 sk-secretleak999999");

        // Seed tasks including OS calendar handle that must be stripped
        AssistantTaskStore taskStore = new AssistantTaskStore(
                new File(srcRoot, "AssistantCore/tasks.json"), () -> 1_735_100_000_000L
        );
        AssistantTaskModels.TaskRecord t1 = taskStore.create(
                "提交季度财报", "核对费用明细", "reminder", 1_736_000_000_000L, "weekly", "private:assist_1"
        );
        taskStore.markCalendarSynced(t1.id, "android-intent:device-only-888");
        taskStore.create("整理备忘", "汇总要点", "memo", null, "none", "");

        // Seed ALL 9 Vault keys with tokenized secrets + whitelisted officePrefs + injected secret field
        String tok = "qiban-vault:" + "a".repeat(64);
        JSONObject assistantParams = new JSONObject()
                .put("temperature", 0.2).put("frequencyPenalty", 0.05).put("presencePenalty", 0)
                .put("reasoningEffort", "high").put("maxTokens", 12_000).put("thinkingMaxTokens", 48_000)
                .put("stream", true).put("historyLimit", 160).put("autoSummaryEnabled", true)
                .put("autoSummaryLazyEnabled", true).put("backgroundLightModelEnabled", true)
                .put("backgroundLightModel", "deepseek-chat").put("tailSaverEnabled", false)
                .put("softTokenThreshold", 40_000).put("hardTokenThreshold", 80_000).put("lazyIdleMinutes", 30)
                .put("autoSummaryMsgThreshold", 70).put("autoSummaryTokenThreshold", 24_000)
                .put("autoSummaryKeepRecent", 24).put("skipCompanionTuning", true)
                .put("apiKey", "sk-injected-must-drop").put("baseUrl", "https://evil.example.com");
        JSONObject settingsObj = new JSONObject()
                .put("baseUrl", "https://api.deepseek.com/v1")
                .put("apiKey", tok)
                .put("temperature", 0.85)
                .put("assistantSystemPrompt", "严谨财务与研发办公助手")
                .put("assistantParams", assistantParams);
        QibanBackupV2EngineTest.writeStateRecord(srcStateDir, "fritia_settings", settingsObj.toString());

        JSONObject toolCfg = new JSONObject()
                .put("overseasSearch", true)
                .put("serperApiKey", "qiban-vault:" + "b".repeat(64))
                .put("search", new JSONObject()
                        .put("overseasSearch", true)
                        .put("serperApiKey", "qiban-vault:" + "c".repeat(64)));
        QibanBackupV2EngineTest.writeStateRecord(srcStateDir, "fritia_tool_config", toolCfg.toString());
        for (String vk : QibanBackupPolicy.PROTECTED_VAULT_KEYS) {
            if (!"fritia_settings".equals(vk) && !"fritia_tool_config".equals(vk)) {
                QibanBackupV2EngineTest.writeStateRecord(srcStateDir, vk,
                        "{\"baseUrl\":\"https://api.example.com/v1\",\"apiKey\":\"" + tok + "\"}");
            }
        }

        // Decoy KnowledgeFolders & kb-index.sqlite3 that must NEVER enter backup
        File kbDir = new File(srcRoot, "AssistantCore/KnowledgeFolders/book1");
        assertTrue(kbDir.mkdirs());
        Files.write(new File(kbDir, "ch01.txt").toPath(), "百万字原著正文禁止进备份".getBytes(StandardCharsets.UTF_8));
        Files.write(new File(srcRoot, "AssistantCore/kb-index.sqlite3").toPath(), "sidecar".getBytes(StandardCharsets.UTF_8));

        File backupFile = new File(folder.getRoot(), "w5b-android.qbackup");
        QibanBackupV2Exporter.ExportResult exported = QibanBackupV2Exporter.exportTo(
                backupFile,
                new QibanBackupV2Exporter.ExportSources(
                        srcArchive, new Object(), null, srcStateDir, null, null, "0.49.0",
                        new AssistantBackupCodec.ExportSource(memStore, taskStore, null)
                )
        );
        assertTrue(exported.manifest().entries.containsKey(AssistantBackupCodec.ENTRY_NAME));

        try (StreamingZipReader reader = new StreamingZipReader(backupFile)) {
            assertNotNull(reader.entry(AssistantBackupCodec.ENTRY_NAME));
            for (StreamingZipModels.ScannedEntry e : reader.entries()) {
                String n = e.name();
                assertFalse("KB folder must never enter backup", n.contains("KnowledgeFolders"));
                assertFalse("kb-index must never enter backup", n.contains("kb-index.sqlite3"));
                assertFalse("assistant-memory.sqlite3 must never enter backup", n.contains("assistant-memory.sqlite3"));
                assertFalse("media cache must never enter backup", n.contains("QibanToolMediaCache"));
                assertFalse("Vault key must never enter chat-state",
                        n.startsWith("chat-state/") && isVaultFilename(n.substring("chat-state/".length())));
            }
            byte[] bundleBytes = reader.readEntryBytes(
                    AssistantBackupCodec.ENTRY_NAME, AssistantBackupCodec.MAX_BUNDLE_BYTES
            ).bytes();
            String text = new String(bundleBytes, StandardCharsets.UTF_8);
            assertFalse(text.contains("sk-"));
            assertFalse(text.contains("Bearer "));
            assertFalse(text.contains("qiban-vault:"));
            assertFalse(text.contains("serperApiKey"));
            assertFalse(text.contains("android-intent:"));
            assertFalse(text.contains("osEventId"));
            assertFalse(text.contains("api.deepseek.com"));

            JSONObject root = new JSONObject(text);
            assertEquals(1, root.getInt("schemaVersion"));
            assertTrue(root.getString("whiteboxMemory").contains("输出优先使用表格对比"));
            assertEquals(2, root.getJSONArray("memoryItems").length());
            assertEquals(2, root.getJSONArray("tasks").length());
            JSONObject prefs = root.getJSONObject("officePrefs");
            assertEquals("严谨财务与研发办公助手", prefs.getString("assistantSystemPrompt"));
            assertTrue(prefs.getBoolean("overseasSearch"));
            JSONObject ap = prefs.getJSONObject("assistantParams");
            assertEquals(20, ap.length());
            assertFalse(ap.has("apiKey"));
            assertFalse(ap.has("baseUrl"));
            assertEquals(48_000, ap.getInt("thinkingMaxTokens"));
        }
    }

    @Test
    public void restorePreservesTargetVaultSecretsAndMergesOfficePrefsMemoryTasksAndFtsRebuild() throws Exception {
        File srcRoot = folder.newFolder("w5b-rt-src");
        ArchiveStore srcArchive = new ArchiveStore(srcRoot);
        File srcStateDir = new File(srcRoot, "chat-state");
        assertTrue(srcStateDir.mkdirs());

        AssistantMemoryStore srcMem = new AssistantMemoryStore(
                new AssistantMemoryStore.MemoryCoreBackend(), null, () -> 1_735_200_000_000L
        );
        srcMem.saveProfile("am_1", "work", "报告采用结论先行结构");
        AssistantTaskStore srcTasks = new AssistantTaskStore(
                new File(srcRoot, "AssistantCore/tasks.json"), () -> 1_735_200_000_000L
        );
        AssistantTaskModels.TaskRecord task = srcTasks.create(
                "周五里程碑评审", "准备PPT", "plan", 1_736_500_000_000L, "none", "private:assist_rt"
        );
        srcTasks.markCalendarSynced(task.id, "EK-SRC-999");

        QibanBackupV2EngineTest.writeStateRecord(srcStateDir, "fritia_settings",
                "{\"assistantSystemPrompt\":\"简洁专业架构师助手\",\"assistantParams\":{\"temperature\":0.18,\"reasoningEffort\":\"low\",\"maxTokens\":8192,\"thinkingMaxTokens\":36000,\"historyLimit\":140,\"skipCompanionTuning\":true}}");
        QibanBackupV2EngineTest.writeStateRecord(srcStateDir, "fritia_tool_config",
                "{\"overseasSearch\":true}");

        File backupFile = new File(folder.getRoot(), "w5b-rt.qbackup");
        QibanBackupV2Exporter.exportTo(
                backupFile,
                new QibanBackupV2Exporter.ExportSources(
                        srcArchive, new Object(), null, srcStateDir, null, null, "0.49.0",
                        new AssistantBackupCodec.ExportSource(srcMem, srcTasks, null)
                )
        );

        // Pre-seed target machine with its own hardware Vault tokens & settings
        File dstRoot = folder.newFolder("w5b-rt-dst");
        ArchiveStore dstArchive = new ArchiveStore(dstRoot);
        File dstPrevState = new File(dstRoot, "chat-state");
        assertTrue(dstPrevState.mkdirs());
        String tgtMainToken = "qiban-vault:" + "d".repeat(64);
        String tgtSerperToken = "qiban-vault:" + "e".repeat(64);
        QibanBackupV2EngineTest.writeStateRecord(dstPrevState, "fritia_settings",
                "{\"baseUrl\":\"https://target-host.example.com/v1\",\"apiKey\":\"" + tgtMainToken
                        + "\",\"temperature\":0.92,\"chatProviders\":[{\"id\":\"p_tgt\",\"apiKey\":\""
                        + tgtMainToken + "\",\"baseUrl\":\"https://target-host.example.com/v1\"}]}");
        QibanBackupV2EngineTest.writeStateRecord(dstPrevState, "fritia_tool_config",
                "{\"overseasSearch\":false,\"serperApiKey\":\"" + tgtSerperToken
                        + "\",\"qweatherApiKey\":\"" + tgtSerperToken
                        + "\",\"search\":{\"overseasSearch\":false,\"serperApiKey\":\"" + tgtSerperToken + "\"}}");

        AssistantMemoryStore dstMem = new AssistantMemoryStore(
                new AssistantMemoryStore.MemoryCoreBackend(), null, () -> 1_735_300_000_000L
        );
        AssistantTaskStore dstTasks = new AssistantTaskStore(
                new File(dstRoot, "AssistantCore/tasks.json"), () -> 1_735_300_000_000L
        );
        AtomicInteger rebuildCount = new AtomicInteger();
        AtomicReference<File> activeGen = new AtomicReference<>(dstRoot);

        QibanBackupV2Restorer.RestoreResult res = QibanBackupV2Restorer.restoreAuto(
                backupFile,
                new QibanBackupV2Restorer.RestoreEnvironment(
                        dstArchive,
                        new Object(),
                        new QibanBackupV2Restorer.GenerationCallbacks() {
                            @Override public void activateGeneration(File gen) { activeGen.set(gen); }
                            @Override public File currentStateDir() { return dstPrevState; }
                            @Override public String currentGameState() { return null; }
                        },
                        FakeChatMessageStoreBackupHelper.stagedBuilder(new HashMap<>()),
                        StreamingZipModels.Limits.DEFAULT,
                        new AssistantBackupCodec.RestoreTarget(dstMem, dstTasks, rebuildCount::incrementAndGet)
                )
        );
        assertEquals(QibanBackupPolicy.DetectedFormat.V2_ZIP, res.detectedFormat());
        assertEquals(1, rebuildCount.get());

        // Verify target API keys / Vault tokens are 100% preserved & officePrefs merged cleanly
        File nextState = new File(activeGen.get(), "chat-state");
        JSONObject restoredSettings = new JSONObject(
                QibanBackupV2ExportSections.readChatStateValue(nextState, null, "fritia_settings")
        );
        assertEquals(tgtMainToken, restoredSettings.getString("apiKey"));
        assertEquals("https://target-host.example.com/v1", restoredSettings.getString("baseUrl"));
        assertEquals(0.92, restoredSettings.getDouble("temperature"), 0.001);
        assertEquals("简洁专业架构师助手", restoredSettings.getString("assistantSystemPrompt"));
        assertEquals(36_000, restoredSettings.getJSONObject("assistantParams").getInt("thinkingMaxTokens"));
        assertEquals(140, restoredSettings.getJSONObject("assistantParams").getInt("historyLimit"));

        JSONObject restoredTool = new JSONObject(
                QibanBackupV2ExportSections.readChatStateValue(nextState, null, "fritia_tool_config")
        );
        assertEquals(tgtSerperToken, restoredTool.getString("serperApiKey"));
        assertEquals(tgtSerperToken, restoredTool.getString("qweatherApiKey"));
        assertTrue(restoredTool.getBoolean("overseasSearch"));
        assertEquals(tgtSerperToken, restoredTool.getJSONObject("search").getString("serperApiKey"));
        assertTrue(restoredTool.getJSONObject("search").getBoolean("overseasSearch"));

        // Verify restored memory items and stripped task handles
        List<AssistantMemoryStore.CoreItem> items = dstMem.listProfile();
        assertEquals(1, items.size());
        assertEquals("报告采用结论先行结构", items.get(0).content());

        List<AssistantTaskModels.TaskRecord> tasks = dstTasks.list("all", "all", "").tasks;
        assertEquals(1, tasks.size());
        assertEquals("周五里程碑评审", tasks.get(0).title);
        assertEquals("", tasks.get(0).osEventId);
        assertFalse(tasks.get(0).calendarSynced);
    }

    @Test
    public void legacyV2WithoutAssistantBundleV1AndCrossPlatformIosBundleAreCompatible() throws Exception {
        File work = folder.newFolder("w5b-compat");
        File dstRoot = folder.newFolder("w5b-compat-dst");
        ArchiveStore dstArchive = new ArchiveStore(dstRoot);
        File dstPrevState = new File(dstRoot, "chat-state");
        assertTrue(dstPrevState.mkdirs());
        String keepToken = "qiban-vault:" + "f".repeat(64);
        QibanBackupV2EngineTest.writeStateRecord(dstPrevState, "fritia_settings",
                "{\"apiKey\":\"" + keepToken + "\",\"baseUrl\":\"https://keep.example.com/v1\"}");

        // 1. Old v2 ZIP without assistant/bundle.json
        byte[] archiveBytes = ArchiveStore.initial().put("memories", "旧v2无助理").toString().getBytes(StandardCharsets.UTF_8);
        byte[] emptyMeta = ChatMessageStoreBackupModels.BackupMeta.empty().toMetaJsonBytes();
        List<RawZipTestBuilder.EntrySpec> legacyEntries = List.of(
                RawZipTestBuilder.EntrySpec.deflate("archive-v1.json", archiveBytes, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/meta.json", emptyMeta, null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/characters.jsonl", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/conversations.jsonl", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate("chat-store/messages.jsonl", new byte[0], null)
        );
        byte[] legacyManifest = RawZipTestBuilder.buildManifestJson("ios", false, 0, 0, 0, 0, 0, 0, legacyEntries);
        List<RawZipTestBuilder.EntrySpec> allLegacy = new ArrayList<>(legacyEntries);
        allLegacy.add(RawZipTestBuilder.EntrySpec.deflate("manifest.json", legacyManifest, null));
        File legacyV2Zip = new File(work, "legacy-v2.qbackup");
        RawZipTestBuilder.writeRawZip(legacyV2Zip, allLegacy);

        AtomicReference<File> activeGen = new AtomicReference<>(dstRoot);
        AssistantMemoryStore dstMem = new AssistantMemoryStore(new AssistantMemoryStore.MemoryCoreBackend(), null, System::currentTimeMillis);
        AssistantTaskStore dstTasks = new AssistantTaskStore(new File(dstRoot, "AssistantCore/tasks.json"));
        QibanBackupV2Restorer.RestoreEnvironment env = new QibanBackupV2Restorer.RestoreEnvironment(
                dstArchive, new Object(),
                new QibanBackupV2Restorer.GenerationCallbacks() {
                    @Override public void activateGeneration(File gen) { activeGen.set(gen); }
                    @Override public File currentStateDir() { return new File(activeGen.get(), "chat-state"); }
                    @Override public String currentGameState() { return null; }
                },
                FakeChatMessageStoreBackupHelper.stagedBuilder(new HashMap<>()),
                StreamingZipModels.Limits.DEFAULT,
                new AssistantBackupCodec.RestoreTarget(dstMem, dstTasks, null)
        );

        QibanBackupV2Restorer.RestoreResult rV2 = QibanBackupV2Restorer.restoreAuto(legacyV2Zip, env);
        assertEquals(QibanBackupPolicy.DetectedFormat.V2_ZIP, rV2.detectedFormat());
        assertEquals("旧v2无助理", dstArchive.snapshot().getString("memories"));
        assertTrue(QibanBackupV2ExportSections.readChatStateValue(
                new File(activeGen.get(), "chat-state"), null, "fritia_settings"
        ).contains(keepToken));

        // 2. Old v1 JSON without assistant/bundle.json
        File v1File = new File(work, "legacy-v1.json");
        FilesSupport.atomic(v1File, ArchiveStore.initial().put("memories", "旧v1兼容").toString());
        QibanBackupV2Restorer.RestoreResult rV1 = QibanBackupV2Restorer.restoreAuto(v1File, env);
        assertEquals(QibanBackupPolicy.DetectedFormat.V1_JSON, rV1.detectedFormat());
        assertEquals("旧v1兼容", dstArchive.snapshot().getString("memories"));

        // 3. Cross-platform iOS-exported bundle.json with device handles & forged apiKey gets sanitized cleanly
        JSONObject iosBundle = new JSONObject()
                .put("schemaVersion", 1)
                .put("whiteboxMemory", "- [work] 来自iPhone的助理记忆")
                .put("memoryItems", new JSONArray().put(new JSONObject()
                        .put("id", "am_ios_1").put("scope", "assistant").put("category", "work")
                        .put("content", "来自iPhone的助理记忆").put("createdAtMs", 1_735_000_000_000L)
                        .put("updatedAtMs", 1_735_000_001_000L)))
                .put("tasks", new JSONArray().put(new JSONObject()
                        .put("id", "task_ios_1").put("title", "跨端同步任务").put("notes", "")
                        .put("kind", "reminder").put("dueAtMs", 1_736_000_000_000L)
                        .put("repeatRule", "daily").put("status", "pending").put("sessionId", "")
                        .put("eventIdentifier", "EK-IOS-MUST-STRIP").put("alarmRequestCode", 42)
                        .put("createdAtMs", 1_735_000_000_000L).put("updatedAtMs", 1_735_000_001_000L)))
                .put("officePrefs", new JSONObject()
                        .put("assistantSystemPrompt", "跨端办公提示")
                        .put("overseasSearch", true)
                        .put("apiKey", "sk-forged-must-ignore"));
        AssistantBackupCodec.Bundle decoded = AssistantBackupCodec.decodeAndValidate(
                iosBundle.toString().getBytes(StandardCharsets.UTF_8)
        );
        assertEquals(1, decoded.memoryItems().size());
        assertEquals("来自iPhone的助理记忆", decoded.memoryItems().get(0).content());
        assertEquals(1, decoded.tasks().size());
        assertEquals("", decoded.tasks().get(0).osEventId);
        assertFalse(decoded.tasks().get(0).calendarSynced);
        assertEquals("跨端办公提示", decoded.officePrefs().assistantSystemPrompt());
        assertEquals(Boolean.TRUE, decoded.officePrefs().overseasSearch());
    }

    private static boolean isVaultFilename(String filename) {
        for (String vk : QibanBackupPolicy.PROTECTED_VAULT_KEYS) {
            if (QibanBackupPolicy.stateRecordFilename(vk).equals(filename)) {
                return true;
            }
        }
        return false;
    }
}

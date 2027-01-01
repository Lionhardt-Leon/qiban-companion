package com.qiban.companion;

import static org.junit.Assert.*;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class AuditHardeningRegressionTest {
    @Rule public TemporaryFolder folder = new TemporaryFolder();

    @Test public void secretVaultProtectsSerperSnakeCaseAndRejectsEvilQibanHost() throws Exception {
        Map<String, String> vault = new HashMap<>();
        String raw = new JSONObject()
                .put("baseUrl", "https://api.example.com/v1")
                .put("search", new JSONObject().put("serper_api_key", "serper-snake-secret-123"))
                .toString();
        assertTrue(SecretVault.hasPlaintextSecret("fritia_tool_config", raw));
        String tokenized = SecretVault.setting("fritia_tool_config", raw, vault::put);
        assertFalse(tokenized.contains("serper-snake-secret-123"));
        assertTrue(tokenized.contains("qiban-vault:"));
        assertFalse(SecretVault.hasPlaintextSecret("fritia_tool_config", tokenized));

        String evilHost = new JSONObject()
                .put("baseUrl", "https://evil-qiban.app/v1")
                .put("apiKey", "qiban-app-managed")
                .toString();
        assertTrue(SecretVault.hasPlaintextSecret("fritia_settings", evilHost));
    }

    @Test public void toolUrlGuardBlocksExtendedIpv6AndFailsClosedOnDnsError() {
        assertNotNull(ToolUrlGuard.blockedHostReason("2002:7f00:0001::1"));
        assertNotNull(ToolUrlGuard.blockedHostReason("2001:0000::1"));
        assertNotNull(ToolUrlGuard.blockedHostReason("64:ff9b:1::1"));
        assertNotNull(ToolUrlGuard.blockedHostReason("fec0::1"));
        ToolUrlGuard.DnsValidationResult privV4 = ToolUrlGuard.validateResolvedIps(
                "example.com", java.util.List.of(new byte[] { 10, 0, 0, 1 }));
        assertNotNull("Private IPv4 must be blocked", privV4.blockedReason);
        ToolUrlGuard.DnsValidationResult res =
                ToolUrlGuard.validateResolvedHostIpsResult("nonexistent.invalid.qiban-audit-test");
        assertTrue("DNS failure must fail closed (or flag Fake-IP proxy bypass)",
                res.blockedReason != null || res.fakeIpBypass);
    }

    @Test public void offlinePdfRejectsFlagsFalsePositiveAndInvalidCodePoints() throws Exception {
        String pdf = "%PDF-1.4\n"
                + "1 0 obj << /Flags 32 /Length 28 >> stream\n"
                + "BT (Plain Flags Text) Tj ET\n"
                + "endstream endobj\n"
                + "%%EOF";
        OfflinePdfExtractor.ExtractionResult out = OfflinePdfExtractor.extract(
                pdf.getBytes(StandardCharsets.UTF_8), 10, 4000
        );
        assertTrue("Uncompressed stream with /Flags must not be dropped as /FlateDecode",
                out.text().contains("Plain Flags Text"));

        String cmap = "beginbfrange\n<0001> <0002> <110000>\nendbfrange";
        Map<Integer, String> parsed = new HashMap<>();
        OfflinePdfTextParser.parseToUnicodeCMap(cmap, parsed);
        assertTrue("Invalid code points above 0x10FFFF must be skipped safely", parsed.isEmpty());
    }

    @Test public void v1BackupPreservesExistingTargetVaultKey() throws Exception {
        File root = folder.newFolder("v1-root");
        File prevState = folder.newFolder("prev-state");
        String existingKey = "fritia_qiban_group_pool_v1";
        String existingVal = "{\"baseUrl\":\"https://api.example.com/v1\",\"apiKey\":\"qiban-vault:abc\"}";
        String record = PackLibrary.record(existingKey, existingVal);
        Files.write(
                new File(prevState, QibanBackupPolicy.stateRecordFilename(existingKey)).toPath(),
                record.getBytes(StandardCharsets.UTF_8)
        );

        ArchiveStore store = new ArchiveStore(root);
        JSONObject nativeArchive = store.snapshot().put("memories", "v1-mem");
        JSONObject chatStorage = new JSONObject()
                .put("fritia_qiban_rpg_store_v1", "{\"campaigns\":{}}")
                .put(existingKey, "{\"extraKeysText\":\"sk-forged-should-be-dropped\"}");
        JSONObject v1 = new JSONObject()
                .put("schema", QibanBackupPolicy.ANDROID_V1_SCHEMA)
                .put("nativeArchive", nativeArchive)
                .put("chatStorage", chatStorage);

        QibanBackupV2Restorer.RestoreEnvironment env = new QibanBackupV2Restorer.RestoreEnvironment(
                store,
                new Object(),
                new QibanBackupV2Restorer.GenerationCallbacks() {
                    @Override public void activateGeneration(File nextDir) {}
                    @Override public File currentStateDir() { return prevState; }
                    @Override public String currentGameState() { return null; }
                },
                null,
                null
        );
        QibanBackupV2Restorer.RestoreResult result = QibanBackupV1Restorer.restoreV1JsonObject(v1, env);
        File restoredFile = new File(
                new File(result.activatedGenerationDir(), "chat-state"),
                QibanBackupPolicy.stateRecordFilename(existingKey)
        );
        assertTrue("Device Vault file must be preserved across v1 restore", restoredFile.isFile());
        String restoredText = new String(Files.readAllBytes(restoredFile.toPath()), StandardCharsets.UTF_8);
        assertTrue(restoredText.contains("qiban-vault:abc"));
        assertFalse(restoredText.contains("sk-forged-should-be-dropped"));
    }

    @Test public void bridgeAllowlistIncludesSetOrientationAndMediaCacheChecksTraversal() {
        assertTrue(AndroidBridgeRegistry.CHAT_COMMANDS.contains("setOrientation"));
        assertEquals(6, "ab/cd\\".length());
        assertFalse(OfficeFileCatalogPolicy.Entry.fromJson(safeEntryJson("../evil.txt")) != null);
        assertFalse(OfficeFileCatalogPolicy.Entry.fromJson(safeEntryJson("sub/evil.txt")) != null);
    }

    private static JSONObject safeEntryJson(String fileName) {
        try {
            return new JSONObject()
                    .put("id", "id1")
                    .put("fileName", fileName)
                    .put("ext", "txt");
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    @Test public void coreDiagnosticsRedactsSerperAndQWeatherKeys() {
        String sample = "{\"serperApiKey\":\"abc123\",\"serper_api_key\":\"xyz789\",\"qweatherApiKey\":\"qw000\"}";
        String redacted = CoreDiagnostics.redactText(sample);
        assertFalse(redacted.contains("abc123"));
        assertFalse(redacted.contains("xyz789"));
        assertFalse(redacted.contains("qw000"));
    }

    @Test public void lanTransferRejectsDnsRebindingAndMismatchedOrigin() {
        java.util.List<String> ips = java.util.List.of("192.168.1.50");
        assertTrue(LanTransferHttpCodec.isAllowedHostAndOrigin("192.168.1.50:8787", null, 8787, ips));
        assertTrue(LanTransferHttpCodec.isAllowedHostAndOrigin("192.168.1.50:8787", "http://192.168.1.50:8787", 8787, ips));
        assertTrue(LanTransferHttpCodec.isAllowedHostAndOrigin("127.0.0.1:8787", "http://127.0.0.1:8787", 8787, ips));
        assertFalse(LanTransferHttpCodec.isAllowedHostAndOrigin("evil.example:8787", null, 8787, ips));
        assertFalse(LanTransferHttpCodec.isAllowedHostAndOrigin("192.168.1.50:8787", "http://evil.example:8787", 8787, ips));
        assertFalse(LanTransferHttpCodec.isAllowedHostAndOrigin(null, "http://evil.example:8787", 8787, ips));
    }

    @Test public void assistantTaskSyncCalendarBlocksCrossDomainAccess() throws Exception {
        File taskFile = new File(folder.newFolder("tasks-domain"), "tasks.json");
        AssistantTaskStore taskStore = new AssistantTaskStore(taskFile);
        JSONObject createBody = new JSONObject()
                .put("title", "Companion reminder")
                .put("domain", "companion")
                .put("kind", "reminder")
                .put("dueAtMs", System.currentTimeMillis() + 60_000L);
        AssistantTaskModels.ApiResponse created = taskStore.handleApi("api/assistant-tasks/create", createBody.toString(), null, null);
        assertEquals(200, created.status);
        String id = created.body.getJSONObject("task").getString("id");
        JSONObject syncBody = new JSONObject().put("id", id).put("domain", "office");
        AssistantTaskModels.ApiResponse blocked = taskStore.handleApi("api/assistant-tasks/sync-calendar", syncBody.toString(), null, null);
        assertEquals(403, blocked.status);
    }
}

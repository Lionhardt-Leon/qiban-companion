package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) restore-side helper for {@code assistant/bundle.json}:
 * verifies and stages the optional bundle, preserves existing target-device 9-key Vault files,
 * non-destructively merges whitelisted {@code officePrefs}, and commits memory/tasks + FTS rebuild.
 */
final class AssistantBackupRestoreOps {
    private AssistantBackupRestoreOps() {}

    static JSONObject extractWhitelistedOfficePrefs(File stateDir, Object packsLock) throws Exception {
        JSONObject out = new JSONObject();
        String rawSettings = QibanBackupV2ExportSections.readChatStateValue(stateDir, packsLock, "fritia_settings");
        JSONObject settingsObj = ChatMessageStoreCodec.decodeJsonObject(rawSettings);
        if (settingsObj != null) {
            String prompt = ChatMessageStoreCodec.optStrictString(settingsObj, "assistantSystemPrompt");
            if (prompt != null && !AssistantBackupCodec.containsForbiddenSecret(prompt)) {
                out.put("assistantSystemPrompt", prompt);
            }
            JSONObject cleanParams = AssistantBackupCodec.sanitizeAssistantParams(
                    settingsObj.optJSONObject("assistantParams")
            );
            if (cleanParams != null && cleanParams.length() > 0) {
                out.put("assistantParams", cleanParams);
            }
        }
        String rawTool = QibanBackupV2ExportSections.readChatStateValue(stateDir, packsLock, "fritia_tool_config");
        JSONObject toolObj = ChatMessageStoreCodec.decodeJsonObject(rawTool);
        if (toolObj != null) {
            Boolean overseas = ChatMessageStoreCodec.extractBool(toolObj.opt("overseasSearch"));
            if (overseas == null) {
                JSONObject searchObj = toolObj.optJSONObject("search");
                overseas = searchObj != null ? ChatMessageStoreCodec.extractBool(searchObj.opt("overseasSearch")) : null;
            }
            if (overseas != null) {
                out.put("overseasSearch", overseas.booleanValue());
            }
        }
        return out;
    }

    static AssistantBackupCodec.Bundle stageAndVerifyBundle(
            StreamingZipReader reader,
            QibanBackupManifest manifest,
            File staging
    ) throws Exception {
        if (reader.entry(AssistantBackupCodec.ENTRY_NAME) == null) {
            return null;
        }
        File tmp = new File(staging, "assistant-bundle.json");
        QibanBackupManifest.Verifier.extractVerified(AssistantBackupCodec.ENTRY_NAME, reader, manifest, tmp);
        try {
            if (tmp.length() > AssistantBackupCodec.MAX_BUNDLE_BYTES) {
                throw new IOException("助理备份条目超过 4 MiB 安全上限。");
            }
            byte[] raw = Files.readAllBytes(tmp.toPath());
            return AssistantBackupCodec.decodeAndValidate(raw);
        } finally {
            tmp.delete();
        }
    }

    static void preserveTargetVaultAndMergeOfficePrefs(
            File prevStateDir,
            Object packsLock,
            File targetChatDir,
            AssistantBackupCodec.OfficePrefs officePrefs
    ) throws Exception {
        if (prevStateDir != null && prevStateDir.isDirectory()) {
            Object monitor = packsLock != null ? packsLock : prevStateDir;
            synchronized (monitor) {
                for (String vaultKey : QibanBackupPolicy.excludedVaultKeysSorted()) {
                    File src = new File(prevStateDir, QibanBackupPolicy.stateRecordFilename(vaultKey));
                    if (src.isFile()) {
                        File dst = new File(targetChatDir, src.getName());
                        Files.copy(src.toPath(), dst.toPath(), StandardCopyOption.REPLACE_EXISTING);
                    }
                }
            }
        }
        if (officePrefs == null || officePrefs.isEmpty()) {
            return;
        }
        if (officePrefs.assistantSystemPrompt() != null || officePrefs.assistantParams() != null) {
            JSONObject settings = readStateJsonObject(targetChatDir, "fritia_settings");
            if (officePrefs.assistantSystemPrompt() != null) {
                settings.put("assistantSystemPrompt", officePrefs.assistantSystemPrompt());
            }
            if (officePrefs.assistantParams() != null) {
                settings.put("assistantParams", FilesSupport.copy(officePrefs.assistantParams()));
            }
            writeStateJsonObject(targetChatDir, "fritia_settings", settings);
        }
        if (officePrefs.overseasSearch() != null) {
            JSONObject toolCfg = readStateJsonObject(targetChatDir, "fritia_tool_config");
            toolCfg.put("overseasSearch", officePrefs.overseasSearch().booleanValue());
            JSONObject searchObj = toolCfg.optJSONObject("search");
            if (searchObj != null) {
                searchObj.put("overseasSearch", officePrefs.overseasSearch().booleanValue());
            }
            writeStateJsonObject(targetChatDir, "fritia_tool_config", toolCfg);
        }
    }

    static void commitRestoredBundle(
            AssistantBackupCodec.Bundle bundle,
            AssistantBackupCodec.RestoreTarget target
    ) throws Exception {
        if (bundle == null || target == null) {
            return;
        }
        if (target.memoryStore() != null) {
            target.memoryStore().replaceProfile(bundle.memoryItems());
        }
        if (target.taskStore() != null) {
            target.taskStore().replaceAll(bundle.tasks());
        }
        if (target.rebuildHistoryIndex() != null) {
            target.rebuildHistoryIndex().run();
        }
    }

    private static JSONObject readStateJsonObject(File stateDir, String key) {
        String raw = QibanBackupV2ExportSections.readChatStateValue(stateDir, null, key);
        JSONObject parsed = ChatMessageStoreCodec.decodeJsonObject(raw);
        return parsed != null ? parsed : new JSONObject();
    }

    private static void writeStateJsonObject(File stateDir, String key, JSONObject valueObj) throws Exception {
        String canonicalVal = ChatMessageStoreCodec.encodeCanonicalJson(valueObj);
        String encoded = new JSONObject().put("key", key).put("value", canonicalVal).toString();
        FilesSupport.requireBytes(encoded, FilesSupport.CHAT_RECORD_LIMIT);
        FilesSupport.atomic(new File(stateDir, QibanBackupPolicy.stateRecordFilename(key)), encoded);
    }
}

package com.qiban.companion;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.IntSupplier;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) non-destructive, idempotent migrator from legacy
 * fritia_next_chat_store JSON to ChatMessageStore SQLite WAL, plus read-only audit and
 * explicit safe cleanup for legacy dead-weight key fritia_long_term_memory.
 */
final class ChatMessageStoreMigrator {
    static final String CHAT_STORE_KEY = "fritia_next_chat_store";
    static final String LEGACY_LONG_TERM_MEMORY_KEY = "fritia_long_term_memory";
    static final String STRUCTURED_MEMORY_KEY = "fritia_qiban_structured_memory_v1";

    private ChatMessageStoreMigrator() {}

    record SourceSnapshot(String rawJson, byte[] rawBytes, String sha256) {}

    /**
     * Reads fritia_next_chat_store without modifying or deleting any file on disk.
     * Supports StateRecord via ChatStateSource, literal chat-state/fritia_next_chat_store.json,
     * and explicit test source files (bare JSON or StateRecord envelope).
     */
    static SourceSnapshot readSourceSnapshot(
            ChatMessageStoreModels.ChatStateSource stateSource,
            File stateDir,
            File explicitSourceFile
    ) throws ChatMessageStoreException {
        if (explicitSourceFile != null) {
            return readSnapshotFromFile(explicitSourceFile);
        }
        if (stateSource != null) {
            String rawValue = stateSource.readValue(CHAT_STORE_KEY);
            if (rawValue != null) {
                byte[] bytes = rawValue.getBytes(StandardCharsets.UTF_8);
                if (bytes.length > ChatMessageStoreCodec.MAX_SOURCE_BYTES) {
                    throw ChatMessageStoreException.invalidPayload(
                            "source value exceeds 128 MB limit"
                    );
                }
                return new SourceSnapshot(rawValue, bytes, ChatMessageStoreCodec.sha256Hex(bytes));
            }
        }
        if (stateDir != null) {
            File literal = new File(stateDir, CHAT_STORE_KEY + ".json");
            if (literal.isFile()) {
                return readSnapshotFromFile(literal);
            }
        }
        return null;
    }

    static SourceSnapshot readSnapshotFromFile(File file)
            throws ChatMessageStoreException {
        if (file == null || !file.isFile()) {
            return null;
        }
        if (file.length() > ChatMessageStoreCodec.MAX_SOURCE_BYTES) {
            throw ChatMessageStoreException.invalidPayload(
                    "source file exceeds 128 MB limit"
            );
        }
        byte[] data;
        try {
            data = Files.readAllBytes(file.toPath());
        } catch (Exception e) {
            throw ChatMessageStoreException.invalidPayload(
                    "failed reading source file: " + e.getMessage()
            );
        }
        String rawText = new String(data, StandardCharsets.UTF_8);
        JSONObject maybeEnv = ChatMessageStoreCodec.decodeJsonObject(rawText);
        if (maybeEnv != null
                && CHAT_STORE_KEY.equals(ChatMessageStoreCodec.optStrictString(maybeEnv, "key"))
                && ChatMessageStoreCodec.optStrictString(maybeEnv, "value") != null) {
            String inner = ChatMessageStoreCodec.optStrictString(maybeEnv, "value");
            byte[] innerBytes = inner.getBytes(StandardCharsets.UTF_8);
            return new SourceSnapshot(inner, innerBytes, ChatMessageStoreCodec.sha256Hex(innerBytes));
        }
        return new SourceSnapshot(rawText, data, ChatMessageStoreCodec.sha256Hex(data));
    }

    static JSONObject parseSourceRoot(byte[] rawBytes)
            throws ChatMessageStoreException {
        if (rawBytes == null || rawBytes.length == 0) {
            throw ChatMessageStoreException.invalidJson("empty chat store JSON");
        }
        String text = new String(rawBytes, StandardCharsets.UTF_8).trim();
        if (text.isEmpty() || !text.startsWith("{")) {
            throw ChatMessageStoreException.invalidJson("root must be a JSON object");
        }
        try {
            return new JSONObject(text);
        } catch (Exception e) {
            throw ChatMessageStoreException.invalidJson(e.getMessage());
        }
    }

    /**
     * Deeply verifies that exportedRoot (rebuilt from SQLite) is 100% semantically equivalent
     * to sourceRoot (accounting for omitted default root keys).
     */
    static boolean verifyRoundTripEquivalence(JSONObject sourceRoot, JSONObject exportedRoot) {
        if (sourceRoot == null || exportedRoot == null) {
            return false;
        }
        JSONObject expected = new JSONObject();
        try {
            for (String k : ChatMessageJsonCanonical.objectKeys(sourceRoot)) {
                expected.put(k, sourceRoot.opt(k));
            }
            if (!expected.has("version") || expected.isNull("version")) {
                expected.put("version", 1);
            }
            if (!expected.has("activeConversationId") || expected.isNull("activeConversationId")) {
                expected.put("activeConversationId", "");
            }
            if (!expected.has("updatedAt") || expected.isNull("updatedAt")) {
                expected.put("updatedAt", 0L);
            }
            if (!expected.has("characters") || expected.isNull("characters")) {
                expected.put("characters", new JSONArray());
            }
            if (!expected.has("conversations") || expected.isNull("conversations")) {
                expected.put("conversations", new JSONArray());
            }
            if (!expected.has("messages") || expected.isNull("messages")) {
                expected.put("messages", new JSONObject());
            }
        } catch (JSONException ignored) {
            return false;
        }
        return ChatMessageStoreCodec.jsonValuesEqual(expected, exportedRoot);
    }

    static ChatMessageStoreModels.MigrationResult migrate(
            ChatMessageStore store,
            ChatMessageStoreModels.ChatStateSource stateSource,
            File stateDir,
            File explicitSourceFile,
            boolean force,
            boolean verifyRoundTrip
    ) throws ChatMessageStoreException {
        if (store == null || store.isClosed()) {
            throw ChatMessageStoreException.storeClosed();
        }
        SourceSnapshot snapshot = readSourceSnapshot(stateSource, stateDir, explicitSourceFile);
        if (snapshot == null) {
            return new ChatMessageStoreModels.MigrationResult(
                    ChatMessageStoreModels.MigrationStatus.NO_SOURCE,
                    false,
                    0,
                    "",
                    0,
                    0,
                    0,
                    false
            );
        }
        JSONObject root = parseSourceRoot(snapshot.rawBytes());
        ChatMessageStoreModels.MigrationResult imported = store.importLegacyStore(
                root,
                snapshot.sha256(),
                snapshot.rawBytes().length,
                force
        );
        if (!verifyRoundTrip) {
            return imported;
        }
        if (!force
                && imported.status() == ChatMessageStoreModels.MigrationStatus.ALREADY_MIGRATED
                && store.statusMetrics().sqliteAuthoritative()) {
            return imported;
        }
        JSONObject exported = store.exportLegacyStoreObject();
        if (!verifyRoundTripEquivalence(root, exported)) {
            throw ChatMessageStoreException.migrationVerificationFailed(
                    "round-trip JSON export diverged from source"
            );
        }
        return imported.withRoundTripVerified(true);
    }

    /**
     * Read-only audit of legacy dead-weight key fritia_long_term_memory.
     * Never modifies or deletes any key on disk.
     */
    static ChatMessageStoreModels.LegacyMemoryAuditResult auditLegacyLongTermMemory(
            ChatMessageStoreModels.ChatStateSource stateSource,
            IntSupplier unifiedIndexCountSupplier
    ) {
        int indexCount = 0;
        if (unifiedIndexCountSupplier != null) {
            try {
                indexCount = Math.max(0, unifiedIndexCountSupplier.getAsInt());
            } catch (Throwable ignored) {
                indexCount = 0;
            }
        }
        String legacyRaw = stateSource != null ? stateSource.readValue(LEGACY_LONG_TERM_MEMORY_KEY) : null;
        if (legacyRaw == null) {
            return new ChatMessageStoreModels.LegacyMemoryAuditResult(
                    false,
                    0,
                    0,
                    0,
                    0,
                    indexCount,
                    false,
                    "Legacy key fritia_long_term_memory does not exist."
            );
        }
        int bytes = legacyRaw.getBytes(StandardCharsets.UTF_8).length;
        List<String> legacyTexts = new ArrayList<>();
        JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(legacyRaw);
        JSONArray rawMemories = obj != null ? obj.optJSONArray("memories") : null;
        if (rawMemories != null) {
            for (int i = 0; i < rawMemories.length(); i++) {
                JSONObject item = rawMemories.optJSONObject(i);
                String txt = ChatMessageStoreCodec.optStrictString(item, "text");
                String norm = ChatMessageStoreCodec.normalizeAuditText(txt);
                if (!norm.isEmpty()) {
                    legacyTexts.add(norm);
                }
            }
        }
        if (legacyTexts.isEmpty()) {
            return new ChatMessageStoreModels.LegacyMemoryAuditResult(
                    true,
                    bytes,
                    0,
                    0,
                    0,
                    indexCount,
                    true,
                    "Legacy key contains 0 valid memory entries; safe to remove."
            );
        }

        Set<String> structuredSet = new HashSet<>();
        String rawStructured = stateSource.readValue(STRUCTURED_MEMORY_KEY);
        JSONArray items = ChatMessageStoreCodec.decodeJsonArray(rawStructured);
        if (items != null) {
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                String content = ChatMessageStoreCodec.optStrictString(item, "content");
                String norm = ChatMessageStoreCodec.normalizeAuditText(content);
                if (!norm.isEmpty()) {
                    structuredSet.add(norm);
                }
            }
        }

        int covered = 0;
        for (String text : legacyTexts) {
            if (structuredSet.contains(text)) {
                covered++;
            }
        }
        int uncovered = legacyTexts.size() - covered;
        boolean safe = uncovered == 0;
        String reason = safe
                ? "All " + legacyTexts.size() + " legacy entries are already present in "
                        + STRUCTURED_MEMORY_KEY + "; safe to remove."
                : uncovered + " of " + legacyTexts.size() + " legacy entries are not yet migrated into "
                        + STRUCTURED_MEMORY_KEY + "; cleanup blocked.";
        return new ChatMessageStoreModels.LegacyMemoryAuditResult(
                true,
                bytes,
                legacyTexts.size(),
                covered,
                uncovered,
                indexCount,
                safe,
                reason
        );
    }

    /** Convenience overload defaulting strictly to dryRun = true, force = false. */
    static ChatMessageStoreModels.LegacyMemoryCleanupResult cleanupLegacyLongTermMemoryIfSafe(
            ChatMessageStoreModels.ChatStateSource stateSource,
            IntSupplier unifiedIndexCountSupplier
    ) throws Exception {
        return cleanupLegacyLongTermMemoryIfSafe(stateSource, unifiedIndexCountSupplier, true, false);
    }

    /**
     * Explicit opt-in safe cleanup of fritia_long_term_memory. Never invoked automatically.
     * Hard-refuses deletion when uncovered entries exist unless force == true.
     */
    static ChatMessageStoreModels.LegacyMemoryCleanupResult cleanupLegacyLongTermMemoryIfSafe(
            ChatMessageStoreModels.ChatStateSource stateSource,
            IntSupplier unifiedIndexCountSupplier,
            boolean dryRun,
            boolean force
    ) throws Exception {
        ChatMessageStoreModels.LegacyMemoryAuditResult audit =
                auditLegacyLongTermMemory(stateSource, unifiedIndexCountSupplier);
        if (!audit.exists()) {
            return new ChatMessageStoreModels.LegacyMemoryCleanupResult(false, dryRun, audit, audit.reason());
        }
        if (!audit.safeToCleanup() && !force) {
            return new ChatMessageStoreModels.LegacyMemoryCleanupResult(false, dryRun, audit, audit.reason());
        }
        if (dryRun) {
            return new ChatMessageStoreModels.LegacyMemoryCleanupResult(
                    false,
                    true,
                    audit,
                    "Dry run passed (" + audit.bytes() + " bytes eligible for removal)."
            );
        }
        stateSource.deleteKey(LEGACY_LONG_TERM_MEMORY_KEY);
        return new ChatMessageStoreModels.LegacyMemoryCleanupResult(
                true,
                false,
                audit,
                "Removed legacy key " + LEGACY_LONG_TERM_MEMORY_KEY + " (" + audit.bytes() + " bytes freed)."
        );
    }
}

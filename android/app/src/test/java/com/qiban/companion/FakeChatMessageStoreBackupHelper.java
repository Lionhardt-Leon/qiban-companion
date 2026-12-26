package com.qiban.companion;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) backup cursor export & staged JSONL import helper for
 * {@link FakeChatMessageStoreOps}. Exercises the real production {@link ChatMessageBackupJsonlCodec}
 * so pure-JVM tests verify 100% of JSONL parsing, ordering, orphan buckets, and authoritative flags.
 */
final class FakeChatMessageStoreBackupHelper {
    private static final class ConvAgg {
        int count = 0;
        long maxCreated = 0L;
        long maxSeq = 0L;
    }

    private FakeChatMessageStoreBackupHelper() {}

    static ChatMessageStoreBackupModels.BackupMetaAndCharacters readBackupMetaAndCharacters(
            FakeChatMessageStoreOps ops
    ) throws ChatMessageStoreException {
        if (!ops.databaseExists()) {
            return new ChatMessageStoreBackupModels.BackupMetaAndCharacters(
                    ChatMessageStoreBackupModels.BackupMeta.empty(),
                    Collections.emptyList()
            );
        }
        ops.ensureOpen();
        Integer schemaVerObj = ChatMessageStoreCodec.extractInt(ops.meta.get(ChatMessageSqlSchema.META_SCHEMA_VERSION));
        int schemaVer = schemaVerObj == null ? ChatMessageStoreCodec.SCHEMA_VERSION : schemaVerObj;
        Integer storeVerObj = ChatMessageStoreCodec.extractInt(ops.meta.get(ChatMessageSqlSchema.META_STORE_VERSION));
        int storeVer = storeVerObj == null ? 1 : storeVerObj;
        String activeId = ChatMessageStoreCodec.decodeJsonString(ops.meta.get(ChatMessageSqlSchema.META_ACTIVE_CONV_ID));
        Long updatedObj = ChatMessageStoreCodec.extractLong(ops.meta.get(ChatMessageSqlSchema.META_STORE_UPDATED_AT));
        long updatedAt = updatedObj == null ? 0L : updatedObj;
        String extraRoot = ops.meta.getOrDefault(ChatMessageSqlSchema.META_EXTRA_ROOT_JSON, "{}");
        String migratedSha = ChatMessageStoreCodec.decodeJsonString(ops.meta.get(ChatMessageSqlSchema.META_MIGRATED_SHA256));
        boolean authoritative = ChatMessageStoreCodec.isAuthoritativeFlag(
                ops.meta.get(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE)
        );

        Map<String, String> byKey = new LinkedHashMap<>();
        for (Map.Entry<String, String> e : ops.meta.entrySet()) {
            if (e.getKey().startsWith(ChatMessageSqlSchema.META_CHAR_PREFIX)) {
                byKey.put(e.getKey().substring(ChatMessageSqlSchema.META_CHAR_PREFIX.length()), e.getValue());
            }
        }
        List<String> orderedKeys = new ArrayList<>(byKey.size());
        List<byte[]> charLines = new ArrayList<>(byKey.size());
        Set<String> seen = new LinkedHashSet<>();
        for (String cid : ChatMessageStoreCodec.decodeStringList(ops.meta.get(ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON))) {
            String raw = byKey.get(cid);
            if (raw != null && seen.add(cid)) {
                orderedKeys.add(cid);
                charLines.add((raw + "\n").getBytes(StandardCharsets.UTF_8));
            }
        }
        List<String> remaining = new ArrayList<>(byKey.keySet());
        Collections.sort(remaining);
        for (String key : remaining) {
            if (!seen.contains(key)) {
                orderedKeys.add(key);
                charLines.add((byKey.get(key) + "\n").getBytes(StandardCharsets.UTF_8));
            }
        }

        ChatMessageStoreBackupModels.BackupMeta meta = new ChatMessageStoreBackupModels.BackupMeta(
                true,
                authoritative,
                migratedSha != null && !migratedSha.isEmpty(),
                schemaVer,
                storeVer,
                activeId == null ? "" : activeId,
                updatedAt,
                extraRoot,
                orderedKeys,
                ops.countListedConvs(),
                ops.countAllMessages(),
                orderedKeys.size()
        );
        return new ChatMessageStoreBackupModels.BackupMetaAndCharacters(meta, charLines);
    }

    static List<ChatMessageStoreBackupModels.BackupConversationRow> readBackupConversations(
            FakeChatMessageStoreOps ops
    ) {
        if (!ops.databaseExists()) {
            return Collections.emptyList();
        }
        ops.ensureOpen();
        List<FakeChatMessageStoreOps.ConvRow> sorted = new ArrayList<>(ops.convs.values());
        sorted.sort(Comparator.comparingInt(r -> r.sortOrder));
        List<ChatMessageStoreBackupModels.BackupConversationRow> out = new ArrayList<>(sorted.size());
        for (FakeChatMessageStoreOps.ConvRow r : sorted) {
            out.add(new ChatMessageStoreBackupModels.BackupConversationRow(
                    r.convId, r.inList, r.hasMessagesBucket, r.sortOrder, r.metaJson
            ));
        }
        return out;
    }

    static List<ChatMessageStoreBackupModels.BackupMessageRow> readBackupMessageBatch(
            FakeChatMessageStoreOps ops,
            String afterConvId,
            long afterSeq,
            int limit
    ) {
        if (!ops.databaseExists()) {
            return Collections.emptyList();
        }
        ops.ensureOpen();
        int clamped = Math.max(1, Math.min(1_000, limit));
        List<ChatMessageStoreBackupModels.BackupMessageRow> all = new ArrayList<>();
        List<String> sortedCids = new ArrayList<>(ops.msgsByConv.keySet());
        Collections.sort(sortedCids);
        for (String cid : sortedCids) {
            List<FakeChatMessageStoreOps.MsgRow> rows = new ArrayList<>(ops.msgsByConv.get(cid).values());
            rows.sort(Comparator.comparingLong(r -> r.seq));
            for (FakeChatMessageStoreOps.MsgRow m : rows) {
                if (afterConvId != null) {
                    int cmp = cid.compareTo(afterConvId);
                    if (cmp < 0 || (cmp == 0 && m.seq <= afterSeq)) {
                        continue;
                    }
                }
                all.add(new ChatMessageStoreBackupModels.BackupMessageRow(
                        cid, m.msgId, m.seq, m.role, m.createdAt, m.payloadJson
                ));
                if (all.size() >= clamped) {
                    return all;
                }
            }
        }
        return all;
    }

    /**
     * Pure-JVM {@link ChatMessageStoreBackupModels.StagedDbBuilder} backed by an in-memory
     * registry of {@link FakeChatMessageStoreOps} keyed by canonical staged DB file path.
     */
    static ChatMessageStoreBackupModels.StagedDbBuilder stagedBuilder(
            Map<String, FakeChatMessageStoreOps> dbRegistry
    ) {
        return (stagedDbFile, metaBytes, charsFile, convsFile, msgsFile) -> {
            ChatMessageBackupJsonlCodec.ParsedMeta meta = ChatMessageBackupJsonlCodec.parseMeta(metaBytes);
            FakeChatMessageStoreOps ops = new FakeChatMessageStoreOps();
            ops.ensureOpen();
            long nowMs = System.currentTimeMillis();

            ops.meta.put(ChatMessageSqlSchema.META_SCHEMA_VERSION, String.valueOf(ChatMessageStoreCodec.SCHEMA_VERSION));
            ops.meta.put(ChatMessageSqlSchema.META_STORE_VERSION, String.valueOf(meta.storeVersion()));
            ops.meta.put(ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                    ChatMessageStoreCodec.encodeJsonString(meta.activeConversationId()));
            ops.meta.put(ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(meta.storeUpdatedAt()));
            ops.meta.put(ChatMessageSqlSchema.META_EXTRA_ROOT_JSON, meta.extraRootJson());

            List<String> actualOrder = ChatMessageBackupJsonlCodec.streamCharacters(
                    charsFile,
                    meta.declaredCharacterOrder(),
                    (keyId, canonicalJson) -> ops.meta.put(ChatMessageSqlSchema.META_CHAR_PREFIX + keyId, canonicalJson)
            );
            ops.meta.put(ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON,
                    ChatMessageStoreCodec.encodeCanonicalJson(new JSONArray(actualOrder)));

            Set<String> knownConvIds = new HashSet<>();
            int[] convCounts = new int[2];
            ChatMessageBackupJsonlCodec.streamConversations(
                    convsFile,
                    (convId, metaDict, sortOrder, inList, hasBucket) -> {
                        FakeChatMessageStoreMetaHelper.upsertConv(ops, metaDict, sortOrder, inList, hasBucket, nowMs);
                        knownConvIds.add(convId);
                        convCounts[1]++;
                        if (inList) {
                            convCounts[0]++;
                        }
                    }
            );

            Map<String, ConvAgg> aggByConv = new HashMap<>();
            int[] msgCountBox = new int[1];
            ChatMessageBackupJsonlCodec.streamMessages(
                    msgsFile,
                    (convId, msgId, seq, role, createdAt, payloadJson) -> {
                        if (knownConvIds.add(convId)) {
                            JSONObject stub = new JSONObject()
                                    .put("id", convId)
                                    .put("type", "private")
                                    .put("mode", "companion")
                                    .put("title", "")
                                    .put("createdAt", nowMs)
                                    .put("updatedAt", nowMs);
                            FakeChatMessageStoreMetaHelper.upsertConv(ops, stub, ops.convs.size(), false, true, nowMs);
                            convCounts[1]++;
                        }
                        Map<String, FakeChatMessageStoreOps.MsgRow> bucket =
                                ops.msgsByConv.computeIfAbsent(convId, k -> new LinkedHashMap<>());
                        bucket.put(msgId, new FakeChatMessageStoreOps.MsgRow(msgId, seq, role, createdAt, payloadJson));
                        ConvAgg agg = aggByConv.computeIfAbsent(convId, k -> new ConvAgg());
                        agg.count++;
                        if (createdAt > agg.maxCreated) {
                            agg.maxCreated = createdAt;
                        }
                        if (seq > agg.maxSeq) {
                            agg.maxSeq = seq;
                        }
                        msgCountBox[0]++;
                    }
            );
            for (Map.Entry<String, ConvAgg> e : aggByConv.entrySet()) {
                FakeChatMessageStoreOps.ConvRow row = ops.convs.get(e.getKey());
                if (row != null) {
                    row.messageCount = e.getValue().count;
                    row.lastMessageAt = e.getValue().maxCreated;
                    row.lastSeq = e.getValue().maxSeq;
                }
            }

            ops.meta.put(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1");
            ops.meta.put(ChatMessageSqlSchema.META_MIGRATED_AT,
                    ChatMessageStoreCodec.encodeJsonString(UnifiedMemoryWalPolicy.isoNow()));
            ops.runCheckpoint(UnifiedMemoryWalPolicy.Mode.TRUNCATE, false);
            ops.closeDatabase();

            // Write marker file so stagedDbFile.isFile() mirrors production chat-store.sqlite3.
            Files.write(stagedDbFile.toPath(), "fake-sqlite-staged".getBytes(StandardCharsets.UTF_8));
            dbRegistry.put(stagedDbFile.getCanonicalPath(), ops);
            return new ChatMessageStoreBackupModels.BackupImportCounts(
                    actualOrder.size(), convCounts[0], convCounts[1], msgCountBox[0]
            );
        };
    }
}

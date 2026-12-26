package com.qiban.companion;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) streaming JSONL parser for v2 {@code chat-store/*} import and
 * legacy {@code fritia_next_chat_store} fallback exporter (100% aligned with iOS 2-4A §2.2.D).
 */
final class ChatMessageBackupJsonlCodec {
    private ChatMessageBackupJsonlCodec() {}

    record ParsedMeta(
            int storeVersion,
            String activeConversationId,
            long storeUpdatedAt,
            String extraRootJson,
            List<String> declaredCharacterOrder
    ) {}

    @FunctionalInterface
    interface CharacterSink {
        void onCharacter(String keyId, String canonicalJson) throws Exception;
    }

    @FunctionalInterface
    interface ConversationSink {
        void onConversation(
                String convId,
                JSONObject metaDict,
                int sortOrder,
                boolean inList,
                boolean hasMessagesBucket
        ) throws Exception;
    }

    @FunctionalInterface
    interface MessageSink {
        void onMessage(
                String convId,
                String msgId,
                long seq,
                String role,
                long createdAt,
                String payloadJson
        ) throws Exception;
    }

    static ParsedMeta parseMeta(byte[] metaBytes) throws ChatMessageStoreException {
        if (metaBytes == null || metaBytes.length == 0) {
            throw ChatMessageStoreException.invalidJson("chat-store/meta.json is empty");
        }
        JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(new String(metaBytes, StandardCharsets.UTF_8));
        if (obj == null) {
            throw ChatMessageStoreException.invalidJson("chat-store/meta.json must be a JSON object");
        }
        Integer storeVerObj = ChatMessageStoreCodec.extractInt(obj.opt("store_version"));
        int storeVer = storeVerObj == null ? 1 : storeVerObj;
        String activeRaw = ChatMessageStoreCodec.optStrictString(obj, "active_conversation_id");
        String activeConvId = activeRaw == null ? "" : activeRaw;
        Long updatedObj = ChatMessageStoreCodec.extractLong(obj.opt("store_updated_at"));
        long storeUpdatedAt = updatedObj == null ? 0L : updatedObj;

        String extraRootJson = "{}";
        Object rawExtra = obj.opt("extra_root_json");
        if (rawExtra instanceof String s && ChatMessageStoreCodec.decodeJsonObject(s) != null) {
            extraRootJson = s;
        } else if (rawExtra instanceof JSONObject extraObj) {
            extraRootJson = ChatMessageStoreCodec.encodeCanonicalJson(extraObj);
        }

        List<String> order = new ArrayList<>();
        JSONArray orderArr = obj.optJSONArray("character_order");
        if (orderArr != null) {
            for (int i = 0; i < orderArr.length(); i++) {
                Object elem = orderArr.opt(i);
                if (elem instanceof String s) {
                    order.add(s);
                }
            }
        }
        return new ParsedMeta(storeVer, activeConvId, storeUpdatedAt, extraRootJson, order);
    }

    static List<String> streamCharacters(
            File charactersFile,
            List<String> declaredOrder,
            CharacterSink sink
    ) throws Exception {
        List<String> actualOrder = new ArrayList<>();
        Set<String> seenKeys = new HashSet<>();
        List<String> order = declaredOrder == null ? Collections.emptyList() : declaredOrder;
        QibanBackupPolicy.forEachJsonLine(charactersFile, QibanBackupPolicy.MAX_JSON_LINE_BYTES, (idx, line) -> {
            JSONObject ch = ChatMessageStoreCodec.decodeJsonObject(line);
            if (ch == null) {
                throw ChatMessageStoreException.invalidPayload(
                        "characters.jsonl line " + (idx + 1) + " is not a JSON object"
                );
            }
            String hinted = idx < order.size() && order.get(idx) != null ? order.get(idx).trim() : "";
            String fallbackRaw = ChatMessageStoreCodec.optStrictString(ch, "id");
            String fallback = fallbackRaw == null ? "" : fallbackRaw.trim();
            String keyId = !hinted.isEmpty() ? hinted : (fallback.isEmpty() ? ("__idx_" + idx) : fallback);
            if (!seenKeys.add(keyId)) {
                keyId = keyId + "#dup" + idx;
                seenKeys.add(keyId);
            }
            sink.onCharacter(keyId, ChatMessageStoreCodec.encodeCanonicalJson(ch));
            actualOrder.add(keyId);
        });
        return actualOrder;
    }

    static void streamConversations(File conversationsFile, ConversationSink sink) throws Exception {
        QibanBackupPolicy.forEachJsonLine(conversationsFile, QibanBackupPolicy.MAX_JSON_LINE_BYTES, (idx, line) -> {
            JSONObject row = ChatMessageStoreCodec.decodeJsonObject(line);
            if (row == null) {
                throw ChatMessageStoreException.invalidPayload(
                        "conversations.jsonl line " + (idx + 1) + " is not a JSON object"
                );
            }
            String convId = ChatMessageStoreCodec.requireValidId(
                    ChatMessageStoreCodec.optStrictString(row, "conv_id"),
                    "conversations.jsonl line " + (idx + 1) + " conv_id"
            );
            Boolean inListBool = ChatMessageStoreCodec.extractBool(row.opt("in_list"));
            Integer inListInt = ChatMessageStoreCodec.extractInt(row.opt("in_list"));
            boolean inList = inListBool != null ? inListBool : (inListInt == null || inListInt != 0);

            Boolean hasBucketBool = ChatMessageStoreCodec.extractBool(row.opt("has_messages_bucket"));
            Integer hasBucketInt = ChatMessageStoreCodec.extractInt(row.opt("has_messages_bucket"));
            boolean hasBucket = hasBucketBool != null ? hasBucketBool : (hasBucketInt == null || hasBucketInt != 0);

            Integer sortObj = ChatMessageStoreCodec.extractInt(row.opt("sort_order"));
            int sortOrder = sortObj == null ? idx : sortObj;

            JSONObject metaDict = null;
            Object rawMeta = row.opt("meta_json");
            if (rawMeta instanceof String s) {
                metaDict = ChatMessageStoreCodec.decodeJsonObject(s);
            } else if (rawMeta instanceof JSONObject direct) {
                metaDict = FilesSupport.copy(direct);
            }
            if (metaDict == null) {
                throw ChatMessageStoreException.invalidPayload(
                        "conversations.jsonl line " + (idx + 1) + " has invalid meta_json"
                );
            }
            String metaId = ChatMessageStoreCodec.optStrictString(metaDict, "id");
            if (metaId == null || metaId.trim().isEmpty()) {
                metaDict.put("id", convId);
            }
            sink.onConversation(convId, metaDict, sortOrder, inList, hasBucket);
        });
    }

    static void streamMessages(File messagesFile, MessageSink sink) throws Exception {
        QibanBackupPolicy.forEachJsonLine(messagesFile, QibanBackupPolicy.MAX_JSON_LINE_BYTES, (idx, line) -> {
            JSONObject row = ChatMessageStoreCodec.decodeJsonObject(line);
            if (row == null) {
                throw ChatMessageStoreException.invalidPayload(
                        "messages.jsonl line " + (idx + 1) + " is not a JSON object"
                );
            }
            String convId = ChatMessageStoreCodec.requireValidId(
                    ChatMessageStoreCodec.optStrictString(row, "conv_id"),
                    "messages.jsonl line " + (idx + 1) + " conv_id"
            );
            String msgId = ChatMessageStoreCodec.requireValidId(
                    ChatMessageStoreCodec.optStrictString(row, "msg_id"),
                    "messages.jsonl line " + (idx + 1) + " msg_id"
            );
            Long seqObj = ChatMessageStoreCodec.extractLong(row.opt("seq"));
            if (seqObj == null || seqObj <= 0L) {
                throw ChatMessageStoreException.invalidPayload(
                        "messages.jsonl line " + (idx + 1) + " invalid seq"
                );
            }
            String rawRole = ChatMessageStoreCodec.optStrictString(row, "role");
            String role = (rawRole != null && !rawRole.isEmpty())
                    ? ChatMessageStoreCodec.truncate(rawRole, 32)
                    : "user";
            Long createdObj = ChatMessageStoreCodec.extractLong(row.opt("created_at"));
            long createdAt = createdObj == null ? 0L : createdObj;

            String payloadJson = null;
            Object rawPayload = row.opt("payload_json");
            if (rawPayload instanceof String s && ChatMessageStoreCodec.decodeJsonObject(s) != null) {
                payloadJson = s;
            } else if (rawPayload instanceof JSONObject direct) {
                payloadJson = ChatMessageStoreCodec.encodeCanonicalJson(direct);
            }
            if (payloadJson == null) {
                throw ChatMessageStoreException.invalidPayload(
                        "messages.jsonl line " + (idx + 1) + " invalid payload_json"
                );
            }
            sink.onMessage(convId, msgId, seqObj, role, createdAt, payloadJson);
        });
    }

    /**
     * Converts legacy {@code fritia_next_chat_store} JSON into the exact 4 frozen v2
     * {@code chat-store/*} ZIP entries when {@code chat-store.sqlite3} does not yet exist.
     */
    static ChatMessageStoreBackupModels.ChatStoreExportCounts writeLegacyFallbackChatStore(
            String rawJson,
            StreamingZipWriter writer,
            List<StreamingZipModels.WrittenEntry> writtenOut
    ) throws Exception {
        JSONObject root = ChatMessageStoreMigrator.parseSourceRoot(rawJson.getBytes(StandardCharsets.UTF_8));
        Integer storeVerObj = ChatMessageStoreCodec.extractInt(root.opt("version"));
        int storeVer = storeVerObj == null ? 1 : storeVerObj;
        String activeRaw = ChatMessageStoreCodec.optStrictString(root, "activeConversationId");
        String activeId = activeRaw == null ? "" : activeRaw;
        Long updatedObj = ChatMessageStoreCodec.extractLong(root.opt("updatedAt"));
        long storeUpdatedAt = updatedObj == null ? 0L : updatedObj;

        JSONObject extraRoot = new JSONObject();
        for (String k : ChatMessageJsonCanonical.objectKeys(root)) {
            if (!ChatMessageStoreCodec.ROOT_KNOWN_KEYS.contains(k)) {
                extraRoot.put(k, root.opt(k));
            }
        }
        String extraRootJson = ChatMessageStoreCodec.encodeCanonicalJson(extraRoot);

        List<JSONObject> rawChars = ChatMessageJsonCanonical.parseObjectArray(root, "characters");
        List<String> charOrder = new ArrayList<>(rawChars.size());
        Set<String> seenChars = new HashSet<>();
        writer.beginEntry("chat-store/characters.jsonl", StreamingZipModels.CompressionMethod.DEFLATE);
        for (int idx = 0; idx < rawChars.size(); idx++) {
            JSONObject ch = rawChars.get(idx);
            String rawId = ChatMessageStoreCodec.optStrictString(ch, "id");
            String keyId = (rawId == null || rawId.trim().isEmpty()) ? ("__idx_" + idx) : rawId.trim();
            if (!seenChars.add(keyId)) {
                keyId = keyId + "#dup" + idx;
                seenChars.add(keyId);
            }
            charOrder.add(keyId);
            writer.appendUtf8(ChatMessageStoreCodec.encodeCanonicalJson(ch) + "\n");
        }
        writtenOut.add(writer.endEntry());

        ChatMessageStoreBackupModels.BackupMeta meta = new ChatMessageStoreBackupModels.BackupMeta(
                false, false, false, ChatMessageStoreCodec.SCHEMA_VERSION,
                storeVer, activeId, storeUpdatedAt, extraRootJson, charOrder, 0, 0, charOrder.size()
        );
        writtenOut.add(writer.writeEntry(
                "chat-store/meta.json",
                StreamingZipModels.CompressionMethod.DEFLATE,
                meta.toMetaJsonBytes()
        ));

        Map<String, List<JSONObject>> messagesMap = ChatMessageJsonCanonical.parseMessagesMap(root);
        List<JSONObject> rawConvs = ChatMessageJsonCanonical.parseObjectArray(root, "conversations");
        Set<String> listedIds = new HashSet<>();
        int listedCount = 0;
        int bucketCount = 0;
        writer.beginEntry("chat-store/conversations.jsonl", StreamingZipModels.CompressionMethod.DEFLATE);
        for (int idx = 0; idx < rawConvs.size(); idx++) {
            JSONObject conv = rawConvs.get(idx);
            String rawId = ChatMessageStoreCodec.optStrictString(conv, "id");
            String cid = rawId == null ? "" : rawId.trim();
            if (cid.isEmpty() || cid.length() > ChatMessageStoreCodec.MAX_ID_CHARS) {
                continue;
            }
            listedIds.add(cid);
            listedCount++;
            bucketCount++;
            ChatMessageStoreBackupModels.BackupConversationRow row =
                    new ChatMessageStoreBackupModels.BackupConversationRow(
                            cid, true, messagesMap.containsKey(cid), idx,
                            ChatMessageStoreCodec.encodeCanonicalJson(conv)
                    );
            writer.appendChunk(row.toJsonLineBytes());
        }
        List<String> orphans = new ArrayList<>();
        for (String cid : messagesMap.keySet()) {
            if (!listedIds.contains(cid)) {
                orphans.add(cid);
            }
        }
        Collections.sort(orphans);
        long nowMs = System.currentTimeMillis();
        for (int offset = 0; offset < orphans.size(); offset++) {
            String orphanId = orphans.get(offset);
            bucketCount++;
            JSONObject stub = new JSONObject()
                    .put("id", orphanId)
                    .put("type", "private")
                    .put("mode", "companion")
                    .put("title", "")
                    .put("createdAt", nowMs)
                    .put("updatedAt", nowMs);
            ChatMessageStoreBackupModels.BackupConversationRow row =
                    new ChatMessageStoreBackupModels.BackupConversationRow(
                            orphanId, false, true, listedCount + offset,
                            ChatMessageStoreCodec.encodeCanonicalJson(stub)
                    );
            writer.appendChunk(row.toJsonLineBytes());
        }
        writtenOut.add(writer.endEntry());

        int totalMessages = 0;
        List<String> sortedCids = new ArrayList<>(messagesMap.keySet());
        Collections.sort(sortedCids);
        writer.beginEntry("chat-store/messages.jsonl", StreamingZipModels.CompressionMethod.DEFLATE);
        for (String cid : sortedCids) {
            List<JSONObject> list = messagesMap.get(cid);
            Set<String> seenMsgIds = new HashSet<>();
            for (int idx = 0; idx < list.size(); idx++) {
                JSONObject msg = list.get(idx);
                long seq = idx + 1L;
                String rawId = ChatMessageStoreCodec.optStrictString(msg, "id");
                String dbMsgId = (rawId == null || rawId.trim().isEmpty())
                        ? ("legacy_seq_" + seq) : rawId.trim();
                if (!seenMsgIds.add(dbMsgId)) {
                    dbMsgId = dbMsgId + "#dup" + seq;
                    seenMsgIds.add(dbMsgId);
                }
                String rawRole = ChatMessageStoreCodec.optStrictString(msg, "role");
                String role = (rawRole != null && !rawRole.isEmpty())
                        ? ChatMessageStoreCodec.truncate(rawRole, 32) : "user";
                Long createdObj = ChatMessageStoreCodec.extractLong(msg.opt("createdAt"));
                long createdAt = createdObj == null ? 0L : createdObj;
                ChatMessageStoreBackupModels.BackupMessageRow row =
                        new ChatMessageStoreBackupModels.BackupMessageRow(
                                cid, dbMsgId, seq, role, createdAt,
                                ChatMessageStoreCodec.encodeCanonicalJson(msg)
                        );
                writer.appendChunk(row.toJsonLineBytes());
                totalMessages++;
            }
        }
        writtenOut.add(writer.endEntry());

        return new ChatMessageStoreBackupModels.ChatStoreExportCounts(
                "legacy_json_fallback", charOrder.size(), listedCount, bucketCount, totalMessages
        );
    }
}

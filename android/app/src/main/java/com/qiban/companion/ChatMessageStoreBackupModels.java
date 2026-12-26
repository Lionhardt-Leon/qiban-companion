package com.qiban.companion;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) backup models and staging SPI for {@link ChatMessageStore}.
 * Field names and JSONL wire schemas are 100% aligned with iOS 2-4A §2.2.D.
 */
final class ChatMessageStoreBackupModels {
    private ChatMessageStoreBackupModels() {}

    record BackupMeta(
            boolean hasExistingStore,
            boolean sqliteAuthoritative,
            boolean migrated,
            int schemaVersion,
            int storeVersion,
            String activeConversationId,
            long storeUpdatedAt,
            String extraRootJson,
            List<String> characterOrder,
            int conversationCount,
            int messageCount,
            int characterCount
    ) {
        BackupMeta {
            activeConversationId = activeConversationId == null ? "" : activeConversationId;
            extraRootJson = (extraRootJson == null || extraRootJson.isEmpty()) ? "{}" : extraRootJson;
            characterOrder = characterOrder == null
                    ? Collections.emptyList()
                    : Collections.unmodifiableList(new ArrayList<>(characterOrder));
        }

        static BackupMeta empty() {
            return new BackupMeta(
                    false,
                    false,
                    false,
                    ChatMessageStoreCodec.SCHEMA_VERSION,
                    1,
                    "",
                    0L,
                    "{}",
                    Collections.emptyList(),
                    0,
                    0,
                    0
            );
        }

        boolean hasAuthoritativeOrPopulatedData() {
            return hasExistingStore
                    && (sqliteAuthoritative
                    || migrated
                    || conversationCount > 0
                    || messageCount > 0
                    || characterCount > 0);
        }

        byte[] toMetaJsonBytes() throws ChatMessageStoreException {
            try {
                JSONObject obj = new JSONObject()
                        .put("schema_version", schemaVersion)
                        .put("store_version", storeVersion)
                        .put("active_conversation_id", activeConversationId)
                        .put("store_updated_at", storeUpdatedAt)
                        .put("extra_root_json", extraRootJson)
                        .put("character_order", new JSONArray(characterOrder));
                return ChatMessageStoreCodec.encodeCanonicalJson(obj).getBytes(StandardCharsets.UTF_8);
            } catch (ChatMessageStoreException e) {
                throw e;
            } catch (Exception e) {
                throw ChatMessageStoreException.invalidPayload("encode chat-store/meta.json failed: " + e.getMessage());
            }
        }
    }

    record BackupMetaAndCharacters(
            BackupMeta meta,
            List<byte[]> characterLines
    ) {
        BackupMetaAndCharacters {
            meta = meta == null ? BackupMeta.empty() : meta;
            characterLines = characterLines == null
                    ? Collections.emptyList()
                    : Collections.unmodifiableList(new ArrayList<>(characterLines));
        }
    }

    record BackupConversationRow(
            String convId,
            boolean inList,
            boolean hasMessagesBucket,
            int sortOrder,
            String metaJson
    ) {
        byte[] toJsonLineBytes() throws ChatMessageStoreException {
            try {
                JSONObject obj = new JSONObject()
                        .put("conv_id", convId)
                        .put("in_list", inList)
                        .put("has_messages_bucket", hasMessagesBucket)
                        .put("sort_order", sortOrder)
                        .put("meta_json", metaJson == null ? "{}" : metaJson);
                String line = ChatMessageStoreCodec.encodeCanonicalJson(obj) + "\n";
                return line.getBytes(StandardCharsets.UTF_8);
            } catch (ChatMessageStoreException e) {
                throw e;
            } catch (Exception e) {
                throw ChatMessageStoreException.invalidPayload("encode conversation row failed: " + e.getMessage());
            }
        }
    }

    record BackupMessageRow(
            String convId,
            String msgId,
            long seq,
            String role,
            long createdAt,
            String payloadJson
    ) {
        byte[] toJsonLineBytes() throws ChatMessageStoreException {
            try {
                JSONObject obj = new JSONObject()
                        .put("conv_id", convId)
                        .put("msg_id", msgId)
                        .put("seq", seq)
                        .put("role", role == null || role.isEmpty() ? "user" : role)
                        .put("created_at", createdAt)
                        .put("payload_json", payloadJson == null ? "{}" : payloadJson);
                String line = ChatMessageStoreCodec.encodeCanonicalJson(obj) + "\n";
                return line.getBytes(StandardCharsets.UTF_8);
            } catch (ChatMessageStoreException e) {
                throw e;
            } catch (Exception e) {
                throw ChatMessageStoreException.invalidPayload("encode message row failed: " + e.getMessage());
            }
        }
    }

    record BackupImportCounts(
            int characters,
            int conversations,
            int conversationBuckets,
            int messages
    ) {}

    record ChatStoreExportCounts(
            String source,
            int characters,
            int conversations,
            int conversationBuckets,
            int messages
    ) {}

    /**
     * Pure-JVM SPI for building a clean, compacted, closed staged {@code chat-store.sqlite3}
     * from verified v2 {@code chat-store/*} JSONL files inside a new {@code storage-<uuid>} generation.
     */
    @FunctionalInterface
    interface StagedDbBuilder {
        BackupImportCounts buildStagedDatabase(
                File stagedDbFile,
                byte[] metaBytes,
                File charactersJsonl,
                File conversationsJsonl,
                File messagesJsonl
        ) throws Exception;
    }
}

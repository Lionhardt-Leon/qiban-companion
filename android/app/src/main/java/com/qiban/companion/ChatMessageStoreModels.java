package com.qiban.companion;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) immutable models and SPI contracts for ChatMessageStore.
 * 100% field-name aligned with iOS 2-3A ChatMessageStoreModels.swift.
 */
final class ChatMessageStoreModels {
    private ChatMessageStoreModels() {}

    /** Pure-JVM abstraction over chat-state key storage (backed by PackLibrary in production). */
    interface ChatStateSource {
        String readValue(String key);

        void deleteKey(String key) throws Exception;
    }

    record StoreMetrics(
            boolean exists,
            int schemaVersion,
            long dbBytes,
            long walBytes,
            long shmBytes,
            int conversationCount,
            int messageCount,
            int characterCount,
            boolean migrated,
            String migratedAt,
            String migratedFromJsonSha256,
            boolean sqliteAuthoritative
    ) {
        static StoreMetrics notExists() {
            return new StoreMetrics(
                    false,
                    ChatMessageStoreCodec.SCHEMA_VERSION,
                    0L,
                    0L,
                    0L,
                    0,
                    0,
                    0,
                    false,
                    null,
                    null,
                    false
            );
        }

        long totalBytes() {
            return Math.max(0L, dbBytes) + Math.max(0L, walBytes) + Math.max(0L, shmBytes);
        }

        JSONObject toJson(UnifiedMemoryWalPolicy.CheckpointResult lastCheckpoint) {
            long safeDb = Math.max(0L, dbBytes);
            long safeWal = Math.max(0L, walBytes);
            long safeShm = Math.max(0L, shmBytes);
            long total = safeDb + safeWal + safeShm;
            double ratio = safeDb > 0L
                    ? Math.round(((double) safeWal / (double) safeDb) * 100.0) / 100.0
                    : 0.0;
            JSONObject out = new JSONObject();
            try {
                out.put("supported", true);
                out.put("exists", exists);
                out.put("schemaVersion", schemaVersion);
                out.put("dbBytes", safeDb);
                out.put("walBytes", safeWal);
                out.put("shmBytes", safeShm);
                out.put("totalBytes", total);
                out.put("walToDbRatio", ratio);
                out.put("conversationCount", Math.max(0, conversationCount));
                out.put("messageCount", Math.max(0, messageCount));
                out.put("characterCount", Math.max(0, characterCount));
                out.put("migrated", migrated);
                out.put("sqliteAuthoritative", sqliteAuthoritative);
                if (migratedAt != null && !migratedAt.isEmpty()) {
                    out.put("migratedAt", migratedAt);
                }
                if (migratedFromJsonSha256 != null && !migratedFromJsonSha256.isEmpty()) {
                    out.put("migratedFromJsonSha256", migratedFromJsonSha256);
                }
                if (lastCheckpoint != null) {
                    out.put("lastCheckpoint", lastCheckpoint.toJson());
                }
            } catch (JSONException ignored) {
            }
            return out;
        }
    }

    record ConversationIndexRow(
            String convId,
            String type,
            String mode,
            String title,
            int unread,
            boolean pinned,
            int messageCount,
            long lastMessageAt,
            long lastSeq,
            String summaryUpToId,
            long summaryUpdatedAt,
            long updatedAt
    ) {
        JSONObject toJson() {
            JSONObject out = new JSONObject();
            try {
                out.put("convId", convId);
                out.put("type", type);
                out.put("mode", mode);
                out.put("title", title);
                out.put("unread", unread);
                out.put("pinned", pinned);
                out.put("messageCount", messageCount);
                out.put("lastMessageAt", lastMessageAt);
                out.put("lastSeq", lastSeq);
                out.put("summaryUpToId", summaryUpToId);
                out.put("summaryUpdatedAt", summaryUpdatedAt);
                out.put("updatedAt", updatedAt);
            } catch (JSONException ignored) {
            }
            return out;
        }
    }

    record PreparedMessage(
            String id,
            String role,
            long createdAt,
            String payloadJson
    ) {}

    record PreparedConversation(
            String convId,
            String convType,
            String mode,
            String title,
            int unreadCount,
            int pinned,
            String summaryUpToId,
            long summaryUpdatedAt,
            long createdAt,
            long updatedAt,
            String metaJson
    ) {}

    record UpsertResult(
            String convId,
            int upserted,
            int inserted,
            int updated,
            int messageCount,
            long lastSeq,
            Map<String, Long> seqs
    ) {
        UpsertResult {
            seqs = seqs == null
                    ? Collections.emptyMap()
                    : Collections.unmodifiableMap(new LinkedHashMap<>(seqs));
        }

        JSONObject toJson() {
            JSONObject out = new JSONObject();
            try {
                JSONObject seqObj = new JSONObject();
                for (Map.Entry<String, Long> e : seqs.entrySet()) {
                    seqObj.put(e.getKey(), e.getValue());
                }
                out.put("ok", true);
                out.put("convId", convId);
                out.put("upserted", upserted);
                out.put("inserted", inserted);
                out.put("updated", updated);
                out.put("messageCount", messageCount);
                out.put("lastSeq", lastSeq);
                out.put("seqs", seqObj);
            } catch (JSONException ignored) {
            }
            return out;
        }
    }

    record DeleteResult(
            String convId,
            int deleted,
            boolean cleared,
            boolean conversationDeleted,
            int messageCount
    ) {
        JSONObject toJson() {
            JSONObject out = new JSONObject();
            try {
                out.put("ok", true);
                out.put("convId", convId);
                out.put("deleted", deleted);
                out.put("cleared", cleared);
                out.put("conversationDeleted", conversationDeleted);
                out.put("messageCount", messageCount);
            } catch (JSONException ignored) {
            }
            return out;
        }
    }

    record MetaPatchResult(
            int conversationCount,
            int characterCount,
            String activeConversationId,
            long updatedAt
    ) {
        JSONObject toJson() {
            JSONObject out = new JSONObject();
            try {
                out.put("ok", true);
                out.put("conversationCount", conversationCount);
                out.put("characterCount", characterCount);
                out.put("activeConversationId", activeConversationId == null ? "" : activeConversationId);
                out.put("updatedAt", updatedAt);
            } catch (JSONException ignored) {
            }
            return out;
        }
    }

    enum MigrationStatus {
        MIGRATED("migrated"),
        ALREADY_MIGRATED("already_migrated"),
        NO_SOURCE("no_source");

        final String wireName;

        MigrationStatus(String wireName) {
            this.wireName = wireName;
        }
    }

    record MigrationResult(
            MigrationStatus status,
            boolean sourceFound,
            int sourceBytes,
            String sourceSha256,
            int conversationCount,
            int messageCount,
            int characterCount,
            boolean roundTripVerified
    ) {
        MigrationResult withRoundTripVerified(boolean verified) {
            return new MigrationResult(
                    status,
                    sourceFound,
                    sourceBytes,
                    sourceSha256,
                    conversationCount,
                    messageCount,
                    characterCount,
                    verified
            );
        }

        JSONObject toJson() {
            JSONObject out = new JSONObject();
            try {
                out.put("ok", true);
                out.put("status", status.wireName);
                out.put("sourceFound", sourceFound);
                out.put("sourceBytes", sourceBytes);
                out.put("sourceSha256", sourceSha256 == null ? "" : sourceSha256);
                out.put("conversationCount", conversationCount);
                out.put("messageCount", messageCount);
                out.put("characterCount", characterCount);
                out.put("roundTripVerified", roundTripVerified);
            } catch (JSONException ignored) {
            }
            return out;
        }
    }

    record LegacyMemoryAuditResult(
            boolean exists,
            int bytes,
            int legacyEntryCount,
            int coveredInStructuredCount,
            int uncoveredEntryCount,
            int unifiedIndexEntryCount,
            boolean safeToCleanup,
            String reason
    ) {
        JSONObject toJson() {
            JSONObject out = new JSONObject();
            try {
                out.put("exists", exists);
                out.put("bytes", bytes);
                out.put("legacyEntryCount", legacyEntryCount);
                out.put("coveredInStructuredCount", coveredInStructuredCount);
                out.put("uncoveredEntryCount", uncoveredEntryCount);
                out.put("unifiedIndexEntryCount", unifiedIndexEntryCount);
                out.put("safeToCleanup", safeToCleanup);
                out.put("reason", reason == null ? "" : reason);
            } catch (JSONException ignored) {
            }
            return out;
        }
    }

    record LegacyMemoryCleanupResult(
            boolean deleted,
            boolean dryRun,
            LegacyMemoryAuditResult audit,
            String reason
    ) {}
}

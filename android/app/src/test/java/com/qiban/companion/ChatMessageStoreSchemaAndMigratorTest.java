package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM (zero android.*) tests for ChatMessageSqlSchema DDL parity, strict codec/round-trip,
 * lossless migration with orphan/empty buckets, atomic rollback, and sqlite_authoritative="1" guard.
 */
public class ChatMessageStoreSchemaAndMigratorTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void schemaDdlAndParameterizedSqlMatchFrozenDualPlatformContract() {
        String joined = String.join("\n", ChatMessageSqlSchema.ALL_DDL_STATEMENTS);
        assertEquals(6, ChatMessageSqlSchema.ALL_DDL_STATEMENTS.size());
        assertTrue(joined.contains("CREATE TABLE IF NOT EXISTS chat_meta"));
        assertTrue(joined.contains("CREATE TABLE IF NOT EXISTS chat_conversations"));
        assertTrue(joined.contains("CREATE TABLE IF NOT EXISTS chat_messages"));
        assertTrue(joined.contains("idx_chat_conv_order"));
        assertTrue(joined.contains("idx_chat_messages_conv_seq"));
        assertTrue(joined.contains("idx_chat_messages_conv_created"));
        assertTrue(joined.contains("in_list INTEGER NOT NULL DEFAULT 1"));
        assertTrue(joined.contains("has_messages_bucket INTEGER NOT NULL DEFAULT 1"));
        assertTrue(joined.contains("sort_order INTEGER NOT NULL DEFAULT 0"));
        assertTrue(joined.contains("ON DELETE CASCADE"));
        assertEquals("PRAGMA journal_mode=WAL;", ChatMessageSqlSchema.PRAGMA_JOURNAL_WAL);
        assertEquals("PRAGMA synchronous=NORMAL;", ChatMessageSqlSchema.PRAGMA_SYNCHRONOUS_NORMAL);
        assertEquals("PRAGMA foreign_keys=ON;", ChatMessageSqlSchema.PRAGMA_FOREIGN_KEYS_ON);
        assertEquals("PRAGMA busy_timeout=250;",
                ChatMessageSqlSchema.pragmaBusyTimeout(UnifiedMemoryWalPolicy.DEFAULT_BUSY_TIMEOUT_MS));
        assertTrue(ChatMessageSqlSchema.SQL_PAGE_BEFORE_SEQ.contains("conv_id = ? AND seq < ?"));
        assertTrue(ChatMessageSqlSchema.SQL_META_UPSERT.contains("VALUES(?, ?, ?)"));
        assertEquals("sqlite_authoritative", ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE);
    }

    @Test
    public void codecDistinguishesBooleansFromNumbersAndComparesDeepJson() throws Exception {
        assertNull(ChatMessageStoreCodec.extractBool(0));
        assertNull(ChatMessageStoreCodec.extractBool(1));
        assertNull(ChatMessageStoreCodec.extractBool("true"));
        assertEquals(Boolean.TRUE, ChatMessageStoreCodec.extractBool(true));
        assertEquals(Boolean.FALSE, ChatMessageStoreCodec.extractBool(false));
        assertNull(ChatMessageStoreCodec.extractInt(true));
        assertNull(ChatMessageStoreCodec.extractLong(false));
        assertEquals(Long.valueOf(42L), ChatMessageStoreCodec.extractLong("42"));
        assertTrue(ChatMessageStoreCodec.isAuthoritativeFlag("1"));
        assertTrue(ChatMessageStoreCodec.isAuthoritativeFlag("\"1\""));
        assertFalse(ChatMessageStoreCodec.isAuthoritativeFlag("0"));
        assertFalse(ChatMessageStoreCodec.isAuthoritativeFlag(null));

        assertFalse("Bool true must never equal Int 1", ChatMessageStoreCodec.jsonValuesEqual(true, 1));
        assertFalse("Bool false must never equal Int 0", ChatMessageStoreCodec.jsonValuesEqual(false, 0));

        JSONObject a = new JSONObject("{\"b\":1,\"a\":true,\"nested\":{\"z\":false,\"y\":0}}");
        JSONObject b = new JSONObject("{\"nested\":{\"y\":0,\"z\":false},\"a\":true,\"b\":1}");
        JSONObject c = new JSONObject("{\"nested\":{\"y\":false,\"z\":0},\"a\":1,\"b\":true}");
        assertTrue(ChatMessageStoreCodec.jsonValuesEqual(a, b));
        assertFalse(ChatMessageStoreCodec.jsonValuesEqual(a, c));
        assertEquals(
                ChatMessageStoreCodec.encodeCanonicalJson(a),
                ChatMessageStoreCodec.encodeCanonicalJson(b)
        );
        assertEquals(64, ChatMessageStoreCodec.sha256HexUtf8("qiban-chat-store").length());
    }

    @Test
    public void losslessMigrationHandlesOrphanAndEmptyBucketsRoundTripsAndLeavesSourceUntouched() throws Exception {
        JSONObject legacy = buildRichLegacyStore("首版消息文本");
        String legacyText = ChatMessageStoreCodec.encodeCanonicalJson(legacy);
        File stateDir = folder.newFolder("chat-state");
        File envelopeFile = new File(stateDir, ChatMessageStoreCodec.sha256HexUtf8("fritia_next_chat_store") + ".json");
        String envelopeContent = new JSONObject()
                .put("key", "fritia_next_chat_store")
                .put("value", legacyText)
                .toString();
        Files.write(envelopeFile.toPath(), envelopeContent.getBytes(StandardCharsets.UTF_8));
        String sourceHashBefore = ChatMessageStoreCodec.sha256Hex(Files.readAllBytes(envelopeFile.toPath()));

        FakeChatMessageStoreOps fake = new FakeChatMessageStoreOps();
        AtomicLong clock = new AtomicLong(1_760_000_000_000L);
        try (ChatMessageStore store = new ChatMessageStore(
                null, fake, new UnifiedMemoryWalPolicy(), () -> false, clock::get, null, () -> stateDir)) {
            ChatMessageStoreModels.MigrationResult res = ChatMessageStoreMigrator.migrate(
                    store, null, null, envelopeFile, false, true
            );
            assertEquals(ChatMessageStoreModels.MigrationStatus.MIGRATED, res.status());
            assertTrue(res.sourceFound());
            assertEquals(3, res.conversationCount());
            assertEquals(4, res.messageCount());
            assertEquals(2, res.characterCount());
            assertTrue(res.roundTripVerified());

            // Verify source file on disk is 100% untouched (non-destructive).
            assertTrue(envelopeFile.isFile());
            assertEquals(sourceHashBefore, ChatMessageStoreCodec.sha256Hex(Files.readAllBytes(envelopeFile.toPath())));

            // Re-running with same source must idempotently skip.
            ChatMessageStoreModels.MigrationResult repeat = ChatMessageStoreMigrator.migrate(
                    store, null, null, envelopeFile, false, true
            );
            assertEquals(ChatMessageStoreModels.MigrationStatus.ALREADY_MIGRATED, repeat.status());
            assertTrue(repeat.roundTripVerified());

            // Exported legacy object must preserve orphan bucket, empty bucket, missing bucket, and extra keys.
            JSONObject exported = store.exportLegacyStoreObject();
            assertTrue(ChatMessageStoreMigrator.verifyRoundTripEquivalence(legacy, exported));
            JSONObject exportedMsgs = exported.getJSONObject("messages");
            assertTrue("Orphan bucket must survive round-trip", exportedMsgs.has("conv_orphan"));
            assertTrue("Empty bucket must survive round-trip", exportedMsgs.has("conv_empty"));
            assertEquals(0, exportedMsgs.getJSONArray("conv_empty").length());
            assertFalse("Conversation without messages bucket must remain absent", exportedMsgs.has("conv_no_bucket"));
            assertEquals("keep-me", exported.getString("customRootFlag"));
        }
    }

    @Test
    public void corruptJsonAndMidTransactionFailureRollbackAtomically() throws Exception {
        FakeChatMessageStoreOps fake = new FakeChatMessageStoreOps();
        AtomicLong clock = new AtomicLong(1_760_000_000_000L);
        Map<String, String> stateMap = new HashMap<>();
        JSONObject good = buildRichLegacyStore("稳定原始版本");
        stateMap.put(ChatMessageStoreMigrator.CHAT_STORE_KEY, good.toString());

        ChatMessageStoreModels.ChatStateSource source = mapSource(stateMap);
        try (ChatMessageStore store = new ChatMessageStore(
                null, fake, new UnifiedMemoryWalPolicy(), () -> false, clock::get, source, null)) {
            ChatMessageStoreModels.MigrationResult init = store.migrate(false, true);
            assertEquals(ChatMessageStoreModels.MigrationStatus.MIGRATED, init.status());
            assertEquals(4, init.messageCount());

            // 1. Truncated JSON fails with INVALID_JSON and leaves prior DB intact.
            stateMap.put(ChatMessageStoreMigrator.CHAT_STORE_KEY, "{\"version\":1,\"messages\":{\"c1\":[");
            try {
                store.migrate(true, false);
                fail("Expected INVALID_JSON");
            } catch (ChatMessageStoreException e) {
                assertEquals(ChatMessageStoreException.Kind.INVALID_JSON, e.kind());
            }
            assertEquals(4, store.statusMetrics().messageCount());

            // 2. Invalid message element type fails with INVALID_PAYLOAD and leaves prior DB intact.
            stateMap.put(ChatMessageStoreMigrator.CHAT_STORE_KEY,
                    "{\"version\":1,\"conversations\":[{\"id\":\"c1\"}],\"messages\":{\"c1\":[\"not-an-obj\"]}}");
            try {
                store.migrate(true, false);
                fail("Expected INVALID_PAYLOAD");
            } catch (ChatMessageStoreException e) {
                assertEquals(ChatMessageStoreException.Kind.INVALID_PAYLOAD, e.kind());
            }
            assertEquals(4, store.statusMetrics().messageCount());

            // 3. Simulated mid-transaction failure rolls back completely, preserving prior DB state.
            stateMap.put(ChatMessageStoreMigrator.CHAT_STORE_KEY, buildRichLegacyStore("新版本但写入失败").toString());
            fake.failNextImport.set(true);
            try {
                store.migrate(true, false);
                fail("Expected SQLITE_FAILURE rollback");
            } catch (ChatMessageStoreException e) {
                assertEquals(ChatMessageStoreException.Kind.SQLITE_FAILURE, e.kind());
            }
            JSONObject afterRollback = store.exportLegacyStoreObject();
            assertTrue("Prior DB state must survive rollback verbatim",
                    ChatMessageStoreMigrator.verifyRoundTripEquivalence(good, afterRollback));
        }
    }

    @Test
    public void sqliteAuthoritativeSentinelBlocksOverwriteOnChangedLegacyJsonUnlessForced() throws Exception {
        FakeChatMessageStoreOps fake = new FakeChatMessageStoreOps();
        AtomicLong clock = new AtomicLong(1_760_000_000_000L);
        Map<String, String> stateMap = new HashMap<>();
        stateMap.put(ChatMessageStoreMigrator.CHAT_STORE_KEY, buildRichLegacyStore("旧档 V1").toString());
        ChatMessageStoreModels.ChatStateSource source = mapSource(stateMap);

        try (ChatMessageStore store = new ChatMessageStore(
                null, fake, new UnifiedMemoryWalPolicy(), () -> false, clock::get, source, null)) {
            ChatMessageStoreModels.MigrationResult m1 = store.migrate(false, true);
            assertEquals(ChatMessageStoreModels.MigrationStatus.MIGRATED, m1.status());
            assertFalse("Migration alone must not flip sqlite_authoritative",
                    store.statusMetrics().sqliteAuthoritative());

            // Before any incremental SQLite write, updated JSON still syncs cleanly.
            stateMap.put(ChatMessageStoreMigrator.CHAT_STORE_KEY, buildRichLegacyStore("旧档 V2").toString());
            ChatMessageStoreModels.MigrationResult m2 = store.migrate(false, true);
            assertEquals(ChatMessageStoreModels.MigrationStatus.MIGRATED, m2.status());

            // Incremental write via messages/upsert marks sqlite_authoritative = "1".
            JSONObject upResp = store.handleLocalApi("api/chat-store/messages/upsert", new JSONObject()
                    .put("convId", "conv_1")
                    .put("message", new JSONObject()
                            .put("id", "m_sqlite_live")
                            .put("role", "assistant")
                            .put("text", "SQLite 权威新增消息")
                            .put("createdAt", 1_760_000_009_000L))
                    .toString());
            assertEquals(200, upResp.getInt("status"));
            assertTrue(store.statusMetrics().sqliteAuthoritative());
            assertEquals(5, store.statusMetrics().messageCount());

            // Now legacy JSON mutates to V3 with different SHA-256 and fewer messages.
            stateMap.put(ChatMessageStoreMigrator.CHAT_STORE_KEY, buildRichLegacyStore("陈旧覆盖尝试 V3").toString());

            // Non-forced migrate MUST skip unconditionally and NEVER overwrite SQLite!
            ChatMessageStoreModels.MigrationResult blocked = store.migrate(false, true);
            assertEquals(ChatMessageStoreModels.MigrationStatus.ALREADY_MIGRATED, blocked.status());
            assertEquals(5, blocked.messageCount());
            JSONObject page = store.fetchMessagesPage("conv_1", null, 20);
            assertTrue(page.toString().contains("SQLite 权威新增消息"));
            assertFalse(page.toString().contains("陈旧覆盖尝试 V3"));

            // Explicit force=true IS allowed to wipe and re-import V3 (resetting authoritative flag).
            ChatMessageStoreModels.MigrationResult forced = store.migrate(true, true);
            assertEquals(ChatMessageStoreModels.MigrationStatus.MIGRATED, forced.status());
            assertTrue(forced.roundTripVerified());
            assertEquals(4, forced.messageCount());
            assertFalse(store.statusMetrics().sqliteAuthoritative());
            JSONObject afterForce = store.fetchMessagesPage("conv_1", null, 20);
            assertTrue(afterForce.toString().contains("陈旧覆盖尝试 V3"));
            assertFalse(afterForce.toString().contains("SQLite 权威新增消息"));

            // Verify meta/patch and messages/delete also flip sqlite_authoritative = "1".
            store.handleLocalApi("api/chat-store/meta/patch", new JSONObject()
                    .put("activeConversationId", "conv_empty").toString());
            assertTrue(store.statusMetrics().sqliteAuthoritative());

            store.migrate(true, false);
            assertFalse(store.statusMetrics().sqliteAuthoritative());
            store.handleLocalApi("api/chat-store/messages/delete", new JSONObject()
                    .put("convId", "conv_1").put("msgId", "m1").toString());
            assertTrue(store.statusMetrics().sqliteAuthoritative());
        }
    }

    private static JSONObject buildRichLegacyStore(String markerText) throws Exception {
        return new JSONObject()
                .put("version", 2)
                .put("activeConversationId", "conv_1")
                .put("updatedAt", 1_760_000_005_000L)
                .put("customRootFlag", "keep-me")
                .put("characters", new JSONArray()
                        .put(new JSONObject().put("id", "char_enya").put("name", "恩雅").put("extraCardField", true))
                        .put(new JSONObject().put("id", "char_fenny").put("name", "芬妮").put("tier", 1)))
                .put("conversations", new JSONArray()
                        .put(new JSONObject().put("id", "conv_1").put("type", "private").put("mode", "companion")
                                .put("title", "恩雅").put("pinned", true).put("unread", 0)
                                .put("qibanStateCardEnabled", true).put("updatedAt", 1_760_000_005_000L))
                        .put(new JSONObject().put("id", "conv_empty").put("type", "private").put("mode", "assistant")
                                .put("title", "空桶会话").put("pinned", false).put("unread", 0))
                        .put(new JSONObject().put("id", "conv_no_bucket").put("type", "group").put("mode", "rpg")
                                .put("title", "无消息桶会话").put("qibanRpgMuteTts", false)))
                .put("messages", new JSONObject()
                        .put("conv_1", new JSONArray()
                                .put(new JSONObject().put("id", "m1").put("role", "user").put("text", markerText)
                                        .put("createdAt", 1_760_000_001_000L))
                                .put(new JSONObject().put("id", "m2").put("role", "assistant").put("text", "收到啦")
                                        .put("createdAt", 1_760_000_002_000L)
                                        .put("meta", new JSONObject().put("qibanRevision", 1).put("qibanProactive", false)))
                                .put(new JSONObject().put("id", "m2").put("role", "assistant").put("text", "重复ID保真")
                                        .put("createdAt", 1_760_000_003_000L)))
                        .put("conv_empty", new JSONArray())
                        .put("conv_orphan", new JSONArray()
                                .put(new JSONObject().put("id", "m_orp").put("role", "user").put("text", "孤儿桶消息")
                                        .put("createdAt", 1_760_000_004_000L))));
    }

    private static ChatMessageStoreModels.ChatStateSource mapSource(Map<String, String> map) {
        return new ChatMessageStoreModels.ChatStateSource() {
            @Override
            public String readValue(String key) {
                return map.get(key);
            }

            @Override
            public void deleteKey(String key) {
                map.remove(key);
            }
        };
    }
}

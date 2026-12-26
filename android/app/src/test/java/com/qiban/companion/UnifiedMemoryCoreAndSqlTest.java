package com.qiban.companion;

import static org.junit.Assert.*;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/**
 * Pure-JVM (zero android.*) unit tests for UnifiedMemoryCore, UnifiedMemoryTextRanker,
 * UnifiedMemorySqlBuilder, and UnifiedMemoryRebuildExtractor.
 */
public class UnifiedMemoryCoreAndSqlTest {
    @Test
    public void cjkTokenizationBigramsAndFtsSyntaxSanitization() {
        List<String> coffeeTokens = UnifiedMemoryTextRanker.tokenize("我最喜欢喝草莓拿铁咖啡！");
        assertTrue(coffeeTokens.contains("草莓"));
        assertTrue(coffeeTokens.contains("拿铁"));
        assertTrue(coffeeTokens.contains("咖啡"));

        List<String> cakeTokens = UnifiedMemoryTextRanker.tokenize("最喜欢的甜点是抹茶千层");
        assertTrue(cakeTokens.contains("抹茶"));
        assertTrue(cakeTokens.contains("千层"));

        List<String> swordTokens = UnifiedMemoryTextRanker.tokenize("青冥古剑诀可斩心魔");
        assertTrue(swordTokens.contains("青冥"));
        assertTrue(swordTokens.contains("剑诀"));

        // Malicious FTS5/FTS4 syntax operators and punctuation must be completely neutralized.
        List<String> qTokens = UnifiedMemoryTextRanker.queryTokens(
                "\"草莓\"* -拿铁 NEAR/3 AND OR NOT (咖啡) {title}:^2"
        );
        assertTrue(qTokens.contains("草莓"));
        assertTrue(qTokens.contains("拿铁"));
        assertTrue(qTokens.contains("咖啡"));
        assertFalse(qTokens.contains("and"));
        assertFalse(qTokens.contains("or"));
        assertFalse(qTokens.contains("not"));
        assertFalse(qTokens.contains("near"));

        String fts5Expr = UnifiedMemoryTextRanker.buildFts5MatchExpr(qTokens);
        assertTrue(fts5Expr.contains("\"草莓\"*"));
        assertTrue(fts5Expr.contains("\"拿铁\"*"));
        assertFalse(fts5Expr.contains("NEAR"));
        assertFalse(fts5Expr.contains("-"));

        String fts4Expr = UnifiedMemoryTextRanker.buildFts4MatchExpr(qTokens);
        assertTrue(fts4Expr.contains("草莓*"));
        assertFalse("FTS4 must not wrap prefix star outside quotes", fts4Expr.contains("\"*"));

        // Short 2-char ASCII gets exact match (no prefix star), 3+ char ASCII gets prefix star.
        List<String> asciiTokens = UnifiedMemoryTextRanker.queryTokens("ai coffee");
        assertEquals("\"ai\" OR \"coffee\"*", UnifiedMemoryTextRanker.buildFts5MatchExpr(asciiTokens));
        assertEquals("ai OR coffee*", UnifiedMemoryTextRanker.buildFts4MatchExpr(asciiTokens));

        // Stopword-only or single-char queries must yield empty queryTokens.
        assertTrue(UnifiedMemoryTextRanker.queryTokens("你好 什么 怎么 的 了 OR NOT *").isEmpty());
        assertEquals("100\\%\\_a\\\\b", UnifiedMemoryTextRanker.escapeLikePattern("100%_a\\b"));
    }

    @Test
    public void rankingAppliesBm25CoverageRecencyImportanceAndDedupAcrossEngines() {
        long now = 1_800_000_000L;
        List<String> qTokens = UnifiedMemoryTextRanker.queryTokens("草莓拿铁咖啡");
        assertFalse(qTokens.isEmpty());

        UnifiedMemoryCore.PreparedItem p1 = UnifiedMemoryCore.prepareItem(
                "m1", "enya", "private", "memory", "用户最喜欢喝冰美式和草莓拿铁咖啡", 1.5, now - 3600, now);
        UnifiedMemoryCore.PreparedItem p2 = UnifiedMemoryCore.prepareItem(
                "m2", "enya", "private", "diary", "很久以前提到过普通拿铁咖啡", 0.6, now - 86_400L * 180L, now);
        UnifiedMemoryCore.PreparedItem p3Dup = UnifiedMemoryCore.prepareItem(
                "m3", "enya", "private", "memory", "  用户最喜欢喝冰美式和草莓拿铁咖啡 ", 1.2, now - 7200, now);
        UnifiedMemoryCore.PreparedItem pNoise = UnifiedMemoryCore.prepareItem(
                "m4", "enya", "private", "chat", "关于咖啡馆的随笔", 0.5, now - 86_400L * 60L, now);
        assertNotNull(p1);
        assertNotNull(p2);
        assertNotNull(p3Dup);
        assertNotNull(pNoise);

        List<UnifiedMemoryCore.CandidateDoc> fts5Candidates = List.of(
                toCandidate(p1, 4.2),
                toCandidate(p2, 2.0),
                toCandidate(p3Dup, 3.8),
                toCandidate(pNoise, 0.2) // filtered by rawBM25 < 0.35 when totalDocs > 10
        );
        // Small corpus (totalDocs <= 10): keeps m1 > m2, deduplicates m3Dup, excludes low-coverage pNoise.
        List<UnifiedMemoryCore.MemoryRecord> smallCorpusHits =
                UnifiedMemoryTextRanker.rankCandidates(qTokens, fts5Candidates, 9, 5, now, true);
        assertEquals(2, smallCorpusHits.size());
        assertEquals("m1", smallCorpusHits.get(0).id());
        assertEquals("m2", smallCorpusHits.get(1).id());

        // Large corpus (totalDocs > 10): minScore (15% of top) and rawBM25 < 0.35 prune weak/stale tail.
        List<UnifiedMemoryCore.MemoryRecord> largeCorpusHits =
                UnifiedMemoryTextRanker.rankCandidates(qTokens, fts5Candidates, 25, 5, now, true);
        assertEquals(1, largeCorpusHits.size());
        assertEquals("m1", largeCorpusHits.get(0).id());

        // Fallback engines (FTS4 / LIKE with hasNativeBm25 == false) rank m1 > m2 and dedupe m3Dup cleanly.
        List<UnifiedMemoryCore.CandidateDoc> fallbackCandidates = List.of(
                toCandidate(p1, 0.0),
                toCandidate(p2, 0.0),
                toCandidate(p3Dup, 0.0)
        );
        List<UnifiedMemoryCore.MemoryRecord> fallbackHits =
                UnifiedMemoryTextRanker.rankCandidates(qTokens, fallbackCandidates, 9, 5, now, false);
        assertEquals(2, fallbackHits.size());
        assertEquals("m1", fallbackHits.get(0).id());
        assertEquals("m2", fallbackHits.get(1).id());
    }

    @Test
    public void sqlBuilderEnforcesScopeIsolationAndEngineSpecificDialects() {
        List<String> qTokens = UnifiedMemoryTextRanker.queryTokens("星辰秘钥");
        assertFalse(qTokens.isEmpty());

        // FTS5 private
        UnifiedMemorySqlBuilder.SqlQuery fts5Priv = UnifiedMemorySqlBuilder.buildSearchQuery(
                UnifiedMemoryCore.SearchEngine.FTS5, qTokens, "private", "qiban_enya");
        assertNotNull(fts5Priv);
        assertTrue(fts5Priv.sql().contains("bm25(memory_fts)"));
        assertTrue(fts5Priv.sql().contains("m.scope = 'private' AND m.persona_id = ?"));
        assertEquals(3, fts5Priv.args().length);
        assertEquals("enya", fts5Priv.args()[1]);
        assertEquals("enya", fts5Priv.args()[2]);

        // FTS4 group (never calls bm25(), uses memory_fts4, isolates to global + group)
        UnifiedMemorySqlBuilder.SqlQuery fts4Group = UnifiedMemorySqlBuilder.buildSearchQuery(
                UnifiedMemoryCore.SearchEngine.FTS4, qTokens, "group:room1", "enya");
        assertNotNull(fts4Group);
        assertFalse(fts4Group.sql().contains("bm25("));
        assertTrue(fts4Group.sql().contains("memory_fts4 MATCH ?"));
        assertTrue(fts4Group.sql().contains("(m.scope = 'global' OR m.scope = ?)"));
        assertEquals("group:room1", fts4Group.args()[1]);

        // LIKE rpg (strictly m.scope = ?, never leaks global/private/group, escapes LIKE wildcards)
        UnifiedMemorySqlBuilder.SqlQuery likeRpg = UnifiedMemorySqlBuilder.buildSearchQuery(
                UnifiedMemoryCore.SearchEngine.LIKE, qTokens, "rpg:camp_a", "enya");
        assertNotNull(likeRpg);
        assertTrue(likeRpg.sql().contains("memory_tokens"));
        assertTrue(likeRpg.sql().contains("ESCAPE '\\'"));
        assertTrue(likeRpg.sql().contains("AND m.scope = ?"));
        assertEquals("rpg:camp_a", likeRpg.args()[likeRpg.args().length - 1]);

        // Structured chat replacement preserves chat:rol_* across all 3 engines.
        for (UnifiedMemoryCore.SearchEngine engine : List.of(
                UnifiedMemoryCore.SearchEngine.FTS5,
                UnifiedMemoryCore.SearchEngine.FTS4,
                UnifiedMemoryCore.SearchEngine.LIKE)) {
            String delSql = UnifiedMemorySqlBuilder.deleteChatStructuredIndexSql(engine);
            assertTrue(delSql.contains("NOT LIKE 'chat:rol\\_%' ESCAPE '\\'"));
            assertTrue(delSql.contains(UnifiedMemorySqlBuilder.indexTableName(engine)));
        }

        // RPG item preparation enforces prefix, empty persona, source="rpg", clamped importance.
        UnifiedMemoryCore.PreparedItem rpgItem = UnifiedMemoryCore.prepareItem(
                "kb1", "enya", "rpg:camp_a", "chat", "星塔核心资料", 99.0, 0L, 1_800_000_000L);
        assertNotNull(rpgItem);
        assertEquals("rpg:camp_a:kb1", rpgItem.id());
        assertEquals("", rpgItem.personaID());
        assertEquals("rpg:camp_a", rpgItem.scope());
        assertEquals("rpg", rpgItem.source());
        assertEquals(5.0, rpgItem.importance(), 0.001);
        assertEquals(1_800_000_000L, rpgItem.createdAt());
        assertEquals("private", UnifiedMemoryCore.normalizeScope("rpg:"));
        assertFalse(UnifiedMemoryCore.isValidDeletableRpgScope("private"));
        assertTrue(UnifiedMemoryCore.isValidDeletableRpgScope("rpg:camp_a"));
    }

    @Test
    public void rebuildExtractorAlignsArchiveSwiftTimestampsStructuredMemoryAndRpg() throws Exception {
        long nowSec = 1_800_000_000L;
        double swiftTs = nowSec - UnifiedMemoryCore.SWIFT_REFERENCE_EPOCH_OFFSET_SEC;

        JSONObject archive = new JSONObject()
                .put("personaSessionKey", "card-enya")
                .put("memories", "最喜欢的甜点是抹茶千层\n周末喜欢听雨声")
                .put("diary", new JSONArray().put(new JSONObject()
                        .put("id", "d1")
                        .put("text", "今天一起去了樱花公园散步")
                        .put("createdAt", swiftTs)))
                .put("personaConversations", new JSONObject().put("card-fenny", new JSONObject()
                        .put("memories", "芬妮喜欢热可可")
                        .put("diary", new JSONArray())))
                .put("conversationSessions", new JSONArray().put(new JSONObject()
                        .put("id", "sess1")
                        .put("personaKey", "card-enya")))
                .put("sessionHistories", new JSONObject().put("sess1", new JSONObject()
                        .put("memories", "旧会话回忆：天台烟花")
                        .put("diary", new JSONArray())));

        String structuredJson = new JSONArray()
                .put(new JSONObject()
                        .put("id", "s1").put("title", "咖啡口味").put("content", "平时只喝无糖黑咖啡")
                        .put("scope", "qiban_card-enya").put("weight", 80).put("enabled", true).put("createdAt", 1_790_000_000_000L))
                .put(new JSONObject()
                        .put("id", "s2").put("title", "全局称呼").put("content", "大家都称呼对方为分析员")
                        .put("scope", "global").put("weight", 90).put("enabled", true).put("createdAt", 1_790_000_000_000L))
                .put(new JSONObject()
                        .put("id", "s_disabled").put("content", "已禁用条目")
                        .put("scope", "global").put("enabled", false))
                .put(new JSONObject()
                        .put("id", "s_rpg_leak").put("content", "不应混入结构化记忆的剧本项")
                        .put("scope", "rpg:camp1").put("enabled", true))
                .toString();

        String rpgJson = new JSONObject()
                .put("campaigns", new JSONObject().put("camp_rebuilt", new JSONObject()
                        .put("kbEntries", new JSONArray().put(new JSONObject()
                                .put("id", "k1").put("title", "古剑诀").put("content", "青冥古剑诀可斩心魔")
                                .put("weight", 90).put("enabled", true).put("updatedAt", 1_795_000_000_000L)))
                        .put("worldMemory", new JSONObject().put("chronicle", "初入青云山门"))))
                .put("slots", new JSONObject().put("slot1", new JSONObject()
                        .put("campaignId", "camp_rebuilt")
                        .put("worldMemory", new JSONObject().put("npcs", "剑阁长老苏清风"))))
                .toString();

        List<UnifiedMemoryCore.PreparedItem> items =
                UnifiedMemoryRebuildExtractor.extract(archive, structuredJson, rpgJson, nowSec);
        List<String> ids = new ArrayList<>();
        UnifiedMemoryCore.PreparedItem diaryItem = null;
        UnifiedMemoryCore.PreparedItem rpgKb = null;
        for (UnifiedMemoryCore.PreparedItem it : items) {
            ids.add(it.id());
            if ("diary:d1".equals(it.id())) {
                diaryItem = it;
            }
            if ("rpg:camp_rebuilt:kb_k1".equals(it.id())) {
                rpgKb = it;
            }
        }
        assertTrue(ids.contains("memory:card-enya:0"));
        assertTrue(ids.contains("memory:card-enya:1"));
        assertTrue(ids.contains("memory:card-fenny:0"));
        assertTrue(ids.contains("sess:sess1:memory:card-enya:0"));
        assertTrue(ids.contains("chat:s1"));
        assertTrue(ids.contains("chat:s2"));
        assertFalse(ids.contains("chat:s_disabled"));
        assertFalse(ids.contains("chat:s_rpg_leak"));
        assertTrue(ids.contains("rpg:camp_rebuilt:wm_camp_chronicle"));
        assertTrue(ids.contains("rpg:camp_rebuilt:wm_slot1_npcs"));

        assertNotNull(diaryItem);
        assertEquals("Swift Reference Date must convert to Unix epoch seconds", nowSec, diaryItem.createdAt());
        assertNotNull(rpgKb);
        assertEquals("rpg:camp_rebuilt", rpgKb.scope());
        assertEquals("rpg", rpgKb.source());
        assertEquals("", rpgKb.personaID());
        assertTrue(rpgKb.content().contains("古剑诀：青冥古剑诀可斩心魔"));
    }

    @Test
    public void assistantTagExtractorParsesActionsAndStripsEmo() {
        String raw = "[emo:happy]好的，我记下来啦！[act:log|作息|晚上十一点准备睡觉]"
                + "[act:remind|吃维生素|2026-12-26 09:00][act:event|海边散步|2026-12-26 17:30|90]";
        UnifiedMemoryCore.ParsedAssistantText parsed = UnifiedMemoryCore.extractAssistantTags(raw);
        assertEquals("好的，我记下来啦！", parsed.cleanText());
        assertEquals(3, parsed.actions().size());
        assertEquals("log", parsed.actions().get(0).kind());
        assertEquals("作息", parsed.actions().get(0).titleOrCategory());
        assertEquals("晚上十一点准备睡觉", parsed.actions().get(0).dateOrDetail());
        assertEquals("remind", parsed.actions().get(1).kind());
        assertEquals("event", parsed.actions().get(2).kind());
        assertEquals(90, parsed.actions().get(2).durationMinutes());
    }

    private static UnifiedMemoryCore.CandidateDoc toCandidate(UnifiedMemoryCore.PreparedItem p, double rawBm25) {
        return new UnifiedMemoryCore.CandidateDoc(
                new UnifiedMemoryCore.MemoryRecord(
                        p.id(), p.personaID(), p.scope(), p.source(), p.content(), p.importance(), p.createdAt()),
                rawBm25,
                p.tokensJoined()
        );
    }
}

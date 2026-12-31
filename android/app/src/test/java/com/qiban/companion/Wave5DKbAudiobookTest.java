package com.qiban.companion;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.file.Files;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public final class Wave5DKbAudiobookTest {
    private static final long NOW = 1_767_140_000_000L;

    private static File tempDir(String prefix) throws Exception {
        return Files.createTempDirectory(prefix).toFile();
    }

    private static JSONObject api(AssistantKbStore store, String route, JSONObject body) {
        return store.handleApi(AssistantKbModels.ROUTE_PREFIX + route, body.toString());
    }

    @Test
    public void searchSortChapterAscAndChapterDescOrderChaptersCorrectly() throws Exception {
        File dir = tempDir("w5d2-kb-sort");
        AssistantKbStore.InMemoryKbSearchIndex index = new AssistantKbStore.InMemoryKbSearchIndex();
        AssistantKbStore store = new AssistantKbStore(new File(dir, "folders"), index, new AtomicLong(NOW)::get);

        StringBuilder novel = new StringBuilder();
        for (int ch = 1; ch <= 100; ch++) {
            novel.append("第").append(ch).append("章 银帆纪事").append(ch).append("\n");
            if (ch == 2) {
                novel.append("少年在港口初次发现青铜星盘碎片。\n");
            } else if (ch == 15) {
                novel.append("旧书店主讲述青铜星盘起源，提到青铜星盘共有三枚。\n");
            } else if (ch == 90) {
                for (int r = 0; r < 10; r++) {
                    novel.append("终战前夕青铜星盘剧烈共鸣，青铜星盘照亮钟楼。");
                }
                novel.append("\n");
            } else {
                novel.append("潮声拍打灯塔与石阶，远洋商船缓缓入港。\n");
            }
            novel.append("\n");
        }

        JSONObject imp = api(store, "import", AssistantKbModels.json(
                "name", "银帆纪事",
                "filename", "silver.txt",
                "text", novel.toString()
        ));
        assertEquals(200, imp.getInt("status"));
        String folderId = imp.getJSONObject("body").getJSONObject("folder").getString("folderId");

        // Default relevance keeps backward-compatible ranking.
        JSONObject relRes = api(store, "search", AssistantKbModels.json(
                "folderId", folderId,
                "query", "青铜星盘",
                "limit", 10
        ));
        assertEquals(200, relRes.getInt("status"));
        assertEquals("relevance", relRes.getJSONObject("body").getString("sort"));

        // chapter_asc MUST place Chapter 2 before Chapter 15 and Chapter 90.
        JSONObject ascRes = api(store, "search", AssistantKbModels.json(
                "folderId", folderId,
                "query", "青铜星盘",
                "sort", "chapter_asc",
                "limit", 10
        ));
        assertEquals(200, ascRes.getInt("status"));
        JSONObject ascBody = ascRes.getJSONObject("body");
        assertEquals("chapter_asc", ascBody.getString("sort"));
        JSONArray ascHits = ascBody.getJSONArray("hits");
        assertEquals(3, ascHits.length());
        assertEquals(2, ascHits.getJSONObject(0).getInt("chapterIndex"));
        assertEquals(15, ascHits.getJSONObject(1).getInt("chapterIndex"));
        assertEquals(90, ascHits.getJSONObject(2).getInt("chapterIndex"));

        // chapter_desc MUST place Chapter 90 before Chapter 15 and Chapter 2.
        JSONObject descRes = api(store, "search", AssistantKbModels.json(
                "folderId", folderId,
                "query", "青铜星盘",
                "sort", "chapter_desc",
                "limit", 10
        ));
        assertEquals(200, descRes.getInt("status"));
        JSONObject descBody = descRes.getJSONObject("body");
        assertEquals("chapter_desc", descBody.getString("sort"));
        JSONArray descHits = descBody.getJSONArray("hits");
        assertEquals(3, descHits.length());
        assertEquals(90, descHits.getJSONObject(0).getInt("chapterIndex"));
        assertEquals(15, descHits.getJSONObject(1).getInt("chapterIndex"));
        assertEquals(2, descHits.getJSONObject(2).getInt("chapterIndex"));

        // Verify SQLite ORDER BY clauses for FTS5/FTS4/LIKE push chapter sort into SQL.
        assertTrue(AssistantKbQuerySupport.sqlOrderClause("fts5", AssistantKbQuerySupport.SearchSort.CHAPTER_ASC)
                .contains("d.chapter_index ASC"));
        assertTrue(AssistantKbQuerySupport.sqlOrderClause("fts5", AssistantKbQuerySupport.SearchSort.CHAPTER_DESC)
                .contains("d.chapter_index DESC"));
        assertTrue(AssistantKbQuerySupport.sqlOrderClause("fts5", AssistantKbQuerySupport.SearchSort.RELEVANCE)
                .contains("bm25(kb_chapters_fts)"));
    }

    @Test
    public void summaryAndArchiveMarkdownRelaxedReadLimitPreservesTailWhileChapterKeepsSafeWindow() throws Exception {
        File dir = tempDir("w5d2-kb-read");
        AssistantKbStore store = new AssistantKbStore(new File(dir, "folders"), null, new AtomicLong(NOW)::get);

        StringBuilder ch1 = new StringBuilder("第一章 超长原著分章\n");
        for (int i = 0; i < 900; i++) {
            ch1.append("原著正文段落测试内容。");
        }
        ch1.append("\n\n第二章 尾声\n简短尾声正文。");
        JSONObject imp = api(store, "import", AssistantKbModels.json(
                "name", "长卷测试",
                "filename", "book.txt",
                "text", ch1.toString()
        ));
        String folderId = imp.getJSONObject("body").getJSONObject("folder").getString("folderId");

        String tailMarker = "【全书终局人物归宿与伏笔闭环】";
        StringBuilder overview = new StringBuilder("# 分卷与分章梗概\n");
        for (int i = 0; i < 700; i++) {
            overview.append("分卷摘要与时间线线索记录。");
        }
        overview.append(tailMarker);
        String overviewStr = overview.toString();
        assertTrue(overviewStr.length() > 8_500 && overviewStr.length() < 12_000);

        assertEquals(200, api(store, "write-file", AssistantKbModels.json(
                "folderId", folderId,
                "path", AssistantKbModels.OVERVIEW_PATH,
                "content", overviewStr
        )).getInt("status"));

        StringBuilder archive = new StringBuilder("# 人物图谱\n");
        for (int i = 0; i < 840; i++) {
            archive.append("人物设定与关系脉络整理。");
        }
        archive.append(tailMarker);
        String archiveStr = archive.toString();
        assertTrue(archiveStr.length() > 9_500 && archiveStr.length() < 12_000);
        assertEquals(200, api(store, "write-file", AssistantKbModels.json(
                "folderId", folderId,
                "path", AssistantKbModels.CHARACTERS_PATH,
                "content", archiveStr
        )).getInt("status"));

        // Default read-range on 索引/*.md and 档案/*.md returns entire 6,000-12,000 char document without truncation.
        JSONObject readOv = api(store, "read-range", AssistantKbModels.json(
                "folderId", folderId,
                "path", AssistantKbModels.OVERVIEW_PATH
        )).getJSONObject("body");
        assertFalse(readOv.getBoolean("hasMore"));
        assertEquals(AssistantKbModels.charCount(overviewStr), readOv.getInt("totalChars"));
        assertTrue(readOv.getString("content").endsWith(tailMarker));

        JSONObject readArch = api(store, "read-range", AssistantKbModels.json(
                "folderId", folderId,
                "path", AssistantKbModels.CHARACTERS_PATH
        )).getJSONObject("body");
        assertFalse(readArch.getBoolean("hasMore"));
        assertEquals(AssistantKbModels.charCount(archiveStr), readArch.getInt("totalChars"));
        assertTrue(readArch.getString("content").endsWith(tailMarker));

        // Regular chapter keeps original 8,000-char safe window.
        JSONObject readCh = api(store, "read-range", AssistantKbModels.json(
                "folderId", folderId,
                "chapterIndex", 1
        )).getJSONObject("body");
        assertEquals(AssistantKbModels.DEFAULT_READ_LIMIT, readCh.getInt("limit"));
        assertTrue(readCh.getBoolean("hasMore"));
        assertEquals(AssistantKbModels.DEFAULT_READ_LIMIT, readCh.getInt("nextOffset"));
    }

    @Test
    public void audiobookSessionPolicyTransitionsPauseTimeoutAndRemoteScriptGuards() {
        assertTrue(KbAudiobookSessionPolicy.handlesCommand(KbAudiobookSessionPolicy.CMD_UPDATE));
        assertTrue(KbAudiobookSessionPolicy.handlesCommand(KbAudiobookSessionPolicy.CMD_CLEAR));
        assertFalse(KbAudiobookSessionPolicy.handlesCommand("unknownCmd"));

        assertEquals("togglePlayPause", KbAudiobookSessionPolicy.normalizeAction("PLAY_PAUSE"));
        assertEquals("next", KbAudiobookSessionPolicy.normalizeAction("skip_to_next"));
        assertEquals("previous", KbAudiobookSessionPolicy.normalizeAction("prev"));
        assertEquals("", KbAudiobookSessionPolicy.normalizeAction("alert(1)"));
        assertEquals(
                "window.QibanNative?.onAudiobookRemoteCommand?.(\"next\");",
                KbAudiobookSessionPolicy.buildRemoteCommandScript("next")
        );
        assertEquals("", KbAudiobookSessionPolicy.buildRemoteCommandScript("evil();"));

        KbAudiobookSessionPolicy policy = new KbAudiobookSessionPolicy();
        assertFalse(policy.isSessionActive());
        assertFalse(policy.isAudiobookPlaying());

        KbAudiobookSessionPolicy.Snapshot playing = policy.updateNowPlaying(AssistantKbModels.json(
                "bookTitle", "雪境编年史",
                "chapterTitle", "第 3 章 白塔钟声",
                "chapterIndex", 3,
                "chapterCount", 120,
                "isPlaying", true
        ), 10_000L);
        assertTrue(playing.active());
        assertTrue(playing.playing());
        assertEquals(1.0f, playing.playbackRate(), 0.001f);
        assertTrue(policy.isAudiobookPlaying());
        assertFalse(policy.isPauseTimeoutElapsed(100_000L, KbAudiobookSessionPolicy.DEFAULT_PAUSE_TIMEOUT_MS));

        // Pausing immediately drops isAudiobookPlaying and starts pause timeout tracking.
        KbAudiobookSessionPolicy.Snapshot paused = policy.updateNowPlaying(AssistantKbModels.json(
                "bookTitle", "雪境编年史",
                "chapterTitle", "第 3 章 白塔钟声",
                "chapterIndex", 3,
                "chapterCount", 120,
                "isPlaying", false
        ), 20_000L);
        assertTrue(paused.active());
        assertFalse(paused.playing());
        assertEquals(0.0f, paused.playbackRate(), 0.001f);
        assertFalse(policy.isAudiobookPlaying());
        assertFalse(policy.isPauseTimeoutElapsed(50_000L, KbAudiobookSessionPolicy.DEFAULT_PAUSE_TIMEOUT_MS));
        assertTrue(policy.isPauseTimeoutElapsed(80_000L, KbAudiobookSessionPolicy.DEFAULT_PAUSE_TIMEOUT_MS));

        // Clear immediately tears down active state and metadata.
        KbAudiobookSessionPolicy.Snapshot cleared = policy.clear("sleep_timer_expired");
        assertFalse(cleared.active());
        assertFalse(cleared.playing());
        assertEquals("", cleared.bookTitle());
        assertFalse(policy.isSessionActive());
        assertFalse(policy.isAudiobookPlaying());
    }
}

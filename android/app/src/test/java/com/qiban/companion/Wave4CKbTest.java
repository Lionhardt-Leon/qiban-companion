package com.qiban.companion;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public final class Wave4CKbTest {
    private static final long NOW = 1_767_000_000_000L;

    private static File tempDir(String prefix) throws Exception {
        return Files.createTempDirectory(prefix).toFile();
    }

    private static JSONObject api(AssistantKbStore store, String route, JSONObject body) {
        return store.handleApi(AssistantKbModels.ROUTE_PREFIX + route, body.toString());
    }

    @Test
    public void millionCharNovelSplitsUnder300MsAndNaturalBreakFallbacksWork() {
        StringBuilder novel = new StringBuilder(1_050_000);
        String para = "林渊站在古城墙上，远方云海翻涌，手中长剑发出微弱清鸣，心中暗自思量着接下来的每一步棋局。\n";
        int totalChapters = 250;
        for (int ch = 1; ch <= totalChapters; ch++) {
            novel.append("第").append(ch).append("章 苍穹剑影").append(ch).append("\n");
            for (int p = 0; p < 92; p++) {
                novel.append(para);
            }
            novel.append("\n");
        }
        String text = novel.toString();
        assertTrue("expected >= 1,000,000 chars, got " + text.length(), text.length() >= 1_000_000);

        // Warmup once for JIT fairness, then measure real split time.
        AssistantKbSplitter.splitText("第一章 测试\n正文内容\n第二章 测试二\n正文二", "warmup");
        long t0 = System.nanoTime();
        List<AssistantKbSplitter.SplitChapter> chapters = AssistantKbSplitter.splitText(text, "苍穹剑影");
        long elapsedMs = (System.nanoTime() - t0) / 1_000_000L;
        System.out.println("[Wave4CKbTest] 1M-char novel split: chars=" + text.length()
                + " chapters=" + chapters.size() + " elapsedMs=" + elapsedMs);
        assertEquals(totalChapters, chapters.size());
        assertTrue("1M-char split exceeded 300ms: " + elapsedMs + "ms", elapsedMs < 300L);
        assertEquals(0, chapters.get(0).offsetStart());
        assertEquals(chapters.get(0).offsetEnd(), chapters.get(1).offsetStart());
        assertTrue(chapters.get(0).path().startsWith("原著分章/0001_"));

        // Headingless > 4500 chars & single oversized chapter > 12000 chars fall back to ~3500-4800 chunks.
        StringBuilder flat = new StringBuilder();
        for (int i = 0; i < 300; i++) {
            flat.append("这是一段没有明显章节标题的长文档段落，用来测试自然段落断点切分逻辑。\n\n");
        }
        List<AssistantKbSplitter.SplitChapter> fallback = AssistantKbSplitter.splitText(flat.toString(), "无标题手稿");
        assertTrue(fallback.size() >= 2);
        for (AssistantKbSplitter.SplitChapter ch : fallback) {
            assertTrue("chunk too large: " + ch.charCount(), ch.charCount() <= 4_850);
        }

        // Single oversized chapter (> 12000 chars) also splits by natural breaks.
        StringBuilder oversized = new StringBuilder("第一章 超长章节\n");
        for (int i = 0; i < 400; i++) {
            oversized.append("超长章节测试段落内容，用于验证超过一万二千字时的自动分段逻辑。\n\n");
        }
        oversized.append("第二章 简短尾声\n全文完。");
        List<AssistantKbSplitter.SplitChapter> overSplit = AssistantKbSplitter.splitText(oversized.toString(), "超长测试");
        assertTrue("expected oversized chapter to split into >= 4 total chapters", overSplit.size() >= 4);
        assertEquals("第二章 简短尾声", overSplit.get(overSplit.size() - 1).title());
    }

    @Test
    public void encodingDetectionHandlesUtf8BomUtf16AndGb18030WithoutGarble() {
        String sample = "第一章 烟雨江南\n柳絮随风，灯火阑珊处传来一阵琵琶声。";
        byte[] utf8Bytes = sample.getBytes(StandardCharsets.UTF_8);
        byte[] utf8Bom = new byte[utf8Bytes.length + 3];
        utf8Bom[0] = (byte) 0xEF;
        utf8Bom[1] = (byte) 0xBB;
        utf8Bom[2] = (byte) 0xBF;
        System.arraycopy(utf8Bytes, 0, utf8Bom, 3, utf8Bytes.length);
        assertEquals(sample, AssistantKbZipSupport.decodeTextBytes(utf8Bom));
        assertEquals(sample, AssistantKbZipSupport.decodeTextBytes(utf8Bytes));

        byte[] utf16Body = sample.getBytes(StandardCharsets.UTF_16LE);
        byte[] utf16Bom = new byte[utf16Body.length + 2];
        utf16Bom[0] = (byte) 0xFF;
        utf16Bom[1] = (byte) 0xFE;
        System.arraycopy(utf16Body, 0, utf16Bom, 2, utf16Body.length);
        assertEquals(sample, AssistantKbZipSupport.decodeTextBytes(utf16Bom));

        byte[] gbkBytes = sample.getBytes(Charset.forName("GB18030"));
        assertEquals(sample, AssistantKbZipSupport.decodeTextBytes(gbkBytes));
    }

    @Test
    public void docxExtractionPreservesParagraphsTabsAndXmlEntities() throws Exception {
        File dir = tempDir("w4c-docx");
        File docx = new File(dir, "sample.docx");
        String xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                + "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">"
                + "<w:body>"
                + "<w:p><w:r><w:t>第一章 契约 &amp; 试炼</w:t></w:r></w:p>"
                + "<w:p><w:r><w:t>&lt;禁地&gt;内藏着&#x2605;密钥</w:t><w:tab/><w:t>&quot;天机&quot;</w:t>"
                + "<w:br/><w:t>第二行续文</w:t></w:r></w:p>"
                + "</w:body></w:document>";
        RawZipTestBuilder.writeRawZip(docx, List.of(
                RawZipTestBuilder.EntrySpec.store("word/", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate("word/document.xml", xml.getBytes(StandardCharsets.UTF_8), null)
        ));
        String extracted = AssistantKbZipSupport.extractDocx(docx);
        assertTrue(extracted.contains("第一章 契约 & 试炼\n"));
        assertTrue(extracted.contains("<禁地>内藏着★密钥\t\"天机\"\n第二行续文"));
    }

    @Test
    public void zipStreamingHandlesDirectoriesMacOsxNaturalSortNestedDocxAndUnsupported() throws Exception {
        File dir = tempDir("w4c-zip");
        File nestedDocx = new File(dir, "part10.docx");
        String docxXml = "<w:document><w:body><w:p><w:t>Chapter 10 Finale</w:t></w:p>"
                + "<w:p><w:t>星辉落幕于第十章。</w:t></w:p></w:body></w:document>";
        RawZipTestBuilder.writeRawZip(nestedDocx, List.of(
                RawZipTestBuilder.EntrySpec.deflate("word/document.xml", docxXml.getBytes(StandardCharsets.UTF_8), null)
        ));
        byte[] docxBytes = Files.readAllBytes(nestedDocx.toPath());
        File bundleZip = new File(dir, "bundle.zip");
        RawZipTestBuilder.writeRawZip(bundleZip, List.of(
                RawZipTestBuilder.EntrySpec.store("novel/", new byte[0], null),
                RawZipTestBuilder.EntrySpec.deflate("__MACOSX/._ch1.txt", "junk".getBytes(StandardCharsets.UTF_8), null),
                RawZipTestBuilder.EntrySpec.deflate("novel/._hidden.txt", "junk".getBytes(StandardCharsets.UTF_8), null),
                RawZipTestBuilder.EntrySpec.deflate("novel/part10.docx", docxBytes, null),
                RawZipTestBuilder.EntrySpec.deflate("novel/part2.txt", "第二章 旅途\n沿途风景如画。".getBytes(Charset.forName("GB18030")), null),
                RawZipTestBuilder.EntrySpec.deflate("novel/part1.txt", "第一章 启程\n少年背起行囊。".getBytes(StandardCharsets.UTF_8), null)
        ));
        AssistantKbStore store = new AssistantKbStore(
                new File(dir, "folders"), null, new AtomicLong(NOW)::get, List.of(dir));
        JSONObject res = api(store, "import", AssistantKbModels.json(
                "filename", "bundle.zip", "filePath", bundleZip.getAbsolutePath()
        ));
        assertEquals(200, res.getInt("status"));
        JSONArray chapters = res.getJSONObject("body").getJSONArray("chapters");
        assertEquals(3, chapters.length());
        assertEquals("第一章 启程", chapters.getJSONObject(0).getString("title"));
        assertEquals("第二章 旅途", chapters.getJSONObject(1).getString("title"));
        assertEquals("Chapter 10 Finale", chapters.getJSONObject(2).getString("title"));

        // Unsupported-only ZIP returns 400 UNSUPPORTED_FORMAT.
        File emptyZip = new File(dir, "imgs.zip");
        RawZipTestBuilder.writeRawZip(emptyZip, List.of(
                RawZipTestBuilder.EntrySpec.store("cover.png", new byte[] {1, 2, 3}, null)
        ));
        JSONObject unsupported = api(store, "import", AssistantKbModels.json(
                "filename", "imgs.zip", "filePath", emptyZip.getAbsolutePath()
        ));
        assertEquals(400, unsupported.getInt("status"));
        assertTrue(unsupported.getJSONObject("body").getBoolean("blocked"));
        assertEquals("UNSUPPORTED_FORMAT", unsupported.getJSONObject("body").getString("code"));
    }

    @Test
    public void securityGuardsBlockZipSlipSymlinkRatioBombAndTooManyFiles() throws Exception {
        File dir = tempDir("w4c-sec");
        AssistantKbStore store = new AssistantKbStore(
                new File(dir, "folders"), null, new AtomicLong(NOW)::get, List.of(dir));

        // 1. Zip Slip
        File slipZip = new File(dir, "slip.zip");
        RawZipTestBuilder.writeRawZip(slipZip, List.of(
                RawZipTestBuilder.EntrySpec.store("../evil.txt", "pwn".getBytes(StandardCharsets.UTF_8), null)
        ));
        JSONObject slipRes = api(store, "import", AssistantKbModels.json(
                "filename", "slip.zip", "filePath", slipZip.getAbsolutePath()
        ));
        assertEquals(400, slipRes.getInt("status"));
        assertEquals("ZIP_SLIP", slipRes.getJSONObject("body").getString("code"));

        // 2. Unix Symlink (0o120777)
        File symZip = new File(dir, "sym.zip");
        RawZipTestBuilder.writeRawZip(symZip, List.of(
                new RawZipTestBuilder.EntrySpec("link.txt", 0, "/etc/passwd".getBytes(StandardCharsets.UTF_8),
                        null, (0120777L << 16), -1L)
        ));
        JSONObject symRes = api(store, "import", AssistantKbModels.json(
                "filename", "sym.zip", "filePath", symZip.getAbsolutePath()
        ));
        assertEquals(400, symRes.getInt("status"));
        assertEquals("SYMLINK_REJECTED", symRes.getJSONObject("body").getString("code"));

        // 3. High-compression-ratio Zip Bomb (> 1 MiB, ratio > 100:1)
        File ratioBomb = new File(dir, "ratio-bomb.zip");
        byte[] zeros = new byte[1_500_000];
        RawZipTestBuilder.writeRawZip(ratioBomb, List.of(
                RawZipTestBuilder.EntrySpec.deflate("bomb.txt", zeros, null)
        ));
        JSONObject bombRes = api(store, "import", AssistantKbModels.json(
                "filename", "ratio-bomb.zip", "filePath", ratioBomb.getAbsolutePath()
        ));
        assertEquals(400, bombRes.getInt("status"));
        assertEquals("ZIP_BOMB", bombRes.getJSONObject("body").getString("code"));

        // 4. Too many files (> 1000)
        File manyZip = new File(dir, "many.zip");
        List<RawZipTestBuilder.EntrySpec> specs = new ArrayList<>(1_005);
        byte[] one = "a".getBytes(StandardCharsets.UTF_8);
        for (int i = 0; i < 1_005; i++) {
            specs.add(RawZipTestBuilder.EntrySpec.store("f" + i + ".txt", one, null));
        }
        RawZipTestBuilder.writeRawZip(manyZip, specs);
        JSONObject manyRes = api(store, "import", AssistantKbModels.json(
                "filename", "many.zip", "filePath", manyZip.getAbsolutePath()
        ));
        assertEquals(400, manyRes.getInt("status"));
        assertEquals("TOO_MANY_FILES", manyRes.getJSONObject("body").getString("code"));

        // 5. filePath outside allowed staging directory is blocked (PATH_TRAVERSAL),
        //    while file inside qiban-kb-import staging dir is accepted and auto-cleaned after import.
        File outsideDir = tempDir("w4c-outside");
        File secret = new File(outsideDir, "secret.txt");
        Files.write(secret.toPath(), "第一章 机密\n禁止读取外部文件。".getBytes(StandardCharsets.UTF_8));
        JSONObject escapeRes = api(store, "import", AssistantKbModels.json(
                "filename", "secret.txt", "filePath", secret.getAbsolutePath()
        ));
        assertEquals(400, escapeRes.getInt("status"));
        assertTrue(escapeRes.getJSONObject("body").getBoolean("blocked"));
        assertEquals("PATH_TRAVERSAL", escapeRes.getJSONObject("body").getString("code"));

        File stageDir = new File(dir, AssistantKbImportGuard.STAGING_DIR_NAME);
        Files.createDirectories(stageDir.toPath());
        File staged = new File(stageDir, "staged.txt");
        Files.write(staged.toPath(), "第一章 分片落盘\n大文件导入正文。".getBytes(StandardCharsets.UTF_8));
        AssistantKbStore stagedStore = new AssistantKbStore(
                new File(dir, "folders-staged"), null, new AtomicLong(NOW)::get, List.of(stageDir));
        JSONObject okStage = api(stagedStore, "import", AssistantKbModels.json(
                "filename", "staged.txt", "filePath", staged.getAbsolutePath()
        ));
        assertEquals(200, okStage.getInt("status"));
        assertFalse("staged temp file should be cleaned up after import", staged.exists());
    }

    @Test
    public void fullSevenRouteLifecycleGuardsMetaSyncSearchIsolationRebuildAndDelete() throws Exception {
        File dir = tempDir("w4c-e2e");
        AssistantKbStore.InMemoryKbSearchIndex index = new AssistantKbStore.InMemoryKbSearchIndex();
        AtomicLong clock = new AtomicLong(NOW);
        AssistantKbStore store = new AssistantKbStore(new File(dir, "folders"), index, clock::get);

        String bookA = "第一章 霜雪初降\n主角林墨在青云山巅拾获一块青铜残片。\n\n"
                + "第二章 幽冥秘境\n林墨带着青铜残片潜入幽冥秘境寻找古剑。\n\n"
                + "第三章 剑心觉醒\n古剑在密室中苏醒，照亮整座雪山。";
        String b64A = Base64.getEncoder().encodeToString(bookA.getBytes(StandardCharsets.UTF_8));
        JSONObject impA = api(store, "import", AssistantKbModels.json(
                "name", "青云剑录", "filename", "qingyun.txt", "contentBase64", b64A
        ));
        assertEquals(200, impA.getInt("status"));
        String folderA = impA.getJSONObject("body").getJSONObject("folder").getString("folderId");

        JSONObject impB = api(store, "import", AssistantKbModels.json(
                "name", "他山之石", "filename", "other.md",
                "text", "# 第一节 异域\n这里也有青铜残片，但属于另一个知识库。"
        ));
        String folderB = impB.getJSONObject("body").getJSONObject("folder").getString("folderId");

        // List & Tree
        assertEquals(2, api(store, "list", new JSONObject()).getJSONObject("body").getJSONArray("folders").length());
        JSONObject tree = api(store, "tree", AssistantKbModels.json("folderId", folderA)).getJSONObject("body");
        assertEquals(3, tree.getJSONObject("groups").getJSONArray("chapters").length());

        // read-range by chapterIndex + Unicode pagination + path traversal guard
        JSONObject r1 = api(store, "read-range", AssistantKbModels.json(
                "folderId", folderA, "chapterIndex", 2, "offset", 0, "limit", 10
        ));
        assertEquals(200, r1.getInt("status"));
        assertTrue(r1.getJSONObject("body").getBoolean("hasMore"));
        assertEquals(10, r1.getJSONObject("body").getInt("nextOffset"));
        assertEquals(2, r1.getJSONObject("body").getInt("chapterIndex"));

        JSONObject badRead = api(store, "read-range", AssistantKbModels.json(
                "folderId", folderA, "path", "../" + folderB + "/meta.json"
        ));
        assertEquals(400, badRead.getInt("status"));
        assertEquals("PATH_TRAVERSAL", badRead.getJSONObject("body").getString("code"));

        // write-file guards (read-only 原著分章 & traversal) + meta.json auto-sync
        String ch1Path = tree.getJSONObject("groups").getJSONArray("chapters").getJSONObject(0).getString("path");
        JSONObject roWrite = api(store, "write-file", AssistantKbModels.json(
                "folderId", folderA, "path", ch1Path, "content", "tamper"
        ));
        assertEquals(400, roWrite.getInt("status"));
        assertEquals("READ_ONLY_PATH", roWrite.getJSONObject("body").getString("code"));

        clock.addAndGet(5_000);
        assertEquals(200, api(store, "write-file", AssistantKbModels.json(
                "folderId", folderA, "path", "索引/.progress.json",
                "content", "{\"done\":2,\"total\":3,\"status\":\"running\"}"
        )).getInt("status"));
        assertEquals(200, api(store, "write-file", AssistantKbModels.json(
                "folderId", folderA, "path", "索引/分卷与分章梗概.md", "content", "# 总览\n青云山主线"
        )).getInt("status"));
        assertEquals(200, api(store, "write-file", AssistantKbModels.json(
                "folderId", folderA, "path", "档案/人物图谱与伏笔时间线.md", "content", "- 林墨：主角"
        )).getInt("status"));

        JSONObject refreshed = api(store, "tree", AssistantKbModels.json("folderId", folderA))
                .getJSONObject("body").getJSONObject("folder");
        assertEquals(2, refreshed.getInt("summaryDone"));
        assertEquals("running", refreshed.getString("summaryStatus"));
        assertTrue(refreshed.getBoolean("hasOverview"));
        assertTrue(refreshed.getBoolean("hasCharacters"));

        // Search with folder isolation + chapterFrom/chapterTo + auto-rebuild after index wipe
        index.deleteFolder(folderA);
        assertEquals(0, index.countFolder(folderA));
        JSONObject sRes = api(store, "search", AssistantKbModels.json(
                "folderId", folderA, "query", "青铜残片", "chapterFrom", 2, "chapterTo", 3, "limit", 5
        ));
        assertEquals(200, sRes.getInt("status"));
        JSONArray hits = sRes.getJSONObject("body").getJSONArray("hits");
        assertEquals(1, hits.length());
        assertEquals(2, hits.getJSONObject(0).getInt("chapterIndex"));
        assertTrue(hits.getJSONObject(0).getString("snippet").contains("**"));
        assertTrue(hits.getJSONObject(0).getInt("matchOffset") > 0);
        assertEquals(3, index.countFolder(folderA));

        // Delete cleans folder and index atomically
        JSONObject del = api(store, "delete", AssistantKbModels.json("folderId", folderA));
        assertEquals(200, del.getInt("status"));
        assertTrue(del.getJSONObject("body").getBoolean("deleted"));
        assertEquals(0, index.countFolder(folderA));
        assertEquals(404, api(store, "tree", AssistantKbModels.json("folderId", folderA)).getInt("status"));
    }
}

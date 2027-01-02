package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.zip.Deflater;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM (zero {@code android.*}) regression tests for VM Slice 3 (Office Assistant full link):
 * PDF mixed Flate/raw streams, corrupt FlateDecode handling, >1 MiB trailing /Encrypt & boundary
 * page counting, OfficeFileCatalogStore.rename rules, Android voice-note bridge fallback, and
 * UnifiedMemoryApiRouter assistant-scope isolation.
 */
public final class OfficeSlice3RegressionTest {
    @Rule
    public TemporaryFolder temp = new TemporaryFolder();

    private static byte[] zlibCompress(byte[] raw) {
        Deflater def = new Deflater();
        def.setInput(raw);
        def.finish();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[1024];
        while (!def.finished()) {
            int n = def.deflate(buf);
            if (n > 0) {
                out.write(buf, 0, n);
            }
        }
        def.end();
        return out.toByteArray();
    }

    private static void writeStreamObj(ByteArrayOutputStream out, int objId, byte[] body, boolean flate)
            throws IOException {
        String filter = flate ? " /Filter /FlateDecode" : "";
        String hdr = objId + " 0 obj\n<< /Length " + body.length + filter + " >>\nstream\n";
        out.write(hdr.getBytes(StandardCharsets.ISO_8859_1));
        out.write(body);
        out.write("\nendstream\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
    }

    @Test
    public void pdfExtractsTwoPagesWithFlateThenUncompressedStream() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write("%PDF-1.4\n".getBytes(StandardCharsets.ISO_8859_1));
        out.write("1 0 obj\n<< /Type /Page /Contents 2 0 R >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        writeStreamObj(out, 2, zlibCompress("BT (Page One Flate Text) Tj ET".getBytes(StandardCharsets.ISO_8859_1)), true);
        out.write("3 0 obj\n<< /Type /Page /Contents 4 0 R >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        writeStreamObj(out, 4, "BT (Page Two Raw Text) Tj ET".getBytes(StandardCharsets.ISO_8859_1), false);
        out.write("trailer\n<< /Root 1 0 R >>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1));

        OfflinePdfExtractor.ExtractionResult res = OfflinePdfExtractor.extract(out.toByteArray(), 20, 24_000);
        assertTrue(res.toJson().optBoolean("ok"));
        assertEquals(2, res.pageCount());
        assertEquals(2, res.extractedPages());
        assertFalse(res.corrupt());
        assertFalse(res.isScannedLikely());
        assertTrue(res.text().contains("Page One Flate Text"));
        assertTrue(res.text().contains("Page Two Raw Text"));
    }

    @Test
    public void pdfFlateDictWithDownstreamCommentPreservesFilter() throws Exception {
        byte[] compressed = zlibCompress("BT (Downstream Comment Safe) Tj ET".getBytes(StandardCharsets.ISO_8859_1));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write("%PDF-1.4\n".getBytes(StandardCharsets.ISO_8859_1));
        out.write("1 0 obj\n<< /Type /Page /Contents 2 0 R >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        String hdr = "2 0 obj\n<< /Length " + compressed.length
                + " /Filter /FlateDecode\n% downstream upstream stream marker in comment\n>>\nstream\n";
        out.write(hdr.getBytes(StandardCharsets.ISO_8859_1));
        out.write(compressed);
        out.write("\nendstream\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        out.write("trailer\n<< /Root 1 0 R >>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1));

        OfflinePdfExtractor.ExtractionResult res = OfflinePdfExtractor.extract(out.toByteArray(), 20, 24_000);
        assertTrue(res.toJson().optBoolean("ok"));
        assertFalse(res.corrupt());
        assertTrue(res.text().contains("Downstream Comment Safe"));
    }

    @Test
    public void pdfCorruptFlateStreamReturnsNotOkWithoutScannedFalsePositive() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write("%PDF-1.4\n".getBytes(StandardCharsets.ISO_8859_1));
        out.write("1 0 obj\n<< /Type /Page /Contents 2 0 R >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        byte[] garbage = new byte[] { 0x78, (byte) 0x9C, 0x01, 0x02, (byte) 0xFF, (byte) 0xFE, 0x55, 0x66 };
        writeStreamObj(out, 2, garbage, true);
        out.write("trailer\n<< /Root 1 0 R >>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1));

        byte[] pdfBytes = out.toByteArray();
        OfflinePdfExtractor.ExtractionResult res = OfflinePdfExtractor.extract(pdfBytes, 20, 24_000);
        assertTrue(res.corrupt());
        assertFalse(res.isScannedLikely());
        assertFalse(res.encrypted());
        JSONObject json = res.toJson();
        assertFalse(json.optBoolean("ok", true));
        assertTrue(json.optBoolean("corrupt"));
        assertFalse(json.optBoolean("isScannedLikely", true));
        assertEquals(OfflinePdfExtractor.CORRUPT_ERROR, json.optString("error"));

        try {
            OfflinePdfExtractor.extractForKnowledgeBase(pdfBytes);
            fail("Expected KbException for corrupt FlateDecode PDF");
        } catch (AssistantKbModels.KbException e) {
            assertEquals(OfflinePdfExtractor.CORRUPT_ERROR, e.getMessage());
        }
    }

    @Test
    public void pdfLargerThan1MiBDetectsTrailingEncryptAndCountsBoundaryPages() throws Exception {
        byte[] pad = ("% " + "A".repeat(1200) + "\n").getBytes(StandardCharsets.ISO_8859_1);
        int repeats = (1_150_000 / pad.length) + 1;

        // 1. >1 MiB PDF with trailing /Encrypt
        ByteArrayOutputStream encOut = new ByteArrayOutputStream();
        encOut.write("%PDF-1.4\n".getBytes(StandardCharsets.ISO_8859_1));
        encOut.write("1 0 obj\n<< /Type /Page /Contents 2 0 R >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        writeStreamObj(encOut, 2, "BT (Hidden) Tj ET".getBytes(StandardCharsets.ISO_8859_1), false);
        for (int i = 0; i < repeats; i++) {
            encOut.write(pad);
        }
        encOut.write("trailer\n<< /Root 1 0 R /Encrypt << /V 2 /R 3 >> >>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1));
        byte[] encPdf = encOut.toByteArray();
        assertTrue(encPdf.length > 1_048_576);
        OfflinePdfExtractor.ExtractionResult encRes = OfflinePdfExtractor.extract(encPdf, 20, 24_000);
        assertTrue(encRes.encrypted());
        assertFalse(encRes.toJson().optBoolean("ok", true));

        // 2. >1 MiB unencrypted PDF with 4 pages including one placed across 65,536-byte boundary
        ByteArrayOutputStream multiOut = new ByteArrayOutputStream();
        multiOut.write("%PDF-1.4\n".getBytes(StandardCharsets.ISO_8859_1));
        multiOut.write("1 0 obj\n<< /Type /Page >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        int prefixTarget = 65_536 - 11;
        while (multiOut.size() < prefixTarget) {
            int rem = prefixTarget - multiOut.size();
            if (rem >= 2) {
                int fill = Math.min(rem - 2, 1000);
                multiOut.write(("%" + "B".repeat(fill) + "\n").getBytes(StandardCharsets.ISO_8859_1));
            } else {
                multiOut.write('\n');
            }
        }
        multiOut.write("/Type /Page\n".getBytes(StandardCharsets.ISO_8859_1));
        multiOut.write("2 0 obj\n<< /Type /Pages /Count 4 >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        for (int i = 0; i < repeats; i++) {
            multiOut.write(pad);
        }
        multiOut.write("3 0 obj\n<< /Type /Page >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        multiOut.write("4 0 obj\n<< /Type /Page /Contents 5 0 R >>\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        writeStreamObj(multiOut, 5, "BT (Tail Page Text) Tj ET".getBytes(StandardCharsets.ISO_8859_1), false);
        multiOut.write("trailer\n<< /Root 2 0 R >>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1));

        byte[] multiPdf = multiOut.toByteArray();
        assertTrue(multiPdf.length > 1_048_576);
        OfflinePdfExtractor.ExtractionResult multiRes = OfflinePdfExtractor.extract(multiPdf, 20, 24_000);
        assertTrue(multiRes.toJson().optBoolean("ok"));
        assertFalse(multiRes.encrypted());
        assertEquals(4, multiRes.pageCount());
        assertTrue(multiRes.text().contains("Tail Page Text"));
    }

    @Test
    public void officeFileCatalogRenameRulesAndVoiceNoteUnsupportedBridge() throws Exception {
        File sandbox = temp.newFolder("s3-rename");
        File catalogDir = new File(sandbox, OfficeFileCatalogStore.DIRECTORY_NAME);
        AtomicLong clock = new AtomicLong(1_736_200_000_000L);
        OfficeFileCatalogStore store = new OfficeFileCatalogStore(catalogDir, () -> clock.addAndGet(1_000L));

        OfficeFileCatalogStore.SaveResult report = store.saveFile(
                "report.txt", null, "Q1 content", null, "c1", "汇报", "m1", "docgen", "");
        store.saveFile("other.txt", null, "Other content", null, "c1", "汇报", "m2", "docgen", "");

        OfficeFileCatalogPolicy.Entry renamed = store.rename(report.entry().id(), "summary.txt");
        assertEquals(report.entry().id(), renamed.id());
        assertEquals("summary.txt", renamed.fileName());
        assertEquals(report.entry().createdAt(), renamed.createdAt());
        assertEquals("Q1 content", store.readFile(report.entry().id()).text());
        assertFalse(new File(catalogDir, "report.txt").exists());

        OfficeFileCatalogPolicy.Entry autoExt = store.rename(report.entry().id(), "  weekly  ");
        assertEquals("weekly.txt", autoExt.fileName());

        OfficeFileCatalogPolicy.Entry same = store.rename(report.entry().id(), "weekly.txt");
        assertEquals("weekly.txt", same.fileName());

        assertThrows(IOException.class, () -> store.rename(report.entry().id(), "weekly.md"));
        assertThrows(IOException.class, () -> store.rename(report.entry().id(), "v1.2"));
        assertThrows(IOException.class, () -> store.rename(report.entry().id(), "../escape.txt"));
        assertThrows(IOException.class, () -> store.rename(report.entry().id(), "sub/bad.txt"));
        assertThrows(IOException.class, () -> store.rename(report.entry().id(), "win\\bad.txt"));
        assertThrows(IOException.class, () -> store.rename(report.entry().id(), "   "));
        assertThrows(IOException.class, () -> store.rename(report.entry().id(), "OTHER.TXT"));
        OfficeFileCatalogStore.SaveResult cfg = store.saveFile(
                "cfg.json", null, "{}", null, "c1", "配置", "m3", "docgen", "");
        assertThrows(IOException.class, () -> store.rename(cfg.entry().id(), "manifest.json"));
        assertThrows(IOException.class, () -> store.rename("missing-id", "abc.txt"));

        OfficeFileCatalogPolicy.Entry caseOnly = store.rename(report.entry().id(), "Weekly.TXT");
        assertEquals("Weekly.txt", caseOnly.fileName());
        assertEquals("Q1 content", store.readFile(report.entry().id()).text());

        assertTrue(AndroidOfficeInputBridge.handlesCommand("officeVoiceNoteStart"));
        assertTrue(AndroidOfficeInputBridge.handlesCommand("officeVoiceNoteStop"));
        JSONObject startReply = AndroidOfficeInputBridge.handleCommand("officeVoiceNoteStart", new JSONObject());
        assertFalse(startReply.optBoolean("ok", true));
        assertTrue(startReply.optBoolean("unsupported"));
        assertEquals("service-not-allowed", startReply.optString("code"));
        JSONObject stopReply = AndroidOfficeInputBridge.handleCommand("officeVoiceNoteStop", new JSONObject());
        assertFalse(stopReply.optBoolean("ok", true));
        assertTrue(stopReply.optBoolean("unsupported"));
    }

    @Test
    public void unifiedMemoryApiRouterRejectsAssistantScopeWith400() throws Exception {
        int[] writes = new int[4];
        UnifiedMemoryApiRouter.Backend backend = new UnifiedMemoryApiRouter.Backend() {
            @Override
            public int upsertBatch(List<UnifiedMemoryCore.PreparedItem> items) {
                writes[0] += items.size();
                return items.size();
            }

            @Override
            public boolean replaceChatStructured(List<UnifiedMemoryCore.PreparedItem> items) {
                writes[1] += items.size();
                return true;
            }

            @Override
            public int deleteBatch(List<String> ids) {
                return ids.size();
            }

            @Override
            public int deleteScope(String rpgScope) {
                writes[2]++;
                return 1;
            }

            @Override
            public List<UnifiedMemoryCore.MemoryRecord> search(
                    String q, String pid, String scope, int limit, long now) {
                writes[3]++;
                return List.of();
            }

            @Override
            public List<UnifiedMemoryCore.LifeLogRecord> recentLifeLogs(
                    String pid, int days, int limit, long now) {
                return List.of();
            }

            @Override
            public List<UnifiedMemoryCore.ProactiveRecord> popDueProactive(String pid, long now) {
                return List.of();
            }

            @Override
            public void enqueueLogLife(String id, String pid, String cat, String detail, long createdAt) {
            }
        };
        long now = 1_736_200_000L;

        UnifiedMemoryApiRouter.ApiResponse upsertSingle = UnifiedMemoryApiRouter.route(
                "api/memory/upsert",
                new JSONObject().put("id", "m1").put("content", "secret").put("scope", "assistant").toString(),
                backend,
                now
        );
        assertEquals(400, upsertSingle.status());

        JSONArray mixed = new JSONArray()
                .put(new JSONObject().put("id", "ok1").put("content", "hi").put("scope", "private"))
                .put(new JSONObject().put("id", "bad1").put("content", "no").put("scope", "  ASSISTANT  "));
        UnifiedMemoryApiRouter.ApiResponse upsertBatch = UnifiedMemoryApiRouter.route(
                "api/memory/upsert",
                new JSONObject().put("items", mixed).toString(),
                backend,
                now
        );
        assertEquals(400, upsertBatch.status());

        UnifiedMemoryApiRouter.ApiResponse replaceBad = UnifiedMemoryApiRouter.route(
                "api/memory/replace_chat",
                new JSONObject().put("items", new JSONArray()
                        .put(new JSONObject().put("id", "c1").put("content", "hello").put("scope", "assistant"))).toString(),
                backend,
                now
        );
        assertEquals(400, replaceBad.status());

        UnifiedMemoryApiRouter.ApiResponse delScopeBad = UnifiedMemoryApiRouter.route(
                "api/memory/delete_scope",
                new JSONObject().put("scope", "assistant").toString(),
                backend,
                now
        );
        assertEquals(400, delScopeBad.status());

        UnifiedMemoryApiRouter.ApiResponse searchBad = UnifiedMemoryApiRouter.route(
                "api/memory/search",
                new JSONObject().put("query", "secret").put("persona_id", "enya").put("scope", "assistant").toString(),
                backend,
                now
        );
        assertEquals(400, searchBad.status());
        assertArrayEquals(new int[] { 0, 0, 0, 0 }, writes);
    }
}

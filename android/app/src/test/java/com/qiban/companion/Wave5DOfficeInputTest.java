package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Base64;
import java.util.List;
import java.util.zip.Deflater;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public final class Wave5DOfficeInputTest {
    private static File tempDir(String tag) throws IOException {
        return Files.createTempDirectory("qiban-" + tag + "-").toFile();
    }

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

    private static byte[] buildMinimalPdf(
            List<String> pageStreams,
            boolean compressFlate,
            String cmapStream,
            boolean encrypted
    ) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write("%PDF-1.4\n".getBytes(StandardCharsets.ISO_8859_1));
        int objId = 1;
        for (int i = 0; i < pageStreams.size(); i++) {
            int pageId = objId++;
            int contentId = objId++;
            String pageObj = pageId + " 0 obj\n<< /Type /Page /Contents " + contentId + " 0 R >>\nendobj\n";
            out.write(pageObj.getBytes(StandardCharsets.ISO_8859_1));
            byte[] rawStream = pageStreams.get(i).getBytes(StandardCharsets.ISO_8859_1);
            byte[] body = compressFlate ? zlibCompress(rawStream) : rawStream;
            String filter = compressFlate ? " /Filter /FlateDecode" : "";
            String header = contentId + " 0 obj\n<< /Length " + body.length + filter + " >>\nstream\n";
            out.write(header.getBytes(StandardCharsets.ISO_8859_1));
            out.write(body);
            out.write("\nendstream\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        }
        if (cmapStream != null && !cmapStream.isEmpty()) {
            int cmapId = objId++;
            byte[] rawCmap = cmapStream.getBytes(StandardCharsets.ISO_8859_1);
            byte[] body = compressFlate ? zlibCompress(rawCmap) : rawCmap;
            String filter = compressFlate ? " /Filter /FlateDecode" : "";
            String header = cmapId + " 0 obj\n<< /Length " + body.length + filter + " >>\nstream\n";
            out.write(header.getBytes(StandardCharsets.ISO_8859_1));
            out.write(body);
            out.write("\nendstream\nendobj\n".getBytes(StandardCharsets.ISO_8859_1));
        }
        if (encrypted) {
            out.write("trailer\n<< /Root 1 0 R /Encrypt << /V 2 /R 3 >> >>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1));
        } else {
            out.write("trailer\n<< /Root 1 0 R >>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1));
        }
        return out.toByteArray();
    }

    @Test
    public void extractsPlainFlateDecodeAndCMapChinesePdfWithPageLimits() throws Exception {
        String cmap = "/CIDInit /ProcSet findresource begin\n"
                + "2 beginbfchar\n"
                + "<0001> <6816>\n"
                + "<0002> <4F34>\n"
                + "endbfchar\n";
        List<String> streams = List.of(
                "BT /F1 12 Tf (Qiban Wave 5D Revenue ) Tj [(2026) -240 (Report)] TJ T* <00010002> Tj ET",
                "BT /F1 12 Tf (Second Page Action Item) Tj ET"
        );
        byte[] flatePdf = buildMinimalPdf(streams, true, cmap, false);
        assertTrue(OfflinePdfExtractor.isValidPdfHeader(flatePdf));

        OfflinePdfExtractor.ExtractionResult full = OfflinePdfExtractor.extract(flatePdf, 1500, 120_000);
        assertEquals(2, full.pageCount());
        assertEquals(2, full.extractedPages());
        assertFalse(full.isScannedLikely());
        assertFalse(full.encrypted());
        assertFalse(full.truncated());
        assertTrue(full.text().contains("Qiban Wave 5D Revenue"));
        assertTrue(full.text().contains("2026 Report"));
        assertTrue(full.text().contains("栖伴"));
        assertTrue(full.text().contains("Second Page Action Item"));

        OfflinePdfExtractor.ExtractionResult capped = OfflinePdfExtractor.extract(flatePdf, 1, 120_000);
        assertEquals(1, capped.extractedPages());
        assertTrue(capped.truncated());
        assertFalse(capped.text().contains("Second Page"));
    }

    @Test
    public void handlesScannedEncryptedAndMalformedPdfsGracefully() throws Exception {
        byte[] scannedPdf = buildMinimalPdf(List.of("q 100 0 0 100 0 0 cm /Im0 Do Q"), false, null, false);
        OfflinePdfExtractor.ExtractionResult scanRes = OfflinePdfExtractor.extract(scannedPdf, 100, 24_000);
        assertTrue(scanRes.isScannedLikely());
        assertFalse(scanRes.encrypted());
        assertEquals("", scanRes.text());
        assertNotNull(scanRes.warning());

        byte[] encPdf = buildMinimalPdf(List.of("BT (Secret) Tj ET"), false, null, true);
        OfflinePdfExtractor.ExtractionResult encRes = OfflinePdfExtractor.extract(encPdf, 100, 24_000);
        assertTrue(encRes.encrypted());
        assertFalse(encRes.toJson().optBoolean("ok", true));

        try {
            OfflinePdfExtractor.extract("NOT_A_PDF".getBytes(StandardCharsets.UTF_8), 10, 1000);
            fail("Expected PdfExtractionException for invalid PDF bytes");
        } catch (OfflinePdfExtractor.PdfExtractionException e) {
            assertEquals("INVALID_PDF", e.code);
        }
    }

    @Test
    public void bridgeHandlesPdfExtractionAndGracefulAndroidOcrUnsupported() throws Exception {
        assertTrue(AndroidOfficeInputBridge.handlesCommand("officeExtractPdf"));
        assertTrue(AndroidOfficeInputBridge.handlesCommand("officeOcrImage"));
        assertTrue(AndroidOfficeInputBridge.handlesCommand("extractPdfText"));
        assertFalse(AndroidOfficeInputBridge.handlesCommand("unknownAction"));

        byte[] pdf = buildMinimalPdf(List.of("BT (Android Bridge Pure JVM PDF) Tj ET"), true, null, false);
        JSONObject req = new JSONObject()
                .put("dataBase64", Base64.getEncoder().encodeToString(pdf))
                .put("maxPages", 50)
                .put("maxChars", 24_000);
        JSONObject pdfRes = AndroidOfficeInputBridge.handleCommand("officeExtractPdf", req);
        assertTrue(pdfRes.optBoolean("ok"));
        assertTrue(pdfRes.optString("text").contains("Android Bridge Pure JVM PDF"));

        JSONObject ocrRes = AndroidOfficeInputBridge.handleCommand("officeOcrImage", new JSONObject());
        assertFalse(ocrRes.optBoolean("ok", true));
        assertTrue(ocrRes.optBoolean("unsupported"));
        assertEquals(AndroidOfficeInputBridge.OCR_UNSUPPORTED_REASON, ocrRes.optString("reason"));
    }

    @Test
    public void kbStoreAndLanTransferAllowValidPdfAndRejectFakeMagic() throws Exception {
        File root = tempDir("w5d1-kb-lan");
        byte[] pdfBytes = buildMinimalPdf(
                List.of(
                        "BT (Chapter 1 Blueprint) Tj T* (Offline PDF imported into folder knowledge base.) Tj ET",
                        "BT (Chapter 2 Summary) Tj T* (Zero third party native bloat verified.) Tj ET"
                ),
                true,
                null,
                false
        );
        File pdfFile = new File(root, "guide.pdf");
        Files.write(pdfFile.toPath(), pdfBytes);

        // 1. LAN target=kb allows .pdf <= 32 MiB and validates %PDF- magic header
        LanTransferPolicy.UploadSpec spec = LanTransferPolicy.validateUploadSpec("kb", "产品指南.pdf");
        assertEquals(LanTransferPolicy.Target.KB, spec.target());
        assertEquals("pdf", spec.ext());
        assertEquals(LanTransferPolicy.KB_MAX_BYTES, spec.maxBytes());
        LanTransferNetworkGuard.validateMagicBytes(pdfFile, LanTransferPolicy.Target.KB, "pdf");

        File fakePdf = new File(root, "fake.pdf");
        Files.write(fakePdf.toPath(), "NOT_PDF_MAGIC".getBytes(StandardCharsets.UTF_8));
        try {
            LanTransferNetworkGuard.validateMagicBytes(fakePdf, LanTransferPolicy.Target.KB, "pdf");
            fail("Expected invalid magic error for fake .pdf");
        } catch (LanTransferPolicy.TransferException e) {
            assertEquals("INVALID_MAGIC", e.code);
        }

        // 2. AssistantKbStore imports standalone .pdf and searches extracted chapters
        AssistantKbStore store = new AssistantKbStore(
                new File(root, "folders"),
                new AssistantKbStore.InMemoryKbSearchIndex(),
                () -> 1_735_600_000_000L,
                List.of(root)
        );
        JSONObject imp = store.importDocument(new JSONObject()
                .put("filename", "guide.pdf")
                .put("filePath", pdfFile.getAbsolutePath())
                .put("name", "离线PDF手册"));
        assertTrue(imp.optBoolean("ok"));
        JSONObject folder = imp.getJSONObject("folder");
        assertEquals("pdf", folder.optString("format"));
        assertTrue(folder.optInt("chapterCount") >= 1);

        JSONObject search = store.search(new JSONObject()
                .put("folderId", folder.getString("folderId"))
                .put("query", "Blueprint"));
        JSONArray hits = search.getJSONArray("hits");
        assertTrue(hits.length() >= 1);

        // 3. Nested .pdf inside a .zip archive is also extracted cleanly
        File zipFile = new File(root, "bundle.zip");
        RawZipTestBuilder.writeRawZip(zipFile, List.of(
                RawZipTestBuilder.EntrySpec.deflate("docs/part1.pdf", pdfBytes, null)
        ));
        JSONObject zipImp = store.importDocument(new JSONObject()
                .put("filename", "bundle.zip")
                .put("filePath", zipFile.getAbsolutePath()));
        assertTrue(zipImp.optBoolean("ok"));
        assertTrue(zipImp.getJSONObject("folder").optInt("totalChars") > 20);
    }
}

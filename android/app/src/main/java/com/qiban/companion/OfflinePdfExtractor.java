package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}, zero third-party deps) offline PDF text extractor.
 * Delegates stream/metadata scanning to {@link OfflinePdfScanner} and ToUnicode CMap /
 * {@code BT..ET} text-operator decoding to {@link OfflinePdfTextParser}.
 */
final class OfflinePdfExtractor {
    static final long MAX_BYTES = 32L * 1024L * 1024L;
    static final int MAX_BASE64_BYTES = 44_739_310;
    static final int MAX_PAGES_LIMIT = 1_500;
    static final int DEFAULT_CHAT_MAX_CHARS = 120_000;
    static final int DEFAULT_KB_MAX_CHARS = 4_000_000;
    static final String SCANNED_WARNING =
            "该 PDF 可能为纯扫描图片或采用了特殊嵌入字体，Android 端未内置离线 OCR 权重，请改用文字版 PDF 或发送页面截图。";
    static final String ENCRYPTED_ERROR = "该 PDF 受密码保护，暂无法离线提取文本。";
    static final String CORRUPT_ERROR = "该 PDF 存在损坏的压缩数据流，无法提取文本。";

    private OfflinePdfExtractor() {}

    record ExtractionResult(
            String text, int pageCount, int extractedPages, int charCount,
            boolean isScannedLikely, boolean encrypted, boolean truncated, String warning,
            boolean corrupt
    ) {
        JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("ok", !encrypted && !corrupt);
                obj.put("text", text);
                obj.put("pageCount", pageCount);
                obj.put("extractedPages", extractedPages);
                obj.put("charCount", charCount);
                obj.put("isScannedLikely", isScannedLikely);
                obj.put("encrypted", encrypted);
                obj.put("corrupt", corrupt);
                obj.put("truncated", truncated);
                if (warning != null && !warning.isEmpty()) {
                    obj.put("warning", warning);
                }
                if (encrypted) {
                    obj.put("error", ENCRYPTED_ERROR);
                } else if (corrupt) {
                    obj.put("error", CORRUPT_ERROR);
                }
            } catch (JSONException ignored) {
            }
            return obj;
        }
    }

    static final class PdfExtractionException extends IOException {
        private static final long serialVersionUID = 1L;
        final String code;

        PdfExtractionException(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    static boolean isValidPdfHeader(byte[] data) {
        return data != null && isValidPdfHeader(data, data.length);
    }

    static boolean isValidPdfHeader(byte[] data, int length) {
        if (data == null || length < 5) {
            return false;
        }
        int limit = Math.min(length, 1024) - 5;
        for (int i = 0; i <= limit; i++) {
            if (data[i] == '%' && data[i + 1] == 'P' && data[i + 2] == 'D'
                    && data[i + 3] == 'F' && data[i + 4] == '-') {
                return true;
            }
        }
        return false;
    }

    static byte[] decodeBase64Guarded(String rawBase64) throws PdfExtractionException {
        if (rawBase64 == null || rawBase64.trim().isEmpty()) {
            throw new PdfExtractionException("EMPTY_INPUT", "PDF 内容为空。");
        }
        String trimmed = rawBase64.trim();
        int comma = trimmed.indexOf(',');
        String payload = (comma > 0 && trimmed.substring(0, comma).toLowerCase(Locale.ROOT).contains("base64"))
                ? trimmed.substring(comma + 1) : trimmed;
        if (payload.length() > MAX_BASE64_BYTES) {
            throw new PdfExtractionException("FILE_TOO_LARGE", "PDF 文件超过 32 MiB 大小上限。");
        }
        try {
            byte[] decoded = Base64.getMimeDecoder().decode(payload);
            if (decoded.length == 0) {
                throw new PdfExtractionException("EMPTY_INPUT", "PDF 内容为空。");
            }
            if (decoded.length > MAX_BYTES) {
                throw new PdfExtractionException("FILE_TOO_LARGE", "PDF 文件超过 32 MiB 大小上限。");
            }
            return decoded;
        } catch (IllegalArgumentException e) {
            throw new PdfExtractionException("INVALID_BASE64", "PDF Base64 数据格式无效。");
        }
    }

    static ExtractionResult extract(byte[] data, int maxPages, int maxChars) throws PdfExtractionException {
        if (data == null || data.length == 0) {
            throw new PdfExtractionException("EMPTY_INPUT", "PDF 内容为空。");
        }
        if (data.length > MAX_BYTES) {
            throw new PdfExtractionException("FILE_TOO_LARGE", "PDF 文件超过 32 MiB 大小上限。");
        }
        if (!isValidPdfHeader(data)) {
            throw new PdfExtractionException("INVALID_PDF", "无法解析该 PDF 文件，请确认文件头有效且未损坏。");
        }
        int pageLimit = Math.max(1, Math.min(MAX_PAGES_LIMIT, maxPages));
        int charLimit = Math.max(500, Math.min(DEFAULT_KB_MAX_CHARS, maxChars));

        OfflinePdfScanner.ScanResult scan = OfflinePdfScanner.scan(data);
        if (scan.encrypted()) {
            return new ExtractionResult("", 0, 0, 0, false, true, false, ENCRYPTED_ERROR, false);
        }

        int pageCount = scan.pageCount();
        Map<Integer, String> cmap = new HashMap<>();
        List<String> contentStreams = new ArrayList<>();
        for (byte[] stream : scan.streams()) {
            String latin = new String(stream, StandardCharsets.ISO_8859_1);
            if (latin.contains("beginbfchar") || latin.contains("beginbfrange")) {
                OfflinePdfTextParser.parseToUnicodeCMap(latin, cmap);
            } else if (latin.contains("BT") && latin.contains("ET")) {
                contentStreams.add(latin);
            }
        }
        if (pageCount <= 0) {
            pageCount = Math.max(1, contentStreams.size());
        }

        StringBuilder out = new StringBuilder();
        boolean truncated = pageCount > pageLimit;
        int extractedStreams = 0;
        for (String cs : contentStreams) {
            if (extractedStreams >= pageLimit) {
                truncated = true;
                break;
            }
            String block = OfflinePdfTextParser.extractTextFromContentStream(cs, cmap).trim();
            extractedStreams++;
            if (block.isEmpty()) {
                continue;
            }
            if (out.length() > 0) {
                out.append("\n\n");
            }
            if (out.length() + block.length() > charLimit) {
                int remain = Math.max(0, charLimit - out.length());
                if (remain > 0) {
                    out.append(block, 0, remain);
                }
                truncated = true;
                break;
            }
            out.append(block);
        }

        String cleaned = out.toString().replace("\r\n", "\n").replace('\r', '\n').trim();
        int extractedPages = Math.min(pageCount, Math.max(extractedStreams, cleaned.isEmpty() ? 0 : 1));
        if (extractedPages == 0 && cleaned.isEmpty() && scan.corruptStreamCount() > 0) {
            return new ExtractionResult("", pageCount, 0, 0, false, false, truncated, CORRUPT_ERROR, true);
        }
        boolean scanned = cleaned.isEmpty() || (pageCount >= 3 && cleaned.length() < 12);
        return new ExtractionResult(
                cleaned, pageCount, extractedPages, cleaned.length(),
                scanned, false, truncated, scanned ? SCANNED_WARNING : null, false
        );
    }

    static String extractForKnowledgeBase(byte[] data) throws IOException {
        try {
            ExtractionResult res = extract(data, MAX_PAGES_LIMIT, DEFAULT_KB_MAX_CHARS);
            if (res.encrypted()) {
                throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT, ENCRYPTED_ERROR);
            }
            if (res.corrupt()) {
                throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT, CORRUPT_ERROR);
            }
            if (res.text().isEmpty()) {
                throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT, SCANNED_WARNING);
            }
            return res.text();
        } catch (PdfExtractionException e) {
            AssistantKbModels.ErrorCode code = "FILE_TOO_LARGE".equals(e.code)
                    ? AssistantKbModels.ErrorCode.ZIP_BOMB : AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT;
            throw AssistantKbModels.KbException.blocked(code, e.getMessage());
        }
    }

    static String extractForKnowledgeBase(String filePath, String b64, String inlineText) throws IOException {
        if (inlineText != null && !inlineText.trim().isEmpty()) {
            return inlineText;
        }
        if (filePath != null && !filePath.trim().isEmpty()) {
            File f = new File(filePath.trim());
            if (!f.isFile()) {
                throw AssistantKbModels.KbException.notFound("source pdf not found");
            }
            if (f.length() > MAX_BYTES) {
                throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.ZIP_BOMB, "PDF 超过 32 MiB 上限");
            }
            return extractForKnowledgeBase(Files.readAllBytes(f.toPath()));
        }
        if (b64 != null && !b64.trim().isEmpty()) {
            try {
                return extractForKnowledgeBase(decodeBase64Guarded(b64));
            } catch (PdfExtractionException e) {
                AssistantKbModels.ErrorCode code = "FILE_TOO_LARGE".equals(e.code)
                        ? AssistantKbModels.ErrorCode.ZIP_BOMB : AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT;
                throw AssistantKbModels.KbException.blocked(code, e.getMessage());
            }
        }
        throw AssistantKbModels.KbException.badRequest("missing contentBase64, text, or filePath");
    }
}

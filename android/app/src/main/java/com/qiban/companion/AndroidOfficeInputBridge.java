package com.qiban.companion;

import java.io.IOException;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) bridge handling Wave 5D-1 / Slice 3 office input commands
 * ({@code officeExtractPdf}, {@code extractPdfText}, {@code officeOcrImage},
 * {@code officeVoiceNoteStart}, {@code officeVoiceNoteStop}) on Android's off-main bridge I/O pool
 * without introducing any third-party native OCR/PDF weights.
 */
final class AndroidOfficeInputBridge {
    static final Set<String> COMMANDS = Set.of(
            "officeExtractPdf",
            "extractPdfText",
            "officeOcrImage",
            "officeVoiceNoteStart",
            "officeVoiceNoteStop"
    );

    static final String OCR_UNSUPPORTED_REASON =
            "Android 端未内置离线 OCR 权重，请直接发送图片识图或粘贴文本";
    static final String VOICE_NOTE_UNSUPPORTED_REASON =
            "Android 端请使用内置语音速记入口。";

    private AndroidOfficeInputBridge() {}

    static boolean handlesCommand(String command) {
        return command != null && COMMANDS.contains(command);
    }

    static JSONObject handleCommand(String command, JSONObject body) throws Exception {
        if (command == null) {
            throw new IOException("缺少办公输入指令。");
        }
        return switch (command) {
            case "officeExtractPdf" -> handleExtractPdf(body, false);
            case "extractPdfText" -> handleExtractPdf(body, true);
            case "officeOcrImage" -> buildUnsupportedOcrReply();
            case "officeVoiceNoteStart", "officeVoiceNoteStop" -> buildUnsupportedVoiceNoteReply();
            default -> throw new IOException("不支持的办公输入指令：" + command);
        };
    }

    private static JSONObject handleExtractPdf(JSONObject body, boolean throwOnError) throws IOException {
        String rawB64 = "";
        int maxPages = OfflinePdfExtractor.MAX_PAGES_LIMIT;
        int maxChars = OfflinePdfExtractor.DEFAULT_CHAT_MAX_CHARS;
        if (body != null) {
            rawB64 = body.optString("dataBase64", body.optString("base64", body.optString("data", "")));
            maxPages = body.optInt("maxPages", maxPages);
            maxChars = body.optInt("maxChars", maxChars);
        }
        try {
            byte[] pdfBytes = OfflinePdfExtractor.decodeBase64Guarded(rawB64);
            OfflinePdfExtractor.ExtractionResult res = OfflinePdfExtractor.extract(pdfBytes, maxPages, maxChars);
            if (throwOnError && res.encrypted()) {
                throw new IOException(OfflinePdfExtractor.ENCRYPTED_ERROR);
            }
            return res.toJson();
        } catch (OfflinePdfExtractor.PdfExtractionException e) {
            if (throwOnError) {
                throw new IOException(e.getMessage(), e);
            }
            JSONObject err = new JSONObject();
            try {
                err.put("ok", false);
                err.put("encrypted", false);
                err.put("isScannedLikely", false);
                err.put("error", e.getMessage());
            } catch (JSONException ignored) {
            }
            return err;
        }
    }

    static JSONObject buildUnsupportedOcrReply() {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", false);
            out.put("unsupported", true);
            out.put("reason", OCR_UNSUPPORTED_REASON);
        } catch (JSONException ignored) {
        }
        return out;
    }

    static JSONObject buildUnsupportedVoiceNoteReply() {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", false);
            out.put("unsupported", true);
            out.put("code", "service-not-allowed");
            out.put("error", VOICE_NOTE_UNSUPPORTED_REASON);
        } catch (JSONException ignored) {
        }
        return out;
    }
}

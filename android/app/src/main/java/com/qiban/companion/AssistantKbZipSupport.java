package com.qiban.companion;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.nio.file.Files;
import java.util.*;

/**
 * Pure-JVM (zero android.*) streaming ZIP/DOCX extractor, multi-encoding decoder,
 * import source loader, and natural path sorter backed by 64 KiB {@link StreamingZipReader}.
 */
final class AssistantKbZipSupport {
    private AssistantKbZipSupport() {}

    @FunctionalInterface
    interface TextSourceConsumer {
        void accept(String entryPath, String fallbackTitle, String text) throws IOException;
    }

    private static final StreamingZipModels.Limits KB_ZIP_LIMITS = new StreamingZipModels.Limits(
            AssistantKbModels.MAX_FILE_COUNT, AssistantKbModels.MAX_SINGLE_FILE_BYTES,
            AssistantKbModels.MAX_TOTAL_UNCOMPRESSED_BYTES, 16 * 1024 * 1024, AssistantKbModels.STREAM_CHUNK_SIZE
    );

    static void loadImportSources(
            String ext, String displayName, String filePath, String contentBase64,
            String inlineText, File tempWork, List<String> titles, List<String> texts
    ) throws IOException {
        if ("zip".equals(ext) || "docx".equals(ext)) {
            File archive = resolveBinaryInput(filePath, contentBase64, tempWork, "in." + ext);
            if ("zip".equals(ext)) {
                extractZip(archive, tempWork, (entryPath, title, text) -> {
                    titles.add(title);
                    texts.add(text);
                });
            } else {
                titles.add(displayName);
                texts.add(extractDocx(archive));
            }
            return;
        }
        if ("pdf".equals(ext)) {
            titles.add(displayName);
            texts.add(OfflinePdfExtractor.extractForKnowledgeBase(filePath, contentBase64, inlineText));
            return;
        }
        String text;
        if (inlineText != null) {
            text = inlineText;
        } else if (contentBase64 != null) {
            text = decodeTextBytes(decodeBase64Guarded(contentBase64, AssistantKbModels.MAX_SINGLE_FILE_BYTES));
        } else if (filePath != null && !filePath.trim().isEmpty()) {
            File src = requireFileUnderLimit(filePath, AssistantKbModels.MAX_SINGLE_FILE_BYTES);
            text = decodeTextBytes(Files.readAllBytes(src.toPath()));
        } else {
            throw AssistantKbModels.KbException.badRequest("missing contentBase64, text, or filePath");
        }
        titles.add(displayName);
        texts.add(text);
    }

    static void extractZip(File zipFile, File tempDir, TextSourceConsumer consumer) throws IOException {
        long[] cumulative = new long[] {0L};
        try (StreamingZipReader reader = new StreamingZipReader(zipFile, KB_ZIP_LIMITS)) {
            validateArchiveEntries(reader.entries());
            List<StreamingZipModels.ScannedEntry> targets = new ArrayList<>();
            for (StreamingZipModels.ScannedEntry entry : reader.entries()) {
                if (!shouldSkipEntry(entry.name())
                        && AssistantKbModels.TEXT_EXTENSIONS.contains(AssistantKbModels.fileExtension(entry.name()))) {
                    targets.add(entry);
                }
            }
            if (targets.isEmpty()) {
                throw AssistantKbModels.KbException.blocked(
                        AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT, "ZIP 内无受支持文本文件");
            }
            targets.sort((a, b) -> compareNatural(a.name(), b.name()));
            for (int i = 0; i < targets.size(); i++) {
                StreamingZipModels.ScannedEntry entry = targets.get(i);
                String title = AssistantKbModels.stripExtension(entry.name());
                String entryExt = AssistantKbModels.fileExtension(entry.name());
                if ("docx".equals(entryExt)) {
                    File nested = new File(tempDir, "nested_" + i + ".docx");
                    try {
                        StreamingZipModels.ReadSummary s = reader.extractEntry(entry.name(), nested);
                        addCumulative(cumulative, s.bytesRead());
                        consumer.accept(entry.name(), title, extractDocx(nested, cumulative));
                    } finally {
                        nested.delete();
                    }
                } else if ("pdf".equals(entryExt)) {
                    consumer.accept(entry.name(), title,
                            OfflinePdfExtractor.extractForKnowledgeBase(readEntryGuarded(reader, entry, cumulative)));
                } else {
                    consumer.accept(entry.name(), title, decodeTextBytes(readEntryGuarded(reader, entry, cumulative)));
                }
            }
        } catch (AssistantKbModels.KbException e) {
            throw e;
        } catch (StreamingZipModels.StreamingZipException e) {
            throw mapZipError(e);
        }
    }

    static String extractDocx(File docxFile) throws IOException {
        return extractDocx(docxFile, new long[] {0L});
    }

    static String extractDocx(File docxFile, long[] cumulative) throws IOException {
        try (StreamingZipReader reader = new StreamingZipReader(docxFile, KB_ZIP_LIMITS)) {
            validateArchiveEntries(reader.entries());
            StreamingZipModels.ScannedEntry docEntry = reader.entry("word/document.xml");
            if (docEntry == null) {
                for (StreamingZipModels.ScannedEntry e : reader.entries()) {
                    if ("word/document.xml".equalsIgnoreCase(e.name())) {
                        docEntry = e;
                        break;
                    }
                }
            }
            if (docEntry == null) {
                throw AssistantKbModels.KbException.blocked(
                        AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT, "DOCX 缺少 word/document.xml");
            }
            return extractDocxXmlToText(decodeTextBytes(readEntryGuarded(reader, docEntry, cumulative)));
        } catch (AssistantKbModels.KbException e) {
            throw e;
        } catch (StreamingZipModels.StreamingZipException e) {
            throw mapZipError(e);
        }
    }

    static String extractDocxXmlToText(String xml) {
        if (xml == null || xml.isEmpty()) {
            return "";
        }
        StringBuilder out = new StringBuilder(Math.max(64, xml.length() / 3));
        int i = 0;
        while (i < xml.length()) {
            char c = xml.charAt(i);
            if (c == '<') {
                int close = xml.indexOf('>', i + 1);
                if (close < 0) {
                    break;
                }
                String tag = xml.substring(i + 1, close).trim();
                if ("/w:p".equals(tag) || "/w:tr".equals(tag) || tagToken(tag, "w:br") || tagToken(tag, "w:cr")) {
                    out.append('\n');
                } else if ("/w:tc".equals(tag) || tagToken(tag, "w:tab")) {
                    out.append('\t');
                }
                i = close + 1;
            } else if (c == '&') {
                int semi = xml.indexOf(';', i + 1);
                String decoded = (semi > i + 1 && semi - i <= 12) ? decodeXmlEntity(xml.substring(i + 1, semi)) : null;
                if (decoded != null) {
                    out.append(decoded);
                    i = semi + 1;
                } else {
                    out.append(c);
                    i++;
                }
            } else {
                out.append(c);
                i++;
            }
        }
        return out.toString().replace("\r\n", "\n").replace('\r', '\n').trim();
    }

    static String decodeTextBytes(byte[] raw) {
        if (raw == null || raw.length == 0) {
            return "";
        }
        if (raw.length >= 3 && (raw[0] & 0xFF) == 0xEF && (raw[1] & 0xFF) == 0xBB && (raw[2] & 0xFF) == 0xBF) {
            return new String(raw, 3, raw.length - 3, StandardCharsets.UTF_8);
        }
        if (raw.length >= 2 && (raw[0] & 0xFF) == 0xFF && (raw[1] & 0xFF) == 0xFE) {
            return new String(raw, 2, raw.length - 2, StandardCharsets.UTF_16LE);
        }
        if (raw.length >= 2 && (raw[0] & 0xFF) == 0xFE && (raw[1] & 0xFF) == 0xFF) {
            return new String(raw, 2, raw.length - 2, StandardCharsets.UTF_16BE);
        }
        try {
            return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(raw)).toString();
        } catch (CharacterCodingException ignored) {
        }
        for (String name : new String[] {"GB18030", "GBK"}) {
            try {
                if (Charset.isSupported(name)) {
                    return Charset.forName(name).newDecoder().onMalformedInput(CodingErrorAction.REPLACE)
                            .onUnmappableCharacter(CodingErrorAction.REPLACE).decode(ByteBuffer.wrap(raw)).toString();
                }
            } catch (Exception ignored) {
            }
        }
        return new String(raw, StandardCharsets.UTF_8);
    }

    private static File requireFileUnderLimit(String filePath, long limit) throws AssistantKbModels.KbException {
        File src = new File(filePath.trim());
        if (!src.isFile()) {
            throw AssistantKbModels.KbException.notFound("source file not found");
        }
        if (src.length() > limit) {
            throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.ZIP_BOMB, "file exceeds size limit");
        }
        return src;
    }

    private static File resolveBinaryInput(String filePath, String b64, File tempWork, String tempName) throws IOException {
        if (filePath != null && !filePath.trim().isEmpty()) {
            return requireFileUnderLimit(filePath, AssistantKbModels.MAX_TOTAL_UNCOMPRESSED_BYTES);
        }
        if (b64 != null && !b64.trim().isEmpty()) {
            File out = new File(tempWork, tempName);
            Files.write(out.toPath(), decodeBase64Guarded(b64, AssistantKbModels.MAX_TOTAL_UNCOMPRESSED_BYTES));
            return out;
        }
        throw AssistantKbModels.KbException.badRequest("missing contentBase64 or filePath");
    }

    private static byte[] decodeBase64Guarded(String b64, long maxBytes) throws AssistantKbModels.KbException {
        try {
            byte[] decoded = Base64.getMimeDecoder().decode(b64);
            if (decoded.length > maxBytes) {
                throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.ZIP_BOMB, "payload exceeds limit");
            }
            return decoded;
        } catch (IllegalArgumentException e) {
            throw AssistantKbModels.KbException.badRequest("invalid base64 payload");
        }
    }

    private static boolean tagToken(String tag, String token) {
        return tag.startsWith(token) && (tag.length() == token.length()
                || tag.charAt(token.length()) == '/' || Character.isWhitespace(tag.charAt(token.length())));
    }

    private static String decodeXmlEntity(String e) {
        return switch (e) {
            case "amp" -> "&";
            case "lt" -> "<";
            case "gt" -> ">";
            case "quot" -> "\"";
            case "apos" -> "'";
            default -> {
                if (e.startsWith("#")) {
                    try {
                        boolean hex = e.length() > 1 && (e.charAt(1) == 'x' || e.charAt(1) == 'X');
                        int cp = Integer.parseInt(e.substring(hex ? 2 : 1), hex ? 16 : 10);
                        yield Character.isValidCodePoint(cp) ? new String(Character.toChars(cp)) : null;
                    } catch (NumberFormatException ignored) {
                    }
                }
                yield null;
            }
        };
    }

    private static void validateArchiveEntries(List<StreamingZipModels.ScannedEntry> entries)
            throws AssistantKbModels.KbException {
        if (entries.size() > AssistantKbModels.MAX_FILE_COUNT) {
            throw AssistantKbModels.KbException.blocked(
                    AssistantKbModels.ErrorCode.TOO_MANY_FILES, "ZIP 文件数超限：" + entries.size());
        }
        for (StreamingZipModels.ScannedEntry e : entries) {
            if (e.compressedSize() > 0L && e.uncompressedSize() > AssistantKbModels.RATIO_MIN_UNCOMPRESSED_BYTES
                    && (e.uncompressedSize() / e.compressedSize()) > AssistantKbModels.MAX_COMPRESSION_RATIO) {
                throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.ZIP_BOMB, "高压缩比炸弹：" + e.name());
            }
        }
    }

    private static void addCumulative(long[] cumulative, long delta) throws AssistantKbModels.KbException {
        if (delta > AssistantKbModels.MAX_TOTAL_UNCOMPRESSED_BYTES - cumulative[0]) {
            throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.ZIP_BOMB, "累计解压超过 128 MiB");
        }
        cumulative[0] += delta;
    }

    private static byte[] readEntryGuarded(
            StreamingZipReader reader, StreamingZipModels.ScannedEntry entry, long[] cumulative
    ) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream((int) Math.max(64L, Math.min(entry.uncompressedSize(), 65_536L)));
        reader.streamEntry(entry, AssistantKbModels.MAX_SINGLE_FILE_BYTES, (buf, off, len) -> {
            addCumulative(cumulative, len);
            out.write(buf, off, len);
        });
        return out.toByteArray();
    }

    static boolean shouldSkipEntry(String name) {
        if (name == null || name.isEmpty() || name.endsWith("/")
                || name.startsWith("__MACOSX/") || name.contains("/__MACOSX/")) {
            return true;
        }
        String base = name.substring(name.lastIndexOf('/') + 1);
        return base.startsWith("._") || ".DS_Store".equals(base);
    }

    static AssistantKbModels.KbException mapZipError(StreamingZipModels.StreamingZipException e) {
        String msg = e.getMessage() == null ? "ZIP 校验失败" : e.getMessage();
        return switch (e.code()) {
            case INVALID_PATH -> AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.ZIP_SLIP, msg);
            case SYMLINK_REJECTED -> AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.SYMLINK_REJECTED, msg);
            case ZIP_BOMB_DETECTED -> (msg.contains("条目总数超限") || msg.contains("entry count"))
                    ? AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.TOO_MANY_FILES, msg)
                    : AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.ZIP_BOMB, msg);
            default -> AssistantKbModels.KbException.badRequest(msg);
        };
    }

    static int compareNatural(String a, String b) {
        String s1 = a == null ? "" : a.toLowerCase(Locale.ROOT);
        String s2 = b == null ? "" : b.toLowerCase(Locale.ROOT);
        int i = 0;
        int j = 0;
        while (i < s1.length() && j < s2.length()) {
            if (Character.isDigit(s1.charAt(i)) && Character.isDigit(s2.charAt(j))) {
                int i0 = i;
                int j0 = j;
                while (i < s1.length() && Character.isDigit(s1.charAt(i))) {
                    i++;
                }
                while (j < s2.length() && Character.isDigit(s2.charAt(j))) {
                    j++;
                }
                String n1 = s1.substring(i0, i).replaceFirst("^0+", "");
                String n2 = s2.substring(j0, j).replaceFirst("^0+", "");
                int cmp = n1.length() != n2.length() ? Integer.compare(n1.length(), n2.length()) : n1.compareTo(n2);
                if (cmp != 0) {
                    return cmp;
                }
            } else if (s1.charAt(i) != s2.charAt(j)) {
                return Character.compare(s1.charAt(i), s2.charAt(j));
            } else {
                i++;
                j++;
            }
        }
        return Integer.compare(s1.length() - i, s2.length() - j);
    }
}

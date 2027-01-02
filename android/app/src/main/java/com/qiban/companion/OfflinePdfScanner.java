package com.qiban.companion;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;

/**
 * Pure-JVM (zero {@code android.*}) PDF stream & metadata scanner extracted from
 * {@link OfflinePdfExtractor}. Avoids 1 MiB truncation blinds spots for {@code /Encrypt}
 * and {@code /Type /Page} counts, isolates each stream's own {@code << ... >>} dictionary
 * without crossing {@code endstream}/{@code endobj}, and tracks corrupt FlateDecode streams.
 */
final class OfflinePdfScanner {
    private static final int MAX_STREAM_INFLATE_BYTES = 8 * 1024 * 1024;
    private static final int MAX_TOTAL_INFLATE_BYTES = 48 * 1024 * 1024;
    private static final int META_WINDOW_BYTES = 65_536;
    private static final int META_OVERLAP_BYTES = 64;
    private static final Pattern FL_FILTER_RE = Pattern.compile("/Fl(?![A-Za-z])");
    private static final Pattern PAGE_TYPE_RE = Pattern.compile("/Type\\s*/Page(?![A-Za-z])");

    record ScanResult(List<byte[]> streams, int pageCount, boolean encrypted, int corruptStreamCount) {}

    private OfflinePdfScanner() {}

    static ScanResult scan(byte[] data) {
        List<byte[]> outStreams = new ArrayList<>();
        int pageCount = 0;
        boolean encrypted = false;
        int corruptStreams = 0;
        int pos = 0;
        int dictSearchFloor = 0;
        long totalInflated = 0L;

        while (pos < data.length) {
            int st = OfflinePdfTextParser.indexOfAscii(data, "stream", pos);
            if (st < 0) {
                int[] stats = scanMetaRange(data, pos, data.length);
                pageCount += stats[0];
                if (stats[1] != 0) encrypted = true;
                break;
            }
            int[] stats = scanMetaRange(data, pos, st);
            pageCount += stats[0];
            if (stats[1] != 0) encrypted = true;

            boolean validStart = (st == 0 || OfflinePdfTextParser.isPdfDelim(data[st - 1]))
                    && st + 6 < data.length
                    && (data[st + 6] == '\n'
                            || (data[st + 6] == '\r' && st + 7 < data.length && data[st + 7] == '\n'));
            if (!validStart) {
                pos = st + 6;
                continue;
            }
            int bodyStart = st + 6 + (data[st + 6] == '\r' ? 2 : 1);
            int endSt = OfflinePdfTextParser.indexOfAscii(data, "endstream", bodyStart);
            if (endSt < 0) {
                break;
            }
            int bodyEnd = endSt;
            while (bodyEnd > bodyStart && (data[bodyEnd - 1] == '\n' || data[bodyEnd - 1] == '\r')) {
                bodyEnd--;
            }

            String dict = extractOwnStreamDict(data, dictSearchFloor, st);
            boolean skipBinary = dict.contains("/Subtype /Image") || dict.contains("/Subtype/Image")
                    || dict.contains("/Length1") || dict.contains("/Subtype /OpenType");
            if (!skipBinary && bodyEnd > bodyStart && totalInflated < MAX_TOTAL_INFLATE_BYTES) {
                boolean flate = dict.contains("/FlateDecode") || FL_FILTER_RE.matcher(dict).find();
                if (flate) {
                    InflateOutcome outcome = inflateSafe(data, bodyStart, bodyEnd - bodyStart);
                    if (outcome.corrupt) {
                        corruptStreams++;
                    } else if (outcome.bytes.length > 0) {
                        totalInflated += outcome.bytes.length;
                        outStreams.add(outcome.bytes);
                    }
                } else {
                    byte[] raw = OfflinePdfTextParser.copyRange(
                            data, bodyStart, Math.min(bodyEnd - bodyStart, MAX_STREAM_INFLATE_BYTES));
                    totalInflated += raw.length;
                    outStreams.add(raw);
                }
            }
            pos = endSt + 9;
            dictSearchFloor = pos;
        }

        if (!encrypted && data.length > 0) {
            int tailStart = Math.max(0, data.length - META_WINDOW_BYTES);
            String tail = new String(data, tailStart, data.length - tailStart, StandardCharsets.ISO_8859_1);
            if (OfflinePdfTextParser.isEncryptedMeta(tail)) {
                encrypted = true;
            }
        }
        return new ScanResult(outStreams, pageCount, encrypted, corruptStreams);
    }

    private static int[] scanMetaRange(byte[] data, int start, int end) {
        int pages = 0;
        boolean enc = false;
        int offset = start;
        boolean first = true;
        while (offset < end) {
            int winStart = first ? offset : Math.max(start, offset - META_OVERLAP_BYTES);
            int winEnd = Math.min(end, offset + META_WINDOW_BYTES);
            int countFrom = first ? 0 : (offset - winStart);
            String chunk = new String(data, winStart, winEnd - winStart, StandardCharsets.ISO_8859_1);
            if (!enc && OfflinePdfTextParser.isEncryptedMeta(chunk)) {
                enc = true;
            }
            Matcher m = PAGE_TYPE_RE.matcher(chunk);
            boolean hasMore = winEnd < end;
            while (m.find()) {
                if (m.end() >= countFrom && (!hasMore || m.end() < chunk.length())) {
                    pages++;
                }
            }
            offset = winEnd;
            first = false;
        }
        return new int[] { pages, enc ? 1 : 0 };
    }

    private static String extractOwnStreamDict(byte[] data, int searchFrom, int streamPos) {
        int boundStart = Math.max(0, searchFrom);
        int lastEndStream = lastIndexOfAscii(data, "endstream", boundStart, streamPos);
        if (lastEndStream >= 0) {
            boundStart = Math.max(boundStart, lastEndStream + 9);
        }
        int lastEndObj = lastIndexOfAscii(data, "endobj", boundStart, streamPos);
        if (lastEndObj >= 0) {
            boundStart = Math.max(boundStart, lastEndObj + 6);
        }
        if (boundStart >= streamPos) {
            return "";
        }
        String slice = new String(data, boundStart, streamPos - boundStart, StandardCharsets.ISO_8859_1);
        int len = slice.length();
        int lastDictStart = -1;
        int lastDictEnd = -1;
        int depth = 0;
        int currentStart = -1;
        boolean inLiteral = false;
        int parenDepth = 0;
        for (int i = 0; i < len; i++) {
            char c = slice.charAt(i);
            if (inLiteral) {
                if (c == '\\' && i + 1 < len) {
                    i++;
                } else if (c == '(') {
                    parenDepth++;
                } else if (c == ')' && --parenDepth == 0) {
                    inLiteral = false;
                }
                continue;
            }
            if (c == '%') {
                while (i < len && slice.charAt(i) != '\n' && slice.charAt(i) != '\r') {
                    i++;
                }
                continue;
            }
            if (c == '(' && depth > 0) {
                inLiteral = true;
                parenDepth = 1;
                continue;
            }
            if (c == '<' && i + 1 < len && slice.charAt(i + 1) == '<') {
                if (depth == 0) {
                    currentStart = i;
                }
                depth++;
                i++;
                continue;
            }
            if (c == '>' && i + 1 < len && slice.charAt(i + 1) == '>' && depth > 0) {
                depth--;
                if (depth == 0 && currentStart >= 0) {
                    lastDictStart = currentStart;
                    lastDictEnd = i + 2;
                    currentStart = -1;
                }
                i++;
            }
        }
        return (lastDictStart >= 0 && lastDictEnd > lastDictStart)
                ? slice.substring(lastDictStart, lastDictEnd)
                : "";
    }

    private static int lastIndexOfAscii(byte[] data, String needle, int from, int toExclusive) {
        int nLen = needle.length();
        int max = toExclusive - nLen;
        outer:
        for (int i = max; i >= from; i--) {
            for (int j = 0; j < nLen; j++) {
                if ((data[i + j] & 0xFF) != needle.charAt(j)) {
                    continue outer;
                }
            }
            return i;
        }
        return -1;
    }

    private record InflateOutcome(byte[] bytes, boolean corrupt) {}

    private static InflateOutcome inflateSafe(byte[] src, int off, int len) {
        InflateOutcome zlib = runInflater(src, off, len, false);
        if (!zlib.corrupt) {
            return zlib;
        }
        return runInflater(src, off, len, true);
    }

    private static InflateOutcome runInflater(byte[] src, int off, int len, boolean nowrap) {
        Inflater inf = new Inflater(nowrap);
        try {
            inf.setInput(src, off, len);
            ByteArrayOutputStream out = new ByteArrayOutputStream(Math.min(len * 2, 65_536));
            byte[] buf = new byte[8192];
            while (!inf.finished()) {
                int n = inf.inflate(buf);
                if (n == 0) {
                    if (inf.needsInput() || inf.needsDictionary()) {
                        return new InflateOutcome(new byte[0], true);
                    }
                    break;
                }
                if (out.size() + n > MAX_STREAM_INFLATE_BYTES) {
                    out.write(buf, 0, Math.max(0, MAX_STREAM_INFLATE_BYTES - out.size()));
                    break;
                }
                out.write(buf, 0, n);
            }
            return new InflateOutcome(out.toByteArray(), false);
        } catch (DataFormatException e) {
            return new InflateOutcome(new byte[0], true);
        } finally {
            inf.end();
        }
    }
}

package com.qiban.companion;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Pure-JVM (zero {@code android.*}) PDF ToUnicode CMap and {@code BT/ET} content-stream
 * text operator parser shared by {@link OfflinePdfExtractor}.
 */
final class OfflinePdfTextParser {
    private static final Pattern PAGE_TYPE_RE = Pattern.compile("/Type\\s*/Page(?![A-Za-z])");
    private static final Pattern ENCRYPT_RE = Pattern.compile("/Encrypt\\s+(?:<<|\\d+\\s+\\d+\\s+R)");
    private static final Pattern BFCHAR_RE = Pattern.compile("beginbfchar\\s*(.*?)\\s*endbfchar", Pattern.DOTALL);
    private static final Pattern BFRANGE_RE = Pattern.compile("beginbfrange\\s*(.*?)\\s*endbfrange", Pattern.DOTALL);
    private static final Pattern HEX_PAIR_RE = Pattern.compile("<([0-9A-Fa-f]+)>\\s*<([0-9A-Fa-f]+)>");
    private static final Pattern HEX_RANGE_RE = Pattern.compile(
            "<([0-9A-Fa-f]+)>\\s*<([0-9A-Fa-f]+)>\\s*(?:<([0-9A-Fa-f]+)>|\\[(.*?)\\])", Pattern.DOTALL);
    private static final Pattern HEX_SINGLE_RE = Pattern.compile("<([0-9A-Fa-f]+)>");

    private OfflinePdfTextParser() {}

    static boolean isEncryptedMeta(String meta) {
        return ENCRYPT_RE.matcher(meta).find();
    }

    static int countPages(String meta) {
        int count = 0;
        Matcher m = PAGE_TYPE_RE.matcher(meta);
        while (m.find()) {
            count++;
        }
        return count;
    }

    static int indexOfAscii(byte[] data, String needle, int from) {
        int nLen = needle.length();
        int max = data.length - nLen;
        outer:
        for (int i = Math.max(0, from); i <= max; i++) {
            for (int j = 0; j < nLen; j++) {
                if ((data[i + j] & 0xFF) != needle.charAt(j)) {
                    continue outer;
                }
            }
            return i;
        }
        return -1;
    }

    static boolean isPdfDelim(byte b) {
        return b == '\n' || b == '\r' || b == ' ' || b == '\t' || b == '>' || b == ']';
    }

    static void appendAscii(StringBuilder sb, byte[] data, int start, int end) {
        if (end > start && sb.length() < 1_048_576) {
            int take = Math.min(end - start, 1_048_576 - sb.length());
            sb.append(new String(data, start, take, StandardCharsets.ISO_8859_1));
        }
    }

    static byte[] copyRange(byte[] src, int off, int len) {
        byte[] out = new byte[len];
        System.arraycopy(src, off, out, 0, len);
        return out;
    }

    static void parseToUnicodeCMap(String cmapText, Map<Integer, String> cmap) {
        Matcher mc = BFCHAR_RE.matcher(cmapText);
        while (mc.find()) {
            Matcher pm = HEX_PAIR_RE.matcher(mc.group(1));
            while (pm.find()) {
                Integer key = parseHexInt(pm.group(1));
                if (key != null) {
                    cmap.put(key, decodeUtf16Hex(pm.group(2)));
                }
            }
        }
        Matcher mr = BFRANGE_RE.matcher(cmapText);
        while (mr.find()) {
            Matcher rm = HEX_RANGE_RE.matcher(mr.group(1));
            while (rm.find()) {
                Integer start = parseHexInt(rm.group(1));
                Integer end = parseHexInt(rm.group(2));
                if (start == null || end == null || end < start || end - start > 4096) {
                    continue;
                }
                if (rm.group(3) != null) {
                    Integer dst = parseHexInt(rm.group(3));
                    if (dst != null) {
                        for (int c = start; c <= end; c++) {
                            int cp = dst + (c - start);
                            if (Character.isValidCodePoint(cp)) {
                                cmap.put(c, new String(Character.toChars(cp)));
                            }
                        }
                    }
                } else if (rm.group(4) != null) {
                    Matcher sm = HEX_SINGLE_RE.matcher(rm.group(4));
                    int cur = start;
                    while (sm.find() && cur <= end) {
                        cmap.put(cur++, decodeUtf16Hex(sm.group(1)));
                    }
                }
            }
        }
    }

    static String extractTextFromContentStream(String cs, Map<Integer, String> cmap) {
        StringBuilder out = new StringBuilder();
        int len = cs.length();
        boolean inText = false;
        boolean inArray = false;
        String pendingStr = null;
        List<String> arrayParts = null;
        StringBuilder numBuf = new StringBuilder();
        int i = 0;
        while (i < len) {
            char c = cs.charAt(i);
            if (c == '%') {
                while (i < len && cs.charAt(i) != '\n' && cs.charAt(i) != '\r') {
                    i++;
                }
                continue;
            }
            if (inText && c == '(') {
                int[] next = new int[1];
                String dec = readPdfLiteral(cs, i, next, cmap);
                i = next[0];
                if (inArray && arrayParts != null) {
                    arrayParts.add(dec);
                } else {
                    pendingStr = dec;
                }
                continue;
            }
            if (inText && c == '<' && i + 1 < len && cs.charAt(i + 1) != '<') {
                int close = cs.indexOf('>', i + 1);
                if (close < 0) {
                    break;
                }
                String dec = decodePdfHex(cs.substring(i + 1, close), cmap);
                i = close + 1;
                if (inArray && arrayParts != null) {
                    arrayParts.add(dec);
                } else {
                    pendingStr = dec;
                }
                continue;
            }
            if (inText && c == '[') {
                inArray = true;
                arrayParts = new ArrayList<>();
                i++;
                continue;
            }
            if (inText && c == ']') {
                inArray = false;
                i++;
                continue;
            }
            if (inArray && (c == '-' || c == '.' || (c >= '0' && c <= '9'))) {
                numBuf.setLength(0);
                while (i < len && (cs.charAt(i) == '-' || cs.charAt(i) == '.'
                        || (cs.charAt(i) >= '0' && cs.charAt(i) <= '9'))) {
                    numBuf.append(cs.charAt(i++));
                }
                try {
                    if (Double.parseDouble(numBuf.toString()) < -180.0 && arrayParts != null) {
                        arrayParts.add(" ");
                    }
                } catch (NumberFormatException ignored) {
                }
                continue;
            }
            if (Character.isLetter(c) || c == '\'' || c == '"' || c == '*') {
                int start = i;
                while (i < len && (Character.isLetterOrDigit(cs.charAt(i))
                        || cs.charAt(i) == '\'' || cs.charAt(i) == '"' || cs.charAt(i) == '*')) {
                    i++;
                }
                String op = cs.substring(start, i);
                if ("BT".equals(op)) {
                    inText = true;
                } else if ("ET".equals(op)) {
                    inText = false;
                    appendNewlineIfNeeded(out);
                } else if (inText && ("Tj".equals(op) || "'".equals(op) || "\"".equals(op))) {
                    if ("'".equals(op) || "\"".equals(op)) {
                        out.append('\n');
                    }
                    if (pendingStr != null) {
                        out.append(pendingStr);
                        pendingStr = null;
                    }
                } else if (inText && "TJ".equals(op) && arrayParts != null) {
                    for (String part : arrayParts) {
                        out.append(part);
                    }
                    arrayParts = null;
                } else if (inText && ("T*".equals(op) || "TD".equals(op) || "Td".equals(op))) {
                    appendNewlineIfNeeded(out);
                }
                continue;
            }
            i++;
        }
        return out.toString();
    }

    private static void appendNewlineIfNeeded(StringBuilder out) {
        if (out.length() > 0 && out.charAt(out.length() - 1) != '\n') {
            out.append('\n');
        }
    }

    private static String readPdfLiteral(String cs, int start, int[] nextPos, Map<Integer, String> cmap) {
        ByteArrayOutputStream raw = new ByteArrayOutputStream();
        int depth = 1;
        int i = start + 1;
        while (i < cs.length() && depth > 0) {
            char c = cs.charAt(i++);
            if (c == '\\' && i < cs.length()) {
                char e = cs.charAt(i++);
                if (e == 'n') raw.write('\n');
                else if (e == 'r') raw.write('\r');
                else if (e == 't') raw.write('\t');
                else if (e == 'b') raw.write('\b');
                else if (e == 'f') raw.write('\f');
                else if (e >= '0' && e <= '7') {
                    int val = e - '0';
                    for (int k = 0; k < 2 && i < cs.length() && cs.charAt(i) >= '0' && cs.charAt(i) <= '7'; k++) {
                        val = (val * 8) + (cs.charAt(i++) - '0');
                    }
                    raw.write(val & 0xFF);
                } else if (e != '\r' && e != '\n') {
                    raw.write(e & 0xFF);
                }
            } else if (c == '(') {
                depth++;
                raw.write('(');
            } else if (c == ')') {
                depth--;
                if (depth > 0) {
                    raw.write(')');
                }
            } else {
                raw.write(c & 0xFF);
            }
        }
        nextPos[0] = i;
        return decodePdfBytes(raw.toByteArray(), cmap);
    }

    private static String decodePdfHex(String rawHex, Map<Integer, String> cmap) {
        String clean = rawHex.replaceAll("\\s+", "");
        if (clean.isEmpty()) {
            return "";
        }
        if ((clean.length() & 1) == 1) {
            clean += "0";
        }
        byte[] bytes = new byte[clean.length() / 2];
        for (int i = 0; i < bytes.length; i++) {
            try {
                bytes[i] = (byte) Integer.parseInt(clean.substring(i * 2, i * 2 + 2), 16);
            } catch (NumberFormatException ignored) {
                return "";
            }
        }
        return decodePdfBytes(bytes, cmap);
    }

    private static String decodePdfBytes(byte[] bytes, Map<Integer, String> cmap) {
        if (bytes.length >= 2 && (bytes[0] & 0xFF) == 0xFE && (bytes[1] & 0xFF) == 0xFF) {
            return new String(bytes, 2, bytes.length - 2, StandardCharsets.UTF_16BE);
        }
        if (!cmap.isEmpty() && (bytes.length & 1) == 0) {
            StringBuilder mapped = new StringBuilder();
            int hits = 0;
            for (int i = 0; i + 1 < bytes.length; i += 2) {
                int code = ((bytes[i] & 0xFF) << 8) | (bytes[i + 1] & 0xFF);
                String rep = cmap.get(code);
                if (rep != null) {
                    mapped.append(rep);
                    hits++;
                }
            }
            if (hits > 0) {
                return mapped.toString();
            }
        }
        if (!cmap.isEmpty()) {
            StringBuilder mapped = new StringBuilder();
            int hits = 0;
            for (byte b : bytes) {
                String rep = cmap.get(b & 0xFF);
                if (rep != null) {
                    mapped.append(rep);
                    hits++;
                } else {
                    mapped.append((char) (b & 0xFF));
                }
            }
            if (hits > 0) {
                return mapped.toString();
            }
        }
        return new String(bytes, StandardCharsets.ISO_8859_1);
    }

    private static String decodeUtf16Hex(String hex) {
        String clean = hex.trim();
        if (clean.length() % 4 == 0 && clean.length() >= 4) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < clean.length(); i += 4) {
                Integer cp = parseHexInt(clean.substring(i, i + 4));
                if (cp != null) {
                    sb.append((char) cp.intValue());
                }
            }
            return sb.toString();
        }
        Integer v = parseHexInt(clean);
        return (v == null || !Character.isValidCodePoint(v)) ? "" : new String(Character.toChars(v));
    }

    private static Integer parseHexInt(String hex) {
        try {
            return Integer.parseInt(hex.trim(), 16);
        } catch (NumberFormatException e) {
            return null;
        }
    }
}

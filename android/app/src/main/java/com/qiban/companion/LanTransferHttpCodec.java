package com.qiban.companion;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.LongSupplier;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) HTTP header parser, 64 KiB O(1) body streamer,
 * status JSON assembler, and response writer for {@link LanTransferServer}.
 */
final class LanTransferHttpCodec {
    private static final Set<String> SINGLETON_HEADERS = Set.of(
            "host", "origin", "referer", "x-qiban-pin", "x-upload-target", "x-file-name"
    );

    private LanTransferHttpCodec() {}

    record ParsedHead(String method, String path, Map<String, String> headers) {}

    static ParsedHead readRequestHead(InputStream in) throws IOException, LanTransferPolicy.TransferException {
        ByteArrayOutputStream headBuf = new ByteArrayOutputStream();
        int match = 0;
        int[] seq = {13, 10, 13, 10};
        while (match < 4) {
            int b = in.read();
            if (b < 0) {
                return null;
            }
            headBuf.write(b);
            if (headBuf.size() > LanTransferPolicy.MAX_HEADER_BYTES) {
                throw new LanTransferPolicy.TransferException(
                        431, "Request Header Fields Too Large", "BAD_REQUEST", "请求头过大。", null, null);
            }
            match = (b == seq[match]) ? match + 1 : (b == 13 ? 1 : 0);
        }
        String headText = new String(headBuf.toByteArray(), 0, headBuf.size() - 4, StandardCharsets.UTF_8);
        String[] lines = headText.split("\r\n");
        String[] parts = lines.length > 0 ? lines[0].split(" ") : new String[0];
        if (parts.length < 2) {
            throw new LanTransferPolicy.TransferException(
                    400, "Bad Request", "BAD_REQUEST", "请求格式无效。", null, null);
        }
        String method = parts[0].toUpperCase(Locale.ROOT);
        int qIdx = parts[1].indexOf('?');
        String path = qIdx >= 0 ? parts[1].substring(0, qIdx) : parts[1];
        return new ParsedHead(method, path, parseHeaders(lines));
    }

    static Map<String, String> parseHeaders(String[] lines) throws LanTransferPolicy.TransferException {
        Map<String, String> map = new HashMap<>();
        for (int i = 1; i < lines.length; i++) {
            int colon = lines[i].indexOf(':');
            if (colon < 1) {
                continue;
            }
            String key = lines[i].substring(0, colon).trim().toLowerCase(Locale.ROOT);
            String val = lines[i].substring(colon + 1).trim();
            if ("content-length".equals(key) && map.containsKey(key)) {
                map.put(key, "-1");
            } else if (SINGLETON_HEADERS.contains(key) && map.containsKey(key)) {
                throw new LanTransferPolicy.TransferException(
                        400, "Bad Request", "BAD_REQUEST", "检测到重复的关键请求头。", null, null);
            } else {
                map.put(key, val);
            }
        }
        return map;
    }

    static long parseContentLength(String raw) {
        if (raw == null || raw.isEmpty()) {
            return -1L;
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException e) {
            return -1L;
        }
    }

    static void closeQuietly(java.io.Closeable closeable) {
        if (closeable == null) {
            return;
        }
        try {
            closeable.close();
        } catch (IOException ignored) {
        }
    }

    static LanTransferPolicy.TransferException validateRequestOrigin(
            Map<String, String> headers, int activePort, List<String> activeIps
    ) {
        String host = headers.get("host");
        if (host == null || host.trim().isEmpty()) {
            return new LanTransferPolicy.TransferException(
                    400, "Bad Request", "BAD_REQUEST", "缺少 Host 请求头。", null, null);
        }
        if (!isAllowedHostOriginAndReferer(
                host, headers.get("origin"), headers.get("referer"), activePort, activeIps)) {
            return new LanTransferPolicy.TransferException(
                    403, "Forbidden", "FORBIDDEN", "禁止跨站访问。", null, null);
        }
        return null;
    }

    static boolean isAllowedHostAndOrigin(String host, String origin, int activePort, List<String> activeIps) {
        return isAllowedHostOriginAndReferer(host, origin, null, activePort, activeIps);
    }

    static boolean isAllowedHostOriginAndReferer(
            String host, String origin, String referer, int activePort, List<String> activeIps
    ) {
        if (host == null || host.trim().isEmpty()) {
            return false;
        }
        String h = host.trim().toLowerCase(Locale.ROOT);
        boolean hostAllowed = h.equals("127.0.0.1:" + activePort) || h.equals("localhost:" + activePort);
        if (!hostAllowed && activeIps != null) {
            for (String ip : activeIps) {
                if (h.equals((ip + ":" + activePort).toLowerCase(Locale.ROOT))) {
                    hostAllowed = true;
                    break;
                }
            }
        }
        if (!hostAllowed) {
            return false;
        }
        if (origin != null && !isSameOrigin(origin, h)) {
            return false;
        }
        return referer == null || isSameOrigin(referer, h);
    }

    static boolean isSameOrigin(String origin, String host) {
        if (origin == null || host == null) {
            return false;
        }
        String trimmed = origin.trim();
        if (trimmed.isEmpty()) {
            return false;
        }
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme();
            String h = uri.getHost();
            if (h == null || scheme == null || !"http".equalsIgnoreCase(scheme) || uri.getUserInfo() != null) {
                return false;
            }
            String expected = uri.getPort() > 0 ? (h + ":" + uri.getPort()) : h;
            return expected.equalsIgnoreCase(host);
        } catch (Exception e) {
            return false;
        }
    }

    static long streamBodyToFile(
            InputStream in,
            File part,
            long expected,
            long maxBytes,
            LanTransferPolicy.PinGate activeGate,
            LongSupplier clock
    ) throws Exception {
        byte[] buf = new byte[LanTransferPolicy.STREAM_CHUNK_BYTES];
        long written = 0L;
        long startMs = clock.getAsLong();
        long deadlineMs = startMs + 10L * 60_000L;
        long lastTouchBytes = 0L;
        activeGate.touch(startMs);
        try (FileOutputStream fos = new FileOutputStream(part)) {
            while (written < expected) {
                long now = clock.getAsLong();
                if (now > deadlineMs) {
                    throw new LanTransferPolicy.TransferException(
                            408, "Request Timeout", "UPLOAD_TIMEOUT", "上传总耗时超出上限。", null, null);
                }
                int want = (int) Math.min(buf.length, expected - written);
                int n = in.read(buf, 0, want);
                if (n < 0) {
                    break;
                }
                written += n;
                if (written > maxBytes) {
                    throw new LanTransferPolicy.TransferException(
                            413, "Payload Too Large", "FILE_TOO_LARGE", "上传数据超出大小上限。", null, null);
                }
                fos.write(buf, 0, n);
                if (written - lastTouchBytes >= 65_536L) {
                    lastTouchBytes = written;
                    activeGate.touch(now);
                }
            }
        }
        return written;
    }

    static JSONObject finalizeUploadedFile(
            File part,
            LanTransferPolicy.UploadSpec spec,
            long written,
            Map<String, String> headers,
            LanTransferInboxStore inboxStore,
            File kbStagingDir,
            LanTransferServer.KbImportHandler kbImporter,
            long nowMs
    ) throws Exception {
        if (spec.target() == LanTransferPolicy.Target.KB) {
            Files.createDirectories(kbStagingDir.toPath());
            File staged = new File(kbStagingDir, "lan_" + UUID.randomUUID() + "." + spec.ext());
            Files.move(part.toPath(), staged.toPath(), StandardCopyOption.REPLACE_EXISTING);
            try {
                String folderName = LanTransferPolicy.sanitizeKbFolderName(headers.get("x-kb-folder"));
                JSONObject kbRes = kbImporter.importFile(staged, spec.cleanName(), folderName);
                JSONObject folder = kbRes.optJSONObject("folder");
                LanTransferInboxStore.KbRecord rec = inboxStore.recordKbImport(
                        folder != null ? folder.optString("folderId", "") : "",
                        folder != null ? folder.optString("name", spec.cleanName())
                                : (folderName != null ? folderName : spec.cleanName()),
                        spec.cleanName(),
                        folder != null ? folder.optInt("chapterCount", 0) : 0,
                        folder != null ? folder.optInt("totalChars", 0) : 0,
                        nowMs
                );
                return new JSONObject()
                        .put("ok", true)
                        .put("target", "kb")
                        .put("folder", folder != null ? folder : new JSONObject())
                        .put("record", rec.toJson());
            } finally {
                staged.delete();
            }
        }
        LanTransferInboxStore.InboxItem item = inboxStore.commitInboxItem(
                part, spec.cleanName(), spec.ext(), written, nowMs);
        return new JSONObject().put("ok", true).put("target", "inbox").put("item", item.toJson());
    }

    static JSONObject buildStatusJson(
            LanTransferInboxStore inboxStore,
            boolean running, int port, List<String> ips, String pin, long expiresAtMs,
            int remainingSec, int lockedSec, boolean lanUnavailable, String lanWarning
    ) {
        JSONObject out = new JSONObject();
        try {
            JSONArray urls = new JSONArray();
            for (String ip : ips) {
                urls.put("http://" + ip + ":" + port);
            }
            JSONArray inboxArr = new JSONArray();
            for (LanTransferInboxStore.InboxItem item : inboxStore.listInboxItems()) {
                inboxArr.put(item.toJson());
            }
            JSONArray kbArr = new JSONArray();
            for (LanTransferInboxStore.KbRecord rec : inboxStore.listKbRecords()) {
                kbArr.put(rec.toJson());
            }
            out.put("ok", true)
                    .put("running", running)
                    .put("port", port)
                    .put("url", urls.length() > 0 ? urls.getString(0) : "")
                    .put("urls", urls)
                    .put("pin", pin)
                    .put("expiresAtMs", expiresAtMs)
                    .put("remainingSeconds", remainingSec)
                    .put("lockedRemainingSeconds", lockedSec)
                    .put("lanUnavailable", lanUnavailable)
                    .put("lanWarning", lanWarning)
                    .put("inboxItems", inboxArr)
                    .put("kbRecords", kbArr);
        } catch (JSONException ignored) {
        }
        return out;
    }

    static JSONObject jsonError(String message) {
        JSONObject obj = new JSONObject();
        try {
            obj.put("ok", false).put("error", message);
        } catch (JSONException ignored) {
        }
        return obj;
    }

    static void sendHtml(OutputStream out, byte[] html) throws IOException {
        String head = "HTTP/1.1 200 OK\r\n"
                + "Content-Type: text/html; charset=utf-8\r\n"
                + "Content-Length: " + html.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "X-Content-Type-Options: nosniff\r\n"
                + "X-Frame-Options: DENY\r\n"
                + "Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'\r\n"
                + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.US_ASCII));
        out.write(html);
        out.flush();
    }

    static void sendJson(
            OutputStream out, int code, String text, JSONObject body, Map<String, String> extraHeaders
    ) throws IOException {
        byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(code).append(' ').append(text).append("\r\n");
        sb.append("Content-Type: application/json; charset=utf-8\r\n");
        sb.append("Content-Length: ").append(bytes.length).append("\r\n");
        sb.append("Cache-Control: no-store\r\n");
        sb.append("X-Content-Type-Options: nosniff\r\n");
        if (extraHeaders != null) {
            for (Map.Entry<String, String> entry : extraHeaders.entrySet()) {
                sb.append(entry.getKey()).append(": ").append(entry.getValue()).append("\r\n");
            }
        }
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
        out.write(bytes);
        out.flush();
    }
}

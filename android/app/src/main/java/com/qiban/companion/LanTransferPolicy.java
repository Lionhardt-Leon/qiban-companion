package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) security contract for temporary LAN web file transfer:
 * limits, CSPRNG 6-digit PIN + constant-time verify + 5-fail/60s lockout + 15-minute idle expiry,
 * filename/path-traversal guards, and target allowlists.
 */
final class LanTransferPolicy {
    static final int PREFERRED_PORT_START = 49188;
    static final int PREFERRED_PORT_END = 49198;
    static final long IDLE_TIMEOUT_MS = 15L * 60L * 1000L;
    static final int MAX_FAILED_PIN_ATTEMPTS = 5;
    static final long PIN_LOCKOUT_MS = 60_000L;
    static final int STREAM_CHUNK_BYTES = 65_536;
    static final int MAX_HEADER_BYTES = 16_384;
    static final long ORPHAN_PART_MAX_AGE_MS = 24L * 60L * 60L * 1000L;
    static final long KB_MAX_BYTES = 32L * 1024L * 1024L;
    static final long INBOX_BACKUP_MAX_BYTES = 64L * 1024L * 1024L;
    static final long INBOX_PACK_MAX_BYTES = 512L * 1024L * 1024L;

    static final Set<String> KB_ALLOWED_EXTS = Set.of("txt", "md", "docx", "zip", "pdf");
    static final Set<String> INBOX_ALLOWED_EXTS = Set.of(
            "qbackup", "qchat", "qvoice", "snowbreak", "qstage", "qmotion", "qcards"
    );
    private static final SecureRandom RNG = new SecureRandom();

    private LanTransferPolicy() {}

    enum Target {
        KB("kb"),
        INBOX("inbox");
        final String wire;
        Target(String wire) { this.wire = wire; }
        static Target parse(String raw) {
            if (raw == null) {
                return null;
            }
            String clean = raw.trim().toLowerCase(Locale.ROOT);
            if ("kb".equals(clean)) {
                return KB;
            }
            if ("inbox".equals(clean)) {
                return INBOX;
            }
            return null;
        }
    }

    static final class TransferException extends Exception {
        private static final long serialVersionUID = 1L;
        final int httpStatus;
        final String statusText;
        final String code;
        final Integer retryAfterSeconds;
        final Integer remainingAttempts;

        TransferException(int httpStatus, String statusText, String code, String message,
                          Integer retryAfterSeconds, Integer remainingAttempts) {
            super(message);
            this.httpStatus = httpStatus;
            this.statusText = statusText;
            this.code = code;
            this.retryAfterSeconds = retryAfterSeconds;
            this.remainingAttempts = remainingAttempts;
        }

        JSONObject toPayload() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("ok", false);
                obj.put("code", code);
                obj.put("error", getMessage());
                if (retryAfterSeconds != null) {
                    obj.put("locked", true);
                    obj.put("lockedRemainingSeconds", retryAfterSeconds.intValue());
                }
                if (remainingAttempts != null) {
                    obj.put("remainingAttempts", remainingAttempts.intValue());
                }
            } catch (JSONException ignored) {
            }
            return obj;
        }
    }

    record UploadSpec(Target target, String cleanName, String ext, long maxBytes) {}
    record InterfaceCandidate(String interfaceName, String ipv4, boolean isUp, boolean isLoopback) {}
    record KindMeta(String kind, String label) {}

    static final class PinGate {
        private String pin;
        private int failedAttempts;
        private long lockedUntilMs;
        private long expiresAtMs;

        PinGate(String pin, long nowMs) {
            this.pin = pin;
            this.expiresAtMs = nowMs + IDLE_TIMEOUT_MS;
        }

        synchronized String pin() { return pin; }
        synchronized long expiresAtMs() { return expiresAtMs; }
        synchronized boolean isExpired(long nowMs) { return nowMs >= expiresAtMs; }

        synchronized int remainingIdleSeconds(long nowMs) {
            long diff = expiresAtMs - nowMs;
            return diff <= 0L ? 0 : (int) ((diff + 999L) / 1000L);
        }

        synchronized int lockedRemainingSeconds(long nowMs) {
            long diff = lockedUntilMs - nowMs;
            return diff <= 0L ? 0 : (int) Math.max(1L, (diff + 999L) / 1000L);
        }

        synchronized void touch(long nowMs) {
            this.expiresAtMs = nowMs + IDLE_TIMEOUT_MS;
        }

        synchronized void rotatePin(String newPin, long nowMs) {
            this.pin = newPin;
            this.failedAttempts = 0;
            this.lockedUntilMs = 0L;
            this.expiresAtMs = nowMs + IDLE_TIMEOUT_MS;
        }

        synchronized void verifyOrThrow(String providedPin, long nowMs) throws TransferException {
            if (nowMs >= expiresAtMs) {
                throw new TransferException(410, "Gone", "SESSION_EXPIRED",
                        "快传会话已超过 15 分钟自动关闭。", null, null);
            }
            if (lockedUntilMs > 0L) {
                if (nowMs < lockedUntilMs) {
                    int sec = lockedRemainingSeconds(nowMs);
                    throw new TransferException(429, "Too Many Requests", "PIN_LOCKED",
                            "PIN 连续错误 5 次，已锁定 " + sec + " 秒。", sec, null);
                }
                lockedUntilMs = 0L;
                failedAttempts = 0;
            }
            String candidate = providedPin == null ? "" : providedPin.trim();
            if (!candidate.isEmpty() && constantTimeEquals(candidate, pin)) {
                failedAttempts = 0;
                lockedUntilMs = 0L;
                expiresAtMs = nowMs + IDLE_TIMEOUT_MS;
                return;
            }
            failedAttempts++;
            if (failedAttempts >= MAX_FAILED_PIN_ATTEMPTS) {
                failedAttempts = 0;
                lockedUntilMs = nowMs + PIN_LOCKOUT_MS;
                int sec = (int) (PIN_LOCKOUT_MS / 1000L);
                throw new TransferException(429, "Too Many Requests", "PIN_LOCKED",
                        "PIN 连续错误 5 次，已锁定 " + sec + " 秒。", sec, null);
            }
            int remain = Math.max(0, MAX_FAILED_PIN_ATTEMPTS - failedAttempts);
            throw new TransferException(401, "Unauthorized", "UNAUTHORIZED",
                    "PIN 校验失败（剩余 " + remain + " 次尝试）。", null, remain);
        }
    }

    static String generatePin() {
        return String.format(Locale.ROOT, "%06d", RNG.nextInt(1_000_000));
    }

    static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) {
            return false;
        }
        try {
            MessageDigest mdA = MessageDigest.getInstance("SHA-256");
            MessageDigest mdB = MessageDigest.getInstance("SHA-256");
            return MessageDigest.isEqual(
                    mdA.digest(a.getBytes(StandardCharsets.UTF_8)),
                    mdB.digest(b.getBytes(StandardCharsets.UTF_8))
            );
        } catch (Exception e) {
            return false;
        }
    }

    static JSONObject maxSizesSummary() {
        JSONObject obj = new JSONObject();
        try {
            obj.put("kbBytes", KB_MAX_BYTES);
            obj.put("backupBytes", INBOX_BACKUP_MAX_BYTES);
            obj.put("packBytes", INBOX_PACK_MAX_BYTES);
        } catch (JSONException ignored) {
        }
        return obj;
    }

    static UploadSpec validateUploadSpec(String rawTarget, String rawFileName) throws TransferException {
        Target target = Target.parse(rawTarget);
        if (target == null) {
            throw new TransferException(400, "Bad Request", "INVALID_TARGET",
                    "无效的上传目标（仅支持 kb 或 inbox）。", null, null);
        }
        String cleanName = sanitizeFilename(rawFileName);
        int dot = cleanName.lastIndexOf('.');
        String ext = dot > 0 && dot < cleanName.length() - 1
                ? cleanName.substring(dot + 1).toLowerCase(Locale.ROOT)
                : "";
        if (ext.isEmpty()) {
            throw new TransferException(400, "Bad Request", "UNSUPPORTED_EXTENSION", "文件缺少扩展名。", null, null);
        }
        return new UploadSpec(target, cleanName, ext, maxAllowedBytes(target, ext));
    }

    static boolean isBidiControl(char c) {
        return (c >= '\u202A' && c <= '\u202E')
                || (c >= '\u2066' && c <= '\u2069')
                || c == '\u200E'
                || c == '\u200F'
                || c == '\u061C';
    }

    static String sanitizeFilename(String rawHeader) throws TransferException {
        String trimmed = rawHeader == null ? "" : rawHeader.trim();
        if (trimmed.isEmpty()) {
            throw new TransferException(400, "Bad Request", "BAD_REQUEST", "缺少文件名。", null, null);
        }
        String decoded = LanTransferNetworkGuard.decodePercentSafe(trimmed);
        if (decoded.indexOf('\0') >= 0 || decoded.contains("/") || decoded.contains("\\")
                || decoded.contains("..") || decoded.contains(":")) {
            throw new TransferException(400, "Bad Request", "PATH_TRAVERSAL",
                    "文件名包含非法路径分隔符或穿越片段，已拦截。", null, null);
        }
        StringBuilder sb = new StringBuilder(decoded.length());
        for (int i = 0; i < decoded.length(); i++) {
            char c = decoded.charAt(i);
            if (c < 0x20 || c == 0x7F || isBidiControl(c) || "\"<>|*?".indexOf(c) >= 0) {
                continue;
            }
            sb.append(c);
        }
        String clean = sb.toString().trim();
        if (clean.isEmpty() || ".".equals(clean) || "..".equals(clean)
                || clean.contains("..") || clean.indexOf('/') >= 0
                || clean.indexOf('\\') >= 0 || clean.indexOf(':') >= 0
                || clean.getBytes(StandardCharsets.UTF_8).length > 180) {
            throw new TransferException(400, "Bad Request", "PATH_TRAVERSAL", "文件名无效或过长。", null, null);
        }
        return clean;
    }

    static String sanitizeKbFolderName(String rawHeader) {
        if (rawHeader == null || rawHeader.trim().isEmpty()) {
            return null;
        }
        String decoded = LanTransferNetworkGuard.decodePercentSafe(rawHeader.trim());
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < decoded.length() && sb.length() < 60; i++) {
            char c = decoded.charAt(i);
            if (c < 0x20 || c == 0x7F || isBidiControl(c) || "/\\:*?\"<>|".indexOf(c) >= 0) {
                continue;
            }
            sb.append(c);
        }
        String clean = sb.toString().trim();
        return clean.isEmpty() ? null : clean;
    }

    static long maxAllowedBytes(Target target, String ext) throws TransferException {
        String lower = ext.toLowerCase(Locale.ROOT);
        if (target == Target.KB) {
            if (!KB_ALLOWED_EXTS.contains(lower)) {
                throw new TransferException(400, "Bad Request", "UNSUPPORTED_EXTENSION",
                        "知识库仅支持 .txt / .md / .docx / .zip / .pdf 文件。", null, null);
            }
            return KB_MAX_BYTES;
        }
        if (!INBOX_ALLOWED_EXTS.contains(lower)) {
            throw new TransferException(400, "Bad Request", "UNSUPPORTED_EXTENSION",
                    "收件箱不支持 ." + lower + " 格式文件。", null, null);
        }
        return ("qbackup".equals(lower) || "qchat".equals(lower)) ? INBOX_BACKUP_MAX_BYTES : INBOX_PACK_MAX_BYTES;
    }

    static KindMeta kindMeta(String ext) {
        return switch (ext == null ? "" : ext.toLowerCase(Locale.ROOT)) {
            case "qbackup" -> new KindMeta("backup", "完整备份包");
            case "qvoice" -> new KindMeta("voice", "离线语音包");
            case "snowbreak" -> new KindMeta("model", "3D 角色包");
            case "qstage" -> new KindMeta("portrait", "2D 动态立绘");
            case "qmotion" -> new KindMeta("motion", "3D 通用动作包");
            case "qcards" -> new KindMeta("cards", "牌桌视听包");
            case "qchat" -> new KindMeta("chat", "旧版通讯包");
            default -> new KindMeta("unknown", "未知文件");
        };
    }
}

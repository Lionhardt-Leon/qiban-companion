package com.qiban.companion;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Pure-JVM (zero android.*) models, ID validator, magic-byte sniffer, and atomic file writer
 * supporting {@link ToolMediaCacheStore}.
 */
final class ToolMediaCacheCodec {
    private ToolMediaCacheCodec() {}

    static final class MediaFormat {
        final String mime;
        final String ext;

        MediaFormat(String mime, String ext) {
            this.mime = mime;
            this.ext = ext;
        }
    }

    static final class CacheResult {
        final String id;
        final String mime;
        final int bytes;
        final int evictedCount;
        final long totalBytes;
        final boolean usedFallback;

        CacheResult(String id, String mime, int bytes, int evictedCount, long totalBytes) {
            this(id, mime, bytes, evictedCount, totalBytes, false);
        }

        CacheResult(String id, String mime, int bytes, int evictedCount, long totalBytes, boolean usedFallback) {
            this.id = id;
            this.mime = mime;
            this.bytes = bytes;
            this.evictedCount = evictedCount;
            this.totalBytes = totalBytes;
            this.usedFallback = usedFallback;
        }
    }

    static final class CachedImage {
        final String mime;
        final byte[] data;

        CachedImage(String mime, byte[] data) {
            this.mime = mime;
            this.data = data;
        }
    }

    static final class CacheStats {
        final int count;
        final long totalBytes;
        final List<String> ids;

        CacheStats(int count, long totalBytes, List<String> ids) {
            this.count = count;
            this.totalBytes = totalBytes;
            this.ids = ids;
        }
    }

    static final class MediaCacheException extends IOException {
        private static final long serialVersionUID = 1L;
        final int httpStatus;

        MediaCacheException(int httpStatus, String message) {
            super(message);
            this.httpStatus = httpStatus;
        }
    }

    static boolean isValidImageId(String id) {
        if (id == null || id.isEmpty() || id.length() > 80) {
            return false;
        }
        for (int i = 0; i < id.length(); i++) {
            char c = id.charAt(i);
            boolean ok = (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z')
                    || (c >= 'a' && c <= 'z') || c == '_' || c == '-';
            if (!ok) {
                return false;
            }
        }
        return true;
    }

    static String deriveId(String url) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(url.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder("img_");
            for (int i = 0; i < 8; i++) {
                sb.append(String.format(Locale.ROOT, "%02x", digest[i] & 0xff));
            }
            return sb.toString();
        } catch (Exception e) {
            return "img_fallback";
        }
    }

    static MediaFormat detectImageFormat(byte[] data) {
        if (data == null || data.length < 12) {
            return null;
        }
        int b0 = data[0] & 0xff;
        int b1 = data[1] & 0xff;
        int b2 = data[2] & 0xff;
        int b3 = data[3] & 0xff;
        if (b0 == 0xFF && b1 == 0xD8 && b2 == 0xFF) {
            return new MediaFormat("image/jpeg", "jpg");
        }
        if (b0 == 0x89 && b1 == 0x50 && b2 == 0x4E && b3 == 0x47
                && (data[4] & 0xff) == 0x0D && (data[5] & 0xff) == 0x0A
                && (data[6] & 0xff) == 0x1A && (data[7] & 0xff) == 0x0A) {
            return new MediaFormat("image/png", "png");
        }
        if (b0 == 0x47 && b1 == 0x49 && b2 == 0x46 && b3 == 0x38
                && ((data[4] & 0xff) == 0x37 || (data[4] & 0xff) == 0x39)
                && (data[5] & 0xff) == 0x61) {
            return new MediaFormat("image/gif", "gif");
        }
        if (b0 == 0x52 && b1 == 0x49 && b2 == 0x46 && b3 == 0x46
                && (data[8] & 0xff) == 0x57 && (data[9] & 0xff) == 0x45
                && (data[10] & 0xff) == 0x42 && (data[11] & 0xff) == 0x50) {
            return new MediaFormat("image/webp", "webp");
        }
        return null;
    }

    static final int MAX_MEDIA_REDIRECT_HOPS = 2;

    static final class DownloadOutcome {
        final ToolHttpTransport.HttpResponse response;
        final String finalUrl;

        DownloadOutcome(ToolHttpTransport.HttpResponse response, String finalUrl) {
            this.response = response;
            this.finalUrl = finalUrl;
        }
    }

    static boolean isMediaCachePath(String rawPath) {
        if (rawPath == null || rawPath.isEmpty()) {
            return false;
        }
        if (rawPath.contains("..") || rawPath.indexOf('\\') >= 0) {
            return false;
        }
        return "/api/tools/media-cache".equals(rawPath) || rawPath.endsWith("/api/tools/media-cache");
    }

    static DownloadOutcome downloadImageWithSafeRedirects(
            String initialUrl,
            int maxBytes,
            ToolHttpTransport transport
    ) throws IOException {
        Map<String, String> headers = Map.of(
                "Accept", "image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5",
                "User-Agent", ToolSearchFetchHelpers.DESKTOP_USER_AGENT
        );
        String currentUrl = initialUrl;
        for (int hop = 0; hop <= MAX_MEDIA_REDIRECT_HOPS; hop++) {
            ToolHttpTransport.HttpResponse resp;
            try {
                resp = transport.sendAllowingRedirectStatus("GET", currentUrl, headers, null, maxBytes);
            } catch (ToolUrlGuard.BlockedUrlException blocked) {
                throw blocked;
            } catch (IOException e) {
                throw new MediaCacheException(502, "media download failed: " + e.getMessage());
            }
            int code = resp.statusCode;
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                if (hop >= MAX_MEDIA_REDIRECT_HOPS) {
                    throw new MediaCacheException(502, "media download failed: too many redirects");
                }
                String loc = resp.headers != null ? resp.headers.get("location") : null;
                if (loc == null || loc.trim().isEmpty()) {
                    throw new MediaCacheException(502, "media download failed: redirect missing Location");
                }
                String resolved;
                try {
                    resolved = URI.create(currentUrl).resolve(loc.trim()).toString();
                } catch (IllegalArgumentException e) {
                    throw new MediaCacheException(502, "media download failed: invalid redirect Location");
                }
                currentUrl = ToolUrlGuard.validatePublicHttpUrl(resolved).toString();
                continue;
            }
            return new DownloadOutcome(resp, currentUrl);
        }
        throw new MediaCacheException(502, "media download failed: too many redirects");
    }

    static final class VerifiedDownload {
        final byte[] data;
        final MediaFormat format;
        final String finalUrl;
        final boolean usedFallback;

        VerifiedDownload(byte[] data, MediaFormat format, String finalUrl, boolean usedFallback) {
            this.data = data;
            this.format = format;
            this.finalUrl = finalUrl;
            this.usedFallback = usedFallback;
        }
    }

    static VerifiedDownload downloadVerifiedWithFallback(
            String primaryUrl,
            String fallbackUrl,
            int maxBytes,
            ToolHttpTransport transport
    ) throws IOException {
        try {
            return downloadAndVerifySingle(primaryUrl, maxBytes, transport, false);
        } catch (IOException primaryErr) {
            String safeFallback = validateDistinctFallback(fallbackUrl, primaryUrl);
            if (safeFallback == null) {
                throw primaryErr;
            }
            return downloadAndVerifySingle(safeFallback, maxBytes, transport, true);
        }
    }

    private static String validateDistinctFallback(String fallbackUrl, String primaryUrl) {
        if (fallbackUrl == null || fallbackUrl.trim().isEmpty()) {
            return null;
        }
        String trimmed = fallbackUrl.trim();
        if (trimmed.equals(primaryUrl)) {
            return null;
        }
        try {
            return ToolUrlGuard.validatePublicHttpUrl(trimmed).toString();
        } catch (ToolUrlGuard.BlockedUrlException ignored) {
            return null;
        }
    }

    private static VerifiedDownload downloadAndVerifySingle(
            String url,
            int maxBytes,
            ToolHttpTransport transport,
            boolean usedFallback
    ) throws IOException {
        DownloadOutcome outcome = downloadImageWithSafeRedirects(url, maxBytes, transport);
        ToolHttpTransport.HttpResponse resp = outcome.response;
        if (resp.statusCode < 200 || resp.statusCode >= 300) {
            throw new MediaCacheException(502, "media download HTTP " + resp.statusCode);
        }
        if (resp.body.length > maxBytes) {
            throw new MediaCacheException(422, "image exceeds 5 MiB size limit");
        }
        MediaFormat format = detectImageFormat(resp.body);
        if (format == null) {
            throw new MediaCacheException(422, "unsupported or corrupted image magic bytes");
        }
        return new VerifiedDownload(resp.body, format, outcome.finalUrl, usedFallback);
    }

    static void atomicWrite(File target, byte[] data) throws IOException {
        File tmp = new File(target.getParentFile(), "." + target.getName() + "." + java.util.UUID.randomUUID() + ".tmp");
        try {
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(data);
            }
            try {
                Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException atomicUnsupported) {
                Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
            tmp = null;
        } finally {
            if (tmp != null) {
                tmp.delete();
            }
        }
    }
}

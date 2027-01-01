package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.function.LongSupplier;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) anti-410 local thumbnail disk cache under
 * {@code <cacheDir>/QibanToolMediaCache} (strictly excluded from {@code .qbackup} v2).
 * Enforces 5 MiB per-image cap, strict JPEG/PNG/WebP/GIF magic-byte check,
 * atomic file writes, and 50 MiB LRU automatic eviction.
 */
final class ToolMediaCacheStore {
    static final int DEFAULT_MAX_ITEM_BYTES = 5 * 1024 * 1024;
    static final int DEFAULT_MAX_TOTAL_BYTES = 50 * 1024 * 1024;
    static final String CACHE_DIR_NAME = "QibanToolMediaCache";

    private static final class IndexEntry {
        final String id;
        final String fileName;
        final String mime;
        final int bytes;
        final String sourceUrl;
        final long createdAtMs;
        long lastAccessMs;

        IndexEntry(String id, String fileName, String mime, int bytes, String sourceUrl, long createdAtMs, long lastAccessMs) {
            this.id = id;
            this.fileName = fileName;
            this.mime = mime;
            this.bytes = bytes;
            this.sourceUrl = sourceUrl;
            this.createdAtMs = createdAtMs;
            this.lastAccessMs = lastAccessMs;
        }
    }

    private final File directory;
    private final int maxItemBytes;
    private final long maxTotalBytes;
    private final LongSupplier clockMs;
    private final Map<String, IndexEntry> entries = new HashMap<>();
    private final ConcurrentHashMap<String, CompletableFuture<ToolMediaCacheCodec.CacheResult>> inFlightById =
            new ConcurrentHashMap<>();
    private boolean indexLoaded = false;
    private long lastAccessPersistMs = 0L;

    ToolMediaCacheStore(File directory) {
        this(directory, DEFAULT_MAX_ITEM_BYTES, DEFAULT_MAX_TOTAL_BYTES, System::currentTimeMillis);
    }

    ToolMediaCacheStore(File directory, int maxItemBytes, long maxTotalBytes, LongSupplier clockMs) {
        this.directory = directory;
        this.maxItemBytes = Math.max(1024, maxItemBytes);
        this.maxTotalBytes = Math.max(this.maxItemBytes, maxTotalBytes);
        this.clockMs = clockMs != null ? clockMs : System::currentTimeMillis;
    }

    File directory() {
        return directory;
    }

    ToolMediaCacheCodec.CacheResult cacheRemoteImage(
            String requestedId,
            String urlString,
            ToolHttpTransport transport
    ) throws IOException {
        return cacheRemoteImage(requestedId, urlString, null, transport);
    }

    ToolMediaCacheCodec.CacheResult cacheRemoteImage(
            String requestedId,
            String urlString,
            String fallbackUrlString,
            ToolHttpTransport transport
    ) throws IOException {
        String validUrl = ToolUrlGuard.validatePublicHttpUrl(urlString).toString();
        String targetId;
        if (requestedId != null && !requestedId.trim().isEmpty()) {
            targetId = requestedId.trim();
            if (!ToolMediaCacheCodec.isValidImageId(targetId)) {
                throw new ToolMediaCacheCodec.MediaCacheException(422, "invalid media cache id");
            }
        } else {
            targetId = ToolMediaCacheCodec.deriveId(validUrl);
        }

        ToolMediaCacheCodec.CacheResult hit = existingIfCached(targetId);
        if (hit != null) {
            return hit;
        }

        CompletableFuture<ToolMediaCacheCodec.CacheResult> fresh = new CompletableFuture<>();
        CompletableFuture<ToolMediaCacheCodec.CacheResult> existing = inFlightById.putIfAbsent(targetId, fresh);
        if (existing != null) {
            return awaitSharedFlight(existing);
        }

        try {
            ToolMediaCacheCodec.CacheResult recheck = existingIfCached(targetId);
            if (recheck != null) {
                fresh.complete(recheck);
                return recheck;
            }
            ToolMediaCacheCodec.VerifiedDownload dl = ToolMediaCacheCodec.downloadVerifiedWithFallback(
                    validUrl, fallbackUrlString, maxItemBytes, transport
            );
            ToolMediaCacheCodec.CacheResult stored = storeVerified(
                    targetId, dl.data, dl.format.mime, dl.format.ext, dl.finalUrl, dl.usedFallback
            );
            fresh.complete(stored);
            return stored;
        } catch (Throwable err) {
            fresh.completeExceptionally(err);
            if (err instanceof IOException ioe) {
                throw ioe;
            }
            if (err instanceof RuntimeException re) {
                throw re;
            }
            throw new IOException(err.getMessage(), err);
        } finally {
            inFlightById.remove(targetId, fresh);
        }
    }

    private static ToolMediaCacheCodec.CacheResult awaitSharedFlight(
            CompletableFuture<ToolMediaCacheCodec.CacheResult> flight
    ) throws IOException {
        try {
            return flight.get();
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new IOException("media download interrupted", ie);
        } catch (ExecutionException ee) {
            Throwable cause = ee.getCause();
            if (cause instanceof IOException ioe) {
                throw ioe;
            }
            if (cause instanceof RuntimeException re) {
                throw re;
            }
            throw new IOException(cause != null ? cause.getMessage() : "media download failed", cause);
        }
    }

    synchronized ToolMediaCacheCodec.CacheResult storeVerified(
            String id, byte[] data, String mime, String ext, String sourceUrl
    ) throws IOException {
        return storeVerified(id, data, mime, ext, sourceUrl, false);
    }

    synchronized ToolMediaCacheCodec.CacheResult storeVerified(
            String id, byte[] data, String mime, String ext, String sourceUrl, boolean usedFallback
    ) throws IOException {
        if (!ToolMediaCacheCodec.isValidImageId(id)) {
            throw new ToolMediaCacheCodec.MediaCacheException(422, "invalid media cache id");
        }
        if (data == null || data.length > maxItemBytes) {
            throw new ToolMediaCacheCodec.MediaCacheException(422, "image exceeds 5 MiB size limit");
        }
        if (ToolMediaCacheCodec.detectImageFormat(data) == null) {
            throw new ToolMediaCacheCodec.MediaCacheException(422, "unsupported or corrupted image magic bytes");
        }
        if (!directory.exists() && !directory.mkdirs() && !directory.isDirectory()) {
            throw new IOException("unable to create media cache directory");
        }
        loadIndexLocked();
        long now = clockMs.getAsLong();
        IndexEntry prev = entries.get(id);
        if (prev != null) {
            new File(directory, prev.fileName).delete();
        }
        String fileName = id + "." + ext;
        File target = new File(directory, fileName);
        ToolMediaCacheCodec.atomicWrite(target, data);
        entries.put(id, new IndexEntry(id, fileName, mime, data.length, sourceUrl, now, now));
        int evicted = evictIfNeededLocked(id);
        saveIndexLocked();
        return new ToolMediaCacheCodec.CacheResult(id, mime, data.length, evicted, totalBytesLocked(), usedFallback);
    }

    synchronized ToolMediaCacheCodec.CachedImage readCachedImage(String id) {
        if (!ToolMediaCacheCodec.isValidImageId(id)) {
            return null;
        }
        loadIndexLocked();
        IndexEntry entry = entries.get(id);
        if (entry == null) {
            return null;
        }
        File file = new File(directory, entry.fileName);
        if (!file.isFile()) {
            entries.remove(id);
            saveIndexLocked();
            return null;
        }
        try {
            byte[] data = Files.readAllBytes(file.toPath());
            long now = clockMs.getAsLong();
            entry.lastAccessMs = now;
            if (now - lastAccessPersistMs >= 30_000L) {
                lastAccessPersistMs = now;
                saveIndexLocked();
            }
            return new ToolMediaCacheCodec.CachedImage(entry.mime, data);
        } catch (IOException e) {
            return null;
        }
    }

    synchronized ToolMediaCacheCodec.CacheStats snapshotStats() {
        loadIndexLocked();
        return new ToolMediaCacheCodec.CacheStats(
                entries.size(),
                totalBytesLocked(),
                new ArrayList<>(new TreeSet<>(entries.keySet()))
        );
    }

    private synchronized ToolMediaCacheCodec.CacheResult existingIfCached(String id) {
        loadIndexLocked();
        IndexEntry entry = entries.get(id);
        if (entry == null) {
            return null;
        }
        File file = new File(directory, entry.fileName);
        if (!file.isFile()) {
            entries.remove(id);
            saveIndexLocked();
            return null;
        }
        entry.lastAccessMs = clockMs.getAsLong();
        saveIndexLocked();
        return new ToolMediaCacheCodec.CacheResult(entry.id, entry.mime, entry.bytes, 0, totalBytesLocked());
    }

    private File indexFile() {
        return new File(directory, "index.json");
    }

    private void loadIndexLocked() {
        if (indexLoaded) {
            return;
        }
        indexLoaded = true;
        File idx = indexFile();
        if (!idx.isFile()) {
            return;
        }
        try {
            String raw = new String(Files.readAllBytes(idx.toPath()), StandardCharsets.UTF_8);
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject row = arr.optJSONObject(i);
                if (row == null) {
                    continue;
                }
                String id = row.optString("id", "");
                String fileName = row.optString("fileName", "");
                if (ToolMediaCacheCodec.isValidImageId(id)
                        && !fileName.isEmpty()
                        && !fileName.contains("/")
                        && !fileName.contains("\\")
                        && !fileName.contains("..")
                        && new File(directory, fileName).isFile()) {
                    entries.put(id, new IndexEntry(
                            id, fileName, row.optString("mime", "image/png"),
                            row.optInt("bytes", 0), row.optString("sourceUrl", ""),
                            row.optLong("createdAtMs", 0L), row.optLong("lastAccessMs", 0L)
                    ));
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void saveIndexLocked() {
        try {
            if (!directory.exists()) {
                directory.mkdirs();
            }
            List<IndexEntry> sorted = new ArrayList<>(entries.values());
            sorted.sort(Comparator.comparing(e -> e.id));
            JSONArray arr = new JSONArray();
            for (IndexEntry e : sorted) {
                arr.put(new JSONObject()
                        .put("id", e.id).put("fileName", e.fileName).put("mime", e.mime)
                        .put("bytes", e.bytes).put("sourceUrl", e.sourceUrl)
                        .put("createdAtMs", e.createdAtMs).put("lastAccessMs", e.lastAccessMs));
            }
            ToolMediaCacheCodec.atomicWrite(indexFile(), arr.toString().getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
        }
    }

    private long totalBytesLocked() {
        long sum = 0L;
        for (IndexEntry e : entries.values()) {
            sum += e.bytes;
        }
        return sum;
    }

    private int evictIfNeededLocked(String preservingId) {
        long total = totalBytesLocked();
        if (total <= maxTotalBytes) {
            return 0;
        }
        List<IndexEntry> victims = new ArrayList<>();
        for (IndexEntry e : entries.values()) {
            if (!e.id.equals(preservingId)) {
                victims.add(e);
            }
        }
        victims.sort(Comparator.comparingLong((IndexEntry e) -> e.lastAccessMs)
                .thenComparingLong(e -> e.createdAtMs));
        int evicted = 0;
        for (IndexEntry candidate : victims) {
            if (total <= maxTotalBytes) {
                break;
            }
            entries.remove(candidate.id);
            new File(directory, candidate.fileName).delete();
            total -= candidate.bytes;
            evicted++;
        }
        return evicted;
    }
}

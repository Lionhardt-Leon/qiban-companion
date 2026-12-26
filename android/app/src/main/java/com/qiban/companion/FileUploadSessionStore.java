package com.qiban.companion;

import java.io.*;
import java.util.*;
import java.util.function.LongSupplier;

/**
 * Pure-JVM (zero android.*) state machine for chunked file uploads and temp-file cleanup.
 * Enforces size/chunk/concurrency caps, filename sanitization, idle-timeout sweeping,
 * strict Base64 chunk decoding, and deterministic cleanup on cancel or host destruction.
 */
final class FileUploadSessionStore implements AutoCloseable {
    static final long MAX_UPLOAD_BYTES = 300L * 1024 * 1024;
    static final int MAX_CHUNK_BYTES = 65536;
    static final int MAX_CONCURRENT_SESSIONS = 2;
    static final long DEFAULT_SESSION_TIMEOUT_MS = 15L * 60 * 1000;
    private static final int MAX_FILENAME_CHARS = 180;

    record CompletedUpload(File file, String name, long size) {}

    private static final class Session {
        final File file;
        final FileOutputStream out;
        final String name;
        final long expectedSize;
        long writtenBytes;
        long lastActivityMs;
        boolean closed;

        Session(File file, FileOutputStream out, String name, long expectedSize, long nowMs) {
            this.file = file;
            this.out = out;
            this.name = name;
            this.expectedSize = expectedSize;
            this.lastActivityMs = nowMs;
        }

        synchronized void closeAndDelete() {
            if (closed) {
                return;
            }
            closed = true;
            closeQuietly(out);
            file.delete();
        }
    }

    private final File cacheDir;
    private final LongSupplier clockMs;
    private final long maxUploadBytes;
    private final int maxChunkBytes;
    private final int maxConcurrentSessions;
    private final long sessionTimeoutMs;

    private final Object sessionsLock = new Object();
    private final Map<String, Session> sessions = new HashMap<>();
    private volatile boolean closed = false;

    FileUploadSessionStore(File cacheDir) {
        this(cacheDir, System::currentTimeMillis, MAX_UPLOAD_BYTES, MAX_CHUNK_BYTES,
                MAX_CONCURRENT_SESSIONS, DEFAULT_SESSION_TIMEOUT_MS);
    }

    FileUploadSessionStore(File cacheDir, LongSupplier clockMs, long maxUploadBytes,
            int maxChunkBytes, int maxConcurrentSessions, long sessionTimeoutMs) {
        this.cacheDir = cacheDir;
        this.clockMs = clockMs;
        this.maxUploadBytes = maxUploadBytes;
        this.maxChunkBytes = maxChunkBytes;
        this.maxConcurrentSessions = maxConcurrentSessions;
        this.sessionTimeoutMs = sessionTimeoutMs;
    }

    boolean isClosed() {
        return closed;
    }

    int activeSessionCount() {
        synchronized (sessionsLock) {
            return sessions.size();
        }
    }

    String begin(String rawName, long expectedSize) throws IOException {
        if (closed) {
            throw new IOException("文件传输已关闭。");
        }
        pruneExpired();
        if (expectedSize < 0 || expectedSize > maxUploadBytes) {
            throw new IOException("文件过大或有其他保存任务。");
        }
        if (!cacheDir.isDirectory() && !cacheDir.mkdirs() && !cacheDir.isDirectory()) {
            throw new IOException("无法创建缓存目录。");
        }
        synchronized (sessionsLock) {
            if (closed) {
                throw new IOException("文件传输已关闭。");
            }
            if (sessions.size() >= maxConcurrentSessions) {
                throw new IOException("文件过大或有其他保存任务。");
            }
            String safeName = sanitizeFileName(rawName, "export.zip");
            File tempFile = File.createTempFile("qiban-export-", ".tmp", cacheDir);
            FileOutputStream out = null;
            try {
                out = new FileOutputStream(tempFile);
                Session session = new Session(tempFile, out, safeName, expectedSize, clockMs.getAsLong());
                String id = UUID.randomUUID().toString();
                sessions.put(id, session);
                return id;
            } catch (IOException | RuntimeException error) {
                closeQuietly(out);
                tempFile.delete();
                throw error;
            }
        }
    }

    long writeChunk(String id, long offset, String base64Data) throws IOException {
        if (closed || lookupSession(id) == null) {
            throw new IOException("文件任务已取消。");
        }
        return writeChunk(id, offset, decodeBase64Chunk(base64Data));
    }

    long writeChunk(String id, long offset, byte[] data) throws IOException {
        if (data == null) {
            throw new IOException("文件分片顺序无效。");
        }
        Session session = lookupSession(id);
        if (closed || session == null) {
            throw new IOException("文件任务已取消。");
        }
        long now = clockMs.getAsLong();
        boolean expired = false;
        synchronized (session) {
            if (session.closed || closed) {
                throw new IOException("文件任务已取消。");
            }
            if (isExpired(session, now)) {
                expired = true;
            } else {
                if (data.length > maxChunkBytes || offset < 0 || offset != session.writtenBytes
                        || session.writtenBytes + data.length > session.expectedSize) {
                    throw new IOException("文件分片顺序无效。");
                }
                session.out.write(data);
                session.writtenBytes += data.length;
                session.lastActivityMs = now;
                return session.writtenBytes;
            }
        }
        if (expired) {
            synchronized (sessionsLock) {
                if (sessions.get(id) == session) {
                    sessions.remove(id);
                }
            }
            session.closeAndDelete();
        }
        throw new IOException("文件任务已取消。");
    }

    CompletedUpload finish(String id) throws IOException {
        Session session = removeSession(id);
        if (session == null) {
            throw new IOException("文件任务不存在。");
        }
        synchronized (session) {
            if (session.closed) {
                throw new IOException("文件任务不存在。");
            }
            session.closed = true;
            try {
                session.out.close();
            } catch (IOException e) {
                session.file.delete();
                throw e;
            }
            if (closed) {
                session.file.delete();
                throw new IOException("文件传输已关闭。");
            }
            if (session.writtenBytes != session.expectedSize) {
                session.file.delete();
                throw new IOException("文件不完整。");
            }
            return new CompletedUpload(session.file, session.name, session.expectedSize);
        }
    }

    boolean cancel(String id) {
        Session session = removeSession(id);
        if (session == null) {
            return false;
        }
        session.closeAndDelete();
        return true;
    }

    int pruneExpired() {
        long now = clockMs.getAsLong();
        List<Session> expired = new ArrayList<>();
        synchronized (sessionsLock) {
            Iterator<Map.Entry<String, Session>> it = sessions.entrySet().iterator();
            while (it.hasNext()) {
                Session session = it.next().getValue();
                if (isExpired(session, now)) {
                    expired.add(session);
                    it.remove();
                }
            }
        }
        for (Session session : expired) {
            session.closeAndDelete();
        }
        return expired.size();
    }

    @Override
    public void close() {
        closed = true;
        List<Session> openSessions;
        synchronized (sessionsLock) {
            openSessions = new ArrayList<>(sessions.values());
            sessions.clear();
        }
        for (Session session : openSessions) {
            session.closeAndDelete();
        }
    }

    static String sanitizeFileName(String rawName, String fallback) {
        String safeFallback = (fallback == null || fallback.isEmpty()) ? "export.zip" : fallback;
        if (rawName == null) {
            return safeFallback;
        }
        StringBuilder sb = new StringBuilder(rawName.length());
        for (int i = 0; i < rawName.length(); i++) {
            char c = rawName.charAt(i);
            if (c >= 0x20 && c != 0x7F) {
                sb.append((c == '/' || c == '\\') ? '_' : c);
            }
        }
        String cleaned = sb.toString().trim();
        while (cleaned.contains("..")) {
            cleaned = cleaned.replace("..", "_");
        }
        if (cleaned.length() > MAX_FILENAME_CHARS) {
            cleaned = cleaned.substring(0, MAX_FILENAME_CHARS);
        }
        return (cleaned.isEmpty() || ".".equals(cleaned)) ? safeFallback : cleaned;
    }

    static byte[] decodeBase64Chunk(String base64) throws IOException {
        if (base64 == null) {
            throw new IOException("文件分片编码无效。");
        }
        String cleaned = base64;
        for (int i = 0; i < base64.length(); i++) {
            char c = base64.charAt(i);
            if (c == ' ' || c == '\n' || c == '\r' || c == '\t') {
                cleaned = base64.replaceAll("[\\t\\n\\r ]+", "");
                break;
            }
        }
        try {
            return Base64.getDecoder().decode(cleaned);
        } catch (IllegalArgumentException e) {
            throw new IOException("文件分片编码无效。", e);
        }
    }

    static long copyStream(InputStream in, OutputStream out, int bufferSize,
            long maxBytes, String overLimitMessage) throws IOException {
        byte[] buffer = new byte[bufferSize];
        long total = 0L;
        int read;
        while ((read = in.read(buffer)) != -1) {
            total += read;
            if (maxBytes >= 0L && total > maxBytes) {
                throw new IOException(overLimitMessage);
            }
            out.write(buffer, 0, read);
        }
        return total;
    }

    private Session lookupSession(String id) {
        if (id == null || id.isEmpty()) {
            return null;
        }
        synchronized (sessionsLock) {
            return sessions.get(id);
        }
    }

    private Session removeSession(String id) {
        if (id == null || id.isEmpty()) {
            return null;
        }
        synchronized (sessionsLock) {
            return sessions.remove(id);
        }
    }

    private boolean isExpired(Session session, long nowMs) {
        return sessionTimeoutMs > 0L && (nowMs - session.lastActivityMs) > sessionTimeoutMs;
    }

    private static void closeQuietly(Closeable closeable) {
        if (closeable != null) {
            try {
                closeable.close();
            } catch (IOException ignored) {
            }
        }
    }
}

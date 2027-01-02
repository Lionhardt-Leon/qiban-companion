package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;
import java.util.function.Supplier;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) independent temporary LAN HTTP file-transfer server
 * backed by {@link ServerSocket} + bounded worker pool, streaming uploads in 64 KiB O(1) RAM chunks.
 */
final class LanTransferServer implements AutoCloseable {
    @FunctionalInterface
    interface KbImportHandler {
        JSONObject importFile(File stagedFile, String filename, String folderName) throws Exception;
    }

    private final LanTransferInboxStore inboxStore;
    private final File kbStagingDir;
    private final Supplier<List<String>> ipProvider;
    private final LongSupplier clock;
    private final KbImportHandler kbImporter;
    private final boolean allowLoopbackFallback;
    private final ExecutorService workers = Executors.newFixedThreadPool(4);
    private final ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor();
    private final Semaphore slots = new Semaphore(8);

    private ServerSocket serverSocket;
    private Thread acceptThread;
    private LanTransferPolicy.PinGate gate;
    private List<String> activeIps = List.of();
    private int activePort;
    private boolean closed;

    LanTransferServer(
            LanTransferInboxStore inboxStore,
            File kbStagingDir,
            Supplier<List<String>> ipProvider,
            LongSupplier clock,
            boolean allowLoopbackFallback,
            KbImportHandler kbImporter
    ) {
        this.inboxStore = inboxStore;
        this.kbStagingDir = kbStagingDir;
        this.ipProvider = ipProvider != null ? ipProvider : LanTransferNetworkGuard::detectLanIPv4Addresses;
        this.clock = clock != null ? clock : System::currentTimeMillis;
        this.allowLoopbackFallback = allowLoopbackFallback;
        this.kbImporter = kbImporter;
        watchdog.scheduleWithFixedDelay(this::checkIdleExpiry, 5, 5, TimeUnit.SECONDS);
    }

    LanTransferInboxStore inboxStore() { return inboxStore; }

    synchronized JSONObject start() throws IOException {
        if (closed) {
            throw new IOException("局域网快传服务已释放。");
        }
        List<String> detected = ipProvider.get();
        if ((detected == null || detected.isEmpty()) && !allowLoopbackFallback) {
            return LanTransferHttpCodec.buildStatusJson(
                    inboxStore, false, 0, List.of(), "", 0L, 0, 0, true,
                    "未检测到局域网 Wi-Fi 地址，请连接与电脑相同的 Wi-Fi 后重试。");
        }
        List<String> targetIps = (detected == null || detected.isEmpty())
                ? List.of("127.0.0.1")
                : List.copyOf(detected);
        long now = clock.getAsLong();
        if (serverSocket != null && !serverSocket.isClosed() && gate != null) {
            activeIps = targetIps;
            gate.touch(now);
            return currentStatusLocked();
        }
        ServerSocket bound = bindFirstAvailablePort();
        serverSocket = bound;
        activePort = bound.getLocalPort();
        activeIps = targetIps;
        gate = new LanTransferPolicy.PinGate(LanTransferPolicy.generatePin(), now);
        acceptThread = new Thread(() -> acceptLoop(bound), "qiban-lan-transfer-accept");
        acceptThread.setDaemon(true);
        acceptThread.start();
        return currentStatusLocked();
    }

    synchronized JSONObject stop() {
        stopLocked();
        return currentStatusLocked();
    }

    synchronized JSONObject status() {
        if (gate != null && gate.isExpired(clock.getAsLong())) {
            stopLocked();
        }
        return currentStatusLocked();
    }

    synchronized JSONObject rotatePin() {
        if (serverSocket != null && !serverSocket.isClosed() && gate != null) {
            gate.rotatePin(LanTransferPolicy.generatePin(), clock.getAsLong());
        }
        return currentStatusLocked();
    }

    @Override
    public void close() {
        synchronized (this) {
            closed = true;
            stopLocked();
        }
        watchdog.shutdownNow();
        workers.shutdownNow();
    }

    private synchronized void checkIdleExpiry() {
        if (gate != null && gate.isExpired(clock.getAsLong())) {
            stopLocked();
        }
    }

    private void stopLocked() {
        ServerSocket s = serverSocket;
        serverSocket = null;
        acceptThread = null;
        activePort = 0;
        activeIps = List.of();
        gate = null;
        if (s != null) {
            try {
                s.close();
            } catch (IOException ignored) {
            }
        }
    }

    private ServerSocket bindFirstAvailablePort() throws IOException {
        for (int port = LanTransferPolicy.PREFERRED_PORT_START; port <= LanTransferPolicy.PREFERRED_PORT_END; port++) {
            try {
                ServerSocket s = new ServerSocket();
                s.setReuseAddress(true);
                s.bind(new InetSocketAddress(port));
                return s;
            } catch (IOException ignored) {
            }
        }
        ServerSocket fallback = new ServerSocket();
        fallback.setReuseAddress(true);
        fallback.bind(new InetSocketAddress(0));
        return fallback;
    }

    private void acceptLoop(ServerSocket listener) {
        while (!listener.isClosed()) {
            Socket client;
            try {
                client = listener.accept();
            } catch (IOException e) {
                break;
            }
            try {
                client.setSoTimeout(30_000);
            } catch (IOException e) {
                LanTransferHttpCodec.closeQuietly(client);
                continue;
            }
            if (!slots.tryAcquire()) {
                LanTransferHttpCodec.closeQuietly(client);
                continue;
            }
            try {
                workers.execute(() -> {
                    try (Socket c = client) {
                        handleConnection(c);
                    } catch (Exception ignored) {
                    } finally {
                        slots.release();
                    }
                });
            } catch (java.util.concurrent.RejectedExecutionException rejected) {
                slots.release();
                LanTransferHttpCodec.closeQuietly(client);
            }
        }
    }

    private synchronized LanTransferPolicy.TransferException validateRequestOrigin(Map<String, String> headers) {
        return LanTransferHttpCodec.validateRequestOrigin(headers, activePort, activeIps);
    }

    private void handleConnection(Socket socket) throws Exception {
        InputStream in = socket.getInputStream();
        OutputStream out = socket.getOutputStream();
        LanTransferHttpCodec.ParsedHead req;
        try {
            req = LanTransferHttpCodec.readRequestHead(in);
        } catch (LanTransferPolicy.TransferException ex) {
            LanTransferHttpCodec.sendJson(out, ex.httpStatus, ex.statusText, ex.toPayload(), null);
            return;
        }
        if (req == null) {
            return;
        }
        Map<String, String> headers = req.headers();
        LanTransferPolicy.TransferException originErr = validateRequestOrigin(headers);
        if (originErr != null) {
            LanTransferHttpCodec.sendJson(out, originErr.httpStatus, originErr.statusText, originErr.toPayload(), null);
            return;
        }
        if ("GET".equals(req.method()) && ("/".equals(req.path()) || "/index.html".equals(req.path()))) {
            LanTransferHttpCodec.sendHtml(out, LanTransferHtmlPage.HTML_BYTES);
            return;
        }
        if (!"/api/ping".equals(req.path()) && !"/api/upload".equals(req.path())) {
            LanTransferHttpCodec.sendJson(out, 404, "Not Found", LanTransferHttpCodec.jsonError("接口不存在。"), null);
            return;
        }

        LanTransferPolicy.PinGate activeGate;
        synchronized (this) {
            activeGate = this.gate;
        }
        if (activeGate == null) {
            LanTransferHttpCodec.sendJson(out, 410, "Gone", LanTransferHttpCodec.jsonError("快传服务已关闭。"), null);
            return;
        }
        try {
            activeGate.verifyOrThrow(headers.get("x-qiban-pin"), clock.getAsLong());
        } catch (LanTransferPolicy.TransferException ex) {
            if ("SESSION_EXPIRED".equals(ex.code)) {
                stop();
            }
            Map<String, String> extra = ex.retryAfterSeconds != null
                    ? Map.of("Retry-After", String.valueOf(ex.retryAfterSeconds))
                    : null;
            LanTransferHttpCodec.sendJson(out, ex.httpStatus, ex.statusText, ex.toPayload(), extra);
            return;
        }

        if ("GET".equals(req.method()) && "/api/ping".equals(req.path())) {
            JSONObject resp = new JSONObject();
            resp.put("ok", true);
            resp.put("maxSizes", LanTransferPolicy.maxSizesSummary());
            resp.put("expiresAtMs", activeGate.expiresAtMs());
            resp.put("remainingSeconds", activeGate.remainingIdleSeconds(clock.getAsLong()));
            LanTransferHttpCodec.sendJson(out, 200, "OK", resp, null);
            return;
        }
        if (!"POST".equals(req.method()) || !"/api/upload".equals(req.path())) {
            LanTransferHttpCodec.sendJson(out, 405, "Method Not Allowed", LanTransferHttpCodec.jsonError("请求方法不支持。"), null);
            return;
        }
        handleUpload(in, out, headers, activeGate);
    }

    private void handleUpload(
            InputStream in, OutputStream out, Map<String, String> headers, LanTransferPolicy.PinGate activeGate
    ) throws Exception {
        if (headers.containsKey("transfer-encoding")) {
            LanTransferHttpCodec.sendJson(out, 400, "Bad Request", LanTransferHttpCodec.jsonError("不支持 chunked 传输。"), null);
            return;
        }
        long contentLength = LanTransferHttpCodec.parseContentLength(headers.get("content-length"));
        if (contentLength <= 0L) {
            LanTransferHttpCodec.sendJson(out, 400, "Bad Request", LanTransferHttpCodec.jsonError("缺少有效的 Content-Length。"), null);
            return;
        }
        LanTransferPolicy.UploadSpec spec;
        try {
            spec = LanTransferPolicy.validateUploadSpec(headers.get("x-upload-target"), headers.get("x-file-name"));
        } catch (LanTransferPolicy.TransferException ex) {
            LanTransferHttpCodec.sendJson(out, ex.httpStatus, ex.statusText, ex.toPayload(), null);
            return;
        }
        if (contentLength > spec.maxBytes()) {
            long mb = spec.maxBytes() / (1024L * 1024L);
            LanTransferPolicy.TransferException ex = new LanTransferPolicy.TransferException(
                    413, "Payload Too Large", "FILE_TOO_LARGE",
                    "文件超过大小上限（最大 " + mb + " MiB）。", null, null);
            LanTransferHttpCodec.sendJson(out, ex.httpStatus, ex.statusText, ex.toPayload(), null);
            return;
        }

        File part = inboxStore.createPartFile();
        boolean keepPart = false;
        try {
            long written = LanTransferHttpCodec.streamBodyToFile(
                    in, part, contentLength, spec.maxBytes(), activeGate, clock);
            if (written != contentLength) {
                LanTransferHttpCodec.sendJson(out, 400, "Bad Request", LanTransferHttpCodec.jsonError("连接提前中断，上传不完整。"), null);
                return;
            }
            LanTransferNetworkGuard.validateMagicBytes(part, spec.target(), spec.ext());
            long now = clock.getAsLong();
            activeGate.touch(now);
            JSONObject ok = LanTransferHttpCodec.finalizeUploadedFile(
                    part, spec, written, headers, inboxStore, kbStagingDir, kbImporter, now);
            keepPart = true;
            LanTransferHttpCodec.sendJson(out, 200, "OK", ok, null);
        } catch (LanTransferPolicy.TransferException ex) {
            LanTransferHttpCodec.sendJson(out, ex.httpStatus, ex.statusText, ex.toPayload(), null);
        } catch (Exception ex) {
            LanTransferHttpCodec.sendJson(
                    out, 400, "Bad Request",
                    LanTransferHttpCodec.jsonError(ex.getMessage() == null ? "上传处理失败。" : ex.getMessage()),
                    null
            );
        } finally {
            if (!keepPart && part.exists()) {
                part.delete();
            }
        }
    }

    private JSONObject currentStatusLocked() {
        long now = clock.getAsLong();
        boolean running = serverSocket != null && !serverSocket.isClosed() && gate != null;
        return LanTransferHttpCodec.buildStatusJson(
                inboxStore,
                running,
                running ? activePort : 0,
                running ? activeIps : List.of(),
                running ? gate.pin() : "",
                running ? gate.expiresAtMs() : 0L,
                running ? gate.remainingIdleSeconds(now) : 0,
                running ? gate.lockedRemainingSeconds(now) : 0,
                false,
                ""
        );
    }
}

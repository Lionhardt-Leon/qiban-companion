package com.qiban.companion;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONObject;

/**
 * Pure-JVM off-UI-thread bridge dispatcher for Android WebMessageListener.
 * Keeps per-surface FIFO ordering for parsing and state-mutating commands,
 * moves large JSON parsing and response serialization off the UI thread,
 * drops intermediate large references immediately after consumption, and
 * guards reply delivery against Activity destruction or WebView replacement.
 */
final class WebMessageBridgeDispatcher {
    static final int DEFAULT_MAX_MESSAGE_CHARS = 64 * 1024 * 1024;
    static final int LARGE_PAYLOAD_THRESHOLD_CHARS = 4 * 1024 * 1024;

    private static final Set<String> CONCURRENT_IO_COMMANDS = Set.of(
            "finishFile", "exportFile", "exportPersonas", "nativeBackup", "backup",
            "exportCoreDiagnostics", "importEmotionRef",
            "camera", "arStart", "clipboard",
            "speak", "previewVoice", "previewEmotionRef",
            "testService", "summarize", "localVision",
            "hostRequest", "nearbyRequest", "request",
            "getCoreDiagnostics", "abort", "stopSpeech",
            "localMemoryApi", "localChatStoreApi", "localToolProxyApi",
            "localAssistantTasksApi", "localAssistantMemoryApi", "localAssistantKbApi",
            "lanTransferStart", "lanTransferStatus", "lanTransferStop", "lanTransferRotatePin",
            "lanTransferImportItem", "lanTransferDeleteItem",
            "officeFilesSave", "officeFilesList", "officeFilesRead", "officeFilesShare",
            "officeFilesRename", "officeFilesDelete", "officeFilesClear",
            "officeExtractPdf", "officeOcrImage", "extractPdfText",
            "officeVoiceNoteStart", "officeVoiceNoteStop"
    );

    interface ReplySink {
        void postMessage(String payload);
    }

    interface Host {
        boolean isSurfaceValid(String surface, Object webToken);
        void onAck(String id);
        JSONObject executeCommand(String surface, String channel, JSONObject body) throws Exception;
        String formatError(Throwable error);
    }

    private final Host host;
    private final Executor mainExecutor;
    private final ExecutorService ioPool;
    private final ExecutorService ttsPool;
    private final ExecutorService streamingTtsQueue;
    private final int maxMessageChars;
    private final Map<String, ExecutorService> surfaceQueues = new ConcurrentHashMap<>();
    private final Semaphore largePayloadGate = new Semaphore(1, true);
    private final AtomicInteger threadCounter = new AtomicInteger();
    private volatile boolean shutdown = false;

    WebMessageBridgeDispatcher(
            Host host,
            Executor mainExecutor,
            ExecutorService ioPool,
            ExecutorService ttsPool
    ) {
        this(host, mainExecutor, ioPool, ttsPool, DEFAULT_MAX_MESSAGE_CHARS);
    }

    WebMessageBridgeDispatcher(
            Host host,
            Executor mainExecutor,
            ExecutorService ioPool,
            ExecutorService ttsPool,
            int maxMessageChars
    ) {
        this.host = host;
        this.mainExecutor = mainExecutor;
        this.ioPool = ioPool;
        this.ttsPool = ttsPool;
        this.streamingTtsQueue = Executors.newSingleThreadExecutor(
                new NamedThreadFactory("qiban-bridge-stream-tts-", threadCounter)
        );
        this.maxMessageChars = maxMessageChars;
    }

    /**
     * Lightweight UI-thread entrypoint: performs zero JSON parsing and zero serialization.
     * Immediately rejects null/oversized payloads without retaining them in any queue.
     */
    void submit(String surface, Object webToken, String rawMessage, ReplySink reply) {
        if (shutdown || surface == null || reply == null || !host.isSurfaceValid(surface, webToken)) {
            return;
        }
        if (rawMessage == null || rawMessage.length() > maxMessageChars) {
            postSerialized(surface, webToken, reply, serializeResponse("", null, "本地消息过大。"));
            return;
        }
        final String[] rawSlot = new String[] { rawMessage };
        ExecutorService queue = surfaceQueueFor(surface);
        if (queue == null) {
            rawSlot[0] = null;
            return;
        }
        try {
            queue.execute(() -> processOnSurfaceQueue(surface, webToken, rawSlot, reply));
        } catch (RuntimeException rejected) {
            rawSlot[0] = null;
        }
    }

    private ExecutorService surfaceQueueFor(String surface) {
        synchronized (surfaceQueues) {
            if (shutdown) {
                return null;
            }
            return surfaceQueues.computeIfAbsent(surface, key -> Executors.newSingleThreadExecutor(new NamedThreadFactory("qiban-bridge-" + key + "-", threadCounter)));
        }
    }

    private void processOnSurfaceQueue(String surface, Object webToken, String[] rawSlot, ReplySink reply) {
        String raw = rawSlot[0];
        rawSlot[0] = null;
        if (shutdown || raw == null || !host.isSurfaceValid(surface, webToken)) {
            return;
        }
        boolean acquiredLarge = false;
        if (raw.length() >= LARGE_PAYLOAD_THRESHOLD_CHARS) {
            try {
                largePayloadGate.acquire();
                acquiredLarge = true;
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                return;
            }
        }
        try {
            if (shutdown || !host.isSurfaceValid(surface, webToken)) {
                raw = null;
                return;
            }
            JSONObject envelope = new JSONObject(raw);
            raw = null; // Release raw string immediately before command execution to curb heap peaks.

            String id = envelope.optString("id", "");
            String channel = envelope.optString("channel", "");
            if ("ack".equals(channel)) {
                envelope = null;
                host.onAck(id);
                return;
            }
            if (!isChannelAllowed(surface, channel)) {
                envelope = null;
                throw new IOException("此页面不能调用该功能。");
            }
            JSONObject body = envelope.getJSONObject("body");
            envelope = null;
            String cmd = body.optString("command", "");

            if (StreamingTtsContract.COMMAND_NAMES.contains(cmd)) {
                if (acquiredLarge) {
                    largePayloadGate.release();
                    acquiredLarge = false;
                }
                dispatchConcurrent(streamingTtsQueue, surface, webToken, channel, id, body, reply);
                return;
            }
            if ("synthesizeVoice".equals(cmd)) {
                if (acquiredLarge) {
                    largePayloadGate.release();
                    acquiredLarge = false;
                }
                dispatchConcurrent(ttsPool, surface, webToken, channel, id, body, reply);
                return;
            }
            if (CONCURRENT_IO_COMMANDS.contains(cmd)) {
                if (acquiredLarge) {
                    largePayloadGate.release();
                    acquiredLarge = false;
                }
                dispatchConcurrent(ioPool, surface, webToken, channel, id, body, reply);
                return;
            }
            runCommandAndReply(surface, webToken, channel, id, body, reply);
        } catch (Throwable error) {
            if (!shutdown && host.isSurfaceValid(surface, webToken)) {
                String serialized = serializeResponse("", null, formatErrorSafe(error));
                postSerialized(surface, webToken, reply, serialized);
            }
        } finally {
            if (acquiredLarge) {
                largePayloadGate.release();
            }
        }
    }

    private void dispatchConcurrent(
            ExecutorService pool,
            String surface,
            Object webToken,
            String channel,
            String id,
            JSONObject body,
            ReplySink reply
    ) {
        final JSONObject[] bodySlot = new JSONObject[] { body };
        try {
            pool.execute(() -> {
                JSONObject taskBody = bodySlot[0];
                bodySlot[0] = null;
                if (taskBody != null) {
                    runCommandAndReply(surface, webToken, channel, id, taskBody, reply);
                }
            });
        } catch (RuntimeException rejected) {
            bodySlot[0] = null;
            if (!shutdown && host.isSurfaceValid(surface, webToken)) {
                postSerialized(surface, webToken, reply, serializeResponse(id, null, formatErrorSafe(rejected)));
            }
        }
    }

    private void runCommandAndReply(
            String surface,
            Object webToken,
            String channel,
            String id,
            JSONObject body,
            ReplySink reply
    ) {
        if (shutdown || !host.isSurfaceValid(surface, webToken)) {
            return;
        }
        String serialized;
        try {
            JSONObject result = host.executeCommand(surface, channel, body);
            body = null;
            if (shutdown || !host.isSurfaceValid(surface, webToken)) {
                result = null;
                return;
            }
            serialized = serializeResponse(id, result, null);
            result = null;
        } catch (Throwable error) {
            body = null;
            if (shutdown || !host.isSurfaceValid(surface, webToken)) {
                return;
            }
            serialized = serializeResponse(id, null, formatErrorSafe(error));
        }
        postSerialized(surface, webToken, reply, serialized);
    }

    private void postSerialized(String surface, Object webToken, ReplySink reply, String serialized) {
        if (shutdown || serialized == null || !host.isSurfaceValid(surface, webToken)) {
            return;
        }
        final String[] payloadSlot = new String[] { serialized };
        mainExecutor.execute(() -> {
            String payload = payloadSlot[0];
            payloadSlot[0] = null;
            if (shutdown || payload == null || !host.isSurfaceValid(surface, webToken)) {
                return;
            }
            try {
                reply.postMessage(payload);
            } catch (Exception ignored) {
            }
        });
    }

    static boolean isChannelAllowed(String surface, String channel) {
        String expected = "chat".equals(surface)
                ? "qibanChat"
                : ("game".equals(surface) ? "qibanGame" : "home");
        return expected.equals(channel) || ("home".equals(surface) && "snowbreak".equals(channel));
    }

    static String serializeResponse(String id, JSONObject value, String error) {
        try {
            JSONObject out = new JSONObject().put("id", id == null ? "" : id);
            if (error != null) {
                out.put("error", error);
            } else {
                out.put("value", value == null ? new JSONObject() : value);
            }
            return out.toString();
        } catch (Exception ignored) {
            return "{\"id\":\"\",\"error\":\"消息序列化失败。\"}";
        }
    }

    private String formatErrorSafe(Throwable error) {
        try {
            String msg = host.formatError(error);
            if (msg != null && !msg.isEmpty()) {
                return msg;
            }
        } catch (Throwable ignored) {
        }
        return error == null || error.getMessage() == null ? "操作未完成。" : error.getMessage();
    }

    void shutdownNow() {
        shutdown = true;
        streamingTtsQueue.shutdownNow();
        for (ExecutorService queue : surfaceQueues.values()) {
            queue.shutdownNow();
        }
        surfaceQueues.clear();
    }

    private static final class NamedThreadFactory implements ThreadFactory {
        private final String prefix;
        private final AtomicInteger counter;

        NamedThreadFactory(String prefix, AtomicInteger counter) {
            this.prefix = prefix;
            this.counter = counter;
        }

        @Override
        public Thread newThread(Runnable r) {
            Thread t = new Thread(r, prefix + counter.incrementAndGet());
            t.setDaemon(true);
            return t;
        }
    }
}

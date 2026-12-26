package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) coordinator for pending Android SAF CompletableFuture slots
 * (document export and emotion-reference picking). Ensures at most one request per slot,
 * tracks in-flight futures after Activity result handoff, and cancels all pending futures
 * plus deletes unclaimed export temp files on host destruction.
 */
final class SafPendingSlotStore implements AutoCloseable {
    record PendingExport(File file, CompletableFuture<JSONObject> future) {}

    record PendingEmotionPick(
            String voiceID,
            String emotion,
            String kind,
            CompletableFuture<JSONObject> future
    ) {}

    private final Object lock = new Object();
    private PendingExport pendingExport;
    private PendingEmotionPick pendingEmotionPick;
    private final Set<CompletableFuture<JSONObject>> activeFutures = new HashSet<>();
    private volatile boolean closed = false;

    boolean isClosed() {
        return closed;
    }

    int activeFutureCount() {
        synchronized (lock) {
            return activeFutures.size();
        }
    }

    PendingExport acquireExport(File file) throws IOException {
        synchronized (lock) {
            requireSlotAvailable(pendingExport, "请先完成当前文件保存。");
            pendingExport = new PendingExport(file, trackFuture());
            return pendingExport;
        }
    }

    PendingExport takePendingExport() {
        synchronized (lock) {
            PendingExport slot = pendingExport;
            pendingExport = null;
            return slot;
        }
    }

    void releaseExport(PendingExport slot) {
        if (slot == null) {
            return;
        }
        synchronized (lock) {
            if (pendingExport == slot) {
                pendingExport = null;
            }
            activeFutures.remove(slot.future);
        }
    }

    PendingEmotionPick acquireEmotionPick(String voiceID, String emotion, String kind) throws IOException {
        synchronized (lock) {
            requireSlotAvailable(pendingEmotionPick, "请先完成当前情绪参考文件的选择。");
            pendingEmotionPick = new PendingEmotionPick(voiceID, emotion, kind, trackFuture());
            return pendingEmotionPick;
        }
    }

    PendingEmotionPick takePendingEmotionPick() {
        synchronized (lock) {
            PendingEmotionPick pick = pendingEmotionPick;
            pendingEmotionPick = null;
            return pick;
        }
    }

    void releaseEmotionPick(PendingEmotionPick pick) {
        if (pick == null) {
            return;
        }
        synchronized (lock) {
            if (pendingEmotionPick == pick) {
                pendingEmotionPick = null;
            }
            activeFutures.remove(pick.future);
        }
    }

    @Override
    public void close() {
        closed = true;
        List<CompletableFuture<JSONObject>> toCancel;
        PendingExport unclaimedExport;
        synchronized (lock) {
            unclaimedExport = pendingExport;
            pendingExport = null;
            pendingEmotionPick = null;
            toCancel = new ArrayList<>(activeFutures);
            activeFutures.clear();
        }
        for (CompletableFuture<JSONObject> future : toCancel) {
            future.cancel(true);
        }
        if (unclaimedExport != null && unclaimedExport.file != null) {
            unclaimedExport.file.delete();
        }
    }

    private void requireSlotAvailable(Object existing, String busyMessage) throws IOException {
        if (closed) {
            throw new IOException("文件传输已关闭。");
        }
        if (existing != null) {
            throw new IOException(busyMessage);
        }
    }

    private CompletableFuture<JSONObject> trackFuture() {
        CompletableFuture<JSONObject> future = new CompletableFuture<>();
        activeFutures.add(future);
        return future;
    }
}

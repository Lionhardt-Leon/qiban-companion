package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM (zero android.*) unit tests for Phase 9 Wave 2 Slice 2-1 file transfer modules:
 * 1. FileUploadSessionStore: chunked begin->chunk->finish reassembly, sanitization, timeout & cleanup.
 * 2. SafPendingSlotStore: SAF export/emotion slot exclusivity, handoff & destroy-time Future cancellation.
 * 3. Boundary guards: invalid transferId, oversized/negative payloads, out-of-order chunks & concurrent cancel.
 */
public class FileTransferBridgeTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void chunkedUploadPipelineReassemblesMultiChunkPayloadAndSanitizesNames() throws Exception {
        File cacheDir = folder.newFolder("upload-ok");
        try (FileUploadSessionStore store = new FileUploadSessionStore(cacheDir)) {
            byte[] payload = new byte[140_000];
            new Random(20261225L).nextBytes(payload);

            String id = store.begin("../dir/sub\\report\u0007.md", payload.length);
            assertEquals(1, store.activeSessionCount());

            int offset = 0;
            int chunkSize = 50_000;
            while (offset < payload.length) {
                int len = Math.min(chunkSize, payload.length - offset);
                byte[] slice = Arrays.copyOfRange(payload, offset, offset + len);
                String encoded = Base64.getEncoder().encodeToString(slice);
                if (offset == 0) {
                    encoded = encoded.substring(0, 16) + "\r\n  " + encoded.substring(16);
                }
                long written = store.writeChunk(id, offset, encoded);
                offset += len;
                assertEquals(offset, written);
            }

            FileUploadSessionStore.CompletedUpload done = store.finish(id);
            try {
                assertEquals(0, store.activeSessionCount());
                assertEquals("__dir_sub_report.md", done.name());
                assertEquals(payload.length, done.size());
                assertTrue(done.file().isFile());
                assertArrayEquals(payload, Files.readAllBytes(done.file().toPath()));
            } finally {
                done.file().delete();
            }

            // 0-byte empty file completes cleanly.
            String emptyId = store.begin("Qiban-0.49.0.qbackup", 0L);
            FileUploadSessionStore.CompletedUpload emptyDone = store.finish(emptyId);
            try {
                assertEquals("Qiban-0.49.0.qbackup", emptyDone.name());
                assertEquals(0L, emptyDone.size());
                assertEquals(0L, emptyDone.file().length());
            } finally {
                emptyDone.file().delete();
            }

            assertEquals("export.zip", FileUploadSessionStore.sanitizeFileName("   ", "export.zip"));
            assertEquals("export.zip", FileUploadSessionStore.sanitizeFileName(".", "export.zip"));
            assertEquals("export.zip", FileUploadSessionStore.sanitizeFileName(null, "export.zip"));
        }
    }

    @Test
    public void cancelIncompleteFinishAndIdleTimeoutCleanUpTempFiles() throws Exception {
        File cacheDir = folder.newFolder("upload-cleanup");
        AtomicLong clock = new AtomicLong(1_000L);
        try (FileUploadSessionStore store = new FileUploadSessionStore(
                cacheDir, clock::get, 1024 * 1024, 65536, 2, 5_000L)) {
            // 1. Explicit cancel removes temp file immediately and blocks further writes/finish.
            String cancelId = store.begin("cancel.bin", 100);
            store.writeChunk(cancelId, 0, "hello".getBytes(StandardCharsets.UTF_8));
            assertEquals(1, listTempFiles(cacheDir).length);
            assertTrue(store.cancel(cancelId));
            assertFalse(store.cancel(cancelId));
            assertEquals(0, store.activeSessionCount());
            assertEquals(0, listTempFiles(cacheDir).length);
            assertThrowsMessage(() -> store.writeChunk(cancelId, 5, "world".getBytes(StandardCharsets.UTF_8)), "已取消");
            assertThrowsMessage(() -> store.finish(cancelId), "不存在");

            // 2. Incomplete finish deletes temp file and throws.
            String partialId = store.begin("partial.bin", 64);
            store.writeChunk(partialId, 0, "abc".getBytes(StandardCharsets.UTF_8));
            assertThrowsMessage(() -> store.finish(partialId), "不完整");
            assertEquals(0, store.activeSessionCount());
            assertEquals(0, listTempFiles(cacheDir).length);

            // 3. Idle timeout sweeps stale sessions and reclaims concurrency slots.
            String stale1 = store.begin("stale1.bin", 32);
            String stale2 = store.begin("stale2.bin", 32);
            assertEquals(2, store.activeSessionCount());
            assertEquals(2, listTempFiles(cacheDir).length);
            assertThrowsMessage(() -> store.begin("blocked.bin", 16), "其他保存任务");

            clock.addAndGet(6_000L);
            assertThrowsMessage(() -> store.writeChunk(stale1, 0, "x".getBytes(StandardCharsets.UTF_8)), "已取消");
            assertEquals(1, store.activeSessionCount());
            assertEquals(1, listTempFiles(cacheDir).length);

            // Next begin() auto-prunes remaining expired stale2 and succeeds.
            String fresh = store.begin("fresh.bin", 4);
            assertEquals(1, store.activeSessionCount());
            assertEquals(1, listTempFiles(cacheDir).length);
            assertFalse(store.cancel(stale2));
            assertTrue(store.cancel(fresh));
            assertEquals(0, listTempFiles(cacheDir).length);
        }
    }

    @Test
    public void hostDestroyCleansActiveTempFilesAndCancelsPendingSafFutures() throws Exception {
        File cacheDir = folder.newFolder("upload-destroy");
        FileUploadSessionStore uploadStore = new FileUploadSessionStore(cacheDir);
        SafPendingSlotStore safStore = new SafPendingSlotStore();

        String u1 = uploadStore.begin("u1.bin", 128);
        String u2 = uploadStore.begin("u2.bin", 128);
        uploadStore.writeChunk(u1, 0, "part1".getBytes(StandardCharsets.UTF_8));
        uploadStore.writeChunk(u2, 0, "part2".getBytes(StandardCharsets.UTF_8));
        assertEquals(2, listTempFiles(cacheDir).length);

        File exportTemp = File.createTempFile("saf-export-", ".tmp", cacheDir);
        Files.write(exportTemp.toPath(), "backup-json".getBytes(StandardCharsets.UTF_8));
        SafPendingSlotStore.PendingExport pendingExport = safStore.acquireExport(exportTemp);
        SafPendingSlotStore.PendingEmotionPick pendingEmotion = safStore.acquireEmotionPick("enya", "soft", "wav");
        assertEquals(2, safStore.activeFutureCount());

        // Simulate Activity.onDestroy() -> FileTransferBridge.close().
        uploadStore.close();
        safStore.close();

        assertTrue(uploadStore.isClosed());
        assertTrue(safStore.isClosed());
        assertEquals(0, uploadStore.activeSessionCount());
        assertEquals(0, listTempFiles(cacheDir).length);
        assertFalse("Unclaimed export temp file must be removed on close", exportTemp.exists());
        assertTrue("Pending SAF export future must be cancelled on destroy", pendingExport.future().isCancelled());
        assertTrue("Pending emotion-ref future must be cancelled on destroy", pendingEmotion.future().isCancelled());
        assertEquals(0, safStore.activeFutureCount());

        // Post-close operations are cleanly rejected.
        assertThrowsMessage(() -> uploadStore.begin("after.bin", 10), "已关闭");
        assertThrowsMessage(() -> safStore.acquireExport(exportTemp), "已关闭");
        assertThrowsMessage(() -> safStore.acquireEmotionPick("enya", "shy", "wav"), "已关闭");

        // Also verify an export future already handed off via takePendingExport() is still cancelled on close().
        try (SafPendingSlotStore handedOffStore = new SafPendingSlotStore()) {
            File f2 = File.createTempFile("saf-inflight-", ".tmp", cacheDir);
            try {
                SafPendingSlotStore.PendingExport slot = handedOffStore.acquireExport(f2);
                SafPendingSlotStore.PendingExport taken = handedOffStore.takePendingExport();
                assertSame(slot, taken);
                assertNull(handedOffStore.takePendingExport());
                handedOffStore.close();
                assertTrue("In-flight handed-off SAF future must also cancel on destroy", taken.future().isCancelled());
            } finally {
                f2.delete();
            }
        }
    }

    @Test
    public void boundaryGuardsRejectInvalidInputsOffsetsChunksAndBusySafSlots() throws Exception {
        File cacheDir = folder.newFolder("upload-bounds");
        try (FileUploadSessionStore store = new FileUploadSessionStore(cacheDir);
             SafPendingSlotStore saf = new SafPendingSlotStore()) {
            // Invalid transfer IDs.
            assertFalse(store.cancel(null));
            assertFalse(store.cancel(""));
            assertFalse(store.cancel("unknown-id"));
            assertThrowsMessage(() -> store.writeChunk(null, 0, "AA=="), "已取消");
            assertThrowsMessage(() -> store.writeChunk("missing", 0, "@@@bad@@@"), "已取消");
            assertThrowsMessage(() -> store.finish(null), "不存在");
            assertThrowsMessage(() -> store.finish("missing"), "不存在");

            // Invalid sizes.
            assertThrowsMessage(() -> store.begin("neg.bin", -1L), "文件过大");
            assertThrowsMessage(() -> store.begin("huge.bin", FileUploadSessionStore.MAX_UPLOAD_BYTES + 1L), "文件过大");
            assertEquals(0, listTempFiles(cacheDir).length);

            // Chunk size, offset, overflow & malformed Base64 guards.
            String id = store.begin("bounds.bin", 10L);
            assertThrowsMessage(() -> store.writeChunk(id, 0, (String) null), "编码无效");
            assertThrowsMessage(() -> store.writeChunk(id, 0, "@@@invalid@@@"), "编码无效");
            assertThrowsMessage(() -> store.writeChunk(id, -1, new byte[] {1}), "顺序无效");
            assertThrowsMessage(() -> store.writeChunk(id, 1, new byte[] {1}), "顺序无效");
            assertThrowsMessage(() -> store.writeChunk(id, 0, new byte[FileUploadSessionStore.MAX_CHUNK_BYTES + 1]), "顺序无效");
            assertThrowsMessage(() -> store.writeChunk(id, 0, new byte[11]), "顺序无效");

            // Valid write still works after rejected invalid chunks.
            assertEquals(4L, store.writeChunk(id, 0, new byte[] {1, 2, 3, 4}));
            assertThrowsMessage(() -> store.writeChunk(id, 0, new byte[] {5}), "顺序无效");
            assertThrowsMessage(() -> store.writeChunk(id, 4, new byte[7]), "顺序无效");
            assertTrue(store.cancel(id));

            // SAF slot exclusivity and release reuse.
            File f = File.createTempFile("saf-slot-", ".tmp", cacheDir);
            try {
                SafPendingSlotStore.PendingExport exp = saf.acquireExport(f);
                assertThrowsMessage(() -> saf.acquireExport(f), "当前文件保存");
                exp.future().complete(new JSONObject().put("saved", true));
                saf.releaseExport(exp);
                assertEquals(0, saf.activeFutureCount());

                SafPendingSlotStore.PendingEmotionPick emo = saf.acquireEmotionPick("enya", "soft", "wav");
                assertThrowsMessage(() -> saf.acquireEmotionPick("enya", "shy", "wav"), "当前情绪参考");
                saf.releaseEmotionPick(emo);
                assertEquals(0, saf.activeFutureCount());
            } finally {
                f.delete();
            }

            // Stream copy limit guard.
            byte[] src = new byte[1024];
            ByteArrayOutputStream dst = new ByteArrayOutputStream();
            assertEquals(1024L, FileUploadSessionStore.copyStream(
                    new ByteArrayInputStream(src), dst, 256, 1024L, "超限"));
            assertThrowsMessage(() -> FileUploadSessionStore.copyStream(
                    new ByteArrayInputStream(src), new ByteArrayOutputStream(), 256, 512L, "超限"), "超限");
        }
    }

    @Test
    public void concurrentDuplicateCancelAndWritesNeverThrowUnexpectedlyOrLeakTempFiles() throws Exception {
        File cacheDir = folder.newFolder("upload-race");
        ExecutorService pool = Executors.newFixedThreadPool(8);
        try (FileUploadSessionStore store = new FileUploadSessionStore(cacheDir)) {
            for (int round = 0; round < 10; round++) {
                String id = store.begin("race-" + round + ".bin", 1024L);
                CountDownLatch start = new CountDownLatch(1);
                AtomicInteger cancelWins = new AtomicInteger();
                List<Future<?>> futures = new ArrayList<>();

                for (int i = 0; i < 6; i++) {
                    futures.add(pool.submit(() -> {
                        awaitLatch(start);
                        if (store.cancel(id)) {
                            cancelWins.incrementAndGet();
                        }
                    }));
                }
                futures.add(pool.submit(() -> {
                    awaitLatch(start);
                    for (int off = 0; off < 1024; off += 16) {
                        try {
                            store.writeChunk(id, off, new byte[16]);
                        } catch (IOException expected) {
                            break;
                        }
                    }
                }));

                start.countDown();
                for (Future<?> f : futures) {
                    f.get(5, TimeUnit.SECONDS);
                }
                assertEquals("Exactly one concurrent cancel must win", 1, cancelWins.get());
                assertEquals(0, store.activeSessionCount());
                assertEquals(0, listTempFiles(cacheDir).length);
            }
        } finally {
            pool.shutdownNow();
        }
    }

    private static File[] listTempFiles(File dir) {
        File[] files = dir.listFiles();
        return files == null ? new File[0] : files;
    }

    private static void awaitLatch(CountDownLatch latch) {
        try {
            latch.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private interface ThrowingRunnable {
        void run() throws Exception;
    }

    private static void assertThrowsMessage(ThrowingRunnable action, String expectedSubstring) {
        try {
            action.run();
            fail("Expected IOException containing: " + expectedSubstring);
        } catch (IOException e) {
            assertNotNull(e.getMessage());
            assertTrue("Expected message containing '" + expectedSubstring + "' but got: " + e.getMessage(),
                    e.getMessage().contains(expectedSubstring));
        } catch (Exception other) {
            fail("Expected IOException but got: " + other);
        }
    }
}

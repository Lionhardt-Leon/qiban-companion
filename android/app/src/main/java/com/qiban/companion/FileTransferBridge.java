package com.qiban.companion;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/**
 * Android SAF transfer, export, WebView file-chooser, and Activity-result bridge
 * extracted from {@link MainActivity}.
 * Preserves all Wave 1B off-UI-thread stream/copy contracts and Activity destroy cleanup.
 */
final class FileTransferBridge implements AutoCloseable {
    static final int REQUEST_IMPORT_PACKAGE = 101;
    static final int REQUEST_EXPORT_DOCUMENT = 102;
    static final int REQUEST_IMPORT_EMOTION_REF = 103;
    static final int REQUEST_EXPORT_OVERSIZED = 704;
    static final int REQUEST_IMPORT_RECOVERED = 705;
    static final long SAF_WAIT_MINUTES = 10L;
    private static final int PICKER_REQUEST_BASE = 1000;

    private final MainActivity app;
    private final ExecutorService io;
    private final ExecutorService streams;
    private final FileUploadSessionStore sessions;
    private final SafPendingSlotStore safSlots;
    private final FileImportCoordinator importer;
    private final Object pickerLock = new Object();
    private final Map<Integer, ValueCallback<Uri[]>> pickers = new HashMap<>();
    private int nextPicker = PICKER_REQUEST_BASE;

    FileTransferBridge(MainActivity app, ExecutorService io, ExecutorService streams) {
        this.app = app;
        this.io = io;
        this.streams = streams;
        this.sessions = new FileUploadSessionStore(app.cacheDirectory());
        this.safSlots = new SafPendingSlotStore();
        this.importer = new FileImportCoordinator(app, io, safSlots);
    }

    static boolean isTransferCommand(String command) {
        return "beginFile".equals(command)
                || "fileChunk".equals(command)
                || "finishFile".equals(command)
                || "cancelFile".equals(command);
    }

    JSONObject handleTransferCommand(String command, JSONObject body) throws Exception {
        switch (command) {
            case "beginFile": {
                String id = sessions.begin(body.optString("name", "export.zip"), body.getLong("size"));
                return new JSONObject().put("id", id).put("chunkBytes", 65536);
            }
            case "fileChunk": {
                long written = sessions.writeChunk(
                        body.getString("id"), body.getLong("offset"), body.getString("data"));
                return new JSONObject().put("written", written);
            }
            case "finishFile": {
                FileUploadSessionStore.CompletedUpload done = sessions.finish(body.getString("id"));
                if (body.optBoolean("stageOnly", false)) {
                    return stageCompletedUpload(done);
                }
                return exportFile(done.file(), done.name(), body.optString("mime", "application/octet-stream"));
            }
            case "cancelFile": {
                sessions.cancel(body.getString("id"));
                return new JSONObject().put("cancelled", true);
            }
            default:
                throw new IOException("此操作暂不可用。");
        }
    }

    JSONObject tryHandleHomeCommand(String command, JSONObject body) throws Exception {
        switch (command) {
            case "exportPersonas":
                return exportPersonas(body);
            case "nativeBackup":
                return exportNativeBackup();
            case "importEmotionRef":
                return importEmotionRef(body);
            case "exportCoreDiagnostics":
                return exportCoreDiagnostics(body);
            case "backup":
                return exportFullBackup();
            default:
                return null;
        }
    }

    JSONObject exportPersonas(JSONObject body) throws Exception {
        JSONObject library = body.getJSONObject("library");
        JSONObject candidate = app.requireStore().snapshot();
        candidate.getJSONObject("settings").put("personas", library);
        ArchiveStore.validate(candidate);
        String payload = MainActivity.json("format", "qiban-personas/1", "library", library).toString();
        return exportTempText("qiban-personas-", ".json", payload, "qiban-personas.json", "application/json");
    }

    JSONObject exportNativeBackup() throws Exception {
        String payload = app.requireStore().snapshot().toString();
        return exportTempText("companion-backup-", ".json", payload, "companion-backup.json", "application/json");
    }

    JSONObject exportCoreDiagnostics(JSONObject body) throws Exception {
        app.requireStore();
        JSONObject snapshot = CoreDiagnostics.collect(app, body);
        String markdown = CoreDiagnostics.renderMarkdown(snapshot);
        return exportTempText("qiban-core-diag-", ".md", markdown,
                CoreDiagnostics.defaultReportFilename(), "text/markdown");
    }

    JSONObject exportFullBackup() throws Exception {
        File file = File.createTempFile("qiban-backup-", ".qbackup", app.cacheDirectory());
        try {
            AndroidQibanBackupHostBridge.exportFullBackup(app, file);
            return exportFile(file, "Qiban-" + BuildConfig.VERSION_NAME + ".qbackup", "application/octet-stream");
        } finally {
            file.delete();
        }
    }

    JSONObject importEmotionRef(JSONObject body) throws Exception {
        return importer.importEmotionRef(body);
    }

    void pickImport() {
        if (app.conversation != null && app.conversation.busy()) {
            app.notice("请先停止或等待回复，再导入资料。");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*");
        try {
            app.startActivityForResult(intent, REQUEST_IMPORT_PACKAGE);
        } catch (ActivityNotFoundException e) {
            app.notice("系统未安装文件选择器。");
        }
    }

    boolean openWebFileChooser(ValueCallback<Uri[]> result, WebChromeClient.FileChooserParams params) {
        if (sessions.isClosed() || app.isDestroyedState()) {
            result.onReceiveValue(null);
            return false;
        }
        int id;
        synchronized (pickerLock) {
            id = nextPicker++;
            pickers.put(id, result);
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        try {
            app.startActivityForResult(intent, id);
            return true;
        } catch (ActivityNotFoundException e) {
            synchronized (pickerLock) {
                pickers.remove(id);
            }
            result.onReceiveValue(null);
            app.notice("系统未安装文件选择器。");
            return false;
        }
    }

    void setOversizedArchive(File archive) {
        importer.setOversizedArchive(archive);
    }

    void launchOversizedRecovery(boolean exportOriginal) {
        importer.launchOversizedRecovery(exportOriginal);
    }

    boolean onActivityResult(int request, int result, Intent intent) {
        if (request == REQUEST_EXPORT_OVERSIZED || request == REQUEST_IMPORT_RECOVERED) {
            importer.onOversizedRecoveryResult(request, result, intent);
            return true;
        }
        if (request == REQUEST_IMPORT_EMOTION_REF) {
            importer.onEmotionRefResult(result, intent);
            return true;
        }
        ValueCallback<Uri[]> pickerCallback;
        synchronized (pickerLock) {
            pickerCallback = pickers.remove(request);
        }
        if (pickerCallback != null) {
            deliverWebPickerResult(pickerCallback, result, intent);
            return true;
        }
        if (request == REQUEST_EXPORT_DOCUMENT) {
            onExportDocumentResult(result, intent);
            return true;
        }
        if (request == REQUEST_IMPORT_PACKAGE) {
            if (result == Activity.RESULT_OK && intent != null && intent.getData() != null) {
                Uri uri = intent.getData();
                io.execute(() -> importer.importUri(uri));
            }
            return true;
        }
        return false;
    }

    @Override
    public void close() {
        sessions.close();
        safSlots.close();
        List<ValueCallback<Uri[]>> pendingPickers;
        synchronized (pickerLock) {
            pendingPickers = new ArrayList<>(pickers.values());
            pickers.clear();
        }
        for (ValueCallback<Uri[]> callback : pendingPickers) {
            try {
                callback.onReceiveValue(null);
            } catch (Exception ignored) {
            }
        }
    }

    private JSONObject stageCompletedUpload(FileUploadSessionStore.CompletedUpload done) throws Exception {
        File stageDir = new File(app.cacheDirectory(), AssistantKbImportGuard.STAGING_DIR_NAME);
        if (!stageDir.isDirectory() && !stageDir.mkdirs() && !stageDir.isDirectory()) {
            done.file().delete();
            throw new IOException("无法创建导入暂存目录。");
        }
        String safe = FileUploadSessionStore.sanitizeFileName(done.name(), "import.bin");
        File staged = new File(stageDir, UUID.randomUUID() + "_" + safe);
        if (!done.file().renameTo(staged)) {
            try (InputStream in = new FileInputStream(done.file());
                 OutputStream out = new FileOutputStream(staged)) {
                FileUploadSessionStore.copyStream(in, out, 65536, -1L, "");
            } finally {
                done.file().delete();
            }
        }
        return new JSONObject()
                .put("staged", true)
                .put("filePath", staged.getAbsolutePath())
                .put("size", done.size());
    }

    private JSONObject exportTempText(String prefix, String suffix, String content,
            String exportName, String mime) throws Exception {
        File file = File.createTempFile(prefix, suffix, app.cacheDirectory());
        try {
            FilesSupport.atomic(file, content);
            return exportFile(file, exportName, mime);
        } finally {
            file.delete();
        }
    }

    private JSONObject exportFile(File file, String name, String mime) throws Exception {
        SafPendingSlotStore.PendingExport slot = null;
        try {
            slot = safSlots.acquireExport(file);
            final SafPendingSlotStore.PendingExport activeSlot = slot;
            String safeTitle = FileUploadSessionStore.sanitizeFileName(name, "export.zip");
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(mime)
                    .putExtra(Intent.EXTRA_TITLE, safeTitle);
            app.runOnUiThread(() -> {
                if (safSlots.isClosed() || app.isDestroyedState()) {
                    activeSlot.future().cancel(true);
                    return;
                }
                try {
                    app.startActivityForResult(intent, REQUEST_EXPORT_DOCUMENT);
                } catch (ActivityNotFoundException e) {
                    safSlots.releaseExport(activeSlot);
                    activeSlot.future().completeExceptionally(new IOException("系统未安装文件选择器。"));
                }
            });
            return activeSlot.future().get(SAF_WAIT_MINUTES, TimeUnit.MINUTES);
        } finally {
            safSlots.releaseExport(slot);
            file.delete();
        }
    }

    private void onExportDocumentResult(int result, Intent intent) {
        SafPendingSlotStore.PendingExport slot = safSlots.takePendingExport();
        if (slot == null) {
            return;
        }
        if (result != Activity.RESULT_OK || intent == null || intent.getData() == null) {
            slot.future().complete(MainActivity.json("saved", false, "cancelled", true));
            return;
        }
        Uri destination = intent.getData();
        dispatchOrFail(streams, () -> deliverExportToUri(slot, destination), slot.future());
    }

    private void deliverExportToUri(SafPendingSlotStore.PendingExport slot, Uri destination) {
        try (InputStream in = new FileInputStream(slot.file());
             OutputStream out = app.getContentResolver().openOutputStream(destination, "wt")) {
            if (out == null) {
                throw new IOException("无法写入所选位置。");
            }
            FileUploadSessionStore.copyStream(in, out, 65536, -1L, "");
            slot.future().complete(MainActivity.json("saved", true));
        } catch (Exception e) {
            slot.future().completeExceptionally(e);
        } finally {
            if (safSlots.isClosed()) {
                slot.file().delete();
            }
        }
    }

    private static void deliverWebPickerResult(ValueCallback<Uri[]> callback, int result, Intent intent) {
        ArrayList<Uri> list = new ArrayList<>();
        if (result == Activity.RESULT_OK && intent != null) {
            if (intent.getClipData() != null) {
                for (int i = 0; i < intent.getClipData().getItemCount(); i++) {
                    list.add(intent.getClipData().getItemAt(i).getUri());
                }
            } else if (intent.getData() != null) {
                list.add(intent.getData());
            }
        }
        callback.onReceiveValue(list.isEmpty() ? null : list.toArray(new Uri[0]));
    }

    static void dispatchOrFail(ExecutorService pool, Runnable task, CompletableFuture<JSONObject> future) {
        try {
            pool.execute(task);
        } catch (RuntimeException rejected) {
            future.completeExceptionally(rejected);
        }
    }
}

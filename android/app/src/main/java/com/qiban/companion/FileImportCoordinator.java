package com.qiban.companion;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import java.io.*;
import java.nio.file.Files;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/**
 * Android SAF document importers (offline packs, backups, emotion reference audio/semantic,
 * and oversized legacy archive recovery) owned by {@link FileTransferBridge}.
 */
final class FileImportCoordinator {
    private static final long MAX_IMPORT_BYTES = 4000L * 1024 * 1024;

    private final MainActivity app;
    private final ExecutorService io;
    private final SafPendingSlotStore safSlots;
    private volatile File oversizedArchive;

    FileImportCoordinator(MainActivity app, ExecutorService io, SafPendingSlotStore safSlots) {
        this.app = app;
        this.io = io;
        this.safSlots = safSlots;
    }

    void setOversizedArchive(File archive) {
        this.oversizedArchive = archive;
    }

    void launchOversizedRecovery(boolean exportOriginal) {
        Intent intent = exportOriginal
                ? new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, "qiban-legacy-archive.json")
                : new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*");
        int code = exportOriginal
                ? FileTransferBridge.REQUEST_EXPORT_OVERSIZED
                : FileTransferBridge.REQUEST_IMPORT_RECOVERED;
        try {
            app.startActivityForResult(intent, code);
        } catch (ActivityNotFoundException e) {
            app.notice("系统未安装文件选择器。");
        }
    }

    void onOversizedRecoveryResult(int request, int result, Intent intent) {
        if (oversizedArchive != null && result == Activity.RESULT_OK && intent != null && intent.getData() != null) {
            recoverOversized(request, intent.getData());
        }
    }

    JSONObject importEmotionRef(JSONObject body) throws Exception {
        String vid = VoiceEmotionRefStore.normalizeVoiceID(body.optString("voiceID", ""));
        if (vid.isEmpty() || vid.startsWith("system.")) {
            throw new IOException("请先选择已导入的高保真离线音色。");
        }
        String emo = VoiceEmotionRefStore.requireNonNeutralEmotion(body.optString("emotion", ""));
        String kind = body.optString("kind", "wav");
        if ("text".equals(kind)) {
            JSONObject res = app.speech.emotionRefStore.saveReferenceText(
                    body.optString("text", ""), vid, app.speech.modelRootForVoice(vid), emo);
            app.speech.invalidateEmotionRefs(vid, emo);
            return res;
        }
        SafPendingSlotStore.PendingEmotionPick pick = safSlots.acquireEmotionPick(vid, emo, kind);
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("semantic".equals(kind) ? "*/*" : "audio/*");
        if (!"semantic".equals(kind)) {
            intent.putExtra(Intent.EXTRA_MIME_TYPES,
                    new String[] {"audio/wav", "audio/x-wav", "audio/*", "application/octet-stream"});
        }
        app.runOnUiThread(() -> {
            if (safSlots.isClosed() || app.isDestroyedState()) {
                pick.future().cancel(true);
                return;
            }
            try {
                app.startActivityForResult(intent, FileTransferBridge.REQUEST_IMPORT_EMOTION_REF);
            } catch (ActivityNotFoundException e) {
                safSlots.releaseEmotionPick(pick);
                pick.future().completeExceptionally(new IOException("系统未安装文件选择器。"));
            }
        });
        try {
            return pick.future().get(FileTransferBridge.SAF_WAIT_MINUTES, TimeUnit.MINUTES);
        } finally {
            safSlots.releaseEmotionPick(pick);
        }
    }

    void onEmotionRefResult(int result, Intent intent) {
        SafPendingSlotStore.PendingEmotionPick pick = safSlots.takePendingEmotionPick();
        if (pick == null) {
            return;
        }
        if (result != Activity.RESULT_OK || intent == null || intent.getData() == null) {
            pick.future().complete(MainActivity.json("cancelled", true));
            return;
        }
        Uri uri = intent.getData();
        FileTransferBridge.dispatchOrFail(io, () -> importEmotionRefUri(pick, uri), pick.future());
    }

    void importUri(Uri uri) {
        File input = null;
        try {
            String name = queryDisplayName(uri);
            input = File.createTempFile("qiban-import-", ".tmp", app.cacheDirectory());
            try (InputStream in = app.getContentResolver().openInputStream(uri);
                 OutputStream out = new FileOutputStream(input)) {
                if (in == null) {
                    throw new IOException("无法读取文件。");
                }
                FileUploadSessionStore.copyStream(in, out, 1024 * 1024, MAX_IMPORT_BYTES, "导入文件超过4GB。");
            }
            app.homeEvent(MainActivity.json("type", "notice", "message", "正在读取并校验：" + name));
            String lower = name.toLowerCase(Locale.ROOT);
            boolean isBackupOrJson = lower.endsWith(".qbackup") || lower.endsWith(".json");
            if (isBackupOrJson) {
                if (AndroidQibanBackupHostBridge.importBackupOrCharacter(app, input, name)) {
                    return;
                }
            } else {
                if (lower.endsWith(".qvoice")) {
                    app.speech.invalidateVoice();
                }
                JSONObject installed = app.packs.install(input, name,
                        msg -> app.homeEvent(MainActivity.json("type", "notice", "message", msg)));
                notifyInstalledPack(installed);
            }
            app.homeEvent(MainActivity.json("type", "refresh"));
            if (!isBackupOrJson && app.isSurfaceMounted("chat") && "chat".equals(app.activeSurface())) {
                app.script("chat", "location.reload()");
            }
        } catch (Exception e) {
            app.notice("导入未完成：" + MainActivity.cleanError(e));
        } finally {
            if (input != null) {
                input.delete();
            }
        }
    }

    private void importEmotionRefUri(SafPendingSlotStore.PendingEmotionPick pick, Uri uri) {
        File temp = null;
        try {
            File modelRoot = app.speech.modelRootForVoice(pick.voiceID());
            if ("semantic".equals(pick.kind())) {
                byte[] bytes;
                try (InputStream in = app.getContentResolver().openInputStream(uri)) {
                    if (in == null) {
                        throw new IOException("无法读取所选语义文件。");
                    }
                    bytes = FilesSupport.read(in, VoiceEmotionRefStore.MAX_PROMPT_BYTES + 1);
                }
                JSONObject res = app.speech.emotionRefStore.importPromptSemantic(
                        bytes, pick.voiceID(), modelRoot, pick.emotion());
                app.speech.invalidateEmotionRefs(pick.voiceID(), pick.emotion());
                pick.future().complete(res);
                return;
            }
            temp = File.createTempFile("qiban-emo-ref-", ".tmp", app.cacheDirectory());
            try (InputStream in = app.getContentResolver().openInputStream(uri);
                 OutputStream out = new FileOutputStream(temp)) {
                if (in == null) {
                    throw new IOException("无法读取所选音频文件。");
                }
                FileUploadSessionStore.copyStream(in, out, 65536,
                        VoiceEmotionRefStore.MAX_AUDIO_FILE_BYTES, "参考音频超过 64MB 上限。");
            }
            JSONObject res = app.speech.emotionRefStore.importAudio(
                    temp, pick.voiceID(), modelRoot, pick.emotion());
            app.speech.invalidateEmotionRefs(pick.voiceID(), pick.emotion());
            pick.future().complete(res);
        } catch (Exception e) {
            pick.future().completeExceptionally(e);
        } finally {
            if (temp != null) {
                temp.delete();
            }
        }
    }

    private void notifyInstalledPack(JSONObject installed) throws Exception {
        String type = installed.getString("type");
        switch (type) {
            case "model":
                app.clearHomeArchiveCache();
                app.stageImportedModel(installed.getString("staged"));
                break;
            case "qmotion":
                app.homeEvent(MainActivity.json("type", "universalMotions", "catalog", installed.getJSONObject("catalog")));
                app.notice("通用 3D / AR 动作包已导入，所有 3D 角色均可使用。");
                break;
            case "art":
                app.script("game", "window.QibanCards?.reloadArt()");
                app.notice("立绘／原版视听包已导入，可以在牌桌选角中使用。");
                break;
            case "portrait":
                app.notice("官方2D立绘已导入，可在主页切换形象，或进入通讯的面对面。");
                app.script("chat", "window.QibanNative?.presentationChanged?.()");
                break;
            case "voice":
                app.speech.invalidateVoice();
                app.notice("中日离线配音已导入，可在配音设置中选择。");
                break;
            default:
                app.notice("素材包已导入。");
                break;
        }
    }

    private void recoverOversized(int request, Uri uri) {
        io.execute(() -> {
            File temp = null;
            File scratch = null;
            try {
                if (request == FileTransferBridge.REQUEST_EXPORT_OVERSIZED) {
                    try (InputStream in = new FileInputStream(oversizedArchive);
                         OutputStream out = app.getContentResolver().openOutputStream(uri, "wt")) {
                        if (out == null) {
                            throw new IOException("无法打开目标文件。");
                        }
                        FileUploadSessionStore.copyStream(in, out, 65536, -1L, "");
                    }
                    app.notice("旧版原件已导出。");
                    return;
                }
                File root = new File(app.getFilesDir(), "QibanCompanion");
                File active = MobileBackup.active(root);
                temp = File.createTempFile("recovery-", ".json", app.cacheDirectory());
                try (InputStream in = app.getContentResolver().openInputStream(uri);
                     OutputStream out = new FileOutputStream(temp)) {
                    if (in == null) {
                        throw new IOException("无法打开恢复文件。");
                    }
                    FileUploadSessionStore.copyStream(in, out, 65536,
                            FilesSupport.ARCHIVE_LIMIT, "整理后的副本仍超过100 MiB。");
                }
                JSONObject data = MobileBackup.read(temp);
                scratch = Files.createTempDirectory(app.cacheDirectory().toPath(), "archive-recovery-").toFile();
                ArchiveStore recovered = new ArchiveStore(root, scratch);
                PackLibrary libraries = new PackLibrary(new File(root, "libraries"));
                if (!active.equals(root)) {
                    libraries.useState(active);
                }
                SecretVault recVault = new SecretVault(app);
                MobileBackup.restore(data, recovered, libraries, (k, v) -> "fritia_qiban_group_pool_v1".equals(k)
                        ? recVault.setting(k, v, libraries.readDefaultBase())
                        : recVault.setting(k, v));
                app.runOnUiThread(app::recreate);
            } catch (Exception e) {
                app.notice("恢复操作未完成：" + MainActivity.cleanError(e));
            } finally {
                if (temp != null) {
                    temp.delete();
                }
                if (scratch != null) {
                    try {
                        FilesSupport.deleteTree(scratch, app.cacheDirectory());
                    } catch (Exception ignored) {
                    }
                }
            }
        });
    }

    private String queryDisplayName(Uri uri) {
        try (Cursor c = app.getContentResolver().query(
                uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String rawName = c.getString(0);
                if (rawName != null) {
                    return rawName;
                }
            }
        }
        return "";
    }
}

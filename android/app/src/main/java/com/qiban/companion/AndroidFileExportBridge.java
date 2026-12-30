package com.qiban.companion;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import java.io.IOException;
import org.json.JSONObject;

/**
 * Thin Android {@code exportFile} share bridge backed by {@link ToolExportFileCodec}
 * and {@link FileProvider} ({@code cacheDir/QibanExports/}, never backed up).
 */
final class AndroidFileExportBridge {
    private AndroidFileExportBridge() {}

    static JSONObject handleCommand(MainActivity app, JSONObject body) throws Exception {
        if (app == null || app.isDestroyedState()) {
            throw new IOException("页面已关闭，无法导出文件。");
        }
        String filename = body != null ? body.optString("filename", "") : "";
        String mimeType = body != null ? body.optString("mimeType", "application/octet-stream") : "application/octet-stream";
        String base64 = (body != null && !body.isNull("base64")) ? body.optString("base64", "") : null;
        String text = (body != null && !body.isNull("text")) ? body.optString("text", "") : null;

        ToolExportFileCodec.PreparedExport prepared = ToolExportFileCodec.writeExportFile(
                app.cacheDirectory(),
                filename,
                mimeType,
                base64,
                text
        );

        String authority = BuildConfig.APPLICATION_ID + ".fileprovider";
        Uri contentUri = FileProvider.getUriForFile(app, authority, prepared.file);
        Intent share = new Intent(Intent.ACTION_SEND)
                .setType(prepared.mimeType)
                .putExtra(Intent.EXTRA_STREAM, contentUri)
                .putExtra(Intent.EXTRA_TITLE, prepared.filename)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(share, prepared.filename);

        app.runOnUiThread(() -> {
            if (app.isDestroyedState()) {
                return;
            }
            try {
                app.startActivity(chooser);
            } catch (ActivityNotFoundException ignored) {
                app.notice("未找到可分享此文件的应用。");
            }
        });

        return new JSONObject()
                .put("ok", true)
                .put("shared", true)
                .put("filename", prepared.filename)
                .put("mimeType", prepared.mimeType)
                .put("bytes", prepared.bytes);
    }
}

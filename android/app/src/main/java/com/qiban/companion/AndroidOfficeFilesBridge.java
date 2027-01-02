package com.qiban.companion;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.IOException;
import java.util.Base64;
import java.util.Collections;
import java.util.Map;
import java.util.Set;
import java.util.WeakHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Android host bridge dispatching {@code officeFiles*} chat commands to the pure-JVM
 * {@link OfficeFileCatalogStore} (off-main via bridge executor) and sharing via {@link FileProvider}.
 */
final class AndroidOfficeFilesBridge {
    static final Set<String> COMMANDS = Set.of(
            "officeFilesSave",
            "officeFilesList",
            "officeFilesRead",
            "officeFilesShare",
            "officeFilesRename",
            "officeFilesDelete",
            "officeFilesClear"
    );

    private static final Map<MainActivity, OfficeFileCatalogStore> ATTACHED =
            Collections.synchronizedMap(new WeakHashMap<>());

    private AndroidOfficeFilesBridge() {}

    static OfficeFileCatalogStore attach(MainActivity app, File filesDir) {
        if (app == null || filesDir == null) {
            return null;
        }
        File catalogRoot = new File(filesDir, OfficeFileCatalogStore.DIRECTORY_NAME);
        OfficeFileCatalogStore store = new OfficeFileCatalogStore(catalogRoot);
        ATTACHED.put(app, store);
        return store;
    }

    static boolean handlesCommand(String command) {
        return command != null && COMMANDS.contains(command);
    }

    static JSONObject handleCommand(MainActivity app, String command, JSONObject body) throws Exception {
        if (app == null || app.isDestroyedState()) {
            throw new IOException("页面已关闭，无法访问办公文件目录。");
        }
        OfficeFileCatalogStore store = ATTACHED.get(app);
        if (store == null) {
            store = attach(app, app.getFilesDir());
        }
        if (store == null) {
            throw new IOException("办公文件目录尚未就绪。");
        }
        return switch (command) {
            case "officeFilesSave" -> handleSave(store, body);
            case "officeFilesList" -> handleList(store, body);
            case "officeFilesRead" -> handleRead(store, body);
            case "officeFilesShare" -> handleShare(app, store, body);
            case "officeFilesRename" -> handleRename(store, body);
            case "officeFilesDelete" -> handleDelete(store, body);
            case "officeFilesClear" -> handleClear(store);
            default -> throw new IOException("不支持的办公文件目录指令。");
        };
    }

    private static JSONObject handleSave(OfficeFileCatalogStore store, JSONObject body) throws Exception {
        String fileName = body != null
                ? body.optString("fileName", body.optString("filename", ""))
                : "";
        String base64 = (body != null && !body.isNull("base64")) ? body.optString("base64", "") : null;
        String text = (body != null && !body.isNull("text")) ? body.optString("text", "") : null;
        String mimeType = body != null ? body.optString("mimeType", "") : "";
        String convId = body != null ? body.optString("conversationId", "") : "";
        String convTitle = body != null ? body.optString("conversationTitle", "") : "";
        String msgId = body != null ? body.optString("messageId", "") : "";
        String source = body != null ? body.optString("source", "docgen") : "docgen";
        String summary = body != null ? body.optString("summary", "") : "";

        OfficeFileCatalogStore.SaveResult saved = store.saveFile(
                fileName, base64, text, mimeType, convId, convTitle, msgId, source, summary
        );
        return new JSONObject()
                .put("ok", true)
                .put("item", saved.entry().toJson())
                .put("totalCount", saved.totalCount())
                .put("totalBytes", saved.totalBytes());
    }

    private static JSONObject handleList(OfficeFileCatalogStore store, JSONObject body) throws Exception {
        String category = body != null ? body.optString("category", "") : "";
        String query = body != null ? body.optString("query", "") : "";
        OfficeFileCatalogStore.ListSnapshot snap = store.listFiles(category, query);
        JSONArray arr = new JSONArray();
        for (OfficeFileCatalogPolicy.Entry item : snap.items()) {
            arr.put(item.toJson());
        }
        return new JSONObject()
                .put("ok", true)
                .put("items", arr)
                .put("totalCount", snap.totalCount())
                .put("totalBytes", snap.totalBytes());
    }

    private static JSONObject handleRead(OfficeFileCatalogStore store, JSONObject body) throws Exception {
        String id = body != null ? body.optString("id", "") : "";
        OfficeFileCatalogStore.ReadResult read = store.readFile(id);
        JSONObject out = new JSONObject()
                .put("ok", true)
                .put("item", read.entry().toJson())
                .put("mimeType", read.entry().mimeType())
                .put("base64", Base64.getEncoder().encodeToString(read.bytes()));
        if (read.text() != null) {
            out.put("text", read.text());
        }
        return out;
    }

    private static JSONObject handleShare(MainActivity app, OfficeFileCatalogStore store, JSONObject body) throws Exception {
        String id = body != null ? body.optString("id", "") : "";
        OfficeFileCatalogStore.ShareResult resolved = store.resolveForShare(id);
        String authority = BuildConfig.APPLICATION_ID + ".fileprovider";
        Uri uri = FileProvider.getUriForFile(app, authority, resolved.file());
        Intent share = new Intent(Intent.ACTION_SEND)
                .setType(resolved.entry().mimeType())
                .putExtra(Intent.EXTRA_STREAM, uri)
                .putExtra(Intent.EXTRA_TITLE, resolved.entry().fileName())
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(share, resolved.entry().fileName());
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
                .put("item", resolved.entry().toJson());
    }

    private static JSONObject handleRename(OfficeFileCatalogStore store, JSONObject body) throws Exception {
        String id = body != null ? body.optString("id", "") : "";
        String fileName = "";
        if (body != null) {
            fileName = body.optString("fileName", "");
            if (fileName.isEmpty()) {
                fileName = body.optString("newFileName", "");
            }
            if (fileName.isEmpty()) {
                fileName = body.optString("filename", "");
            }
        }
        OfficeFileCatalogPolicy.Entry entry = store.rename(id, fileName);
        return new JSONObject()
                .put("ok", true)
                .put("entry", entry.toJson())
                .put("item", entry.toJson());
    }

    private static JSONObject handleDelete(OfficeFileCatalogStore store, JSONObject body) throws Exception {
        String id = body != null ? body.optString("id", "") : "";
        OfficeFileCatalogStore.DeleteResult res = store.deleteFile(id);
        return new JSONObject()
                .put("ok", true)
                .put("deleted", res.deleted())
                .put("id", id)
                .put("totalCount", res.totalCount())
                .put("totalBytes", res.totalBytes());
    }

    private static JSONObject handleClear(OfficeFileCatalogStore store) throws Exception {
        int cleared = store.clearAll();
        return new JSONObject()
                .put("ok", true)
                .put("cleared", cleared)
                .put("totalCount", 0)
                .put("totalBytes", 0);
    }
}

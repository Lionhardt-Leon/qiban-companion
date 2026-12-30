package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.WeakHashMap;
import org.json.JSONObject;

/**
 * Android host bridge connecting {@link MainActivity} chat commands ({@code lanTransfer*})
 * to the pure-JVM {@link LanTransferServer}, {@link LanTransferInboxStore}, and existing
 * offline-pack / backup / folder-KB importers.
 */
final class AndroidLanTransferBridge {
    static final Set<String> COMMANDS = Set.of(
            "lanTransferStart",
            "lanTransferStatus",
            "lanTransferStop",
            "lanTransferRotatePin",
            "lanTransferImportItem",
            "lanTransferDeleteItem"
    );

    private static final Map<MainActivity, AndroidLanTransferBridge> ATTACHED =
            Collections.synchronizedMap(new WeakHashMap<>());

    private final LanTransferServer server;
    private final LanTransferInboxStore inboxStore;

    private AndroidLanTransferBridge(MainActivity app, File cacheRoot) {
        File inboxRoot = new File(cacheRoot, LanTransferInboxStore.DIRECTORY_NAME);
        File kbStaging = new File(cacheRoot, AssistantKbImportGuard.STAGING_DIR_NAME);
        this.inboxStore = new LanTransferInboxStore(inboxRoot, System.currentTimeMillis());
        this.server = new LanTransferServer(
                inboxStore,
                kbStaging,
                LanTransferNetworkGuard::detectLanIPv4Addresses,
                System::currentTimeMillis,
                false,
                (stagedFile, filename, folderName) -> {
                    AssistantKbStore kbStore = AndroidAssistantKbBridge.attachedStore(app);
                    if (kbStore == null) {
                        throw new IOException("知识库服务尚未就绪。");
                    }
                    JSONObject req = new JSONObject();
                    req.put("filePath", stagedFile.getAbsolutePath());
                    req.put("filename", filename);
                    if (folderName != null && !folderName.isEmpty()) {
                        req.put("name", folderName);
                    }
                    return kbStore.importDocument(req);
                }
        );
    }

    static AndroidLanTransferBridge attach(MainActivity app, File cacheRoot) {
        if (app == null || cacheRoot == null) {
            return null;
        }
        AndroidLanTransferBridge bridge = new AndroidLanTransferBridge(app, cacheRoot);
        AndroidLanTransferBridge prev = ATTACHED.put(app, bridge);
        if (prev != null) {
            prev.close();
        }
        return bridge;
    }

    static boolean handlesCommand(String command) {
        return command != null && COMMANDS.contains(command);
    }

    static void stopOnBackground(MainActivity app) {
        AndroidLanTransferBridge bridge = app == null ? null : ATTACHED.get(app);
        if (bridge != null) {
            bridge.server.stop();
        }
    }

    static void closeAsync(MainActivity app) {
        AndroidLanTransferBridge bridge = app == null ? null : ATTACHED.remove(app);
        if (bridge == null) {
            return;
        }
        Thread t = new Thread(bridge::close, "qiban-lan-transfer-close");
        t.setDaemon(true);
        t.start();
    }

    static JSONObject handleCommand(MainActivity app, String command, JSONObject body) throws Exception {
        AndroidLanTransferBridge bridge = (app == null || app.isDestroyedState()) ? null : ATTACHED.get(app);
        if (bridge == null) {
            return MainActivity.json("ok", false, "error", "局域网快传服务尚未就绪。");
        }
        switch (command) {
            case "lanTransferStart":
                return bridge.server.start();
            case "lanTransferStatus":
                return bridge.server.status();
            case "lanTransferStop":
                return bridge.server.stop();
            case "lanTransferRotatePin":
                return bridge.server.rotatePin();
            case "lanTransferDeleteItem":
                if (body != null && body.optBoolean("clearAll", false)) {
                    int cleared = bridge.inboxStore.clearAllItems();
                    return bridge.server.status().put("cleared", cleared);
                }
                String delId = body != null ? body.optString("itemId", "") : "";
                boolean deleted = bridge.inboxStore.deleteItem(delId);
                return bridge.server.status().put("deleted", deleted);
            case "lanTransferImportItem":
                String itemId = body != null ? body.optString("itemId", "").trim() : "";
                return bridge.importInboxItem(app, itemId);
            default:
                throw new IOException("不支持的局域网快传指令。");
        }
    }

    private JSONObject importInboxItem(MainActivity app, String itemId) throws Exception {
        LanTransferInboxStore.ResolvedItem found = inboxStore.findItem(itemId);
        if (found == null) {
            throw new IOException("收件箱中未找到该项目，可能已被删除。");
        }
        LanTransferInboxStore.InboxItem item = found.item();
        File file = found.file();
        String ext = item.ext().toLowerCase(Locale.ROOT);
        boolean didRestoreBackup = false;
        boolean removeAfter = true;
        String message;

        if ("qbackup".equals(ext)) {
            if (app.conversation != null && app.conversation.busy()) {
                throw new IOException("请先停止当前回复后再恢复备份。");
            }
            AndroidQibanBackupHostBridge.importBackupOrCharacter(app, file, item.filename());
            didRestoreBackup = true;
            message = "已从收件箱恢复备份「" + item.filename() + "」，本机密钥已保留。";
        } else if ("qchat".equals(ext)) {
            removeAfter = false;
            message = "通讯前端已内置于本版 App，无需再导入 .qchat 模块，可直接删除此收件箱条目。";
        } else {
            if ("qvoice".equals(ext) && app.speech != null) {
                app.speech.invalidateVoice();
            }
            JSONObject installed = app.packs.install(
                    file,
                    item.filename(),
                    msg -> app.homeEvent(MainActivity.json("type", "notice", "message", msg))
            );
            message = notifyInstalled(app, installed, item.filename());
        }

        if (removeAfter) {
            inboxStore.deleteItem(item.id());
        }
        app.homeEvent(MainActivity.json("type", "refresh"));
        return server.status()
                .put("imported", removeAfter)
                .put("restoredBackup", didRestoreBackup)
                .put("itemId", item.id())
                .put("message", message);
    }

    private String notifyInstalled(MainActivity app, JSONObject installed, String filename) throws Exception {
        String type = installed.optString("type", "");
        switch (type) {
            case "model":
                app.clearHomeArchiveCache();
                app.stageImportedModel(installed.getString("staged"));
                return "3D 角色包「" + filename + "」已导入并暂存，返回主页即可完成加载。";
            case "qmotion":
                app.homeEvent(MainActivity.json("type", "universalMotions", "catalog", installed.getJSONObject("catalog")));
                return "通用 3D / AR 动作包「" + filename + "」已导入，所有 3D 角色均可使用。";
            case "art":
                app.script("game", "window.QibanCards?.reloadArt()");
                return "牌桌视听包「" + filename + "」已导入，可在牌桌选角中使用。";
            case "portrait":
                app.script("chat", "window.QibanNative?.presentationChanged?.()");
                return "官方 2D 动态立绘「" + filename + "」已导入，可在主页和面对面模式中使用。";
            case "voice":
                if (app.speech != null) {
                    app.speech.invalidateVoice();
                }
                return "离线语音包「" + filename + "」已导入，可在配音设置中选用。";
            default:
                return "素材包「" + filename + "」已导入。";
        }
    }

    private void close() {
        server.close();
    }
}

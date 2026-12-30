package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.UUID;
import org.json.JSONObject;

/**
 * Thin Android host bridge connecting {@link FileTransferBridge} and {@link FileImportCoordinator}
 * to the pure-JVM {@link QibanBackupV2Exporter}, {@link QibanBackupV2Restorer}, and
 * {@link QibanBackupV1Restorer} engines, plus {@link AndroidChatStoreHostBridge} and
 * {@link AndroidMemoryHostBridge} post-restore coordination.
 */
final class AndroidQibanBackupHostBridge {
    private static final long MAX_CHARACTER_JSON_BYTES = 60L * 1024L * 1024L;

    private AndroidQibanBackupHostBridge() {}

    static QibanBackupV2Exporter.ExportResult exportFullBackup(MainActivity app, File destination)
            throws Exception {
        ArchiveStore store = app.requireStore();
        AndroidChatStoreHostBridge.rebindIfChanged(app);
        File stateDir = app.packs.stateDir();
        File activeRoot = stateDir != null ? stateDir.getParentFile() : null;
        File gameFile = activeRoot != null ? new File(activeRoot, "game-state.json") : null;
        File stickersDir = resolveNativeStickersDir(activeRoot, app.packs.root);
        AndroidAssistantMemoryBridge memBridge = AndroidAssistantMemoryBridge.attachedFor(app);
        AssistantTaskStore taskStore = AndroidTaskReminderBridge.attachedStore(app);
        AssistantBackupCodec.ExportSource assistantSource = new AssistantBackupCodec.ExportSource(
                memBridge != null ? memBridge.store : null,
                taskStore,
                raw -> SecretVault.hasPlaintextSecret("fritia_settings", raw)
                        || SecretVault.hasPlaintextSecret("fritia_tool_config", raw)
        );
        QibanBackupV2Exporter.ExportSources sources = new QibanBackupV2Exporter.ExportSources(
                store,
                app.packs,
                app.chatMessageStore,
                stateDir,
                gameFile,
                stickersDir,
                BuildConfig.VERSION_NAME,
                assistantSource
        );
        return QibanBackupV2Exporter.exportTo(destination, sources);
    }

    /**
     * Auto-sniffs a {@code .qbackup} or {@code .json} import file:
     * returns {@code true} if handled as a staged character package (caller should return early),
     * or {@code false} after completing an atomic v2 ZIP or v1 JSON backup restore.
     */
    static boolean importBackupOrCharacter(MainActivity app, File input, String displayName)
            throws Exception {
        QibanBackupPolicy.DetectedFormat format = QibanBackupPolicy.detectFormat(input);
        JSONObject preParsedV1 = null;
        if (format == QibanBackupPolicy.DetectedFormat.V1_JSON) {
            preParsedV1 = QibanBackupV1Restorer.readV1JsonObject(input);
            if (preParsedV1.has("characterPackageVersion")) {
                if (input.length() > MAX_CHARACTER_JSON_BYTES) {
                    throw new IOException("角色包超过60MB。");
                }
                String staged = "staged-" + UUID.randomUUID() + ".json";
                FilesSupport.atomic(new File(app.packs.models, staged), Files.readAllBytes(input.toPath()));
                app.stageImportedModel(staged);
                return true;
            }
        }

        app.conversation.cancel();
        app.speech.stop();
        ArchiveStore store = app.requireStore();
        AndroidAssistantMemoryBridge memBridge = AndroidAssistantMemoryBridge.attachedFor(app);
        AssistantTaskStore taskStore = AndroidTaskReminderBridge.attachedStore(app);
        AssistantBackupCodec.RestoreTarget assistantTarget = new AssistantBackupCodec.RestoreTarget(
                memBridge != null ? memBridge.store : null,
                taskStore,
                memBridge != null ? memBridge::rebuildHistoryIndex : null
        );
        QibanBackupV2Restorer.RestoreEnvironment env = new QibanBackupV2Restorer.RestoreEnvironment(
                store,
                app.packs,
                new QibanBackupV2Restorer.GenerationCallbacks() {
                    @Override
                    public void activateGeneration(File generationDir) {
                        app.packs.useState(generationDir);
                    }

                    @Override
                    public File currentStateDir() {
                        return app.packs.stateDir();
                    }

                    @Override
                    public String currentGameState() throws Exception {
                        return app.packs.game();
                    }
                },
                ChatMessageSqliteBackupImportOps::buildStagedDatabaseFromBackupJsonl,
                StreamingZipModels.Limits.DEFAULT,
                assistantTarget
        );

        QibanBackupV2Restorer.RestoreResult result = (format == QibanBackupPolicy.DetectedFormat.V2_ZIP)
                ? QibanBackupV2Restorer.restoreV2Zip(input, env)
                : QibanBackupV1Restorer.restoreV1JsonObject(preParsedV1, env);

        AndroidChatStoreHostBridge.rebindIfChanged(app);
        if (result.needsForceMigrate() && app.chatMessageStore != null) {
            ChatMessageStoreModels.ChatStateSource stateSource = new ChatMessageStoreModels.ChatStateSource() {
                @Override
                public String readValue(String key) {
                    return app.packs.readChatStateValue(key);
                }

                @Override
                public void deleteKey(String key) throws Exception {
                    app.packs.persist(key, null);
                }
            };
            QibanBackupV1Restorer.runPostRestoreMigrationIfNeeded(
                    app.chatMessageStore,
                    app.packs.stateDir(),
                    stateSource
            );
        }
        AndroidMainHostBridge.syncAfterStoreWrite(app, store, true);
        AndroidMemoryHostBridge.enqueueRebuild(app, store);
        notifyChatHotRefresh(app);
        app.notice("备份已恢复；接口密钥需在本设备重新填写。");
        return false;
    }

    static void notifyChatHotRefresh(MainActivity app) {
        if (app != null && app.isSurfaceMounted("chat")) {
            app.script("chat", "window.QibanNative?.onBackupRestored?.();location.reload();");
        }
    }

    private static File resolveNativeStickersDir(File activeRoot, File librariesRoot) {
        if (activeRoot != null) {
            File genStickers = new File(new File(activeRoot, "media"), "stickers");
            if (genStickers.isDirectory()) {
                return genStickers;
            }
            File direct = new File(activeRoot, "stickers");
            if (direct.isDirectory()) {
                return direct;
            }
        }
        if (librariesRoot != null) {
            File libStickers = new File(librariesRoot, "stickers");
            if (libStickers.isDirectory()) {
                return libStickers;
            }
        }
        return null;
    }
}

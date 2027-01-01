package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) secondary section packers for {@link QibanBackupV2Exporter}:
 * 9-key Vault-filtered {@code chat-state/*.json}, optional {@code game-state.json},
 * optional native {@code media/stickers/*} (images in two-pass {@code STORED} mode),
 * and defensive archive secret stripping.
 */
final class QibanBackupV2ExportSections {
    private static final Set<String> ARCHIVE_SENSITIVE_KEYS = Set.of(
            "apikey", "api_key", "api-key", "x-api-key", "x-qw-api-key",
            "serperapikey", "serper_api_key", "qweatherapikey",
            "password", "authorization", "webdavpassword"
    );

    private QibanBackupV2ExportSections() {}

    static int writeChatStateEntries(
            StreamingZipWriter writer,
            File stateDir,
            Object packsLock,
            Map<String, QibanBackupManifest.EntrySpec> entries
    ) throws Exception {
        if (stateDir == null || !stateDir.isDirectory()) {
            return 0;
        }
        File[] files = listSortedStateFiles(stateDir, packsLock);
        int count = 0;
        Set<String> seenKeys = new HashSet<>();
        long maxFileBytes = 2L * FilesSupport.CHAT_RECORD_LIMIT + 4096L;
        for (File file : files) {
            if (!file.isFile() || file.length() <= 0L || file.length() > maxFileBytes) {
                continue;
            }
            JSONObject row;
            try {
                row = FilesSupport.json(file, (int) Math.min(Integer.MAX_VALUE, maxFileBytes));
            } catch (Exception ignored) {
                continue;
            }
            String key = ChatMessageStoreCodec.optStrictString(row, "key");
            String value = ChatMessageStoreCodec.optStrictString(row, "value");
            if (key == null || value == null
                    || !QibanBackupPolicy.isValidChatStateKey(key)
                    || QibanBackupPolicy.isExcludedFromV2ChatState(key)
                    || !seenKeys.add(key)) {
                continue;
            }
            String entryName = "chat-state/" + QibanBackupPolicy.stateRecordFilename(key);
            StreamingZipModels.WrittenEntry written = writer.writeEntryFromFile(
                    entryName,
                    StreamingZipModels.CompressionMethod.DEFLATE,
                    file
            );
            recordEntry(entries, written, key);
            count++;
        }
        return count;
    }

    static void writeOptionalGameState(
            StreamingZipWriter writer,
            File gameFile,
            Object packsLock,
            Map<String, QibanBackupManifest.EntrySpec> entries
    ) throws Exception {
        if (gameFile == null || !gameFile.isFile()
                || gameFile.length() <= 0L
                || gameFile.length() > FilesSupport.GAME_LIMIT) {
            return;
        }
        Object lock = packsLock != null ? packsLock : gameFile;
        synchronized (lock) {
            if (!gameFile.isFile()) {
                return;
            }
            JSONObject parsed = FilesSupport.json(gameFile, FilesSupport.GAME_LIMIT);
            if (!parsed.has("preferences")) {
                return;
            }
            StreamingZipModels.WrittenEntry written = writer.writeEntryFromFile(
                    "game-state.json",
                    StreamingZipModels.CompressionMethod.DEFLATE,
                    gameFile
            );
            recordEntry(entries, written, null);
        }
    }

    static int writeStickerEntries(
            StreamingZipWriter writer,
            File stickersDir,
            Map<String, QibanBackupManifest.EntrySpec> entries
    ) throws IOException {
        File[] cardDirs = stickersDir.listFiles();
        if (cardDirs == null) {
            return 0;
        }
        Arrays.sort(cardDirs, Comparator.comparing(File::getName));
        int count = 0;
        for (File cardDir : cardDirs) {
            if (!cardDir.isDirectory() || cardDir.getName().startsWith(".")) {
                continue;
            }
            String cardName = cardDir.getName();
            if (!StreamingZipModels.ZipPathValidator.isSafeEntryPath("media/stickers/" + cardName + "/manifest.json")) {
                continue;
            }
            File[] files = cardDir.listFiles();
            if (files == null) {
                continue;
            }
            Arrays.sort(files, Comparator.comparing(File::getName));
            for (File file : files) {
                if (!file.isFile() || file.getName().startsWith(".")) {
                    continue;
                }
                String fileName = file.getName();
                if (!QibanBackupPolicy.isAllowedStickerFilename(fileName)) {
                    continue;
                }
                String entryPath = "media/stickers/" + cardName + "/" + fileName;
                if (!StreamingZipModels.ZipPathValidator.isSafeEntryPath(entryPath)) {
                    continue;
                }
                StreamingZipModels.CompressionMethod method = QibanBackupPolicy.isStickerImageFilename(fileName)
                        ? StreamingZipModels.CompressionMethod.STORE
                        : StreamingZipModels.CompressionMethod.DEFLATE;
                StreamingZipModels.WrittenEntry written = writer.writeEntryFromFile(entryPath, method, file);
                recordEntry(entries, written, null);
                count++;
            }
        }
        return count;
    }

    static String readChatStateValue(File stateDir, Object lock, String key) {
        if (stateDir == null || !stateDir.isDirectory()) {
            return null;
        }
        Object monitor = lock != null ? lock : stateDir;
        synchronized (monitor) {
            File file = new File(stateDir, QibanBackupPolicy.stateRecordFilename(key));
            long maxBytes = 2L * FilesSupport.CHAT_RECORD_LIMIT + 2048L;
            if (!file.isFile() || file.length() > maxBytes) {
                return null;
            }
            try {
                JSONObject row = FilesSupport.json(file, (int) Math.min(Integer.MAX_VALUE, maxBytes));
                if (!key.equals(ChatMessageStoreCodec.optStrictString(row, "key"))) {
                    return null;
                }
                return ChatMessageStoreCodec.optStrictString(row, "value");
            } catch (Exception ignored) {
                return null;
            }
        }
    }

    static boolean stripSensitiveArchiveFields(Object node) {
        boolean stripped = false;
        if (node instanceof JSONArray arr) {
            for (int i = 0; i < arr.length(); i++) {
                if (stripSensitiveArchiveFields(arr.opt(i))) {
                    stripped = true;
                }
            }
            return stripped;
        }
        if (!(node instanceof JSONObject obj)) {
            return false;
        }
        List<String> keys = ChatMessageJsonCanonical.objectKeys(obj);
        for (String k : keys) {
            if (ARCHIVE_SENSITIVE_KEYS.contains(k.toLowerCase(Locale.ROOT))) {
                obj.remove(k);
                stripped = true;
                continue;
            }
            if (stripSensitiveArchiveFields(obj.opt(k))) {
                stripped = true;
            }
        }
        return stripped;
    }

    static void recordEntry(
            Map<String, QibanBackupManifest.EntrySpec> entries,
            StreamingZipModels.WrittenEntry written,
            String stateKey
    ) {
        entries.put(
                written.name(),
                new QibanBackupManifest.EntrySpec(
                        written.uncompressedSize(),
                        written.sha256(),
                        written.method().wireName,
                        stateKey
                )
        );
    }

    private static File[] listSortedStateFiles(File stateDir, Object lock) {
        Object monitor = lock != null ? lock : stateDir;
        synchronized (monitor) {
            File[] raw = stateDir.listFiles(f -> f.isFile() && f.getName().matches("[a-f0-9]{64}\\.json"));
            if (raw == null) {
                return new File[0];
            }
            Arrays.sort(raw, Comparator.comparing(File::getName));
            return raw;
        }
    }
}

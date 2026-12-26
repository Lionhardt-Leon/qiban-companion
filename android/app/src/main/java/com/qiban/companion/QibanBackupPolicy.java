package com.qiban.companion;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Pure-JVM (zero android.*) frozen constants, single-source-of-truth 9-key Vault blacklist,
 * magic-byte format sniffer, and 64 KiB streaming JSONL line reader for {@code .qbackup} v2.
 * Referenced directly by {@link SecretVault#SETTING_KEYS} so Vault, CoreDiagnostics,
 * and v2 backup share one authoritative 9-key set with zero drift.
 */
final class QibanBackupPolicy {
    private QibanBackupPolicy() {}

    static final String ZIP_FORMAT_ID = "qiban-qbackup-zip";
    static final int BACKUP_VERSION = 2;
    static final int SCHEMA_VERSION = 3;
    static final String ANDROID_V1_SCHEMA = "qiban-mobile-backup/1";
    static final String ACTIVE_STORAGE_POINTER = "active-storage";
    static final String PLATFORM = "android";
    static final String MEDIA_INDEXEDDB_STATUS = "deferred-webview-bridge";
    static final String MEDIA_RESERVED_PREFIX = "media/idb/";

    static final int MAX_MANIFEST_BYTES = 8 * 1024 * 1024;
    static final int MAX_JSON_LINE_BYTES = 16 * 1024 * 1024;
    static final int MAX_STICKER_IMAGE_BYTES = 20 * 1024 * 1024;
    static final int EXPORT_MESSAGE_BATCH_SIZE = 200;

    static final List<String> CORE_REQUIRED_ENTRIES = List.of(
            "archive-v1.json",
            "chat-store/meta.json",
            "chat-store/characters.jsonl",
            "chat-store/conversations.jsonl",
            "chat-store/messages.jsonl"
    );

    /**
     * Authoritative 9 hardware-Vault protected keys (identical to iOS ChatModuleVault.protectedKeys
     * and Android SecretVault.protectedKeys / CoreDiagnostics).
     */
    static final Set<String> PROTECTED_VAULT_KEYS = Set.of(
            "fritia-settings",
            "fritia_archive_sync",
            "fritia_mcp_tool_config",
            "fritia_settings",
            "fritia_archive_config",
            "fritia_mcp_config",
            "fritia_tool_config",
            "fritia_qiban_group_tts_v1",
            "fritia_qiban_group_pool_v1"
    );

    static final String NATIVE_ARCHIVE_AUX_KEY = "fritia_qiban_native_archive";

    static final Set<String> AUXILIARY_EXCLUDED_KEYS = Set.of(
            ChatMessageStoreMigrator.CHAT_STORE_KEY,
            NATIVE_ARCHIVE_AUX_KEY
    );

    static final Set<String> STICKER_IMAGE_EXTENSIONS = Set.of(
            "png", "jpg", "jpeg", "webp", "gif"
    );

    enum DetectedFormat {
        V2_ZIP("v2_zip"),
        V1_JSON("v1_json");

        final String wireName;

        DetectedFormat(String wireName) {
            this.wireName = wireName;
        }
    }

    @FunctionalInterface
    interface LineConsumer {
        void accept(int lineIndex, String utf8Line) throws Exception;
    }

    static List<String> excludedVaultKeysSorted() {
        List<String> list = new ArrayList<>(PROTECTED_VAULT_KEYS);
        Collections.sort(list);
        return Collections.unmodifiableList(list);
    }

    static List<String> excludedAuxiliaryKeysSorted() {
        List<String> list = new ArrayList<>(AUXILIARY_EXCLUDED_KEYS);
        Collections.sort(list);
        return Collections.unmodifiableList(list);
    }

    static boolean isProtectedVaultKey(String key) {
        return key != null && PROTECTED_VAULT_KEYS.contains(key);
    }

    /** v2 chat-state excludes all 9 Vault keys, fritia_next_chat_store, and fritia_qiban_native_archive. */
    static boolean isExcludedFromV2ChatState(String key) {
        return key == null || PROTECTED_VAULT_KEYS.contains(key) || AUXILIARY_EXCLUDED_KEYS.contains(key);
    }

    /** v1 chatStorage excludes all 9 Vault keys and fritia_qiban_native_archive while keeping fritia_next_chat_store. */
    static boolean isExcludedFromV1ChatStorage(String key) {
        return key == null || PROTECTED_VAULT_KEYS.contains(key) || NATIVE_ARCHIVE_AUX_KEY.equals(key);
    }

    static boolean isValidChatStateKey(String key) {
        return key != null
                && (key.startsWith("fritia_") || key.startsWith("fritia-"))
                && key.length() <= 200;
    }

    static String stateRecordFilename(String key) {
        return ChatMessageStoreCodec.sha256HexUtf8(key) + ".json";
    }

    static boolean isStickerImageFilename(String filename) {
        if (filename == null || filename.isEmpty()) {
            return false;
        }
        int dot = filename.lastIndexOf('.');
        if (dot <= 0 || dot >= filename.length() - 1) {
            return false;
        }
        String ext = filename.substring(dot + 1).toLowerCase(Locale.ROOT);
        return STICKER_IMAGE_EXTENSIONS.contains(ext);
    }

    static boolean isAllowedStickerFilename(String filename) {
        return "manifest.json".equals(filename) || isStickerImageFilename(filename);
    }

    /**
     * Magic-byte format sniffer on first 64 bytes:
     * {@code 50 4B 03 04} -> {@link DetectedFormat#V2_ZIP};
     * optional UTF-8 BOM ({@code EF BB BF}) + ASCII whitespace + {@code '{'} -> {@link DetectedFormat#V1_JSON}.
     */
    static DetectedFormat detectFormat(File file) throws IOException {
        if (file == null || !file.isFile()) {
            throw new IOException("备份文件不存在。");
        }
        byte[] prefix = new byte[64];
        int readCount = 0;
        try (InputStream in = new FileInputStream(file)) {
            while (readCount < prefix.length) {
                int n = in.read(prefix, readCount, prefix.length - readCount);
                if (n < 0) {
                    break;
                }
                readCount += n;
            }
        }
        if (readCount == 0) {
            throw new IOException("不支持的备份文件格式：备份文件为空。");
        }
        if (readCount >= 4
                && (prefix[0] & 0xFF) == 0x50
                && (prefix[1] & 0xFF) == 0x4B
                && (prefix[2] & 0xFF) == 0x03
                && (prefix[3] & 0xFF) == 0x04) {
            return DetectedFormat.V2_ZIP;
        }
        int index = 0;
        if (readCount >= 3
                && (prefix[0] & 0xFF) == 0xEF
                && (prefix[1] & 0xFF) == 0xBB
                && (prefix[2] & 0xFF) == 0xBF) {
            index = 3;
        }
        while (index < readCount) {
            int b = prefix[index] & 0xFF;
            if (b == 0x20 || b == 0x09 || b == 0x0A || b == 0x0D) {
                index++;
                continue;
            }
            if (b == 0x7B) {
                return DetectedFormat.V1_JSON;
            }
            break;
        }
        throw new IOException("无法识别备份文件头（仅支持 .qbackup v2 ZIP 或 v1 JSON）。");
    }

    /**
     * O(1) constant-memory (64 KiB) UTF-8 JSONL line reader with hard per-line byte ceiling.
     */
    static void forEachJsonLine(File file, int maxLineBytes, LineConsumer consumer) throws Exception {
        if (file == null || !file.isFile()) {
            return;
        }
        int cap = Math.max(1024, maxLineBytes);
        byte[] buf = new byte[StreamingZipModels.Limits.DEFAULT_CHUNK_SIZE];
        ByteArrayOutputStream carry = new ByteArrayOutputStream(4096);
        int lineIndex = 0;

        try (InputStream in = new FileInputStream(file)) {
            int n;
            while ((n = in.read(buf)) != -1) {
                int start = 0;
                for (int i = 0; i < n; i++) {
                    if (buf[i] == 0x0A) {
                        int pieceLen = i - start;
                        if (carry.size() + pieceLen > cap) {
                            throw new IOException("JSONL 单行超过 " + cap + " 字节上限。");
                        }
                        if (pieceLen > 0) {
                            carry.write(buf, start, pieceLen);
                        }
                        if (emitCarryLine(carry, lineIndex, consumer)) {
                            lineIndex++;
                        }
                        carry.reset();
                        start = i + 1;
                    }
                }
                int tailLen = n - start;
                if (tailLen > 0) {
                    if (carry.size() + tailLen > cap) {
                        throw new IOException("JSONL 单行超过 " + cap + " 字节上限。");
                    }
                    carry.write(buf, start, tailLen);
                }
            }
        }
        if (carry.size() > 0) {
            emitCarryLine(carry, lineIndex, consumer);
        }
    }

    private static boolean emitCarryLine(
            ByteArrayOutputStream carry,
            int lineIndex,
            LineConsumer consumer
    ) throws Exception {
        byte[] raw = carry.toByteArray();
        int len = raw.length;
        if (len > 0 && raw[len - 1] == 0x0D) {
            len--;
        }
        if (len <= 0) {
            return false;
        }
        consumer.accept(lineIndex, new String(raw, 0, len, StandardCharsets.UTF_8));
        return true;
    }
}

package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) frozen {@code manifest.json} data model, canonical JSON codec,
 * and strict bidirectional manifest-vs-ZIP verifier aligned 100% with iOS 2-4A §2.2.C.
 */
final class QibanBackupManifest {
    record Counts(
            int characters,
            int conversations,
            int conversationBuckets,
            int messages,
            int chatStateKeys,
            int mediaFiles
    ) {
        JSONObject toJson() throws JSONException {
            return new JSONObject()
                    .put("characters", characters)
                    .put("conversations", conversations)
                    .put("conversationBuckets", conversationBuckets)
                    .put("messages", messages)
                    .put("chatStateKeys", chatStateKeys)
                    .put("mediaFiles", mediaFiles);
        }

        static Counts fromJson(JSONObject obj) throws IOException {
            if (obj == null) {
                throw new IOException("备份索引缺少 counts 字段。");
            }
            return new Counts(
                    requireNonNegInt(obj, "characters"),
                    requireNonNegInt(obj, "conversations"),
                    requireNonNegInt(obj, "conversationBuckets"),
                    requireNonNegInt(obj, "messages"),
                    requireNonNegInt(obj, "chatStateKeys"),
                    requireNonNegInt(obj, "mediaFiles")
            );
        }
    }

    record MediaCoverage(
            boolean nativeStickers,
            String indexedDbMediaStore,
            String reservedPrefix
    ) {
        JSONObject toJson() throws JSONException {
            return new JSONObject()
                    .put("nativeStickers", nativeStickers)
                    .put("indexedDbMediaStore", indexedDbMediaStore)
                    .put("reservedPrefix", reservedPrefix);
        }

        static MediaCoverage fromJson(JSONObject obj) throws IOException {
            if (obj == null) {
                throw new IOException("备份索引缺少 mediaCoverage 字段。");
            }
            Boolean nativeStickers = ChatMessageStoreCodec.extractBool(obj.opt("nativeStickers"));
            String idb = ChatMessageStoreCodec.optStrictString(obj, "indexedDbMediaStore");
            String prefix = ChatMessageStoreCodec.optStrictString(obj, "reservedPrefix");
            if (nativeStickers == null || idb == null || prefix == null) {
                throw new IOException("备份索引 mediaCoverage 字段格式无效。");
            }
            return new MediaCoverage(nativeStickers, idb, prefix);
        }
    }

    record EntrySpec(
            long bytes,
            String sha256,
            String compression,
            String stateKey
    ) {
        JSONObject toJson() throws JSONException {
            JSONObject out = new JSONObject()
                    .put("bytes", bytes)
                    .put("sha256", sha256)
                    .put("compression", compression);
            if (stateKey != null && !stateKey.isEmpty()) {
                out.put("stateKey", stateKey);
            }
            return out;
        }

        static EntrySpec fromJson(String entryName, JSONObject obj) throws IOException {
            if (obj == null) {
                throw new IOException("备份索引条目无效：" + entryName);
            }
            Long bytesObj = ChatMessageStoreCodec.extractLong(obj.opt("bytes"));
            String sha = ChatMessageStoreCodec.optStrictString(obj, "sha256");
            String comp = ChatMessageStoreCodec.optStrictString(obj, "compression");
            String stateKey = ChatMessageStoreCodec.optStrictString(obj, "stateKey");
            if (bytesObj == null || bytesObj < 0L) {
                throw new IOException("备份索引条目 bytes 无效：" + entryName);
            }
            if (sha == null || !sha.matches("[a-fA-F0-9]{64}")) {
                throw new IOException("备份索引条目 sha256 无效：" + entryName);
            }
            if (StreamingZipModels.CompressionMethod.fromWireName(comp) == null) {
                throw new IOException("备份索引条目 compression 无效：" + entryName);
            }
            return new EntrySpec(bytesObj, sha.toLowerCase(Locale.ROOT), comp, stateKey);
        }
    }

    final String format;
    final int backupVersion;
    final int schemaVersion;
    final String createdAt;
    final String platform;
    final String appVersion;
    final String chatStoreSource;
    final List<String> excludedVaultKeys;
    final List<String> excludedAuxiliaryKeys;
    final Counts counts;
    final MediaCoverage mediaCoverage;
    final Map<String, EntrySpec> entries;

    QibanBackupManifest(
            String format,
            int backupVersion,
            int schemaVersion,
            String createdAt,
            String platform,
            String appVersion,
            String chatStoreSource,
            List<String> excludedVaultKeys,
            List<String> excludedAuxiliaryKeys,
            Counts counts,
            MediaCoverage mediaCoverage,
            Map<String, EntrySpec> entries
    ) {
        this.format = format;
        this.backupVersion = backupVersion;
        this.schemaVersion = schemaVersion;
        this.createdAt = createdAt;
        this.platform = platform;
        this.appVersion = appVersion;
        this.chatStoreSource = chatStoreSource;
        this.excludedVaultKeys = Collections.unmodifiableList(new ArrayList<>(excludedVaultKeys));
        this.excludedAuxiliaryKeys = Collections.unmodifiableList(new ArrayList<>(excludedAuxiliaryKeys));
        this.counts = counts;
        this.mediaCoverage = mediaCoverage;
        this.entries = Collections.unmodifiableMap(new LinkedHashMap<>(new TreeMap<>(entries)));
    }

    byte[] toCanonicalUtf8Bytes() throws IOException {
        try {
            JSONObject entriesObj = new JSONObject();
            for (Map.Entry<String, EntrySpec> e : entries.entrySet()) {
                entriesObj.put(e.getKey(), e.getValue().toJson());
            }
            JSONObject root = new JSONObject()
                    .put("format", format)
                    .put("backupVersion", backupVersion)
                    .put("schemaVersion", schemaVersion)
                    .put("createdAt", createdAt)
                    .put("platform", platform)
                    .put("appVersion", appVersion)
                    .put("chatStoreSource", chatStoreSource)
                    .put("excludedVaultKeys", new JSONArray(excludedVaultKeys))
                    .put("excludedAuxiliaryKeys", new JSONArray(excludedAuxiliaryKeys))
                    .put("counts", counts.toJson())
                    .put("mediaCoverage", mediaCoverage.toJson())
                    .put("entries", entriesObj);
            String canonical = ChatMessageStoreCodec.encodeCanonicalJson(root);
            return canonical.getBytes(StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IOException("序列化 manifest.json 失败：" + e.getMessage(), e);
        }
    }

    static QibanBackupManifest fromJson(JSONObject obj) throws IOException {
        if (obj == null) {
            throw new IOException("manifest.json 必须是 JSON 对象。");
        }
        String format = requireString(obj, "format");
        int backupVersion = requireNonNegInt(obj, "backupVersion");
        int schemaVersion = requireNonNegInt(obj, "schemaVersion");
        String createdAt = requireString(obj, "createdAt");
        String platform = requireString(obj, "platform");
        String appVersion = requireString(obj, "appVersion");
        String chatStoreSource = requireString(obj, "chatStoreSource");
        List<String> excludedVault = requireStringList(obj, "excludedVaultKeys");
        List<String> excludedAux = requireStringList(obj, "excludedAuxiliaryKeys");
        Counts counts = Counts.fromJson(obj.optJSONObject("counts"));
        MediaCoverage coverage = MediaCoverage.fromJson(obj.optJSONObject("mediaCoverage"));

        JSONObject rawEntries = obj.optJSONObject("entries");
        if (rawEntries == null) {
            throw new IOException("备份索引缺少 entries 映射。");
        }
        Map<String, EntrySpec> parsedEntries = new LinkedHashMap<>();
        for (String name : ChatMessageJsonCanonical.objectKeys(rawEntries)) {
            parsedEntries.put(name, EntrySpec.fromJson(name, rawEntries.optJSONObject(name)));
        }
        return new QibanBackupManifest(
                format,
                backupVersion,
                schemaVersion,
                createdAt,
                platform,
                appVersion,
                chatStoreSource,
                excludedVault,
                excludedAux,
                counts,
                coverage,
                parsedEntries
        );
    }

    static final class Verifier {
        private Verifier() {}

        static QibanBackupManifest decodeAndValidate(StreamingZipReader reader) throws IOException {
            if (reader.entry("manifest.json") == null) {
                throw new IOException("备份索引无效：缺少 manifest.json。");
            }
            StreamingZipReader.EntryBytesResult raw =
                    reader.readEntryBytes("manifest.json", QibanBackupPolicy.MAX_MANIFEST_BYTES);
            JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(
                    new String(raw.bytes(), StandardCharsets.UTF_8)
            );
            if (obj == null) {
                throw new IOException("备份索引无效：manifest.json JSON 解析失败。");
            }
            QibanBackupManifest manifest = QibanBackupManifest.fromJson(obj);
            if (!QibanBackupPolicy.ZIP_FORMAT_ID.equals(manifest.format)) {
                throw new IOException("备份索引无效：不兼容的备份格式标识：" + manifest.format);
            }
            if (manifest.backupVersion != QibanBackupPolicy.BACKUP_VERSION) {
                throw new IOException("备份索引无效：不支持的备份版本：" + manifest.backupVersion);
            }
            if (manifest.schemaVersion < 1 || manifest.schemaVersion > 3) {
                throw new IOException("备份索引无效：不支持的存档架构版本：" + manifest.schemaVersion);
            }
            for (String required : QibanBackupPolicy.CORE_REQUIRED_ENTRIES) {
                if (!manifest.entries.containsKey(required) || reader.entry(required) == null) {
                    throw new IOException("备份索引无效：缺少必要核心条目：" + required);
                }
            }

            // Bidirectional closed-loop verification: zipEntries \ {manifest.json} == manifest.entries.keySet()
            for (StreamingZipModels.ScannedEntry entry : reader.entries()) {
                String name = entry.name();
                if ("manifest.json".equals(name)) {
                    continue;
                }
                boolean allowed = "archive-v1.json".equals(name)
                        || "game-state.json".equals(name)
                        || AssistantBackupCodec.ENTRY_NAME.equals(name)
                        || name.startsWith("chat-store/")
                        || name.startsWith("chat-state/")
                        || name.startsWith("media/");
                if (!allowed) {
                    throw new IOException("备份索引无效：包含未授权条目路径：" + name);
                }
                String lower = name.toLowerCase(Locale.ROOT);
                if (lower.contains("memory.sqlite3") || lower.contains("kb-index.sqlite3")) {
                    throw new IOException("备份索引无效：禁止携带衍生记忆索引数据库：" + name);
                }
                if (!manifest.entries.containsKey(name)) {
                    throw new IOException("备份索引无效：ZIP 中存在未在 manifest 登记的条目：" + name);
                }
            }
            for (String declared : manifest.entries.keySet()) {
                if (reader.entry(declared) == null) {
                    throw new IOException("备份索引无效：manifest 登记的条目在 ZIP 中缺失：" + declared);
                }
            }
            return manifest;
        }

        static StreamingZipModels.ReadSummary extractVerified(
                String entryName,
                StreamingZipReader reader,
                QibanBackupManifest manifest,
                File destination
        ) throws IOException {
            EntrySpec spec = manifest.entries.get(entryName);
            if (spec == null || reader.entry(entryName) == null) {
                throw new IOException("备份索引无效：缺少条目 " + entryName);
            }
            StreamingZipModels.ReadSummary summary = reader.extractEntry(entryName, destination);
            if (summary.bytesRead() != spec.bytes()) {
                destination.delete();
                throw new IOException("备份完整性校验失败（" + entryName + "）：字节长度不匹配（预期 "
                        + spec.bytes() + "，实际 " + summary.bytesRead() + "）");
            }
            if (!summary.sha256().equalsIgnoreCase(spec.sha256())) {
                destination.delete();
                throw new IOException("备份完整性校验失败（" + entryName + "）：SHA-256 摘要不匹配");
            }
            return summary;
        }
    }

    private static String requireString(JSONObject obj, String key) throws IOException {
        String val = ChatMessageStoreCodec.optStrictString(obj, key);
        if (val == null) {
            throw new IOException("备份索引缺少字符串字段：" + key);
        }
        return val;
    }

    private static int requireNonNegInt(JSONObject obj, String key) throws IOException {
        Integer val = ChatMessageStoreCodec.extractInt(obj.opt(key));
        if (val == null || val < 0) {
            throw new IOException("备份索引整数字段无效：" + key);
        }
        return val;
    }

    private static List<String> requireStringList(JSONObject obj, String key) throws IOException {
        JSONArray arr = obj.optJSONArray(key);
        if (arr == null) {
            throw new IOException("备份索引缺少数组字段：" + key);
        }
        List<String> out = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            Object elem = arr.opt(i);
            if (!(elem instanceof String s)) {
                throw new IOException("备份索引数组元素必须是字符串：" + key);
            }
            out.add(s);
        }
        return out;
    }
}

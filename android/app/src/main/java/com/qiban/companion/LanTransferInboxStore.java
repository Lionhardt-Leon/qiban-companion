package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) isolated LAN inbox store kept in {@code <cache>/QibanLanTransferInbox}
 * (strictly excluded from {@code .qbackup} v2). Cleans orphan {@code .part} files older than 24h on init.
 */
final class LanTransferInboxStore {
    static final String DIRECTORY_NAME = "QibanLanTransferInbox";
    private static final String METADATA_FILE = "inbox.json";
    private static final String PART_DIR = ".parts";
    private static final int MAX_INBOX_ITEMS = 40;
    private static final int MAX_KB_RECORDS = 30;

    record InboxItem(
            String id, String filename, String storedName, String ext,
            String kind, String kindLabel, long sizeBytes, long receivedAtMs
    ) {
        JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("id", id);
                obj.put("filename", filename);
                obj.put("ext", ext);
                obj.put("kind", kind);
                obj.put("kindLabel", kindLabel);
                obj.put("sizeBytes", sizeBytes);
                obj.put("receivedAtMs", receivedAtMs);
            } catch (JSONException ignored) {
            }
            return obj;
        }

        JSONObject toPersistedJson() {
            JSONObject obj = toJson();
            try {
                obj.put("storedName", storedName);
            } catch (JSONException ignored) {
            }
            return obj;
        }

        static InboxItem fromPersistedJson(JSONObject obj) {
            if (obj == null) {
                return null;
            }
            String id = obj.optString("id", "").trim();
            String stored = obj.optString("storedName", "").trim();
            if (id.isEmpty() || stored.isEmpty() || stored.contains("/") || stored.contains("\\") || stored.contains("..")) {
                return null;
            }
            String ext = obj.optString("ext", "").trim().toLowerCase(Locale.ROOT);
            LanTransferPolicy.KindMeta meta = LanTransferPolicy.kindMeta(ext);
            return new InboxItem(
                    id,
                    obj.optString("filename", stored),
                    stored,
                    ext,
                    obj.optString("kind", meta.kind()),
                    obj.optString("kindLabel", meta.label()),
                    Math.max(0L, obj.optLong("sizeBytes", 0L)),
                    Math.max(0L, obj.optLong("receivedAtMs", 0L))
            );
        }
    }

    record ResolvedItem(InboxItem item, File file) {}

    record KbRecord(
            String id, String folderId, String folderName, String filename,
            int chapterCount, int totalChars, long receivedAtMs
    ) {
        JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("id", id);
                obj.put("folderId", folderId);
                obj.put("folderName", folderName);
                obj.put("filename", filename);
                obj.put("chapterCount", chapterCount);
                obj.put("totalChars", totalChars);
                obj.put("receivedAtMs", receivedAtMs);
            } catch (JSONException ignored) {
            }
            return obj;
        }
    }

    private final File rootDir;
    private final File partDir;
    private final File metadataFile;
    private final List<KbRecord> kbRecords = new ArrayList<>();

    LanTransferInboxStore(File rootDir, long nowMs) {
        this.rootDir = rootDir;
        this.partDir = new File(rootDir, PART_DIR);
        this.metadataFile = new File(rootDir, METADATA_FILE);
        cleanupOrphanPartFiles(LanTransferPolicy.ORPHAN_PART_MAX_AGE_MS, nowMs);
    }

    File rootDir() { return rootDir; }
    File partDir() { return partDir; }

    synchronized File createPartFile() throws IOException {
        ensureDirsLocked();
        File part = new File(partDir, "upload-" + UUID.randomUUID().toString().toLowerCase(Locale.ROOT) + ".part");
        if (!part.createNewFile()) {
            throw new IOException("无法创建临时接收文件。");
        }
        return part;
    }

    synchronized InboxItem commitInboxItem(File partFile, String filename, String ext, long sizeBytes, long nowMs)
            throws IOException {
        ensureDirsLocked();
        String id = "lan_" + UUID.randomUUID().toString().replace("-", "").toLowerCase(Locale.ROOT).substring(0, 12);
        String cleanExt = ext.toLowerCase(Locale.ROOT);
        String storedName = id + "." + cleanExt;
        File dest = new File(rootDir, storedName);
        Files.move(partFile.toPath(), dest.toPath(), StandardCopyOption.REPLACE_EXISTING);
        LanTransferPolicy.KindMeta meta = LanTransferPolicy.kindMeta(cleanExt);
        InboxItem item = new InboxItem(id, filename, storedName, cleanExt, meta.kind(), meta.label(), sizeBytes, nowMs);
        List<InboxItem> existing = loadItemsLocked();
        existing.add(0, item);
        long maxTotalBytes = 2L * 1024L * 1024L * 1024L;
        long totalBytes = 0L;
        for (InboxItem it : existing) {
            totalBytes += Math.max(0L, it.sizeBytes());
        }
        while (existing.size() > 1 && (existing.size() > MAX_INBOX_ITEMS || totalBytes > maxTotalBytes)) {
            InboxItem dropped = existing.remove(existing.size() - 1);
            totalBytes -= Math.max(0L, dropped.sizeBytes());
            new File(rootDir, dropped.storedName()).delete();
        }
        try {
            saveItemsLocked(existing);
        } catch (IOException err) {
            dest.delete();
            throw err;
        }
        return item;
    }

    synchronized List<InboxItem> listInboxItems() {
        return loadItemsLocked();
    }

    synchronized ResolvedItem findItem(String id) {
        if (id == null || id.trim().isEmpty()) {
            return null;
        }
        String cleanId = id.trim();
        for (InboxItem item : loadItemsLocked()) {
            if (cleanId.equals(item.id())) {
                File file = new File(rootDir, item.storedName());
                if (file.isFile()) {
                    return new ResolvedItem(item, file);
                }
            }
        }
        return null;
    }

    synchronized boolean deleteItem(String id) {
        if (id == null || id.trim().isEmpty()) {
            return false;
        }
        String cleanId = id.trim();
        List<InboxItem> items = loadItemsLocked();
        for (int i = 0; i < items.size(); i++) {
            if (cleanId.equals(items.get(i).id())) {
                InboxItem removed = items.remove(i);
                new File(rootDir, removed.storedName()).delete();
                try {
                    saveItemsLocked(items);
                } catch (IOException ignored) {
                }
                return true;
            }
        }
        return false;
    }

    synchronized int clearAllItems() {
        List<InboxItem> items = loadItemsLocked();
        for (InboxItem item : items) {
            new File(rootDir, item.storedName()).delete();
        }
        try {
            saveItemsLocked(List.of());
        } catch (IOException ignored) {
        }
        return items.size();
    }

    synchronized KbRecord recordKbImport(
            String folderId, String folderName, String filename,
            int chapterCount, int totalChars, long nowMs
    ) {
        String id = "kbrec_" + UUID.randomUUID().toString().replace("-", "").toLowerCase(Locale.ROOT).substring(0, 10);
        KbRecord rec = new KbRecord(id, folderId, folderName, filename, chapterCount, totalChars, nowMs);
        kbRecords.add(0, rec);
        while (kbRecords.size() > MAX_KB_RECORDS) {
            kbRecords.remove(kbRecords.size() - 1);
        }
        return rec;
    }

    synchronized List<KbRecord> listKbRecords() {
        return new ArrayList<>(kbRecords);
    }

    synchronized int cleanupOrphanPartFiles(long olderThanMs, long nowMs) {
        if (!partDir.isDirectory()) {
            return 0;
        }
        File[] files = partDir.listFiles();
        if (files == null) {
            return 0;
        }
        int removed = 0;
        for (File f : files) {
            if (f.isFile() && f.getName().toLowerCase(Locale.ROOT).endsWith(".part")) {
                if (nowMs - f.lastModified() >= olderThanMs && f.delete()) {
                    removed++;
                }
            }
        }
        return removed;
    }

    private void ensureDirsLocked() throws IOException {
        Files.createDirectories(rootDir.toPath());
        Files.createDirectories(partDir.toPath());
    }

    private List<InboxItem> loadItemsLocked() {
        List<InboxItem> out = new ArrayList<>();
        if (!metadataFile.isFile()) {
            return out;
        }
        try {
            String raw = new String(Files.readAllBytes(metadataFile.toPath()), StandardCharsets.UTF_8);
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                InboxItem item = InboxItem.fromPersistedJson(arr.optJSONObject(i));
                if (item != null && new File(rootDir, item.storedName()).isFile()) {
                    out.add(item);
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    private void saveItemsLocked(List<InboxItem> items) throws IOException {
        ensureDirsLocked();
        JSONArray arr = new JSONArray();
        for (InboxItem item : items) {
            arr.put(item.toPersistedJson());
        }
        File tmp = new File(rootDir, "." + METADATA_FILE + "." + UUID.randomUUID() + ".tmp");
        try {
            Files.write(tmp.toPath(), arr.toString().getBytes(StandardCharsets.UTF_8));
            Files.move(tmp.toPath(), metadataFile.toPath(), StandardCopyOption.REPLACE_EXISTING);
        } finally {
            if (tmp.exists()) {
                tmp.delete();
            }
        }
    }
}

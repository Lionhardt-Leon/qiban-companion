package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.function.LongSupplier;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) sandboxed catalog store for AI-generated office deliverables
 * ({@code QibanOfficeFiles/}), strictly excluded from {@code .qbackup} v2.
 */
final class OfficeFileCatalogStore {
    static final String DIRECTORY_NAME = OfficeFileCatalogPolicy.DIRECTORY_NAME;
    static final String MANIFEST_FILE_NAME = OfficeFileCatalogPolicy.MANIFEST_FILE_NAME;
    static final int MAX_FILE_BYTES = OfficeFileCatalogPolicy.MAX_FILE_BYTES;

    record SaveResult(OfficeFileCatalogPolicy.Entry entry, int totalCount, long totalBytes) {}
    record ListSnapshot(List<OfficeFileCatalogPolicy.Entry> items, int totalCount, long totalBytes) {}
    record ReadResult(OfficeFileCatalogPolicy.Entry entry, byte[] bytes, String text) {}
    record ShareResult(OfficeFileCatalogPolicy.Entry entry, File file) {}
    record DeleteResult(boolean deleted, int totalCount, long totalBytes) {}

    private final File rootDirectory;
    private final LongSupplier clockMs;
    private final Object lock = new Object();

    OfficeFileCatalogStore(File rootDirectory) {
        this(rootDirectory, System::currentTimeMillis);
    }

    OfficeFileCatalogStore(File rootDirectory, LongSupplier clockMs) {
        this.rootDirectory = rootDirectory;
        this.clockMs = clockMs == null ? System::currentTimeMillis : clockMs;
    }

    File rootDirectory() {
        return rootDirectory;
    }

    SaveResult saveFile(
            String rawFileName,
            String base64,
            String text,
            String rawMime,
            String conversationId,
            String conversationTitle,
            String messageId,
            String source,
            String summary
    ) throws IOException {
        OfficeFileCatalogPolicy.ValidatedName validated = OfficeFileCatalogPolicy.validateFileName(rawFileName);
        byte[] bytes = OfficeFileCatalogPolicy.decodePayload(base64, text);
        synchronized (lock) {
            ensureRootDirectoryLocked();
            List<OfficeFileCatalogPolicy.Entry> items = loadAndHealManifestLocked();
            String uniqueName = allocateUniqueFileNameLocked(validated.stem(), validated.ext(), items);
            File target = resolveChildLocked(uniqueName);
            writeAtomic(target, bytes);
            String cleanMime = rawMime == null ? "" : rawMime.trim();
            OfficeFileCatalogPolicy.Entry entry = new OfficeFileCatalogPolicy.Entry(
                    UUID.randomUUID().toString().toLowerCase(Locale.ROOT),
                    uniqueName,
                    validated.ext(),
                    OfficeFileCatalogPolicy.categoryForExt(validated.ext()),
                    cleanMime.isEmpty() ? OfficeFileCatalogPolicy.mimeTypeForExt(validated.ext()) : cleanMime,
                    bytes.length,
                    clockMs.getAsLong(),
                    OfficeFileCatalogPolicy.clamp(conversationId, 120),
                    OfficeFileCatalogPolicy.clamp(conversationTitle, 120),
                    OfficeFileCatalogPolicy.clamp(messageId, 120),
                    OfficeFileCatalogPolicy.normalizeSource(source),
                    OfficeFileCatalogPolicy.clamp(summary, 240)
            );
            items.add(0, entry);
            items.sort(Comparator.comparingLong(OfficeFileCatalogPolicy.Entry::createdAt).reversed());
            writeManifestLocked(items);
            return new SaveResult(entry, items.size(), sumBytes(items));
        }
    }

    ListSnapshot listFiles(String category, String query) {
        synchronized (lock) {
            List<OfficeFileCatalogPolicy.Entry> all = loadAndHealManifestLocked();
            long totalBytes = sumBytes(all);
            String cat = category == null ? "" : category.trim().toLowerCase(Locale.ROOT);
            String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
            List<OfficeFileCatalogPolicy.Entry> filtered = new ArrayList<>(all.size());
            for (OfficeFileCatalogPolicy.Entry item : all) {
                if (!cat.isEmpty() && !"all".equals(cat) && !cat.equals(item.category())) {
                    continue;
                }
                if (!q.isEmpty()) {
                    boolean hit = item.fileName().toLowerCase(Locale.ROOT).contains(q)
                            || item.conversationTitle().toLowerCase(Locale.ROOT).contains(q)
                            || item.ext().toLowerCase(Locale.ROOT).contains(q);
                    if (!hit) {
                        continue;
                    }
                }
                filtered.add(item);
            }
            return new ListSnapshot(filtered, all.size(), totalBytes);
        }
    }

    ReadResult readFile(String rawId) throws IOException {
        String id = rawId == null ? "" : rawId.trim();
        if (id.isEmpty()) {
            throw new IOException("缺少办公文件 ID。");
        }
        synchronized (lock) {
            OfficeFileCatalogPolicy.Entry found = findEntryLocked(loadAndHealManifestLocked(), id);
            if (found == null) {
                throw new IOException("未找到该办公文件，可能已被删除。");
            }
            File file = resolveChildLocked(found.fileName());
            if (!file.isFile() || file.length() > MAX_FILE_BYTES) {
                throw new IOException("文件不存在或超出 32 MiB 读取限制。");
            }
            byte[] bytes = Files.readAllBytes(file.toPath());
            String text = (OfficeFileCatalogPolicy.TEXT_EXTENSIONS.contains(found.ext())
                    && bytes.length <= OfficeFileCatalogPolicy.MAX_INLINE_TEXT_BYTES)
                    ? new String(bytes, StandardCharsets.UTF_8)
                    : null;
            return new ReadResult(found, bytes, text);
        }
    }

    ShareResult resolveForShare(String rawId) throws IOException {
        String id = rawId == null ? "" : rawId.trim();
        if (id.isEmpty()) {
            throw new IOException("缺少办公文件 ID。");
        }
        synchronized (lock) {
            OfficeFileCatalogPolicy.Entry found = findEntryLocked(loadAndHealManifestLocked(), id);
            if (found == null) {
                throw new IOException("未找到该办公文件，可能已被删除。");
            }
            File file = resolveChildLocked(found.fileName());
            if (!file.isFile()) {
                throw new IOException("磁盘上的办公文件已不存在。");
            }
            return new ShareResult(found, file);
        }
    }

    DeleteResult deleteFile(String rawId) throws IOException {
        String id = rawId == null ? "" : rawId.trim();
        synchronized (lock) {
            List<OfficeFileCatalogPolicy.Entry> items = loadAndHealManifestLocked();
            OfficeFileCatalogPolicy.Entry target = findEntryLocked(items, id);
            if (target == null) {
                return new DeleteResult(false, items.size(), sumBytes(items));
            }
            items.remove(target);
            try {
                Files.deleteIfExists(resolveChildLocked(target.fileName()).toPath());
            } catch (IOException ignored) {
            }
            writeManifestLocked(items);
            return new DeleteResult(true, items.size(), sumBytes(items));
        }
    }

    int clearAll() throws IOException {
        synchronized (lock) {
            List<OfficeFileCatalogPolicy.Entry> items = loadAndHealManifestLocked();
            for (OfficeFileCatalogPolicy.Entry item : items) {
                try {
                    Files.deleteIfExists(resolveChildLocked(item.fileName()).toPath());
                } catch (IOException ignored) {
                }
            }
            OfficeFileCatalogMaintenance.deleteOrphanFiles(rootDirectory, MANIFEST_FILE_NAME);
            if (rootDirectory.isDirectory()) {
                writeManifestLocked(List.of());
            }
            return items.size();
        }
    }

    private void ensureRootDirectoryLocked() throws IOException {
        if (!rootDirectory.isDirectory() && !rootDirectory.mkdirs()) throw new IOException("无法创建办公文件目录。");
    }

    private File resolveChildLocked(String fileName) throws IOException {
        Path base = rootDirectory.toPath().toAbsolutePath().normalize();
        Path target = base.resolve(fileName).normalize();
        if (!target.startsWith(base) || !base.equals(target.getParent())) {
            throw new IOException("办公文件路径越界。");
        }
        return target.toFile();
    }

    private String allocateUniqueFileNameLocked(
            String stem, String ext, List<OfficeFileCatalogPolicy.Entry> existing
    ) {
        Set<String> usedLower = new HashSet<>();
        usedLower.add(MANIFEST_FILE_NAME.toLowerCase(Locale.ROOT));
        for (OfficeFileCatalogPolicy.Entry e : existing) {
            usedLower.add(e.fileName().toLowerCase(Locale.ROOT));
        }
        String[] disk = rootDirectory.list();
        if (disk != null) {
            for (String n : disk) {
                usedLower.add(n.toLowerCase(Locale.ROOT));
            }
        }
        String first = stem + "." + ext;
        if (!usedLower.contains(first.toLowerCase(Locale.ROOT))) {
            return first;
        }
        int seq = 2;
        while (true) {
            String suffix = " (" + seq + ")";
            int maxStem = Math.max(1, 132 - ext.length() - suffix.length());
            String trimmedStem = stem.length() > maxStem ? stem.substring(0, maxStem) : stem;
            String candidate = trimmedStem + suffix + "." + ext;
            if (!usedLower.contains(candidate.toLowerCase(Locale.ROOT))) {
                return candidate;
            }
            seq++;
        }
    }

    private List<OfficeFileCatalogPolicy.Entry> loadAndHealManifestLocked() {
        List<OfficeFileCatalogPolicy.Entry> kept = new ArrayList<>();
        File manifest = new File(rootDirectory, MANIFEST_FILE_NAME);
        if (!manifest.isFile()) {
            return kept;
        }
        boolean healed = false;
        try {
            byte[] raw = Files.readAllBytes(manifest.toPath());
            JSONObject root = new JSONObject(new String(raw, StandardCharsets.UTF_8));
            JSONArray arr = root.optJSONArray("items");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    OfficeFileCatalogPolicy.Entry e = OfficeFileCatalogPolicy.Entry.fromJson(arr.optJSONObject(i));
                    if (e == null) {
                        healed = true;
                        continue;
                    }
                    try {
                        if (!resolveChildLocked(e.fileName()).isFile()) {
                            healed = true;
                            continue;
                        }
                    } catch (IOException badPath) {
                        healed = true;
                        continue;
                    }
                    kept.add(e);
                }
            }
        } catch (Exception ignored) {
            OfficeFileCatalogMaintenance.quarantineCorruptManifest(
                    rootDirectory, manifest, MANIFEST_FILE_NAME, clockMs.getAsLong());
            return kept;
        }
        kept.sort(Comparator.comparingLong(OfficeFileCatalogPolicy.Entry::createdAt).reversed());
        if (healed) {
            try {
                writeManifestLocked(kept);
            } catch (IOException ignored) {
            }
        }
        return kept;
    }

    private void writeManifestLocked(List<OfficeFileCatalogPolicy.Entry> items) throws IOException {
        ensureRootDirectoryLocked();
        JSONObject root = new JSONObject();
        JSONArray arr = new JSONArray();
        for (OfficeFileCatalogPolicy.Entry e : items) {
            arr.put(e.toJson());
        }
        try {
            root.put("version", 1);
            root.put("items", arr);
        } catch (Exception ignored) {
        }
        writeAtomic(new File(rootDirectory, MANIFEST_FILE_NAME), root.toString().getBytes(StandardCharsets.UTF_8));
    }

    private static void writeAtomic(File target, byte[] bytes) throws IOException {
        OfficeFileCatalogMaintenance.writeAtomic(target, bytes);
    }

    private static OfficeFileCatalogPolicy.Entry findEntryLocked(
            List<OfficeFileCatalogPolicy.Entry> items, String id
    ) {
        for (OfficeFileCatalogPolicy.Entry e : items) {
            if (e.id().equals(id)) return e;
        }
        return null;
    }

    private static long sumBytes(List<OfficeFileCatalogPolicy.Entry> items) {
        long sum = 0L;
        for (OfficeFileCatalogPolicy.Entry e : items) sum += e.sizeBytes();
        return sum;
    }
}

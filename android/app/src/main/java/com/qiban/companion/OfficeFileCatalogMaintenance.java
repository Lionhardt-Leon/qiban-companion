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
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM orphan cleanup, corrupt-manifest quarantine, atomic write, and safe rename helpers
 * for {@link OfficeFileCatalogStore} (zero {@code android.*} imports).
 */
final class OfficeFileCatalogMaintenance {
    @FunctionalInterface
    interface ManifestWriter {
        void write(List<OfficeFileCatalogPolicy.Entry> items) throws IOException;
    }

    private OfficeFileCatalogMaintenance() {}

    static OfficeFileCatalogPolicy.Entry renameEntry(
            File rootDirectory,
            String manifestFileName,
            List<OfficeFileCatalogPolicy.Entry> items,
            String rawId,
            String rawFileName,
            ManifestWriter manifestWriter
    ) throws IOException {
        String id = rawId == null ? "" : rawId.trim();
        if (id.isEmpty()) {
            throw new IOException("缺少办公文件 ID。");
        }
        int idx = -1;
        for (int i = 0; i < items.size(); i++) {
            if (items.get(i).id().equals(id)) {
                idx = i;
                break;
            }
        }
        if (idx < 0) {
            throw new IOException("未找到该办公文件，可能已被删除。");
        }
        OfficeFileCatalogPolicy.Entry existing = items.get(idx);
        String trimmed = rawFileName == null ? "" : rawFileName.trim();
        if (trimmed.isEmpty() || trimmed.length() > 140) {
            throw new IOException("文件名无效或超过长度限制。");
        }
        if (trimmed.contains("/") || trimmed.contains("\\") || trimmed.contains("..")) {
            throw new IOException("文件名包含非法路径穿越字符。");
        }
        String candidate = trimmed.contains(".") ? trimmed : (trimmed + "." + existing.ext());
        int dot = candidate.lastIndexOf('.');
        if (dot > 0 && dot < candidate.length() - 1) {
            String nextExt = candidate.substring(dot + 1).toLowerCase(Locale.ROOT);
            if (!nextExt.equals(existing.ext())) {
                throw new IOException("重命名时不能修改文件扩展名（当前为 ." + existing.ext() + "）。");
            }
        }
        OfficeFileCatalogPolicy.ValidatedName validated = OfficeFileCatalogPolicy.validateFileName(candidate);
        String nextName = validated.fileName();
        if (nextName.equals(existing.fileName())) {
            return existing;
        }
        String nextLower = nextName.toLowerCase(Locale.ROOT);
        if (manifestFileName.equalsIgnoreCase(nextName)) {
            throw new IOException("同名文件已存在，请换一个名称。");
        }
        for (int i = 0; i < items.size(); i++) {
            if (i != idx && items.get(i).fileName().equalsIgnoreCase(nextName)) {
                throw new IOException("同名文件已存在，请换一个名称。");
            }
        }
        boolean caseOnly = nextLower.equals(existing.fileName().toLowerCase(Locale.ROOT));
        String[] disk = rootDirectory.list();
        if (disk != null) {
            for (String n : disk) {
                if (n.equalsIgnoreCase(nextName) && (!caseOnly || !n.equals(existing.fileName()))) {
                    throw new IOException("同名文件已存在，请换一个名称。");
                }
            }
        }
        Path base = rootDirectory.toPath().toAbsolutePath().normalize();
        Path src = resolveStrictChild(base, existing.fileName());
        Path dst = resolveStrictChild(base, nextName);
        if (!Files.isRegularFile(src)) {
            throw new IOException("磁盘上的办公文件已不存在。");
        }
        Path tempMid = null;
        if (caseOnly) {
            tempMid = resolveStrictChild(base, ".rename-" + UUID.randomUUID() + "." + existing.ext());
            moveFile(src, tempMid);
            try {
                moveFile(tempMid, dst);
            } catch (IOException moveErr) {
                try {
                    moveFile(tempMid, src);
                } catch (IOException ignored) {
                }
                throw moveErr;
            }
        } else {
            moveFile(src, dst);
        }
        OfficeFileCatalogPolicy.Entry updated = new OfficeFileCatalogPolicy.Entry(
                existing.id(), nextName, existing.ext(), existing.category(), existing.mimeType(),
                existing.sizeBytes(), existing.createdAt(), existing.conversationId(),
                existing.conversationTitle(), existing.messageId(), existing.source(), existing.summary()
        );
        items.set(idx, updated);
        try {
            manifestWriter.write(items);
        } catch (IOException writeErr) {
            items.set(idx, existing);
            try {
                if (caseOnly) {
                    Path rollback = resolveStrictChild(base, ".rename-" + UUID.randomUUID() + "." + existing.ext());
                    moveFile(dst, rollback);
                    moveFile(rollback, src);
                } else {
                    moveFile(dst, src);
                }
            } catch (IOException ignored) {
            }
            throw writeErr;
        }
        return updated;
    }

    private static Path resolveStrictChild(Path base, String name) throws IOException {
        Path target = base.resolve(name).normalize();
        if (!target.startsWith(base) || !base.equals(target.getParent())) {
            throw new IOException("办公文件路径越界。");
        }
        return target;
    }

    private static void moveFile(Path from, Path to) throws IOException {
        try {
            Files.move(from, to, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException ignored) {
            Files.move(from, to);
        }
    }

    static List<OfficeFileCatalogPolicy.Entry> loadAndHealManifest(
            File rootDirectory,
            String manifestFileName,
            long nowMs,
            ManifestWriter manifestWriter
    ) {
        List<OfficeFileCatalogPolicy.Entry> kept = new ArrayList<>();
        File manifest = new File(rootDirectory, manifestFileName);
        if (!manifest.isFile()) {
            return kept;
        }
        Path base = rootDirectory.toPath().toAbsolutePath().normalize();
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
                        if (!Files.isRegularFile(resolveStrictChild(base, e.fileName()))) {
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
            quarantineCorruptManifest(rootDirectory, manifest, manifestFileName, nowMs);
            return kept;
        }
        kept.sort(Comparator.comparingLong(OfficeFileCatalogPolicy.Entry::createdAt).reversed());
        if (healed) {
            try {
                manifestWriter.write(kept);
            } catch (IOException ignored) {
            }
        }
        return kept;
    }

    static void deleteOrphanFiles(File rootDirectory, String manifestFileName) {
        if (rootDirectory == null || !rootDirectory.isDirectory()) {
            return;
        }
        File[] orphans = rootDirectory.listFiles();
        if (orphans == null) {
            return;
        }
        for (File f : orphans) {
            if (f.isFile() && !manifestFileName.equals(f.getName())) {
                try {
                    Files.deleteIfExists(f.toPath());
                } catch (IOException ignored) {
                }
            }
        }
    }

    static void quarantineCorruptManifest(File rootDirectory, File manifest, String manifestFileName, long nowMs) {
        if (rootDirectory == null || manifest == null || !manifest.isFile()) {
            return;
        }
        File backup = new File(rootDirectory, manifestFileName + ".corrupt-" + nowMs);
        try {
            Files.move(manifest.toPath(), backup.toPath(), StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ignored) {
            // Keep original untouched if rename fails.
        }
    }

    static void writeAtomic(File target, byte[] bytes) throws IOException {
        File tmp = new File(target.getParentFile(), "." + target.getName() + "." + UUID.randomUUID() + ".tmp");
        try {
            Files.write(tmp.toPath(), bytes);
            try {
                Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException ignored) {
                Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            Files.deleteIfExists(tmp.toPath());
        }
    }
}

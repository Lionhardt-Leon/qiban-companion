package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

/**
 * Pure-JVM orphan cleanup and corrupt-manifest quarantine helpers for {@link OfficeFileCatalogStore}
 * (zero {@code android.*} imports).
 */
final class OfficeFileCatalogMaintenance {
    private OfficeFileCatalogMaintenance() {}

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

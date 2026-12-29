package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Pure-JVM (zero android.*) staging-root allowlist and temp cleanup for
 * {@code api/assistant-kb/import} {@code filePath} parameters.
 * Rejects symlinks, NUL bytes, and paths resolving outside allowed staging directories.
 */
final class AssistantKbImportGuard {
    static final String STAGING_DIR_NAME = "qiban-kb-import";

    private AssistantKbImportGuard() {}

    static File defaultStagingRoot() {
        return new File(System.getProperty("java.io.tmpdir", "/tmp"), STAGING_DIR_NAME);
    }

    static List<File> normalizeRoots(List<File> roots) {
        List<File> out = new ArrayList<>();
        if (roots != null) {
            for (File root : roots) {
                if (root != null) {
                    out.add(canonicalizeRoot(root));
                }
            }
        }
        if (out.isEmpty()) {
            out.add(canonicalizeRoot(defaultStagingRoot()));
        }
        return List.copyOf(out);
    }

    static File requireAllowedFile(String rawPath, List<File> allowedRoots, long maxBytes)
            throws AssistantKbModels.KbException {
        if (rawPath == null || rawPath.trim().isEmpty() || rawPath.indexOf('\0') >= 0) {
            throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.PATH_TRAVERSAL, "unsafe filePath");
        }
        File raw = new File(rawPath.trim());
        try {
            if (Files.isSymbolicLink(raw.toPath())) {
                throw AssistantKbModels.KbException.blocked(
                        AssistantKbModels.ErrorCode.PATH_TRAVERSAL, "symlink filePath rejected");
            }
            Path canonical = raw.getCanonicalFile().toPath().normalize();
            boolean inside = false;
            for (File root : allowedRoots) {
                Path rootPath = canonicalizeRoot(root).toPath().normalize();
                if (canonical.startsWith(rootPath) && !canonical.equals(rootPath)) {
                    inside = true;
                    break;
                }
            }
            if (!inside) {
                throw AssistantKbModels.KbException.blocked(
                        AssistantKbModels.ErrorCode.PATH_TRAVERSAL, "filePath outside allowed staging directory");
            }
            File resolved = canonical.toFile();
            if (!resolved.isFile()) {
                throw AssistantKbModels.KbException.notFound("source file not found");
            }
            if (resolved.length() > maxBytes) {
                throw AssistantKbModels.KbException.blocked(
                        AssistantKbModels.ErrorCode.ZIP_BOMB, "file exceeds size limit");
            }
            return resolved;
        } catch (AssistantKbModels.KbException e) {
            throw e;
        } catch (IOException e) {
            throw AssistantKbModels.KbException.blocked(
                    AssistantKbModels.ErrorCode.PATH_TRAVERSAL, "invalid filePath");
        }
    }

    static void cleanupIfStaged(File file) {
        if (file == null) {
            return;
        }
        File parent = file.getParentFile();
        if (parent != null && STAGING_DIR_NAME.equals(parent.getName())) {
            file.delete();
        }
    }

    private static File canonicalizeRoot(File root) {
        try {
            return root.getCanonicalFile();
        } catch (IOException ignored) {
            return root.getAbsoluteFile();
        }
    }
}

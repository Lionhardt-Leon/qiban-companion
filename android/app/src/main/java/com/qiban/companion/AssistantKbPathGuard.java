package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Pure-JVM (zero {@code android.*}) symlink-safe path resolver for {@link AssistantKbModels}.
 * Blocks symlinked folder roots, intermediate/leaf symlinks, dangling symlinks, and canonical escapes.
 */
final class AssistantKbPathGuard {
    private AssistantKbPathGuard() {}

    static File resolveInside(File folderRoot, String relativePath)
            throws AssistantKbModels.KbException {
        try {
            if (Files.isSymbolicLink(folderRoot.toPath())) {
                throw AssistantKbModels.KbException.blocked(
                        AssistantKbModels.ErrorCode.SYMLINK_REJECTED,
                        "folder root cannot be symlink"
                );
            }
            Path root = folderRoot.getCanonicalFile().toPath().normalize();
            Path target = root;
            for (String seg : relativePath.split("/")) {
                target = target.resolve(seg);
                if (Files.isSymbolicLink(target)) {
                    throw AssistantKbModels.KbException.blocked(
                            AssistantKbModels.ErrorCode.SYMLINK_REJECTED,
                            "symlink blocked: " + relativePath
                    );
                }
            }
            Path norm = target.normalize();
            if (!norm.startsWith(root) || norm.equals(root)) {
                throw AssistantKbModels.KbException.blocked(
                        AssistantKbModels.ErrorCode.PATH_TRAVERSAL,
                        "escaped folder root: " + relativePath
                );
            }
            Path check = norm.toFile().exists() ? norm : findNearestExistingParent(norm, root);
            if (check != null) {
                Path canonical = check.toFile().getCanonicalFile().toPath().normalize();
                if (!canonical.startsWith(root) || (check.equals(norm) && canonical.equals(root))) {
                    throw AssistantKbModels.KbException.blocked(
                            AssistantKbModels.ErrorCode.SYMLINK_REJECTED,
                            "symlink escaped folder root: " + relativePath
                    );
                }
            }
            return norm.toFile();
        } catch (AssistantKbModels.KbException e) {
            throw e;
        } catch (IOException e) {
            throw new AssistantKbModels.KbException(
                    500, false, AssistantKbModels.ErrorCode.IO_ERROR,
                    "resolve path failed: " + e.getMessage()
            );
        }
    }

    private static Path findNearestExistingParent(Path norm, Path root) {
        Path current = norm.getParent();
        while (current != null && current.startsWith(root)) {
            if (current.toFile().exists()) {
                return current;
            }
            if (current.equals(root)) {
                return null;
            }
            current = current.getParent();
        }
        return null;
    }
}

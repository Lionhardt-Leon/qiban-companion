package com.qiban.companion;

import com.qiban.companion.AssistantTaskModels.TaskRecord;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM atomic file write and corrupt-file quarantine helpers for {@link AssistantTaskStore}
 * (zero {@code android.*} imports).
 */
final class AssistantTaskFileIo {
    private AssistantTaskFileIo() {}

    static void quarantineCorruptFile(File file, long timestampMs) {
        if (file == null || !file.isFile()) {
            return;
        }
        try {
            Path target = file.toPath().resolveSibling(file.getName() + ".corrupt-" + timestampMs);
            Files.move(file.toPath(), target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ignored) {
            // Preserve original file if rename is not permitted.
        }
    }

    static void writeTasksAtomic(File file, List<TaskRecord> tasks, long nowMs) throws IOException {
        if (file == null) {
            return;
        }
        File parent = file.getParentFile();
        if (parent != null && !parent.exists() && !parent.mkdirs()) {
            throw new IOException("failed to create task storage directory");
        }
        Path tmp = null;
        try {
            JSONArray arr = new JSONArray();
            for (TaskRecord item : AssistantTaskModels.sortTasks(tasks)) {
                arr.put(item.toJson(nowMs));
            }
            Path target = file.toPath();
            tmp = target.resolveSibling(file.getName() + ".tmp." + UUID.randomUUID());
            byte[] bytes = new JSONObject()
                    .put("version", 1)
                    .put("tasks", arr)
                    .toString()
                    .getBytes(StandardCharsets.UTF_8);
            Files.write(tmp, bytes);
            try {
                Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException fallback) {
                Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
            }
            tmp = null;
        } catch (JSONException je) {
            throw new IOException("failed to encode tasks json", je);
        } finally {
            if (tmp != null) {
                try {
                    Files.deleteIfExists(tmp);
                } catch (IOException ignored) {
                }
            }
        }
    }
}

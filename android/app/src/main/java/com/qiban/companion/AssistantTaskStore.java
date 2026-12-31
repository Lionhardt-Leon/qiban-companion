package com.qiban.companion;

import com.qiban.companion.AssistantTaskModels.*;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.function.LongSupplier;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM thread-safe atomic JSON store and route handler for {@code POST api/assistant-tasks/*}
 * (zero {@code android.*} imports).
 */
final class AssistantTaskStore {
    static final String ROUTE_PREFIX = "api/assistant-tasks/";
    static final String STORAGE_DIR = "AssistantCore";
    static final String STORAGE_FILE = "tasks.json";

    private final File file;
    private final LongSupplier clockMs;
    private final Object lock = new Object();
    private boolean loaded = false;
    private final List<TaskRecord> cache = new ArrayList<>();

    static File defaultFile(File privateRoot) {
        return new File(new File(privateRoot, STORAGE_DIR), STORAGE_FILE);
    }

    AssistantTaskStore(File file) { this(file, System::currentTimeMillis); }

    AssistantTaskStore(File file, LongSupplier clockMs) {
        this.file = file;
        this.clockMs = clockMs == null ? System::currentTimeMillis : clockMs;
    }

    ListResult list(String statusFilter, String kindFilter, String sessionIdFilter) {
        return list(statusFilter, kindFilter, sessionIdFilter, CompanionReminderSupport.DOMAIN_OFFICE, "");
    }

    ListResult list(String status, String kind, String sessionId, String domain, String characterId) {
        synchronized (lock) {
            loadIfNeededLocked();
            return CompanionReminderSupport.filterAndSort(
                    cache, status, kind, sessionId, domain, characterId, clockMs.getAsLong()
            );
        }
    }

    TaskRecord get(String id) {
        String cleanId = id == null ? "" : id.trim();
        if (cleanId.isEmpty()) return null;
        synchronized (lock) {
            loadIfNeededLocked();
            int idx = findIndexLocked(cleanId);
            return idx >= 0 ? cache.get(idx) : null;
        }
    }

    TaskRecord create(String title, String notes, String kindRaw, Long dueAtMs, String repeatRaw, String sessionId)
            throws IOException {
        return create(title, notes, kindRaw, dueAtMs, repeatRaw, sessionId,
                CompanionReminderSupport.DOMAIN_OFFICE, "", "");
    }

    TaskRecord create(
            String title, String notes, String kindRaw, Long dueAtMs, String repeatRaw, String sessionId,
            String domainRaw, String characterId, String characterName
    ) throws IOException {
        synchronized (lock) {
            loadIfNeededLocked();
            String cleanTitle = AssistantTaskModels.cleanText(title, 200);
            if (cleanTitle.isEmpty()) {
                throw new IllegalArgumentException("任务标题不能为空。");
            }
            Long due = (dueAtMs != null && dueAtMs > 0L) ? dueAtMs : null;
            long now = clockMs.getAsLong();
            String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toLowerCase(Locale.ROOT);
            TaskRecord record = new TaskRecord(
                    "task_" + now + "_" + suffix, cleanTitle, AssistantTaskModels.cleanText(notes, 2000),
                    TaskKind.normalize(kindRaw, due != null), due, RepeatRule.normalize(repeatRaw),
                    TaskStatus.PENDING, CompanionReminderSupport.normalizeDomain(domainRaw),
                    characterId, characterName, AssistantTaskModels.cleanText(sessionId, 160), "", false, now, now);
            cache.add(record);
            persistLocked();
            return record;
        }
    }

    TaskRecord update(String id, JSONObject patch) throws IOException {
        String cleanId = requireId(id);
        synchronized (lock) {
            loadIfNeededLocked();
            int idx = findIndexLocked(cleanId);
            if (idx < 0) return null;
            TaskRecord existing = cache.get(idx);
            String expected = patch != null ? CompanionReminderSupport.normalizeExpectedDomain(patch.optString("domain", "")) : "";
            if (!expected.isEmpty() && !expected.equals(existing.domain)) return null;
            TaskRecord updated = existing.applyPatch(patch, clockMs.getAsLong());
            cache.set(idx, updated);
            persistLocked();
            return updated;
        }
    }

    boolean delete(String id) throws IOException {
        return delete(id, "");
    }

    boolean delete(String id, String expectedDomainRaw) throws IOException {
        String cleanId = requireId(id);
        String expected = CompanionReminderSupport.normalizeExpectedDomain(expectedDomainRaw);
        synchronized (lock) {
            loadIfNeededLocked();
            int idx = findIndexLocked(cleanId);
            if (idx < 0) return false;
            if (!expected.isEmpty() && !expected.equals(cache.get(idx).domain)) return false;
            cache.remove(idx);
            persistLocked();
            return true;
        }
    }

    TaskRecord markCalendarSynced(String id, String osEventId) throws IOException {
        String cleanId = requireId(id);
        synchronized (lock) {
            loadIfNeededLocked();
            int idx = findIndexLocked(cleanId);
            if (idx < 0) return null;
            TaskRecord updated = cache.get(idx).withCalendarSynced(
                    AssistantTaskModels.cleanText(osEventId, 240), clockMs.getAsLong());
            cache.set(idx, updated);
            persistLocked();
            return updated;
        }
    }

    void replaceAll(List<TaskRecord> records) throws IOException {
        synchronized (lock) {
            loaded = true;
            cache.clear();
            for (int i = 0; records != null && i < records.size(); i++) {
                TaskRecord rec = records.get(i);
                if (rec != null) cache.add(rec.withoutDeviceHandles());
            }
            persistLocked();
        }
    }

    ApiResponse handleApi(String rawPath, String rawBody, SchedulerHook scheduler, CalendarSyncHook calendarSync)
            throws JSONException {
        String path = normalizeRoutePath(rawPath);
        if (!path.startsWith(ROUTE_PREFIX)) {
            return errorResponse(404, "unknown assistant task route");
        }
        JSONObject body;
        try {
            body = new JSONObject(rawBody == null || rawBody.trim().isEmpty() ? "{}" : rawBody.trim());
        } catch (Exception e) {
            return errorResponse(400, "invalid json body");
        }
        try {
            return switch (path) {
                case "api/assistant-tasks/list" -> handleListApi(body);
                case "api/assistant-tasks/create" -> handleCreateApi(body, scheduler, calendarSync);
                case "api/assistant-tasks/update" -> handleUpdateApi(body, scheduler, calendarSync);
                case "api/assistant-tasks/delete" -> handleDeleteApi(body, scheduler);
                case "api/assistant-tasks/sync-calendar" -> handleSyncCalendarApi(body, calendarSync);
                default -> errorResponse(404, "unknown assistant task route");
            };
        } catch (IllegalArgumentException bad) {
            return errorResponse(400, bad.getMessage());
        } catch (IOException ioe) {
            return errorResponse(500, ioe.getMessage() == null ? "storage error" : ioe.getMessage());
        }
    }

    private ApiResponse handleListApi(JSONObject body) throws JSONException {
        ListResult res = list(
                body.optString("status", "all"), body.optString("kind", "all"),
                body.optString("sessionId", ""), body.optString("domain", CompanionReminderSupport.DOMAIN_OFFICE),
                body.optString("characterId", ""));
        long now = clockMs.getAsLong();
        JSONArray arr = new JSONArray();
        for (TaskRecord item : res.tasks) {
            arr.put(item.toJson(now));
        }
        return new ApiResponse(200, new JSONObject().put("ok", true).put("tasks", arr).put("overdueCount", res.overdueCount));
    }

    private ApiResponse handleCreateApi(JSONObject body, SchedulerHook sched, CalendarSyncHook calSync)
            throws JSONException, IOException {
        TaskRecord task = create(
                body.optString("title", ""), body.optString("notes", ""), body.optString("kind", ""),
                AssistantTaskModels.extractPositiveLong(body, "dueAtMs"),
                body.optString("repeatRule", "none"), body.optString("sessionId", ""),
                body.optString("domain", CompanionReminderSupport.DOMAIN_OFFICE),
                body.optString("characterId", ""), body.optString("characterName", ""));
        ScheduleOutcome out = (sched != null && task.dueAtMs != null) ? sched.schedule(task) : ScheduleOutcome.none();
        return finishWrite(task, out, body.optBoolean("syncToCalendar", false), calSync);
    }

    private ApiResponse handleUpdateApi(JSONObject body, SchedulerHook sched, CalendarSyncHook calSync)
            throws JSONException, IOException {
        TaskRecord task = update(requireId(body.optString("id", "")), body);
        if (task == null) {
            return errorResponse(404, "task not found");
        }
        ScheduleOutcome out = ScheduleOutcome.none();
        if (sched != null) {
            if (task.status == TaskStatus.DONE || task.dueAtMs == null) {
                sched.cancel(task.id);
            } else {
                out = sched.schedule(task);
            }
        }
        return finishWrite(task, out, body.optBoolean("syncToCalendar", false), calSync);
    }

    private ApiResponse finishWrite(TaskRecord task, ScheduleOutcome sched, boolean syncToCal, CalendarSyncHook calSync)
            throws JSONException, IOException {
        List<String> notes = new ArrayList<>();
        if (!sched.permissionNote.isEmpty()) {
            notes.add(sched.permissionNote);
        }
        boolean synced = task.calendarSynced;
        if (syncToCal && calSync != null) {
            CalendarSyncOutcome cal = calSync.sync(task, task.kind == TaskKind.PLAN ? "event" : "reminder", true);
            synced = cal.synced || synced;
            if (cal.synced) {
                TaskRecord marked = markCalendarSynced(task.id, cal.osEventId);
                task = marked != null ? marked : task;
            } else if (!cal.reason.isEmpty()) {
                notes.add(cal.reason);
            }
        }
        JSONObject res = new JSONObject().put("ok", true).put("task", task.toJson(clockMs.getAsLong()))
                .put("notificationScheduled", sched.scheduled).put("calendarSynced", synced);
        if (!notes.isEmpty()) {
            res.put("permissionNote", String.join(" ", notes));
        }
        return new ApiResponse(200, res);
    }

    private ApiResponse handleDeleteApi(JSONObject body, SchedulerHook sched) throws JSONException, IOException {
        String id = requireId(body.optString("id", ""));
        boolean deleted = delete(id, body.optString("domain", ""));
        if (deleted && sched != null) {
            sched.cancel(id);
        }
        return new ApiResponse(200, new JSONObject().put("ok", true).put("deleted", deleted).put("id", id));
    }

    private ApiResponse handleSyncCalendarApi(JSONObject body, CalendarSyncHook calSync)
            throws JSONException, IOException {
        TaskRecord task = get(requireId(body.optString("id", "")));
        if (task == null) {
            return errorResponse(404, "task not found");
        }
        String fallback = task.kind == TaskKind.PLAN ? "event" : "reminder";
        String target = body.optString("target", fallback).trim();
        CalendarSyncOutcome cal = calSync != null
                ? calSync.sync(task, target.isEmpty() ? fallback : target, true)
                : new CalendarSyncOutcome(false, "", "系统日历同步能力不可用。");
        if (cal.synced) {
            TaskRecord marked = markCalendarSynced(task.id, cal.osEventId);
            task = marked != null ? marked : task;
        }
        JSONObject out = new JSONObject().put("ok", true).put("synced", cal.synced)
                .put("osEventId", cal.osEventId).put("task", task.toJson(clockMs.getAsLong()));
        if (!cal.reason.isEmpty()) {
            out.put("reason", cal.reason);
        }
        return new ApiResponse(200, out);
    }

    private void loadIfNeededLocked() {
        if (loaded) return;
        loaded = true;
        cache.clear();
        if (file == null || !file.isFile()) return;
        try {
            String raw = new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8).trim();
            JSONArray arr = raw.isEmpty() ? null
                    : (raw.startsWith("[") ? new JSONArray(raw) : new JSONObject(raw).optJSONArray("tasks"));
            long now = clockMs.getAsLong();
            for (int i = 0; arr != null && i < arr.length(); i++) {
                TaskRecord rec = TaskRecord.fromJson(arr.optJSONObject(i), now);
                if (rec != null) cache.add(rec);
            }
        } catch (Exception ignored) {
            cache.clear();
        }
    }

    private void persistLocked() throws IOException {
        if (file == null) return;
        File parent = file.getParentFile();
        if (parent != null && !parent.exists() && !parent.mkdirs()) {
            throw new IOException("failed to create task storage directory");
        }
        try {
            JSONArray arr = new JSONArray();
            long now = clockMs.getAsLong();
            for (TaskRecord item : AssistantTaskModels.sortTasks(cache)) {
                arr.put(item.toJson(now));
            }
            Path target = file.toPath();
            Path tmp = target.resolveSibling(file.getName() + ".tmp." + UUID.randomUUID());
            byte[] bytes = new JSONObject().put("version", 1).put("tasks", arr).toString().getBytes(StandardCharsets.UTF_8);
            Files.write(tmp, bytes);
            try {
                Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException fallback) {
                Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (JSONException je) {
            throw new IOException("failed to encode tasks json", je);
        }
    }

    private int findIndexLocked(String id) {
        for (int i = 0; i < cache.size(); i++) {
            if (cache.get(i).id.equals(id)) return i;
        }
        return -1;
    }

    private static String requireId(String id) {
        String clean = id == null ? "" : id.trim();
        if (clean.isEmpty()) throw new IllegalArgumentException("缺少任务 ID。");
        return clean;
    }

    static String normalizeRoutePath(String rawPath) {
        return CompanionReminderSupport.normalizeRoutePath(rawPath, ROUTE_PREFIX);
    }

    static ApiResponse errorResponse(int status, String message) throws JSONException {
        String msg = (message == null || message.isEmpty()) ? "assistant task error" : message;
        return new ApiResponse(status, new JSONObject().put("ok", false).put("error", msg));
    }
}

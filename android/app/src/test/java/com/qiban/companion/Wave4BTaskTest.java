package com.qiban.companion;

import static org.junit.Assert.*;

import com.qiban.companion.AssistantTaskModels.ApiResponse;
import com.qiban.companion.AssistantTaskModels.CalendarSyncHook;
import com.qiban.companion.AssistantTaskModels.CalendarSyncOutcome;
import com.qiban.companion.AssistantTaskModels.ListResult;
import com.qiban.companion.AssistantTaskModels.RepeatRule;
import com.qiban.companion.AssistantTaskModels.ScheduleOutcome;
import com.qiban.companion.AssistantTaskModels.SchedulerHook;
import com.qiban.companion.AssistantTaskModels.TaskRecord;
import java.io.File;
import java.nio.file.Files;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public final class Wave4BTaskTest {
    private static final class RecordingScheduler implements SchedulerHook {
        final List<String> scheduledIds = new ArrayList<>();
        final List<String> cancelledIds = new ArrayList<>();
        boolean allow = true;
        String permissionNote = "";

        @Override
        public ScheduleOutcome schedule(TaskRecord task) {
            scheduledIds.add(task.id);
            if (allow && task.dueAtMs != null) {
                return new ScheduleOutcome(true, permissionNote);
            }
            return new ScheduleOutcome(false, permissionNote);
        }

        @Override
        public void cancel(String taskId) {
            cancelledIds.add(taskId);
        }
    }

    private static final class RecordingCalendarSync implements CalendarSyncHook {
        final List<String> syncedTargets = new ArrayList<>();
        boolean allow = false;
        String osEventId = "";
        String reason = "permission denied";

        @Override
        public CalendarSyncOutcome sync(TaskRecord task, String target, boolean allowPrompt) {
            syncedTargets.add(task.id + ":" + target + ":" + allowPrompt);
            return allow
                    ? new CalendarSyncOutcome(true, osEventId, "")
                    : new CalendarSyncOutcome(false, "", reason);
        }
    }

    @Test
    public void persistenceRoundTripFilteringOverdueAndSorting() throws Exception {
        File dir = Files.createTempDirectory("qiban-w4b-tasks-jvm").toFile();
        File file = AssistantTaskStore.defaultFile(dir);
        long baseNow = 1_767_000_000_000L;
        AtomicLong clock = new AtomicLong(baseNow);
        AssistantTaskStore store = new AssistantTaskStore(file, clock::get);

        TaskRecord overdue = store.create("提交报销", "附发票", "reminder", baseNow - 90_000L, "none", "private:assist_1");
        clock.addAndGet(1_000L);
        TaskRecord futurePlan = store.create("周五复盘", "", "plan", baseNow + 3_600_000L, "weekly", "private:assist_1");
        clock.addAndGet(1_000L);
        TaskRecord memo = store.create("记录灵感", "无截止时间", "memo", null, "none", "private:assist_2");
        clock.addAndGet(1_000L);
        TaskRecord doneTask = store.create("已完成的旧任务", "", "reminder", baseNow - 200_000L, "none", "private:assist_1");
        clock.addAndGet(1_000L);
        store.update(doneTask.id, new JSONObject().put("status", "done"));

        assertTrue(file.isFile());

        AssistantTaskStore reloaded = new AssistantTaskStore(file, clock::get);
        ListResult all = reloaded.list("all", "all", "");
        assertEquals(4, all.tasks.size());
        assertEquals(1, all.overdueCount);
        assertEquals(overdue.id, all.tasks.get(0).id);
        assertEquals(futurePlan.id, all.tasks.get(1).id);
        assertEquals(memo.id, all.tasks.get(2).id);
        assertEquals(doneTask.id, all.tasks.get(3).id);

        ListResult s1 = reloaded.list("all", "all", "private:assist_1");
        assertEquals(3, s1.tasks.size());
        assertEquals(1, s1.overdueCount);

        ListResult memos = reloaded.list("all", "memo", "");
        assertEquals(1, memos.tasks.size());
        assertEquals(memo.id, memos.tasks.get(0).id);
        assertEquals(0, memos.overdueCount);

        ListResult doneOnly = reloaded.list("done", "all", "");
        assertEquals(1, doneOnly.tasks.size());
        assertEquals(doneTask.id, doneOnly.tasks.get(0).id);
        assertEquals(1, doneOnly.overdueCount);
    }

    @Test
    public void repeatRuleNextFireCalculationAcrossDailyWeeklyMonthly() {
        ZoneId utc = ZoneId.of("UTC");
        ZonedDateTime jan31 = ZonedDateTime.of(2026, 1, 31, 17, 15, 0, 0, utc);
        long dueMs = jan31.toInstant().toEpochMilli();
        long nowMs = jan31.plusDays(3).plusMinutes(5).toInstant().toEpochMilli();

        assertNull(AssistantTaskModels.nextFireAtMs(dueMs, RepeatRule.NONE, nowMs, utc));

        Long daily = AssistantTaskModels.nextFireAtMs(dueMs, RepeatRule.DAILY, nowMs, utc);
        assertNotNull(daily);
        assertEquals(jan31.plusDays(4).toInstant().toEpochMilli(), daily.longValue());

        Long weekly = AssistantTaskModels.nextFireAtMs(dueMs, RepeatRule.WEEKLY, nowMs, utc);
        assertNotNull(weekly);
        assertEquals(jan31.plusWeeks(1).toInstant().toEpochMilli(), weekly.longValue());

        Long monthly = AssistantTaskModels.nextFireAtMs(dueMs, RepeatRule.MONTHLY, nowMs, utc);
        assertNotNull(monthly);
        ZonedDateTime febZdt = Instant.ofEpochMilli(monthly).atZone(utc);
        assertEquals(2026, febZdt.getYear());
        assertEquals(2, febZdt.getMonthValue());
        assertEquals(28, febZdt.getDayOfMonth());
        assertEquals(17, febZdt.getHour());
        assertEquals(15, febZdt.getMinute());

        // Future one-shot due time stays unchanged.
        long beforeDue = dueMs - 60_000L;
        assertEquals(Long.valueOf(dueMs), AssistantTaskModels.nextFireAtMs(dueMs, RepeatRule.NONE, beforeDue, utc));
    }

    @Test
    public void apiRouterCrudSchedulerHooksAndGracefulPermissionFallback() throws Exception {
        File dir = Files.createTempDirectory("qiban-w4b-router-jvm").toFile();
        long baseNow = 1_767_000_000_000L;
        AtomicLong clock = new AtomicLong(baseNow);
        AssistantTaskStore store = new AssistantTaskStore(AssistantTaskStore.defaultFile(dir), clock::get);
        RecordingScheduler scheduler = new RecordingScheduler();
        RecordingCalendarSync calSync = new RecordingCalendarSync();

        // Create with due time (syncToCalendar omitted -> no unsolicited calendar call).
        String createReq = new JSONObject()
                .put("title", "每周五下午5点清点账目")
                .put("kind", "reminder")
                .put("dueAtMs", baseNow + 3_600_000L)
                .put("repeatRule", "weekly")
                .put("sessionId", "private:assist_1")
                .toString();
        ApiResponse created = store.handleApi("api/assistant-tasks/create", createReq, scheduler, calSync);
        assertEquals(200, created.status);
        assertTrue(created.body.getBoolean("ok"));
        assertTrue(created.body.getBoolean("notificationScheduled"));
        assertFalse(created.body.getBoolean("calendarSynced"));
        assertEquals(0, calSync.syncedTargets.size());

        String taskId = created.body.getJSONObject("task").getString("id");
        assertEquals(List.of(taskId), scheduler.scheduledIds);

        // Explicit sync-calendar while denied returns ok=true, synced=false with graceful reason.
        calSync.allow = false;
        calSync.reason = "未安装系统日历或权限被拒";
        ApiResponse deniedSync = store.handleApi(
                "api/assistant-tasks/sync-calendar",
                new JSONObject().put("id", taskId).put("target", "reminder").toString(),
                scheduler,
                calSync
        );
        assertEquals(200, deniedSync.status);
        assertTrue(deniedSync.body.getBoolean("ok"));
        assertFalse(deniedSync.body.getBoolean("synced"));
        assertEquals("未安装系统日历或权限被拒", deniedSync.body.getString("reason"));

        // Explicit sync-calendar when granted persists osEventId & calendarSynced.
        calSync.allow = true;
        calSync.osEventId = "cal-ev-88";
        ApiResponse grantedSync = store.handleApi(
                "api/assistant-tasks/sync-calendar",
                new JSONObject().put("id", taskId).put("target", "event").toString(),
                scheduler,
                calSync
        );
        assertEquals(200, grantedSync.status);
        assertTrue(grantedSync.body.getBoolean("synced"));
        assertEquals("cal-ev-88", grantedSync.body.getString("osEventId"));
        assertTrue(store.get(taskId).calendarSynced);

        // Mark done -> cancels scheduled alarm.
        ApiResponse doneResp = store.handleApi(
                "api/assistant-tasks/update",
                new JSONObject().put("id", taskId).put("status", "done").toString(),
                scheduler,
                calSync
        );
        assertEquals(200, doneResp.status);
        assertFalse(doneResp.body.getBoolean("notificationScheduled"));
        assertEquals(List.of(taskId), scheduler.cancelledIds);

        // List returns done item.
        ApiResponse listResp = store.handleApi(
                "api/assistant-tasks/list",
                new JSONObject().put("status", "done").toString(),
                scheduler,
                calSync
        );
        assertEquals(200, listResp.status);
        JSONArray tasks = listResp.body.getJSONArray("tasks");
        assertEquals(1, tasks.length());
        assertEquals(taskId, tasks.getJSONObject(0).getString("id"));

        // Delete removes item and cancels alarm again.
        ApiResponse delResp = store.handleApi(
                "api/assistant-tasks/delete",
                new JSONObject().put("id", taskId).toString(),
                scheduler,
                calSync
        );
        assertEquals(200, delResp.status);
        assertTrue(delResp.body.getBoolean("deleted"));
        assertNull(store.get(taskId));
        assertEquals(2, scheduler.cancelledIds.size());
    }

    @Test
    public void apiRouterErrorHandlingAndNotificationDeniedFallback() throws Exception {
        File dir = Files.createTempDirectory("qiban-w4b-err-jvm").toFile();
        long baseNow = 1_767_000_000_000L;
        AssistantTaskStore store = new AssistantTaskStore(AssistantTaskStore.defaultFile(dir), () -> baseNow);
        RecordingScheduler deniedSched = new RecordingScheduler();
        deniedSched.allow = false;
        deniedSched.permissionNote = "未授予系统通知权限";

        assertEquals(400, store.handleApi("api/assistant-tasks/create", "{bad json", deniedSched, null).status);
        assertEquals(400, store.handleApi("api/assistant-tasks/create", "{\"title\":\"   \"}", deniedSched, null).status);
        assertEquals(404, store.handleApi("api/assistant-tasks/update", "{\"id\":\"missing\"}", deniedSched, null).status);
        assertEquals(404, store.handleApi("api/assistant-tasks/sync-calendar", "{\"id\":\"missing\"}", deniedSched, null).status);
        assertEquals(404, store.handleApi("api/assistant-tasks/unknown", "{}", deniedSched, null).status);

        ApiResponse created = store.handleApi(
                "api/assistant-tasks/create",
                new JSONObject().put("title", "喝水提醒").put("dueAtMs", baseNow + 60_000L).toString(),
                deniedSched,
                null
        );
        assertEquals(200, created.status);
        assertTrue(created.body.getBoolean("ok"));
        assertFalse(created.body.getBoolean("notificationScheduled"));
        assertEquals("未授予系统通知权限", created.body.getString("permissionNote"));
    }
}

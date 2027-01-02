package com.qiban.companion;

import static org.junit.Assert.*;

import com.qiban.companion.AssistantTaskModels.ApiResponse;
import com.qiban.companion.AssistantTaskModels.ListResult;
import com.qiban.companion.AssistantTaskModels.ScheduleOutcome;
import com.qiban.companion.AssistantTaskModels.SchedulerHook;
import com.qiban.companion.AssistantTaskModels.TaskRecord;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM JUnit tests for Wave 5D-3 companion reminder domain isolation,
 * companion-tone notification copy, deep-link script routing, and .qbackup v2 compat.
 */
public final class Wave5DCompanionTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    private static final class RecordingScheduler implements SchedulerHook {
        final List<TaskRecord> scheduled = new ArrayList<>();
        final List<String> cancelled = new ArrayList<>();

        @Override
        public ScheduleOutcome schedule(TaskRecord task) {
            scheduled.add(task);
            return new ScheduleOutcome(task.dueAtMs != null, "");
        }

        @Override
        public void cancel(String taskId) {
            cancelled.add(taskId);
        }
    }

    @Test
    public void domainIsolationAcrossStoreAndApiRouter() throws Exception {
        File dir = folder.newFolder("w5d3-domain");
        long baseNow = 1_767_200_000_000L;
        AssistantTaskStore store = new AssistantTaskStore(AssistantTaskStore.defaultFile(dir), () -> baseNow);
        RecordingScheduler scheduler = new RecordingScheduler();

        TaskRecord office = store.create(
                "季度财务汇总", "准备表格", "plan", baseNow - 60_000L, "none",
                "private:qiban_builtin_office_assistant"
        );
        TaskRecord enya = store.create(
                "睡前喝杯温水", "恩雅来轻轻提醒你，别忘了「睡前喝杯温水」呀。", "reminder",
                baseNow - 20_000L, "none", "private:char_enya",
                CompanionReminderSupport.DOMAIN_COMPANION, "char_enya", "恩雅"
        );
        TaskRecord fenny = store.create(
                "早点休息", "", "reminder", baseNow + 1_800_000L, "none", "private:char_fenny",
                CompanionReminderSupport.DOMAIN_COMPANION, "char_fenny", "芬妮"
        );

        // Default office query returns ONLY office domain & office overdueCount
        ListResult officeList = store.list("all", "all", "");
        assertEquals(1, officeList.tasks.size());
        assertEquals(office.id, officeList.tasks.get(0).id);
        assertEquals(1, officeList.overdueCount);

        // Companion query returns ONLY companion domain and supports characterId filtering
        ListResult compAll = store.list("all", "all", "", CompanionReminderSupport.DOMAIN_COMPANION, "");
        assertEquals(2, compAll.tasks.size());
        assertEquals(1, compAll.overdueCount);

        ListResult enyaOnly = store.list("all", "all", "", CompanionReminderSupport.DOMAIN_COMPANION, "char_enya");
        assertEquals(1, enyaOnly.tasks.size());
        assertEquals(enya.id, enyaOnly.tasks.get(0).id);
        assertEquals("恩雅", enyaOnly.tasks.get(0).characterName);

        // Cross-domain update & delete MUST be refused
        ApiResponse blockedUpd = store.handleApi(
                "api/assistant-tasks/update",
                new JSONObject().put("id", enya.id).put("status", "done").put("domain", "office").toString(),
                scheduler, null
        );
        assertEquals(404, blockedUpd.status);

        ApiResponse blockedDel = store.handleApi(
                "api/assistant-tasks/delete",
                new JSONObject().put("id", enya.id).put("domain", "office").toString(),
                scheduler, null
        );
        assertEquals(200, blockedDel.status);
        assertFalse(blockedDel.body.getBoolean("deleted"));
        assertNotNull(store.get(enya.id));

        // API list with domain=companion strictly returns companion entries
        ApiResponse apiComp = store.handleApi(
                "api/assistant-tasks/list",
                new JSONObject().put("domain", "companion").put("characterId", "char_fenny").toString(),
                scheduler, null
        );
        assertEquals(200, apiComp.status);
        JSONArray arr = apiComp.body.getJSONArray("tasks");
        assertEquals(1, arr.length());
        assertEquals(fenny.id, arr.getJSONObject(0).getString("id"));
        assertEquals("companion", arr.getJSONObject(0).getString("domain"));

        // Same-domain delete succeeds & cancels alarm
        ApiResponse okDel = store.handleApi(
                "api/assistant-tasks/delete",
                new JSONObject().put("id", fenny.id).put("domain", "companion").toString(),
                scheduler, null
        );
        assertTrue(okDel.body.getBoolean("deleted"));
        assertEquals(List.of(fenny.id), scheduler.cancelled);

        // Missing/empty domain defaults to "office" and MUST NOT mutate/delete/sync companion task
        ApiResponse emptyUpd = store.handleApi(
                "api/assistant-tasks/update",
                new JSONObject().put("id", enya.id).put("status", "done").toString(),
                scheduler, null
        );
        assertEquals(404, emptyUpd.status);
        ApiResponse emptyDel = store.handleApi(
                "api/assistant-tasks/delete",
                new JSONObject().put("id", enya.id).put("domain", "").toString(),
                scheduler, null
        );
        assertFalse(emptyDel.body.getBoolean("deleted"));
        assertNotNull(store.get(enya.id));

        // Invalid non-empty domain returns HTTP 400
        assertEquals(400, store.handleApi(
                "api/assistant-tasks/create",
                new JSONObject().put("title", "bad").put("domain", "invalid").toString(),
                scheduler, null
        ).status);
        assertEquals(400, store.handleApi(
                "api/assistant-tasks/update",
                new JSONObject().put("id", enya.id).put("domain", "invalid").toString(),
                scheduler, null
        ).status);

        // Companion reminder cannot sync to office system calendar (neither direct nor via finishWrite)
        int[] calCalls = {0};
        AssistantTaskModels.CalendarSyncHook countingCal = (task, target, allowPrompt) -> {
            calCalls[0]++;
            return new AssistantTaskModels.CalendarSyncOutcome(true, "ev_should_not_exist", "");
        };
        assertEquals(403, store.handleApi(
                "api/assistant-tasks/sync-calendar",
                new JSONObject().put("id", enya.id).put("domain", "companion").toString(),
                scheduler, countingCal
        ).status);
        ApiResponse compCreateCal = store.handleApi(
                "api/assistant-tasks/create",
                new JSONObject().put("title", "喝茶").put("domain", "companion").put("syncToCalendar", true).toString(),
                scheduler, countingCal
        );
        assertEquals(200, compCreateCal.status);
        String createdCompId = compCreateCal.body.getJSONObject("task").getString("id");
        assertEquals(200, store.handleApi(
                "api/assistant-tasks/update",
                new JSONObject().put("id", createdCompId).put("domain", "companion").put("syncToCalendar", true).toString(),
                scheduler, countingCal
        ).status);
        assertEquals(0, calCalls[0]);
        assertEquals(400, store.handleApi(
                "api/assistant-tasks/sync-calendar",
                new JSONObject().put("id", "nonexistent").put("domain", "invalid").toString(),
                scheduler, countingCal
        ).status);
        assertEquals(400, store.handleApi(
                "api/assistant-tasks/update",
                new JSONObject().put("id", "nonexistent").put("domain", "invalid").toString(),
                scheduler, countingCal
        ).status);

        // ArchiveStore.sync rejects built-in office assistant and assistant mode
        ArchiveStore archive = new ArchiveStore(folder.newFolder("w5d3-archive-guard"));
        JSONObject blockedBuiltin = archive.sync(
                new JSONObject().put("id", "qiban_builtin_office_assistant").put("name", "办公助手").put("messages", new JSONArray()),
                false
        );
        assertFalse(blockedBuiltin.getBoolean("linked"));
        JSONObject blockedMode = archive.sync(
                new JSONObject().put("id", "custom_office").put("mode", "assistant").put("name", "财务助理").put("messages", new JSONArray()),
                false
        );
        assertFalse(blockedMode.getBoolean("linked"));
    }

    @Test
    public void companionNotificationCopyAndDeepLinkScriptIsolation() throws Exception {
        CompanionReminderSupport.NotificationCopy compCopy = CompanionReminderSupport.buildNotificationCopy(
                "companion", "reminder", "出门记得带伞", "", "恩雅"
        );
        assertEquals("恩雅", compCopy.title());
        assertTrue(compCopy.body().contains("恩雅"));
        assertTrue(compCopy.body().contains("出门记得带伞"));
        assertEquals(CompanionReminderSupport.CHANNEL_COMPANION_ID, compCopy.channelId());

        CompanionReminderSupport.DeepLinkTarget compTarget = CompanionReminderSupport.resolveDeepLink(
                "companion", "private:char_enya", "char_enya", "task_c1"
        );
        assertNotNull(compTarget);
        assertTrue(compTarget.isCompanion());
        String compJs = CompanionReminderSupport.buildJsNavigationScript(compTarget);
        assertTrue(compJs.contains("openCompanionChat"));
        assertTrue(compJs.contains("char_enya"));
        assertFalse(compJs.contains("openAssistantSession"));
        assertFalse(compJs.contains("openAssistantHome"));

        CompanionReminderSupport.NotificationCopy offCopy = CompanionReminderSupport.buildNotificationCopy(
                "office", "plan", "提交月报", "含附件", ""
        );
        assertEquals("栖伴计划", offCopy.title());
        assertEquals("提交月报", offCopy.body());
        assertEquals(CompanionReminderSupport.CHANNEL_OFFICE_ID, offCopy.channelId());

        CompanionReminderSupport.DeepLinkTarget offTarget = CompanionReminderSupport.resolveDeepLink(
                "office", "private:qiban_builtin_office_assistant", "", "task_o1"
        );
        assertNotNull(offTarget);
        assertFalse(offTarget.isCompanion());
        String offJs = CompanionReminderSupport.buildJsNavigationScript(offTarget);
        assertTrue(offJs.contains("openAssistantSession"));
        assertFalse(offJs.contains("openCompanionChat"));
    }

    @Test
    public void backupV2RoundTripAndLegacyTasksWithoutDomainCompat() throws Exception {
        File srcRoot = folder.newFolder("w5d3-bkp-src");
        ArchiveStore srcArchive = new ArchiveStore(srcRoot);
        File srcStateDir = new File(srcRoot, "chat-state");
        assertTrue(srcStateDir.mkdirs());

        // Legacy tasks.json without domain field defaults to "office"
        File taskFile = AssistantTaskStore.defaultFile(srcRoot);
        assertTrue(taskFile.getParentFile().mkdirs());
        String legacyJson = "{\"version\":1,\"tasks\":[{\"id\":\"legacy_off_1\",\"title\":\"旧版办公待办\","
                + "\"notes\":\"\",\"kind\":\"reminder\",\"dueAtMs\":1767300000000,\"repeatRule\":\"none\","
                + "\"status\":\"pending\",\"sessionId\":\"private:assist_1\",\"osEventId\":\"\","
                + "\"calendarSynced\":false,\"createdAtMs\":1767200000000,\"updatedAtMs\":1767200000000}]}";
        Files.write(taskFile.toPath(), legacyJson.getBytes(StandardCharsets.UTF_8));

        AssistantTaskStore taskStore = new AssistantTaskStore(taskFile, () -> 1_767_200_000_000L);
        assertEquals(1, taskStore.list("all", "all", "").tasks.size());
        assertEquals("office", taskStore.list("all", "all", "").tasks.get(0).domain);

        taskStore.create(
                "晚安打卡", "芬妮来轻轻提醒你，别忘了「晚安打卡」呀。", "reminder",
                1_767_350_000_000L, "none", "private:char_fenny",
                "companion", "char_fenny", "芬妮"
        );

        File backupFile = new File(folder.getRoot(), "w5d3-domains.qbackup");
        QibanBackupV2Exporter.exportTo(
                backupFile,
                new QibanBackupV2Exporter.ExportSources(
                        srcArchive, new Object(), null, srcStateDir, null, null, "0.49.0",
                        new AssistantBackupCodec.ExportSource(null, taskStore, null)
                )
        );

        try (StreamingZipReader reader = new StreamingZipReader(backupFile)) {
            byte[] bundleBytes = reader.readEntryBytes(
                    AssistantBackupCodec.ENTRY_NAME, AssistantBackupCodec.MAX_BUNDLE_BYTES
            ).bytes();
            AssistantBackupCodec.Bundle decoded = AssistantBackupCodec.decodeAndValidate(bundleBytes);
            assertEquals(2, decoded.tasks().size());
            TaskRecord offRec = decoded.tasks().stream().filter(t -> "legacy_off_1".equals(t.id)).findFirst().orElse(null);
            TaskRecord compRec = decoded.tasks().stream().filter(t -> "companion".equals(t.domain)).findFirst().orElse(null);
            assertNotNull(offRec);
            assertNotNull(compRec);
            assertEquals("office", offRec.domain);
            assertEquals("char_fenny", compRec.characterId);
            assertEquals("芬妮", compRec.characterName);
        }
    }
}

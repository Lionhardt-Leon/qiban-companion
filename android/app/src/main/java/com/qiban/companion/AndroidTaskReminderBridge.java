package com.qiban.companion;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.CalendarContract;
import com.qiban.companion.AssistantTaskModels.ApiResponse;
import com.qiban.companion.AssistantTaskModels.CalendarSyncOutcome;
import com.qiban.companion.AssistantTaskModels.RepeatRule;
import com.qiban.companion.AssistantTaskModels.ScheduleOutcome;
import com.qiban.companion.AssistantTaskModels.TaskRecord;
import com.qiban.companion.AssistantTaskModels.TaskStatus;
import java.io.File;
import java.util.Map;
import java.util.WeakHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;

/**
 * Android host bridge connecting {@link MainActivity} to {@link AssistantTaskStore},
 * Doze-safe {@link AlarmManager#setAndAllowWhileIdle} notifications, and explicit
 * system Calendar insert intents.
 */
final class AndroidTaskReminderBridge {
    static final String ACTION_TASK_ALARM = "com.qiban.companion.ACTION_ASSISTANT_TASK_ALARM";
    static final String EXTRA_OPEN_SESSION_ID = "qiban_open_session_id";
    static final String EXTRA_TASK_ID = "qiban_task_id";
    static final String EXTRA_TASK_TITLE = "qiban_task_title";
    static final String EXTRA_TASK_NOTES = "qiban_task_notes";
    static final String EXTRA_TASK_KIND = "qiban_task_kind";
    static final String EXTRA_TASK_REPEAT = "qiban_task_repeat";
    static final String EXTRA_TASK_DUE_MS = "qiban_task_due_ms";
    static final String EXTRA_TASK_DOMAIN = "qiban_task_domain";
    static final String EXTRA_CHARACTER_ID = "qiban_character_id";
    static final String EXTRA_CHARACTER_NAME = "qiban_character_name";

    private static final Map<MainActivity, AndroidTaskReminderBridge> INSTANCES = new WeakHashMap<>();

    private final MainActivity app;
    private final AssistantTaskStore store;

    private AndroidTaskReminderBridge(MainActivity app, File privateRoot) {
        this.app = app;
        this.store = new AssistantTaskStore(AssistantTaskStore.defaultFile(privateRoot));
    }

    static AndroidTaskReminderBridge attach(MainActivity app, File privateRoot) {
        if (app == null || app.isDestroyedState()) {
            return null;
        }
        File root = privateRoot != null ? privateRoot : new File(app.getFilesDir(), "QibanCompanion");
        synchronized (INSTANCES) {
            AndroidTaskReminderBridge existing = INSTANCES.get(app);
            if (existing != null) {
                return existing;
            }
            AndroidTaskReminderBridge created = new AndroidTaskReminderBridge(app, root);
            INSTANCES.put(app, created);
            return created;
        }
    }

    static JSONObject handleCommand(MainActivity app, JSONObject body) throws Exception {
        if (app == null || app.isDestroyedState()) {
            return AssistantTaskStore.errorResponse(503, "assistant task bridge unavailable").toBridgeJson();
        }
        AndroidTaskReminderBridge bridge;
        synchronized (INSTANCES) {
            bridge = INSTANCES.get(app);
        }
        if (bridge == null) {
            bridge = attach(app, new File(app.getFilesDir(), "QibanCompanion"));
        }
        if (bridge == null) {
            return AssistantTaskStore.errorResponse(503, "assistant task bridge unavailable").toBridgeJson();
        }
        return bridge.handleLocalApi(body);
    }

    static AssistantTaskStore attachedStore(MainActivity app) {
        if (app == null || app.isDestroyedState()) {
            return null;
        }
        synchronized (INSTANCES) {
            AndroidTaskReminderBridge bridge = INSTANCES.get(app);
            return bridge != null ? bridge.store : null;
        }
    }

    static String extractSessionIdFromIntent(Intent intent) {
        CompanionReminderSupport.DeepLinkTarget target = extractDeepLinkFromIntent(intent);
        return (target != null && !target.isCompanion()) ? target.sessionId() : "";
    }

    static CompanionReminderSupport.DeepLinkTarget extractDeepLinkFromIntent(Intent intent) {
        if (intent == null) {
            return null;
        }
        return CompanionReminderSupport.resolveDeepLink(
                intent.getStringExtra(EXTRA_TASK_DOMAIN),
                intent.getStringExtra(EXTRA_OPEN_SESSION_ID),
                intent.getStringExtra(EXTRA_CHARACTER_ID),
                intent.getStringExtra(EXTRA_TASK_ID)
        );
    }

    static boolean handleNotificationIntent(MainActivity app, Intent intent) {
        if (app == null || app.isDestroyedState()) {
            return false;
        }
        CompanionReminderSupport.DeepLinkTarget target = extractDeepLinkFromIntent(intent);
        String js = CompanionReminderSupport.buildJsNavigationScript(target);
        if (js.isEmpty()) {
            return false;
        }
        app.dispatchNotificationRoute(js);
        return true;
    }

    JSONObject handleLocalApi(JSONObject body) throws Exception {
        if (app == null || app.isDestroyedState()) {
            return AssistantTaskStore.errorResponse(503, "assistant task bridge unavailable").toBridgeJson();
        }
        String path = body != null ? body.optString("path", "") : "";
        String rawBody = body != null ? body.optString("body", "{}") : "{}";
        ApiResponse resp = store.handleApi(
                path,
                rawBody,
                new AssistantTaskModels.SchedulerHook() {
                    @Override
                    public ScheduleOutcome schedule(TaskRecord task) {
                        return scheduleAlarm(app.getApplicationContext(), task);
                    }

                    @Override
                    public void cancel(String taskId) {
                        cancelAlarm(app.getApplicationContext(), taskId);
                    }
                },
                (task, target, allowPrompt) -> launchCalendarInsert(task)
        );
        return resp.toBridgeJson();
    }

    static ScheduleOutcome scheduleAlarm(Context context, TaskRecord task) {
        if (context == null || task == null) {
            return ScheduleOutcome.none();
        }
        cancelAlarm(context, task.id);
        if (task.status == TaskStatus.DONE || task.dueAtMs == null) {
            return ScheduleOutcome.none();
        }
        Long fireAtMs = AssistantTaskModels.nextFireAtMs(
                task.dueAtMs,
                task.repeatRule,
                System.currentTimeMillis()
        );
        if (fireAtMs == null) {
            return new ScheduleOutcome(false, "提醒时间已过，任务已保存在待办清单。");
        }
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return new ScheduleOutcome(false, "系统闹钟服务不可用，任务已保存至应用内清单。");
        }
        PendingIntent pi = buildAlarmPendingIntent(
                context, task.id, task.title, task.notes, task.kind.wire, task.repeatRule.wire,
                fireAtMs, task.sessionId, task.domain, task.characterId, task.characterName
        );
        try {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, fireAtMs, pi);
        } catch (SecurityException se) {
            return new ScheduleOutcome(false, "系统限制后台定时提醒权限，任务已保存至应用内清单。");
        } catch (RuntimeException re) {
            return new ScheduleOutcome(false, "系统提醒注册失败，任务已保存至应用内清单。");
        }
        if (Build.VERSION.SDK_INT >= 33
                && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return new ScheduleOutcome(true, "提醒已安排；尚未授予系统通知权限，请在系统设置开启通知。");
        }
        return new ScheduleOutcome(true, "");
    }

    static void cancelAlarm(Context context, String taskId) {
        if (context == null || taskId == null || taskId.trim().isEmpty()) {
            return;
        }
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }
        Intent intent = new Intent(context, AssistantTaskAlarmReceiver.class);
        intent.setAction(ACTION_TASK_ALARM);
        PendingIntent pi = PendingIntent.getBroadcast(
                context,
                requestCodeForTask(taskId),
                intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (pi != null) {
            try {
                alarmManager.cancel(pi);
                pi.cancel();
            } catch (RuntimeException ignored) {
            }
        }
    }

    static void rescheduleRepeatingFromReceiver(Context context, Intent sourceIntent) {
        if (context == null || sourceIntent == null) {
            return;
        }
        String taskId = sourceIntent.getStringExtra(EXTRA_TASK_ID);
        String title = sourceIntent.getStringExtra(EXTRA_TASK_TITLE);
        String notes = sourceIntent.getStringExtra(EXTRA_TASK_NOTES);
        String kindRaw = sourceIntent.getStringExtra(EXTRA_TASK_KIND);
        RepeatRule rule = RepeatRule.normalize(sourceIntent.getStringExtra(EXTRA_TASK_REPEAT));
        long prevDueMs = sourceIntent.getLongExtra(EXTRA_TASK_DUE_MS, 0L);
        String sessionId = sourceIntent.getStringExtra(EXTRA_OPEN_SESSION_ID);
        String domain = sourceIntent.getStringExtra(EXTRA_TASK_DOMAIN);
        String charId = sourceIntent.getStringExtra(EXTRA_CHARACTER_ID);
        String charName = sourceIntent.getStringExtra(EXTRA_CHARACTER_NAME);
        if (taskId == null || taskId.trim().isEmpty() || rule == RepeatRule.NONE || prevDueMs <= 0L) {
            return;
        }
        Long nextFireMs = AssistantTaskModels.nextFireAtMs(
                prevDueMs,
                rule,
                System.currentTimeMillis() + 1_000L
        );
        if (nextFireMs == null) {
            return;
        }
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }
        PendingIntent pi = buildAlarmPendingIntent(
                context, taskId, title == null ? "" : title, notes == null ? "" : notes,
                kindRaw == null ? "reminder" : kindRaw, rule.wire, nextFireMs,
                sessionId == null ? "" : sessionId, domain, charId, charName
        );
        try {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextFireMs, pi);
        } catch (RuntimeException ignored) {
        }
    }

    private CalendarSyncOutcome launchCalendarInsert(TaskRecord task) {
        if (app == null || app.isDestroyedState()) {
            return new CalendarSyncOutcome(false, "", "页面不可用，无法打开系统日历。");
        }
        Intent insert = new Intent(Intent.ACTION_INSERT)
                .setData(CalendarContract.Events.CONTENT_URI)
                .putExtra(CalendarContract.Events.TITLE, task.title)
                .putExtra(CalendarContract.Events.DESCRIPTION, task.notes);
        long startMs = task.dueAtMs != null ? task.dueAtMs : System.currentTimeMillis() + 3_600_000L;
        insert.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startMs);
        insert.putExtra(CalendarContract.EXTRA_EVENT_END_TIME, startMs + 30L * 60_000L);
        String rrule = toCalendarRrule(task.repeatRule);
        if (!rrule.isEmpty()) {
            insert.putExtra(CalendarContract.Events.RRULE, rrule);
        }

        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<CalendarSyncOutcome> resultRef = new AtomicReference<>(
                new CalendarSyncOutcome(false, "", "打开系统日历超时。")
        );
        app.runOnUiThread(() -> {
            try {
                if (app.isDestroyedState()) {
                    resultRef.set(new CalendarSyncOutcome(false, "", "页面已关闭，取消打开系统日历。"));
                } else {
                    app.startActivity(insert);
                    resultRef.set(new CalendarSyncOutcome(true, "android-intent:" + task.id, ""));
                }
            } catch (ActivityNotFoundException anf) {
                resultRef.set(new CalendarSyncOutcome(false, "", "设备未安装支持日程导入的系统日历应用。"));
            } catch (SecurityException se) {
                resultRef.set(new CalendarSyncOutcome(false, "", "系统拒绝打开日历应用。"));
            } catch (RuntimeException re) {
                resultRef.set(new CalendarSyncOutcome(false, "", "调起系统日历失败。"));
            } finally {
                latch.countDown();
            }
        });
        try {
            latch.await(1500L, TimeUnit.MILLISECONDS);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
        return resultRef.get();
    }

    private static PendingIntent buildAlarmPendingIntent(
            Context context, String taskId, String title, String notes, String kindWire,
            String repeatWire, long fireAtMs, String sessionId, String domain, String charId, String charName
    ) {
        Intent intent = new Intent(context, AssistantTaskAlarmReceiver.class);
        intent.setAction(ACTION_TASK_ALARM);
        intent.putExtra(EXTRA_TASK_ID, taskId);
        intent.putExtra(EXTRA_TASK_TITLE, title);
        intent.putExtra(EXTRA_TASK_NOTES, notes);
        intent.putExtra(EXTRA_TASK_KIND, kindWire);
        intent.putExtra(EXTRA_TASK_REPEAT, repeatWire);
        intent.putExtra(EXTRA_TASK_DUE_MS, fireAtMs);
        intent.putExtra(EXTRA_OPEN_SESSION_ID, sessionId == null ? "" : sessionId);
        intent.putExtra(EXTRA_TASK_DOMAIN, CompanionReminderSupport.normalizeDomain(domain));
        intent.putExtra(EXTRA_CHARACTER_ID, charId == null ? "" : charId);
        intent.putExtra(EXTRA_CHARACTER_NAME, charName == null ? "" : charName);
        return PendingIntent.getBroadcast(
                context, requestCodeForTask(taskId), intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static int requestCodeForTask(String taskId) {
        return (taskId.hashCode() & 0x7fffffff) % 900_000 + 10_000;
    }

    private static String toCalendarRrule(RepeatRule rule) {
        if (rule == null) {
            return "";
        }
        return switch (rule) {
            case DAILY -> "FREQ=DAILY";
            case WEEKLY -> "FREQ=WEEKLY";
            case MONTHLY -> "FREQ=MONTHLY";
            case NONE -> "";
        };
    }
}

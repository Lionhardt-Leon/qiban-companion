package com.qiban.companion;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

/**
 * BroadcastReceiver delivering local Office Task & Companion Light Reminder notifications
 * on Android with API 33+ {@code POST_NOTIFICATIONS} safety and domain-isolated deep links.
 */
public final class AssistantTaskAlarmReceiver extends BroadcastReceiver {
    static final String CHANNEL_ID = CompanionReminderSupport.CHANNEL_OFFICE_ID;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        String taskId = intent.getStringExtra(AndroidTaskReminderBridge.EXTRA_TASK_ID);
        String title = intent.getStringExtra(AndroidTaskReminderBridge.EXTRA_TASK_TITLE);
        String notes = intent.getStringExtra(AndroidTaskReminderBridge.EXTRA_TASK_NOTES);
        String kind = intent.getStringExtra(AndroidTaskReminderBridge.EXTRA_TASK_KIND);
        String sessionId = intent.getStringExtra(AndroidTaskReminderBridge.EXTRA_OPEN_SESSION_ID);
        String domain = CompanionReminderSupport.normalizeDomain(
                intent.getStringExtra(AndroidTaskReminderBridge.EXTRA_TASK_DOMAIN)
        );
        String characterId = intent.getStringExtra(AndroidTaskReminderBridge.EXTRA_CHARACTER_ID);
        String characterName = intent.getStringExtra(AndroidTaskReminderBridge.EXTRA_CHARACTER_NAME);

        if (taskId == null || taskId.trim().isEmpty()) {
            taskId = "task_" + System.currentTimeMillis();
        }
        CompanionReminderSupport.NotificationCopy copy = CompanionReminderSupport.buildNotificationCopy(
                domain, kind, title, notes, characterName
        );

        AndroidTaskReminderBridge.rescheduleRepeatingFromReceiver(context, intent);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        ensureChannel(nm, copy.channelId(), copy.channelName(), domain);

        if (Build.VERSION.SDK_INT >= 33
                && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        launch.putExtra(AndroidTaskReminderBridge.EXTRA_TASK_ID, taskId);
        launch.putExtra(AndroidTaskReminderBridge.EXTRA_TASK_DOMAIN, domain);
        if (sessionId != null && !sessionId.trim().isEmpty()) {
            launch.putExtra(AndroidTaskReminderBridge.EXTRA_OPEN_SESSION_ID, sessionId.trim());
        }
        if (characterId != null && !characterId.trim().isEmpty()) {
            launch.putExtra(AndroidTaskReminderBridge.EXTRA_CHARACTER_ID, characterId.trim());
        }
        if (characterName != null && !characterName.trim().isEmpty()) {
            launch.putExtra(AndroidTaskReminderBridge.EXTRA_CHARACTER_NAME, characterName.trim());
        }

        int notifId = (taskId.hashCode() & 0x7fffffff) % 900_000 + 20_000;
        PendingIntent contentIntent = PendingIntent.getActivity(
                context,
                notifId,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = new Notification.Builder(context, copy.channelId())
                .setSmallIcon(R.drawable.ic_qiban)
                .setContentTitle(copy.title())
                .setContentText(copy.body())
                .setAutoCancel(true)
                .setContentIntent(contentIntent);
        if (!copy.bigText().equals(copy.body())) {
            builder.setStyle(new Notification.BigTextStyle().bigText(copy.bigText()));
        }
        try {
            nm.notify(notifId, builder.build());
        } catch (RuntimeException ignored) {
        }
    }

    private static void ensureChannel(NotificationManager nm, String channelId, String channelName, String domain) {
        NotificationChannel existing = nm.getNotificationChannel(channelId);
        if (existing != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
                channelId,
                channelName,
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription(CompanionReminderSupport.DOMAIN_COMPANION.equals(domain)
                ? "伴侣私聊创建的轻提醒通知（与办公待办物理隔离）"
                : "助理模式创建的计划、备忘与定时提醒通知");
        nm.createNotificationChannel(channel);
    }
}

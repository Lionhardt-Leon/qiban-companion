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
 * BroadcastReceiver delivering local Assistant Task / Reminder notifications on Android
 * with API 33+ {@code POST_NOTIFICATIONS} safety and tap-to-open session routing.
 */
public final class AssistantTaskAlarmReceiver extends BroadcastReceiver {
    static final String CHANNEL_ID = "qiban_assistant_tasks";
    private static final String CHANNEL_NAME = "栖伴计划与提醒";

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

        if (taskId == null || taskId.trim().isEmpty()) {
            taskId = "task_" + System.currentTimeMillis();
        }
        String displayBody = (title == null || title.trim().isEmpty()) ? "你有一项待办提醒已到期" : title.trim();
        String displayTitle = "plan".equals(kind) ? "栖伴计划" : "栖伴提醒";

        AndroidTaskReminderBridge.rescheduleRepeatingFromReceiver(context, intent);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        ensureChannel(nm);

        if (Build.VERSION.SDK_INT >= 33
                && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (sessionId != null && !sessionId.trim().isEmpty()) {
            launch.putExtra(AndroidTaskReminderBridge.EXTRA_OPEN_SESSION_ID, sessionId.trim());
        }
        launch.putExtra(AndroidTaskReminderBridge.EXTRA_TASK_ID, taskId);

        int notifId = (taskId.hashCode() & 0x7fffffff) % 900_000 + 20_000;
        PendingIntent contentIntent = PendingIntent.getActivity(
                context,
                notifId,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = new Notification.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_qiban)
                .setContentTitle(displayTitle)
                .setContentText(displayBody)
                .setAutoCancel(true)
                .setContentIntent(contentIntent);
        if (notes != null && !notes.trim().isEmpty()) {
            builder.setStyle(new Notification.BigTextStyle().bigText(displayBody + "\n" + notes.trim()));
        }
        try {
            nm.notify(notifId, builder.build());
        } catch (RuntimeException ignored) {
        }
    }

    private static void ensureChannel(NotificationManager nm) {
        NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
        if (existing != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("助理模式创建的计划、备忘与定时提醒通知");
        nm.createNotificationChannel(channel);
    }
}

package com.qiban.companion;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * High-contrast, non-blocking floating notice pill attached to {@link MainActivity}'s root container.
 * Stores no static references to Activities or Views; reuses the pill via view tag and cancels its
 * pending dismiss callback automatically when detached from the window.
 */
final class NoticeBanner {
    private static final String BANNER_TAG = "qiban_notice_banner";
    private static final long DISPLAY_DURATION_MS = 3_600L;
    private static final long FADE_IN_MS = 160L;
    private static final long FADE_OUT_MS = 220L;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    @SuppressLint("AppCompatCustomView")
    private static final class NoticePillView extends TextView {
        Runnable hideTask;

        NoticePillView(MainActivity activity) {
            super(activity);
        }

        void clearHideTask() {
            if (hideTask != null) {
                MAIN.removeCallbacks(hideTask);
                hideTask = null;
            }
            animate().cancel();
        }

        @Override
        protected void onDetachedFromWindow() {
            clearHideTask();
            super.onDetachedFromWindow();
        }
    }

    private NoticeBanner() {}

    static void show(MainActivity activity, FrameLayout root, String text) {
        if (activity == null || activity.isDestroyedState()) {
            return;
        }
        String safe = (text == null || text.isEmpty()) ? "操作未完成。" : text;
        if (root == null) {
            Toast.makeText(activity, safe, Toast.LENGTH_LONG).show();
            return;
        }
        try {
            NoticePillView pill = ensurePill(activity, root);
            applyPalette(activity, pill);
            pill.setText(safe);
            pill.bringToFront();
            pill.clearHideTask();
            pill.setVisibility(View.VISIBLE);
            pill.setAlpha(0f);
            pill.animate().alpha(1f).setDuration(FADE_IN_MS).start();
            Runnable hide = () -> {
                pill.hideTask = null;
                if (!pill.isAttachedToWindow()) {
                    return;
                }
                pill.animate().alpha(0f).setDuration(FADE_OUT_MS).withEndAction(() -> {
                    pill.setVisibility(View.GONE);
                }).start();
            };
            pill.hideTask = hide;
            MAIN.postDelayed(hide, DISPLAY_DURATION_MS);
        } catch (Throwable ignored) {
            Toast.makeText(activity, safe, Toast.LENGTH_LONG).show();
        }
    }

    private static NoticePillView ensurePill(MainActivity activity, FrameLayout root) {
        View existing = root.findViewWithTag(BANNER_TAG);
        if (existing instanceof NoticePillView pill) {
            return pill;
        }
        NoticePillView pill = new NoticePillView(activity);
        pill.setTag(BANNER_TAG);
        pill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        pill.setMaxLines(4);
        pill.setEllipsize(TextUtils.TruncateAt.END);
        pill.setGravity(Gravity.CENTER);
        pill.setClickable(false);
        pill.setFocusable(false);
        pill.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        pill.setPadding(activity.dp(16), activity.dp(10), activity.dp(16), activity.dp(10));
        pill.setElevation(activity.dp(10));
        pill.setVisibility(View.GONE);

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.CENTER_HORIZONTAL
        );
        lp.topMargin = activity.dp(14);
        lp.leftMargin = activity.dp(20);
        lp.rightMargin = activity.dp(20);
        root.addView(pill, lp);
        return pill;
    }

    private static void applyPalette(MainActivity activity, TextView pill) {
        boolean light = ThemeTokens.isLight(activity.activeChatThemeMode());
        int bgColor = light ? Color.argb(246, 29, 26, 38) : Color.argb(248, 43, 38, 56);
        int strokeColor = light ? Color.argb(110, 255, 255, 255) : Color.rgb(112, 102, 138);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(activity.dp(14));
        bg.setColor(bgColor);
        bg.setStroke(activity.dp(1), strokeColor);
        pill.setBackground(bg);
        pill.setTextColor(Color.rgb(246, 243, 250));
    }
}

package com.qiban.companion;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.List;

/**
 * Native Android customization dialog for {@link EdgeQuickRailView}, plus SharedPreferences
 * persistence and Canvas vector helpers for the "办公" briefcase icon and bottom "自定义" footer.
 */
final class EdgeQuickRailEditorDialog {
    private EdgeQuickRailEditorDialog() {}

    static void bindRail(MainActivity app, EdgeQuickRailView railView, TapticAudioEngine taptic) {
        if (app == null || railView == null) return;
        railView.setConfigSnapshot(load(app));
        railView.setOnCustomize(() -> show(app, railView, taptic));
    }

    static EdgeQuickRailConfig.Snapshot load(MainActivity app) {
        if (app == null) return EdgeQuickRailConfig.defaultSnapshot();
        SharedPreferences prefs = app.getPreferences(0);
        String raw = prefs.getString(EdgeQuickRailConfig.PREF_KEY, "");
        EdgeQuickRailConfig.Snapshot snap = EdgeQuickRailConfig.fromJson(raw);
        if (raw != null && !raw.isEmpty()) {
            String normalized = EdgeQuickRailConfig.toJson(snap);
            if (!normalized.equals(raw)) prefs.edit().putString(EdgeQuickRailConfig.PREF_KEY, normalized).apply();
        }
        return snap;
    }

    static void save(MainActivity app, EdgeQuickRailConfig.Snapshot snapshot) {
        if (app != null && snapshot != null) {
            app.getPreferences(0).edit().putString(EdgeQuickRailConfig.PREF_KEY, EdgeQuickRailConfig.toJson(snapshot)).apply();
        }
    }

    static void drawOfficeBriefcase(Canvas canvas, float cx, float cy, float sizePx, int color, Paint paint) {
        Paint.Style prevStyle = paint.getStyle();
        float prevStroke = paint.getStrokeWidth();
        int prevColor = paint.getColor();
        float halfW = sizePx * 0.56f;
        float halfH = sizePx * 0.40f;
        float bodyTop = cy - halfH + sizePx * 0.08f;
        float bodyBottom = cy + halfH + sizePx * 0.08f;
        float stroke = Math.max(1.6f, sizePx * 0.115f);

        paint.setColor(color);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(stroke);
        canvas.drawRoundRect(new RectF(cx - halfW, bodyTop, cx + halfW, bodyBottom), sizePx * 0.16f, sizePx * 0.16f, paint);
        float handleW = halfW * 0.46f;
        canvas.drawArc(new RectF(cx - handleW, bodyTop - sizePx * 0.22f, cx + handleW, bodyTop + stroke * 0.4f), 180f, 180f, false, paint);
        float midY = bodyTop + (bodyBottom - bodyTop) * 0.46f;
        canvas.drawLine(cx - halfW + stroke * 0.4f, midY, cx + halfW - stroke * 0.4f, midY, paint);

        paint.setStyle(prevStyle);
        paint.setStrokeWidth(prevStroke);
        paint.setColor(prevColor);
    }

    static void drawCustomizeFooter(
            Canvas canvas, RectF panelRect, float divY, float footerH, float density,
            boolean light, int primaryText, Paint paint, Paint textPaint
    ) {
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(1f * density);
        paint.setColor(light ? 0x1F262018 : 0x24FFFFFF);
        canvas.drawLine(panelRect.left + 14f * density, divY, panelRect.right - 14f * density, divY, paint);
        textPaint.setTextAlign(Paint.Align.CENTER);
        textPaint.setTextSize(12f * density);
        textPaint.setFakeBoldText(false);
        textPaint.setColor(Color.argb(165, Color.red(primaryText), Color.green(primaryText), Color.blue(primaryText)));
        canvas.drawText("自定义", panelRect.centerX(), divY + footerH * 0.58f, textPaint);
    }

    static void show(MainActivity app, EdgeQuickRailView railView, TapticAudioEngine taptic) {
        if (app == null || app.isDestroyedState()) {
            return;
        }
        String mode = app.activeChatThemeMode();
        boolean light = ThemeTokens.isLight(mode);
        int textPrimary = ThemeTokens.textPrimary(mode);
        int textSecondary = light ? 0xFF6B6256 : 0xFFA7AEC0;
        int surfaceBg = light ? 0xFFF7F2EA : 0xFF1A1D2B;
        int accent = ThemeTokens.accentColor(
                mode,
                app.getPreferences(0).getString("uiAccentId", ThemeTokens.defaultAccentId(mode)),
                app.getPreferences(0).getString("uiCustomAccentHex", "")
        );

        final EdgeQuickRailConfig.Snapshot[] state = { load(app) };
        LinearLayout root = new LinearLayout(app);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(app.dp(14), app.dp(10), app.dp(14), app.dp(6));

        TextView intro = new TextView(app);
        intro.setText("勾选显示或隐藏快切入口，点击上下箭头调整顺序。「办公」直达默认办公助手私聊主页面；至少保留 1 个核心入口（通讯 / 办公 / 设置）。");
        intro.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        intro.setTextColor(textSecondary);
        root.addView(intro);

        TextView guardBanner = new TextView(app);
        guardBanner.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        guardBanner.setTextColor(accent);
        guardBanner.setPadding(0, app.dp(6), 0, 0);
        guardBanner.setVisibility(TextView.GONE);
        root.addView(guardBanner);

        LinearLayout listBox = new LinearLayout(app);
        listBox.setOrientation(LinearLayout.VERTICAL);
        listBox.setPadding(0, app.dp(10), 0, 0);
        ScrollView scroll = new ScrollView(app);
        scroll.addView(listBox);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, app.dp(360)));

        Runnable[] rebuildRef = new Runnable[1];
        rebuildRef[0] = () -> {
            listBox.removeAllViews();
            List<EdgeQuickRailConfig.Slot> ordered = state[0].orderedSlots();
            for (int i = 0; i < ordered.size(); i++) {
                listBox.addView(
                        buildSlotRow(app, railView, taptic, state, guardBanner, ordered.get(i), i, ordered.size(), surfaceBg, textPrimary, textSecondary, accent, rebuildRef[0]),
                        rowMargins(app)
                );
            }
        };
        rebuildRef[0].run();

        AlertDialog dialog = new AlertDialog.Builder(app)
                .setTitle("自定义侧滑快切栏")
                .setView(root)
                .setNeutralButton("恢复默认", null)
                .setPositiveButton("完成", (d, w) -> {
                    if (taptic != null) taptic.play(TapticAudioEngine.Cue.CONFIRM, 0, 0f);
                })
                .create();
        dialog.setOnShowListener(dlg -> dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v -> {
            guardBanner.setVisibility(TextView.GONE);
            state[0] = EdgeQuickRailConfig.defaultSnapshot();
            applyChange(app, railView, taptic, state[0], TapticAudioEngine.Cue.HOME_ANCHOR, 0, rebuildRef[0]);
        }));
        dialog.show();
    }

    private static LinearLayout buildSlotRow(
            MainActivity app, EdgeQuickRailView railView, TapticAudioEngine taptic,
            EdgeQuickRailConfig.Snapshot[] state, TextView guardBanner,
            EdgeQuickRailConfig.Slot slot, int idx, int total,
            int surfaceBg, int textPrimary, int textSecondary, int accent, Runnable rebuild
    ) {
        boolean visible = state[0].isVisible(slot.id());
        boolean locked = visible && !state[0].canHide(slot.id());
        LinearLayout row = new LinearLayout(app);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(app.dp(10), app.dp(8), app.dp(10), app.dp(8));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(surfaceBg);
        bg.setCornerRadius(app.dp(12));
        row.setBackground(bg);

        CheckBox cb = new CheckBox(app);
        cb.setChecked(visible);
        cb.setAlpha(locked ? 0.55f : 1f);
        cb.setOnClickListener(v -> {
            boolean want = cb.isChecked();
            if (!want && !state[0].canHide(slot.id())) {
                cb.setChecked(true);
                guardBanner.setText("至少保留 1 个核心入口（通讯 / 办公 / 设置），防止无法操作。");
                guardBanner.setVisibility(TextView.VISIBLE);
                if (taptic != null) {
                    taptic.play(TapticAudioEngine.Cue.BOUNDARY, idx, 0f);
                }
                return;
            }
            guardBanner.setVisibility(TextView.GONE);
            state[0] = EdgeQuickRailConfig.setVisible(state[0], slot.id(), want);
            applyChange(app, railView, taptic, state[0], TapticAudioEngine.Cue.TICK, Math.max(1, Math.min(6, idx + 1)), rebuild);
        });
        row.addView(cb);

        LinearLayout copy = new LinearLayout(app);
        copy.setOrientation(LinearLayout.VERTICAL);
        copy.setPadding(app.dp(6), 0, app.dp(6), 0);
        TextView title = new TextView(app);
        title.setText(slot.coreEntry() ? slot.title() + " · 核心" : slot.title());
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        title.setTextColor(visible ? textPrimary : textSecondary);
        TextView sub = new TextView(app);
        sub.setText(slotSubtitle(slot.id()));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        sub.setTextColor(textSecondary);
        copy.addView(title);
        copy.addView(sub);
        row.addView(copy, new LinearLayout.LayoutParams(0, -2, 1f));

        TextView up = makeArrowBtn(app, "↑", idx > 0, textPrimary, accent);
        up.setOnClickListener(v -> {
            if (idx > 0) {
                guardBanner.setVisibility(TextView.GONE);
                state[0] = EdgeQuickRailConfig.moveSlot(state[0], slot.id(), -1);
                applyChange(app, railView, taptic, state[0], TapticAudioEngine.Cue.TICK, Math.max(1, idx), rebuild);
            }
        });
        row.addView(up);

        TextView down = makeArrowBtn(app, "↓", idx < total - 1, textPrimary, accent);
        down.setOnClickListener(v -> {
            if (idx < total - 1) {
                guardBanner.setVisibility(TextView.GONE);
                state[0] = EdgeQuickRailConfig.moveSlot(state[0], slot.id(), 1);
                applyChange(app, railView, taptic, state[0], TapticAudioEngine.Cue.TICK, Math.min(6, idx + 2), rebuild);
            }
        });
        row.addView(down);
        return row;
    }

    private static void applyChange(
            MainActivity app, EdgeQuickRailView railView, TapticAudioEngine taptic,
            EdgeQuickRailConfig.Snapshot next, TapticAudioEngine.Cue cue, int slotIdx, Runnable rebuild
    ) {
        save(app, next);
        if (railView != null) {
            railView.setConfigSnapshot(next);
        }
        if (taptic != null) {
            taptic.play(cue, slotIdx, 0f);
        }
        rebuild.run();
    }

    private static LinearLayout.LayoutParams rowMargins(MainActivity app) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.bottomMargin = app.dp(7);
        return lp;
    }

    private static String slotSubtitle(String id) {
        return switch (id) {
            case "chat" -> "返回伴侣与上次通讯会话";
            case "office" -> "直达内置办公助手私聊主页面";
            case "partner" -> "切换或导入 3D / 2D 陪伴角色";
            case "stage" -> "动作、服饰、舞台采光与桌宠";
            case "ar" -> "开启或关闭 3D AR 现实投射";
            case "table" -> "进入牌桌休闲模式";
            default -> "打开主页外观、语音与备份设置";
        };
    }

    private static TextView makeArrowBtn(Context ctx, String label, boolean enabled, int textColor, int accent) {
        TextView btn = new TextView(ctx);
        btn.setText(label);
        btn.setGravity(Gravity.CENTER);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        btn.setTextColor(enabled ? accent : textColor);
        btn.setAlpha(enabled ? 1f : 0.3f);
        int sz = (int) (32f * ctx.getResources().getDisplayMetrics().density + 0.5f);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(sz, sz);
        lp.leftMargin = (int) (4f * ctx.getResources().getDisplayMetrics().density + 0.5f);
        btn.setLayoutParams(lp);
        return btn;
    }
}

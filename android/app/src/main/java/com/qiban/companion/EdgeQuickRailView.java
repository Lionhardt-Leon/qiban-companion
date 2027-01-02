package com.qiban.companion;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Build;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewParent;
import android.view.animation.AccelerateDecelerateInterpolator;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * Phase 6B Independent Edge Quick Rail Overlay for Android.
 * - Hot zone strictly <= 26dp on configured edge(s); center 3D interaction 100% untouched.
 * - Registers 180dp breathing strip in View.setSystemGestureExclusionRects to avoid Android edge-back conflict.
 * - Takes over only when |dx| >= 14dp and |dx| > |dy| * 1.25.
 * - Dynamic customizable slots (default 7: 通讯 / 办公 / 伙伴 / 舞台 / AR / 牌桌 / 设置).
 */
final class EdgeQuickRailView extends View {
    private final TapticAudioEngine taptic;
    private final Consumer<String> onSelect;
    private Runnable onCustomize;
    private List<EdgeQuickRailConfig.Slot> slots = EdgeQuickRailConfig.defaultSnapshot().visibleSlots();
    private final float density;

    private final float hotZonePx;
    private final float activateDxPx;
    private final float cancelEdgePx;
    private final float slotHeightPx;
    private final float footerHeightPx;
    private final float hysteresisPx;
    private final float inwardOffsetPx;
    private final float barWidthPx;
    private final float barHeightPx;
    private final float exclusionHeightPx;

    private String triggerEdge = "right";
    private String themeMode = ThemeTokens.OBSIDIAN;
    private int accentColor = ThemeTokens.OBSIDIAN_ACCENT;
    private boolean railEnabled = true;

    private boolean tracking = false;
    private boolean revealed = false;
    private boolean tapMenuOpen = false;
    private boolean cancelledBySlope = false;
    private boolean touchOnLeft = false;
    private boolean inCancelZone = false;
    private boolean hitBoundary = false;

    private float startX, startY, lastY;
    private long startMs, lastMs;
    private float anchorTopY = 240f;
    private float activeSlotHeightPx;
    private float activeFooterHeightPx;
    private float activePadVPx;
    private int activeSlot = 0;
    private float breathePhase = 0.5f;

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint glyphPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF panelRect = new RectF();
    private final RectF pillRect = new RectF();
    private final ValueAnimator breatheAnim;

    EdgeQuickRailView(Context context, TapticAudioEngine taptic, Consumer<String> onSelect) {
        super(context);
        this.taptic = taptic;
        this.onSelect = onSelect;
        this.density = context.getResources().getDisplayMetrics().density;
        this.hotZonePx = 26f * density;
        this.activateDxPx = 14f * density;
        this.cancelEdgePx = 15f * density;
        this.slotHeightPx = 54f * density;
        this.footerHeightPx = 38f * density;
        this.hysteresisPx = 6f * density;
        this.inwardOffsetPx = 14f * density;
        this.barWidthPx = 3f * density;
        this.barHeightPx = 44f * density;
        this.exclusionHeightPx = 180f * density;
        this.activeSlotHeightPx = this.slotHeightPx;
        this.activeFooterHeightPx = this.footerHeightPx;
        this.activePadVPx = 8f * density;

        textPaint.setTextSize(14f * density);
        glyphPaint.setTextSize(15f * density);
        glyphPaint.setTextAlign(Paint.Align.CENTER);

        breatheAnim = ValueAnimator.ofFloat(0.28f, 0.72f);
        breatheAnim.setDuration(2200L);
        breatheAnim.setRepeatCount(ValueAnimator.INFINITE);
        breatheAnim.setRepeatMode(ValueAnimator.REVERSE);
        breatheAnim.setInterpolator(new AccelerateDecelerateInterpolator());
        breatheAnim.addUpdateListener(anim -> {
            breathePhase = (float) anim.getAnimatedValue();
            if (railEnabled && !revealed && !tapMenuOpen) invalidate();
        });
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        if (!breatheAnim.isRunning()) breatheAnim.start();
    }

    @Override protected void onDetachedFromWindow() {
        breatheAnim.cancel();
        super.onDetachedFromWindow();
    }

    void setRailEnabled(boolean enabled) {
        if (railEnabled == enabled) return;
        railEnabled = enabled;
        if (!enabled) {
            revealed = false;
            tapMenuOpen = false;
            tracking = false;
            if (breatheAnim.isRunning()) breatheAnim.pause();
        } else if (isAttachedToWindow()) {
            if (breatheAnim.isPaused()) breatheAnim.resume();
            else if (!breatheAnim.isRunning()) breatheAnim.start();
        }
        setVisibility(enabled ? VISIBLE : GONE);
        updateExclusionRects();
        invalidate();
    }

    void setTriggerEdge(String edge) {
        triggerEdge = ("left".equals(edge) || "both".equals(edge)) ? edge : "right";
        updateExclusionRects();
        invalidate();
    }

    void setConfigSnapshot(EdgeQuickRailConfig.Snapshot snapshot) {
        slots = snapshot == null
                ? EdgeQuickRailConfig.defaultSnapshot().visibleSlots()
                : snapshot.visibleSlots();
        activeSlot = Math.min(activeSlot, slots.size() - 1);
        invalidate();
    }

    void setOnCustomize(Runnable onCustomize) { this.onCustomize = onCustomize; }

    void updateTheme(String mode, int accent) {
        themeMode = ThemeTokens.isLight(mode) ? ThemeTokens.PAPER : ThemeTokens.OBSIDIAN;
        accentColor = accent;
        invalidate();
    }

    @Override protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
        super.onLayout(changed, left, top, right, bottom);
        updateExclusionRects();
    }

    private void updateExclusionRects() {
        if (Build.VERSION.SDK_INT < 29) return;
        int w = getWidth(), h = getHeight();
        if (!railEnabled || w <= 0 || h <= 0) {
            setSystemGestureExclusionRects(List.of());
            return;
        }
        int cy = (int) (h * 0.48f);
        int half = (int) (exclusionHeightPx * 0.5f);
        int top = Math.max(0, cy - half);
        int bottom = Math.min(h, cy + half);
        int stripW = Math.max(1, (int) Math.ceil(hotZonePx));
        List<Rect> rects = new ArrayList<>(2);
        if ("right".equals(triggerEdge) || "both".equals(triggerEdge)) {
            rects.add(new Rect(w - stripW, top, w, bottom));
        }
        if ("left".equals(triggerEdge) || "both".equals(triggerEdge)) {
            rects.add(new Rect(0, top, stripW, bottom));
        }
        setSystemGestureExclusionRects(rects);
    }

    private boolean inRightZone(float x) {
        return ("right".equals(triggerEdge) || "both".equals(triggerEdge)) && x >= getWidth() - hotZonePx;
    }

    private boolean inLeftZone(float x) {
        return ("left".equals(triggerEdge) || "both".equals(triggerEdge)) && x <= hotZonePx;
    }

    private float clampAnchorTop(float rawY, boolean includeFooter) {
        boolean showFooter = includeFooter && onCustomize != null;
        EdgeQuickRailLayoutSupport.LayoutSpec spec = EdgeQuickRailLayoutSupport.compute(
                getHeight(), slots.size(), density, showFooter, rawY
        );
        activeSlotHeightPx = spec.slotHeightPx();
        activeFooterHeightPx = spec.footerHeightPx();
        activePadVPx = spec.padVPx();
        return spec.anchorTopPx();
    }

    @Override public boolean performClick() {
        return super.performClick();
    }

    @Override public boolean onTouchEvent(MotionEvent ev) {
        if (!railEnabled) return false;
        int action = ev.getActionMasked();
        float x = ev.getX(), y = ev.getY();

        if (tapMenuOpen) {
            if (action == MotionEvent.ACTION_UP) {
                tapMenuOpen = false;
                if (panelRect.contains(x, y)) {
                    boolean hitCustomize = onCustomize != null && y >= anchorTopY + slots.size() * activeSlotHeightPx;
                    int idx = Math.max(0, Math.min(slots.size() - 1, (int) Math.floor((y - anchorTopY) / activeSlotHeightPx)));
                    taptic.play(hitCustomize ? TapticAudioEngine.Cue.TICK : TapticAudioEngine.Cue.CONFIRM, hitCustomize ? 1 : idx, 0f);
                    post(hitCustomize ? onCustomize : () -> onSelect.accept(slots.get(idx).id()));
                }
                invalidate();
            } else if (action == MotionEvent.ACTION_CANCEL) {
                tapMenuOpen = false;
                invalidate();
            }
            return true;
        }

        switch (action) {
            case MotionEvent.ACTION_DOWN -> {
                boolean onRight = inRightZone(x);
                boolean onLeft = inLeftZone(x);
                if (!onRight && !onLeft) return false;
                tracking = true;
                revealed = false;
                cancelledBySlope = false;
                inCancelZone = false;
                hitBoundary = false;
                touchOnLeft = onLeft && !onRight;
                startX = x;
                startY = y;
                lastY = y;
                startMs = SystemClock.uptimeMillis();
                lastMs = startMs;
                activeSlot = 0;
                return true;
            }
            case MotionEvent.ACTION_MOVE -> {
                if (!tracking || cancelledBySlope) return false;
                float dx = x - startX;
                float dy = y - startY;
                float inwardDx = touchOnLeft ? dx : -dx;

                if (!revealed) {
                    if (Math.abs(dy) > 18f * density && Math.abs(dx) <= Math.abs(dy) * 1.25f) {
                        cancelledBySlope = true;
                        tracking = false;
                        return false;
                    }
                    if (inwardDx >= activateDxPx && Math.abs(dx) > Math.abs(dy) * 1.25f) {
                        revealed = true;
                        ViewParent parent = getParent();
                        if (parent != null) parent.requestDisallowInterceptTouchEvent(true);
                        anchorTopY = clampAnchorTop(startY, false);
                        activeSlot = 0;
                        inCancelZone = false;
                        hitBoundary = false;
                        taptic.play(TapticAudioEngine.Cue.REVEAL, 0, 0f);
                        invalidate();
                    }
                    return true;
                }

                float distFromEdge = touchOnLeft ? x : (getWidth() - x);
                if (distFromEdge <= cancelEdgePx) {
                    if (!inCancelZone) {
                        inCancelZone = true;
                        taptic.play(TapticAudioEngine.Cue.CANCEL, activeSlot, 0f);
                        invalidate();
                    }
                    lastY = y;
                    lastMs = SystemClock.uptimeMillis();
                    return true;
                } else if (inCancelZone) {
                    inCancelZone = false;
                    invalidate();
                }

                float relY = y - anchorTopY;
                float totalH = slots.size() * activeSlotHeightPx;
                if (relY < 0f || relY > totalH) {
                    if (!hitBoundary) {
                        hitBoundary = true;
                        taptic.play(TapticAudioEngine.Cue.BOUNDARY, activeSlot, 0f);
                    }
                    int clamped = relY < 0f ? 0 : slots.size() - 1;
                    if (activeSlot != clamped) {
                        activeSlot = clamped;
                        invalidate();
                    }
                    lastY = y;
                    lastMs = SystemClock.uptimeMillis();
                    return true;
                } else {
                    hitBoundary = false;
                }

                int next = Math.max(0, Math.min(slots.size() - 1, (int) Math.floor(relY / activeSlotHeightPx)));
                if (next != activeSlot) {
                    float boundary = (next > activeSlot ? activeSlot + 1 : activeSlot) * activeSlotHeightPx;
                    if (Math.abs(relY - boundary) < hysteresisPx) {
                        lastY = y;
                        lastMs = SystemClock.uptimeMillis();
                        return true;
                    }
                    long now = SystemClock.uptimeMillis();
                    float dtSec = Math.max(0.008f, (now - lastMs) / 1000f);
                    float vel = (y - lastY) / dtSec;
                    activeSlot = next;
                    if (next == 0) {
                        taptic.play(TapticAudioEngine.Cue.HOME_ANCHOR, 0, vel);
                    } else {
                        taptic.play(TapticAudioEngine.Cue.TICK, next, vel);
                    }
                    invalidate();
                }
                lastY = y;
                lastMs = SystemClock.uptimeMillis();
                return true;
            }
            case MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                if (!tracking) return false;
                boolean wasRevealed = revealed;
                boolean wasCancelled = inCancelZone || action == MotionEvent.ACTION_CANCEL;
                int chosen = activeSlot;
                float moved = (float) Math.hypot(x - startX, y - startY);
                long elapsed = SystemClock.uptimeMillis() - startMs;
                tracking = false;
                revealed = false;
                inCancelZone = false;
                hitBoundary = false;

                if (wasRevealed) {
                    invalidate();
                    if (!wasCancelled && chosen >= 0 && chosen < slots.size()) {
                        String chosenId = slots.get(chosen).id();
                        taptic.play(TapticAudioEngine.Cue.CONFIRM, chosen, 0f);
                        post(() -> onSelect.accept(chosenId));
                    }
                } else if (!cancelledBySlope && action == MotionEvent.ACTION_UP && moved < 10f * density && elapsed < 350L) {
                    float barCy = getHeight() * 0.48f;
                    if (Math.abs(y - barCy) <= 56f * density) {
                        anchorTopY = clampAnchorTop(y, true);
                        activeSlot = 0;
                        tapMenuOpen = true;
                        taptic.play(TapticAudioEngine.Cue.REVEAL, 0, 0f);
                        invalidate();
                    }
                }
                return true;
            }
            default -> { return false; }
        }
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (!railEnabled) return;
        int w = getWidth(), h = getHeight();
        if (w <= 0 || h <= 0) return;

        if (!revealed && !tapMenuOpen) {
            drawBreathingBars(canvas, w, h);
            return;
        }
        drawActiveRail(canvas, w);
    }

    private void drawBreathingBars(Canvas canvas, int w, int h) {
        float cy = h * 0.48f;
        float r = barWidthPx * 0.5f;
        int alpha = Math.round(breathePhase * 255f);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(withAlpha(accentColor, alpha));
        float pad = 4f * density;
        if ("right".equals(triggerEdge) || "both".equals(triggerEdge)) {
            pillRect.set(w - pad - barWidthPx, cy - barHeightPx * 0.5f, w - pad, cy + barHeightPx * 0.5f);
            canvas.drawRoundRect(pillRect, r, r, paint);
        }
        if ("left".equals(triggerEdge) || "both".equals(triggerEdge)) {
            pillRect.set(pad, cy - barHeightPx * 0.5f, pad + barWidthPx, cy + barHeightPx * 0.5f);
            canvas.drawRoundRect(pillRect, r, r, paint);
        }
    }

    private void drawActiveRail(Canvas canvas, int w) {
        boolean light = ThemeTokens.isLight(themeMode);
        boolean showFooter = tapMenuOpen && onCustomize != null;
        float panelW = 122f * density;
        anchorTopY = clampAnchorTop(anchorTopY + activeSlotHeightPx * 0.5f, showFooter);
        float totalH = slots.size() * activeSlotHeightPx + activeFooterHeightPx + activePadVPx * 2f;
        float left = touchOnLeft ? inwardOffsetPx : (w - inwardOffsetPx - panelW);
        float top = anchorTopY - activePadVPx;
        panelRect.set(left, top, left + panelW, top + totalH);

        // Glass capsule background
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(light ? 0xE6FFFDF9 : 0xD9151722);
        canvas.drawRoundRect(panelRect, 26f * density, 26f * density, paint);

        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(1f * density);
        paint.setColor(light ? 0x22262018 : 0x24FFFFFF);
        canvas.drawRoundRect(panelRect, 26f * density, 26f * density, paint);

        // Cancel regret hint pill
        if (inCancelZone) {
            float hintW = 86f * density, hintH = 28f * density;
            float hx = touchOnLeft ? left : (panelRect.right - hintW);
            float hy = Math.max(8f * density, top - hintH - 8f * density);
            pillRect.set(hx, hy, hx + hintW, hy + hintH);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(light ? 0xEEFFFDF9 : 0xE6151722);
            canvas.drawRoundRect(pillRect, hintH * 0.5f, hintH * 0.5f, paint);
            textPaint.setTextAlign(Paint.Align.CENTER);
            textPaint.setTextSize(12f * density);
            textPaint.setFakeBoldText(true);
            textPaint.setColor(ThemeTokens.textPrimary(themeMode));
            canvas.drawText("松手取消", pillRect.centerX(), pillRect.centerY() + 4.5f * density, textPaint);
        }

        int primaryText = ThemeTokens.textPrimary(themeMode);
        float slotScale = Math.min(1f, activeSlotHeightPx / slotHeightPx);
        for (int i = 0; i < slots.size(); i++) {
            EdgeQuickRailConfig.Slot slot = slots.get(i);
            boolean selected = !inCancelZone && i == activeSlot;
            float slotCy = anchorTopY + i * activeSlotHeightPx + activeSlotHeightPx * 0.5f;
            float iconRadius = (selected ? 21.5f : 18.2f) * density * slotScale; // 1.18x scale on selected
            float iconCx = touchOnLeft ? (left + 28f * density) : (panelRect.right - 28f * density);

            if (selected) {
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(withAlpha(accentColor, 46));
                canvas.drawCircle(iconCx, slotCy, iconRadius + 6f * density, paint);
            }
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(selected ? withAlpha(accentColor, 58) : (light ? 0x16000000 : 0x18FFFFFF));
            canvas.drawCircle(iconCx, slotCy, iconRadius, paint);

            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth((selected ? 1.6f : 1f) * density);
            paint.setColor(selected ? withAlpha(accentColor, 220) : (light ? 0x1F262018 : 0x24FFFFFF));
            canvas.drawCircle(iconCx, slotCy, iconRadius, paint);

            int iconTint = selected ? accentColor : withAlpha(primaryText, 210);
            float iconSize = (selected ? 17.5f : 15f) * density * slotScale;
            if ("office".equals(slot.id())) {
                EdgeQuickRailDrawSupport.drawOfficeBriefcase(canvas, iconCx, slotCy, iconSize, iconTint, paint);
            } else if ("table".equals(slot.id())) {
                EdgeQuickRailDrawSupport.drawTableSpade(canvas, iconCx, slotCy, iconSize, iconTint, paint);
            } else {
                glyphPaint.setColor(iconTint);
                glyphPaint.setTextSize((selected ? 16.5f : 14f) * density * slotScale);
                canvas.drawText(slot.glyph(), iconCx, slotCy + 5.5f * density * slotScale, glyphPaint);
            }

            float bounce = selected ? (touchOnLeft ? 4f * density : -4f * density) : 0f;
            textPaint.setTextSize(14f * density * Math.max(0.88f, slotScale));
            textPaint.setFakeBoldText(selected);
            textPaint.setColor(selected ? accentColor : withAlpha(primaryText, 173));
            if (touchOnLeft) {
                textPaint.setTextAlign(Paint.Align.LEFT);
                canvas.drawText(slot.title(), iconCx + iconRadius + 10f * density + bounce, slotCy + 5f * density, textPaint);
            } else {
                textPaint.setTextAlign(Paint.Align.RIGHT);
                canvas.drawText(slot.title(), iconCx - iconRadius - 10f * density + bounce, slotCy + 5f * density, textPaint);
            }
        }
        if (showFooter) {
            float divY = anchorTopY + slots.size() * activeSlotHeightPx + 1f * density;
            EdgeQuickRailDrawSupport.drawCustomizeFooter(
                    canvas, panelRect, divY, activeFooterHeightPx, density, light, primaryText, paint, textPaint
            );
        }
    }

    private static int withAlpha(int color, int alpha) {
        return Color.argb(Math.max(0, Math.min(255, alpha)), Color.red(color), Color.green(color), Color.blue(color));
    }
}

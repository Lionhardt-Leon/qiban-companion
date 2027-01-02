package com.qiban.companion;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/**
 * Canvas vector draw helpers for {@link EdgeQuickRailView}:
 * the "办公" briefcase icon, "牌桌" spade icon, and bottom "自定义" footer.
 */
final class EdgeQuickRailDrawSupport {
    private EdgeQuickRailDrawSupport() {}

    static void drawOfficeBriefcase(
            Canvas canvas,
            float cx,
            float cy,
            float sizePx,
            int color,
            Paint paint
    ) {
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
        canvas.drawRoundRect(
                new RectF(cx - halfW, bodyTop, cx + halfW, bodyBottom),
                sizePx * 0.16f,
                sizePx * 0.16f,
                paint
        );
        float handleW = halfW * 0.46f;
        canvas.drawArc(
                new RectF(cx - handleW, bodyTop - sizePx * 0.22f, cx + handleW, bodyTop + stroke * 0.4f),
                180f,
                180f,
                false,
                paint
        );
        float midY = bodyTop + (bodyBottom - bodyTop) * 0.46f;
        canvas.drawLine(cx - halfW + stroke * 0.4f, midY, cx + halfW - stroke * 0.4f, midY, paint);

        paint.setStyle(prevStyle);
        paint.setStrokeWidth(prevStroke);
        paint.setColor(prevColor);
    }

    static void drawTableSpade(
            Canvas canvas,
            float cx,
            float cy,
            float sizePx,
            int color,
            Paint paint
    ) {
        Paint.Style prevStyle = paint.getStyle();
        int prevColor = paint.getColor();
        float r = sizePx * 0.56f;
        Path spade = new Path();
        spade.moveTo(cx, cy - r * 0.94f);
        spade.cubicTo(
                cx + r * 0.28f, cy - r * 0.52f,
                cx + r * 0.98f, cy - r * 0.14f,
                cx + r * 0.86f, cy + r * 0.30f
        );
        spade.cubicTo(
                cx + r * 0.78f, cy + r * 0.62f,
                cx + r * 0.36f, cy + r * 0.64f,
                cx + r * 0.14f, cy + r * 0.36f
        );
        spade.lineTo(cx + r * 0.30f, cy + r * 0.90f);
        spade.lineTo(cx - r * 0.30f, cy + r * 0.90f);
        spade.lineTo(cx - r * 0.14f, cy + r * 0.36f);
        spade.cubicTo(
                cx - r * 0.36f, cy + r * 0.64f,
                cx - r * 0.78f, cy + r * 0.62f,
                cx - r * 0.86f, cy + r * 0.30f
        );
        spade.cubicTo(
                cx - r * 0.98f, cy - r * 0.14f,
                cx - r * 0.28f, cy - r * 0.52f,
                cx, cy - r * 0.94f
        );
        spade.close();
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(color);
        canvas.drawPath(spade, paint);
        paint.setStyle(prevStyle);
        paint.setColor(prevColor);
    }

    static void drawCustomizeFooter(
            Canvas canvas,
            RectF panelRect,
            float divY,
            float footerH,
            float density,
            boolean light,
            int primaryText,
            Paint paint,
            Paint textPaint
    ) {
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(1f * density);
        paint.setColor(light ? 0x1F262018 : 0x24FFFFFF);
        canvas.drawLine(
                panelRect.left + 14f * density,
                divY,
                panelRect.right - 14f * density,
                divY,
                paint
        );
        textPaint.setTextAlign(Paint.Align.CENTER);
        textPaint.setTextSize(12f * density);
        textPaint.setFakeBoldText(false);
        textPaint.setColor(Color.argb(
                165,
                Color.red(primaryText),
                Color.green(primaryText),
                Color.blue(primaryText)
        ));
        canvas.drawText("自定义", panelRect.centerX(), divY + footerH * 0.58f, textPaint);
    }
}

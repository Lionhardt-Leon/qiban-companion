package com.qiban.companion;

/**
 * Pure-JVM layout calculator for {@link EdgeQuickRailView}.
 * Keeps all visible slots and the optional "自定义" footer strictly within the safe viewport
 * on short landscape screens while reserving bottom composer clearance on tall portrait screens.
 */
final class EdgeQuickRailLayoutSupport {
    static final float PREFERRED_SLOT_DP = 54f;
    static final float MIN_SLOT_DP = 36f;
    static final float PREFERRED_FOOTER_DP = 38f;
    static final float MIN_FOOTER_DP = 30f;
    static final float DEFAULT_PAD_V_DP = 8f;
    static final float COMPACT_PAD_V_DP = 5f;
    static final float PORTRAIT_HEIGHT_THRESHOLD_DP = 520f;
    static final float PORTRAIT_TOP_MARGIN_DP = 24f;
    static final float PORTRAIT_BOTTOM_COMPOSER_MARGIN_DP = 84f;
    static final float COMPACT_TOP_MARGIN_DP = 8f;
    static final float COMPACT_BOTTOM_MARGIN_DP = 8f;

    record LayoutSpec(
            float slotHeightPx,
            float footerHeightPx,
            float padVPx,
            float anchorTopPx,
            float panelTopPx,
            float panelHeightPx,
            float minTopPx,
            float maxBottomPx
    ) {}

    private EdgeQuickRailLayoutSupport() {}

    static LayoutSpec compute(
            int containerHeightPx,
            int slotCount,
            float density,
            boolean includeFooter,
            float rawY
    ) {
        int count = Math.max(1, slotCount);
        float d = Math.max(0.5f, density);
        float h = Math.max(1f, containerHeightPx);
        float heightDp = h / d;
        boolean tallPortrait = heightDp >= PORTRAIT_HEIGHT_THRESHOLD_DP;

        float minTopPx = (tallPortrait ? PORTRAIT_TOP_MARGIN_DP : COMPACT_TOP_MARGIN_DP) * d;
        float bottomReservePx = (tallPortrait ? PORTRAIT_BOTTOM_COMPOSER_MARGIN_DP : COMPACT_BOTTOM_MARGIN_DP) * d;
        float maxBottomPx = Math.max(minTopPx + 1f, h - bottomReservePx);
        float available = Math.max(1f, maxBottomPx - minTopPx);

        float slotH = PREFERRED_SLOT_DP * d;
        float footerH = includeFooter ? PREFERRED_FOOTER_DP * d : 0f;
        float padV = DEFAULT_PAD_V_DP * d;

        if (count * slotH + footerH + padV * 2f > available) {
            padV = COMPACT_PAD_V_DP * d;
            footerH = includeFooter ? MIN_FOOTER_DP * d : 0f;
            float usableForSlots = Math.max(0f, available - footerH - padV * 2f);
            float fitSlot = usableForSlots / count;
            float minSlot = MIN_SLOT_DP * d;
            if (fitSlot >= minSlot) {
                slotH = Math.min(PREFERRED_SLOT_DP * d, fitSlot);
            } else {
                // Ultra-short screen fallback: scale proportionally so nothing clips.
                float totalMin = count * minSlot + footerH + padV * 2f;
                float scale = Math.min(1f, available / Math.max(1f, totalMin));
                slotH = minSlot * scale;
                footerH = footerH * scale;
                padV = padV * scale;
            }
        }

        float panelH = count * slotH + footerH + padV * 2f;
        float maxPanelTop = Math.max(minTopPx, maxBottomPx - panelH);
        float desiredPanelTop = rawY - slotH * 0.5f - padV;
        float panelTop = Math.max(minTopPx, Math.min(maxPanelTop, desiredPanelTop));
        float anchorTop = panelTop + padV;

        return new LayoutSpec(slotH, footerH, padV, anchorTop, panelTop, panelH, minTopPx, maxBottomPx);
    }
}

package com.qiban.companion;

import static org.junit.Assert.*;

import org.junit.Test;

public class EdgeQuickRailLayoutSupportTest {
    @Test
    public void landscape360dpFitsSevenSlotsAndFooterWithoutOverflow() {
        float density = 3.0f;
        int heightPx = Math.round(360f * density);
        EdgeQuickRailLayoutSupport.LayoutSpec spec =
                EdgeQuickRailLayoutSupport.compute(heightPx, 7, density, true, heightPx * 0.48f);

        assertTrue("slot height must remain tappable (>= 36dp)", spec.slotHeightPx() >= 36f * density);
        assertTrue("top edge must stay within safe margin", spec.panelTopPx() >= spec.minTopPx() - 0.01f);
        assertTrue(
                "bottom edge including footer must not overflow 360dp screen",
                spec.panelTopPx() + spec.panelHeightPx() <= spec.maxBottomPx() + 0.01f
        );
        assertTrue(spec.panelTopPx() + spec.panelHeightPx() <= heightPx - 8f * density + 0.01f);
        assertEquals(spec.panelTopPx() + spec.padVPx(), spec.anchorTopPx(), 0.01f);
    }

    @Test
    public void landscape390dpFitsAllSlotsWithoutOverflow() {
        float density = 2.75f;
        int heightPx = Math.round(390f * density);
        EdgeQuickRailLayoutSupport.LayoutSpec spec =
                EdgeQuickRailLayoutSupport.compute(heightPx, 7, density, true, heightPx);

        assertTrue(spec.slotHeightPx() >= 40f * density);
        assertTrue(spec.panelTopPx() >= 8f * density - 0.01f);
        assertTrue(spec.panelTopPx() + spec.panelHeightPx() <= heightPx - 8f * density + 0.01f);
    }

    @Test
    public void portraitReservesComposerClearanceAtBottom() {
        float density = 3.0f;
        int heightPx = Math.round(800f * density);
        EdgeQuickRailLayoutSupport.LayoutSpec spec =
                EdgeQuickRailLayoutSupport.compute(heightPx, 7, density, true, heightPx * 0.95f);

        assertEquals(54f * density, spec.slotHeightPx(), 0.01f);
        assertEquals(38f * density, spec.footerHeightPx(), 0.01f);
        assertTrue(
                "tall portrait must reserve 84dp composer clearance",
                spec.panelTopPx() + spec.panelHeightPx() <= heightPx - 84f * density + 0.01f
        );
    }

    @Test
    public void ultraShortScreenScalesProportionallyInsideBounds() {
        float density = 2.0f;
        int heightPx = Math.round(240f * density);
        EdgeQuickRailLayoutSupport.LayoutSpec spec =
                EdgeQuickRailLayoutSupport.compute(heightPx, 7, density, true, 0f);

        assertTrue(spec.panelTopPx() >= spec.minTopPx() - 0.01f);
        assertTrue(spec.panelTopPx() + spec.panelHeightPx() <= spec.maxBottomPx() + 0.01f);
    }
}

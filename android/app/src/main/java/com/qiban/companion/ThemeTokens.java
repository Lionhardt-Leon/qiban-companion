package com.qiban.companion;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import java.util.Locale;

/** Phase 6C/6B Dual-Theme Native Palette & Accent Resolver synced with chat-shell/css/theme_tokens.css. */
final class ThemeTokens {
    static final String OBSIDIAN = "obsidian";
    static final String PAPER = "paper";

    static final int OBSIDIAN_CANVAS = Color.parseColor("#0C0D12");
    static final int OBSIDIAN_SURFACE = Color.parseColor("#151722");
    static final int OBSIDIAN_ELEVATED = Color.parseColor("#1C1F2E");
    static final int OBSIDIAN_ACCENT = Color.parseColor("#DFC191");
    static final int OBSIDIAN_ALT_ACCENT = Color.parseColor("#9B87F5");
    static final int OBSIDIAN_TEXT = Color.parseColor("#F3F1EC");
    static final int OBSIDIAN_MUTED = Color.parseColor("#9CA3B5");

    static final int PAPER_CANVAS = Color.parseColor("#F7F4EE");
    static final int PAPER_SURFACE = Color.parseColor("#FFFDF9");
    static final int PAPER_ELEVATED = Color.parseColor("#EFEAE0");
    static final int PAPER_ACCENT = Color.parseColor("#3B5B8C");
    static final int PAPER_ALT_ACCENT = Color.parseColor("#7C4D6B");
    static final int PAPER_TEXT = Color.parseColor("#221D17");
    static final int PAPER_MUTED = Color.parseColor("#6F6558");

    static final int ACCENT_SAGE = Color.parseColor("#4D8B72");
    static final int ACCENT_SLATE = Color.parseColor("#5B6B8C");

    private ThemeTokens() {}

    static String normalize(String raw, Context context) {
        String s = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if (PAPER.equals(s) || "light".equals(s)) return PAPER;
        if (OBSIDIAN.equals(s) || "dark".equals(s) || s.isEmpty()) return OBSIDIAN;
        if ("system".equals(s) && context != null) {
            int mask = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            return mask == Configuration.UI_MODE_NIGHT_NO ? PAPER : OBSIDIAN;
        }
        return OBSIDIAN;
    }

    static boolean isLight(String mode) {
        return PAPER.equals(mode);
    }

    static String defaultAccentId(String mode) {
        return isLight(mode) ? "daiblue" : "champagne";
    }

    static String pairedAccentId(String currentAccentId, String nextMode) {
        String id = currentAccentId == null ? "" : currentAccentId.trim().toLowerCase(Locale.ROOT);
        boolean light = isLight(nextMode);
        if ("sage".equals(id) || "slate".equals(id) || "custom".equals(id)) return id;
        if (light) {
            if ("daiblue".equals(id) || "plum".equals(id)) return id;
            if ("amethyst".equals(id)) return "plum";
            return "daiblue";
        }
        if ("champagne".equals(id) || "amethyst".equals(id)) return id;
        if ("plum".equals(id)) return "amethyst";
        return "champagne";
    }

    static int canvasColor(String mode) {
        return isLight(mode) ? PAPER_CANVAS : OBSIDIAN_CANVAS;
    }

    static int surfaceColor(String mode) {
        return isLight(mode) ? PAPER_SURFACE : OBSIDIAN_SURFACE;
    }

    static int elevatedColor(String mode) {
        return isLight(mode) ? PAPER_ELEVATED : OBSIDIAN_ELEVATED;
    }

    static int textPrimary(String mode) {
        return isLight(mode) ? PAPER_TEXT : OBSIDIAN_TEXT;
    }

    static int textSecondary(String mode) {
        return isLight(mode) ? PAPER_MUTED : OBSIDIAN_MUTED;
    }

    static int accentColor(String mode) {
        return isLight(mode) ? PAPER_ACCENT : OBSIDIAN_ACCENT;
    }

    static int accentColor(String mode, String accentId, String customHex) {
        String id = accentId == null ? "" : accentId.trim().toLowerCase(Locale.ROOT);
        switch (id) {
            case "champagne": return OBSIDIAN_ACCENT;
            case "amethyst": return OBSIDIAN_ALT_ACCENT;
            case "daiblue": return PAPER_ACCENT;
            case "plum": return PAPER_ALT_ACCENT;
            case "sage": return ACCENT_SAGE;
            case "slate": return ACCENT_SLATE;
            case "custom":
                if (customHex != null && customHex.matches("^#[0-9a-fA-F]{6}$")) {
                    try { return Color.parseColor(customHex); } catch (Exception ignored) {}
                }
                return accentColor(mode);
            default:
                return accentColor(mode);
        }
    }

    static String accentHex(String mode, String accentId, String customHex) {
        int c = accentColor(mode, accentId, customHex);
        return String.format(Locale.ROOT, "#%06X", (0xFFFFFF & c));
    }
}

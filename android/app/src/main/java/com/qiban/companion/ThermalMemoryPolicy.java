package com.qiban.companion;

/**
 * Pure-JVM 4-level thermal + low-RAM (<= 6 GiB) budget policy and ComponentCallbacks2 onTrimMemory
 * decision table. Symmetrical with iOS StageThermalPolicy and directly testable on OpenJDK 17.
 */
final class ThermalMemoryPolicy {
    static final long SIX_GIB_BYTES = 6L * 1024L * 1024L * 1024L;

    // Android PowerManager.THERMAL_STATUS_* constants mirrored to keep this policy zero-android.*.
    static final int THERMAL_STATUS_NONE = 0;
    static final int THERMAL_STATUS_LIGHT = 1;
    static final int THERMAL_STATUS_MODERATE = 2;
    static final int THERMAL_STATUS_SEVERE = 3;
    static final int THERMAL_STATUS_CRITICAL = 4;
    static final int THERMAL_STATUS_EMERGENCY = 5;
    static final int THERMAL_STATUS_SHUTDOWN = 6;

    // Android ComponentCallbacks2.TRIM_MEMORY_* constants mirrored to keep this policy zero-android.*.
    static final int TRIM_MEMORY_RUNNING_MODERATE = 5;
    static final int TRIM_MEMORY_RUNNING_LOW = 10;
    static final int TRIM_MEMORY_RUNNING_CRITICAL = 15;
    static final int TRIM_MEMORY_UI_HIDDEN = 20;
    static final int TRIM_MEMORY_BACKGROUND = 40;
    static final int TRIM_MEMORY_MODERATE = 60;
    static final int TRIM_MEMORY_COMPLETE = 80;

    enum ThermalLevel {
        NOMINAL("nominal"),
        FAIR("fair"),
        SERIOUS("serious"),
        CRITICAL("critical");

        final String wireName;

        ThermalLevel(String wireName) {
            this.wireName = wireName;
        }

        static ThermalLevel fromAndroidThermalStatus(int status) {
            if (status >= THERMAL_STATUS_CRITICAL) {
                return CRITICAL;
            }
            if (status >= THERMAL_STATUS_SEVERE) {
                return SERIOUS;
            }
            if (status >= THERMAL_STATUS_LIGHT) {
                return FAIR;
            }
            return NOMINAL;
        }

        static ThermalLevel fromSdkAndStatus(int sdkInt, int status) {
            if (sdkInt < 29) {
                return NOMINAL;
            }
            return fromAndroidThermalStatus(status);
        }
    }

    enum TrimTier {
        NONE,
        LOW_OR_HIDDEN,
        CRITICAL
    }

    static final class BudgetDecision {
        final ThermalLevel rawThermal;
        final ThermalLevel effectiveThermal;
        final String preferredRenderMode;
        final String effectiveWebMode;
        final boolean effectiveLowPower;
        final int stage2dMaxFps;
        final int maxTextureSize;
        final boolean shouldClearArchiveCache;
        final boolean shouldTeardownInactiveStage;
        final boolean isLowMemoryDevice;

        BudgetDecision(
                ThermalLevel rawThermal,
                ThermalLevel effectiveThermal,
                String preferredRenderMode,
                String effectiveWebMode,
                boolean effectiveLowPower,
                int stage2dMaxFps,
                int maxTextureSize,
                boolean shouldClearArchiveCache,
                boolean shouldTeardownInactiveStage,
                boolean isLowMemoryDevice
        ) {
            this.rawThermal = rawThermal;
            this.effectiveThermal = effectiveThermal;
            this.preferredRenderMode = preferredRenderMode;
            this.effectiveWebMode = effectiveWebMode;
            this.effectiveLowPower = effectiveLowPower;
            this.stage2dMaxFps = stage2dMaxFps;
            this.maxTextureSize = maxTextureSize;
            this.shouldClearArchiveCache = shouldClearArchiveCache;
            this.shouldTeardownInactiveStage = shouldTeardownInactiveStage;
            this.isLowMemoryDevice = isLowMemoryDevice;
        }
    }

    static final class TrimDecision {
        final TrimTier tier;
        final int level;
        final boolean releaseSpeechMemory;
        final boolean clearArchiveCache;
        final boolean clearInactiveStageCache;
        final boolean teardownInactiveStages;
        final boolean lightweightReleaseActiveStage;

        TrimDecision(
                TrimTier tier,
                int level,
                boolean releaseSpeechMemory,
                boolean clearArchiveCache,
                boolean clearInactiveStageCache,
                boolean teardownInactiveStages,
                boolean lightweightReleaseActiveStage
        ) {
            this.tier = tier;
            this.level = level;
            this.releaseSpeechMemory = releaseSpeechMemory;
            this.clearArchiveCache = clearArchiveCache;
            this.clearInactiveStageCache = clearInactiveStageCache;
            this.teardownInactiveStages = teardownInactiveStages;
            this.lightweightReleaseActiveStage = lightweightReleaseActiveStage;
        }

        boolean isNoOp() {
            return tier == TrimTier.NONE;
        }
    }

    private ThermalMemoryPolicy() {
    }

    static boolean isLowMemoryDevice(long totalMemBytes) {
        return totalMemBytes > 0L && totalMemBytes <= SIX_GIB_BYTES;
    }

    static String normalizeRenderMode(String raw) {
        if ("performance".equals(raw)) {
            return "performance";
        }
        if ("powersave".equals(raw) || "economy".equals(raw)) {
            return "powersave";
        }
        return "balanced";
    }

    static String toWebMode(String normalizedRenderMode) {
        if ("performance".equals(normalizedRenderMode)) {
            return "quality";
        }
        if ("powersave".equals(normalizedRenderMode)) {
            return "battery";
        }
        return "adaptive";
    }

    static int baseMaxTextureSize(String normalizedRenderMode) {
        if ("performance".equals(normalizedRenderMode)) {
            return 4096;
        }
        if ("powersave".equals(normalizedRenderMode)) {
            return 1024;
        }
        return 2048;
    }

    static BudgetDecision evaluateBudget(
            ThermalLevel rawThermal,
            boolean powerSaveMode,
            String preferredRenderModeRaw,
            long totalMemBytes
    ) {
        ThermalLevel raw = rawThermal != null ? rawThermal : ThermalLevel.NOMINAL;
        String preferred = normalizeRenderMode(preferredRenderModeRaw);
        String preferredWeb = toWebMode(preferred);
        int baseMaxTex = baseMaxTextureSize(preferred);
        boolean lowRam = isLowMemoryDevice(totalMemBytes);
        boolean baseLowPower = "powersave".equals(preferred) || (powerSaveMode && !"performance".equals(preferred));

        return switch (raw) {
            case NOMINAL -> new BudgetDecision(
                    ThermalLevel.NOMINAL,
                    ThermalLevel.NOMINAL,
                    preferred,
                    preferredWeb,
                    baseLowPower,
                    baseLowPower ? 20 : 30,
                    baseMaxTex,
                    false,
                    false,
                    lowRam
            );
            case FAIR -> {
                if (lowRam) {
                    // <= 6 GiB devices step down one tier earlier at FAIR (symmetric with iOS 3A).
                    yield new BudgetDecision(
                            ThermalLevel.FAIR,
                            ThermalLevel.SERIOUS,
                            preferred,
                            "powersave".equals(preferred) ? "battery" : "adaptive",
                            "powersave".equals(preferred) || powerSaveMode,
                            20,
                            Math.min(2048, baseMaxTex),
                            false,
                            false,
                            true
                    );
                }
                yield new BudgetDecision(
                        ThermalLevel.FAIR,
                        ThermalLevel.FAIR,
                        preferred,
                        preferredWeb,
                        baseLowPower,
                        baseLowPower ? 20 : 30,
                        baseMaxTex,
                        false,
                        false,
                        false
                );
            }
            case SERIOUS -> {
                if (lowRam) {
                    // <= 6 GiB devices drop HDR PostFX (battery mode) and clear 3D ZIP caches at SERIOUS.
                    yield new BudgetDecision(
                            ThermalLevel.SERIOUS,
                            ThermalLevel.SERIOUS,
                            preferred,
                            "battery",
                            true,
                            15,
                            1024,
                            true,
                            false,
                            true
                    );
                }
                yield new BudgetDecision(
                        ThermalLevel.SERIOUS,
                        ThermalLevel.SERIOUS,
                        preferred,
                        "powersave".equals(preferred) ? "battery" : "adaptive",
                        "powersave".equals(preferred) || powerSaveMode,
                        20,
                        Math.min(2048, baseMaxTex),
                        false,
                        false,
                        false
                );
            }
            case CRITICAL -> new BudgetDecision(
                    ThermalLevel.CRITICAL,
                    ThermalLevel.CRITICAL,
                    preferred,
                    "battery",
                    true,
                    15,
                    1024,
                    true,
                    true,
                    lowRam
            );
        };
    }

    /**
     * Classifies Android onTrimMemory levels respecting non-monotonic constant values:
     * RUNNING_CRITICAL (15) < UI_HIDDEN (20) < BACKGROUND (40) < MODERATE (60) < COMPLETE (80).
     */
    static TrimDecision evaluateTrimMemory(int level, boolean voiceCallActive, boolean speechBusy) {
        boolean canReleaseSpeech = !voiceCallActive && !speechBusy;
        if (level == TRIM_MEMORY_RUNNING_CRITICAL || level >= TRIM_MEMORY_COMPLETE) {
            return new TrimDecision(
                    TrimTier.CRITICAL,
                    level,
                    canReleaseSpeech,
                    true,
                    true,
                    true,
                    true
            );
        }
        if (level == TRIM_MEMORY_RUNNING_LOW
                || level == TRIM_MEMORY_UI_HIDDEN
                || level >= TRIM_MEMORY_BACKGROUND) {
            return new TrimDecision(
                    TrimTier.LOW_OR_HIDDEN,
                    level,
                    canReleaseSpeech,
                    true,
                    true,
                    false,
                    false
            );
        }
        return new TrimDecision(TrimTier.NONE, level, false, false, false, false, false);
    }
}

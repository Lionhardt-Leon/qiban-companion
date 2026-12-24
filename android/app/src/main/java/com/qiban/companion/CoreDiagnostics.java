package com.qiban.companion;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import android.os.Debug;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.PowerManager;
import android.os.Process;
import android.view.FrameMetrics;
import android.view.Window;
import java.io.File;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Standalone native core diagnostics engine (qiban-core-diag/1).
 * Strictly enforces zero secrets, zero vault sentinels, and zero chat message bodies.
 */
final class CoreDiagnostics {
    static final String SCHEMA = "qiban-core-diag/1";
    static final List<String> LEGACY_DEAD_WEIGHT_KEYS = List.of(
            "fritia_long_term_memory",
            "fritia_qiban_contact_repair_backup_v1",
            "fritia_qiban_native_archive"
    );

    private static final Object LOCK = new Object();
    private static final long PROCESS_START_NS = System.nanoTime();
    private static Double coldStartMs = null;
    private static final Map<String, TimingStat> TIMINGS = new LinkedHashMap<>();
    private static int hitchOver50Ms = 0;
    private static int hitchOver200Ms = 0;
    private static double maxHitchMs = 0.0;
    private static boolean monitorInstalled = false;
    private static HandlerThread frameMetricsThread = null;
    private static Handler frameMetricsHandler = null;
    private static Window.OnFrameMetricsAvailableListener frameMetricsListener = null;
    private static WeakReference<Window> attachedWindow = null;

    private static final ArrayDeque<JSONObject> TTS_HISTORY = new ArrayDeque<>();
    private static final Map<String, TerminationStat> TERMINATIONS = new LinkedHashMap<>();
    private static JSONObject lastStageSnapshot = null;
    private static Double lastReleaseBeforeMB = null;
    private static Double lastReleaseAfterMB = null;
    private static String lastReleaseAt = null;

    static {
        for (String surface : List.of("snowbreak", "portrait", "chat", "game")) {
            TERMINATIONS.put(surface, new TerminationStat());
        }
        ArchiveStore.timingSink = CoreDiagnostics::recordTiming;
    }

    private static final class TimingStat {
        double latestMs = 0;
        double maxMs = 0;
        int count = 0;
    }

    private static final class TerminationStat {
        int count = 0;
        String lastAt = null;
    }

    private static final Pattern DATA_B64_RE = Pattern.compile("data:[a-z0-9.+-]+/[a-z0-9.+-]+(?:;[^;,\\s\"']+)*;base64,[A-Za-z0-9+/=_-]{48,}", Pattern.CASE_INSENSITIVE);
    private static final Pattern LONG_B64_RE = Pattern.compile("\\b[A-Za-z0-9+/]{512,}={0,2}\\b");
    private static final Pattern URL_CRED_RE = Pattern.compile("((?:https?|wss?|ftp)://)([^/\\s:@\"'`<>]+):([^/\\s@\"'`<>]+)@", Pattern.CASE_INSENSITIVE);
    private static final Pattern QUERY_SECRET_RE = Pattern.compile("([?&][^=&\\s\"'`<>#]*(?:key|token|secret|auth|password|sig)[^=&\\s\"'`<>#]*=)([^&#\\s\"'`<>]+)", Pattern.CASE_INSENSITIVE);
    private static final Pattern JSON_SECRET_RE = Pattern.compile("(\"(?:authorization|x-qiban-api-key|x-api-key|api[-_]?key|password|webdavpassword|token|access[-_]?token|refresh[-_]?token|secret|auth|extrakeystext|extrattsendpointstext)\"\\s*:\\s*\")([^\"]*)(\")", Pattern.CASE_INSENSITIVE);
    private static final Pattern VAULT_RE = Pattern.compile("qiban-vault:[A-Za-z0-9._-]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern BEARER_RE = Pattern.compile("\\b(Bearer|Basic)\\s+[A-Za-z0-9._~+/=-]{6,}", Pattern.CASE_INSENSITIVE);
    private static final Pattern SK_KEY_RE = Pattern.compile("\\b(?:sk-[A-Za-z0-9._-]{4,}|rk-[A-Za-z0-9._-]{8,}|gh[pou]_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,})\\b");
    private static final Set<String> SENSITIVE_KEYS = Set.of(
            "authorization", "x-qiban-api-key", "x-api-key", "apikey", "api_key", "api-key",
            "password", "webdavpassword", "passphrase", "secret", "client_secret", "token",
            "access_token", "refresh_token", "extrakeystext", "extrattsendpointstext", "cookie"
    );

    private CoreDiagnostics() {}

    static double round1(double v) {
        if (!Double.isFinite(v)) return 0.0;
        return Math.round(v * 10.0) / 10.0;
    }

    static double round2(double v) {
        if (!Double.isFinite(v)) return 0.0;
        return Math.round(v * 100.0) / 100.0;
    }

    static String isoNow() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }

    static String defaultReportFilename() {
        SimpleDateFormat f = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US);
        return "qiban-core-diag-" + f.format(new Date()) + ".md";
    }

    // MARK: - Strict Zero-Secret / Zero-Vault Redactor

    static String redactText(String input) {
        if (input == null || input.isEmpty()) return "";
        String s = DATA_B64_RE.matcher(input).replaceAll("[base64:redacted]");
        s = LONG_B64_RE.matcher(s).replaceAll("[base64:redacted]");
        s = URL_CRED_RE.matcher(s).replaceAll("$1***:***@");
        s = QUERY_SECRET_RE.matcher(s).replaceAll("$1***");
        s = JSON_SECRET_RE.matcher(s).replaceAll("$1***$3");
        s = VAULT_RE.matcher(s).replaceAll("***");
        s = BEARER_RE.matcher(s).replaceAll("$1 ***");
        s = SK_KEY_RE.matcher(s).replaceAll("***");
        return s;
    }

    static Object redactJson(Object input, int depth) {
        if (input == null || input == JSONObject.NULL) return JSONObject.NULL;
        if (depth > 10) return "[truncated]";
        if (input instanceof String s) return redactText(s);
        if (input instanceof JSONArray arr) {
            JSONArray out = new JSONArray();
            int cap = Math.min(arr.length(), 120);
            for (int i = 0; i < cap; i++) out.put(redactJson(arr.opt(i), depth + 1));
            return out;
        }
        if (input instanceof JSONObject obj) {
            JSONObject out = new JSONObject();
            for (Iterator<String> it = obj.keys(); it.hasNext(); ) {
                String k = it.next();
                Object v = obj.opt(k);
                try {
                    if (SENSITIVE_KEYS.contains(k.toLowerCase(Locale.ROOT))) {
                        out.put(k, (v instanceof String sv && sv.isEmpty()) ? "" : "***");
                    } else {
                        out.put(k, redactJson(v, depth + 1));
                    }
                } catch (JSONException ignored) {}
            }
            return out;
        }
        return input;
    }

    // MARK: - Lightweight Instrumentation Hooks

    static void installMainThreadMonitor(Activity activity) {
        if (activity == null) return;
        Window window = activity.getWindow();
        if (window == null) return;
        synchronized (LOCK) {
            Window prevWindow = attachedWindow != null ? attachedWindow.get() : null;
            if (prevWindow == window && frameMetricsListener != null) {
                monitorInstalled = true;
                return;
            }
            if (prevWindow != null && frameMetricsListener != null) {
                try { prevWindow.removeOnFrameMetricsAvailableListener(frameMetricsListener); }
                catch (Throwable ignored) {}
                frameMetricsListener = null;
                attachedWindow = null;
            }
            if (frameMetricsThread == null || !frameMetricsThread.isAlive()) {
                frameMetricsThread = new HandlerThread("qiban-frame-metrics", Process.THREAD_PRIORITY_BACKGROUND);
                frameMetricsThread.setDaemon(true);
                frameMetricsThread.start();
                frameMetricsHandler = new Handler(frameMetricsThread.getLooper());
            }
            Window.OnFrameMetricsAvailableListener listener = (w, frameMetrics, dropCountSinceLastInvocation) -> {
                if (frameMetrics == null) return;
                recordFrameDurationNs(frameMetrics.getMetric(FrameMetrics.TOTAL_DURATION));
            };
            try {
                window.addOnFrameMetricsAvailableListener(listener, frameMetricsHandler);
                frameMetricsListener = listener;
                attachedWindow = new WeakReference<>(window);
                monitorInstalled = true;
            } catch (Throwable ignored) {
                monitorInstalled = false;
            }
        }
    }

    static void uninstallMainThreadMonitor(Activity activity) {
        Window target = activity != null ? activity.getWindow() : null;
        synchronized (LOCK) {
            Window prevWindow = attachedWindow != null ? attachedWindow.get() : null;
            if (frameMetricsListener != null && (target == null || prevWindow == target)) {
                Window removeFrom = prevWindow != null ? prevWindow : target;
                if (removeFrom != null) {
                    try { removeFrom.removeOnFrameMetricsAvailableListener(frameMetricsListener); }
                    catch (Throwable ignored) {}
                }
                frameMetricsListener = null;
                attachedWindow = null;
                monitorInstalled = false;
            }
        }
    }

    static void recordFrameDurationNs(long totalNs) {
        if (totalNs <= 0L) return;
        double ms = totalNs / 1_000_000.0;
        if (!Double.isFinite(ms)) return;
        synchronized (LOCK) {
            if (ms > 50.0) hitchOver50Ms++;
            if (ms > 200.0) hitchOver200Ms++;
            if (ms > maxHitchMs) maxHitchMs = ms;
        }
    }

    static void resetFrameStatsForTest() {
        synchronized (LOCK) {
            hitchOver50Ms = 0;
            hitchOver200Ms = 0;
            maxHitchMs = 0.0;
        }
    }

    static void markColdStartReady() {
        double elapsedMs = Math.max(0.0, (System.nanoTime() - PROCESS_START_NS) / 1_000_000.0);
        synchronized (LOCK) {
            if (coldStartMs == null) coldStartMs = elapsedMs;
        }
    }

    static void recordTiming(String key, double ms) {
        if (key == null || key.isEmpty() || !Double.isFinite(ms) || ms < 0) return;
        synchronized (LOCK) {
            TimingStat stat = TIMINGS.computeIfAbsent(key, k -> new TimingStat());
            stat.latestMs = ms;
            if (ms > stat.maxMs) stat.maxMs = ms;
            stat.count++;
        }
    }

    static void recordWebViewTerminated(String surface) {
        if (surface == null || surface.isEmpty()) return;
        String now = isoNow();
        synchronized (LOCK) {
            TerminationStat stat = TERMINATIONS.computeIfAbsent(surface, k -> new TerminationStat());
            stat.count++;
            stat.lastAt = now;
        }
    }

    static void recordTtsSynthesis(String engine, String voiceID, String backend, boolean fallback,
                                   double elapsedMs, double audioSec, boolean ok, String error) {
        double safeAudio = Math.max(0.0, audioSec);
        double rtf = safeAudio > 0.001 ? (Math.max(0.0, elapsedMs) / 1000.0) / safeAudio : 0.0;
        JSONObject row = new JSONObject();
        try {
            row.put("ts", isoNow());
            row.put("engine", engine == null ? "hq" : engine);
            row.put("voiceID", redactText(voiceID == null ? "" : voiceID));
            row.put("backend", redactText(backend == null ? "CPU" : backend));
            row.put("fallback", fallback);
            row.put("elapsedMs", round1(elapsedMs));
            row.put("audioSec", round2(safeAudio));
            row.put("rtf", round2(rtf));
            row.put("ok", ok);
            if (error != null && !error.isEmpty()) row.put("error", redactText(error));
        } catch (JSONException ignored) {}
        synchronized (LOCK) {
            TTS_HISTORY.addLast(row);
            while (TTS_HISTORY.size() > 16) TTS_HISTORY.removeFirst();
        }
    }

    static void recordBreadcrumb(File cacheDir, String voice, String stage, String state) {
        if (cacheDir == null) return;
        try {
            JSONObject obj = new JSONObject()
                    .put("voice", voice == null ? "" : voice.substring(0, Math.min(120, voice.length())))
                    .put("stage", stage == null ? "" : stage)
                    .put("state", state == null ? "" : state)
                    .put("time", isoNow());
            FilesSupport.atomic(new File(cacheDir, "speech-last-stage.json"), obj.toString());
        } catch (Exception ignored) {}
    }

    static JSONObject readBreadcrumb(File cacheDir) {
        JSONObject out = new JSONObject();
        if (cacheDir == null) return out;
        File f = new File(cacheDir, "speech-last-stage.json");
        if (!f.isFile() || f.length() > 4096) return out;
        try {
            JSONObject raw = FilesSupport.json(f, 4096);
            for (Iterator<String> it = raw.keys(); it.hasNext(); ) {
                String k = it.next();
                out.put(k, redactText(raw.optString(k, "")));
            }
            if ("running".equals(raw.optString("state"))) {
                out.put("incompleteWarning", "上次本机合成未正常结束，停留阶段：" + raw.optString("stage", "未知"));
            }
        } catch (Exception ignored) {}
        return out;
    }

    static void updateStageSnapshot(JSONObject stageMetrics) {
        if (stageMetrics == null) return;
        Object clean = redactJson(stageMetrics, 0);
        if (clean instanceof JSONObject obj) {
            synchronized (LOCK) { lastStageSnapshot = obj; }
        }
    }

    static void recordMemoryRelease(double beforeNativeMB, double afterNativeMB) {
        synchronized (LOCK) {
            lastReleaseBeforeMB = beforeNativeMB;
            lastReleaseAfterMB = afterNativeMB;
            lastReleaseAt = isoNow();
        }
    }

    // MARK: - Probes

    static JSONObject memoryProbe(Context context) {
        JSONObject out = new JSONObject();
        try {
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            ActivityManager am = context != null ? (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE) : null;
            if (am != null) am.getMemoryInfo(mi);
            long nativeAlloc = Debug.getNativeHeapAllocatedSize();
            long nativeSize = Debug.getNativeHeapSize();
            Runtime rt = Runtime.getRuntime();
            long jvmTotal = rt.totalMemory();
            long jvmUsed = jvmTotal - rt.freeMemory();
            long jvmMax = rt.maxMemory();
            out.put("availMemBytes", mi.availMem);
            out.put("availMemMB", round1(mi.availMem / 1_048_576.0));
            out.put("totalMemBytes", mi.totalMem);
            out.put("totalMemMB", round1(mi.totalMem / 1_048_576.0));
            out.put("thresholdBytes", mi.threshold);
            out.put("lowMemory", mi.lowMemory);
            out.put("nativeHeapAllocatedBytes", nativeAlloc);
            out.put("nativeHeapAllocatedMB", round1(nativeAlloc / 1_048_576.0));
            out.put("nativeHeapSizeBytes", nativeSize);
            out.put("jvmUsedBytes", jvmUsed);
            out.put("jvmUsedMB", round1(jvmUsed / 1_048_576.0));
            out.put("jvmTotalBytes", jvmTotal);
            out.put("jvmMaxBytes", jvmMax);
            out.put("jvmMaxMB", round1(jvmMax / 1_048_576.0));
            synchronized (LOCK) {
                if (lastReleaseAt != null && lastReleaseBeforeMB != null && lastReleaseAfterMB != null) {
                    out.put("lastReleaseBeforeMB", round1(lastReleaseBeforeMB));
                    out.put("lastReleaseAfterMB", round1(lastReleaseAfterMB));
                    out.put("lastReleaseDeltaMB", round1(lastReleaseAfterMB - lastReleaseBeforeMB));
                    out.put("lastReleaseAt", lastReleaseAt);
                }
            }
        } catch (Exception ignored) {}
        return out;
    }

    static JSONObject mainThreadProbe() {
        JSONObject out = new JSONObject();
        try {
            synchronized (LOCK) {
                out.put("monitorInstalled", monitorInstalled);
                out.put("monitorMode", "frameMetrics");
                out.put("hitchOver50Ms", hitchOver50Ms);
                out.put("hitchOver200Ms", hitchOver200Ms);
                out.put("maxHitchMs", round1(maxHitchMs));
                out.put("coldStartMs", coldStartMs != null ? round1(coldStartMs) : JSONObject.NULL);
                putTiming(out, "archiveLoadMs", false);
                putTiming(out, "archiveCommitMs", true);
                putTiming(out, "chatBootstrapMs", true);
                TimingStat zip = TIMINGS.get("schemeZipInflateMaxMs");
                out.put("schemeZipInflateMaxMs", zip != null ? round1(zip.maxMs) : JSONObject.NULL);
                out.put("schemeZipInflateCount", zip != null ? zip.count : 0);
            }
        } catch (JSONException ignored) {}
        return out;
    }

    private static void putTiming(JSONObject out, String key, boolean includeMax) throws JSONException {
        TimingStat stat = TIMINGS.get(key);
        out.put(key, stat != null ? round1(stat.latestMs) : JSONObject.NULL);
        if (includeMax) {
            out.put(key.replace("Ms", "MaxMs"), stat != null ? round1(stat.maxMs) : JSONObject.NULL);
            out.put(key.replace("Ms", "Count"), stat != null ? stat.count : 0);
        }
    }

    static JSONObject[] collectStorageAndHygiene(File archiveFile, File chatStateDir) {
        JSONObject storage = new JSONObject();
        JSONObject hygiene = new JSONObject();
        try {
            long archiveBytes = (archiveFile != null && archiveFile.isFile()) ? archiveFile.length() : 0L;
            long chatTotalBytes = 0L;
            List<KeySize> keySizes = new ArrayList<>();
            List<String> leakedKeys = new ArrayList<>();
            if (chatStateDir != null && chatStateDir.isDirectory()) {
                File[] files = chatStateDir.listFiles(f -> f.isFile() && f.getName().endsWith(".json"));
                if (files != null) {
                    for (File f : files) {
                        chatTotalBytes += f.length();
                        if (f.length() > 2L * FilesSupport.CHAT_RECORD_LIMIT + 4096) continue;
                        try {
                            JSONObject row = FilesSupport.json(f, 2 * FilesSupport.CHAT_RECORD_LIMIT + 4096);
                            String key = row.optString("key", "");
                            String value = row.optString("value", "");
                            if (key.isEmpty()) continue;
                            long valBytes = value.getBytes(StandardCharsets.UTF_8).length;
                            keySizes.add(new KeySize(key, valBytes));
                            if (SecretVault.SETTING_KEYS.contains(key) && SecretVault.hasPlaintextSecret(key, value)) {
                                leakedKeys.add(key);
                            }
                        } catch (Exception ignored) {}
                    }
                }
            }
            keySizes.sort((a, b) -> Long.compare(b.bytes, a.bytes));
            Collections.sort(leakedKeys);

            JSONArray top5 = new JSONArray();
            for (int i = 0; i < Math.min(5, keySizes.size()); i++) {
                KeySize ks = keySizes.get(i);
                top5.put(new JSONObject()
                        .put("key", ks.key)
                        .put("bytes", ks.bytes)
                        .put("vaultProtected", SecretVault.SETTING_KEYS.contains(ks.key))
                        .put("legacyDeadWeight", LEGACY_DEAD_WEIGHT_KEYS.contains(ks.key)));
            }
            JSONObject legacyByKey = new JSONObject();
            long legacyTotal = 0L;
            for (KeySize ks : keySizes) {
                if (LEGACY_DEAD_WEIGHT_KEYS.contains(ks.key)) {
                    legacyByKey.put(ks.key, ks.bytes);
                    legacyTotal += ks.bytes;
                }
            }

            storage.put("archiveFile", archiveFile != null ? archiveFile.getName() : "archive.json");
            storage.put("archiveBytes", archiveBytes);
            storage.put("archiveExists", archiveFile != null && archiveFile.isFile());
            storage.put("chatStateTotalBytes", chatTotalBytes);
            storage.put("chatStateKeyCount", keySizes.size());
            storage.put("topChatStateKeys", top5);
            storage.put("unifiedMemoryIndex", new JSONObject()
                    .put("supported", false)
                    .put("dbBytes", 0)
                    .put("walBytes", 0)
                    .put("entryCount", 0));
            storage.put("legacyDeadWeight", new JSONObject()
                    .put("totalBytes", legacyTotal)
                    .put("keys", legacyByKey));

            List<String> sortedProtected = new ArrayList<>(SecretVault.protectedKeys());
            Collections.sort(sortedProtected);
            boolean groupTtsProtected = SecretVault.SETTING_KEYS.contains("fritia_qiban_group_tts_v1");
            boolean groupPoolProtected = SecretVault.SETTING_KEYS.contains("fritia_qiban_group_pool_v1");
            String status = (!leakedKeys.isEmpty() || !groupTtsProtected || !groupPoolProtected)
                    ? "fail"
                    : (legacyTotal > 1_048_576L ? "warn" : "pass");
            hygiene.put("status", status);
            hygiene.put("vaultProtectedKeys", new JSONArray(sortedProtected));
            hygiene.put("groupTtsProtected", groupTtsProtected);
            hygiene.put("groupPoolProtected", groupPoolProtected);
            hygiene.put("plaintextLeakDetected", !leakedKeys.isEmpty());
            hygiene.put("plaintextLeakKeys", new JSONArray(leakedKeys));
            hygiene.put("legacyJunkBytes", legacyTotal);
            hygiene.put("legacyJunkKeys", legacyByKey);
        } catch (JSONException ignored) {}
        return new JSONObject[]{storage, hygiene};
    }

    private record KeySize(String key, long bytes) {}

    static String unifiedThermalState(PowerManager pm) {
        if (pm == null || Build.VERSION.SDK_INT < 29) return "nominal";
        int status = pm.getCurrentThermalStatus();
        if (status >= PowerManager.THERMAL_STATUS_CRITICAL) return "critical";
        if (status >= PowerManager.THERMAL_STATUS_SEVERE) return "serious";
        if (status >= PowerManager.THERMAL_STATUS_LIGHT) return "fair";
        return "nominal";
    }

    static JSONObject collect(MainActivity activity, JSONObject input) {
        JSONObject incomingStage = input != null ? input.optJSONObject("stage") : null;
        if (incomingStage != null) updateStageSnapshot(incomingStage);
        boolean includeMarkdown = input != null && input.optBoolean("includeMarkdown", false);

        File archiveFile = activity.store != null ? activity.store.activeFile() : null;
        File chatStateDir = activity.packs != null ? activity.packs.stateDir() : null;
        JSONObject[] sh = collectStorageAndHygiene(archiveFile, chatStateDir);

        JSONObject mem = memoryProbe(activity);
        JSONObject mt = mainThreadProbe();
        String selectedModel = activity.selectedModelPref();
        boolean isPortrait = selectedModel != null && selectedModel.startsWith("portrait:");
        String activeEngine = isPortrait ? "portrait" : (selectedModel != null && PackLibrary.SUPPORTED_CHARACTERS.contains(selectedModel) ? "snowbreak" : "generic");

        JSONObject stage = new JSONObject();
        try {
            stage.put("activeEngine", activeEngine);
            synchronized (LOCK) {
                if (lastStageSnapshot != null) {
                    for (Iterator<String> it = lastStageSnapshot.keys(); it.hasNext(); ) {
                        String k = it.next();
                        stage.put(k, lastStageSnapshot.opt(k));
                    }
                }
            }
            if (!stage.has("rafSleepCheck")) {
                stage.put("rafSleepCheck", new JSONObject()
                        .put("surface", activeEngine)
                        .put("verified", false)
                        .put("paused", !"home".equals(activity.activeSurface()) || activity.isSuspendedState())
                        .put("windowMs", 500));
            }
        } catch (JSONException ignored) {}

        JSONObject ttsOnnx = new JSONObject();
        try {
            JSONObject pool = activity.speech != null ? activity.speech.poolSnapshot() : new JSONObject();
            String computeMode = "automatic";
            try {
                if (activity.store != null) computeMode = activity.store.settings().getJSONObject("speech").optString("computeMode", "automatic");
            } catch (Exception ignored) {}
            JSONArray recents = new JSONArray();
            synchronized (LOCK) {
                for (JSONObject r : TTS_HISTORY) recents.put(r);
            }
            ttsOnnx.put("breadcrumb", readBreadcrumb(activity.cacheDirectory()));
            ttsOnnx.put("sharedBertResident", NeuralVoice.isSharedBertResident());
            ttsOnnx.put("localVoicePool", pool);
            ttsOnnx.put("computeMode", computeMode);
            ttsOnnx.put("recentSyntheses", recents);
        } catch (JSONException ignored) {}

        JSONObject webviews = new JSONObject();
        try {
            String activeSurface = activity.activeSurface();
            boolean suspended = activity.isSuspendedState();
            boolean homeMounted = activity.isSurfaceMounted("home");
            webviews.put("snowbreak", surfaceRow("snowbreak", homeMounted && !isPortrait, "home".equals(activeSurface) && !isPortrait && !suspended, homeMounted && !isPortrait, suspended || !"home".equals(activeSurface)));
            webviews.put("portrait", surfaceRow("portrait", homeMounted && isPortrait, "home".equals(activeSurface) && isPortrait && !suspended, homeMounted && isPortrait, suspended || !"home".equals(activeSurface)));
            webviews.put("chat", surfaceRow("chat", activity.isSurfaceMounted("chat"), "chat".equals(activeSurface) && !suspended, activity.isSurfaceMounted("chat"), suspended || !"chat".equals(activeSurface)));
            webviews.put("game", surfaceRow("game", activity.isSurfaceMounted("game"), "game".equals(activeSurface) && !suspended, activity.isSurfaceMounted("game"), suspended || !"game".equals(activeSurface)));
            webviews.put("chatServer", new JSONObject().put("supported", false).put("mode", "LocalOrigin-WebViewAsset"));
        } catch (JSONException ignored) {}

        JSONObject thermalBudget = new JSONObject();
        try {
            PowerManager pm = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
            String thermal = unifiedThermalState(pm);
            boolean lowPower = pm != null && pm.isPowerSaveMode();
            String renderMode = activity.renderQualityPref();
            int maxTex = "performance".equals(renderMode) ? 4096 : ("powersave".equals(renderMode) ? 1024 : 2048);
            thermalBudget.put("thermalState", thermal);
            thermalBudget.put("lowPowerMode", lowPower);
            thermalBudget.put("renderMode", renderMode);
            thermalBudget.put("maxTextureSize", maxTex);
            thermalBudget.put("onnxBudget", new JSONObject()
                    .put("poolLimit", 3)
                    .put("threads", Math.min(4, Math.max(2, Runtime.getRuntime().availableProcessors() / 2))));
        } catch (JSONException ignored) {}

        JSONObject raw = new JSONObject();
        try {
            raw.put("schema", SCHEMA);
            raw.put("generatedAt", isoNow());
            raw.put("platform", "android");
            raw.put("appVersion", BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")");
            raw.put("device", Build.MANUFACTURER + " " + Build.MODEL + " · Android " + Build.VERSION.RELEASE);
            raw.put("memory", mem);
            raw.put("stage", stage);
            raw.put("mainThread", mt);
            raw.put("storage", sh[0]);
            raw.put("ttsOnnx", ttsOnnx);
            raw.put("webviews", webviews);
            raw.put("thermalBudget", thermalBudget);
            raw.put("hygiene", sh[1]);
        } catch (JSONException ignored) {}

        JSONObject safe = (JSONObject) redactJson(raw, 0);
        if (includeMarkdown) {
            try { safe.put("markdown", renderMarkdown(safe)); } catch (JSONException ignored) {}
        }
        return safe;
    }

    private static JSONObject surfaceRow(String name, boolean mounted, boolean visible, boolean ready, boolean paused) throws JSONException {
        int count;
        String lastAt;
        synchronized (LOCK) {
            TerminationStat st = TERMINATIONS.get(name);
            count = st != null ? st.count : 0;
            lastAt = st != null ? st.lastAt : null;
        }
        return new JSONObject()
                .put("mounted", mounted)
                .put("visible", visible)
                .put("ready", ready)
                .put("paused", paused)
                .put("terminatedCount", count)
                .put("lastTerminatedAt", lastAt == null ? JSONObject.NULL : lastAt);
    }

    // MARK: - Markdown Exporter (aligned with qiban-diag/1)

    static String renderMarkdown(JSONObject rawSnapshot) {
        JSONObject s = rawSnapshot == null ? new JSONObject() : (JSONObject) redactJson(rawSnapshot, 0);
        JSONObject mem = s.optJSONObject("memory"); if (mem == null) mem = new JSONObject();
        JSONObject stg = s.optJSONObject("stage"); if (stg == null) stg = new JSONObject();
        JSONObject mt = s.optJSONObject("mainThread"); if (mt == null) mt = new JSONObject();
        JSONObject sto = s.optJSONObject("storage"); if (sto == null) sto = new JSONObject();
        JSONObject tts = s.optJSONObject("ttsOnnx"); if (tts == null) tts = new JSONObject();
        JSONObject wv = s.optJSONObject("webviews"); if (wv == null) wv = new JSONObject();
        JSONObject th = s.optJSONObject("thermalBudget"); if (th == null) th = new JSONObject();
        JSONObject hyg = s.optJSONObject("hygiene"); if (hyg == null) hyg = new JSONObject();

        StringBuilder sb = new StringBuilder();
        sb.append("# 栖伴核心本体原生自检报告（Core Native Diagnostics）\n\n");
        sb.append("- **Schema**: `").append(cell(s.optString("schema", SCHEMA))).append("`\n");
        sb.append("- **生成时间**: `").append(cell(s.optString("generatedAt", "—"))).append("`\n");
        sb.append("- **平台与设备**: `").append(cell(s.optString("platform", "android"))).append("` · `")
                .append(cell(s.optString("device", "—"))).append("` · 版本 `").append(cell(s.optString("appVersion", "—"))).append("`\n");
        sb.append("- **隐私脱敏**: 严格执行零 API 密钥、零 Vault 哨兵、零聊天正文与零 Base64 载荷脱敏。\n\n");

        sb.append("## 1. 内存占用（memory）\n");
        sb.append("- 系统可用 / 总内存: **").append(cell(mem.opt("availMemMB"))).append(" MB** / **").append(cell(mem.opt("totalMemMB"))).append(" MB** · `lowMemory`=`").append(cell(mem.opt("lowMemory"))).append("`\n");
        sb.append("- Native Heap 已分配: **").append(cell(mem.opt("nativeHeapAllocatedMB"))).append(" MB** · JVM Heap: **").append(cell(mem.opt("jvmUsedMB"))).append(" MB** / ").append(cell(mem.opt("jvmMaxMB"))).append(" MB\n");
        if (mem.has("lastReleaseAt")) {
            sb.append("- 最近释放缓存: ").append(cell(mem.opt("lastReleaseBeforeMB"))).append(" MB → ").append(cell(mem.opt("lastReleaseAfterMB"))).append(" MB (Δ ").append(cell(mem.opt("lastReleaseDeltaMB"))).append(" MB)\n");
        }

        sb.append("\n## 2. 舞台与渲染（stage）\n");
        sb.append("- 当前引擎: `").append(cell(stg.optString("activeEngine", "—"))).append("`\n");
        JSONObject sb3d = stg.optJSONObject("snowbreak");
        if (sb3d != null) {
            JSONObject perf = sb3d.optJSONObject("performance"); if (perf == null) perf = new JSONObject();
            JSONObject tex = sb3d.optJSONObject("textureBudget"); if (tex == null) tex = new JSONObject();
            sb.append("- 3D Snowbreak: fps=").append(cell(perf.opt("fps"))).append("/").append(cell(perf.opt("targetFPS")))
                    .append(" · frames=").append(cell(perf.opt("frames"))).append(" · drawCalls=").append(cell(perf.opt("drawCalls")))
                    .append(" · tris=").append(cell(perf.opt("triangles"))).append(" · 贴图估算=").append(cell(tex.opt("estimatedMiB"))).append("/").append(cell(tex.opt("budgetMiB"))).append(" MiB\n");
        }
        JSONObject p2d = stg.optJSONObject("portrait2d");
        if (p2d != null) {
            sb.append("- 2D Spine: fps=").append(cell(p2d.opt("fps"))).append(" · frames=").append(cell(p2d.opt("frames")))
                    .append(" · lastTriangles=").append(cell(p2d.opt("lastTriangles"))).append(" · renderer=").append(cell(p2d.opt("renderer")))
                    .append(" · isContextLost=").append(cell(p2d.opt("isContextLost"))).append("\n");
        }
        JSONObject raf = stg.optJSONObject("rafSleepCheck");
        if (raf != null) {
            sb.append("- 后台/切页 rAF 休眠验证（").append(cell(raf.opt("windowMs"))).append("ms）: surface=`").append(cell(raf.opt("surface")))
                    .append("` · verified=").append(cell(raf.opt("verified"))).append(" · paused=").append(cell(raf.opt("paused")))
                    .append(" · frameDelta=").append(cell(raf.opt("frameDelta"))).append(" · asleep=").append(cell(raf.opt("asleep"))).append("\n");
        }

        sb.append("\n## 3. 主线程与关键路径耗时（mainThread）\n");
        sb.append("- 卡顿计数: `>50ms`=").append(cell(mt.opt("hitchOver50Ms"))).append(" · `>200ms`=").append(cell(mt.opt("hitchOver200Ms"))).append(" · 最大单帧=").append(cell(mt.opt("maxHitchMs"))).append("ms\n");
        sb.append("- 关键路径: `coldStartMs`=").append(cell(mt.opt("coldStartMs"))).append(" · `archiveLoadMs`=").append(cell(mt.opt("archiveLoadMs")))
                .append(" · `archiveCommitMs`=").append(cell(mt.opt("archiveCommitMs"))).append(" (max ").append(cell(mt.opt("archiveCommitMaxMs"))).append(")")
                .append(" · `chatBootstrapMs`=").append(cell(mt.opt("chatBootstrapMs"))).append(" · `schemeZipInflateMaxMs`=").append(cell(mt.opt("schemeZipInflateMaxMs"))).append("\n");

        sb.append("\n## 4. 存储体量与死重审计（storage）\n");
        sb.append("- 主存档 `").append(cell(sto.optString("archiveFile", "archive.json"))).append("`: ").append(fmtBytes(sto.optLong("archiveBytes", 0))).append("\n");
        sb.append("- 通讯状态目录 (`chat-state`): ").append(fmtBytes(sto.optLong("chatStateTotalBytes", 0))).append("（共 ").append(sto.optInt("chatStateKeyCount", 0)).append(" 键）\n");
        JSONObject dead = sto.optJSONObject("legacyDeadWeight");
        if (dead != null) {
            sb.append("- 遗留死重键总占用: ").append(fmtBytes(dead.optLong("totalBytes", 0))).append(" · 明细: `").append(cell(dead.opt("keys"))).append("`\n");
        }
        JSONArray top = sto.optJSONArray("topChatStateKeys");
        if (top != null && top.length() > 0) {
            sb.append("\n| Top-5 fritia_* 键 | 体积 | Vault保护 | 遗留死重 |\n| --- | --- | --- | --- |\n");
            for (int i = 0; i < top.length(); i++) {
                JSONObject r = top.optJSONObject(i); if (r == null) continue;
                sb.append("| `").append(cell(r.optString("key"))).append("` | ").append(fmtBytes(r.optLong("bytes", 0)))
                        .append(" | ").append(r.optBoolean("vaultProtected")).append(" | ").append(r.optBoolean("legacyDeadWeight")).append(" |\n");
            }
        }

        sb.append("\n## 5. 离线语音与 ONNX 池（ttsOnnx）\n");
        JSONObject pool = tts.optJSONObject("localVoicePool"); if (pool == null) pool = new JSONObject();
        JSONObject crumb = tts.optJSONObject("breadcrumb"); if (crumb == null) crumb = new JSONObject();
        sb.append("- `sharedBertSession` 常驻: `").append(cell(tts.opt("sharedBertResident"))).append("` · `localVoicePool`: `")
                .append(cell(pool.opt("resident"))).append("/").append(cell(pool.opt("limit"))).append("`\n");
        sb.append("- VoiceBreadcrumb: voice=`").append(cell(crumb.opt("voice"))).append("` · stage=`").append(cell(crumb.opt("stage"))).append("` · state=`").append(cell(crumb.opt("state"))).append("`\n");
        JSONArray recents = tts.optJSONArray("recentSyntheses");
        if (recents != null && recents.length() > 0) {
            sb.append("\n| 时间 | 引擎 | 音色 | 后端 | 回退 | 耗时ms | 音频s | RTF |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n");
            int start = Math.max(0, recents.length() - 10);
            for (int i = start; i < recents.length(); i++) {
                JSONObject r = recents.optJSONObject(i); if (r == null) continue;
                sb.append("| ").append(cell(r.opt("ts"))).append(" | ").append(cell(r.opt("engine"))).append(" | ")
                        .append(cell(r.opt("voiceID"))).append(" | ").append(cell(r.opt("backend"))).append(" | ")
                        .append(cell(r.opt("fallback"))).append(" | ").append(cell(r.opt("elapsedMs"))).append(" | ")
                        .append(cell(r.opt("audioSec"))).append(" | ").append(cell(r.opt("rtf"))).append(" |\n");
            }
        } else {
            sb.append("- 最近合成记录: 暂无\n");
        }

        sb.append("\n## 6. WebView 状态（webviews）\n");
        sb.append("| 表面 | mounted | visible | ready | paused | terminatedCount | lastTerminatedAt |\n| --- | --- | --- | --- | --- | --- | --- |\n");
        for (String name : List.of("snowbreak", "portrait", "chat", "game")) {
            JSONObject r = wv.optJSONObject(name); if (r == null) r = new JSONObject();
            sb.append("| `").append(name).append("` | ").append(cell(r.opt("mounted"))).append(" | ").append(cell(r.opt("visible")))
                    .append(" | ").append(cell(r.opt("ready"))).append(" | ").append(cell(r.opt("paused"))).append(" | ")
                    .append(cell(r.opt("terminatedCount"))).append(" | ").append(cell(r.opt("lastTerminatedAt"))).append(" |\n");
        }

        sb.append("\n## 7. 热态与预算调度（thermalBudget）\n");
        sb.append("- 热态: `").append(cell(th.opt("thermalState"))).append("` · 省电模式: `").append(cell(th.opt("lowPowerMode")))
                .append("` · 渲染档位: `").append(cell(th.opt("renderMode"))).append("` · 最大贴图: `").append(cell(th.opt("maxTextureSize"))).append("px`\n");

        sb.append("\n## 8. 安全卫生与 Vault 校验（hygiene）\n");
        sb.append("- 状态: **").append(cell(hyg.optString("status", "unknown")).toUpperCase(Locale.ROOT))
                .append("** · group_tts 纳管: `").append(cell(hyg.opt("groupTtsProtected")))
                .append("` · group_pool 纳管: `").append(cell(hyg.opt("groupPoolProtected"))).append("`\n");
        sb.append("- 明文密钥泄漏检测: detected=`").append(cell(hyg.opt("plaintextLeakDetected")))
                .append("` · leakedKeys=`").append(cell(hyg.opt("plaintextLeakKeys")))
                .append("` · 遗留垃圾键: ").append(fmtBytes(hyg.optLong("legacyJunkBytes", 0))).append("\n");

        return redactText(sb.toString());
    }

    private static String cell(Object v) {
        if (v == null || v == JSONObject.NULL) return "—";
        String s = redactText(String.valueOf(v)).replace("|", "\\|").replace("\n", " ").trim();
        return s.isEmpty() ? "—" : s;
    }

    private static String fmtBytes(long bytes) {
        if (bytes >= 1_048_576L) return String.format(Locale.US, "%.2f MB", bytes / 1_048_576.0);
        return String.format(Locale.US, "%.1f KB", bytes / 1024.0);
    }
}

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

    static final StreamingTtsTelemetryStore STREAMING_TTS_TELEMETRY = new StreamingTtsTelemetryStore();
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
    private static final Pattern JSON_SECRET_RE = Pattern.compile("(\"(?:authorization|x-qiban-api-key|x-api-key|x-qw-api-key|api[-_]?key|serper[-_]?api[-_]?key|qweather[-_]?api[-_]?key|password|webdavpassword|token|access[-_]?token|refresh[-_]?token|secret|auth|extrakeystext|extrattsendpointstext)\"\\s*:\\s*\")([^\"]*)(\")", Pattern.CASE_INSENSITIVE);
    private static final Pattern VAULT_RE = Pattern.compile("qiban-vault:[A-Za-z0-9._-]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern BEARER_RE = Pattern.compile("\\b(Bearer|Basic)\\s+[A-Za-z0-9._~+/=-]{6,}", Pattern.CASE_INSENSITIVE);
    private static final Pattern SK_KEY_RE = Pattern.compile("\\b(?:sk-[A-Za-z0-9._-]{4,}|rk-[A-Za-z0-9._-]{8,}|gh[pou]_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,})\\b");
    private static final Set<String> SENSITIVE_KEYS = Set.of(
            "authorization", "x-qiban-api-key", "x-api-key", "x-qw-api-key", "apikey", "api_key", "api-key",
            "serperapikey", "serper_api_key", "qweatherapikey",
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
        recordTtsSynthesis(engine, voiceID, backend, fallback, elapsedMs, audioSec, ok, error, false);
    }

    static void recordTtsSynthesis(String engine, String voiceID, String backend, boolean fallback,
                                   double elapsedMs, double audioSec, boolean ok, String error, boolean streaming) {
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
        if (ok && !streaming) {
            STREAMING_TTS_TELEMETRY.recordOneshotSynthesis(elapsedMs, 1);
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
        return collectStorageAndHygiene(archiveFile, chatStateDir, null, null);
    }

    static JSONObject[] collectStorageAndHygiene(
            File archiveFile,
            File chatStateDir,
            JSONObject unifiedMemoryMetrics
    ) {
        return collectStorageAndHygiene(archiveFile, chatStateDir, unifiedMemoryMetrics, null);
    }

    static JSONObject[] collectStorageAndHygiene(
            File archiveFile,
            File chatStateDir,
            JSONObject unifiedMemoryMetrics,
            JSONObject chatStoreMetrics
    ) {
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
            storage.put(
                    "unifiedMemoryIndex",
                    unifiedMemoryMetrics != null
                            ? unifiedMemoryMetrics
                            : UnifiedMemoryWalPolicy.buildDiagnosticsJson(null, null)
            );
            storage.put(
                    "chatMessageStore",
                    chatStoreMetrics != null
                            ? chatStoreMetrics
                            : ChatMessageStoreModels.StoreMetrics.notExists().toJson(null)
            );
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
        JSONObject memoryMetrics = activity.memoryIndex != null
                ? activity.memoryIndex.snapshotDiagnosticsJson()
                : null;
        JSONObject chatStoreMetrics = AndroidChatStoreHostBridge.snapshotDiagnosticsJson(activity);
        JSONObject[] sh = collectStorageAndHygiene(archiveFile, chatStateDir, memoryMetrics, chatStoreMetrics);

        JSONObject mem = memoryProbe(activity);
        JSONObject mt = mainThreadProbe();
        String selectedModel = activity.selectedModelPref();
        boolean isPortrait = selectedModel != null && selectedModel.startsWith("portrait:");
        String activeEngine = isPortrait ? "portrait" : (selectedModel != null && PackLibrary.SUPPORTED_CHARACTERS.contains(selectedModel) ? "snowbreak" : "generic");
        JSONObject liveLifecycle = CoreDiagnosticsRuntimeSnapshot.probeHomeStageLifecycle(activity);
        JSONObject liveGalPerf = CoreDiagnosticsRuntimeSnapshot.probeChatGalPerformance(activity);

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
            if (liveLifecycle != null) {
                stage.put("stageLifecycle", liveLifecycle);
            }
            if (liveGalPerf != null) {
                stage.put("galStage", liveGalPerf);
            } else if (!stage.has("galStage")) {
                stage.put("galStage", new JSONObject()
                        .put("mounted", activity.isSurfaceMounted("chat"))
                        .put("active", false));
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
        JSONObject pool = new JSONObject();
        try {
            pool = activity.speech != null ? activity.speech.poolSnapshot() : new JSONObject();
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
            STREAMING_TTS_TELEMETRY.putInto(ttsOnnx);
        } catch (JSONException ignored) {}

        JSONObject webviews = new JSONObject();
        try {
            String activeSurface = activity.activeSurface();
            boolean suspended = activity.isSuspendedState();
            boolean homeMounted = activity.isSurfaceMounted("home");
            boolean chatMounted = activity.isSurfaceMounted("chat");
            boolean gameMounted = activity.isSurfaceMounted("game");
            boolean homeArchiveCached = activity.isHomeArchiveCached();
            JSONObject effectiveLifecycle = liveLifecycle != null ? liveLifecycle : stage.optJSONObject("stageLifecycle");
            CoreDiagnosticsRuntimeSnapshot.MountFlags mountFlags =
                    CoreDiagnosticsRuntimeSnapshot.resolveMountFlags(homeMounted, isPortrait, effectiveLifecycle);
            Map<String, WebViewRecoveryPolicy> policies =
                    CoreDiagnosticsRuntimeSnapshot.recoveryPoliciesFromActivity(activity);
            WebViewRecoveryPolicy homePolicy = policies.get("home");

            JSONObject sbRow = surfaceRow(
                    "snowbreak",
                    mountFlags.snowbreakMounted,
                    "home".equals(activeSurface) && mountFlags.snowbreakMounted && !suspended,
                    mountFlags.snowbreakMounted,
                    suspended || !"home".equals(activeSurface) || !mountFlags.snowbreakMounted
            );
            sbRow.put("hasCachedArchive", homeArchiveCached);
            CoreDiagnosticsRuntimeSnapshot.applyRecoveryToSurfaceRow(sbRow, isPortrait ? null : homePolicy, false);

            JSONObject ptRow = surfaceRow(
                    "portrait",
                    mountFlags.portraitMounted,
                    "home".equals(activeSurface) && mountFlags.portraitMounted && !suspended,
                    mountFlags.portraitMounted,
                    suspended || !"home".equals(activeSurface) || !mountFlags.portraitMounted
            );
            CoreDiagnosticsRuntimeSnapshot.applyRecoveryToSurfaceRow(ptRow, isPortrait ? homePolicy : null, false);

            JSONObject chatRow = surfaceRow(
                    "chat",
                    chatMounted,
                    "chat".equals(activeSurface) && !suspended,
                    chatMounted,
                    suspended || !"chat".equals(activeSurface)
            );
            CoreDiagnosticsRuntimeSnapshot.applyRecoveryToSurfaceRow(chatRow, policies.get("chat"), true);

            JSONObject gameRow = surfaceRow(
                    "game",
                    gameMounted,
                    "game".equals(activeSurface) && !suspended,
                    gameMounted,
                    suspended || !"game".equals(activeSurface)
            );
            CoreDiagnosticsRuntimeSnapshot.applyRecoveryToSurfaceRow(gameRow, policies.get("game"), true);

            webviews.put("snowbreak", sbRow);
            webviews.put("portrait", ptRow);
            webviews.put("chat", chatRow);
            webviews.put("game", gameRow);
            webviews.put("homeArchiveCached", homeArchiveCached);
            webviews.put("stageLifecycleSource", mountFlags.fromLifecycle ? "QibanStageLifecycle" : "fallback");
            webviews.put("recovery", CoreDiagnosticsRuntimeSnapshot.buildRecoverySummary(policies));
            webviews.put("chatServer", new JSONObject().put("supported", false).put("mode", "LocalOrigin-WebViewAsset"));
        } catch (JSONException ignored) {}

        JSONObject thermalBudget = CoreDiagnosticsRuntimeSnapshot.buildThermalBudgetFromActivity(
                activity,
                pool.optInt("limit", SpeechPlayer.LOCAL_POOL_LIMIT)
        );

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
        return CoreDiagnosticsMarkdown.renderMarkdown(rawSnapshot);
    }
}

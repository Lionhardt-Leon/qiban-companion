package com.qiban.companion;

import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM Markdown exporter and strict scalar formatter for Android CoreDiagnostics.
 * Keeps CoreDiagnostics.java lean and guarantees numeric 0/1 values are never coerced to booleans.
 */
final class CoreDiagnosticsMarkdown {
    private CoreDiagnosticsMarkdown() {
    }

    static String formatScalar(Object v) {
        if (v == null || v == JSONObject.NULL) {
            return "—";
        }
        if (v instanceof Boolean b) {
            return b ? "true" : "false";
        }
        if (v instanceof Number n) {
            double d = n.doubleValue();
            if (!Double.isFinite(d)) {
                return "—";
            }
            return String.valueOf(n);
        }
        String s = CoreDiagnostics.redactText(String.valueOf(v))
                .replace("|", "\\|")
                .replace("\n", " ")
                .trim();
        return s.isEmpty() ? "—" : s;
    }

    static String fmtBytes(long bytes) {
        if (bytes >= 1_048_576L) {
            return String.format(Locale.US, "%.2f MB", bytes / 1_048_576.0);
        }
        return String.format(Locale.US, "%.1f KB", bytes / 1024.0);
    }

    private static String bufferSize(JSONObject perf) {
        return formatScalar(perf.opt("drawingBufferWidth")) + "x" + formatScalar(perf.opt("drawingBufferHeight"));
    }

    static String renderMarkdown(JSONObject rawSnapshot) {
        JSONObject s = rawSnapshot == null ? new JSONObject() : (JSONObject) CoreDiagnostics.redactJson(rawSnapshot, 0);
        JSONObject mem = optObj(s, "memory");
        JSONObject stg = optObj(s, "stage");
        JSONObject mt = optObj(s, "mainThread");
        JSONObject sto = optObj(s, "storage");
        JSONObject tts = optObj(s, "ttsOnnx");
        JSONObject wv = optObj(s, "webviews");
        JSONObject th = optObj(s, "thermalBudget");
        JSONObject hyg = optObj(s, "hygiene");

        StringBuilder sb = new StringBuilder();
        sb.append("# 栖伴核心本体原生自检报告（Core Native Diagnostics）\n\n");
        sb.append("- **Schema**: `").append(formatScalar(s.optString("schema", CoreDiagnostics.SCHEMA))).append("`\n");
        sb.append("- **生成时间**: `").append(formatScalar(s.optString("generatedAt", "—"))).append("`\n");
        sb.append("- **平台与设备**: `").append(formatScalar(s.optString("platform", "android"))).append("` · `")
                .append(formatScalar(s.optString("device", "—"))).append("` · 版本 `")
                .append(formatScalar(s.optString("appVersion", "—"))).append("`\n");
        sb.append("- **隐私脱敏**: 严格执行零 API 密钥、零 Vault 哨兵、零聊天正文与零 Base64 载荷脱敏。\n\n");

        sb.append("## 1. 内存占用（memory）\n");
        sb.append("- 系统可用 / 总内存: **").append(formatScalar(mem.opt("availMemMB"))).append(" MB** / **")
                .append(formatScalar(mem.opt("totalMemMB"))).append(" MB** · `lowMemory`=`")
                .append(formatScalar(mem.opt("lowMemory"))).append("`\n");
        sb.append("- Native Heap 已分配: **").append(formatScalar(mem.opt("nativeHeapAllocatedMB")))
                .append(" MB** · JVM Heap: **").append(formatScalar(mem.opt("jvmUsedMB"))).append(" MB** / ")
                .append(formatScalar(mem.opt("jvmMaxMB"))).append(" MB\n");
        if (mem.has("lastReleaseAt")) {
            sb.append("- 最近释放缓存: ").append(formatScalar(mem.opt("lastReleaseBeforeMB"))).append(" MB → ")
                    .append(formatScalar(mem.opt("lastReleaseAfterMB"))).append(" MB (Δ ")
                    .append(formatScalar(mem.opt("lastReleaseDeltaMB"))).append(" MB)\n");
        }

        appendStageSection(sb, stg);
        appendMainThreadAndStorage(sb, mt, sto);
        appendTtsSection(sb, tts);
        appendWebViewsAndThermal(sb, wv, th, hyg);

        return CoreDiagnostics.redactText(sb.toString());
    }

    private static void appendStageSection(StringBuilder sb, JSONObject stg) {
        sb.append("\n## 2. 舞台与渲染（stage）\n");
        sb.append("- 当前引擎: `").append(formatScalar(stg.optString("activeEngine", "—"))).append("`\n");
        JSONObject sb3d = stg.optJSONObject("snowbreak");
        if (sb3d != null) {
            JSONObject perf = optObj(sb3d, "performance");
            JSONObject tex = optObj(sb3d, "textureBudget");
            sb.append("- 3D Snowbreak: fps=").append(formatScalar(perf.opt("fps"))).append("/")
                    .append(formatScalar(perf.opt("targetFPS"))).append(" · paused=").append(formatScalar(perf.opt("paused")))
                    .append(" · frames=").append(formatScalar(perf.opt("frames"))).append(" · frameDelta=")
                    .append(formatScalar(perf.opt("frameDelta"))).append(" · drawCalls=").append(formatScalar(perf.opt("drawCalls")))
                    .append(" · tris=").append(formatScalar(perf.opt("triangles"))).append(" · textures=")
                    .append(formatScalar(perf.opt("textures"))).append(" · pixelRatio=").append(formatScalar(perf.opt("pixelRatio")))
                    .append(" · buffer=").append(bufferSize(perf)).append(" · 贴图估算=")
                    .append(formatScalar(tex.opt("estimatedMiB"))).append("/").append(formatScalar(tex.opt("budgetMiB"))).append(" MiB\n");
        }
        JSONObject p2d = stg.optJSONObject("portrait2d");
        if (p2d != null) {
            sb.append("- 2D Spine: fps=").append(formatScalar(p2d.opt("fps"))).append(" · paused=")
                    .append(formatScalar(p2d.opt("paused"))).append(" · frames=").append(formatScalar(p2d.opt("frames")))
                    .append(" · frameDelta=").append(formatScalar(p2d.opt("frameDelta"))).append(" · drawCalls=")
                    .append(formatScalar(p2d.opt("drawCalls"))).append(" · textures=").append(formatScalar(p2d.opt("textures")))
                    .append(" · lastTriangles=").append(formatScalar(p2d.opt("lastTriangles"))).append(" · pixelRatio=")
                    .append(formatScalar(p2d.opt("pixelRatio"))).append(" · buffer=").append(bufferSize(p2d))
                    .append(" · renderer=").append(formatScalar(p2d.opt("renderer"))).append(" · isContextLost=")
                    .append(formatScalar(p2d.opt("isContextLost"))).append("\n");
        }
        JSONObject gal = stg.optJSONObject("galStage");
        if (gal != null) {
            sb.append("- 通讯 GAL 2D: active=").append(formatScalar(gal.opt("active"))).append(" · chatVisible=")
                    .append(formatScalar(gal.opt("chatVisible"))).append(" · fps=").append(formatScalar(gal.opt("fps")))
                    .append(" · paused=").append(formatScalar(gal.opt("paused"))).append(" · frames=")
                    .append(formatScalar(gal.opt("frames"))).append(" · frameDelta=").append(formatScalar(gal.opt("frameDelta")))
                    .append(" · drawCalls=").append(formatScalar(gal.opt("drawCalls"))).append(" · textures=")
                    .append(formatScalar(gal.opt("textures"))).append(" · pixelRatio=").append(formatScalar(gal.opt("pixelRatio")))
                    .append(" · buffer=").append(bufferSize(gal)).append(" · renderer=").append(formatScalar(gal.opt("renderer")))
                    .append(" · isContextLost=").append(formatScalar(gal.opt("isContextLost"))).append("\n");
        }
        JSONObject raf = stg.optJSONObject("rafSleepCheck");
        if (raf != null) {
            sb.append("- 后台/切页 rAF 休眠验证（").append(formatScalar(raf.opt("windowMs"))).append("ms）: surface=`")
                    .append(formatScalar(raf.opt("surface"))).append("` · verified=").append(formatScalar(raf.opt("verified")))
                    .append(" · paused=").append(formatScalar(raf.opt("paused"))).append(" · frameDelta=")
                    .append(formatScalar(raf.opt("frameDelta"))).append(" · asleep=").append(formatScalar(raf.opt("asleep"))).append("\n");
        }
    }

    private static void appendMainThreadAndStorage(StringBuilder sb, JSONObject mt, JSONObject sto) {
        sb.append("\n## 3. 主线程与关键路径耗时（mainThread）\n");
        sb.append("- 卡顿计数: `>50ms`=").append(formatScalar(mt.opt("hitchOver50Ms"))).append(" · `>200ms`=")
                .append(formatScalar(mt.opt("hitchOver200Ms"))).append(" · 最大单帧=").append(formatScalar(mt.opt("maxHitchMs"))).append("ms\n");
        sb.append("- 关键路径: `coldStartMs`=").append(formatScalar(mt.opt("coldStartMs"))).append(" · `archiveLoadMs`=")
                .append(formatScalar(mt.opt("archiveLoadMs"))).append(" · `archiveCommitMs`=").append(formatScalar(mt.opt("archiveCommitMs")))
                .append(" (max ").append(formatScalar(mt.opt("archiveCommitMaxMs"))).append(") · `chatBootstrapMs`=")
                .append(formatScalar(mt.opt("chatBootstrapMs"))).append(" · `schemeZipInflateMaxMs`=")
                .append(formatScalar(mt.opt("schemeZipInflateMaxMs"))).append("\n");

        sb.append("\n## 4. 存储体量与死重审计（storage）\n");
        sb.append("- 主存档 `").append(formatScalar(sto.optString("archiveFile", "archive.json"))).append("`: ")
                .append(fmtBytes(sto.optLong("archiveBytes", 0))).append("\n");
        sb.append("- 通讯状态目录 (`chat-state`): ").append(fmtBytes(sto.optLong("chatStateTotalBytes", 0)))
                .append("（共 ").append(sto.optInt("chatStateKeyCount", 0)).append(" 键）\n");
        JSONObject idx = sto.optJSONObject("unifiedMemoryIndex");
        if (idx != null) {
            sb.append("- UnifiedMemoryIndex: engine=`").append(formatScalar(idx.opt("engine")))
                    .append("` · 主库 DB=").append(fmtBytes(idx.optLong("dbBytes", 0)))
                    .append(" · WAL=").append(fmtBytes(idx.optLong("walBytes", 0)))
                    .append(" · SHM=").append(fmtBytes(idx.optLong("shmBytes", 0)))
                    .append(" · 总计=").append(fmtBytes(idx.optLong("totalBytes", 0)))
                    .append(" · WAL/DB=").append(formatScalar(idx.opt("walToDbRatio")))
                    .append("x · 条目数=").append(formatScalar(idx.opt("entryCount")));
            JSONObject ckpt = idx.optJSONObject("lastCheckpoint");
            if (ckpt != null) {
                sb.append(" · 最近Checkpoint=").append(formatScalar(ckpt.opt("mode")))
                        .append("(busy=").append(formatScalar(ckpt.opt("busy")))
                        .append(", log=").append(formatScalar(ckpt.opt("logFrames")))
                        .append(", moved=").append(formatScalar(ckpt.opt("checkpointedFrames"))).append(")");
            }
            sb.append("\n");
        }
        JSONObject cms = sto.optJSONObject("chatMessageStore");
        if (cms != null) {
            sb.append("- ChatMessageStore: exists=").append(formatScalar(cms.opt("exists")))
                    .append(" · migrated=").append(formatScalar(cms.opt("migrated")))
                    .append(" · DB=").append(fmtBytes(cms.optLong("dbBytes", 0)))
                    .append(" · WAL=").append(fmtBytes(cms.optLong("walBytes", 0)))
                    .append(" · SHM=").append(fmtBytes(cms.optLong("shmBytes", 0)))
                    .append(" · 会话=").append(formatScalar(cms.opt("conversationCount")))
                    .append(" · 消息=").append(formatScalar(cms.opt("messageCount")));
            JSONObject ckpt = cms.optJSONObject("lastCheckpoint");
            if (ckpt != null) {
                sb.append(" · 最近Checkpoint=").append(formatScalar(ckpt.opt("mode")))
                        .append("(busy=").append(formatScalar(ckpt.opt("busy")))
                        .append(", log=").append(formatScalar(ckpt.opt("logFrames")))
                        .append(", moved=").append(formatScalar(ckpt.opt("checkpointedFrames"))).append(")");
            }
            sb.append("\n");
        }
        JSONObject dead = sto.optJSONObject("legacyDeadWeight");
        if (dead != null) {
            sb.append("- 遗留死重键总占用: ").append(fmtBytes(dead.optLong("totalBytes", 0)))
                    .append(" · 明细: `").append(formatScalar(dead.opt("keys"))).append("`\n");
        }
        JSONArray top = sto.optJSONArray("topChatStateKeys");
        if (top != null && top.length() > 0) {
            sb.append("\n| Top-5 fritia_* 键 | 体积 | Vault保护 | 遗留死重 |\n| --- | --- | --- | --- |\n");
            for (int i = 0; i < top.length(); i++) {
                JSONObject r = top.optJSONObject(i);
                if (r == null) {
                    continue;
                }
                sb.append("| `").append(formatScalar(r.optString("key"))).append("` | ")
                        .append(fmtBytes(r.optLong("bytes", 0))).append(" | ")
                        .append(r.optBoolean("vaultProtected")).append(" | ")
                        .append(r.optBoolean("legacyDeadWeight")).append(" |\n");
            }
        }
    }

    private static void appendTtsSection(StringBuilder sb, JSONObject tts) {
        sb.append("\n## 5. 离线语音与 ONNX 池（ttsOnnx）\n");
        JSONObject pool = optObj(tts, "localVoicePool");
        JSONObject crumb = optObj(tts, "breadcrumb");
        sb.append("- `sharedBertSession` 常驻: `").append(formatScalar(tts.opt("sharedBertResident")))
                .append("` · `localVoicePool`: `").append(formatScalar(pool.opt("resident"))).append("/")
                .append(formatScalar(pool.opt("limit"))).append("`\n");
        sb.append("- VoiceBreadcrumb: voice=`").append(formatScalar(crumb.opt("voice"))).append("` · stage=`")
                .append(formatScalar(crumb.opt("stage"))).append("` · state=`").append(formatScalar(crumb.opt("state"))).append("`\n");
        sb.append("- 流式 TTS 指标: mode=`").append(formatScalar(tts.opt("lastPipelineMode")))
                .append("` · lastTtfaMs=").append(formatScalar(tts.opt("lastTtfaMs")))
                .append(" · firstChunkChars=").append(formatScalar(tts.opt("lastFirstChunkChars")))
                .append(" · chunks=").append(formatScalar(tts.opt("lastChunkCount")))
                .append(" · bargeInCancelMs=").append(formatScalar(tts.opt("lastBargeInCancelMs")))
                .append("\n");
        JSONArray recents = tts.optJSONArray("recentSyntheses");
        if (recents != null && recents.length() > 0) {
            sb.append("\n| 时间 | 引擎 | 音色 | 后端 | 回退 | 耗时ms | 音频s | RTF |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n");
            int start = Math.max(0, recents.length() - 10);
            for (int i = start; i < recents.length(); i++) {
                JSONObject r = recents.optJSONObject(i);
                if (r == null) {
                    continue;
                }
                sb.append("| ").append(formatScalar(r.opt("ts"))).append(" | ").append(formatScalar(r.opt("engine")))
                        .append(" | ").append(formatScalar(r.opt("voiceID"))).append(" | ").append(formatScalar(r.opt("backend")))
                        .append(" | ").append(formatScalar(r.opt("fallback"))).append(" | ").append(formatScalar(r.opt("elapsedMs")))
                        .append(" | ").append(formatScalar(r.opt("audioSec"))).append(" | ").append(formatScalar(r.opt("rtf"))).append(" |\n");
            }
        } else {
            sb.append("- 最近合成记录: 暂无\n");
        }
    }

    private static void appendWebViewsAndThermal(StringBuilder sb, JSONObject wv, JSONObject th, JSONObject hyg) {
        sb.append("\n## 6. WebView 状态（webviews）\n");
        sb.append("| 表面 | mounted | visible | ready | paused | totalTerm | lmk | crash | needsReload | exhausted | lastTerminatedAt |\n");
        sb.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n");
        for (String name : List.of("snowbreak", "portrait", "chat", "game")) {
            JSONObject r = optObj(wv, name);
            Object totalTerm = r.has("totalTerminations") ? r.opt("totalTerminations") : r.opt("terminatedCount");
            sb.append("| `").append(name).append("` | ").append(formatScalar(r.opt("mounted"))).append(" | ")
                    .append(formatScalar(r.opt("visible"))).append(" | ").append(formatScalar(r.opt("ready"))).append(" | ")
                    .append(formatScalar(r.opt("paused"))).append(" | ").append(formatScalar(totalTerm)).append(" | ")
                    .append(formatScalar(r.opt("lmkTerminations"))).append(" | ").append(formatScalar(r.opt("crashTerminations")))
                    .append(" | ").append(formatScalar(r.opt("needsReloadOnForeground"))).append(" | ")
                    .append(formatScalar(r.opt("isExhausted"))).append(" | ").append(formatScalar(r.opt("lastTerminatedAt"))).append(" |\n");
        }
        JSONObject sbRow = optObj(wv, "snowbreak");
        JSONObject ptRow = optObj(wv, "portrait");
        sb.append("- 运行态标志: `homeArchiveCached`=").append(formatScalar(wv.has("homeArchiveCached") ? wv.opt("homeArchiveCached") : sbRow.opt("hasCachedArchive")))
                .append(" · `portrait.mounted`=").append(formatScalar(ptRow.opt("mounted")))
                .append(" · `stageLifecycleSource`=").append(formatScalar(wv.opt("stageLifecycleSource"))).append("\n");

        JSONObject onnx = optObj(th, "onnxBudget");
        sb.append("\n## 7. 热态与预算调度（thermalBudget）\n");
        sb.append("- 热态: raw=`").append(formatScalar(th.has("rawThermal") ? th.opt("rawThermal") : th.opt("thermalState")))
                .append("` → effective=`").append(formatScalar(th.has("effectiveThermal") ? th.opt("effectiveThermal") : th.opt("thermalState")))
                .append("` · 低内存设备(<=6GiB)=`").append(formatScalar(th.opt("isLowMemoryDevice")))
                .append("` · 省电模式=`").append(formatScalar(th.opt("lowPowerMode"))).append("`\n");
        sb.append("- 渲染档位: preferred=`").append(formatScalar(th.opt("renderMode"))).append("` · effectiveWebMode=`")
                .append(formatScalar(th.opt("effectiveWebMode"))).append("` · 2D maxFPS=`")
                .append(formatScalar(th.opt("stage2dMaxFps"))).append("` · 最大贴图=`")
                .append(formatScalar(th.opt("maxTextureSize"))).append("px` · lastTrimLevel=`")
                .append(formatScalar(th.opt("lastTrimLevel"))).append("` · trimReleaseCount=`")
                .append(formatScalar(th.opt("trimReleaseCount"))).append("` · ONNX线程=`")
                .append(formatScalar(onnx.opt("threads"))).append("`\n");

        sb.append("\n## 8. 安全卫生与 Vault 校验（hygiene）\n");
        sb.append("- 状态: **").append(formatScalar(hyg.optString("status", "unknown")).toUpperCase(Locale.ROOT))
                .append("** · group_tts 纳管: `").append(formatScalar(hyg.opt("groupTtsProtected")))
                .append("` · group_pool 纳管: `").append(formatScalar(hyg.opt("groupPoolProtected"))).append("`\n");
        sb.append("- 明文密钥泄漏检测: detected=`").append(formatScalar(hyg.opt("plaintextLeakDetected")))
                .append("` · leakedKeys=`").append(formatScalar(hyg.opt("plaintextLeakKeys")))
                .append("` · 遗留垃圾键: ").append(fmtBytes(hyg.optLong("legacyJunkBytes", 0))).append("\n");
    }

    private static JSONObject optObj(JSONObject parent, String key) {
        JSONObject obj = parent != null ? parent.optJSONObject(key) : null;
        return obj != null ? obj : new JSONObject();
    }
}

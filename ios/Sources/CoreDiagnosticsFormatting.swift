import CoreFoundation
import Foundation
import WebKit

/// Strict-typed formatting, runtime snapshot assembly, and Markdown rendering helpers for iOS CoreDiagnostics.
/// Prevents Swift/Foundation NSNumber(0/1) -> Bool coercion bugs and keeps CoreDiagnostics.swift lean.
enum CoreDiagnosticsFormatting {
    static func isCFBoolean(_ number: NSNumber) -> Bool {
        CFGetTypeID(number) == CFBooleanGetTypeID()
    }

    static func extractBool(_ value: Any?) -> Bool? {
        guard let value, !(value is NSNull) else { return nil }
        if type(of: value) == Bool.self, let boolVal = value as? Bool {
            return boolVal
        }
        if let number = value as? NSNumber, isCFBoolean(number) {
            return number.boolValue
        }
        return nil
    }

    static func extractNumericNSNumber(_ value: Any?) -> NSNumber? {
        guard let value, !(value is NSNull) else { return nil }
        if type(of: value) == Bool.self {
            return nil
        }
        guard let number = value as? NSNumber, !isCFBoolean(number) else {
            return nil
        }
        guard number.doubleValue.isFinite else {
            return nil
        }
        return number
    }

    static func extractInt(_ value: Any?) -> Int? {
        extractNumericNSNumber(value)?.intValue
    }

    static func extractDouble(_ value: Any?) -> Double? {
        extractNumericNSNumber(value)?.doubleValue
    }

    static func formatScalar(_ value: Any?, fallback: String = "—") -> String {
        guard let value, !(value is NSNull) else { return fallback }
        if let boolVal = extractBool(value) {
            return boolVal ? "true" : "false"
        }
        if let number = extractNumericNSNumber(value) {
            return number.stringValue
        }
        let text = String(describing: value)
            .replacingOccurrences(of: "|", with: "\\|")
            .replacingOccurrences(of: "\n", with: " ")
        return text.isEmpty ? fallback : text
    }

    static func formatBytes(_ value: Any?) -> String {
        guard let bytes = extractDouble(value) else { return "—" }
        if bytes >= 1_048_576 {
            return String(format: "%.2f MB", bytes / 1_048_576)
        }
        return String(format: "%.1f KB", bytes / 1024)
    }

    static func thermalLabel(for level: StageThermalLevel) -> String {
        switch level {
        case .nominal: return "正常"
        case .fair: return "微热"
        case .serious: return "较热"
        case .critical: return "过热保护"
        }
    }

    static func buildThermalBudgetSnapshot(
        decision: StageThermalBudgetDecision,
        preferredMode: PerformanceMode,
        lowPowerMode: Bool,
        stage3dBudget: [String: Any],
        onnxBudget: [String: Any]
    ) -> [String: Any] {
        [
            "thermalState": decision.rawThermal.rawValue,
            "thermalLabel": thermalLabel(for: decision.rawThermal),
            "rawThermal": decision.rawThermal.rawValue,
            "effectiveThermal": decision.effectiveThermal.rawValue,
            "effectiveWebMode": decision.effectiveWebMode,
            "effectiveLowPower": decision.effectiveLowPower,
            "isLowMemoryDevice": decision.isLowMemoryDevice,
            "stage2dMaxFPS": decision.stage2dMaxFPS,
            "sceneKitFPS": decision.sceneKitFPS,
            "shouldClearArchiveCache": decision.shouldClearArchiveCache,
            "shouldTeardownInactiveStage": decision.shouldTeardownInactiveStage,
            "lowPowerMode": lowPowerMode,
            "renderMode": preferredMode.rawValue,
            "webRenderMode": decision.effectiveWebMode,
            "targetFPS": decision.sceneKitFPS,
            "stage3dBudget": stage3dBudget,
            "onnxBudget": onnxBudget
        ]
    }

    static func buildWebViewSurfaceRow(
        mounted: Bool,
        visible: Bool,
        ready: Bool,
        paused: Bool,
        terminatedCount: Int,
        lastTerminatedAt: String?,
        recovery: WebContentRecoveryState?,
        hasCachedArchive: Bool? = nil
    ) -> [String: Any] {
        var row: [String: Any] = [
            "mounted": mounted,
            "visible": visible,
            "ready": ready,
            "paused": paused,
            "terminatedCount": terminatedCount,
            "lastTerminatedAt": lastTerminatedAt as Any? ?? NSNull(),
            "recentReloadAttempts": recovery?.recentCrashTimestamps.count ?? 0,
            "needsReloadOnForeground": recovery?.needsReloadOnForeground ?? false,
            "exhausted": recovery?.exhausted ?? false
        ]
        if let hasCachedArchive {
            row["hasCachedArchive"] = hasCachedArchive
        }
        return row
    }

    static func buildRafSleepCheck(
        surface: String,
        windowMs: Int = 500,
        beforePerf: [String: Any]?,
        afterPerf: [String: Any]?,
        checkedAt: String = CoreDiagnostics.isoTimestamp()
    ) -> CoreRafSleepCheck {
        let before = extractInt(beforePerf?["frames"])
        let after = extractInt(afterPerf?["frames"])
        let probeDelta = extractInt(afterPerf?["frameDelta"])
        let framesDiff: Int?
        if let before, let after {
            framesDiff = max(0, after - before)
        } else {
            framesDiff = nil
        }
        let resolvedDelta: Int?
        if let framesDiff, let probeDelta {
            resolvedDelta = max(framesDiff, probeDelta)
        } else {
            resolvedDelta = framesDiff ?? probeDelta
        }
        return CoreRafSleepCheck(
            surface: surface,
            verified: resolvedDelta != nil,
            paused: true,
            windowMs: windowMs,
            framesBefore: before,
            framesAfter: after,
            frameDelta: resolvedDelta,
            probeFrameDelta: probeDelta,
            asleep: resolvedDelta.map { $0 == 0 },
            checkedAt: checkedAt
        )
    }

    @MainActor
    static func sampleGalStagePerformance(chatController: ChatModuleController?) async -> [String: Any]? {
        guard let chatController, chatController.isMounted, chatController.ready, let webView = chatController.webView else {
            return nil
        }
        let js = "window.QibanGalStage && typeof window.QibanGalStage.performance === 'function' ? window.QibanGalStage.performance() : null"
        return (try? await webView.evaluateJavaScript(js)) as? [String: Any]
    }

    private static func formatBufferSize(_ perf: [String: Any]) -> String {
        let width = formatScalar(perf["drawingBufferWidth"])
        let height = formatScalar(perf["drawingBufferHeight"])
        return "\(width)x\(height)"
    }

    static func renderMarkdown(snapshot rawSnapshot: [String: Any]) -> String {
        let s = (CoreDiagnostics.redactValue(rawSnapshot) as? [String: Any]) ?? rawSnapshot
        let mem = s["memory"] as? [String: Any] ?? [:]
        let stg = s["stage"] as? [String: Any] ?? [:]
        let mt = s["mainThread"] as? [String: Any] ?? [:]
        let sto = s["storage"] as? [String: Any] ?? [:]
        let tts = s["ttsOnnx"] as? [String: Any] ?? [:]
        let wv = s["webviews"] as? [String: Any] ?? [:]
        let th = s["thermalBudget"] as? [String: Any] ?? [:]
        let hyg = s["hygiene"] as? [String: Any] ?? [:]

        let availMemText: String = {
            if let num = extractNumericNSNumber(mem["availableMemoryMB"]) {
                return "**\(num.stringValue) MB**"
            }
            return "**不可用（模拟器/无 Jetsam 限额）**"
        }()

        var lines: [String] = [
            "# 栖伴核心本体原生自检报告（Core Native Diagnostics）",
            "",
            "- **Schema**: `\(formatScalar(s["schema"], fallback: CoreDiagnostics.schema))`",
            "- **生成时间**: `\(formatScalar(s["generatedAt"]))`",
            "- **平台与设备**: `\(formatScalar(s["platform"]))` · `\(formatScalar(s["device"]))` · 版本 `\(formatScalar(s["appVersion"]))`",
            "- **隐私脱敏**: 严格执行零 API 密钥、零 Vault 哨兵、零聊天正文与零 Base64 载荷脱敏。",
            "",
            "## 1. 内存占用（memory）",
            "- `phys_footprint`: **\(formatScalar(mem["physFootprintMB"])) MB** · `os_proc_available_memory`: \(availMemText) · 总物理内存: **\(formatScalar(mem["physicalMemoryMB"])) MB**",
            "- 余量占比: `\(formatScalar(mem["headroomRatio"]))`" + (mem["lastReleaseAt"] != nil ? " · 最近释放缓存: \(formatScalar(mem["lastReleaseBeforeMB"])) MB → \(formatScalar(mem["lastReleaseAfterMB"])) MB (Δ \(formatScalar(mem["lastReleaseDeltaMB"])) MB)" : ""),
            "",
            "## 2. 舞台与渲染（stage）",
            "- 当前引擎: `\(formatScalar(stg["activeEngine"]))`"
        ]

        if let sc = stg["sceneKit"] as? [String: Any] {
            lines.append("- SceneKit: mounted=\(formatScalar(sc["mounted"])) · active=\(formatScalar(sc["active"])) · contentScaleFactor=\(formatScalar(sc["contentScaleFactor"])) · preferredFPS=\(formatScalar(sc["preferredFramesPerSecond"]))")
        }
        if let sb = stg["snowbreak"] as? [String: Any] {
            let perf = sb["performance"] as? [String: Any] ?? [:]
            let tex = sb["textureBudget"] as? [String: Any] ?? [:]
            lines.append(
                "- 3D Snowbreak: fps=\(formatScalar(perf["fps"]))/\(formatScalar(perf["targetFPS"])) · paused=\(formatScalar(perf["paused"])) · frames=\(formatScalar(perf["frames"])) · frameDelta=\(formatScalar(perf["frameDelta"])) · drawCalls=\(formatScalar(perf["drawCalls"])) · tris=\(formatScalar(perf["triangles"])) · textures=\(formatScalar(perf["textures"])) · pixelRatio=\(formatScalar(perf["pixelRatio"])) · buffer=\(formatBufferSize(perf)) · 贴图估算=\(formatScalar(tex["estimatedMiB"]))/\(formatScalar(tex["budgetMiB"])) MiB"
            )
        }
        if let p2d = stg["portrait2d"] as? [String: Any] {
            lines.append(
                "- 2D Spine: mounted=\(formatScalar(p2d["mounted"], fallback: "true")) · fps=\(formatScalar(p2d["fps"])) · paused=\(formatScalar(p2d["paused"])) · frames=\(formatScalar(p2d["frames"])) · frameDelta=\(formatScalar(p2d["frameDelta"])) · drawCalls=\(formatScalar(p2d["drawCalls"])) · textures=\(formatScalar(p2d["textures"])) · lastTriangles=\(formatScalar(p2d["lastTriangles"])) · pixelRatio=\(formatScalar(p2d["pixelRatio"])) · buffer=\(formatBufferSize(p2d)) · renderer=\(formatScalar(p2d["renderer"])) · isContextLost=\(formatScalar(p2d["isContextLost"]))"
            )
        }
        if let gal = stg["galStage"] as? [String: Any] {
            lines.append(
                "- 通讯 GAL 2D: active=\(formatScalar(gal["active"])) · chatVisible=\(formatScalar(gal["chatVisible"])) · fps=\(formatScalar(gal["fps"])) · paused=\(formatScalar(gal["paused"])) · frames=\(formatScalar(gal["frames"])) · frameDelta=\(formatScalar(gal["frameDelta"])) · drawCalls=\(formatScalar(gal["drawCalls"])) · textures=\(formatScalar(gal["textures"])) · pixelRatio=\(formatScalar(gal["pixelRatio"])) · buffer=\(formatBufferSize(gal)) · renderer=\(formatScalar(gal["renderer"])) · isContextLost=\(formatScalar(gal["isContextLost"]))"
            )
        }
        if let raf = stg["rafSleepCheck"] as? [String: Any] {
            lines.append(
                "- 后台/切页 rAF 休眠验证（\(formatScalar(raf["windowMs"], fallback: "500"))ms）: surface=`\(formatScalar(raf["surface"]))` · verified=\(formatScalar(raf["verified"])) · paused=\(formatScalar(raf["paused"])) · frames=\(formatScalar(raf["framesBefore"]))→\(formatScalar(raf["framesAfter"])) · frameDelta=\(formatScalar(raf["frameDelta"])) · probeDelta=\(formatScalar(raf["probeFrameDelta"])) · asleep=\(formatScalar(raf["asleep"]))"
            )
        }

        lines += [
            "",
            "## 3. 主线程与关键路径耗时（mainThread）",
            "- 卡顿计数: `>50ms`=\(formatScalar(mt["hitchOver50Ms"])) · `>200ms`=\(formatScalar(mt["hitchOver200Ms"])) · 最大单帧=\(formatScalar(mt["maxHitchMs"]))ms",
            "- 关键路径: `coldStartMs`=\(formatScalar(mt["coldStartMs"])) · `archiveLoadMs`=\(formatScalar(mt["archiveLoadMs"])) · `archiveCommitMs`=\(formatScalar(mt["archiveCommitMs"])) (max \(formatScalar(mt["archiveCommitMaxMs"]))) · `chatBootstrapMs`=\(formatScalar(mt["chatBootstrapMs"])) · `schemeZipInflateMaxMs`=\(formatScalar(mt["schemeZipInflateMaxMs"]))",
            "",
            "## 4. 存储体量与死重审计（storage）",
            "- 主存档 `\(formatScalar(sto["archiveFile"]))`: \(formatBytes(sto["archiveBytes"]))",
            "- 通讯状态目录 (`ChatModule/state`): \(formatBytes(sto["chatStateTotalBytes"]))（共 \(formatScalar(sto["chatStateKeyCount"])) 键）"
        ]
        if let idx = sto["unifiedMemoryIndex"] as? [String: Any] {
            var idxLine = "- UnifiedMemoryIndex: 主库 DB=\(formatBytes(idx["dbBytes"])) · WAL=\(formatBytes(idx["walBytes"])) · SHM=\(formatBytes(idx["shmBytes"])) · 总计=\(formatBytes(idx["totalBytes"])) · WAL/DB=\(formatScalar(idx["walToDbRatio"]))x · 条目数=\(formatScalar(idx["entryCount"]))"
            if let ckpt = idx["lastCheckpoint"] as? [String: Any] {
                idxLine += " · 最近Checkpoint=\(formatScalar(ckpt["mode"]))(busy=\(formatScalar(ckpt["busy"])), log=\(formatScalar(ckpt["logFrames"])), moved=\(formatScalar(ckpt["checkpointedFrames"])))"
            }
            lines.append(idxLine)
        }
        if let cms = sto["chatMessageStore"] as? [String: Any] {
            var cmsLine = "- ChatMessageStore: exists=\(formatScalar(cms["exists"])) · migrated=\(formatScalar(cms["migrated"])) · DB=\(formatBytes(cms["dbBytes"])) · WAL=\(formatBytes(cms["walBytes"])) · SHM=\(formatBytes(cms["shmBytes"])) · 会话=\(formatScalar(cms["conversationCount"])) · 消息=\(formatScalar(cms["messageCount"]))"
            if let ckpt = cms["lastCheckpoint"] as? [String: Any] {
                cmsLine += " · 最近Checkpoint=\(formatScalar(ckpt["mode"]))(busy=\(formatScalar(ckpt["busy"])), log=\(formatScalar(ckpt["logFrames"])), moved=\(formatScalar(ckpt["checkpointedFrames"])))"
            }
            lines.append(cmsLine)
        }
        if let dead = sto["legacyDeadWeight"] as? [String: Any] {
            lines.append("- 遗留死重键总占用: \(formatBytes(dead["totalBytes"])) · 明细: `\(formatScalar(dead["keys"]))`")
        }
        if let top = sto["topChatStateKeys"] as? [[String: Any]], !top.isEmpty {
            lines += ["", "| Top-5 fritia_* 键 | 体积 | Vault保护 | 遗留死重 |", "| --- | --- | --- | --- |"]
            for row in top {
                lines.append("| `\(formatScalar(row["key"]))` | \(formatBytes(row["bytes"])) | \(formatScalar(row["vaultProtected"])) | \(formatScalar(row["legacyDeadWeight"])) |")
            }
        }

        let hqPool = tts["hqPool"] as? [String: Any] ?? [:]
        let fastPool = tts["fastPool"] as? [String: Any] ?? [:]
        let crumb = tts["breadcrumb"] as? [String: Any] ?? [:]
        lines += [
            "",
            "## 5. 离线语音与 ONNX 池（ttsOnnx）",
            "- SharedBertSessionCache 常驻: `\(formatScalar(tts["sharedBertResident"]))` · hqPool: `\(formatScalar(hqPool["resident"]))/\(formatScalar(hqPool["limit"]))` · fastPool: `\(formatScalar(fastPool["resident"]))/\(formatScalar(fastPool["limit"]))`",
            "- VoiceBreadcrumb: voice=`\(formatScalar(crumb["voice"]))` · stage=`\(formatScalar(crumb["stage"]))` · state=`\(formatScalar(crumb["state"]))` · warning=`\(formatScalar(crumb["incompleteWarning"]))`",
            StreamingTtsTelemetryStore.markdownSummaryLine(from: tts)
        ]
        if let recents = tts["recentSyntheses"] as? [[String: Any]], !recents.isEmpty {
            lines += ["", "| 时间 | 引擎 | 音色 | 后端 | 回退 | 耗时ms | 音频s | RTF |", "| --- | --- | --- | --- | --- | --- | --- | --- |"]
            for r in recents.suffix(10) {
                lines.append("| \(formatScalar(r["ts"])) | \(formatScalar(r["engine"])) | \(formatScalar(r["voiceID"])) | \(formatScalar(r["backend"])) | \(formatScalar(r["fallback"])) | \(formatScalar(r["elapsedMs"])) | \(formatScalar(r["audioSec"])) | \(formatScalar(r["rtf"])) |")
            }
        } else {
            lines.append("- 最近合成记录: 暂无")
        }

        lines += [
            "",
            "## 6. WebView 与回环服务状态（webviews）",
            "| 表面 | mounted | visible | ready | paused | terminatedCount | needsReload | exhausted | lastTerminatedAt |",
            "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"
        ]
        for name in ["snowbreak", "portrait", "chat", "game"] {
            let row = wv[name] as? [String: Any] ?? [:]
            lines.append(
                "| `\(name)` | \(formatScalar(row["mounted"])) | \(formatScalar(row["visible"])) | \(formatScalar(row["ready"])) | \(formatScalar(row["paused"])) | \(formatScalar(row["terminatedCount"])) | \(formatScalar(row["needsReloadOnForeground"])) | \(formatScalar(row["exhausted"])) | \(formatScalar(row["lastTerminatedAt"])) |"
            )
        }
        let snowRow = wv["snowbreak"] as? [String: Any] ?? [:]
        let portraitRow = wv["portrait"] as? [String: Any] ?? [:]
        lines.append(
            "- 运行态标志: `SnowbreakScheme.hasCachedArchive`=\(formatScalar(snowRow["hasCachedArchive"] ?? wv["snowbreakArchiveCached"])) · `portrait.mounted(view!=nil)`=\(formatScalar(portraitRow["mounted"]))"
        )
        if let srv = wv["chatServer"] as? [String: Any] {
            lines.append("- ChatModuleServer: `isListening`=\(formatScalar(srv["isListening"])) · `restartAttempt`=\(formatScalar(srv["restartAttempt"])) · port=\(formatScalar(srv["port"]))")
        }

        lines += [
            "",
            "## 7. 热态与预算调度（thermalBudget）",
            "- 热态: raw=`\(formatScalar(th["rawThermal"] ?? th["thermalState"]))`（\(formatScalar(th["thermalLabel"]))） → effective=`\(formatScalar(th["effectiveThermal"] ?? th["thermalState"]))` · 低内存设备(<=6GiB)=`\(formatScalar(th["isLowMemoryDevice"]))` · 低电量模式=`\(formatScalar(th["lowPowerMode"]))`",
            "- 渲染档位: preferred=`\(formatScalar(th["renderMode"]))` · effectiveWebMode=`\(formatScalar(th["effectiveWebMode"] ?? th["webRenderMode"]))` · 2D maxFPS=`\(formatScalar(th["stage2dMaxFPS"]))` · SceneKit FPS=`\(formatScalar(th["sceneKitFPS"] ?? th["targetFPS"]))`",
            "",
            "## 8. 安全卫生与 Vault 校验（hygiene）",
            "- 状态: **\(formatScalar(hyg["status"]).uppercased())** · group_tts 纳管: `\(formatScalar(hyg["groupTtsProtected"]))` · group_pool 纳管: `\(formatScalar(hyg["groupPoolProtected"]))`",
            "- 明文密钥泄漏检测: detected=`\(formatScalar(hyg["plaintextLeakDetected"]))` · leakedKeys=`\(formatScalar(hyg["plaintextLeakKeys"]))` · 遗留垃圾键: \(formatBytes(hyg["legacyJunkBytes"]))"
        ]
        return CoreDiagnostics.redactText(lines.joined(separator: "\n"))
    }
}

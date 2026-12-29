import Foundation
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import Darwin.Mach
import os

struct CoreTtsSynthRecord: Sendable {
    let ts: String
    let engine: String
    let voiceID: String
    let backend: String
    let fallback: Bool
    let elapsedMs: Double
    let audioSec: Double
    let rtf: Double
    let ok: Bool
    let error: String?

    func toDictionary() -> [String: Any] {
        var out: [String: Any] = [
            "ts": ts,
            "engine": engine,
            "voiceID": CoreDiagnostics.redactText(voiceID),
            "backend": CoreDiagnostics.redactText(backend),
            "fallback": fallback,
            "elapsedMs": CoreDiagnostics.round1(elapsedMs),
            "audioSec": CoreDiagnostics.round2(audioSec),
            "rtf": CoreDiagnostics.round2(rtf),
            "ok": ok
        ]
        if let error, !error.isEmpty { out["error"] = CoreDiagnostics.redactText(error) }
        return out
    }
}

struct CoreRafSleepCheck: Sendable {
    let surface: String
    let verified: Bool
    let paused: Bool
    let windowMs: Int
    let framesBefore: Int?
    let framesAfter: Int?
    let frameDelta: Int?
    let probeFrameDelta: Int?
    let asleep: Bool?
    let checkedAt: String

    init(
        surface: String,
        verified: Bool,
        paused: Bool,
        windowMs: Int,
        framesBefore: Int?,
        framesAfter: Int?,
        frameDelta: Int?,
        probeFrameDelta: Int? = nil,
        asleep: Bool?,
        checkedAt: String
    ) {
        self.surface = surface
        self.verified = verified
        self.paused = paused
        self.windowMs = windowMs
        self.framesBefore = framesBefore
        self.framesAfter = framesAfter
        self.frameDelta = frameDelta
        self.probeFrameDelta = probeFrameDelta
        self.asleep = asleep
        self.checkedAt = checkedAt
    }

    func toDictionary() -> [String: Any] {
        var out: [String: Any] = [
            "surface": surface,
            "verified": verified,
            "paused": paused,
            "windowMs": windowMs,
            "checkedAt": checkedAt
        ]
        if let framesBefore { out["framesBefore"] = framesBefore }
        if let framesAfter { out["framesAfter"] = framesAfter }
        if let frameDelta { out["frameDelta"] = frameDelta }
        if let probeFrameDelta { out["probeFrameDelta"] = probeFrameDelta }
        if let asleep { out["asleep"] = asleep }
        return out
    }
}

/// Standalone native core diagnostics engine (`qiban-core-diag/1`).
/// Zero secrets, zero vault sentinels, zero chat message content.
final class CoreDiagnostics: @unchecked Sendable {
    static let shared = CoreDiagnostics()
    static let schema = "qiban-core-diag/1"
    static let legacyDeadWeightKeys = [
        "fritia_long_term_memory",
        "fritia_qiban_contact_repair_backup_v1",
        "fritia_qiban_native_archive"
    ]

    private struct TimingStat {
        var latestMs: Double = 0
        var maxMs: Double = 0
        var count: Int = 0
    }
    private struct TerminationStat {
        var count: Int = 0
        var lastAt: String? = nil
    }
    private struct MemoryReleaseStat {
        var beforeMB: Double
        var afterMB: Double
        var at: String
    }

    private let lock = NSLock()
    private let processStartUptime = ProcessInfo.processInfo.systemUptime
    private var coldStartMs: Double?
    private var timings: [String: TimingStat] = [:]
    private var hitchOver50Ms = 0
    private var hitchOver200Ms = 0
    private var maxHitchMs: Double = 0
    private var runLoopObserver: CFRunLoopObserver?
    private var runLoopTickStart: TimeInterval = 0
    private var ttsHistory: [CoreTtsSynthRecord] = []
    let streamingTtsTelemetry = StreamingTtsTelemetryStore()
    private var webViewTerminations: [String: TerminationStat] = [
        "snowbreak": TerminationStat(),
        "portrait": TerminationStat(),
        "chat": TerminationStat(),
        "game": TerminationStat()
    ]
    private var lastRafSleepCheck: CoreRafSleepCheck?
    private var lastMemoryRelease: MemoryReleaseStat?
    private weak var hostSnowbreak: SnowbreakStage?
    private weak var hostPortrait: PortraitStage?
    private weak var hostNativeStage: CompanionStage?
    private weak var hostChatController: ChatModuleController?
    private var hostActiveEngine: String = "native"
    private var hostChatVisible: Bool = false
    private var hostGameVisible: Bool = false
    private var hostSurfacesAttached: Bool = false

    private init() {}

    static func round1(_ v: Double) -> Double {
        guard v.isFinite else { return 0 }
        return (v * 10).rounded() / 10
    }

    static func round2(_ v: Double) -> Double {
        guard v.isFinite else { return 0 }
        return (v * 100).rounded() / 100
    }

    static func isoTimestamp(_ date: Date = Date()) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: date)
    }

    static func defaultReportFilename(date: Date = Date()) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyyMMdd-HHmmss"
        return "qiban-core-diag-\(f.string(from: date)).md"
    }

    // MARK: - Strict Zero-Secret / Zero-Vault Redactor

    private static let secretPatterns: [(NSRegularExpression, String)] = {
        let specs: [(String, String)] = [
            (#"data:[a-z0-9.+-]+/[a-z0-9.+-]+(?:;[^;,\s"']+)*;base64,[A-Za-z0-9+/=_-]{48,}"#, "[base64:redacted]"),
            (#"\b[A-Za-z0-9+/]{512,}={0,2}\b"#, "[base64:redacted]"),
            (#"((?:https?|wss?|ftp)://)([^/\s:@"'`<>]+):([^/\s@"'`<>]+)@"#, "$1***:***@"),
            (#"([?&][^=&\s"'`<>#]*(?:key|token|secret|auth|password|sig)[^=&\s"'`<>#]*=)([^&#\s"'`<>]+)"#, "$1***"),
            (#"("(?i:authorization|x-qiban-api-key|x-api-key|api[-_]?key|password|webdavpassword|token|access[-_]?token|refresh[-_]?token|secret|auth|extrakeystext|extrattsendpointstext)"\s*:\s*")([^"]*)(")"#, "$1***$3"),
            (#"(?i)qiban-vault:[A-Za-z0-9._-]+"#, "***"),
            (#"(?i)\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}"#, "$1 ***"),
            (#"\b(?:sk-[A-Za-z0-9._-]{4,}|rk-[A-Za-z0-9._-]{8,}|gh[pou]_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,})\b"#, "***")
        ]
        return specs.compactMap { pattern, template in
            guard let re = try? NSRegularExpression(pattern: pattern, options: []) else { return nil }
            return (re, template)
        }
    }()

    private static let sensitiveKeySet: Set<String> = [
        "authorization", "x-qiban-api-key", "x-api-key", "apikey", "api_key", "api-key",
        "password", "webdavpassword", "passphrase", "secret", "client_secret", "token",
        "access_token", "refresh_token", "extrakeystext", "extrattsendpointstext", "cookie"
    ]

    static func redactText(_ input: String) -> String {
        guard !input.isEmpty else { return "" }
        var current = input
        for (re, template) in secretPatterns {
            let range = NSRange(current.startIndex..<current.endIndex, in: current)
            current = re.stringByReplacingMatches(in: current, options: [], range: range, withTemplate: template)
        }
        return current
    }

    static func redactValue(_ input: Any, depth: Int = 0) -> Any {
        if depth > 10 { return "[truncated]" }
        if let s = input as? String { return redactText(s) }
        if let list = input as? [Any] { return list.prefix(120).map { redactValue($0, depth: depth + 1) } }
        if let dict = input as? [String: Any] {
            var out: [String: Any] = [:]
            for (k, v) in dict {
                if sensitiveKeySet.contains(k.lowercased()) {
                    if let s = v as? String { out[k] = s.isEmpty ? "" : "***" }
                    else { out[k] = "***" }
                } else {
                    out[k] = redactValue(v, depth: depth + 1)
                }
            }
            return out
        }
        return input
    }

    // MARK: - Lightweight Instrumentation Hooks

    func attachHostSurfaces(
        snowbreak: SnowbreakStage?,
        portrait: PortraitStage?,
        nativeStage: CompanionStage?,
        chatController: ChatModuleController? = nil,
        activeEngine: String? = nil,
        chatVisible: Bool? = nil,
        gameVisible: Bool? = nil
    ) {
        lock.lock()
        hostSurfacesAttached = true
        if let snowbreak { hostSnowbreak = snowbreak }
        if let portrait { hostPortrait = portrait }
        if let nativeStage { hostNativeStage = nativeStage }
        if let chatController { hostChatController = chatController }
        if let activeEngine { hostActiveEngine = activeEngine }
        if let chatVisible { hostChatVisible = chatVisible }
        if let gameVisible { hostGameVisible = gameVisible }
        lock.unlock()
    }

    func installMainThreadMonitor() {
        let setup: @Sendable () -> Void = { [weak self] in
            guard let self else { return }
            self.lock.lock()
            let alreadyInstalled = self.runLoopObserver != nil
            self.lock.unlock()
            guard !alreadyInstalled else { return }
            let activities = CFRunLoopActivity.afterWaiting.rawValue | CFRunLoopActivity.beforeWaiting.rawValue
            let observer = CFRunLoopObserverCreateWithHandler(kCFAllocatorDefault, activities, true, 0) { [weak self] _, activity in
                self?.handleRunLoopActivity(activity)
            }
            if let observer {
                CFRunLoopAddObserver(CFRunLoopGetMain(), observer, .commonModes)
                self.lock.lock()
                self.runLoopObserver = observer
                self.lock.unlock()
            }
        }
        if Thread.isMainThread { setup() }
        else { DispatchQueue.main.async(execute: setup) }
    }

    private func handleRunLoopActivity(_ activity: CFRunLoopActivity) {
        let now = ProcessInfo.processInfo.systemUptime
        lock.lock()
        if activity.contains(.afterWaiting) {
            runLoopTickStart = now
        } else if activity.contains(.beforeWaiting), runLoopTickStart > 0 {
            let ms = (now - runLoopTickStart) * 1000.0
            runLoopTickStart = 0
            if ms > 50.0 { hitchOver50Ms += 1 }
            if ms > 200.0 { hitchOver200Ms += 1 }
            if ms > maxHitchMs { maxHitchMs = ms }
        }
        lock.unlock()
    }

    func markColdStartReady() {
        let elapsed = max(0, (ProcessInfo.processInfo.systemUptime - processStartUptime) * 1000.0)
        lock.lock()
        if coldStartMs == nil { coldStartMs = elapsed }
        lock.unlock()
    }

    func recordTiming(_ key: String, ms: Double) {
        guard ms.isFinite, ms >= 0 else { return }
        lock.lock()
        var stat = timings[key] ?? TimingStat()
        stat.latestMs = ms
        if ms > stat.maxMs { stat.maxMs = ms }
        stat.count += 1
        timings[key] = stat
        lock.unlock()
    }

    func recordTtsSynthesis(
        engine: String,
        voiceID: String,
        backend: String,
        fallback: Bool,
        elapsedMs: Double,
        audioSec: Double,
        ok: Bool,
        error: String? = nil
    ) {
        let safeAudio = max(0.0, audioSec)
        let rtf = safeAudio > 0.001 ? (max(0.0, elapsedMs) / 1000.0) / safeAudio : 0.0
        let rec = CoreTtsSynthRecord(
            ts: Self.isoTimestamp(),
            engine: engine,
            voiceID: String(voiceID.prefix(120)),
            backend: String(backend.prefix(120)),
            fallback: fallback,
            elapsedMs: elapsedMs,
            audioSec: safeAudio,
            rtf: rtf,
            ok: ok,
            error: error.map { String($0.prefix(240)) }
        )
        lock.lock()
        ttsHistory.append(rec)
        if ttsHistory.count > 16 { ttsHistory.removeFirst(ttsHistory.count - 16) }
        lock.unlock()
        streamingTtsTelemetry.recordOneshotSynthesis(elapsedMs: elapsedMs)
    }

    func recordWebViewTerminated(_ surface: String) {
        let nowStr = Self.isoTimestamp()
        lock.lock()
        var stat = webViewTerminations[surface] ?? TerminationStat()
        stat.count += 1
        stat.lastAt = nowStr
        webViewTerminations[surface] = stat
        lock.unlock()
    }

    func recordRafSleepCheck(_ check: CoreRafSleepCheck) {
        lock.lock()
        lastRafSleepCheck = check
        lock.unlock()
    }

    func recordMemoryRelease(beforeMB: Double, afterMB: Double) {
        lock.lock()
        lastMemoryRelease = MemoryReleaseStat(beforeMB: beforeMB, afterMB: afterMB, at: Self.isoTimestamp())
        lock.unlock()
    }

    // MARK: - Probe Collectors

    static func currentMemoryMetrics() -> (physBytes: UInt64, availableBytes: UInt64, physicalBytes: UInt64) {
        var info = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size) / 4
        let kr: kern_return_t = withUnsafeMutablePointer(to: &info) { ptr in
            ptr.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { intPtr in
                task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), intPtr, &count)
            }
        }
        let physBytes: UInt64 = kr == KERN_SUCCESS ? UInt64(info.phys_footprint) : 0
        #if os(iOS)
        let rawAvailable = os_proc_available_memory()
        let availBytes: UInt64 = rawAvailable > 0 ? UInt64(rawAvailable) : 0
        #else
        let availBytes: UInt64 = 0
        #endif
        let totalBytes = ProcessInfo.processInfo.physicalMemory
        return (physBytes, availBytes, totalBytes)
    }

    func memoryProbe() -> [String: Any] {
        let m = Self.currentMemoryMetrics()
        let physMB = Double(m.physBytes) / 1_048_576.0
        let availKnown = m.availableBytes > 0
        let availMB = availKnown ? Double(m.availableBytes) / 1_048_576.0 : 0
        let totalMB = Double(m.physicalBytes) / 1_048_576.0
        let denom = Double(m.physBytes + m.availableBytes)
        let headroom: Double? = (availKnown && denom > 0) ? Double(m.availableBytes) / denom : nil
        let availBytesVal: Any = availKnown ? m.availableBytes : NSNull()
        let availMBVal: Any = availKnown ? Self.round1(availMB) : NSNull()
        let headroomVal: Any = headroom.map(Self.round2) ?? NSNull()
        var out: [String: Any] = [
            "physFootprintBytes": m.physBytes,
            "physFootprintMB": Self.round1(physMB),
            "availableMemorySupported": availKnown,
            "availableMemoryBytes": availBytesVal,
            "availableMemoryMB": availMBVal,
            "physicalMemoryBytes": m.physicalBytes,
            "physicalMemoryMB": Self.round1(totalMB),
            "headroomRatio": headroomVal
        ]
        lock.lock()
        let rel = lastMemoryRelease
        lock.unlock()
        if let rel {
            out["lastReleaseBeforeMB"] = Self.round1(rel.beforeMB)
            out["lastReleaseAfterMB"] = Self.round1(rel.afterMB)
            out["lastReleaseDeltaMB"] = Self.round1(rel.afterMB - rel.beforeMB)
            out["lastReleaseAt"] = rel.at
        }
        return out
    }

    func mainThreadProbe() -> [String: Any] {
        lock.lock()
        let cStart = coldStartMs
        let tMap = timings
        let h50 = hitchOver50Ms
        let h200 = hitchOver200Ms
        let hMax = maxHitchMs
        let active = runLoopObserver != nil
        lock.unlock()
        return [
            "monitorInstalled": active,
            "hitchOver50Ms": h50,
            "hitchOver200Ms": h200,
            "maxHitchMs": Self.round1(hMax),
            "coldStartMs": cStart.map(Self.round1) as Any? ?? NSNull(),
            "archiveLoadMs": tMap["archiveLoadMs"].map { Self.round1($0.latestMs) } as Any? ?? NSNull(),
            "archiveCommitMs": tMap["archiveCommitMs"].map { Self.round1($0.latestMs) } as Any? ?? NSNull(),
            "archiveCommitMaxMs": tMap["archiveCommitMs"].map { Self.round1($0.maxMs) } as Any? ?? NSNull(),
            "archiveCommitCount": tMap["archiveCommitMs"]?.count ?? 0,
            "chatBootstrapMs": tMap["chatBootstrapMs"].map { Self.round1($0.latestMs) } as Any? ?? NSNull(),
            "chatBootstrapMaxMs": tMap["chatBootstrapMs"].map { Self.round1($0.maxMs) } as Any? ?? NSNull(),
            "schemeZipInflateMaxMs": tMap["schemeZipInflateMaxMs"].map { Self.round1($0.maxMs) } as Any? ?? NSNull(),
            "schemeZipInflateCount": tMap["schemeZipInflateMaxMs"]?.count ?? 0
        ]
    }

    static func collectStorageAndHygiene(
        archiveURL: URL,
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary(),
        memoryIndex: UnifiedMemoryIndex = UnifiedMemoryIndex.shared,
        memoryMetrics: UnifiedMemoryStorageMetrics? = nil,
        chatMessageStore: ChatMessageStore = ChatMessageStore.shared,
        chatMessageStoreMetrics: ChatMessageStoreMetrics? = nil
    ) -> (storage: [String: Any], hygiene: [String: Any]) {
        let fm = FileManager.default
        let archiveBytes = (try? archiveURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        let chatAudit = chatLibrary.auditStateSummary()
        let top5: [[String: Any]] = chatAudit.keySizes.prefix(5).map { row in
            [
                "key": row.key,
                "bytes": row.bytes,
                "vaultProtected": ChatModuleVault.protectedKeys.contains(row.key),
                "legacyDeadWeight": legacyDeadWeightKeys.contains(row.key)
            ]
        }
        var legacyByKey: [String: Int] = [:]
        var legacyTotal = 0
        for row in chatAudit.keySizes where legacyDeadWeightKeys.contains(row.key) {
            legacyByKey[row.key] = row.bytes
            legacyTotal += row.bytes
        }
        let idxSizes: (dbBytes: Int, walBytes: Int, shmBytes: Int)
        let idxCount: Int
        let idxCheckpoint: [String: Any]?
        if let metrics = memoryMetrics {
            idxSizes = (metrics.dbBytes, metrics.walBytes, metrics.shmBytes)
            idxCount = metrics.entryCount
            idxCheckpoint = metrics.lastCheckpoint?.toDictionary()
        } else {
            idxSizes = memoryIndex.storageBytes()
            idxCount = memoryIndex.count()
            idxCheckpoint = memoryIndex.lastCheckpointSummary()
        }
        let walRatio = idxSizes.dbBytes > 0 ? round2(Double(idxSizes.walBytes) / Double(idxSizes.dbBytes)) : 0.0
        var idxDict: [String: Any] = [
            "supported": true,
            "dbBytes": idxSizes.dbBytes,
            "walBytes": idxSizes.walBytes,
            "shmBytes": idxSizes.shmBytes,
            "totalBytes": idxSizes.dbBytes + idxSizes.walBytes + idxSizes.shmBytes,
            "walToDbRatio": walRatio,
            "entryCount": idxCount
        ]
        if let ckpt = idxCheckpoint {
            idxDict["lastCheckpoint"] = ckpt
        }
        let legacyDict: [String: Any] = [
            "totalBytes": legacyTotal,
            "keys": legacyByKey
        ]
        let chatStoreDict = (chatMessageStoreMetrics ?? chatMessageStore.metrics()).toDictionary()
        let storage: [String: Any] = [
            "archiveFile": archiveURL.lastPathComponent,
            "archiveBytes": archiveBytes,
            "archiveExists": fm.fileExists(atPath: archiveURL.path),
            "chatStateTotalBytes": chatAudit.totalBytes,
            "chatStateKeyCount": chatAudit.keyCount,
            "topChatStateKeys": top5,
            "unifiedMemoryIndex": idxDict,
            "chatMessageStore": chatStoreDict,
            "legacyDeadWeight": legacyDict
        ]

        let vaultKeys = ChatModuleVault.protectedKeys.sorted()
        let groupTtsProtected = ChatModuleVault.protectedKeys.contains("fritia_qiban_group_tts_v1")
        let groupPoolProtected = ChatModuleVault.protectedKeys.contains("fritia_qiban_group_pool_v1")
        let leakedKeys = chatAudit.plaintextLeakKeys
        let hygieneStatus: String
        if !leakedKeys.isEmpty || !groupTtsProtected || !groupPoolProtected {
            hygieneStatus = "fail"
        } else if legacyTotal > 1_048_576 {
            hygieneStatus = "warn"
        } else {
            hygieneStatus = "pass"
        }
        let hygiene: [String: Any] = [
            "status": hygieneStatus,
            "vaultProtectedKeys": vaultKeys,
            "groupTtsProtected": groupTtsProtected,
            "groupPoolProtected": groupPoolProtected,
            "plaintextLeakDetected": !leakedKeys.isEmpty,
            "plaintextLeakKeys": leakedKeys,
            "legacyJunkBytes": legacyTotal,
            "legacyJunkKeys": legacyByKey
        ]
        return (storage, hygiene)
    }

    @MainActor
    func collectSnapshot(
        store: LocalStore,
        speech: CompanionSpeech,
        snowbreak: SnowbreakStage? = nil,
        portrait: PortraitStage? = nil,
        nativeStage: CompanionStage? = nil,
        chatController: ChatModuleController? = nil,
        activeEngine: String = "native",
        chatVisible: Bool = false,
        gameVisible: Bool = false,
        runSleepVerify: Bool = true
    ) async -> [String: Any] {
        let archiveURL = store.archiveFileURL
        async let memMetricsTask = UnifiedMemoryIndex.shared.storageMetricsAsync()
        async let chatStoreMetricsTask = ChatMessageStore.shared.metricsAsync()
        let memMetrics = await memMetricsTask
        let chatStoreMetrics = await chatStoreMetricsTask
        let disk = await Task.detached(priority: .utility) {
            Self.collectStorageAndHygiene(
                archiveURL: archiveURL,
                memoryMetrics: memMetrics,
                chatMessageStoreMetrics: chatStoreMetrics
            )
        }.value

        // Stage telemetry (3D Snowbreak + 2D Spine + Chat GAL 2D + SceneKit + rAF sleep verification).
        // Each mounted surface is sampled ONCE before the 500ms sleep window so Slice 2 frameDelta is never clobbered.
        var snowPerf = await snowbreak?.samplePerformance()
        var portraitPerf = await portrait?.samplePerformance()
        let galPerf = await CoreDiagnosticsFormatting.sampleGalStagePerformance(chatController: chatController)
        let sceneKitSnap = nativeStage?.sceneKitSnapshot() ?? [
            "mounted": false, "active": false,
            "contentScaleFactor": Double(UIScreen.main.scale),
            "preferredFramesPerSecond": AppleHardwareBudget.frameRate
        ]

        if runSleepVerify {
            if let snowbreak, snowbreak.isMounted, snowbreak.isPaused {
                let beforePerf = snowPerf?["performance"] as? [String: Any]
                try? await Task.sleep(nanoseconds: 500_000_000)
                if snowbreak.isPaused {
                    let afterSnap = await snowbreak.samplePerformance()
                    if let afterSnap { snowPerf = afterSnap }
                    recordRafSleepCheck(CoreDiagnosticsFormatting.buildRafSleepCheck(
                        surface: "snowbreak",
                        windowMs: 500,
                        beforePerf: beforePerf,
                        afterPerf: afterSnap?["performance"] as? [String: Any]
                    ))
                }
            } else if let portrait, portrait.isMounted, portrait.isPaused {
                let beforePerf = portraitPerf
                try? await Task.sleep(nanoseconds: 500_000_000)
                if portrait.isPaused {
                    let afterSnap = await portrait.samplePerformance()
                    if let afterSnap { portraitPerf = afterSnap }
                    recordRafSleepCheck(CoreDiagnosticsFormatting.buildRafSleepCheck(
                        surface: "portrait",
                        windowMs: 500,
                        beforePerf: beforePerf,
                        afterPerf: afterSnap
                    ))
                }
            }
        }

        let (sleepCheck, synthSnap, terms) = readRuntimeSnapshotLocked()

        var stageDict: [String: Any] = [
            "activeEngine": activeEngine,
            "sceneKit": sceneKitSnap,
            "snowbreak": snowPerf ?? ["mounted": snowbreak?.isMounted ?? false],
            "portrait2d": portraitPerf ?? ["mounted": portrait?.isMounted ?? false],
            "galStage": galPerf ?? ["mounted": chatController?.isMounted ?? false, "active": false]
        ]
        if let sleepCheck {
            stageDict["rafSleepCheck"] = sleepCheck.toDictionary()
        } else {
            let fallbackRaf: [String: Any] = [
                "surface": activeEngine,
                "verified": false,
                "paused": activeEngine == "snowbreak" ? (snowbreak?.isPaused ?? true) : (activeEngine == "portrait" ? (portrait?.isPaused ?? true) : true),
                "windowMs": 500
            ]
            stageDict["rafSleepCheck"] = fallbackRaf
        }

        // TTS / ONNX telemetry
        let pool = speech.poolSnapshot()
        let speechPrefs = store.archive.settings.speech ?? SpeechPreferences()
        var crumbDict: [String: Any] = ["incompleteWarning": VoiceBreadcrumb.previousStatus as Any? ?? NSNull()]
        if let rawCrumb = VoiceBreadcrumb.latestRecord {
            for (k, v) in rawCrumb { crumbDict[k] = Self.redactText(v) }
        }
        let hqPoolDict: [String: Any] = ["resident": pool.hqResident, "limit": pool.hqLimit, "keys": pool.hqKeys]
        let fastPoolDict: [String: Any] = ["resident": pool.fastResident, "limit": pool.fastLimit, "keys": pool.fastKeys]
        var ttsOnnx: [String: Any] = [
            "breadcrumb": crumbDict,
            "sharedBertResident": SharedBertSessionCache.shared.isResident,
            "hqPool": hqPoolDict,
            "fastPool": fastPoolDict,
            "installedHqVoices": speech.voices.count,
            "installedFastVoices": speech.fastVoices.count,
            "computeMode": speechPrefs.acceleration.rawValue,
            "residentCacheEnabled": speechPrefs.isResidentCacheEnabled,
            "skipChineseBert": speechPrefs.isSkipChineseBertEnabled,
            "recentSyntheses": synthSnap
        ]
        for (k, v) in streamingTtsTelemetry.snapshotFields() {
            ttsOnnx[k] = v
        }

        // WebViews, recovery state, archive cache & ChatModuleServer telemetry
        let snowArchiveCached = snowbreak?.hasCachedArchive ?? false
        let portraitMounted = portrait?.isMounted ?? false
        let snowTerm = terms["snowbreak"] ?? TerminationStat()
        let portraitTerm = terms["portrait"] ?? TerminationStat()
        let chatTerm = terms["chat"] ?? TerminationStat()
        let gameTerm = terms["game"] ?? TerminationStat()
        let webviews: [String: Any] = [
            "snowbreak": CoreDiagnosticsFormatting.buildWebViewSurfaceRow(
                mounted: snowbreak?.isMounted ?? false,
                visible: activeEngine == "snowbreak" && !chatVisible && !gameVisible,
                ready: snowbreak?.ready ?? false,
                paused: snowbreak?.isPaused ?? true,
                terminatedCount: snowTerm.count,
                lastTerminatedAt: snowTerm.lastAt,
                recovery: snowbreak?.recoveryState,
                hasCachedArchive: snowArchiveCached
            ),
            "portrait": CoreDiagnosticsFormatting.buildWebViewSurfaceRow(
                mounted: portraitMounted,
                visible: activeEngine == "portrait" && !chatVisible && !gameVisible,
                ready: portrait?.ready ?? false,
                paused: portrait?.isPaused ?? true,
                terminatedCount: portraitTerm.count,
                lastTerminatedAt: portraitTerm.lastAt,
                recovery: portrait?.recoveryState
            ),
            "chat": CoreDiagnosticsFormatting.buildWebViewSurfaceRow(
                mounted: chatController?.isMounted ?? false,
                visible: chatVisible,
                ready: chatController?.ready ?? false,
                paused: chatController?.isSuspended ?? !chatVisible,
                terminatedCount: chatTerm.count,
                lastTerminatedAt: chatTerm.lastAt,
                recovery: chatController?.recoveryState
            ),
            "game": CoreDiagnosticsFormatting.buildWebViewSurfaceRow(
                mounted: gameVisible,
                visible: gameVisible,
                ready: gameVisible,
                paused: !gameVisible,
                terminatedCount: gameTerm.count,
                lastTerminatedAt: gameTerm.lastAt,
                recovery: nil
            ),
            "snowbreakArchiveCached": snowArchiveCached,
            "portraitLazyMounted": portraitMounted,
            "chatServer": chatController?.serverDiagnostics ?? ["isListening": false, "restartAttempt": 0, "port": Int(ChatModuleServer.port)],
            "chatRecovery": chatController?.recoveryDiagnostics ?? [:]
        ]

        // Unified 4-level thermal + <= 6 GiB hardware budget (read-only StageThermalPolicy decision)
        let preferredMode = AppleHardwareBudget.currentMode
        let lowPowerMode = ProcessInfo.processInfo.isLowPowerModeEnabled
        let thermalDecision = StageThermalPolicy.currentDecision(preferredMode: preferredMode)
        let onnxBudgetDict: [String: Any] = [
            "computeMode": speechPrefs.acceleration.rawValue,
            "threadCount": speechPrefs.acceleration.threadCount,
            "maxHqResident": pool.hqLimit,
            "maxFastResident": pool.fastLimit,
            "residentCache": speechPrefs.isResidentCacheEnabled
        ]
        let thermalBudget = CoreDiagnosticsFormatting.buildThermalBudgetSnapshot(
            decision: thermalDecision,
            preferredMode: preferredMode,
            lowPowerMode: lowPowerMode,
            stage3dBudget: (snowPerf?["textureBudget"] as? [String: Any]) ?? [:],
            onnxBudget: onnxBudgetDict
        )

        let appVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.49.0"
        let buildNum = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""
        let raw: [String: Any] = [
            "schema": Self.schema,
            "generatedAt": Self.isoTimestamp(),
            "platform": "ios",
            "appVersion": buildNum.isEmpty ? appVersion : "\(appVersion) (\(buildNum))",
            "device": "\(UIDevice.current.model) · iOS \(UIDevice.current.systemVersion)",
            "memory": memoryProbe(),
            "stage": stageDict,
            "mainThread": mainThreadProbe(),
            "storage": disk.storage,
            "ttsOnnx": ttsOnnx,
            "webviews": webviews,
            "thermalBudget": thermalBudget,
            "hygiene": disk.hygiene
        ]
        return (Self.redactValue(raw) as? [String: Any]) ?? raw
    }

    private func readRuntimeSnapshotLocked() -> (CoreRafSleepCheck?, [[String: Any]], [String: TerminationStat]) {
        lock.lock()
        defer { lock.unlock() }
        return (lastRafSleepCheck, ttsHistory.map { $0.toDictionary() }, webViewTerminations)
    }

    private func readAttachedSurfacesLocked() -> (Bool, SnowbreakStage?, PortraitStage?, CompanionStage?, String, Bool, Bool) {
        lock.lock()
        defer { lock.unlock() }
        return (hostSurfacesAttached, hostSnowbreak, hostPortrait, hostNativeStage, hostActiveEngine, hostChatVisible, hostGameVisible)
    }

    @MainActor
    func collectFromBridge(
        store: LocalStore,
        speech: CompanionSpeech,
        chatController: ChatModuleController,
        includeMarkdown: Bool = false
    ) async -> [String: Any] {
        let (attached, sb, pt, ns, eng, chatVis, gameVis) = readAttachedSurfacesLocked()
        var snap = await collectSnapshot(
            store: store,
            speech: speech,
            snowbreak: sb,
            portrait: pt,
            nativeStage: ns,
            chatController: chatController,
            activeEngine: eng.isEmpty ? (UserDefaults.standard.string(forKey: "characterEngine") ?? "native") : eng,
            chatVisible: attached ? chatVis : true,
            gameVisible: gameVis,
            runSleepVerify: false
        )
        if includeMarkdown {
            snap["markdown"] = Self.renderMarkdown(snapshot: snap)
        }
        return snap
    }

    // MARK: - Markdown Exporter (aligned with qiban-diag/1)

    static func renderMarkdown(snapshot rawSnapshot: [String: Any]) -> String {
        CoreDiagnosticsFormatting.renderMarkdown(snapshot: rawSnapshot)
    }
}

// MARK: - Native Settings Entry & Exporter Views (keeps CompanionHome.swift thin)

struct CoreDiagMarkdownDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.plainText] }
    var text: String
    init(text: String) { self.text = text }
    init(configuration: ReadConfiguration) throws {
        text = configuration.file.regularFileContents.flatMap { String(data: $0, encoding: .utf8) } ?? ""
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: Data(text.utf8))
    }
}

@MainActor
struct CoreDiagnosticsSettingsSection: View {
    let palette: QibanThemePalette
    let store: LocalStore
    let speech: CompanionSpeech
    let snowbreak: SnowbreakStage
    let portrait: PortraitStage
    let nativeStage: CompanionStage
    let chatController: ChatModuleController?
    let activeEngine: String
    let chatVisible: Bool
    let onOpenChat: () -> Void

    @State private var footprintMB: Double = 0
    @State private var availableMB: Double? = nil
    @State private var cacheNotice = ""
    @State private var running = false
    @State private var showingSheet = false
    @State private var snapshot: [String: Any]?
    @State private var markdown = ""

    private func refreshMemoryReadings() {
        let m = CoreDiagnostics.currentMemoryMetrics()
        footprintMB = CoreDiagnostics.round1(Double(m.physBytes) / 1_048_576.0)
        availableMB = m.availableBytes > 0 ? CoreDiagnostics.round1(Double(m.availableBytes) / 1_048_576.0) : nil
    }

    private func runCoreDiag() {
        guard !running else { return }
        running = true
        Task { @MainActor in
            defer { running = false }
            let snap = await CoreDiagnostics.shared.collectSnapshot(
                store: store,
                speech: speech,
                snowbreak: snowbreak,
                portrait: portrait,
                nativeStage: nativeStage,
                chatController: chatController,
                activeEngine: activeEngine,
                chatVisible: chatVisible,
                runSleepVerify: true
            )
            snapshot = snap
            markdown = CoreDiagnostics.renderMarkdown(snapshot: snap)
            refreshMemoryReadings()
            showingSheet = true
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("主进程：\(String(format: "%.1f", footprintMB)) MB · 可用：\(availableMB.map { String(format: "%.1f MB", $0) } ?? "—")")
                Spacer()
                Text("热态：\(AppleHardwareBudget.thermalLabel)")
            }
            .font(.caption.monospacedDigit())
            .foregroundStyle(palette.secondaryText)
            .padding(16)
            Divider().padding(.leading, 50)
            Button {
                let beforeMB = AppleHardwareBudget.memoryFootprintMB
                URLCache.shared.removeAllCachedResponses()
                NotificationCenter.default.post(name: AppleHardwareBudget.releaseMemoryNotification, object: nil, userInfo: ["reload": false])
                cacheNotice = "正在回收缓存并刷新内存读数…"
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 500_000_000)
                    let afterMB = AppleHardwareBudget.memoryFootprintMB
                    CoreDiagnostics.shared.recordMemoryRelease(beforeMB: beforeMB, afterMB: afterMB)
                    refreshMemoryReadings()
                    cacheNotice = String(format: "缓存已回收：%.1f MB → %.1f MB（实时已刷新）。", beforeMB, afterMB)
                }
            } label: {
                HStack {
                    Label("释放网络与渲染临时缓存", systemImage: "arrow.triangle.2.circlepath")
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(palette.secondaryText)
                }.padding(16)
            }
            .foregroundStyle(palette.primaryText)
            if !cacheNotice.isEmpty {
                Text(cacheNotice)
                    .font(.caption)
                    .foregroundStyle(palette.accent)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 10)
            }
            Divider().padding(.leading, 50)
            Button {
                runCoreDiag()
            } label: {
                HStack {
                    Label(running ? "正在采集本体 8 项探针（含 rAF 休眠验证）…" : "一键运行本体核心自检（qiban-core-diag/1）", systemImage: "waveform.path.ecg")
                    Spacer()
                    if running { ProgressView().scaleEffect(0.8) }
                    else { Image(systemName: "chevron.right").foregroundStyle(palette.secondaryText) }
                }.padding(16)
            }
            .foregroundStyle(palette.primaryText)
            .disabled(running)
            .accessibilityIdentifier("runCoreDiagnostics")
            Divider().padding(.leading, 50)
            Button(action: onOpenChat) {
                HStack {
                    Label("通讯自检日志与黑匣子实验室", systemImage: "stethoscope")
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(palette.secondaryText)
                }.padding(16)
            }
            .foregroundStyle(palette.primaryText)
        }
        .task { refreshMemoryReadings() }
        .sheet(isPresented: $showingSheet) {
            CoreDiagnosticsReportSheet(
                palette: palette,
                markdown: $markdown,
                onRefresh: runCoreDiag
            )
        }
    }
}

@MainActor
struct CoreDiagnosticsReportSheet: View {
    @Environment(\.dismiss) private var dismiss
    let palette: QibanThemePalette
    @Binding var markdown: String
    let onRefresh: () -> Void
    @State private var exporting = false
    @State private var feedback = ""

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                HStack(spacing: 10) {
                    Button {
                        exporting = true
                    } label: {
                        Label("导出脱敏 .md", systemImage: "square.and.arrow.up")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    Button {
                        UIPasteboard.general.string = CoreDiagnostics.redactText(markdown)
                        feedback = "已复制脱敏本体诊断报告（qiban-core-diag/1）。"
                    } label: {
                        Label("复制报告", systemImage: "doc.on.doc")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered)
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)

                if !feedback.isEmpty {
                    Text(feedback)
                        .font(.caption)
                        .foregroundStyle(palette.accent)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 16)
                }

                ScrollView {
                    Text(markdown.isEmpty ? "正在生成脱敏自检报告…" : markdown)
                        .font(.system(.caption, design: .monospaced))
                        .foregroundStyle(palette.primaryText)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(16)
                }
            }
            .background(palette.canvas)
            .navigationTitle("核心本体原生自检台")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("重测", action: onRefresh)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") { dismiss() }
                }
            }
            .fileExporter(
                isPresented: $exporting,
                document: CoreDiagMarkdownDocument(text: CoreDiagnostics.redactText(markdown)),
                contentType: .plainText,
                defaultFilename: CoreDiagnostics.defaultReportFilename()
            ) { result in
                switch result {
                case .success:
                    feedback = "已导出脱敏 .md 报告。"
                case .failure(let error):
                    feedback = "导出未完成：\(error.localizedDescription)"
                }
            }
        }
        .preferredColorScheme(palette.colorScheme)
        .tint(palette.accent)
    }
}

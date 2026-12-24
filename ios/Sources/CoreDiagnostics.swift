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
    let asleep: Bool?
    let checkedAt: String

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
        memoryIndex: UnifiedMemoryIndex = UnifiedMemoryIndex.shared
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
        let idxSizes = memoryIndex.storageBytes()
        let idxCount = memoryIndex.count()
        let idxDict: [String: Any] = [
            "supported": true,
            "dbBytes": idxSizes.dbBytes,
            "walBytes": idxSizes.walBytes,
            "shmBytes": idxSizes.shmBytes,
            "totalBytes": idxSizes.dbBytes + idxSizes.walBytes + idxSizes.shmBytes,
            "entryCount": idxCount
        ]
        let legacyDict: [String: Any] = [
            "totalBytes": legacyTotal,
            "keys": legacyByKey
        ]
        let storage: [String: Any] = [
            "archiveFile": archiveURL.lastPathComponent,
            "archiveBytes": archiveBytes,
            "archiveExists": fm.fileExists(atPath: archiveURL.path),
            "chatStateTotalBytes": chatAudit.totalBytes,
            "chatStateKeyCount": chatAudit.keyCount,
            "topChatStateKeys": top5,
            "unifiedMemoryIndex": idxDict,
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
        let disk = await Task.detached(priority: .utility) {
            Self.collectStorageAndHygiene(archiveURL: archiveURL)
        }.value

        // Stage telemetry (3D Snowbreak + 2D Spine + SceneKit + rAF sleep verification)
        let snowPerf = await snowbreak?.samplePerformance()
        let portraitPerf = await portrait?.samplePerformance()
        let sceneKitSnap = nativeStage?.sceneKitSnapshot() ?? [
            "mounted": false, "active": false,
            "contentScaleFactor": Double(UIScreen.main.scale),
            "preferredFramesPerSecond": AppleHardwareBudget.frameRate
        ]

        if runSleepVerify {
            if let snowbreak, snowbreak.isMounted, snowbreak.isPaused {
                let rawBefore = (snowPerf?["performance"] as? [String: Any])?["frames"]
                let before = (rawBefore as? Int) ?? (rawBefore as? NSNumber)?.intValue
                try? await Task.sleep(nanoseconds: 500_000_000)
                if snowbreak.isPaused {
                    let afterSnap = await snowbreak.samplePerformance()
                    let rawAfter = (afterSnap?["performance"] as? [String: Any])?["frames"]
                    let after = (rawAfter as? Int) ?? (rawAfter as? NSNumber)?.intValue
                    let delta = (before != nil && after != nil) ? max(0, after! - before!) : nil
                    recordRafSleepCheck(CoreRafSleepCheck(
                        surface: "snowbreak",
                        verified: delta != nil,
                        paused: true,
                        windowMs: 500,
                        framesBefore: before,
                        framesAfter: after,
                        frameDelta: delta,
                        asleep: delta.map { $0 == 0 },
                        checkedAt: Self.isoTimestamp()
                    ))
                }
            } else if let portrait, portrait.isMounted, portrait.isPaused {
                let rawBefore = portraitPerf?["frames"]
                let before = (rawBefore as? Int) ?? (rawBefore as? NSNumber)?.intValue
                try? await Task.sleep(nanoseconds: 500_000_000)
                if portrait.isPaused {
                    let afterSnap = await portrait.samplePerformance()
                    let rawAfter = afterSnap?["frames"]
                    let after = (rawAfter as? Int) ?? (rawAfter as? NSNumber)?.intValue
                    let delta = (before != nil && after != nil) ? max(0, after! - before!) : nil
                    recordRafSleepCheck(CoreRafSleepCheck(
                        surface: "portrait",
                        verified: delta != nil,
                        paused: true,
                        windowMs: 500,
                        framesBefore: before,
                        framesAfter: after,
                        frameDelta: delta,
                        asleep: delta.map { $0 == 0 },
                        checkedAt: Self.isoTimestamp()
                    ))
                }
            }
        }

        lock.lock()
        let sleepCheck = lastRafSleepCheck
        let synthSnap = ttsHistory.map { $0.toDictionary() }
        let terms = webViewTerminations
        lock.unlock()

        var stageDict: [String: Any] = [
            "activeEngine": activeEngine,
            "sceneKit": sceneKitSnap,
            "snowbreak": snowPerf ?? ["mounted": snowbreak?.isMounted ?? false],
            "portrait2d": portraitPerf ?? ["mounted": portrait?.isMounted ?? false]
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
        let ttsOnnx: [String: Any] = [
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

        // WebViews & ChatModuleServer telemetry
        func surfaceRow(_ name: String, mounted: Bool, visible: Bool, ready: Bool, paused: Bool) -> [String: Any] {
            let t = terms[name] ?? TerminationStat()
            return [
                "mounted": mounted,
                "visible": visible,
                "ready": ready,
                "paused": paused,
                "terminatedCount": t.count,
                "lastTerminatedAt": t.lastAt as Any? ?? NSNull()
            ]
        }
        let webviews: [String: Any] = [
            "snowbreak": surfaceRow("snowbreak", mounted: snowbreak?.isMounted ?? false, visible: activeEngine == "snowbreak" && !chatVisible && !gameVisible, ready: snowbreak?.ready ?? false, paused: snowbreak?.isPaused ?? true),
            "portrait": surfaceRow("portrait", mounted: portrait?.isMounted ?? false, visible: activeEngine == "portrait" && !chatVisible && !gameVisible, ready: portrait?.ready ?? false, paused: portrait?.isPaused ?? true),
            "chat": surfaceRow("chat", mounted: chatController?.isMounted ?? false, visible: chatVisible, ready: chatController?.ready ?? false, paused: chatController?.isSuspended ?? !chatVisible),
            "game": surfaceRow("game", mounted: gameVisible, visible: gameVisible, ready: gameVisible, paused: !gameVisible),
            "chatServer": chatController?.serverDiagnostics ?? ["isListening": false, "restartAttempt": 0, "port": Int(ChatModuleServer.port)]
        ]

        // Unified thermal & hardware budget
        let onnxBudgetDict: [String: Any] = [
            "computeMode": speechPrefs.acceleration.rawValue,
            "threadCount": speechPrefs.acceleration.threadCount,
            "maxHqResident": pool.hqLimit,
            "maxFastResident": pool.fastLimit,
            "residentCache": speechPrefs.isResidentCacheEnabled
        ]
        let thermalBudget: [String: Any] = [
            "thermalState": AppleHardwareBudget.thermal,
            "thermalLabel": AppleHardwareBudget.thermalLabel,
            "lowPowerMode": ProcessInfo.processInfo.isLowPowerModeEnabled,
            "renderMode": AppleHardwareBudget.currentMode.rawValue,
            "webRenderMode": AppleHardwareBudget.currentMode.webMode,
            "targetFPS": AppleHardwareBudget.frameRate,
            "stage3dBudget": (snowPerf?["textureBudget"] as? [String: Any]) ?? [:],
            "onnxBudget": onnxBudgetDict
        ]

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

    @MainActor
    func collectFromBridge(
        store: LocalStore,
        speech: CompanionSpeech,
        chatController: ChatModuleController,
        includeMarkdown: Bool = false
    ) async -> [String: Any] {
        lock.lock()
        let attached = hostSurfacesAttached
        let sb = hostSnowbreak
        let pt = hostPortrait
        let ns = hostNativeStage
        let eng = hostActiveEngine
        let chatVis = hostChatVisible
        let gameVis = hostGameVisible
        lock.unlock()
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
        let s = (redactValue(rawSnapshot) as? [String: Any]) ?? rawSnapshot
        let mem = s["memory"] as? [String: Any] ?? [:]
        let stg = s["stage"] as? [String: Any] ?? [:]
        let mt = s["mainThread"] as? [String: Any] ?? [:]
        let sto = s["storage"] as? [String: Any] ?? [:]
        let tts = s["ttsOnnx"] as? [String: Any] ?? [:]
        let wv = s["webviews"] as? [String: Any] ?? [:]
        let th = s["thermalBudget"] as? [String: Any] ?? [:]
        let hyg = s["hygiene"] as? [String: Any] ?? [:]

        func str(_ v: Any?, fallback: String = "—") -> String {
            guard let v, !(v is NSNull) else { return fallback }
            if let b = v as? Bool { return b ? "true" : "false" }
            if let n = v as? NSNumber { return n.stringValue }
            let text = String(describing: v).replacingOccurrences(of: "|", with: "\\|").replacingOccurrences(of: "\n", with: " ")
            return text.isEmpty ? fallback : text
        }
        func fmtBytes(_ v: Any?) -> String {
            guard let n = (v as? NSNumber)?.doubleValue else { return "—" }
            if n >= 1_048_576 { return String(format: "%.2f MB", n / 1_048_576) }
            return String(format: "%.1f KB", n / 1024)
        }

        let availMemText: String = {
            if let n = mem["availableMemoryMB"] as? NSNumber, !(mem["availableMemoryMB"] is Bool) {
                return "**\(n.stringValue) MB**"
            }
            return "**不可用（模拟器/无 Jetsam 限额）**"
        }()
        var lines: [String] = [
            "# 栖伴核心本体原生自检报告（Core Native Diagnostics）",
            "",
            "- **Schema**: `\(str(s["schema"], fallback: Self.schema))`",
            "- **生成时间**: `\(str(s["generatedAt"]))`",
            "- **平台与设备**: `\(str(s["platform"]))` · `\(str(s["device"]))` · 版本 `\(str(s["appVersion"]))`",
            "- **隐私脱敏**: 严格执行零 API 密钥、零 Vault 哨兵、零聊天正文与零 Base64 载荷脱敏。",
            "",
            "## 1. 内存占用（memory）",
            "- `phys_footprint`: **\(str(mem["physFootprintMB"])) MB** · `os_proc_available_memory`: \(availMemText) · 总物理内存: **\(str(mem["physicalMemoryMB"])) MB**",
            "- 余量占比: `\(str(mem["headroomRatio"]))`" + (mem["lastReleaseAt"] != nil ? " · 最近释放缓存: \(str(mem["lastReleaseBeforeMB"])) MB → \(str(mem["lastReleaseAfterMB"])) MB (Δ \(str(mem["lastReleaseDeltaMB"])) MB)" : ""),
            "",
            "## 2. 舞台与渲染（stage）",
            "- 当前引擎: `\(str(stg["activeEngine"]))`"
        ]
        if let sc = stg["sceneKit"] as? [String: Any] {
            lines.append("- SceneKit: mounted=\(str(sc["mounted"])) · active=\(str(sc["active"])) · contentScaleFactor=\(str(sc["contentScaleFactor"])) · preferredFPS=\(str(sc["preferredFramesPerSecond"]))")
        }
        if let sb = stg["snowbreak"] as? [String: Any] {
            let perf = sb["performance"] as? [String: Any] ?? [:]
            let tex = sb["textureBudget"] as? [String: Any] ?? [:]
            lines.append("- 3D Snowbreak: fps=\(str(perf["fps"]))/\(str(perf["targetFPS"])) · frames=\(str(perf["frames"])) · drawCalls=\(str(perf["drawCalls"])) · tris=\(str(perf["triangles"])) · 贴图估算=\(str(tex["estimatedMiB"]))/\(str(tex["budgetMiB"])) MiB")
        }
        if let p2d = stg["portrait2d"] as? [String: Any] {
            lines.append("- 2D Spine: fps=\(str(p2d["fps"])) · frames=\(str(p2d["frames"])) · lastTriangles=\(str(p2d["lastTriangles"])) · renderer=\(str(p2d["renderer"])) · isContextLost=\(str(p2d["isContextLost"]))")
        }
        if let raf = stg["rafSleepCheck"] as? [String: Any] {
            lines.append("- 后台/切页 rAF 休眠验证（\(str(raf["windowMs"], fallback: "500"))ms）: surface=`\(str(raf["surface"]))` · verified=\(str(raf["verified"])) · paused=\(str(raf["paused"])) · frameDelta=\(str(raf["frameDelta"])) · asleep=\(str(raf["asleep"]))")
        }

        lines += [
            "",
            "## 3. 主线程与关键路径耗时（mainThread）",
            "- 卡顿计数: `>50ms`=\(str(mt["hitchOver50Ms"])) · `>200ms`=\(str(mt["hitchOver200Ms"])) · 最大单帧=\(str(mt["maxHitchMs"]))ms",
            "- 关键路径: `coldStartMs`=\(str(mt["coldStartMs"])) · `archiveLoadMs`=\(str(mt["archiveLoadMs"])) · `archiveCommitMs`=\(str(mt["archiveCommitMs"])) (max \(str(mt["archiveCommitMaxMs"]))) · `chatBootstrapMs`=\(str(mt["chatBootstrapMs"])) · `schemeZipInflateMaxMs`=\(str(mt["schemeZipInflateMaxMs"]))",
            "",
            "## 4. 存储体量与死重审计（storage）",
            "- 主存档 `\(str(sto["archiveFile"]))`: \(fmtBytes(sto["archiveBytes"]))",
            "- 通讯状态目录 (`ChatModule/state`): \(fmtBytes(sto["chatStateTotalBytes"]))（共 \(str(sto["chatStateKeyCount"])) 键）"
        ]
        if let idx = sto["unifiedMemoryIndex"] as? [String: Any] {
            lines.append("- UnifiedMemoryIndex: DB=\(fmtBytes(idx["dbBytes"])) · WAL=\(fmtBytes(idx["walBytes"])) · 条目数=\(str(idx["entryCount"]))")
        }
        if let dead = sto["legacyDeadWeight"] as? [String: Any] {
            lines.append("- 遗留死重键总占用: \(fmtBytes(dead["totalBytes"])) · 明细: `\(str(dead["keys"]))`")
        }
        if let top = sto["topChatStateKeys"] as? [[String: Any]], !top.isEmpty {
            lines += ["", "| Top-5 fritia_* 键 | 体积 | Vault保护 | 遗留死重 |", "| --- | --- | --- | --- |"]
            for row in top {
                lines.append("| `\(str(row["key"]))` | \(fmtBytes(row["bytes"])) | \(str(row["vaultProtected"])) | \(str(row["legacyDeadWeight"])) |")
            }
        }

        let hqPool = tts["hqPool"] as? [String: Any] ?? [:]
        let fastPool = tts["fastPool"] as? [String: Any] ?? [:]
        let crumb = tts["breadcrumb"] as? [String: Any] ?? [:]
        lines += [
            "",
            "## 5. 离线语音与 ONNX 池（ttsOnnx）",
            "- SharedBertSessionCache 常驻: `\(str(tts["sharedBertResident"]))` · hqPool: `\(str(hqPool["resident"]))/\(str(hqPool["limit"]))` · fastPool: `\(str(fastPool["resident"]))/\(str(fastPool["limit"]))`",
            "- VoiceBreadcrumb: voice=`\(str(crumb["voice"]))` · stage=`\(str(crumb["stage"]))` · state=`\(str(crumb["state"]))` · warning=`\(str(crumb["incompleteWarning"]))`"
        ]
        if let recents = tts["recentSyntheses"] as? [[String: Any]], !recents.isEmpty {
            lines += ["", "| 时间 | 引擎 | 音色 | 后端 | 回退 | 耗时ms | 音频s | RTF |", "| --- | --- | --- | --- | --- | --- | --- | --- |"]
            for r in recents.suffix(10) {
                lines.append("| \(str(r["ts"])) | \(str(r["engine"])) | \(str(r["voiceID"])) | \(str(r["backend"])) | \(str(r["fallback"])) | \(str(r["elapsedMs"])) | \(str(r["audioSec"])) | \(str(r["rtf"])) |")
            }
        } else {
            lines.append("- 最近合成记录: 暂无")
        }

        lines += ["", "## 6. WebView 与回环服务状态（webviews）", "| 表面 | mounted | visible | ready | paused | terminatedCount | lastTerminatedAt |", "| --- | --- | --- | --- | --- | --- | --- |"]
        for name in ["snowbreak", "portrait", "chat", "game"] {
            let row = wv[name] as? [String: Any] ?? [:]
            lines.append("| `\(name)` | \(str(row["mounted"])) | \(str(row["visible"])) | \(str(row["ready"])) | \(str(row["paused"])) | \(str(row["terminatedCount"])) | \(str(row["lastTerminatedAt"])) |")
        }
        if let srv = wv["chatServer"] as? [String: Any] {
            lines.append("- ChatModuleServer: `isListening`=\(str(srv["isListening"])) · `restartAttempt`=\(str(srv["restartAttempt"])) · port=\(str(srv["port"]))")
        }

        lines += [
            "",
            "## 7. 热态与预算调度（thermalBudget）",
            "- 热态: `\(str(th["thermalState"]))`（\(str(th["thermalLabel"]))） · 低电量模式: `\(str(th["lowPowerMode"]))` · 渲染档位: `\(str(th["renderMode"]))` · 目标帧率: `\(str(th["targetFPS"]))`",
            "",
            "## 8. 安全卫生与 Vault 校验（hygiene）",
            "- 状态: **\(str(hyg["status"]).uppercased())** · group_tts 纳管: `\(str(hyg["groupTtsProtected"]))` · group_pool 纳管: `\(str(hyg["groupPoolProtected"]))`",
            "- 明文密钥泄漏检测: detected=`\(str(hyg["plaintextLeakDetected"]))` · leakedKeys=`\(str(hyg["plaintextLeakKeys"]))` · 遗留垃圾键: \(fmtBytes(hyg["legacyJunkBytes"]))"
        ]
        return redactText(lines.joined(separator: "\n"))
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
                    try? await Task.sleep(nanoseconds: 300_000_000)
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

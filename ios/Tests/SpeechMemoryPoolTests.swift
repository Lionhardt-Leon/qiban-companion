import XCTest
import UIKit
import OnnxRuntimeBindings
@testable import QibanCompanion

final class SpeechMemoryPoolTests: XCTestCase {
    private final class MockVoiceEngine {
        let id: String
        var clearCount = 0

        init(id: String) {
            self.id = id
        }

        func clearSessionCache() {
            clearCount += 1
        }
    }

    private func writeSyntheticOnnx(in directory: URL) throws -> URL {
        let url = directory.appendingPathComponent("synthetic-bert.onnx")
        let bytes = try XCTUnwrap(
            Data(base64Encoded: "CAk6TgoOCgF4CgF5EgF6IgNBZGQSCXN5bnRoZXRpY1oPCgF4EgoKCAgBEgQKAggCWg8KAXkSCgoICAESBAoCCAJiDwoBehIKCggIARIECgIIAkIECgAQFA==")
        )
        try bytes.write(to: url)
        return url
    }

    func testPoolPolicyCapsAndCanonicalKeys() {
        XCTAssertEqual(SpeechPoolPolicy.maxHqResident(physicalMemory: 4 * 1024 * 1024 * 1024), 1)
        XCTAssertEqual(SpeechPoolPolicy.maxHqResident(physicalMemory: 6 * 1024 * 1024 * 1024), 1)
        XCTAssertEqual(SpeechPoolPolicy.maxHqResident(physicalMemory: 8 * 1024 * 1024 * 1024), 2)
        XCTAssertEqual(SpeechPoolPolicy.maxHqResident(physicalMemory: 12 * 1024 * 1024 * 1024), 2)

        XCTAssertEqual(SpeechPoolPolicy.maxFastResident(physicalMemory: 4 * 1024 * 1024 * 1024), 1)
        XCTAssertEqual(SpeechPoolPolicy.maxFastResident(physicalMemory: 6 * 1024 * 1024 * 1024), 1)
        XCTAssertEqual(SpeechPoolPolicy.maxFastResident(physicalMemory: 8 * 1024 * 1024 * 1024), 2)
        XCTAssertEqual(SpeechPoolPolicy.maxFastResident(physicalMemory: 16 * 1024 * 1024 * 1024), 2)

        XCTAssertEqual(SpeechPoolPolicy.hqPoolKey(voiceID: "enya_zh"), "hq:enya_zh")
        XCTAssertEqual(SpeechPoolPolicy.hqPoolKey(voiceID: "hq:enya_zh"), "hq:enya_zh")
        XCTAssertEqual(SpeechPoolPolicy.fastPoolKey(voiceID: "fast:fenny_zh"), "fast:fenny_zh")
    }

    func testSameVoiceConfigSwitchReplacesInPlaceWithoutDuplicateSlots() {
        let root = URL(fileURLWithPath: "/tmp/pack")
        let pool = SpeechVoiceEnginePool<MockVoiceEngine, HqVoiceEngineConfig>(maxResident: 2)
        let key = SpeechPoolPolicy.hqPoolKey(voiceID: "enya_zh")
        let cfgAuto = HqVoiceEngineConfig(root: root, computeMode: .automatic, residentCache: true, skipChineseBert: false)
        let cfgCpu = HqVoiceEngineConfig(root: root, computeMode: .cpu, residentCache: true, skipChineseBert: false)

        let eng1 = MockVoiceEngine(id: "enya-auto")
        let s1 = pool.store(key: key, engine: eng1, config: cfgAuto)
        XCTAssertNil(s1.replaced)
        XCTAssertTrue(s1.evicted.isEmpty)
        XCTAssertEqual(pool.snapshot().resident, 1)

        // Same voice + same config -> cache hit
        let hit = pool.lookupOrEvictMismatch(key: key, config: cfgAuto)
        XCTAssertTrue(hit.hit === eng1)
        XCTAssertNil(hit.replaced)

        // Same voice + different computeMode -> evicts old instance in place before creating replacement
        let mismatch = pool.lookupOrEvictMismatch(key: key, config: cfgCpu)
        XCTAssertNil(mismatch.hit)
        XCTAssertTrue(mismatch.replaced === eng1)
        mismatch.replaced?.clearSessionCache()
        XCTAssertEqual(eng1.clearCount, 1)
        XCTAssertEqual(pool.snapshot().resident, 0)

        let eng2 = MockVoiceEngine(id: "enya-cpu")
        let s2 = pool.store(key: key, engine: eng2, config: cfgCpu)
        XCTAssertNil(s2.replaced)
        XCTAssertEqual(pool.snapshot().resident, 1)
        XCTAssertEqual(pool.snapshot().keys, ["hq:enya_zh"])

        // Adding 2 more distinct voices evicts LRU respecting maxResident == 2
        let fenny = MockVoiceEngine(id: "fenny")
        let katya = MockVoiceEngine(id: "katya")
        _ = pool.store(key: SpeechPoolPolicy.hqPoolKey(voiceID: "fenny_zh"), engine: fenny, config: cfgAuto)
        let s3 = pool.store(key: SpeechPoolPolicy.hqPoolKey(voiceID: "katya_zh"), engine: katya, config: cfgAuto)
        XCTAssertEqual(pool.snapshot().resident, 2)
        XCTAssertEqual(s3.evicted.count, 1)
        XCTAssertTrue(s3.evicted.first === eng2)
    }

    @MainActor func testReleaseMemoryNotificationClearsSharedBertAndPool() async throws {
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("speech-release-" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: tmp, withIntermediateDirectories: true)
        defer {
            SharedBertSessionCache.shared.clear()
            try? FileManager.default.removeItem(at: tmp)
        }

        let modelURL = try writeSyntheticOnnx(in: tmp)
        let env = try SharedORTEnv.shared()
        let cacheDir = tmp.appendingPathComponent("bert-cache", isDirectory: true)
        _ = try SharedBertSessionCache.shared.run(
            env: env,
            model: modelURL,
            mode: .cpu,
            cacheDir: cacheDir,
            allowResident: true
        ) { _ in () }
        XCTAssertTrue(SharedBertSessionCache.shared.isResident)

        let center = NotificationCenter()
        let speech = CompanionSpeech(
            library: VoicePackageLibrary(directory: tmp.appendingPathComponent("hq-lib", isDirectory: true)),
            fastLibrary: FastVoicePackageLibrary(directory: tmp.appendingPathComponent("fast-lib", isDirectory: true)),
            idleTimeout: 180,
            backgroundDelay: 12,
            notificationCenter: center,
            useUIKitBackgroundTask: false
        )

        center.post(name: AppleHardwareBudget.releaseMemoryNotification, object: nil, userInfo: ["reload": false])

        // Wait briefly for the async MainActor + worker queue drain to complete.
        for _ in 0..<40 where SharedBertSessionCache.shared.isResident {
            try? await Task.sleep(nanoseconds: 25_000_000)
        }
        XCTAssertFalse(SharedBertSessionCache.shared.isResident)
        let snap = speech.poolSnapshot()
        XCTAssertEqual(snap.hqResident, 0)
        XCTAssertEqual(snap.fastResident, 0)
    }

    @MainActor func testLifecycleIdleAndBackgroundReclaimRespectActiveCallState() async {
        let center = NotificationCenter()
        var resident = true
        var playbackBusy = false
        var synthActive = false
        var stopNonCallCount = 0
        var unloadReasons: [SpeechUnloadReason] = []
        var unloadCancelFlags: [Bool] = []

        let lifecycle = SpeechMemoryLifecycle(
            idleTimeout: 0.12,
            backgroundDelay: 0.12,
            notificationCenter: center,
            useUIKitBackgroundTask: false,
            hasResidentResources: { resident },
            isPlaybackBusy: { playbackBusy },
            isSynthesisActive: { synthActive },
            onStopNonCallPlayback: { stopNonCallCount += 1 },
            onAbortBackgroundSynthesis: {},
            onMemoryWarning: {},
            onUnload: { cancelActive, _, reason in
                unloadCancelFlags.append(cancelActive)
                unloadReasons.append(reason)
                resident = false
            }
        )

        @MainActor func waitUntil(timeout: TimeInterval = 1.5, _ condition: () -> Bool) async {
            let deadline = Date().addingTimeInterval(timeout)
            while !condition() && Date() < deadline {
                try? await Task.sleep(nanoseconds: 20_000_000)
            }
        }

        // 1. Idle timeout triggers automatic unload once synthesis ends.
        lifecycle.noteSynthesisState(active: false)
        await waitUntil { unloadReasons == [.idleTimeout] && !resident }
        XCTAssertEqual(unloadReasons, [.idleTimeout])
        XCTAssertFalse(resident)

        // 2. Active full-phone background call blocks background reclaim.
        resident = true
        lifecycle.setVoiceCallState(active: true, keepAliveInBackground: true)
        center.post(name: UIApplication.didEnterBackgroundNotification, object: nil)
        try? await Task.sleep(nanoseconds: 220_000_000)
        XCTAssertTrue(resident)
        XCTAssertEqual(unloadReasons, [.idleTimeout])

        // Manual release during call preserves call playback (cancelActive == false) but still unloads pool.
        center.post(name: AppleHardwareBudget.releaseMemoryNotification, object: nil)
        await waitUntil { unloadReasons.last == .manualRelease }
        XCTAssertEqual(stopNonCallCount, 0)
        XCTAssertEqual(unloadReasons.last, .manualRelease)
        XCTAssertEqual(unloadCancelFlags.last, false)

        // 3. Returning to foreground before background delay cancels background reclaim.
        resident = true
        lifecycle.setVoiceCallState(active: false, keepAliveInBackground: false)
        center.post(name: UIApplication.didEnterBackgroundNotification, object: nil)
        try? await Task.sleep(nanoseconds: 40_000_000)
        center.post(name: UIApplication.willEnterForegroundNotification, object: nil)
        try? await Task.sleep(nanoseconds: 160_000_000)
        XCTAssertFalse(unloadReasons.contains(.backgroundReclaim))

        // 4. Staying in background without active call triggers background reclaim.
        resident = true
        playbackBusy = false
        synthActive = false
        center.post(name: UIApplication.didEnterBackgroundNotification, object: nil)
        await waitUntil { unloadReasons.last == .backgroundReclaim && !resident }
        XCTAssertEqual(unloadReasons.last, .backgroundReclaim)
        XCTAssertFalse(resident)
        withExtendedLifetime(lifecycle) {}
    }

    func testVoiceBreadcrumbCancellationClearsRunningWarningWithoutClobberingComplete() throws {
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("crumb-" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: tmp, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tmp) }

        VoiceBreadcrumb.record(voice: "enya_zh", stage: "sovits-run", state: "running", directory: tmp)
        XCTAssertNotNil(VoiceBreadcrumb.previousStatus(in: tmp))

        VoiceBreadcrumb.markCancelledIfRunning(reason: "background", directory: tmp)
        XCTAssertEqual(VoiceBreadcrumb.latestRecord(in: tmp)?["state"], "cancelled")
        XCTAssertEqual(VoiceBreadcrumb.latestRecord(in: tmp)?["stage"], "background")
        XCTAssertNil(VoiceBreadcrumb.previousStatus(in: tmp))

        // Completed breadcrumb must not be overwritten by a late cancellation call.
        VoiceBreadcrumb.record(voice: "enya_zh", stage: "finished", state: "complete", directory: tmp)
        VoiceBreadcrumb.markCancelledIfRunning(reason: "stopped", directory: tmp)
        XCTAssertEqual(VoiceBreadcrumb.latestRecord(in: tmp)?["state"], "complete")
        XCTAssertNil(VoiceBreadcrumb.previousStatus(in: tmp))
    }
}

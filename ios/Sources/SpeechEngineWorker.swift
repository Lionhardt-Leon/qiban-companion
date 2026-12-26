import Foundation

final class SpeechEngineWorker: @unchecked Sendable {
    let queue = DispatchQueue(label: "qiban.offline-speech", qos: .userInitiated)
    let concurrentPoolQueue = DispatchQueue(
        label: "qiban.offline-speech.concurrent",
        qos: .userInitiated,
        attributes: .concurrent
    )
    private let poolLock = NSLock()
    let fastConcurrencyGate = DispatchSemaphore(value: SpeechPoolPolicy.maxFastResident())
    let hqInferenceGate = DispatchSemaphore(value: 1)
    private let poolGroup = DispatchGroup()
    private let hqPool = SpeechVoiceEnginePool<OfflineVoiceEngine, HqVoiceEngineConfig>(
        maxResident: SpeechPoolPolicy.maxHqResident()
    )
    private let fastPool = SpeechVoiceEnginePool<FastVoiceEngine, FastVoiceEngineConfig>(
        maxResident: SpeechPoolPolicy.maxFastResident()
    )
    private var activeCancellations: [UUID: SpeechCancellation] = [:]
    private var voiceLocks: [String: NSLock] = [:]
    private var activeSynthesisCount = 0
    private var activityEpoch: UInt64 = 0
    private var activityHandler: (@Sendable (Bool) -> Void)?

    func setActivityHandler(_ handler: @escaping @Sendable (Bool) -> Void) {
        poolLock.lock()
        activityHandler = handler
        poolLock.unlock()
    }

    private func beginSynthesisActivity() {
        poolLock.lock()
        let wasIdle = activeSynthesisCount == 0
        activeSynthesisCount += 1
        activityEpoch &+= 1
        let handler = activityHandler
        poolLock.unlock()
        if wasIdle {
            handler?(true)
        }
    }

    private func endSynthesisActivity() {
        poolLock.lock()
        activeSynthesisCount = max(0, activeSynthesisCount - 1)
        let isIdle = activeSynthesisCount == 0
        let handler = activityHandler
        poolLock.unlock()
        if isIdle {
            handler?(false)
        }
    }

    func hasActiveSynthesis() -> Bool {
        poolLock.lock()
        defer { poolLock.unlock() }
        return activeSynthesisCount > 0
    }

    func hasResidentResources() -> Bool {
        let snap = poolSnapshot()
        return snap.hqResident > 0 || snap.fastResident > 0 || SharedBertSessionCache.shared.isResident
    }

    private func registerCancellation(_ token: SpeechCancellation) -> UUID {
        let id = UUID()
        poolLock.lock()
        activeCancellations[id] = token
        poolLock.unlock()
        return id
    }

    private func unregisterCancellation(_ id: UUID) {
        poolLock.lock()
        activeCancellations.removeValue(forKey: id)
        poolLock.unlock()
    }

    func cancelAllActive(reason: String = "cancelled") {
        poolLock.lock()
        let tokens = Array(activeCancellations.values)
        poolLock.unlock()
        for token in tokens {
            token.cancel()
        }
        if !tokens.isEmpty {
            VoiceBreadcrumb.markCancelledIfRunning(reason: reason)
        }
    }

    private func finishBreadcrumb(voiceID: String, error: Error?) {
        let state = error == nil ? "complete" : (error is CancellationError ? "cancelled" : "failed")
        VoiceBreadcrumb.record(voice: voiceID, stage: "finished", state: state)
    }

    private func lockForVoice(_ key: String) -> NSLock {
        poolLock.lock()
        defer { poolLock.unlock() }
        if let existing = voiceLocks[key] {
            return existing
        }
        let created = NSLock()
        voiceLocks[key] = created
        return created
    }

    func acquireFastEngine(
        key: String,
        root: URL,
        sharedResourcesRoot: URL?,
        voice: FastVoiceManifest.Voice,
        computeMode: VoiceComputeMode
    ) throws -> FastVoiceEngine {
        let config = FastVoiceEngineConfig(root: root, sharedResourcesRoot: sharedResourcesRoot, computeMode: computeMode)
        let lookup = fastPool.lookupOrEvictMismatch(key: key, config: config)
        if let existing = lookup.hit {
            return existing
        }
        if let replaced = lookup.replaced {
            autoreleasepool { replaced.clearSessionCache() }
        }
        let created = try FastVoiceEngine(root: root, voice: voice, computeMode: computeMode, sharedResourcesRoot: sharedResourcesRoot)
        let stored = fastPool.store(key: key, engine: created, config: config)
        if let replaced = stored.replaced {
            autoreleasepool { replaced.clearSessionCache() }
        }
        _ = stored.evicted
        return created
    }

    func acquireHqEngine(
        key: String,
        root: URL,
        voice: VoiceManifest.Voice,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool
    ) throws -> OfflineVoiceEngine {
        let config = HqVoiceEngineConfig(root: root, computeMode: computeMode, residentCache: residentCache, skipChineseBert: skipChineseBert)
        let lookup = hqPool.lookupOrEvictMismatch(key: key, config: config)
        if let existing = lookup.hit {
            return existing
        }
        if let replaced = lookup.replaced {
            autoreleasepool { replaced.clearSessionCache() }
        }
        let created = try OfflineVoiceEngine(root: root, voice: voice, computeMode: computeMode, residentCache: residentCache, skipChineseBert: skipChineseBert)
        let stored = hqPool.store(key: key, engine: created, config: config)
        if let replaced = stored.replaced {
            autoreleasepool { replaced.clearSessionCache() }
        }
        _ = stored.evicted
        return created
    }

    func runSynthesis<T>(
        on targetQueue: DispatchQueue,
        gate: DispatchSemaphore? = nil,
        key: String,
        voiceID: String,
        cancellation: SpeechCancellation,
        work: @escaping () throws -> T,
        finish: @escaping (Result<T, Error>) -> Void
    ) {
        let tokenID = registerCancellation(cancellation)
        poolGroup.enter()
        beginSynthesisActivity()
        targetQueue.async {
            defer {
                self.unregisterCancellation(tokenID)
                self.endSynthesisActivity()
                self.poolGroup.leave()
            }
            if cancellation.isCancelled {
                self.finishBreadcrumb(voiceID: voiceID, error: CancellationError())
                finish(.failure(CancellationError()))
                return
            }
            if let gate {
                gate.wait()
            }
            defer {
                gate?.signal()
            }
            let vLock = self.lockForVoice(key)
            vLock.lock()
            defer { vLock.unlock() }
            do {
                try cancellation.check()
                let value = try work()
                self.finishBreadcrumb(voiceID: voiceID, error: nil)
                finish(.success(value))
            } catch {
                self.finishBreadcrumb(voiceID: voiceID, error: error)
                finish(.failure(error))
            }
        }
    }

    func runSynthesisAsync<T>(
        on targetQueue: DispatchQueue,
        gate: DispatchSemaphore? = nil,
        key: String,
        voiceID: String,
        cancellation: SpeechCancellation,
        work: @escaping () throws -> T
    ) async throws -> T {
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                runSynthesis(on: targetQueue, gate: gate, key: key, voiceID: voiceID, cancellation: cancellation, work: work) { result in
                    continuation.resume(with: result)
                }
            }
        } onCancel: {
            cancellation.cancel()
        }
    }

    func prewarm(root: URL, voice: VoiceManifest.Voice, computeMode: VoiceComputeMode, residentCache: Bool, skipChineseBert: Bool) {
        poolGroup.enter()
        beginSynthesisActivity()
        queue.async {
            defer {
                self.endSynthesisActivity()
                self.poolGroup.leave()
            }
            self.hqInferenceGate.wait()
            defer { self.hqInferenceGate.signal() }
            let key = SpeechPoolPolicy.hqPoolKey(voiceID: voice.id)
            let vLock = self.lockForVoice(key)
            vLock.lock()
            defer { vLock.unlock() }
            if let eng = try? self.acquireHqEngine(key: key, root: root, voice: voice, computeMode: computeMode, residentCache: residentCache, skipChineseBert: skipChineseBert) {
                eng.prewarm()
            }
        }
    }

    func prewarmFast(root: URL, sharedResourcesRoot: URL?, voice: FastVoiceManifest.Voice, computeMode: VoiceComputeMode) {
        poolGroup.enter()
        beginSynthesisActivity()
        queue.async {
            defer {
                self.endSynthesisActivity()
                self.poolGroup.leave()
            }
            let key = SpeechPoolPolicy.fastPoolKey(voiceID: voice.id)
            let vLock = self.lockForVoice(key)
            vLock.lock()
            defer { vLock.unlock() }
            _ = try? self.acquireFastEngine(key: key, root: root, sharedResourcesRoot: sharedResourcesRoot, voice: voice, computeMode: computeMode)
        }
    }

    func prewarmPool(fastRoot: URL, sharedResourcesRoot: URL?, fastVoices: [FastVoiceManifest.Voice], hqEntries: [(root: URL, voice: VoiceManifest.Voice)], computeMode: VoiceComputeMode, residentCache: Bool, skipChineseBert: Bool) {
        poolGroup.enter()
        beginSynthesisActivity()
        concurrentPoolQueue.async {
            defer {
                self.endSynthesisActivity()
                self.poolGroup.leave()
            }
            for fv in fastVoices.prefix(self.fastPool.maxResident) {
                self.fastConcurrencyGate.wait()
                let key = SpeechPoolPolicy.fastPoolKey(voiceID: fv.id)
                let vLock = self.lockForVoice(key)
                vLock.lock()
                _ = try? self.acquireFastEngine(key: key, root: fastRoot, sharedResourcesRoot: sharedResourcesRoot, voice: fv, computeMode: computeMode)
                vLock.unlock()
                self.fastConcurrencyGate.signal()
            }
            for entry in hqEntries.prefix(self.hqPool.maxResident) {
                self.hqInferenceGate.wait()
                let key = SpeechPoolPolicy.hqPoolKey(voiceID: entry.voice.id)
                let vLock = self.lockForVoice(key)
                vLock.lock()
                if let eng = try? self.acquireHqEngine(key: key, root: entry.root, voice: entry.voice, computeMode: computeMode, residentCache: residentCache, skipChineseBert: skipChineseBert) {
                    eng.prewarm()
                }
                vLock.unlock()
                self.hqInferenceGate.signal()
            }
        }
    }

    func invalidateEmotionRefs(voiceID: String, emotion: SpeechEmotion? = nil) {
        let cleanID = VoiceEmotionRefStore.normalizeVoiceID(voiceID)
        for engine in hqPool.values() where VoiceEmotionRefStore.normalizeVoiceID(engine.voice.id) == cleanID {
            engine.invalidateEmotionRefCache(emotion: emotion)
        }
    }

    func poolSnapshot() -> (hqResident: Int, hqLimit: Int, hqKeys: [String], fastResident: Int, fastLimit: Int, fastKeys: [String]) {
        let hq = hqPool.snapshot()
        let fast = fastPool.snapshot()
        return (hq.resident, hq.limit, hq.keys, fast.resident, fast.limit, fast.keys)
    }

    private func drainPoolsLockedOnQueue() {
        autoreleasepool {
            for engine in hqPool.removeAll() {
                engine.clearSessionCache()
            }
            for engine in fastPool.removeAll() {
                engine.clearSessionCache()
            }
            SharedBertSessionCache.shared.clear()
            QibanG2PLock.invalidate()
        }
    }

    func unload(cancelActive: Bool = true) async {
        if cancelActive {
            cancelAllActive(reason: "cancelled")
        }
        await withCheckedContinuation { continuation in
            poolGroup.notify(queue: queue) {
                self.drainPoolsLockedOnQueue()
                continuation.resume()
            }
        }
    }

    func unloadIfIdle() async {
        poolLock.lock()
        let active = activeSynthesisCount
        let epochBefore = activityEpoch
        poolLock.unlock()
        guard active == 0 else { return }
        await withCheckedContinuation { continuation in
            queue.async {
                self.poolLock.lock()
                let stillIdle = self.activeSynthesisCount == 0 && self.activityEpoch == epochBefore
                self.poolLock.unlock()
                if stillIdle {
                    self.drainPoolsLockedOnQueue()
                }
                continuation.resume()
            }
        }
    }
}

import Foundation
import AVFoundation

/// Off-main AVAudioEngine + AVAudioPlayerNode gapless Float32 PCM player.
/// Preserves Bluetooth-only privacy protection and voice-call audio session coexistence.
final class StreamingPcmPlayer: StreamingPcmPlaybackSink, @unchecked Sendable {
    private let audioQueue = DispatchQueue(label: "qiban.streaming-tts.pcm", qos: .userInteractive)
    private let syncState = StreamingPcmSyncBox()
    private let canonicalRate: Int
    private let canonicalFormat: AVAudioFormat
    private let notificationCenter: NotificationCenter
    private let routeChecker: @Sendable () -> Bool

    private var engine: AVAudioEngine?
    private var playerNode: AVAudioPlayerNode?
    private var engineColdStarted = true
    private var idlePauseWorkItem: DispatchWorkItem?
    private var observers: [NSObjectProtocol] = []

    var onMouthLevel: (@Sendable (Float) -> Void)?
    var onRouteBlocked: (@Sendable () -> Void)?
    var onSessionInterrupted: (@Sendable () -> Void)?

    init(
        sampleRate: Int = StreamingTtsContract.canonicalSampleRate,
        notificationCenter: NotificationCenter = .default,
        routeChecker: @escaping @Sendable () -> Bool = { StreamingPcmAudioSession.isBluetoothOrHeadphonesConnected() }
    ) {
        let safeRate = max(8000, sampleRate)
        self.canonicalRate = safeRate
        self.canonicalFormat = AVAudioFormat(
            commonFormat: .pcmFormatFloat32,
            sampleRate: Double(safeRate),
            channels: 1,
            interleaved: false
        )!
        self.notificationCenter = notificationCenter
        self.routeChecker = routeChecker
        installAudioSessionObservers()
    }

    deinit {
        for obs in observers {
            notificationCenter.removeObserver(obs)
        }
        observers.removeAll()
        idlePauseWorkItem?.cancel()
        idlePauseWorkItem = nil
        playerNode?.stop()
        engine?.stop()
        for done in syncState.drainAll() {
            done(false)
        }
    }

    var isPlaying: Bool {
        syncState.isPlaying
    }

    func updateBluetoothOnly(_ enabled: Bool) {
        let active = syncState.setBluetoothOnly(enabled)
        if enabled && active && !routeChecker() {
            audioQueue.async { [weak self] in
                self?.enforceRouteBlockOnAudioQueue(fromActivePlay: true)
            }
        }
    }

    func updateVolume(_ volume: Float) {
        let clamped = max(0.0, min(1.0, volume.isFinite ? volume : 1.0))
        syncState.setVolume(clamped)
        audioQueue.async { [weak self] in
            self?.playerNode?.volume = clamped
        }
    }

    func playChunk(
        _ chunk: StreamingPcmChunk,
        onStart: @escaping @Sendable (TimeInterval) async -> Void
    ) async -> Bool {
        guard !chunk.samples.isEmpty else { return true }
        _ = syncState.bumpFadeEpoch()
        return await withCheckedContinuation { continuation in
            audioQueue.async { [weak self] in
                guard let self else {
                    continuation.resume(returning: false)
                    return
                }
                self.scheduleChunkOnAudioQueue(chunk, onStart: onStart) { ok in
                    continuation.resume(returning: ok)
                }
            }
        }
    }

    func fadeOutAndStop(fadeMs: Int, reason: StreamingTtsInterruptReason) async -> Double {
        let started = ProcessInfo.processInfo.systemUptime
        let clampedFade = max(4, min(StreamingTtsContract.defaultFadeOutMs, fadeMs))
        let snap = syncState.bumpEpochAndDrainSnapshot()
        for callback in snap.callbacks {
            callback(false)
        }
        onMouthLevel?(0)
        guard snap.wasPlaying else {
            audioQueue.async { [weak self] in
                guard let self, self.syncState.matches(epoch: snap.epoch, fadeEpoch: snap.fadeEpoch) else { return }
                self.playerNode?.stop()
                self.playerNode?.reset()
                self.scheduleIdleEnginePauseOnAudioQueue()
            }
            return 0
        }
        return await withCheckedContinuation { continuation in
            audioQueue.async { [weak self] in
                guard let self else {
                    continuation.resume(returning: 0)
                    return
                }
                self.stopWithFadeOnAudioQueue(
                    fadeMs: clampedFade, startedAt: started,
                    expectedEpoch: snap.epoch, expectedFadeEpoch: snap.fadeEpoch
                ) { elapsedMs in
                    continuation.resume(returning: elapsedMs)
                }
            }
        }
    }

    // MARK: - Audio Queue Internals (100% Off-Main)

    private func scheduleChunkOnAudioQueue(
        _ chunk: StreamingPcmChunk,
        onStart: @escaping @Sendable (TimeInterval) async -> Void,
        finish: @escaping (Bool) -> Void
    ) {
        idlePauseWorkItem?.cancel()
        idlePauseWorkItem = nil
        let entryEpoch = syncState.currentEpoch()
        let snapshot = syncState.readConfig()
        if snapshot.bluetoothOnly && !routeChecker() {
            enforceRouteBlockOnAudioQueue(fromActivePlay: true)
            finish(false)
            return
        }

        let leadMs = engineColdStarted ? 20 : 0
        guard let prepared = StreamingPcmDsp.makeBuffer(
            from: chunk.samples,
            sourceRate: chunk.sampleRate,
            targetFormat: canonicalFormat,
            targetRate: canonicalRate,
            prependLeadSilenceMs: leadMs
        ) else {
            finish(true)
            return
        }

        guard let node = ensureEngineReadyOnAudioQueue() else {
            finish(false)
            return
        }

        guard let token = syncState.registerCompletionIfEpochMatches(entryEpoch, finish) else {
            finish(false)
            return
        }
        engineColdStarted = false
        node.volume = snapshot.volume
        if !node.isPlaying {
            node.play()
        }
        let startedAt = ProcessInfo.processInfo.systemUptime
        onMouthLevel?(prepared.level)
        let startTask = Task {
            await onStart(startedAt)
        }

        node.scheduleBuffer(prepared.buffer, completionCallbackType: .dataPlayedBack) { [weak self] _ in
            Task {
                await startTask.value
                guard let self else { return }
                self.audioQueue.async { [weak self] in
                    self?.completeTokenOnAudioQueue(token: token, expectedEpoch: entryEpoch)
                }
            }
        }
    }

    private func completeTokenOnAudioQueue(token: UInt64, expectedEpoch: UInt64) {
        let (callback, stillPlaying) = syncState.takeCompletion(token: token, expectedEpoch: expectedEpoch)
        if !stillPlaying {
            onMouthLevel?(0)
            scheduleIdleEnginePauseOnAudioQueue()
        }
        callback?(true)
    }

    private func stopWithFadeOnAudioQueue(
        fadeMs: Int,
        startedAt: TimeInterval,
        expectedEpoch: UInt64,
        expectedFadeEpoch: UInt64,
        done: @escaping (Double) -> Void
    ) {
        let elapsed: @Sendable () -> Double = {
            StreamingPcmFadeSchedule.elapsedMs(since: startedAt)
        }
        guard syncState.matches(epoch: expectedEpoch, fadeEpoch: expectedFadeEpoch) else {
            done(elapsed())
            return
        }
        guard let node = playerNode, node.isPlaying else {
            playerNode?.stop()
            playerNode?.reset()
            done(elapsed())
            scheduleIdleEnginePauseOnAudioQueue()
            return
        }
        let startVolume = node.volume
        let steps = StreamingPcmFadeSchedule.defaultSteps
        let stepInterval = StreamingPcmFadeSchedule.stepIntervalSeconds(fadeMs: fadeMs, steps: steps)
        let gate = StreamingOneShotGate()
        let finish: (Double) -> Void = { ms in
            if gate.claim() { done(ms) }
        }
        for step in 1...steps {
            audioQueue.asyncAfter(deadline: .now() + stepInterval * Double(step)) { [weak self] in
                guard let self, self.syncState.matches(epoch: expectedEpoch, fadeEpoch: expectedFadeEpoch) else {
                    finish(elapsed())
                    return
                }
                self.playerNode?.volume = StreamingPcmFadeSchedule.volume(
                    start: startVolume,
                    step: step,
                    totalSteps: steps
                )
                guard step == steps else { return }
                guard self.syncState.matches(epoch: expectedEpoch, fadeEpoch: expectedFadeEpoch) else {
                    finish(elapsed())
                    return
                }
                self.playerNode?.stop()
                self.playerNode?.reset()
                self.playerNode?.volume = self.syncState.readConfig().volume
                finish(elapsed())
                self.scheduleIdleEnginePauseOnAudioQueue()
            }
        }
    }

    private func scheduleIdleEnginePauseOnAudioQueue() {
        idlePauseWorkItem?.cancel()
        let item = DispatchWorkItem { [weak self] in
            guard let self, !self.syncState.isPlaying else { return }
            self.engine?.pause()
            self.engineColdStarted = true
        }
        idlePauseWorkItem = item
        audioQueue.asyncAfter(deadline: .now() + 2.0, execute: item)
    }

    private func ensureEngineReadyOnAudioQueue() -> AVAudioPlayerNode? {
        StreamingPcmAudioSession.activatePlaybackSessionIfNeeded()
        if engine == nil {
            let built = StreamingPcmAudioSession.makePlaybackEngine(format: canonicalFormat)
            engine = built.engine
            playerNode = built.node
        }
        guard let activeEngine = engine, let activeNode = playerNode else { return nil }
        if !activeEngine.isRunning {
            guard (try? activeEngine.start()) != nil else { return nil }
        }
        return activeNode
    }

    private func enforceRouteBlockOnAudioQueue(fromActivePlay: Bool = false) {
        let snap = syncState.bumpEpochAndDrainSnapshot()
        guard snap.wasPlaying || fromActivePlay else { return }
        playerNode?.volume = 0
        playerNode?.stop()
        playerNode?.reset()
        for callback in snap.callbacks {
            callback(false)
        }
        onMouthLevel?(0)
        onRouteBlocked?()
        scheduleIdleEnginePauseOnAudioQueue()
    }

    private func installAudioSessionObservers() {
        let routeObs = notificationCenter.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: nil,
            queue: nil
        ) { [weak self] _ in
            guard let self else { return }
            let cfg = self.syncState.readConfig()
            if cfg.bluetoothOnly && self.syncState.isPlaying && !self.routeChecker() {
                self.audioQueue.async { [weak self] in
                    self?.enforceRouteBlockOnAudioQueue(fromActivePlay: false)
                }
            }
        }
        let intObs = notificationCenter.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: nil,
            queue: nil
        ) { [weak self] note in
            let rawType = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) ?? 0
            if rawType == AVAudioSession.InterruptionType.began.rawValue {
                guard let self, self.syncState.isPlaying else { return }
                let snap = self.syncState.bumpEpochAndDrainSnapshot()
                for callback in snap.callbacks {
                    callback(false)
                }
                self.audioQueue.async { [weak self] in
                    guard let self else { return }
                    self.stopWithFadeOnAudioQueue(
                        fadeMs: 8, startedAt: ProcessInfo.processInfo.systemUptime,
                        expectedEpoch: snap.epoch, expectedFadeEpoch: snap.fadeEpoch
                    ) { _ in }
                    self.onSessionInterrupted?()
                }
            }
        }
        let resetObs = notificationCenter.addObserver(
            forName: AVAudioSession.mediaServicesWereResetNotification,
            object: nil,
            queue: nil
        ) { [weak self] _ in
            guard let self else { return }
            self.audioQueue.async { [weak self] in
                guard let self else { return }
                for callback in self.syncState.bumpEpochAndDrain() {
                    callback(false)
                }
                self.playerNode?.stop()
                self.engine?.stop()
                self.playerNode = nil
                self.engine = nil
                self.engineColdStarted = true
                self.onMouthLevel?(0)
            }
        }
        observers = [routeObs, intObs, resetObs]
    }
}

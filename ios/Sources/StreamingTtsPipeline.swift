import Foundation

/// Producer-consumer streaming TTS pipeline with Lookahead=1 pre-synthesis,
/// seamless Float32 PCM playback, and <= 20ms barge-in interruption + cooperative cancellation.
actor StreamingTtsPipeline {
    private let arbiter: StreamingTtsArbiter
    private let synthesizer: any StreamingTtsSynthesizer
    private let player: any StreamingPcmPlaybackSink
    private let telemetry: StreamingTtsTelemetryStore?
    private let onEvent: (@Sendable (StreamingTtsEvent) -> Void)?
    private let onBusyChanged: (@Sendable (Bool) -> Void)?

    private var synthPumpTask: Task<Void, Never>? = nil
    private var playPumpTask: Task<Void, Never>? = nil
    private var reportedBusy = false

    init(
        synthesizer: any StreamingTtsSynthesizer,
        player: any StreamingPcmPlaybackSink,
        splitConfig: StreamingTtsSplitConfig = .default,
        maxBufferedChunks: Int = StreamingTtsContract.maxPreSynthBufferDepth,
        telemetry: StreamingTtsTelemetryStore? = CoreDiagnostics.shared.streamingTtsTelemetry,
        onEvent: (@Sendable (StreamingTtsEvent) -> Void)? = nil,
        onBusyChanged: (@Sendable (Bool) -> Void)? = nil
    ) {
        self.arbiter = StreamingTtsArbiter(splitConfig: splitConfig, maxBufferedChunks: maxBufferedChunks)
        self.synthesizer = synthesizer
        self.player = player
        self.telemetry = telemetry
        self.onEvent = onEvent
        self.onBusyChanged = onBusyChanged
    }

    func currentEpoch() async -> UInt64 {
        await arbiter.currentEpoch()
    }

    func isBusy() async -> Bool {
        let active = await arbiter.hasActiveWork()
        return active || synthPumpTask != nil || playPumpTask != nil || player.isPlaying
    }

    func updateBluetoothOnly(_ enabled: Bool) {
        player.updateBluetoothOnly(enabled)
    }

    func updateVolume(_ volume: Float) {
        player.updateVolume(volume)
    }

    @discardableResult
    func streamStart(
        turnId: String,
        speakerId: String,
        priority: StreamingTtsPriority = .userReply,
        language: String = "zh",
        speed: Float = 1.0,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        interruptExisting: Bool = false,
        bluetoothOnly: Bool? = nil
    ) async -> UInt64 {
        if let bluetoothOnly {
            player.updateBluetoothOnly(bluetoothOnly)
        }
        let started = await arbiter.startTurn(
            turnId: turnId,
            speakerId: speakerId,
            priority: priority,
            language: language,
            speed: speed,
            emotion: emotion,
            actingIntensity: actingIntensity,
            interruptExisting: interruptExisting
        )
        if let preemption = started.preemption {
            var cancelMs: Double = 0
            if preemption.hadActivePlayback || player.isPlaying {
                cancelMs = await player.fadeOutAndStop(fadeMs: StreamingTtsContract.defaultFadeOutMs, reason: .preempted)
            }
            telemetry?.recordBargeIn(cancelMs: cancelMs)
            emit(.interrupted(
                turnId: preemption.interruptedTurnId,
                reason: .preempted,
                cancelMs: cancelMs,
                generationEpoch: preemption.newEpoch
            ))
        }
        await syncBusyState()
        return started.epoch
    }

    func streamAppend(turnId: String, textDelta: String) async {
        let added = await arbiter.appendDelta(turnId: turnId, textDelta: textDelta)
        if !added.isEmpty {
            kickPumps()
        }
    }

    func streamFinish(turnId: String) async {
        _ = await arbiter.finishInput(turnId: turnId)
        kickPumps()
        await syncBusyState()
    }

    /// One-shot full-text pipelined mode: automatically splits and streams Chunk 0 immediately.
    @discardableResult
    func speakFullText(
        turnId: String,
        speakerId: String,
        text: String,
        priority: StreamingTtsPriority = .userReply,
        language: String = "zh",
        speed: Float = 1.0,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        interruptExisting: Bool = true,
        bluetoothOnly: Bool? = nil
    ) async -> UInt64 {
        await runFullTextTurn(
            turnId: turnId, speakerId: speakerId, text: text, priority: priority,
            language: language, speed: speed, emotion: emotion, actingIntensity: actingIntensity,
            interruptExisting: interruptExisting, bluetoothOnly: bluetoothOnly
        )
    }

    /// Enqueues a group-chat speaker turn without interrupting the active speaker;
    /// Chunk 0 is pre-synthesized automatically as soon as the active speaker enters its final chunk.
    @discardableResult
    func enqueueSpeakerTurn(
        turnId: String,
        speakerId: String,
        text: String,
        priority: StreamingTtsPriority = .groupTurn,
        language: String = "zh",
        speed: Float = 1.0,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        bluetoothOnly: Bool? = nil
    ) async -> UInt64 {
        await runFullTextTurn(
            turnId: turnId, speakerId: speakerId, text: text, priority: priority,
            language: language, speed: speed, emotion: emotion, actingIntensity: actingIntensity,
            interruptExisting: false, bluetoothOnly: bluetoothOnly
        )
    }

    private func runFullTextTurn(
        turnId: String,
        speakerId: String,
        text: String,
        priority: StreamingTtsPriority,
        language: String,
        speed: Float,
        emotion: SpeechEmotion,
        actingIntensity: SpeechActingIntensity,
        interruptExisting: Bool,
        bluetoothOnly: Bool?
    ) async -> UInt64 {
        let epoch = await streamStart(
            turnId: turnId, speakerId: speakerId, priority: priority, language: language,
            speed: speed, emotion: emotion, actingIntensity: actingIntensity,
            interruptExisting: interruptExisting, bluetoothOnly: bluetoothOnly
        )
        await streamAppend(turnId: turnId, textDelta: text)
        await streamFinish(turnId: turnId)
        return epoch
    }

    @discardableResult
    func streamCancel(
        turnId: String,
        reason: StreamingTtsInterruptReason = .cancelTurn
    ) async -> Double {
        let effect = await arbiter.cancelTurn(turnId: turnId)
        guard effect.matched else { return 0 }
        var cancelMs: Double = 0
        if effect.wasPlayingTurn || player.isPlaying {
            cancelMs = await player.fadeOutAndStop(
                fadeMs: StreamingTtsContract.defaultFadeOutMs,
                reason: reason
            )
            telemetry?.recordBargeIn(cancelMs: cancelMs)
        }
        emit(.interrupted(
            turnId: turnId,
            reason: reason,
            cancelMs: cancelMs,
            generationEpoch: effect.newEpoch
        ))
        kickPumps()
        await syncBusyState()
        return cancelMs
    }

    func bargeInWithStatus(reason: StreamingTtsInterruptReason = .userBargeIn) async -> StreamingTtsBargeInResult {
        let effect = await arbiter.bargeIn()
        let playerBusy = player.isPlaying
        guard effect.hadActiveWork || playerBusy else {
            return StreamingTtsBargeInResult(idle: true, cancelMs: 0, generationEpoch: effect.newEpoch)
        }
        var cancelMs: Double = 0
        if effect.hadActivePlayback || playerBusy {
            cancelMs = await player.fadeOutAndStop(fadeMs: StreamingTtsContract.defaultFadeOutMs, reason: reason)
        }
        telemetry?.recordBargeIn(cancelMs: cancelMs)
        emit(.interrupted(
            turnId: effect.interruptedTurnId,
            reason: reason,
            cancelMs: cancelMs,
            generationEpoch: effect.newEpoch
        ))
        await syncBusyState()
        return StreamingTtsBargeInResult(idle: false, cancelMs: cancelMs, generationEpoch: effect.newEpoch)
    }

    @discardableResult
    func bargeIn(reason: StreamingTtsInterruptReason = .userBargeIn) async -> Double {
        (await bargeInWithStatus(reason: reason)).cancelMs
    }

    private func kickPumps() {
        ensureSynthPumpRunning()
        ensurePlayPumpRunning()
    }

    private func ensureSynthPumpRunning() {
        guard synthPumpTask == nil else { return }
        synthPumpTask = Task { await self.runSynthPump() }
    }

    private func ensurePlayPumpRunning() {
        guard playPumpTask == nil else { return }
        playPumpTask = Task { await self.runPlayPump() }
    }

    private func runSynthPump() async {
        await syncBusyState()
        while let work = await arbiter.takeNextSynthWork() {
            let req = work.request
            let flag = work.flag
            do {
                let output = try await synthesizer.synthesizeChunk(req) {
                    flag.isCancelled
                }
                if flag.isCancelled {
                    await arbiter.failSynthesis(request: req)
                    continue
                }
                if let readyChunk = await arbiter.completeSynthesis(request: req, output: output) {
                    emit(.chunkReady(
                        turnId: readyChunk.turnId,
                        speakerId: readyChunk.speakerId,
                        chunkIndex: readyChunk.chunkIndex,
                        text: readyChunk.text,
                        sampleRate: readyChunk.sampleRate,
                        frameCount: readyChunk.samples.count,
                        synthMs: readyChunk.synthMs,
                        generationEpoch: readyChunk.generationEpoch
                    ))
                    ensurePlayPumpRunning()
                }
            } catch is CancellationError {
                await arbiter.failSynthesis(request: req)
            } catch {
                await arbiter.failSynthesis(request: req)
                let stillCurrent = await arbiter.isEpochCurrent(req.generationEpoch)
                if stillCurrent && !flag.isCancelled {
                    emit(.error(
                        turnId: req.turnId,
                        message: error.localizedDescription,
                        generationEpoch: req.generationEpoch
                    ))
                }
            }
        }
        synthPumpTask = nil
        await syncBusyState()
        if await arbiter.hasPendingSynthWork() { ensureSynthPumpRunning() }
    }

    private func runPlayPump() async {
        await syncBusyState()
        while let chunk = await arbiter.takeNextPlaybackChunk() {
            let turnId = chunk.turnId
            let epoch = chunk.generationEpoch
            let played = await player.playChunk(chunk) { [weak self] startedAt in
                guard let self else { return }
                await self.handlePlaybackStarted(turnId: turnId, generationEpoch: epoch, startedAt: startedAt)
            }
            let result = await arbiter.finishPlaybackChunk(chunk)
            if let result, played, result.turnCompleted {
                telemetry?.recordTurnFinished(chunkCount: result.totalChunks, mode: .streaming)
                emit(.turnFinished(
                    turnId: result.turnId,
                    speakerId: result.speakerId,
                    chunkCount: result.totalChunks,
                    generationEpoch: result.generationEpoch
                ))
            }
            ensureSynthPumpRunning()
        }
        playPumpTask = nil
        await syncBusyState()
        if await arbiter.hasPendingPlaybackWork() { ensurePlayPumpRunning() }
    }

    private func handlePlaybackStarted(
        turnId: String,
        generationEpoch: UInt64,
        startedAt: TimeInterval
    ) async {
        guard let info = await arbiter.markPlaybackStarted(
            turnId: turnId,
            generationEpoch: generationEpoch,
            nowUptime: startedAt
        ) else {
            return
        }
        telemetry?.recordPlaybackStarted(
            ttfaMs: info.ttfaMs,
            firstChunkChars: info.firstChunkChars,
            mode: .streaming
        )
        emit(.playbackStarted(
            turnId: turnId,
            speakerId: info.speakerId,
            ttfaMs: info.ttfaMs,
            firstChunkChars: info.firstChunkChars,
            generationEpoch: generationEpoch
        ))
    }

    private func emit(_ event: StreamingTtsEvent) {
        onEvent?(event)
    }

    private func syncBusyState() async {
        let active = await arbiter.hasActiveWork()
        let busyNow = active || player.isPlaying
        if busyNow != reportedBusy {
            reportedBusy = busyNow
            onBusyChanged?(busyNow)
        }
    }
}

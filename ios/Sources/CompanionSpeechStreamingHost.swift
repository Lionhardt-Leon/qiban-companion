import Foundation

/// Thin @MainActor coordinator routing Home offline speech (`CompanionSpeech.speak`) and
/// native 1v1 VoiceCall offline streaming (`beginStreamingSpeak` / `enqueueStreamingSentence`)
/// onto `StreamingTtsPipeline` (two-tier `6/12/16` & `16/28/34/40` splitting, zero-WAV PCM,
/// `<= 20ms` fade-out barge-in, mouthLevel, Bluetooth privacy, and 12s/180s ONNX reclaim).
@MainActor
final class CompanionSpeechStreamingHost {
    typealias PipelineFactory = @MainActor (
        _ onEvent: @escaping @Sendable (StreamingTtsEvent) -> Void,
        _ onMouthLevel: @escaping @Sendable (Float) -> Void,
        _ onBusyChanged: @escaping @Sendable (Bool) -> Void
    ) -> StreamingTtsPipeline

    private weak var speech: CompanionSpeech?
    private var pipeline: StreamingTtsPipeline?
    private var activeTurnId: String?
    private var activeMessageID: UUID?
    private var activePreferences: SpeechPreferences = SpeechPreferences()
    private var activeInCall = false
    private var activeCompletion: ((Bool) -> Void)?
    private var opTask: Task<Void, Never>?
    private var sessionEpoch: UInt64 = 0
    var pipelineFactoryForTesting: PipelineFactory?

    init(speech: CompanionSpeech) {
        self.speech = speech
    }

    var isActive: Bool {
        activeTurnId != nil
    }

    func speakOffline(
        messageID: UUID,
        speakerId: String,
        title: String,
        isFast: Bool,
        text: String,
        preferences: SpeechPreferences,
        inCall: Bool,
        bluetoothOnly: Bool,
        emotion: SpeechEmotion,
        completion: ((Bool) -> Void)?
    ) {
        let turnId = "home_\(messageID.uuidString)_\(UUID().uuidString.prefix(6))"
        let statusText = isFast
            ? "极速引擎正在流式合成 \(title)…"
            : "正在本机流式合成 \(title)…"
        beginSession(
            turnId: turnId,
            messageID: messageID,
            preferences: preferences,
            inCall: inCall,
            statusText: statusText,
            completion: completion
        )
        guard let pipe = ensurePipeline() else { return }
        let lang = preferences.language
        let speed = preferences.speed
        let vol = preferences.volume
        let intensity = preferences.effectiveActingIntensity
        let turnEpoch = sessionEpoch
        enqueueOp { [weak self] in
            guard await self?.isSessionEpochCurrent(turnEpoch) == true else { return }
            await pipe.updateVolume(vol)
            _ = await pipe.speakFullText(
                turnId: turnId,
                speakerId: speakerId,
                text: text,
                priority: .userReply,
                language: lang,
                speed: speed,
                emotion: emotion,
                actingIntensity: intensity,
                interruptExisting: true,
                bluetoothOnly: bluetoothOnly
            )
        }
    }

    func beginOfflineStream(
        messageID: UUID,
        speakerId: String,
        title: String,
        isFast: Bool,
        preferences: SpeechPreferences,
        inCall: Bool,
        bluetoothOnly: Bool,
        emotion: SpeechEmotion,
        completion: ((Bool) -> Void)?
    ) {
        let turnId = "call_\(messageID.uuidString)_\(UUID().uuidString.prefix(6))"
        let statusText = isFast
            ? "极速引擎正在流式合成 \(title)…"
            : "正在本机流式合成 \(title)…"
        beginSession(
            turnId: turnId,
            messageID: messageID,
            preferences: preferences,
            inCall: inCall,
            statusText: statusText,
            completion: completion
        )
        guard let pipe = ensurePipeline() else { return }
        let lang = preferences.language
        let speed = preferences.speed
        let vol = preferences.volume
        let intensity = preferences.effectiveActingIntensity
        let turnEpoch = sessionEpoch
        enqueueOp { [weak self] in
            guard await self?.isSessionEpochCurrent(turnEpoch) == true else { return }
            await pipe.updateVolume(vol)
            _ = await pipe.streamStart(
                turnId: turnId,
                speakerId: speakerId,
                priority: .userReply,
                language: lang,
                speed: speed,
                emotion: emotion,
                actingIntensity: intensity,
                interruptExisting: true,
                bluetoothOnly: bluetoothOnly
            )
        }
    }

    func appendDelta(_ text: String) {
        guard let turnId = activeTurnId, !text.isEmpty, let pipe = pipeline else { return }
        enqueueOp {
            await pipe.streamAppend(turnId: turnId, textDelta: text)
        }
    }

    func finishStream() {
        guard let turnId = activeTurnId, let pipe = pipeline else { return }
        enqueueOp {
            await pipe.streamFinish(turnId: turnId)
        }
    }

    func stop(reason: StreamingTtsInterruptReason = .explicitStop) {
        let hadTurn = activeTurnId != nil || activeCompletion != nil
        sessionEpoch &+= 1
        activeTurnId = nil
        activeMessageID = nil
        activeInCall = false
        let previousOp = opTask
        previousOp?.cancel()
        let pending = activeCompletion
        activeCompletion = nil
        if let pipe = pipeline {
            opTask = Task {
                if let previousOp { _ = await previousOp.value }
                _ = await pipe.bargeIn(reason: reason)
            }
        } else {
            opTask = nil
        }
        if hadTurn {
            speech?.completeStreamingHostTurn(success: false, errorMessage: nil)
            pending?(false)
        }
    }

    private func isSessionEpochCurrent(_ epoch: UInt64) -> Bool {
        sessionEpoch == epoch
    }

    // MARK: - Internal Helpers

    private func beginSession(
        turnId: String,
        messageID: UUID,
        preferences: SpeechPreferences,
        inCall: Bool,
        statusText: String,
        completion: ((Bool) -> Void)?
    ) {
        sessionEpoch &+= 1
        activeTurnId = turnId
        activeMessageID = messageID
        activePreferences = preferences
        activeInCall = inCall
        activeCompletion = completion
        let previousOp = opTask
        previousOp?.cancel()
        opTask = previousOp
        speech?.prepareStreamingHostStart(status: statusText, inCall: inCall)
    }

    private func enqueueOp(_ work: @escaping @Sendable () async -> Void) {
        let previous = opTask
        opTask = Task {
            if let previous {
                _ = await previous.value
            }
            guard !Task.isCancelled else { return }
            await work()
        }
    }

    private func ensurePipeline() -> StreamingTtsPipeline? {
        if let existing = pipeline {
            return existing
        }
        let onEvent: @Sendable (StreamingTtsEvent) -> Void = { [weak self] event in
            Task { @MainActor [weak self] in
                self?.handleEvent(event)
            }
        }
        let onMouthLevel: @Sendable (Float) -> Void = { [weak self] level in
            Task { @MainActor [weak self] in
                self?.speech?.updateStreamingMouthLevel(level)
            }
        }
        let onBusyChanged: @Sendable (Bool) -> Void = { [weak self] active in
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.speech?.applyStreamingBusyState(active, inCall: self.activeInCall)
            }
        }
        let created: StreamingTtsPipeline
        if let factory = pipelineFactoryForTesting {
            created = factory(onEvent, onMouthLevel, onBusyChanged)
        } else if let speech {
            created = StreamingTtsSpeechFactory.makePipeline(
                speech: speech,
                worker: speech.worker,
                preferencesProvider: { [weak self] in
                    self?.activePreferences ?? SpeechPreferences()
                },
                onEvent: onEvent,
                onMouthLevel: onMouthLevel,
                onBusyChanged: onBusyChanged,
                onDiagnostics: { [weak speech] diag in
                    Task { @MainActor [weak speech] in
                        speech?.updateStreamingDiagnostics(diag)
                    }
                }
            )
        } else {
            return nil
        }
        pipeline = created
        return created
    }

    private func handleEvent(_ event: StreamingTtsEvent) {
        switch event {
        case .playbackStarted(let turnId, _, _, _, _):
            guard turnId == activeTurnId, let msgID = activeMessageID else { return }
            speech?.markStreamingPlaybackStarted(messageID: msgID)
        case .turnFinished(let turnId, _, _, _):
            guard turnId == activeTurnId else { return }
            finishActiveTurn(success: true, errorMessage: nil)
        case .interrupted(let turnId, let reason, _, _):
            guard let active = activeTurnId, turnId == active else { return }
            if reason == .audioRouteBlocked {
                speech?.updateStreamingStatus("未连接蓝牙／耳机，已拦截外放")
            }
            finishActiveTurn(success: false, errorMessage: nil)
        case .error(let turnId, let message, _):
            guard let active = activeTurnId, turnId == active else { return }
            finishActiveTurn(success: false, errorMessage: message)
        case .chunkReady:
            break
        }
    }

    private func finishActiveTurn(success: Bool, errorMessage: String?) {
        activeTurnId = nil
        activeMessageID = nil
        activeInCall = false
        opTask = nil
        let pending = activeCompletion
        activeCompletion = nil
        speech?.completeStreamingHostTurn(success: success, errorMessage: errorMessage)
        pending?(success)
    }
}

extension CompanionSpeech {
    @MainActor
    func makeStreamingPipeline(
        preferencesProvider: @escaping @MainActor @Sendable () -> SpeechPreferences,
        onEvent: (@Sendable (StreamingTtsEvent) -> Void)? = nil
    ) -> StreamingTtsPipeline {
        let pipe = StreamingTtsSpeechFactory.makePipeline(
            speech: self,
            worker: worker,
            preferencesProvider: preferencesProvider,
            onEvent: onEvent,
            onMouthLevel: { [weak self] level in
                guard let self else { return }
                Task { @MainActor [weak self] in
                    self?.updateStreamingMouthLevel(level)
                }
            },
            onBusyChanged: { [weak self] active in
                guard let self else { return }
                Task { @MainActor [weak self] in
                    self?.applyStreamingBusyState(active)
                }
            }
        )
        managedStreamingPipeline = pipe
        return pipe
    }

    @MainActor
    func stopLegacyForExternalStream() {
        nativeStreamingHost.stop(reason: .preempted)
        guard hasLegacyPlaybackActive else { return }
        let savedBridge = managedStreamingPipeline
        managedStreamingPipeline = nil
        stop()
        managedStreamingPipeline = savedBridge
    }

    @MainActor
    func cancelLegacyVoiceWork(reason: String) -> Bool {
        let hadHost = nativeStreamingHost.isActive
        let hadLegacy = hasLegacyPlaybackActive
        let hadWorker = worker.hasActiveSynthesis()
        if hadHost || hadLegacy {
            stopLegacyForExternalStream()
        }
        if hadWorker {
            worker.cancelAllActive(reason: reason)
        }
        return hadHost || hadLegacy || hadWorker
    }
}

import Foundation
import UIKit

/// Thread-safe telemetry holder for `qiban-core-diag/1` `ttsOnnx` streaming fields.
/// All NSLock calls remain strictly synchronous so Swift 5 / Xcode 16.4 concurrency stays warning-free.
final class StreamingTtsTelemetryStore: @unchecked Sendable {
    private let lock = NSLock()
    private var lastTtfaMs: Double? = nil
    private var lastFirstChunkChars: Int? = nil
    private var lastChunkCount: Int? = nil
    private var lastBargeInCancelMs: Double? = nil
    private var lastPipelineMode: StreamingTtsPipelineMode? = nil

    func recordPlaybackStarted(
        ttfaMs: Double,
        firstChunkChars: Int,
        mode: StreamingTtsPipelineMode = .streaming
    ) {
        let safeTtfa = ttfaMs.isFinite ? max(0, ttfaMs) : 0
        let safeChars = max(0, firstChunkChars)
        lock.lock()
        lastTtfaMs = safeTtfa
        lastFirstChunkChars = safeChars
        lastPipelineMode = mode
        lock.unlock()
    }

    func recordTurnFinished(chunkCount: Int, mode: StreamingTtsPipelineMode = .streaming) {
        let safeCount = max(0, chunkCount)
        lock.lock()
        lastChunkCount = safeCount
        lastPipelineMode = mode
        lock.unlock()
    }

    func recordBargeIn(cancelMs: Double) {
        let safeCancel = cancelMs.isFinite ? max(0, cancelMs) : 0
        lock.lock()
        lastBargeInCancelMs = safeCancel
        lock.unlock()
    }

    func recordOneshotSynthesis(elapsedMs: Double, chunkCount: Int = 1) {
        let safeElapsed = elapsedMs.isFinite ? max(0, elapsedMs) : 0
        lock.lock()
        if lastPipelineMode != .streaming {
            lastPipelineMode = .oneshot
        }
        if lastTtfaMs == nil {
            lastTtfaMs = safeElapsed
        }
        if lastChunkCount == nil {
            lastChunkCount = max(1, chunkCount)
        }
        lock.unlock()
    }

    func reset() {
        lock.lock()
        lastTtfaMs = nil
        lastFirstChunkChars = nil
        lastChunkCount = nil
        lastBargeInCancelMs = nil
        lastPipelineMode = nil
        lock.unlock()
    }

    func snapshotFields() -> [String: Any] {
        lock.lock()
        let ttfa = lastTtfaMs
        let firstChars = lastFirstChunkChars
        let chunks = lastChunkCount
        let cancelMs = lastBargeInCancelMs
        let mode = lastPipelineMode
        lock.unlock()

        let ttfaVal: Any = ttfa.map(CoreDiagnostics.round1) ?? NSNull()
        let firstCharsVal: Any = firstChars ?? NSNull()
        let chunksVal: Any = chunks ?? NSNull()
        let cancelVal: Any = cancelMs.map(CoreDiagnostics.round1) ?? NSNull()
        let modeVal: Any = mode?.rawValue ?? NSNull()

        return [
            "lastTtfaMs": ttfaVal,
            "lastFirstChunkChars": firstCharsVal,
            "lastChunkCount": chunksVal,
            "lastBargeInCancelMs": cancelVal,
            "lastPipelineMode": modeVal
        ]
    }

    static func markdownSummaryLine(from tts: [String: Any]) -> String {
        let mode = CoreDiagnosticsFormatting.formatScalar(tts["lastPipelineMode"])
        let ttfa = CoreDiagnosticsFormatting.formatScalar(tts["lastTtfaMs"])
        let firstChars = CoreDiagnosticsFormatting.formatScalar(tts["lastFirstChunkChars"])
        let chunks = CoreDiagnosticsFormatting.formatScalar(tts["lastChunkCount"])
        let cancelMs = CoreDiagnosticsFormatting.formatScalar(tts["lastBargeInCancelMs"])
        return "- 流式 TTS 指标: mode=`\(mode)` · lastTtfaMs=\(ttfa) · firstChunkChars=\(firstChars) · chunks=\(chunks) · bargeInCancelMs=\(cancelMs)"
    }
}

/// Thin helper constructing the default `StreamingTtsPipeline` bound to `CompanionSpeech`
/// without bloating `CompanionSpeech.swift` or holding any ONNX session references.
enum StreamingTtsSpeechFactory {
    @MainActor
    static func resolveVoiceTarget(
        speech: CompanionSpeech,
        preferences: SpeechPreferences,
        speakerId: String,
        language: String
    ) -> StreamingTtsVoiceTarget? {
        let raw = speakerId.trimmingCharacters(in: .whitespacesAndNewlines)
        let effectiveRaw = (raw.isEmpty || raw == "auto") ? preferences.voiceID : raw
        let cleanID = CompanionSpeech.stripVoicePrefixes(effectiveRaw)
        let allowGPU = UIApplication.shared.applicationState == .active
        let computeMode: VoiceComputeMode = allowGPU ? preferences.acceleration : .cpu

        let preferFast = effectiveRaw.hasPrefix("fast:")
            || (!effectiveRaw.hasPrefix("hq:") && preferences.effectiveEngineMode == .fastLite)
        if preferFast,
           let fastVoice = speech.fastVoices.first(where: { $0.id == cleanID })
            ?? speech.fastVoices.first(where: { $0.language == language })
            ?? speech.fastVoices.first {
            return .fast(
                root: speech.fastLibrary.current,
                sharedResourcesRoot: speech.library.sharedResourcesRoot(),
                voice: fastVoice,
                computeMode: computeMode
            )
        }
        if let hqVoice = speech.voices.first(where: { $0.id == cleanID })
            ?? speech.voices.first(where: { $0.language == language })
            ?? speech.voices.first {
            return .hq(
                root: speech.library.rootForVoice(hqVoice.id),
                voice: hqVoice,
                computeMode: computeMode,
                residentCache: preferences.isResidentCacheEnabled,
                skipChineseBert: preferences.isSkipChineseBertEnabled
            )
        }
        if let fastVoice = speech.fastVoices.first(where: { $0.id == cleanID }) ?? speech.fastVoices.first {
            return .fast(
                root: speech.fastLibrary.current,
                sharedResourcesRoot: speech.library.sharedResourcesRoot(),
                voice: fastVoice,
                computeMode: computeMode
            )
        }
        return nil
    }

    @MainActor
    static func makePipeline(
        speech: CompanionSpeech,
        worker: SpeechEngineWorker,
        preferencesProvider: @escaping @MainActor @Sendable () -> SpeechPreferences,
        onEvent: (@Sendable (StreamingTtsEvent) -> Void)?,
        onMouthLevel: @escaping @Sendable (Float) -> Void,
        onBusyChanged: @escaping @Sendable (Bool) -> Void
    ) -> StreamingTtsPipeline {
        let synth = WorkerStreamingTtsSynthesizer(worker: worker) { [weak speech] speakerId, language in
            guard let speech else { return nil }
            let prefs = preferencesProvider()
            return resolveVoiceTarget(
                speech: speech,
                preferences: prefs,
                speakerId: speakerId,
                language: language
            )
        }
        let player = StreamingPcmPlayer()
        player.onMouthLevel = onMouthLevel
        player.updateVolume(preferencesProvider().volume)
        return StreamingTtsPipeline(
            synthesizer: synth,
            player: player,
            onEvent: onEvent,
            onBusyChanged: onBusyChanged
        )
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
}

/// Thin WKScriptMessage command handler for the frozen `qiban-stream-tts/1` bridge protocol.
/// Keeps `ChatModuleController.swift` growth minimal while remaining 100% opt-in until Slice 3-3 enables `capabilities.streamingTts`.
@MainActor
final class StreamingTtsBridgeHandler {
    private let speech: CompanionSpeech
    private let preferencesProvider: @MainActor @Sendable () -> SpeechPreferences
    private let emitEvent: @MainActor @Sendable ([String: Any]) async -> Void
    private var pipeline: StreamingTtsPipeline?

    init(
        speech: CompanionSpeech,
        preferencesProvider: @escaping @MainActor @Sendable () -> SpeechPreferences,
        emitEvent: @escaping @MainActor @Sendable ([String: Any]) async -> Void
    ) {
        self.speech = speech
        self.preferencesProvider = preferencesProvider
        self.emitEvent = emitEvent
    }

    static func handlesCommand(_ command: String) -> Bool {
        StreamingTtsCommandName(rawValue: command) != nil
    }

    private func activePipeline() -> StreamingTtsPipeline {
        if let existing = pipeline {
            return existing
        }
        let emitFn = emitEvent
        let created = speech.makeStreamingPipeline(
            preferencesProvider: preferencesProvider,
            onEvent: { event in
                Task { @MainActor in
                    let payload = event.toBridgeDictionary()
                    await emitFn(payload)
                }
            }
        )
        pipeline = created
        return created
    }

    func stopIfInitialized(reason: StreamingTtsInterruptReason = .explicitStop) {
        guard let existing = pipeline else { return }
        Task {
            _ = await existing.bargeIn(reason: reason)
        }
    }

    func handle(_ command: String, body: [String: Any]) async throws -> [String: Any] {
        guard let cmd = StreamingTtsCommandName(rawValue: command) else {
            throw CompanionError.message("不支持的流式语音命令。")
        }
        let prefs = preferencesProvider()
        let pipe = activePipeline()
        switch cmd {
        case .streamStart:
            let turnId = (body["turnId"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? UUID().uuidString
            let speakerId = (body["speakerId"] as? String) ?? (body["voiceID"] as? String) ?? ""
            let priority = StreamingTtsPriority.parse(body["priority"] as? String)
            let lang = (body["language"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? prefs.language
            let rawSpeed = Float((body["speed"] as? NSNumber)?.doubleValue ?? Double(prefs.speed))
            let speed = max(0.7, min(1.3, rawSpeed.isFinite ? rawSpeed : 1.0))
            let emotion = SpeechEmotion.parse(body["emotion"] as? String)
            let intensity = SpeechActingIntensity.parse(body["actingIntensity"] as? String) ?? prefs.effectiveActingIntensity
            let interruptExisting = body["interruptExisting"] as? Bool ?? false
            let bluetoothOnly = body["bluetoothOnly"] as? Bool
            let epoch = await pipe.streamStart(
                turnId: turnId,
                speakerId: speakerId,
                priority: priority,
                language: lang,
                speed: speed,
                emotion: emotion,
                actingIntensity: intensity,
                interruptExisting: interruptExisting,
                bluetoothOnly: bluetoothOnly
            )
            return ["ok": true, "schema": StreamingTtsContract.schema, "turnId": turnId, "generationEpoch": Int(epoch)]

        case .streamAppend:
            let turnId = body["turnId"] as? String ?? ""
            let delta = (body["textDelta"] as? String) ?? (body["text"] as? String) ?? ""
            await pipe.streamAppend(turnId: turnId, textDelta: delta)
            return ["ok": true, "turnId": turnId]

        case .streamFinish:
            let turnId = body["turnId"] as? String ?? ""
            await pipe.streamFinish(turnId: turnId)
            return ["ok": true, "turnId": turnId]

        case .streamCancel:
            let turnId = body["turnId"] as? String ?? ""
            let reason = StreamingTtsInterruptReason.parse(body["reason"] as? String)
            let cancelMs = await pipe.streamCancel(turnId: turnId, reason: reason)
            return ["ok": true, "turnId": turnId, "cancelMs": CoreDiagnostics.round1(cancelMs)]

        case .bargeIn:
            let reason = StreamingTtsInterruptReason.parse(body["reason"] as? String)
            let cancelMs = await pipe.bargeIn(reason: reason)
            let epoch = await pipe.currentEpoch()
            return ["ok": true, "cancelMs": CoreDiagnostics.round1(cancelMs), "generationEpoch": Int(epoch)]

        case .enqueueSpeakerTurn:
            let turnId = (body["turnId"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? UUID().uuidString
            let speakerId = (body["speakerId"] as? String) ?? (body["voiceID"] as? String) ?? ""
            let text = body["text"] as? String ?? ""
            let priority = StreamingTtsPriority.parse(body["priority"] as? String ?? "groupTurn")
            let lang = (body["language"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? prefs.language
            let rawSpeed = Float((body["speed"] as? NSNumber)?.doubleValue ?? Double(prefs.speed))
            let speed = max(0.7, min(1.3, rawSpeed.isFinite ? rawSpeed : 1.0))
            let emotion = SpeechEmotion.parse(body["emotion"] as? String)
            let intensity = SpeechActingIntensity.parse(body["actingIntensity"] as? String) ?? prefs.effectiveActingIntensity
            let epoch = await pipe.enqueueSpeakerTurn(
                turnId: turnId,
                speakerId: speakerId,
                text: text,
                priority: priority,
                language: lang,
                speed: speed,
                emotion: emotion,
                actingIntensity: intensity
            )
            return ["ok": true, "turnId": turnId, "generationEpoch": Int(epoch)]
        }
    }
}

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
        onBusyChanged: @escaping @Sendable (Bool) -> Void,
        onDiagnostics: (@Sendable (String) -> Void)? = nil
    ) -> StreamingTtsPipeline {
        let synth = WorkerStreamingTtsSynthesizer(
            worker: worker,
            resolveVoice: { [weak speech] speakerId, language in
                guard let speech else { return nil }
                return resolveVoiceTarget(
                    speech: speech,
                    preferences: preferencesProvider(),
                    speakerId: speakerId,
                    language: language
                )
            },
            onDiagnostics: onDiagnostics
        )
        let box = StreamingPipelineWeakBox()
        let player = StreamingPcmPlayer()
        player.onMouthLevel = onMouthLevel
        player.onRouteBlocked = {
            Task {
                if let p = box.get() {
                    _ = await p.bargeIn(reason: .audioRouteBlocked)
                }
            }
        }
        player.onSessionInterrupted = {
            Task {
                if let p = box.get() {
                    _ = await p.bargeIn(reason: .audioSessionInterrupted)
                }
            }
        }
        player.updateVolume(preferencesProvider().volume)
        let pipe = StreamingTtsPipeline(
            synthesizer: synth,
            player: player,
            onEvent: onEvent,
            onBusyChanged: onBusyChanged
        )
        box.set(pipe)
        return pipe
    }
}

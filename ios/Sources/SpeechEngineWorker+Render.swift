import Foundation

extension SpeechEngineWorker {
    func render(
        root: URL,
        voice: VoiceManifest.Voice,
        parts: [String],
        speed: Float,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool,
        cancellation: SpeechCancellation,
        gate: SpeechBackpressure,
        chunk: @escaping (Data, String) -> Void,
        finish: @escaping (Error?) -> Void
    ) {
        let pause = SpeechProsodyProfile.profile(for: emotion, intensity: actingIntensity).pauseMs
        let segs = parts.map { SpeechSegment(text: $0, lang: voice.language, emotion: emotion, pauseMs: pause) }
        renderSegments(
            root: root,
            voice: voice,
            segments: segs,
            speed: speed,
            actingIntensity: actingIntensity,
            computeMode: computeMode,
            residentCache: residentCache,
            skipChineseBert: skipChineseBert,
            cancellation: cancellation,
            gate: gate,
            chunk: chunk,
            finish: finish
        )
    }

    func renderSegments(
        root: URL,
        voice: VoiceManifest.Voice,
        segments: [SpeechSegment],
        speed: Float,
        actingIntensity: SpeechActingIntensity = .delicate,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool,
        cancellation: SpeechCancellation,
        gate: SpeechBackpressure,
        chunk: @escaping (Data, String) -> Void,
        finish: @escaping (Error?) -> Void
    ) {
        let key = SpeechPoolPolicy.hqPoolKey(voiceID: voice.id)
        runSynthesis(on: queue, gate: hqInferenceGate, key: key, voiceID: voice.id, cancellation: cancellation, work: {
            let renderStarted = ProcessInfo.processInfo.systemUptime
            let engine = try self.acquireHqEngine(key: key, root: root, voice: voice, computeMode: computeMode, residentCache: residentCache, skipChineseBert: skipChineseBert)
            for (partIndex, seg) in segments.enumerated() {
                try gate.acquire()
                try cancellation.check()
                let leadMs = partIndex == 0 ? 80 : 12
                let trailMs = partIndex < segments.count - 1 ? max(0, min(1500, seg.pauseMs) - 12) : 0
                let audio = try autoreleasepool {
                    SpeechWAV.encode(try engine.synthesize(seg.text, speed: speed, emotion: seg.emotion, actingIntensity: actingIntensity, cancellation: cancellation), rate: 32000, leadSilenceMs: leadMs, trailSilenceMs: trailMs)
                }
                try cancellation.check()
                let prefix = partIndex == 0 ? String(format: "首段可播耗时 %.2fs\n", ProcessInfo.processInfo.systemUptime - renderStarted) : ""
                chunk(audio, prefix + engine.diagnostics)
            }
        }, finish: { result in
            if case .failure(let error) = result {
                finish(error)
            } else {
                finish(nil)
            }
        })
    }

    func renderFast(
        root: URL,
        sharedResourcesRoot: URL?,
        voice: FastVoiceManifest.Voice,
        parts: [String],
        speed: Float,
        computeMode: VoiceComputeMode,
        cancellation: SpeechCancellation,
        gate: SpeechBackpressure,
        chunk: @escaping (Data, String) -> Void,
        finish: @escaping (Error?) -> Void
    ) {
        let key = SpeechPoolPolicy.fastPoolKey(voiceID: voice.id)
        runSynthesis(on: queue, key: key, voiceID: voice.id, cancellation: cancellation, work: {
            let renderStarted = ProcessInfo.processInfo.systemUptime
            let engine = try self.acquireFastEngine(key: key, root: root, sharedResourcesRoot: sharedResourcesRoot, voice: voice, computeMode: computeMode)
            for (partIndex, text) in parts.enumerated() {
                try gate.acquire()
                try cancellation.check()
                let audio = try autoreleasepool {
                    SpeechWAV.encode(try engine.synthesize(text, speed: speed, cancellation: cancellation), rate: engine.sampleRate, leadSilenceMs: 80)
                }
                try cancellation.check()
                let prefix = partIndex == 0 ? String(format: "首段可播耗时 %.2fs（极速引擎）\n", ProcessInfo.processInfo.systemUptime - renderStarted) : ""
                chunk(audio, prefix + engine.diagnostics)
            }
        }, finish: { result in
            if case .failure(let error) = result {
                finish(error)
            } else {
                finish(nil)
            }
        })
    }

    func renderFastSentence(
        root: URL,
        sharedResourcesRoot: URL?,
        voice: FastVoiceManifest.Voice,
        text: String,
        speed: Float,
        computeMode: VoiceComputeMode,
        cancellation: SpeechCancellation,
        isFirst: Bool
    ) async throws -> (Data, String) {
        let key = SpeechPoolPolicy.fastPoolKey(voiceID: voice.id)
        return try await runSynthesisAsync(on: queue, key: key, voiceID: voice.id, cancellation: cancellation) {
            let started = ProcessInfo.processInfo.systemUptime
            let engine = try self.acquireFastEngine(key: key, root: root, sharedResourcesRoot: sharedResourcesRoot, voice: voice, computeMode: computeMode)
            try cancellation.check()
            let audio = try autoreleasepool {
                SpeechWAV.encode(try engine.synthesize(text, speed: speed, cancellation: cancellation), rate: engine.sampleRate, leadSilenceMs: 80)
            }
            try cancellation.check()
            let metrics = (isFirst ? String(format: "流式首句可播耗时 %.2fs（极速引擎）\n", ProcessInfo.processInfo.systemUptime - started) : "") + engine.diagnostics
            return (audio, metrics)
        }
    }

    func renderHqSentence(
        root: URL,
        voice: VoiceManifest.Voice,
        text: String,
        speed: Float,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool,
        cancellation: SpeechCancellation,
        isFirst: Bool
    ) async throws -> (Data, String) {
        let key = SpeechPoolPolicy.hqPoolKey(voiceID: voice.id)
        return try await runSynthesisAsync(on: queue, gate: hqInferenceGate, key: key, voiceID: voice.id, cancellation: cancellation) {
            let started = ProcessInfo.processInfo.systemUptime
            let engine = try self.acquireHqEngine(key: key, root: root, voice: voice, computeMode: computeMode, residentCache: residentCache, skipChineseBert: skipChineseBert)
            try cancellation.check()
            let audio = try autoreleasepool {
                SpeechWAV.encode(try engine.synthesize(text, speed: speed, emotion: emotion, actingIntensity: actingIntensity, cancellation: cancellation), rate: 32000, leadSilenceMs: 80)
            }
            try cancellation.check()
            let metrics = (isFirst ? String(format: "流式首句可播耗时 %.2fs\n", ProcessInfo.processInfo.systemUptime - started) : "") + engine.diagnostics
            return (audio, metrics)
        }
    }

    func renderFastBuffer(
        root: URL,
        sharedResourcesRoot: URL?,
        voice: FastVoiceManifest.Voice,
        parts: [String],
        speed: Float,
        computeMode: VoiceComputeMode,
        cancellation: SpeechCancellation
    ) async throws -> Data {
        let key = SpeechPoolPolicy.fastPoolKey(voiceID: voice.id)
        return try await runSynthesisAsync(on: concurrentPoolQueue, gate: fastConcurrencyGate, key: key, voiceID: voice.id, cancellation: cancellation) {
            let engine = try self.acquireFastEngine(key: key, root: root, sharedResourcesRoot: sharedResourcesRoot, voice: voice, computeMode: computeMode)
            var all: [Float] = []
            for text in parts {
                try cancellation.check()
                all.append(contentsOf: try autoreleasepool { try engine.synthesize(text, speed: speed, cancellation: cancellation) })
            }
            try cancellation.check()
            return SpeechWAV.encode(all, rate: engine.sampleRate, leadSilenceMs: 80)
        }
    }

    func renderBuffer(
        root: URL,
        voice: VoiceManifest.Voice,
        parts: [String],
        speed: Float,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool,
        cancellation: SpeechCancellation
    ) async throws -> Data {
        let pause = SpeechProsodyProfile.profile(for: emotion, intensity: actingIntensity).pauseMs
        let segs = parts.map { SpeechSegment(text: $0, lang: voice.language, emotion: emotion, pauseMs: pause) }
        return try await renderSegmentsBuffer(
            root: root,
            voice: voice,
            segments: segs,
            speed: speed,
            actingIntensity: actingIntensity,
            computeMode: computeMode,
            residentCache: residentCache,
            skipChineseBert: skipChineseBert,
            cancellation: cancellation
        )
    }

    func renderSegmentsBuffer(
        root: URL,
        voice: VoiceManifest.Voice,
        segments: [SpeechSegment],
        speed: Float,
        actingIntensity: SpeechActingIntensity = .delicate,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool,
        cancellation: SpeechCancellation
    ) async throws -> Data {
        let key = SpeechPoolPolicy.hqPoolKey(voiceID: voice.id)
        return try await runSynthesisAsync(on: concurrentPoolQueue, gate: hqInferenceGate, key: key, voiceID: voice.id, cancellation: cancellation) {
            let engine = try self.acquireHqEngine(key: key, root: root, voice: voice, computeMode: computeMode, residentCache: residentCache, skipChineseBert: skipChineseBert)
            var all: [Float] = []
            for (idx, seg) in segments.enumerated() {
                try cancellation.check()
                all.append(contentsOf: try autoreleasepool { try engine.synthesize(seg.text, speed: speed, emotion: seg.emotion, actingIntensity: actingIntensity, cancellation: cancellation) })
                if idx < segments.count - 1 {
                    let gapSamples = max(0, min(1500, seg.pauseMs)) * 32
                    if gapSamples > 0 {
                        all.append(contentsOf: repeatElement(Float(0), count: gapSamples))
                    }
                }
            }
            try cancellation.check()
            return SpeechWAV.encode(all, rate: 32000, leadSilenceMs: 80)
        }
    }

    /// Streaming PCM path (HQ GPT-SoVITS): returns raw 32kHz Float32 samples without WAV encode/decode overhead.
    func renderHqPcmChunk(
        root: URL,
        voice: VoiceManifest.Voice,
        text: String,
        speed: Float,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool,
        cancellation: SpeechCancellation,
        isFirst: Bool
    ) async throws -> (samples: [Float], sampleRate: Int, diagnostics: String) {
        let key = SpeechPoolPolicy.hqPoolKey(voiceID: voice.id)
        return try await runSynthesisAsync(on: queue, gate: hqInferenceGate, key: key, voiceID: voice.id, cancellation: cancellation) {
            let started = ProcessInfo.processInfo.systemUptime
            let engine = try self.acquireHqEngine(
                key: key,
                root: root,
                voice: voice,
                computeMode: computeMode,
                residentCache: residentCache,
                skipChineseBert: skipChineseBert
            )
            try cancellation.check()
            let samples = try autoreleasepool {
                try engine.synthesize(
                    text,
                    speed: speed,
                    emotion: emotion,
                    actingIntensity: actingIntensity,
                    cancellation: cancellation
                )
            }
            try cancellation.check()
            let prefix = isFirst
                ? String(format: "流式 PCM 首块合成耗时 %.2fs\n", ProcessInfo.processInfo.systemUptime - started)
                : ""
            return (samples, 32000, prefix + engine.diagnostics)
        }
    }

    /// Streaming PCM path (FastVoice VITS-Lite): returns raw Float32 samples directly without WAV encode overhead.
    func renderFastPcmChunk(
        root: URL,
        sharedResourcesRoot: URL?,
        voice: FastVoiceManifest.Voice,
        text: String,
        speed: Float,
        computeMode: VoiceComputeMode,
        cancellation: SpeechCancellation,
        isFirst: Bool
    ) async throws -> (samples: [Float], sampleRate: Int, diagnostics: String) {
        let key = SpeechPoolPolicy.fastPoolKey(voiceID: voice.id)
        return try await runSynthesisAsync(on: queue, key: key, voiceID: voice.id, cancellation: cancellation) {
            let started = ProcessInfo.processInfo.systemUptime
            let engine = try self.acquireFastEngine(
                key: key,
                root: root,
                sharedResourcesRoot: sharedResourcesRoot,
                voice: voice,
                computeMode: computeMode
            )
            try cancellation.check()
            let samples = try autoreleasepool {
                try engine.synthesize(text, speed: speed, cancellation: cancellation)
            }
            try cancellation.check()
            let prefix = isFirst
                ? String(format: "流式 PCM 首块合成耗时 %.2fs（极速引擎）\n", ProcessInfo.processInfo.systemUptime - started)
                : ""
            return (samples, engine.sampleRate, prefix + engine.diagnostics)
        }
    }
}

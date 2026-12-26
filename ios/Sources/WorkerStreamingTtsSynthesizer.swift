import Foundation

/// Resolved voice target snapshot (pure Sendable value; holds zero strong references to ONNX sessions).
enum StreamingTtsVoiceTarget: Sendable {
    case hq(
        root: URL,
        voice: VoiceManifest.Voice,
        computeMode: VoiceComputeMode,
        residentCache: Bool,
        skipChineseBert: Bool
    )
    case fast(
        root: URL,
        sharedResourcesRoot: URL?,
        voice: FastVoiceManifest.Voice,
        computeMode: VoiceComputeMode
    )
}

/// Production synthesizer adapter bridging `SpeechEngineWorker` into `StreamingTtsPipeline`.
/// Holds only a weak reference to `SpeechEngineWorker` and ZERO references to ONNX sessions,
/// guaranteeing 100% compatibility with Wave 1A 12s background reclaim and 180s idle unload.
final class WorkerStreamingTtsSynthesizer: StreamingTtsSynthesizer, @unchecked Sendable {
    typealias VoiceResolver = @MainActor @Sendable (String, String) -> StreamingTtsVoiceTarget?

    private weak var worker: SpeechEngineWorker?
    private let resolveVoice: VoiceResolver
    private let onDiagnostics: (@Sendable (String) -> Void)?

    init(
        worker: SpeechEngineWorker,
        resolveVoice: @escaping VoiceResolver,
        onDiagnostics: (@Sendable (String) -> Void)? = nil
    ) {
        self.worker = worker
        self.resolveVoice = resolveVoice
        self.onDiagnostics = onDiagnostics
    }

    func synthesizeChunk(
        _ request: StreamingTtsSynthRequest,
        isCancelled: @escaping @Sendable () -> Bool
    ) async throws -> StreamingTtsSynthOutput {
        if isCancelled() {
            throw CancellationError()
        }
        guard let worker else {
            throw CompanionError.message("离线语音引擎已释放。")
        }
        let target = await MainActor.run {
            resolveVoice(request.speakerId, request.language)
        }
        guard let target else {
            throw CompanionError.message("尚未导入离线语音包，请先导入 .qvoice 语音包。")
        }
        if isCancelled() {
            throw CancellationError()
        }
        let cancellation = SpeechCancellation(externalCheck: isCancelled)
        let started = ProcessInfo.processInfo.systemUptime
        switch target {
        case .hq(let root, let voice, let computeMode, let residentCache, let skipChineseBert):
            let rendered = try await worker.renderHqPcmChunk(
                root: root,
                voice: voice,
                text: request.text,
                speed: request.speed,
                emotion: request.emotion,
                actingIntensity: request.actingIntensity,
                computeMode: computeMode,
                residentCache: residentCache,
                skipChineseBert: skipChineseBert,
                cancellation: cancellation,
                isFirst: request.isFirstChunkOfTurn
            )
            let elapsedMs = max(0, (ProcessInfo.processInfo.systemUptime - started) * 1000.0)
            onDiagnostics?(rendered.diagnostics)
            return StreamingTtsSynthOutput(
                samples: rendered.samples,
                sampleRate: rendered.sampleRate,
                diagnostics: rendered.diagnostics,
                synthMs: elapsedMs
            )
        case .fast(let root, let sharedRoot, let voice, let computeMode):
            let rendered = try await worker.renderFastPcmChunk(
                root: root,
                sharedResourcesRoot: sharedRoot,
                voice: voice,
                text: request.text,
                speed: request.speed,
                computeMode: computeMode,
                cancellation: cancellation,
                isFirst: request.isFirstChunkOfTurn
            )
            let elapsedMs = max(0, (ProcessInfo.processInfo.systemUptime - started) * 1000.0)
            onDiagnostics?(rendered.diagnostics)
            return StreamingTtsSynthOutput(
                samples: rendered.samples,
                sampleRate: rendered.sampleRate,
                diagnostics: rendered.diagnostics,
                synthMs: elapsedMs
            )
        }
    }
}

extension OfflineVoiceEngine {
    /// Cooperative cancellation overload accepting a Sendable closure checked at G2P/BERT/T2S/SoVITS boundaries.
    func synthesize(
        _ text: String,
        speed: Float,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        isCancelled: @escaping @Sendable () -> Bool
    ) throws -> [Float] {
        try synthesize(
            text,
            speed: speed,
            emotion: emotion,
            actingIntensity: actingIntensity,
            cancellation: SpeechCancellation(externalCheck: isCancelled)
        )
    }
}

extension FastVoiceEngine {
    /// Cooperative cancellation overload accepting a Sendable closure checked at G2P/interleave/VITS boundaries.
    func synthesize(
        _ text: String,
        speed: Float,
        isCancelled: @escaping @Sendable () -> Bool
    ) throws -> [Float] {
        try synthesize(text, speed: speed, cancellation: SpeechCancellation(externalCheck: isCancelled))
    }
}

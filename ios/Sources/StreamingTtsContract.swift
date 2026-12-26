import Foundation

/// Cross-platform frozen protocol contract for streaming TTS & multi-speaker floor arbitration.
/// Schema: `qiban-stream-tts/1` (shared 1:1 across iOS Slice 3-1, Android Slice 3-2, and chat-shell Slice 3-3).
enum StreamingTtsContract {
    static let schema = "qiban-stream-tts/1"
    static let maxPreSynthBufferDepth = 2
    static let lookaheadChunks = 1
    static let defaultFadeOutMs = 20
    static let defaultEdgeSmoothMs = 5
    static let canonicalSampleRate = 32000
}

enum StreamingTtsPriority: Int, Sendable, Comparable, CaseIterable {
    case preview = 1
    case groupTurn = 2
    case userReply = 3

    static func < (lhs: StreamingTtsPriority, rhs: StreamingTtsPriority) -> Bool {
        lhs.rawValue < rhs.rawValue
    }

    var wireName: String {
        switch self {
        case .preview: return "preview"
        case .groupTurn: return "groupTurn"
        case .userReply: return "userReply"
        }
    }

    static func parse(_ raw: String?) -> StreamingTtsPriority {
        let key = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        switch key {
        case "userreply", "user_reply", "reply":
            return .userReply
        case "groupturn", "group_turn", "group":
            return .groupTurn
        case "preview":
            return .preview
        default:
            return .userReply
        }
    }
}

enum StreamingTtsPipelineMode: String, Sendable {
    case streaming
    case oneshot
}

enum StreamingTtsInterruptReason: String, Sendable {
    case userBargeIn = "user_barge_in"
    case cancelTurn = "cancel_turn"
    case preempted = "preempted"
    case audioRouteBlocked = "audio_route_blocked"
    case audioSessionInterrupted = "audio_session_interrupted"
    case backgrounded = "backgrounded"
    case memoryWarning = "memory_warning"
    case explicitStop = "explicit_stop"

    static func parse(_ raw: String?) -> StreamingTtsInterruptReason {
        let key = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if let exact = StreamingTtsInterruptReason(rawValue: key) {
            return exact
        }
        switch key {
        case "bargein", "barge_in", "user":
            return .userBargeIn
        case "cancel":
            return .cancelTurn
        case "route", "bluetooth", "headphones":
            return .audioRouteBlocked
        case "background":
            return .backgrounded
        case "memory":
            return .memoryWarning
        default:
            return .explicitStop
        }
    }
}

enum StreamingTtsCommandName: String, Sendable, CaseIterable {
    case streamStart
    case streamAppend
    case streamFinish
    case streamCancel
    case bargeIn
    case enqueueSpeakerTurn
}

struct StreamingTtsSynthRequest: Sendable, Equatable {
    let turnId: String
    let speakerId: String
    let chunkIndex: Int
    let text: String
    let language: String
    let speed: Float
    let emotion: SpeechEmotion
    let actingIntensity: SpeechActingIntensity
    let generationEpoch: UInt64
    let isFirstChunkOfTurn: Bool
}

struct StreamingTtsSynthOutput: Sendable {
    let samples: [Float]
    let sampleRate: Int
    let diagnostics: String
    let synthMs: Double
}

struct StreamingPcmChunk: Sendable {
    let turnId: String
    let speakerId: String
    let chunkIndex: Int
    let text: String
    let samples: [Float]
    let sampleRate: Int
    let generationEpoch: UInt64
    let isFirstChunkOfTurn: Bool
    let isLastChunkOfTurn: Bool
    let synthMs: Double
}

enum StreamingTtsEvent: Sendable {
    case chunkReady(
        turnId: String,
        speakerId: String,
        chunkIndex: Int,
        text: String,
        sampleRate: Int,
        frameCount: Int,
        synthMs: Double,
        generationEpoch: UInt64
    )
    case playbackStarted(
        turnId: String,
        speakerId: String,
        ttfaMs: Double,
        firstChunkChars: Int,
        generationEpoch: UInt64
    )
    case turnFinished(
        turnId: String,
        speakerId: String,
        chunkCount: Int,
        generationEpoch: UInt64
    )
    case interrupted(
        turnId: String?,
        reason: StreamingTtsInterruptReason,
        cancelMs: Double,
        generationEpoch: UInt64
    )
    case error(
        turnId: String?,
        message: String,
        generationEpoch: UInt64
    )

    func toBridgeDictionary() -> [String: Any] {
        switch self {
        case .chunkReady(let turnId, let speakerId, let chunkIndex, let text, let sampleRate, let frameCount, let synthMs, let epoch):
            return [
                "type": "streamingTts",
                "event": "chunkReady",
                "turnId": turnId,
                "speakerId": speakerId,
                "chunkIndex": chunkIndex,
                "charCount": text.count,
                "sampleRate": sampleRate,
                "frameCount": frameCount,
                "synthMs": CoreDiagnostics.round1(synthMs),
                "generationEpoch": Int(epoch)
            ]
        case .playbackStarted(let turnId, let speakerId, let ttfaMs, let firstChunkChars, let epoch):
            return [
                "type": "streamingTts",
                "event": "playbackStarted",
                "turnId": turnId,
                "speakerId": speakerId,
                "ttfaMs": CoreDiagnostics.round1(ttfaMs),
                "firstChunkChars": firstChunkChars,
                "generationEpoch": Int(epoch)
            ]
        case .turnFinished(let turnId, let speakerId, let chunkCount, let epoch):
            return [
                "type": "streamingTts",
                "event": "turnFinished",
                "turnId": turnId,
                "speakerId": speakerId,
                "chunkCount": chunkCount,
                "generationEpoch": Int(epoch)
            ]
        case .interrupted(let turnId, let reason, let cancelMs, let epoch):
            let turnVal: Any = turnId ?? NSNull()
            return [
                "type": "streamingTts",
                "event": "interrupted",
                "turnId": turnVal,
                "reason": reason.rawValue,
                "cancelMs": CoreDiagnostics.round1(cancelMs),
                "generationEpoch": Int(epoch)
            ]
        case .error(let turnId, let message, let epoch):
            let turnVal: Any = turnId ?? NSNull()
            return [
                "type": "streamingTts",
                "event": "error",
                "turnId": turnVal,
                "message": message,
                "generationEpoch": Int(epoch)
            ]
        }
    }
}

/// Cooperative cancellation token shared across legacy and streaming offline voice synthesis.
final class SpeechCancellation: @unchecked Sendable {
    private let lock = NSLock()
    private var stopped = false
    private let externalCheck: (@Sendable () -> Bool)?

    init(externalCheck: (@Sendable () -> Bool)? = nil) {
        self.externalCheck = externalCheck
    }

    var isCancelled: Bool {
        lock.lock()
        let local = stopped
        lock.unlock()
        return local || (externalCheck?() ?? false)
    }

    func cancel() {
        lock.lock()
        stopped = true
        lock.unlock()
    }

    func check() throws {
        if isCancelled {
            throw CancellationError()
        }
    }
}

/// Thread-safe cooperative cancellation flag with leaf NSLock (only called synchronously).
final class StreamingCancellationFlag: @unchecked Sendable {
    private let lock = NSLock()
    private var cancelled = false

    var isCancelled: Bool {
        lock.lock()
        let value = cancelled
        lock.unlock()
        return value
    }

    func cancel() {
        lock.lock()
        cancelled = true
        lock.unlock()
    }
}

protocol StreamingTtsSynthesizer: Sendable {
    func synthesizeChunk(
        _ request: StreamingTtsSynthRequest,
        isCancelled: @escaping @Sendable () -> Bool
    ) async throws -> StreamingTtsSynthOutput
}

protocol StreamingPcmPlaybackSink: Sendable {
    var isPlaying: Bool { get }
    func updateBluetoothOnly(_ enabled: Bool)
    func updateVolume(_ volume: Float)
    func playChunk(
        _ chunk: StreamingPcmChunk,
        onStart: @escaping @Sendable (TimeInterval) async -> Void
    ) async -> Bool
    func fadeOutAndStop(fadeMs: Int, reason: StreamingTtsInterruptReason) async -> Double
}

import Foundation

/// Value models for `StreamingTtsArbiter` (pure data, Sendable, zero I/O).
struct StreamingTtsPendingChunk: Sendable, Equatable {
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

    func withEpoch(_ epoch: UInt64) -> StreamingTtsPendingChunk {
        StreamingTtsPendingChunk(
            turnId: turnId,
            speakerId: speakerId,
            chunkIndex: chunkIndex,
            text: text,
            language: language,
            speed: speed,
            emotion: emotion,
            actingIntensity: actingIntensity,
            generationEpoch: epoch,
            isFirstChunkOfTurn: isFirstChunkOfTurn
        )
    }

    func toSynthRequest() -> StreamingTtsSynthRequest {
        StreamingTtsSynthRequest(
            turnId: turnId,
            speakerId: speakerId,
            chunkIndex: chunkIndex,
            text: text,
            language: language,
            speed: speed,
            emotion: emotion,
            actingIntensity: actingIntensity,
            generationEpoch: generationEpoch,
            isFirstChunkOfTurn: isFirstChunkOfTurn
        )
    }
}

struct StreamingTtsBargeInEffect: Sendable {
    let newEpoch: UInt64
    let interruptedTurnId: String?
    let cancelledFlags: [StreamingCancellationFlag]
    let hadActivePlayback: Bool
    let hadActiveWork: Bool
}

struct StreamingTtsBargeInResult: Sendable {
    let idle: Bool
    let cancelMs: Double
    let generationEpoch: UInt64
}

struct StreamingTtsCancelTurnEffect: Sendable {
    let matched: Bool
    let wasPlayingTurn: Bool
    let newEpoch: UInt64
    let cancelledFlags: [StreamingCancellationFlag]
}

struct StreamingTtsChunkFinishResult: Sendable {
    let turnCompleted: Bool
    let turnId: String
    let speakerId: String
    let totalChunks: Int
    let generationEpoch: UInt64
    let hasMoreWork: Bool
}

struct StreamingTtsTurnState: Sendable {
    let turnId: String
    let speakerId: String
    let priority: StreamingTtsPriority
    let language: String
    let speed: Float
    let emotion: SpeechEmotion
    let actingIntensity: SpeechActingIntensity
    var generationEpoch: UInt64
    let createdUptime: TimeInterval
    var activeSinceUptime: TimeInterval? = nil
    var splitter: StreamingTtsClauseSplitter
    var inputFinished: Bool = false
    var pendingChunks: [StreamingTtsPendingChunk] = []
    var nextChunkIndex: Int = 0
    var inFlightSynthCount: Int = 0
    var readyCount: Int = 0
    var playedCount: Int = 0
    var startedPlayback: Bool = false
    var firstChunkChars: Int = 0
    var cancelled: Bool = false

    func isFullyDrained(playingTurnId: String?) -> Bool {
        inputFinished
            && pendingChunks.isEmpty
            && inFlightSynthCount == 0
            && readyCount == 0
            && playingTurnId != turnId
    }

    static func promoteHeadIfNeeded(_ turns: inout [StreamingTtsTurnState], nowUptime: TimeInterval) {
        if !turns.isEmpty && turns[0].activeSinceUptime == nil {
            turns[0].activeSinceUptime = nowUptime
        }
    }

    static func restampAll(
        turns: inout [StreamingTtsTurnState],
        readyChunks: inout [StreamingPcmChunk],
        epoch: UInt64
    ) {
        for i in turns.indices {
            turns[i].generationEpoch = epoch
            turns[i].pendingChunks = turns[i].pendingChunks.map { $0.withEpoch(epoch) }
        }
        readyChunks = readyChunks.map { $0.withEpoch(epoch) }
    }

    mutating func enqueuePieces(_ pieces: [String]) -> [StreamingTtsPendingChunk] {
        guard !pieces.isEmpty else { return [] }
        var added: [StreamingTtsPendingChunk] = []
        for piece in pieces {
            let chunkIndex = nextChunkIndex
            nextChunkIndex += 1
            let isFirst = (chunkIndex == 0)
            if isFirst {
                firstChunkChars = StreamingTtsClauseSplitter.effectiveCharCount(of: piece)
            }
            let item = StreamingTtsPendingChunk(
                turnId: turnId,
                speakerId: speakerId,
                chunkIndex: chunkIndex,
                text: piece,
                language: language,
                speed: speed,
                emotion: emotion,
                actingIntensity: actingIntensity,
                generationEpoch: generationEpoch,
                isFirstChunkOfTurn: isFirst
            )
            pendingChunks.append(item)
            added.append(item)
        }
        return added
    }
}

extension StreamingPcmChunk {
    func withEpoch(_ epoch: UInt64) -> StreamingPcmChunk {
        StreamingPcmChunk(
            turnId: turnId,
            speakerId: speakerId,
            chunkIndex: chunkIndex,
            text: text,
            samples: samples,
            sampleRate: sampleRate,
            generationEpoch: epoch,
            isFirstChunkOfTurn: isFirstChunkOfTurn,
            isLastChunkOfTurn: isLastChunkOfTurn,
            synthMs: synthMs
        )
    }
}

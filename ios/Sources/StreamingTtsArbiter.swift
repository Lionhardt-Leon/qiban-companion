import Foundation

/// Pure actor state machine for streaming TTS turn queuing, group-voice floor arbitration,
/// lookahead=1 pre-synthesis scheduling (bounded <= 2 chunks), and generationEpoch barge-in.
actor StreamingTtsArbiter {
    private let splitConfig: StreamingTtsSplitConfig
    private let maxBufferedChunks: Int
    private var generationEpoch: UInt64 = 0
    private var turns: [StreamingTtsTurnState] = []
    private var readyChunks: [StreamingPcmChunk] = []
    private var activeSynthItem: StreamingTtsPendingChunk? = nil
    private var activeSynthFlag: StreamingCancellationFlag? = nil
    private var playingTurnId: String? = nil
    private var playingChunkIndex: Int? = nil

    init(
        splitConfig: StreamingTtsSplitConfig = .default,
        maxBufferedChunks: Int = StreamingTtsContract.maxPreSynthBufferDepth
    ) {
        self.splitConfig = splitConfig
        self.maxBufferedChunks = max(1, min(StreamingTtsContract.maxPreSynthBufferDepth, maxBufferedChunks))
    }

    func currentEpoch() -> UInt64 {
        generationEpoch
    }

    func isEpochCurrent(_ epoch: UInt64) -> Bool {
        epoch == generationEpoch
    }

    func readyBufferCount() -> Int {
        readyChunks.count
    }

    func hasActiveWork() -> Bool {
        !turns.isEmpty || !readyChunks.isEmpty || activeSynthItem != nil || playingTurnId != nil
    }

    /// Starts a turn; higher priority or `interruptExisting` preempts current turns and bumps epoch.
    func startTurn(
        turnId: String,
        speakerId: String,
        priority: StreamingTtsPriority,
        language: String = "zh",
        speed: Float = 1.0,
        emotion: SpeechEmotion = .neutral,
        actingIntensity: SpeechActingIntensity = .delicate,
        interruptExisting: Bool = false,
        nowUptime: TimeInterval = ProcessInfo.processInfo.systemUptime
    ) -> (epoch: UInt64, preemption: StreamingTtsBargeInEffect?) {
        var preemption: StreamingTtsBargeInEffect? = nil
        let currentPriority = turns.first?.priority
        let shouldPreempt = interruptExisting
            || priority == .userReply
            || (currentPriority != nil && priority > currentPriority!)

        if shouldPreempt && hasActiveWork() {
            preemption = performBargeInInternal()
        } else if generationEpoch == 0 {
            generationEpoch = 1
        }

        let isImmediateHead = turns.isEmpty
        let entry = StreamingTtsTurnState(
            turnId: turnId,
            speakerId: speakerId,
            priority: priority,
            language: language,
            speed: speed,
            emotion: emotion,
            actingIntensity: actingIntensity,
            generationEpoch: generationEpoch,
            createdUptime: nowUptime,
            activeSinceUptime: isImmediateHead ? nowUptime : nil,
            splitter: StreamingTtsClauseSplitter(config: splitConfig)
        )
        turns.append(entry)
        return (generationEpoch, preemption)
    }

    @discardableResult
    func appendDelta(turnId: String, textDelta: String) -> [StreamingTtsPendingChunk] {
        guard let idx = turns.firstIndex(where: { $0.turnId == turnId && !$0.cancelled && !$0.inputFinished }) else {
            return []
        }
        let pieces = turns[idx].splitter.appendDelta(textDelta)
        return turns[idx].enqueuePieces(pieces)
    }

    @discardableResult
    func finishInput(
        turnId: String,
        nowUptime: TimeInterval = ProcessInfo.processInfo.systemUptime
    ) -> [StreamingTtsPendingChunk] {
        guard let idx = turns.firstIndex(where: { $0.turnId == turnId && !$0.cancelled }) else {
            return []
        }
        guard !turns[idx].inputFinished else { return [] }
        turns[idx].inputFinished = true
        let tailPieces = turns[idx].splitter.finish()
        let added = turns[idx].enqueuePieces(tailPieces)
        pruneEmptyCompletedTurns(nowUptime: nowUptime)
        return added
    }

    /// Pulls the next chunk to synthesize honoring Lookahead=1 and bounded ready+playing depth <= 2.
    /// Looks ahead into `turns[1]` (next group speaker) once `turns[0]` has no more unsynthesized chunks.
    func takeNextSynthWork() -> (request: StreamingTtsSynthRequest, flag: StreamingCancellationFlag)? {
        guard activeSynthItem == nil else { return nil }
        let inBufferCount = readyChunks.count + (playingTurnId != nil ? 1 : 0)
        guard inBufferCount < maxBufferedChunks, !turns.isEmpty else { return nil }

        if !turns[0].pendingChunks.isEmpty {
            return dequeueSynthWork(fromTurnIndex: 0)
        }
        if turns[0].inputFinished && turns.count >= 2 && !turns[1].pendingChunks.isEmpty {
            return dequeueSynthWork(fromTurnIndex: 1)
        }
        return nil
    }

    func hasPendingSynthWork() -> Bool {
        guard activeSynthItem == nil, (readyChunks.count + (playingTurnId != nil ? 1 : 0)) < maxBufferedChunks, !turns.isEmpty else { return false }
        return !turns[0].pendingChunks.isEmpty || (turns[0].inputFinished && turns.count >= 2 && !turns[1].pendingChunks.isEmpty)
    }

    func hasPendingPlaybackWork() -> Bool {
        !readyChunks.isEmpty && playingTurnId == nil
    }

    func completeSynthesis(
        request: StreamingTtsSynthRequest,
        output: StreamingTtsSynthOutput
    ) -> StreamingPcmChunk? {
        if activeSynthItem?.turnId == request.turnId
            && activeSynthItem?.chunkIndex == request.chunkIndex
            && activeSynthItem?.generationEpoch == request.generationEpoch {
            activeSynthItem = nil
            activeSynthFlag = nil
        }
        guard request.generationEpoch == generationEpoch,
              let idx = turns.firstIndex(where: { $0.turnId == request.turnId && !$0.cancelled }) else {
            return nil
        }
        turns[idx].inFlightSynthCount = max(0, turns[idx].inFlightSynthCount - 1)
        let isLast = turns[idx].inputFinished
            && turns[idx].pendingChunks.isEmpty
            && turns[idx].inFlightSynthCount == 0

        let chunk = StreamingPcmChunk(
            turnId: request.turnId,
            speakerId: request.speakerId,
            chunkIndex: request.chunkIndex,
            text: request.text,
            samples: output.samples,
            sampleRate: output.sampleRate,
            generationEpoch: request.generationEpoch,
            isFirstChunkOfTurn: request.isFirstChunkOfTurn,
            isLastChunkOfTurn: isLast,
            synthMs: output.synthMs
        )
        turns[idx].readyCount += 1
        readyChunks.append(chunk)
        return chunk
    }

    func failSynthesis(
        request: StreamingTtsSynthRequest,
        nowUptime: TimeInterval = ProcessInfo.processInfo.systemUptime
    ) {
        if activeSynthItem?.turnId == request.turnId
            && activeSynthItem?.chunkIndex == request.chunkIndex
            && activeSynthItem?.generationEpoch == request.generationEpoch {
            activeSynthItem = nil
            activeSynthFlag = nil
        }
        guard request.generationEpoch == generationEpoch else { return }
        if let idx = turns.firstIndex(where: { $0.turnId == request.turnId }) {
            turns[idx].inFlightSynthCount = max(0, turns[idx].inFlightSynthCount - 1)
        }
        pruneEmptyCompletedTurns(nowUptime: nowUptime)
    }

    func takeNextPlaybackChunk() -> StreamingPcmChunk? {
        guard playingTurnId == nil, let headTurn = turns.first else { return nil }
        guard let readyIdx = readyChunks.firstIndex(where: {
            $0.turnId == headTurn.turnId && $0.generationEpoch == generationEpoch
        }) else {
            return nil
        }
        let chunk = readyChunks.remove(at: readyIdx)
        playingTurnId = chunk.turnId
        playingChunkIndex = chunk.chunkIndex
        if let tIdx = turns.firstIndex(where: { $0.turnId == chunk.turnId }) {
            turns[tIdx].readyCount = max(0, turns[tIdx].readyCount - 1)
        }
        return chunk
    }

    func markPlaybackStarted(
        turnId: String,
        generationEpoch epoch: UInt64,
        nowUptime: TimeInterval = ProcessInfo.processInfo.systemUptime
    ) -> (ttfaMs: Double, firstChunkChars: Int, speakerId: String)? {
        guard epoch == generationEpoch,
              let idx = turns.firstIndex(where: { $0.turnId == turnId && !$0.cancelled }),
              !turns[idx].startedPlayback else {
            return nil
        }
        turns[idx].startedPlayback = true
        let origin = turns[idx].activeSinceUptime ?? turns[idx].createdUptime
        let ttfaMs = max(0, (nowUptime - origin) * 1000.0)
        return (ttfaMs, turns[idx].firstChunkChars, turns[idx].speakerId)
    }

    func finishPlaybackChunk(
        _ chunk: StreamingPcmChunk,
        nowUptime: TimeInterval = ProcessInfo.processInfo.systemUptime
    ) -> StreamingTtsChunkFinishResult? {
        if playingTurnId == chunk.turnId && playingChunkIndex == chunk.chunkIndex {
            playingTurnId = nil
            playingChunkIndex = nil
        }
        guard chunk.generationEpoch == generationEpoch,
              let idx = turns.firstIndex(where: { $0.turnId == chunk.turnId }) else {
            return nil
        }
        turns[idx].playedCount += 1
        let turn = turns[idx]
        if turn.isFullyDrained(playingTurnId: playingTurnId) {
            let total = turn.playedCount
            let speakerId = turn.speakerId
            turns.remove(at: idx)
            pruneEmptyCompletedTurns(nowUptime: nowUptime)
            return StreamingTtsChunkFinishResult(
                turnCompleted: true,
                turnId: chunk.turnId,
                speakerId: speakerId,
                totalChunks: total,
                generationEpoch: generationEpoch,
                hasMoreWork: hasActiveWork()
            )
        }
        return StreamingTtsChunkFinishResult(
            turnCompleted: false,
            turnId: chunk.turnId,
            speakerId: turn.speakerId,
            totalChunks: turn.playedCount,
            generationEpoch: generationEpoch,
            hasMoreWork: hasActiveWork()
        )
    }

    func bargeIn() -> StreamingTtsBargeInEffect {
        performBargeInInternal()
    }

    func cancelTurn(
        turnId: String,
        nowUptime: TimeInterval = ProcessInfo.processInfo.systemUptime
    ) -> StreamingTtsCancelTurnEffect {
        guard let idx = turns.firstIndex(where: { $0.turnId == turnId }) else {
            return StreamingTtsCancelTurnEffect(matched: false, wasPlayingTurn: false, newEpoch: generationEpoch, cancelledFlags: [])
        }
        let wasPlaying = (playingTurnId == turnId)
        var cancelledFlags: [StreamingCancellationFlag] = []
        if let activeItem = activeSynthItem, activeItem.turnId == turnId {
            if let flag = activeSynthFlag {
                flag.cancel()
                cancelledFlags.append(flag)
            }
            activeSynthItem = nil
            activeSynthFlag = nil
        }
        turns[idx].cancelled = true
        turns.remove(at: idx)
        readyChunks.removeAll { $0.turnId == turnId }

        if wasPlaying {
            playingTurnId = nil
            playingChunkIndex = nil
            generationEpoch &+= 1
            if let otherItem = activeSynthItem {
                if let flag = activeSynthFlag {
                    flag.cancel()
                    cancelledFlags.append(flag)
                }
                activeSynthItem = nil
                activeSynthFlag = nil
                if let otherIdx = turns.firstIndex(where: { $0.turnId == otherItem.turnId }) {
                    turns[otherIdx].inFlightSynthCount = max(0, turns[otherIdx].inFlightSynthCount - 1)
                    turns[otherIdx].pendingChunks.insert(otherItem.withEpoch(generationEpoch), at: 0)
                }
            }
            StreamingTtsTurnState.restampAll(turns: &turns, readyChunks: &readyChunks, epoch: generationEpoch)
        }
        StreamingTtsTurnState.promoteHeadIfNeeded(&turns, nowUptime: nowUptime)
        return StreamingTtsCancelTurnEffect(
            matched: true,
            wasPlayingTurn: wasPlaying,
            newEpoch: generationEpoch,
            cancelledFlags: cancelledFlags
        )
    }

    private func performBargeInInternal() -> StreamingTtsBargeInEffect {
        guard hasActiveWork() else {
            return StreamingTtsBargeInEffect(
                newEpoch: generationEpoch, interruptedTurnId: nil,
                cancelledFlags: [], hadActivePlayback: false, hadActiveWork: false
            )
        }
        let interruptedTurn = playingTurnId ?? turns.first?.turnId
        let hadPlayback = playingTurnId != nil
        var flags: [StreamingCancellationFlag] = []
        if let flag = activeSynthFlag {
            flag.cancel()
            flags.append(flag)
        }
        generationEpoch &+= 1
        activeSynthItem = nil
        activeSynthFlag = nil
        playingTurnId = nil
        playingChunkIndex = nil
        turns.removeAll()
        readyChunks.removeAll()
        return StreamingTtsBargeInEffect(
            newEpoch: generationEpoch, interruptedTurnId: interruptedTurn,
            cancelledFlags: flags, hadActivePlayback: hadPlayback, hadActiveWork: true
        )
    }

    private func dequeueSynthWork(fromTurnIndex idx: Int) -> (StreamingTtsSynthRequest, StreamingCancellationFlag) {
        let item = turns[idx].pendingChunks.removeFirst()
        turns[idx].inFlightSynthCount += 1
        let flag = StreamingCancellationFlag()
        activeSynthItem = item
        activeSynthFlag = flag
        return (item.toSynthRequest(), flag)
    }

    private func pruneEmptyCompletedTurns(nowUptime: TimeInterval = ProcessInfo.processInfo.systemUptime) {
        turns.removeAll { $0.isFullyDrained(playingTurnId: playingTurnId) }
        StreamingTtsTurnState.promoteHeadIfNeeded(&turns, nowUptime: nowUptime)
    }
}

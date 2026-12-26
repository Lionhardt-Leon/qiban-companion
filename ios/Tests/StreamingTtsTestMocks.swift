import Foundation
import AVFoundation
@testable import QibanCompanion

actor StreamingTtsMockEventLog {
    private(set) var events: [StreamingTtsEvent] = []

    func append(_ event: StreamingTtsEvent) {
        events.append(event)
    }
}

actor StreamingTtsMockSynthesizer: StreamingTtsSynthesizer {
    struct Trace: Sendable {
        let turnId: String
        let speakerId: String
        let chunkIndex: Int
        let startedAt: TimeInterval
        let finishedAt: TimeInterval
        let cancelledEarly: Bool
    }

    private let chunkDelayMs: UInt64
    private let stageCheckpoints: Int
    private(set) var traces: [Trace] = []
    private(set) var activeChunkIndex: Int? = nil

    init(chunkDelayMs: UInt64 = 35, stageCheckpoints: Int = 5) {
        self.chunkDelayMs = chunkDelayMs
        self.stageCheckpoints = max(1, stageCheckpoints)
    }

    func synthesizeChunk(
        _ request: StreamingTtsSynthRequest,
        isCancelled: @escaping @Sendable () -> Bool
    ) async throws -> StreamingTtsSynthOutput {
        let start = ProcessInfo.processInfo.systemUptime
        activeChunkIndex = request.chunkIndex
        let stepNs = (chunkDelayMs * 1_000_000) / UInt64(stageCheckpoints)
        for _ in 0..<stageCheckpoints {
            if isCancelled() {
                recordCancelled(request: request, start: start)
                throw CancellationError()
            }
            try? await Task.sleep(nanoseconds: stepNs)
        }
        if isCancelled() {
            recordCancelled(request: request, start: start)
            throw CancellationError()
        }
        let end = ProcessInfo.processInfo.systemUptime
        traces.append(Trace(
            turnId: request.turnId,
            speakerId: request.speakerId,
            chunkIndex: request.chunkIndex,
            startedAt: start,
            finishedAt: end,
            cancelledEarly: false
        ))
        activeChunkIndex = nil
        let samples = [Float](repeating: 0.25, count: 1600)
        return StreamingTtsSynthOutput(
            samples: samples,
            sampleRate: 32000,
            diagnostics: "mock",
            synthMs: (end - start) * 1000.0
        )
    }

    private func recordCancelled(request: StreamingTtsSynthRequest, start: TimeInterval) {
        let end = ProcessInfo.processInfo.systemUptime
        traces.append(Trace(
            turnId: request.turnId,
            speakerId: request.speakerId,
            chunkIndex: request.chunkIndex,
            startedAt: start,
            finishedAt: end,
            cancelledEarly: true
        ))
        activeChunkIndex = nil
    }
}

final class StreamingTtsMockPcmSink: StreamingPcmPlaybackSink, @unchecked Sendable {
    struct PlayRecord: Sendable {
        let turnId: String
        let speakerId: String
        let chunkIndex: Int
        let startedAt: TimeInterval
        let endedAt: TimeInterval
        let completedNormally: Bool
    }

    private let lock = NSLock()
    private var playingFlag = false
    private var concurrentNow = 0
    private var maxConcurrent = 0
    private var recordsStorage: [PlayRecord] = []
    private var fadeStopCountStorage = 0
    private var lastFadeMsStorage = 0
    private var cancelContinuation: CheckedContinuation<Bool, Never>? = nil
    private let chunkDurationMs: UInt64

    init(chunkDurationMs: UInt64 = 110) {
        self.chunkDurationMs = chunkDurationMs
    }

    var isPlaying: Bool {
        lock.lock()
        let v = playingFlag
        lock.unlock()
        return v
    }

    func snapshotRecords() -> [PlayRecord] {
        lock.lock()
        let copy = recordsStorage
        lock.unlock()
        return copy
    }

    func snapshotStats() -> (maxConcurrent: Int, fadeStopCount: Int, lastFadeMs: Int) {
        lock.lock()
        let res = (maxConcurrent, fadeStopCountStorage, lastFadeMsStorage)
        lock.unlock()
        return res
    }

    func updateBluetoothOnly(_ enabled: Bool) {}
    func updateVolume(_ volume: Float) {}

    func playChunk(
        _ chunk: StreamingPcmChunk,
        onStart: @escaping @Sendable (TimeInterval) async -> Void
    ) async -> Bool {
        let start = ProcessInfo.processInfo.systemUptime
        beginPlayLocked()
        await onStart(start)

        let completedNormally: Bool = await withCheckedContinuation { continuation in
            let installed = installCancelContinuationLocked(continuation)
            guard installed else {
                continuation.resume(returning: false)
                return
            }
            let delayNs = chunkDurationMs * 1_000_000
            DispatchQueue.global().asyncAfter(deadline: .now() + .nanoseconds(Int(delayNs))) { [weak self] in
                self?.finishNaturallyIfPending()
            }
        }

        let end = ProcessInfo.processInfo.systemUptime
        endPlayLocked(record: PlayRecord(
            turnId: chunk.turnId,
            speakerId: chunk.speakerId,
            chunkIndex: chunk.chunkIndex,
            startedAt: start,
            endedAt: end,
            completedNormally: completedNormally
        ))
        return completedNormally
    }

    func fadeOutAndStop(fadeMs: Int, reason: StreamingTtsInterruptReason) async -> Double {
        let started = ProcessInfo.processInfo.systemUptime
        let pending = recordFadeAndTakeContinuationLocked(fadeMs: fadeMs)
        pending?.resume(returning: false)
        try? await Task.sleep(nanoseconds: 8_000_000)
        return max(0, (ProcessInfo.processInfo.systemUptime - started) * 1000.0)
    }

    private func beginPlayLocked() {
        lock.lock()
        playingFlag = true
        concurrentNow += 1
        if concurrentNow > maxConcurrent {
            maxConcurrent = concurrentNow
        }
        lock.unlock()
    }

    private func installCancelContinuationLocked(_ cont: CheckedContinuation<Bool, Never>) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard playingFlag else { return false }
        cancelContinuation = cont
        return true
    }

    private func finishNaturallyIfPending() {
        lock.lock()
        let cont = cancelContinuation
        cancelContinuation = nil
        lock.unlock()
        cont?.resume(returning: true)
    }

    private func recordFadeAndTakeContinuationLocked(fadeMs: Int) -> CheckedContinuation<Bool, Never>? {
        lock.lock()
        fadeStopCountStorage += 1
        lastFadeMsStorage = fadeMs
        playingFlag = false
        let cont = cancelContinuation
        cancelContinuation = nil
        lock.unlock()
        return cont
    }

    private func endPlayLocked(record: PlayRecord) {
        lock.lock()
        concurrentNow = max(0, concurrentNow - 1)
        if concurrentNow == 0 {
            playingFlag = false
        }
        recordsStorage.append(record)
        lock.unlock()
    }
}

@MainActor
final class StreamingTtsLifecycleProbeState {
    var playbackBusy = false
    var resident = true
    var unloadReasons: [SpeechUnloadReason] = []
}

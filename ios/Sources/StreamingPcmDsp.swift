import Foundation
import AVFoundation

/// Pure DSP and safe AVAudioSession / AVAudioPCMBuffer helpers for streaming Float32 PCM playback.
/// Zero WAV encode/decode overhead and strict coexistence with active `.playAndRecord` voice calls.
enum StreamingPcmDsp {
    static func resample(_ samples: [Float], from sourceRate: Int, to targetRate: Int) -> [Float] {
        guard !samples.isEmpty, sourceRate > 0, targetRate > 0 else { return [] }
        if sourceRate == targetRate {
            return samples.map { $0.isFinite ? max(-1.0, min(1.0, $0)) : 0.0 }
        }
        let ratio = Double(sourceRate) / Double(targetRate)
        let outCount = max(1, Int((Double(samples.count) / ratio).rounded()))
        var out = [Float](repeating: 0, count: outCount)
        let maxIdx = samples.count - 1
        for i in 0..<outCount {
            let srcPos = Double(i) * ratio
            let idx0 = min(maxIdx, Int(srcPos))
            let idx1 = min(maxIdx, idx0 + 1)
            let frac = Float(srcPos - Double(idx0))
            let s0 = samples[idx0].isFinite ? samples[idx0] : 0.0
            let s1 = samples[idx1].isFinite ? samples[idx1] : 0.0
            let mixed = s0 + (s1 - s0) * frac
            out[i] = max(-1.0, min(1.0, mixed))
        }
        return out
    }

    /// Applies 5ms edge micro fade-in and fade-out to eliminate inter-chunk clicks/pops.
    static func applyEdgeSmoothing(_ samples: inout [Float], sampleRate: Int, fadeMs: Int = 5) {
        guard !samples.isEmpty, sampleRate > 0, fadeMs > 0 else { return }
        let maxFade = samples.count / 2
        let fadeCount = min(maxFade, max(1, sampleRate * fadeMs / 1000))
        guard fadeCount > 0 else { return }
        for i in 0..<fadeCount {
            let gain = Float(i) / Float(fadeCount)
            samples[i] *= gain
            let tailIndex = samples.count - 1 - i
            samples[tailIndex] *= gain
        }
    }

    /// Applies a <= 20ms linear fade-out to a PCM buffer (anti-pop barge-in helper).
    static func applyLinearFadeOut(_ samples: inout [Float], sampleRate: Int, fadeMs: Int = 20) {
        guard !samples.isEmpty, sampleRate > 0, fadeMs > 0 else { return }
        let fadeCount = min(samples.count, max(1, sampleRate * fadeMs / 1000))
        let start = samples.count - fadeCount
        for i in 0..<fadeCount {
            let gain = Float(fadeCount - 1 - i) / Float(max(1, fadeCount))
            samples[start + i] *= gain
        }
    }

    static func rmsLevel(of samples: [Float]) -> Float {
        guard !samples.isEmpty else { return 0 }
        let step = max(1, samples.count / 512)
        var sum: Double = 0
        var count = 0
        var idx = 0
        while idx < samples.count {
            let v = Double(samples[idx])
            if v.isFinite {
                sum += v * v
                count += 1
            }
            idx += step
        }
        guard count > 0 else { return 0 }
        let rms = sqrt(sum / Double(count))
        return Float(min(1.0, max(0.0, rms * 4.5)))
    }

    static func makeBuffer(
        from samples: [Float],
        sourceRate: Int,
        targetFormat: AVAudioFormat,
        targetRate: Int,
        prependLeadSilenceMs: Int = 0
    ) -> (buffer: AVAudioPCMBuffer, level: Float)? {
        var pcm = resample(samples, from: sourceRate, to: targetRate)
        guard !pcm.isEmpty else { return nil }
        applyEdgeSmoothing(&pcm, sampleRate: targetRate, fadeMs: StreamingTtsContract.defaultEdgeSmoothMs)
        if prependLeadSilenceMs > 0 {
            let leadSamples = targetRate * prependLeadSilenceMs / 1000
            pcm.insert(contentsOf: repeatElement(Float(0), count: leadSamples), at: 0)
        }
        guard let buffer = AVAudioPCMBuffer(
            pcmFormat: targetFormat,
            frameCapacity: AVAudioFrameCount(pcm.count)
        ), let channel = buffer.floatChannelData?[0] else {
            return nil
        }
        buffer.frameLength = AVAudioFrameCount(pcm.count)
        pcm.withUnsafeBufferPointer { src in
            if let base = src.baseAddress {
                channel.update(from: base, count: pcm.count)
            }
        }
        return (buffer, rmsLevel(of: pcm))
    }
}

enum StreamingPcmAudioSession {
    nonisolated static func isBluetoothOrHeadphonesConnected() -> Bool {
        let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
        return outputs.contains {
            [.bluetoothHFP, .bluetoothA2DP, .bluetoothLE, .headphones, .usbAudio, .carAudio].contains($0.portType)
        }
    }

    /// Configures `.playback` only when not already inside a `.playAndRecord` voice call session.
    nonisolated static func activatePlaybackSessionIfNeeded() {
        let session = AVAudioSession.sharedInstance()
        if session.category != .playAndRecord {
            if session.category != .playback || session.mode != .spokenAudio {
                try? session.setCategory(.playback, mode: .spokenAudio, options: [])
            }
            try? session.setActive(true)
        }
    }

    nonisolated static func makePlaybackEngine(format: AVAudioFormat) -> (engine: AVAudioEngine, node: AVAudioPlayerNode) {
        let createdEngine = AVAudioEngine()
        let createdNode = AVAudioPlayerNode()
        createdEngine.attach(createdNode)
        createdEngine.connect(createdNode, to: createdEngine.mainMixerNode, format: format)
        createdEngine.prepare()
        return (createdEngine, createdNode)
    }
}

enum StreamingPcmFadeSchedule {
    static let defaultSteps = 4

    static func elapsedMs(since startedAt: TimeInterval) -> Double {
        max(0, (ProcessInfo.processInfo.systemUptime - startedAt) * 1000.0)
    }

    static func stepIntervalSeconds(fadeMs: Int, steps: Int = defaultSteps) -> TimeInterval {
        Double(fadeMs) / Double(max(1, steps)) / 1000.0
    }

    static func volume(start: Float, step: Int, totalSteps: Int = defaultSteps) -> Float {
        start * Float(max(0, totalSteps - step)) / Float(max(1, totalSteps))
    }
}

/// Thread-safe synchronous leaf-lock state box for `StreamingPcmPlayer`.
/// Keeps every NSLock access strictly synchronous (never invoked inside `async` functions).
final class StreamingPcmSyncBox: @unchecked Sendable {
    private let lock = NSLock()
    private var playing = false
    private var bluetoothOnly = false
    private var volume: Float = 1.0
    private var playbackEpoch: UInt64 = 0
    private var fadeEpoch: UInt64 = 0
    private var nextToken: UInt64 = 0
    private var pendingCompletions: [UInt64: (Bool) -> Void] = [:]

    var isPlaying: Bool {
        lock.lock()
        let value = playing
        lock.unlock()
        return value
    }

    func setBluetoothOnly(_ enabled: Bool) -> Bool {
        lock.lock()
        bluetoothOnly = enabled
        let active = playing
        lock.unlock()
        return active
    }

    func setVolume(_ next: Float) {
        lock.lock()
        volume = next
        lock.unlock()
    }

    func readConfig() -> (bluetoothOnly: Bool, volume: Float) {
        lock.lock()
        let result = (bluetoothOnly, volume)
        lock.unlock()
        return result
    }

    func currentEpoch() -> UInt64 {
        lock.lock()
        let value = playbackEpoch
        lock.unlock()
        return value
    }

    func bumpFadeEpoch() -> UInt64 {
        lock.lock()
        fadeEpoch &+= 1
        let value = fadeEpoch
        lock.unlock()
        return value
    }

    func matches(epoch: UInt64, fadeEpoch expectedFade: UInt64) -> Bool {
        lock.lock()
        let ok = playbackEpoch == epoch && fadeEpoch == expectedFade
        lock.unlock()
        return ok
    }

    func registerCompletionIfEpochMatches(
        _ expectedEpoch: UInt64,
        _ finish: @escaping (Bool) -> Void
    ) -> UInt64? {
        lock.lock()
        defer { lock.unlock() }
        guard playbackEpoch == expectedEpoch else {
            return nil
        }
        fadeEpoch &+= 1
        nextToken &+= 1
        let token = nextToken
        pendingCompletions[token] = finish
        playing = true
        return token
    }

    func takeCompletion(token: UInt64, expectedEpoch: UInt64) -> (((Bool) -> Void)?, Bool) {
        lock.lock()
        defer { lock.unlock() }
        guard playbackEpoch == expectedEpoch else {
            return (nil, playing)
        }
        let callback = pendingCompletions.removeValue(forKey: token)
        playing = !pendingCompletions.isEmpty
        return (callback, playing)
    }

    func bumpEpochAndDrainSnapshot() -> (wasPlaying: Bool, epoch: UInt64, fadeEpoch: UInt64, callbacks: [(Bool) -> Void]) {
        lock.lock()
        let wasPlaying = playing
        playbackEpoch &+= 1
        fadeEpoch &+= 1
        let epoch = playbackEpoch
        let fade = fadeEpoch
        playing = false
        let callbacks = Array(pendingCompletions.values)
        pendingCompletions.removeAll()
        lock.unlock()
        return (wasPlaying, epoch, fade, callbacks)
    }

    func bumpEpochAndDrainWithState() -> (wasPlaying: Bool, callbacks: [(Bool) -> Void]) {
        let snap = bumpEpochAndDrainSnapshot()
        return (snap.wasPlaying, snap.callbacks)
    }

    func bumpEpochAndDrain() -> [(Bool) -> Void] {
        bumpEpochAndDrainWithState().callbacks
    }

    func drainAll() -> [(Bool) -> Void] {
        lock.lock()
        playing = false
        let callbacks = Array(pendingCompletions.values)
        pendingCompletions.removeAll()
        lock.unlock()
        return callbacks
    }
}

/// Synchronous leaf-locked weak box to wire audio-player callbacks to a pipeline without retain cycles.
final class StreamingPipelineWeakBox: @unchecked Sendable {
    private let lock = NSLock()
    private weak var ref: StreamingTtsPipeline?

    func set(_ pipeline: StreamingTtsPipeline?) {
        lock.lock()
        ref = pipeline
        lock.unlock()
    }

    func get() -> StreamingTtsPipeline? {
        lock.lock()
        let value = ref
        lock.unlock()
        return value
    }
}

final class StreamingOneShotGate: @unchecked Sendable {
    private let lock = NSLock()
    private var fired = false

    func claim() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard !fired else { return false }
        fired = true
        return true
    }
}

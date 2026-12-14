import Foundation
import SwiftUI
import UIKit
import CoreHaptics
import AVFoundation

enum TapticTimbre: String, CaseIterable, Identifiable {
    case crystal
    case wood
    var id: String { rawValue }
    var label: String { self == .crystal ? "晶石" : "木质" }
}

enum EdgeTriggerSide: String, CaseIterable, Identifiable {
    case right
    case left
    case both
    var id: String { rawValue }
    var label: String {
        switch self {
        case .right: return "右边缘"
        case .left: return "左边缘"
        case .both: return "双侧边缘"
        }
    }
}

enum TapticStrengthPreset: String, CaseIterable, Identifiable {
    case light
    case balanced
    case mechanical
    var id: String { rawValue }
    var label: String {
        switch self {
        case .light: return "轻盈"
        case .balanced: return "均衡"
        case .mechanical: return "机械"
        }
    }
    var value: Double {
        switch self {
        case .light: return 0.45
        case .balanced: return 0.75
        case .mechanical: return 1.0
        }
    }
}

enum TapticCue: Equatable {
    case reveal
    case tick(slotIndex: Int, velocity: CGFloat = 0)
    case homeAnchor
    case confirm
    case cancel
    case boundary
}

/// Independent lightweight preferences stored in UserDefaults (never written to chat archive).
@MainActor final class TapticPreferences: ObservableObject {
    static let shared = TapticPreferences()

    private enum Keys {
        static let hapticEnabled = "qiban.taptic.hapticEnabled"
        static let hapticStrength = "qiban.taptic.hapticStrength"
        static let soundEnabled = "qiban.taptic.soundEnabled"
        static let soundVolume = "qiban.taptic.soundVolume"
        static let soundTimbre = "qiban.taptic.soundTimbre"
        static let triggerEdge = "qiban.taptic.triggerEdge"
    }

    @Published var hapticEnabled: Bool {
        didSet { UserDefaults.standard.set(hapticEnabled, forKey: Keys.hapticEnabled) }
    }
    @Published var hapticStrength: Double {
        didSet { UserDefaults.standard.set(min(1, max(0, hapticStrength)), forKey: Keys.hapticStrength) }
    }
    @Published var soundEnabled: Bool {
        didSet { UserDefaults.standard.set(soundEnabled, forKey: Keys.soundEnabled) }
    }
    @Published var soundVolume: Double {
        didSet { UserDefaults.standard.set(min(1, max(0, soundVolume)), forKey: Keys.soundVolume) }
    }
    @Published var soundTimbreRaw: String {
        didSet { UserDefaults.standard.set(soundTimbreRaw, forKey: Keys.soundTimbre) }
    }
    @Published var triggerEdgeRaw: String {
        didSet { UserDefaults.standard.set(triggerEdgeRaw, forKey: Keys.triggerEdge) }
    }

    var timbre: TapticTimbre {
        get { TapticTimbre(rawValue: soundTimbreRaw) ?? .crystal }
        set { soundTimbreRaw = newValue.rawValue }
    }
    var triggerEdge: EdgeTriggerSide {
        get { EdgeTriggerSide(rawValue: triggerEdgeRaw) ?? .right }
        set { triggerEdgeRaw = newValue.rawValue }
    }

    private init() {
        let d = UserDefaults.standard
        hapticEnabled = d.object(forKey: Keys.hapticEnabled) as? Bool ?? true
        hapticStrength = d.object(forKey: Keys.hapticStrength) as? Double ?? 0.75
        soundEnabled = d.object(forKey: Keys.soundEnabled) as? Bool ?? true
        soundVolume = d.object(forKey: Keys.soundVolume) as? Double ?? 0.35
        soundTimbreRaw = d.string(forKey: Keys.soundTimbre) ?? TapticTimbre.crystal.rawValue
        triggerEdgeRaw = d.string(forKey: Keys.triggerEdge) ?? EdgeTriggerSide.right.rawValue
    }
}

/// Six-stage CoreHaptics + zero-asset procedural PCM AVAudioEngine micro-sound engine.
/// Never interrupts background music (`.ambient` + `.mixWithOthers`) and auto-mutes sound during VoiceCall/TTS.
@MainActor final class TapticAudioEngine {
    static let shared = TapticAudioEngine()

    private let prefs = TapticPreferences.shared
    private var hapticEngine: CHHapticEngine?
    private var engineRunning = false
    private var hapticStarting = false
    private let supportsCoreHaptics: Bool
    private var lastTickUptime: TimeInterval = 0

    // Dedicated off-main audio engine worker so AVAudioSession / AVAudioEngine NEVER block main thread
    private let soundWorker = TapticSoundWorker()
    private var lifecycleObservers: [NSObjectProtocol] = []

    /// Connected by CompanionHome so UI micro-sounds automatically silence during active call or TTS playback.
    var isVoiceOrSpeechActive: (() -> Bool)?

    private static let sampleRate: Double = 44100.0
    // Pentatonic scale D5, E5, G5, A5, C6 for slots 2..6
    private static let pentatonicHz: [Double] = [587.33, 659.25, 783.99, 880.00, 1046.50]

    private init() {
        supportsCoreHaptics = CHHapticEngine.capabilitiesForHardware().supportsHaptics
        soundWorker.preRenderAllBuffers(sampleRate: Self.sampleRate, pentatonicHz: Self.pentatonicHz)
        installLifecycleObservers()
        prepareHapticEngine()
    }

    deinit {
        for obs in lifecycleObservers { NotificationCenter.default.removeObserver(obs) }
    }

    private func installLifecycleObservers() {
        let fg = NotificationCenter.default.addObserver(
            forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.restartHapticEngineIfNeeded() }
        }
        let active = NotificationCenter.default.addObserver(
            forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.restartHapticEngineIfNeeded() }
        }
        let bg = NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
        ) { [weak self] _ in
            Task { @MainActor in self?.stopAudioEngineForBackground() }
        }
        lifecycleObservers = [fg, active, bg]
    }

    func prepare() {
        restartHapticEngineIfNeeded()
        let speechOrCallActive = isVoiceOrSpeechActive?() ?? false
        if !speechOrCallActive && prefs.soundEnabled && prefs.soundVolume > 0.005 {
            soundWorker.prewarmIfNeeded()
        }
    }

    func play(_ cue: TapticCue) {
        let speechOrCallActive = isVoiceOrSpeechActive?() ?? false

        // 1. Haptics (always allowed even during TTS/call, attenuated softly if voice is active)
        if prefs.hapticEnabled {
            let k = Float(min(1.0, max(0.0, prefs.hapticStrength))) * (speechOrCallActive ? 0.65 : 1.0)
            if k > 0.01 {
                playHaptic(cue, strength: k)
            }
        }

        // 2. Micro-sound (automatically silenced during TTS / voice call, and silent for boundary)
        guard !speechOrCallActive, prefs.soundEnabled, prefs.soundVolume > 0.005 else { return }
        if case .boundary = cue { return }
        playMicroSound(cue, volume: Float(min(1.0, max(0.0, prefs.soundVolume))))
    }

    // MARK: - CoreHaptics + Fallback

    private func prepareHapticEngine() {
        guard supportsCoreHaptics, !hapticStarting else { return }
        do {
            let engine = try CHHapticEngine()
            engine.isAutoShutdownEnabled = true
            engine.stoppedHandler = { [weak self] _ in
                Task { @MainActor in
                    self?.engineRunning = false
                    self?.hapticStarting = false
                }
            }
            engine.resetHandler = { [weak self] in
                Task { @MainActor in
                    self?.engineRunning = false
                    self?.hapticStarting = false
                    self?.restartHapticEngineIfNeeded()
                }
            }
            hapticEngine = engine
            hapticStarting = true
            engine.start { [weak self] error in
                Task { @MainActor in
                    guard let self else { return }
                    self.hapticStarting = false
                    self.engineRunning = (error == nil)
                }
            }
        } catch {
            hapticEngine = nil
            engineRunning = false
            hapticStarting = false
        }
    }

    private func restartHapticEngineIfNeeded() {
        guard supportsCoreHaptics, !engineRunning, !hapticStarting else { return }
        if hapticEngine == nil {
            prepareHapticEngine()
            return
        }
        hapticStarting = true
        hapticEngine?.start { [weak self] error in
            Task { @MainActor in
                guard let self else { return }
                self.hapticStarting = false
                if error == nil {
                    self.engineRunning = true
                } else {
                    self.hapticEngine = nil
                    self.engineRunning = false
                }
            }
        }
    }

    private func playHaptic(_ cue: TapticCue, strength k: Float) {
        if case .tick(_, let velocity) = cue {
            let now = ProcessInfo.processInfo.systemUptime
            if now - lastTickUptime < 0.045 { return }
            lastTickUptime = now
            let speedFactor = Float(min(1.15, max(0.82, 0.90 + abs(velocity) / 2400.0)))
            let intensity = min(1.0, 0.50 * k * speedFactor)
            playSingleOrSequence([(0.0, 0.90, intensity)], fallbackStyle: .rigid)
            return
        }

        switch cue {
        case .reveal:
            playSingleOrSequence([
                (0.0, 0.35, min(1.0, 0.45 * k)),
                (0.028, 0.80, min(1.0, 0.65 * k))
            ], fallbackStyle: .medium)
        case .homeAnchor:
            playSingleOrSequence([(0.0, 0.72, min(1.0, 0.68 * k))], fallbackStyle: .medium)
        case .confirm:
            playSingleOrSequence([
                (0.0, 0.60, min(1.0, 0.85 * k)),
                (0.042, 0.30, min(1.0, 0.35 * k))
            ], fallbackStyle: .heavy)
        case .cancel:
            playSingleOrSequence([(0.0, 0.20, min(1.0, 0.40 * k))], fallbackStyle: .soft)
        case .boundary:
            playSingleOrSequence([(0.0, 0.15, min(1.0, 0.30 * k))], fallbackStyle: .light)
        case .tick:
            break
        }
    }

    private func playSingleOrSequence(_ beats: [(TimeInterval, Float, Float)], fallbackStyle: UIImpactFeedbackGenerator.FeedbackStyle) {
        if supportsCoreHaptics {
            restartHapticEngineIfNeeded()
            if let engine = hapticEngine, engineRunning {
                let events = beats.map { time, sharpness, intensity in
                    CHHapticEvent(
                        eventType: .hapticTransient,
                        parameters: [
                            CHHapticEventParameter(parameterID: .hapticSharpness, value: min(1, max(0, sharpness))),
                            CHHapticEventParameter(parameterID: .hapticIntensity, value: min(1, max(0, intensity)))
                        ],
                        relativeTime: time
                    )
                }
                do {
                    let pattern = try CHHapticPattern(events: events, parameters: [])
                    let player = try engine.makePlayer(with: pattern)
                    try player.start(atTime: CHHapticTimeImmediate)
                    return
                } catch {
                    engineRunning = false
                }
            }
        }
        // Fallback for non-CoreHaptics devices / Simulator
        let gen = UIImpactFeedbackGenerator(style: fallbackStyle)
        gen.prepare()
        gen.impactOccurred(intensity: CGFloat(beats.first?.2 ?? 0.6))
    }

    private func stopAudioEngineForBackground() {
        soundWorker.stopForBackground()
    }

    private func playMicroSound(_ cue: TapticCue, volume: Float) {
        let key: String
        let prefix = prefs.timbre.rawValue + ":"
        switch cue {
        case .reveal: key = prefix + "reveal"
        case .tick(let idx, _):
            let clamped = max(0, min(Self.pentatonicHz.count - 1, idx - 1))
            key = prefix + "tick_\(clamped)"
        case .homeAnchor: key = prefix + "homeAnchor"
        case .confirm: key = prefix + "confirm"
        case .cancel: key = prefix + "cancel"
        case .boundary: return
        }
        soundWorker.play(key: key, volume: volume)
    }
}

/// Off-main serial audio worker: keeps AVAudioSession.setCategory & AVAudioEngine.start() 100% off @MainActor.
private final class TapticSoundWorker: @unchecked Sendable {
    private let queue = DispatchQueue(label: "qiban.taptic.audio", qos: .userInteractive)
    private var sampleRate: Double = 44100.0
    private var pcmFormat: AVAudioFormat?
    private var audioEngine: AVAudioEngine?
    private var playerNodes: [AVAudioPlayerNode] = []
    private var nextNodeIndex = 0
    private var buffers: [String: AVAudioPCMBuffer] = [:]
    private var sessionConfigured = false

    func preRenderAllBuffers(sampleRate: Double, pentatonicHz: [Double]) {
        queue.async { [self] in
            self.sampleRate = sampleRate
            guard let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1) else { return }
            self.pcmFormat = format
            for timbre in TapticTimbre.allCases {
                let p = timbre.rawValue + ":"
                buffers[p + "reveal"] = synthesizeReveal(format: format, timbre: timbre)
                for idx in 0..<pentatonicHz.count {
                    buffers[p + "tick_\(idx)"] = synthesizeTick(format: format, freq: pentatonicHz[idx], timbre: timbre)
                }
                buffers[p + "homeAnchor"] = synthesizeChord(format: format, f1: 523.25, f2: 783.99, durationMs: 22, timbre: timbre)
                buffers[p + "confirm"] = synthesizeChord(format: format, f1: 659.25, f2: 987.77, durationMs: 90, timbre: timbre)
                buffers[p + "cancel"] = synthesizeSweep(format: format, f0: 420.0, f1: 260.0, durationMs: 25, timbre: timbre)
            }
        }
    }

    func prewarmIfNeeded() {
        queue.async { [self] in
            _ = ensureAudioEngineReady()
        }
    }

    func play(key: String, volume: Float) {
        queue.async { [self] in
            guard let buffer = buffers[key], let node = ensureAudioEngineReady() else { return }
            node.stop()
            node.volume = volume
            node.scheduleBuffer(buffer, at: nil, options: .interrupts, completionHandler: nil)
            if !node.isPlaying { node.play() }
        }
    }

    func stopForBackground() {
        queue.async { [self] in
            for n in playerNodes { n.stop() }
            audioEngine?.pause()
            sessionConfigured = false
        }
    }

    private func ensureAudioEngineReady() -> AVAudioPlayerNode? {
        guard let format = pcmFormat else { return nil }
        // Audio coexistence red line: NEVER overwrite VoiceCallManager or TTS active audio session.
        if !sessionConfigured {
            let session = AVAudioSession.sharedInstance()
            if session.category != .playAndRecord && session.category != .playback {
                if session.category != .ambient || !session.categoryOptions.contains(.mixWithOthers) {
                    try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
                }
            }
            sessionConfigured = true
        }
        if audioEngine == nil {
            let engine = AVAudioEngine()
            var nodes: [AVAudioPlayerNode] = []
            for _ in 0..<3 {
                let node = AVAudioPlayerNode()
                engine.attach(node)
                engine.connect(node, to: engine.mainMixerNode, format: format)
                nodes.append(node)
            }
            engine.prepare()
            audioEngine = engine
            playerNodes = nodes
        }
        guard let engine = audioEngine, !playerNodes.isEmpty else { return nil }
        if !engine.isRunning {
            do { try engine.start() } catch { sessionConfigured = false; return nil }
        }
        let node = playerNodes[nextNodeIndex % playerNodes.count]
        nextNodeIndex = (nextNodeIndex + 1) % playerNodes.count
        return node
    }

    private func makeBuffer(format: AVAudioFormat, durationMs: Double, fill: (Int, Int, Double) -> Float) -> AVAudioPCMBuffer? {
        let count = max(32, Int(sampleRate * durationMs / 1000.0))
        guard let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(count)) else { return nil }
        buf.frameLength = AVAudioFrameCount(count)
        guard let ch = buf.floatChannelData?[0] else { return nil }
        for i in 0..<count {
            let t = Double(i) / sampleRate
            ch[i] = max(-0.95, min(0.95, fill(i, count, t)))
        }
        return buf
    }

    private func synthesizeReveal(format: AVAudioFormat, timbre: TapticTimbre) -> AVAudioPCMBuffer? {
        var lp: Double = 0
        var seed: UInt64 = 0x9E3779B97F4A7C15
        let dur = 18.0 / 1000.0
        var phase = 0.0
        return makeBuffer(format: format, durationMs: 18.0) { i, count, t in
            let progress = Double(i) / Double(max(1, count - 1))
            let env = sin(Double.pi * pow(progress, 0.65)) * exp(-progress * 1.4)
            seed = seed &* 6364136223846793005 &+ 1442695040888963407
            let white = (Double((seed >> 33) & 0x7FFFFFFF) / Double(0x7FFFFFFF)) * 2.0 - 1.0
            let alpha = timbre == .wood ? 0.14 : 0.24
            lp += alpha * (white - lp)
            let freq = 380.0 + (520.0 - 380.0) * (t / dur)
            phase += 2.0 * Double.pi * freq / sampleRate
            let tone = sin(phase) + (timbre == .crystal ? 0.22 * sin(phase * 2.0) : 0.08 * sin(phase * 1.5))
            return Float((0.42 * lp + 0.58 * tone) * env * 0.55)
        }
    }

    private func synthesizeTick(format: AVAudioFormat, freq: Double, timbre: TapticTimbre) -> AVAudioPCMBuffer? {
        let wood = timbre == .wood
        let baseFreq = wood ? freq * 0.72 : freq
        return makeBuffer(format: format, durationMs: 14.0) { i, count, t in
            let p = Double(i) / Double(max(1, count - 1))
            let attack = min(1.0, p * 12.0)
            let decay = exp(-p * (wood ? 6.2 : 4.6))
            let w = 2.0 * Double.pi * baseFreq * t
            let sample = wood
                ? (sin(w) + 0.18 * sin(w * 2.75) * exp(-p * 9.0))
                : (sin(w) + 0.34 * sin(w * 2.0) + 0.14 * sin(w * 3.0))
            return Float(sample * attack * decay * 0.48)
        }
    }

    private func synthesizeChord(format: AVAudioFormat, f1: Double, f2: Double, durationMs: Double, timbre: TapticTimbre) -> AVAudioPCMBuffer? {
        let wood = timbre == .wood
        let mul = wood ? 0.78 : 1.0
        return makeBuffer(format: format, durationMs: durationMs) { i, count, t in
            let p = Double(i) / Double(max(1, count - 1))
            let attack = min(1.0, p * (durationMs > 40 ? 18.0 : 10.0))
            let decay = exp(-p * (wood ? 5.2 : 3.6))
            let w1 = 2.0 * Double.pi * f1 * mul * t
            let w2 = 2.0 * Double.pi * f2 * mul * t
            let body = 0.62 * sin(w1) + 0.38 * sin(w2)
            let shimmer = wood ? 0.08 * sin(w1 * 2.0) * exp(-p * 8.0) : 0.18 * sin(w2 * 2.0) * exp(-p * 4.5)
            return Float((body + shimmer) * attack * decay * 0.52)
        }
    }

    private func synthesizeSweep(format: AVAudioFormat, f0: Double, f1: Double, durationMs: Double, timbre: TapticTimbre) -> AVAudioPCMBuffer? {
        let dur = durationMs / 1000.0
        var phase = 0.0
        let wood = timbre == .wood
        return makeBuffer(format: format, durationMs: durationMs) { i, count, t in
            let p = Double(i) / Double(max(1, count - 1))
            let env = min(1.0, p * 8.0) * exp(-p * (wood ? 4.8 : 3.6))
            let freq = (f0 + (f1 - f0) * (t / dur)) * (wood ? 0.85 : 1.0)
            phase += 2.0 * Double.pi * freq / sampleRate
            return Float(sin(phase) * env * 0.46)
        }
    }
}

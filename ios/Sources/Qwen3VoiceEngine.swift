import Foundation
import AVFoundation
#if canImport(MLX)
import MLX
#endif

/// On-device Apple Silicon MLX Qwen3-TTS-12Hz-0.6B engine.
/// Holds a single shared 4-bit/8-bit model in memory and switches between
/// arbitrary characters (built-in or 3-10s zero-shot cloned voices) in <1ms
/// using cached 1024-dim speaker embeddings.
final class Qwen3VoiceEngine: @unchecked Sendable {
    let modelRoot: URL
    private(set) var diagnostics: String = "Qwen3-0.6B MLX 尚未加载"
    private let lock = NSLock()
    private var embeddingCache: [String: [Float]] = [:]
    private var refCodesCache: [String: [[Int32]]] = [:]
    #if canImport(MLX)
    private var pipeline: Qwen3TTSPipeline?
    #endif

    init(modelRoot: URL) {
        self.modelRoot = modelRoot
    }

    static var isSupportedOnDevice: Bool {
        #if canImport(MLX) && !targetEnvironment(simulator)
        // Require >= 6GB RAM device to prevent Jetsam OOM kills during MLX Metal allocation.
        return ProcessInfo.processInfo.physicalMemory >= 5_500_000_000
        #else
        return false
        #endif
    }

    func prewarm(voices: [Qwen3VoiceManifest.Voice], packRoot: URL, customRoot: URL) {
        #if canImport(MLX) && !targetEnvironment(simulator)
        lock.lock()
        defer { lock.unlock() }
        do {
            let pipe = try ensurePipelineLocked()
            for v in voices.prefix(6) {
                if embeddingCache[v.id] == nil {
                    _ = try? resolveEmbeddingLocked(for: v, packRoot: packRoot, customRoot: customRoot, pipeline: pipe)
                }
            }
        } catch {
            diagnostics = "Qwen3-0.6B 预热失败：\(error.localizedDescription)"
        }
        #endif
    }

    func synthesize(
        text: String,
        voice: Qwen3VoiceManifest.Voice,
        packRoot: URL,
        customRoot: URL,
        speed: Float,
        cancellation: SpeechCancellation
    ) throws -> [Float] {
        #if canImport(MLX) && !targetEnvironment(simulator)
        lock.lock()
        defer { lock.unlock() }
        try cancellation.check()
        VoiceBreadcrumb.record(voice: "qwen3:" + voice.id, stage: "load_pipeline", state: "running")
        let started = ProcessInfo.processInfo.systemUptime
        let stageRecorder: (String) -> Void = { st in
            VoiceBreadcrumb.record(voice: "qwen3:" + voice.id, stage: st, state: "running")
        }
        let pipe = try ensurePipelineLocked(onStage: stageRecorder)
        try cancellation.check()

        let cleaned = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else { return [] }

        // Bound maxTokens tightly relative to utterance length (~12Hz: 12 frames/sec, ~3-5 chars/sec)
        let estFrames = max(48, min(320, cleaned.count * 7 + 36))
        let cancelCheck: () -> Bool = { cancellation.isCancelled }
        let samples: [Float]
        if let spkName = voice.builtinSpeaker, !spkName.isEmpty,
           pipe.availableSpeakers.contains(where: { $0.caseInsensitiveCompare(spkName) == .orderedSame }) {
            VoiceBreadcrumb.record(voice: "qwen3:" + voice.id, stage: "generate_builtin", state: "running")
            samples = try pipe.generateChecked(text: cleaned, speaker: spkName, temperature: 0.78, maxTokens: estFrames, onStage: stageRecorder, isCancelled: cancelCheck)
        } else {
            VoiceBreadcrumb.record(voice: "qwen3:" + voice.id, stage: "resolve_embedding", state: "running")
            let emb = try resolveEmbeddingLocked(for: voice, packRoot: packRoot, customRoot: customRoot, pipeline: pipe)
            let refCodes = resolveRefCodesLocked(for: voice, packRoot: packRoot, customRoot: customRoot)
            try cancellation.check()
            VoiceBreadcrumb.record(voice: "qwen3:" + voice.id, stage: refCodes != nil ? "generate_icl" : "generate_cloned", state: "running")
            samples = try pipe.generateChecked(
                text: cleaned,
                speakerEmbedding: emb,
                language: nil, // Auto-detect Chinese (2055) vs Japanese (2058) per sentence!
                referenceTranscript: refCodes != nil ? voice.refText : nil,
                referenceAudioCodes: refCodes,
                nonStreamingMode: true,
                temperature: 0.85,
                maxTokens: estFrames,
                onStage: stageRecorder,
                isCancelled: cancelCheck
            )
        }
        try cancellation.check()

        let elapsed = ProcessInfo.processInfo.systemUptime - started
        let audioSec = Double(samples.count) / Double(Qwen3TTSPipeline.sampleRate)
        let rtf = audioSec > 0.05 ? elapsed / audioSec : 0
        let activeMB = Double(Memory.activeMemory) / (1024 * 1024)
        let peakMB = Double(Memory.peakMemory) / (1024 * 1024)
        diagnostics = String(format: "Qwen3-0.6B MLX (Metal 4-bit) · %@ · 生成 %.2fs / 音频 %.2fs (RTF %.2f×) · 显存 %.0fMB (峰值 %.0fMB)", voice.title, elapsed, audioSec, rtf, activeMB, peakMB)
        guard !samples.isEmpty else {
            throw CompanionError.message("Qwen3-0.6B 未生成有效音频，请重试或换短句。")
        }
        return samples
        #else
        throw CompanionError.message("当前运行环境不支持 MLX Metal GPU（需在 iOS 17+ Apple Silicon 真机运行）。")
        #endif
    }

    func synchronizeForBackground() {
        #if canImport(MLX) && !targetEnvironment(simulator)
        lock.lock()
        defer { lock.unlock() }
        Stream.defaultStream(.gpu).synchronize()
        Memory.clearCache()
        #endif
    }

    func clearCache() {
        #if canImport(MLX)
        lock.lock()
        defer { lock.unlock() }
        pipeline?.clearCache()
        Memory.clearCache()
        #endif
    }

    func unload() {
        lock.lock()
        defer { lock.unlock() }
        #if canImport(MLX)
        pipeline?.clearCache()
        pipeline = nil
        Memory.clearCache()
        #endif
        embeddingCache.removeAll()
        refCodesCache.removeAll()
        diagnostics = "Qwen3-0.6B MLX 已释放内存"
    }

    #if canImport(MLX) && !targetEnvironment(simulator)
    private func ensurePipelineLocked(onStage: ((String) -> Void)? = nil) throws -> Qwen3TTSPipeline {
        if let existing = pipeline { return existing }
        let t0 = ProcessInfo.processInfo.systemUptime
        Memory.cacheLimit = 20 * 1024 * 1024
        Memory.clearCache()
        let cfg = Qwen3TTSPipelineConfiguration(
            applyRuntimeQuantization: false,
            defaultTemperature: 0.78,
            defaultMaxTokens: 320,
            defaultStreamingChunkSize: 12,
            crossfadeSamples: 480
        )
        let loaded = try Qwen3TTSPipeline(modelPath: modelRoot, configuration: cfg, onStage: onStage)
        pipeline = loaded
        let activeMB = Double(Memory.activeMemory) / (1024 * 1024)
        diagnostics = String(format: "Qwen3-0.6B MLX 已就绪（加载 %.2fs · 内存 %.0fMB）",
                             ProcessInfo.processInfo.systemUptime - t0, activeMB)
        return loaded
    }

    private func resolveEmbeddingLocked(
        for voice: Qwen3VoiceManifest.Voice,
        packRoot: URL,
        customRoot: URL,
        pipeline: Qwen3TTSPipeline
    ) throws -> [Float] {
        if let cached = embeddingCache[voice.id] { return cached }

        guard VoiceManifest.safePath(voice.refAudio) else {
            throw CompanionError.message("角色 \(voice.title) 的参考音频路径无效。")
        }
        let baseDir = voice.isCustom == true ? customRoot : packRoot
        let audioURL = baseDir.appendingPathComponent(voice.refAudio)
        let embCacheURL = audioURL.deletingPathExtension().appendingPathExtension("emb.bin")

        if let data = try? Data(contentsOf: embCacheURL), data.count == 1024 * MemoryLayout<Float>.size {
            let cachedVec: [Float] = data.withUnsafeBytes { bytes in
                stride(from: 0, to: bytes.count, by: 4).map { bytes.loadUnaligned(fromByteOffset: $0, as: Float.self) }
            }
            if cachedVec.allSatisfy(\.isFinite) {
                embeddingCache[voice.id] = cachedVec
                return cachedVec
            }
        }

        guard FileManager.default.fileExists(atPath: audioURL.path) else {
            throw CompanionError.message("找不到角色 \(voice.title) 的参考音频文件。")
        }
        let refSamples = try Self.loadMono24kSamples(from: audioURL)
        guard refSamples.count >= 12000 else {
            throw CompanionError.message("角色 \(voice.title) 的参考音频过短（需至少 1 秒）。")
        }
        // Cap reference audio to 10 seconds to keep SpeakerEncoder fast and bounded in RAM.
        let capped = refSamples.count > 240_000 ? Array(refSamples.prefix(240_000)) : refSamples
        guard let extracted = pipeline.extractSpeakerEmbedding(audioSamples: capped), !extracted.isEmpty else {
            throw CompanionError.message("当前 Qwen3 模型不含声纹编码器，无法提取 \(voice.title) 音色。")
        }
        embeddingCache[voice.id] = extracted
        // Persist 4KB speaker vector on disk so next app launch switches voices in <1ms.
        let bytes = extracted.withUnsafeBufferPointer { Data(buffer: $0) }
        try? bytes.write(to: embCacheURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return extracted
    }

    /// Loads optional pre-encoded 16-codebook reference acoustic tokens (`voices/<id>.codes.bin`: Int32 [T, 16]).
    /// Enables full official Qwen3-TTS ICL voice cloning with zero extra encoder RAM on iPhone!
    private func resolveRefCodesLocked(
        for voice: Qwen3VoiceManifest.Voice,
        packRoot: URL,
        customRoot: URL
    ) -> [[Int32]]? {
        if let cached = refCodesCache[voice.id] { return cached }
        guard let refText = voice.refText, !refText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            return nil
        }
        guard VoiceManifest.safePath(voice.refAudio) else { return nil }
        let baseDir = voice.isCustom == true ? customRoot : packRoot
        let audioURL = baseDir.appendingPathComponent(voice.refAudio)
        let codesURL = audioURL.deletingPathExtension().appendingPathExtension("codes.bin")
        guard let data = try? Data(contentsOf: codesURL),
              data.count >= 16 * MemoryLayout<Int32>.size,
              data.count % (16 * MemoryLayout<Int32>.size) == 0 else {
            return nil
        }
        let totalInts = data.count / MemoryLayout<Int32>.size
        let frameCount = totalInts / 16
        // Cap reference ICL frames to 150 (~12.5s) so KV-cache window trimming never evicts the prompt prefix.
        guard frameCount >= 4 && frameCount <= 300 else { return nil }
        let usableFrames = min(frameCount, 150)
        let flat: [Int32] = data.withUnsafeBytes { bytes in
            stride(from: 0, to: usableFrames * 16 * 4, by: 4).map { bytes.loadUnaligned(fromByteOffset: $0, as: Int32.self) }
        }
        guard flat.allSatisfy({ $0 >= 0 && $0 < 2048 }) else { return nil }
        var frames: [[Int32]] = []
        frames.reserveCapacity(usableFrames)
        for t in 0..<usableFrames {
            let start = t * 16
            frames.append(Array(flat[start..<(start + 16)]))
        }
        refCodesCache[voice.id] = frames
        return frames
    }
    #endif

    /// Loads any iOS-supported audio file (.wav/.m4a/.mp3/.caf) and resamples to 24kHz mono Float32.
    static func loadMono24kSamples(from url: URL) throws -> [Float] {
        let file = try AVAudioFile(forReading: url)
        guard let targetFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 24000, channels: 1, interleaved: false) else {
            throw CompanionError.message("无法初始化 24kHz 音频格式。")
        }
        let maxSamples = 240_000 * 3 // 30s ceiling
        let totalLength = max(Int64(0), file.length)
        if file.processingFormat.sampleRate == 24000 && file.processingFormat.channelCount == 1 && file.processingFormat.commonFormat == .pcmFormatFloat32 {
            guard totalLength > 0 else { return [] }
            let count = AVAudioFrameCount(min(totalLength, Int64(maxSamples)))
            guard let buf = AVAudioPCMBuffer(pcmFormat: targetFormat, frameCapacity: count) else {
                throw CompanionError.message("音频缓冲分配失败。")
            }
            try file.read(into: buf, frameCount: count)
            guard let ptr = buf.floatChannelData?[0] else { return [] }
            return Array(UnsafeBufferPointer(start: ptr, count: Int(buf.frameLength)))
        }

        guard let converter = AVAudioConverter(from: file.processingFormat, to: targetFormat) else {
            throw CompanionError.message("无法转换参考音频格式，请尝试导入 WAV 或 M4A 文件。")
        }
        let chunkFrames: AVAudioFrameCount = 4096
        guard let outBuf = AVAudioPCMBuffer(pcmFormat: targetFormat, frameCapacity: chunkFrames) else {
            throw CompanionError.message("音频缓冲分配失败。")
        }

        var result: [Float] = []
        var eof = false
        var readErr: Error?
        var convErr: NSError?
        while result.count < maxSamples {
            outBuf.frameLength = 0
            let status = converter.convert(to: outBuf, error: &convErr) { inPacketCount, outStatus in
                if eof || (totalLength > 0 && file.framePosition >= totalLength) {
                    eof = true
                    outStatus.pointee = .endOfStream
                    return nil
                }
                let req = max(AVAudioFrameCount(1), min(inPacketCount, 8192))
                guard let inBuf = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: req) else {
                    eof = true
                    outStatus.pointee = .noDataNow
                    return nil
                }
                do {
                    try file.read(into: inBuf, frameCount: req)
                    if inBuf.frameLength == 0 {
                        eof = true
                        outStatus.pointee = .endOfStream
                        return nil
                    }
                    outStatus.pointee = .haveData
                    return inBuf
                } catch {
                    if totalLength > 0 && file.framePosition >= totalLength {
                        eof = true
                        outStatus.pointee = .endOfStream
                        return nil
                    }
                    readErr = error
                    eof = true
                    outStatus.pointee = .endOfStream
                    return nil
                }
            }
            if outBuf.frameLength > 0, let ptr = outBuf.floatChannelData?[0] {
                let take = min(Int(outBuf.frameLength), maxSamples - result.count)
                result.append(contentsOf: UnsafeBufferPointer(start: ptr, count: take))
            }
            if let readErr = readErr { throw readErr }
            if status == .error, let convErr = convErr { throw convErr }
            if status == .endOfStream || status == .inputRanDry || (eof && outBuf.frameLength == 0) { break }
        }
        return result
    }
}

extension Qwen3VoiceLibrary {
    func addCustomVoice(name: String, sourceAudioURL: URL) throws -> Qwen3VoiceManifest.Voice {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 60 else {
            throw CompanionError.message("请先输入 1~60 字的角色音色名称。")
        }
        let fm = FileManager.default
        try fm.createDirectory(at: customDirectory, withIntermediateDirectories: true)
        let samples = try Qwen3VoiceEngine.loadMono24kSamples(from: sourceAudioURL)
        guard samples.count >= 24000 else {
            throw CompanionError.message("参考音频需至少 1 秒（推荐 3~10 秒清晰人声）。")
        }
        let capped = samples.count > 240_000 ? Array(samples.prefix(240_000)) : samples
        let wavData = SpeechWAV.encode(capped, rate: 24000)
        let id = "custom_" + UUID().uuidString.prefix(8).lowercased()
        let fileName = "\(id).wav"
        let outURL = customDirectory.appendingPathComponent(fileName)
        try wavData.write(to: outURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        let voice = Qwen3VoiceManifest.Voice(
            id: id,
            title: trimmed + "（克隆）",
            language: "zh",
            refAudio: fileName,
            refText: nil,
            builtinSpeaker: nil,
            isCustom: true
        )
        var list = customVoices()
        list.append(voice)
        let encoded = try JSONEncoder().encode(list)
        try encoded.write(to: customIndexURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return voice
    }
}

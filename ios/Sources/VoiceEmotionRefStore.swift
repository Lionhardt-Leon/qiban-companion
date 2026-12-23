import Foundation
import AVFoundation

enum EmotionRefSource: String, Equatable, Sendable {
    case user
    case bundled
}

enum EmotionRefMode: String, Equatable, Sendable {
    /// Branch A: ref.wav + ref.txt + prompt_semantic.bin all valid -> full prosody & timbre transfer.
    case full
    /// Branch B: ref.wav only (or missing prompt_semantic.bin / ref.txt) -> acoustic timbre only;
    /// gpt_encoder strictly keeps aligned defaultRef.(phones, bert, prompt) to avoid misalignment.
    case acoustic
}

enum EmotionSlotBadge: String, Equatable, Sendable {
    case unconfigured
    case bundled
    case acoustic
    case full

    var title: String {
        switch self {
        case .unconfigured: return "未配置"
        case .bundled: return "包内置"
        case .acoustic: return "声学参考"
        case .full: return "完整情绪参考"
        }
    }
}

struct ResolvedEmotionRef: Equatable, Sendable {
    let requestedEmotion: SpeechEmotion
    let resolvedEmotion: SpeechEmotion
    let source: EmotionRefSource
    let mode: EmotionRefMode
    let wavURL: URL
    let txtURL: URL?
    let promptURL: URL?
}

struct EmotionSlotStatus: Identifiable, Equatable, Sendable {
    var id: String { emotion.rawValue }
    let emotion: SpeechEmotion
    let badge: EmotionSlotBadge
    let hasUserOverride: Bool
    let hasBundledRef: Bool
    let hasPromptSemantic: Bool
    let referenceText: String
    let durationSeconds: Double?
    let fallbackEmotion: SpeechEmotion?
}

struct EmotionAudioImportResult: Equatable, Sendable {
    let durationSeconds: Double
    let durationWarning: String?
    let status: EmotionSlotStatus
}

/// Persistent user-managed emotion reference slots isolated from `.qvoice` package updates.
/// Stored under `ApplicationSupport/<storageNamespace>/OfflineVoiceEmotionRefs/<safeVoiceID>/<emotion>/`.
struct VoiceEmotionRefStore: Sendable {
    static let targetSampleRate: Double = 32000
    static let minDurationSeconds: Double = 0.3
    static let maxDurationSeconds: Double = 30.0
    static let recommendedMinSeconds: Double = 2.0
    static let recommendedMaxSeconds: Double = 10.0
    static let minPromptBytes = 8
    static let maxPromptBytes = 4000
    static let maxTextChars = 2000

    let root: URL

    init(root: URL? = nil) {
        self.root = root ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(AppIdentity.storageNamespace, isDirectory: true)
            .appendingPathComponent("OfflineVoiceEmotionRefs", isDirectory: true)
    }

    static func normalizeVoiceID(_ raw: String) -> String {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while s.hasPrefix("hq:") || s.hasPrefix("qwen3:") || s.hasPrefix("fast:") {
            if s.hasPrefix("hq:") { s = String(s.dropFirst(3)) }
            else if s.hasPrefix("qwen3:") { s = String(s.dropFirst(6)) }
            else if s.hasPrefix("fast:") { s = String(s.dropFirst(5)) }
        }
        return s
    }

    static func safeVoiceID(_ raw: String) -> String {
        let stripped = normalizeVoiceID(raw)
        let cleaned = stripped.unicodeScalars.map { scalar -> Character in
            let v = scalar.value
            let ok = (48...57).contains(v) || (65...90).contains(v) || (97...122).contains(v) || v == 45 || v == 95
            return ok ? Character(scalar) : "_"
        }
        let s = String(cleaned.prefix(80))
        return s.isEmpty ? "default" : s
    }

    func slotDirectory(voiceID: String, emotion: SpeechEmotion) -> URL {
        root.appendingPathComponent(Self.safeVoiceID(voiceID), isDirectory: true)
            .appendingPathComponent(emotion.rawValue, isDirectory: true)
    }

    static func isValidPromptSemanticData(_ data: Data) -> Bool {
        data.count >= minPromptBytes && data.count <= maxPromptBytes && data.count % 8 == 0
    }

    static func isValidPromptSemanticFile(_ url: URL) -> Bool {
        guard FileManager.default.fileExists(atPath: url.path),
              let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize else { return false }
        return size >= minPromptBytes && size <= maxPromptBytes && size % 8 == 0
    }

    static func readOptionalText(_ url: URL) -> String? {
        guard FileManager.default.fileExists(atPath: url.path),
              let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize,
              size > 0, size <= 16 * 1024,
              let raw = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    static func wavDurationSeconds(_ url: URL) -> Double? {
        guard FileManager.default.fileExists(atPath: url.path),
              let file = try? AVAudioFile(forReading: url),
              file.processingFormat.sampleRate > 0 else { return nil }
        return Double(file.length) / file.processingFormat.sampleRate
    }

    /// 3-level fallback: user slot -> `.qvoice` v2 `refs/<emotion>.*` -> close-kin emotion degradation -> nil (`defaultRef`).
    func resolve(voiceID: String, modelRoot: URL?, emotion: SpeechEmotion) -> ResolvedEmotionRef? {
        guard emotion != .neutral else { return nil }
        for candidate in emotion.fallbackChain {
            if let userHit = resolveUserSlot(voiceID: voiceID, requested: emotion, candidate: candidate) {
                return userHit
            }
            if let root = modelRoot,
               let bundledHit = resolveBundledSlot(modelRoot: root, requested: emotion, candidate: candidate) {
                return bundledHit
            }
        }
        return nil
    }

    func resolveUserSlot(voiceID: String, requested: SpeechEmotion, candidate: SpeechEmotion) -> ResolvedEmotionRef? {
        guard candidate != .neutral else { return nil }
        let dir = slotDirectory(voiceID: voiceID, emotion: candidate)
        let wav = dir.appendingPathComponent("ref.wav")
        guard FileManager.default.fileExists(atPath: wav.path) else { return nil }
        let txtURL = dir.appendingPathComponent("ref.txt")
        let promptURL = dir.appendingPathComponent("prompt_semantic.bin")
        let validTxt = Self.readOptionalText(txtURL) != nil ? txtURL : nil
        let validPrompt = Self.isValidPromptSemanticFile(promptURL) ? promptURL : nil
        let mode: EmotionRefMode = (validTxt != nil && validPrompt != nil) ? .full : .acoustic
        return ResolvedEmotionRef(
            requestedEmotion: requested,
            resolvedEmotion: candidate,
            source: .user,
            mode: mode,
            wavURL: wav,
            txtURL: validTxt,
            promptURL: validPrompt
        )
    }

    func resolveBundledSlot(modelRoot: URL, requested: SpeechEmotion, candidate: SpeechEmotion) -> ResolvedEmotionRef? {
        guard candidate != .neutral else { return nil }
        let refsDir = modelRoot.appendingPathComponent("refs", isDirectory: true)
        let flatWav = refsDir.appendingPathComponent(candidate.rawValue + ".wav")
        let nestedDir = refsDir.appendingPathComponent(candidate.rawValue, isDirectory: true)
        let nestedWav = nestedDir.appendingPathComponent("ref.wav")
        let wav: URL
        let txt: URL
        let prompt: URL
        if FileManager.default.fileExists(atPath: flatWav.path) {
            wav = flatWav
            txt = refsDir.appendingPathComponent(candidate.rawValue + ".txt")
            prompt = refsDir.appendingPathComponent(candidate.rawValue + ".prompt_semantic.bin")
        } else if FileManager.default.fileExists(atPath: nestedWav.path) {
            wav = nestedWav
            txt = nestedDir.appendingPathComponent("ref.txt")
            prompt = nestedDir.appendingPathComponent("prompt_semantic.bin")
        } else {
            return nil
        }
        let validTxt = Self.readOptionalText(txt) != nil ? txt : nil
        let validPrompt = Self.isValidPromptSemanticFile(prompt) ? prompt : nil
        let mode: EmotionRefMode = (validTxt != nil && validPrompt != nil) ? .full : .acoustic
        return ResolvedEmotionRef(
            requestedEmotion: requested,
            resolvedEmotion: candidate,
            source: .bundled,
            mode: mode,
            wavURL: wav,
            txtURL: validTxt,
            promptURL: validPrompt
        )
    }

    func status(voiceID: String, modelRoot: URL?, emotion: SpeechEmotion) -> EmotionSlotStatus {
        let userHit = resolveUserSlot(voiceID: voiceID, requested: emotion, candidate: emotion)
        let bundledHit = modelRoot.flatMap { resolveBundledSlot(modelRoot: $0, requested: emotion, candidate: emotion) }
        let dir = slotDirectory(voiceID: voiceID, emotion: emotion)
        let savedText = Self.readOptionalText(dir.appendingPathComponent("ref.txt")) ?? ""
        let hasPrompt = Self.isValidPromptSemanticFile(dir.appendingPathComponent("prompt_semantic.bin"))
        let badge: EmotionSlotBadge
        let activeWav: URL?
        if let u = userHit {
            badge = u.mode == .full ? .full : .acoustic
            activeWav = u.wavURL
        } else if let b = bundledHit {
            badge = .bundled
            activeWav = b.wavURL
        } else {
            badge = .unconfigured
            activeWav = nil
        }
        var fallback: SpeechEmotion? = nil
        if userHit == nil && bundledHit == nil {
            if let resolved = resolve(voiceID: voiceID, modelRoot: modelRoot, emotion: emotion),
               resolved.resolvedEmotion != emotion {
                fallback = resolved.resolvedEmotion
            }
        }
        return EmotionSlotStatus(
            emotion: emotion,
            badge: badge,
            hasUserOverride: userHit != nil,
            hasBundledRef: bundledHit != nil,
            hasPromptSemantic: hasPrompt || (bundledHit?.promptURL != nil),
            referenceText: savedText,
            durationSeconds: activeWav.flatMap(Self.wavDurationSeconds),
            fallbackEmotion: fallback
        )
    }

    func allStatuses(voiceID: String, modelRoot: URL?) -> [EmotionSlotStatus] {
        SpeechEmotion.nonNeutralCases.map { status(voiceID: voiceID, modelRoot: modelRoot, emotion: $0) }
    }

    /// Converts any supported audio file to standard 32kHz mono 16-bit PCM WAV and persists to user slot.
    func importAudio(from sourceURL: URL, voiceID: String, modelRoot: URL? = nil, emotion: SpeechEmotion) throws -> EmotionAudioImportResult {
        guard emotion != .neutral else { throw CompanionError.message("中性默认槽位无需手动导入。") }
        let access = sourceURL.startAccessingSecurityScopedResource()
        defer { if access { sourceURL.stopAccessingSecurityScopedResource() } }
        let fileSize = (try? sourceURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        guard fileSize > 0, fileSize <= 64 * 1024 * 1024 else {
            throw CompanionError.message("参考音频文件为空或超过 64MB 上限。")
        }
        let samples = try Self.decodeToMono32kFloat(sourceURL)
        let duration = Double(samples.count) / Self.targetSampleRate
        guard duration >= Self.minDurationSeconds else {
            throw CompanionError.message("参考音频过短（不足 0.3 秒），建议使用 2–10 秒清晰人声。")
        }
        guard duration <= Self.maxDurationSeconds else {
            throw CompanionError.message("参考音频超过 30 秒上限，请裁剪至 2–10 秒后重试。")
        }
        let wavData = SpeechWAV.encode(samples, rate: Int(Self.targetSampleRate), leadSilenceMs: 0, trailSilenceMs: 0)
        let dir = slotDirectory(voiceID: voiceID, emotion: emotion)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try wavData.write(to: dir.appendingPathComponent("ref.wav"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        let warning: String?
        if duration < Self.recommendedMinSeconds || duration > Self.recommendedMaxSeconds {
            warning = String(format: "已转为 32kHz 单声道 WAV（%.1fs），建议控制在 2–10 秒以获得最佳效果。", duration)
        } else {
            warning = nil
        }
        return EmotionAudioImportResult(
            durationSeconds: duration,
            durationWarning: warning,
            status: status(voiceID: voiceID, modelRoot: modelRoot, emotion: emotion)
        )
    }

    func importPromptSemantic(from sourceURL: URL, voiceID: String, modelRoot: URL? = nil, emotion: SpeechEmotion) throws -> EmotionSlotStatus {
        guard emotion != .neutral else { throw CompanionError.message("中性默认槽位不支持覆盖语义特征。") }
        let access = sourceURL.startAccessingSecurityScopedResource()
        defer { if access { sourceURL.stopAccessingSecurityScopedResource() } }
        let data = try Data(contentsOf: sourceURL)
        guard Self.isValidPromptSemanticData(data) else {
            throw CompanionError.message("prompt_semantic.bin 长度须为 8..4000 字节且为 8 字节整数倍。")
        }
        let dir = slotDirectory(voiceID: voiceID, emotion: emotion)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try data.write(to: dir.appendingPathComponent("prompt_semantic.bin"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return status(voiceID: voiceID, modelRoot: modelRoot, emotion: emotion)
    }

    func saveReferenceText(_ text: String, voiceID: String, modelRoot: URL? = nil, emotion: SpeechEmotion) throws -> EmotionSlotStatus {
        guard emotion != .neutral else { throw CompanionError.message("中性默认槽位不支持修改参考文本。") }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count <= Self.maxTextChars else {
            throw CompanionError.message("参考文本超过 \(Self.maxTextChars) 字上限。")
        }
        let dir = slotDirectory(voiceID: voiceID, emotion: emotion)
        let txtURL = dir.appendingPathComponent("ref.txt")
        if trimmed.isEmpty {
            if FileManager.default.fileExists(atPath: txtURL.path) {
                try FileManager.default.removeItem(at: txtURL)
            }
        } else {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try Data(trimmed.utf8).write(to: txtURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
        return status(voiceID: voiceID, modelRoot: modelRoot, emotion: emotion)
    }

    func deleteSlot(voiceID: String, modelRoot: URL? = nil, emotion: SpeechEmotion) throws -> EmotionSlotStatus {
        guard emotion != .neutral else { throw CompanionError.message("中性默认槽位不可删除。") }
        let dir = slotDirectory(voiceID: voiceID, emotion: emotion)
        let rootStd = root.resolvingSymlinksInPath().standardizedFileURL.path + "/"
        let targetStd = dir.resolvingSymlinksInPath().standardizedFileURL
        guard targetStd.path.hasPrefix(rootStd) else {
            throw CompanionError.message("情绪槽位路径越界。")
        }
        if FileManager.default.fileExists(atPath: targetStd.path) {
            try FileManager.default.removeItem(at: targetStd)
        }
        return status(voiceID: voiceID, modelRoot: modelRoot, emotion: emotion)
    }

    static func decodeToMono32kFloat(_ url: URL) throws -> [Float] {
        let file = try AVAudioFile(forReading: url)
        let inFormat = file.processingFormat
        guard inFormat.sampleRate > 0, file.length > 0 else {
            throw CompanionError.message("无法读取参考音频，请确认是有效的 WAV/音频文件。")
        }
        guard let outFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: targetSampleRate, channels: 1, interleaved: false),
              let converter = AVAudioConverter(from: inFormat, to: outFormat) else {
            throw CompanionError.message("无法转换参考音频格式。")
        }
        let maxFrames = Int(targetSampleRate * maxDurationSeconds) + 4096
        let estimated = Int(Double(file.length) * targetSampleRate / inFormat.sampleRate) + 4096
        guard estimated <= maxFrames + 32_000 else {
            throw CompanionError.message("参考音频超过 30 秒上限，请裁剪至 2–10 秒后重试。")
        }
        var collected: [Float] = []
        collected.reserveCapacity(min(estimated, maxFrames))
        let chunkFrames: AVAudioFrameCount = 16384
        var inputDone = false
        while true {
            guard let outBuf = AVAudioPCMBuffer(pcmFormat: outFormat, frameCapacity: chunkFrames) else {
                throw CompanionError.message("音频转换缓冲区分配失败。")
            }
            var convErr: NSError?
            let status = converter.convert(to: outBuf, error: &convErr) { needed, outStatus in
                if inputDone {
                    outStatus.pointee = .endOfStream
                    return nil
                }
                guard let inBuf = AVAudioPCMBuffer(pcmFormat: inFormat, frameCapacity: min(needed, 16384)) else {
                    inputDone = true
                    outStatus.pointee = .endOfStream
                    return nil
                }
                do {
                    try file.read(into: inBuf)
                } catch {
                    inputDone = true
                    outStatus.pointee = .endOfStream
                    return nil
                }
                if inBuf.frameLength > 0 {
                    outStatus.pointee = .haveData
                    return inBuf
                }
                inputDone = true
                outStatus.pointee = .endOfStream
                return nil
            }
            if let err = convErr { throw err }
            if outBuf.frameLength > 0, let ch = outBuf.floatChannelData?[0] {
                let count = Int(outBuf.frameLength)
                let slice = UnsafeBufferPointer(start: ch, count: count)
                collected.append(contentsOf: slice)
                if collected.count > maxFrames {
                    throw CompanionError.message("参考音频超过 30 秒上限，请裁剪至 2–10 秒后重试。")
                }
            }
            if status == .endOfStream || status == .error || (inputDone && outBuf.frameLength == 0) {
                break
            }
        }
        guard !collected.isEmpty, collected.contains(where: { $0.isFinite && abs($0) > 1e-5 }) else {
            throw CompanionError.message("参考音频为静音或包含无效采样。")
        }
        return collected
    }
}

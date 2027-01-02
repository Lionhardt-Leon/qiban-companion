import Foundation
import SwiftUI
import Combine
import AVFoundation
import UIKit

enum VoiceCallMode: String, Codable, Equatable {
    case fullPhone   // Full phone UI (or docked left/right bar), supports screen-lock keepalive
    case inAppLite   // Minimal horizontal hang-up bar over Home or GAL, hangs up on background
}

enum VoiceCallLayout: String, Codable, CaseIterable, Identifiable {
    case fullScreen
    case dockLeft
    case dockRight
    var id: String { rawValue }
    var title: String {
        switch self {
        case .fullScreen: return "全屏覆盖"
        case .dockLeft: return "缩到左侧"
        case .dockRight: return "缩到右侧"
        }
    }
}

enum VoiceCallColorPreset: String, CaseIterable, Identifiable {
    case indigo, obsidian, sakura, lavender, cocoa, forest
    var id: String { rawValue }
    var title: String {
        switch self {
        case .indigo: return "深空靛蓝"
        case .obsidian: return "静夜曜黑"
        case .sakura: return "柔雾樱粉"
        case .lavender: return "薰衣草紫"
        case .cocoa: return "暖茶可可"
        case .forest: return "松柏深绿"
        }
    }
    var colors: [Color] {
        switch self {
        case .indigo: return [Color(red: 0.12, green: 0.15, blue: 0.32), Color(red: 0.05, green: 0.06, blue: 0.14)]
        case .obsidian: return [Color(red: 0.11, green: 0.11, blue: 0.14), Color(red: 0.03, green: 0.03, blue: 0.05)]
        case .sakura: return [Color(red: 0.42, green: 0.22, blue: 0.30), Color(red: 0.16, green: 0.08, blue: 0.13)]
        case .lavender: return [Color(red: 0.27, green: 0.20, blue: 0.44), Color(red: 0.10, green: 0.08, blue: 0.20)]
        case .cocoa: return [Color(red: 0.30, green: 0.21, blue: 0.16), Color(red: 0.12, green: 0.08, blue: 0.06)]
        case .forest: return [Color(red: 0.10, green: 0.26, blue: 0.21), Color(red: 0.04, green: 0.11, blue: 0.09)]
        }
    }
}

struct VoiceCallTheme: Codable, Equatable {
    var colorPreset: String = VoiceCallColorPreset.indigo.rawValue
    var useBackgroundImage: Bool = false
    var layout: VoiceCallLayout = .fullScreen
    var speakerphone: Bool = true
    var bluetoothOnly: Bool = false
    var preferEnhancedRecognition: Bool? = nil
    var silenceSeconds: Double? = nil

    var isEnhancedRecognitionEnabled: Bool { preferEnhancedRecognition ?? true }
    var effectiveSilenceSeconds: Double { min(max(silenceSeconds ?? 1.4, 0.8), 2.5) }
    var preset: VoiceCallColorPreset { VoiceCallColorPreset(rawValue: colorPreset) ?? .indigo }

    private static let defaultsKey = "qiban.voiceCall.theme.v1"
    static func load() -> VoiceCallTheme {
        guard let data = UserDefaults.standard.data(forKey: defaultsKey),
              let value = try? JSONDecoder().decode(VoiceCallTheme.self, from: data) else {
            return VoiceCallTheme()
        }
        return value
    }
    func save() {
        if let data = try? JSONEncoder().encode(self) {
            UserDefaults.standard.set(data, forKey: Self.defaultsKey)
        }
    }
}

enum VoiceCallMediaStore {
    static var directory: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(AppIdentity.storageNamespace, isDirectory: true)
            .appendingPathComponent("CallTheme", isDirectory: true)
    }

    static var backgroundURL: URL { directory.appendingPathComponent("background.jpg") }

    static func avatarURL(cardKey: String) -> URL {
        let safe = cardKey.isEmpty ? "default" : cardKey.filter { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }
        return directory.appendingPathComponent("avatar-\(safe.isEmpty ? "default" : safe).jpg")
    }

    static func loadBackground() -> UIImage? {
        guard let data = try? Data(contentsOf: backgroundURL) else { return nil }
        return UIImage(data: data)
    }

    static func saveBackground(_ jpeg: Data) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try jpeg.write(to: backgroundURL, options: [.atomic, .completeFileProtection])
    }

    static func clearBackground() {
        try? FileManager.default.removeItem(at: backgroundURL)
    }

    static func loadAvatar(cardKey: String) -> UIImage? {
        if let data = try? Data(contentsOf: avatarURL(cardKey: cardKey)), let img = UIImage(data: data) { return img }
        if cardKey != "default", let data = try? Data(contentsOf: avatarURL(cardKey: "default")), let img = UIImage(data: data) { return img }
        return nil
    }

    static func saveAvatar(_ jpeg: Data, cardKey: String) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try jpeg.write(to: avatarURL(cardKey: cardKey), options: [.atomic, .completeFileProtection])
    }

    static func clearAvatar(cardKey: String) {
        try? FileManager.default.removeItem(at: avatarURL(cardKey: cardKey))
    }
}

/// Streaming sentence segmenter for iOS native single-person voice calls.
/// Supports both JSON-enveloped (`{"reply":"..."}` / `"speech_ja"`) and plain-text SSE streams,
/// applies `SpokenDialogue` narration/tag stripping, eagerly flushes the first short sentence
/// (on `。！？!?…\n`, clause break ≥ 10 chars, or 18-char safe breakpoint), and buffers
/// subsequent sentences at natural 32–48 char boundaries.
struct VoiceCallStreamChunker {
    let filter: SpeechSymbolFilter
    let targetLanguage: String
    let strictCall: Bool
    let firstHardLimit: Int
    let nextClauseLimit: Int
    let nextHardLimit: Int

    private static let replyFieldRegex = try? NSRegularExpression(pattern: #""reply"\s*:\s*""#)
    private static let speechZhFieldRegex = try? NSRegularExpression(pattern: #""speech_zh"\s*:\s*""#)
    private static let speechJaFieldRegex = try? NSRegularExpression(pattern: #""speech_ja"\s*:\s*""#)
    private static let fencePrefixRegex = try? NSRegularExpression(pattern: #"^`{1,3}(?:json)?\s*\{"#, options: .caseInsensitive)
    private static let partialFenceRegex = try? NSRegularExpression(pattern: #"^`{1,3}(?:j(?:s(?:o(?:n)?)?)?)?\s*$"#, options: .caseInsensitive)

    private var rawAll = ""
    private var jsonMode: Bool? = nil
    private var jsonValueStartUTF16: Int? = nil
    private var jsonValueClosed = false
    private var jsonExtractedCount = 0
    private var rawPending = ""
    private(set) var emittedFirstSentence = false
    private(set) var emittedCount = 0
    private(set) var detectedEmotion: SpeechEmotion = .neutral
    private(set) var visibleSoFar = ""

    init(
        filter: SpeechSymbolFilter = .defaultCall,
        targetLanguage: String = "zh",
        strictCall: Bool = true,
        firstHardLimit: Int = 18,
        nextClauseLimit: Int = 32,
        nextHardLimit: Int = 48
    ) {
        self.filter = filter
        self.targetLanguage = targetLanguage
        self.strictCall = strictCall
        self.firstHardLimit = max(8, firstHardLimit)
        self.nextClauseLimit = max(16, nextClauseLimit)
        self.nextHardLimit = max(self.nextClauseLimit, nextHardLimit)
    }

    mutating func push(_ delta: String) -> [String] {
        guard !delta.isEmpty else { return [] }
        rawAll.append(delta)
        let newVisible = extractNewVisibleDelta(delta)
        guard !newVisible.isEmpty else { return [] }
        visibleSoFar.append(newVisible)
        rawPending.append(newVisible)
        return drainReadySentences(flushAll: false)
    }

    mutating func finish() -> [String] {
        if jsonMode == nil && !rawAll.isEmpty {
            jsonMode = false
            if targetLanguage != "ja" {
                visibleSoFar.append(rawAll)
                rawPending.append(rawAll)
            }
        }
        return drainReadySentences(flushAll: true)
    }

    private mutating func extractNewVisibleDelta(_ delta: String) -> String {
        if jsonMode == nil {
            let trimmed = rawAll.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty else { return "" }
            let range = NSRange(trimmed.startIndex..., in: trimmed)
            if trimmed.hasPrefix("{") || Self.fencePrefixRegex?.firstMatch(in: trimmed, range: range) != nil {
                jsonMode = true
            } else if trimmed.hasPrefix("`"), trimmed.count <= 16, Self.partialFenceRegex?.firstMatch(in: trimmed, range: range) != nil {
                return ""
            } else {
                jsonMode = false
                return targetLanguage == "ja" ? "" : rawAll
            }
        }
        if jsonMode == false {
            return targetLanguage == "ja" ? "" : delta
        }
        guard !jsonValueClosed else { return "" }
        if jsonValueStartUTF16 == nil {
            let fullRange = NSRange(rawAll.startIndex..., in: rawAll)
            let candidates: [NSRegularExpression?] = targetLanguage == "ja"
                ? [Self.speechJaFieldRegex]
                : [Self.replyFieldRegex, Self.speechZhFieldRegex]
            var earliestEnd: Int? = nil
            for regex in candidates.compactMap({ $0 }) {
                if let m = regex.firstMatch(in: rawAll, range: fullRange) {
                    let endLoc = m.range.location + m.range.length
                    if earliestEnd == nil || endLoc < earliestEnd! { earliestEnd = endLoc }
                }
            }
            guard let startUTF16 = earliestEnd else { return "" }
            jsonValueStartUTF16 = startUTF16
        }
        guard let startUTF16 = jsonValueStartUTF16,
              let utf16Index = rawAll.utf16.index(rawAll.utf16.startIndex, offsetBy: startUTF16, limitedBy: rawAll.utf16.endIndex),
              let startIndex = String.Index(utf16Index, within: rawAll) else { return "" }
        let decoded = decodeJsonString(from: startIndex)
        guard decoded.count > jsonExtractedCount else { return "" }
        let slice = String(decoded.dropFirst(jsonExtractedCount))
        jsonExtractedCount = decoded.count
        return slice
    }

    private mutating func decodeJsonString(from start: String.Index) -> String {
        var out = ""
        var idx = start
        while idx < rawAll.endIndex {
            let ch = rawAll[idx]
            if ch == "\\" {
                let nextIdx = rawAll.index(after: idx)
                guard nextIdx < rawAll.endIndex else { break }
                let esc = rawAll[nextIdx]
                switch esc {
                case "n": out.append("\n"); idx = rawAll.index(after: nextIdx)
                case "r": idx = rawAll.index(after: nextIdx)
                case "t": out.append(" "); idx = rawAll.index(after: nextIdx)
                case "\"", "\\", "/": out.append(esc); idx = rawAll.index(after: nextIdx)
                case "u":
                    let hexStart = rawAll.index(after: nextIdx)
                    guard let hexEnd = rawAll.index(hexStart, offsetBy: 4, limitedBy: rawAll.endIndex) else { return out }
                    if let code = UInt32(String(rawAll[hexStart..<hexEnd]), radix: 16), let scalar = UnicodeScalar(code) {
                        out.append(Character(scalar))
                    }
                    idx = hexEnd
                default:
                    out.append(esc)
                    idx = rawAll.index(after: nextIdx)
                }
                continue
            }
            if ch == "\"" {
                jsonValueClosed = true
                break
            }
            out.append(ch)
            idx = rawAll.index(after: idx)
        }
        return out
    }

    private static func matchesClose(_ item: Character, _ expected: Character) -> Bool {
        if item == expected { return true }
        return (expected == "）" && item == ")") || (expected == ")" && item == "）")
    }

    private mutating func cleanAndRecord(_ segment: String) -> String {
        let parsed = SpokenDialogue.extractTags(segment)
        if parsed.emotion != .neutral && detectedEmotion == .neutral {
            detectedEmotion = parsed.emotion
        }
        return SpokenDialogue.dialogue(parsed.cleanText, filter: filter, strictCall: strictCall)
    }

    private mutating func drainReadySentences(flushAll: Bool) -> [String] {
        var ready: [String] = []
        if flushAll {
            guard !rawPending.isEmpty else { return [] }
            let cleaned = cleanAndRecord(rawPending)
            rawPending.removeAll(keepingCapacity: false)
            guard SpeechPreferences.hasSpeech(cleaned) else { return [] }
            if cleaned.count <= nextHardLimit {
                emittedFirstSentence = true
                emittedCount += 1
                return [cleaned]
            }
            var parts: [String] = []
            var buf = ""
            for ch in cleaned {
                buf.append(ch)
                let limit = (!emittedFirstSentence && parts.isEmpty) ? firstHardLimit : nextHardLimit
                let clause = (!emittedFirstSentence && parts.isEmpty) ? 10 : nextClauseLimit
                if "。！？!?…\n".contains(ch) || buf.count >= limit || (buf.count >= clause && "，、,；;".contains(ch)) {
                    if SpeechPreferences.hasSpeech(buf) { parts.append(buf) }
                    buf = ""
                }
            }
            if SpeechPreferences.hasSpeech(buf) { parts.append(buf) }
            if !parts.isEmpty {
                emittedFirstSentence = true
                emittedCount += parts.count
            }
            return parts
        }

        let holdParen = strictCall || filter.skipParentheses
        let holdBold = strictCall || filter.skipBoldBrackets
        let holdStar = strictCall || filter.skipAsterisks
        while !rawPending.isEmpty {
            var cutEnd: String.Index? = nil
            var stack: [Character] = []
            var openLen = 0
            var inAsterisk = false
            var asteriskLen = 0
            var spokenCount = 0
            var idx = rawPending.startIndex

            while idx < rawPending.endIndex {
                let ch = rawPending[idx]
                let nextIdx = rawPending.index(after: idx)
                if !stack.isEmpty {
                    openLen += 1
                    if ch == "[" { stack.append("]") }
                    else if holdParen && (ch == "（" || ch == "(") { stack.append(ch == "（" ? "）" : ")") }
                    else if holdBold && ch == "【" { stack.append("】") }
                    else if let top = stack.last, Self.matchesClose(ch, top) {
                        stack.removeLast()
                        if stack.isEmpty { openLen = 0 }
                    } else if openLen > 120 {
                        stack.removeAll(); openLen = 0
                    }
                    idx = nextIdx
                    continue
                }
                if inAsterisk {
                    if ch == "*" {
                        if asteriskLen == 0 && !filter.skipDoubleAsterisks {
                            inAsterisk = false
                        } else {
                            inAsterisk = false; asteriskLen = 0
                        }
                    } else {
                        asteriskLen += 1
                        if asteriskLen > 120 { inAsterisk = false; asteriskLen = 0 }
                    }
                    idx = nextIdx
                    continue
                }
                if ch == "[" { stack.append("]"); openLen = 0; idx = nextIdx; continue }
                if holdParen && (ch == "（" || ch == "(") { stack.append(ch == "（" ? "）" : ")"); openLen = 0; idx = nextIdx; continue }
                if holdBold && ch == "【" { stack.append("】"); openLen = 0; idx = nextIdx; continue }
                if holdStar && ch == "*" { inAsterisk = true; asteriskLen = 0; idx = nextIdx; continue }

                if ch.isLetter || ch.isNumber { spokenCount += 1 }
                if spokenCount > 0 && "。！？!?…\n".contains(ch) {
                    var end = nextIdx
                    while end < rawPending.endIndex && "。！？!?…”」』\"'".contains(rawPending[end]) {
                        end = rawPending.index(after: end)
                    }
                    cutEnd = end
                    break
                }
                if !emittedFirstSentence {
                    if spokenCount >= 10 && "，、,；;".contains(ch) {
                        cutEnd = nextIdx
                        break
                    }
                    if spokenCount >= firstHardLimit {
                        let midAsciiWord = ch.isASCII && (ch.isLetter || ch.isNumber) && spokenCount < firstHardLimit + 6
                        if !midAsciiWord {
                            cutEnd = nextIdx
                            break
                        }
                    }
                } else {
                    if spokenCount >= nextClauseLimit && "，、,；;".contains(ch) {
                        cutEnd = nextIdx
                        break
                    }
                    if spokenCount >= nextHardLimit {
                        let midAsciiWord = ch.isASCII && (ch.isLetter || ch.isNumber) && spokenCount < nextHardLimit + 6
                        if !midAsciiWord {
                            cutEnd = nextIdx
                            break
                        }
                    }
                }
                idx = nextIdx
            }

            guard let end = cutEnd else { break }
            let segment = String(rawPending[..<end])
            rawPending.removeSubrange(rawPending.startIndex..<end)
            let cleaned = cleanAndRecord(segment)
            if SpeechPreferences.hasSpeech(cleaned) {
                ready.append(cleaned)
                emittedFirstSentence = true
                emittedCount += 1
            }
        }
        return ready
    }
}

@MainActor private final class VoiceCallStreamingState {
    var chunker: VoiceCallStreamChunker
    var startedStreamingTTS = false
    var streamingAttempted = false
    var playbackBlockedByBluetooth = false
    var streamedSpokenParts: [String] = []
    init(filter: SpeechSymbolFilter, targetLanguage: String) {
        self.chunker = VoiceCallStreamChunker(filter: filter, targetLanguage: targetLanguage)
    }
}

@MainActor final class VoiceCallManager: ObservableObject {
    @Published private(set) var active = false
    @Published private(set) var mode: VoiceCallMode = .fullPhone
    @Published private(set) var characterName = "伙伴"
    @Published private(set) var cardID: UUID? = nil
    @Published private(set) var conversationID: String? = nil
    @Published private(set) var phase = ""
    @Published private(set) var elapsedSeconds = 0
    @Published private(set) var lastUserText = ""
    @Published private(set) var lastReplyText = ""
    @Published private(set) var liveTranscript = ""
    @Published private(set) var muted = false
    @Published private(set) var busy = false
    @Published private(set) var bluetoothConnected = false
    @Published private(set) var routeLabel = "扬声器"
    @Published var errorMessage: String? = nil
    @Published var showingThemeSheet = false
    @Published var theme: VoiceCallTheme = VoiceCallTheme.load() {
        didSet {
            if theme.bluetoothOnly && theme.speakerphone {
                theme.speakerphone = false
                return
            }
            theme.save()
            guard active else { return }
            let audioChanged = oldValue.speakerphone != theme.speakerphone || oldValue.bluetoothOnly != theme.bluetoothOnly
            if audioChanged {
                senses.configureCallAudio(speakerphone: theme.speakerphone, bluetoothOnly: theme.bluetoothOnly, keepSessionActive: mode == .fullPhone)
                refreshAudioRoute()
                if theme.bluetoothOnly && !bluetoothConnected {
                    abortBluetoothTurn(phase: "未连接蓝牙耳机，已防外放")
                }
            }
            if oldValue.preferEnhancedRecognition != theme.preferEnhancedRecognition || oldValue.silenceSeconds != theme.silenceSeconds {
                senses.updateRecognitionOptions(
                    preferEnhanced: theme.isEnhancedRecognitionEnabled,
                    silenceSeconds: theme.effectiveSilenceSeconds,
                    contextualStrings: buildContextualStrings()
                )
            }
        }
    }
    @Published private(set) var backgroundImage: UIImage? = VoiceCallMediaStore.loadBackground()
    @Published private(set) var avatarImage: UIImage? = nil

    let senses = CompanionSenses()
    let camera = RearCamera()

    private weak var store: LocalStore?
    private weak var speech: CompanionSpeech?
    private var actionsProvider: (() -> [String])?
    private var onHomeAction: ((DialogueActionEvent) -> Void)?
    private var onHomeEmotion: ((SpeechEmotion) -> Void)?
    private var onChatTurn: ((UUID, String, UUID, String, String?, String?, String?) -> Void)?
    private struct ActivePlayback { let messageID: UUID; let cardID: UUID?; let originalText: String; let startedAt: Date; let estimatedTotal: Double }
    private var activePlayback: ActivePlayback?
    private var callTurnSnippets: [String] = []
    private var utteranceSub: AnyCancellable?
    private var sensesStatusSub: AnyCancellable?
    private var liveTranscriptSub: AnyCancellable?
    private let observerBag = NotificationObserverBag()
    private let timerBag = MainThreadTimerBag()
    private var startedAt: Date?
    private var turnTask: Task<Void, Never>?
    private var callTicket = UUID()
    private var keepAlivePlayer: AVAudioPlayer?
    private var cachedMainKey: String?
    private var cachedTTSKey: String?
    private var cachedASRKey: String?
    private let sessionBag = URLSessionInvalidationBag()

    private func activeCallSession() -> URLSession {
        if let existing = sessionBag.current() {
            return existing
        }
        let created = APIClient.makeSession(timeout: 120)
        sessionBag.replace(created)
        return created
    }

    var usesRemoteASR: Bool { store?.archive.settings.services?.asr.enabled == true }

    init() {
        utteranceSub = senses.$utterance.compactMap { $0 }.sink { [weak self] event in
            Task { @MainActor [weak self] in self?.handleRecognizedSpeech(event.text) }
        }
        sensesStatusSub = senses.$status.sink { [weak self] text in
            guard let self = self, self.active, !self.busy, !text.isEmpty else { return }
            self.phase = text
        }
        liveTranscriptSub = senses.$liveTranscript.sink { [weak self] text in
            guard let self = self else { return }
            self.liveTranscript = text
        }
        let routeObs = NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in self?.refreshAudioRoute() }
        }
        observerBag.add(routeObs)
        refreshAudioRoute()
    }

    private func buildContextualStrings() -> [String] {
        var terms: [String] = []
        func add(_ raw: String?) {
            let v = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !v.isEmpty && v.count <= 24 && !terms.contains(v) { terms.append(v) }
        }
        add(characterName)
        if let personas = store?.archive.settings.personas {
            add(personas.userName)
            if let cardID = cardID, let card = personas.cards.first(where: { $0.id == cardID }) {
                add(card.name)
                add(card.title)
                add(card.userName)
            }
            for card in personas.cards.prefix(20) { add(card.name) }
        }
        return Array(terms.prefix(32))
    }

    func commitCurrentSpeechNow() {
        guard active, !busy else { return }
        senses.commitNow()
    }

    deinit {
        timerBag.invalidate()
        observerBag.removeAll()
        sessionBag.invalidateAndCancel()
    }

    var currentCardKey: String { cardID?.uuidString ?? "default" }

    var formattedDuration: String {
        let m = elapsedSeconds / 60
        let s = elapsedSeconds % 60
        return String(format: "%02d:%02d", m, s)
    }

    private func startSilentKeepAlive() {
        guard mode == .fullPhone, active, keepAlivePlayer == nil else { return }
        let silence = SpeechWAV.encode([Float](repeating: 0, count: 8000), rate: 8000, leadSilenceMs: 0)
        if let p = try? AVAudioPlayer(data: silence) {
            p.numberOfLoops = -1
            p.volume = 0.0
            p.prepareToPlay()
            p.play()
            keepAlivePlayer = p
        }
    }

    private func stopSilentKeepAlive() {
        keepAlivePlayer?.stop()
        keepAlivePlayer = nil
    }

    private func abortBluetoothTurn(phase reason: String, onlyIfBusy: Bool = false) {
        callTicket = UUID()
        turnTask?.cancel()
        turnTask = nil
        stopSilentKeepAlive()
        activePlayback = nil
        speech?.stop()
        if busy {
            busy = false
            phase = reason
            if !muted {
                senses.resumeAfterPlayback()
            }
        } else if !onlyIfBusy {
            phase = reason
        }
    }

    func refreshAudioRoute() {
        let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
        let bt = outputs.first { [.bluetoothHFP, .bluetoothA2DP, .bluetoothLE, .headphones, .usbAudio, .carAudio].contains($0.portType) }
        let wasConnected = bluetoothConnected
        bluetoothConnected = bt != nil
        if let bt = bt {
            routeLabel = "蓝牙/耳机 · \(bt.portName)"
        } else if theme.bluetoothOnly {
            routeLabel = "未连蓝牙（已防外放）"
            // Enforce anti-speakerphone guard IMMEDIATELY if headphones disconnect mid-playback!
            if active && (wasConnected || speech?.busy == true) {
                abortBluetoothTurn(phase: "耳机已断开，已立即防外放", onlyIfBusy: true)
            }
        } else {
            routeLabel = theme.speakerphone ? "免提扬声器" : "听筒"
        }
    }

    func reloadMedia() {
        backgroundImage = VoiceCallMediaStore.loadBackground()
        avatarImage = VoiceCallMediaStore.loadAvatar(cardKey: currentCardKey)
    }

    func start(
        mode: VoiceCallMode,
        store: LocalStore,
        speech: CompanionSpeech,
        cardID: UUID? = nil,
        characterName: String? = nil,
        conversationID: String? = nil,
        actionsProvider: (() -> [String])? = nil,
        onHomeAction: ((DialogueActionEvent) -> Void)? = nil,
        onHomeEmotion: ((SpeechEmotion) -> Void)? = nil,
        onChatTurn: ((UUID, String, UUID, String, String?, String?, String?) -> Void)? = nil
    ) {
        if active { hangUp() }
        guard !store.archive.settings.endpoint.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              !store.archive.settings.model.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            store.error = "请先在设置中配置对话模型 API，再发起语音通话。"
            return
        }
        self.store = store
        self.speech = speech
        self.mode = mode
        self.cardID = cardID ?? store.currentCard?.id
        self.characterName = (characterName?.isEmpty == false ? characterName! : nil) ?? store.currentCard?.name ?? "伙伴"
        self.conversationID = conversationID
        self.actionsProvider = actionsProvider
        self.onHomeAction = onHomeAction
        self.onHomeEmotion = onHomeEmotion
        self.onChatTurn = onChatTurn
        self.activePlayback = nil
        self.callTurnSnippets = []
        self.callTicket = UUID()
        self.sessionBag.replace(APIClient.makeSession(timeout: 120))
        // Cache unlocked credentials in RAM strictly for active .fullPhone call lifetime so lock-screen
        // turns do not fail with errSecInteractionNotAllowed after 10s of screen lock; wiped in hangUp().
        if mode == .fullPhone {
            cachedMainKey = try? store.mainKey()
            if let tts = store.archive.settings.services?.tts, tts.enabled {
                cachedTTSKey = try? ServiceClient.readKey(.tts, tts)
            }
            if let asr = store.archive.settings.services?.asr, asr.enabled {
                cachedASRKey = try? ServiceClient.readKey(.asr, asr)
            }
        } else {
            cachedMainKey = nil; cachedTTSKey = nil; cachedASRKey = nil
        }
        self.active = true
        self.muted = false
        self.busy = false
        self.errorMessage = nil
        self.lastUserText = ""
        self.lastReplyText = ""
        self.startedAt = Date()
        self.elapsedSeconds = 0
        self.phase = "正在接通，准备聆听…"
        reloadMedia()
        refreshAudioRoute()

        speech.stop()
        speech.setVoiceCallActive(true, keepAliveInBackground: mode == .fullPhone)
        speech.prewarm(preferences: store.archive.settings.speech ?? SpeechPreferences(), inCall: true)
        timerBag.invalidate()
        let nextTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] t in
            guard let self else {
                t.invalidate()
                return
            }
            MainActor.assumeIsolated {
                guard self.active, let start = self.startedAt else {
                    t.invalidate()
                    return
                }
                self.elapsedSeconds = max(0, Int(Date().timeIntervalSince(start)))
                self.refreshAudioRoute()
            }
        }
        timerBag.replace(nextTimer)
        senses.startVoice(
            remote: store.archive.settings.services?.asr,
            speakerphone: theme.speakerphone,
            bluetoothOnly: theme.bluetoothOnly,
            keepSessionActive: mode == .fullPhone,
            preferEnhancedRecognition: theme.isEnhancedRecognitionEnabled,
            silenceSeconds: theme.effectiveSilenceSeconds,
            contextualStrings: buildContextualStrings(),
            remoteKeyOverride: cachedASRKey
        )
    }

    func hangUp() {
        if active, elapsedSeconds >= 3 {
            DailyInteractionTracker.shared.recordCall(cardID: cardID, characterName: characterName, seconds: elapsedSeconds)
            if !callTurnSnippets.isEmpty {
                let summary = "通话(\(elapsedSeconds / 60)分\(elapsedSeconds % 60)秒)：" + callTurnSnippets.suffix(3).joined(separator: "；")
                let pid = cardID?.uuidString ?? store?.currentCard?.id.uuidString ?? "default"
                UnifiedMemoryIndex.shared.enqueueUpsert(id: "call:\(UUID().uuidString)", personaID: pid, scope: "private", source: "call", content: summary, importance: 1.2)
            }
        }
        callTurnSnippets = []
        callTicket = UUID()
        sessionBag.invalidateAndCancel()
        stopSilentKeepAlive()
        cachedMainKey = nil; cachedTTSKey = nil; cachedASRKey = nil
        turnTask?.cancel()
        turnTask = nil
        timerBag.invalidate()
        active = false
        busy = false
        muted = false
        phase = ""
        errorMessage = nil
        senses.stop()
        speech?.setVoiceCallActive(false, keepAliveInBackground: false)
        speech?.stop()
        camera.stop()
        onHomeAction = nil
        onHomeEmotion = nil
        onChatTurn = nil
        actionsProvider = nil
        activePlayback = nil
    }

    func toggleMute() {
        guard active else { return }
        muted.toggle()
        if muted {
            senses.prepareReply()
            phase = "已静音麦克风"
        } else if !busy {
            phase = "正在聆听…"
            senses.startVoice(
                remote: store?.archive.settings.services?.asr,
                speakerphone: theme.speakerphone,
                bluetoothOnly: theme.bluetoothOnly,
                keepSessionActive: mode == .fullPhone,
                preferEnhancedRecognition: theme.isEnhancedRecognitionEnabled,
                silenceSeconds: theme.effectiveSilenceSeconds,
                contextualStrings: buildContextualStrings(),
                remoteKeyOverride: cachedASRKey
            )
        }
    }

    func toggleSpeakerphone() {
        theme.speakerphone.toggle()
        if theme.speakerphone && theme.bluetoothOnly {
            theme.bluetoothOnly = false
        }
        refreshAudioRoute()
    }

    func toggleBluetoothOnly() {
        theme.bluetoothOnly.toggle()
        if theme.bluetoothOnly {
            theme.speakerphone = false
            if !CompanionSpeech.isBluetoothOrHeadphonesConnected() {
                speech?.stop()
                phase = "未连接蓝牙耳机，已防外放"
            }
        }
        refreshAudioRoute()
    }

    func toggleVideo() {
        guard active, mode == .fullPhone else { return }
        camera.toggle()
    }

    static func truncateSpoken(_ text: String, elapsed: TimeInterval, total: TimeInterval) -> String? {
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return nil }
        let e = max(0, elapsed.isFinite ? elapsed : 0), t = total.isFinite ? total : 0
        if t > 0.05 && e / t >= 0.98 { return nil }
        let chars = Array(clean), ratio = t > 0.05 ? min(1.0, e / t) : 0.0
        let keep = e <= 0.02 ? 0 : max(1, min(chars.count - 1, Int((Double(chars.count) * ratio).rounded())))
        return String(chars.prefix(keep)) + "[被打断]"
    }
    private func commitBargeInTruncation() {
        guard let pb = activePlayback else { return }; activePlayback = nil
        let p: (elapsed: TimeInterval, total: TimeInterval) = speech?.playbackProgress ?? (elapsed: 0, total: 0), started = speech?.playbackStarted?.messageID == pb.messageID
        let e = p.total > 0.05 ? p.elapsed : (started ? Date().timeIntervalSince(pb.startedAt) : 0)
        guard let cut = Self.truncateSpoken(pb.originalText, elapsed: e, total: p.total > 0.05 ? p.total : pb.estimatedTotal) else { return }
        store?.updateVoiceCallMessage(cardID: pb.cardID, messageID: pb.messageID, content: cut); lastReplyText = cut
    }

    func interruptAndListen() {
        guard active else { return }
        commitBargeInTruncation()
        // Rotate ticket so any cancelled prior turn / speech callback can NEVER clobber the new turn!
        callTicket = UUID()
        stopSilentKeepAlive()
        turnTask?.cancel()
        turnTask = nil
        busy = false
        speech?.stop()
        muted = false
        phase = "正在聆听…"
        senses.startVoice(
            remote: store?.archive.settings.services?.asr,
            speakerphone: theme.speakerphone,
            bluetoothOnly: theme.bluetoothOnly,
            keepSessionActive: mode == .fullPhone,
            preferEnhancedRecognition: theme.isEnhancedRecognitionEnabled,
            silenceSeconds: theme.effectiveSilenceSeconds,
            contextualStrings: buildContextualStrings(),
            remoteKeyOverride: cachedASRKey
        )
    }

    func handleScenePhase(_ scenePhase: ScenePhase) {
        guard active else { return }
        if scenePhase == .background {
            if mode == .inAppLite {
                hangUp()
            } else {
                // Full phone mode stays alive in background / lock screen via audio background mode.
                if camera.enabled { camera.stop() }
                if busy { startSilentKeepAlive() }
            }
        } else if scenePhase == .active {
            stopSilentKeepAlive()
            refreshAudioRoute()
        }
    }

    private func handleRecognizedSpeech(_ rawText: String) {
        let spoken = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard active, !muted, !spoken.isEmpty, let store = store, let speech = speech else { return }
        if busy {
            guard activePlayback != nil else { return }
            commitBargeInTruncation()
            callTicket = UUID(); stopSilentKeepAlive(); turnTask?.cancel(); turnTask = nil; speech.stop(); busy = false
        }
        let ticket = callTicket
        busy = true
        lastUserText = spoken
        errorMessage = nil
        senses.prepareReply()
        if mode == .fullPhone { startSilentKeepAlive() }
        phase = "对方正在思考…"

        turnTask = Task { @MainActor [weak self] in
            guard let self = self else { return }
            do {
                var settings = store.archive.settings
                if var personas = settings.personas, !personas.cards.isEmpty {
                    let validIDs = Set(personas.cards.map(\.id))
                    personas.modelBindings = personas.modelBindings.filter { PersonaLibrary.validModelKey($0.key) && validIDs.contains($0.value) }
                    if let cardID = self.cardID, validIDs.contains(cardID) {
                        personas.defaultCardID = cardID
                        personas.modelBindings["native"] = cardID
                    } else if personas.defaultCardID == nil || !validIDs.contains(personas.defaultCardID!) {
                        personas.defaultCardID = personas.cards.first?.id
                    }
                    settings.personas = personas
                }
                let actions = self.actionsProvider?() ?? []
                let speechPrefs = settings.speech ?? SpeechPreferences()
                var context = CompanionContext(
                    modelKey: "native",
                    modelName: self.characterName,
                    mode: self.mode == .fullPhone ? "实时语音通话" : "App 内实时轻通话",
                    origin: "实时语音通话",
                    speechLanguage: speechPrefs.language,
                    mood: store.mood.summary,
                    isVoiceCall: true
                )
                let frame = self.camera.enabled ? (try? await self.camera.frame()) : nil
                if frame != nil { context.imageSources = ["后置实时镜头画面"] }
                settings.runtimeContext = context

                let requestSettings = settings
                let historySlice = store.voiceCallHistory(for: self.cardID)
                let userMessage = Message(role: "user", content: spoken)
                let assistantMessageID = UUID()
                let key = (try? store.mainKey()) ?? self.cachedMainKey ?? ""
                let streamState = VoiceCallStreamingState(filter: speechPrefs.effectiveFilter, targetLanguage: speechPrefs.language)
                let callPrefs: SpeechPreferences = {
                    var p = speechPrefs
                    p.enabled = true
                    return p
                }()

                let onPlaybackDone: (Bool) -> Void = { [weak self] success in
                    Task { @MainActor [weak self] in
                        guard let self = self, self.active, self.callTicket == ticket else { return }
                        if self.activePlayback?.messageID == assistantMessageID { self.activePlayback = nil }
                        self.busy = false
                        if !success, let err = self.speech?.error, !err.isEmpty {
                            self.errorMessage = err
                        }
                        if !self.muted {
                            self.phase = "正在聆听…"
                            self.senses.resumeAfterPlayback()
                        }
                    }
                }

                let feedSentence: @MainActor (String) -> Void = { sentence in
                    guard self.active, self.callTicket == ticket, !streamState.playbackBlockedByBluetooth else { return }
                    if !streamState.startedStreamingTTS {
                        self.refreshAudioRoute()
                        if self.theme.bluetoothOnly && !CompanionSpeech.isBluetoothOrHeadphonesConnected() {
                            streamState.playbackBlockedByBluetooth = true
                            self.stopSilentKeepAlive()
                            self.phase = "未连接蓝牙耳机，已拦截外放（可点文字查看）"
                            return
                        }
                        if !streamState.startedStreamingTTS && streamState.streamingAttempted { return }
                        streamState.streamingAttempted = true
                        self.senses.preparePlayback()
                        self.stopSilentKeepAlive()
                        self.phase = "对方正在说话…"
                        let began = speech.beginStreamingSpeak(
                            messageID: assistantMessageID,
                            preferences: callPrefs,
                            remote: requestSettings.services?.tts,
                            remoteKeyOverride: self.cachedTTSKey,
                            inCall: true,
                            speakerphone: self.theme.speakerphone,
                            bluetoothOnly: self.theme.bluetoothOnly,
                            emotion: streamState.chunker.detectedEmotion,
                            completion: onPlaybackDone
                        )
                        guard began else { return }
                        self.activePlayback = ActivePlayback(
                            messageID: assistantMessageID,
                            cardID: self.cardID,
                            originalText: sentence,
                            startedAt: Date(),
                            estimatedTotal: max(0.8, Double(sentence.count) / 4.8)
                        )
                        streamState.startedStreamingTTS = true
                    }
                    streamState.streamedSpokenParts.append(sentence)
                    let joinedSpoken = streamState.streamedSpokenParts.joined()
                    if let pb = self.activePlayback, pb.messageID == assistantMessageID {
                        self.activePlayback = ActivePlayback(
                            messageID: pb.messageID,
                            cardID: pb.cardID,
                            originalText: joinedSpoken,
                            startedAt: pb.startedAt,
                            estimatedTotal: max(0.8, Double(joinedSpoken.count) / 4.8)
                        )
                    }
                    speech.enqueueStreamingSentence(sentence)
                }

                let streamed = try await APIClient.streamReply(
                    settings: requestSettings,
                    key: key,
                    history: historySlice + [userMessage],
                    memories: store.voiceCallMemories(for: self.cardID),
                    actions: actions,
                    image: frame,
                    session: self.activeCallSession()
                ) { delta in
                    guard self.active, self.callTicket == ticket else { return }
                    let readySentences = streamState.chunker.push(delta)
                    let liveClean = SpokenDialogue.extractTags(streamState.chunker.visibleSoFar).cleanText
                    if !liveClean.isEmpty { self.lastReplyText = liveClean }
                    for sentence in readySentences {
                        feedSentence(sentence)
                    }
                }
                try Task.checkCancellation()
                guard self.active, self.callTicket == ticket else { return }

                for tail in streamState.chunker.finish() {
                    feedSentence(tail)
                }

                var finalReply = streamed.reply
                if !streamState.startedStreamingTTS && (streamed.needsJapanese || streamed.needsBody) {
                    finalReply = try await APIClient.supplementReply(
                        primary: streamed.reply,
                        settings: requestSettings,
                        key: key,
                        userTurn: spoken,
                        actions: actions,
                        needsBody: streamed.needsBody,
                        needsJapanese: streamed.needsJapanese,
                        session: self.activeCallSession()
                    )
                    try Task.checkCancellation()
                    guard self.active, self.callTicket == ticket else { return }
                }

                let assistantMessage = Message(
                    id: assistantMessageID,
                    role: "assistant",
                    content: finalReply.text,
                    spokenJapanese: finalReply.spokenJapanese,
                    spokenChinese: finalReply.spokenChinese,
                    sources: finalReply.sources.isEmpty ? nil : finalReply.sources
                )
                store.appendVoiceCallTurn(cardID: self.cardID, user: userMessage, assistant: assistantMessage)
                self.callTurnSnippets.append("\(String(spoken.prefix(60)))→\(String(assistantMessage.displayContent.prefix(80)))")
                if self.callTurnSnippets.count > 6 { self.callTurnSnippets.removeFirst() }
                self.lastReplyText = assistantMessage.displayContent
                if let action = finalReply.action {
                    self.onHomeAction?(DialogueActionEvent(action: action, motion: finalReply.motion))
                } else if finalReply.emotion != .neutral {
                    self.onHomeEmotion?(finalReply.emotion)
                }
                self.onChatTurn?(
                    userMessage.id,
                    userMessage.content,
                    assistantMessage.id,
                    assistantMessage.displayContent,
                    assistantMessage.resolvedSpokenChinese,
                    assistantMessage.resolvedSpokenJapanese,
                    finalReply.action
                )

                if streamState.startedStreamingTTS {
                    if let pb = self.activePlayback, pb.messageID == assistantMessageID {
                        self.activePlayback = ActivePlayback(
                            messageID: pb.messageID,
                            cardID: pb.cardID,
                            originalText: assistantMessage.displayContent,
                            startedAt: pb.startedAt,
                            estimatedTotal: max(0.8, Double(assistantMessage.displayContent.count) / 4.8)
                        )
                    }
                    // If body action decision was missing in streaming reply, resolve it asynchronously
                    // AFTER streaming finishes without ever blocking already-playing Chinese speech!
                    if streamed.needsBody {
                        let suppPrimary = finalReply
                        let suppSession = self.activeCallSession()
                        Task { @MainActor [weak self] in
                            guard let self = self, self.active, self.callTicket == ticket else { return }
                            if let patched = try? await APIClient.supplementReply(
                                primary: suppPrimary, settings: requestSettings, key: key,
                                userTurn: spoken, actions: actions,
                                needsBody: true, needsJapanese: false, session: suppSession
                            ), self.active, self.callTicket == ticket {
                                if let action = patched.action {
                                    self.onHomeAction?(DialogueActionEvent(action: action, motion: patched.motion))
                                }
                            }
                        }
                    }
                    speech.finishStreamingSpeak()
                    return
                }

                self.refreshAudioRoute()
                if streamState.playbackBlockedByBluetooth || (self.theme.bluetoothOnly && !CompanionSpeech.isBluetoothOrHeadphonesConnected()) {
                    self.stopSilentKeepAlive()
                    self.phase = "未连接蓝牙耳机，已拦截外放（可点文字查看）"
                    self.busy = false
                    if !self.muted {
                        self.senses.resumeAfterPlayback()
                    }
                    return
                }

                self.senses.preparePlayback()
                self.stopSilentKeepAlive()
                self.phase = "对方正在说话…"
                self.activePlayback = ActivePlayback(messageID: assistantMessage.id, cardID: self.cardID, originalText: assistantMessage.displayContent, startedAt: Date(), estimatedTotal: max(0.8, Double(assistantMessage.displayContent.count) / 4.8))
                speech.speak(
                    assistantMessage,
                    preferences: callPrefs,
                    remote: requestSettings.services?.tts,
                    inCall: true,
                    speakerphone: self.theme.speakerphone,
                    bluetoothOnly: self.theme.bluetoothOnly,
                    emotion: finalReply.emotion,
                    completion: onPlaybackDone
                )
            } catch is CancellationError {
                guard self.callTicket == ticket else { return }
                speech.stop()
                self.stopSilentKeepAlive()
                self.busy = false
            } catch {
                guard self.active, self.callTicket == ticket else { return }
                speech.stop()
                self.stopSilentKeepAlive()
                self.busy = false
                self.errorMessage = error.localizedDescription
                self.phase = "本轮回复失败，可继续说话重试"
                if !self.muted {
                    self.senses.startVoice(
                        remote: store.archive.settings.services?.asr,
                        speakerphone: self.theme.speakerphone,
                        bluetoothOnly: self.theme.bluetoothOnly,
                        keepSessionActive: self.mode == .fullPhone,
                        preferEnhancedRecognition: self.theme.isEnhancedRecognitionEnabled,
                        silenceSeconds: self.theme.effectiveSilenceSeconds,
                        contextualStrings: self.buildContextualStrings(),
                        remoteKeyOverride: self.cachedASRKey
                    )
                }
            }
        }
    }
}

import Foundation
import MediaPlayer

/// Abstraction over `MPNowPlayingInfoCenter` and `MPRemoteCommandCenter`
/// so audiobook lock-screen & headphone transitions can be tested deterministically offline.
@MainActor
protocol KbAudiobookMediaDriver: AnyObject {
    func applyNowPlaying(album: String, title: String, playbackRate: Double, chapterIndex: Int, chapterCount: Int)
    func clearNowPlaying()
    func setRemoteCommandsEnabled(_ enabled: Bool, onCommand: @escaping @MainActor @Sendable (String) -> Void)
}

private final class RemoteCommandTokenBag: @unchecked Sendable {
    let ownerID = UUID()
    private let ownership: KbAudiobookNowPlayingOwnership
    private let lock = NSLock()
    private var tokens: [(MPRemoteCommand, Any)] = []

    init(ownership: KbAudiobookNowPlayingOwnership = .shared) {
        self.ownership = ownership
    }

    func claimOwnership() {
        ownership.claim(ownerID)
    }

    func releaseOwnershipIfCurrent() -> Bool {
        ownership.releaseIfCurrent(ownerID)
    }

    func replace(_ next: [(MPRemoteCommand, Any)]) {
        lock.lock()
        let old = tokens
        tokens = next
        lock.unlock()
        let stillOwner = ownership.isCurrent(ownerID)
        for (cmd, token) in old {
            cmd.removeTarget(token)
            if stillOwner {
                cmd.isEnabled = false
            }
        }
    }

    deinit {
        lock.lock()
        let old = tokens
        tokens.removeAll()
        lock.unlock()
        let ownerRegistry = ownership
        let wasOwner = ownerRegistry.releaseIfCurrent(ownerID)
        guard !old.isEmpty || wasOwner else { return }
        DispatchQueue.main.async {
            let stillNoOwner = wasOwner && ownerRegistry.hasNoOwner()
            for (cmd, token) in old {
                cmd.removeTarget(token)
                if stillNoOwner {
                    cmd.isEnabled = false
                }
            }
            if stillNoOwner {
                MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            }
        }
    }
}

/// System `MediaPlayer` implementation (zero third-party libraries; preserves `AVAudioSession` routes).
@MainActor
final class SystemKbAudiobookMediaDriver: KbAudiobookMediaDriver {
    private let tokenBag = RemoteCommandTokenBag()

    func applyNowPlaying(album: String, title: String, playbackRate: Double, chapterIndex: Int, chapterCount: Int) {
        tokenBag.claimOwnership()
        var info: [String: Any] = [
            MPMediaItemPropertyAlbumTitle: album,
            MPMediaItemPropertyTitle: title,
            MPNowPlayingInfoPropertyPlaybackRate: playbackRate
        ]
        if chapterIndex > 0 {
            info[MPMediaItemPropertyAlbumTrackNumber] = chapterIndex
        }
        if chapterCount > 0 {
            info[MPMediaItemPropertyAlbumTrackCount] = chapterCount
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    func clearNowPlaying() {
        if tokenBag.releaseOwnershipIfCurrent() {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        }
    }

    func setRemoteCommandsEnabled(_ enabled: Bool, onCommand: @escaping @MainActor @Sendable (String) -> Void) {
        let center = MPRemoteCommandCenter.shared()
        let commands: [(MPRemoteCommand, String)] = [
            (center.playCommand, "play"),
            (center.pauseCommand, "pause"),
            (center.stopCommand, "stop"),
            (center.togglePlayPauseCommand, "togglePlayPause"),
            (center.nextTrackCommand, "next"),
            (center.previousTrackCommand, "previous")
        ]
        tokenBag.replace([])
        guard enabled else { return }
        tokenBag.claimOwnership()
        var created: [(MPRemoteCommand, Any)] = []
        for (cmd, action) in commands {
            cmd.isEnabled = true
            let token = cmd.addTarget { _ in
                Task { @MainActor in
                    onCommand(action)
                }
                return .success
            }
            created.append((cmd, token))
        }
        tokenBag.replace(created)
    }
}

/// Manages lock-screen Now Playing info, headphone remote controls, pause-idle release,
/// and strict `isAudiobookPlaying` signaling to `SpeechMemoryLifecycle` so background
/// 12s ONNX pool reclaim is exempted ONLY while audiobook playback is actively running.
@MainActor
final class KbAudiobookRemoteController {
    static let supportedCommands: Set<String> = ["kbAudiobookUpdateNowPlaying", "kbAudiobookClearNowPlaying"]
    static let allowedActions: Set<String> = ["play", "pause", "togglePlayPause", "next", "previous", "stop"]

    private let driver: any KbAudiobookMediaDriver
    private let pauseClearDelaySeconds: TimeInterval
    private var pauseClearTask: Task<Void, Never>?
    private var onPlayingStateChanged: (@MainActor @Sendable (Bool) -> Void)?
    private var onRemoteCommand: (@MainActor @Sendable (String) -> Void)?
    private var audioCoordinator: KbAudiobookAudioSessionCoordinator?
    private weak var boundSpeech: CompanionSpeech?

    var shouldKeepSessionInBackground: Bool {
        isAudiobookPlaying || (isRemoteActive && (audioCoordinator?.pausedByAudioInterruption ?? false))
    }

    private(set) var isAudiobookPlaying = false
    private(set) var isRemoteActive = false
    private(set) var currentBookTitle = ""
    private(set) var currentChapterTitle = ""
    private(set) var currentChapterIndex = 0
    private(set) var currentChapterCount = 0

    init(driver: (any KbAudiobookMediaDriver)? = nil, pauseClearDelaySeconds: TimeInterval = 60.0) {
        self.driver = driver ?? SystemKbAudiobookMediaDriver()
        self.pauseClearDelaySeconds = max(0.05, pauseClearDelaySeconds)
    }

    static func handlesCommand(_ command: String) -> Bool {
        supportedCommands.contains(command)
    }

    static func jsCommandDispatchScript(for rawAction: String) -> String? {
        let action = rawAction.trimmingCharacters(in: .whitespacesAndNewlines)
        guard allowedActions.contains(action) else { return nil }
        return "window.QibanNative?.onAudiobookRemoteCommand?.('\(action)');"
    }

    func bindCallbacks(
        onPlayingStateChanged: @escaping @MainActor @Sendable (Bool) -> Void,
        onRemoteCommand: @escaping @MainActor @Sendable (String) -> Void
    ) {
        self.onPlayingStateChanged = onPlayingStateChanged
        self.onRemoteCommand = onRemoteCommand
    }

    func handle(
        _ command: String,
        body: [String: Any],
        speech: CompanionSpeech,
        onRemoteCommand: @escaping @MainActor @Sendable (String) -> Void
    ) -> [String: Any] {
        bindCallbacks(
            onPlayingStateChanged: { [weak speech] playing in
                speech?.setAudiobookPlaying(playing)
            },
            onRemoteCommand: onRemoteCommand
        )
        attachSpeechCoordinatorIfNeeded(speech)
        if command == "kbAudiobookUpdateNowPlaying" {
            let book = Self.trim(body["bookTitle"] as? String, maxLen: 120)
            let chapter = Self.trim(body["chapterTitle"] as? String, maxLen: 160)
            let idx = max(0, (body["chapterIndex"] as? NSNumber)?.intValue ?? 0)
            let count = max(0, (body["chapterCount"] as? NSNumber)?.intValue ?? 0)
            let playing = (body["isPlaying"] as? Bool) ?? false
            updateNowPlaying(
                bookTitle: book, chapterTitle: chapter, chapterIndex: idx,
                chapterCount: count, isPlaying: playing
            )
            return statusDictionary()
        }
        if command == "kbAudiobookClearNowPlaying" {
            clearNowPlaying(reason: (body["reason"] as? String) ?? "explicit_clear")
            return statusDictionary()
        }
        return ["ok": false, "error": "unsupported audiobook command"]
    }

    func updateNowPlaying(
        bookTitle: String,
        chapterTitle: String,
        chapterIndex: Int,
        chapterCount: Int,
        isPlaying: Bool
    ) {
        pauseClearTask?.cancel()
        pauseClearTask = nil
        currentBookTitle = bookTitle.isEmpty ? "知识库听书" : bookTitle
        currentChapterTitle = chapterTitle.isEmpty ? "第 \(max(1, chapterIndex)) 章" : chapterTitle
        currentChapterIndex = max(0, chapterIndex)
        currentChapterCount = max(0, chapterCount)
        isAudiobookPlaying = isPlaying
        audioCoordinator?.noteManualStateUpdate(isPlaying: isPlaying)

        if !isRemoteActive {
            isRemoteActive = true
            driver.setRemoteCommandsEnabled(true) { [weak self] action in
                self?.dispatchRemoteCommand(action)
            }
        }
        driver.applyNowPlaying(
            album: currentBookTitle, title: currentChapterTitle,
            playbackRate: isPlaying ? 1.0 : 0.0,
            chapterIndex: currentChapterIndex, chapterCount: currentChapterCount
        )
        onPlayingStateChanged?(isPlaying)
        if !isPlaying && !(audioCoordinator?.pausedByAudioInterruption ?? false) {
            schedulePauseClearIfNeeded()
        }
    }

    func pauseForSystemEvent(reason: String, scheduleAutoClear: Bool) {
        pauseClearTask?.cancel()
        pauseClearTask = nil
        isAudiobookPlaying = false
        if isRemoteActive {
            driver.applyNowPlaying(
                album: currentBookTitle, title: currentChapterTitle,
                playbackRate: 0.0,
                chapterIndex: currentChapterIndex, chapterCount: currentChapterCount
            )
        }
        onPlayingStateChanged?(false)
        if scheduleAutoClear {
            schedulePauseClearIfNeeded()
        }
        _ = reason
    }

    func schedulePauseClearIfNeeded() {
        pauseClearTask?.cancel()
        let delayNs = UInt64(pauseClearDelaySeconds * 1_000_000_000)
        pauseClearTask = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: delayNs)
            guard let self, !Task.isCancelled, !self.isAudiobookPlaying, self.isRemoteActive else { return }
            self.clearNowPlaying(reason: "pause_timeout")
        }
    }

    func stopAndClearForSystemReset(reason: String) {
        let shouldDispatch = isRemoteActive || isAudiobookPlaying || !currentBookTitle.isEmpty
        if shouldDispatch {
            onRemoteCommand?("stop")
        }
        clearNowPlaying(reason: reason)
    }

    func clearNowPlaying(reason: String = "stopped") {
        pauseClearTask?.cancel()
        pauseClearTask = nil
        audioCoordinator?.noteExplicitClear()
        let hadState = isAudiobookPlaying || isRemoteActive || !currentBookTitle.isEmpty
        isAudiobookPlaying = false
        isRemoteActive = false
        currentBookTitle = ""
        currentChapterTitle = ""
        currentChapterIndex = 0
        currentChapterCount = 0
        if hadState {
            driver.setRemoteCommandsEnabled(false) { _ in }
            driver.clearNowPlaying()
            onPlayingStateChanged?(false)
        }
        _ = reason
    }

    func invalidate() {
        clearNowPlaying(reason: "dispose")
        audioCoordinator?.invalidate()
        audioCoordinator = nil
        boundSpeech?.onSystemAudioInterruptionBegan = nil
        boundSpeech?.onSystemAudioInterruptionEnded = nil
        boundSpeech?.onSystemMediaServicesReset = nil
        boundSpeech = nil
    }

    func attachAudioCoordinator(_ coordinator: KbAudiobookAudioSessionCoordinator) {
        guard audioCoordinator !== coordinator else { return }
        audioCoordinator?.invalidate()
        audioCoordinator = coordinator
    }

    private func attachSpeechCoordinatorIfNeeded(_ speech: CompanionSpeech) {
        guard boundSpeech !== speech || audioCoordinator == nil else { return }
        boundSpeech?.onSystemAudioInterruptionBegan = nil
        boundSpeech?.onSystemAudioInterruptionEnded = nil
        boundSpeech?.onSystemMediaServicesReset = nil
        boundSpeech = speech
        let coord = KbAudiobookAudioSessionCoordinator(
            remote: self,
            observeInterruptionAndReset: false,
            onStopAudio: { [weak speech] in speech?.stop() },
            onMediaServicesReset: { [weak speech] in speech?.handleAudiobookMediaServicesReset() }
        )
        attachAudioCoordinator(coord)
        speech.onSystemAudioInterruptionBegan = { [weak coord] in
            coord?.handleInterruptionBegan() ?? false
        }
        speech.onSystemAudioInterruptionEnded = { [weak coord] options in
            coord?.handleInterruptionEnded(options: options)
        }
        speech.onSystemMediaServicesReset = { [weak coord] in
            coord?.handleMediaServicesReset()
        }
    }

    func dispatchRemoteCommand(_ action: String) {
        guard isRemoteActive, Self.allowedActions.contains(action) else { return }
        onRemoteCommand?(action)
    }

    func statusDictionary() -> [String: Any] {
        [
            "ok": true, "active": isRemoteActive, "isPlaying": isAudiobookPlaying,
            "bookTitle": currentBookTitle, "chapterTitle": currentChapterTitle,
            "chapterIndex": currentChapterIndex, "chapterCount": currentChapterCount
        ]
    }

    private static func trim(_ raw: String?, maxLen: Int) -> String {
        let clean = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return clean.count <= maxLen ? clean : String(clean.prefix(maxLen))
    }
}

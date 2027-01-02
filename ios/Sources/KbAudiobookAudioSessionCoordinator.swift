import AVFoundation
import Foundation

/// Tracks ownership of the shared `MPNowPlayingInfoCenter` / `MPRemoteCommandCenter`
/// so a deallocated older driver instance never clears a newer active instance's state.
final class KbAudiobookNowPlayingOwnership: @unchecked Sendable {
    static let shared = KbAudiobookNowPlayingOwnership()
    private let lock = NSLock()
    private var activeOwnerID: UUID?

    func claim(_ ownerID: UUID) {
        lock.lock()
        activeOwnerID = ownerID
        lock.unlock()
    }

    func isCurrent(_ ownerID: UUID) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return activeOwnerID == ownerID
    }

    func hasNoOwner() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return activeOwnerID == nil
    }

    func releaseIfCurrent(_ ownerID: UUID) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard activeOwnerID == ownerID else { return false }
        activeOwnerID = nil
        return true
    }
}

/// Coordinates `AVAudioSession` interruptions (`.began` / `.ended`), headphone disconnects
/// (`.oldDeviceUnavailable`), and `mediaServicesWereResetNotification` with `KbAudiobookRemoteController`
/// and `SpeechMemoryLifecycle` so playing/paused state never splits across components.
@MainActor
final class KbAudiobookAudioSessionCoordinator {
    private let notificationCenter: NotificationCenter
    private weak var remote: KbAudiobookRemoteController?
    private let onStopAudio: @MainActor () -> Void
    private let onMediaServicesReset: @MainActor () -> Void
    private let activateSession: @MainActor () -> Void
    private let observerBag: NotificationObserverBag
    private(set) var pausedByAudioInterruption = false

    init(
        remote: KbAudiobookRemoteController,
        notificationCenter: NotificationCenter = .default,
        observeInterruptionAndReset: Bool = true,
        onStopAudio: @escaping @MainActor () -> Void,
        onMediaServicesReset: @escaping @MainActor () -> Void,
        activateSession: @escaping @MainActor () -> Void = {
            let audio = AVAudioSession.sharedInstance()
            try? audio.setCategory(.playback, mode: .spokenAudio, options: [])
            try? audio.setActive(true)
        }
    ) {
        self.remote = remote
        self.notificationCenter = notificationCenter
        self.observerBag = NotificationObserverBag(notificationCenter: notificationCenter)
        self.onStopAudio = onStopAudio
        self.onMediaServicesReset = onMediaServicesReset
        self.activateSession = activateSession
        installObservers(observeInterruptionAndReset: observeInterruptionAndReset)
    }

    deinit {
        observerBag.removeAll()
    }

    func invalidate() {
        pausedByAudioInterruption = false
        observerBag.removeAll()
    }

    func noteManualStateUpdate(isPlaying: Bool) {
        if isPlaying {
            pausedByAudioInterruption = false
        }
    }

    func noteExplicitClear() {
        pausedByAudioInterruption = false
    }

    @discardableResult
    func handleInterruptionBegan() -> Bool {
        guard let remote, remote.isAudiobookPlaying else { return false }
        pausedByAudioInterruption = true
        onStopAudio()
        remote.pauseForSystemEvent(reason: "audio_interruption", scheduleAutoClear: false)
        remote.dispatchRemoteCommand("pause")
        return true
    }

    func handleInterruptionEnded(options: AVAudioSession.InterruptionOptions) {
        guard pausedByAudioInterruption else { return }
        pausedByAudioInterruption = false
        guard let remote, remote.isRemoteActive, !remote.isAudiobookPlaying else { return }
        if options.contains(.shouldResume) {
            activateSession()
            remote.dispatchRemoteCommand("play")
        } else {
            remote.schedulePauseClearIfNeeded()
        }
    }

    @discardableResult
    func handleRouteChange(reasonRawValue: UInt) -> Bool {
        guard reasonRawValue == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue else {
            return false
        }
        guard let remote, remote.isAudiobookPlaying else { return false }
        pausedByAudioInterruption = false
        onStopAudio()
        remote.pauseForSystemEvent(reason: "old_device_unavailable", scheduleAutoClear: true)
        remote.dispatchRemoteCommand("pause")
        return true
    }

    func handleMediaServicesReset() {
        pausedByAudioInterruption = false
        onMediaServicesReset()
        remote?.stopAndClearForSystemReset(reason: "media_services_reset")
    }

    private func installObservers(observeInterruptionAndReset: Bool) {
        let routeObs = notificationCenter.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            let rawReason = (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt) ?? 0
            Task { @MainActor [weak self] in
                _ = self?.handleRouteChange(reasonRawValue: rawReason)
            }
        }
        observerBag.add(routeObs)
        if observeInterruptionAndReset {
            let intObs = notificationCenter.addObserver(
                forName: AVAudioSession.interruptionNotification,
                object: nil,
                queue: .main
            ) { [weak self] note in
                let rawType = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) ?? 0
                let rawOpts = (note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt) ?? 0
                Task { @MainActor [weak self] in
                    guard let self else { return }
                    if rawType == AVAudioSession.InterruptionType.began.rawValue {
                        self.handleInterruptionBegan()
                    } else if rawType == AVAudioSession.InterruptionType.ended.rawValue {
                        self.handleInterruptionEnded(
                            options: AVAudioSession.InterruptionOptions(rawValue: rawOpts)
                        )
                    }
                }
            }
            let resetObs = notificationCenter.addObserver(
                forName: AVAudioSession.mediaServicesWereResetNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                Task { @MainActor [weak self] in
                    self?.handleMediaServicesReset()
                }
            }
            observerBag.add(intObs)
            observerBag.add(resetObs)
        }
    }
}

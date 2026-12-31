import Foundation
import UIKit

private final class SpeechLifecycleTokenBag: @unchecked Sendable {
    private let center: NotificationCenter
    private let lock = NSLock()
    private var observers: [NSObjectProtocol] = []
    private var idleTask: Task<Void, Never>?
    private var backgroundTask: Task<Void, Never>?
    private var backgroundTaskID: UIBackgroundTaskIdentifier = .invalid

    init(center: NotificationCenter) {
        self.center = center
    }

    func addObserver(_ token: NSObjectProtocol) {
        lock.lock()
        observers.append(token)
        lock.unlock()
    }

    func replaceIdleTask(_ next: Task<Void, Never>?) {
        lock.lock()
        let prev = idleTask
        idleTask = next
        lock.unlock()
        prev?.cancel()
    }

    func replaceBackgroundTask(_ next: Task<Void, Never>?) {
        lock.lock()
        let prev = backgroundTask
        backgroundTask = next
        lock.unlock()
        prev?.cancel()
    }

    var hasBackgroundTask: Bool {
        lock.lock()
        defer { lock.unlock() }
        return backgroundTask != nil
    }

    func setBackgroundTaskID(_ next: UIBackgroundTaskIdentifier) -> UIBackgroundTaskIdentifier {
        lock.lock()
        let prev = backgroundTaskID
        backgroundTaskID = next
        lock.unlock()
        return prev
    }

    func takeBackgroundTaskID(matching expected: UIBackgroundTaskIdentifier? = nil) -> UIBackgroundTaskIdentifier {
        lock.lock()
        defer { lock.unlock() }
        if let expected, backgroundTaskID != expected {
            return .invalid
        }
        let prev = backgroundTaskID
        backgroundTaskID = .invalid
        return prev
    }

    deinit {
        lock.lock()
        let tokens = observers
        observers.removeAll()
        let idle = idleTask
        idleTask = nil
        let bg = backgroundTask
        backgroundTask = nil
        let bgID = backgroundTaskID
        backgroundTaskID = .invalid
        lock.unlock()

        for token in tokens {
            center.removeObserver(token)
        }
        idle?.cancel()
        bg?.cancel()
        if bgID != .invalid {
            DispatchQueue.main.async {
                UIApplication.shared.endBackgroundTask(bgID)
            }
        }
    }
}

/// Manages memory-release notifications, 180s idle auto-unload, and delayed background reclaim.
@MainActor final class SpeechMemoryLifecycle {
    private let idleTimeout: TimeInterval
    private let backgroundDelay: TimeInterval
    private let useUIKitBackgroundTask: Bool
    private let bag: SpeechLifecycleTokenBag
    private let hasResidentResources: @MainActor () -> Bool
    private let isPlaybackBusy: @MainActor () -> Bool
    private let isSynthesisActive: @MainActor () -> Bool
    private let onStopNonCallPlayback: @MainActor () -> Void
    private let onAbortBackgroundSynthesis: @MainActor () -> Void
    private let onMemoryWarning: @MainActor () -> Void
    private let onUnload: @MainActor (_ cancelActive: Bool, _ idleOnly: Bool, _ reason: SpeechUnloadReason) async -> Void

    private var voiceCallActive = false
    private var voiceCallBackgroundKeepAlive = false
    private var audiobookPlaying = false
    private var playbackInCall = false
    private var inBackground = false

    private var isCallActive: Bool {
        voiceCallActive || playbackInCall
    }

    var isBackgroundReclaimExempt: Bool {
        voiceCallBackgroundKeepAlive || audiobookPlaying
    }

    init(
        idleTimeout: TimeInterval = SpeechPoolPolicy.defaultIdleTimeoutSeconds,
        backgroundDelay: TimeInterval = SpeechPoolPolicy.defaultBackgroundDelaySeconds,
        notificationCenter: NotificationCenter = .default,
        useUIKitBackgroundTask: Bool = true,
        hasResidentResources: @MainActor @escaping () -> Bool,
        isPlaybackBusy: @MainActor @escaping () -> Bool,
        isSynthesisActive: @MainActor @escaping () -> Bool,
        onStopNonCallPlayback: @MainActor @escaping () -> Void,
        onAbortBackgroundSynthesis: @MainActor @escaping () -> Void,
        onMemoryWarning: @MainActor @escaping () -> Void,
        onUnload: @MainActor @escaping (_ cancelActive: Bool, _ idleOnly: Bool, _ reason: SpeechUnloadReason) async -> Void
    ) {
        self.idleTimeout = max(0.05, idleTimeout)
        self.backgroundDelay = max(0.05, backgroundDelay)
        self.useUIKitBackgroundTask = useUIKitBackgroundTask
        self.bag = SpeechLifecycleTokenBag(center: notificationCenter)
        self.hasResidentResources = hasResidentResources
        self.isPlaybackBusy = isPlaybackBusy
        self.isSynthesisActive = isSynthesisActive
        self.onStopNonCallPlayback = onStopNonCallPlayback
        self.onAbortBackgroundSynthesis = onAbortBackgroundSynthesis
        self.onMemoryWarning = onMemoryWarning
        self.onUnload = onUnload
        registerObservers(on: notificationCenter)
    }

    private func registerObservers(on center: NotificationCenter) {
        bag.addObserver(center.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in
                await self?.handleMemoryWarning()
            }
        })
        bag.addObserver(center.addObserver(forName: AppleHardwareBudget.releaseMemoryNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in
                await self?.handleManualRelease()
            }
        })
        bag.addObserver(center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.handleDidEnterBackground()
            }
        })
        bag.addObserver(center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.handleWillEnterForeground()
            }
        })
        bag.addObserver(center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.handleWillEnterForeground()
            }
        })
    }

    func setVoiceCallState(active: Bool, keepAliveInBackground: Bool) {
        voiceCallActive = active
        voiceCallBackgroundKeepAlive = active && keepAliveInBackground
        if voiceCallActive {
            audiobookPlaying = false
            cancelTimers()
        } else {
            refreshTimers()
        }
    }

    func setAudiobookPlaying(_ playing: Bool) {
        audiobookPlaying = playing
        if playing {
            cancelTimers()
        } else {
            refreshTimers()
        }
    }

    func notePlaybackState(busy: Bool, inCall: Bool) {
        playbackInCall = busy && inCall
        if busy {
            bag.replaceIdleTask(nil)
        } else {
            refreshTimers()
        }
    }

    func noteSynthesisState(active: Bool) {
        if active {
            bag.replaceIdleTask(nil)
        } else {
            refreshTimers()
        }
    }

    func handleMemoryWarning() async {
        cancelTimers()
        onMemoryWarning()
        await onUnload(true, false, .memoryWarning)
    }

    func handleManualRelease() async {
        cancelTimers()
        let inCall = isCallActive
        if !inCall {
            onStopNonCallPlayback()
        }
        await onUnload(!inCall, false, .manualRelease)
    }

    func handleDidEnterBackground() {
        inBackground = true
        bag.replaceIdleTask(nil)
        guard !isBackgroundReclaimExempt else {
            return
        }
        if !isCallActive && isSynthesisActive() {
            onAbortBackgroundSynthesis()
        }
        VoiceBreadcrumb.markCancelledIfRunning(reason: "background")
        scheduleBackgroundReclaim()
    }

    func handleWillEnterForeground() {
        inBackground = false
        cancelBackgroundReclaim()
        refreshTimers()
    }

    func refreshTimers() {
        bag.replaceIdleTask(nil)
        if inBackground && !isBackgroundReclaimExempt {
            if !isPlaybackBusy() && !isSynthesisActive() && hasResidentResources() && !bag.hasBackgroundTask {
                scheduleBackgroundReclaim()
            }
            return
        }
        guard !isPlaybackBusy(), !isSynthesisActive(), !isCallActive, hasResidentResources() else {
            return
        }
        let delayNs = UInt64(idleTimeout * 1_000_000_000)
        let task = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: delayNs)
            guard let self, !Task.isCancelled else { return }
            guard !self.isPlaybackBusy(), !self.isSynthesisActive(), !self.isCallActive, self.hasResidentResources() else {
                return
            }
            await self.onUnload(false, true, .idleTimeout)
        }
        bag.replaceIdleTask(task)
    }

    private func scheduleBackgroundReclaim() {
        cancelBackgroundReclaim()
        guard hasResidentResources() || isSynthesisActive() || isPlaybackBusy() else {
            return
        }
        var startedBgID: UIBackgroundTaskIdentifier = .invalid
        if useUIKitBackgroundTask {
            let bgID = UIApplication.shared.beginBackgroundTask(withName: "QibanSpeechBackgroundReclaim") { [weak self] in
                Task { @MainActor [weak self] in
                    guard let self else { return }
                    self.bag.replaceBackgroundTask(nil)
                    if self.inBackground && !self.isBackgroundReclaimExempt && !self.isPlaybackBusy() && !self.isSynthesisActive() && self.hasResidentResources() {
                        await self.onUnload(false, true, .backgroundReclaim)
                    }
                    self.endCurrentBackgroundTask()
                }
            }
            startedBgID = bgID
            let prev = bag.setBackgroundTaskID(bgID)
            if prev != .invalid {
                UIApplication.shared.endBackgroundTask(prev)
            }
        }
        let myBgID = startedBgID
        let delayNs = UInt64(backgroundDelay * 1_000_000_000)
        let task = Task { @MainActor [weak self] in
            defer {
                if myBgID != .invalid {
                    self?.endBackgroundTask(matching: myBgID)
                }
            }
            try? await Task.sleep(nanoseconds: delayNs)
            guard let self, !Task.isCancelled else { return }
            guard self.inBackground, !self.isBackgroundReclaimExempt, !self.isPlaybackBusy(), !self.isSynthesisActive() else {
                return
            }
            if self.hasResidentResources() {
                await self.onUnload(false, true, .backgroundReclaim)
            }
        }
        bag.replaceBackgroundTask(task)
    }

    private func cancelTimers() {
        bag.replaceIdleTask(nil)
        cancelBackgroundReclaim()
    }

    private func cancelBackgroundReclaim() {
        bag.replaceBackgroundTask(nil)
        endCurrentBackgroundTask()
    }

    private func endCurrentBackgroundTask() {
        let id = bag.takeBackgroundTaskID()
        if id != .invalid {
            UIApplication.shared.endBackgroundTask(id)
        }
    }

    private func endBackgroundTask(matching expected: UIBackgroundTaskIdentifier) {
        let id = bag.takeBackgroundTaskID(matching: expected)
        if id != .invalid {
            UIApplication.shared.endBackgroundTask(id)
        }
    }
}
